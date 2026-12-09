# Prepara y arranca MiAgendaApp en modo producción, SIN ventanas.
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1 -SkipBuild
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
$envFile = Join-Path $root "apps\api\.env"
$startHidden = Join-Path $root "scripts\start-hidden.vbs"

New-Item -ItemType Directory -Force -Path $tools | Out-Null

if (-not (Test-Path $cloudflared)) {
  Write-Host "Descargando cloudflared..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cloudflared -UseBasicParsing
}

# --- Detener lo que esté corriendo (incluido el supervisor oculto) ---
Write-Host "Deteniendo instancias anteriores..." -ForegroundColor Cyan
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
  Where-Object { $_.CommandLine -match 'run-hidden\.ps1' } |
  ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch { } }

$conn = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
if ($conn) {
  taskkill /F /T /PID $conn.OwningProcess 2>$null | Out-Null
  Start-Sleep -Seconds 2
}
Get-Process cloudflared -ErrorAction SilentlyContinue | ForEach-Object {
  try { $_ | Stop-Process -Force -ErrorAction Stop } catch { }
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

# --- Acceso directo en la carpeta de Inicio (arranque sin ventanas al iniciar sesión) ---
$startup = [Environment]::GetFolderPath("Startup")
$shortcut = Join-Path $startup "MiAgendaApp.lnk"
if (-not (Test-Path $shortcut)) {
  $ws = New-Object -ComObject WScript.Shell
  $lnk = $ws.CreateShortcut($shortcut)
  $lnk.TargetPath = "C:\Windows\System32\wscript.exe"
  $lnk.Arguments = "`"$startHidden`""
  $lnk.WorkingDirectory = Join-Path $root "scripts"
  $lnk.WindowStyle = 7
  $lnk.Description = "MiAgendaApp (sin ventanas)"
  $lnk.Save()
  Write-Host "Acceso directo de inicio creado." -ForegroundColor Cyan
}

# --- Arrancar el supervisor oculto ---
Write-Host "Arrancando la app en segundo plano..." -ForegroundColor Cyan
Start-Process -FilePath "C:\Windows\System32\wscript.exe" -ArgumentList "`"$startHidden`"" -WindowStyle Hidden

# --- Esperar a que responda ---
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Seconds 2
  try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 5
    if ($health.database -eq "up") { $ok = $true; break }
  } catch { }
}
if (-not $ok) { throw "La API no respondió. Revisa .tools\supervisor.log y prod.log" }

$url = (Select-String -Path $envFile -Pattern '^APP_URL=(.*)$').Matches.Groups[1].Value
if (-not $url -or $url -like "*pendiente*" -or $url -like "*cambia*") {
  Write-Host "La app está corriendo, pero el túnel aún no tiene URL. Revisa .tools\supervisor.log" -ForegroundColor Yellow
} else {
  Write-Host ""
  Write-Host "MiAgendaApp está publicada (sin ventanas)." -ForegroundColor Green
  Write-Host "  Página pública:  $url/b/estetica-mariana"
  Write-Host "  Login:          $url/login"
  Write-Host "  Panel:          $url/admin"
}
Write-Host ""
Write-Host "El supervisor queda en segundo plano y se reinicia solo." -ForegroundColor DarkGray
Write-Host "Para apagarla: powershell -ExecutionPolicy Bypass -File scripts\stop.ps1" -ForegroundColor DarkGray
