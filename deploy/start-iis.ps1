# Starts the deployed storefront on IIS Express (all interfaces, port 8085)
$config = Join-Path $PSScriptRoot 'iisexpress.config'
$port = 8085
$existing = Get-CimInstance Win32_Process -Filter "Name='iisexpress.exe'" | Where-Object { $_.CommandLine -match 'MsnOptic' }
if ($existing) {
    Write-Host "IIS Express is already running on port $port (PID $($existing.ProcessId))."
    exit 0
}
$logDir = Join-Path $env:LOCALAPPDATA 'Temp\opencode'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
Start-Process -FilePath 'C:\Program Files\IIS Express\iisexpress.exe' `
    -ArgumentList "/config:$config", '/site:MsnOptic' `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'msn-iis-lan.out.log') `
    -RedirectStandardError (Join-Path $logDir 'msn-iis-lan.err.log')
Start-Sleep -Seconds 3
Write-Host "IIS Express started: http://localhost:$port (LAN: http://<your-ip>:$port)"
