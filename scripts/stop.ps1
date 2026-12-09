# Detiene la app publicada (supervisor + API + túnel).
# La base de datos sigue encendida.
$ErrorActionPreference = "SilentlyContinue"

# 1) Supervisor oculto
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
  Where-Object { $_.CommandLine -match 'run-hidden\.ps1' } |
  ForEach-Object {
    try {
      Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop
      Write-Host "Supervisor detenido." -ForegroundColor Yellow
    } catch { }
  }

# 2) API en el puerto 3001
$conn = Get-NetTCPConnection -State Listen -LocalPort 3001 | Select-Object -First 1
if ($conn) {
  taskkill /F /T /PID $conn.OwningProcess | Out-Null
  Write-Host "API detenida." -ForegroundColor Yellow
}

# 3) Túnel
Get-Process cloudflared | ForEach-Object {
  try { $_ | Stop-Process -Force -ErrorAction Stop; Write-Host "Túnel detenido." -ForegroundColor Yellow } catch { }
}

Remove-Item (Join-Path (Split-Path -Parent $PSScriptRoot) ".tools\tunnel.pid") -ErrorAction SilentlyContinue

Write-Host "Listo. Para volver a arrancar: scripts\start-hidden.vbs (o iniciar sesión de nuevo)."
