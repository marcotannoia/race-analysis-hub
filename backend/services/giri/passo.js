// Passo gara e gestione gomme: ogni giro asciutto è confrontato con almeno altri tre piloti nella stessa tornata,
// con la stessa mescola ed età gomme simile. Metodo in docs/archivio-stagioni-2027.md; non stima il degrado fisico.
const { ASCIUTTE, intero, numero, istante, mediana, arrotonda, quantiFinoA, finestreNeutralizzazione, tocca, distacchi } = require('./comuni');

// Pendenza Theil-Sen: mediana delle pendenze fra coppie di giri distanti almeno cinque giri di età.
function pendenza(punti) {
  if (punti.length < 10 || punti.at(-1)[0] - punti[0][0] < 8) return null;
  const v = []; for (let i = 0; i < punti.length; i++) for (let j = i + 1; j < punti.length; j++) if (punti[j][0] - punti[i][0] >= 5) v.push((punti[j][1] - punti[i][1]) / (punti[j][0] - punti[i][0]));
  return mediana(v);
}

// Giri senza box, neutralizzazioni, pioggia o traffico entro 1,5 secondi.
function giriValidi(raw, sets) {
  const finestre = finestreNeutralizzazione(raw.race_control), distacco = distacchi(raw.intervals), meteo = raw.weather.map((r) => ({ t: istante(r.date), pioggia: r.rainfall })).sort((a, b) => a.t - b.t), tempiMeteo = meteo.map((r) => r.t);
  const box = new Map(); for (const p of raw.pit) if (intero(p.lap_number)) { if (!box.has(p.driver_number)) box.set(p.driver_number, new Set()); for (const g of [-1, 0, 1]) box.get(p.driver_number).add(p.lap_number + g); }
  const asciutto = (t) => { const m = meteo[quantiFinoA(tempiMeteo, t) - 1]; return m && t - m.t <= 120 && m.pioggia !== null && Number(m.pioggia) === 0; };
  const libero = (d, t) => { const x = distacco(d, t); if (!x) return false; if (x.distacco === null || x.distacco === undefined) return !x.dalPrimo; return numero(x.distacco) && x.distacco >= 1.5; };
  return raw.laps.flatMap((l) => {
    const d = l.driver_number, n = l.lap_number, durata = l.lap_duration;
    if (!numero(durata) || durata <= 0 || !l.date_start || n <= 2 || l.is_pit_out_lap || box.get(d)?.has(n)) return [];
    const indice = (sets.get(d) || []).findIndex((s) => s.inizio <= n && n <= s.fine), s = indice < 0 ? null : sets.get(d)[indice];
    if (!s?.confiniCerti || !ASCIUTTE.has(s.mescola) || s.eta === null) return [];
    const t = istante(l.date_start); if (tocca(finestre, t, t + durata) || !asciutto(t) || !libero(d, t)) return [];
    return [{ d, giro: n, mescola: s.mescola, eta: s.eta + n - s.inizio, tempo: durata, set: indice + 1 }];
  });
}

// Rango inverso 0-100 nella sessione; ai pareggi va il rango medio.
function votaRango(piloti, chiave, misura) {
  const v = piloti.map((p) => p[chiave][misura]).filter((x) => x !== null).sort((a, b) => a - b), ultimo = v.length - 1; if (ultimo < 1) return;
  for (const p of piloti) if (p[chiave][misura] !== null) p[chiave].overall = arrotonda((100 * (ultimo - (v.indexOf(p[chiave][misura]) + v.lastIndexOf(p[chiave][misura])) / 2)) / ultimo, 1);
}

function analizzaPasso(raw, risultati, sets) {
  const giri = giriValidi(raw, sets), perGiro = Map.groupBy(giri, (x) => x.giro);
  const confrontati = Map.groupBy(giri.flatMap((x) => {
    const altri = perGiro.get(x.giro).filter((y) => y.d !== x.d && y.mescola === x.mescola && Math.abs(y.eta - x.eta) <= 5).map((y) => y.tempo); if (altri.length < 3) return [];
    const delta = 100 * (x.tempo / mediana(altri) - 1); return Math.abs(delta) > 12 ? [] : [{ ...x, delta }];
  }), (x) => x.d);
  const piloti = risultati.map((r) => {
    const v = confrontati.get(r.numero) || [], pendenze = [...Map.groupBy(v, (x) => x.set).values()].map((s) => pendenza(s.map((x) => [x.eta, x.delta]).sort((a, b) => a[0] - b[0] || a[1] - b[1]))).filter((x) => x !== null).map((x) => arrotonda(x));
    return { driverId: r.driverId, passo: { deltaMedianoPercentuale: v.length >= 8 ? arrotonda(mediana(v.map((x) => x.delta))) : null, campione: v.length, overall: null }, gomme: { pendenzaRelativaPercentualePerGiro: arrotonda(mediana(pendenze)), campione: pendenze.length, overall: null } };
  });
  votaRango(piloti, 'passo', 'deltaMedianoPercentuale'); votaRango(piloti, 'gomme', 'pendenzaRelativaPercentualePerGiro');
  return piloti;
}
module.exports = { analizzaPasso };
