# Public API Guide

The Race Analysis Hub v1 API is public, anonymous, read-only, and returns
JSON. The full executable contract is available at
[Swagger](https://f1-stats-5v93.onrender.com/api/docs) and the
[OpenAPI 3.1 specification](https://f1-stats-5v93.onrender.com/api/v1/openapi.json).

The current application version is `1.16.0`. Integrations must use
`GET`, `HEAD`, or `OPTIONS`; no API keys are required. The following examples
show relative paths, which can be used on the public domain or on the backend
local `http://127.0.0.1:5002`.

## Recommended app strategy

To contain the number of requests, use aggregated endpoints and load
Details only when needed:

1. At startup, call `GET /api/v1/home?lingua=it`. Only one response contains
Current Grand Prix, drivers, teams, technical profile of the circuit,
the compatibility field retained for FIA updates (currently always `null`) and
the prediction ranking.
Load `GET /api/v1/stagione?lingua=it` only when the user opens
Upcoming GPs or past GPs: contains future calendar and official results
Q1, Q2, Q3 and race of the current season.
2. Save the answer, `ETag`, language, and acquisition date to the internal cache.
After five minutes, or when the app returns to the foreground, revalidate with
`If-None-Match`. A response `304 Not Modified` keeps the JSON already valid
saved and does not transfer the body again.
3. Call a driver or team card only when the user opens it. Use
the comparison endpoints to get two complete cards with one
request.
4. For all GP analysis, use the aggregate race detail, not a
separate request for each driver and team.
5. Clear or separate the cache when it changes `lingua`; revalidate it when
Change `versione` or the slug `garaAttuale.slug`.

It is not useful to call `/previsioni/piloti` immediately after `/home`, because the same
is already included in the Home. Similarly, the `/piloti` and
`/scuderie` only serve the views that want that isolated subset.
The `/health` endpoint is intended for operational monitoring and not polling
of the interface.

`/home` describes the current GP grid and may therefore differ from the
seasonal associations of the catalogue: at Monza 2026 it contains 22 participants,
with Lawson in Red Bull and Tsunoda in Racing Bulls. `/piloti` contains the
23 drivers registered in the season, including Hadjar. Replacement is saved
in the analysis of the event and does not change the database structure or profiles
used by the other GPs. In the cards, `indicatori` can be `null` until it is
a complete set of validated sources is available; the same applies to the aggregate
of a team if one of the drivers lined up does not yet have such indicators.

## Cache and Request Limit

The answers `2xx` explain:

- `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=60`;
- `ETag`, to be kept and returned with `If-None-Match`;
- `X-App-Cache: MISS|HIT|COALESCED`, relating to the backend cache;
- `Content-Language`, which identifies the catalog actually used;
- `RateLimit` and `RateLimit-Policy`, with the boundary state applied.

The backend's application cache considers a request without
`lingua` is the same request with `?lingua=it`. CloudFront retains
all queries in their own key for the bad parameters to arrive
to validation. Errors and health checks use `Cache-Control: no-store`.

The default limit is 1,000 requests per 15 minutes per IP address. If
An external backend synchronizes the data and distributes it from its own cache, the
number of its users does not multiply calls to Race Analysis Hub:
the synchronization frequency and endpoints you choose. If you `429`, don't
Perform close attempts and respect the rate limit headers.

The answers do not display a generic date of last update, because
Rankings, editorial analysis, charts and FIA documents have distinct cycles.
To avoid partial overwrites, a synchronizer must replace the
copy only after a complete and valid answer; may use `ETag` and
conditional requests to acknowledge an unchanged payload.

## Endpoint Catalog v1

| Method | Endpoint | Main Use |
|---|---|---|
| `GET` | `/api/v1` | API version, attributions, and index |
| `GET` | `/api/v1/health` | Service and database status, no cache |
| `GET` | `/api/v1/home` | Aggregate bootstrap recommended for your app |
| `GET` | `/api/v1/stagione` | Upcoming GPs & Q1/Q2/Q3 Results/Race of Finished GPs |
| `GET` | `/api/v1/lingue` | Six supported languages and default language |
| `GET` | `/api/v1/previsioni/piloti` | Forecast ranking only |
| `GET` | `/api/v1/confronti/piloti/{primoPilotaSlug}/{secondoPilotaSlug}` | Two complete pilot boards |
| `GET` | `/api/v1/confronti/scuderie/{primaScuderiaSlug}/{secondaScuderiaSlug}` | Two complete team cards |
| `GET` | `/api/v1/piloti` | Seasonal Driver Catalog |
| `GET` | `/api/v1/piloti/{pilotaSlug}` | Profile, indicators, analysis and performance of a pilot |
| `GET` | `/api/v1/scuderie` | List of teams |
| `GET` | `/api/v1/scuderie/{scuderiaSlug}` | Team Profile, Drivers, Gauges & Analysis |
| `GET` | `/api/v1/gare` | List limited to the current GP only |
| `GET` | `/api/v1/gare/attuale` | Full data of the current GP |
| `GET` | `/api/v1/gare/attuale/qualifica` | Qualifying classification of the current GP, once available |
| `GET` | `/api/v1/gare/{garaSlug}` | Current GP with all driver and team analysis |
| `GET` | `/api/v1/classifiche/piloti` | 2026 Drivers' Standings |
| `GET` | `/api/v1/classifiche/scuderie` | Team standings 2026 |
| `GET` | `/api/v1/gare/{garaSlug}/piloti/{pilotaSlug}/analisi` | Single driver analysis of the current GP |
| `GET` | `/api/v1/gare/{garaSlug}/scuderie/{scuderiaSlug}/analisi` | Single team analysis of the current GP |

After qualifying, `/previsioni/piloti` (and the forecast in `/home`) switches from
`fase: "pre_qualifica"` to `fase: "post_qualifica"`: the GP qualifying position weighs 50% (80% at Monaco)
and the other factors are scaled proportionally. The `qualifica` object reports source
(`openf1` or `manuale`) and update time. Qualifying is fetched from OpenF1 every 10
minutes after the session; the dashboard can force the fetch or enter the order manually
(`POST /api/dashboard/qualifica`, or `POST /api/admin/qualifica` with the admin token:
`{}` or `{"forza":true}`, `{"ordine":[slug,...]}`, `{"cancella":true}`).

All endpoints accept only the optional query
`?lingua=it|en|fr|pt|es|de`. Portuguese uses the European variant `pt-PT`,
exposed with API code `pt`. Invalid slugs and queries return `400`; a
absent resource or a race different from the current one returns `404`.
JSON property names and enum identifiers stay stable in every language; only
human-readable values are localized. This lets an integration switch language
without changing its parser or data model.

`GET /api/v1/stagione` includes the effective `lingua` and localizes all 23
Grand Prix names plus the F1DB transformation notice. Circuit names, driver
names, sporting codes, dates, lap times and results are stable source data and
therefore remain unchanged across languages.

The texts `circuitoTecnico.caratteristiche`, `circuitoTecnico.metodo` and
`profiloTecnico.metodo` also follow the required language in the home page and in the
Team comparisons. Technical codes (`dimensione`, `direzione`, `tipologia`,
`livelloCarico`, `stressFreni`, `stressGomme`) remain stable identifiers:
The client displays them using its own dictionary. Numbers, indexes, and sources
they do not change with language.

The technical texts are `backend/i18n/profiliTecnici.json` versioned, with
Italian in the original technical catalogs. The following are not MongoDB documents:
`verify-db` verifies the persisted data, while `verify-translations` checks
also the coverage of technical texts for all 12 circuits and six languages.
A change in these texts requires API release, without a new seed.

## Revalidation Example

```http
GET /api/v1/home?lingua=it HTTP/1.1
Accept: application/json
If-None-Match: W/"etag-salvato-dall-app"
```

With `200 OK`, the app replaces cached body and `ETag`. With
`304 Not Modified` retains the previous body. Each cache must distinguish
at least endpoints, path parameters, and language; do not reuse a response
Italian for a request in another language.

## Errors

v1 errors have a stable form and include `requestId`, which is useful for
Assistance:

```json
{
  "errore": {
    "codice": "PILOTA_NON_TROVATO",
    "messaggio": "Il pilota richiesto non esiste",
    "requestId": "2f1c7e5f-7f55-4f16-a29c-45f3f667ae21"
  }
}
```

Public responses are reusable under the conditions described in
[`LICENSE.md`](LICENSE.md) and [`NOTICE.md`](NOTICE.md).

### FIA Live Report Removal — September 4, 2026

The FIA live report is no longer shown on the website and in the updated app. The `aggiornamentiLive` field of the home page is kept for compatibility but always returns `null`, even with historical documents in the database. The server no longer starts the FIA automatic monitor. Historical data is not deleted; the technical profiles and their sources remain. This removal does not constitute a verification of the rights on the other sources.

### Forecast model — revised November 12, 2026

The active model is `dinamico-similarita-meteo-v2`. Endpoint paths and existing
factor keys are unchanged; legacy keys stay in `fattori` with zero weight. Weights:
car–circuit compatibility 43, driver–circuit compatibility 35, relevant technical
upgrades 8 (redistributed when not relevant), driver form over the last four GPs 10,
personal circuit history 5, normalised to 100.

Version 2 measures the driver as the margin over team-mates in the same race and
applies it to the current car; seasons before 2026 count 15% per year. Car results
are weighted by recency (half-life of four GPs) and circuit history is drawn
towards the driver estimate when editions are few.

Since December 26, 2026 circuit similarity is `similarita-tecnica-v3`: `confrontoCircuiti.dettagli`
has 14 weighted criteria in nine groups and `confronti` also includes Sakhir and Jeddah, with `round: null`.

The response contains `fase` (`pre_qualifica` or `post_qualifica`) and `qualifica`
(`disponibile`, `fonte`, `aggiornatoIl`, `pesoPercentuale`). After qualifying, the
`qualificaGp` factor weighs 50% (80% at Monaco, see `qualifica.pesoPercentuale`) and the other factors are scaled proportionally;
the team ranking uses `scuderiaQualificaGp`. Reconstructed backtest on rounds 2–20:
Spearman 0.686 before qualifying and 0.718 after it; winners 3/19 and 12/19.
Scores are descriptive indices, not win probabilities.

A confirmed grid penalty multiplies the base score by `0.65 + 0.35 * value/100`;
ordinary factors are rescaled and the penalty contribution uses the base index.
The private dashboard may add penalties and manual moves to every public forecast.

[Overall v2 review and backtest](docs/modello-piloti/REVISIONE-OVERALL-V2.md).

The site and native app do not display methodology, weights, contributions, or factor details. API fields remain available to clients: this change affects presentation and does not make the model private.

### Native-client compatibility in API v2

`analisi.prestazioni.affidabilita` remains editorial text (`string` or `null`),
as expected by the published FantaStats GP decoder. The measured mechanical
reliability index remains numeric in `analisi.affidabilita`,
`analisi.valutazioni.affidabilita` and `analisi.recapNumerici.affidabilita.valore`.
Do not replace the editorial field with a number: this prevents existing native
clients from decoding driver profiles and comparisons.

### App functions in API v2

All routes are under `/api/v2`, accept `lingua` (`it`, `en`, `fr`, `pt`, `es`, `de`) and are described in the
v2 OpenAPI contract, tag `Funzioni app`.

| Area | Routes |
| --- | --- |
| Season | `/calendario`, `/calendario.ics`, `/calendario/favorevole`, `/sessioni/{round}/{sessione}` |
| Tracks | `/piste`, `/piste/{circuitoId}`, `/piste/{circuitoId}/gomme`, `/piste/{circuitoId}/strategie` |
| Archive | `/archivio/gare?anno=`, `/archivio/gare/{anno}/{round}`, `/accadde-oggi` |
| Drivers | `/piloti/{pilotaSlug}/pagelle`, `/piloti/{pilotaSlug}/piste`, `/piloti/{pilotaSlug}/carriera`, `/traguardi`, `/confronti/multiplo?piloti=` |
| Statistics | `/statistiche/affidabilita`, `/pit-stop`, `/rimonte`, `/parita-di-auto`, `/sorprese`; `/aggiornamenti-tecnici` |
| Forecast | `/previsioni/weekend`, `/previsioni/simulatore`, `/previsioni/campionato`, `/previsioni/consigli` |
| Survey | `/sondaggio`, `POST`/`DELETE /sondaggio/voto`, `/wrapped`, `/wrapped/personale` |
| App | `/widget`, `/per-te?piloti=`, `/eventi?dopo=`, `/glossario`, `/automazione/weekend`, `POST`/`DELETE /dispositivi` |

- `/sondaggio/voto` and `/dispositivi` are the only public routes that accept writes: 30 writes every 15 minutes
  per address, bodies up to 4 kB. The participant is a random UUID v4 created on the device; no name, email or IP
  address is stored. Send it in the body when voting and in `X-Partecipante` to read or delete one's own votes.
  Personal answers are never cached.
- Survey answers live only until the next survey opens, on the Thursday of the next Grand Prix: then the automation
  deletes them and `/wrapped` for the past race answers `404 WRAPPED_NON_DISPONIBILE`.
- `/sessioni/{round}/{sessione}` returns the classification of a finished session (`fp1`, `fp2`, `fp3`,
  `qualifica_sprint`, `sprint`, `qualifica`, `gara`). `stato` is `futura`, `in_corso`, `in_attesa` (finished, times not
  published yet: retry after a minute) or `disponibile`. Times come from OpenF1 and stay in memory only; qualifying,
  sprint and race switch to the archive once imported. `slug` is `null` for a driver missing from the archive.
- `/previsioni/simulatore?penalita=` accepts places (`leclerc:5`), back of the grid (`norris:fondo`) and pit lane
  start (`russell:box`).
- Errors have the form `{"errore":"CODICE"}`. `404 PREVISIONE_NON_DISPONIBILE` means the automation has not run yet;
  `503 FUNZIONE_NON_ATTIVA` means the survey and device tables are missing.
- `tendenza` and `indiceFavore` compare a driver with their own average in the same car and season. In 2015–2026 a
  clear tendency repeated in the same direction 55% of the time: present it as a hint, not a prediction.
- `sostituzioni` in `/previsioni/weekend` lists the drivers replaced at this GP (`entra`, `esce`, `scuderia`).
  A debutant without history has `slug` equal to the identifier and may lack number or nationality.
- `null` means no data, never zero: `indiceFavore`, `tendenza`, `gareSuQuestaPista` and
  `rimonteDiQuattroPostiPercentuale` are `null` without a sample. `gareConDati` and `pilotiConDati` give its size.
- `/piste` returns `gareOsservate` and `affidabilita` next to `safetyCarPercentuale`: show them together, since the
  sample is a few races per track.
- Driver and team objects carry the same fields as v1: `abbreviazioneNome`, `numeroVettura`, `nazionalitaIso2`,
  `nazionalitaIso3` and the team `abbreviazione`.
- `/aggiornamenti-tecnici` quotes the FIA descriptions in their original language (`linguaDescrizioni: "en"`).
- `/automazione/weekend` shows whether new results wait for the FIA (`risultati.inAttesaDellaFia`) and which rounds
  already have ratings, tyre stints and safety car data (`risultati.roundsMisurati`).
- `/eventi?dopo={ultimoId}` lists news in order. Use it for local notifications while push is not configured.
