# Stops the IIS Express instance serving the storefront on port 8085
$procs = Get-CimInstance Win32_Process -Filter "Name='iisexpress.exe'" | Where-Object { $_.CommandLine -match 'MsnOptic' }
if (-not $procs) {
    Write-Host 'IIS Express for MsnOptic is not running.'
    exit 0
}
foreach ($p in $procs) {
    Stop-Process -Id $p.ProcessId -Force
    Write-Host "Stopped IIS Express PID $($p.ProcessId)."
}
