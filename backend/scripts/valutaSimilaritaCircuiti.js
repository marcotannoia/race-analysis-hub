// Quanto la somiglianza tra piste prevede gli scarti di una squadra dal proprio livello.
// Per ogni gara usa solo le gare precedenti della stessa stagione. Confronta v2 e v3; l'ampiezza dello scarto è stimata fino al 2025.
// Verifica anche le coppie dichiarate simili od opposte da ingegneri, Pirelli e stampa tecnica.
// Uso: node backend/scripts/valutaSimilaritaCircuiti.js [--dati qualifiche.json]
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const v2 = require('../services/similaritaCircuiti');
const v3 = require('../services/similaritaCircuitiV3');
const catalogoV2 = require('../data/similarita-circuiti-2026.json');
const catalogoV3 = require('../data/similarita-circuiti-v3.json');

const dichiarate = require('../data/coppie-dichiarate-circuiti.json');

const EMIVITA_GP = 4, MINIMO_PRECEDENTI = 4, PRIOR = 2, TETTO = 1;
const media = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const mediana = (xs) => { const o = [...xs].sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2; };
const limita = (x) => Math.max(-TETTO, Math.min(TETTO, x));

function somiglianze() {
  const perId = (c) => new Map(Object.values(c.circuiti).map((x) => [x.circuitId, x]));
  const a = perId(catalogoV2), b = perId(catalogoV3), memo = new Map();
  const ricorda = (nome, f) => (x, y) => { const k = `${nome}|${x}|${y}`; if (!memo.has(k)) memo.set(k, f(x, y)); return memo.get(k); };
  return { ammessi: new Set(b.keys()), comuni: new Set(a.keys()), metodi: {
    v2: ricorda('v2', (x, y) => a.has(x) && a.has(y) ? v2.confrontaCircuiti(a.get(x), a.get(y)).similaritaPercentuale / 100 : null),
    v3: ricorda('v3', (x, y) => (v3.confrontaCircuiti(b.get(x), b.get(y)).similaritaPercentuale ?? NaN) / 100),
  } };
}

// Scarto atteso: media degli scarti passati, pesati da quanto ogni pista è più simile della media.
function scartoAtteso(gare, somiglianza) {
  const note = gare.map((g) => ({ ...g, s: somiglianza(g.circuito) })).filter((g) => Number.isFinite(g.s));
  if (note.length < 2) return 0;
  const peso = note.reduce((t, g) => t + g.w, 0), centro = note.reduce((t, g) => t + g.w * g.s, 0) / peso;
  return note.reduce((t, g) => t + g.w * (g.s - centro) * g.scarto, 0) / (peso + PRIOR);
}

function esempi(qualifiche, { ammessi, metodi }) {
  const gare = new Map();
  for (const q of qualifiche) {
    if (!q.ms || !ammessi.has(q.circuit_id)) continue;
    const k = `${q.year}|${q.round}`;
    if (!gare.has(k)) gare.set(k, { anno: q.year, round: q.round, circuito: q.circuit_id, tempi: new Map() });
    const t = gare.get(k).tempi;
    t.set(q.constructor_id, Math.min(t.get(q.constructor_id) ?? Infinity, Number(q.ms)));
  }
  const lista = [...gare.values()].sort((a, b) => a.anno - b.anno || a.round - b.round);
  for (const g of lista) { const c = mediana([...g.tempi.values()]);
    g.distacchi = new Map([...g.tempi].map(([s, ms]) => [s, Math.max(-3, Math.min(3, 100 * (ms / c - 1)))])); }
  const righe = [];
  for (const g of lista) for (const [squadra, reale] of g.distacchi) {
    const prima = lista.filter((x) => x.anno === g.anno && x.round < g.round && x.distacchi.has(squadra))
      .map((x) => ({ circuito: x.circuito, valore: x.distacchi.get(squadra), w: 2 ** (-(g.round - 1 - x.round) / EMIVITA_GP) }));
    if (prima.length < MINIMO_PRECEDENTI) continue;
    const livello = prima.reduce((s, x) => s + x.w * x.valore, 0) / prima.reduce((s, x) => s + x.w, 0);
    for (const x of prima) x.scarto = limita(x.valore - livello);
    righe.push({ anno: g.anno, circuito: g.circuito, gara: `${g.anno}|${g.round}`, scarto: limita(reale - livello),
      ...Object.fromEntries(Object.entries(metodi).map(([n, f]) => [n, scartoAtteso(prima, (c) => f(g.circuito, c))])) });
  }
  return righe;
}

function correlazione(righe, metodo, pesi = null) {
  let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  righe.forEach((r, i) => { const w = pesi ? pesi[i] : 1; n += w; x += w * r[metodo]; y += w * r.scarto;
    xx += w * r[metodo] ** 2; yy += w * r.scarto ** 2; xy += w * r[metodo] * r.scarto; });
  return (xy / n - x * y / n ** 2) / Math.sqrt((xx / n - (x / n) ** 2) * (yy / n - (y / n) ** 2));
}

// Ricampiona le gare intere: le squadre della stessa gara non sono osservazioni indipendenti.
function probabilitaMigliore(righe, ripetizioni = 1000) {
  const gare = [...new Set(righe.map((r) => r.gara))], indice = new Map(gare.map((g, i) => [g, i]));
  let seme = 2026, vinte = 0;
  const casuale = () => { seme = (seme * 1664525 + 1013904223) % 4294967296; return seme / 4294967296; };
  for (let k = 0; k < ripetizioni; k++) {
    const n = new Array(gare.length).fill(0);
    for (let i = 0; i < gare.length; i++) n[Math.floor(casuale() * gare.length)]++;
    const pesi = righe.map((r) => n[indice.get(r.gara)]);
    if (correlazione(righe, 'v3', pesi) > correlazione(righe, 'v2', pesi)) vinte++;
  }
  return vinte / ripetizioni;
}

// Quota di casi in cui una coppia dichiarata simile da tecnici e stampa supera una dichiarata opposta.
// Escluse le somiglianze parziali: un solo tratto, l'ala di un solo team, l'asfalto.
const PARZIALI = /singolo tratto|un team|asfalto|tipo di gara|^ala$/;
function coppieDichiarate({ comuni, metodi }) {
  const uniche = new Map(dichiarate.coppie.filter((c) => comuni.has(c.a) && comuni.has(c.b) && !PARZIALI.test(c.ambito))
    .map((c) => [`${[c.a, c.b].sort().join('|')}|${c.tipo}`, c]));
  const gruppo = (tipo) => [...uniche.values()].filter((c) => c.tipo === tipo);
  const simili = gruppo('simili'), opposte = gruppo('opposte');
  const quota = (f) => { let vinte = 0;
    for (const s of simili) for (const o of opposte) { const d = f(s.a, s.b) - f(o.a, o.b); vinte += d > 0 ? 1 : d === 0 ? 0.5 : 0; }
    return Math.round(1000 * vinte / simili.length / opposte.length) / 10; };
  return { simili: simili.length, opposte: opposte.length, ordinateBeneV2Percentuale: quota(metodi.v2), ordinateBeneV3Percentuale: quota(metodi.v3) };
}

function valuta(qualifiche) {
  const s = somiglianze(), tutte = esempi(qualifiche, s);
  // Confronto alla pari: soltanto le piste presenti in entrambi i cataloghi.
  const righe = tutte.filter((r) => s.comuni.has(r.circuito));
  const training = tutte.filter((r) => r.anno < 2026);
  const ampiezza = (m) => training.reduce((t, r) => t + r[m] * r.scarto, 0) / training.reduce((t, r) => t + r[m] ** 2, 0);
  const pendenza = { v2: ampiezza('v2'), v3: ampiezza('v3') };
  const r4 = (x) => Math.round(x * 10000) / 10000;
  const periodi = { tutte: () => true, '2014-2021': (r) => r.anno < 2022, '2022-2025': (r) => r.anno >= 2022 && r.anno < 2026, 2026: (r) => r.anno === 2026 };
  return { osservazioni: righe.length, gare: new Set(righe.map((r) => r.gara)).size,
    ampiezzaStimataFinoAl2025: { v2: r4(pendenza.v2), v3: r4(pendenza.v3) },
    probabilitaV3MeglioDiV2: probabilitaMigliore(righe),
    coppieDichiarate: coppieDichiarate(s),
    periodi: Object.fromEntries(Object.entries(periodi).map(([nome, f]) => { const p = righe.filter(f);
      const errore = (m) => r4(media(p.map((r) => Math.abs(r.scarto - (m ? pendenza[m] * r[m] : 0)))));
      return [nome, { osservazioni: p.length, correlazioneV2: r4(correlazione(p, 'v2')), correlazioneV3: r4(correlazione(p, 'v3')),
        erroreSenzaPiste: errore(null), erroreV2: errore('v2'), erroreV3: errore('v3') }]; })) };
}

async function leggiQualifiche() {
  const { Client } = require('pg');
  const client = new Client(require('../relational/connessione').configurazione());
  await client.connect();
  try {
    await client.query('set default_transaction_read_only = on');
    return (await client.query(`select r.year,r.round,r.circuit_id,d.constructor_id,
      least(d.qualifying_q1_millis,d.qualifying_q2_millis,d.qualifying_q3_millis,d.qualifying_time_millis) ms
      from f1db.race r join f1db.race_data d on d.race_id=r.id where r.year>=2014 and d.type='QUALIFYING_RESULT'
      order by r.year,r.round,d.position_display_order`)).rows;
  } finally { await client.end(); }
}

async function main() {
  const i = process.argv.indexOf('--dati');
  const qualifiche = i > 0 ? JSON.parse(require('node:fs').readFileSync(process.argv[i + 1], 'utf8'))
    : await leggiQualifiche();
  console.log(JSON.stringify(valuta(qualifiche), null, 2));
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
module.exports = { valuta, scartoAtteso, esempi };
