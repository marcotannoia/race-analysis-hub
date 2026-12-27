// Previsione di un GP con il motore a tempi e distacchi (services/motoreWeekend.js). Legge il database in sola lettura.
//   GP in archivio:  node backend/scripts/prevediWeekend.js --anno 2026 --round 23 [--fase giovedi]
//   Prossimo GP:     node backend/scripts/prevediWeekend.js --anno 2027 --round 1   (sessioni già disputate da OpenF1)
//   Verifica:        node backend/scripts/prevediWeekend.js --verifica 2023-2026
// --live tratta un GP in archivio come futuro; --json stampa il risultato completo;
// --iscritti '[{"d":"pilota","t":"scuderia"}]' sostituisce l'elenco della stagione (identificativi F1DB).
const path = require('node:path');
const motore = require('../services/motoreWeekend');
const API = 'https://api.openf1.org/v1';
const TIPI = ['RACE_RESULT', 'QUALIFYING_RESULT', 'FASTEST_LAP', 'SPRINT_RACE_RESULT', 'SPRINT_QUALIFYING_RESULT',
  'FREE_PRACTICE_1_RESULT', 'FREE_PRACTICE_2_RESULT', 'FREE_PRACTICE_3_RESULT'];
const NUMERI = ['ft', 'q', 'q1', 'q2', 'q3', 'rt', 'rg', 'flt'];

async function leggiArchivio() {
  require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
  const { Client } = require('pg');
  const client = new Client(require('../relational/connessione').configurazione());
  await client.connect();
  try {
    await client.query('set default_transaction_read_only = on');
    const gare = (await client.query('select id,year,round,date::text data,circuit_id c from f1db.race where year>=2000 order by year,round')).rows;
    const d = (await client.query(`select d.race_id id,d.type,d.driver_id d,d.constructor_id t,d.position_number p,d.position_display_order o,
      d.position_text x,d.practice_time_millis ft,d.qualifying_time_millis q,d.qualifying_q1_millis q1,d.qualifying_q2_millis q2,
      d.qualifying_q3_millis q3,d.race_laps l,d.race_time_millis rt,d.race_gap_millis rg,d.race_gap_laps rgl,d.race_reason_retired m,
      d.race_grid_position_number g,d.fastest_lap_time_millis flt from f1db.race_data d join f1db.race r on r.id=d.race_id
      where r.year>=2000 and d.type = any($1) order by r.year,r.round,d.type,d.position_display_order`, [TIPI])).rows;
    for (const r of d) for (const k of NUMERI) if (r[k] !== null) r[k] = Number(r[k]);
    return { gare, d };
  } finally { await client.end(); }
}

// Indice del modello a pesi pubblicato, ricostruito con le sole gare anteriori: entra nella miscela.
function indiciModelloPesi(dati, esempio, fase) {
  const cat3 = require('../data/similarita-circuiti-v3.json').circuiti, cat2 = require('../data/similarita-circuiti-2026.json');
  const { gara: g } = esempio, scheda = Object.values(cat3).find((c) => c.circuitId === g.c);
  if (motore.QUOTA_MOTORE[fase] === 1 || !scheda || g.round === 1) return null;
  const circuiti = { ...cat2.circuiti, ...(cat2.circuiti[scheda.slug] ? {} : { [scheda.slug]: scheda }) };
  const info = new Map(dati.gare.map((x) => [x.id, x]));
  const prima = (x) => x.year >= g.year - 5 && (x.year < g.year || (x.year === g.year && x.round < g.round));
  const righe = (tipo) => dati.d.filter((r) => r.type === tipo && prima(info.get(r.id))).map((r) => { const x = info.get(r.id);
    return { raceId: r.id, year: x.year, round: x.round, circuitId: x.c, driverId: r.d, constructorId: r.t, positionNumber: r.p,
      positionDisplayOrder: r.o, positionText: r.x, reasonRetired: r.m }; });
  const squadre = new Map(dati.d.filter((r) => r.id === g.id && r.type === 'RACE_RESULT').map((r) => [r.d, r.t]));
  for (const x of g.iscritti || []) squadre.set(x.d, x.t);
  const risultati = righe('RACE_RESULT'), identita = (v) => Object.fromEntries(v.map((x) => [x, x]));
  const campioni = { gare: dati.gare.filter((x) => x.year === g.year && (prima(x) || x.id === g.id)).map((x) => ({ id: x.id, year: x.year, round: x.round, circuitId: x.c, officialName: x.c })),
    risultati, qualifiche: righe('QUALIFYING_RESULT'), classificaPiloti: [], ultimoRoundIncluso: g.round - 1,
    mappingPiloti: identita(esempio.piloti), mappingScuderie: identita([...new Set(squadre.values())]) };
  const { applicaRuntime } = require('../services/runtimeF1db');
  applicaRuntime({ snapshot: { metadati: {} }, campioni });
  const griglia = dati.d.filter((r) => r.id === g.id && r.type === 'QUALIFYING_RESULT').sort((a, b) => a.o - b.o);
  const output = require('../services/classificaDinamica').creaClassificaDinamica({
    gara: { slug: scheda.slug, stagione: g.year, ordineCalendario: g.round, nome: g.c }, catalogo: { ...cat2, circuiti }, meteo: null, meteoGare: { edizioni: [] },
    piloti: esempio.piloti.map((s) => ({ slug: s, nome: s, codice: s.slice(0, 3), numero: 0 })),
    scuderie: [...new Set(squadre.values())].map((s) => ({ slug: s, nome: s })),
    analisiPiloti: esempio.piloti.map((s) => ({ pilota: { slug: s }, scuderia: { slug: squadre.get(s) } })),
    qualifica: fase === 'sabato' && griglia.length ? { garaSlug: scheda.slug, classifica: griglia.map((r, i) => ({ posizione: i + 1, pilotaSlug: r.d })) } : null });
  return new Map(output.classifica.map((p) => [p.pilota.slug, p.indice]));
}

function faseDisponibile(dati, id) {
  const tipi = new Set(dati.d.filter((r) => r.id === id).map((r) => r.type));
  if (tipi.has('QUALIFYING_RESULT')) return 'sabato';
  if (tipi.has('FREE_PRACTICE_3_RESULT') || tipi.has('SPRINT_RACE_RESULT')) return 'prequalifica';
  return tipi.has('FREE_PRACTICE_1_RESULT') ? 'venerdi' : 'giovedi';
}

async function leggiJson(url, fetchImpl) {
  for (let i = 0; i < 4; i++) {
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(15000) });
    if (r.ok) return r.json();
    if (r.status === 404) return []; // OpenF1: nessun dato
    if (r.status !== 429) throw new Error(`OpenF1 HTTP ${r.status}`);
    await new Promise((f) => setTimeout(f, 2000 * (i + 1)));
  }
  throw new Error('OpenF1: limite di richieste raggiunto');
}

const SESSIONI = { 'Practice 1': 'FREE_PRACTICE_1_RESULT', 'Practice 2': 'FREE_PRACTICE_2_RESULT', 'Practice 3': 'FREE_PRACTICE_3_RESULT',
  'Sprint Qualifying': 'SPRINT_QUALIFYING_RESULT', 'Sprint Shootout': 'SPRINT_QUALIFYING_RESULT', Sprint: 'SPRINT_RACE_RESULT', Qualifying: 'QUALIFYING_RESULT' };
const semplice = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '-');

// Sessioni già concluse del weekend, nello stesso formato dell'archivio.
async function leggiSessioniLive(gara, { fetchImpl = fetch, adesso = Date.now() } = {}) {
  const fine = Date.parse(`${gara.data}T23:59:59Z`), inizio = fine - 5 * 86400000;
  const sessioni = (await leggiJson(`${API}/sessions?year=${gara.year}`, fetchImpl))
    .filter((s) => SESSIONI[s.session_name] && Date.parse(s.date_start) >= inizio && Date.parse(s.date_start) <= fine && Date.parse(s.date_end) < adesso);
  if (!sessioni.length) return [];
  const numeri = new Map();
  for (const x of await leggiJson(`${API}/drivers?meeting_key=${sessioni[0].meeting_key}`, fetchImpl)) {
    const cognome = semplice(x.last_name), trovati = gara.iscritti.filter((i) => cognome && `-${i.d}-`.includes(`-${cognome}-`));
    if (trovati.length === 1) numeri.set(x.driver_number, trovati[0]);
  }
  const righe = [];
  for (const s of sessioni) {
    const risultati = await leggiJson(`${API}/session_result?session_key=${s.session_key}`, fetchImpl);
    risultati.sort((a, b) => (a.position ?? 99) - (b.position ?? 99)).forEach((r, i) => {
      const chi = numeri.get(r.driver_number);
      if (!chi) return; // terzo pilota nelle libere
      const tipo = SESSIONI[s.session_name], ms = (v) => Number.isFinite(v) && v > 0 ? Math.round(v * 1000) : null;
      const riga = { id: gara.id, type: tipo, d: chi.d, t: chi.t, p: r.position ?? null, o: i + 1 };
      if (tipo.startsWith('FREE')) riga.ft = ms(Array.isArray(r.duration) ? r.duration[0] : r.duration);
      if (tipo === 'QUALIFYING_RESULT') [riga.q1, riga.q2, riga.q3] = (Array.isArray(r.duration) ? r.duration : [r.duration]).map(ms);
      righe.push(riga);
    });
  }
  return righe;
}

// GP non ancora in archivio: calendario e iscritti ufficiali 2027.
// `iscritti` sostituisce l'elenco della stagione quando corre un sostituto.
function garaFutura(anno, round, iscritti = null) {
  const calendario = require('../data/calendario-2027.json'), campioni = require('../data/campioni-previsionali-2026.json');
  const voce = calendario.stagione === anno && calendario.gare.find((x) => x[0] === round);
  if (!voce) throw new Error(`GP ${anno} round ${round} non presente né in archivio né in calendario`);
  const piloti = { ...campioni.mappingPiloti, ...require('../data/mapping-piloti-supplementari.json') };
  return { id: `futuro-${anno}-${round}`, year: anno, round, c: voce[1], data: voce[4], iscritti: iscritti ?? Object.entries(calendario.piloti).map(([p, s]) => {
    const d = piloti[p]?.driverId ?? piloti[p], t = campioni.mappingScuderie[s];
    if (typeof d !== 'string' || !t) throw new Error(`Identificativo mancante: ${p}/${s}`);
    return { d, t }; }) };
}

async function prevedi(archivio, { anno, round, fase = null, live = false, iscritti = null }, opzioni = {}) {
  let dati = archivio, gara = archivio.gare.find((g) => g.year === anno && g.round === round);
  if (!gara || live) {
    const futura = gara ? { ...gara, iscritti: archivio.d.filter((r) => r.id === gara.id && r.type === 'RACE_RESULT').map((r) => ({ d: r.d, t: r.t })) } : garaFutura(anno, round, iscritti);
    const prima = (g) => g.year < anno || (g.year === anno && g.round < round);
    const gare = archivio.gare.filter(prima), id = new Set(gare.map((g) => g.id));
    dati = { gare: [...gare, futura], d: [...archivio.d.filter((r) => id.has(r.id)), ...await leggiSessioniLive(futura, opzioni)] };
    gara = futura;
  }
  const disponibile = faseDisponibile(dati, gara.id), scelta = fase || disponibile;
  if (!motore.FASI.includes(scelta)) throw new Error(`Fase non valida: ${scelta}. Valori: ${motore.FASI.join(', ')}`);
  if (motore.FASI.indexOf(scelta) > motore.FASI.indexOf(disponibile)) throw new Error(`Fase ${scelta} non ancora disponibile: ultima fase con dati ${disponibile}`);
  const esempi = motore.costruisci(dati), esempio = esempi.find((e) => e.gara.id === gara.id);
  if (!esempio) throw new Error('Nessun iscritto per questo GP');
  const classifica = motore.componi(esempio, scelta, motore.stima(esempi, scelta, esempio.indice), indiciModelloPesi(dati, esempio, scelta));
  return { modello: motore.VERSIONE, anno, round, circuito: gara.c, fase: scelta, classifica, verifica: esempio.ordine ? motore.valuta(classifica, esempio) : null };
}

// Ogni GP previsto come se non fosse ancora stato corso; confronto con il modello a pesi sugli stessi GP.
function verifica(dati, da, a) {
  const esempi = motore.costruisci(dati), righe = [], fasi = Object.fromEntries(motore.FASI.map((f) => [f, null]));
  for (const e of esempi.filter((x) => x.gara.year >= da && x.gara.year <= a && x.ordine)) {
    const riga = { anno: e.gara.year, round: e.gara.round, circuito: e.gara.c };
    for (const f of motore.FASI) {
      fasi[f] = motore.stima(esempi, f, e.indice, fasi[f]);
      const indici = indiciModelloPesi(dati, e, f);
      riga[f] = motore.valuta(motore.componi(e, f, fasi[f], indici), e);
      if (indici) riga[`pesi_${f}`] = motore.valuta([...indici].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map(([pilota]) => ({ pilota })), e);
    }
    righe.push(riga);
  }
  const sintesi = (chiave, gruppo) => { const v = gruppo.map((r) => r[chiave]), s = (k) => v.reduce((t, x) => t + x[k], 0);
    return { gp: v.length, vincitori: s('vincitore'), errore: Number((s('errore') / v.length).toFixed(3)), accordo: Number((s('accordo') / v.length).toFixed(3)), podio: s('podio') }; };
  const comuni = righe.filter((r) => r.pesi_giovedi), chiavi = ['pesi_giovedi', 'giovedi', 'venerdi', 'prequalifica', 'pesi_sabato', 'sabato'];
  return { gare: righe.length, confronto: Object.fromEntries(chiavi.map((k) => [k, sintesi(k, comuni)])),
    tutte: Object.fromEntries(motore.FASI.map((k) => [k, sintesi(k, righe)])), righe };
}

async function main() {
  const valore = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
  const json = process.argv.includes('--json'), periodo = valore('verifica');
  const archivio = await leggiArchivio();
  if (periodo) {
    const [da, a = da] = periodo.split('-').map(Number), o = verifica(archivio, da, a);
    if (json) return console.log(JSON.stringify(o, null, 2));
    console.log(`GP confrontabili con il modello a pesi (${da}-${a}, dal secondo round):`); console.table(o.confronto);
    console.log(`Tutti i ${o.gare} GP, primo round compreso:`); return console.table(o.tutte);
  }
  const anno = Number(valore('anno')), round = Number(valore('round'));
  if (!anno || !round) throw new Error('Uso: --anno AAAA --round N [--fase giovedi|venerdi|prequalifica|sabato] [--live] [--json] oppure --verifica AAAA-AAAA');
  const o = await prevedi(archivio, { anno, round, fase: valore('fase'), live: process.argv.includes('--live'), iscritti: JSON.parse(valore('iscritti') ?? 'null') });
  if (json) return console.log(JSON.stringify(o, null, 2));
  console.log(`${o.circuito} ${anno}, round ${round} — fase: ${o.fase}`);
  for (const r of o.classifica) console.log(`${String(r.posizione).padStart(2)}  ${r.pilota.padEnd(24)} vittoria ${r.probabilitaVittoria < 0.01 ? '  <1' : (100 * r.probabilitaVittoria).toFixed(0).padStart(4)}%`);
  if (o.verifica) console.log(`Esito reale: vincitore ${o.verifica.vincitore ? 'indovinato' : 'sbagliato'}, errore medio ${o.verifica.errore.toFixed(2)} posizioni`);
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
module.exports = { prevedi, verifica, faseDisponibile, leggiSessioniLive, garaFutura, leggiArchivio, indiciModelloPesi, leggiJson, semplice, SESSIONI };
