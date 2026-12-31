// Prevede ogni gara dal 2014 con le sole gare precedenti e ne ricava i numeri usati dall'app: attese, calibrazione, prima previsione.
//   node backend/scripts/motogp/preparaPrevisioni.js            scrive attese.json.gz, calibrazione.json e previsione-iniziale.json
//   node backend/scripts/motogp/preparaPrevisioni.js --prova    confronta il motore con riferimenti semplici, senza scrivere; con --con-piste prova anche la somiglianza tra piste
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { execFile } = require('node:child_process');
const M = require('../../services/motogp/motore'), dati = require('../../services/motogp/dati'), { traCircuiti } = require('../../services/motogp/somiglianza');
const { media, scostamenti } = require('../../services/app/calcoli');
const dato = (n) => path.join(__dirname, '../../data/motogp', n), t = (x, n = 3) => Number(x.toFixed(n)), rms = (v) => Math.sqrt(media(v.map((x) => x * x)));
const BLOCCHI = [[2014, 2016], [2017, 2019], [2020, 2022], [2023, 2024], [2025, 2026]];

function blocco(da, a, piste) {
  const f = dati.leggiFile(), gara = new Map(f.stagioni.flatMap((s) => s.gare.map((g) => [s.anno * 100 + g.round, g])));
  const esempi = M.costruisci(M.prepara(f.stagioni), { somiglianza: piste ? traCircuiti(f.circuiti) : () => null }), b = {}, out = [], prove = {};
  const conta = (k, v) => { const o = (prove[k] ??= { n: 0, accordo: 0, errore: 0, vincitore: 0, podio: 0 }); o.n++; for (const x of ['accordo', 'errore', 'vincitore', 'podio']) o[x] += v[x]; };
  for (const e of esempi) {
    const { year: anno, round } = e.gara; if (!e.ordine || anno < da || anno > a) continue;
    const g = gara.get(anno * 100 + round), casa = new Map(g.gara.map((r) => [r.p, r])), quali = new Map((g.qualifica ?? []).map((r) => [r.p, r.pos])), v = {};
    for (const fase of M.FASI_MOTO) { b[fase] = M.stima(esempi, fase, e.indice, b[fase]); const c = M.componi(e, fase, b[fase]); v[fase] = new Map(c.map((r) => [r.pilota, r])); conta(`${anno < 2023 ? '2014-22' : '2023-26'} ${fase}`, M.valuta(c, e)); }
    if (e.haQualifica) conta(`${anno < 2023 ? '2014-22' : '2023-26'} ordine di griglia`, M.valuta(e.piloti.map((pilota, i) => ({ pilota, s: e.posizioneQualifica[i] })).sort((x, y) => y.s - x.s), e));
    const posto = new Map(e.piloti.map((p, i) => [p, e.ordine[i]]).sort((x, y) => x[1] - y[1]).map(([p], i) => [p, i + 1]));
    out.push({ anno, round, c: g.circuito, bagnata: Boolean(g.bagnata), p: e.piloti.map((p, i) => { const x = v.giovedi.get(p), y = v.sabato.get(p), r = casa.get(p); return [p, r.casa ?? null, x.posizione, t(x.punteggio), y.posizione, t(y.punteggio), posto.get(p), e.regolari[i] ? 1 : 0, quali.get(p) ?? null, r.griglia ?? null]; }) });
  }
  return { out, prove };
}
const CAMPI = ['pilota', 'casa', 'attesoGiovedi', 'punteggioGiovedi', 'attesoSabato', 'punteggioSabato', 'arrivo', 'regolare', 'qualifica', 'griglia'];
const tutti = async (piste) => { const v = await Promise.all(BLOCCHI.map(([da, a]) => new Promise((ok, no) => execFile(process.execPath, [__filename, '--blocco', da, a, piste ? 'si' : 'no'], { maxBuffer: 64e6 }, (e, o, err) => (e ? no(new Error(err || e.message)) : ok(JSON.parse(o)))))));
  const prove = {}; for (const x of v) for (const [k, n] of Object.entries(x.prove)) for (const [q, y] of Object.entries(n)) (prove[k] ??= {})[q] = (prove[k][q] ?? 0) + y; return { gare: v.flatMap((x) => x.out), prove }; };
const tabella = (prove) => Object.fromEntries(Object.keys(prove).sort().map((k) => { const x = prove[k]; return [k, { gare: x.n, accordo: t(x.accordo / x.n), errore: t(x.errore / x.n, 2), 'vincitore %': t((100 * x.vincitore) / x.n, 1), 'podio su 3': t(x.podio / x.n, 2) }]; }));

const scarti = (g, k) => { const per = new Map(g.piloti.map((p) => [p.pilota, p])); return scostamenti(g, k).map((r) => ({ p: per.get(r.pilota), perse: -r.scarto })); };
// Posizioni perse per ogni posto di penalità, fra piloti attesi nella stessa zona della classifica.
function costoPenalita(gare) {
  const fasce = [[1, 6], [7, 12], [13, 99]].map(([da, a]) => ({ da, a, con: [], senza: [] }));
  for (const g of gare) for (const { p, perse } of scarti(g, 'attesoSabato')) { if (!p.qualifica || !p.griglia) continue; const posti = p.griglia - p.qualifica, f = fasce.find((x) => p.attesoSabato >= x.da && p.attesoSabato <= x.a); if (posti >= 2) f.con.push({ posti, perse }); else if (posti >= -1) f.senza.push(perse); }
  let num = 0, den = 0, casi = 0; for (const f of fasce) { const base = media(f.senza); for (const c of f.con) { num += c.perse - base; den += c.posti; casi++; } } return { posizioniPerPosto: t(Math.max(0, num / den)), casi };
}
function scala(gare) { let top = null; for (let k = 0.6; k <= 2.8; k += 0.05) { let l = 0, n = 0; for (const g of gare) { const e = g.piloti.filter((p) => p.regolare).sort((a, b) => a.arrivo - b.arrivo).map((p) => Math.exp(k * p.punteggioGiovedi)); let tot = e.reduce((s, x) => s + x, 0); for (const x of e.slice(0, -1)) { l += Math.log(x / tot); tot -= x; n++; } } if (!top || l / n > top.l) top = { k, l: l / n }; } return t(top.k, 2); }
// Quanto cambia la forza prevista di moto e piloti da una gara alla successiva e dodici gare dopo.
function deriva(gare) {
  const v = { inizio: [], uno: [], lungo: [], pilota: [] };
  for (const gs of Map.groupBy(gare, (g) => g.anno).values()) gs.forEach((g, i) => { for (const passo of [1, 12]) { const h = gs[i + passo]; if (!h) continue; const b = new Map(h.piloti.map((p) => [p.pilota, p]));
    for (const c of Map.groupBy(g.piloti.filter((p) => p.casa && b.get(p.pilota)?.casa === p.casa), (p) => p.casa).values()) if (c.length >= 2) { const d = c.map((p) => b.get(p.pilota).punteggioGiovedi - p.punteggioGiovedi), m = media(d); if (i === 0) { if (passo === 1) v.inizio.push(m); } else { v[passo === 1 ? 'uno' : 'lungo'].push(m); if (passo === 12) v.pilota.push(Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / (d.length - 1))); } } } });
  const uno = rms(v.uno), lungo = rms(v.lungo), perGara = Math.sqrt(Math.max(0, lungo ** 2 - uno ** 2) / 11); return { inizioStagione: t(rms(v.inizio)), traGare: t(Math.sqrt(Math.max(0, uno ** 2 - perGara ** 2))), perGara: t(perGara), pilota: t(rms(v.pilota)) };
}
// Effetto pioggia per pilota, frenato: quanto la metà delle gare bagnate concorda con l'altra metà decide il freno.
function pioggia(gare) {
  const s = { true: new Map(), false: new Map() }; for (const g of gare) for (const { p, perse } of scarti(g, 'attesoGiovedi')) { const m = s[g.bagnata]; if (!m.has(p.pilota)) m.set(p.pilota, []); m.get(p.pilota).push(-perse); }
  const differenza = (v, d) => media(v) - media(s.false.get(d) ?? [0]), meta = [...s.true].filter(([d, v]) => v.length >= 6 && s.false.get(d)?.length >= 8).map(([d, v]) => [differenza(v.filter((_, i) => i % 2), d), differenza(v.filter((_, i) => !(i % 2)), d), v.length]);
  const mx = media(meta.map((x) => x[0])), my = media(meta.map((x) => x[1])), somma = (f) => meta.reduce((a, x) => a + f(x), 0), r = somma((x) => (x[0] - mx) * (x[1] - my)) / Math.sqrt(somma((x) => (x[0] - mx) ** 2) * somma((x) => (x[1] - my) ** 2)), n = media(meta.map((x) => x[2])) / 2, freno = r > 0.05 ? Math.round((n * (1 - r)) / r) : 60;
  return { gareBagnate: gare.filter((g) => g.bagnata).length, accordoFraMeta: t(r, 2), freno, piloti: Object.fromEntries([...s.true].filter(([d, v]) => v.length >= 4 && s.false.get(d)?.length >= 8).map(([d, v]) => [d, { posizioniGuadagnate: t((differenza(v, d) * v.length) / (v.length + freno), 2), gare: v.length }])) };
}
// Due controlli sui soli anni successivi: la parità di moto indica chi arriva davanti fra compagni di squadra? La tendenza su una pista si ripete?
function verifiche() {
  const { righe } = require('../../services/motogp/piloti'), { classifica } = require('../../services/app/paritaAuto'), affinita = require('../../services/app/affinita'), c = dati.componi(dati.stagioneIniziale()), parita = { giusti: 0, casi: 0 }, t2 = { giusti: 0, casi: 0 };
  for (let anno = 1995; anno <= c.ultima; anno++) {
    const v = new Map(classifica(righe(c, anno - 15, anno - 1), { minimo: 40 }).map((r) => [r.pilota, r.indice])), duelli = new Map();
    for (const g of dati.corse(c.perAnno.get(anno))) for (const x of Map.groupBy(g.gara.filter((r) => r.pos && r.team && v.has(r.p)), (r) => `${r.team}|${r.casa}`).values()) for (let i = 0; i < x.length; i++) for (let j = i + 1; j < x.length; j++) { const [a, b] = [x[i], x[j]].sort((p, q) => p.p.localeCompare(q.p)), k = `${a.p}|${b.p}`, d = duelli.get(k) ?? [0, 0]; d[a.pos < b.pos ? 0 : 1]++; duelli.set(k, d); }
    for (const [k, [a, b]] of duelli) if (a + b >= 5 && a !== b) { const [p, q] = k.split('|'); parita.casi++; if (v.get(p) > v.get(q) === a > b) parita.giusti++; }
  }
  for (let anno = 2010; anno <= c.ultima; anno++) {
    const prima = Map.groupBy(affinita.scarti(righe(c, anno - 6, anno - 1), (r) => Boolean(r.posizione)), (r) => r.pilota), dopo = affinita.scarti(righe(c, anno, anno), (r) => Boolean(r.posizione));
    for (const r of Map.groupBy(dopo, (x) => `${x.pilota}|${x.circuitId}`).values()) { const x = affinita.valore(prima.get(r[0].pilota) ?? [], r[0].circuitId); if (x.valore === null || Math.abs(x.valore) < 4) continue; const m = media(r.map((y) => y.scarto)); if (!m) continue; t2.casi++; if (Math.sign(m) === Math.sign(x.valore)) t2.giusti++; }
  }
  return { parita, tendenza: t2, tendenzaPercentuale: Math.round((100 * t2.giusti) / t2.casi) };
}
async function main() {
  const piste = process.argv.includes('--con-piste'), { gare: righe, prove } = await tutti(piste); console.table(tabella(prove)); if (process.argv.includes('--prova')) return;
  const gare = righe.map(({ p, ...g }) => ({ ...g, piloti: p.map((x) => Object.fromEntries(CAMPI.map((k, i) => [k, x[i]]))) })), ultime = gare.filter((g) => g.anno >= 2023);
  const c = { versione: 'motogp-calibrazione-v1', metodo: 'Misure sulle gare 2014-2026 con previsioni fatte solo da gare precedenti.', gare: gare.length, penalita: costoPenalita(gare), gara: { scalaGiovedi: scala(gare), nonClassificati: t(1 - media(ultime.flatMap((g) => g.piloti.map((p) => p.regolare)))) }, deriva: deriva(gare), codaIntervallo: 0.03, pioggia: pioggia(gare), verifiche: verifiche(), prove: tabella(prove) };
  fs.writeFileSync(dato('attese.json.gz'), zlib.gzipSync(JSON.stringify({ campi: CAMPI, gare: righe }), { level: 9 })); fs.writeFileSync(dato('calibrazione.json'), JSON.stringify(c, null, 1) + '\n');
  const f = dati.leggiFile(), g = f.futuro.calendario[0]; fs.writeFileSync(dato('previsione-iniziale.json'), JSON.stringify(M.prevedi(f.stagioni, { anno: f.futuro.anno, round: g.round, circuito: g.circuito, iscritti: f.futuro.iscritti }, f.circuiti)) + '\n');
  console.log(JSON.stringify({ ...c, prove: undefined, pioggia: { ...c.pioggia, piloti: Object.entries(c.pioggia.piloti).length } }));
}
const i = process.argv.indexOf('--blocco');
if (i > 0) process.stdout.write(JSON.stringify(blocco(Number(process.argv[i + 1]), Number(process.argv[i + 2]), process.argv[i + 3] === 'si')));
else main().catch((e) => { console.error(e); process.exitCode = 1; });
