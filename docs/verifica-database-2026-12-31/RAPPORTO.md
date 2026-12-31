# Verifica del database dal 2023 — 31 dicembre 2026

## Come è stata fatta

Ogni campo delle 93 gare 2023–2026 (gare, sprint, qualifiche, griglie, prove libere, giri veloci, soste) è stato
confrontato singolarmente con altre fonti. L'archivio nasce da F1DB; il confronto usa formula1.com, Jolpica, OpenF1,
Wikipedia e, dove raggiungibili, i documenti FIA. Un valore è stato riscritto solo con almeno due fonti concordi.

Sui risultati di sessione, circa 81.000 valori:

| Esito | Valori |
| --- | ---: |
| Confermati da almeno due fonti | 69.763 |
| Confermati da una sola fonte | 7.068 |
| Vuoti anche nelle fonti, a ragione | 3.569 |
| Confermati da due fonti, con una terza diversa | 181 |
| Fonti discordi | 365 |
| Senza conferma | 6 |

- **Una sola fonte**: soprattutto il tempo assoluto delle prove libere (4.392), di cui però il distacco è confermato da due
  fonti, e il nome della squadra nella griglia (2.391), confermato nelle altre sessioni.
- **Fonti discordi**: quasi tutte differenze di convenzione, elencate sotto. I casi restanti sono stati guardati uno a uno.

La tabella è stata calcolata dopo le correzioni.

Controllati a parte: calendario e orari, distanze, circuiti, piloti, squadre, motori, telai, iscritti, classifiche,
titoli, totali di stagione e carriera, stint e mescole, penalità, copie dei dati nelle altre tabelle.

## Che cosa è stato corretto

L'elenco completo, con valore precedente, valore nuovo, motivo e fonti, è in `backend/data/correzioni-f1db.json` (133 voci).

| Area | Correzione |
| --- | --- |
| Orari 2023 | 22 orari di gara e 88 date o orari di sessione mancanti o errati |
| Distanze 2026 | Austria, Belgio, Olanda, Madrid (anche la lunghezza), Azerbaigian, Bahrein, USA, Abu Dhabi |
| Tempi | Pérez a Singapore 2023 (+5 s); distacchi del Belgio 2024 (−0,526 s); intervalli di Austin 2023 |
| Penalità | 2 dimezzate da 10 a 5 s, 2 tolte perché scontate ai box, 4 aggiunte nelle sprint |
| Griglie | Bottas in Austria 2023; 10 partenze dalla pit lane fra gare (2) e sprint (8) |
| Squalificati | 6 tempi di qualifica e 5 conteggi di giri che mancavano |
| Ritiri | Colapinto ad Austin 2026, Bearman e Bortoleto a Miami 2025, 9 nella sprint di Singapore 2026 |
| Giri veloci | Albon ad Austin 2023; Leclerc e Gasly in Cina 2025 |
| Soste | 9 soste mancanti, fra 2025 e 2026 |
| Anagrafica | Motori Ferrari e Honda 2025, telaio Cadillac, luogo di nascita di Bearman, 2 nomi ufficiali di GP |
| Totali di carriera | Fermi dopo la gara 17 del 2026: ad Antonelli mancava il titolo, alla Mercedes il nono titolo costruttori |

Dove questi valori erano copiati, sono state aggiornate anche le copie:

- 20 valori nei voti di gara e 24 righe del prospetto dei circuiti;
- l'indice di affidabilità di Colapinto (91,3 → 95,7) e dell'Alpine (95,7 → 97,8): il ritiro di Austin fu una collisione, non un guasto;
- i risultati usati dalle previsioni 2026 e i documenti che riportano l'affidabilità;
- le statistiche sul bagnato di 11 piloti: l'Olanda 2026 era contata come bagnata ma fu corsa solo con gomme da asciutto,
  San Paolo 2026 mancava.

## Perché non tornano indietro

- Le correzioni si applicano a ogni nuova versione di F1DB, solo finché F1DB pubblica ancora il valore sbagliato.
- L'importazione 2027 aggiorna anche iscritti, motori e totali dei motoristi, che prima restavano fermi.
- `node scripts/allineaArchivioF1db.js CARTELLA_JSON` confronta l'archivio con la fonte corretta, in sola lettura.

Le prime due valgono in produzione solo dopo la pubblicazione del codice. Fino ad allora, se F1DB pubblica una nuova
versione, l'aggiornamento automatico può riportare ai valori vecchi alcune gare 2026, a partire da Austin: basta rilanciare
lo script qui sopra con `--uscita FILE --apply`.

## Che cosa resta com'era

Casi senza due fonti concordi. Nessun valore è stato inventato.

- **Arabia Saudita 2024, FP2**: 17:00 o 17:10, due fonti per parte.
- **Qatar e Las Vegas 2023, distanza**: formula1.com e Wikipedia non coincidono.
- **Vesti, luogo di nascita**: Langeland o Vejle.
- **Bearman a Monaco 2026**: motivo del ritiro non chiarito.
- **Albon in Cina 2026**: casella 22 da una sola fonte; non partì.
- **Percentuali del pilota del giorno** e **mescole delle gomme**: esiste una sola fonte d'origine.
- **Errori dei piloti**: sono un giudizio, non un dato verificabile. Restano fermi a Singapore 2026, come le gare disputate usate per calcolarne la percentuale.
- **Numeri di gara di Norris e Câmara nel catalogo**: sono quelli 2027, diversi dall'archivio 2026.
- **Ocon in Messico e a San Paolo 2026**: risulta iscritto, ma corsero Hirakawa e Câmara.
- **Piloti e gare prima del 2023**: fuori da questa verifica.

Convenzioni, non errori: partenza dalla pit lane scritta `PL` dove OpenF1 dà un numero; sprint e qualifiche senza tempo
indicate `NC` dove altri danno l'ultima posizione; numero del giro veloce di un giro più basso in Jolpica nel 2025; giri degli squalificati a zero in Jolpica;
passaggi ai box per penalità non contati come soste.

## Fonti non consultabili

Il sito FIA ha bloccato la raccolta automatica dopo i primi documenti: la raccolta è stata interrotta e il resto è stato
verificato con le altre fonti. Il servizio dei tempi di formula1.com richiede l'accesso e non è stato usato.

## Ripristino

I valori precedenti sono in `output/verifica-database-2026-12-31/` (cartella locale, fuori dal repository). Da `backend/`,
prima l'ultima copia e poi la prima; senza `--apply` è una simulazione:

```bash
node scripts/allineaArchivioF1db.js --ripristina ../output/verifica-database-2026-12-31/valori-precedenti-f1db-2.json
```

```bash
node scripts/allineaArchivioF1db.js --ripristina ../output/verifica-database-2026-12-31/valori-precedenti-f1db.json
```

`valori-precedenti-derivati.json` contiene i valori precedenti delle copie.

Fonti: [F1DB](https://github.com/f1db/f1db), [formula1.com](https://www.formula1.com/en/results),
[Jolpica](https://github.com/jolpica/jolpica-f1), [OpenF1](https://openf1.org), [Wikipedia](https://en.wikipedia.org),
[FIA](https://www.fia.com). Quelle dei singoli casi sono in `correzioni-f1db.json`.
