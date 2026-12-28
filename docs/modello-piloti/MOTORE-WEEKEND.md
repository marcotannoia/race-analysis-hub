# Motore del weekend (`motore-weekend-v1`)

**26 dicembre 2026, aggiornato il 28 dicembre.** Previsione dell'ordine d'arrivo senza pesi scelti a mano.

| Dove | Modello |
|---|---|
| Funzioni dell'app in API v2: `/previsioni/weekend`, simulatore, mondiale, consigli, widget | motore del weekend |
| Sito, schede v2 (campo `previsione`) e `/api/v2/previsioni/piloti` | motore del weekend |
| API v1 e API v2 con `anno=2026` | modello a pesi |

In produzione [l'automazione](../supabase/AUTOMAZIONE-GP.md) lo ricalcola dopo ogni sessione. Da riga di comando:

```bash
node backend/scripts/prevediWeekend.js --anno 2027 --round 1
node backend/scripts/prevediWeekend.js --anno 2026 --round 23 --fase giovedi
node backend/scripts/prevediWeekend.js --verifica 2023-2026
```

Per un GP non ancora in archivio, calendario e iscritti vengono da `calendario-2027.json` e le sessioni già concluse da OpenF1.
Il database è letto in sola lettura.

## Come funziona

1. **Che cosa misura.** Per ogni gara dal 2000: distacco percentuale e posizione in qualifica, posizione, giro veloce e distacco
   in gara. Ritiri e squalifiche non contano come prestazione.
2. **Vettura e pilota separati.** Vettura: media della squadra, con memoria breve (3 GP) e lunga (25 GP); la stagione precedente
   pesa il 10%. Pilota: scarto dal compagno, con memoria di 30 GP.
3. **Pista.** Rendimento della squadra su piste simili (somiglianza v3), storico del pilota sulla pista e quanto lì la griglia
   si conserva fino al traguardo.
4. **Pesi imparati.** Una regressione stima, da tutte le coppie di piloti delle gare precedenti (dal 2008), chi arriva davanti
   a chi. È ristimata prima di ogni GP. Le gare vecchie contano meno: metà ogni 90 GP.
5. **Miscela.** Il giovedì e dopo la qualifica: 75% motore e 25% modello a pesi. Alla prima gara della stagione solo motore.
6. **Monaco.** Dopo la qualifica, il 60% del punteggio finale è la posizione in qualifica.

| Fase | Che cosa aggiunge |
|---|---|
| `giovedi` | solo gare precedenti |
| `venerdi` | prime e seconde libere, qualifica sprint |
| `prequalifica` | terze libere e sprint |
| `sabato` | qualifica |

## Risultati

Ogni GP è previsto solo con dati anteriori. Metodo e parametri scelti sul 2014–2022; 2023–2026 tenuto da parte.
"Errore" è la distanza media in posizioni fra i piloti arrivati al traguardo.

| | 2023–2026: errore | vincitori su 87 | 2018–2026: errore | vincitori su 166 |
|---|---:|---:|---:|---:|
| Giovedì, modello a pesi | 2,49 | 35 | 2,42 | 73 |
| Giovedì, motore | 2,43 | 37 | 2,35 | 77 |
| Venerdì, motore | 2,41 | 37 | 2,29 | 75 |
| Prima della qualifica, motore | 2,35 | 38 | 2,23 | 84 |
| Dopo la qualifica, modello a pesi (Monaco 80%) | 2,01 | 51 | 2,02 | 91 |
| Dopo la qualifica, motore | 1,95 | 53 | 1,94 | 94 |

Riferimenti 2018–2026: chi è primo in qualifica vince il 54% delle gare; la griglia di partenza usata come previsione sbaglia
di 2,31 posizioni.

## Provato e scartato

- Alberi potenziati, modello dedicato al solo vincitore e più peso alle posizioni di testa: nessun guadagno.
- Memorie e parametri diversi: risultati quasi uguali.
- Pesi per fasce di circuito: nessun guadagno il giovedì.

## Limiti

- **Il guadagno sull'errore è solido, quello sui vincitori no:** due GP in più su 87 possono essere un caso.
- L'idea della miscela col modello a pesi è nata dopo aver visto il 2023–2026; le quote sono scelte sul 2014–2022.
- I valori di Monaco (80% e 60%) sono scelti sulle stesse 12 edizioni su cui sono misurati: sono ottimistici.
- Le probabilità di vittoria sono indicative. Il giovedì i favoriti fra 35% e 50% nel 2023–2026 hanno vinto il 20% delle volte.
- Penalità in griglia, meteo e aggiornamenti tecnici non entrano nel motore. Le API applicano dopo il costo delle
  penalità confermate (0,135 posizioni per posto perso, 265 casi dal 2014 al 2026); la pioggia cambia solo il simulatore.
- Le API pubblicano l'ordine, non le probabilità di vittoria.
- La somiglianza usa misure in parte del 2026 anche per prevedere gare precedenti; non contiene risultati.
