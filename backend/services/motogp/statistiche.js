// Statistiche di stagione: ritiri, rimonte, valore a parità di moto e sorprese.
const D = require('./dati'), { ErroreApp } = require('../app/errore'), { arrotonda, media, scostamenti } = require('../app/calcoli'), { nomeGp } = require('../../i18n/motogp');
const { righe } = require('./piloti');
const partenze = (c, anno) => { const v = D.corse(D.stagione(c, anno)).flatMap((g) => g.gara.filter(D.partito).map((r) => ({ g, r }))); if (!v.length) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE'); return v; };
function affidabilita(c, anno) {
  const v = partenze(c, anno).map((x) => ({ g: x.g, r: { ...x.r, squadra: c.squadraUfficiale(x.r.team, anno)?.nome } })), gruppo = (k, nome, f) => [...Map.groupBy(v.filter((x) => x.r[k]), (x) => x.r[k])].map(([id, x]) => { const no = x.filter((y) => !y.r.pos && y.r.esito !== 'DSQ'), n = (k) => no.filter((y) => D.causa(y.r) === k).length, noti = n('caduta') + n('guasto'); return { [nome]: f(id), partenze: x.length, ritiri: no.length, cadute: noti ? n('caduta') : null, guasti: noti ? n('guasto') : null, causaNota: noti, squalifiche: x.filter((y) => y.r.esito === 'DSQ').length, arrivoPercentuale: arrotonda((100 * x.filter((y) => y.r.pos).length) / x.length, 1) }; }).sort((a, b) => b.arrivoPercentuale - a.arrivoPercentuale || b.partenze - a.partenze);
  return { anno, costruttori: gruppo('casa', 'costruttore', c.casa), squadre: gruppo('squadra', 'squadra', c.squadra), piloti: gruppo('p', 'pilota', c.pilota) };
}
function rimonte(c, anno) {
  const v = partenze(c, anno).filter(({ r }) => r.pos && r.griglia); if (!v.length) throw new ErroreApp(404, 'GRIGLIE_NON_DISPONIBILI'); const gare = D.corse(D.stagione(c, anno)).length;
  return { anno, classifica: [...Map.groupBy(v, (x) => x.r.p)].map(([p, x]) => { const d = x.map(({ r }) => r.griglia - r.pos), top = x.reduce((m, y) => (y.r.griglia - y.r.pos > m.r.griglia - m.r.pos ? y : m)); return { pilota: c.pilota(p), gare: x.length, totale: d.reduce((s, y) => s + y, 0), media: arrotonda(media(d), 2), migliore: { round: top.g.round, circuitoId: top.g.circuito, da: top.r.griglia, a: top.r.pos } }; }).filter((r) => r.gare >= 3 || gare < 5).sort((x, y) => y.media - x.media).map((r, i) => ({ posizione: i + 1, ...r })) };
}
function paritaDiMoto(c, periodo) {
  const { classifica } = require('../app/paritaAuto'), storica = periodo === 'storica', dal = storica ? 1949 : c.ultima - 14, v = D.una(c, `parita|${periodo}`, () => classifica(righe(c, dal), storica ? { minimo: 80 } : { solo: new Set(c.viva.iscritti.map((x) => x.p)) }).slice(0, 100)), q = require('../../data/motogp/calibrazione.json').verifiche.parita;
  return { periodo, anni: [dal, c.stagioni.at(-1).anno], metodo: `Pilota e moto separati confrontando chi guida lo stesso costruttore nella stessa stagione. 50 è il pilota medio del periodo. Negli anni successivi ha indicato il migliore in ${q.giusti} confronti su ${q.casi}.`, classifica: v.map(({ pilota, ...r }) => ({ ...r, pilota: c.pilota(pilota) })) };
}
// Previsioni del giovedì delle gare passate, più quelle salvate nella stagione in corso.
const CAMPI = (f, x) => Object.fromEntries(f.map((k, i) => [k, x[i]])); let file = null;
function attese(c) {
  return D.una(c, 'attese', () => { file ??= JSON.parse(require('node:zlib').gunzipSync(require('node:fs').readFileSync(require('node:path').join(__dirname, '../../data/motogp/attese.json.gz')))); const vecchie = file.gare.map((g) => ({ anno: g.anno, round: g.round, circuito: g.c, piloti: g.p.map((x) => CAMPI(file.campi, x)) }));
    const nuove = (c.viva.storico ?? []).flatMap((s) => { const g = c.viva.gare.find((x) => x.round === s.round); if (!g) return []; const r = new Map(g.gara.filter(D.partito).map((x) => [x.p, x])); let ultimo = r.size; return [{ anno: c.viva.anno, round: s.round, circuito: g.circuito, piloti: s.giovedi.filter((p) => r.has(p)).map((p, i) => ({ pilota: p, casa: r.get(p).casa, attesoGiovedi: i + 1, arrivo: r.get(p).pos ?? ++ultimo, regolare: r.get(p).pos ? 1 : 0 })) }]; });
    const gare = [...vecchie, ...nuove], per = Map.groupBy(vecchie.flatMap((g) => scostamenti(g)), (r) => r.attesa), tipico = new Map([...per.keys()].map((n) => [n, media([n - 1, n, n + 1].flatMap((k) => per.get(k) ?? []).map((r) => r.scarto))]));
    // Chi è atteso davanti può quasi solo perdere posti: lo scarto si confronta con quello tipico della stessa attesa.
    return gare.map((g) => ({ ...g, scarti: scostamenti(g).map((r) => ({ ...r, corretto: r.scarto - (tipico.get(r.attesa) ?? 0) })) })); });
}
function sorprese(c, { anno = null, round = null }, lingua) {
  const scelto = anno ?? c.stagioni.at(-1).anno, gare = attese(c).filter((g) => g.anno === scelto && (!round || g.round === round)); if (!gare.length) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE');
  const s = D.stagione(c, scelto), nome = (n) => { const g = s.gare.find((x) => x.round === n); return g ? nomeGp(g.nome, lingua) : null; }, casa = new Map(gare.flatMap((g) => g.piloti.map((p) => [p.pilota, p.casa]))), v = gare.flatMap((g) => g.scarti.map((r) => ({ ...r, round: g.round, circuito: g.circuito })));
  const per = [...Map.groupBy(v, (r) => r.pilota)].filter(([, x]) => round || x.length >= Math.min(5, gare.length)).map(([p, x]) => ({ pilota: c.pilota(p), costruttore: c.casa(casa.get(p)), gare: x.length, scartoMedio: arrotonda(media(x.map((r) => r.corretto)), 2), ...(round ? { atteso: x[0].attesa, arrivo: x[0].arrivo } : {}) })).sort((x, y) => y.scartoMedio - x.scartoMedio), singola = (r) => (r ? { pilota: c.pilota(r.pilota), round: r.round, circuitoId: r.circuito, gp: nome(r.round), atteso: r.attesa, arrivo: r.arrivo, scarto: r.scarto } : null), o = v.toSorted((x, y) => y.corretto - x.corretto);
  return { anno: scelto, round, gare: gare.length, sorprese: per.filter((r) => r.scartoMedio > 0).slice(0, 5), delusioni: per.filter((r) => r.scartoMedio < 0).reverse().slice(0, 5), migliorGara: singola(o[0]), peggiorGara: singola(o.at(-1)), metodo: 'Posizioni guadagnate rispetto alla previsione del giovedì, confrontate con quelle tipiche di chi aveva la stessa attesa. Conta solo chi arriva al traguardo.' };
}
module.exports = { affidabilita, rimonte, paritaDiMoto, attese, sorprese };
