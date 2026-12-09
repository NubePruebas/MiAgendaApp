@echo off
REM Abre el túnel HTTPS gratuito hacia la API local.
setlocal
set "ROOT=%~dp0.."
set "CF=%ROOT%\.tools\cloudflared.exe"
if not exist "%CF%" (
  echo Falta %CF%. Ejecuta primero scripts\deploy.ps1
  exit /b 1
)
"%CF%" tunnel --url http://127.0.0.1:3001 --no-autoupdate --logfile "%ROOT%\.tools\tunnel-live.log"
