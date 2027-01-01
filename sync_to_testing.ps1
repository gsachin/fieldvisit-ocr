#Requires -Version 5.1
<#
.SYNOPSIS
  Sync updated files from this dev repo to the independent testing instance.

.DESCRIPTION
  Mirrors the working tree (committed + uncommitted dev changes) of the source
  directories needed to build and run the testing stack into
  D:\Guruji\fieldvisit-ocr-testing:

    backend\                            -> testing\backend\
    dashboard\                          -> testing\dashboard\
    deploy\local\docker-compose.dev.yml -> testing\deploy\local\
    deploy\local\.env.example           -> testing\deploy\local\
    android\ (optional, -IncludeAndroid)

  Build/runtime artifacts and local data are excluded (see the exclude lists
  in the script). The testing-only folder `_testing\` (testing .env, compose
  override, setup script) is never touched.

  The testing instance has its own compose project (anita-testing), its own
  PostgreSQL container/volume, its own attachments volume, its own image tags
  and its own ports, so the dev stack (anita-dev on 3000/18010/55432) is not
  affected and both can run at the same time.

.PARAMETER TestingRoot
  Testing instance folder. Default: D:\Guruji\fieldvisit-ocr-testing

.PARAMETER DryRun
  Show what would be copied/deleted without changing anything.

.PARAMETER Rebuild
  After copying, run testing\_testing\setup-testing.ps1 -Yes to rebuild the
  changed testing images, restart the testing stack and validate it.

.PARAMETER IncludeAndroid
  Also sync android\ source (excludes .gradle, build, local.properties).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\sync_to_testing.ps1 -DryRun

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\sync_to_testing.ps1

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\sync_to_testing.ps1 -Rebuild
#>
[CmdletBinding()]
param(
    [string]$TestingRoot = "D:\Guruji\fieldvisit-ocr-testing",
    [switch]$DryRun,
    [switch]$Rebuild,
    [switch]$IncludeAndroid
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$DevRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$TestingRoot = [System.IO.Path]::GetFullPath($TestingRoot)
$TestingRoot = $TestingRoot.TrimEnd('\')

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

function Test-PathInside([string]$Child, [string]$Parent) {
    $c = $Child.TrimEnd('\') + '\'
    $p = $Parent.TrimEnd('\') + '\'
    return $c.StartsWith($p, [System.StringComparison]::OrdinalIgnoreCase)
}

function Invoke-RobocopyMirror {
    param(
        [string]$Label,
        [string]$Source,
        [string]$Destination,
        [string[]]$ExcludeDirs,
        [string[]]$ExcludeFiles
    )
    if (-not (Test-Path $Source)) { Fail "Source directory not found: $Source" }
    if (-not (Test-Path $Destination)) {
        New-Item -ItemType Directory -Path $Destination -Force | Out-Null
    }
    $rcArgs = @($Source, $Destination, "/MIR", "/R:2", "/W:1", "/NP")
    if ($DryRun) { $rcArgs += "/L" }
    $rcArgs += "/XD"
    foreach ($dir in $ExcludeDirs) { $rcArgs += $dir }
    if ($ExcludeFiles.Count -gt 0) {
        $rcArgs += "/XF"
        foreach ($file in $ExcludeFiles) { $rcArgs += $file }
    }
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = (& robocopy @rcArgs 2>&1 | Out-String)
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $old
    }
    if ($code -ge 8) {
        Fail ("robocopy failed for {0} (exit code {1}):`n{2}" -f $Label, $code, $output.Trim())
    }
    $changed = 0
    $lines = @()
    foreach ($raw in ($output -split "`r?`n")) {
        $line = $raw.TrimEnd()
        if ($line -match '^\s*(New File|Newer|Older|Changed|New Dir|\*EXTRA File|\*EXTRA Dir)\s') {
            $changed++
            $lines += ("  {0}" -f $line.Trim())
        }
    }
    $counts = @()
    foreach ($raw in ($output -split "`r?`n")) {
        if ($raw -match '^\s*(Files|Dirs|Bytes)\s*:\s*(.+)$') {
            $counts += ("{0}: {1}" -f $Matches[1], ($Matches[2] -replace '\s+', ' ').Trim())
        }
    }
    $mode = if ($DryRun) { "dry-run" } else { "synced" }
    if ($changed -eq 0) {
        Write-Info ("{0}: {1}; no changes" -f $Label, $mode)
    } else {
        Write-Info ("{0}: {1}; {2} change(s)" -f $Label, $mode, $changed)
    }
    foreach ($line in $lines) { Write-Host $line }
    foreach ($c in $counts) { Write-Host ("  {0}" -f $c) }
}

function Copy-SyncedFile {
    param([string]$RelativePath)
    $src = Join-Path $DevRoot $RelativePath
    $dst = Join-Path $TestingRoot $RelativePath
    if (-not (Test-Path $src)) { Fail "Source file not found: $src" }
    $dstDir = Split-Path -Parent $dst
    if (-not (Test-Path $dstDir)) {
        New-Item -ItemType Directory -Path $dstDir -Force | Out-Null
    }
    if (Test-Path $dst) {
        $srcHash = (Get-FileHash -Path $src -Algorithm SHA256).Hash
        $dstHash = (Get-FileHash -Path $dst -Algorithm SHA256).Hash
        if ($srcHash -eq $dstHash) {
            Write-Host ("  [same] {0}" -f $RelativePath)
            return
        }
    }
    if ($DryRun) {
        Write-Host ("  [dry-run] would copy {0}" -f $RelativePath)
        return
    }
    Copy-Item -Path $src -Destination $dst -Force
    Write-Info ("Copied {0}" -f $RelativePath)
}

# ---------------------------------------------------------------------------
# Guards
# ---------------------------------------------------------------------------
if ((Test-PathInside $TestingRoot $DevRoot) -or (Test-PathInside $DevRoot $TestingRoot)) {
    Fail "TestingRoot ($TestingRoot) must be outside the dev repo ($DevRoot)."
}
foreach ($required in @("backend", "dashboard", "deploy\local\docker-compose.dev.yml", "deploy\local\.env.example")) {
    if (-not (Test-Path (Join-Path $DevRoot $required))) {
        Fail "Required dev source is missing: $(Join-Path $DevRoot $required)"
    }
}
if (-not (Test-Path $TestingRoot)) {
    Write-Warn "TestingRoot does not exist yet; it will be created: $TestingRoot"
}

Write-Section "Sync dev -> testing"
Write-Host ("Dev root:     {0}" -f $DevRoot)
Write-Host ("Testing root: {0}" -f $TestingRoot)
if ($DryRun) { Write-Warn "Dry run: no files will be changed" }

# ---------------------------------------------------------------------------
# Source mirrors
# ---------------------------------------------------------------------------
Invoke-RobocopyMirror `
    -Label "backend" `
    -Source (Join-Path $DevRoot "backend") `
    -Destination (Join-Path $TestingRoot "backend") `
    -ExcludeDirs @(".venv", "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache", "data", "tmp") `
    -ExcludeFiles @("*.pyc", "*.pyo", ".env")

Invoke-RobocopyMirror `
    -Label "dashboard" `
    -Source (Join-Path $DevRoot "dashboard") `
    -Destination (Join-Path $TestingRoot "dashboard") `
    -ExcludeDirs @("node_modules", ".next", "out", "coverage", "test-results", ".e2e-auth", ".turbo", "playwright-report", ".vercel") `
    -ExcludeFiles @("tsconfig.tsbuildinfo", ".env", ".env.local")

if ($IncludeAndroid) {
    Invoke-RobocopyMirror `
        -Label "android" `
        -Source (Join-Path $DevRoot "android") `
        -Destination (Join-Path $TestingRoot "android") `
        -ExcludeDirs @(".gradle", "build", ".idea", ".cxx", ".kotlin", "captures") `
        -ExcludeFiles @("local.properties", ".env")
}

# ---------------------------------------------------------------------------
# Individual files (compose base + env reference; never the dev .env)
# ---------------------------------------------------------------------------
Write-Section "Compose files"
Copy-SyncedFile "deploy\local\docker-compose.dev.yml"
Copy-SyncedFile "deploy\local\.env.example"

$setupScript = Join-Path $TestingRoot "_testing\setup-testing.ps1"
if (-not (Test-Path $setupScript)) {
    Write-Warn "Testing setup script not found: $setupScript"
}

if ($DryRun) {
    Write-Section "Dry run complete"
    Write-Host "No files were changed. Run without -DryRun to sync."
    if ($Rebuild) {
        Write-Warn "-Rebuild is skipped during -DryRun."
    }
    exit 0
}

Write-Section "Sync complete"
Write-Info "Testing source updated from dev (testing _testing\ config and database untouched)"

if ($Rebuild) {
    if (-not (Test-Path $setupScript)) {
        Fail "Cannot rebuild: missing $setupScript"
    }
    Write-Section "Rebuild and restart testing stack"
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $setupScript -Yes
    if ($LASTEXITCODE -ne 0) {
        Fail ("Testing setup failed with exit code {0}." -f $LASTEXITCODE)
    }
} else {
    Write-Host "Start/update the testing stack with:"
    Write-Host ("  powershell -ExecutionPolicy Bypass -File `"{0}`" -Yes" -f $setupScript)
    Write-Host "Or re-run this script with -Rebuild to sync and restart in one step."
}
