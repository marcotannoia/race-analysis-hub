# Verifica dei dati MotoGP dal 2023 — 31 dicembre 2026

## In breve

- Controllati 31.104 valori degli 84 Gran Premi 2023-2026, uno per uno.
- Il 67% è confermato da almeno due fonti indipendenti. Un altro 27% da almeno due edizioni di Wikipedia.
- Corretti 130 valori sbagliati. Nessuna vittoria, nessun punto e nessuna classifica è cambiato.
- Il 2027 è pronto: calendario confermato; iscritti e numeri provvisori, perché manca l'elenco ufficiale FIM.

**Limite principale.** Wikipedia, MCNews e TheSportsDB scrivono i dati ognuno per conto suo, ma tutti partono dal
cronometraggio ufficiale. Il confronto trova errori di copiatura, non un eventuale errore del cronometraggio. I documenti
ufficiali non si possono copiare, quindi questi dati sono controllati ma non certificati.

## Fonti

| Fonte | Uso | Condizioni |
|---|---|---|
| Wikipedia in inglese e italiano | Dati pubblicati e confronto | CC BY-SA 4.0 |
| Wikipedia in spagnolo, olandese, francese | Confronto | CC BY-SA 4.0 |
| MCNews.com.au | Solo confronto: nessun suo dato è pubblicato | Tutti i diritti riservati; lettura automatica consentita |
| TheSportsDB | Solo confronto, 2025 e 2026 | Uso consentito; per un'app pubblicata serve il piano a pagamento |
| Wikidata, OpenStreetMap | Nascite, misure delle piste | CC0, ODbL 1.0 |

Le edizioni di Wikipedia sono scritte da persone diverse ma si leggono a vicenda: nel conteggio valgono **una** fonte sola.

**Fonti escluse** perché vietano copia o raccolta automatica: motogp.com e i suoi PDF, Motorsport.com, Autosport, Crash.net,
MotoMatters, FIM, Speedweek, GPOne, Marca, BBC, Paddock-GP e altre.

Tre siti sono stati aperti in automatico prima di trovarne il divieto: Crash.net (circa 9 pagine), MotoMatters (alcune) e
FIM (circa 3). La lettura si è fermata lì. Nessun loro dato è stato usato e le copie di Crash.net e MotoMatters sono state
cancellate. Le condizioni di Crash.net prevedono una penale di 500 sterline per l'uso automatico.

## Risultato, campo per campo

Calcolato dopo le correzioni.

| Campo | Valori | Due o più fonti indipendenti | Solo più edizioni di Wikipedia | Una sola fonte | Fonti discordi |
|---|---:|---:|---:|---:|---:|
| Posizione in gara e sprint | 3.015 | 2.974 | 22 | 0 | 19 |
| Tempo o distacco | 3.015 | 2.963 | 43 | 0 | 9 |
| Giri completati | 3.603 | 3.428 | 174 | 0 | 1 |
| Posto in griglia | 3.610 | 3.280 | 329 | 0 | 1 |
| Costruttore | 3.707 | 3.507 | 168 | 27 | 5 |
| Numero di gara | 3.669 | 0 | 3.669 | 0 | 0 |
| Squadra | 3.707 | 0 | 3.662 | 45 | 0 |
| Ritiro o assenza | 692 | 526 | 133 | 27 | 6 |
| Posizione in qualifica | 1.632 | 1.620 | 3 | 5 | 4 |
| Tempo in Q1 | 889 | 737 | 62 | 78 | 12 |
| Tempo in Q2 | 881 | 867 | 3 | 4 | 7 |
| Prove libere e warm-up | 2.684 | 1.019 | 0 | 1.637 | 28 |
| **Totale** | **31.104** | **20.921** | **8.268** | **1.823** | **92** |

Come leggerla:

- **Griglia**: la seconda fonte è l'ordine di qualifica di MCNews, quando coincide con il posto di partenza.
- **Giri** degli arrivati: valgono confermati quando il distacco coincide.
- **Due fonti** comprende 21 valori in cui una terza fonte è diversa.
- **Numeri**: per il 2023-2025 coincidono con gli elenchi iscritti di MCNews 64 piloti su 68. Le differenze sono scelte
  successive, come Bagnaia con l'1 nel 2023.
- **Squadre**: coincidono con TheSportsDB 1.516 righe su 1.518 fra 2025 e 2026.

Controllati a parte:

| Dato | Esito |
|---|---|
| Date degli 84 Gran Premi | Tutte uguali ai calendari di MCNews |
| Tempo della pole | 80 su 84 ritrovati in MCNews; gli altri 4 uguali in più edizioni di Wikipedia |
| Giro veloce in gara | 25 su 83 ritrovati in MCNews; gli altri uguali in più edizioni di Wikipedia |
| Classifiche dopo ogni gara | 211 pubblicate uguali al nostro ricalcolo; 18 diverse solo per penalità decise dopo |
| Classifica finale piloti | Uguale in tutte e quattro le stagioni |
| Classifica costruttori | Uguale al ricalcolo gara per gara in tutte e quattro le stagioni |
| Classifica squadre | Uguale al ricalcolo, tolti i punti delle wild card, che per la squadra non contano |
| Nascite dei piloti | 47 su 47 uguali su Wikidata e Wikipedia |
| Lunghezza delle piste | Entro il 2% circa della misura sulla mappa, dopo la correzione di Le Mans |

Le tabelle finali di costruttori e squadre sono state trovate fuori da Wikipedia solo per il 2024 e il 2025.

## Che cosa è stato corretto

L'elenco completo, con valore prima, valore dopo, motivo e fonti, è in `backend/data/motogp/correzioni.json` (119 voci).

| Tipo | Valori | Esempi |
|---|---:|---|
| Tempi e distacchi | 41 | Sprint di Jerez 2026: 16 piloti con il tempo totale al posto del distacco |
| Posti in griglia | 38 | Catalogna 2026: c'era la griglia della ripartenza |
| Giri | 33 | Valencia 2026: 27 giri, non 22 |
| Tempi di qualifica | 9 | Binder a Jerez 2024: Q1 e Q2 invertite |
| Posizioni | 4 | Due scambi: sprint in Argentina 2023, qualifica in Austria 2025 |
| Altro | 5 | Nakagami su Honda, non Aprilia; Lecuona con il 27, non il 73; Bagnaia ritirato nella sprint di Le Mans 2025; Le Mans 4,185 km |

Un valore è cambiato solo con almeno due fonti concordi. Un tempo impossibile, la Q1 di Binder ad Aragón 2024, è stato tolto
perché quello giusto non è confermato.

**Le correzioni non tornano indietro.** Si applicano a ogni lettura, anche sulla stagione in corso, e si spengono da sole se la
fonte corregge il valore.

## Che cosa è stato aggiunto

- 21 qualifiche complete: ora 2023, 2024 e 2025 le hanno tutte, il 2026 dodici su 22.
- 2.684 tempi di prove libere e warm-up, in 37 Gran Premi. 38 sessioni su 123 sono confermate anche da MCNews.
- 72 giri veloci delle sprint, da una sola fonte.
- Numero ufficiale di curve per 21 piste, distinto da quello contato sulla mappa.

## Che cosa resta incerto

**Fonti discordi, valore non cambiato:**

- **Penalità dopo l'arrivo**: MCNews riporta l'ordine sul traguardo, l'archivio quello finale. Riguarda Silverstone, Aragón,
  Indonesia e la sprint d'Australia 2024, Argentina e la sprint di Assen 2025, Mugello 2026. Le classifiche successive danno ragione all'archivio.
- **Tempi di qualifica letti solo in italiano e diversi da MCNews**: Bezzecchi a Silverstone, Viñales ad Aragón e Barcellona, Raúl
  Fernández in Giappone, tutti nel 2024; Marini in Catalogna 2025.
- **Q1 di Aragón 2024**: dieci tempi risultano diversi di 60 millesimi perché manca il migliore della sessione.
- **Prove di Aragón 2025**: MCNews arrotonda al centesimo.
- **Griglia**: 48 posti dipendono da come si conta un ritiro prima del via: posto vuoto oppure piloti avanzati. Le due letture sono
  entrambe conservate.
- **Malesia 2024**: Binder e Miller risultano non partiti nella gara ripresa, ritirati per MCNews e TheSportsDB.
- **Curve**: Goiânia (11, 13 o 14), Aragón (16, 17 o 18) e Red Bull Ring (10 o 11) restano vuote.

**Dati che mancano**, perché nessuna fonte li lascia copiare: tempi sul giro, gomme scelte, settori, velocità massime, orari.
Mancano anche le qualifiche di dieci gare 2026, dal round 12 al 21, e le prove libere di 47 Gran Premi. MCNews le ha, ma
si possono pubblicare solo con il suo permesso. L'elenco completo è in [CORRISPONDENZA-F1.md](CORRISPONDENZA-F1.md).

## Stagione 2027

| Dato | Stato |
|---|---|
| Calendario, 22 gare | Uguale in due fonti; pubblicato, ma può cambiare |
| Iscritti, 22 piloti e 11 squadre | Annunciati uno per uno e confermati da più fonti; elenco FIM non ancora pubblicato |
| Numeri | Provvisori: uguali in almeno tre edizioni di Wikipedia per 21 piloti. Bastianini ha il 33 in tre e il 23 in una |
| Moto da 850 cc, Pirelli, niente abbassatori | Confermati da più fonti |
| Punti di gara e sprint | Come nel 2026; nessuna modifica annunciata |
| Formato del weekend | **Nuovo**, approvato il 7 ottobre 2026: vedi sotto |
| Adelaide | Circa 4,13 km e 15 curve, da una sola fonte |
| Buenos Aires | Tracciato nuovo: misure non ancora definitive |

Dal 2027 Sprint e gara hanno due griglie diverse. Il venerdì una qualifica di 15 minuti decide la Sprint; il sabato corrono tutti la
Q1 e i primi dodici passano in Q2. Il warm-up sparisce. Regolamento, glossario e lettura automatica sono già aggiornati. Il
formato delle nuove tabelle si potrà provare solo dalla prima gara, il 7 marzo.

La risposta `/calendario` dice in `conferme` che cosa è provvisorio.

## Previsioni

Ricalcolate sui dati corretti. La precisione non cambia: errore medio di 2,80 posizioni il giovedì e 2,20 il sabato, contro 2,79
e 2,19 di prima.
