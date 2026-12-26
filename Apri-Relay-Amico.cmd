@echo off
setlocal
set /p RELAY_URL=Inserisci l'indirizzo HTTP(S) del server del tuo amico: 
if not defined RELAY_URL exit /b 1
powershell -NoProfile -Command "$u=$env:RELAY_URL; $v=$null; if(-not [Uri]::TryCreate($u,[UriKind]::Absolute,[ref]$v) -or $v.Scheme -notin @('http','https')){Write-Host 'Indirizzo non valido';exit 1}; $edge=Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'; if(Test-Path $edge){Start-Process $edge -ArgumentList ('--app='+$v.AbsoluteUri),'--window-size=1200,800'}else{Start-Process $v.AbsoluteUri}"
if errorlevel 1 pause
