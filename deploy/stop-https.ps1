# Stops the local HTTPS front for the storefront (port 8443)
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'https-server\.mjs' -and $_.CommandLine -notmatch '--http' }
if (-not $procs) {
    Write-Host 'HTTPS server for MsnOptic is not running.'
    exit 0
}
foreach ($p in $procs) {
    Stop-Process -Id $p.ProcessId -Force
    Write-Host "Stopped HTTPS server PID $($p.ProcessId)."
}