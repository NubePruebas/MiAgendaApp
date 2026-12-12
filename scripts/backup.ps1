# Respaldo de la base de datos y de las fotos subidas.
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -KeepDays 30
#   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -CopyTo "D:\RespaldosMiAgenda"
param(
  [int]$KeepDays = 14,
  [string]$CopyTo = "",
  [switch]$SkipUploads
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backupsDir = Join-Path $root "backups"
$logFile = Join-Path $backupsDir "backup.log"
$container = "miagendaapp-db"
$dbUser = "miagendaapp"
$dbName = "miagendaapp"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$dir = Join-Path $backupsDir $stamp

New-Item -ItemType Directory -Force -Path $backupsDir | Out-Null

function Write-Log([string]$message, [string]$color = "Gray") {
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $message
  Add-Content -Path $logFile -Value $line -Encoding utf8
  Write-Host $message -ForegroundColor $color
}

try {
  Write-Log "Iniciando respaldo $stamp"

  # La base debe estar encendida; si no, se intenta levantar.
  $running = (docker inspect -f "{{.State.Running}}" $container 2>$null)
  if ($running -ne "true") {
    Write-Log "PostgreSQL no estaba encendido; levantandolo..."
    docker compose up -d db | Out-Null
    for ($i = 0; $i -lt 30; $i++) {
      Start-Sleep -Seconds 2
      $ready = docker exec $container pg_isready -U $dbUser -d $dbName 2>$null
      if ($LASTEXITCODE -eq 0) { break }
    }
  }

  New-Item -ItemType Directory -Force -Path $dir | Out-Null

  Write-Log "Respaldando base de datos..."
  docker exec $container pg_dump -U $dbUser -d $dbName -Fc -f /tmp/miagendaapp.dump
  if ($LASTEXITCODE -ne 0) { throw "pg_dump fallo con codigo $LASTEXITCODE" }

  $dumpFile = Join-Path $dir "miagendaapp.dump"
  docker cp "${container}:/tmp/miagendaapp.dump" $dumpFile | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "No se pudo copiar el respaldo de la base" }
  docker exec $container rm -f /tmp/miagendaapp.dump | Out-Null

  $dumpInfo = Get-Item $dumpFile
  if ($dumpInfo.Length -lt 1024) { throw "El respaldo de la base quedo vacio o incompleto" }

  if (-not $SkipUploads) {
    $uploads = Join-Path $root "apps\api\uploads"
    if (Test-Path $uploads) {
      Write-Log "Respaldando fotos y logos..."
      Copy-Item -Path $uploads -Destination (Join-Path $dir "uploads") -Recurse -Force
    }
  }

  $hash = (Get-FileHash $dumpFile -Algorithm SHA256).Hash
  $manifest = @(
    "fecha=$stamp",
    "base=$dbName",
    "dump_sha256=$hash",
    "dump_bytes=$($dumpInfo.Length)",
    "uploads_incluidos=$(-not $SkipUploads)"
  )
  $manifest | Set-Content -Path (Join-Path $dir "manifest.txt") -Encoding utf8

  if ($CopyTo) {
    Write-Log "Copiando respaldo fuera del equipo a $CopyTo ..."
    New-Item -ItemType Directory -Force -Path $CopyTo | Out-Null
    $externalDir = Join-Path $CopyTo $stamp
    Copy-Item -Path $dir -Destination $externalDir -Recurse -Force
    $externalDump = Join-Path $externalDir "miagendaapp.dump"
    if (-not (Test-Path $externalDump)) { throw "La copia externa no se creo" }
    $externalHash = (Get-FileHash $externalDump -Algorithm SHA256).Hash
    if ($externalHash -ne $hash) { throw "La copia externa no coincide con el respaldo original" }
    Write-Log "Copia externa verificada."
  }

  # Retencion: borra respaldos viejos, pero conserva siempre el mas reciente.
  $limit = (Get-Date).AddDays(-$KeepDays)
  $old = Get-ChildItem $backupsDir -Directory |
    Where-Object { $_.Name -match '^\d{8}-\d{6}$' -and $_.LastWriteTime -lt $limit } |
    Sort-Object LastWriteTime
  if ($old.Count -gt 1) {
    $old | Select-Object -Skip 1 | ForEach-Object {
      Remove-Item $_.FullName -Recurse -Force
      Write-Log "Respaldo antiguo eliminado: $($_.Name)"
    }
  }

  $mb = [math]::Round($dumpInfo.Length / 1MB, 2)
  Write-Log "Respaldo completado: $dir (base $mb MB)" "Green"
  exit 0
}
catch {
  Write-Log "ERROR en el respaldo: $($_.Exception.Message)" "Red"
  exit 1
}
