const express = require('express');
const controller = require('../controllers/v1/apiController');
const { convalidaLingua } = require('../i18n/lingue');
const convalidaQuery = require('../middleware/convalidaQuery');
const convalidaSlug = require('../middleware/convalidaParametriSlug');
const calendario = require('../services/app/calendario');
const { ErroreApp } = require('../services/app/errore');
const { RISPOSTE } = require('../services/app/stagioneNuova');
const PRIMA_STAGIONE = 2026; // la stagione conclusa, ancora nel catalogo

// Stessi servizi e dati della v1, con indici numerici aggiuntivi nella v2.
const percorsi = [
  ['/home', 'home'],
  ['/stagione', 'stagione'],
  ['/lingue', 'elencaLingue'],
  ['/previsioni/piloti', 'classificaPrevisionale'],
  ['/classifiche/piloti', 'classificaPiloti'],
  ['/classifiche/scuderie', 'classificaScuderie'],
  ['/piloti/:pilotaSlug', 'dettaglioPilota'],
  ['/scuderie/:scuderiaSlug', 'dettaglioScuderia'],
  ['/gare/attuale', 'garaAttuale'],
  ['/gare/attuale/qualifica', 'qualificaGaraAttuale'],
  ['/gare/:garaSlug/piloti/:pilotaSlug/analisi', 'analisiPilotaPerGara'],
  ['/gare/:garaSlug/scuderie/:scuderiaSlug/analisi', 'analisiScuderiaPerGara'],
  ['/gare/:garaSlug', 'dettaglioGara'],
  ['/confronti/piloti/:primoPilotaSlug/:secondoPilotaSlug', 'confrontoPiloti'],
  ['/confronti/scuderie/:primaScuderiaSlug/:secondaScuderiaSlug', 'confrontoScuderie'],
];

function posizioneStorica(testo) {
  if (!testo) return '—';
  const posizioni = String(testo).toUpperCase().match(/\b(?:[PQ]\d+|DNF|DNS|DSQ|NC)\b/g);
  return posizioni ? posizioni.join(' / ') : '—';
}

function analisiNumerica(analisi) {
  if (!analisi) return null;
  const { pilota, scuderia, gara, valutazioni, valutazioniPerAnno, overall, fonti } = analisi;
  const edizioni = new Map();
  const annuali = analisi.datiPerAnno || {};
  const anni = new Set([...Object.keys(annuali.risultatiGara || {}), ...Object.keys(annuali.risultatiQualifica || {})]);
  for (const anno of anni) if (/^\d{4}$/.test(anno)) edizioni.set(Number(anno), {
    stagione: Number(anno),
    posizioneGara: posizioneStorica(annuali.risultatiGara?.[anno]),
    posizioneQualifica: posizioneStorica(annuali.risultatiQualifica?.[anno]),
  });
  for (const edizione of analisi.storicoEdizioni || [])
    edizioni.set(edizione.stagione, { ...edizione });
  const affidabilita = analisi.affidabilitaNumerica?.overall ?? null;
  return {
    // Conserva anche i contenuti editoriali localizzati già disponibili nella v1.
    ...analisi,
    ...(pilota ? { pilota } : {}), scuderia, gara,
    valutazioni: {...valutazioni, affidabilita}, valutazioniPerAnno, overall, fonti,
    affidabilita,
    // Il client pubblicato decodifica questo campo editoriale come String.
    // Gli indici numerici restano in affidabilita, valutazioni e recapNumerici.
    prestazioni: {...analisi.prestazioni, affidabilita: typeof analisi.prestazioni?.affidabilita==='string' ? analisi.prestazioni.affidabilita : null},
    nota_bene: analisi.notaBene ?? '',
    considerazioni_finali: analisi.considerazioniFinali ?? '',
    recapNumerici: {...analisi.recapNumerici,
      affidabilita: {...analisi.affidabilitaNumerica, valore:affidabilita},
      notaBene: {testo:analisi.notaBene ?? '',stato:'testuale'},
      considerazioniFinali: {testo:analisi.considerazioniFinali ?? '',stato:'testuale'}},
    sintesiNumerica: analisi.sintesiNumerica,
    // Le posizioni sono risultati, non punteggi: conservano l'unità originale.
    storicoEdizioni: [...edizioni.values()].sort((a,b)=>a.stagione-b.stagione),
    penalita: analisi.penalita,
    aggiornamentiInArrivo: analisi.aggiornamentiInArrivo,
    ...(analisi.aggiornamentiTecniciUfficiali ? {aggiornamentiTecniciUfficiali:analisi.aggiornamentiTecniciUfficiali} : {}),
  };
}

function presentaRisposta(dati) {
  if (Array.isArray(dati)) return dati.map(presentaRisposta);
  if (!dati || typeof dati !== 'object') return dati;
  if (Object.hasOwn(dati, 'valutazioni') && Object.hasOwn(dati, 'gara')) return analisiNumerica(dati);
  return Object.fromEntries(Object.entries(dati).map(([chiave, valore]) =>
    [chiave, presentaRisposta(valore)]));
}

// Risponde la stagione in calendario, anche senza `anno`; per la stagione conclusa (anno=2026) rispondono i servizi del catalogo.
// Chi sceglie la stagione riceve solo la classifica: i dettagli del calcolo pesano dieci volte tanto e l'app non li mostra.
function senzaCalcoli({ circuitiSimili, confrontoCircuiti, pesi, calibrazione, ...previsione }) {
  const leggera = (righe) => righe?.map(({ fattori, dettagliFattori, ...riga }) => riga);
  return { ...previsione, classifica: leggera(previsione.classifica), classificaScuderie: leggera(previsione.classificaScuderie) };
}
function scegliStagione(rispondi) {
  return async (req, res, next) => {
    const { anno } = req.query;
    if (anno === String(PRIMA_STAGIONE)) return next();
    if (anno !== undefined && anno !== String(calendario.stagione())) return res.status(404).set('Cache-Control', 'no-store').json({ errore: 'STAGIONE_NON_DISPONIBILE' });
    try { res.json(await rispondi(req.params, res.locals.lingua)); }
    catch (e) { if (e instanceof ErroreApp) return res.status(e.stato).set('Cache-Control', 'no-store').json({ errore: e.codice }); next(e); }
  };
}

function creaRouterApplicazione(controllers = {...controller,...require('./analisi')}) {
  const router = express.Router();
  router.use(convalidaLingua);
  router.use((req,res,next)=>{res.set('Content-Language',res.locals.lingua);next();});
  router.use(require('../middleware/cacheApiV1'));
  for (const [percorso, nome] of percorsi) {
    const slugs = [...percorso.matchAll(/:([A-Za-z]+)/g)].map(m => m[1]);
    const conAnno = Object.hasOwn(RISPOSTE, percorso);
    router.get(percorso, convalidaQuery('lingua', ...(conAnno ? ['anno'] : [])), convalidaSlug(...slugs), conAnno ? scegliStagione(RISPOSTE[percorso]) : (req, res, next) => next(), async (req, res, next) => {
      const json = res.json.bind(res);
      res.json = dati => json(presentaRisposta(req.query.anno && dati?.classificaPrevisionale
        ? { ...dati, classificaPrevisionale: senzaCalcoli(dati.classificaPrevisionale) } : dati));
      try { await controllers[nome](req, res); } catch (errore) { next(errore); }
    });
  }
  return router;
}

module.exports = { creaRouterApplicazione, percorsi, presentaRisposta };
