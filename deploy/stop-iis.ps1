# Stops the HTTP front server serving the storefront on port 8085
# (also cleans up a legacy static-only IIS Express instance for MsnOptic).
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'https-server\.mjs' -and $_.CommandLine -match '--http' }
$legacy = Get-CimInstance Win32_Process -Filter "Name='iisexpress.exe'" | Where-Object { $_.CommandLine -match 'MsnOptic' }
if (-not $procs -and -not $legacy) {
    Write-Host 'HTTP front server for MsnOptic is not running.'
    exit 0
}
foreach ($p in @($procs) + @($legacy)) {
    Stop-Process -Id $p.ProcessId -Force
    Write-Host "Stopped PID $($p.ProcessId)."
}