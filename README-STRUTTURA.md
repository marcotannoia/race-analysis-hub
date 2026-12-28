# Struttura del progetto

| Percorso | Contenuto |
| --- | --- |
| `frontend/src/` | Interfaccia React, componenti, stili e traduzioni. |
| `frontend/public/` | Immagini e risorse statiche del sito. |
| `backend/server.js`, `backend/app.js` | Avvio server, middleware e montaggio API. |
| `backend/routes/v1/`, `backend/controllers/v1/` | Endpoint v1 e servizi applicativi condivisi. |
| `backend/relational/` | API v2, lettura del catalogo PostgreSQL e risposte numeriche. |
| `backend/services/` | Analisi, previsioni, fonti e aggiornamento automatico GP. |
| `backend/services/app/` | Funzioni dell'app: calendario, stagione 2027, sessioni, sondaggio, notifiche e automazione del weekend. |
| `backend/services/giri/` | Passo, degrado e gomme calcolati dai giri di una gara. |
| `backend/relational/funzioniApp.js` | Elenco degli endpoint dell'app: da qui nascono rotte e contratto OpenAPI. |
| `backend/i18n/` | Testi delle API nelle sei lingue; `app.js` per le funzioni dell'app. |
| `backend/repositories/`, `backend/models/` | Accesso ai dati e compatibilità con il modello precedente. |
| `backend/data/` | Snapshot e dati necessari ai calcoli: non eliminare come cache. |
| `backend/scripts/`, `backend/test/` | Comandi operativi e test. |
| `supabase/` | Migrazioni e configurazione del database. |
| `docs/` | Rapporti e documentazione di approfondimento. |
| `render.yaml` | Configurazione di deploy Render. |

**Flusso:** sito → API v1/v2 → servizi → PostgreSQL.
Il GP pubblico deriva dallo stato `attuale` nel database. Dopo un aggiornamento
verificato, gli endpoint usano il nuovo GP; i risultati storici del suo circuito
restano disponibili come supporto alle analisi.
La stagione 2027 non passa da quello stato: nel sito, nella v2 e nelle funzioni dell'app
il prossimo GP viene dal calendario (`backend/data/sessioni-2027.json`, aggiornato da OpenF1).

**File locali:** `node_modules/` contiene dipendenze reinstallabili; `frontend/dist/`
è la build. `.codex_work/` contiene materiali di lavoro e backup locali, esclusi
volutamente da Git. I backup non sono necessari all’avvio, ma vanno conservati.

Per avvio e verifiche: [README-COMANDI.md](README-COMANDI.md).
