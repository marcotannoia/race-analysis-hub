# MotoGP: dati, regole e previsioni

Classe regina dal 1949 (500 e poi MotoGP). Moto2, Moto3, 350, 250 e 125 non ci sono. I dati della Formula 1 e quelli
della MotoGP stanno in file, tabelle e percorsi separati: una modifica da una parte non tocca l'altra.

## Da dove vengono i dati

| Dato | Fonte | Controllo |
|---|---|---|
| Gare, sprint, qualifiche, classifiche, calendario, iscritti | Wikipedia in inglese (CC BY-SA 4.0) | Pagina della gara contro tabella mondiale della stagione |
| Seconda lettura dei risultati, qualifiche mancanti, giro veloce delle sprint | Wikipedia in italiano (CC BY-SA 4.0) | Confronto pilota per pilota |
| Prove libere e warm-up, dal 2023 | Wikipedia in inglese (CC BY-SA 4.0) | Confronto con MCNews dove possibile |
| Numero di curve ufficiale | Wikipedia e presentazioni dei Gran Premi | `curve.json`: vuoto se le fonti si contraddicono |
| Nascita, nazionalità, coordinate | Wikidata (CC0) | Nascite dei piloti 2023-2026 uguali su Wikipedia |
| Disegno delle piste | OpenStreetMap (ODbL 1.0) | Lunghezza ricavata contro lunghezza ufficiale |
| Meteo del giorno di gara | Open-Meteo, ERA5 (CC BY 4.0) | Stima su griglia, non misura in pista |

I dati di motogp.com non si possono copiare né ridistribuire
([avviso legale](https://www.motogp.com/en/legal-notice)), quindi non sono in archivio. Le pagine ufficiali sono servite
solo a controllare a mano calendario, iscritti e regole del 2027.

Dal 2023 ogni valore è stato confrontato anche con MCNews e TheSportsDB, che servono solo al controllo. Esiti, correzioni e punti
incerti sono nel [rapporto](RAPPORTO-VERIFICA-2026-12-31.md). La tabella dei dati che esistono per la Formula 1 e per la MotoGP
è in [CORRISPONDENZA-F1.md](CORRISPONDENZA-F1.md).

Wikipedia non è una fonte certificata. Per questo ogni piazzamento ha un campo `controllo`:

| `controllo` | Significato |
|---|---|
| `confermato` | Almeno due letture uguali, oppure valore corretto con due fonti |
| `maggioranza` | Due letture uguali e una diversa |
| `confermato_dai_punti` | Letture diverse, decise dal totale dei punti del pilota |
| `una_fonte` | Una sola lettura disponibile, soprattutto prima degli anni Settanta |
| `discorde` | Le letture non coincidono: vale la tabella mondiale |

La pagina della gara e la tabella della stagione sono scritte separatamente, ma sulla stessa Wikipedia: due letture
uguali escludono quasi sempre gli errori di battitura, non un errore ripetuto in entrambe.

Piazzamenti in gara, per decennio:

| Anni | Gare | Piazzamenti | Confermati | Una fonte | Altri casi |
|---|---|---|---|---|---|
| 1949 | 6 | 110 | 75 | 35 | 0 |
| 1950-59 | 72 | 1.391 | 915 | 456 | 20 |
| 1960-69 | 93 | 1.570 | 1.267 | 294 | 9 |
| 1970-79 | 110 | 1.889 | 1.606 | 273 | 10 |
| 1980-89 | 123 | 2.788 | 2.730 | 12 | 46 |
| 1990-99 | 144 | 2.638 | 2.634 | 3 | 1 |
| 2000-26 | 485 | 8.271 | 8.271 | 0 | 0 |

Nelle sprint sono confermati 1.571 piazzamenti su 1.574; negli altri tre vale la maggioranza. Su 5.985 totali di stagione, 18 non coincidono con la somma delle gare: tutti prima del 1989. Dal 1993
coincidono tutti, e lo controlla un test. Un altro test confronta vittorie, titoli, podi e pole di nove piloti con i valori noti.

## Che cosa manca

Nessuna fonte aperta li pubblica, quindi le API non li mostrano: tempi sul giro, passo gara, gomme scelte, orari delle
sessioni, velocità massime, aggiornamenti tecnici. Altri dati ci sono solo in parte:

- **Causa del ritiro**: nota in tre ritiri su quattro dal 2002, raramente prima. `causaNota` dice quanti sono; se è zero,
  `cadute` e `guasti` sono `null`.
- **Griglia**: dal 1980 circa. **Qualifica riga per riga**: dal 2020; nel 2026 mancano i round
  12-21. **Sprint**: dal 2023. **Prove libere**: 37 Gran Premi su 84 dal 2023.
- **Piste**: 33 misurate, tutte quelle usate dal 2002 e nel 2027, tranne Rio de Janeiro e Adelaide. Sono misure ricavate dalla
  mappa, con lunghezze entro l'1,5% di quelle ufficiali. Il numero di curve contato sulla mappa può essere diverso da quello ufficiale, che sta
  nel campo `curve` di `/piste/{circuitoId}`.

## Regole usate

- **Gara**: 25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1. **Sprint**, dal 2023: 12, 9, 7, 6, 5, 4, 3, 2, 1. Per le stagioni passate valgono i
  punti pubblicati, con gli eventuali risultati scartati.
- **Costruttori**: conta il miglior pilota della marca in ogni gara. **Squadre**: contano tutti i piloti titolari e sostituti.
- **Gara annullata, sprint disputata** (Phillip Island 2026): i punti della sprint valgono, la gara non è una partenza.
  La pole di un Gran Premio annullato resta nelle statistiche, come in quelle ufficiali.
- **2027**: moto da 850 cc, serbatoio da 20 litri (11 nella sprint), benzina 100% di origine non fossile, abbassatori
  vietati, aerodinamica ridotta ([annuncio](https://www.motogp.com/en/news/2024/05/06/welcome-to-the-future-of-motogp-new-bikes-in-2027/497238)),
  gomme [Pirelli](https://www.motogp.com/en/news/2025/03/06/pirelli-to-become-motogp-tyre-supplier-from-2027/521153).
- **Weekend 2027**: qualifica sprint il venerdì, Q1 per tutti e Q2 per dodici il sabato, due griglie, niente warm-up.
- **Squadre**: lo sponsor cambia il nome da una pagina all'altra. Per i conti vale il nome della classifica a squadre.
- **Gara bagnata**: dichiarata nella pagina, oppure dal 2002 quando il giro più veloce supera la pole di oltre il 4,5%.

## Previsione

È il motore del weekend della Formula 1, con il costruttore al posto della scuderia e senza pesi scritti a mano. Due fasi:
giovedì (storia di piloti e moto) e sabato (anche qualifica e sprint). Ogni gara dal 2014 è stata prevista usando solo
le gare precedenti. La versione è stata scelta sul 2014-2022; il 2023-2026 serve da verifica.

| Verifica 2023-2026, 83 gare | Errore medio | Vincitore giusto | Piloti giusti sul podio |
|---|---|---|---|
| Giovedì | 2,80 posizioni | 41% | 1,66 su 3 |
| Ordine di griglia, senza modello | 2,53 posizioni | 39% | 1,63 su 3 |
| Sabato | 2,20 posizioni | 45% | 1,87 su 3 |

- **Penalità in griglia**: 0,25 posizioni in gara per posto perso, su soli 24 casi.
- **Pioggia**: effetto per pilota misurato su 13 gare, quindi attenuato.
- **Campionato**: 3.000 simulazioni. Il favorito a inizio stagione ha vinto 7 titoli su 13; gli intervalli coprono circa
  l'80% dei casi nel 2014-2022 e il 73% nel 2023-2026. Misura fatta prima delle correzioni del 31 dicembre 2026.
- **Somiglianza tra piste**: provata su 244 gare, non migliora la previsione. Compare solo nelle pagine delle piste.
- **2027**: moto e gomme nuove cambiano i valori. Le previsioni delle prime gare sono molto incerte, e quelle di chi
  debutta si basano soprattutto sulla moto.

## Aggiornamento della stagione

Il server rilegge le pagine una volta al giorno, ogni 30 minuti durante il weekend e ogni 3 ore finché mancano risultati.

1. Una gara entra solo se la sua pagina e la tabella mondiale danno gli stessi piazzamenti. Finché non coincidono resta in
   `inAttesa`, visibile in `/api/v2/motogp/automazione`.
2. Dopo tre giorni, se le righe diverse sono una o due, vale la tabella mondiale e la riga è segnata `discorde`.
3. Una pagina con meno gare, pochi iscritti o una classifica che perde punti è considerata danneggiata: resta la versione buona.
4. Prove libere e, dal 2027, qualifica sprint entrano insieme alla gara, se la pagina le riporta.
5. La previsione si rifà quando cambia qualcosa: nuova gara, iscritti, qualifica o sprint.

La stagione in corso è una riga sola nella tabella `motogp.live_season` (circa 180 kB a fine anno). Le stagioni chiuse
stanno nel file `backend/data/motogp/archivio.json.gz`. Senza la tabella le API rispondono lo stesso con archivio e calendario.

## Correzioni

`backend/data/motogp/correzioni.json` elenca ogni correzione con valore prima, valore dopo, motivo e fonti. L'archivio resta
come lo dà la fonte; `services/motogp/correzioni.js` applica le voci a ogni lettura, solo finché il valore di partenza è quello
sbagliato. Per aggiungerne una servono almeno due fonti concordi: un test lo controlla.

## Rifare l'archivio

```bash
python3 -I backend/scripts/motogp/crea.py /percorso/cartella-di-lavoro
```

```bash
python3 -I backend/scripts/motogp/completa.py /percorso/cartella-di-lavoro
```

```bash
node backend/scripts/motogp/preparaPrevisioni.js
```

Il primo comando scarica le pagine rispettando i limiti di Wikimedia (una richiesta ogni 7 secondi) e può durare ore. Il
secondo aggiunge prove, qualifiche mancanti, giri veloci delle sprint e curve. Il terzo ricalcola previsioni e calibrazione in
meno di un minuto. A fine stagione vanno rifatti tutti e tre, per chiudere l'anno e aprire il successivo.
