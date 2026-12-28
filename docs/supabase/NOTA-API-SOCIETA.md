# API FantaStats — nota per l'integrazione

> **Aggiornamento del 28 dicembre 2026.** Le sezioni sotto descrivono il rilascio di ottobre. Da allora:
>
> - la v2 ha le funzioni dell'app: calendario, piste, archivio, pagelle, statistiche, previsione del weekend, sondaggio;
> - home, stagione, classifiche, schede e confronti v2 rispondono sulla stagione 2027; con `anno=2026` su quella conclusa;
> - v1: nessun percorso o campo tolto;
> - i dettagli per GP riguardano solo il Gran Premio in archivio: gli altri rispondono `404`.
>
> Percorsi, differenze tra le stagioni, cache ed errori sono nella [guida API](../../API.md#api-v2).

Stato al 18 ottobre 2026, ore 12:32 Europe/Rome: rilascio pubblicato su Render
e verificato sul dominio pubblico (commit applicativo `d0c825a`).
Il database Supabase sincronizzato è `druzzflduoeqfhywkumx`, organizzazione FantaStats.

## Endpoint attualmente pubblicati

Base URL: `https://f1-stats-5v93.onrender.com/api/v1`.
Il documento OpenAPI pubblico è stato recuperato con HTTP 200 e confrontato con
la versione locale: nessun percorso v1 aggiunto, rimosso o rinominato.

La produzione disponeva già del primo runtime PostgreSQL. Questo rilascio aggiunge
la compatibilità della nuova connessione e i nuovi punteggi, mantenendo gli URL v1.

## Campi numerici aggiuntivi nelle risposte v1

Le analisi pilota e scuderia espongono due proprietà aggiuntive:

```json
{
  "valutazioni": {
    "passoGara": 82.9,
    "gestioneGomme": 24,
    "rendimento": 85.7,
    "qualifica": 84.3,
    "completamento": 82.4,
    "formaRecente": 88.9,
    "storicoGara": null,
    "storicoQualifica": null
  },
  "valutazioniPerAnno": {
    "2025": { "passoGara": null, "gestioneGomme": null }
  }
}
```

L'esempio illustra il formato; non costituisce una risposta verificata di produzione.
I vecchi campi testuali v1 mantengono i loro tipi per compatibilità. I client possono
passare ai nuovi campi senza ricavare numeri dalla prosa. Non interpretare `null`
come zero o 50. Non interpretare i punteggi come probabilità o usura fisica della gomma.

## Nuovi endpoint v2 disponibili

La v2 è aggiuntiva ed è disponibile sullo stesso host:
`https://f1-stats-5v93.onrender.com`.
Contratto: `https://f1-stats-5v93.onrender.com/api/v2/openapi.json`.

| Percorso | Utilizzo |
|---|---|
| `/api/v2/piloti` | Piloti e iscrizioni stagionali |
| `/api/v2/scuderie` | Scuderie |
| `/api/v2/gare` | Gare collegate ai circuiti, filtro `anno` e `stato` |
| `/api/v2/metriche` | Catalogo degli otto indici |
| `/api/v2/valutazioni` | Punteggi, campioni, metodo e fonti |
| `/api/v2/openapi.json` | Contratto OpenAPI v2 |
| `/api/v2/health` | Disponibilità del database importato |

Le risposte degli elenchi v2 usano `{ "dati": [], "paginazione": { "limit": 100,
"offset": 0 } }`: non hanno lo stesso formato degli elenchi v1. Paginazione obbligatoria
per scaricare tutti i dati: massimo 100 righe per chiamata. Accesso GET pubblico.
Le sole scritture ammesse sono il voto al sondaggio (`/api/v2/sondaggio/voto`) e la registrazione di un
telefono (`/api/v2/dispositivi`): non modificano i dati pubblicati.

`/api/v2/valutazioni` accetta i filtri `anno`, `metrica`, `gara`, `pilota`, `scuderia`.
Il campo del punteggio è `valore` (numero 0–100 oppure `null`). Nella risposta JSON,
le fonti sono in `f1_valutazioni_fonti` e l'entità in `f1_analisi` (nomi del
contratto API, non tabelle pubbliche Supabase).

Esempio di percorso:
`/api/v2/valutazioni?gara=usa-austin&pilota=leclerc&anno=2026&metrica=gestioneGomme`.

## Testo breve da comunicare alla società

> Il database FantaStats è stato sincronizzato su Supabase e il backend aggiornato
> è in produzione. Gli endpoint v1 restano invariati negli URL e nei campi legacy;
> le analisi aggiungono punteggi numerici 0–100 in `valutazioni` e
> `valutazioniPerAnno` (`null` indica dati insufficienti). Sono disponibili anche
> le API aggiuntive `/api/v2`, sullo stesso host, con risposte paginate e un formato
> distinto. Documentazione: https://f1-stats-5v93.onrender.com/api/v2/openapi.json.


## Estensione completa della v2

Il client web usa ora `/api/v2`. Gli endpoint v1 restano disponibili.
Le analisi v2 contengono `valutazioni`, `valutazioniPerAnno`, `overall`, fonti e
posizioni storiche strutturate. Conservano anche i campi testuali della v1, come `prestazioni`,
`datiPerAnno` e `considerazioniFinali`.
Penalità e aggiornamenti tecnici confermati restano informazioni fattuali testuali.

Oltre agli elenchi già documentati, la v2 aggiunge:

| Percorso | Contenuto |
|---|---|
| `/api/v2/home` | Dati della pagina iniziale e previsioni |
| `/api/v2/piloti/{slug}` | Scheda pilota, analisi numerica e andamento |
| `/api/v2/scuderie/{slug}` | Scheda scuderia, profilo tecnico e andamento |
| `/api/v2/gare/attuale` e `/api/v2/gare/{slug}` | Dettagli del GP |
| `/api/v2/gare/{gara}/piloti/{pilota}/analisi` | Analisi numerica pilota per GP |
| `/api/v2/gare/{gara}/scuderie/{scuderia}/analisi` | Analisi numerica scuderia per GP |
| `/api/v2/confronti/piloti/{primo}/{secondo}` | Confronto tra piloti |
| `/api/v2/confronti/scuderie/{prima}/{seconda}` | Confronto tra scuderie |
| `/api/v2/classifiche/piloti` e `/api/v2/classifiche/scuderie` | Classifiche correnti |
| `/api/v2/previsioni/piloti` | Classifica previsionale |
| `/api/v2/stagione` e `/api/v2/lingue` | Calendario e lingue supportate |
| `/api/v2/circuiti` | Catalogo dei circuiti |
| `/api/v2/iscrizioni` | Relazioni GP–pilota–scuderia |
| `/api/v2/risultati` | Storico F1DB, incluse qualifiche, gara e altre sessioni |

I servizi compositi accettano `lingua` nelle sei lingue già supportate e mantengono
la struttura applicativa precedente, con analisi numeriche. Gli elenchi relazionali
restano distinti: `{dati,paginazione}`, `limit` 1–100 e `offset` 0–1000000.

`iscrizioni`: filtri `anno`, `gara`, `pilota`, `scuderia`.
`risultati`: stessi filtri più `sessione` (per esempio `RACE_RESULT`).
Dettagli, analisi ed elenchi per GP riguardano solo il Gran Premio in archivio e, per i risultati, le sue edizioni
precedenti: aggiungere `anno` per scegliere l'edizione. Per le altre gare usare `/api/v2/archivio/gare`.
Gli ID F1DB sono `gara_id`, `pilota_id`, `scuderia_id`, `circuito_id`.
`dati` conserva le colonne della sessione e le loro unità originali, inclusi tempi,
punti e stati: non sono indici 0–100.

Esempio: `/api/v2/risultati?anno=2024&gara=abu-dhabi-yas-marina&pilota=leclerc&sessione=RACE_RESULT`.

Questa estensione riutilizza il corpus F1DB v2026.17.0 già verificato; non dichiara
risultati sportivi nuovi. La verifica del rilascio completo è registrata in
`VERIFICA-V2-PUBBLICA.json`, separatamente dal primo rilascio sopra riportato.


Stato dell'estensione: pubblicata e verificata il 18 ottobre 2026, commit
applicativo `32687fc`. 41 controlli pubblici superati. La società può iniziare
l'integrazione v2; la v1 continua a funzionare. Il sito web pubblicato usa già v2.


## Aggiornamento automatico post-GP

Aggiunto `GET /api/v2/automazione` per controllare stato e ultimo aggiornamento.
Il cambio GP aggiorna dati e analisi nelle API esistenti senza cambiarne gli URL.
Le analisi possono aggiungere `aggiornamentiTecniciUfficiali`, con componenti FIA
e `vantaggioMisurato: null` finché manca una misura verificata.
Dettagli operativi in `AUTOMAZIONE-GP.md`.
