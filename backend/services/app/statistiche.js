// Classifiche di stagione: affidabilità, soste, rimonte e valore dei piloti a parità di vettura.
const dati = require('./dati'), iscritti = require('./iscritti');
const { arrotonda, media, mediana } = require('./calcoli');
const { ErroreApp } = require('./errore');
const { TECNICI, ESTERNI } = require('../affidabilitaMeccanica');
const { arrivato, ritirato } = dati;

const causa = (r) => (TECNICI.has(r.ritiro) ? 'guasto' : ESTERNI.has(r.ritiro) || /accident|collision|damage/i.test(r.ritiro || '') ? 'incidente' : 'altro');
async function affidabilita(anno) {
  const a = await dati.anagrafica(), righe = (await dati.risultatiAnno(anno)).filter((r) => r.tipo === 'RACE_RESULT' && !['DNS', 'DNQ', 'DNPQ', 'DNP'].includes(r.testo)); if (!righe.length) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE');
  const gruppo = (k, f) => [...Map.groupBy(righe, (r) => r[k])].map(([id, v]) => { const rit = v.filter(ritirato), n = (c) => rit.filter((r) => causa(r) === c).length; return { [k]: f(id), partenze: v.length, ritiri: rit.length, guasti: n('guasto'), incidenti: n('incidente'), altro: n('altro'), arrivoPercentuale: arrotonda((100 * (v.length - rit.length)) / v.length, 1), cause: [...Map.groupBy(rit.filter((r) => r.ritiro), (r) => r.ritiro)].map(([nome, x]) => ({ causa: nome, tipo: causa(x[0]), volte: x.length })).sort((x, y) => y.volte - x.volte) }; }).sort((x, y) => y.arrivoPercentuale - x.arrivoPercentuale || y.partenze - x.partenze);
  return { anno, scuderie: gruppo('scuderia', a.scuderia), piloti: gruppo('pilota', a.pilota) };
}
async function pitStop(anno) {
  const a = await dati.anagrafica(), righe = await dati.conMemoria(`soste|${anno}`, () => dati.righe("select d.race_id \"raceId\",d.constructor_id scuderia,d.pit_stop_time_millis::int ms from f1db.race_data d join f1db.race r on r.id=d.race_id where r.year=$1 and d.type='PIT_STOP' and d.pit_stop_time_millis < 90000", [anno]));
  if (!righe.length) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE');
  // Oltre 90 secondi è una bandiera rossa o una riparazione, non una sosta. Il tempo comprende tutta la corsia box, diversa in ogni pista: si confronta con la sosta tipica della stessa gara.
  const conDelta = [...Map.groupBy(righe, (r) => r.raceId).values()].flatMap((v) => { const m = mediana(v.map((r) => r.ms)); return v.map((r) => ({ ...r, delta: (r.ms - m) / 1000 })); }).filter((r) => r.delta < 30);
  const elenco = [...Map.groupBy(conDelta, (r) => r.scuderia)].map(([s, v]) => { const d = v.map((r) => r.delta); return { scuderia: a.scuderia(s), soste: v.length, distaccoMedianoSecondi: arrotonda(mediana(d), 3), sosteLentePercentuale: Math.round((100 * d.filter((x) => x > 2.5).length) / d.length), miglioreSecondi: arrotonda(Math.min(...d), 3) }; }).sort((x, y) => x.distaccoMedianoSecondi - y.distaccoMedianoSecondi).map((r, i) => ({ posizione: i + 1, ...r }));
  return { anno, unita: 'secondi rispetto alla sosta mediana della stessa gara, corsia box compresa', classifica: elenco };
}
async function rimonte(anno) {
  const a = await dati.anagrafica(), righe = (await dati.risultatiAnno(anno)).filter((r) => r.tipo === 'RACE_RESULT' && arrivato(r) && r.griglia); if (!righe.length) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE');
  return { anno, classifica: [...Map.groupBy(righe, (r) => r.pilota)].map(([p, v]) => { const d = v.map((r) => r.griglia - r.posizione), top = v.reduce((m, r) => (r.griglia - r.posizione > m.griglia - m.posizione ? r : m)); return { pilota: a.pilota(p), gare: v.length, totale: d.reduce((s, x) => s + x, 0), media: arrotonda(media(d), 2), migliore: { round: top.round, circuitoId: top.circuitId, da: top.griglia, a: top.posizione } }; }).filter((r) => r.gare >= 3 || righe.length < 100).sort((x, y) => y.media - x.media).map((r, i) => ({ posizione: i + 1, ...r })) };
}
async function paritaAuto(periodo) {
  const a = await dati.anagrafica(), metodo = 'Pilota e vettura separati con i risultati dei compagni di squadra. 50 è il pilota medio del periodo. Negli anni successivi ha indicato il vincitore di 98 duelli interni su 131.';
  if (periodo === 'storica') { const s = require('../../data/parita-auto-storica.json'); return { periodo, anni: s.periodo, metodo, classifica: s.classifica.map(({ pilota, ...r }) => ({ ...r, pilota: a.pilota(pilota) })) }; }
  const ultima = await dati.ultimaStagione(), dal = ultima - 14, solo = new Set(iscritti.slugNoti().map(iscritti.idDi));
  const v = await dati.conMemoria(`parita|${dal}`, async () => require('./paritaAuto').classifica(await dati.leggiRisultatiDal(dal), { solo }));
  return { periodo, anni: [dal, ultima], metodo, classifica: v.map(({ pilota, ...r }) => ({ ...r, pilota: a.pilota(pilota) })) };
}
module.exports = { affidabilita, pitStop, rimonte, paritaAuto };
