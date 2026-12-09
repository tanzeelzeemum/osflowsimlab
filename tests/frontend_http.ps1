[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string]$ServerPath
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$binary = (Resolve-Path -LiteralPath $ServerPath).Path
$curl = (Get-Command curl.exe -ErrorAction Stop).Source
$foreignDirectory = Split-Path -Parent (Split-Path -Parent $binary)

$portProbe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$portProbe.Start()
try {
    $port = $portProbe.LocalEndpoint.Port
} finally {
    $portProbe.Stop()
}
$baseUrl = "http://127.0.0.1:$port"

function Read-StatusAndType([string]$Route) {
    $options = @('--silent', '--show-error', '--max-time', '4', '--noproxy', '127.0.0.1',
        '--path-as-is', '--output', 'NUL', '--write-out', '%{http_code}|%{content_type}', ($baseUrl + $Route))
    $result = & $curl @options
    if ($LASTEXITCODE -ne 0) { throw "HTTP check failed for $Route" }
    return $result
}

$startOptions = @{
    FilePath = $binary
    WorkingDirectory = $foreignDirectory
    ArgumentList = @('--port', "$port")
    WindowStyle = 'Hidden'
    PassThru = $true
}
$server = Start-Process @startOptions
try {
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; ++$attempt) {
        if ($server.HasExited) { throw "The server exited with status $($server.ExitCode)." }
        $healthText = & $curl --fail --silent --max-time 1 --noproxy 127.0.0.1 "$baseUrl/api/health"
        if ($LASTEXITCODE -eq 0) {
            $health = $healthText | ConvertFrom-Json
            $ready = ($health.application -eq 'OSFlow' -and $health.status -eq 'ok')
            if ($ready) { break }
        }
        Start-Sleep -Milliseconds 100
    }
    if (-not $ready) { throw 'The local OSFlow health check timed out.' }

    $expectedAssets = [ordered]@{
        '/' = 'text/html'
        '/index.html' = 'text/html'
        '/assets/style.css' = 'text/css'
        '/assets/visualizations.css' = 'text/css'
        '/assets/comparison.css' = 'text/css'
        '/assets/app.js' = 'text/javascript'
        '/assets/views.js' = 'text/javascript'
        '/assets/api.js' = 'text/javascript'
        '/assets/playback.js' = 'text/javascript'
        '/assets/comparison.js' = 'text/javascript'
        '/assets/presets.js' = 'text/javascript'
    }
    foreach ($asset in $expectedAssets.GetEnumerator()) {
        $statusAndType = Read-StatusAndType $asset.Key
        $expected = '200|' + $asset.Value + '; charset=utf-8'
        if ($statusAndType -ne $expected) {
            throw "Expected $expected for $($asset.Key) but received $statusAndType."
        }
    }
    $document = & $curl --fail --silent --max-time 4 --noproxy 127.0.0.1 "$baseUrl/"
    if ($LASTEXITCODE -ne 0 -or ($document -join ' ') -notmatch 'OSFlow') {
        throw 'The dashboard route did not return OSFlow HTML.'
    }

    $blockedRoutes = @('/CMakeLists.txt', '/API.md', '/src/server_main.cpp',
        '/third_party/httplib.h', '/assets/missing.js', '/assets/styleXcss',
        '/assets/../API.md', '/assets/%2e%2e/API.md')
    foreach ($route in $blockedRoutes) {
        $statusAndType = Read-StatusAndType $route
        if ($statusAndType -notmatch '^404\|application/json(?:;|$)') {
            throw "Expected a JSON 404 for $route but received $statusAndType."
        }
    }
    Write-Host "Static HTTP smoke test passed for $($expectedAssets.Count) allowed and $($blockedRoutes.Count) blocked routes."
} finally {
    if (-not $server.HasExited) {
        Stop-Process -Id $server.Id
        if (-not $server.WaitForExit(3000)) { throw 'The smoke test server did not exit.' }
    }
    $server.Dispose()
}
