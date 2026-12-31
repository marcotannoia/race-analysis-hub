# MotoGP accanto alla Formula 1

Data: 31 dicembre 2026. Ambito: API v2. L'app viene dopo, il sito non è previsto.

## Perché

Dare agli appassionati di MotoGP le stesse funzioni della Formula 1, con le regole delle moto, i dati storici e la stagione
2027 già pronta. I dati devono essere reali e controllati: dove manca una fonte, il campo resta vuoto.

## Che cosa entra e che cosa no

Entrano calendario, archivio dal 1949, tre classifiche, carriere, record, piste, voti, statistiche, previsioni, campionato,
confronti, widget e glossario. Restano fuori:

- **Per mancanza di dati aperti**: tempi sul giro, passo gara, gomme scelte, orari, aggiornamenti tecnici.
- **Per scelta**: Moto2 e Moto3, sondaggio e notifiche, e le funzioni già scartate per la Formula 1.

## Strade considerate

1. **Dati ufficiali di motogp.com.** Sono i più completi, ma l'avviso legale vieta di copiarli. Scartata finché non c'è un permesso.
2. **Archivi pubblicati da altri su GitHub e Kaggle.** I più completi copiano motogp.com, quindi la loro licenza non basta. Scartata.
3. **Wikipedia, Wikidata, OpenStreetMap e Open-Meteo, incrociati (scelta).** Licenze chiare; meno dati, ma ogni risultato si può
   verificare. In cambio i dati derivati vanno distribuiti con la stessa licenza (CC BY-SA 4.0).

## Com'è fatto

- Stagioni chiuse in un file compresso, stagione in corso in una riga del database: il piano gratuito ha 500 MB.
- Servizi in `backend/services/motogp/`, percorsi in `backend/relational/funzioniMotogp.js`. Il motore della previsione è
  quello della Formula 1; il codice e i dati della Formula 1 non cambiano.
- L'aggiornamento gira nel server. Il calcolo pesante sta in un processo a parte e non parte mai insieme a quello della Formula 1.

Fonti, regole, controlli e limiti sono in [METODO.md](../../motogp/METODO.md).
