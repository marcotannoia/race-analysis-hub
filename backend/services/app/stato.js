// Stato dell'automazione dell'app in editorial.automation_state: resta dopo i riavvii.
const cal = require('./calendario'), iscritti = require('./iscritti');
const CHIAVE = 'app_weekend', CHIAVE_CALENDARIO = 'app_calendario';
// La parte che riparte da zero a ogni Gran Premio.
const gpVuoto = () => ({ gp: null, ricerche: {}, ultimaRicerca: null, notizie: [], fia: [], fiaEsaminati: {}, fiaRiprova: null, penalita: [], fase: null, classifica: [], calcolataIl: null, giovedi: [], sessioniViste: 0, iscritti: null, annunci: {}, votiPuliti: false });
const vuoto = () => ({ versione: 1, ...gpVuoto(), modello: null, storico: [], eventi: [], prossimoEvento: 1, ultimoInviato: 0, iscrittiPrima: null, importazione: { versione: null, provataIl: 0, rounds: [], verificate: {}, inAttesa: [], misurate: {}, misureProvate: {} }, previsioneRisultati: '{}', prospetto: { firma: null, provatoIl: 0, calcolatoIl: null }, lunedi: null, ultimoErrore: null, ultimoControlloIl: null, previsioneProvataIl: 0, calendarioProvatoIl: 0 });
let stato = vuoto(), lettoIl = 0, versioni = {}, lettura = null;
const db = () => require('../../config/database');

async function scrivi(client, chiave, valore) {
  await client.query(`insert into editorial.automation_state(job_name,status,checked_at) values($1,$2::jsonb,now())
    on conflict(job_name) do update set status=excluded.status,checked_at=excluded.checked_at,updated_at=now()`, [chiave, JSON.stringify(valore)]);
}
// Un giro senza novità segna solo l'ora del controllo: lo stato intero pesa oltre 100 kB.
const segnaControllo = (client, chiave) => client.query('update editorial.automation_state set checked_at=now() where job_name=$1', [chiave]);

// Uno stato scritto da una versione precedente riceve i campi nuovi.
function usa(s) { const base = vuoto(); stato = { ...base, ...s, importazione: { ...base.importazione, ...s.importazione }, prospetto: { ...base.prospetto, ...s.prospetto } }; iscritti.imposta(stato.iscritti); }

// Scarica solo ciò che è cambiato dall'ultima lettura.
async function ricarica(client = db().getPool()) {
  const chiavi = [CHIAVE, CHIAVE_CALENDARIO];
  const { rows } = await client.query(`select s.job_name chiave,s.checked_at controllo,s.updated_at::text versione,case when s.updated_at::text is distinct from v.versione then s.status end status
    from editorial.automation_state s join unnest($1::text[],$2::text[]) v(chiave,versione) on v.chiave=s.job_name`, [chiavi, chiavi.map((k) => versioni[k] ?? null)]);
  for (const { chiave, controllo, versione, status } of rows) {
    versioni[chiave] = versione;
    if (chiave === CHIAVE_CALENDARIO) { if (status) cal.imposta(status); continue; }
    if (status?.versione === 1) usa(status);
    stato.ultimoControlloIl = new Date(controllo).toISOString();
  }
  lettoIl = Date.now();
  return stato;
}
// Le risposte rileggono lo stato al massimo ogni 30 secondi: con due istanze attive restano allineate.
async function aggiornato() {
  if (db().usaPostgres() && Date.now() - lettoIl > 30000) await (lettura ||= ricarica().finally(() => { lettura = null; }));
  return stato;
}
const imposta = (s) => { usa(s); lettoIl = Date.now(); };
module.exports = { CHIAVE, CHIAVE_CALENDARIO, gpVuoto, vuoto, ricarica, aggiornato, scrivi, segnaControllo, imposta };
