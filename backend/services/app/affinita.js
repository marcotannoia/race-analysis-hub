// Quanto una pista fa rendere un pilota più o meno del solito. Ogni gara è confrontata con la media dello stesso
// pilota, nella stessa scuderia e nella stessa stagione: il valore della vettura non entra nel conto.
// Verifica 2015-2026 con i soli anni precedenti: quando la tendenza è netta, l'anno dopo va nella stessa direzione
// il 55% delle volte. Aggiungere le piste simili non migliora (53%), quindi conta solo la pista stessa.
const { indicePosizione, media } = require('../overallSemantici');
const FRENO = 3, ACCURATEZZA = 55;

function scarti(righe, regolare) {
  const n = new Map(), out = []; for (const r of righe) { const k = `${r.raceId}|${r.tipo}`; n.set(k, (n.get(k) || 0) + 1); }
  const validi = righe.filter((r) => r.posizione && (r.tipo === 'QUALIFYING_RESULT' || regolare(r))).map((r) => ({ ...r, indice: indicePosizione(r.posizione, n.get(`${r.raceId}|${r.tipo}`)) })).filter((r) => r.indice !== null);
  for (const v of Map.groupBy(validi, (r) => `${r.pilota}|${r.scuderia}|${r.anno}|${r.tipo}`).values()) if (v.length >= 5) { const m = media(v.map((r) => r.indice)); for (const r of v) out.push({ pilota: r.pilota, anno: r.anno, circuitId: r.circuitId, scarto: r.indice - m }); }
  return out;
}
// Media frenata verso zero: con poche sessioni la tendenza resta vicina a neutro.
function valore(miei, circuitId) {
  const v = miei.filter((r) => r.circuitId === circuitId);
  return v.length ? { valore: Math.round((10 * v.reduce((s, r) => s + r.scarto, 0)) / (v.length + FRENO)) / 10, sessioni: v.length } : { valore: null, sessioni: 0 };
}
module.exports = { scarti, valore, ACCURATEZZA };
