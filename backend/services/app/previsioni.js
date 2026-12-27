// Previsione del weekend, penalità, simulatore, campionato, sorprese, consigli e calendario favorevole.
const dati = require('./dati'), cal = require('./calendario'), statoApp = require('./stato'), calcoli = require('./calcoli'), pisteAdatte = require('./pisteAdatte'), affinita = require('./affinita');
const { ErroreApp } = require('./errore');
const { nomeGp, nomeStorico } = require('../../i18n/app');
const { arrotonda, media } = calcoli;
const iscritti = require('./iscritti');
const { ELENCO, STAGIONE, idDaSlug, idScuderiaDaSlug, idDi } = iscritti;
const { scadenzeGp, inVigore } = require('./penalitaWeb');
let archivio = null;
const attese = () => (archivio ||= dati.leggiGz('attese-gare-2014-2026.json.gz').gare);

// Chi è atteso davanti può quasi solo perdere posti e chi è atteso dietro quasi solo guadagnarne:
// ogni scarto è confrontato con quello tipico di chi partiva dalla stessa attesa.
let tipici = null;
function scartoTipico(attesa) {
  if (!tipici) {
    const per = Map.groupBy(attese().flatMap((g) => calcoli.scostamenti(g)), (r) => r.attesa);
    tipici = new Map([...per.keys()].map((n) => [n, media([n - 1, n, n + 1].flatMap((k) => per.get(k) || []).map((r) => r.scarto))]));
  }
  return tipici.get(attesa) ?? 0;
}
const corretti = (g) => calcoli.scostamenti(g).map((r) => ({ ...r, corretto: r.scarto - scartoTipico(r.attesa) }));

async function corrente() {
  const s = await statoApp.aggiornato(), gp = cal.prossimoGp();
  if (!s.classifica.length || !gp || s.gp?.round !== gp.round || s.gp?.anno !== cal.stagione()) throw new ErroreApp(404, 'PREVISIONE_NON_DISPONIBILE');
  return s;
}
const attive = (s) => s.penalita.filter(inVigore);
const perId = (p) => ({ ...p, pilota: idDi(p.pilotaSlug) });
const conPenalita = (s) => calcoli.applicaPenalita(s.classifica, attive(s).map(perId));
const vistaPenalita = (p, a) => ({ pilota: a.pilota(idDi(p.pilotaSlug) ?? p.pilotaSlug), posti: p.posti, dalFondo: p.fondo, stato: p.stato, fontiIndipendenti: p.fontiIndipendenti, applicata: inVigore(p), fonti: p.fonti });

async function weekend(lingua) {
  const s = await corrente(), a = await dati.anagrafica(), gp = cal.prossimoGp(), { classifica, costi } = conPenalita(s), prima = new Map(s.giovedi.map((r) => [r.pilota, r.posizione]));
  const prossima = scadenzeGp(gp).find((x) => x.quando > Date.now() && !s.ricerche[x.chiave]);
  return { gp: cal.vista(gp, lingua), fase: s.fase, aggiornataIl: s.calcolataIl, modello: s.modello, classifica: classifica.map((r) => ({ posizione: r.posizione, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia), posizioneSenzaPenalita: r.posizioneSenzaModifiche, effettoPenalita: costi[r.pilota] || 0, variazioneDaGiovedi: prima.has(r.pilota) ? prima.get(r.pilota) - r.posizione : null })),
    sostituzioni: iscritti.sostituzioni().map((x) => ({ entra: a.pilota(x.entra), esce: x.esce && a.pilota(x.esce), scuderia: a.scuderia(idScuderiaDaSlug[x.scuderia]) })), penalita: s.penalita.map((p) => vistaPenalita(p, a)), ricercaPenalita: { ultima: s.ultimaRicerca, prossima: prossima ? new Date(prossima.quando).toISOString() : null } };
}

// Il formato "pilota:posti" è già controllato dalla rotta.
function leggiPenalita(testo) {
  return (testo?.split(',') ?? []).map((v) => {
    const [slug, posti] = v.split(':'), fondo = posti === 'fondo', box = posti === 'box';
    if (!iscritti.attuali().some((x) => x.slug === slug) || (!fondo && !box && Number(posti) < 1)) throw new ErroreApp(400, 'PENALITA_NON_VALIDA');
    return { pilota: idDi(slug), posti: fondo || box ? null : Number(posti), fondo, box };
  });
}
async function simulatore({ pioggia, penalita }, lingua) {
  const s = await corrente(), a = await dati.anagrafica(), scelte = leggiPenalita(penalita), note = attive(s).map(perId).filter((p) => !scelte.some((x) => x.pilota === p.pilota));
  const base = new Map(conPenalita(s).classifica.map((r) => [r.pilota, r.posizione])), v = calcoli.simulaScenario(s.classifica, { pioggia, penalita: [...scelte, ...note] });
  return { gp: cal.vista(cal.prossimoGp(), lingua), scenario: { pioggia, penalita: scelte.map((p) => ({ pilota: a.pilota(p.pilota), posti: p.posti, dalFondo: p.fondo, daiBox: p.box })) }, classifica: v.map((r) => ({ posizione: r.posizione, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia), variazione: base.get(r.pilota) - r.posizione, effettoPenalita: r.effettoPenalita, effettoPioggia: r.effettoPioggia, gareBagnateOsservate: r.campionePioggia })),
    metodo: { posizioniPersePerPostoInGriglia: calcoli.calibrazione.penalita.posizioniPerPosto, casiPenalita: calcoli.calibrazione.penalita.casi, gareBagnate: calcoli.calibrazione.pioggia.gareBagnate, affidabilitaPioggia: 'bassa' } };
}

// La simulazione occupa il server per circa un quarto di secondo ed è ripetibile: si rifà solo se cambiano i dati.
let ultimaSimulazione = {};
function simulazione(ingresso) {
  const chiave = JSON.stringify(ingresso);
  if (ultimaSimulazione.chiave !== chiave) ultimaSimulazione = { chiave, esito: calcoli.simulaCampionato(ingresso) };
  return ultimaSimulazione.esito;
}
// Un sostituto corre una o due gare: nel resto della stagione conta il titolare, con la forza della stessa vettura.
// Quando la stessa sostituzione si ripete, vale per tutta la stagione.
function classificaTitolari(s) {
  if (!s.iscritti || iscritti.uguali(s.iscritti, s.iscrittiPrima)) return s.classifica;
  const titolare = new Map(iscritti.sostituzioni().filter((x) => x.esce).map((x) => [x.entra, x.esce]));
  return s.classifica.map((r) => ({ ...r, pilota: titolare.get(r.pilota) ?? r.pilota }));
}
async function campionato(lingua) {
  const s = await corrente(), a = await dati.anagrafica(), anno = cal.stagione(), righe = await dati.conMemoria(`punti|${anno}`, () => dati.righe("select d.driver_id pilota,d.constructor_id scuderia,sum(d.race_points)::float punti,count(*) filter (where d.type='RACE_RESULT' and d.position_number=1)::int vittorie,array_agg(distinct r.round) round from f1db.race_data d join f1db.race r on r.id=d.race_id where r.year=$1 and d.type in ('RACE_RESULT','SPRINT_RACE_RESULT') group by 1,2", [anno]));
  const corse = new Set(righe.flatMap((r) => r.round)), restanti = cal.valide().filter((g) => !corse.has(g.round)).map((g) => ({ round: g.round, sprint: cal.haSprint(g) }));
  const punti = new Map(), vinte = new Map(), squadra = new Map(); for (const r of righe) { punti.set(r.pilota, (punti.get(r.pilota) || 0) + (r.punti || 0)); vinte.set(r.pilota, (vinte.get(r.pilota) || 0) + r.vittorie); squadra.set(r.scuderia, (squadra.get(r.scuderia) || 0) + (r.punti || 0)); }
  const partenza = classificaTitolari(s).map((r) => ({ pilota: r.pilota, scuderia: r.scuderia, punteggio: r.punteggio, punti: punti.get(r.pilota) || 0, vittorie: vinte.get(r.pilota) || 0 }));
  const o = simulazione({ piloti: partenza, gare: restanti, inizioStagione: corse.size === 0 });
  // I punti di un sostituto restano alla scuderia, anche se il pilota non è più in griglia.
  const mancanti = new Map([...squadra].map(([k, v]) => [k, v - partenza.filter((p) => p.scuderia === k).reduce((t, p) => t + p.punti, 0)]));
  const leader = Math.max(0, ...punti.values()), leaderS = Math.max(0, ...squadra.values()), massimo = calcoli.puntiMassimi(restanti), massimoS = calcoli.puntiMassimi(restanti, true);
  return { anno, gareDisputate: corse.size, gareRestanti: restanti.length, sprintRestanti: restanti.filter((g) => g.sprint).length, puntiDisponibili: { piloti: massimo, scuderie: massimoS }, simulazioni: o.simulazioni,
    piloti: o.piloti.map((r) => ({ ...r, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia), distaccoDalPrimo: leader - r.puntiAttuali, puoAncoraVincere: r.puntiAttuali + massimo >= leader })),
    scuderie: o.scuderie.map((r) => { const x = mancanti.get(r.scuderia) || 0, ora = squadra.get(r.scuderia) || 0; return { ...r, scuderia: a.scuderia(r.scuderia), puntiAttuali: ora, puntiAttesi: r.puntiAttesi + x, puntiMinimi: r.puntiMinimi + x, puntiMassimi: r.puntiMassimi + x, distaccoDalPrimo: leaderS - ora, puoAncoraVincere: ora + massimoS >= leaderS }; }),
    metodo: 'Ogni gara restante è simulata partendo dalla forza attesa per il prossimo GP; la forza delle scuderie cambia nel corso della stagione quanto è cambiata in media dal 2014.' };
}

// Attese delle gare nuove: salvate prima della gara, completate con i risultati dopo.
async function gareConAttese(anno) {
  const base = attese().filter((g) => g.anno === anno), s = await statoApp.aggiornato(), nuove = s.storico.filter((g) => g.anno === anno && !base.some((b) => b.round === g.round));
  if (!nuove.length) return base;
  const righe = (await dati.risultatiAnno(anno)).filter((r) => r.tipo === 'RACE_RESULT');
  return [...base, ...nuove.flatMap((g) => { const r = new Map(righe.filter((x) => x.round === g.round).map((x) => [x.pilota, x])); if (!r.size) return [];
    let ultimo = r.size; return [{ anno, round: g.round, circuitId: g.circuitId, piloti: g.giovedi.filter((p) => r.has(p.pilota)).map((p) => { const x = r.get(p.pilota); return { pilota: p.pilota, scuderia: x.scuderia, attesoGiovedi: p.posizione, arrivo: x.posizione ?? ++ultimo, regolare: dati.arrivato(x) }; }) }]; })];
}
async function sorprese({ anno, round }, lingua) {
  const a = await dati.anagrafica(), scelto = anno ?? await dati.ultimaStagione(), gare = (await gareConAttese(scelto)).filter((g) => !round || g.round === round); if (!gare.length) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE');
  const nomi = new Map((await dati.gare(scelto)).map((g) => [g.round, nomeStorico(g.gpId, g.nomeGpBreve, lingua)]));
  const v = gare.flatMap((g) => corretti(g).map((r) => ({ ...r, round: g.round, circuitId: g.circuitId }))), per = [...Map.groupBy(v, (r) => r.pilota)].filter(([, x]) => round || x.length >= Math.min(5, gare.length)).map(([p, x]) => ({ pilota: a.pilota(p), scuderia: a.scuderia(x.at(-1).scuderia), gare: x.length, scartoMedio: arrotonda(media(x.map((r) => r.corretto)), 2), ...(round ? { atteso: x[0].attesa, arrivo: x[0].arrivo } : {}) })).sort((x, y) => y.scartoMedio - x.scartoMedio);
  const singola = (r) => ({ pilota: a.pilota(r.pilota), round: r.round, circuitoId: r.circuitId, gp: nomi.get(r.round) ?? null, atteso: r.attesa, arrivo: r.arrivo, scarto: r.scarto }), ordinate = [...v].sort((x, y) => y.corretto - x.corretto);
  return { anno: scelto, round: round ?? null, gare: gare.length, sorprese: per.filter((r) => r.scartoMedio > 0).slice(0, 5), delusioni: per.filter((r) => r.scartoMedio < 0).reverse().slice(0, 5), migliorGara: ordinate[0] ? singola(ordinate[0]) : null, peggiorGara: ordinate.length ? singola(ordinate.at(-1)) : null, metodo: 'Posizioni guadagnate rispetto alla previsione del giovedì, confrontate con quelle tipiche di chi aveva la stessa attesa. Conta solo chi arriva regolarmente.' };
}

const GARE_MINIME = 8; // sotto questa soglia un pilota resta fra i "senza storico"
// Per ogni pilota le gare recenti: arrivato o no, e scarto dall'attesa.
function storicoPiloti(gare) {
  return Map.groupBy(gare.flatMap((g) => { const scarti = new Map(corretti(g).map((r) => [r.pilota, r.corretto])); return g.piloti.map((p) => ({ pilota: p.pilota, arrivato: p.regolare, scarto: scarti.get(p.pilota) ?? null })); }), (r) => r.pilota);
}
function numeriPilota(storico) {
  const scarti = storico.map((r) => r.scarto).filter((x) => x !== null), medio = media(scarti) ?? 0, quota = (v, test) => Math.round((100 * v.filter(test).length) / v.length);
  return { gareConsiderate: storico.length, arrivoAlTraguardoPercentuale: storico.length ? quota(storico, (r) => r.arrivato) : null, scartoMedio: scarti.length ? arrotonda(medio, 2) : null,
    oscillazionePosizioni: scarti.length > 1 ? arrotonda(Math.sqrt(media(scarti.map((x) => (x - medio) ** 2))), 2) : null, rimonteDiQuattroPostiPercentuale: scarti.length ? quota(scarti, (x) => x >= 4) : null };
}
// Ritiri frequenti, risultati sotto l'attesa, alti e bassi, penalità in griglia.
const rischio = ({ numeri: n, penalizzato }) => (100 - n.arrivoAlTraguardoPercentuale) / 10 + Math.max(0, -n.scartoMedio) + (n.oscillazionePosizioni ?? 3) / 2 + (penalizzato ? 3 : 0);
const occasione = ({ numeri: n }) => n.rimonteDiQuattroPostiPercentuale + 4 * n.scartoMedio;

async function consigli(lingua) {
  const s = await corrente(), a = await dati.anagrafica(), gp = cal.prossimoGp(), ultima = await dati.ultimaStagione();
  const gare = [...(await gareConAttese(ultima - 1)), ...(await gareConAttese(ultima))].sort((x, y) => x.anno - y.anno || x.round - y.round).slice(-30), storico = storicoPiloti(gare);
  const gareQui = new Map((await dati.prospetto(cal.stagione())).filter((r) => r.circuitId === gp.circuitId).map((r) => [idDaSlug[r.pilota], r.gareCircuito]));
  const schede = conPenalita(s).classifica.map((r) => ({ pilota: r.pilota, scuderia: r.scuderia, posizione: r.posizione, penalizzato: r.posizione !== r.posizioneSenzaModifiche, numeri: { ...numeriPilota((storico.get(r.pilota) || []).slice(-24)), gareSuQuestaPista: gareQui.get(r.pilota) ?? null } }));
  const noti = schede.filter((x) => x.numeri.gareConsiderate >= GARE_MINIME), primi = (v, valore) => v.sort((x, y) => valore(x) - valore(y)).slice(0, 3);
  const sicuri = primi(noti.filter((x) => x.posizione <= 8), (x) => rischio(x) + x.posizione / 4);
  const azzardi = primi(noti.filter((x) => x.posizione >= 9 && x.numeri.rimonteDiQuattroPostiPercentuale > 0), (x) => -occasione(x));
  const daEvitare = primi(noti.filter((x) => x.posizione <= 14 && !sicuri.includes(x) && !azzardi.includes(x)), (x) => -rischio(x));
  const vista = (x) => ({ pilota: a.pilota(x.pilota), scuderia: a.scuderia(x.scuderia), posizionePrevista: x.posizione, numeri: x.numeri });
  return { gp: cal.vista(gp, lingua), fase: s.fase, aggiornatiIl: s.calcolataIl, sicuri: sicuri.map(vista), azzardi: azzardi.map(vista), daEvitare: daEvitare.map(vista), senzaStorico: schede.filter((x) => !noti.includes(x)).map((x) => a.pilota(x.pilota)) };
}

// Una pista senza storico non è neutra: resta fuori dalla media, e chi non ha dati va in fondo.
const mediaNota = (v) => { const noti = v.filter((x) => x !== null); return noti.length ? arrotonda(media(noti), 2) : null; };
const perFavore = (x, y) => (x.indiceFavore === null) - (y.indiceFavore === null) || y.indiceFavore - x.indiceFavore;
async function favorevole({ gare = 5, pilota = null, scuderia = null }, lingua) {
  const a = await dati.anagrafica(), adesso = Date.now(), prossime = cal.valide().filter((g) => cal.fine(g, 'gara') > adesso).slice(0, gare), v = (await dati.prospetto(cal.stagione())).filter((r) => r.overall !== null);
  const sp = pilota ? a.piloti.get(await dati.idPilota(pilota)).slug : null, ss = scuderia ? a.scuderie.get(await dati.idScuderia(scuderia)).slug : null, vista = (s) => a.pilota(idDaSlug[s] ?? s);
  const tendenze = Map.groupBy(await pisteAdatte.scartiPiste(), (r) => r.pilota);
  const righe = STAGIONE.map(({ slug: p }) => { const mie = tendenze.get(idDaSlug[p]) || [], d = prossime.map((g) => { const x = affinita.valore(mie, g.circuitId); return { round: g.round, circuitoId: g.circuitId, gp: nomeGp(g.circuitId, lingua), tendenza: x.valore, sessioniOsservate: x.sessioni, overall: v.find((r) => r.pilota === p && r.circuitId === g.circuitId)?.overall ?? null }; }), tendenzeNote = d.map((y) => y.tendenza);
    return { slug: p, scuderia: ELENCO[p], indiceFavore: mediaNota(tendenzeNote), gareConDati: tendenzeNote.filter((y) => y !== null).length, gare: d }; }).sort(perFavore);
  const squadre = [...Map.groupBy(righe, (r) => r.scuderia)].map(([s, x]) => ({ s, indiceFavore: mediaNota(x.map((r) => r.indiceFavore)), pilotiConDati: x.filter((r) => r.indiceFavore !== null).length })).sort(perFavore);
  return { anno: cal.stagione(), prossimeGare: prossime.map((g) => ({ round: g.round, circuitoId: g.circuitId, gp: nomeGp(g.circuitId, lingua) })), piloti: righe.filter((r) => (!sp || r.slug === sp) && (!ss || r.scuderia === ss)).map(({ slug, scuderia: s, ...r }) => ({ pilota: vista(slug), scuderiaSlug: s, ...r })), scuderie: squadre.filter((r) => !ss || r.s === ss).map((r) => ({ scuderia: a.scuderia(idScuderiaDaSlug[r.s]), indiceFavore: r.indiceFavore, pilotiConDati: r.pilotiConDati })), accuratezzaPercentuale: affinita.ACCURATEZZA, metodo: 'Quanto il pilota ha reso su quelle piste rispetto alla sua media della stessa stagione e scuderia. Zero è neutro. È un indizio debole, non una previsione.' };
}
module.exports = { conPenalita, classificaTitolari, weekend, simulatore, campionato, sorprese, consigli, favorevole };
