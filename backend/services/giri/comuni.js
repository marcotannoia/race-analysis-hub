// Funzioni condivise dalle misure sui giri OpenF1. Stesse regole di scripts/analizzaEvidenzeGiri.py.
const ASCIUTTE = new Set(['SOFT', 'MEDIUM', 'HARD']), MESCOLE = new Set([...ASCIUTTE, 'INTERMEDIATE', 'WET']);
const RIPARTENZE = new Set(['STANDING START', 'ROLLING START']);
const intero = Number.isInteger, numero = Number.isFinite;
const istante = (s) => Date.parse(s) / 1000;
const mediana = (v) => { if (!v.length) return null; const o = [...v].sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2; };
// A metà esatta si va alla cifra pari, come nei voti già pubblicati.
function arrotonda(x, cifre = 3) {
  if (x === null) return null;
  const scala = 10 ** cifre, basso = Math.floor(x * scala);
  if (x * scala - basso === 0.5 && Number.isInteger(x * 2 ** (cifre + 1))) return (basso % 2 ? basso + 1 : basso) / scala;
  return Number(x.toFixed(cifre));
}
// Quanti elementi della lista ordinata sono minori o uguali a x.
function quantiFinoA(ordinati, x) { let a = 0, b = ordinati.length; while (a < b) { const m = (a + b) >> 1; if (ordinati[m] <= x) a = m + 1; else b = m; } return a; }

// Intervalli con bandiere gialle o rosse, SC o VSC; il margine, in secondi, segue la ripartenza.
// Dopo una rossa si riparte con STANDING/ROLLING START oppure, se manca, con SESSION STARTED.
function finestreNeutralizzazione(messaggi, margine = 240) {
  const righe = messaggi.map((r) => ({ t: istante(r.date), testo: (r.message || '').trim().toUpperCase(), bandiera: r.flag })).sort((a, b) => a.t - b.t);
  const partenze = righe.filter((r) => RIPARTENZE.has(r.testo)).map((r) => r.t), finestre = []; let inizio = null;
  for (const { t, testo, bandiera } of righe) {
    if (bandiera === 'YELLOW') finestre.push([t - 5, t + 60]);
    if (bandiera === 'RED' || testo.startsWith('RED FLAG - ') || testo === 'SESSION ABORTED' || (testo.includes('DEPLOYED') && testo.includes('SAFETY CAR'))) inizio ??= t;
    if (inizio === null) continue;
    const ripresa = (bandiera === 'GREEN' || testo === 'SESSION STARTED') && !partenze.some((v) => t <= v && v <= t + 900);
    if (ripresa || RIPARTENZE.has(testo) || testo.includes('SAFETY CAR IN THIS LAP') || testo.includes('VIRTUAL SAFETY CAR ENDING')) { finestre.push([inizio, t + margine]); inizio = null; }
  }
  if (inizio !== null) finestre.push([inizio, Infinity]);
  return finestre;
}
// Ogni campione con pioggia vale 120 secondi.
const finestreBagnato = (meteo) => meteo.filter((r) => r.rainfall).map((r) => [istante(r.date), istante(r.date) + 120]);
const tocca = (finestre, da, a) => finestre.some(([x, y]) => da <= y && a >= x);

// Distacchi di ogni vettura in ordine di tempo; con `al(numero, istante)` l'ultimo entro 10 secondi.
function distacchi(righe) {
  const per = Map.groupBy(righe.map((r) => ({ numero: r.driver_number, t: istante(r.date), distacco: r.interval, dalPrimo: r.gap_to_leader })), (r) => r.numero);
  for (const v of per.values()) v.sort((a, b) => a.t - b.t);
  const tempi = new Map([...per].map(([d, v]) => [d, v.map((r) => r.t)]));
  return (d, t) => { const i = quantiFinoA(tempi.get(d) || [], t) - 1; return i < 0 || t - tempi.get(d)[i] > 10 ? null : per.get(d)[i]; };
}

// Giri ufficiali; per gli squalificati, lasciati vuoti in classifica, quelli cronometrati.
function giriPercorsi(risultato, giri) {
  if (risultato.laps) return risultato.laps;
  return risultato.positionText === 'DSQ' ? Math.max(0, ...giri.filter((l) => l.driver_number === risultato.numero).map((l) => l.lap_number)) : 0;
}
module.exports = { ASCIUTTE, MESCOLE, intero, numero, istante, mediana, arrotonda, quantiFinoA, finestreNeutralizzazione, finestreBagnato, tocca, distacchi, giriPercorsi };
