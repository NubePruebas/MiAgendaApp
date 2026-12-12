# Restaura un respaldo creado por scripts\backup.ps1.
#
# Prueba segura (no toca la base real):
#   powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -BackupDir backups\20261212-030000
#
# Restauracion real (deten la app antes):
#   powershell -ExecutionPolicy Bypass -File scripts\stop.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -BackupDir backups\FECHA -TargetDatabase miagendaapp -Force
#
# Para devolver tambien las fotos:
#   ... -RestoreUploads -Force
param(
  [Parameter(Mandatory = $true)][string]$BackupDir,
  [string]$TargetDatabase = "miagendaapp_restore_check",
  [switch]$Force,
  [switch]$RestoreUploads
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$container = "miagendaapp-db"
$dbUser = "miagendaapp"
$dir = if (Test-Path $BackupDir) { (Resolve-Path $BackupDir).Path } else { Join-Path $root $BackupDir }
$dumpFile = Join-Path $dir "miagendaapp.dump"

if (-not (Test-Path $dumpFile)) { throw "No encontre miagendaapp.dump en $dir" }

$manifestPath = Join-Path $dir "manifest.txt"
if (Test-Path $manifestPath) {
  $manifest = Get-Content $manifestPath
  $expected = ($manifest | Where-Object { $_ -match '^dump_sha256=' }) -replace '^dump_sha256=', ''
  if ($expected) {
    $actual = (Get-FileHash $dumpFile -Algorithm SHA256).Hash
    if ($actual -ne $expected) { throw "El respaldo esta danado (la huella no coincide)." }
    Write-Host "Huella del respaldo verificada." -ForegroundColor Green
  }
}

$isProductionDb = $TargetDatabase -eq "miagendaapp"
if ($isProductionDb -and -not $Force) {
  throw "Para restaurar sobre la base real usa -Force y deten la app antes con scripts\stop.ps1"
}

# Recrea la base destino para una restauracion limpia.
$exists = (docker exec $container psql -U $dbUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$TargetDatabase'" | Out-String).Trim()
if ($exists -eq "1") {
  if (-not $Force -and $isProductionDb) { throw "La base $TargetDatabase ya existe. Usa -Force." }
  Write-Host "Recreando base $TargetDatabase ..." -ForegroundColor Cyan
  docker exec $container psql -U $dbUser -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$TargetDatabase' AND pid <> pg_backend_pid()" | Out-Null
  docker exec $container psql -U $dbUser -d postgres -c "DROP DATABASE IF EXISTS $TargetDatabase" | Out-Null
}
docker exec $container psql -U $dbUser -d postgres -c "CREATE DATABASE $TargetDatabase" | Out-Null

Write-Host "Restaurando base en $TargetDatabase ..." -ForegroundColor Cyan
docker cp $dumpFile "${container}:/tmp/restore.dump" | Out-Null
docker exec $container pg_restore -U $dbUser -d $TargetDatabase --no-owner --no-privileges /tmp/restore.dump
if ($LASTEXITCODE -ne 0) { throw "pg_restore fallo con codigo $LASTEXITCODE" }
docker exec $container rm -f /tmp/restore.dump | Out-Null

$businessCount = (docker exec $container psql -U $dbUser -d $TargetDatabase -tAc 'SELECT count(*) FROM ""Business""' | Out-String).Trim()
$appointmentCount = (docker exec $container psql -U $dbUser -d $TargetDatabase -tAc 'SELECT count(*) FROM ""Appointment""' | Out-String).Trim()
Write-Host "Restauracion completada: $businessCount negocios, $appointmentCount citas" -ForegroundColor Green

if ($RestoreUploads) {
  if (-not $Force) { throw "Para restaurar fotos usa -Force (sobrescribe las actuales)." }
  $backupUploads = Join-Path $dir "uploads"
  if (-not (Test-Path $backupUploads)) { throw "El respaldo no incluye la carpeta uploads." }
  $targetUploads = Join-Path $root "apps\api\uploads"
  Write-Host "Restaurando fotos y logos ..." -ForegroundColor Cyan
  Copy-Item -Path (Join-Path $backupUploads "*") -Destination $targetUploads -Recurse -Force
  Write-Host "Fotos restauradas en $targetUploads" -ForegroundColor Green
}

Write-Host ""
Write-Host "Listo. Si era una prueba, puedes borrar la base temporal:" -ForegroundColor DarkGray
Write-Host "  docker exec $container psql -U $dbUser -d postgres -c `"DROP DATABASE IF EXISTS \`"$TargetDatabase\`"`"" -ForegroundColor DarkGray
