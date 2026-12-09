@echo off
REM Arranca la API en modo producción y guarda el registro en prod.log.
cd /d "%~dp0..\apps\api"
echo [%DATE% %TIME%] iniciando API >> "%~dp0..\prod.log"
npm start >> "%~dp0..\prod.log" 2>&1
echo [%DATE% %TIME%] API termino con codigo %ERRORLEVEL% >> "%~dp0..\prod.log"
