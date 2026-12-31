// Previsioni MotoGP: lo stesso motore "chi arriva davanti a chi" della Formula 1, con coefficienti stimati soltanto sulle gare di moto.
// Al posto della scuderia c'è la moto: è il costruttore a spiegare meglio il passo di chi la guida. Prove e limiti: docs/motogp/METODO.md
const motore = require('../motoreWeekend');
const VERSIONE = 'motogp-weekend-v1';
const PRIMO_ANNO = 2004; // le gare precedenti non descrivono più le moto di oggi
const FUORI = new Set(['DNS', 'DNQ', 'DNP', 'WD', 'EX', 'C']); // iscritti che non hanno preso il via

// "40:44.990" è il tempo del vincitore, "+2.200" un distacco, "+1 lap" un doppiaggio.
function tempo(testo) {
  const t = String(testo ?? '').trim(), giri = /^\+\s*(\d+)\s*(?:laps?|gir[oi])/i.exec(t); if (giri) return { giri: Number(giri[1]) };
  const m = /^\+?\s*(?:(\d+)[:h.]\s?)?(?:(\d+)[:'.]\s?)?(\d{1,2})[.,"](\d{1,3})$/.exec(t); if (!m) return {};
  const [ore, minuti] = m[2] === undefined ? [0, m[1] ?? 0] : [m[1] ?? 0, m[2]];
  return { ms: ((Number(ore) * 60 + Number(minuti)) * 60 + Number(m[3])) * 1000 + Number(m[4].padEnd(3, '0')) };
}
const partito = (r) => Boolean(r.pos) || !FUORI.has(r.esito);

// Le righe dell'archivio nel formato del motore. "vettura" decide chi condivide i risultati della moto.
function righeGara(anno, g, { vettura = (r) => r.casa ?? 'altra' } = {}) {
  const id = anno * 100 + g.round, out = [], gara = g.gara.filter(partito), ultimo = gara.length;
  gara.forEach((r, i) => { const t = tempo(r.tempo); out.push({ id, type: 'RACE_RESULT', d: r.p, t: `moto:${vettura(r)}`, p: r.pos ?? null, o: r.pos ?? ultimo + i, x: r.pos ? String(r.pos) : r.esito ?? 'DNF', m: r.pos ? null : r.esito ?? 'DNF', l: r.giri, g: r.griglia ?? null, rt: r.pos === 1 ? t.ms : null, rg: r.pos > 1 ? t.ms : null, rgl: t.giri ?? null }); });
  out.push(...righeSabato(id, g, new Set(gara.map((r) => r.p)))); return out;
}
function righeSabato(id, g, presenti = null) {
  const out = [], in_gara = (r) => !presenti || presenti.has(r.p), quali = (g.qualifica ?? []).filter((r) => r.pos && in_gara(r));
  const righe = quali.length >= 8 ? quali : (g.gara ?? []).filter((r) => r.griglia && in_gara(r)).map((r) => ({ p: r.p, pos: r.griglia }));
  righe.toSorted((a, b) => a.pos - b.pos).forEach((r, i) => out.push({ id, type: 'QUALIFYING_RESULT', d: r.p, p: r.pos, o: i + 1, q1: r.q1, q2: r.q2 }));
  (g.sprint ?? []).filter((r) => r.pos && in_gara(r)).forEach((r) => out.push({ id, type: 'SPRINT_RACE_RESULT', d: r.p, p: r.pos, o: r.pos }));
  return out;
}
// Tutte le gare corse dal 2004, più quella da prevedere con i suoi iscritti.
function prepara(stagioni, prossima = null, opzioni = {}) {
  const gare = [], d = [];
  for (const s of stagioni) if (s.anno >= PRIMO_ANNO) for (const g of s.gare) { if (g.annullata || !g.gara?.length) continue; gare.push({ id: s.anno * 100 + g.round, year: s.anno, round: g.round, c: g.circuito }); d.push(...righeGara(s.anno, g, opzioni)); }
  if (prossima) { const id = prossima.anno * 100 + prossima.round; gare.push({ id, year: prossima.anno, round: prossima.round, c: prossima.circuito, iscritti: prossima.iscritti.map((x) => ({ d: x.p, t: `moto:${x.casa}` })) }); d.push(...righeSabato(id, prossima)); }
  return { gare, d };
}
// Delle moto mancano i tempi delle libere: contano il giovedì e il sabato, quando ci sono qualifica e sprint.
const FASI_MOTO = Object.freeze(['giovedi', 'sabato']);
// Previsione di una gara non ancora corsa. "prossima" può portare qualifica e sprint già disputate.
function prevedi(stagioni, prossima) {
  // La somiglianza tra piste non migliora le previsioni sulle moto (244 gare, 2014-2026): il motore non la usa.
  const esempi = motore.costruisci(prepara(stagioni, prossima), { somiglianza: () => null }), e = esempi.at(-1), fase = prossima.qualifica?.length >= 8 ? 'sabato' : 'giovedi', casa = new Map(prossima.iscritti.map((x) => [x.p, x.casa]));
  if (e?.gara.year !== prossima.anno || e.gara.round !== prossima.round) throw new Error('Nessun iscritto per questo Gran Premio');
  return { modello: VERSIONE, anno: prossima.anno, round: prossima.round, circuito: prossima.circuito, fase, classifica: motore.componi(e, fase, motore.stima(esempi, fase, e.indice)).map((r) => ({ p: r.pilota, casa: casa.get(r.pilota) ?? null, posizione: r.posizione, punteggio: Number(r.punteggio.toFixed(4)) })) };
}
module.exports = { ...motore, FASI_MOTO, prevedi, VERSIONE, PRIMO_ANNO, FUORI, partito, tempo, prepara };
