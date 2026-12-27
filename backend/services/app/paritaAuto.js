// Valore dei piloti a parità di vettura: ogni risultato è spiegato da pilota + scuderia in quella stagione,
// con minimi quadrati frenati. Verificato sui duelli interni degli anni successivi (1990-2026): 98 su 131.
const { punteggioPosizione } = require('../motoreWeekend');
const { arrivato } = require('./dati');
const FRENO_PILOTA = 15, FRENO_SCUDERIA = 1, GIRI = 60, CAMPIONE_MINIMO = 40;

function osservazioni(righe) {
  const out = [];
  for (const v of Map.groupBy(righe, (r) => `${r.raceId}|${r.tipo}`).values()) for (const r of v) {
    if (!r.posizione || (r.tipo === 'RACE_RESULT' && !arrivato(r))) continue;
    out.push({ pilota: r.pilota, vettura: `${r.scuderia}|${r.anno}`, valore: punteggioPosizione(r.posizione, v.length) });
  }
  return out;
}
// Ogni nome diventa un numero: i 60 giri lavorano su vettori e non su mappe di stringhe.
function gruppo(oss, chiave) {
  const nomi = new Map(), indice = new Int32Array(oss.length);
  oss.forEach((o, i) => { if (!nomi.has(o[chiave])) nomi.set(o[chiave], nomi.size); indice[i] = nomi.get(o[chiave]); });
  const casi = new Float64Array(nomi.size); for (const i of indice) casi[i]++;
  return { nomi, indice, casi, valori: new Float64Array(nomi.size) };
}
function stima(oss) {
  const piloti = gruppo(oss, 'pilota'), vetture = gruppo(oss, 'vettura');
  const passo = (g, altro, freno) => {
    const somme = new Float64Array(g.valori.length);
    for (let i = 0; i < oss.length; i++) { const k = g.indice[i]; somme[k] = somme[k] + oss[i].valore - altro.valori[altro.indice[i]]; }
    for (let k = 0; k < somme.length; k++) g.valori[k] = somme[k] / (g.casi[k] + freno);
  };
  for (let i = 0; i < GIRI; i++) { passo(piloti, vetture, FRENO_PILOTA); passo(vetture, piloti, FRENO_SCUDERIA); }
  return [...piloti.nomi].map(([pilota, k]) => ({ pilota, valore: piloti.valori[k], casi: piloti.casi[k] }));
}
function classifica(righe, { solo = null, minimo = CAMPIONE_MINIMO } = {}) {
  return stima(osservazioni(righe)).filter((r) => (solo ? solo.has(r.pilota) : r.casi >= minimo)).sort((a, b) => b.valore - a.valore || a.pilota.localeCompare(b.pilota))
    // Scala 0-100 con 50 = pilota medio del periodo.
    .map((r, i) => ({ posizione: i + 1, pilota: r.pilota, indice: Math.round(Math.max(0, Math.min(100, 50 + 40 * r.valore)) * 10) / 10, sessioni: r.casi, affidabile: r.casi >= minimo }));
}
module.exports = { classifica };
