# Supervisor sin ventanas para la PC de pruebas.
# Lo lanza start-hidden.vbs al iniciar sesión.
# Mantiene vivos el túnel y la API, y actualiza APP_URL cuando cambia la URL.
$ErrorActionPreference = "SilentlyContinue"
$root = Split-Path -Parent $PSScriptRoot
$port = 3001
$tools = Join-Path $root ".tools"
$cloudflared = Join-Path $tools "cloudflared.exe"
$tunnelLog = Join-Path $tools "tunnel-live.log"
$tunnelPid = Join-Path $tools "tunnel.pid"
$supervisorLog = Join-Path $tools "supervisor.log"
$envFile = Join-Path $root "apps\api\.env"
$prodLog = Join-Path $root "prod.log"
$prodErr = Join-Path $root "prod.err.log"

function Write-Log([string]$message) {
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $message
  Add-Content -Path $supervisorLog -Value $line -Encoding utf8
}

function Set-AppUrl([string]$url) {
  $lines = @(Get-Content $envFile)
  if ($lines -match '^APP_URL=') {
    $lines = $lines -replace '^APP_URL=.*', "APP_URL=$url"
  } else {
    $lines += "APP_URL=$url"
  }
  [System.IO.File]::WriteAllText($envFile, ($lines -join "`r`n") + "`r`n", (New-Object System.Text.UTF8Encoding($false)))
}

function Test-Port {
  $conn = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
  return [bool]$conn
}

function Test-Api {
  try {
    $r = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 4
    return $r.database -eq "up"
  } catch {
    return $false
  }
}

function Test-Tunnel([string]$url) {
  if (-not $url) { return $false }
  try {
    $r = Invoke-RestMethod -Uri "$url/api/health" -TimeoutSec 12
    return $r.database -eq "up"
  } catch {
    return $false
  }
}

function Get-TunnelProcess {
  if (-not (Test-Path $tunnelPid)) { return $null }
  $id = (Get-Content $tunnelPid -ErrorAction SilentlyContinue | Select-Object -First 1)
  if (-not $id) { return $null }
  return Get-Process -Id $id -ErrorAction SilentlyContinue
}

function Start-Tunnel {
  Get-TunnelProcess | ForEach-Object {
    try { $_ | Stop-Process -Force -ErrorAction Stop } catch { }
  }
  Start-Sleep -Seconds 1
  Remove-Item $tunnelLog -ErrorAction SilentlyContinue
  Remove-Item $tunnelPid -ErrorAction SilentlyContinue

  $proc = Start-Process -FilePath $cloudflared `
    -ArgumentList "tunnel --url http://127.0.0.1:$port --no-autoupdate --logfile `"$tunnelLog`"" `
    -WindowStyle Hidden -PassThru
  if ($proc) { Set-Content -Path $tunnelPid -Value $proc.Id -Encoding ascii }

  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Seconds 2
    if (Test-Path $tunnelLog) {
      $match = Select-String -Path $tunnelLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches
      if ($match) { return ($match.Matches | Select-Object -First 1).Value }
    }
    if (-not (Get-Process -Id $proc.Id -ErrorAction SilentlyContinue)) { return $null }
  }
  return $null
}

function Start-Api {
  $conn = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($conn) {
    taskkill /F /T /PID $conn.OwningProcess 2>$null | Out-Null
    Start-Sleep -Seconds 2
  }
  Start-Process -FilePath "C:\Program Files\nodejs\npm.cmd" `
    -ArgumentList "start" `
    -WorkingDirectory (Join-Path $root "apps\api") `
    -WindowStyle Hidden `
    -RedirectStandardOutput $prodLog `
    -RedirectStandardError $prodErr
}

Write-Log "Supervisor iniciado."
$currentUrl = (Select-String -Path $envFile -Pattern '^APP_URL=(.*)$').Matches.Groups[1].Value
if ($currentUrl -like "*pendiente*" -or $currentUrl -like "*cambia*") { $currentUrl = $null }
$lastTunnelTry = [datetime]::MinValue
$tunnelFailures = 0
$apiFailures = 0

while ($true) {
  if (-not (Test-Api)) {
    $apiFailures++
    if (-not (Test-Port)) {
      # La API no está escuchando: hay que levantarla.
      Write-Log "La API no está escuchando; reiniciando."
      Start-Api
      $apiFailures = 0
      for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 2
        if (Test-Api) { break }
      }
    } elseif ($apiFailures -ge 4) {
      # Escucha pero no responde sano (por ejemplo, base aún arrancando): reinicio tras 1 minuto.
      Write-Log "La API no responde sanamente; reiniciando."
      Start-Api
      $apiFailures = 0
      for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 2
        if (Test-Api) { break }
      }
    } else {
      Write-Log "La API aún no está lista (intento $apiFailures/4); espero."
    }
  } else {
    $apiFailures = 0
  }

  $tunnel = Get-TunnelProcess
  $tunnelDead = $false
  if ($tunnel) {
    if ($currentUrl -and -not (Test-Tunnel $currentUrl)) {
      $tunnelFailures++
      Write-Log "El túnel no responde ($tunnelFailures/2)."
      if ($tunnelFailures -ge 2) { $tunnelDead = $true }
    } else {
      $tunnelFailures = 0
    }
  } else {
    $tunnelDead = $true
  }

  if ($tunnelDead) {
    $tunnelFailures = 0
    if (((Get-Date) - $lastTunnelTry).TotalSeconds -ge 30) {
      $lastTunnelTry = Get-Date
      Write-Log "Túnel caído; abriendo uno nuevo."
      $url = Start-Tunnel
      if ($url) {
        Write-Log "URL nueva: $url"
        if ($url -ne $currentUrl) {
          $currentUrl = $url
          Set-AppUrl $url
          # Reinicia la API para que tome el nuevo APP_URL (enlaces de recordatorios).
          Start-Api
        }
      } else {
        Write-Log "No se pudo abrir el túnel; reintento en 30 s."
      }
    }
  }

  Start-Sleep -Seconds 15
}
