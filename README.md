Guide rapide: [Comandi](README-COMANDI.md) · [Struttura](README-STRUTTURA.md)

# Race Analysis Hub

Race Analysis Hub is an independent application for exploring Formula 1 World
Championship data, results, and editorial analysis.

The **Race Analysis Hub** public website homepage is the official promotional
landing page for the native **FantaStats GP** app. It links directly to the verified
[App Store listing](https://apps.apple.com/it/app/fantastats-gp/id6808340219?l=en-GB).
The public API, Swagger documentation, support page, and privacy policy
remain available at their existing URLs.

The frontend is built with React and Vite, the API with Node.js and Express,
and Supabase PostgreSQL provides data persistence. The relational schema,
data provenance and migration notes are documented in
[MIGRAZIONE_SUPABASE.md](MIGRAZIONE_SUPABASE.md). The public APIs are anonymous,
documented with Swagger and read-only, except for survey votes and device registration in API v2.

The current project and API version is `1.16.0`.

The final section of the landing page presents a driver prediction ranking for
the current Grand Prix only. Before qualifying, the model combines the current
car's results on similar 2026 circuits, the driver's margin over team-mates,
recent form, personal circuit history and relevant confirmed technical upgrades.
After qualifying, the Grand Prix qualifying order is added with a 50% weight (80% at Monaco).
Updates that are not yet official but are supported by concrete evidence are
marked as provisional and receive no prediction bonus until they are confirmed.

The home page uses each Grand Prix's position in the official season calendar,
which is separate from the internal order in which analyses are published.

## Links

- [Public website](https://www.race-analysis-hub.it)
- [FantaStats GP on the App Store](https://apps.apple.com/it/app/fantastats-gp/id6808340219?l=en-GB)
- [FantaStats GP support](https://www.race-analysis-hub.it/assistenza.html)
- [Support page management](ASSISTENZA.md)
- [Swagger documentation, v1 and v2](https://f1-stats-5v93.onrender.com/api/docs)
- [OpenAPI v1](https://f1-stats-5v93.onrender.com/api/v1/openapi.json) and
  [OpenAPI v2](https://f1-stats-5v93.onrender.com/api/v2/openapi.json)
- [Integration and caching guide](API.md)

## Seasons and app functions

API v2 and the website answer for the 2027 season: entrants, teams, standings and next Grand Prix. With `?anno=2026`
API v2 returns the finished season; API v1 stays on that archive.

API v2 also has the functions used by the app: calendar with countdown, classification of every session, tracks,
race archive, driver ratings and careers, statistics, weekend forecast, simulator, championship simulation, weekend
survey and widget data. During the weekend they update on their own, and every Monday a check moves everything to the
next Grand Prix: see
[the automation](docs/supabase/AUTOMAZIONE-GP.md). Routes and rules are in [`API.md`](API.md#api-v2).

## MotoGP

API v2 also covers the MotoGP premier class under `/api/v2/motogp`: results, standings and careers from 1949, tracks,
statistics, the 2027 calendar and entries, weekend forecast and championship simulation. The data come from open sources,
are compared with each other and carry the outcome of the check. Routes are in [`API.md`](API.md#motogp-in-api-v2);
sources, rules and limits in [the method](docs/motogp/METODO.md), checks in
[the verification report](docs/motogp/RAPPORTO-VERIFICA-2026-12-31.md). The website and the app do not show MotoGP yet.

## Languages and translations

The frontend and API support six languages:

| Parameter | Language | Variant |
|---|---|---|
| `it` | Italiano | default |
| `en` | English | English |
| `fr` | Français | French |
| `pt` | Português | European Portuguese (`pt-PT`) |
| `es` | Español | Spanish |
| `de` | Deutsch | German |

The frontend selects the first supported browser language, remembers the
choice, and sends the `lingua` parameter with every request. The global
selector displays each language's native name and code and is accessible by
keyboard and assistive technologies.

Integrations can request English content with:

```http
GET /api/v1/home?lingua=en
```

Each v1 response declares the effective language in the `lingua` field, when
included in the relevant schema, and in the `Content-Language` header. The API
defaults to `it`; an unsupported code returns HTTP `400` with
`LINGUA_NON_SUPPORTATA`. `GET /api/v1/lingue` returns the current list.

`GET /api/v1/home` includes the race, drivers, teams, and prediction ranking,
allowing an external landing page or feature to load all bootstrap data with a
single request. Public responses use a shared five-minute cache and coalesce
simultaneous requests to reduce load on Render and Supabase PostgreSQL. Clients with
their own cache should store the `ETag` header and revalidate with
`If-None-Match`. If the data has not changed, the API returns `304` without
transferring the JSON again. The complete strategy is documented in
[`API.md`](API.md).

The home response represents the current Grand Prix entry list only. For Monza
2026, it exposes Lawson with Red Bull and Tsunoda with Racing Bulls without
changing the season-long associations stored in the catalogue.
`GET /api/v1/piloti` therefore remains the catalogue of all 23 drivers present
during the season, while the home response, analyses, and prediction contain
the 22 drivers entered for the event.

Translations are versioned locally with the application and database seed.
Runtime requests never contact a translation provider. Release checks verify
the exact structure of every API and interface catalogue, all 23 calendar race
names, error messages, technical labels, sporting codes, numbers and proper
names in all six languages. Azure remains an optional legacy helper only; it is
not required for maintenance or publication. The offline procedure is
documented in [`LOCALIZZAZIONE.md`](LOCALIZZAZIONE.md).

## Driver identity data

Release `1.5.0` enriched driver responses without changing routes, parameters,
or HTTP methods. The `codice` and `numero` fields remain available, while more
explicit names and data useful for localisation and graphics were added:

| Field | Meaning | Example |
|---|---|---|
| `abbreviazioneNome` | driver's sporting code | `LEC` |
| `numeroVettura` | car number | `16` |
| `nazionalitaIso2` | ISO 3166-1 alpha-2 code | `MC` |
| `nazionalitaIso3` | ISO 3166-1 alpha-3 code | `MCO` |
| `scuderia.abbreviazione` | short team code | `FER` |
| `scuderia.colore` | hexadecimal RGB colour | `#E8002D` |

The same compact objects are reused in analyses, standings, and predictions so
that field meanings remain consistent throughout the API.

## Percentage indicators and comparisons

Driver profiles expose three percentage indicators when the required sources
have been validated. Otherwise, `indicatori` is `null`; no unsupported values
are estimated. Wet-weather performance also includes the counts used in the
calculation:

- `bravuraBagnatoPercentuale`: wet races won, finished ahead of a classified
  teammate, or finished ahead of at least half of the classified direct rivals
  identified in the championship top 10 after that race, divided by wet races
  actually started. DNS entries are excluded, and other drivers' retirements
  do not improve the result;
- `gareConPioggiaPositive`: number of wet races considered positive under the
  criteria above;
- `gareConPioggiaDisputate`: number of starts in races run fully or partly in
  wet conditions;
- `erroriPilotaPercentuale`: races with a documented driver error divided by
  all of that driver's starts;
- `erroriFataliPercentuale`: races ended or definitively compromised by a
  driver error, again divided by all starts rather than by the number of
  errors. In published profiles, this remains lower than the overall driver
  error percentage.

Team indicators aggregate and weight the careers of the drivers entered in the
current Grand Prix. If a verified profile is missing, the aggregate is `null`.
This avoids directly comparing non-equivalent team histories and identities.
After each new Grand Prix, `npm run gp` updates these cumulative values without
resetting their history.

The frontend provides a `/confronto` page for comparing two drivers or two
teams. The equivalent API endpoints are:

```text
GET /api/v1/confronti/piloti/{primoPilotaSlug}/{secondoPilotaSlug}
GET /api/v1/confronti/scuderie/{primaScuderiaSlug}/{secondaScuderiaSlug}
```

Each comparison entry contains the same information as the corresponding
single profile: profile data, standings, indicators, Grand Prix analysis, and
season form.

## Local development

Requires Node.js `22.12.0` or later within the supported major-version range.
Install dependencies and start the backend and frontend in separate terminals:

```bash
npm ci --prefix backend
npm ci --prefix frontend
npm --prefix backend run dev
npm --prefix frontend run dev
```

The backend runs at `http://localhost:5002` and the frontend at
`http://localhost:5173`.

With `DATA_PROVIDER=postgres` and `SUPABASE_DB_URL` configured,
`npm --prefix backend run dev` and `npm --prefix backend start` use Supabase.
Without that provider setting, the development command retains its temporary
in-memory MongoDB preview of the local seed. The `seed` command is legacy and
cannot overwrite PostgreSQL.

## Reusing the API

The official APIs are read-only, except for survey votes and device registration in API v2:
consumers cannot modify the Race Analysis Hub database. Responses may, however, be copied, displayed, and customised in the
consumer's own software, including for commercial purposes. For example, a
consumer may locally rewrite `aggiornamentiInArrivo` without changing the
original source.

To minimise requests, use `/api/v1/home` for bootstrapping, the comparison
endpoints instead of two separate requests, and `/api/v1/gare/{garaSlug}` when
all analyses for a Grand Prix are required. Load individual profiles only when
the user opens them. Routes, caching, `ETag` handling, errors, and rate limits
are summarised in [`API.md`](API.md).

Public API responses are distributed under CC BY 4.0. Users must credit
`Race Analysis Hub — Marco Tannoia`, preserve F1DB attribution for quantitative
data, and clearly identify any modifications. The complete terms are available
in [`LICENSE.md`](LICENSE.md) and [`NOTICE.md`](NOTICE.md).

## Data and licences

The 2026 standings, 2023–2025 race and qualifying results, and 2026 quantitative
charts are derived from
[F1DB v2026.17.0](https://github.com/f1db/f1db/releases/tag/v2026.17.0),
distributed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Race Analysis Hub
filters and normalises the data. Editorial content is original to the project
and, when returned by the public API, may also be reused under the terms in
`LICENSE.md`.

MotoGP data are under CC BY-SA 4.0 and derive from Wikipedia, Wikidata, OpenStreetMap and Open-Meteo.

See [`NOTICE.md`](NOTICE.md) and [`LICENSE.md`](LICENSE.md) for attribution,
trademark information, and reuse terms.

Team colours are checked against the official
[Formula 1 Teams](https://www.formula1.com/en/teams) page. Nationality codes use
[ISO 3166-1](https://www.iso.org/iso-3166-country-codes.html), while team
abbreviations are stable editorial identifiers maintained by Race Analysis
Hub.

Career starts and indicator results come from the same F1DB snapshot. Wet-race
classification is editorial and documented in [`NOTICE.md`](NOTICE.md); a
Grand Prix is classified as `misto` only when it contains significant wet and
dry phases. Driver errors are counted conservatively from documented
individual incidents and penalties.

## Driver prediction ranking

The comparison index ranges from 0 to 100 and is included in the home response.
`GET /api/v1/previsioni/piloti` returns the full ranking, including the driver and
team rankings, the active model (`dinamico-similarita-meteo-v2`) and the phase
(`fase`). It is not a win probability.

| Factor | Weight | Calculation |
|---|---:|---|
| Car–circuit compatibility | 43 | 2026 results of the team on circuits similar to the target, weighted by similarity and by recency (half-life of four GPs); forecast weather changes the similarity of wet and dry editions |
| Driver–circuit compatibility | 35 | Current car value plus the driver's average margin over team-mates in the same races; seasons before 2026 count 15% per year, small samples stay close to the car value |
| Relevant technical upgrades | 8 | Only when a confirmed upgrade matches the circuit demands; otherwise its weight is redistributed |
| Driver form, last four GPs | 10 | Regular race results, later races weighted more |
| Personal circuit history | 5 | Past editions on the same circuit, drawn towards the driver estimate when editions are few |

Circuit similarity uses `similarita-tecnica-v3`
([method](docs/similarita-circuiti/METODO-V3.md)).

Weights sum to 101 and are always normalised to 100. Legacy factor keys remain in
the response with zero weight for published native clients. Confirmed penalties
multiply the index by `0.65 + 0.35 * value/100`; the private dashboard can add
penalties and manual moves.

**Saturday update.** `GET /api/v1/gare/attuale/qualifica` exposes the qualifying
classification of the current GP once available. The server fetches it from
OpenF1 every ten minutes after the session; the dashboard can force the fetch or
enter the order manually. The forecast then switches from `pre_qualifica` to
`post_qualifica`: qualifying weighs 50% (80% at Monaco) and the other factors are scaled down.

**Weekend engine.** `node backend/scripts/prevediWeekend.js --anno 2027 --round 1` forecasts a GP
from times and gaps, at four stages of the weekend, with win probabilities. The app functions in API v2
(`/api/v2/previsioni/weekend` and the routes built on it) use its order; API v1 keeps the weighted model. Method and results: `docs/modello-piloti/MOTORE-WEEKEND.md`.

**Accuracy.** Reconstructed backtest on 2026 rounds 2–20, using only data
preceding each GP:

| Metric | Previous model | Pre-qualifying v2 | With qualifying (Saturday) |
|---|---:|---:|---:|
| Spearman, complete order | 0.678 | 0.686 | 0.718 |
| Mean error, regular finishers (positions) | 2.19 | 2.04 | 1.95 |
| Winners | 2/19 | 3/19 | 12/19 |

Alternative weights, practice-session times and long runs, reliability penalties
and recent points did not improve out-of-sample accuracy and were not adopted.
Details: [overall v2 review](docs/modello-piloti/REVISIONE-OVERALL-V2.md).

**Analysis scores.** Race pace uses the whole season, weighted by recency and
comparable laps; tyre management and circuit history are drawn towards neutral
or seasonal values when samples are small, so a single race no longer produces
0 or 100.

## Data maintained manually

For 2027, results, ratings, tyre stints, safety car periods, session times, replaced drivers and grid penalties are
[collected automatically](docs/supabase/AUTOMAZIONE-GP.md). Only the Pirelli compounds chosen for each race and
the 2027 driver-by-circuit outlook are entered by hand.

The rest of this section concerns the 2026 catalogue used by the website and by requests without `anno`.
No single update date can accurately describe the entire payload because each
data group changes at a different cadence. Manual tasks include:

- **After each Grand Prix:** complete `backend/data/aggiornamento-gp.json`
  through `npm run gp` with results, standings, conditions, errors, and
  editorial notes. The script also updates cumulative indicators, selects the
  next Grand Prix and stores an auditable file in `backend/data/archivio-gp/`.
  Database imports and verification replay those archives over the base F1DB
  snapshot, so post-race standings and edition history remain reproducible.
- **When F1DB publishes a useful release:** regenerate
  `backend/data/f1db-*-derivato.json` with
  `npm run sync-f1db -- <directory>`. This updates standings, quantitative
  form, and historical results.
- **When current-Grand-Prix assessments change:** review driver and team
  analyses, penalties, technical upgrades, sources, and six-language
  translations in `backend/data/dati-iniziali.json`.
- **When new technical evidence becomes available:** review
  `backend/data/profili-tecnici-2026.json` and, when circuit data or
  requirements change, `backend/data/circuiti-tecnici-2026.json`.
- **When the calendar, entry list, or team identity changes:** update the
  relevant records in `backend/data/dati-iniziali.json`, then rerun the data
  quality and translation checks.

The historical FIA live-report records remain stored, but the website and
updated native app no longer display the live report. The backend no longer
starts the automatic FIA monitor, and `aggiornamentiLive` is retained only for
compatibility and always returns `null`.

## Operational guides

- [Changelog](CHANGELOG.md)
- [API, endpoints, and caching](API.md)
- [Deployment](DEPLOYMENT.md)
- [Weekend and post-race automation](docs/supabase/AUTOMAZIONE-GP.md)
- [Post-Grand-Prix update](post-gp.md)
- [Weekend engine](docs/modello-piloti/MOTORE-WEEKEND.md)
- [MotoGP: data, rules and forecast](docs/motogp/METODO.md)
- [Editorial content](fix-frontend.md)
- [Localisation](LOCALIZZAZIONE.md)

### Technical-data translations

Circuit characteristics and technical-method descriptions are localised by the
API in all six supported languages. The
`backend/i18n/profiliTecnici.json` catalogue covers all 12 circuits currently
included, while Italian remains in the original technical catalogues.
`npm run verify-translations` checks these texts in addition to the translations
of editorial documents stored in PostgreSQL. Technical codes remain stable and are
translated through client-side dictionaries. Releasing these translations
requires a backend deployment but no new database seed. See [API.md](API.md)
for details about the language-specific contract and caching behaviour.
