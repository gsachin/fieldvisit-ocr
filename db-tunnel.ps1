#Requires -Version 5.1
<#
.SYNOPSIS
  Manage the Cloudflare quick tunnel exposing the DEV PostgreSQL (127.0.0.1:55432).

.DESCRIPTION
  Starts/resumes `cloudflared tunnel --url tcp://127.0.0.1:55432`, writes the
  generated https://*.trycloudflare.com URL into deploy/local/.env as
  DB_TUNNEL_URL, and prints the URL. Dev db-connect.ps1 then connects through
  that tunnel by default (remote SQL) using cloudflared access tcp.

  Existing tunnels are reused, not recreated:
    - a tunnel already tracked in deploy/local/.tunnels (started by this script
      or by tunnels.ps1), or
    - any running cloudflared quick tunnel for tcp://127.0.0.1:55432 started
      outside the scripts (its URL is read from cloudflared's metrics endpoint).

  Quick-tunnel URLs change on every start. Re-run this script (or -Restart) and
  deploy/local/.env is updated with the new URL. -Stop stops the managed
  tunnel and removes DB_TUNNEL_URL so db-connect.ps1 falls back to localhost.

  SECURITY: quick tunnel URLs are public and unauthenticated. Anyone who knows
  the URL can reach the dev database with its dev credentials. Stop the tunnel
  with -Stop when not needed.

.PARAMETER Stop
  Stop the managed dev DB tunnel and remove DB_TUNNEL_URL from deploy/local/.env.

.PARAMETER Restart
  Stop the managed tunnel (if any) and start a fresh one with a new URL.

.PARAMETER Status
  Report only: running state, PID, URL and the DB_TUNNEL_URL entry.

.PARAMETER LocalPort
  Local PostgreSQL port to expose. Default: 55432 (dev postgres).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-tunnel.ps1

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-tunnel.ps1 -Status

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-tunnel.ps1 -Stop

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-tunnel.ps1 -Restart
#>
[CmdletBinding()]
param(
    [switch]$Stop,
    [switch]$Restart,
    [switch]$Status,
    [int]$LocalPort = 55432
)

$ErrorActionPreference = "Stop"

$Here = $PSScriptRoot
$ComposeDir = Join-Path $Here "deploy\local"
$EnvFile = Join-Path $ComposeDir ".env"
$StateDir = Join-Path $ComposeDir ".tunnels"
$Name = "postgres"
$Origin = "tcp://127.0.0.1:$LocalPort"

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

function Set-EnvTunnelUrl([string]$Url) {
    if (-not (Test-Path $EnvFile)) { Fail "Missing $EnvFile" }
    $lines = @(Get-Content $EnvFile)
    $active = "DB_TUNNEL_URL=$Url"
    $replaced = $false
    $out = @()
    foreach ($line in $lines) {
        if ($line -match '^\s*DB_TUNNEL_URL\s*=') {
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
    Set-Content -Path $EnvFile -Value $out -Encoding ASCII
}

function Remove-EnvTunnelUrl {
    if (-not (Test-Path $EnvFile)) { return }
    $lines = @(Get-Content $EnvFile)
    $out = @()
    foreach ($line in $lines) {
        if ($line -match '^\s*DB_TUNNEL_URL\s*=') { continue }
        $out += $line
    }
    Set-Content -Path $EnvFile -Value $out -Encoding ASCII
}

function Get-StateFile([string]$Suffix) {
    return (Join-Path $StateDir (".$Name." + $Suffix))
}

function Get-TunnelProcess {
    $pidFile = Get-StateFile "pid"
    if (-not (Test-Path $pidFile)) { return $null }
    $raw = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if (-not $raw -or $raw -notmatch '^\d+$') { return $null }
    $proc = Get-Process -Id ([int]$raw) -ErrorAction SilentlyContinue
    if (-not $proc) { return $null }
    if ($proc.ProcessName -notmatch '^cloudflared') { return $null }
    return $proc
}

function Get-TunnelUrl {
    $urlFile = Get-StateFile "url"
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
# (even one started outside these scripts) and read its URL from its metrics
# endpoint, so existing tunnels are reused instead of recreated.
function Get-ExistingTunnel([string]$SearchOrigin) {
    $procs = @()
    try {
        $procs = @(Get-CimInstance Win32_Process -Filter "name='cloudflared.exe'" -ErrorAction Stop | Where-Object {
            $_.CommandLine -and ($_.CommandLine.IndexOf($SearchOrigin, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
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

function Stop-Tunnel([bool]$ClearEnv) {
    $proc = Get-TunnelProcess
    if ($proc) {
        try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch { }
        try { $proc.WaitForExit(3000) | Out-Null } catch { }
        Write-Info ("Stopped dev DB tunnel (PID {0})" -f $proc.Id)
    } else {
        Write-Info "No managed dev DB tunnel is running"
    }
    Remove-Item -Path (Get-StateFile "pid"), (Get-StateFile "url") -Force -ErrorAction SilentlyContinue
    if ($ClearEnv) {
        Remove-EnvTunnelUrl
        Write-Info "Removed active DB_TUNNEL_URL from deploy/local/.env (db-connect.ps1 falls back to localhost)"
    }
}

function Show-Status {
    $proc = Get-TunnelProcess
    $url = Get-TunnelUrl
    $envUrl = Get-EnvValue $EnvFile "DB_TUNNEL_URL"
    $existing = $null
    if (-not $proc) {
        $existing = Get-ExistingTunnel $Origin
    }
    if ($proc) {
        Write-Info ("Dev DB tunnel running: PID {0}, URL {1}" -f $proc.Id, $url)
    } elseif ($existing) {
        Write-Info ("Dev DB tunnel running (PID {0}, existing): URL {1}" -f $existing.Pid, $existing.Url)
    } else {
        Write-Warn "Dev DB tunnel is not running"
    }
    if ($envUrl) {
        Write-Host ("DB_TUNNEL_URL in deploy/local/.env: {0}" -f $envUrl)
    } else {
        Write-Host "DB_TUNNEL_URL in deploy/local/.env: (not set; db-connect.ps1 uses localhost)"
    }
    Write-Host ("Local PostgreSQL target: {0}" -f $Origin)
    Write-Host ("Log file: {0}" -f (Get-StateFile "log"))
}

if ($Status) {
    Show-Status
    exit 0
}

if ($Stop) {
    Stop-Tunnel $true
    exit 0
}

if ($Restart) {
    Stop-Tunnel $false
}

$proc = Get-TunnelProcess
if ($proc) {
    $url = Get-TunnelUrl
    if ($url) { Set-EnvTunnelUrl $url }
    Write-Info ("Dev DB tunnel already running (PID {0}): {1}" -f $proc.Id, $url)
    Write-Host "Use -Restart for a new URL, or -Stop to stop it."
    exit 0
}

$existing = Get-ExistingTunnel $Origin
if ($existing) {
    if (-not (Test-Path $StateDir)) { New-Item -ItemType Directory -Path $StateDir -Force | Out-Null }
    Set-Content -Path (Get-StateFile "url") -Value $existing.Url -Encoding ASCII
    Set-EnvTunnelUrl $existing.Url
    Write-Info ("Dev DB tunnel already running (PID {0}, existing): {1}" -f $existing.Pid, $existing.Url)
    Write-Host "  DB_TUNNEL_URL updated in deploy/local/.env"
    exit 0
}

if (-not (Get-Command "cloudflared" -ErrorAction SilentlyContinue)) {
    Fail "cloudflared is not installed or not on PATH."
}
if (-not (Test-LocalPortListening $LocalPort)) {
    Fail "Local port $LocalPort is not listening. Start the dev stack first (dev_setup_seed.ps1)."
}

if (-not (Test-Path $StateDir)) { New-Item -ItemType Directory -Path $StateDir -Force | Out-Null }
$pidFile = Get-StateFile "pid"
$urlFile = Get-StateFile "url"
$logFile = Get-StateFile "log"
Remove-Item -Path $pidFile, $urlFile, $logFile -Force -ErrorAction SilentlyContinue

Write-Host "Starting Cloudflare quick tunnel: $Origin"
$p = Start-Process -FilePath "cloudflared.exe" -ArgumentList @("tunnel", "--url", $Origin, "--no-autoupdate", "--logfile", $logFile) -PassThru -WindowStyle Hidden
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
    Fail ("cloudflared did not produce a quick tunnel URL. {0}" -f $tail)
}

Set-Content -Path $urlFile -Value $url -Encoding ASCII
Set-EnvTunnelUrl $url

Write-Info ("Dev DB tunnel started (PID {0})" -f $p.Id)
Write-Host ("Tunnel URL:   {0}" -f $url)
Write-Host ("Exposes:      {0} (dev postgres)" -f $Origin)
Write-Host "DB_TUNNEL_URL updated in deploy/local/.env"
Write-Host ""
Write-Host "Run SQL through the tunnel (db-connect.ps1 uses DB_TUNNEL_URL by default):"
Write-Host "  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Sql `"SELECT count(*) FROM centres;`""
Write-Host "  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -TunnelUrl `"$url`" -Sql `"SELECT 1;`""
Write-Host "On another machine with cloudflared installed (copy db-connect.ps1):"
Write-Host "  -TunnelUrl `"$url`" -Url `"postgresql://anita:<password>@tunnel/anita`" -Sql `"SELECT 1;`""
Write-Host "Stop the tunnel: .\db-tunnel.ps1 -Stop"
Write-Host ""
Write-Warn "Quick tunnel URLs are public and unauthenticated. Anyone with this URL can reach the dev database with its dev credentials. Stop the tunnel when not needed."
