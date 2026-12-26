@echo off
setlocal
where node >nul 2>&1
if not errorlevel 1 (
  node --version
  echo Node.js risulta gia installato.
  pause
  exit /b 0
)
echo Questa operazione scarica Node.js LTS dal repository ufficiale winget.
echo Node.js e gratuito. Premi Ctrl+C per annullare, oppure un tasto per continuare.
pause >nul
winget install --id OpenJS.NodeJS.LTS --exact --source winget
if errorlevel 1 echo Installazione non completata. Scarica Node.js LTS dal sito ufficiale https://nodejs.org/it/download
pause
