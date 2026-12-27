// Voti gara per gara, dal 2023.
const dati = require('./dati');
const { arrotonda, media } = require('./calcoli');
const { ErroreApp } = require('./errore');
const { nomeGp } = require('../../i18n/app');
const { indicePosizione } = require('../overallSemantici'), { PESI, complessivo } = require('../archivioStagioni');
const { arrivato } = dati;

// Le gare senza voti misurati (stagione nuova) ricevono gara e qualifica dalla posizione, come negli overall pubblicati.
async function voti(anno) {
  const misurati = await dati.valutazioni(anno), fatti = new Set(misurati.map((r) => r.raceId)), out = [...misurati];
  const righe = (await dati.risultatiAnno(anno)).filter((r) => !fatti.has(r.raceId));
  for (const { gara, qualifica } of dati.perGara(righe)) {
    const n = gara.length;
    for (const { raceId, round, circuitId, pilota, scuderia, griglia, posizione, testo, punti, ritiro } of gara) {
      const posizioneQualifica = qualifica.get(pilota) ?? null, base = { raceId, round, circuitId, pilota, scuderia, griglia, posizioneQualifica, posizione, testo, punti: punti ?? 0, ritiro };
      const indici = { gara: arrivato({ posizione, testo, ritiro }) ? indicePosizione(posizione, n) : null, qualifica: posizioneQualifica ? indicePosizione(posizioneQualifica, n) : null };
      out.push({ ...base, ...indici, passo: null, gomme: null, ...complessivo(indici) });
    }
  }
  return out;
}
const vistaVoto = (r, a) => ({ round: r.round, circuitoId: r.circuitId, scuderia: a.scuderia(r.scuderia), griglia: r.griglia, qualifica: r.posizioneQualifica, arrivo: r.testo, punti: r.punti, ritiro: r.ritiro, voti: { overall: r.overall, gara: r.gara, qualifica: r.qualifica, passo: r.passo, gomme: r.gomme }, copertura: r.copertura });
const annoVoti = (anno) => { if (anno < 2023) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE'); return anno; };

async function pagelle(slug, anno, lingua) {
  const id = await dati.idPilota(slug), a = await dati.anagrafica(), righe = (await voti(annoVoti(anno))).filter((r) => r.pilota === id);
  const votate = righe.filter((r) => Number.isFinite(r.overall)), ordinate = votate.toSorted((x, y) => y.overall - x.overall), sintesi = (r) => (r ? { round: r.round, circuitoId: r.circuitId, overall: r.overall } : null);
  return { pilota: a.pilota(id), anno, media: votate.length ? arrotonda(media(votate.map((r) => r.overall)), 1) : null, gare: righe.map((r) => ({ ...vistaVoto(r, a), gp: nomeGp(r.circuitId, lingua) })),
    migliore: sintesi(ordinate[0]), peggiore: sintesi(ordinate.at(-1)), scala: { min: 0, max: 100, pesi: PESI } };
}
module.exports = { voti, pagelle };
