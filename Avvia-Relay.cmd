@echo off
setlocal
cd /d "%~dp0"
set "RELAY_HOST=127.0.0.1"
where node >nul 2>&1
if errorlevel 1 (
  echo Relay necessita di Node.js LTS gratuito.
  echo Esegui prima Installa-Node.cmd, poi riapri questo file.
  pause
  exit /b 1
)
echo Controllo aggiornamenti Relay...
node "%~dp0updater.js"
if errorlevel 2 (
  echo Avvio annullato. Leggi il messaggio sopra.
  pause
  exit /b 1
)
if errorlevel 1 echo Aggiornamento non disponibile. Relay avviera la versione locale.
start "Relay - Server privato" cmd /k node "%~dp0server.js"
start "" /min powershell -NoProfile -Command "$u='http://localhost:8787'; for($i=0;$i -lt 40;$i++){try{Invoke-WebRequest -UseBasicParsing $u -TimeoutSec 1 | Out-Null;break}catch{Start-Sleep -Milliseconds 350}}; $edge=Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'; if(Test-Path $edge){Start-Process $edge -ArgumentList '--app=http://localhost:8787','--window-size=1200,800'}else{Start-Process $u}"
