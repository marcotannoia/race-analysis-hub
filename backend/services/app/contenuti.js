// Risposte compatte per widget, Apple Watch, Siri, home dei preferiti e confronto fra più piloti.
const cal = require('./calendario'), dati = require('./dati'), previsioni = require('./previsioni'), pagelle = require('./pagelle'), carriera = require('./carriera'), statistiche = require('./statistiche'), statoApp = require('./stato'), sond = require('./sondaggio'), web = require('./penalitaWeb'), notifiche = require('./notifiche'), lunedi = require('./lunedi');
const { noto, idDi, scuderiaDi } = require('./iscritti');
const { ErroreApp } = require('./errore');
const { frase, nomeGp } = require('../../i18n/app');
const oppure = async (p, altrimenti = null) => { try { return await p; } catch (e) { if (e instanceof ErroreApp && e.stato === 404) return altrimenti; throw e; } };
function elencoSlug(testo, min, max) { const v = testo ? testo.split(',') : []; if (v.length < min || v.length > max || new Set(v).size !== v.length || !v.every(noto)) throw new ErroreApp(400, 'PILOTI_NON_VALIDI'); return v; }

// Carriera e pagelle dell'ultima stagione; chi non ha ancora corso non ha pagelle.
async function schedaPilota(slug, anno, lingua) { const [storia, voti] = await Promise.all([carriera.carriera(slug, lingua), oppure(pagelle.pagelle(slug, anno, lingua))]); return { car: storia, pag: voti }; }

async function widget(pilota, lingua) {
  const [slug] = pilota ? elencoSlug(pilota, 1, 1) : [], c = cal.calendario(lingua), w = await oppure(previsioni.weekend(lingua)), mio = slug && w?.classifica.find((r) => r.pilota.slug === slug), s = c.prossimaSessione;
  return { prossimoGp: c.prossimoGp && { round: c.prossimoGp.round, circuitoId: c.prossimoGp.circuitoId, nome: c.prossimoGp.nome, sprint: c.prossimoGp.sprint }, prossimaSessione: s && { tipo: s.tipo, nome: s.nome, inizio: s.inizio, fine: s.fine }, primi: w?.classifica.slice(0, 3).map((r) => ({ posizione: r.posizione, codice: r.pilota.codice, slug: r.pilota.slug, nome: r.pilota.nome, colore: r.scuderia.colore })) ?? [],
    pilota: mio ? { slug, nome: mio.pilota.nome, codice: mio.pilota.codice, posizione: mio.posizione, variazioneDaGiovedi: mio.variazioneDaGiovedi } : null, previsioneAggiornataIl: w?.aggiornataIl ?? null, frasi: { prossimaSessione: s && c.prossimoGp ? frase('prossimaSessione', lingua, { gp: s.tipo === 'test' ? 'F1' : nomeGp(s.circuitoId, lingua), sessione: s.nome }) : null, pilota: mio ? frase('previsto', lingua, { pilota: mio.pilota.nome, posizione: mio.posizione }) : null } };
}
async function perTe(testo, lingua, scelto) {
  const scelti = elencoSlug(testo, 1, 6), anno = scelto ?? await dati.ultimaStagione(), [w, fav] = await Promise.all([oppure(previsioni.weekend(lingua)), previsioni.favorevole({ gare: 5 }, lingua)]);
  return { prossimoGp: w?.gp ?? cal.calendario(lingua).prossimoGp, piloti: await Promise.all(scelti.map(async (slug) => { const { car, pag } = await schedaPilota(slug, anno, lingua), r = w?.classifica.find((x) => x.pilota.slug === slug), f = fav.piloti.find((x) => x.pilota.slug === slug), ultima = pag?.gare.at(-1);
    return { pilota: car.pilota, scuderiaSlug: scuderiaDi(slug), previsione: r ? { posizione: r.posizione, variazioneDaGiovedi: r.variazioneDaGiovedi } : null, penalita: w?.penalita.find((p) => p.pilota.slug === slug) ?? null, ultimaPagella: ultima ? { anno, round: ultima.round, gp: ultima.gp, arrivo: ultima.arrivo, overall: ultima.voti.overall } : null, mediaPagelle: pag?.media ?? null, traguardi: car.traguardi, indiceFavoreProssimeGare: f?.indiceFavore ?? null }; })) };
}
async function confronto(testo, lingua, scelto) {
  const scelti = elencoSlug(testo, 2, 4), anno = scelto ?? await dati.ultimaStagione(), a = await dati.anagrafica(), [w, fav, parita, rimonte, aff, pros] = await Promise.all([oppure(previsioni.weekend(lingua)), previsioni.favorevole({ gare: 5 }, lingua), statistiche.paritaAuto('attuale'), oppure(statistiche.rimonte(anno)), oppure(statistiche.affidabilita(anno)), dati.prospetto(cal.stagione())]), gp = cal.prossimoGp();
  const righe = await Promise.all(scelti.map(async (slug) => { const id = idDi(slug), di = (v) => v?.find((r) => r.pilota.id === id), { car, pag } = await schedaPilota(slug, anno, lingua), p = pros.find((r) => r.pilota === slug && r.circuitId === gp?.circuitId);
    return { pilota: a.pilota(id), scuderiaSlug: scuderiaDi(slug), valori: { posizionePrevista: di(w?.classifica)?.posizione ?? null, overallPista: p?.overall ?? null, mediaPagelle: pag?.media ?? null, paritaDiAuto: di(parita.classifica)?.indice ?? null, posizioniGuadagnateMedia: di(rimonte?.classifica)?.media ?? null, arrivoAlTraguardoPercentuale: di(aff?.piloti)?.arrivoPercentuale ?? null, indiceFavoreProssimeGare: di(fav.piloti)?.indiceFavore ?? null, vittorie: car.totali?.vittorie ?? 0, podi: car.totali?.podi ?? 0, pole: car.totali?.pole ?? 0 } }; }));
  const minoreMeglio = new Set(['posizionePrevista']), migliori = Object.fromEntries(Object.keys(righe[0].valori).map((k) => { const v = righe.filter((r) => r.valori[k] !== null); if (!v.length) return [k, []]; const x = v.map((r) => r.valori[k]), top = minoreMeglio.has(k) ? Math.min(...x) : Math.max(...x); return [k, v.filter((r) => r.valori[k] === top).map((r) => r.pilota.slug)]; }));
  return { annoPagelle: anno, circuitoId: gp?.circuitId ?? null, piloti: righe, migliori };
}
async function eventi(dopo, lingua) {
  const s = await statoApp.aggiornato(), v = s.eventi.filter((e) => e.id > dopo);
  return { ultimoId: s.prossimoEvento - 1, eventi: v.map((e) => ({ id: e.id, tipo: e.tipo, argomento: notifiche.ARGOMENTO[e.tipo], quando: e.quando, round: e.round, circuitoId: e.circuitoId, pilotaSlug: e.pilotaSlug ?? null, testo: frase(e.tipo, lingua, e.valori), gp: e.gp?.[lingua] ?? null })) };
}
async function automazione() {
  const s = await statoApp.aggiornato(), gp = cal.prossimoGp();
  return { ultimoControlloIl: s.ultimoControlloIl, gp: s.gp, fase: s.fase, previsioneCalcolataIl: s.calcolataIl, ricerche: gp ? web.scadenzeGp(gp).map((x) => ({ orario: x.chiave, prevista: new Date(x.quando).toISOString(), eseguita: s.gp?.round === gp.round ? s.ricerche[x.chiave] ?? null : null })) : [], ultimaRicerca: s.ultimaRicerca, sondaggio: sond.attivo(Date.now())?.stato ?? null,
    risultati: { importatiIl: s.importazione.importataIl ?? null, rounds: s.importazione.rounds, inAttesaDellaFia: s.importazione.inAttesa.length > 0, roundsMisurati: Object.keys(s.importazione.misurate).map(Number) }, prospettoCalcolatoIl: s.prospetto.calcolatoIl,
    controlloLunedi: { settimana: s.lunedi?.settimana ?? null, completo: Boolean(s.lunedi?.completatoIl), completatoIl: s.lunedi?.completatoIl ?? null, mancano: s.lunedi?.mancano ?? [], prossimo: new Date(lunedi.settimana(Date.now()).prossimo).toISOString() }, calendarioVerificatoIl: cal.corrente().verificatoIl, notificheAttive: notifiche.configurato(), inErrore: Boolean(s.ultimoErrore) };
}
module.exports = { widget, perTe, confronto, eventi, automazione };
