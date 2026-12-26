# Archivio 2023–2026, gomme e prospetto dei circuiti 2027

Dati per pilota di ogni gara dal 2023 sui circuiti del calendario 2027, più l'intera stagione
2026. Le tabelle sono additive: catalogo dei GP, analisi e previsioni pubblicate non cambiano forma.

## Tabelle

| Tabella | Contenuto |
|---|---|
| `catalog.season_calendar`, `catalog.season_lineup` | 24 gare e 22 piloti del 2027 |
| `ratings.driver_race_rating` | griglia, qualifica, gara, punti, soste, penalità, passo, gomme e overall per pilota e gara |
| `ratings.tyre_nomination` | codici Pirelli (C0–C6) di hard, medium e soft, dal 2025 |
| `ratings.tyre_stint` | ogni set di gara dal 2025: `label` (es. `C3-27G` = C3, 27 giri), durata e prestazione |
| `ratings.tyre_usage` | mescole usate da ogni pilota in qualifica e in gara, con overall |
| `ratings.compound_performance` | rendimento di ogni mescola per gara e sessione |
| `ratings.driver_circuit_outlook` | ogni pilota 2027 su ogni circuito 2027 |

## Fonti

- Risultati, qualifiche, griglie, soste, penalità: F1DB v2026.23.0, confrontato riga per riga con
  le classifiche di formula1.com, che incorporano squalifiche e penalità.
- Giri, stint, bandiere, meteo e distacchi: OpenF1 (cronometraggio ufficiale).
- Mescole nominate: annunci Pirelli e formula1.com, un collegamento per riga.
- Calendario e piloti 2027: formula1.com, collegamenti in `backend/data/calendario-2027.json`.

## Formule

- **Posizione** (gara e qualifica): `100 × (N − p) / (N − 1)`; i ritiri non ricevono un voto gara.
- **Passo e gestione gomme**: `analizzaEvidenzeGiri.py`, rango nella gara dei soli giri confrontabili.
- **Durata di un set** (primo overall): giri del set su quelli del set più lungo della stessa mescola
  nella stessa gara, per 100. Servono almeno tre set.
- **Prestazione di un set** (secondo overall): quanto il pilota perde a ogni giro rispetto agli altri
  in pista nella stessa tornata. 50 è il degrado medio della gara; più alto è meglio. Le stime
  incerte sono avvicinate a 50.
- **Mescola in qualifica**: distacco percentuale dei tempi ufficiali Q1/Q2/Q3 dalla mediana del Q1,
  corretto per l'evoluzione della pista. Dipende anche dalla vettura.
- **Overall della gara**: gara 40, qualifica 25, passo 25, gomme 10. I dati mancanti sono esclusi e
  i pesi rinormalizzati; sotto il 50% di copertura l'overall è nullo.
- **Prospetto 2027**: storico del pilota sul circuito avvicinato alla sua stagione 2026 con tre
  osservazioni convenzionali, come negli overall pubblicati. `basis` distingue
  `storico_circuito_e_stagione` da `solo_stagione`.

## API v2 (sola lettura)

- `/api/v2/prospetto`: tutti i circuiti 2027, in ordine di gara e poi di overall. Filtri `anno`,
  `circuito`, `pilota`, `scuderia`; esempio `/api/v2/prospetto?circuito=monza`.
- `/api/v2/stint-gomme` e `/api/v2/mescole`: solo il circuito del GP attuale.

Massimo 100 righe per pagina: le 528 del prospetto si leggono con `limit` e `offset`.

## Limiti

- Il degrado è relativo agli altri e non misura l'usura fisica: carburante, assetto e gestione
  restano nel dato. Stint bagnati o con pochi giri puliti non ricevono il voto di prestazione.
- Portimão e Istanbul non hanno gare dal 2021: il loro prospetto usa solo la stagione 2026.
- Un campo nullo significa dato non disponibile: `missing_reason` ne riporta il motivo per i set.
- OpenF1 può registrare i confini degli stint in anticipo: sono riportati alle soste ufficiali. I
  confini non riscontrati hanno `boundaries_verified = false` e nessun voto.
- Per gli squalificati i giri sono quelli cronometrati, perché la classifica li lascia vuoti.
