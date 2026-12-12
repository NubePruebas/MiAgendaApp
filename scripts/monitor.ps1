# Vigila que la API local y la URL publica respondan.
# Si falla dos veces seguidas, avisa por correo (usa el SMTP de apps\api\.env)
# y avisa tambien cuando se recupera.
#
# Uso manual:
#   powershell -ExecutionPolicy Bypass -File scripts\monitor.ps1
#
# Se ejecuta cada 5 minutos con la tarea MiAgendaApp-Monitor (scripts\setup-tasks.ps1).
param(
  [switch]$TestAlert,
  [string]$LocalUrl = "http://127.0.0.1:3001/api/health",
  [string]$PublicUrl = ""
)

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$tools = Join-Path $root ".tools"
$logFile = Join-Path $tools "monitor.log"
$stateFile = Join-Path $tools "monitor-state.json"
$envFile = Join-Path $root "apps\api\.env"

New-Item -ItemType Directory -Force -Path $tools | Out-Null

function Write-Log([string]$message) {
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $message
  Add-Content -Path $logFile -Value $line -Encoding utf8
}

# Evita que el registro crezca sin limite.
if ((Test-Path $logFile) -and ((Get-Item $logFile).Length -gt 5MB)) {
  Move-Item -Path $logFile -Destination "$logFile.old" -Force
}

function Read-EnvValue([string]$key) {
  if (-not (Test-Path $envFile)) { return $null }
  $match = Select-String -Path $envFile -Pattern "^$key=(.*)$" | Select-Object -First 1
  if (-not $match) { return $null }
  return $match.Matches.Groups[1].Value.Trim().Trim('"')
}

function Test-Endpoint([string]$url) {
  try {
    $response = Invoke-RestMethod -Uri $url -TimeoutSec 15
    if ($response.status -eq "ok" -and $response.database -eq "up") { return $true }
    return $false
  } catch {
    return $false
  }
}

$appUrl = Read-EnvValue "APP_URL"
$localOk = Test-Endpoint $LocalUrl
$publicOk = $true
$publicHealthUrl = ""

if ($PublicUrl) {
  $publicHealthUrl = $PublicUrl
  $publicOk = Test-Endpoint $publicHealthUrl
} elseif ($appUrl -and $appUrl -match '^https?://') {
  $publicHealthUrl = ($appUrl.TrimEnd("/")) + "/api/health"
  # Si la URL publica es la misma que la local (por ejemplo, sin tunel), no se repite.
  if ($publicHealthUrl -ne $LocalUrl) { $publicOk = Test-Endpoint $publicHealthUrl }
}

$ok = $localOk -and $publicOk

$state = @{ failures = 0; wasDown = $false; lastAlertAt = $null }
if (Test-Path $stateFile) {
  try { $state = Get-Content $stateFile -Raw | ConvertFrom-Json } catch { }
}

$failures = if ($ok) { 0 } else { [int]$state.failures + 1 }
$wasDown = [bool]$state.wasDown
$isDown = $failures -ge 2
$lastAlert = if ($state.lastAlertAt) { [datetime]$state.lastAlertAt } else { [datetime]::MinValue }
$cooldownOk = ((Get-Date) - $lastAlert).TotalMinutes -ge 60

Write-Log ("local={0} publica={1} fallos={2}" -f $localOk, $publicOk, $failures)

function Send-Alert([string]$subject, [string]$body) {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) {
    Write-Log "No encontre Node.js; no se pudo enviar el aviso."
    return
  }
  & $node (Join-Path $PSScriptRoot "monitor-alert.mjs") $subject $body 2>&1 | ForEach-Object { Write-Log "aviso: $_" }
}

if ($TestAlert) {
  Send-Alert "Prueba de monitoreo de MiAgendaApp" @(
    "Este es un aviso de prueba.",
    "",
    "Si lo recibes, el monitoreo puede avisarte cuando la app se caiga.",
    "Hora: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
  ) -join "`n"
  exit 0
}

if ($isDown -and (-not $wasDown -or $cooldownOk)) {
  $body = @(
    "MiAgendaApp no esta respondiendo.",
    "",
    "API local: $(if ($localOk) { 'bien' } else { 'FALLA' })",
    "Pagina publica: $(if ($publicOk) { 'bien' } else { 'FALLA' })",
    "URL publica: $appUrl",
    "Hora: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')",
    "",
    "Revisa .tools\supervisor.log y prod.log en la PC.",
    "Si la PC esta apagada o sin internet, este aviso no puede salir."
  ) -join "`n"
  Send-Alert "MiAgendaApp no responde" $body
  $state.lastAlertAt = (Get-Date).ToString("o")
} elseif ($ok -and $wasDown) {
  $body = @(
    "MiAgendaApp volvio a responder.",
    "",
    "API local: bien",
    "Pagina publica: $(if ($publicOk) { 'bien' } else { 'sin comprobar' })",
    "Hora: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
  ) -join "`n"
  Send-Alert "MiAgendaApp se recupero" $body
  $state.lastAlertAt = (Get-Date).ToString("o")
}

$state.failures = $failures
$state.wasDown = $isDown
$state | ConvertTo-Json -Compress | Set-Content -Path $stateFile -Encoding utf8

exit 0
