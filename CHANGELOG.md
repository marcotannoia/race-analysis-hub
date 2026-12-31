# Changelog

## Data checked field by field from 2023 — 2026-12-31

- Compare every field of the 93 races from 2023 to 2026 with other sources and correct those that at least two sources
  contradict: session times, distances, penalties, grids, pit stops, retirements, disqualified laps and career totals.
- Keep the 133 corrections, with their sources, in `backend/data/correzioni-f1db.json` and apply them to every F1DB release.
- Update entrants, engines and engine manufacturer totals when a 2027 race is imported.
- Report: `docs/verifica-database-2026-12-31/RAPPORTO.md`.

## MotoGP in API v2 — 2026-12-31

- Add 30 routes under `/api/v2/motogp`: premier class from 1949, 2027 calendar and entries, careers, tracks, statistics,
  weekend forecast, simulator and championship simulation, in six languages.
- Take the data from open sources and mark every result with the outcome of the comparison between them.
- Update the season on its own: a race enters only when its page and the season table agree.
- Keep closed seasons in a 0.6 MB file; the database holds one row for the current season.
- Compare every 2023-2026 value with other sources and correct 130 of them, kept in
  `backend/data/motogp/correzioni.json` with old value, new value, reason and sources.
- Add practice, warm-up, the missing 2024-2025 qualifying, fastest Sprint laps and official corner counts.
- Prepare 2027: new weekend format with two grids, provisional entries marked as such.
- Report: `docs/motogp/RAPPORTO-VERIFICA-2026-12-31.md`.
- No change to the Formula 1 routes, data and forecasts.

## Calendar in race order — 2026-12-28

- Keep the Grands Prix in the order they are run: when OpenF1 moves a race, it takes its new place in the list and in
  the next Grand Prix, and keeps its round number.
- Give the race day of the circuit in `/api/v2/stagione`: Las Vegas is on 20 November 2027, not on the 21st (UTC).

## Survey votes on the public domain — 2026-12-28

- Accept votes, their deletion and the personal summary on `www.race-analysis-hub.it`: CloudFront rejected them, so the
  app could not send them. The app does not need an update.
- Count request limits per caller. They counted the Cloudflare node in front of Render, so people on the same node shared
  the 30 survey answers, the 1,000 requests and the 5 dashboard sign-in attempts every 15 minutes.

## 2027 by default and Monday check — 2026-12-28

- Answer for the 2027 season in API v2 and on the website. Standings, current Grand Prix, qualifying and driver forecast
  have a 2027 form too; `anno=2026` returns the finished season. API v1 does not change.
- Add a check every Monday from 6:00 Italian time: calendar, results, ratings, track outlook and forecast are read and
  computed again for the next Grand Prix, and retried until complete. `/automazione/weekend` reports it.
- Recompute the driver and track outlook after every 2027 race, with the same formulas.
- Recompute the forecast when the results of the last race arrive: it used to wait for the next penalty search.
- Stop the false "calendar changed" notice sent every 12 hours.
- Read the latest F1DB release from its page when GitHub limits API requests.

## Documentation and API v2 contract — 2026-12-28

- Describe the 2027 answers in the v2 OpenAPI contract: home, season, profiles and comparisons had only the 2026
  form. Add `anno`, the bodies of the errors and the `304` and `429` answers.
- Fix the v1 contract where it was stricter than the real answers. No answer changes in either version.
- Show both v1 and v2 in Swagger at `/api/docs`, starting from v2.
- Rewrite the API guide for v2 and update the operating guides for the 2027 season and the weekend automation.
- Correct the app privacy page: the favourite drivers are sent to the server to build the Home, without being
  stored, and app requests also go through CloudFront.

## 2027 season in API v2 — 2026-12-27

- Accept `anno` (2027 or 2026) on home, season, profiles, comparisons, favourites and technical upgrades. For
  2027 use the 2027 entrants and teams, points from 2027 races only, and the next Grand Prix. Without `anno`
  the answers do not change. An unknown season returns 404 with `STAGIONE_NON_DISPONIBILE`.
- Fix the public cache: a request interrupted by the client no longer blocks that address for everyone.
- Check for new post-race data by date instead of scanning the 70 MB archive every 30 seconds, and never make
  pages wait for that check: every API request used to stop for 4–6 seconds.
- Add `/sessioni/{round}/{sessione}` with the classification of every finished session of the weekend, read from
  OpenF1 on request and never written to the database.
- Delete survey answers automatically when the next survey opens, and close the past wrapped with them.
- Accept a pit lane start (`box`) in the simulator.
- Apply the short public cache to dynamic routes with path parameters too.

## App functions in API v2 — 2026-12-27

- Add 35 `/api/v2` routes for the app: 2027 calendar with countdown and `.ics`, track pages, race archive,
  driver ratings, careers and milestones, reliability, pit stops, positions gained, equal-car ranking,
  surprises, technical upgrades, what-if simulator, championship simulation, picks, favourable calendar,
  survey and wrapped, widget, favourites, 2–4 driver comparison, glossary, event feed and device registration.
- Update the weekend forecast automatically with `motore-weekend-v1` after every session. Search grid
  penalties in FIA documents and 11 news feeds 72, 55, 40, 24, 12, 6 and 1 hours before FP1 and 1, 6, 12 and
  20 hours after the end of qualifying. News counts only when two independent publishers agree and state the
  penalty as a fact: hypotheses, questions and predictions are discarded.
- Import completed 2027 races from F1DB automatically, only after they match the FIA final classification.
  Fix the import of tables that only have a key column.
- Detect replaced drivers from the OpenF1 session lists and update forecast, survey and calendar.
- Measure pace and tyre ratings, tyre stints and safety car periods of every new race automatically. Checked
  against the published archive: 84 races, about 76,000 values, four differ by 0.1.
- Return `null` instead of zero when a driver has no data on a track. Add the sample next to the safety car rate.
- Name past Grands Prix in all six languages and check the app texts in `npm run verify-translations`.
- Add `app.survey_vote` and `app.device` (migration `20261227100000`). Without them the survey and device
  routes answer `503 FUNZIONE_NON_ATTIVA`. Push delivery also needs the `APNS_*` variables.

## Monaco qualifying weight and weekend engine — 2026-12-26

- After qualifying, the qualifying order weighs 80% at Monaco instead of 50%, for drivers and teams.
  Twelve editions (2014–2026): mean error 2.01 → 1.73 positions.
- Add the weekend engine `motore-weekend-v1` (`services/motoreWeekend.js`) and its command
  `scripts/prevediWeekend.js`: ratings from times and gaps, weights estimated from past races, four
  weekend stages, win probabilities, live OpenF1 sessions. The public API still uses the weighted model.
- Held-out seasons 2023–2026 (87 GPs), regular-finisher error: Thursday 2.49 → 2.43, after Friday
  practice 2.41, before qualifying 2.35, after qualifying 2.01 → 1.95. Winners 35 → 37 on Thursday,
  51 → 53 after qualifying. Method and limits: `docs/modello-piloti/MOTORE-WEEKEND.md`.

## Startup resilience — 2026-12-26

- Retry the startup database reads for up to three minutes when PostgreSQL is temporarily unavailable
  (restart, refused connections, timeouts). Wrong credentials and other errors still stop the server at once.

## Circuit similarity v3 — 2026-12-26

- Replace the 22 equally weighted criteria with `similarita-tecnica-v3`: 14 criteria in nine weighted
  groups (straights and overtaking zones 20, top speed 8, slow/medium corners 10, fast corners 10,
  downforce 20, braking and traction 20, direction changes 10, temperatures 10, track type 2; scaled
  from 110 to 100). Telemetry is measured with one method on every track.
- Remove rain, humidity, wind, race distance and altitude from the score.
- Add Sakhir and Jeddah. Portimão and Istanbul are missing: no public telemetry.
- Declared similar/opposite pairs ordered correctly 66% → 89%. The 2026 final-ranking backtest is
  unchanged (regular-finisher error 2.03 → 2.02, winners 5 → 4 of 22, within noise).
- `confrontoCircuiti.metodo` is now `similarita-tecnica-v3`, `dettagli` has 14 items and `confronti`
  up to 24. Database profiles remain on v2.
- Method, sources and limits: `docs/similarita-circuiti/METODO-V3.md`.

## Race archive, tyre-set ratings and 2027 outlook — 2026-12-26

- Add per-driver ratings for every 2023–2026 race on the 2027 circuits plus the whole 2026
  season, the 2027 calendar and line-up, and a driver-by-circuit outlook for 2027.
- Rate every race tyre set since 2025: duration score, degradation score and an identifier with
  compound and laps (`C3-27G`); rate compounds per driver and session, qualifying included.
- Fix race-pace evidence: races restarted after a red flag were excluded entirely (Monza 2026,
  Interlagos 2023), and OpenF1 stint boundaries are now aligned to official pit stops.
- Recompute the published 2026 pace and tyre scores and the season-level scores up to round 23.
- Add read-only API v2 lists `stint-gomme` and `mescole` for the current circuit.
- Add the read-only API v2 list `prospetto`: every 2027 driver on every 2027 circuit,
  filterable by `anno`, `circuito`, `pilota` and `scuderia`.
- Method, sources and limits: `docs/archivio-stagioni-2027.md`.

## Forecast model v2, overall v2 and Saturday qualifying — 2026-11-12 (API contract 1.16.0)

- Introduce `dinamico-similarita-meteo-v2`: the driver factor is the margin over
  team-mates applied to the current car (pre-2026 seasons at 15% per year), car
  results weighted by recency (half-life four GPs), circuit history shrunk towards
  the driver estimate. User weights 43/35/8/10/5 unchanged. Backtest rounds 2–20:
  regular-finisher error 2.19 → 2.04, Spearman 0.678 → 0.686, podium 33 → 38/57.
- Recompute race pace, tyre management and circuit-history scores for all twelve
  database GPs (401 analyses, 1,588 scores): no 0/100 values from single races.
- Add `GET /api/v1/gare/attuale/qualifica` and its v2 counterpart, automatic
  OpenF1 qualifying ingestion and manual dashboard/admin entry. After qualifying the
  forecast exposes `fase: "post_qualifica"` with a 50% `qualificaGp` factor
  (backtest winners 3 → 12/19, Spearman 0.718).
- Evaluate and reject new weights, practice times, practice long runs, reliability
  penalties and recent points: none improved out-of-sample accuracy.
- Add `backtestModelloDinamico.js` and `ricalcolaOverallV2.js`; correct the OpenAPI
  `modello` field, which still declared the October model.

## Timing evidence and recent-form forecast — 2026-10-05

- Acquire 46 race sessions and replace generic missing-data text in all 396
  driver/team analyses with filtered timing, stint sequences and explicit projections.
- Verify five FIA component registers for all eleven teams; preserve unknown
  per-car installation and lap-time gains rather than infer them.
- Introduce `forma-recente-v1`, with at least 50% championship weight and
  rolling three-event calibration. Progressive regular MAE: 2.400 to 2.276;
  reused final-four diagnostic: 2.282 to 2.197. Complete-order errors also improve.
- Keep API paths, eight factor keys, penalties and six-language compatibility.

## Forecast calibration — 2026-10-05 (API contract 1.16.0)

- Search all 4,598,126 integer-percent combinations on sixteen completed GP;
  store per-weekend optima, global fit, documented exclusions, progressive tests
  and a fixed chronological holdout.
- Preserve the optimized candidate as unpromoted after the failed holdout;
  select the championship reference for the active forecast.
- Retain endpoint paths and eight ordinary factor keys, with zero weight for
  unsupported factors; preserve monotonic penalties and six-language output.
- Store calibration and both forecast variants on Atlas; native JSON decoding
  remains compatible without a new app binary.

## 1.16.0 — 2026-09-16

### Complete six-language contract

- completed the French, European Portuguese, Spanish and German technical UI
  catalogues instead of inheriting English values, and localized the landing
  page text, accessibility labels and screenshot descriptions;
- localized all 23 Grand Prix names and the F1DB transformation notice returned
  by `GET /api/v1/stagione`, which now explicitly includes the effective
  `lingua` field;
- localized the display names returned by the API language catalogue while
  keeping codes, native names, property names and enum identifiers stable;
- added strict backend and frontend translation verification for catalogue
  shape, empty values, accidental Italian fallbacks, placeholders, sporting
  codes, years, numbers and proper names.

### Publication readiness

- made OpenAPI validation portable on Windows by running the installed Redocly
  CLI through Node instead of spawning a `.cmd` shim;
- updated the OpenAPI contract, deployment guide, API guide and localization
  runbook for the fully offline publication checks;
- verified the F1DB `v2026.14.0` snapshot and the amended 23-round 2026 calendar
  against their current primary sources.

## 1.15.0 — 2026-09-15

### Baku and quantitative data

- moved the published analysis to the Azerbaijan Grand Prix after Madrid and
  refreshed all 22 driver and 11 team cards with the current standings,
  relevant recent results, tyre selection, participation caveats, and dated
  technical-update evidence;
- updated the reproducible quantitative snapshot to F1DB `v2026.14.0`, which
  includes Madrid, while keeping record counts and database identifiers stable;
- aligned current, past, and future race sections without changing the native
  application bundle.

### Prediction model v3

- made car–circuit compatibility the primary basis together with observed
  performance on the two most similar completed 2026 circuits;
- added a ten-dimension weighted-distance calculation and exposed the selected
  comparison circuits through the public API;
- set the eight ordinary weights to 42% compatibility, 28% similar-circuit
  results, 10% relevant upgrades, 8% recent driver form, 5% season form, 3%
  qualifying, 2% personal history, and 2% recent team form;
- prevented absence from being treated as a retirement and kept announced but
  unverified upgrades neutral.

## 1.14.0 — 2026-09-13

### Madrid post-race data

- recorded the official provisional classification of the inaugural Madrid
  Grand Prix for all 22 starters, including qualifying phase, finishing status,
  fastest laps, tyre stints, reliability notes and documented penalties;
- updated the complete 23-driver and 11-team championship standings and moved
  the published analysis from Madrid to Azerbaijan;
- archived the source URLs and the provisional status of the classification so
  that a later FIA amendment can be audited and applied without ambiguity;
- updated cumulative starts and conservative driver-error indicators, while
  preserving explicitly unavailable profiles as `null`; the previously missing
  Monza increment was backfilled from the FIA final classification and Pérez's
  documented five-second race penalty.

### Reproducibility

- the seed and database verifier now replay archived post-race updates over the
  versioned F1DB snapshot, reproducing standings, race state and edition history;
- post-race templates and validation use the 22 participants in the actual GP,
  while championship standings continue to cover all 23 season drivers;
- team results use the driver-team association of the specific event, including
  Lawson for Red Bull and Tsunoda for Racing Bulls at Madrid;
- added regression tests for event-specific line-ups and archived-data replay.

## 1.13.0 — 2026-09-06

### Forecasts and technical profiles

- revised the 0–100 technical profiles of the eleven teams with justifications,
confidence and date of review;
- Linked car-circuit compatibility to the ten technical capabilities
weighted on the demands of the route;
- updated the forecast weights: compatibility 60%, recent pilot form 15%,
Relevant updates 7%, 2026 driver trend 7%, recent team form
5%, qualification 3% and personal history 3%;
- added the team's performance in the last three GPs using both
cars and the actual associations of each event;
- Limited the bonus of upgrades to benefits that correspond to a
important circuit request;
- removed from the site and native app methodology, weights, contributions and details of the
factors, while keeping this data in the public API contract.

## 1.12.0 — 2026-09-02

### Data from the Italian Grand Prix

- Hadjar's substitution applied exclusively at Monza: Lawson is
associated with Red Bull and Tsunoda to Racing Bulls without changing the master data
seasonal or the MongoDB structure;
- added profile, 2026 standings, Monza history, full analysis and
translations by Tsunoda, updating home and forecast ranking to the 22
actual participants;
- updated the quantitative snapshot to F1DB `v2026.12.0`;
- the Ferrari ADUO update and the bass-specific rear wing have been registered
loaded, maintaining the Alpine package already announced for Colapinto;
- editorial indicators without a complete set of validated sources remain
`null`, including their team aggregates, instead of using estimates.

### Documentation and API

- added a unique endpoint guide with a bootstrap strategy,
lazy loading and internal caching for apps that reuse the API;
- Document conditional revalidation with `ETag`/`If-None-Match`,
`304` response and cache and rate limit headers;
- Descriptions, wet counts and forecast weights aligned with the contract
actually implemented;
- completed the index returned by `/api/v1` with `health` and `gare`;
- Unified equivalent non-language and language-free requests with
`?lingua=it`, keeping invalid queries isolated;
- added `npm run verify-docs` to check versions, local links and
coverage of documented endpoints.
- documented the distinction between the seasonal catalog of 23 drivers and
GP line-up of 22 participants, including temporary associations.

## 1.11.0 — 2026-08-30

### Interface

- removed the "General" tags from Tyre Management and Race Pace, now presented with
a more discursive prose;
- replaced the boxes of the years in the historical results with red labels,
centered and underlined;
- reduced the circuit board to the six main data and moved the
features in full-width widgets with arrow and indentation;
- linked the progressive of the home to the official Formula 1 calendar instead of
to the editorial subset of the database.

### Data and translations

- Added `ordineCalendario` to races and `totaleGareCalendario` to metadata
of the home;
- rewritten the tyre management and race pace analyses at Monza in all six
languages, preserving years, achievements, points and technical context;
- added the Ferrari ADUO 2 update as unofficial information but
expected, with public source and without bonuses in the forecasting model;
- fixed the Cadillac card without history comparable to Monza.

### Compatibility

- existing routes, methods and fields remain unchanged; the new calendar fields
are additional;
- OpenAPI, quality checks, tests, and operations guides are aligned with the release.

## 1.10.0 — 2026-08-29

### Interface

- redesigned the analysis of drivers and teams with a hierarchy of branches for
history, performance, final evaluation and updates;
- Linked car-circuit compatibility and forecast position to the data already
calculated in the home, avoiding duplication in the browser;
- Hidden content-free analysis blocks and introduced `DNP`
localized for seasons not played;
- Verified responsive arrangement without 390px overflow.

## 1.9.0 — 2026-08-22

### Modified

- increased the weight of the trend in the last three Grands Prix from 2% to 12%;
- kept the weight of technical updates at 12%, now also corrected in
based on the size of the package;
- excluded any performance bonus for interventions exclusively of
reliability;
- rebalanced the seasonal weights, compatibility with the circuit,
qualification and history, keeping the total at 100%;
- Updated the public model to `statistico-editoriale-v2`.

### Data

- updated the declared interventions for the 2026 Dutch Grand Prix using
the FIA document of 21 August;
- Regenerate and verify cards in all six supported languages.

## 1.8.0 — 2026-08-21

### Added

- percentage of wet proficiency normalized on wet or mixed races
actually played;
- percentage of pilot errors and fatal errors, both related
to all career starts;
- weighted aggregate of the same indicators for each team;
- side-by-side comparison between two drivers or two teams, available in the frontend
and via two new API endpoints;
- incremental, verified and idempotent updating of indicators in the
command `npm run gp`;
- Swagger diagrams, tests, translations and operation guides for all new features.

### Compatibility

- existing routes and fields remain unchanged; the new fields are additional;
- the raw counts remain internal and the APIs only display percentages;
- MongoDB does not require a migration, because the indicators are calculated from
a dataset that is versioned along with the code.

### Security

- Updated the `nanoid` development transitive dependency from `3.3.16` to
`3.3.18`, correcting `GHSA-2v37-7h3g-55p8`;
- Verified backend and frontend with `npm audit`: no residual vulnerabilities.

### Maintenance

- updated `express-rate-limit` to `8.6.2`, `mongoose` to `9.9.2` and
`@redocly/cli` to `2.46.1` in the backend;
- Updated `vite` to `8.2.1` and `oxlint` to `1.78.0` in the frontend.

## 1.7.0 — 2026-08-14

### Added

- In-memory cache of public API responses, limited to 500 entries and with TTL
configurable, to avoid duplicate MongoDB queries;
- coalescence of concurrent requests: only one cache expires
request reconstructs the answer while the others wait for the same data;
- `s-maxage`, `stale-while-revalidate`, and `X-App-Cache` headers to integrate
a shared cache in front of Render without new fixed-cost services;
- Forecast ranking in the `GET /api/v1/home` response.

### Optimized

- the landing page uses only one API call instead of the previous two;
- CloudFront build uses `/api` on the public domain, allowing the CDN to
absorb repeated requests before they reach Render and Atlas;
- Errors and health checks are not cached.

### Compatibility

- existing routes, methods, parameters and public fields remain unchanged;
- `GET /api/v1/previsioni/piloti` remains available as a dedicated endpoint;
- MongoDB Atlas doesn't require any changes or a switch to a paid plan.

## 1.6.0 — 2026-08-12

### Added

- complete localization in Italian, English, French, Portuguese, Spanish
and German for editorial content, nationality, races and forecasts;
- Optional parameter `lingua` on all content and new endpoints
`GET /api/v1/lingue` endpoints;
- persistent and accessible language selector in the frontend, with name
native and catalog code;
- Azure Translator F0 administrative pipeline with translation memory,
Formula 1 glossary and automatic completeness and structure checks;
- Azure key confined to the on-premises environment, without access from the frontend or
from public endpoints;
- `--offline` mode to regenerate and check the catalog without consuming
Azure quota;
- isolated backend `npm run dev` environment on temporary MongoDB populated by
local data, with no reads or writes to Atlas.

### Compatibility

- previous routes, methods, slugs, codes, URLs, and public fields are unchanged;
- Italian remains the default language and translations are selected without
expose the internal catalogs of the database;
- Swagger and guides describe fallback, European Portuguese, language errors
and absence of external translation at runtime.

## 1.5.0 — 2026-08-11

### Added

- `nazionalitaIso2` and `nazionalitaIso3` codes for all pilots;
- public aliases `abbreviazioneNome` and `numeroVettura`;
- `abbreviazione` and `colore` in short items in the stables;
- propagation of new fields into lists, details, analyses, rankings and
forecasts;
- sources and validation rules for ISO codes, abbreviations and colors.

### Compatibility

- no HTTP route, query, parameter, or method has been changed;
- existing fields `codice`, `numero` and `nazionalita` remain available;
- OpenAPI and Swagger document the backwards compatible extension of responses.
