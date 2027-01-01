#Requires -Version 5.1
<#
.SYNOPSIS
  Manage Cloudflare quick tunnels for the DEV stack (dashboard 3000, backend 18010, PostgreSQL 55432).

.DESCRIPTION
  Starts three Cloudflare quick tunnels, one per port:

    dashboard   http://127.0.0.1:3000  -> https://<...>.trycloudflare.com  (PUBLIC_DASHBOARD_URL)
    backend     http://127.0.0.1:18010 -> https://<...>.trycloudflare.com  (PUBLIC_BACKEND_URL)
    PostgreSQL  tcp://127.0.0.1:55432  -> https://<...>.trycloudflare.com  (DB_TUNNEL_URL)

  The generated URLs are written into deploy/local/.env and printed, so
  db-connect.ps1 uses DB_TUNNEL_URL by default (through cloudflared access tcp)
  and the dev setup summary shows the public dashboard/API URLs.

  Quick-tunnel URLs change on every start. Re-run this script (or -Restart)
  and deploy/local/.env is updated with the new URLs. -Stop stops the managed
  tunnels and removes the PUBLIC_*_URL / DB_TUNNEL_URL entries.
  dev_setup_seed.ps1 starts/refreshes these tunnels automatically unless it is
  run with -SkipTunnels.

  SECURITY: quick tunnel URLs are public and unauthenticated. Stop the tunnels
  with -Stop when they are not needed.

.PARAMETER Stop
  Stop the managed dev tunnels and remove PUBLIC_DASHBOARD_URL,
  PUBLIC_BACKEND_URL and DB_TUNNEL_URL from deploy/local/.env.

.PARAMETER Restart
  Stop the managed tunnels (if any) and start fresh ones with new URLs.

.PARAMETER Status
  Report only: PIDs, URLs, env entries and reachability.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\tunnels.ps1

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\tunnels.ps1 -Status

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\tunnels.ps1 -Stop

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\tunnels.ps1 -Restart
#>
[CmdletBinding()]
param(
    [switch]$Stop,
    [switch]$Restart,
    [switch]$Status
)

$ErrorActionPreference = "Stop"

$RootDir = $PSScriptRoot
$ComposeDir = Join-Path $RootDir "deploy\local"
$EnvFile = Join-Path $ComposeDir ".env"
$StateDir = Join-Path $ComposeDir ".tunnels"

$Targets = @(
    @{ Name = "dashboard"; Label = "Dev dashboard"; Kind = "http"; Origin = "http://127.0.0.1:3000"; Port = 3000; EnvKey = "PUBLIC_DASHBOARD_URL"; CheckPath = "/login" },
    @{ Name = "backend"; Label = "Dev backend API"; Kind = "http"; Origin = "http://127.0.0.1:18010"; Port = 18010; EnvKey = "PUBLIC_BACKEND_URL"; CheckPath = "/health" },
    @{ Name = "postgres"; Label = "Dev PostgreSQL"; Kind = "tcp"; Origin = "tcp://127.0.0.1:55432"; Port = 55432; EnvKey = "DB_TUNNEL_URL"; CheckPath = "" }
)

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

function Get-EnvValue([string]$Path, [string]$Key) {
    if (-not (Test-Path $Path)) { return "" }
    $line = Get-Content $Path | Where-Object { $_ -match ("^" + [regex]::Escape($Key) + "=") } | Select-Object -Last 1
    if (-not $line) { return "" }
    $value = $line.Substring($line.IndexOf("=") + 1).Trim()
    if ($value.StartsWith('"') -and $value.EndsWith('"') -and $value.Length -ge 2) {
        $value = $value.Substring(1, $value.Length - 2)
    }
    return $value
}

function Set-EnvValue([string]$Path, [string]$Key, [string]$Value) {
    if (-not (Test-Path $Path)) { Fail "Missing $Path" }
    $lines = @(Get-Content $Path)
    $active = "$Key=$Value"
    $replaced = $false
    $out = @()
    foreach ($line in $lines) {
        if ($line -match ('^\s*' + [regex]::Escape($Key) + '\s*=')) {
            if (-not $replaced) {
                $out += $active
                $replaced = $true
            }
            continue
        }
        $out += $line
    }
    if (-not $replaced) {
        $out += ""
        $out += $active
    }
    Set-Content -Path $Path -Value $out -Encoding ASCII
}

function Remove-EnvValue([string]$Path, [string]$Key) {
    if (-not (Test-Path $Path)) { return }
    $lines = @(Get-Content $Path)
    $out = @()
    foreach ($line in $lines) {
        if ($line -match ('^\s*' + [regex]::Escape($Key) + '\s*=')) { continue }
        $out += $line
    }
    Set-Content -Path $Path -Value $out -Encoding ASCII
}

function Get-StateFile([string]$Name, [string]$Suffix) {
    return (Join-Path $StateDir (".$Name." + $Suffix))
}

function Get-TunnelProcess([string]$Name) {
    $pidFile = Get-StateFile $Name "pid"
    if (-not (Test-Path $pidFile)) { return $null }
    $raw = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if (-not $raw -or $raw -notmatch '^\d+$') { return $null }
    $proc = Get-Process -Id ([int]$raw) -ErrorAction SilentlyContinue
    if (-not $proc) { return $null }
    if ($proc.ProcessName -notmatch '^cloudflared') { return $null }
    return $proc
}

function Get-TunnelUrl([string]$Name) {
    $urlFile = Get-StateFile $Name "url"
    if (-not (Test-Path $urlFile)) { return "" }
    return ((Get-Content $urlFile -ErrorAction SilentlyContinue | Select-Object -First 1) + "").Trim()
}

function Test-LocalPortListening([int]$Port) {
    try {
        $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop | Select-Object -First 1
        return [bool]$conn
    } catch {
        return $false
    }
}

# Find an already-running cloudflared quick tunnel for the same local origin
# (even one started outside this script) and read its URL from its metrics
# endpoint, so existing tunnels are reused instead of recreated.
function Get-ExistingTunnel([string]$Origin) {
    $procs = @()
    try {
        $procs = @(Get-CimInstance Win32_Process -Filter "name='cloudflared.exe'" -ErrorAction Stop | Where-Object {
            $_.CommandLine -and ($_.CommandLine.IndexOf($Origin, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
        })
    } catch {
        return $null
    }
    foreach ($p in $procs) {
        $ports = @()
        try {
            $ports = @(Get-NetTCPConnection -State Listen -OwningProcess $p.ProcessId -ErrorAction Stop | Select-Object -ExpandProperty LocalPort)
        } catch { }
        foreach ($port in $ports) {
            try {
                $resp = Invoke-RestMethod -Uri ("http://127.0.0.1:{0}/quicktunnel" -f $port) -TimeoutSec 3 -ErrorAction Stop
                if ($resp -and $resp.hostname) {
                    return [pscustomobject]@{ Url = "https://" + [string]$resp.hostname; Pid = [int]$p.ProcessId }
                }
            } catch { }
        }
    }
    return $null
}

function Test-PublicUrl([string]$Url, [string]$Path) {
    if (-not $Url -or -not $Path) { return "n/a" }
    try {
        $resp = Invoke-WebRequest -Uri ($Url.TrimEnd('/') + $Path) -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
        return ("HTTP " + [int]$resp.StatusCode)
    } catch {
        $response = $_.Exception.Response
        if ($response) {
            try { return ("HTTP " + [int]$response.StatusCode) } catch { }
        }
        return "unreachable"
    }
}

function Stop-One($Target, [bool]$ClearEnv) {
    $name = $Target.Name
    $proc = Get-TunnelProcess $name
    if ($proc) {
        try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch { }
        try { $proc.WaitForExit(3000) | Out-Null } catch { }
        Write-Info ("Stopped {0} tunnel (PID {1})" -f $Target.Label, $proc.Id)
    } else {
        Write-Info ("{0} tunnel is not running" -f $Target.Label)
    }
    Remove-Item -Path (Get-StateFile $name "pid"), (Get-StateFile $name "url") -Force -ErrorAction SilentlyContinue
    if ($ClearEnv) {
        Remove-EnvValue $EnvFile $Target.EnvKey
    }
}

function Start-One($Target) {
    $name = $Target.Name
    $proc = Get-TunnelProcess $name
    if ($proc) {
        $existingUrl = Get-TunnelUrl $name
        if ($existingUrl) { Set-EnvValue $EnvFile $Target.EnvKey $existingUrl }
        Write-Info ("{0} tunnel already running (PID {1}): {2}" -f $Target.Label, $proc.Id, $existingUrl)
        return
    }
    $existing = Get-ExistingTunnel $Target.Origin
    if ($existing) {
        if (-not (Test-Path $StateDir)) { New-Item -ItemType Directory -Path $StateDir -Force | Out-Null }
        Set-Content -Path (Get-StateFile $name "url") -Value $existing.Url -Encoding ASCII
        Set-EnvValue $EnvFile $Target.EnvKey $existing.Url
        Write-Info ("{0} tunnel already running (PID {1}, existing): {2}" -f $Target.Label, $existing.Pid, $existing.Url)
        return
    }
    if (-not (Test-LocalPortListening $Target.Port)) {
        Fail ("Local port {0} for {1} is not listening. Start the dev stack first." -f $Target.Port, $Target.Label)
    }
    if (-not (Test-Path $StateDir)) { New-Item -ItemType Directory -Path $StateDir -Force | Out-Null }
    $pidFile = Get-StateFile $name "pid"
    $urlFile = Get-StateFile $name "url"
    $logFile = Get-StateFile $name "log"
    Remove-Item -Path $pidFile, $urlFile, $logFile -Force -ErrorAction SilentlyContinue

    Write-Host ("Starting Cloudflare quick tunnel for {0}: {1}" -f $Target.Label, $Target.Origin)
    $p = Start-Process -FilePath "cloudflared.exe" -ArgumentList @("tunnel", "--url", $Target.Origin, "--no-autoupdate", "--logfile", $logFile) -PassThru -WindowStyle Hidden
    Set-Content -Path $pidFile -Value ([string]$p.Id) -Encoding ASCII

    $url = ""
    for ($i = 0; $i -lt 60; $i++) {
        if ($p.HasExited) { break }
        if (Test-Path $logFile) {
            $text = Get-Content -Path $logFile -Raw -ErrorAction SilentlyContinue
            if ($text -match 'https://[a-z0-9-]+\.trycloudflare\.com') {
                $url = $Matches[0]
                break
            }
        }
        Start-Sleep -Milliseconds 500
    }
    if (-not $url) {
        if ($p -and -not $p.HasExited) {
            try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch { }
        }
        Remove-Item -Path $pidFile, $urlFile -Force -ErrorAction SilentlyContinue
        $tail = ""
        if (Test-Path $logFile) { $tail = ((Get-Content -Path $logFile -Tail 10 -ErrorAction SilentlyContinue) -join "`n") }
        Fail ("cloudflared did not produce a quick tunnel URL for {0}. {1}" -f $Target.Label, $tail)
    }
    Set-Content -Path $urlFile -Value $url -Encoding ASCII
    Set-EnvValue $EnvFile $Target.EnvKey $url

    if ($Target.Kind -eq "http") {
        $check = "unreachable"
        for ($i = 0; $i -lt 10; $i++) {
            $check = Test-PublicUrl $url $Target.CheckPath
            if ($check -match '^HTTP \d+') { break }
            Start-Sleep -Seconds 2
        }
        if ($check -match '^HTTP \d+') {
            Write-Info ("{0} tunnel started (PID {1}): {2} [{3} {4}]" -f $Target.Label, $p.Id, $url, $Target.CheckPath, $check)
        } else {
            Write-Warn ("{0} tunnel started (PID {1}): {2} (not reachable yet from this machine)" -f $Target.Label, $p.Id, $url)
        }
    } else {
        Write-Info ("{0} tunnel started (PID {1}): {2}" -f $Target.Label, $p.Id, $url)
    }
    Write-Host ("  {0}={1} saved in deploy\local\.env" -f $Target.EnvKey, $url)
}

function Show-Status {
    foreach ($Target in $Targets) {
        $proc = Get-TunnelProcess $Target.Name
        $url = Get-TunnelUrl $Target.Name
        $envUrl = Get-EnvValue $EnvFile $Target.EnvKey
        $existing = $null
        if (-not $proc) {
            $existing = Get-ExistingTunnel $Target.Origin
        }
        if ($proc) {
            $check = Test-PublicUrl $url $Target.CheckPath
            if ($Target.Kind -eq "http") {
                Write-Info ("{0} tunnel running: PID {1}, URL {2} [{3} {4}]" -f $Target.Label, $proc.Id, $url, $Target.CheckPath, $check)
            } else {
                Write-Info ("{0} tunnel running: PID {1}, URL {2}" -f $Target.Label, $proc.Id, $url)
            }
        } elseif ($existing) {
            Write-Info ("{0} tunnel running (PID {1}, existing): URL {2}" -f $Target.Label, $existing.Pid, $existing.Url)
        } else {
            Write-Warn ("{0} tunnel is not running" -f $Target.Label)
        }
        if ($envUrl) {
            Write-Host ("  {0} in deploy/local/.env: {1}" -f $Target.EnvKey, $envUrl)
        } else {
            Write-Host ("  {0} in deploy/local/.env: (not set)" -f $Target.EnvKey)
        }
        Write-Host ("  Local target: {0}" -f $Target.Origin)
    }
}

if ($Status) {
    Show-Status
    exit 0
}

if ($Stop) {
    foreach ($Target in $Targets) { Stop-One $Target $true }
    exit 0
}

if (-not (Get-Command "cloudflared" -ErrorAction SilentlyContinue)) {
    Fail "cloudflared is not installed or not on PATH."
}

if ($Restart) {
    foreach ($Target in $Targets) { Stop-One $Target $false }
}

foreach ($Target in $Targets) {
    Start-One $Target
}

Write-Host ""
Write-Host "Dev URLs via Cloudflare tunnels:"
Write-Host ("  Dashboard:   {0}" -f (Get-TunnelUrl "dashboard"))
Write-Host ("  Backend API: {0}/docs" -f (Get-TunnelUrl "backend"))
Write-Host ("  SQL tunnel:  {0}  (DB_TUNNEL_URL; db-connect.ps1 uses it by default)" -f (Get-TunnelUrl "postgres"))
Write-Host "Stop the tunnels: .\tunnels.ps1 -Stop"
Write-Host ""
Write-Warn "Quick tunnel URLs are public and unauthenticated. Stop the tunnels when not needed."
