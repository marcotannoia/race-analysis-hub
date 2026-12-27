// Durata e degrado di ogni set di gara. Stesso modello di scripts/analizzaStintGomme.py: un sistema lineare separa
// l'effetto della tornata (carburante, pista) dal livello e dalla pendenza di ogni set. Il degrado è relativo alla media della gara.
const { ASCIUTTE, intero, numero, istante, mediana, arrotonda, finestreNeutralizzazione, finestreBagnato, tocca, distacchi } = require('./comuni');
const MIN_GIRI = 6, MIN_AMPIEZZA = 5, MIN_PILOTI_GIRO = 4, MIN_CONFRONTI = 3;
const conta = (v, f) => { const m = new Map(); for (const x of v) m.set(f(x), (m.get(f(x)) || 0) + 1); return m; };

function giriPuliti(raw, sets) {
  const finestre = [...finestreNeutralizzazione(raw.race_control), ...finestreBagnato(raw.weather)], distacco = distacchi(raw.intervals);
  const box = new Set(raw.pit.filter((p) => intero(p.lap_number)).flatMap((p) => [`${p.driver_number}|${p.lap_number}`, `${p.driver_number}|${p.lap_number + 1}`]));
  const out = raw.laps.flatMap((l) => {
    const d = l.driver_number, n = l.lap_number, durata = l.lap_duration, miei = sets.get(d) || [];
    if (!numero(durata) || durata <= 0 || !l.date_start || n <= 2 || l.is_pit_out_lap || box.has(`${d}|${n}`)) return [];
    const i = miei.findIndex((s) => s.inizio <= n && n <= s.fine), s = miei[i];
    if (!s || !ASCIUTTE.has(s.mescola) || s.eta === null || n === s.inizio || (n === s.fine && i < miei.length - 1)) return [];
    const t = istante(l.date_start); if (tocca(finestre, t, t + durata)) return [];
    const x = distacco(d, t); if (!x || (numero(x.distacco) && x.distacco < 1.5)) return [];
    return [{ set: `${d}|${i}`, giro: n, eta: s.eta + n - s.inizio, tempo: durata }];
  });
  const m = mediana(out.map((x) => x.tempo));
  return out.filter((x) => Math.abs(x.tempo / m - 1) < 0.07);
}

// Scomposizione ai valori singolari con rotazioni di Jacobi sulle colonne: colonne = U·S, righe di V.
function scomponi(colonne) {
  const n = colonne.length, m = colonne[0].length, U = colonne.map((c) => Float64Array.from(c)), V = U.map((_, i) => { const v = new Float64Array(n); v[i] = 1; return v; });
  const ruota = (a, b, c, s) => { for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i]; a[i] = c * x - s * y; b[i] = s * x + c * y; } };
  for (let giro = 0, attive = 1; giro < 60 && attive; giro++) {
    attive = 0;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      const a = U[p], b = U[q]; let aa = 0, bb = 0, ab = 0; for (let i = 0; i < m; i++) { aa += a[i] * a[i]; bb += b[i] * b[i]; ab += a[i] * b[i]; }
      if (ab === 0 || Math.abs(ab) <= 1e-14 * Math.sqrt(aa * bb) || Math.min(aa, bb) < 1e-26 * Math.max(aa, bb)) continue;
      attive++; const z = (bb - aa) / (2 * ab), t = Math.sign(z || 1) / (Math.abs(z) + Math.sqrt(1 + z * z)), c = 1 / Math.sqrt(1 + t * t); ruota(a, b, c, c * t); ruota(V[p], V[q], c, c * t);
    }
  }
  return { U, V, S: U.map((u) => Math.sqrt(u.reduce((s, x) => s + x * x, 0))) };
}

// Toglie set troppo corti e tornate con pochi piloti finché la selezione è stabile.
function selezione(giri) {
  for (;;) {
    const perSet = Map.groupBy(giri, (x) => x.set), perGiro = conta(giri, (x) => x.giro);
    const buoni = new Set([...perSet].filter(([, v]) => { const e = v.map((x) => x.eta); return v.length >= MIN_GIRI && Math.max(...e) - Math.min(...e) >= MIN_AMPIEZZA; }).map(([s]) => s));
    const ok = giri.filter((x) => buoni.has(x.set) && perGiro.get(x.giro) >= MIN_PILOTI_GIRO); if (ok.length === giri.length) return giri; giri = ok;
  }
}
// Pendenza relativa di ogni set (% del tempo sul giro, per giro di età) con errore standard.
function pendenze(giri) {
  let set, stima, residui;
  for (let prova = 0; prova < 4; prova++) {
    giri = selezione(giri); set = [...new Set(giri.map((x) => x.set))]; const tornate = [...new Set(giri.map((x) => x.giro))], n = set.length;
    if (n < 4) return new Map();
    const base = mediana(giri.map((x) => x.tempo)), y = giri.map((x) => 100 * (x.tempo / base - 1)), X = Array.from({ length: 2 * n + tornate.length }, () => new Float64Array(giri.length));
    giri.forEach((x, r) => { const j = set.indexOf(x.set); X[j][r] = 1; X[n + j][r] = x.eta / 10; X[2 * n + tornate.indexOf(x.giro)][r] = 1; });
    const { U, V, S } = scomponi(X), soglia = 1e-9 * Math.max(...S), usati = S.map((_, k) => k).filter((k) => S[k] > soglia);
    const proiezione = new Map(usati.map((k) => [k, U[k].reduce((s, u, r) => s + u * y[r], 0) / S[k]]));
    const b = X.map((_, j) => usati.reduce((s, k) => s + (V[k][j] * proiezione.get(k)) / S[k], 0));
    residui = y.map((v, r) => v - X.reduce((s, c, j) => s + c[r] * b[j], 0));
    stima = { V, S, usati, b, colonne: X.length };
    const limite = 3.5 * (1.4826 * mediana(residui.map(Math.abs)) + 1e-9), tenuti = giri.filter((_, r) => Math.abs(residui[r]) <= limite);
    if (tenuti.length === giri.length) break;
    giri = tenuti;
  }
  const n = set.length, { V, S, usati, b } = stima, casi = conta(giri, (x) => x.set), pesi = set.map((s) => casi.get(s) / giri.length);
  const varianza = residui.reduce((s, x) => s + x * x, 0) / Math.max(1, giri.length - (stima.colonne - 2)), scarto = (f) => { const m = pesi.reduce((s, w, j) => s + w * f(n + j), 0); return (k) => (f(n + k) - m) / 10; };
  const valore = scarto((j) => b[j]), componenti = usati.map((q) => { const g = scarto((j) => V[q][j]); return (k) => g(k) / S[q]; });
  return new Map(set.map((s, k) => [s, { pendenza: valore(k), errore: Math.sqrt(varianza * componenti.reduce((t, f) => t + f(k) ** 2, 0)), giri: casi.get(s) }]));
}

// Funzione degli errori (serie di Taylor e frazione continua): precisione oltre la dodicesima cifra.
function erf(x) {
  const a = Math.abs(x); let v;
  if (a < 3) { let t = a, s = a; for (let n = 1; n < 100; n++) { t *= -(a * a) / n; s += t / (2 * n + 1); } v = (2 / Math.sqrt(Math.PI)) * s; }
  else { let f = 0; for (let k = 60; k > 0; k--) f = k / 2 / (a + f); v = 1 - Math.exp(-a * a) / (Math.sqrt(Math.PI) * (a + f)); }
  return Math.sign(x) * v;
}
// Le stime incerte sono avvicinate a 50; `tau` è la dispersione vera del degrado su tutte le gare archiviate.
const votoDegrado = ({ pendenza, errore }, tau) => { const corretta = (pendenza * tau ** 2) / (tau ** 2 + errore ** 2); return arrotonda(50 * (1 + erf(-corretta / tau / Math.SQRT2)), 1); };

function motivo(set) {
  if (!set.verificato) return 'confini dello stint non riscontrati nelle soste';
  if (!set.mescola) return 'mescola non registrata';
  return ASCIUTTE.has(set.mescola) ? 'giri puliti insufficienti' : 'mescola da bagnato: degrado non confrontabile';
}
function analizzaSet(raw, risultati, sets, { tau, codici = {} }) {
  const stimati = pendenze(giriPuliti(raw, sets)), finestre = finestreNeutralizzazione(raw.race_control, 0);
  const rossi = new Set(raw.race_control.filter((r) => r.flag === 'RED' && intero(r.lap_number)).map((r) => r.lap_number));
  const neutralizzati = new Set(raw.laps.filter((l) => l.date_start && tocca(finestre, istante(l.date_start), istante(l.date_start) + (l.lap_duration || 90))).map((l) => `${l.driver_number}|${l.lap_number}`));
  const durate = Map.groupBy([...sets.values()].flat().filter((s) => s.mescola && s.verificato), (s) => s.mescola);
  return risultati.flatMap((r) => sets.get(r.numero).map((s, i, miei) => {
    const confronto = (durate.get(s.mescola) || []).map((x) => x.giri), stima = s.verificato ? stimati.get(`${r.numero}|${i}`) : null, codice = codici[s.mescola] ?? null;
    const fine = i === miei.length - 1 ? (intero(r.positionNumber) && !r.reasonRetired ? 'arrivo' : 'ritiro') : rossi.has(s.fine) || rossi.has(s.fine + 1) ? 'bandiera_rossa' : neutralizzati.has(`${r.numero}|${s.fine}`) ? 'pit_neutralizzazione' : 'pit';
    return { driverId: r.driverId, constructorId: r.constructorId, stint: i + 1, mescola: s.mescola, codicePirelli: codice, giroInizio: s.inizio, giroFine: s.fine, giri: s.giri, etaIniziale: s.eta, identificativo: `${codice ?? s.mescola ?? 'ND'}-${s.giri}G`, fineStint: fine, verificato: s.verificato,
      overallDurata: s.verificato && confronto.length >= MIN_CONFRONTI ? arrotonda((100 * s.giri) / Math.max(...confronto), 1) : null, overallPrestazione: stima ? votoDegrado(stima, tau) : null,
      degradoRelativo: stima ? arrotonda(stima.pendenza, 4) : null, errore: stima ? arrotonda(stima.errore, 4) : null, giriPuliti: stima?.giri ?? 0, motivoDegradoAssente: stima ? null : motivo(s) };
  }));
}
module.exports = { analizzaSet, erf };
