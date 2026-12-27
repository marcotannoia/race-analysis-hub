// Classifica di ogni sessione conclusa, letta da OpenF1 al momento e tenuta solo in memoria: nel database non si scrive nulla.
// Gara, sprint e qualifica passano ai risultati verificati con la FIA appena entrano in archivio.
const cal = require('./calendario'), dati = require('./dati'), iscritti = require('./iscritti'), { riconosci, squadra } = require('./sostituzioni');
const { ErroreApp } = require('./errore');
const { nomeSessione } = require('../../i18n/app');
const { API, leggiJson } = require('../qualificaGp');
const ARCHIVIO = { gara: 'RACE_RESULT', sprint: 'SPRINT_RACE_RESULT', qualifica: 'QUALIFYING_RESULT' };
const A_TURNI = ['qualifica', 'qualifica_sprint'], IN_GARA = ['gara', 'sprint'];
const ATTESA = 60000, ultimiVuoti = new Map(); // senza risultati si richiede al massimo una volta al minuto, anche con molte persone collegate
class NonPronta extends Error {}

// 92,741 secondi → "1:32.741"; oltre l'ora → "1:33:15.607".
function tempo(secondi) {
  if (!Number.isFinite(secondi) || secondi <= 0) return null;
  const ms = Math.round(secondi * 1000), due = (n) => String(n).padStart(2, '0'), ore = Math.floor(ms / 3600000), minuti = Math.floor(ms / 60000) % 60, resto = `${due(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, '0')}`;
  return ore ? `${ore}:${due(minuti)}:${resto}` : `${minuti}:${resto}`;
}
const distacco = (v) => (Number.isFinite(v) ? (v > 0 ? `+${v.toFixed(3)}` : null) : typeof v === 'string' && v.trim() ? v.trim() : null);
const ultimo = (v) => (Array.isArray(v) ? v.findLast((x) => x !== null && x !== undefined) : v) ?? null;
const esito = (r) => (r.dsq ? 'DSQ' : r.dns ? 'DNS' : r.dnf ? 'DNF' : r.position ? String(r.position) : 'NC');

// Righe di OpenF1 nella forma dell'API; chi gira una volta sola nelle libere può non essere in archivio.
function componi(tipo, righe, piloti, a) {
  const schede = new Map(piloti.map((p) => [p.driver_number, p]));
  return [...righe].sort((x, y) => (x.position ?? 99) - (y.position ?? 99) || y.number_of_laps - x.number_of_laps).map((r) => {
    const riga = schede.get(r.driver_number), chi = riga && riconosci(riga, a.piloti), noto = chi && a.piloti.has(chi.id), scuderia = riga && squadra(riga), turni = A_TURNI.includes(tipo) ? [r.duration].flat() : [];
    const pilota = noto ? a.pilota(chi.id) : { ...a.pilota(chi?.id ?? `numero-${r.driver_number}`), slug: null, nome: riga ? `${riga.first_name} ${riga.last_name}` : `#${r.driver_number}`, codice: riga?.name_acronym ?? null, abbreviazioneNome: riga?.name_acronym ?? null, numeroVettura: r.driver_number };
    return { posizione: r.position ?? null, testo: esito(r), pilota, scuderia: scuderia ? a.scuderia(iscritti.idScuderiaDaSlug[scuderia]) : null, tempo: tempo(ultimo(r.duration)), distacco: distacco(ultimo(r.gap_to_leader)), giri: r.number_of_laps ?? null, punti: IN_GARA.includes(tipo) ? r.points ?? 0 : null, q1: tempo(turni[0]), q2: tempo(turni[1]), q3: tempo(turni[2]) };
  });
}
async function daOpenF1(gp, tipo, leggi) {
  const sessione = (await leggi(`${API}/sessions?meeting_key=${gp.meetingKey}`)).find((s) => cal.TIPI[s.session_name] === tipo); if (!sessione) throw new NonPronta('sessione assente');
  const righe = await leggi(`${API}/session_result?session_key=${sessione.session_key}`); if (!righe.length) throw new NonPronta('risultati assenti');
  return componi(tipo, righe, await leggi(`${API}/drivers?session_key=${sessione.session_key}`), await dati.anagrafica());
}
async function daArchivio(gp, tipo) {
  const g = ARCHIVIO[tipo] && (await dati.gare(cal.stagione())).find((x) => x.round === gp.round), righe = g ? await dati.sessione(g.raceId, ARCHIVIO[tipo]) : []; if (!righe.length) return null;
  const a = await dati.anagrafica();
  return righe.map((r) => ({ posizione: r.posizione, testo: r.testo, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia), tempo: r.q3 ?? r.q2 ?? r.q1 ?? r.tempoQualifica ?? r.tempo, distacco: r.distacco, giri: r.giri, punti: IN_GARA.includes(tipo) ? r.punti ?? 0 : null, q1: r.q1, q2: r.q2, q3: r.q3 }));
}

async function risultati(round, tipo, lingua, { adesso = Date.now(), leggi = leggiJson } = {}) {
  const gp = cal.gpPerRound(round), s = gp?.sessioni.find((x) => x.tipo === tipo); if (!s || gp.annullata) throw new ErroreApp(404, 'SESSIONE_NON_TROVATA');
  const base = { gp: cal.vista(gp, lingua, adesso), sessione: { ...s, nome: nomeSessione(tipo, lingua) } }, senza = (stato) => ({ ...base, stato, classifica: [] });
  if (adesso < Date.parse(s.inizio)) return senza('futura');
  if (adesso < Date.parse(s.fine)) return senza('in_corso');
  const archivio = await daArchivio(gp, tipo); if (archivio) return { ...base, stato: 'disponibile', classifica: archivio };
  const chiave = `${round}|${tipo}`; if (adesso - ultimiVuoti.get(chiave) < ATTESA) return senza('in_attesa');
  try { return { ...base, stato: 'disponibile', classifica: await dati.conMemoria(`sessione-live|${chiave}`, () => daOpenF1(gp, tipo, leggi)) }; } catch (e) {
    // Subito dopo la bandiera a scacchi i tempi possono mancare per qualche minuto.
    ultimiVuoti.set(chiave, adesso);
    if (!(e instanceof NonPronta)) console.error(`Risultati ${gp.circuitId}/${tipo}:`, e.message);
    return senza('in_attesa');
  }
}
module.exports = { risultati, componi, tempo };
