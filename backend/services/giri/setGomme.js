// Set di gomme di un pilota in gara, con i confini riportati ai giri di uscita dai box.
// OpenF1 può anticipare i confini di un giro o assegnarli al giro 1: contano le uscite dai box e le soste ufficiali.
// Un confine senza riscontro resta, ma il set non è "verificato" e non riceve voti.
const { MESCOLE, intero, giriPercorsi } = require('./comuni');
const stessoSet = (a, b) => a.mescola === b.mescola && a.eta === b.eta;

function righeIniziali(stint, ultimoGiro) {
  const righe = [...stint].sort((a, b) => a.stint_number - b.stint_number).filter((s) => intero(s.lap_start) && intero(s.lap_end) && s.lap_start <= ultimoGiro)
    .map((s) => ({ mescola: MESCOLE.has(s.compound) ? s.compound : null, inizio: s.lap_start, eta: intero(s.tyre_age_at_start) && s.tyre_age_at_start >= 0 ? s.tyre_age_at_start : null }))
    .sort((a, b) => a.inizio - b.inizio);
  if (righe.length) righe[0].inizio = 1;
  return righe.map((r, k) => ({ ...r, osservato: r.inizio, certo: k === 0 }));
}

// Assegna le uscite dai box ai confini; restituisce le uscite rimaste senza un set.
function allineaConfini(righe, uscite, ultimoGiro) {
  let libere = [...uscite].filter((u) => u > 1 && u <= ultimoGiro).sort((a, b) => a - b);
  const togli = (u) => { libere.splice(libere.indexOf(u), 1); };
  if (libere.length === righe.length - 1) {
    // Ogni uscita corrisponde a una riga: l'ordine determina i confini.
    libere.forEach((u, i) => { const r = righe[i + 1]; r.inizio = u; r.certo = true; });
    libere = [];
  }
  // Altrimenti lo scarto è sistematico nella sessione: prima quello che spiega più confini.
  const spiegati = (scarto) => righe.slice(1).filter((r) => libere.includes(r.osservato + scarto)).length;
  for (const scarto of [0, 1, -1].map((x) => [x, spiegati(x)]).sort((a, b) => b[1] - a[1]).map(([x]) => x))
    for (const r of righe.slice(1)) if (!r.certo && libere.includes(r.osservato + scarto)) { r.inizio = r.osservato + scarto; r.certo = true; togli(r.inizio); }
  // Una sosta e un confine rimasti spaiati fra gli stessi confini certi sono lo stesso evento.
  for (let k = 1; k < righe.length; k++) {
    if (righe[k].certo) continue;
    const prima = righe.findLastIndex((r, i) => i < k && r.certo), dopo = righe.findIndex((r, i) => i > k && r.certo), fine = dopo < 0 ? righe.length : dopo;
    const fra = libere.filter((u) => u > righe[prima].inizio && u < (dopo < 0 ? ultimoGiro + 1 : righe[dopo].inizio));
    if (fra.length === fine - prima - 1) fra.forEach((u, i) => { const r = righe[prima + 1 + i]; r.inizio = u; r.certo = true; togli(u); });
  }
  return libere;
}

// Senza passaggio ai box non c'è cambio gomme: toglie annunci anticipati e righe ripetute.
function togliRipetizioni(righe, libere) {
  for (let k = 1; k < righe.length;) {
    const r = righe[k], dopo = righe[k + 1];
    if (dopo && !r.certo && dopo.certo && stessoSet(r, dopo)) righe.splice(k, 1);
    else if (!r.certo && !libere.length && r.osservato - righe[k - 1].osservato <= 1 && stessoSet(r, righe[k - 1])) righe.splice(k, 1);
    else k++;
  }
}

function setGomme(stint, ultimoGiro, uscite) {
  const righe = righeIniziali(stint, ultimoGiro); if (!righe.length) return [];
  const libere = allineaConfini(righe, uscite, ultimoGiro); togliRipetizioni(righe, libere);
  const out = []; let ultima = null;
  righe.forEach((r, k) => {
    const x = { ...r, fine: k + 1 < righe.length ? righe[k + 1].inizio - 1 : ultimoGiro }, p = out.at(-1);
    // Stesso set rimontato: l'età cresce con i giri. Un giro in più vale solo per il set del via
    // (giro di formazione), uno in meno per il giro non contato sotto bandiera rossa.
    if (p && x.mescola === p.mescola && x.eta && ultima.eta !== null) {
      const scarto = x.eta - (ultima.eta + x.osservato - ultima.osservato);
      if (scarto === -1 || scarto === 0 || (scarto === 1 && ultima.osservato === 1)) { p.fine = x.fine; ultima = x; return; }
    }
    if (x.fine >= x.inizio) { out.push(x); ultima = x; }
  });
  // confiniCerti: inizio e fine riscontrati ai box; verificato: in più, nessuna sosta rimasta senza spiegazione dentro il set.
  return out.map((x, k) => { const confiniCerti = x.certo && (out[k + 1]?.certo ?? true);
    return { mescola: x.mescola, eta: x.eta, inizio: x.inizio, fine: x.fine, giri: x.fine - x.inizio + 1, confiniCerti, verificato: confiniCerti && !libere.some((u) => u > x.inizio && u <= x.fine) }; });
}

// numero di vettura → set. `soste`: giri di sosta ufficiali per pilota.
function setDellaGara(raw, risultati, soste) {
  const stint = Map.groupBy(raw.stints, (s) => s.driver_number), giri = Map.groupBy(raw.laps, (l) => l.driver_number);
  return new Map(risultati.map((r) => {
    const miei = giri.get(r.numero) || [], ultimo = giriPercorsi(r, miei);
    const uscite = new Set([...miei.filter((l) => l.is_pit_out_lap).map((l) => l.lap_number), ...(soste.get(r.driverId) || []).map((g) => g + 1)]);
    return [r.numero, ultimo ? setGomme(stint.get(r.numero) || [], ultimo, uscite) : []];
  }));
}
module.exports = { setGomme, setDellaGara };
