# Respaldo de la base de datos y de las fotos subidas.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$dir = Join-Path $root "backups\$stamp"
New-Item -ItemType Directory -Force -Path $dir | Out-Null

Write-Host "Respaldando base de datos..." -ForegroundColor Cyan
docker exec miagendaapp-db pg_dump -U miagendaapp -d miagendaapp -Fc -f /tmp/miagendaapp.dump
docker cp miagendaapp-db:/tmp/miagendaapp.dump (Join-Path $dir "miagendaapp.dump") | Out-Null
docker exec miagendaapp-db rm -f /tmp/miagendaapp.dump

$uploads = Join-Path $root "apps\api\uploads"
if (Test-Path $uploads) {
  Write-Host "Respaldando fotos..." -ForegroundColor Cyan
  Copy-Item $uploads (Join-Path $dir "uploads") -Recurse -Force
}

Write-Host "Respaldo guardado en: $dir" -ForegroundColor Green
