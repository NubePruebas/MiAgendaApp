# Arranca MiAgendaApp en modo producción (como si estuviera desplegada)
# y publica un dominio HTTPS gratuito con Cloudflare Tunnel.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1 -SkipBuild
#
# La URL gratuita cambia cada vez que se reinicia el túnel.
param(
  [switch]$SkipBuild,
  [switch]$SkipMigrate
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$port = 3001
$tools = Join-Path $root ".tools"
$cloudflared = Join-Path $tools "cloudflared.exe"
$tunnelLog = Join-Path $tools "tunnel.log"
$envFile = Join-Path $root "apps\api\.env"

New-Item -ItemType Directory -Force -Path $tools | Out-Null

if (-not (Test-Path $cloudflared)) {
  Write-Host "Descargando cloudflared..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cloudflared -UseBasicParsing
}

# --- Detener procesos previos ---
Write-Host "Deteniendo instancias anteriores..." -ForegroundColor Cyan
$conn = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
if ($conn) {
  taskkill /F /T /PID $conn.OwningProcess 2>$null | Out-Null
  Start-Sleep -Seconds 2
}
Get-Process cloudflared -ErrorAction SilentlyContinue | ForEach-Object {
  try { $_ | Stop-Process -Force -ErrorAction Stop } catch { Write-Host "  (no se pudo detener cloudflared $($_.Id), se ignora)" -ForegroundColor DarkYellow }
}
Start-Sleep -Seconds 1

# --- Base de datos y compilación ---
Write-Host "Encendiendo PostgreSQL..." -ForegroundColor Cyan
docker compose up -d db | Out-Null

if (-not $SkipMigrate) {
  Write-Host "Aplicando migraciones..." -ForegroundColor Cyan
  npm run db:deploy
}

if (-not $SkipBuild) {
  Write-Host "Compilando la web..." -ForegroundColor Cyan
  npm run build
}

# --- Túnel HTTPS gratuito ---
Write-Host "Abriendo túnel HTTPS..." -ForegroundColor Cyan
$url = $null
for ($attempt = 1; $attempt -le 3 -and -not $url; $attempt++) {
  Remove-Item $tunnelLog -ErrorAction SilentlyContinue
  Start-Process -FilePath $cloudflared `
    -ArgumentList "tunnel --url http://127.0.0.1:$port --no-autoupdate" `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -RedirectStandardError $tunnelLog `
    -RedirectStandardOutput (Join-Path $tools "tunnel.out.log") | Out-Null

  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 2
    if (-not (Test-Path $tunnelLog)) { continue }
    $match = Select-String -Path $tunnelLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches -ErrorAction SilentlyContinue
    if ($match) {
      $url = ($match.Matches | Select-Object -First 1).Value
      break
    }
    if (Select-String -Path $tunnelLog -Pattern '429|failed' -Quiet -ErrorAction SilentlyContinue) { break }
  }

  if (-not $url) {
    Write-Host "  Intento $attempt sin URL (Cloudflare puede estar limitando). Reintentando..." -ForegroundColor DarkYellow
    Get-Process cloudflared -ErrorAction SilentlyContinue | ForEach-Object {
      try { $_ | Stop-Process -Force -ErrorAction Stop } catch { }
    }
    Start-Sleep -Seconds 25
  }
}
if (-not $url) { throw "No se pudo obtener la URL del túnel. Espera unos minutos y vuelve a ejecutar el script." }
Write-Host "Dominio asignado: $url" -ForegroundColor Green

# --- Guardar APP_URL y arrancar la API ---
$envLines = Get-Content $envFile
if ($envLines -match '^APP_URL=') {
  $envLines = $envLines -replace '^APP_URL=.*', "APP_URL=$url"
} else {
  $envLines += "APP_URL=$url"
}
Set-Content -Path $envFile -Value $envLines -Encoding utf8

Write-Host "Arrancando la app..." -ForegroundColor Cyan
Remove-Item (Join-Path $root "prod.log") -ErrorAction SilentlyContinue
Remove-Item (Join-Path $root "prod.err.log") -ErrorAction SilentlyContinue
Start-Process -FilePath "C:\Program Files\nodejs\npm.cmd" `
  -ArgumentList "start" `
  -WorkingDirectory (Join-Path $root "apps\api") `
  -WindowStyle Hidden `
  -RedirectStandardOutput (Join-Path $root "prod.log") `
  -RedirectStandardError (Join-Path $root "prod.err.log") | Out-Null

$ok = $false
for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Seconds 2
  try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 5
    if ($health.database -eq "up") { $ok = $true; break }
  } catch { }
}

if (-not $ok) { throw "La API no respondió. Revisa prod.log y prod.err.log" }

Write-Host ""
Write-Host "MiAgendaApp está publicada." -ForegroundColor Green
Write-Host "  Página pública:  $url/b/estetica-mariana"
Write-Host "  Login:          $url/login"
Write-Host "  Panel:          $url/admin"
Write-Host ""
Write-Host "Para apagarla: powershell -ExecutionPolicy Bypass -File scripts\stop.ps1" -ForegroundColor DarkGray
