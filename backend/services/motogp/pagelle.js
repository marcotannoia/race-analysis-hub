// Voti gara per gara: contano arrivo, qualifica e sprint. Passo e gomme non hanno una fonte aperta e restano fuori.
const D = require('./dati'), { ErroreApp } = require('../app/errore'), { indicePosizione } = require('../overallSemantici'), { arrotonda, media } = require('../app/calcoli');
const PESI = Object.freeze({ gara: 50, qualifica: 30, sprint: 20 }), PRIMO_ANNO = 2004;
// Serve l'arrivo in gara: chi cade o si ritira non riceve un voto complessivo.
function complessivo(v) { if (!Number.isFinite(v.gara)) return null; let s = 0, p = 0; for (const [k, peso] of Object.entries(PESI)) if (Number.isFinite(v[k])) { s += peso * v[k]; p += peso; } return p > PESI.gara ? arrotonda(s / p, 1) : null; }
const voti = (c, anno) => D.una(c, `voti|${anno}`, () => (anno < PRIMO_ANNO || !c.perAnno.has(anno) ? [] : D.corse(c.perAnno.get(anno)).flatMap((g) => {
  const via = g.gara.filter(D.partito), n = via.length, sprint = new Map((g.sprint ?? []).map((r) => [r.p, r])), nS = [...sprint.values()].filter(D.partito).length, quali = new Map((g.qualifica ?? []).map((r) => [r.p, r.pos]));
  return via.map((r) => { const q = quali.get(r.p) ?? r.griglia ?? null, s = sprint.get(r.p), v = { gara: r.pos ? indicePosizione(r.pos, n) : null, qualifica: q ? indicePosizione(q, Math.max(n, q)) : null, sprint: s?.pos ? indicePosizione(s.pos, nS) : null }; return { p: r.p, round: g.round, g, r, posizioneQualifica: q, sprintPos: s?.pos ?? null, ...v, overall: complessivo(v) }; });
})));
function pagelle(c, slug, anno, lingua) {
  D.richiediPilota(c, slug); if (anno < PRIMO_ANNO) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE'); D.stagione(c, anno);
  const righe = voti(c, anno).filter((r) => r.p === slug), votate = righe.filter((r) => r.overall !== null).toSorted((x, y) => y.overall - x.overall), sintesi = (r) => (r ? { round: r.round, circuitoId: r.g.circuito, overall: r.overall } : null);
  return { pilota: c.pilota(slug), anno, media: votate.length ? arrotonda(media(votate.map((r) => r.overall)), 1) : null, gare: righe.map((r) => ({ ...D.vistaGp(c, anno, r.g, lingua), squadra: c.squadra(r.r.team), costruttore: c.casa(r.r.casa), griglia: r.r.griglia ?? null, qualifica: r.posizioneQualifica, sprint: r.sprintPos, arrivo: r.r.pos ? String(r.r.pos) : r.r.esito ?? 'DNF', voti: { overall: r.overall, gara: r.gara, qualifica: r.qualifica, sprint: r.sprint } })), migliore: sintesi(votate[0]), peggiore: sintesi(votate.at(-1)), scala: { min: 0, max: 100, pesi: PESI } };
}
module.exports = { PESI, voti, pagelle };
