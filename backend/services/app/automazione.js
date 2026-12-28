// Un giro ogni cinque minuti: orari, penalità, previsione, risultati, prospetto, avvisi. Il lunedì tutto riparte per il GP seguente (lunedi.js).
const path = require('node:path'), { execFile } = require('node:child_process');
const cal = require('./calendario'), statoApp = require('./stato'), web = require('./penalitaWeb'), sond = require('./sondaggio'), notifiche = require('./notifiche'), dati = require('./dati'), lunedi = require('./lunedi');
const { LINGUE, nomeGp } = require('../../i18n/app');
const iscritti = require('./iscritti');
const { conPenalita } = require('./previsioni');
const { leggiJson, API: OPENF1 } = require('../qualificaGp');
const INTERVALLO = 5 * 60000, LOCK = 270127, MARGINE_SESSIONE = 15 * 60000, MINUTO = 60000;

// I calcoli pesanti girano in un processo a parte, con poca memoria: il server continua a rispondere.
function inProcesso(script, argomenti, memoria) {
  return new Promise((ok, no) => execFile(process.execPath, [`--max-old-space-size=${memoria}`, '--max-semi-space-size=2', path.join(__dirname, '../../scripts', script), ...argomenti.map(String)], { timeout: 180000, maxBuffer: 4 * 1024 * 1024 },
    (e, out, err) => { if (e) return no(new Error(String(err || e.message).trim().split('\n').at(-1).slice(0, 200))); try { ok(JSON.parse(out)); } catch { no(new Error('risposta illeggibile')); } }));
}
const prevediInProcesso = (anno, round, elenco) => inProcesso('prevediWeekend.js', ['--anno', anno, '--round', round, '--json', ...(elenco ? ['--iscritti', JSON.stringify(elenco.map((x) => ({ d: x.id, t: iscritti.idScuderiaDaSlug[x.scuderia] })))] : [])], 64);
const misuraInProcesso = ({ anno, gp, fonte, parziale }) => inProcesso('misuraGara.js', ['--anno', anno, '--round', gp.round, '--meeting', gp.meetingKey, '--fonte', fonte, ...(parziale ? ['--parziale'] : [])], 128);
// Una gara entra solo quando coincide con la classifica finale FIA; le altre restano in attesa e si riprovano.
async function importaRisultati(client, anno, { versione: precedente, verificate, inAttesa }) {
  const fonti = require('../fontiPostGp'), imp = require('./importaStagione'), release = await fonti.ultimaRelease(), asset = release.assets?.find((a) => a.name === 'f1db-json-splitted.zip'), versione = `${release.tag_name}|${asset?.digest || asset?.size}`;
  if (versione === precedente && !inAttesa.length) return null;
  const rilascio = await fonti.acquisisciRelease(release, anno), complete = imp.gareComplete(rilascio, anno), nota = (g) => verificate[g.round] === g.impronta, nuove = complete.filter((g) => !nota(g));
  const esito = nuove.length ? await require('./classificaFia').verificaGare({ anno, gare: nuove.map((g) => ({ round: g.round, evento: nomeGp(g.circuitId, 'en'), risultati: g.risultati })) }) : { verificate: [], problemi: [] };
  const pronte = complete.filter((g) => nota(g) || esito.verificate.includes(g.round));
  await imp.salva(client, imp.prepara(rilascio, anno, pronte.map((g) => g.round)));
  return { versione, fonte: `https://github.com/f1db/f1db/releases/tag/${release.tag_name}`, verificate: Object.fromEntries(pronte.map((g) => [g.round, g.impronta])), inAttesa: esito.problemi };
}
const predefinite = { prevedi: prevediInProcesso, sessioni: (anno) => leggiJson(`${OPENF1}/sessions?year=${anno}`), notizie: web.cercaNotizie, fia: (o) => require('./penalitaDocumentiFia').cercaFia(o), importa: importaRisultati, misura: misuraInProcesso, salvaMisura: (client, m) => require('./gareMisurate').salva(client, m), invia: notifiche.inviaNuovi,
  prospetto: (client) => require('./prospetto').aggiorna(client), pulisciVoti: sond.pulisciVoti,
  iscritti: (gp, viste, sessioni) => require('./sostituzioni').leggiIscritti(gp, viste, { sessioni }),
  risultatiPresenti: async (client, anno, round) => (await client.query("select 1 from f1db.race r join f1db.race_data d on d.race_id=r.id and d.type='RACE_RESULT' where r.year=$1 and r.round=$2 limit 1", [anno, round])).rows.length > 0,
  cognomi: async () => { const a = await dati.anagrafica(); return iscritti.attuali().map((x) => ({ slug: x.slug, cognome: a.piloti.get(x.id)?.cognome ?? x.nome?.split(' ').at(-1) ?? x.slug })); } };

const nomiGp = (gp) => Object.fromEntries(LINGUE.map((l) => [l, nomeGp(gp.circuitId, l)]));
function annuncia(s, tipo, gp, adesso, extra = {}) {
  s.eventi.push({ id: s.prossimoEvento++, tipo, quando: new Date(adesso).toISOString(), round: gp?.round ?? null, circuitoId: gp?.circuitId ?? null, gp: gp ? nomiGp(gp) : null, ...extra }); s.eventi = s.eventi.slice(-200);
}
// Per gli avvisi che escono una volta sola in ogni Gran Premio.
function annunciaUnaVolta(s, tipo, gp, adesso) { if (s.annunci[tipo]) return; s.annunci[tipo] = true; annuncia(s, tipo, gp, adesso); }
// Conta come cambiamento da avvisare solo un podio diverso o uno spostamento di almeno due posti.
const cambioRilevante = (prima, dopo) => { const m = new Map(prima.map((r) => [r.pilota, r.posizione])); return dopo.some((r) => (m.has(r.pilota) && Math.abs(m.get(r.pilota) - r.posizione) >= 2) || (r.posizione <= 3 && !(m.get(r.pilota) <= 3))); };

// Il GP finito lascia la previsione del giovedì, che serve a misurare le sorprese.
function archiviaGp(s) {
  if (s.gp && s.giovedi.length) s.storico = [...s.storico.filter((x) => !(x.anno === s.gp.anno && x.round === s.gp.round)), { ...s.gp, giovedi: s.giovedi }].slice(-30);
}
function iniziaGp(s, gp, anno) {
  archiviaGp(s);
  // Un sostituto visto in due GP di fila si considera titolare anche nel successivo; altrimenti si riparte dall'elenco della stagione.
  const prima = s.iscritti, confermati = prima && iscritti.uguali(prima, s.iscrittiPrima) ? prima : null;
  Object.assign(s, statoApp.gpVuoto(), { gp: { anno, round: gp.round, circuitId: gp.circuitId }, iscritti: confermati, iscrittiPrima: prima }); iscritti.imposta(confermati);
}

async function aggiornaCalendario(s, { adesso, client, dip, anno, apre }) {
  const letto = Date.parse(cal.corrente().verificatoIl);
  if ((adesso - letto <= 12 * cal.ORA && letto >= apre) || adesso - s.calendarioProvatoIl < cal.ORA) return;
  s.calendarioProvatoIl = adesso;
  const { calendario, cambi } = cal.unisciSessioni(await dip.sessioni(anno), cal.corrente(), adesso);
  cal.imposta(calendario);
  if (client) await statoApp.scrivi(client, statoApp.CHIAVE_CALENDARIO, calendario);
  if (cambi) annuncia(s, 'calendario_cambiato', null, adesso);
}

// Restituisce true quando la ricerca prevista a quest'ora è stata fatta.
async function cercaPenalita(s, gp, { adesso, dip }) {
  if (adesso >= cal.inizio(gp, 'gara')) return false;
  const scadute = web.daFare(web.scadenzeGp(gp), s.ricerche, adesso);
  // Documenti FIA rimasti a metà: si completano da soli dopo un quarto d'ora, senza ripetere le notizie.
  const completa = !scadute.length && s.fiaRiprova?.tentativi > 0 && adesso >= s.fiaRiprova.dal;
  if (!scadute.length && !completa) return false;
  const piloti = await dip.cognomi(), prima = cal.valide().filter((g) => g.round < gp.round).at(-1) ?? null;
  // Solo notizie uscite dopo la gara precedente (o negli ultimi 10 giorni): prima riguardano un altro GP.
  const da = Math.max(prima ? cal.fine(prima, 'gara') : 0, cal.inizio(gp, 'fp1') - 10 * cal.GIORNO);
  const [n, f] = await Promise.allSettled([completa ? null : dip.notizie(piloti, { da, a: adesso }),
    dip.fia({ anno: cal.stagione(), evento: nomeGp(gp.circuitId, 'en'), eventoPrima: prima && nomeGp(prima.circuitId, 'en'), sprint: cal.haSprint(gp), piloti, esaminati: s.fiaEsaminati })]);
  const notizie = n.value?.feedLetti > 0 ? n.value : null, fia = f.value ?? null;
  s.fiaRiprova = fia && fia.stato !== 'parziale' ? null : { dal: adesso + 15 * MINUTO, tentativi: completa ? s.fiaRiprova.tentativi - 1 : 4 };
  if (completa) { if (fia) s.ultimaRicerca.fia = fia.stato; }
  else s.ultimaRicerca = { quando: new Date(adesso).toISOString(), orario: scadute.at(-1).chiave, feedLetti: notizie?.feedLetti ?? 0, fia: fia?.stato ?? 'non_raggiungibile', fontiNonRaggiunte: notizie ? notizie.errori.map((x) => x.testata) : web.FEED.map((x) => x[1]) };
  if (!notizie && !fia) return false; // tutto irraggiungibile: l'orario resta da fare e si riprova al giro dopo
  if (notizie) s.notizie = [...new Map([...s.notizie, ...notizie.notizie].map((x) => [`${x.url}|${x.pilotaSlug}`, x])).values()].slice(-100);
  if (fia?.penalita) { s.fia = fia.penalita; s.fiaEsaminati = fia.esaminati; }
  for (const x of scadute) s.ricerche[x.chiave] = new Date(adesso).toISOString();
  const note = new Set(s.penalita.filter(web.inVigore).map((p) => p.pilotaSlug)); s.penalita = web.componi(s.notizie, s.fia);
  for (const p of s.penalita) if (web.inVigore(p) && !note.has(p.pilotaSlug)) annuncia(s, 'penalita', gp, adesso, { pilotaSlug: p.pilotaSlug, valori: { pilota: piloti.find((x) => x.slug === p.pilotaSlug)?.cognome ?? p.pilotaSlug } });
  return !completa;
}

// Dopo ogni sessione controlla chi corre davvero: un sostituto entra subito in previsione, penalità e sondaggio.
async function aggiornaIscritti(s, gp, viste, { dip }) {
  const letto = await dip.iscritti(gp, viste, dip.sessioni); if (!letto) return;
  s.iscritti = letto.iscritti; iscritti.imposta(s.iscritti);
}
async function aggiornaPrevisione(s, gp, viste, ctx) {
  const { adesso, dip, anno, prova } = ctx; s.previsioneProvataIl = adesso;
  if (viste > s.sessioniViste) await prova('iscritti', () => aggiornaIscritti(s, gp, viste, ctx));
  const o = await dip.prevedi(anno, gp.round, s.iscritti), squadraDi = Object.fromEntries(iscritti.attuali().map((x) => [x.id, iscritti.idScuderiaDaSlug[x.scuderia]])), firma = (v) => JSON.stringify(v.map((r) => [r.pilota, r.punteggio]));
  const nuova = o.classifica.map((r) => ({ pilota: r.pilota, scuderia: squadraDi[r.pilota] ?? null, posizione: r.posizione, punteggio: Number(r.punteggio.toFixed(4)) })), cambiata = firma(nuova) !== firma(s.classifica);
  Object.assign(s, { classifica: nuova, fase: o.fase, modello: o.modello, calcolataIl: new Date(adesso).toISOString(), previsioneRisultati: lunedi.firmaRisultati(s.importazione) });
  if (o.fase === 'giovedi' && (cambiata || !s.giovedi.length)) s.giovedi = nuova.map(({ pilota, posizione }) => ({ pilota, posizione }));
  // Una sessione è "vista" quando i suoi tempi sono entrati nella previsione, o dopo sei ore di attesa.
  const fineQualifica = cal.fine(gp, 'qualifica'), attendeQualifica = adesso >= fineQualifica + MARGINE_SESSIONE && o.fase !== 'sabato', ultimaFine = viste ? Date.parse(gp.sessioni[viste - 1].fine) : 0;
  if ((cambiata && !attendeQualifica) || adesso - ultimaFine > 6 * cal.ORA) s.sessioniViste = viste;
  if (o.fase === 'sabato') annunciaUnaVolta(s, 'qualifica_disponibile', gp, adesso);
}

async function seguiGp(s, gp, ctx) {
  const { adesso, anno, prova, apre } = ctx;
  if (s.gp?.round !== gp.round || s.gp?.anno !== anno) iniziaGp(s, gp, anno);
  const prima = s.classifica.length ? conPenalita(s).classifica : null, cercato = await prova('penalità', () => cercaPenalita(s, gp, ctx));
  // Dopo una sessione si riprova ogni dieci minuti finché i suoi tempi non sono pubblicati.
  const viste = gp.sessioni.filter((x) => x.tipo !== 'gara' && Date.parse(x.fine) + MARGINE_SESSIONE <= adesso).length, riprovabile = adesso - s.previsioneProvataIl >= 10 * MINUTO;
  // La prima previsione esce la sera della gara: si rifà quando arrivano i risultati di quella gara, e comunque ogni lunedì.
  const notizia = cercato || viste > s.sessioniViste, vecchia = s.previsioneRisultati !== lunedi.firmaRisultati(s.importazione) || Date.parse(s.calcolataIl) < apre;
  if (cercato || (riprovabile && (!s.classifica.length || notizia || vecchia))) await prova('previsione', () => aggiornaPrevisione(s, gp, viste, ctx));
  if (prima && notizia && cambioRilevante(prima, conPenalita(s).classifica)) annuncia(s, 'previsione_cambiata', gp, adesso);
  if (sond.attivo(adesso)?.stato === 'aperto') annunciaUnaVolta(s, 'sondaggio_aperto', gp, adesso);
  // Aperto il nuovo sondaggio, le risposte dei weekend passati non servono più.
  if (ctx.client && !s.votiPuliti && sond.finestra(gp).apre <= adesso) await prova('voti vecchi', async () => { await ctx.dip.pulisciVoti(ctx.client, anno, gp.round); s.votiPuliti = true; });
}

// Voti di passo e gomme, stint e safety car di ogni gara nuova o corretta, una per giro.
// Dopo tre giorni OpenF1 non completa più i giri: si accetta ciò che c'è e si riprova una volta al giorno.
async function misuraGare(s, { adesso, client, dip, anno, prova }) {
  const i = s.importazione, recente = (r) => adesso - cal.fine(cal.gpPerRound(r), 'gara') < 3 * cal.GIORNO;
  const round = i.rounds.find((r) => i.misurate[r] !== i.verificate[r] && adesso - (i.misureProvate[r] ?? 0) >= (recente(r) ? cal.ORA : cal.GIORNO)); if (round === undefined) return;
  i.misureProvate[round] = adesso;
  await prova(`misure round ${round}`, async () => { await dip.salvaMisura(client, await dip.misura({ anno, gp: cal.gpPerRound(round), fonte: i.fonte, parziale: !recente(round) })); i.misurate[round] = i.verificate[round]; dati.svuota(); });
}
// Il prospetto di tutte le piste segue le gare appena entrate.
async function aggiornaProspetto(s, { adesso, client, dip, apre, prova }) {
  const p = s.prospetto, firma = lunedi.firmaMisure(s.importazione);
  if ((p.firma === firma && Date.parse(p.calcolatoIl) >= apre) || adesso - p.provatoIl < 10 * MINUTO) return;
  p.provatoIl = adesso;
  await prova('prospetto', async () => { const cambiate = await dip.prospetto(client); Object.assign(p, { firma, calcolatoIl: new Date(adesso).toISOString() }); if (cambiate) dati.svuota(); });
}
async function seguiRisultati(s, ultimo, ctx) {
  const { adesso, client, dip, anno, prova } = ctx, i = s.importazione, attesi = !(await dip.risultatiPresenti(client, anno, ultimo.round));
  if (adesso - i.provataIl >= (i.inAttesa.length ? cal.ORA : attesi ? 30 * MINUTO : cal.GIORNO)) {
    i.provataIl = adesso;
    await prova('risultati', async () => {
      const r = await dip.importa(client, anno, i); if (!r) return;
      Object.assign(i, { versione: r.versione, fonte: r.fonte, inAttesa: r.inAttesa, verificate: { ...i.verificate, ...r.verificate }, importataIl: new Date(adesso).toISOString() }); i.rounds = Object.keys(i.verificate).map(Number); dati.svuota();
      if (r.inAttesa.length) throw new Error(`in attesa della FIA, ${r.inAttesa.join('; ')}`);
    });
  }
  await misuraGare(s, ctx);
  if (!i.rounds.includes(ultimo.round)) return;
  if (i.annunciato !== ultimo.round) { i.annunciato = ultimo.round; annuncia(s, 'risultati_disponibili', ultimo, adesso); }
  if (i.wrapped !== ultimo.round && adesso >= sond.finestra(ultimo).wrapped) { i.wrapped = ultimo.round; annuncia(s, 'wrapped_pronto', ultimo, adesso); }
}

// Un passo che fallisce non ferma gli altri: l'errore resta nello stato e si riprova al giro dopo.
async function ciclo(s, { adesso = Date.now(), client = null, dip = {} } = {}) {
  const errori = [], prova = async (nome, f) => { try { return await f(); } catch (e) { errori.push(`${nome}: ${e.message}`); return null; } };
  const { data, apre } = lunedi.settimana(adesso), ctx = { adesso, client, dip: { ...predefinite, ...dip }, anno: cal.stagione(), prova, apre };
  if (client) lunedi.apri(s, { adesso, data });
  await prova('calendario', () => aggiornaCalendario(s, ctx));
  const gp = cal.prossimoGp(adesso), ultimo = cal.ultimoGp(adesso);
  if (gp) await seguiGp(s, gp, ctx); else archiviaGp(s); // finita la stagione, anche l'ultimo GP lascia la sua previsione
  if (ultimo && client) await seguiRisultati(s, ultimo, ctx);
  if (client) { await aggiornaProspetto(s, ctx); lunedi.chiudi(s, { adesso, apre, gp }); }
  if (client) await prova('notifiche', async () => { s.ultimoInviato = await ctx.dip.invia(s.eventi, s.ultimoInviato); });
  s.ultimoControlloIl = new Date(adesso).toISOString(); s.ultimoErrore = errori.length ? errori.join('; ').slice(0, 500) : null;
  return s;
}

async function esegui(alCambio) {
  const client = await require('../../config/database').getPool().connect(); let mio = false;
  try {
    mio = (await client.query('select pg_try_advisory_lock($1) mio', [LOCK])).rows[0].mio; if (!mio) return; // un'altra istanza sta già lavorando
    const prima = await statoApp.ricarica(client), s = structuredClone(prima); await ciclo(s, { client });
    if (JSON.stringify({ ...s, ultimoControlloIl: null }) === JSON.stringify({ ...prima, ultimoControlloIl: null })) await statoApp.segnaControllo(client, statoApp.CHIAVE);
    else await statoApp.scrivi(client, statoApp.CHIAVE, s);
    statoApp.imposta(s);
    const novita = (x) => JSON.stringify([x.prossimoEvento, x.calcolataIl, x.iscritti, x.importazione.verificate, x.importazione.misurate, x.prospetto.calcolatoIl]); if (novita(s) !== novita(prima)) alCambio();
    if (s.ultimoErrore) console.error('Automazione app:', s.ultimoErrore);
  } finally { if (mio) await client.query('select pg_advisory_unlock($1)', [LOCK]).catch(() => {}); client.release(); }
}
// alCambio: che cosa fare quando esce una novità (il server svuota le risposte in memoria).
function avviaAutomazioneApp({ alCambio = () => {} } = {}) {
  if (!require('../../config/ambiente').aggiornamentoGpAutomatico || !require('../../config/database').usaPostgres()) return () => {};
  let inCorso = false; const giro = async () => { if (inCorso) return; inCorso = true; try { await esegui(alCambio); } catch (e) { console.error('Automazione app non riuscita:', e.message); } finally { inCorso = false; } };
  const primo = setTimeout(giro, 45000), timer = setInterval(giro, INTERVALLO); primo.unref?.(); timer.unref?.(); return () => { clearTimeout(primo); clearInterval(timer); };
}
module.exports = { ciclo, avviaAutomazioneApp };
