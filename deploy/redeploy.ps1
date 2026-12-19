# Rebuilds the Angular storefront and copies it into E:\Porject\msnoptic\deploy\iis
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File E:\Porject\msnoptic\deploy\redeploy.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$front = Join-Path $root 'frontend'
$dist = Join-Path $front 'dist\edu-store-client\browser'
$target = Join-Path $PSScriptRoot 'iis'
$webConfig = Join-Path $target 'web.config'
$backup = $null

Push-Location $front
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0 -and -not (Test-Path (Join-Path $dist 'index.html'))) {
        throw 'Angular production build failed.'
    }
} finally {
    Pop-Location
}

if (Test-Path $webConfig) {
    $backup = Get-Content $webConfig -Raw -Encoding UTF8
}

if (Test-Path $target) {
    Remove-Item $target -Recurse -Force
}
New-Item -ItemType Directory -Path $target -Force | Out-Null
Copy-Item (Join-Path $dist '*') -Destination $target -Recurse -Force

if ($backup) {
    Set-Content -Path $webConfig -Value $backup -Encoding UTF8 -NoNewline
}

Write-Host "Deployed to $target (http://localhost:8085)"
