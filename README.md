# relay-updates
Aggiornamenti automatici di Relay


## Relay 0.2.3
Sorgente pubblica e canale di aggiornamento per l'applicazione privata Relay su Windows 11. Il launcher consulta `updates/manifest.json`, scarica solo i file modificati e verifica SHA-256. Il database rimane sul PC ospitante. Consultare `LEGGIMI.txt` per avvio, limiti e sicurezza.

## Pubblicazione di una nuova versione
Aggiornare i sorgenti, eseguire i test, rigenerare il manifest con `node updates/genera-manifest.js X.Y.Z` e pubblicare sorgenti e manifest nello stesso commit. Non pubblicare mai la cartella `dati/` o credenziali e certificati.

## Launcher grafico
Sul PC ospitante, il launcher visualizza versione installata, stato e controllo aggiornamenti. Gli utenti collegati da remoto entrano direttamente nella chat.

## Installer client Windows
Il pulsante del launcher locale compila su richiesta il sorgente WinForms (`desktop/RelaySetup.cs`, copia nel JSON di aggiornamento) con il compilatore .NET Framework del PC Windows, verifica il risultato e permette di scaricare RelaySetup.exe. Il file non è firmato digitalmente. Nessuna compilazione o pubblicazione automatica su GitHub. Il client non richiede Node.js e non ospita il server.
