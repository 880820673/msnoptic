# Starts the local HTTPS front for the storefront (port 8443) so phones on the LAN can use the camera.
$script = Join-Path $PSScriptRoot 'https-server.mjs'
$port = 8443
$existing = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'https-server\.mjs' -and $_.CommandLine -notmatch '--http' }
if ($existing) {
    Write-Host "HTTPS server is already running on port $port (PID $($existing.ProcessId))."
    exit 0
}
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
if (-not (Test-Path $node)) {
    Write-Error 'node.exe was not found. Install Node.js or start deploy/https-server.mjs with node.'
    exit 1
}
$logDir = Join-Path $env:LOCALAPPDATA 'Temp\opencode'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
Start-Process -FilePath $node `
    -ArgumentList "`"$script`"" `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'msn-https.out.log') `
    -RedirectStandardError (Join-Path $logDir 'msn-https.err.log')
Start-Sleep -Seconds 2
Write-Host "HTTPS server started: https://localhost:$port (LAN: https://<your-ip>:$port)"