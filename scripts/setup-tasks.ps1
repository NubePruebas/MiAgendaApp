# Crea o actualiza las tareas automaticas de MiAgendaApp en Windows:
#   - MiAgendaApp-Backup: respaldo diario a las 03:00.
#   - MiAgendaApp-Monitor: revision cada 5 minutos con aviso por correo.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\setup-tasks.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\setup-tasks.ps1 -BackupCopyTo "D:\RespaldosMiAgenda"
#
# Para quitarlas:
#   Unregister-ScheduledTask -TaskName "MiAgendaApp-Backup" -Confirm:$false
#   Unregister-ScheduledTask -TaskName "MiAgendaApp-Monitor" -Confirm:$false
param(
  [string]$BackupCopyTo = "",
  [int]$BackupKeepDays = 14
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$user = "$env:USERDOMAIN\$env:USERNAME"
$powerShell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"

function New-AppTask {
  param(
    [string]$Name,
    [string]$Script,
    [string]$Arguments,
    [object]$Trigger,
    [string]$Description
  )

  $action = New-ScheduledTaskAction -Execute $powerShell `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Script`" $Arguments" `
    -WorkingDirectory $root
  $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)

  Register-ScheduledTask -TaskName $Name -Action $action -Trigger $Trigger `
    -Principal $principal -Settings $settings -Description $Description -Force | Out-Null
  Write-Host "Tarea registrada: $Name" -ForegroundColor Green
}

$backupArgs = "-KeepDays $BackupKeepDays"
if ($BackupCopyTo) { $backupArgs += " -CopyTo `"$BackupCopyTo`"" }
$backupTrigger = New-ScheduledTaskTrigger -Daily -At "03:00"
New-AppTask -Name "MiAgendaApp-Backup" -Script (Join-Path $root "scripts\backup.ps1") `
  -Arguments $backupArgs -Trigger $backupTrigger `
  -Description "Respaldo diario de la base y las fotos de MiAgendaApp."

$monitorTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
  -RepetitionInterval (New-TimeSpan -Minutes 5) `
  -RepetitionDuration (New-TimeSpan -Days 3650)
New-AppTask -Name "MiAgendaApp-Monitor" -Script (Join-Path $root "scripts\monitor.ps1") `
  -Arguments "" -Trigger $monitorTrigger `
  -Description "Comprueba que MiAgendaApp responda y avisa por correo si falla."

Write-Host ""
Write-Host "Listo. Puedes probarlas ahora con:" -ForegroundColor Cyan
Write-Host "  Start-ScheduledTask -TaskName 'MiAgendaApp-Backup'"
Write-Host "  Start-ScheduledTask -TaskName 'MiAgendaApp-Monitor'"
Write-Host ""
Write-Host "Nota: las tareas corren con tu usuario y requieren que la sesion este iniciada." -ForegroundColor DarkGray
