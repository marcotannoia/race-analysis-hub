// Motore previsionale a tempi e distacchi: niente pesi scelti a mano, li stima dalle gare già corse.
// Quattro fasi, ognuna con le sole informazioni disponibili in quel momento del weekend.
// Metodo, prove e limiti: docs/modello-piloti/MOTORE-WEEKEND.md
const { regolare } = require('./overallSemantici');
const VERSIONE = 'motore-weekend-v1';

const FASI = Object.freeze(['giovedi', 'venerdi', 'prequalifica', 'sabato']);
const MISURE = ['ql', 'qr', 'rr', 'fl', 'rg']; // qualifica (tempo, posizione), gara, giro veloce, distacco
const CENTRO = { ql: -2.2, qr: -0.5, rr: -0.4, fl: -1.6, rg: -1.2 };
const MEMORIE = [3, 25]; // emivita in GP: forma breve e lunga
const PRIMO_ANNO = 2008; // prima stagione usata per la stima
const FRENO = 2, EMIVITA_STIMA = 90; // scelti sul 2014-2022
// Quota del nuovo motore nella miscela con l'indice del modello a pesi (scelta sul 2014-2022).
const QUOTA_MOTORE = Object.freeze({ giovedi: 0.75, venerdi: 1, prequalifica: 1, sabato: 0.75 });
const QUOTA_QUALIFICA_CIRCUITO = Object.freeze({ monaco: 0.6 });
const SCALA_VITTORIA = 3; // probabilità di vittoria, stimata sul 2014-2022

// Stessa struttura che cambia nome: la storia della squadra continua.
const EREDI = { 'toro-rosso': 'rb', alphatauri: 'rb', 'racing-bulls': 'rb', sauber: 'sau', 'alfa-romeo': 'sau', 'kick-sauber': 'sau',
  audi: 'sau', 'bmw-sauber': 'sau', 'force-india': 'amr', 'racing-point': 'amr', 'aston-martin': 'amr', spyker: 'amr', midland: 'amr',
  jordan: 'amr', renault: 'alp', 'lotus-f1': 'alp', alpine: 'alp', marussia: 'mar', virgin: 'mar', manor: 'mar', caterham: 'cat',
  'lotus-racing': 'cat', brawn: 'mer', mercedes: 'mer', honda: 'mer', bar: 'mer' };

const media = (v) => v.reduce((s, x) => s + x, 0) / v.length;
const taglia = (x, a, b) => Math.max(a, Math.min(b, x));
const validi = (v) => v.filter((x) => Number.isFinite(x) && x > 0);
const rango = (v) => { const o = v.map((x, i) => i).sort((a, b) => v[a] - v[b] || a - b), r = []; o.forEach((i, k) => { r[i] = k; }); return r; };
function correlazione(a, b) {
  const ma = media(a), mb = media(b); let xy = 0, xx = 0, yy = 0;
  a.forEach((x, i) => { xy += (x - ma) * (b[i] - mb); xx += (x - ma) ** 2; yy += (b[i] - mb) ** 2; });
  return xy / Math.sqrt(xx * yy);
}
const normalizza = (v) => { const m = media(v), s = Math.sqrt(media(v.map((x) => (x - m) ** 2))) + 1e-9; return v.map((x) => (x - m) / s); };

// Quantile della normale (Acklam): trasforma una posizione in un punteggio.
function quantile(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p > 0.97575) return -quantile(1 - p);
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
const punteggioPosizione = (p, n) => quantile(taglia((n - p + 0.5) / n, 0.01, 0.99));
const attratta = (campioni, prior, centro) => { let s = prior * centro, w = prior;
  for (const [v, p] of campioni) { s += v * p; w += p; } return s / w; };

function raggruppa(righe) {
  const per = new Map();
  for (const r of righe) { if (!per.has(r.id)) per.set(r.id, {}); (per.get(r.id)[r.type] ??= new Map()).set(r.d, r); }
  return per;
}
const migliorTempo = (r) => { const t = validi([r.q, r.q1, r.q2, r.q3]); return t.length ? Math.min(...t) : null; };
const esitoRegolare = (r) => regolare({ positionNumber: r.p, reasonRetired: r.m, positionText: r.x });

// Che cosa ha detto una gara: valori più alti = più veloce.
function misura(sessioni) {
  const gara = sessioni.RACE_RESULT || new Map(), qualifica = sessioni.QUALIFYING_RESULT || new Map(), giri = sessioni.FASTEST_LAP || new Map();
  const tempi = validi([...qualifica.values()].map(migliorTempo)), primo = Math.min(...tempi);
  const veloci = validi([...giri.values()].map((r) => r.flt)).sort((a, b) => a - b).slice(0, 3);
  const riferimento = veloci.length ? (veloci.length === 2 ? media(veloci) : veloci[Math.floor(veloci.length / 2)]) : null;
  const vincitore = [...gara.values()].find((r) => r.p === 1), tempoGara = vincitore?.rt, giriGara = vincitore?.l || 1;
  const out = new Map();
  for (const [pilota, r] of gara) {
    const m = {}, q = qualifica.get(pilota), t = q && migliorTempo(q), ok = esitoRegolare(r);
    if (t) m.ql = -Math.min(100 * (t / primo - 1), 4.5);
    if (q?.p) m.qr = punteggioPosizione(q.p, qualifica.size);
    if (ok) {
      m.rr = punteggioPosizione(r.p, gara.size);
      const flt = giri.get(pilota)?.flt;
      if (riferimento && flt) m.fl = -taglia(100 * (flt / riferimento - 1), -0.5, 4);
      if (tempoGara) {
        const distacco = r.rgl ? r.rgl * tempoGara / giriGara : r.p > 1 ? r.rg || 0 : 0;
        if (r.p === 1 || distacco) m.rg = -Math.min(100 * distacco / tempoGara, 2.5);
      }
    }
    out.set(pilota, { squadra: EREDI[r.t] || r.t, m, ok, ordine: r.o });
  }
  return out;
}

const aggiungi = (mappa, chiave, valore) => { if (!mappa.has(chiave)) mappa.set(chiave, []); mappa.get(chiave).push(valore); };

// Distacchi di una sessione; chi non ha un tempo prende il peggiore. Null se i tempi sono troppo pochi.
function distacchi(sessione, leggi, piloti, tetto) {
  const tempi = validi([...(sessione?.values() || [])].map(leggi));
  if (tempi.length < 8) return null;
  const primo = Math.min(...tempi);
  const v = piloti.map((p) => { const r = sessione.get(p), t = r && leggi(r); return t ? -Math.min(100 * (t / primo - 1), tetto) : null; });
  const noti = v.filter((x) => x !== null), peggiore = noti.length ? Math.min(...noti) : 0;
  return v.map((x) => x ?? peggiore);
}

function fattoriWeekend(sessioni, piloti, squadre, tenuta, lungo) {
  const n = piloti.length, zero = piloti.map(() => 0);
  const squadra = (v) => squadre.map((s) => media(v.filter((_, i) => squadre[i] === s)));
  const posizioni = (s) => s?.size ? piloti.map((p) => s.get(p)?.o ? punteggioPosizione(s.get(p).o, n) : -2) : zero;
  const libere = (quali) => {
    const f = quali.map((i) => distacchi(sessioni[`FREE_PRACTICE_${i}_RESULT`], (r) => r.ft, piloti, 5)).filter(Boolean);
    const m = f.length ? piloti.map((_, i) => media(f.map((x) => x[i]))) : zero;
    return [m, squadra(m), f.at(-1) || zero];
  };
  const sprintQ = posizioni(sessioni.SPRINT_QUALIFYING_RESULT), sprint = posizioni(sessioni.SPRINT_RACE_RESULT);
  const qg = distacchi(sessioni.QUALIFYING_RESULT, migliorTempo, piloti, 4.5) || zero, qp = posizioni(sessioni.QUALIFYING_RESULT);
  const perTenuta = (v) => v.map((x) => x * tenuta), tutte = libere([1, 2, 3]);
  return { posizioneQualifica: qp, giovedi: [], venerdi: [...libere([1, 2]), sprintQ], prequalifica: [...tutte, sprintQ, sprint],
    sabato: [qg, qp, squadra(qg), qp.map((x) => Math.max(x - 1, 0)), perTenuta(qp), perTenuta(qg),
      perTenuta(lungo.ql), perTenuta(lungo.rr), ...tutte, sprintQ, sprint] };
}

// Scorre le gare in ordine di tempo: i fattori di ogni GP usano solo ciò che è accaduto prima.
// dati = { gare: [{ id, year, round, c }], d: [righe di sessione] }; una gara futura porta "iscritti": [{ d, t }].
function costruisci(dati, { somiglianza = somiglianzaCircuiti() } = {}) {
  const gare = [...dati.gare].sort((a, b) => a.year - b.year || a.round - b.round), sessioni = raggruppa(dati.d);
  const auto = new Map(), scarti = new Map(), proprie = new Map(), suPista = new Map(), esiti = new Map(), tenute = new Map(), tutteTenute = [];
  const storia = (mappa, chiave, quante) => (mappa.get(chiave) || []).slice(-quante);
  const esempi = [];
  gare.forEach((g, indice) => {
    const s = sessioni.get(g.id) || {}, oss = misura(s);
    const iscritti = oss.size ? [...oss].map(([d, x]) => [d, x.squadra]) : (g.iscritti || []).map((x) => [x.d, EREDI[x.t] || x.t]);
    const mediaTenuta = tutteTenute.length ? media(tutteTenute.slice(-150)) : 0.75, suQuesta = storia(tenute, g.c, 15);
    const tenuta = ((suQuesta.reduce((a, b) => a + b, 0) + mediaTenuta * 4) / (suQuesta.length + 4) - mediaTenuta) / 0.08;
    if (g.year >= PRIMO_ANNO && iscritti.length) {
      const peso = (h, emivita, stagione) => 2 ** (-(indice - 1 - h.i) / emivita) * stagione ** (g.year - h.anno);
      const livelli = new Map();
      for (const squadra of new Set(iscritti.map((x) => x[1]))) {
        const l = {};
        for (const m of MISURE) { const h = storia(auto, squadra, 45).filter((x) => m in x.v);
          l[m] = MEMORIE.map((e) => attratta(h.map((x) => [x.v[m], peso(x, e, 0.1)]), 0.3, CENTRO[m])); }
        // Quanto la squadra va meglio o peggio del suo solito su piste simili.
        for (const m of ['ql', 'rr']) { const campioni = [];
          for (const h of storia(auto, squadra, 60)) { const scarto = h.v[`scarto_${m}`], sim = h.c === g.c ? 100 : somiglianza(g.c, h.c);
            if (scarto !== undefined && sim !== null) campioni.push([scarto, Math.exp(-(((100 - sim) / 18) ** 2) / 2) * 0.6 ** (g.year - h.anno)]); }
          l[`simili_${m}`] = attratta(campioni, 3, 0); }
        livelli.set(squadra, l);
      }
      const righe = iscritti.map(([pilota, squadra]) => {
        const l = livelli.get(squadra), f = [];
        for (const m of MISURE) {
          const compagno = attratta(storia(scarti, pilota, 80).filter((h) => m in h.v).map((h) => [h.v[m], peso(h, 30, 0.8)]), 5, 0);
          for (const x of l[m]) f.push(x + compagno / 2);
          f.push(attratta(storia(proprie, pilota, 12).filter((h) => m in h.v).map((h) => [h.v[m], peso(h, 3, 0.1)]), 0.7, f.at(-1)));
        }
        const qui = (suPista.get(pilota) || []).filter((h) => h.c === g.c);
        f.push(l.simili_ql, l.simili_rr, attratta(qui.map((h) => [h.v, 0.7 ** (g.year - h.anno)]), 2, 0),
          attratta(storia(esiti, pilota, 25).map((x) => [x, 1]), 6, 0.17), Math.min((proprie.get(pilota) || []).length, 40) / 40);
        return f;
      });
      const piloti = iscritti.map((x) => x[0]), squadre = iscritti.map((x) => x[1]);
      const centra = (v) => { const m = media(v); return v.map((x) => x - m); };
      const base = righe[0].map((_, k) => centra(righe.map((r) => r[k])));
      const w = fattoriWeekend(s, piloti, squadre, tenuta, { ql: base[1], rr: base[7] });
      const x = Object.fromEntries(FASI.map((fase) => { const colonne = [...base, ...w[fase].map(centra)]; return [fase, piloti.map((_, i) => colonne.map((c) => c[i]))]; }));
      const conclusa = oss.size > 0, classificati = conclusa ? piloti.map((p, i) => i).filter((i) => oss.get(piloti[i]).ok) : [];
      const coppie = [];
      for (const i of classificati) for (const j of classificati) if (oss.get(piloti[i]).ordine < oss.get(piloti[j]).ordine) coppie.push([i, j]);
      esempi.push({ indice, gara: g, piloti, x, coppie, posizioneQualifica: w.posizioneQualifica, haQualifica: Boolean(s.QUALIFYING_RESULT?.size),
        haLibere: Boolean(s.FREE_PRACTICE_1_RESULT?.size), ordine: conclusa ? piloti.map((p) => oss.get(p).ordine) : null, regolari: conclusa ? piloti.map((p) => oss.get(p).ok) : null });
    }
    if (!oss.size) return;
    // --- la gara è corsa: aggiorna le storie ---
    const arrivi = [...s.RACE_RESULT.values()].filter((r) => esitoRegolare(r) && r.g);
    if (arrivi.length >= 8) { const c = correlazione(rango(arrivi.map((r) => r.g)), rango(arrivi.map((r) => r.p))); tutteTenute.push(c); aggiungi(tenute, g.c, c); }
    const perSquadra = new Map();
    for (const [pilota, x] of oss) aggiungi(perSquadra, x.squadra, { pilota, ...x });
    for (const [squadra, vetture] of perSquadra) {
      const v = {};
      for (const m of MISURE) { const y = vetture.filter((x) => m in x.m).map((x) => x.m[m]); if (y.length) v[m] = media(y); }
      for (const m of ['ql', 'rr']) { const h = storia(auto, squadra, 10).filter((x) => m in x.v && x.anno === g.year);
        if (m in v && h.length >= 2) v[`scarto_${m}`] = taglia(v[m] - media(h.map((x) => x.v[m])), -1.5, 1.5); }
      aggiungi(auto, squadra, { i: indice, anno: g.year, c: g.c, v });
      for (const { pilota, m, ok } of vetture) {
        const scarto = {};
        for (const k of Object.keys(m)) { const altri = vetture.filter((x) => x.pilota !== pilota && k in x.m).map((x) => x.m[k]);
          if (altri.length) scarto[k] = taglia(m[k] - media(altri), -2, 2); }
        if (Object.keys(scarto).length) aggiungi(scarti, pilota, { i: indice, anno: g.year, v: scarto });
        if ('rr' in m) { const h = storia(proprie, pilota, 8).filter((x) => 'rr' in x.v);
          if (h.length >= 3) aggiungi(suPista, pilota, { anno: g.year, c: g.c, v: taglia(m.rr - media(h.map((x) => x.v.rr)), -1.5, 1.5) }); }
        aggiungi(proprie, pilota, { i: indice, anno: g.year, v: m });
        aggiungi(esiti, pilota, ok ? 0 : 1);
      }
    }
  });
  return esempi;
}

function somiglianzaCircuiti() {
  const { confrontaCircuiti } = require('./similaritaCircuitiV3');
  const per = new Map(Object.values(require('../data/similarita-circuiti-v3.json').circuiti).map((c) => [c.circuitId, c])), memoria = new Map();
  return (a, b) => { const k = `${a}|${b}`;
    if (!memoria.has(k)) memoria.set(k, per.has(a) && per.has(b) ? confrontaCircuiti(per.get(a), per.get(b)).similaritaPercentuale : null);
    return memoria.get(k); };
}

function risolvi(A, b) { // eliminazione di Gauss; A è simmetrica definita positiva
  const n = b.length;
  for (let i = 0; i < n; i++) for (let r = i + 1; r < n; r++) { const f = A[r * n + i] / A[i * n + i]; if (!f) continue;
    for (let c = i; c < n; c++) A[r * n + c] -= f * A[i * n + c]; b[r] -= f * b[i]; }
  for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i * n + c] * b[c]; b[i] /= A[i * n + i]; }
  return b;
}

// Stima "chi arriva davanti a chi" da tutte le coppie di piloti arrivati al traguardo prima di questo GP.
function stima(esempi, fase, fino, partenza = null) {
  const storici = esempi.filter((e) => e.indice < fino && e.coppie.length), k = esempi[0].x[fase][0].length;
  const riferimento = esempi.filter((e) => e.gara.year < 2012);
  const scala = Array.from({ length: k }, (_, c) => { const v = Math.sqrt(media(riferimento.map((e) => media(e.x[fase].map((r) => r[c] ** 2))))) + 1e-9; return v < 1e-6 ? 1 : v; });
  const differenze = storici.map((e) => { const m = new Float64Array(e.coppie.length * k);
    e.coppie.forEach(([i, j], p) => { for (let c = 0; c < k; c++) m[p * k + c] = (e.x[fase][i][c] - e.x[fase][j][c]) / scala[c]; });
    return { m, n: e.coppie.length, w: 2 ** (-(fino - e.indice) / EMIVITA_STIMA) / e.coppie.length }; });
  let b = partenza ? partenza.map((x, c) => x * scala[c]) : new Array(k).fill(0);
  for (let giro = 0; giro < 12; giro++) {
    const H = new Float64Array(k * k), g = b.map((x) => -FRENO * x);
    for (const { m, n, w } of differenze) for (let p = 0; p < n; p++) {
      const o = p * k; let z = 0; for (let c = 0; c < k; c++) z += m[o + c] * b[c];
      const s = 1 / (1 + Math.exp(-taglia(z, -30, 30))), e = w * (1 - s), h = e * s;
      for (let c = 0; c < k; c++) { const v = m[o + c]; g[c] += e * v; const hv = h * v; for (let q = c; q < k; q++) H[c * k + q] += hv * m[o + q]; }
    }
    for (let c = 0; c < k; c++) { H[c * k + c] += FRENO; for (let q = 0; q < c; q++) H[c * k + q] = H[q * k + c]; }
    const d = risolvi(H, g); b = b.map((x, c) => x + d[c]);
    if (Math.max(...d.map(Math.abs)) < 1e-4) break;
  }
  return b.map((x, c) => x / scala[c]);
}

const punteggi = (esempio, fase, coefficienti) => esempio.x[fase].map((r) => r.reduce((s, x, c) => s + x * coefficienti[c], 0));

// Ordine finale: motore, eventuale indice del modello a pesi (Map pilota → indice) ed eccezione della pista.
function componi(esempio, fase, coefficienti, indici = null) {
  let s = normalizza(punteggi(esempio, fase, coefficienti));
  // Al primo GP o su una pista senza scheda il modello a pesi non ha dati della stagione: decide solo il motore.
  const quota = indici ? QUOTA_MOTORE[fase] : 1;
  if (quota < 1) { const a = normalizza(esempio.piloti.map((p) => indici.get(p) ?? 0)); s = normalizza(s.map((x, i) => quota * x + (1 - quota) * a[i])); }
  const pista = fase === 'sabato' ? QUOTA_QUALIFICA_CIRCUITO[esempio.gara.c] || 0 : 0;
  if (pista) { const q = normalizza(esempio.posizioneQualifica); s = normalizza(s.map((x, i) => (1 - pista) * x + pista * q[i])); }
  const massimo = Math.max(...s), e = s.map((x) => Math.exp(SCALA_VITTORIA * (x - massimo))), totale = e.reduce((a, b) => a + b, 0);
  return esempio.piloti.map((pilota, i) => ({ pilota, punteggio: s[i], probabilitaVittoria: e[i] / totale }))
    .sort((a, b) => b.punteggio - a.punteggio || a.pilota.localeCompare(b.pilota)).map((r, i) => ({ posizione: i + 1, ...r }));
}

function valuta(classifica, esempio) {
  const reale = new Map(esempio.piloti.map((p, i) => [p, esempio.ordine[i]])), regolari = new Set(esempio.piloti.filter((_, i) => esempio.regolari[i]));
  const previsti = classifica.map((r) => r.pilota), veri = [...previsti].sort((a, b) => reale.get(a) - reale.get(b)), n = previsti.length;
  const d2 = previsti.reduce((s, p, i) => s + (i - veri.indexOf(p)) ** 2, 0), a = previsti.filter((p) => regolari.has(p)), b = veri.filter((p) => regolari.has(p));
  return { accordo: 1 - 6 * d2 / (n * (n * n - 1)), errore: media(a.map((p, i) => Math.abs(i - b.indexOf(p)))),
    vincitore: Number(previsti[0] === veri[0]), podio: previsti.slice(0, 3).filter((p) => veri.indexOf(p) < 3).length };
}

module.exports = { VERSIONE, FASI, QUOTA_MOTORE, QUOTA_QUALIFICA_CIRCUITO, costruisci, stima, componi, valuta, punteggioPosizione };
