// Misura dai risultati passati i numeri usati da simulatore, campionato e penalità, e la classifica storica a parità di auto.
//   node backend/scripts/calibraFunzioniApp.js        (legge il database in sola lettura per la parte storica)
const fs = require('node:fs'), path = require('node:path');
const { leggiGz } = require('../services/app/dati'), { media, scostamenti } = require('../services/app/calcoli');
const dato = (n) => path.join(__dirname, '../data', n), rms = (v) => Math.sqrt(media(v.map((x) => x * x))), t = (x, n = 3) => Number(x.toFixed(n));

// Posizioni perse rispetto all'attesa, con la stessa misura usata dall'app.
function scarti(g, k) { const per = new Map(g.piloti.map((p) => [p.pilota, p])); return scostamenti(g, k).map((r) => ({ p: per.get(r.pilota), perse: -r.scarto })); }

function costoPenalita(gare) {
  const fasce = [[1, 6], [7, 12], [13, 99]].map(([da, a]) => ({ da, a, con: [], senza: [] }));
  for (const g of gare) for (const { p, perse } of scarti(g, 'attesoSabato')) { if (!p.qualifica || p.griglia === null) continue;
    const posti = (p.griglia || g.piloti.length) - p.qualifica, f = fasce.find((x) => p.attesoSabato >= x.da && p.attesoSabato <= x.a);
    if (posti >= 2) f.con.push({ posti, perse }); else if (posti >= -1) f.senza.push(perse); }
  // Il confronto è fra piloti attesi nella stessa zona della classifica.
  let num = 0, den = 0, n = 0;
  for (const f of fasce) { const base = media(f.senza); for (const c of f.con) { num += c.perse - base; den += c.posti; n++; } }
  return { posizioniPerPosto: t(num / den), casi: n };
}
function scala(gare, chiave) {
  let migliore = null;
  for (let k = 1; k <= 2.5; k += 0.05) { let l = 0, n = 0;
    for (const g of gare) { const e = g.piloti.filter((p) => p.regolare).sort((a, b) => a.arrivo - b.arrivo).map((p) => Math.exp(k * p[chiave])); let tot = e.reduce((s, x) => s + x, 0); for (const x of e.slice(0, -1)) { l += Math.log(x / tot); tot -= x; n++; } }
    if (!migliore || l / n > migliore.l) migliore = { k, l: l / n }; }
  return t(migliore.k, 2);
}
function deriva(gare) {
  const anni = Map.groupBy(gare, (g) => g.anno), v = { inizio: [], uno: [], lungo: [], pilota: [] };
  for (const gs of anni.values()) { gs.sort((a, b) => a.round - b.round);
    gs.forEach((g, i) => { for (const passo of [1, 12]) { const h = gs[i + passo]; if (!h) continue;
      const b = new Map(h.piloti.map((p) => [p.pilota, p]));
      for (const c of Map.groupBy(g.piloti.filter((p) => b.get(p.pilota)?.scuderia === p.scuderia), (p) => p.scuderia).values()) if (c.length === 2) { const d = c.map((p) => b.get(p.pilota).punteggioGiovedi - p.punteggioGiovedi);
        if (i === 0) { if (passo === 1) v.inizio.push((d[0] + d[1]) / 2); } else { v[passo === 1 ? 'uno' : 'lungo'].push((d[0] + d[1]) / 2); if (passo === 12) v.pilota.push((d[0] - d[1]) / 2); } } } }); }
  const uno = rms(v.uno), lungo = rms(v.lungo), perGara = Math.sqrt(Math.max(0, lungo ** 2 - uno ** 2) / 11);
  return { inizioStagione: t(rms(v.inizio)), traGare: t(Math.sqrt(Math.max(0, uno ** 2 - perGara ** 2))), perGara: t(perGara), pilota: t(rms(v.pilota)) };
}
function pioggia(gare) {
  const riep = new Map(leggiGz('riepilogo-gare-2023-2026.json.gz').gare.map((g) => [g.raceId, g.pioggia]));
  for (const c of Object.values(require('../data/similarita-circuiti-v3.json').circuiti)) for (const e of c.meteoEdizioni) { const g = gare.find((x) => x.circuitId === c.circuitId && x.anno === e.anno); if (g && typeof e.pioggia === 'boolean') riep.set(g.raceId, riep.get(g.raceId) || e.pioggia); }
  const s = { true: new Map(), false: new Map() };
  for (const g of gare) if (riep.has(g.raceId)) for (const { p, perse } of scarti(g, 'attesoGiovedi')) { const m = s[riep.get(g.raceId)]; if (!m.has(p.pilota)) m.set(p.pilota, []); m.get(p.pilota).push(-perse); }
  const K = 13, piloti = {}; // freno ricavato dall'accordo fra metà delle gare bagnate (0,38)
  for (const [d, v] of s.true) { const a = s.false.get(d); if (v.length >= 4 && a?.length >= 8) piloti[d] = { posizioniGuadagnate: t((media(v) - media(a)) * v.length / (v.length + K), 2), gare: v.length }; }
  return { gareBagnate: [...riep].filter(([id, x]) => x && gare.some((g) => g.raceId === id)).length, freno: K, piloti };
}
async function main() {
  const { gare } = leggiGz('attese-gare-2014-2026.json.gz'), ultime = gare.filter((g) => g.anno >= 2023);
  const c = { versione: 'calibrazione-app-v1', metodo: 'Misure sulle gare 2014-2026 con previsioni fatte solo da dati anteriori.', gare: gare.length, penalita: costoPenalita(gare),
    gara: { scalaGiovedi: scala(gare, 'punteggioGiovedi'), nonClassificati: t(1 - media(ultime.flatMap((g) => g.piloti.map((p) => Number(p.regolare))))) }, deriva: deriva(gare), pioggia: pioggia(gare) };
  fs.writeFileSync(dato('calibrazione-app.json'), JSON.stringify(c, null, 1) + '\n');
  require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
  const { Client } = require('pg'), client = new Client(require('../relational/connessione').configurazione()); await client.connect();
  try { await client.query('set default_transaction_read_only = on');
    const righe = (await client.query(`select r.id "raceId",r.year anno,d.type tipo,d.driver_id pilota,d.constructor_id scuderia,d.position_number posizione,d.position_text testo,d.race_reason_retired ritiro from f1db.race_data d join f1db.race r on r.id=d.race_id where d.type in ('RACE_RESULT','QUALIFYING_RESULT') order by r.year,r.round`)).rows;
    const storica = require('../services/app/paritaAuto').classifica(righe, { minimo: 80 }).slice(0, 100);
    fs.writeFileSync(dato('parita-auto-storica.json'), JSON.stringify({ versione: 'parita-auto-v1', periodo: [righe[0].anno, righe.at(-1).anno], minimoSessioni: 80, classifica: storica }, null, 1) + '\n');
    console.log(JSON.stringify({ ...c, pioggia: { ...c.pioggia, piloti: Object.keys(c.pioggia.piloti).length } }), storica.slice(0, 5).map((x) => `${x.pilota} ${x.indice}`));
  } finally { await client.end(); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
