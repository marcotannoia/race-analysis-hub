# Comandi essenziali

Eseguire dalla radice del progetto. Richiesto Node.js 22.12–24.

## Prima installazione

```sh
npm ci
npm --prefix backend ci
npm --prefix frontend ci
cp backend/.env.example backend/.env
```

Compilare `backend/.env` con la connessione PostgreSQL e `DATA_PROVIDER=postgres`.
Non sovrascrivere un `.env` già configurato.

## Uso quotidiano

| Comando | Cosa fa |
| --- | --- |
| `npm --prefix backend run dev` | Avvia le API in sviluppo. |
| `npm --prefix frontend run dev` | Avvia il sito in un secondo terminale. |
| `npm run build` | Genera il sito in `frontend/dist`. |
| `npm --prefix backend start` | Avvia le API senza riavvio automatico. |
| `npm test` | Esegue i test del backend. |
| `npm run lint` | Controlla il codice frontend. |
| `npm --prefix backend run lint:api:v2` | Valida la documentazione OpenAPI v2. |
| `npm --prefix backend run verify-api:v2` | Verifica le API avviate; usare `API_BASE_URL` per cambiare indirizzo. |

## Aggiornamento GP

In produzione il controllo parte con il server: `AUTO_GP_ENABLED=true`, intervallo
`AUTO_GP_INTERVAL_MINUTES=30`. Attende fine giornata e fonti verificate.

| Comando | Cosa fa |
| --- | --- |
| `npm --prefix backend run check:auto-gp` | Simula il controllo senza applicare aggiornamenti. |
| `npm --prefix backend run check:auto-gp -- --apply` | Applica l’aggiornamento se le verifiche riescono. |

Overall v2: `node backend/scripts/backtestModelloDinamico.js` misura il modello sui GP
disputati; `node backend/scripts/ricalcolaOverallV2.js` ricalcola gli overall di tutti i GP
(simulazione, `--apply` per scrivere). Dettagli: [revisione v2](docs/modello-piloti/REVISIONE-OVERALL-V2.md).

Archivio 2023–2026, gomme e prospetto 2027 ([metodo](docs/archivio-stagioni-2027.md)):
`python3 backend/scripts/raccogliEvidenzeGiri.py CACHE --corpus output/post-gp/corpus.json --qualifiche`
acquisisce i dati, `analizzaEvidenzeGiri.py` e `analizzaStintGomme.py` li elaborano,
`node backend/scripts/costruisciArchivioStagioni.js F1DB_JSON` li carica (simulazione, `--apply`
per scrivere). `ricalcolaOverallV2.js --evidenze FILE` ricalcola gli overall con giri rettificati.

## Previsione e funzioni dell'app

In produzione girano da sole ([automazione](docs/supabase/AUTOMAZIONE-GP.md)). Questi comandi servono per provare o
ricalcolare; leggono il database e non lo modificano.

| Comando (da `backend/scripts/`) | Cosa fa |
| --- | --- |
| `prevediWeekend.js --anno 2027 --round 1` | Previsione di un GP con il motore del weekend. |
| `misuraGara.js --anno 2027 --round 1 --meeting CHIAVE --fonte URL` | Mostra voti di passo e gomme, stint e safety car di una gara. `--parziale` accetta giri incompleti. |
| `calcolaAtteseGare.js --da 2014 --a 2026` | Rigenera `attese-gare-2014-2026.json.gz`, usato da sorprese, consigli e simulatore. |
| `riepilogaGareArchivio.js` | Rigenera `riepilogo-gare-2023-2026.json.gz`: safety car, pioggia e stint. |
| `calibraFunzioniApp.js` | Rimisura costo delle penalità, effetto pioggia e classifica a parità di auto. |

Gli ultimi tre riscrivono file in `backend/data`: controllare le differenze prima di pubblicarli.
Stato in produzione: `/api/v2/automazione/weekend`.

## Qualifica e revisione

Qualifica del sabato: acquisita da OpenF1 in automatico. Per forzarla o inserirla
a mano usare la dashboard oppure, con il token admin:
`curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{}' https://f1-stats-5v93.onrender.com/api/admin/qualifica`
(`{"forza":true}`, `{"ordine":["norris","russell",...]}` o `{"cancella":true}`).
Stato pubblico: `/api/v1/gare/attuale/qualifica`.

Sostituzione editoriale provvisoria Ocon → Hirakawa nei tre GP rimanenti:
`node backend/scripts/configuraHirakawaFuturi.js` verifica con rollback; `--apply`
applica con backup delle partecipazioni. Conserva le gare concluse e usa soltanto
i dati personali di Hirakawa. Non costituisce conferma dell'iscrizione FIA.

Revisione approfondita: `npm run review:gp` simula con rollback;
`npm run review:gp -- --apply` acquisisce i giri mancanti e aggiorna analisi e pattern.
Richiede Python 3. Procedura completa: [Post-GP](post-gp.md).

Il cambio GP aggiorna il contesto degli endpoint e svuota le cache applicative.
Lo stato è consultabile in `/api/v2/automazione`. I GP diversi dall’attuale
non sono accessibili nelle analisi; lo storico riguarda il circuito attuale.

## Spazio su disco

Cache npm locali e `frontend/dist` sono rigenerabili. Per ripristinare dipendenze
rimosse usare `npm ci` nella rispettiva cartella; per la build usare `npm run build`.
Conservare `.env`, sorgenti, dati, migrazioni e backup.
