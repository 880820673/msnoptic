# Starts the deployed storefront on plain HTTP (all interfaces, port 8085).
# The production Angular build calls same-origin /api and /images, so a static-only
# IIS Express site cannot serve it anymore: the front server proxies those paths to
# the backend on 127.0.0.1:9001 (same server as the HTTPS front on 8443 with --http).
$script = Join-Path $PSScriptRoot 'https-server.mjs'
$port = 8085
$existing = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'https-server\.mjs' -and $_.CommandLine -match '--http' }
if ($existing) {
    Write-Host "HTTP front server is already running on port $port (PID $($existing.ProcessId))."
    exit 0
}
$legacy = Get-CimInstance Win32_Process -Filter "Name='iisexpress.exe'" | Where-Object { $_.CommandLine -match 'MsnOptic' }
foreach ($p in $legacy) {
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    Write-Host "Stopped legacy IIS Express PID $($p.ProcessId) (static-only, no /api proxy)."
}
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
if (-not (Test-Path $node)) {
    Write-Error 'node.exe was not found. Install Node.js or start deploy/https-server.mjs --http with node.'
    exit 1
}
$logDir = Join-Path $env:LOCALAPPDATA 'Temp\opencode'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
Start-Process -FilePath $node `
    -ArgumentList "`"$script`" --http" `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'msn-http.out.log') `
    -RedirectStandardError (Join-Path $logDir 'msn-http.err.log')
Start-Sleep -Seconds 2
Write-Host "HTTP front server started: http://localhost:$port (LAN: http://<your-ip>:$port)"