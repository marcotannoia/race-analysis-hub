# API delle nuove funzioni dell'app

Data: 27 dicembre 2026. Ambito: solo API v2. Sito e app nativa vengono dopo.

Questo è il progetto iniziale. Nello stesso giorno si sono aggiunti la stagione 2027 con `anno`, le classifiche di ogni
sessione, la partenza dai box nel simulatore e la cancellazione automatica dei voti. Per lo stato attuale valgono
[la guida API](../../../API.md) e [l'automazione](../../supabase/AUTOMAZIONE-GP.md).

## Perché

L'app ha un solo GP alla volta e d'inverno resta ferma. Le nuove API danno contenuti tutto l'anno
(calendario, piste, archivio, piloti), aggiornano da sole la previsione durante il weekend e reggono
sondaggio, wrapped, widget e notifiche.

## Che cosa entra e che cosa no

Entrano le idee 1-10, 12-16, 19, 21-25, 27, 30, 32 e 37-46. Restano fuori, per scelta: duello tra compagni,
pagella delle nostre previsioni, probabilità di vittoria/podio/punti per gara, motivi della previsione,
fantasy (28, 29, 31, 33-36). Perciò `/previsioni/weekend` dà l'ordine, non le probabilità.

Vincoli: gli endpoint esistenti e il modello pubblicato non cambiano, così l'app già in commercio non si
rompe. Niente intervento manuale durante il weekend.

## Strade considerate

1. **Estendere il GP attuale del catalogo.** Tutto passa da `catalog.grand_prix`. Scartata: il catalogo è
   fermo al 2026 e servirebbero analisi editoriali per ogni gara.
2. **Un servizio separato.** Isola il carico. Scartata: un secondo server da pagare e mantenere.
3. **Un modulo accanto all'esistente (scelta).** `backend/services/app/` legge gli stessi dati e ha un suo
   "prossimo GP", preso dal calendario 2027. Il motore gira in un processo figlio, per non fermare il server.

## Automazione (idea 19)

Un controllo ogni 5 minuti, protetto da un lock sul database:

- **Ricerca penalità** a +1, +6, +12, +20 ore dalla fine della qualifica e a FP1 −72, −55, −40, −24, −12, −6, −1 ore. Un orario
  saltato per un riavvio viene recuperato con una sola ricerca.
- **Fonti**: documenti FIA e feed RSS di testate di F1. Si leggono solo titolo e sommario, si conservano solo il
  fatto e il link. Vale una penalità scritta dalla FIA oppure riportata da almeno due editori diversi; con un
  solo editore è `da_confermare` e non cambia la previsione. I verbi ipotetici ("rischia", "could") sono scartati.
- **Previsione** ricalcolata quando finisce una sessione, cambia una penalità o scatta un orario di ricerca.
- **Costo di una penalità**: 0,14 posizioni in gara per posto perso, misurato su 265 casi dal 2014 al 2026.
- **Dopo la gara** i risultati F1DB 2027 entrano in archivio da soli, se coincidono con la classifica finale FIA;
  poi voti, stint gomme e safety car si misurano dai giri OpenF1.
- **Sostituzioni** lette dagli elenchi delle sessioni OpenF1, senza interventi.

Lo stato sta in `editorial.automation_state`; nessuna tabella nuova per questa parte.

## Sondaggio e wrapped (idea 27)

Apre il giovedì, chiude all'inizio della qualifica. Il voto è legato a un codice casuale creato dall'app, non a
una persona. Il lunedì, quando ci sono i risultati, `/wrapped` dà il riepilogo da pubblicare e, con lo stesso
codice, il punteggio personale. Servono due tabelle nuove (voti, dispositivi per le notifiche).

## Limiti noti

- Le probabilità safety car vengono da 3-4 gare per pista: si pubblica anche il campione.
- L'effetto pioggia per pilota è debole (correlazione tra metà delle gare: 0,38), quindi è attenuato.
- Portimão e Istanbul non hanno telemetria: niente piste simili.
- Le notifiche Apple richiedono una chiave del tuo account sviluppatore.
