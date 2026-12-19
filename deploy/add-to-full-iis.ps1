# Registers the storefront as a real IIS site ("MsnOptic") on port 8085.
# MUST be run from an elevated (Administrator) PowerShell:
#   powershell -ExecutionPolicy Bypass -File E:\Porject\msnoptic\deploy\add-to-full-iis.ps1
# The URL Rewrite module must be installed in full IIS for SPA deep links to work.
$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
if (-not ([Security.Principal.WindowsPrincipal]$identity).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Error 'Run this script as Administrator.'
    exit 1
}

$siteName = 'MsnOptic'
$port = 8085
$sitePath = Join-Path $PSScriptRoot 'iis'
$appcmd = Join-Path $env:windir 'System32\inetsrv\appcmd.exe'

# IIS Express cannot share the same port with the IIS site.
$express = Get-CimInstance Win32_Process -Filter "Name='iisexpress.exe'" | Where-Object { $_.CommandLine -match "/port:$port(\s|$)" }
foreach ($p in $express) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }

$exists = & $appcmd list site "$siteName" 2>$null
if ($LASTEXITCODE -eq 0 -and $exists) {
    & $appcmd delete site "$siteName" | Out-Null
}
& $appcmd add site /name:"$siteName" /bindings:"http/*:${port}:" /physicalPath:"$sitePath"
& $appcmd set apppool /apppool.name:"$siteName" /managedRuntimeVersion:""
Write-Host "IIS site '$siteName' created: http://localhost:$port"
