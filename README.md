# GioTD Studio · v0.3.0 beta

**IT / EN — Applicazione web indipendente per TD-1S e HueForge.** Independent web app for TD-1S and personal HueForge filament libraries.

[Apri l'app / Open the app](https://gionatan76-droid.github.io/GioTD-Studio/). [Presentazione / Project introduction](https://gionatan76-droid.github.io/GioTD-Studio/presentation.html).

## Novità / What's new — 0.3.0

- Filtri della libreria per marca, materiale e fonte; ricerca e ordinamento per nome, TD, tonalità (neutri prima) e ultima modifica.
- Confronto delle bobine selezionate, anche se nascoste dal filtro, sui **TD finali salvati**. Duplica anagrafica crea una nuova bobina senza misure: assegna un lotto distinto.
- Promemoria backup predefinito 7 giorni, regolabile o disattivabile; avviso dopo modifiche alla libreria o al registro. La data indica l'avvio del download, non la verifica del file. Data e preferenze del promemoria restano nel browser.
- Controllo della versione pubblicata all'apertura e su richiesta, pagina Informazioni, presentazione bilingue e moduli GitHub Issues per suggerimenti di catalogo e problemi. Le segnalazioni sono pubbliche, non vengono precompilate con dati personali.
- Metadati di ricerca e sitemap. Non garantiscono l'indicizzazione. Nessun servizio a pagamento.
- **Aggiornamento dalla 0.2.0:** esporta un backup completo, chiudi le altre schede GioTD Studio e ricarica l'app. Il sito, la chiave e lo schema di archiviazione restano invariati. Verifica la versione 0.3.0 e la libreria. La nuova funzione di controllo aggiornamenti può avvisare a partire dalle versioni successive; il controllo non invia misure.
- English: brand/material/source filters, hue/TD/name/date sorting, comparison of saved spools, backup reminder (7 days by default, configurable), version check, public issue templates and a bilingual introduction. Export a full backup before updating, close other GioTD tabs and reopen the same URL with the same browser profile. No measurement data is sent by the app. 

## Italiano

GioTD Studio è una PWA per acquisire più letture da TD-1S, scegliere TD e colore finale e salvare una libreria personale esportabile in HueForge. Non richiede installazione di Python o l'esecuzione di script di sistema. Usa Chrome o Edge su desktop e collega il dispositivo via USB.

- Catalogo di riferimento Anycubic: 265 voci in 27 famiglie, con codici HEX e URL delle pagine prodotto; comprende anche materiali diversi dal PLA. È possibile aggiungere manualmente qualsiasi marca. Il catalogo non contiene misure TD.
- Identificazione facoltativa dal codice colore RFID dello slicer; l'app non legge direttamente il chip RFID.
- Serie multiple con alternanza A/B, statistiche e confronto tra sessioni. Scegli minimo, massimo, media, mediana o valore TD personalizzato; scegli colore di catalogo, RFID, lettura, media RGB o colore personalizzato.
- Modifica un filamento già archiviato in Libreria → Modifica / storico senza rifare le letture.
- Registro manuale delle calibrazioni e controlli di riferimento; non calibra direttamente lo strumento e non modifica il firmware.
- Esportazione JSON per HueForge, CSV delle letture e backup/importazione completa JSON. Simulazione disponibile senza dispositivo, non salvabile come misura reale.

### Per iniziare

1. Apri l'app tramite HTTPS in Chrome o Edge. Chiudi HueForge e eventuali altri programmi che utilizzano il TD-1S.
2. Collega TD-1S via USB e seleziona **Collega TD-1S**; usa **Altra porta** se il dispositivo non è elencato.
3. Identifica la bobina (catalogo o marca personale). Per ogni misura, estrai il campione, premi Avvia lettura, reinserisci il capo indicato e registra un dato nuovo.
4. Seleziona TD e HEX finali, salva e verifica il profilo.
5. In Libreria esporta JSON per HueForge; prima dell'importazione fai una copia di sicurezza della libreria di HueForge e verifica i valori importati.

### Migrazione dalla versione locale

Prima di cambiare versione, apri la versione locale funzionante, esporta **Backup completo JSON**, poi importa il file nella nuova app online tramite Libreria → Importa JSON. I dati del vecchio indirizzo locale non sono disponibili automaticamente sul nuovo dominio HTTPS. Non cancellare i dati del browser o le copie di sicurezza. La libreria online parte vuota.

### Dati e limiti

Le letture e la libreria rimangono nel browser (archiviazione locale, legata a origine e profilo); non sono inviate dal programma a un server né pubblicate nel repository. L'hosting può gestire i normali log di accesso. Esegui backup periodici, soprattutto prima di aggiornamenti o cambi di profilo. Nessuna telemetria, account o dipendenza runtime esterna dell'app.

I criteri di ripetibilità e promemoria di calibrazione sono suggerimenti di lavoro modificabili, non specifiche di accuratezza dello strumento. Consulta le [risorse ufficiali TD-1/TD-1S](https://ajax-3d.com/resources/) e la [guida calibrazione colore](https://ajax-3d.com/td1-td1s-color-calibration-guide/). Le medie RGB non sono misure colorimetriche calibrate.

Versione beta: 16 test automatici (parser, simulazione USB e DOM, statistica, libreria, esportazione, registro, compatibilità v0.2 e nuove funzioni v0.3) superati sul codice di questa versione; il collaudo con hardware reale, installazione/offline PWA e importazione effettiva nella versione di HueForge utilizzata è ancora da effettuare.

## English

GioTD Studio is an independent static web app to capture multiple TD-1S readings, choose a final TD and HEX value, preserve measurement history, edit saved spool profiles and export a personal HueForge JSON library. The included Anycubic reference catalog contains 265 entries in 27 families; any other brand can be entered manually. It does not contain measured TD values.

Use desktop Chrome or Edge over HTTPS; close other software using the device. Connect the TD-1S by USB, identify the spool, alternate sample ends and record fresh readings. Choose the final TD and HEX, save and export. The calibration tab is a manual log, not an instrument calibration tool.

Measurement records stay in local browser storage, tied to the website origin and browser profile. To migrate from the local builds, export a full JSON backup and import it into the online app. No measurement data is sent to a server by the app. Regular backups are recommended. Beta release: automated tests passed; end-to-end hardware, PWA and HueForge import tests remain pending.

## Development / Pubblicazione

Static HTML, CSS and JavaScript modules; no server or build step. App files are in `docs/`. To deploy with GitHub Pages choose **Deploy from a branch → main → /docs**. The manifest and service worker use relative paths. For Web Serial an appropriate secure context is needed (HTTPS or localhost). No executables or launch scripts are included in this repository.

- Web Serial: https://developer.chrome.com/docs/capabilities/serial/
- HueForge example library: https://github.com/thehueforge/hueforge-community-library-example
- Anycubic product references: see the per-family URLs in `docs/catalog.json` (snapshot 2026-12-21; codes are indicative, not a guarantee of matching batches or regional products).

Independent project, not affiliated with Anycubic, HueForge or the TD-1S manufacturer. Product and brand names identify the compatible products. A public source-code license has not yet been selected.
