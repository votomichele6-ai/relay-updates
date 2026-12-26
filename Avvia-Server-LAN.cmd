@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Installa prima Node.js LTS. & pause & exit /b 1)
echo ATTENZIONE: connessione HTTP non cifrata, solo su una rete locale fidata.
echo Non inoltrare la porta 8787 su Internet. Per voce e schermo serve HTTPS o localhost.
echo Premi Ctrl+C per annullare, oppure un tasto per continuare.
pause >nul
set "RELAY_HOST=0.0.0.0"
echo Controllo aggiornamenti Relay...
node "%~dp0updater.js"
if errorlevel 2 (
  echo Avvio annullato. Leggi il messaggio sopra.
  pause
  exit /b 1
)
if errorlevel 1 echo Aggiornamento non disponibile. Relay avviera la versione locale.
node server.js
pause
