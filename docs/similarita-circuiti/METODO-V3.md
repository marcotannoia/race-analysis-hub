# Somiglianza tra circuiti — versione 3

**26 dicembre 2026.** 25 circuiti (i 23 del 2026 più Sakhir e Jeddah), 14 criteri in nove campi. Sostituisce la
[versione 2](METODO.md) nelle previsioni. Il database conserva ancora i profili v2.

## Che cosa non andava nella v2

- **Pesi uguali.** Umidità, vento e distanza di gara contavano quanto il carico aerodinamico.
- **Punteggi schiacciati.** Quasi tutte le coppie stavano tra 70% e 90%.
- **Misure non omogenee.** Le velocità in curva venivano da due metodi diversi (Singapore più veloce di Monza).
- **Zone di sorpasso uguali a 1 ovunque**, quindi inutili.

## Campi e pesi

Campi e pesi sono stati scelti dall'utente. La somma è 110: ogni peso è diviso per 1,1, così i rapporti restano uguali.

| Campo | Peso scelto | Peso effettivo | Come si misura |
|---|---:|---:|---|
| Rettilinei e zone di sorpasso | 20 | 18,2% | tratto più lungo a pieno gas, giro a pieno gas, zone Straight Mode 2026 |
| Velocità massima | 8 | 7,3% | massimo nel giro di qualifica |
| Curve lente e medie | 10 | 9,1% | numero di curve sotto 210 km/h |
| Curve veloci | 10 | 9,1% | numero di curve oltre 210 km/h |
| Carico aerodinamico | 20 | 18,2% | sette livelli, da minimo a massimo |
| Frenata e trazione | 20 | 18,2% | energia in frenata, frenate oltre 80 km/h, velocità minima |
| Cambi di direzione | 10 | 9,1% | alternanze destra/sinistra per km |
| Temperature | 10 | 9,1% | aria e asfalto |
| Tipo di pista | 2 | 1,8% | permanente, ibrido, cittadino |

Dentro un campo le misure pesano uguale. Ognuna vale `100 × max(0, 1 − differenza / scala)`.
Se manca un dato i pesi si rinormalizzano; sotto il 75% dei pesi il confronto non è usato.
Classifiche degli anni precedenti, altitudine, dislivello e lunghezza non entrano nel punteggio.

## Dati

- **Telemetria OpenF1**: migliori giri di qualifica, stesso calcolo per ogni pista. Escluse le qualifiche bagnate di
  Interlagos 2026 e Las Vegas 2025. Interlagos, Sakhir e Jeddah usano il 2025 riportato al livello 2026.
- **Numero di curve**: tratti oltre 1 g laterale e 10 gradi di rotazione; due corde contano separate se lo sterzo si
  riapre. Le curve ufficiali fatte in pieno senza carico laterale non contano, quindi il totale differisce in media di
  circa due curve dalla numerazione ufficiale (correlazione 0,83).
- **Carico**: Pirelli, McLaren, Mercedes, The Race, GPblog, F1Technical, PlanetF1; un collegamento per pista
  in `fonti-circuiti-v3.json`. L'etichetta è la nostra lettura del testo.
- **Zone di sorpasso**: zone Straight Mode 2026, dagli elenchi FIA riportati da PlanetF1. Mancano per Sakhir e Jeddah.
- **Temperature e tipologia**: catalogo v2.

## Verifica

`node backend/scripts/valutaSimilaritaCircuiti.js`

| Prova | v2 | v3 |
|---|---:|---:|
| Coppie dichiarate da tecnici e stampa, ordinate bene (31 simili, 10 opposte) | 66% | 89% |
| Scarti delle squadre 2014–2026, 192 gare: correlazione | 0,124 | 0,129 |
| — 2014–2021 | 0,081 | 0,185 |
| — 2022–2025 | 0,163 | 0,041 |
| — 2026 | 0,204 | 0,161 |
| Classifica finale 2026, 22 GP: errore medio sui piloti regolari | 2,03 | 2,02 |
| Classifica finale 2026: vincitori indovinati | 5 | 4 |

Il guadagno è nel riconoscere le coppie. Sul rendimento delle squadre e sulla classifica finale le due versioni si
equivalgono. Alcune fonti del carico sono le stesse testate delle coppie: l'89% è un po' ottimistico.

## Limiti

- **Monza e Baku** sono al 53%: stesso carico basso, ma 7 contro 12 curve lente e medie, 4 contro 8 frenate forti e
  rettilinei di lunghezza diversa.
- **Madrid** resta lontana da quasi tutte per l'alto numero di curve.
- Il tratto a pieno gas include le pieghe in pieno e finisce quando la vettura 2026 alza per ricaricare:
  a Monza vale 1.159 m, meno del rettilineo geometrico.
- Città del Messico usa l'ala massima, ma l'aria rarefatta riduce il carico effettivo: senza altitudine non si vede.
- Portimão e Istanbul (calendario 2027) mancano: l'archivio di telemetria del 2021 non è pubblico.

## Aggiornamento

```bash
python3 backend/scripts/misuraCircuitiTelemetria.py --cache output/telemetria-circuiti
node backend/scripts/costruisciSimilaritaV3.js
node backend/scripts/valutaSimilaritaCircuiti.js
```

## Risultato

| Circuito | Carico | Curve lente e medie / veloci | Più simili | Meno simile |
|---|---|---|---|---|
| australia-melbourne | medio-basso | 6 / 13 | gran-bretagna-silverstone 79%, arabia-saudita-jeddah 72%, qatar-lusail 72% | monaco-montecarlo 11% |
| cina-shanghai | medio-alto | 9 / 3 | bahrein-sepang 81%, abu-dhabi-yas-marina 81%, spagna-barcellona 79% | monaco-montecarlo 30% |
| giappone-suzuka | medio-alto | 8 / 11 | gran-bretagna-silverstone 76%, qatar-lusail 73%, cina-shanghai 71% | monaco-montecarlo 24% |
| usa-miami | medio-basso | 9 / 8 | arabia-saudita-jeddah 77%, usa-austin 73%, canada-montreal 73% | monaco-montecarlo 24% |
| canada-montreal | medio-basso | 11 / 2 | usa-miami 73%, azerbaigian-baku 70%, arabia-saudita-jeddah 68% | monaco-montecarlo 34% |
| monaco-montecarlo | massimo | 13 / 6 | singapore-marina-bay 57%, messico-citta-del-messico 57%, spagna-madring 54% | gran-bretagna-silverstone 11% |
| spagna-barcellona | medio-alto | 8 / 5 | bahrein-sepang 79%, cina-shanghai 79%, abu-dhabi-yas-marina 77% | singapore-marina-bay 34% |
| austria-spielberg | medio | 5 / 4 | abu-dhabi-yas-marina 79%, bahrein-sepang 73%, cina-shanghai 72% | monaco-montecarlo 27% |
| gran-bretagna-silverstone | medio | 6 / 12 | australia-melbourne 79%, giappone-suzuka 76%, qatar-lusail 73% | monaco-montecarlo 11% |
| belgio-spa | medio-basso | 11 / 10 | australia-melbourne 71%, arabia-saudita-jeddah 71%, usa-miami 70% | monaco-montecarlo 19% |
| ungheria-hungaroring | alto | 10 / 5 | usa-austin 73%, spagna-barcellona 71%, bahrein-sepang 71% | usa-las-vegas 41% |
| olanda-zandvoort | alto | 8 / 7 | qatar-lusail 76%, brasile-interlagos 74%, bahrein-sepang 71% | monaco-montecarlo 37% |
| italia-monza | minimo | 7 / 4 | usa-las-vegas 69%, usa-miami 68%, abu-dhabi-yas-marina 66% | monaco-montecarlo 18% |
| spagna-madring | alto | 13 / 9 | usa-austin 71%, ungheria-hungaroring 64%, olanda-zandvoort 61% | usa-las-vegas 28% |
| azerbaigian-baku | basso | 12 / 6 | canada-montreal 70%, belgio-spa 65%, usa-miami 64% | monaco-montecarlo 36% |
| bahrein-sepang | medio-alto | 9 / 6 | bahrein-sakhir 86%, abu-dhabi-yas-marina 84%, cina-shanghai 81% | monaco-montecarlo 37% |
| singapore-marina-bay | massimo | 16 / 2 | messico-citta-del-messico 65%, monaco-montecarlo 57%, ungheria-hungaroring 54% | usa-las-vegas 15% |
| usa-austin | medio-alto | 10 / 8 | bahrein-sepang 78%, ungheria-hungaroring 73%, usa-miami 73% | monaco-montecarlo 39% |
| messico-citta-del-messico | massimo | 13 / 3 | ungheria-hungaroring 67%, singapore-marina-bay 65%, brasile-interlagos 59% | australia-melbourne 25% |
| brasile-interlagos | alto | 8 / 1 | cina-shanghai 77%, spagna-barcellona 76%, bahrein-sepang 75% | monaco-montecarlo 38% |
| usa-las-vegas | basso | 7 / 5 | italia-monza 69%, usa-miami 64%, australia-melbourne 64% | singapore-marina-bay 15% |
| qatar-lusail | alto | 6 / 9 | olanda-zandvoort 76%, giappone-suzuka 73%, gran-bretagna-silverstone 73% | monaco-montecarlo 30% |
| abu-dhabi-yas-marina | medio | 8 / 5 | bahrein-sepang 84%, cina-shanghai 81%, bahrein-sakhir 80% | monaco-montecarlo 30% |
| bahrein-sakhir | medio-alto | 8 / 4 | bahrein-sepang 86%, abu-dhabi-yas-marina 80%, cina-shanghai 79% | monaco-montecarlo 41% |
| arabia-saudita-jeddah | medio-basso | 9 / 13 | usa-miami 77%, australia-melbourne 72%, belgio-spa 71% | monaco-montecarlo 19% |
