#Requires -Version 5.1
<#
.SYNOPSIS
  Anita Field Service - clean-baseline dev machine setup for native Windows (v1).

.DESCRIPTION
  Checks the machine, installs missing prerequisites with winget, starts Docker
  Desktop, builds and starts the local stack, creates and migrates the databases,
  and creates ONLY the seven dev accounts. It NEVER runs seed-demo: no demo
  centres, addresses, materials, equipment, models, tickets, change requests,
  stock locations or inventory transactions are created.

  By default the script deletes the local database and attachment volumes first
  (docker compose down -v), so every run starts from a completely clean tester
  baseline. Pass -KeepVolumes to preserve existing volumes; the clean-data
  validation then fails if any business data is present.

  The clean baseline contains only:
    - reference rows: 7 roles, 6 service types, 1 default quotation approval
      rule (approver_role=accounts, seeded by migration 0052);
    - the 7 dev accounts below, each with EXACTLY one role;
    - operational audit/check rows written by account creation and validation.
  Every other public table is verified to have 0 rows in both anita and
  anita_test.

  The script is idempotent and re-validates each step. It installs only missing
  prerequisites by default; use -Upgrade to upgrade managed tools.

.PARAMETER Check
  Report only; make no changes.

.PARAMETER Yes
  Assume yes for install prompts.

.PARAMETER Upgrade
  Upgrade tools that are already installed.

.PARAMETER SkipDocker
  Do not touch Docker, databases or accounts.

.PARAMETER SkipAndroid
  Do not install or configure the Android SDK.

.PARAMETER SkipAndroidBuild
  Configure Android but do not run gradlew assemble.

.PARAMETER KeepVolumes
  Do not delete existing database volumes before starting. The clean-baseline
  validation will still fail if business data exists.

.PARAMETER WithEmulator
  Install an API 36 emulator image and create an AVD.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\dev_setup_seed_v1.ps1 -Check

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\dev_setup_seed_v1.ps1 -Yes -SkipAndroid

.NOTES
  v1 clean-baseline variant. For testers: run this to obtain an empty database
  with only reference data (roles, service types, default quotation approval
  rule) and the seven single-role dev accounts.
#>
[CmdletBinding()]
param(
    [switch]$Check,
    [switch]$Yes,
    [switch]$Upgrade,
    [switch]$SkipDocker,
    [switch]$SkipAndroid,
    [switch]$SkipAndroidBuild,
    [switch]$KeepVolumes,
    [switch]$WithEmulator
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ComposeDir = Join-Path $RootDir "deploy\local"
$ComposeFile = Join-Path $ComposeDir "docker-compose.dev.yml"
$EnvFile = Join-Path $ComposeDir ".env"
$AndroidDir = Join-Path $RootDir "android"
$BackendDir = Join-Path $RootDir "backend"
$BackendVenv = Join-Path $BackendDir ".venv"
$BackendVenvPython = Join-Path $BackendVenv "Scripts\python.exe"
$BackendRequirements = Join-Path $BackendDir "requirements-dev.txt"
$CmdlineToolsVersion = if ($env:ANITA_CMDLINE_TOOLS_VERSION) { $env:ANITA_CMDLINE_TOOLS_VERSION } else { "11076708" }

# Optional public URL for the dev backend, e.g. a cloudflared quick tunnel.
# Override with ANITA_PUBLIC_URL. Quick-tunnel URLs change on every restart.
$PublicTunnelUrl = if ($env:ANITA_PUBLIC_URL) { $env:ANITA_PUBLIC_URL.TrimEnd('/') } else { "https://hill-inner-designer-interest.trycloudflare.com" }

$FieldPhone = "+919876543210"
$FieldPassword = "FieldDevPassw0rd!"
$ManagerPhone = "+919700000001"
$ManagerPassword = "ManagerDevPassw0rd!"
$MasterPhone = "+447700900003"
$MasterPassword = "MasterDataDevPassw0rd!"
$InventoryPhone = "+447700900004"
$InventoryPassword = "InventoryDevPassw0rd!"
$WebsitePhone = "+447700900005"
$WebsitePassword = "WebsiteDevPassw0rd!"
$AccountsPhone = "+447700900006"
$AccountsPassword = "AccountsDevPassw0rd!"

$script:SdkManager = $null
$script:SdkRoot = $null
$script:CompileSdk = "36"
$script:JavaHome = $null
$script:AdminPhone = ""
$script:AdminPassword = ""

function Write-Section([string]$Text) {
    Write-Host ""
    Write-Host "== $Text ==" -ForegroundColor Cyan
}

function Write-Info([string]$Text) {
    Write-Host "[ok] $Text" -ForegroundColor Green
}

function Write-Warn([string]$Text) {
    Write-Host "[warn] $Text" -ForegroundColor Yellow
}

function Fail([string]$Text) {
    Write-Host "[error] $Text" -ForegroundColor Red
    exit 1
}

function Confirm-Action([string]$Text) {
    if ($Yes) { return $true }
    if (-not [Environment]::UserInteractive) {
        Fail "This step needs confirmation. Re-run with -Yes."
    }
    $answer = Read-Host "$Text [y/N]"
    return $answer -match '^(y|yes)$'
}

function Test-Command([string]$Name) {
    return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

function Update-SessionPath {
    $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $user = [Environment]::GetEnvironmentVariable("Path", "User")
    $parts = @()
    if ($machine) { $parts += $machine }
    if ($user) { $parts += $user }
    if ($parts.Count -gt 0) {
        $env:Path = ($parts -join ";")
    }
}

function Get-ToolVersion([string]$Name) {
    try {
        switch ($Name) {
            "git" { return ((& git --version) 2>&1 | Select-Object -First 1) }
            "curl" { return ((& curl.exe --version) 2>&1 | Select-Object -First 1) }
            "python" { return ((& python --version) 2>&1 | Select-Object -First 1) }
            "node" { return ((& node --version) 2>&1 | Select-Object -First 1) }
            "npm" { return ("v" + ((& npm --version) 2>&1 | Select-Object -First 1)) }
            "java" { return (& $env:ComSpec /d /c "java -version 2>&1" | Select-Object -First 1) }
            "docker" { return ((& docker --version) 2>&1 | Select-Object -First 1) }
            "adb" { return ((& adb version) 2>&1 | Select-Object -First 1) }
            "psql" { return ((& psql --version) 2>&1 | Select-Object -First 1) }
            default { return "" }
        }
    } catch {
        return ""
    }
}

function Show-MachineReport {
    Write-Section "Machine"
    $os = Get-CimInstance Win32_OperatingSystem
    $cpu = Get-CimInstance Win32_Processor | Measure-Object -Property NumberOfLogicalProcessors -Sum
    $driveLetter = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 1) } else { "C" }
    $drive = Get-PSDrive -Name $driveLetter -ErrorAction SilentlyContinue
    $freeGb = if ($drive) { [math]::Round($drive.Free / 1GB, 1) } else { 0 }
    Write-Host ("Host:       {0}" -f $env:COMPUTERNAME)
    Write-Host ("User:       {0}" -f $env:USERNAME)
    Write-Host ("OS:         {0} {1} ({2})" -f $os.Caption, $os.Version, $os.OSArchitecture)
    Write-Host ("Arch:       {0}" -f $env:PROCESSOR_ARCHITECTURE)
    Write-Host ("CPU cores:  {0}" -f $cpu.Sum)
    Write-Host ("Memory:     {0} GB" -f [math]::Round($os.TotalVisibleMemorySize / 1MB, 1))
    Write-Host ("Repo:       {0}" -f $RootDir)
    Write-Host ("Disk free:  {0} GB" -f $freeGb)
    if ($freeGb -lt 20) {
        Write-Warn "Less than 20 GB free. Docker images, the Android SDK and Gradle caches may not fit."
    }
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        Write-Info "Running elevated"
    } else {
        Write-Warn "Not elevated. Docker Desktop installation may trigger a UAC prompt."
    }
    if (Test-Command "wsl") {
        $wsl = (& wsl --status 2>&1 | Out-String)
        if ($LASTEXITCODE -eq 0) {
            Write-Info "WSL is available"
        } else {
            Write-Warn "WSL status check failed. Docker Desktop may require WSL2."
        }
    } else {
        Write-Warn "wsl.exe not found. Docker Desktop may require WSL2."
    }
    try {
        $null = Invoke-WebRequest -Uri "https://github.com" -Method Head -TimeoutSec 10 -UseBasicParsing
        Write-Info "Network: github.com reachable"
    } catch {
        Write-Warn "Network check failed. Installs and image pulls may fail."
    }
}

function Show-SoftwareReport {
    Write-Section "Installed software (relevant to this repo)"
    Write-Host ("{0,-14} {1,-50} {2}" -f "Tool", "Path", "Version")
    Write-Host ("{0,-14} {1,-50} {2}" -f "----", "----", "-------")
    foreach ($name in @("git", "curl", "python", "node", "npm", "java", "docker", "adb", "psql")) {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd) {
            $version = Get-ToolVersion $name
            Write-Host ("{0,-14} {1,-50} {2}" -f $name, $cmd.Source, $version)
        } else {
            Write-Host ("{0,-14} {1,-50} {2}" -f $name, "-", "MISSING")
        }
    }
    $sdkManager = Get-SdkManagerPath
    if ($sdkManager) {
        Write-Host ("{0,-14} {1,-50} {2}" -f "sdkmanager", $sdkManager, "present")
    } else {
        Write-Host ("{0,-14} {1,-50} {2}" -f "sdkmanager", "-", "MISSING")
    }
    if (Test-Command "docker") {
        $compose = (& docker compose version 2>&1 | Select-Object -First 1)
        Write-Host ("{0,-14} {1,-50} {2}" -f "docker compose", "docker compose", $compose)
    }
}

function Check-Readiness {
    Write-Section "Readiness"
    if (Test-Path $EnvFile) { Write-Info "deploy/local/.env exists" }
    else { Write-Warn "deploy/local/.env will be created from .env.example" }
    if (Test-Path (Join-Path $AndroidDir "gradlew.bat")) { Write-Info "Android Gradle wrapper present" }
    else { Write-Warn "android/gradlew.bat is missing" }
    if (Test-Path (Join-Path $AndroidDir "local.properties")) {
        Write-Host ("local.properties: {0}" -f ((Get-Content (Join-Path $AndroidDir "local.properties")) -join " "))
    }
    if (Test-Path $BackendVenvPython) {
        Write-Info "backend/.venv present"
    } else {
        Write-Warn "backend/.venv is missing; run without -Check to create it"
    }
    if (Test-Command "docker") {
        # Windows PowerShell 5.1 turns a native command's stderr into a
        # terminating error while $ErrorActionPreference is Stop.
        $oldPreference = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        & docker info *> $null
        $ErrorActionPreference = $oldPreference
        if ($LASTEXITCODE -eq 0) { Write-Info "Docker daemon reachable" }
        else { Write-Warn "Docker installed but the daemon is not reachable" }
    } else {
        Write-Warn "Docker is not installed"
    }
    if (Get-SdkManagerPath) { Write-Info "sdkmanager found" }
    else { Write-Warn "sdkmanager not found; the script will download the Android command-line tools" }
    Write-Section "Check complete"
    Write-Host "No changes were made. Run without -Check to install and seed."
}

function Ensure-Winget {
    if (-not (Test-Command "winget")) {
        Fail "winget is required. Install App Installer from the Microsoft Store, then re-run."
    }
}

function Test-WingetInstalled([string]$Id) {
    $output = (& winget list --id $Id -e --accept-source-agreements 2>$null | Out-String)
    if ($LASTEXITCODE -ne 0) { return $false }
    return $output -match [regex]::Escape($Id)
}

function Install-WingetPackage([string]$Id, [string]$Label) {
    if (Test-WingetInstalled $Id) {
        if ($Upgrade) {
            $out = (& winget upgrade --id $Id -e --source winget --accept-package-agreements --accept-source-agreements --silent 2>&1 | Out-String)
            if ($LASTEXITCODE -eq 0) { Write-Info "$Label upgraded" }
            else { Write-Info "$Label already current" }
        } else {
            Write-Info "$Label already installed"
        }
        Update-SessionPath
        return
    }
    Write-Warn "Installing $Label"
    & winget install --id $Id -e --source winget --accept-package-agreements --accept-source-agreements --silent
    if ($LASTEXITCODE -ne 0) { Fail "winget failed to install $Label ($Id)." }
    Update-SessionPath
    if (-not (Test-WingetInstalled $Id)) {
        Fail "winget reported success but $Label ($Id) is not installed."
    }
    Write-Info "$Label installed"
}

function Test-PythonUsable {
    $cmd = Get-Command "python" -ErrorAction SilentlyContinue
    if (-not $cmd) { return $false }
    if ($cmd.Source -match "WindowsApps") { return $false }
    try {
        & python --version *> $null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

function Initialize-BackendVenv {
    # Host-side test environment. The Docker stack has its own Python image;
    # this venv is what runs `backend/.venv/Scripts/python.exe -m pytest tests`.
    Write-Section "Backend virtualenv"
    if (-not (Test-Path $BackendVenvPython)) {
        Write-Info "Creating backend/.venv"
        & python -m venv $BackendVenv
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $BackendVenvPython)) {
            Fail "Failed to create backend/.venv with python. Delete a partial .venv and retry."
        }
    } else {
        Write-Info "backend/.venv already exists"
    }

    Write-Info "Installing backend requirements-dev.txt"
    & $BackendVenvPython -m pip install --disable-pip-version-check -q -r $BackendRequirements
    if ($LASTEXITCODE -ne 0) {
        Fail "Failed to install backend/requirements-dev.txt into backend/.venv."
    }
    & $BackendVenvPython -m pytest --version *> $null
    if ($LASTEXITCODE -ne 0) {
        Fail "pytest is not runnable in backend/.venv after installation."
    }
    Write-Info "backend/.venv is ready for pytest"
}

function Ensure-WingetTool([string]$Command, [string]$Id, [string]$Label) {
    if (-not (Test-Command $Command)) {
        Install-WingetPackage $Id $Label
    } elseif ($Upgrade -and (Test-WingetInstalled $Id)) {
        Install-WingetPackage $Id $Label
    }
}

function Install-BasePrereqs {
    Write-Section "Base prerequisites"
    Ensure-Winget
    Ensure-WingetTool "git" "Git.Git" "Git"
    Ensure-WingetTool "curl.exe" "cURL.cURL" "curl"
    Ensure-WingetTool "jq" "jqlang.jq" "jq"
    Ensure-WingetTool "node" "OpenJS.NodeJS.LTS" "Node.js LTS"
    if (-not (Test-PythonUsable)) {
        Install-WingetPackage "Python.Python.3.12" "Python 3.12"
    } elseif ($Upgrade -and (Test-WingetInstalled "Python.Python.3.12")) {
        Install-WingetPackage "Python.Python.3.12" "Python 3.12"
    }
    Update-SessionPath
}

function Validate-BasePrereqs {
    Write-Section "Validate base prerequisites"
    $missing = @()
    foreach ($name in @("git", "node")) {
        if (Test-Command $name) {
            Write-Info ("{0}: {1}" -f $name, (Get-ToolVersion $name))
        } else {
            Write-Warn "$name is still missing"
            $missing += $name
        }
    }
    if (Test-PythonUsable) {
        Write-Info ("python: {0}" -f (Get-ToolVersion "python"))
    } else {
        Write-Warn "python is still missing or is only the Microsoft Store alias"
        $missing += "python"
    }
    if (Test-Command "curl.exe") { Write-Info ("curl: {0}" -f (Get-ToolVersion "curl")) }
    else { $missing += "curl" }
    if ($missing.Count -gt 0) {
        Fail ("Base prerequisites are incomplete: " + ($missing -join ", "))
    }
    if (-not (Test-Command "jq")) { Write-Warn "jq is missing; the setup scripts do not require it." }
}

function Get-JavaMajor {
    if (-not (Test-Command "java")) { return 0 }
    $text = (& $env:ComSpec /d /c "java -version 2>&1" | Out-String)
    if ($text -match 'version "(\d+)(?:\.(\d+))?') {
        $first = [int]$matches[1]
        if ($first -eq 1 -and $matches[2]) { return [int]$matches[2] }
        return $first
    }
    return 0
}

function Find-JavaHome {
    $java = Get-Command "java" -ErrorAction SilentlyContinue
    if ($java) {
        $bin = Split-Path $java.Source -Parent
        $jdkHome = Split-Path $bin -Parent
        if (Test-Path (Join-Path $jdkHome "bin\java.exe")) { return $jdkHome }
    }
    foreach ($pattern in @(
        "C:\Program Files\Eclipse Adoptium\jdk-17*",
        "C:\Program Files\Java\jdk-17*",
        "C:\Program Files\Microsoft\jdk-17*",
        "C:\Program Files\Eclipse Adoptium\jdk-21*",
        "C:\Program Files\Java\jdk-21*"
    )) {
        $found = Get-ChildItem -Path $pattern -Directory -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($found) { return $found.FullName }
    }
    return $null
}

function Ensure-Java {
    Write-Section "Java 17+"
    if ((Get-JavaMajor) -ge 17) {
        Write-Info "Java already installed"
    } else {
        Install-WingetPackage "EclipseAdoptium.Temurin.17.JDK" "Temurin JDK 17"
        Update-SessionPath
    }
    $script:JavaHome = Find-JavaHome
    if (-not $script:JavaHome) {
        Fail "Could not locate JAVA_HOME after installing the JDK."
    }
    $env:JAVA_HOME = $script:JavaHome
    $env:Path = (Join-Path $script:JavaHome "bin") + ";" + $env:Path
    [Environment]::SetEnvironmentVariable("JAVA_HOME", $script:JavaHome, "User")
}

function Validate-Java {
    Write-Section "Validate Java"
    $major = Get-JavaMajor
    if ($major -lt 17) { Fail "Java 17+ is required; found major version $major." }
    $javaExe = Join-Path $script:JavaHome "bin\java.exe"
    if (-not (Test-Path $javaExe)) { Fail "JAVA_HOME does not contain bin\java.exe: $script:JavaHome" }
    Write-Info "Java major version $major"
    Write-Info "JAVA_HOME=$script:JavaHome"
}

function Test-DockerDaemon {
    # Windows PowerShell 5.1 turns a native command's stderr into a terminating
    # error when $ErrorActionPreference is Stop. Docker writes "cannot connect"
    # to stderr while Desktop is starting, so relax the preference for the probe.
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & docker info *> $null
        return ($LASTEXITCODE -eq 0)
    } finally {
        $ErrorActionPreference = $old
    }
}

function Ensure-Docker {
    Write-Section "Docker"
    if (-not (Test-Command "docker")) {
        Write-Warn "Docker Desktop is required to run the local stack."
        if (-not (Confirm-Action "Install Docker Desktop with winget?")) {
            Fail "Install Docker Desktop from https://www.docker.com/products/docker-desktop/ and re-run."
        }
        Install-WingetPackage "Docker.DockerDesktop" "Docker Desktop"
        Update-SessionPath
    }
    $dockerBin = "C:\Program Files\Docker\Docker\resources\bin"
    if ((-not (Test-Command "docker")) -and (Test-Path (Join-Path $dockerBin "docker.exe"))) {
        $env:Path = $dockerBin + ";" + $env:Path
    }
    if (-not (Test-Command "docker")) {
        Fail "docker.exe is still not on PATH. Open a new PowerShell window and re-run."
    }
    if (-not (Test-DockerDaemon)) {
        $desktop = @(
            (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"),
            "C:\Program Files\Docker\Docker\Docker Desktop.exe"
        ) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
        if ($desktop) {
            Write-Info "Docker daemon is not running; starting Docker Desktop"
            Start-Process $desktop | Out-Null
        } else {
            Write-Warn "Docker Desktop executable was not found; waiting for the daemon to appear."
        }
        $ready = $false
        for ($i = 0; $i -lt 60; $i++) {
            Start-Sleep -Seconds 5
            if (Test-DockerDaemon) { $ready = $true; break }
            if ((($i + 1) % 6) -eq 0) {
                Write-Host ("  waiting for Docker daemon ({0}s elapsed)..." -f (($i + 1) * 5))
            }
        }
        if (-not $ready) {
            Fail "Docker daemon did not become ready within 300 seconds. Start Docker Desktop (and reboot after WSL2 setup if prompted), then re-run."
        }
        Write-Info "Docker daemon is ready"
    }
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & docker compose version *> $null
        $composeCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $old
    }
    if ($composeCode -ne 0) { Fail "Docker Compose v2 is required." }
    Write-Info "Docker Compose available"
}

function Test-DockerImage([string]$Image) {
    # Windows PowerShell 5.1 turns a native command's stderr into a terminating
    # error when $ErrorActionPreference is Stop, so relax it for this check.
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & docker image inspect $Image *> $null
        return ($LASTEXITCODE -eq 0)
    } finally {
        $ErrorActionPreference = $old
    }
}

function Validate-Docker {
    Write-Section "Validate Docker"
    if (-not (Test-DockerDaemon)) { Fail "Docker daemon check failed after setup." }
    $compose = (& docker compose version 2>&1 | Select-Object -First 1)
    if (-not $compose) { Fail "Docker Compose check failed after setup." }
    Write-Info $compose
    if (Test-DockerImage "postgres:16-alpine") { Write-Info "postgres:16-alpine image present" }
    else { Write-Warn "postgres:16-alpine not present yet; the stack build will pull it." }
}

function Get-SdkManagerPath {
    $roots = @()
    if ($env:ANDROID_HOME) { $roots += $env:ANDROID_HOME }
    if ($env:LOCALAPPDATA) { $roots += (Join-Path $env:LOCALAPPDATA "Android\Sdk") }
    foreach ($root in $roots) {
        $candidate = Join-Path $root "cmdline-tools\latest\bin\sdkmanager.bat"
        if (Test-Path $candidate) { return $candidate }
    }
    $cmd = Get-Command "sdkmanager.bat" -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

function Install-AndroidCmdlineTools {
    $sdkRoot = $script:SdkRoot
    $url = "https://dl.google.com/android/repository/commandlinetools-win-$CmdlineToolsVersion`_latest.zip"
    $tmp = Join-Path $env:TEMP ("anita-cmdline-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $tmp -Force | Out-Null
    $zip = Join-Path $tmp "tools.zip"
    Write-Info "Downloading $url"
    try {
        Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
        Expand-Archive -Path $zip -DestinationPath $tmp -Force
        $tools = Join-Path $tmp "cmdline-tools"
        if (-not (Test-Path $tools)) { Fail "The command-line tools archive did not contain cmdline-tools." }
        $parent = Join-Path $sdkRoot "cmdline-tools"
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
        $latest = Join-Path $parent "latest"
        if (Test-Path $latest) { Remove-Item -Path $latest -Recurse -Force }
        Move-Item -Path $tools -Destination $latest
    } finally {
        if (Test-Path $tmp) { Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue }
    }
    $script:SdkManager = Join-Path $sdkRoot "cmdline-tools\latest\bin\sdkmanager.bat"
    if (-not (Test-Path $script:SdkManager)) {
        Fail "The Android command-line tools archive did not contain sdkmanager.bat."
    }
    Write-Info "Installed sdkmanager at $script:SdkManager"
}

function Invoke-SdkManager {
    param([string[]]$SdkArgs)
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $script:SdkManager --sdk_root=$script:SdkRoot @SdkArgs 2>&1 | ForEach-Object { Write-Host $_ }
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $old
    }
    if ($code -ne 0) { Fail ("sdkmanager failed: " + ($SdkArgs -join " ")) }
}

function Ensure-AndroidSdk {
    Write-Section "Android SDK"
    if ($env:ANDROID_HOME) {
        $script:SdkRoot = $env:ANDROID_HOME
    } elseif ($env:LOCALAPPDATA) {
        $script:SdkRoot = Join-Path $env:LOCALAPPDATA "Android\Sdk"
    } else {
        Fail "LOCALAPPDATA is not set; set ANDROID_HOME and re-run."
    }
    New-Item -ItemType Directory -Path $script:SdkRoot -Force | Out-Null
    $script:SdkManager = Get-SdkManagerPath
    if (-not $script:SdkManager) {
        Install-AndroidCmdlineTools
    } else {
        Write-Info "Using sdkmanager at $script:SdkManager"
    }

    Write-Info "Accepting Android SDK licenses"
    $answers = 1..50 | ForEach-Object { "y" }
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $answers | & $script:SdkManager --sdk_root=$script:SdkRoot --licenses 2>&1 | Out-Null
    } finally {
        $ErrorActionPreference = $old
    }

    $gradleFile = Join-Path $AndroidDir "app\build.gradle.kts"
    $line = Select-String -Path $gradleFile -Pattern 'compileSdk\s*=\s*(\d+)' | Select-Object -First 1
    if ($line) { $script:CompileSdk = $line.Matches[0].Groups[1].Value }
    $packages = @()
    if (-not (Test-Path (Join-Path $script:SdkRoot "platform-tools\adb.exe"))) { $packages += "platform-tools" }
    if (-not (Test-Path (Join-Path $script:SdkRoot "platforms\android-$script:CompileSdk"))) { $packages += "platforms;android-$script:CompileSdk" }
    if (-not (Test-Path (Join-Path $script:SdkRoot "build-tools\$script:CompileSdk.0.0"))) { $packages += "build-tools;$script:CompileSdk.0.0" }
    if ($packages.Count -eq 0) {
        Write-Info "Android SDK packages already present; no download"
    } else {
        Write-Info ("Installing missing Android packages: " + ($packages -join ", "))
        Invoke-SdkManager $packages
    }
    if ($WithEmulator) { Install-Emulator }
}

function Install-Emulator {
    $abi = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64-v8a" } else { "x86_64" }
    $image = "system-images;android-$script:CompileSdk;google_apis;$abi"
    $needed = @()
    if (-not (Test-Path (Join-Path $script:SdkRoot "emulator\emulator.exe"))) { $needed += "emulator" }
    if (-not (Test-Path (Join-Path $script:SdkRoot "system-images\android-$script:CompileSdk\google_apis\$abi"))) { $needed += $image }
    if ($needed.Count -eq 0) {
        Write-Info "Emulator and $image already present; no download"
    } else {
        Write-Info ("Installing missing emulator packages: " + ($needed -join ", "))
        Invoke-SdkManager $needed
    }
    $avdManager = Join-Path $script:SdkRoot "cmdline-tools\latest\bin\avdmanager.bat"
    if (-not (Test-Path $avdManager)) {
        Write-Warn "avdmanager not found; emulator image installed but AVD not created."
        return
    }
    $avds = (& $avdManager list avd 2>&1 | Out-String)
    if ($avds -notmatch "Name: anita_api_$($script:CompileSdk)") {
        Write-Info "Creating AVD anita_api_$($script:CompileSdk)"
        "no" | & $avdManager create avd -n "anita_api_$($script:CompileSdk)" -k $image -d pixel_7 --force
    } else {
        Write-Info "AVD anita_api_$($script:CompileSdk) already exists"
    }
}

function Validate-AndroidSdk {
    Write-Section "Validate Android SDK"
    if (-not (Test-Path $script:SdkRoot)) { Fail "ANDROID_HOME is not a directory." }
    if (-not (Test-Path $script:SdkManager)) { Fail "sdkmanager is missing after installation." }
    $adb = Join-Path $script:SdkRoot "platform-tools\adb.exe"
    if (-not (Test-Path $adb)) { Fail "platform-tools\adb.exe is missing." }
    $platform = Join-Path $script:SdkRoot "platforms\android-$script:CompileSdk"
    if (-not (Test-Path $platform)) { Fail "platforms;android-$script:CompileSdk is missing." }
    $buildTools = Join-Path $script:SdkRoot "build-tools\$script:CompileSdk.0.0"
    if (-not (Test-Path $buildTools)) { Fail "build-tools;$script:CompileSdk.0.0 is missing." }
    Write-Info "sdkmanager: $script:SdkManager"
    Write-Info "adb: $adb"
    Write-Info "platform: android-$script:CompileSdk"
    Write-Info "build-tools: $script:CompileSdk.0.0"
    if ($WithEmulator) {
        $avdManager = Join-Path $script:SdkRoot "cmdline-tools\latest\bin\avdmanager.bat"
        if ((Test-Path $avdManager) -and (((& $avdManager list avd 2>&1 | Out-String) -match "Name: anita_api_$($script:CompileSdk)"))) {
            Write-Info "AVD anita_api_$($script:CompileSdk) present"
        } else {
            Write-Warn "Emulator AVD anita_api_$($script:CompileSdk) was not created."
        }
    }
}

function Add-UserPath([string]$PathToAdd) {
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $parts = @()
    if ($userPath) { $parts = $userPath -split ";" }
    if ($parts -notcontains $PathToAdd) {
        $parts += $PathToAdd
        [Environment]::SetEnvironmentVariable("Path", ($parts -join ";"), "User")
    }
    if (($env:Path -split ";") -notcontains $PathToAdd) {
        $env:Path = $PathToAdd + ";" + $env:Path
    }
}

function Set-AndroidEnvironment {
    Write-Section "Android project"
    [Environment]::SetEnvironmentVariable("ANDROID_HOME", $script:SdkRoot, "User")
    [Environment]::SetEnvironmentVariable("ANDROID_SDK_ROOT", $script:SdkRoot, "User")
    $env:ANDROID_HOME = $script:SdkRoot
    $env:ANDROID_SDK_ROOT = $script:SdkRoot
    Add-UserPath (Join-Path $script:SdkRoot "platform-tools")
    Add-UserPath (Join-Path $script:SdkRoot "emulator")
    Write-Info "ANDROID_HOME=$script:SdkRoot"

    $file = Join-Path $AndroidDir "local.properties"
    $lines = @()
    if (Test-Path $file) {
        $lines = Get-Content $file | Where-Object { $_ -notmatch '^\s*sdk\.dir\s*=' }
    }
    $lines += "sdk.dir=" + ($script:SdkRoot -replace '\\', '/')
    Set-Content -Path $file -Value $lines -Encoding ASCII
    Write-Info "Set sdk.dir in android/local.properties"
}

function Validate-AndroidProject {
    Write-Section "Validate Android project"
    $gradlew = Join-Path $AndroidDir "gradlew.bat"
    if (-not (Test-Path $gradlew)) { Fail "android/gradlew.bat is missing." }
    if ($env:ANDROID_HOME -ne $script:SdkRoot) { Fail "ANDROID_HOME is not set in this session." }
    $file = Join-Path $AndroidDir "local.properties"
    $sdkLine = "sdk.dir=" + ($script:SdkRoot -replace '\\', '/')
    $content = Get-Content $file -Raw
    if ($content -notmatch [regex]::Escape($sdkLine)) { Fail "android/local.properties does not point at $script:SdkRoot." }
    Write-Info "gradlew.bat present"
    Write-Info "ANDROID_HOME exported for this session and the user"
    Write-Info "local.properties sdk.dir verified"
}

function Build-Android {
    Write-Section "Gradle dependencies and debug build"
    Write-Warn "The first Gradle run downloads the wrapper, plugins and dependencies (can take 10+ minutes)."
    Push-Location $AndroidDir
    try {
        & .\gradlew.bat --version
        if ($LASTEXITCODE -ne 0) { Fail "gradlew --version failed." }
        & .\gradlew.bat :app:assembleDebug --console=plain
        if ($LASTEXITCODE -ne 0) { Fail "Gradle debug build failed." }
    } finally {
        Pop-Location
    }
    Write-Info "Android debug build completed"
}

function Validate-AndroidBuild {
    Write-Section "Validate Android build"
    $apk = Join-Path $AndroidDir "app\build\outputs\apk\debug\app-debug.apk"
    if (-not (Test-Path $apk)) { Fail "Debug APK was not produced at $apk." }
    $size = [math]::Round((Get-Item $apk).Length / 1MB, 1)
    Write-Info "APK: $apk ($size MB)"
    $adb = Join-Path $script:SdkRoot "platform-tools\adb.exe"
    if (Test-Path $adb) { Write-Info ("adb: " + ((& $adb version 2>&1 | Select-Object -First 1))) }
}

function Invoke-Dc {
    param([string[]]$DcArgs)
    $ErrorActionPreference = "Continue"
    & docker compose --env-file $EnvFile -f $ComposeFile @DcArgs
    if ($LASTEXITCODE -ne 0) {
        Fail ("docker compose failed: " + ($DcArgs -join " "))
    }
}

function Invoke-DcSoft {
    param([string[]]$DcArgs)
    $ErrorActionPreference = "Continue"
    $null = & docker compose --env-file $EnvFile -f $ComposeFile @DcArgs 2>&1
    return $LASTEXITCODE
}

function Get-DcOutput {
    param([string[]]$DcArgs)
    $ErrorActionPreference = "Continue"
    $output = (& docker compose --env-file $EnvFile -f $ComposeFile @DcArgs 2>&1 | Out-String)
    if ($LASTEXITCODE -ne 0) {
        Fail ("docker compose failed: " + ($DcArgs -join " "))
    }
    return $output.Trim()
}

function Get-EnvValue([string]$Key) {
    if (-not (Test-Path $EnvFile)) { return "" }
    $line = Get-Content $EnvFile | Where-Object { $_ -match ("^" + [regex]::Escape($Key) + "=") } | Select-Object -Last 1
    if (-not $line) { return "" }
    $value = $line.Substring($line.IndexOf("=") + 1).Trim()
    if ($value.StartsWith('"') -and $value.EndsWith('"') -and $value.Length -ge 2) {
        $value = $value.Substring(1, $value.Length - 2)
    }
    return $value
}

function Get-DbScalar([string]$Database, [string]$Sql) {
    return (Get-DcOutput @("exec", "-T", "postgres", "psql", "-U", "anita", "-d", $Database, "-v", "ON_ERROR_STOP=1", "-tAc", $Sql)).Trim()
}

function Get-TestDatabaseUrl {
    $pgPassword = Get-EnvValue "POSTGRES_PASSWORD"
    $encoded = [uri]::EscapeDataString($pgPassword)
    return "postgresql+psycopg://anita:$encoded@postgres:5432/anita_test"
}

function Get-AlembicHead {
    $raw = Get-DcOutput @("exec", "-T", "backend", "alembic", "heads")
    $line = ($raw -split "`n" | Where-Object { $_ -match '\(head\)' } | Select-Object -First 1)
    if ($line -and ($line.Trim() -match '^([0-9a-z]+)')) { return $matches[1] }
    return ""
}

function Confirm-PartNumberPreflight([string]$Database) {
    # Migration 0025 adds a partial unique index on materials.part_number and
    # refuses to run while duplicates exist. Check first so an existing dev
    # database gets an actionable message instead of an Alembic traceback.
    # Check the column separately: a CASE branch that references a missing
    # column still fails PostgreSQL parse-time validation on an old schema.
    $columnCount = [int](Get-DbScalar $Database "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'materials' AND column_name = 'part_number'")
    if ($columnCount -lt 1) {
        Write-Info "Database ${Database}: no materials.part_number column yet (0025 preflight skipped)"
        return
    }
    $duplicateSql = "SELECT count(*) FROM (SELECT part_number FROM materials WHERE part_number IS NOT NULL GROUP BY part_number HAVING count(*) > 1) AS duplicates"
    $count = [int](Get-DbScalar $Database $duplicateSql)
    if ($count -gt 0) {
        $listSql = "SELECT part_number || ' (' || count(*) || ')' FROM materials WHERE part_number IS NOT NULL GROUP BY part_number HAVING count(*) > 1 ORDER BY part_number LIMIT 20"
        $details = (Get-DbScalar $Database $listSql) -replace "`r?`n", ", "
        Fail ("Database {0} has {1} duplicated part number(s); migration 0025 cannot create the unique part-number index. Resolve them first (see docs/sdlc/44-mm-migration-runbook.md and scripts/mm_migration_check.py --check). Duplicates: {2}" -f $Database, $count, $details)
    }
    Write-Info "Database ${Database}: no duplicate material part numbers (0025 preflight)"
}

function Confirm-CentreCodePreflight([string]$Database) {
    # Migration 0050 adds a case-insensitive unique index on centres.centre_code
    # and refuses to run while duplicate codes exist. Check first so an existing
    # dev database gets an actionable message instead of an Alembic traceback.
    $columnCount = [int](Get-DbScalar $Database "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'centres' AND column_name = 'centre_code'")
    if ($columnCount -lt 1) {
        Write-Info "Database ${Database}: no centres.centre_code column yet (0050 preflight skipped)"
        return
    }
    $duplicateSql = "SELECT count(*) FROM (SELECT lower(trim(centre_code)) AS code FROM centres WHERE centre_code IS NOT NULL AND trim(centre_code) <> '' GROUP BY lower(trim(centre_code)) HAVING count(*) > 1) AS duplicates"
    $count = [int](Get-DbScalar $Database $duplicateSql)
    if ($count -gt 0) {
        $listSql = "SELECT min(trim(centre_code)) || ' (' || count(*) || ')' FROM centres WHERE centre_code IS NOT NULL AND trim(centre_code) <> '' GROUP BY lower(trim(centre_code)) HAVING count(*) > 1 ORDER BY 1 LIMIT 20"
        $details = (Get-DbScalar $Database $listSql) -replace "`r?`n", ", "
        Fail ("Database {0} has {1} case-insensitive duplicate centre code group(s); migration 0050 cannot create the unique centre-code index. Resolve them first. Duplicates: {2}" -f $Database, $count, $details)
    }
    Write-Info "Database ${Database}: no duplicate centre codes (0050 preflight)"
}

function Assert-DatabaseSchema([string]$Database) {
    # Column markers for migrations 0023-0054 (existing baseline checks plus
    # T3 tax profile, T7 Post Office, T8 centre counters, T13 service
    # catalogue, T14 quotation lifecycle, T15 release stock columns and CQW
    # quotation context/linked-file columns).
    $missingSql = "SELECT COALESCE(string_agg(e.table_name || '.' || e.column_name, ', ' ORDER BY e.table_name, e.column_name), '') " +
        "FROM (VALUES " +
        "('addresses','post_office'),('addresses','post_office_name')," +
        "('attachments','equipment_id'),('attachments','quotation_id')," +
        "('centre_code_counters','state_code'),('centre_code_counters','last_sequence')," +
        "('company_tax_profile','legal_name'),('company_tax_profile','gstin'),('company_tax_profile','state_code')," +
        "('equipment','model_review_state'),('equipment','model_review_note'),('equipment','model_reviewed_by'),('equipment','model_reviewed_at')," +
        "('inventory_transactions','condition'),('inventory_transactions','stock_prepaid')," +
        "('materials','description'),('materials','minimum_level'),('materials','image_storage_key'),('materials','image_mime'),('materials','image_sha256'),('materials','image_updated_at')," +
        "('parts_releases','stock_posted_at')," +
        "('quotation_lines','service_id')," +
        "('quotations','contingency_paise'),('quotations','stock_verification'),('quotations','description')," +
        "('service_catalogue','code'),('service_catalogue','standard_charge_paise'),('service_catalogue','gst_rate_bp')" +
        ") AS e(table_name, column_name) " +
        "WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name::text = e.table_name AND c.column_name::text = e.column_name)"
    $missing = Get-DbScalar $Database $missingSql
    if ($missing) {
        Fail "Database $Database is missing expected columns (current migrations through 0054): $missing"
    }
    $requiredIndexes = @(
        @("ix_materials_part_number_unique", "0025", $true),
        @("uq_centres_centre_code_lower", "0050", $true),
        @("uq_quotations_number_version", "0052", $true),
        @("ux_inventory_issued_release_nonserial", "0053", $true),
        @("ux_inventory_issued_release_serial", "0053", $true),
        @("ix_attachments_quotation_id", "0054", $false)
    )
    foreach ($indexCheck in $requiredIndexes) {
        $indexName = $indexCheck[0]
        $migration = $indexCheck[1]
        $mustBeUnique = $indexCheck[2]
        $indexSql = "SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND indexname = '$indexName'"
        if ($mustBeUnique) { $indexSql += " AND indexdef ILIKE 'CREATE UNIQUE INDEX%'" }
        $indexCount = [int](Get-DbScalar $Database $indexSql)
        if ($indexCount -lt 1) {
            if ($mustBeUnique) {
                Fail "Database $Database is missing the unique index $indexName (migration $migration)."
            }
            Fail "Database $Database is missing the index $indexName (migration $migration)."
        }
    }
    $constraintSql = "SELECT count(*) FROM pg_constraint WHERE conname = 'inventory_txn_type' AND pg_get_constraintdef(oid) LIKE '%issued%' AND pg_get_constraintdef(oid) LIKE '%issue_reversed%'"
    if ([int](Get-DbScalar $Database $constraintSql) -lt 1) {
        Fail "Database $Database is missing the T15 inventory_txn_type check values (issued, issue_reversed) (migration 0053)."
    }
    $attachmentKindSql = "SELECT count(*) FROM pg_constraint WHERE conname = 'attachment_kind' AND pg_get_constraintdef(oid) LIKE '%quotation_note%'"
    if ([int](Get-DbScalar $Database $attachmentKindSql) -lt 1) {
        Fail "Database $Database is missing the CQW attachment_kind value 'quotation_note' (migration 0054)."
    }
    $attachmentLinkSql = "SELECT count(*) FROM pg_constraint WHERE conname = 'fk_attachments_quotation_id_quotations' AND contype = 'f'"
    if ([int](Get-DbScalar $Database $attachmentLinkSql) -lt 1) {
        Fail "Database $Database is missing the attachments.quotation_id foreign key (migration 0054)."
    }
    $badCondition = [int](Get-DbScalar $Database "SELECT count(*) FROM inventory_transactions WHERE condition IS NULL OR condition NOT IN ('new', 'used')")
    if ($badCondition -gt 0) {
        Fail "Database $Database has $badCondition inventory transaction(s) without a valid condition (new/used)."
    }
    Write-Info "Database ${Database}: schema through 0054 present (columns, indexes, T15 enum values, condition values, attachment kinds, quotation link)"
}

function Assert-BalanceProjection([string]$Database, [string]$TestUrl = "") {
    $dcArgs = @("exec", "-T")
    if ($TestUrl) { $dcArgs += @("-e", "DATABASE_URL=$TestUrl") }
    $checkArgs = $dcArgs + @("backend", "python", "-m", "app.cli", "rebuild-inventory-balances", "--check")
    $code = Invoke-DcSoft $checkArgs
    if ($code -ne 0) {
        Write-Warn "$Database inventory balance projection differs from the ledger; rebuilding"
        $rebuildArgs = $dcArgs + @("backend", "python", "-m", "app.cli", "rebuild-inventory-balances")
        Invoke-Dc $rebuildArgs
        $code = Invoke-DcSoft $checkArgs
        if ($code -ne 0) {
            Fail "Database $Database inventory balance projection still differs from the ledger after rebuild."
        }
    }
    Write-Info "${Database}: inventory balance projection matches the ledger"
}

function Ensure-EnvFile {
    Write-Section "Local environment"
    if (-not (Test-Path $EnvFile)) {
        Copy-Item (Join-Path $ComposeDir ".env.example") $EnvFile
        Write-Info "Created deploy/local/.env from .env.example"
    } else {
        Write-Info "Using existing deploy/local/.env"
    }
    foreach ($key in @("POSTGRES_PASSWORD", "SERVICE_API_KEY", "JWT_SECRET", "SEED_ADMIN_PHONE", "SEED_ADMIN_PASSWORD")) {
        if (-not (Get-EnvValue $key)) { Fail "$key is empty in deploy/local/.env" }
    }
    # Secret length policy (cleanup ex-#28): production signing/verifier
    # secrets must be at least 32 characters; enforce the same floor locally
    # so a dev key cannot silently become an invalid production key.
    foreach ($key in @("SERVICE_API_KEY", "JWT_SECRET")) {
        if ((Get-EnvValue $key).Trim().Length -lt 32) {
            Fail "$key in deploy/local/.env must be at least 32 characters; update it (see deploy/local/.env.example)"
        }
    }
}

function Wait-Healthy([string]$Service) {
    $id = Get-DcOutput @("ps", "-q", $Service)
    if (-not $id) { Fail "No container found for service $Service" }
    for ($i = 0; $i -lt 80; $i++) {
        $status = (& docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' $id 2>$null | Out-String).Trim()
        if ($status -eq "healthy") {
            Write-Info "$Service is healthy"
            return
        }
        if ($status -eq "unhealthy") {
            Fail "$Service is unhealthy. Run docker compose logs $Service."
        }
        Start-Sleep -Seconds 3
    }
    Fail "Timed out waiting for $Service (last status: $status)."
}

function Install-DockerStack {
    Write-Section "Docker images and stack"
    if (-not $KeepVolumes) {
        Write-Section "Wipe local data for a clean tester baseline"
        Invoke-Dc @("down", "-v", "--remove-orphans")
        Write-Info "Removed local containers, networks and data volumes (database + attachments)"
    } else {
        Write-Warn "-KeepVolumes set: existing database and attachment volumes are preserved"
    }
    if ((Test-DockerImage "postgres:16-alpine") -and (-not $Upgrade)) {
        Write-Info "postgres:16-alpine already present; skipping pull"
    } else {
        $code = Invoke-DcSoft @("pull", "postgres")
        if ($code -ne 0) { Write-Warn "Could not pull postgres:16-alpine; using the local cache if present." }
    }
    $buildArgs = @("build")
    if ($Upgrade) { $buildArgs += "--pull" }
    Invoke-Dc -DcArgs $buildArgs
    # Start only PostgreSQL first and bring the database up to date before the
    # backend container starts. This prevents init-db from crashing on an old
    # schema and gives migration 0025 duplicate part-number checks a clear path.
    Invoke-Dc @("up", "-d", "postgres")
    Wait-Healthy "postgres"
    Confirm-PartNumberPreflight "anita"
    Confirm-CentreCodePreflight "anita"
    Invoke-Dc @("run", "--rm", "--no-deps", "backend", "alembic", "upgrade", "head")
    Invoke-Dc @("up", "-d")
    Wait-Healthy "postgres"
    Wait-Healthy "backend"
    Wait-Healthy "dashboard"
}

function Validate-Stack {
    Write-Section "Validate Docker stack"
    foreach ($service in @("postgres", "backend", "dashboard")) {
        $id = Get-DcOutput @("ps", "-q", $service)
        if (-not $id) { Fail "Service $service has no container." }
        $status = (& docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' $id 2>$null | Out-String).Trim()
        if ($status -ne "healthy") { Fail "Service $service is not healthy (status: $status)." }
        Write-Info "${service}: healthy"
    }
    foreach ($image in @("anita-backend:dev-local", "anita-dashboard:dev-local")) {
        if (-not (Test-DockerImage $image)) { Fail "Image $image is missing." }
    }
    Write-Info "Application images present"

    $health = Invoke-RestMethod -Uri "http://127.0.0.1:18010/health" -Method Get -TimeoutSec 10
    if ($health.status -ne "ok") { Fail "Backend /health is not ok." }
    Write-Info ("backend /health: {0} {1}" -f $health.service, $health.version)

    $login = Invoke-WebRequest -Uri "http://127.0.0.1:3000/login" -UseBasicParsing -TimeoutSec 10
    if ($login.StatusCode -ne 200) { Fail "Dashboard /login returned HTTP $($login.StatusCode)." }
    Write-Info "dashboard /login: HTTP 200"

    $adminPhone = Get-EnvValue "SEED_ADMIN_PHONE"
    $adminPassword = Get-EnvValue "SEED_ADMIN_PASSWORD"
    $adminBody = @{ phone = $adminPhone; password = $adminPassword } | ConvertTo-Json -Compress
    try {
        $null = Invoke-RestMethod -Uri "http://127.0.0.1:18010/v1/auth/login" -Method Post -ContentType "application/json" -Body $adminBody -TimeoutSec 10
    } catch {
        Fail "Admin login failed during stack validation: $($_.Exception.Message)"
    }
    Write-Info "admin login: HTTP 200"

    $metrics = Invoke-WebRequest -Uri "http://127.0.0.1:18010/metrics" -UseBasicParsing -TimeoutSec 10
    if ($metrics.Content -notmatch "anita_sli_requests_total") { Fail "SLI metric anita_sli_requests_total is missing." }
    Write-Info "SLI metrics present"

    try {
        $ready = Invoke-WebRequest -Uri "http://127.0.0.1:18010/ready" -UseBasicParsing -TimeoutSec 10
        Write-Info "backend /ready: HTTP $($ready.StatusCode)"
    } catch {
        Write-Warn "backend /ready is not 200; the host Ollama model may not be running."
    }
}

function Get-AlembicVersion {
    param([string]$TestUrl = "")
    $dcArgs = @("exec", "-T")
    if ($TestUrl) { $dcArgs += @("-e", "DATABASE_URL=$TestUrl") }
    $dcArgs += @("backend", "alembic", "current")
    $raw = Get-DcOutput $dcArgs
    $line = ($raw -split "`n" | Where-Object { $_ -match '^[0-9a-f]+' } | Select-Object -Last 1)
    if ($line) { return $line.Trim() }
    return ""
}

function Invoke-AlembicUpgrade {
    param([string]$TestUrl = "")
    $dcArgs = @("exec", "-T")
    if ($TestUrl) { $dcArgs += @("-e", "DATABASE_URL=$TestUrl") }
    $dcArgs += @("backend", "alembic", "upgrade", "head")
    Invoke-Dc $dcArgs
}

function New-Databases {
    Write-Section "Databases and migrations"
    foreach ($db in @("anita", "anita_test")) {
        $exists = Get-DcOutput @("exec", "-T", "postgres", "psql", "-U", "anita", "-d", "postgres", "-tAc", "SELECT 1 FROM pg_database WHERE datname='$db'")
        if ($exists.Trim() -ne "1") {
            Invoke-Dc @("exec", "-T", "postgres", "createdb", "-U", "anita", $db)
            Write-Info "Created database $db"
        } else {
            Write-Info "Database $db already exists"
        }
    }

    # Migration 0025 (part-number unique index) and migration 0050 (centre-code
    # unique index) refuse to run while duplicates exist; preflight both
    # databases before upgrading.
    foreach ($db in @("anita", "anita_test")) {
        Confirm-PartNumberPreflight $db
        Confirm-CentreCodePreflight $db
    }

    $before = Get-AlembicVersion
    Invoke-AlembicUpgrade
    $after = Get-AlembicVersion
    if ($before -eq $after) { Write-Info "anita already at migration $after; no migration applied" }
    else { Write-Info "anita migrated $before -> $after" }

    $testUrl = Get-TestDatabaseUrl
    $before = Get-AlembicVersion $testUrl
    Invoke-AlembicUpgrade $testUrl
    $after = Get-AlembicVersion $testUrl
    if ($before -eq $after) { Write-Info "anita_test already at migration $after; no migration applied" }
    else { Write-Info "anita_test migrated $before -> $after" }

    Invoke-Dc @("exec", "-T", "backend", "python", "-m", "app.cli", "init-db")
    Invoke-Dc @("exec", "-T", "-e", "DATABASE_URL=$testUrl", "backend", "python", "-m", "app.cli", "init-db")
    Write-Info "Reference data ensured in anita and anita_test"
}

function Validate-Databases {
    Write-Section "Validate databases"
    $head = Get-AlembicHead
    $testUrl = Get-TestDatabaseUrl
    foreach ($db in @("anita", "anita_test")) {
        $exists = Get-DcOutput @("exec", "-T", "postgres", "psql", "-U", "anita", "-d", "postgres", "-tAc", "SELECT 1 FROM pg_database WHERE datname='$db'")
        if ($exists.Trim() -ne "1") { Fail "Database $db does not exist." }
        $count = Get-DcOutput @("exec", "-T", "postgres", "psql", "-U", "anita", "-d", $db, "-tAc", "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")
        if ([int]$count.Trim() -le 0) { Fail "Database $db has no tables." }
        $version = Get-DcOutput @("exec", "-T", "postgres", "psql", "-U", "anita", "-d", $db, "-tAc", "SELECT version_num FROM alembic_version")
        if (-not $version.Trim()) { Fail "Database $db has no alembic_version." }
        $currentToken = (($version.Trim() -split '\s+')[0])
        if ($head -and $currentToken -ne $head) {
            Fail "Database $db is at migration $currentToken but the backend head is $head."
        }
        Assert-DatabaseSchema $db
        if ($db -eq "anita_test") {
            Assert-BalanceProjection $db $testUrl
        } else {
            Assert-BalanceProjection $db
        }
        Write-Info ("{0}: {1} tables, migration {2}" -f $db, $count.Trim(), $version.Trim())
    }
}

function Seed-User([string]$Phone, [string]$Name, [string]$Role, [string]$Password) {
    Write-Info "Seeding $Role ($Phone)"
    Invoke-Dc @("exec", "-T", "backend", "python", "-m", "app.cli", "create-user", "--phone", $Phone, "--name", $Name, "--role", $Role, "--password", $Password)
}

function Test-UserRole([string]$Role, [string]$Phone, [string]$Password) {
    # Requires EXACTLY the one requested role. init-db creates the admin with
    # an implicit field_visitor role plus system_admin; create-user strips the
    # extra role, so a dual-role account is re-seeded to a single-role account.
    $body = @{ phone = $Phone; password = $Password } | ConvertTo-Json -Compress
    try {
        $response = Invoke-RestMethod -Uri "http://127.0.0.1:18010/v1/auth/login" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 10
        if (-not $response.user) { return $false }
        $roles = @($response.user.roles)
        return ($roles.Count -eq 1 -and $roles[0] -eq $Role)
    } catch {
        return $false
    }
}

function Ensure-DevUser([string]$Phone, [string]$Name, [string]$Role, [string]$Password) {
    if (Test-UserRole $Role $Phone $Password) {
        Write-Info "$Role account already present; no change"
        return
    }
    Seed-User $Phone $Name $Role $Password
    if (-not (Test-UserRole $Role $Phone $Password)) {
        Fail "Seeded $Role ($Phone) but login/role verification failed."
    }
    Write-Info "$Role account verified"
}

function Seed-Users {
    Write-Section "Dev accounts"
    $script:AdminPhone = Get-EnvValue "SEED_ADMIN_PHONE"
    $adminName = Get-EnvValue "SEED_ADMIN_NAME"
    if (-not $adminName) { $adminName = "Local Admin" }
    $script:AdminPassword = Get-EnvValue "SEED_ADMIN_PASSWORD"

    Ensure-DevUser $script:AdminPhone $adminName "system_admin" $script:AdminPassword
    Ensure-DevUser $FieldPhone "Field Visitor Dev" "field_visitor" $FieldPassword
    Ensure-DevUser $ManagerPhone "Reporting Manager Dev" "reporting_manager" $ManagerPassword
    Ensure-DevUser $MasterPhone "Master Data Admin Dev" "master_data_admin" $MasterPassword
    Ensure-DevUser $InventoryPhone "Inventory User Dev" "inventory_user" $InventoryPassword
    Ensure-DevUser $WebsitePhone "Website Admin Dev" "website_admin" $WebsitePassword
    Ensure-DevUser $AccountsPhone "Accounts User Dev" "accounts" $AccountsPassword
}

function Get-SeedCounts {
    $query = "SELECT (SELECT count(*) FROM centres), (SELECT count(*) FROM equipment), (SELECT count(*) FROM tickets), (SELECT count(*) FROM materials), (SELECT count(*) FROM inventory_transactions), (SELECT count(*) FROM centre_change_requests), (SELECT count(*) FROM users), (SELECT count(*) FROM roles)"
    return (Get-DcOutput @("exec", "-T", "postgres", "psql", "-U", "anita", "-d", "anita", "-tAc", $query)).Trim()
}

function Assert-EmptyBusinessTables([string]$Database) {
    # Every public table outside the allow-list below must have 0 rows. The
    # table list is read from pg_tables at run time, so tables added by future
    # migrations are covered automatically without editing this script.
    $allowList = "'alembic_version','roles','service_types','users','user_roles','approval_rules','audit_log','inventory_projection_checks'"
    $countExpr = "(xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM public.%I', tablename), false, true, '')))[1]::text"
    $sql = "SELECT COALESCE(string_agg(format('%s=%s', tablename, $countExpr), ', ' ORDER BY tablename) FILTER (WHERE $countExpr <> '0'), '') " +
        "FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ($allowList)"
    $nonEmpty = (Get-DbScalar $Database $sql).Trim()
    if ($nonEmpty) {
        Fail "Database $Database is not a clean baseline; business tables contain rows: $nonEmpty"
    }
    $tableCount = [int](Get-DbScalar $Database "SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ($allowList)")
    Write-Host ("  {0,-24} {1} table(s) verified empty" -f $Database, $tableCount)
}

function Validate-SeedData {
    Write-Section "Validate clean tester baseline"
    $counts = Get-SeedCounts
    $values = $counts -split '\|'
    if ($values.Count -lt 8) { Fail "Could not read baseline counts: $counts" }
    $checks = @(
        @("centres", [int]$values[0], 0),
        @("equipment", [int]$values[1], 0),
        @("tickets", [int]$values[2], 0),
        @("materials", [int]$values[3], 0),
        @("inventory transactions", [int]$values[4], 0),
        @("change requests", [int]$values[5], 0),
        @("users", [int]$values[6], 7),
        @("roles", [int]$values[7], 7)
    )
    foreach ($check in $checks) {
        if ($check[1] -ne $check[2]) {
            Fail ("Clean baseline mismatch: expected {0} {1}, found {2}." -f $check[2], $check[0], $check[1])
        }
        Write-Host ("  {0,-24} {1}" -f $check[0], $check[1])
    }

    $accountsRole = [int](Get-DbScalar "anita" "SELECT count(*) FROM roles WHERE code = 'accounts'")
    if ($accountsRole -lt 1) {
        Fail "Reference role 'accounts' is missing (T14 commercial approver role)."
    }

    $serviceTypeCount = [int](Get-DbScalar "anita" "SELECT count(*) FROM service_types")
    if ($serviceTypeCount -ne 6) {
        Fail ("Clean baseline mismatch: expected 6 service types, found {0}." -f $serviceTypeCount)
    }
    Write-Host ("  {0,-24} {1}" -f "service types", $serviceTypeCount)

    $userRoleCount = [int](Get-DbScalar "anita" "SELECT count(*) FROM user_roles")
    if ($userRoleCount -ne 7) {
        Fail ("Clean baseline mismatch: expected exactly 7 user role links (one role per dev account), found {0}." -f $userRoleCount)
    }
    Write-Host ("  {0,-24} {1}" -f "user roles", $userRoleCount)

    $quotationRules = [int](Get-DbScalar "anita" "SELECT count(*) FROM approval_rules WHERE scope = 'quotation' AND active AND approver_role = 'accounts'")
    if ($quotationRules -lt 1) {
        Fail "No active quotation approval rule targeting accounts (T14 migration 0052)."
    }
    Write-Host ("  {0,-24} {1}" -f "quotation rules", $quotationRules)

    # Exhaustive check: every non-reference table is empty in both databases.
    # (anita_test is seeded by init-db only with roles, service types, the
    # quotation rule and the env admin account, all of which are allow-listed.)
    Assert-EmptyBusinessTables "anita"
    Assert-EmptyBusinessTables "anita_test"

    Write-Info "Clean tester baseline verified: 7 single-role dev accounts, 0 centres, 0 materials, 0 inventory, 0 operational data"
}

function Seed-Data {
    Write-Section "Clean baseline accounts (no demo data)"
    Write-Info "Skipping seed-demo: no centres, materials, equipment, tickets or inventory will be created"
    Seed-Users
    Validate-Databases
    Validate-SeedData
    Test-Users
    Validate-FeatureEndpoints
}

function Test-Login([string]$Role, [string]$Phone, [string]$Password) {
    $body = @{ phone = $Phone; password = $Password } | ConvertTo-Json -Compress
    try {
        $null = Invoke-RestMethod -Uri "http://127.0.0.1:18010/v1/auth/login" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 10
    } catch {
        Fail "Login verification failed for $Role ($Phone): $($_.Exception.Message)"
    }
    Write-Info "$Role login verified"
}

function Test-Users {
    Write-Section "Login verification"
    Test-Login "system_admin" $script:AdminPhone $script:AdminPassword
    Test-Login "field_visitor" $FieldPhone $FieldPassword
    Test-Login "reporting_manager" $ManagerPhone $ManagerPassword
    Test-Login "master_data_admin" $MasterPhone $MasterPassword
    Test-Login "inventory_user" $InventoryPhone $InventoryPassword
    Test-Login "website_admin" $WebsitePhone $WebsitePassword
    Test-Login "accounts" $AccountsPhone $AccountsPassword
}

function Invoke-ApiGet([string]$Path, [string]$Token) {
    $headers = @{ Authorization = "Bearer $Token" }
    return Invoke-RestMethod -Uri ("http://127.0.0.1:18010" + $Path) -Method Get -Headers $headers -TimeoutSec 10
}

function Get-ApiListCount($Value) {
    if ($null -eq $Value) { return 0 }
    if ($Value.PSObject.Properties.Name -contains "items") {
        if ($null -eq $Value.items) { return 0 }
        return @($Value.items | ForEach-Object { $_ }).Count
    }
    if ($Value -is [System.Array]) { return $Value.Count }
    return 1
}

function Validate-FeatureEndpoints {
    Write-Section "Validate new API surfaces"
    $body = @{ phone = $script:AdminPhone; password = $script:AdminPassword } | ConvertTo-Json -Compress
    try {
        $login = Invoke-RestMethod -Uri "http://127.0.0.1:18010/v1/auth/login" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 10
    } catch {
        Fail "Admin login failed during feature validation: $($_.Exception.Message)"
    }
    $token = $login.access_token
    if (-not $token) { Fail "Admin login returned no access token." }

    # The dev backend exposes /openapi.json. Confirm the new IAM, report,
    # export, material-image and model-review routes are actually served.
    try {
        $spec = Invoke-RestMethod -Uri "http://127.0.0.1:18010/openapi.json" -Method Get -TimeoutSec 15
    } catch {
        Fail "Could not read /openapi.json: $($_.Exception.Message)"
    }
    $paths = @($spec.paths.PSObject.Properties | ForEach-Object { $_.Name })
    foreach ($path in @(
        "/v1/users", "/v1/teams", "/v1/admin/config", "/v1/admin/tax-profile",
        "/v1/reports/visits", "/v1/reports/materials",
        "/v1/exports/visits", "/v1/exports/materials",
        "/v1/materials/{material_id}/image",
        "/v1/equipment/{equipment_id}/model-review",
        "/v1/service-catalogue",
        "/v1/approval-rules",
        "/v1/quotations/{quotation_id}/verify-stock",
        "/v1/quotations/{quotation_id}/send-for-acceptance",
        "/v1/releases", "/v1/releases/{release_id}/reverse",
        "/v1/tickets/{ticket_id}/materials/{transaction_id}/evidence"
    )) {
        if ($paths -notcontains $path) { Fail "OpenAPI schema is missing path $path." }
    }
    Write-Info "OpenAPI includes current admin, commercial, release, report, export, material-image, model-review and replacement-evidence paths"

    $users = Invoke-ApiGet "/v1/users?limit=200" $token
    if (-not ($users | Where-Object { $_.phone -eq $script:AdminPhone })) {
        Fail "GET /v1/users did not include the seeded system admin."
    }
    if (-not ($users | Where-Object { $_.phone -eq $AccountsPhone })) {
        Fail "GET /v1/users did not include the seeded accounts user."
    }
    if ($users.Count -ne 7) {
        Fail "Clean baseline expected 7 dev accounts, found $($users.Count)."
    }
    Write-Info ("GET /v1/users: {0} account(s)" -f $users.Count)

    $null = Invoke-ApiGet "/v1/teams" $token
    Write-Info "GET /v1/teams: ok"

    $config = Invoke-ApiGet "/v1/admin/config" $token
    if ($config.runtime_editable -ne $false) {
        Fail "GET /v1/admin/config must report runtime_editable=false."
    }
    if (-not $config.mandatory_centre_fields -or $config.mandatory_centre_fields.Count -lt 1) {
        Fail "GET /v1/admin/config returned no mandatory centre fields."
    }
    $templateKeys = @($config.notification_template_keys)
    if (($templateKeys -notcontains "submission_received") -or ($templateKeys -notcontains "verification_failed")) {
        Fail "GET /v1/admin/config is missing the new notification templates."
    }
    Write-Info ("GET /v1/admin/config: {0} mandatory field(s), {1} notification template(s)" -f $config.mandatory_centre_fields.Count, $templateKeys.Count)

    $taxProfile = Invoke-ApiGet "/v1/admin/tax-profile" $token
    if (-not ($taxProfile.PSObject.Properties.Name -contains "state_code")) {
        Fail "GET /v1/admin/tax-profile did not return the tax profile shape."
    }
    Write-Info "GET /v1/admin/tax-profile: ok"

    $serviceCatalogue = Invoke-ApiGet "/v1/service-catalogue?include_inactive=true" $token
    if ($serviceCatalogue.Count -ne 0) {
        Fail "Clean baseline expected 0 service catalogue rows, found $($serviceCatalogue.Count)."
    }
    Write-Info "GET /v1/service-catalogue: 0 service(s) (clean baseline)"

    $quotationRules = Invoke-ApiGet "/v1/approval-rules?scope=quotation&active_only=true" $token
    if (-not ($quotationRules | Where-Object { $_.approver_role -eq "accounts" })) {
        Fail "No active quotation approval rule targets accounts (T14 migration 0052); configure one before using quotations."
    }
    Write-Info ("GET /v1/approval-rules: {0} active quotation rule(s)" -f $quotationRules.Count)

    $serviceTypes = Invoke-ApiGet "/v1/service-types?include_inactive=true" $token
    foreach ($code in @("amc", "preventive", "breakdown")) {
        if (-not ($serviceTypes | Where-Object { $_.code -eq $code })) {
            Fail "Reference service type '$code' is missing."
        }
    }
    Write-Info ("GET /v1/service-types: {0} type(s)" -f $serviceTypes.Count)

    $models = Invoke-ApiGet "/v1/models?limit=200" $token
    if ($models.Count -ne 0) {
        Fail "Clean baseline expected 0 models, found $($models.Count)."
    }
    Write-Info "GET /v1/models: 0 model(s) (clean baseline)"

    $pending = Invoke-ApiGet "/v1/equipment?model_review_state=pending&limit=1" $token
    if (-not ($pending.PSObject.Properties.Name -contains "items")) {
        Fail "GET /v1/equipment model-review filter returned no items list."
    }
    if ((Get-ApiListCount $pending) -ne 0) {
        Fail "Clean baseline expected 0 pending equipment rows."
    }
    Write-Info "GET /v1/equipment?model_review_state=pending: 0 row(s) (clean baseline)"

    $visits = Invoke-ApiGet "/v1/reports/visits?limit=100" $token
    if (-not ($visits.PSObject.Properties.Name -contains "items")) {
        Fail "GET /v1/reports/visits returned no items list."
    }
    if ((Get-ApiListCount $visits) -ne 0) {
        Fail "Clean baseline expected 0 visit rows, found $(Get-ApiListCount $visits)."
    }
    Write-Info "GET /v1/reports/visits: 0 row(s) (clean baseline)"

    $export = Invoke-ApiGet "/v1/exports/visits?format=json" $token
    if (-not ($export.PSObject.Properties.Name -contains "row_count") -or [int]$export.row_count -ne 0) {
        Fail "Clean baseline expected 0 exported visit rows."
    }
    Write-Info "GET /v1/exports/visits (JSON): 0 row(s) (clean baseline)"

    $materials = Invoke-ApiGet "/v1/materials?limit=200&include_inactive=true" $token
    if ((Get-ApiListCount $materials) -ne 0) {
        Fail "Clean baseline expected 0 materials, found $(Get-ApiListCount $materials)."
    }
    Write-Info "GET /v1/materials: 0 material(s) (clean baseline)"

    $stockLocations = Invoke-ApiGet "/v1/stock-locations?include_inactive=true" $token
    if ((Get-ApiListCount $stockLocations) -ne 0) {
        Fail "Clean baseline expected 0 stock locations, found $(Get-ApiListCount $stockLocations)."
    }
    Write-Info "GET /v1/stock-locations: 0 location(s) (clean baseline)"

    $centres = Invoke-ApiGet "/v1/centres?limit=200" $token
    if ((Get-ApiListCount $centres) -ne 0) {
        Fail "Clean baseline expected 0 centres, found $(Get-ApiListCount $centres)."
    }
    Write-Info "GET /v1/centres: 0 centre(s) (clean baseline)"

    $transactions = Invoke-ApiGet "/v1/inventory/transactions?limit=50" $token
    if ((Get-ApiListCount $transactions) -ne 0) {
        Fail "Clean baseline expected 0 inventory transactions, found $(Get-ApiListCount $transactions)."
    }
    Write-Info "GET /v1/inventory/transactions: 0 row(s) (clean baseline)"
}

function Show-Summary {
    Write-Section "Ready"
    if (-not $SkipDocker) {
        Write-Host "Dashboard:       http://127.0.0.1:3000"
        Write-Host "Backend API:     http://127.0.0.1:18010/docs"
        Write-Host "Health:          http://127.0.0.1:18010/health"
        if ($PublicTunnelUrl) {
            Write-Host "Public tunnel:   $PublicTunnelUrl"
            Write-Host "Public API docs: $PublicTunnelUrl/docs"
        }
        Write-Host "PostgreSQL:      127.0.0.1:55432  (database anita / anita_test, user anita)"
        Write-Host "Android emulator server URL: http://10.0.2.2:18010"
        Write-Host "Physical device: adb reverse tcp:18010 tcp:18010, then http://127.0.0.1:18010"
        Write-Host "New areas:       /commercial, /commercial/approvals, /commercial/finance-export, /inventory, /equipment/review, /reports"
        Write-Host "Admin (scoped):  /admin/users, /admin/teams, /admin/models, /admin/service-types, /admin/services, /admin/config"
        Write-Host ""
        Write-Host "Clean tester baseline (v1):" -ForegroundColor Cyan
        Write-Host "  centres=0  materials=0  stock locations=0  inventory transactions=0"
        Write-Host "  equipment=0  models=0  tickets=0  quotations=0  purchase orders=0  holds=0  transfers=0  cycle counts=0"
        Write-Host "  Only reference data (roles, service types, default quotation approval rule) and the 7 dev accounts below exist."
        Write-Host "  Every business table is verified empty in both anita and anita_test."
        Write-Host ""
        Write-Host "Dev accounts (dev-only; change before sharing)" -ForegroundColor Cyan
        Write-Host ("{0,-20} {1,-20} {2}" -f "Role", "Phone", "Password")
        Write-Host ("{0,-20} {1,-20} {2}" -f "----", "-----", "--------")
        Write-Host ("{0,-20} {1,-20} {2}" -f "system_admin", $script:AdminPhone, $script:AdminPassword)
        Write-Host ("{0,-20} {1,-20} {2}" -f "field_visitor", $FieldPhone, $FieldPassword)
        Write-Host ("{0,-20} {1,-20} {2}" -f "reporting_manager", $ManagerPhone, $ManagerPassword)
        Write-Host ("{0,-20} {1,-20} {2}" -f "master_data_admin", $MasterPhone, $MasterPassword)
        Write-Host ("{0,-20} {1,-20} {2}" -f "inventory_user", $InventoryPhone, $InventoryPassword)
        Write-Host ("{0,-20} {1,-20} {2}" -f "website_admin", $WebsitePhone, $WebsitePassword)
        Write-Host ("{0,-20} {1,-20} {2}" -f "accounts", $AccountsPhone, $AccountsPassword)
    } else {
        Write-Warn "Docker setup skipped. The stack and accounts were not changed."
    }
    if (-not $SkipAndroid) {
        Write-Host ""
        Write-Host "Android SDK:     $script:SdkRoot"
        Write-Host "Open the project: $AndroidDir"
        Write-Host "Build again:      cd android; .\gradlew.bat :app:assembleDebug"
    } else {
        Write-Warn "Android setup skipped."
    }
    Write-Host ""
    Write-Host "Dev-only note: local HTTP, dev credentials, development AV scanner and"
    Write-Host "host Ollama. Do not treat this stack as staging or production evidence."
}

# ---------------------------------------------------------------------------
# Main flow
# ---------------------------------------------------------------------------
Show-MachineReport
Show-SoftwareReport
if ($Check) {
    Check-Readiness
    exit 0
}

Install-BasePrereqs
Validate-BasePrereqs
Initialize-BackendVenv

if (-not $SkipAndroid) {
    Ensure-Java
    Validate-Java
}

if (-not $SkipDocker) {
    Ensure-Docker
    Validate-Docker
}

if (-not $SkipAndroid) {
    Ensure-AndroidSdk
    Validate-AndroidSdk
    Set-AndroidEnvironment
    Validate-AndroidProject
}

if (-not $SkipDocker) {
    Ensure-EnvFile
    Install-DockerStack
    Validate-Stack
    New-Databases
    Validate-Databases
    Seed-Data
    Validate-Stack
}

if ((-not $SkipAndroid) -and (-not $SkipAndroidBuild)) {
    Build-Android
    Validate-AndroidBuild
}

Show-Summary
