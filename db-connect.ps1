#Requires -Version 5.1
<#
.SYNOPSIS
  Run SQL against a PostgreSQL database by connection URL / connection string,
  locally or remotely through a Cloudflare tunnel.

.DESCRIPTION
  Connects with psql using a PostgreSQL connection URL (postgresql://...,
  postgres://... or SQLAlchemy's postgresql+psycopg://...) or a key=value
  connection string, and runs SQL. No host psql install is needed.

  Local environments (default when -Url is omitted):
    - _testing\db-connect.ps1 defaults to the TESTING environment (55433)
    - db-connect.ps1 (dev repo) defaults to the DEV environment (55432)
    - URLs for 127.0.0.1:55433 / 55432 run psql inside that stack's postgres
      container.

  Remote environments:
    - -TunnelUrl https://<host> (or -Url https://<host>) opens a local-only
      `cloudflared access tcp` listener to a Cloudflare tunnel that exposes
      PostgreSQL, then runs psql through that listener. Requires cloudflared
      on PATH; for Access-protected tunnels pass -ServiceTokenId /
      -ServiceTokenSecret (or set TUNNEL_SERVICE_TOKEN_ID /
      TUNNEL_SERVICE_TOKEN_SECRET).
      Note: HTTP quick tunnels (cloudflared tunnel --url http://...) only
      forward HTTP and cannot carry PostgreSQL.
    - -Url postgresql://user:pass@<remote-host>:5432/<db> connects directly
      with the postgres:16-alpine psql client image.
    - Set DB_TUNNEL_URL=https://<host> in the environment's .env file to make
      that tunnel the default connection instead of localhost.

  SQL input:
    -Sql "SELECT ..."   run inline SQL and exit
    -File query.sql     run a .sql file and exit
    (neither)           open an interactive psql session (type \q to exit)

  Connection string generation (DEV and TESTING only -- never production):
    -ShowConnectionString  print the DB user/password, local and tunnel
    connection strings (PostgreSQL URI + SQLAlchemy) and the steps to connect
    for the selected -Target environment. Refuses any target other than
    dev/testing.

.PARAMETER Url
  Connection URL or connection string. Examples:
    postgresql://anita:<password>@127.0.0.1:55433/anita
    postgresql+psycopg://anita:<password>@127.0.0.1:55433/anita_test
    https://<cloudflare-tunnel-host>            (uses -Target credentials)
    postgresql://anita:<password>@ignored/<db>  (credentials only, with -TunnelUrl)
    postgresql://anita:<password>@db.example.com:5432/anita (direct remote)
    Host=127.0.0.1;Port=55433;Database=anita;Username=anita;Password=<password>
    host=127.0.0.1 port=55433 dbname=anita user=anita password=<password>

.PARAMETER TunnelUrl
  Cloudflare tunnel URL or hostname (e.g. https://db.example.com). Creates a
  local cloudflared access tcp listener and runs psql through it. Credentials
  and database name come from -Url (if it is a postgresql:// URL) or from the
  -Target environment's .env file and -Database.

.PARAMETER ServiceTokenId
  Cloudflare Access service token id for -TunnelUrl (or
  TUNNEL_SERVICE_TOKEN_ID).

.PARAMETER ServiceTokenSecret
  Cloudflare Access service token secret for -TunnelUrl (or
  TUNNEL_SERVICE_TOKEN_SECRET).

.PARAMETER Target
  Local environment whose credentials/.env and default port to use: dev
  (55432) or testing (55433). Default depends on which copy of the script
  runs.

.PARAMETER Database
  Database name used with -Target. Default: anita (use anita_test for the
  integration-test database).

.PARAMETER Sql
  SQL text to run (may contain several statements).

.PARAMETER File
  Path to a .sql file to run.

.PARAMETER Csv
  Format query output as CSV (psql --csv) for -Sql / -File.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Sql "SELECT count(*) FROM centres;"

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Target dev -Database anita_test -Sql "SELECT 1;"

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Url "postgresql://anita:<password>@127.0.0.1:55433/anita" -Sql "SELECT now();"

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -TunnelUrl "https://db-tunnel.example.com" -Target testing -Sql "SELECT count(*) FROM centres;"

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -TunnelUrl "https://db-tunnel.example.com" -ServiceTokenId $env:CF_ACCESS_CLIENT_ID -ServiceTokenSecret $env:CF_ACCESS_CLIENT_SECRET -Sql "SELECT 1;"

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Target testing -File .\query.sql

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Target testing
  (interactive psql prompt; type \q to exit)
#>
[CmdletBinding()]
param(
    [Alias("ConnectionString", "ConnectionUrl")]
    [string]$Url = "",
    [Alias("PublicUrl", "CloudflareUrl", "TunnelHost")]
    [string]$TunnelUrl = "",
    [string]$ServiceTokenId = "",
    [string]$ServiceTokenSecret = "",
    [ValidateSet("dev", "testing")]
    [string]$Target = "",
    [string]$Database = "anita",
    [Alias("Command", "Query")]
    [string]$Sql = "",
    [string]$File = "",
    [switch]$Csv,
    [Alias("ConnectionInfo", "ShowConnectionStrings", "ShowConnectionInfo")]
    [switch]$ShowConnectionString
)

$ErrorActionPreference = "Stop"

$DevPort = 55432
$TestingPort = 55433
$PostgresImage = "postgres:16-alpine"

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

function Test-DockerDaemon {
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & docker info *> $null
        return ($LASTEXITCODE -eq 0)
    } finally {
        $ErrorActionPreference = $old
    }
}

# Accept URL forms used by the stack (postgresql://, postgres://,
# postgresql+psycopg://) and ADO.NET-style semicolon strings; libpq key=value
# strings are passed through untouched.
function ConvertTo-PgUrl([string]$Raw) {
    $s = $Raw.Trim()
    if ($s -match '^(?i)postgres(?:ql)?\+[a-z0-9_]+://') {
        return ([regex]::Replace($s, '^(?i)postgres(?:ql)?\+[a-z0-9_]+://', 'postgresql://'))
    }
    if ($s -match '^(?i)postgres://') {
        return ([regex]::Replace($s, '^(?i)postgres://', 'postgresql://'))
    }
    if (($s -notmatch '://') -and ($s -match ';') -and ($s -match '(?i)(^|;)\s*(host|server)\s*=')) {
        $map = @{}
        foreach ($part in ($s -split ';')) {
            if ($part -match '^\s*([^=]+?)\s*=\s*(.*?)\s*$') {
                $map[$Matches[1].ToLower()] = $Matches[2]
            }
        }
        $hostVal = if ($map.ContainsKey('host')) { $map['host'] } elseif ($map.ContainsKey('server')) { $map['server'] } else { "" }
        if (-not $hostVal) { Fail "Connection string is missing Host/Server." }
        $portVal = if ($map.ContainsKey('port') -and $map['port']) { $map['port'] } else { "5432" }
        $dbVal = if ($map.ContainsKey('database')) { $map['database'] } elseif ($map.ContainsKey('initial catalog')) { $map['initial catalog'] } else { "postgres" }
        $userVal = if ($map.ContainsKey('username')) { $map['username'] } elseif ($map.ContainsKey('user id')) { $map['user id'] } elseif ($map.ContainsKey('user')) { $map['user'] } else { "" }
        $passVal = if ($map.ContainsKey('password')) { $map['password'] } elseif ($map.ContainsKey('pwd')) { $map['pwd'] } else { "" }
        $creds = ""
        if ($userVal) {
            $creds = [uri]::EscapeDataString($userVal) + ":" + [uri]::EscapeDataString($passVal) + "@"
        }
        return ("postgresql://{0}{1}:{2}/{3}" -f $creds, $hostVal, $portVal, [uri]::EscapeDataString($dbVal))
    }
    return $s
}

function Parse-PgUrl([string]$Normalized) {
    if ($Normalized -match '^(?<scheme>postgresql)://(?:(?<userinfo>[^@/?#]*)@)?(?<host>\[[^\]]+\]|[^:/?#]+)(?::(?<port>\d+))?(?<path>/[^?#]*)?(?<query>\?.*)?$') {
        $port = 5432
        if ($Matches['port']) { $port = [int]$Matches['port'] }
        $user = ""
        if ($Matches['userinfo']) {
            $user = ($Matches['userinfo'] -split ':', 2)[0]
            $user = [uri]::UnescapeDataString($user)
        }
        return [pscustomobject]@{
            IsUrl = $true
            Scheme = $Matches['scheme']
            UserInfo = $Matches['userinfo']
            Host = $Matches['host']
            Port = $port
            Path = if ($Matches['path']) { $Matches['path'] } else { "" }
            Query = if ($Matches['query']) { $Matches['query'] } else { "" }
            User = $user
            Original = $Normalized
        }
    }
    return [pscustomobject]@{
        IsUrl = $false
        Scheme = ""
        UserInfo = ""
        Host = ""
        Port = 0
        Path = ""
        Query = ""
        User = ""
        Original = $Normalized
    }
}

function Test-LoopbackHost([string]$HostName) {
    return (@("127.0.0.1", "localhost", "::1", "[::1]") -contains $HostName)
}

# libpq key=value DSN: read host/port/user so loopback URLs can be routed to
# the local stack container like real URLs.
function Parse-PgDsn([string]$Dsn) {
    $hostName = ""
    $port = 5432
    $user = ""
    $hm = [regex]::Match($Dsn, '(?i)(^|\s)host\s*=\s*(?<v>[^\s]+)')
    if ($hm.Success) { $hostName = $hm.Groups['v'].Value.Trim('"', "'") }
    $pm = [regex]::Match($Dsn, '(?i)(^|\s)port\s*=\s*(?<v>\d+)')
    if ($pm.Success) { $port = [int]$pm.Groups['v'].Value }
    $um = [regex]::Match($Dsn, '(?i)(^|\s)user\s*=\s*(?<v>[^\s]+)')
    if ($um.Success) { $user = $um.Groups['v'].Value.Trim('"', "'") }
    return [pscustomobject]@{ IsDsn = [bool]$hostName; Host = $hostName; Port = $port; User = $user }
}

function Get-StackPostgresContainer([int]$Port) {
    $project = $null
    if ($Port -eq $TestingPort) { $project = "anita-testing" }
    elseif ($Port -eq $DevPort) { $project = "anita-dev" }
    if (-not $project) { return "" }
    $old = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $names = (& docker ps --filter "label=com.docker.compose.project=$project" --filter "label=com.docker.compose.service=postgres" --format "{{.Names}}" 2>$null | Out-String).Trim()
    } finally {
        $ErrorActionPreference = $old
    }
    if (-not $names) { return "" }
    return (($names -split "`r?`n") | Select-Object -First 1).Trim()
}

function Get-TunnelHostName([string]$Value) {
    $v = $Value.Trim()
    if ($v -match '^(?i)https?://') {
        try { return ([uri]$v).Host } catch { }
    }
    $v = $v -replace '^[a-z]+://', ''
    $v = ($v -split '/')[0]
    if ($v -match '^\[([^\]]+)\](?::\d+)?$') { return $Matches[1] }
    if ($v -match '^([^:]+):\d+$') { return $Matches[1] }
    return $v
}

function Get-FreeTcpPort {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
    $listener.Start()
    try {
        return $listener.LocalEndpoint.Port
    } finally {
        $listener.Stop()
    }
}

function Test-LocalPortListening([int]$Port) {
    try {
        $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop | Select-Object -First 1
        return [bool]$conn
    } catch {
        return $false
    }
}

function Get-FileTail([string]$Path, [int]$Lines = 15) {
    if (-not (Test-Path $Path)) { return "" }
    try {
        return ((Get-Content -Path $Path -Tail $Lines -ErrorAction Stop) -join "`n").Trim()
    } catch {
        return ""
    }
}

# ---------------------------------------------------------------------------
# Resolve which environment this script copy belongs to
# ---------------------------------------------------------------------------
$scriptDir = $PSScriptRoot
$DefaultTarget = "dev"
$DevEnvFile = Join-Path $scriptDir "deploy\local\.env"
$TestingEnvFile = Join-Path (Split-Path -Parent $scriptDir) "fieldvisit-ocr-testing\_testing\.env"
if ((Split-Path -Leaf $scriptDir) -ieq "_testing") {
    $DefaultTarget = "testing"
    $TestingEnvFile = Join-Path $scriptDir ".env"
    $DevEnvFile = Join-Path (Split-Path -Parent (Split-Path -Parent $scriptDir)) "fieldvisit-ocr-local\deploy\local\.env"
}
if (-not $Target) { $Target = $DefaultTarget }

# ---------------------------------------------------------------------------
# Connection-string generation (DEV / TESTING ONLY -- NEVER PRODUCTION)
# ---------------------------------------------------------------------------
if ($ShowConnectionString) {
    if ($Target -ne "dev" -and $Target -ne "testing") {
        Fail "Connection-string generation is allowed ONLY for dev and testing environments -- never production."
    }
    $targetPort = if ($Target -eq "testing") { $TestingPort } else { $DevPort }
    $targetEnvFile = if ($Target -eq "testing") { $TestingEnvFile } else { $DevEnvFile }
    if (-not (Test-Path $targetEnvFile)) {
        Fail "Cannot read $targetEnvFile. Start/setup the $Target environment first."
    }
    $dbPassword = Get-EnvValue $targetEnvFile "POSTGRES_PASSWORD"
    if (-not $dbPassword) { Fail "POSTGRES_PASSWORD is empty in $targetEnvFile." }
    $dbUser = "anita"
    $encodedPwd = [uri]::EscapeDataString($dbPassword)
    $encodedDb = [uri]::EscapeDataString($Database)
    $envLabel = $Target.ToUpper()
    $localUrl = "postgresql://{0}:{1}@127.0.0.1:{2}/{3}" -f $dbUser, $encodedPwd, $targetPort, $encodedDb
    $sqlAlchemyUrl = "postgresql+psycopg://{0}:{1}@127.0.0.1:{2}/{3}" -f $dbUser, $encodedPwd, $targetPort, $encodedDb
    $tunnelRaw = Get-EnvValue $targetEnvFile "DB_TUNNEL_URL"
    $connectScript = Join-Path $PSScriptRoot "db-connect.ps1"
    $tunnelScript = Join-Path $PSScriptRoot "db-tunnel.ps1"

    Write-Host ""
    Write-Host ("================ {0} ENVIRONMENT ONLY -- NEVER FOR PRODUCTION ================" -f $envLabel) -ForegroundColor Yellow
    Write-Host ("Environment:    {0} ({1})" -f $Target, $targetEnvFile)
    Write-Host ("DB host/port:   127.0.0.1:{0}  (local Docker container)" -f $targetPort)
    $dbNameNote = if ($Database -eq "anita") { "  (use -Database anita_test for the test database)" } else { "" }
    Write-Host ("DB name:        {0}{1}" -f $Database, $dbNameNote)
    Write-Host ("DB user:        {0}" -f $dbUser)
    Write-Host ("DB password:    {0}" -f $dbPassword)
    Write-Host ""
    Write-Host "Connection strings (local container):"
    Write-Host ("  PostgreSQL URI : {0}" -f $localUrl)
    Write-Host ("  SQLAlchemy     : {0}" -f $sqlAlchemyUrl)
    if ($tunnelRaw) {
        $tunnelHost = Get-TunnelHostName $tunnelRaw
        $tunnelUrl = "postgresql://{0}:{1}@{2}/{3}" -f $dbUser, $encodedPwd, $tunnelHost, $encodedDb
        Write-Host ""
        Write-Host "Connection string via Cloudflare DB tunnel (remote):"
        Write-Host ("  Tunnel URL     : {0}" -f $tunnelRaw)
        Write-Host ("  PostgreSQL URI : {0}" -f $tunnelUrl)
        Write-Host "  Note: psql/DB tools must reach the tunnel through cloudflared access tcp."
        Write-Host ("  Manual bridge  : cloudflared access tcp --hostname {0} --url 127.0.0.1:15432" -f $tunnelHost)
        Write-Host ("  Then connect   : postgresql://{0}:{1}@127.0.0.1:15432/{2}" -f $dbUser, $encodedPwd, $encodedDb)
    } else {
        Write-Host ""
        Write-Host ("DB tunnel not set (DB_TUNNEL_URL missing). Start it: powershell -ExecutionPolicy Bypass -File `"{0}`"" -f $tunnelScript)
    }
    Write-Host ""
    Write-Host "Steps to connect / run SQL:"
    Write-Host "  1) Start DB tunnel (safe to re-run; reuses existing tunnel):"
    Write-Host ("       powershell -ExecutionPolicy Bypass -File `"{0}`"" -f $tunnelScript)
    Write-Host "  2) Run SQL through the tunnel (uses DB_TUNNEL_URL automatically):"
    Write-Host ("       powershell -ExecutionPolicy Bypass -File `"{0}`" -Target {1} -Database {2} -Sql `"SELECT 1;`"" -f $connectScript, $Target, $Database)
    Write-Host "  3) Run SQL locally without tunnel (explicit URL):"
    Write-Host ("       powershell -ExecutionPolicy Bypass -File `"{0}`" -Url `"{1}`" -Sql `"SELECT 1;`"" -f $connectScript, $localUrl)
    if ($tunnelRaw) {
        Write-Host "  4) From another machine (cloudflared installed, copy db-connect.ps1):"
        Write-Host ("       powershell -ExecutionPolicy Bypass -File db-connect.ps1 -TunnelUrl `"{0}`" -Url `"postgresql://{1}:{2}@tunnel/{3}`" -Sql `"SELECT 1;`"" -f $tunnelRaw, $dbUser, $encodedPwd, $encodedDb)
    }
    Write-Host "  5) Generate these connection strings again: add -ShowConnectionString"
    Write-Host ""
    Write-Warn "DEV/TEST ONLY: these credentials and connection strings must NEVER be used for production."
    exit 0
}

if (-not (Test-DockerDaemon)) {
    Fail "Docker daemon is not reachable. Start Docker Desktop and re-run."
}

# Validate SQL input before starting any tunnel process so failures never
# leave cloudflared running.
if ($Sql -and $File) { Fail "Use either -Sql or -File, not both." }
$hasFile = [bool]$File
if ($hasFile) {
    if (-not (Test-Path $File)) { Fail "SQL file not found: $File" }
    $File = (Resolve-Path -Path $File).Path
}
$interactive = (-not $Sql) -and (-not $hasFile)
if ($interactive -and [Console]::IsInputRedirected) {
    Fail "Interactive psql needs a terminal. Pass -Sql `"...`" or -File path.sql."
}

# A plain https:// URL passed to -Url is a Cloudflare tunnel URL.
if (-not $TunnelUrl -and $Url -match '^(?i)https?://') {
    $TunnelUrl = $Url
    $Url = ""
}

$targetPort = if ($Target -eq "testing") { $TestingPort } else { $DevPort }
$targetEnvFile = if ($Target -eq "testing") { $TestingEnvFile } else { $DevEnvFile }
$connectionSource = ""

# Optional per-environment tunnel default: DB_TUNNEL_URL in the .env file.
if (-not $Url -and -not $TunnelUrl) {
    $envTunnel = Get-EnvValue $targetEnvFile "DB_TUNNEL_URL"
    if ($envTunnel) {
        $TunnelUrl = $envTunnel
        Write-Info ("Using DB_TUNNEL_URL from {0}" -f $targetEnvFile)
    }
}

# ---------------------------------------------------------------------------
# Resolve credentials / connection URL
# ---------------------------------------------------------------------------
if ($Url) {
    $normalized = ConvertTo-PgUrl $Url
    $connectionSource = "provided connection string"
} else {
    if (-not (Test-Path $targetEnvFile)) {
        Fail "Cannot build the $Target connection URL: $targetEnvFile not found. Pass -Url with an explicit connection string."
    }
    $password = Get-EnvValue $targetEnvFile "POSTGRES_PASSWORD"
    if (-not $password) {
        Fail "POSTGRES_PASSWORD is empty in $targetEnvFile. Pass -Url with an explicit connection string."
    }
    $normalized = "postgresql://anita:{0}@127.0.0.1:{1}/{2}" -f [uri]::EscapeDataString($password), $targetPort, [uri]::EscapeDataString($Database)
    $connectionSource = "$Target environment ($targetEnvFile)"
}

$parsed = Parse-PgUrl $normalized

if ($TunnelUrl -and -not $parsed.IsUrl) {
    Fail "When using -TunnelUrl, provide credentials as a postgresql:// URL or omit -Url to use -Target credentials."
}

$tunnelHost = ""
if ($TunnelUrl) {
    $tunnelHost = Get-TunnelHostName $TunnelUrl
    if (-not $tunnelHost) { Fail "Could not parse a hostname from -TunnelUrl: $TunnelUrl" }
    $authDesc = if ($parsed.User) { " as $($parsed.User)" } else { "" }
    Write-Info ("Connecting to Cloudflare tunnel {0}{1} [{2}]" -f $tunnelHost, $authDesc, $connectionSource)
} elseif ($parsed.IsUrl) {
    $targetDesc = "{0}:{1}{2}" -f $parsed.Host, $parsed.Port, $parsed.Path
    $authDesc = if ($parsed.User) { " as $($parsed.User)" } else { "" }
    Write-Info ("Connecting to {0}{1} [{2}]" -f $targetDesc, $authDesc, $connectionSource)
} else {
    $dsnInfo = Parse-PgDsn $normalized
    if ($dsnInfo.IsDsn) {
        $authDesc = if ($dsnInfo.User) { " as $($dsnInfo.User)" } else { "" }
        Write-Info ("Connecting to {0}:{1}{2} [{3}]" -f $dsnInfo.Host, $dsnInfo.Port, $authDesc, $connectionSource)
    } else {
        Write-Info ("Connecting with the provided connection string [{0}]" -f $connectionSource)
    }
}

# ---------------------------------------------------------------------------
# Decide execution mode:
#   exec = psql inside a local stack's postgres container
#   run  = psql from the postgres:16-alpine image (remote / tunnel / DSN)
# ---------------------------------------------------------------------------
$mode = ""
$containerName = ""
$runExtras = @()
$effectiveUrl = $normalized
$tunnelProcess = $null
$tunnelLogFiles = @()

if ($tunnelHost) {
    $cloudflared = Get-Command "cloudflared" -ErrorAction SilentlyContinue
    if (-not $cloudflared) {
        Fail "cloudflared is required for -TunnelUrl. Install cloudflared or add it to PATH."
    }
    if (-not $ServiceTokenId) { $ServiceTokenId = $env:TUNNEL_SERVICE_TOKEN_ID }
    if (-not $ServiceTokenSecret) { $ServiceTokenSecret = $env:TUNNEL_SERVICE_TOKEN_SECRET }
    if (-not $ServiceTokenId -or -not $ServiceTokenSecret) {
        $ServiceTokenId = ""
        $ServiceTokenSecret = ""
    }
    $localPort = Get-FreeTcpPort
    $logBase = Join-Path $env:TEMP ("db-connect-cloudflared-" + [guid]::NewGuid().ToString("N"))
    $cfOut = $logBase + ".out.log"
    $cfErr = $logBase + ".err.log"
    $tunnelLogFiles = @($cfOut, $cfErr, ($logBase + ".log"))
    $cfArgs = @("access", "tcp", "--hostname", $tunnelHost, "--url", "127.0.0.1:$localPort", "--logfile", ($logBase + ".log"))
    if ($ServiceTokenId -and $ServiceTokenSecret) {
        $cfArgs += @("--service-token-id", $ServiceTokenId, "--service-token-secret", $ServiceTokenSecret)
    }
    try {
        $tunnelProcess = Start-Process -FilePath $cloudflared.Source -ArgumentList $cfArgs -PassThru -WindowStyle Hidden -RedirectStandardOutput $cfOut -RedirectStandardError $cfErr
    } catch {
        Fail ("Could not start cloudflared: {0}" -f $_.Exception.Message)
    }
    $ready = $false
    for ($i = 0; $i -lt 40; $i++) {
        if ($tunnelProcess.HasExited) { break }
        if (Test-LocalPortListening $localPort) { $ready = $true; break }
        Start-Sleep -Milliseconds 300
    }
    if (-not $ready) {
        if ($tunnelProcess -and -not $tunnelProcess.HasExited) {
            try { Stop-Process -Id $tunnelProcess.Id -Force -ErrorAction SilentlyContinue } catch { }
        }
        $detail = (Get-FileTail ($logBase + ".log")) + "`n" + (Get-FileTail $cfErr) + "`n" + (Get-FileTail $cfOut)
        foreach ($f in $tunnelLogFiles) { Remove-Item -Path $f -Force -ErrorAction SilentlyContinue }
        Fail ("cloudflared access tcp did not open local port {0} for {1}. Check that the tunnel exposes PostgreSQL over TCP/Access. {2}" -f $localPort, $tunnelHost, $detail.Trim())
    }
    Write-Info ("Using cloudflared access tcp: {0} -> 127.0.0.1:{1}" -f $tunnelHost, $localPort)
    $auth = ""
    if ($parsed.UserInfo) { $auth = $parsed.UserInfo + "@" }
    # The psql container reaches the host's local cloudflared listener via host.docker.internal.
    $effectiveUrl = "postgresql://{0}host.docker.internal:{1}{2}{3}" -f $auth, $localPort, $parsed.Path, $parsed.Query
    $runExtras = @("--add-host", "host.docker.internal:host-gateway")
    $mode = "run"
} elseif ($parsed.IsUrl -and (Test-LoopbackHost $parsed.Host)) {
    $container = Get-StackPostgresContainer $parsed.Port
    if (-not $container) {
        $envName = if ($parsed.Port -eq $TestingPort) { "testing (anita-testing)" } elseif ($parsed.Port -eq $DevPort) { "dev (anita-dev)" } else { "local port $($parsed.Port)" }
        Fail "PostgreSQL container for $envName is not running. Start the stack first, or pass -Url for another server."
    }
    # Inside the postgres container the same server listens on 127.0.0.1:5432.
    $effectiveUrl = "{0}://{1}@127.0.0.1:5432{2}{3}" -f $parsed.Scheme, $parsed.UserInfo, $parsed.Path, $parsed.Query
    $mode = "exec"
    $containerName = $container
    Write-Info ("Using postgres container {0}" -f $container)
} elseif ($parsed.IsUrl) {
    $remoteHost = $parsed.Host
    if (Test-LoopbackHost $remoteHost) {
        $remoteHost = "host.docker.internal"
        $runExtras = @("--add-host", "host.docker.internal:host-gateway")
        Write-Warn "Local port $($parsed.Port) is not a running dev/testing stack; trying host.docker.internal from the psql image."
    }
    $effectiveUrl = "{0}://{1}@{2}:{3}{4}{5}" -f $parsed.Scheme, $parsed.UserInfo, $remoteHost, $parsed.Port, $parsed.Path, $parsed.Query
    $mode = "run"
    Write-Info ("Using {0} psql client" -f $PostgresImage)
} else {
    $dsn = Parse-PgDsn $normalized
    if ($dsn.IsDsn -and (Test-LoopbackHost $dsn.Host)) {
        $container = Get-StackPostgresContainer $dsn.Port
        if ($container) {
            $effectiveUrl = [regex]::Replace($normalized, '(?i)(^|\s)host\s*=\s*\S+', '${1}host=127.0.0.1')
            if ($effectiveUrl -match '(?i)(^|\s)port\s*=\s*\d+') {
                $effectiveUrl = [regex]::Replace($effectiveUrl, '(?i)(^|\s)port\s*=\s*\d+', '${1}port=5432')
            } else {
                $effectiveUrl = $effectiveUrl.Trim() + " port=5432"
            }
            $mode = "exec"
            $containerName = $container
            Write-Info ("Using postgres container {0}" -f $container)
        } else {
            $effectiveUrl = [regex]::Replace($normalized, '(?i)(^|\s)host\s*=\s*\S+', '${1}host=host.docker.internal')
            $runExtras = @("--add-host", "host.docker.internal:host-gateway")
            $mode = "run"
            Write-Warn "Local port $($dsn.Port) is not a running dev/testing stack; trying host.docker.internal from the psql image."
            Write-Info ("Using {0} psql client" -f $PostgresImage)
        }
    } else {
        # Remote or unrecognised libpq DSN: pass straight through to psql.
        $mode = "run"
        Write-Info ("Using {0} psql client" -f $PostgresImage)
    }
}

# ---------------------------------------------------------------------------
# Build the docker CLI arguments
# ---------------------------------------------------------------------------
$cli = @()
if ($mode -eq "exec") {
    $cli += @("exec")
    if ($interactive) { $cli += "-it" } elseif ($hasFile) { $cli += "-i" }
    $cli += $containerName
    $cli += @("psql", $effectiveUrl)
} else {
    $cli += @("run", "--rm")
    if ($interactive) { $cli += "-it" } elseif ($hasFile) { $cli += "-i" }
    if ($runExtras.Count -gt 0) { $cli += $runExtras }
    $cli += @($PostgresImage, "psql", $effectiveUrl)
}

if ($Sql) {
    $cli += @("-v", "ON_ERROR_STOP=1")
    if ($Csv) { $cli += "--csv" }
    $cli += @("-c", $Sql)
} elseif ($hasFile) {
    $cli += @("-v", "ON_ERROR_STOP=1")
    if ($Csv) { $cli += "--csv" }
}

$exitCode = 0
try {
    if ($hasFile) {
        $oldEncoding = $OutputEncoding
        $OutputEncoding = New-Object System.Text.UTF8Encoding($false)
        try {
            $content = Get-Content -Raw -Encoding UTF8 -Path $File
            $content | & docker @cli
            $exitCode = $LASTEXITCODE
        } finally {
            $OutputEncoding = $oldEncoding
        }
    } else {
        & docker @cli
        $exitCode = $LASTEXITCODE
    }
} finally {
    if ($tunnelProcess -and -not $tunnelProcess.HasExited) {
        try { Stop-Process -Id $tunnelProcess.Id -Force -ErrorAction SilentlyContinue } catch { }
        try { $null = $tunnelProcess.WaitForExit(3000) } catch { }
    }
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
        $remaining = @($tunnelLogFiles | Where-Object { Test-Path $_ })
        if ($remaining.Count -eq 0) { break }
        foreach ($f in $remaining) {
            Remove-Item -Path $f -Force -ErrorAction SilentlyContinue
        }
        if (@($tunnelLogFiles | Where-Object { Test-Path $_ }).Count -eq 0) { break }
        Start-Sleep -Milliseconds 200
    }
}

if ($exitCode -ne 0) {
    Write-Host "[error] psql exited with code $exitCode" -ForegroundColor Red
    exit $exitCode
}
