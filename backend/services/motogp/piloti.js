// Schede dei piloti: carriera, record, traguardi vicini e piste dove rendono di più.
const D = require('./dati'), { ErroreApp } = require('../app/errore'), { arrotonda, media } = require('../app/calcoli'), { nomeGp } = require('../../i18n/motogp'), affinita = require('../app/affinita'), cal = require('./calendario');
const TIPI = ['vittorie', 'podi', 'pole', 'partenze'], VOCI = [...TIPI, 'giriVeloci', 'vittorieSprint'];
const totali = (c) => D.una(c, 'totali', () => {
  const m = new Map(), di = (p) => { if (!m.has(p)) m.set(p, { partenze: 0, vittorie: 0, podi: 0, pole: 0, giriVeloci: 0, vittorieSprint: 0, podiSprint: 0, punti: 0, titoli: 0, esordio: null, ultima: null }); return m.get(p); };
  for (const s of c.stagioni) { for (const g of D.corse(s)) {
    for (const r of g.gara) { if (!D.partito(r)) continue; const t = di(r.p); t.partenze++; t.punti += r.punti ?? 0; if (r.pos === 1) t.vittorie++; if (r.pos <= 3) t.podi++; t.esordio ??= s.anno; t.ultima = s.anno; }
    if (g.veloce?.pilota) di(g.veloce.pilota).giriVeloci++; }
  // Quando la gara è annullata, pole e sprint già disputata restano nelle statistiche ufficiali (Sepang 2011, Silverstone 2018, Phillip Island 2026).
  for (const g of s.gare) { if (g.pole?.pilota) di(g.pole.pilota).pole++; for (const r of g.sprint ?? []) { const t = di(r.p); t.punti += r.punti ?? 0; if (r.pos === 1) t.vittorieSprint++; if (r.pos <= 3) t.podiSprint++; } }
  if (s.anno <= c.ultima) { const x = s.piloti.find((r) => r.pos === 1); if (x) di(x.p).titoli++; } }
  for (const t of m.values()) t.punti = arrotonda(t.punti, 2); return m;
});
const PASSI = { vittorie: [5, 10, 20, 30, 50, 75, 100, 125], podi: [10, 25, 50, 75, 100, 150, 200], pole: [5, 10, 25, 50, 75, 100], partenze: [50, 100, 150, 200, 250, 300, 350], punti: [100, 250, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 5000, 6000] }, VICINO = { vittorie: 3, podi: 5, pole: 3, partenze: 22, punti: 250 };
function traguardiDi(mio) {
  const prime = [['podi', mio.punti >= 60], ['pole', mio.podi >= 3], ['vittorie', mio.podi >= 3]].filter(([k, vicino]) => !mio[k] && vicino).map(([tipo]) => ({ tipo, traguardo: 1, attuale: 0, mancano: 1 }));
  return [...prime, ...Object.entries(PASSI).map(([tipo, passi]) => ({ tipo, traguardo: passi.find((x) => x > mio[tipo]), attuale: mio[tipo] })).filter((t) => t.traguardo - t.attuale <= VICINO[t.tipo] && (t.attuale || t.tipo === 'partenze')).map((t) => ({ ...t, mancano: arrotonda(t.traguardo - t.attuale, 1) }))];
}
const serie = (v, test) => { let ora = 0, top = 0; for (const x of v) { ora = test(x) ? ora + 1 : 0; top = Math.max(top, ora); } return top; };
function carriera(c, slug, lingua) {
  D.richiediPilota(c, slug); const t = totali(c), mio = t.get(slug), p = c.piloti.get(slug), pilota = { ...c.pilota(slug), nascita: p.nascita ?? null, morte: p.morte ?? null, squadra: c.squadra(c.griglia.get(slug)?.team), costruttore: c.casa(c.griglia.get(slug)?.casa) };
  if (!mio) return { pilota, totali: null, titoli: 0, primaVittoria: null, record: null, stagioni: [], squadre: [], costruttori: [], traguardi: [], primati: [] };
  const mie = (D.partecipazioni(c).get(slug) ?? []).filter((x) => D.partito(x.r)), prima = mie.find((x) => x.r.pos === 1), arrivi = mie.filter((x) => x.r.pos).map((x) => x.r.pos), { titoli, ...valori } = mio;
  // Anni divisi in periodi: chi torna nella stessa squadra dopo una pausa resta su una riga sola, con il numero di gare.
  const gruppi = (k, f) => [...Map.groupBy(mie.filter((x) => x.r[k]), (x) => x.r[k])].map(([id, v]) => ({ ...f(id), gare: v.length, vittorie: v.filter((x) => x.r.pos === 1).length, dal: v[0].anno, al: v.at(-1).anno }));
  return { pilota, totali: valori, titoli, primaVittoria: prima ? { anno: prima.anno, circuitoId: prima.g.circuito, gp: nomeGp(prima.g.nome, lingua) } : null, record: { podiConsecutivi: serie(mie, (x) => x.r.pos <= 3), vittorieConsecutive: serie(mie, (x) => x.r.pos === 1), gareAPuntiConsecutive: serie(mie, (x) => x.r.punti > 0), migliorArrivo: arrivi.length ? Math.min(...arrivi) : null },
    stagioni: c.stagioni.flatMap((s) => { const x = s.piloti.find((r) => r.p === slug); return x ? [{ anno: s.anno, posizione: x.pos ?? null, punti: x.punti ?? 0, costruttore: c.casa(x.casa), squadra: c.squadra(x.team) }] : []; }), squadre: gruppi('team', c.squadra), costruttori: gruppi('casa', c.casa), traguardi: c.griglia.has(slug) ? traguardiDi(mio) : [],
    primati: TIPI.map((k) => { const davanti = [...t].filter(([, x]) => x[k] > mio[k]).sort((a, b) => a[1][k] - b[1][k]), sopra = davanti[0]; return { tipo: k, posizioneDiSempre: 1 + davanti.length, valore: mio[k], prossimo: sopra ? { pilota: c.pilota(sopra[0]), valore: sopra[1][k], mancano: sopra[1][k] - mio[k] } : null }; }) };
}
const traguardi = (c) => ({ traguardi: c.viva.iscritti.flatMap((x) => { const t = totali(c).get(x.p); return t ? traguardiDi(t).map((y) => ({ pilota: c.pilota(x.p), ...y })) : []; }).sort((x, y) => x.mancano / VICINO[x.tipo] - y.mancano / VICINO[y.tipo]) });
// La griglia di oggi oppure tutti quelli che hanno corso, con ricerca per nome.
const semplice = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function elenco(c, { gruppo = 'attuali', cerca = null, limite = 50, salta = 0 } = {}) {
  const t = totali(c), base = gruppo === 'attuali' ? c.viva.iscritti.map((x) => x.p) : [...t].sort((a, b) => b[1].titoli - a[1].titoli || b[1].vittorie - a[1].vittorie || b[1].podi - a[1].podi || b[1].partenze - a[1].partenze || a[0].localeCompare(b[0])).map(([p]) => p), scelti = cerca ? base.filter((p) => semplice(c.pilota(p).nome).includes(semplice(cerca))) : base;
  return { gruppo, totale: scelti.length, piloti: scelti.slice(salta, salta + limite).map((p) => { const { titoli = 0, ...x } = t.get(p) ?? {}, g = c.griglia.get(p); return { pilota: c.pilota(p), squadra: c.squadra(g?.team), costruttore: c.casa(g?.casa), titoli, totali: t.has(p) ? x : null }; }) };
}
function record(c, tipo, limite = 20) { return { tipo, classifica: [...totali(c)].filter(([, x]) => x[tipo] > 0).sort((a, b) => b[1][tipo] - a[1][tipo] || a[1].partenze - b[1].partenze || a[0].localeCompare(b[0])).slice(0, limite).map(([p, x], i, v) => ({ posizione: 1 + v.findIndex((y) => y[1][tipo] === x[tipo]), pilota: c.pilota(p), valore: x[tipo], partenze: x.partenze })) }; }
// Righe nel formato condiviso con i calcoli della Formula 1 (affinità con le piste, parità di moto).
function righe(c, dal, al = Infinity) { return c.stagioni.filter((s) => s.anno >= dal && s.anno <= al).flatMap((s) => D.corse(s).flatMap((g) => { const base = (r) => ({ raceId: s.anno * 100 + g.round, anno: s.anno, circuitId: g.circuito, pilota: r.p, scuderia: r.casa ?? 'altra' }), via = g.gara.filter(D.partito), casa = new Map(via.map((r) => [r.p, r.casa]));
  const quali = (g.qualifica?.filter((r) => r.pos).length >= 8 ? g.qualifica.filter((r) => r.pos && casa.has(r.p)).map((r) => [r, r.pos]) : via.filter((r) => r.griglia).map((r) => [r, r.griglia])).sort((a, b) => a[1] - b[1]);
  return [...via.map((r) => ({ ...base(r), tipo: 'RACE_RESULT', posizione: r.pos ?? null, testo: r.pos ? String(r.pos) : r.esito ?? 'DNF', ritiro: r.pos ? null : r.esito ?? 'DNF' })), ...quali.map(([r], i) => ({ ...base({ p: r.p, casa: casa.get(r.p) }), tipo: 'QUALIFYING_RESULT', posizione: i + 1, testo: String(i + 1), ritiro: null }))]; })); }
const tendenze = (c) => D.una(c, 'tendenze', () => Map.groupBy(affinita.scarti(righe(c, c.viva.anno - 6), (r) => Boolean(r.posizione)), (r) => r.pilota));
function piste(c, slug, lingua) {
  D.richiediPilota(c, slug); const mie = tendenze(c).get(slug) ?? [], corse = (D.partecipazioni(c).get(slug) ?? []).filter((x) => x.r.pos), { simili } = require('./circuiti');
  const tutte = c.viva.calendario.map((g) => { const v = affinita.valore(mie, g.circuito), qui = corse.filter((x) => x.g.circuito === g.circuito); return { circuitoId: g.circuito, gp: nomeGp(g.nome, lingua), round: g.round, tendenza: v.valore, sessioniOsservate: v.sessioni, gareConcluse: qui.length, vittorie: qui.filter((x) => x.r.pos === 1).length, migliorArrivo: qui.length ? Math.min(...qui.map((x) => x.r.pos)) : null }; }).sort((x, y) => (x.tendenza === null) - (y.tendenza === null) || y.tendenza - x.tendenza);
  const forti = tutte.filter((r) => r.tendenza > 0).slice(0, 5); return { pilota: c.pilota(slug), anno: c.viva.anno, migliori: forti, peggiori: tutte.filter((r) => r.tendenza !== null && r.tendenza < 0).slice(-5).reverse(), tutte, accuratezzaPercentuale: require('../../data/motogp/calibrazione.json').verifiche.tendenzaPercentuale, metodo: 'La tendenza confronta ogni gara e qualifica con la media del pilota nella stessa stagione e con la stessa moto: zero è neutro. È un indizio debole, non una previsione.', guardaAnche: forti.map((r) => ({ circuitoId: r.circuitoId, gp: r.gp, simili: simili(c, r.circuitoId, 3, lingua) })).filter((x) => x.simili.length) };
}
module.exports = { TIPI: VOCI, totali, traguardiDi, carriera, traguardi, elenco, record, righe, tendenze, piste, semplice };
