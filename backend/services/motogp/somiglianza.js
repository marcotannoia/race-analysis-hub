// Quanto si assomigliano due piste per una moto. Le misure vengono dalla geometria di OpenStreetMap e da un giro simulato
// uguale per tutte (backend/scripts/motogp/tracciati.py): servono a confrontare, non sono telemetria.
const VERSIONE = 'motogp-somiglianza-v1';
// Stesse famiglie della Formula 1; al posto del carico aerodinamico c'è il lato su cui la gomma lavora di più. "scala" è la differenza che azzera la somiglianza.
const GRUPPI = Object.freeze({
  rettilinei: { nome: 'Rettilinei', peso: 20, criteri: [['rettilineoM', 600], ['rettilineiPercentuale', 28]] },
  velocita: { nome: 'Velocità', peso: 15, criteri: [['velocitaMassimaStimataKmh', 55], ['velocitaMediaStimataKmh', 28]] },
  curve: { nome: 'Curve lente, medie e veloci', peso: 25, criteri: [['curveLente', 6], ['curveMedie', 6], ['curveVeloci', 2.5]] },
  frenata: { nome: 'Frenata e trazione', peso: 20, criteri: [['energiaFrenataKjKgKm', 0.7], ['frenateForti', 3.5], ['velocitaMinimaStimataKmh', 35]] },
  cambiDirezione: { nome: 'Cambi di direzione', peso: 10, criteri: [['cambiDirezionePerKm', 1.2]] },
  lato: { nome: 'Lato di piega prevalente', peso: 10, criteri: [['svoltaDestraPercentuale', 40]] },
});
function confronta(a, b) {
  if (!a || !b) return null;
  let somma = 0, pesi = 0; const gruppi = {};
  for (const [k, g] of Object.entries(GRUPPI)) {
    const v = g.criteri.filter(([c]) => Number.isFinite(a[c]) && Number.isFinite(b[c])).map(([c, scala]) => Math.max(0, 1 - Math.abs(a[c] - b[c]) / scala)); if (!v.length) continue;
    const m = v.reduce((s, x) => s + x, 0) / v.length; gruppi[k] = Math.round(100 * m); somma += m * g.peso; pesi += g.peso;
  }
  return pesi >= 75 ? { percentuale: Math.round((1000 * somma) / pesi) / 10, gruppi } : null;
}
// Funzione per il motore: 0-100 fra due circuiti, null se di uno mancano le misure.
function traCircuiti(circuiti) {
  const per = new Map([...circuiti].map((c) => [c.id, c.profilo])), memoria = new Map();
  return (a, b) => { const k = a < b ? `${a}|${b}` : `${b}|${a}`; if (!memoria.has(k)) memoria.set(k, confronta(per.get(a), per.get(b))?.percentuale ?? null); return memoria.get(k); };
}
module.exports = { VERSIONE, GRUPPI, confronta, traCircuiti };
