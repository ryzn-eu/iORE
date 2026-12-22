# iORE Green

Portale italiano di luce, gas, acqua e connettività per [ioregreen.it](https://ioregreen.it/). GitHub Pages pubblica i file statici dalla radice di `main`. La cartella `_cloudflare` contiene il servizio API e i test. Il sito resta utilizzabile durante la configurazione del monitoraggio.

## HTTPS

In [Settings → Pages](https://github.com/ryzn-eu/iORE/settings/pages) lascia il dominio `ioregreen.it` e attiva **Enforce HTTPS**. Servono permessi di amministrazione del repository e di scrittura su Pages. Controlla che `curl -I http://ioregreen.it` restituisca un reindirizzamento alla destinazione HTTPS e che `curl -I https://ioregreen.it` restituisca 200. La sostituzione dell’URL nel documento è una protezione aggiuntiva. Solo il redirect dell’host protegge prima dell’esecuzione di JavaScript. L’accesso è bloccato nei contesti insicuri e negli iframe. La CSP autorizza le risorse locali e i servizi Firebase necessari. Se modifichi lo script inline di reindirizzamento, aggiorna il relativo hash nella CSP.

## Identità e gestionale

Il portale usa Firebase Authentication del progetto `horizon-id-core` con lo stesso accesso email e password di [HorizonID](https://ryzn-eu.github.io/Hrzid/). La configurazione web pubblica Firebase identifica il progetto. Le credenziali vanno direttamente a Google. La sessione resta in memoria al massimo per 59 minuti. La registrazione è affidata a HorizonID per rispettare il suo modello anagrafico.

Al primo accesso il portale deriva un codice stabile di 96 bit dall’UID con un prefisso dedicato e SHA-256. Il Worker ricalcola il codice dal token firmato, controllando progetto, emittente, scadenza, provider e soggetto. Il codice non autorizza chiamate API. D1 impone l’unicità di UID, codice, pratica, utenza e impronta della chiave.

Il flusso di richiesta rimane su `horizongls-default-rtdb.europe-west1.firebasedatabase.app/richieste_servizi/{id}`. L’ID numerico in millisecondi, `servizioAcquistato`, `tipo`, anagrafica, dati tecnici e `stato` rimangono compatibili con Horizon Servizi. Il salvataggio condizionale evita di sovrascrivere una pratica esistente. Il portale aggiunge `codiceUtente`, `utenzeIore`, `ioreTipo`, `iorePiano`, `ioreConsensi`, `ioreRichiesta` e gli alias per la vista ERP. Il contatore di ogni servizio ha un identificativo distinto formato da riferimento pratica e indice del servizio.

La pratica passa all’ERP anche se D1 non è disponibile. Su questo browser restano solo i numeri delle pratiche per codice utente. Dopo il collegamento, il portale sincronizza i riferimenti con D1 e recupera lo stato da Firebase quando si accede o si preme Aggiorna. Su un altro dispositivo si può usare Recupera pratica con il numero di una nuova richiesta. Le pratiche precedenti senza codice restano nell’ERP e richiedono un abbinamento verificato prima di comparire in iORE. Non associare uno storico in base alla sola email.

Le regole del Realtime Database sono gestite nel progetto Firebase esistente. Questo repository non le modifica. Verificare in Firebase la protezione degli accessi e la compatibilità delle letture puntuali e delle scritture condizionali prima di trattare dati reali. Il controllo nel browser non sostituisce le regole del database. Non rendere pubblico il database per risolvere eventuali rifiuti. Non passare token HorizonID al progetto GLS.

La sezione bollette legge metadati facoltativi da `richieste_servizi/{id}/fatture/{numero}` con campi `numero`, `importo` numerico in euro, `scadenza` nel formato YYYY-MM-DD e `pagata` booleano. In assenza di dati non vengono simulati saldi o fatture. I download sono riepiloghi delle richieste. I pagamenti restano sui canali indicati dal gestore.

## Pubblicazione su Cloudflare

Usare Node 24.5 o successivo, npm e un account con sottodominio workers.dev attivo. Configurare `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN` nei segreti dell’ambiente di deploy. Il token è limitato all’account destinato a iORE con modifica Workers Scripts e D1. Non inserire mai questi valori nel repository.

```sh
cd _cloudflare
npm ci
npm test
npm run release
```

Il comando cerca o crea il database dedicato `iore-utilities` in giurisdizione UE, applica le migrazioni mancanti e distribuisce il Worker omonimo. La configurazione locale generata viene esclusa da Git. Dopo il controllo di `/health` il comando aggiorna `../config.js` e la CSP di `../index.html`. Pubblicare entrambi nello stesso commit. Finché `workerOrigin` è vuoto la creazione delle chiavi è disabilitata. Evitare servizi temporanei e domini non controllati per le credenziali di produzione.

## Monitoraggio

1. Aprire Area personale → Chiavi API. Creare una chiave per la singola utenza e scegliere una durata di 30, 90 o 365 giorni.
2. Salvare la chiave nel gestore dei segreti del dispositivo quando viene mostrata. D1 conserva l’impronta SHA-256 e le ultime sei cifre esadecimali. La sostituzione revoca la chiave precedente nella stessa transazione. Uscire dall’area non revoca una chiave già consegnata.
3. Inviare `POST /v1/consumption` sull’origine HTTPS restituita dal deploy con `Authorization: Bearer <chiave>` e `Content-Type: application/json`. Sostituire tutti i dati di esempio con quelli dell’utenza e il consumo del giorno UTC.

```json
{
  "code": "IO-0123456789ABCDEF12345678",
  "supply": "1700000000000-0",
  "day": "2026-01-05",
  "value": 7.42,
  "unit": "kWh"
}
```

Le unità sono kWh per luce, Smc per gas, m³ per acqua e GB per internet. Un solo totale giornaliero per utenza. Un secondo invio identico restituisce successo con `duplicate=true`. Un valore diverso per lo stesso giorno restituisce 409. Codice o utenza errati, chiave scaduta o revocata restituiscono 401. Una chiave di dispositivo non permette di leggere dati personali. Le autoletture sono indici cumulativi separati, esclusi dal calcolo dei consumi e dalla fatturazione. Le soglie sono avvisi visibili nel grafico e non generano messaggi.

## Verifiche locali

Dalla radice è possibile avviare il frontend con `python3 -m http.server 4180 --bind 127.0.0.1`. La pagina normale usa servizi reali. Per le prove non inviare richieste dal frontend di sviluppo. Eseguire i test isolati in `_cloudflare` dopo `npm ci`.

```sh
npm test
npx playwright install chromium
npm run test:ui
npx wrangler deploy --dry-run
```

Se Chromium è già disponibile, indicare il suo percorso nella variabile `CHROMIUM` e saltare l’installazione. I test usano D1 locale effimero e servizi Firebase simulati. Verificano la separazione fra utenti, il ciclo delle chiavi, i duplicati, la compatibilità ERP, il funzionamento senza Worker e i percorsi desktop e mobile.

Caratteri DM Sans e icone Lucide sono inclusi in `assets` con le relative licenze. Le immagini sono illustrazioni generate per il sito. Le tariffe derivano dalla versione precedente e il simulatore esclude le voci indicate nell’interfaccia.
