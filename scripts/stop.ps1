# Detiene la app publicada (API + túnel). La base de datos sigue encendida.
$ErrorActionPreference = "SilentlyContinue"
$root = Split-Path -Parent $PSScriptRoot

$conn = Get-NetTCPConnection -State Listen -LocalPort 3001 | Select-Object -First 1
if ($conn) {
  taskkill /F /T /PID $conn.OwningProcess | Out-Null
  Write-Host "API detenida." -ForegroundColor Yellow
}

Get-Process cloudflared | ForEach-Object {
  try { $_ | Stop-Process -Force -ErrorAction Stop; Write-Host "Túnel detenido." -ForegroundColor Yellow } catch { }
}

Write-Host "Listo. La base de datos sigue encendida (docker compose down para apagarla)."
