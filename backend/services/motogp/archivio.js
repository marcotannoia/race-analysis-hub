// Stagioni, classifiche e gare dal 1949.
const D = require('./dati'), { ErroreApp } = require('../app/errore'), { frase, nomeGp, regola } = require('../../i18n/motogp');
const { voti } = require('./pagelle');
const stagioni = (c) => ({ stagioni: c.stagioni.map((s) => { const primo = s.piloti.find((x) => x.pos === 1), conclusa = s.anno <= c.ultima, casa = s.costruttori?.find((x) => x.pos === 1); return { anno: s.anno, gare: D.corse(s).length, conclusa, campione: conclusa && primo ? { pilota: c.pilota(primo.p), costruttore: c.casa(primo.casa), punti: primo.punti } : null, costruttoreCampione: conclusa && casa ? { slug: casa.id ?? null, nome: casa.nome } : null }; }).reverse() });
// "verificato" è falso quando la somma delle gare non dà il totale pubblicato: accade in poche stagioni prima del 1989.
function classifica(c, tipo, anno) {
  if (anno === c.viva.anno && !c.viva.gare.length) return { anno, tipo, gareDisputate: 0, classifica: tipo === 'piloti' ? c.viva.iscritti.map((x) => ({ posizione: null, pilota: c.pilota(x.p), costruttore: c.casa(x.casa), squadra: c.squadra(x.team), punti: 0, puntiLordi: null, vittorie: 0, podi: 0, verificato: true })) : [] };
  const s = D.stagione(c, anno), gare = D.corse(s), primo = Math.max(...s.piloti.map((x) => x.punti ?? 0)), conta = (test) => { const m = new Map(); for (const g of gare) for (const r of g.gara) if (test(r)) m.set(r.p, (m.get(r.p) ?? 0) + 1); return m; }, vinte = conta((r) => r.pos === 1), podi = conta((r) => r.pos <= 3);
  const righe = tipo === 'piloti' ? s.piloti.map((x) => ({ posizione: x.pos ?? null, pilota: c.pilota(x.p), costruttore: c.casa(x.casa), squadra: c.squadra(x.team), punti: x.punti ?? 0, puntiLordi: x.lordi ?? null, distacco: primo - (x.punti ?? 0), vittorie: vinte.get(x.p) ?? 0, podi: podi.get(x.p) ?? 0, verificato: x.ricalcolati === undefined }))
    : (s[tipo] ?? []).map((x) => ({ posizione: x.pos ?? null, [tipo === 'squadre' ? 'squadra' : 'costruttore']: { slug: x.id ?? null, nome: x.nome }, punti: x.punti ?? null }));
  if (!righe.length) throw new ErroreApp(404, 'CLASSIFICA_NON_DISPONIBILE'); return { anno, tipo, gareDisputate: gare.length, risultatiUtili: s.regole?.utili ?? null, classifica: righe };
}
const podio = (c, g) => g.gara.filter((r) => r.pos && r.pos <= 3).map((r) => ({ posizione: r.pos, pilota: c.pilota(r.p), costruttore: c.casa(r.casa) }));
function elenco(c, anno, lingua) {
  if (anno === c.viva.anno && !c.viva.gare.length) return { anno, gare: [] };
  return { anno, gare: D.stagione(c, anno).gare.map((g) => ({ ...D.vistaGp(c, anno, g, lingua), nomeUfficiale: g.ufficiale ?? null, annullata: Boolean(g.annullata), bagnata: g.bagnata ? true : null, sprint: Boolean(g.sprint?.length), podio: g.gara ? podio(c, g) : [] })) };
}
const SESSIONI = { fp1: 'libere1', pr: 'pratica', fp2: 'libere2', fp3: 'libere3', sq: 'qualificaSprint', warmup: 'warmUp' };
function gara(c, anno, round, lingua) {
  const g = D.stagione(c, anno).gare.find((x) => x.round === round); if (!g) throw new ErroreApp(404, 'GARA_NON_TROVATA');
  const v = new Map(voti(c, anno).filter((r) => r.round === round).map((r) => [r.p, r])), n = (g.gara ?? []).length;
  // "controllo": confermato da più letture, una sola fonte disponibile oppure fonti discordi (vale la maggioranza o la tabella mondiale).
  const riga = (r) => ({ posizione: r.pos ?? null, esito: r.pos ? 'arrivato' : r.esito ?? 'DNF', pilota: c.pilota(r.p), numero: r.num ?? null, costruttore: c.casa(r.casa), moto: r.moto ?? null, squadra: c.squadra(r.team), giri: r.giri ?? null, tempo: r.pos && /^[+\d]/.test(r.tempo ?? '') ? r.tempo : null, ritiro: D.causa(r), punti: r.punti ?? 0, controllo: r.stato ?? 'confermato' }), persona = (x) => (x?.pilota ? { pilota: c.pilota(x.pilota), tempoMs: x.tempo ?? null, giro: x.giro ?? null } : null);
  const sessione = (k) => (g.prove?.[k] ?? []).map(([p, ms], i, v) => ({ posizione: i + 1, pilota: c.pilota(p), tempoMs: ms, distaccoMs: ms - v[0][1] }));
  return { ...D.vistaGp(c, anno, g, lingua), nomeUfficiale: g.ufficiale ?? null, annullata: Boolean(g.annullata), lunghezzaKm: g.km ?? null, giri: g.giri ?? null, partecipanti: n, pole: persona(g.pole), giroVeloce: persona(g.veloce), giroVeloceSprint: persona(g.veloceSprint),
    condizioni: { bagnata: g.bagnata ? true : null, origine: g.bagnata ?? null, meteoStimato: g.meteo ? { temperaturaAria: g.meteo.aria, umidita: g.meteo.umidita, ventoKmh: g.meteo.vento, pioggiaMm: g.meteo.pioggia } : null },
    gara: (g.gara ?? []).map((r) => ({ ...riga(r), griglia: r.griglia ?? null, partenzaDaiBox: Boolean(r.pitlane), posizioniGuadagnate: r.pos && r.griglia ? r.griglia - r.pos : null, voto: v.get(r.p)?.overall ?? null })), sprint: (g.sprint ?? []).map(riga),
    qualifica: (g.qualifica ?? []).map((r) => ({ posizione: r.pos ?? null, pilota: c.pilota(r.p), q1Ms: r.q1 ?? null, q2Ms: r.q2 ?? null, griglia: r.griglia ?? null })), prove: Object.fromEntries(Object.entries(SESSIONI).map(([k, nome]) => [nome, sessione(k)])), proveConfermate: Object.keys(g.prove ?? {}).filter((k) => g.proveConfermate?.includes(k)).map((k) => SESSIONI[k]), fonti: (g.fonti ?? []).map(([titolo, revisione]) => ({ titolo, revisione })) };
}
function accaddeOggi(c, giorno, lingua) {
  const eventi = [], vincitori = new Set();
  for (const s of c.stagioni) for (const g of D.corse(s)) for (const r of g.gara) if (r.pos === 1) { vincitori.add(r.p); if (g.data?.slice(5) === giorno) { const pilota = c.pilota(r.p); eventi.push({ tipo: 'vittoria', anno: s.anno, pilota, costruttore: c.casa(r.casa), circuitoId: g.circuito, testo: frase('vittoria', lingua, { anno: s.anno, pilota: pilota.nome, gp: nomeGp(g.nome, lingua) }) }); } }
  for (const id of vincitori) { const p = c.piloti.get(id); if (p?.nascita?.slice(5) === giorno) { const anno = Number(p.nascita.slice(0, 4)); eventi.push({ tipo: 'nascita', anno, pilota: c.pilota(id), testo: frase('nascita', lingua, { anno, pilota: p.nome }) }); } }
  return { giorno, eventi: eventi.sort((x, y) => y.anno - x.anno) };
}
function regolamento(c, anno, lingua) {
  const r = anno === c.viva.anno ? c.viva.regole : D.stagione(c, anno).regole, n = (v) => v?.length || 0, voci = [['cilindrata', r.cilindrata && { cc: r.cilindrata }], ['puntiGara', { n: n(r.punti) }], ['puntiSprint', n(r.punti_sprint) && { n: n(r.punti_sprint) }], ...(anno === 2027 ? ['formato', 'carburante', 'dispositivi', 'aerodinamica', 'gomme'].map((k) => [k, {}]) : [])];
  return { anno, classe: r.classe, cilindrataCc: r.cilindrata ?? null, puntiGara: r.punti, puntiSprint: n(r.punti_sprint) ? r.punti_sprint : null, puntoGiroVeloce: r.giro_veloce || 0, risultatiUtili: r.utili ?? null, voci: voci.filter(([, v]) => v).map(([codice, v]) => ({ codice, testo: regola(codice, lingua, v) })) };
}
module.exports = { stagioni, classifica, elenco, gara, accaddeOggi, regolamento };
