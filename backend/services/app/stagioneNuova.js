// Home, schede e confronti della stagione in calendario: iscritti, squadre e prossimo GP di quest'anno.
// Punti e risultati si contano solo dalle gare già corse: prima della prima gara sono tutti a zero.
const cal = require('./calendario'), dati = require('./dati'), iscritti = require('./iscritti'), previsioni = require('./previsioni'), circuiti = require('./circuiti');
const { arrotonda, media } = require('./calcoli');
const { ErroreApp } = require('./errore');
const { nomeGp } = require('../../i18n/app');
const { presentaPilota, presentaScuderia, presentaScuderiaBreve } = require('../../presenters/apiV1');
const { indicatoriPilota, indicatoriScuderia, aggiornaStatistichePostgresSeNecessario } = require('../statisticheContesto');
const EDIZIONI = 4; // edizioni passate mostrate nella scheda

const assente = (e) => { if (e instanceof ErroreApp && e.stato === 404) return null; throw e; };
// Posizioni dai punti; a parità contano vittorie e piazzamenti migliori. Senza gare corse nessuno ha una posizione.
function classifica(righe, chiave, elenco) {
  const voci = elenco.map((id) => {
    const mie = righe.filter((r) => r[chiave] === id), gare = mie.filter((r) => r.tipo === 'RACE_RESULT');
    return { id, punti: arrotonda(mie.reduce((t, r) => t + (r.punti ?? 0), 0), 1), vittorie: gare.filter((r) => r.posizione === 1).length, piazzamenti: gare.map((r) => r.posizione ?? 99).sort((a, b) => a - b) };
  });
  const confronta = (a, b) => { if (a.punti !== b.punti) return b.punti - a.punti; for (let i = 0; i < Math.max(a.piazzamenti.length, b.piazzamenti.length); i++) { const d = (a.piazzamenti[i] ?? 99) - (b.piazzamenti[i] ?? 99); if (d) return d; } return 0; };
  const corsa = righe.length > 0;
  return new Map(voci.sort(confronta).map(({ id, punti, vittorie }, i) => [id, { posizione: corsa ? i + 1 : null, punti, vittorie }]));
}
const testoGara = (r) => (dati.arrivato(r) ? `P${r.posizione}` : ['DNS', 'DSQ', 'NC'].includes(r.testo) ? r.testo : 'DNF');
const testoQualifica = (r) => (r.posizione ? `Q${r.posizione}` : 'NC');

// Tutto quello che serve alle pagine di una stagione, letto una volta sola.
async function base(lingua) {
  const { Pilota, Scuderia } = require('../../repositories/modelli'), anno = cal.stagione();
  const [piloti, scuderie, punti, pros, a, piste] = await Promise.all([Pilota.find().lean(), Scuderia.find().lean(), dati.puntiAnno(anno), dati.prospetto(anno), dati.anagrafica(), circuiti.piste()]);
  const attuali = iscritti.attuali(), squadre = new Map(scuderie.map((s) => [s.slug, s])), schede = new Map(piloti.map((p) => [p.slug, p])), idSquadra = (slug) => iscritti.idScuderiaDaSlug[slug];
  const perPilota = classifica(punti, 'pilota', attuali.map((x) => x.id)), perSquadra = classifica(punti, 'scuderia', [...squadre.keys()].map(idSquadra));
  const vistaPilota = (x) => { const c = schede.get(x.slug), n = a.pilota(x.id), scuderia = squadre.get(x.scuderia); return presentaPilota({ ...(c ?? { slug: x.slug, nome: n.nome, codice: n.codice, numero: n.numeroVettura, nazionalitaIso2: n.nazionalitaIso2, nazionalitaIso3: n.nazionalitaIso3 }), scuderia, classifica2026: perPilota.get(x.id) }, lingua); };
  const vistaSquadra = (s) => presentaScuderia({ ...s, classifica2026: perSquadra.get(idSquadra(s.slug)) }, lingua);
  const ordine = (x, y) => (x.classifica.posizione ?? 99) - (y.classifica.posizione ?? 99) || x.nome.localeCompare(y.nome);
  const gp = cal.vista(cal.prossimoGp() ?? cal.ultimoGp(), lingua);
  return { anno, a, attuali, pros, squadre, gp, idSquadra, vistaPilota, vistaSquadra, ordine,
    gara: { slug: gp.circuitoId, nome: gp.nome, circuito: piste.get(gp.circuitoId)?.nomeCompleto ?? gp.circuitoId, paese: null, stagione: anno, ordineCalendario: gp.round, ordineAnalisi: null, stato: 'attuale' } };
}

async function home(lingua) {
  const b = await base(lingua), piloti = b.attuali.map(b.vistaPilota).sort(b.ordine), scuderie = [...b.squadre.values()].map(b.vistaSquadra).filter((s) => piloti.some((p) => p.scuderia.slug === s.slug)).sort(b.ordine);
  return { lingua, garaAttuale: b.gara, piloti, scuderie, circuitoTecnico: null, aggiornamentiLive: null, classificaPrevisionale: null,
    metadati: { stagione: b.anno, totalePiloti: piloti.length, totaleScuderie: scuderie.length, totaleGareAnalisi: 0, totaleGareCalendario: cal.valide().length } };
}

// Classifiche, prossimo GP, qualifica e previsione nei percorsi che prima conoscevano solo il Gran Premio in archivio.
async function classificaPiloti(lingua) {
  const b = await base(lingua), righe = b.attuali.map(b.vistaPilota).sort(b.ordine).map(({ scuderia: s, classifica: c, nazionalita, ...p }) => ({ posizione: c.posizione, pilota: p, scuderia: s, punti: c.punti, vittorie: c.vittorie }));
  return { stagione: b.anno, tipo: 'piloti', totale: righe.length, classifica: righe };
}
async function classificaScuderie(lingua) {
  const b = await base(lingua), righe = [...b.squadre.values()].filter((s) => b.attuali.some((x) => x.scuderia === s.slug)).map((s) => ({ vista: b.vistaSquadra(s), breve: presentaScuderiaBreve(s) })).sort((x, y) => b.ordine(x.vista, y.vista))
    .map(({ vista: { classifica: c }, breve }) => ({ posizione: c.posizione, scuderia: breve, punti: c.punti, vittorie: c.vittorie }));
  return { stagione: b.anno, tipo: 'scuderie', totale: righe.length, classifica: righe };
}
async function qualifica(lingua) {
  const { gara, gp } = await base(lingua), { stato, classifica: righe } = await require('./risultatiSessione').risultati(gp.round, 'qualifica', lingua);
  return { garaAttuale: gara, disponibile: stato === 'disponibile', stato, classifica: righe.map((r) => ({ posizione: r.posizione, esito: r.testo, tempi: { q1: r.q1, q2: r.q2, q3: r.q3 }, pilota: r.pilota, scuderia: r.scuderia })) };
}
async function previsione(lingua) {
  const w = await previsioni.weekend(lingua), { gara } = await base(lingua);
  return { gara, modello: w.modello, fase: w.fase, aggiornatoIl: w.aggiornataIl, classifica: w.classifica };
}

async function stagione(lingua) {
  const anno = cal.stagione(), [a, corse, piste] = await Promise.all([dati.anagrafica(), dati.gare(anno), circuiti.piste()]), fatti = new Set(corse.map((g) => g.round)), nome = (id) => piste.get(id)?.nomeCompleto ?? id;
  const passati = await Promise.all(corse.map(async (g) => {
    const [gara, qualifica] = await Promise.all([dati.sessione(g.raceId, 'RACE_RESULT'), dati.sessione(g.raceId, 'QUALIFYING_RESULT')]), chi = (r) => { const p = a.pilota(r.pilota); return { posizione: r.testo, pilota: p.nome, codice: p.codice }; };
    return { round: g.round, data: g.data, nome: nomeGp(g.circuitId, lingua), circuito: nome(g.circuitId), qualifiche: qualifica.map((r) => ({ ...chi(r), q1: r.q1, q2: r.q2, q3: r.q3 })), gara: gara.map((r) => ({ ...chi(r), tempo: r.tempo ?? r.distacco ?? r.ritiro, punti: r.punti ?? 0 })) };
  }));
  return { stagione: anno, passati, prossimi: cal.valide().filter((g) => !fatti.has(g.round)).map((g) => ({ round: g.round, data: g.sessioni.find((s) => s.tipo === 'gara').inizio.slice(0, 10), nome: nomeGp(g.circuitId, lingua), circuito: nome(g.circuitId) })),
    fonte: { nome: 'F1DB', url: 'https://github.com/f1db/f1db', licenza: 'CC BY 4.0', licenzaUrl: 'https://creativecommons.org/licenses/by/4.0/', versione: '', modifiche: '' } };
}

// Risultati delle ultime edizioni sulla pista del prossimo GP, nella forma già usata dalle schede.
async function edizioni(circuitoId, filtro, testo) {
  const righe = (await dati.edizioniCircuito(circuitoId)).filter(filtro), anni = [...new Set(righe.map((r) => r.anno))].sort((x, y) => x - y).slice(-EDIZIONI);
  const per = (tipo, scrivi) => Object.fromEntries(anni.map((anno) => [anno, righe.filter((r) => r.anno === anno && r.tipo === tipo).map((r) => testo(r, scrivi(r))).join(' / ')]).filter(([, v]) => v));
  return { risultatiGara: per('RACE_RESULT', testoGara), risultatiQualifica: per('QUALIFYING_RESULT', testoQualifica) };
}
// Gli indici attesi sulla prossima pista, già calcolati per ogni pilota; per una scuderia è la media dei suoi due piloti.
function analisi(b, slugs, scuderia, storico) {
  const righe = b.pros.filter((r) => r.circuitId === b.gp.circuitoId && slugs.includes(r.pilota)), m = (k) => { const v = righe.map((r) => r[k]).filter(Number.isFinite); return v.length ? arrotonda(media(v), 1) : null; };
  const valutazioni = { passoGara: m('passo'), gestioneGomme: m('gomme'), rendimento: m('gara'), qualifica: m('qualifica') }, ci = Object.keys(valutazioni).filter((k) => valutazioni[k] !== null);
  return { gara: b.gara, scuderia, valutazioni, valutazioniPerAnno: {}, datiPerAnno: storico, storicoEdizioni: [], aggiornamentiInArrivo: null, penalita: '', fonti: [],
    sintesiNumerica: ci.length ? { valore: m('overall'), coperturaPercentuale: Math.round((100 * ci.length) / 4), metricheIncluse: ci, metricheMancanti: Object.keys(valutazioni).filter((k) => !ci.includes(k)), fonti: [] } : null };
}
// Andamento gara per gara: compare dopo la prima gara.
async function andamento(b, ids) {
  const righe = await dati.risultatiAnno(b.anno); if (!righe.length) return null;
  const corse = await dati.gare(b.anno), serie = (tipo) => ids.map((id) => ({ nome: b.a.pilota(id).codice, valori: corse.map((g) => righe.find((r) => r.raceId === g.raceId && r.tipo === tipo && r.pilota === id)?.posizione ?? null) }));
  return { stagione: b.anno, etichette: corse.map((g) => g.nomeGpBreve), qualifica: serie('QUALIFYING_RESULT'), gara: serie('RACE_RESULT'), fonte: null };
}

async function pilota(slug, lingua) {
  await aggiornaStatistichePostgresSeNecessario();
  const b = await base(lingua), x = b.attuali.find((p) => p.slug === slug); if (!x) throw new ErroreApp(404, 'PILOTA_NON_TROVATO');
  const scheda = b.vistaPilota(x), storico = await edizioni(b.gp.circuitoId, (r) => r.pilota === x.id, (r, t) => `${t} (${b.a.scuderia(r.scuderia).nome})`);
  const [serie, w] = await Promise.all([andamento(b, [x.id]), previsioni.weekend(lingua).catch(assente)]), previsto = w?.classifica.find((r) => r.pilota.slug === slug);
  return { pilota: scheda, indicatori: indicatoriPilota(slug), analisi: analisi(b, [slug], scheda.scuderia, storico), andamentoStagioneCorrente: serie, previsione: previsto ? { posizione: previsto.posizione, totalePiloti: w.classifica.length } : null };
}
async function scuderia(slug, lingua) {
  await aggiornaStatistichePostgresSeNecessario();
  const b = await base(lingua), s = b.squadre.get(slug), miei = b.attuali.filter((x) => x.scuderia === slug); if (!s || !miei.length) throw new ErroreApp(404, 'SCUDERIA_NON_TROVATA');
  const piloti = miei.map(b.vistaPilota).sort(b.ordine), id = b.idSquadra(slug), storico = await edizioni(b.gp.circuitoId, (r) => r.scuderia === id, (r, t) => `${b.a.pilota(r.pilota).codice} ${t}`);
  return { scuderia: b.vistaSquadra(s), piloti, indicatori: indicatoriScuderia(miei), profiloTecnico: null,
    analisi: analisi(b, miei.map((x) => x.slug), presentaScuderiaBreve(s), storico), andamentoStagioneCorrente: await andamento(b, miei.map((x) => x.id)) };
}
async function confronto(tipo, uno, due, lingua) {
  if (uno === due) throw new ErroreApp(400, 'CONFRONTO_IDENTICO');
  const leggi = tipo === 'piloti' ? pilota : scuderia;
  return { tipo, lingua, elementi: await Promise.all([uno, due].map((x) => leggi(x, lingua))) };
}
const unita = (f) => async (p, lingua) => ({ lingua, ...(await f(p, lingua)) });
// Percorso dell'API e servizio che risponde per la stagione in calendario.
const RISPOSTE = {
  '/home': (p, l) => home(l), '/stagione': (p, l) => stagione(l), '/previsioni/piloti': unita((p, l) => previsione(l)),
  '/classifiche/piloti': unita((p, l) => classificaPiloti(l)), '/classifiche/scuderie': unita((p, l) => classificaScuderie(l)),
  '/gare/attuale': unita(async (p, l) => ({ gara: (await base(l)).gara })), '/gare/attuale/qualifica': unita((p, l) => qualifica(l)),
  '/piloti/:pilotaSlug': unita((p, l) => pilota(p.pilotaSlug, l)), '/scuderie/:scuderiaSlug': unita((p, l) => scuderia(p.scuderiaSlug, l)),
  '/confronti/piloti/:primoPilotaSlug/:secondoPilotaSlug': (p, l) => confronto('piloti', p.primoPilotaSlug, p.secondoPilotaSlug, l),
  '/confronti/scuderie/:primaScuderiaSlug/:secondaScuderiaSlug': (p, l) => confronto('scuderie', p.primaScuderiaSlug, p.secondaScuderiaSlug, l),
};
module.exports = { classifica, home, stagione, pilota, scuderia, confronto, RISPOSTE };
