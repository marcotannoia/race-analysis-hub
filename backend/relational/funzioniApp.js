// Endpoint v2 delle funzioni dell'app: ogni voce descrive parametri, risposta e servizio, e genera anche il contratto OpenAPI.
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const cachePubblica = require('../middleware/cachePubblica');
const ambiente = require('../config/ambiente');
const { LINGUE_SUPPORTATE, linguaSupportata } = require('../i18n/lingue');
const { ErroreApp } = require('../services/app/errore');
const s = (n) => require(`../services/app/${n}`); // caricamento alla prima richiesta
const SLUG = '^[a-z0-9_-]{1,60}$', ANNO = { tipo: 'intero', min: 1950, max: 2100, descrizione: 'Stagione' }, ROUND = { tipo: 'intero', min: 1, max: 30, descrizione: 'Round della stagione' };
const pista = { schema: SLUG, descrizione: 'Identificativo della pista, per esempio monza' }, pilota = { schema: SLUG, descrizione: 'Slug del pilota, per esempio leclerc' };
const stagione = async (q) => q.anno ?? s('dati').ultimaStagione();

// Ogni voce: percorso, titolo, parametri ammessi, campi sempre presenti nella risposta e servizio che risponde (percorso + query, lingua).
// `dinamica`: la risposta cambia di minuto in minuto e resta in memoria solo per poco.
const VOCI = [
  { percorso: '/calendario', titolo: 'Calendario 2027, conto alla rovescia e stato invernale', campi: ['anno', 'inverno', 'prossimaSessione', 'prossimoGp', 'gare', 'piloti'], dinamica: true,
    rispondi: (q, l) => s('calendario').calendario(l) },
  { percorso: '/calendario/favorevole', titolo: 'Chi ha le piste migliori nelle prossime gare', parametri: { gare: { tipo: 'intero', min: 1, max: 24, descrizione: 'Quante gare guardare, 5 se assente' }, pilota, scuderia: { schema: SLUG, descrizione: 'Slug della scuderia' } }, campi: ['prossimeGare', 'piloti', 'scuderie'],
    rispondi: (q, l) => s('previsioni').favorevole(q, l) },
  { percorso: '/sessioni/:round/:sessione', titolo: 'Classifica di una sessione conclusa: libere, qualifiche, sprint e gara', parametri: { round: ROUND, sessione: { valori: Object.values(require('../services/app/calendario').TIPI), descrizione: 'Sessione del weekend' } }, campi: ['gp', 'sessione', 'stato', 'classifica'], dinamica: true,
    rispondi: (q, l) => s('risultatiSessione').risultati(q.round, q.sessione, l) },
  { percorso: '/piste', titolo: 'Le 24 piste della stagione', campi: ['piste'],
    rispondi: async (q, l) => ({ piste: await s('circuiti').elenco(l) }) },
  { percorso: '/piste/:circuitoId', titolo: 'Pagina di una pista: safety car, peso della qualifica, sorpassi, piste simili, prospetto', parametri: { circuitoId: pista }, campi: ['circuitoId', 'neutralizzazioni', 'qualifica', 'strategie', 'pisteSimili', 'alboDOro', 'prospetto'],
    rispondi: (q, l) => s('circuiti').scheda(q.circuitoId, l) },
  { percorso: '/piste/:circuitoId/gomme', titolo: 'Durata e degrado delle gomme su una pista', parametri: { circuitoId: pista, anno: ANNO }, campi: ['circuitoId', 'anni', 'mescole', 'set'],
    rispondi: (q) => s('circuiti').gomme(s('circuiti').richiedi(q.circuitoId), q.anno) },
  { percorso: '/piste/:circuitoId/strategie', titolo: 'Strategia gomme più probabile', parametri: { circuitoId: pista }, campi: ['circuitoId', 'disponibile', 'piuProbabile', 'alternative', 'campione'],
    rispondi: (q) => s('circuiti').strategie(s('circuiti').richiedi(q.circuitoId)) },
  { percorso: '/archivio/gare', titolo: 'Gare di una stagione passata con il podio', parametri: { anno: ANNO }, campi: ['anno', 'gare'],
    rispondi: async (q, l) => { const anno = await stagione(q); return { anno, gare: await s('archivio').elencoArchivio(anno, l) }; } },
  { percorso: '/archivio/gare/:anno/:round', titolo: 'Una gara passata: risultati, qualifica, sprint, gomme e voti', parametri: { anno: ANNO, round: ROUND }, campi: ['anno', 'round', 'gara', 'qualifica', 'sprint'],
    rispondi: (q, l) => s('archivio').garaArchivio(q.anno, q.round, l) },
  { percorso: '/piloti/:pilotaSlug/pagelle', titolo: 'Voti gara per gara, dal 2023', parametri: { pilotaSlug: pilota, anno: ANNO }, campi: ['pilota', 'anno', 'media', 'gare'],
    rispondi: async (q, l) => s('pagelle').pagelle(q.pilotaSlug, await stagione(q), l) },
  { percorso: '/piloti/:pilotaSlug/piste', titolo: 'Piste dove rende più o meno del solito, con le piste simili', parametri: { pilotaSlug: pilota }, campi: ['pilota', 'migliori', 'peggiori', 'tutte', 'guardaAnche'],
    rispondi: (q, l) => s('pisteAdatte').piste(q.pilotaSlug, l) },
  { percorso: '/piloti/:pilotaSlug/carriera', titolo: 'Carriera, record e prossimi traguardi', parametri: { pilotaSlug: pilota }, campi: ['pilota', 'totali', 'stagioni', 'traguardi', 'primati'],
    rispondi: (q, l) => s('carriera').carriera(q.pilotaSlug, l) },
  { percorso: '/traguardi', titolo: 'Traguardi vicini di tutti i piloti', campi: ['traguardi'],
    rispondi: async () => ({ traguardi: await s('carriera').prossimiTraguardi() }) },
  { percorso: '/accadde-oggi', titolo: 'Vittorie e nascite nello stesso giorno', parametri: { giorno: { schema: '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$', descrizione: 'Mese e giorno MM-GG; oggi in Italia se assente' } }, campi: ['giorno', 'eventi'],
    rispondi: (q, l) => s('archivio').accaddeOggi(q.giorno ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).slice(5), l) },
  { percorso: '/statistiche/affidabilita', titolo: 'Ritiri e cause per scuderia e pilota', parametri: { anno: ANNO }, campi: ['anno', 'scuderie', 'piloti'],
    rispondi: async (q) => s('statistiche').affidabilita(await stagione(q)) },
  { percorso: '/statistiche/pit-stop', titolo: 'Classifica delle soste per scuderia', parametri: { anno: ANNO }, campi: ['anno', 'unita', 'classifica'],
    rispondi: async (q, l) => s('statistiche').pitStop(await stagione(q), l) },
  { percorso: '/statistiche/rimonte', titolo: 'Posizioni guadagnate dalla griglia al traguardo', parametri: { anno: ANNO }, campi: ['anno', 'classifica'],
    rispondi: async (q) => s('statistiche').rimonte(await stagione(q)) },
  { percorso: '/statistiche/parita-di-auto', titolo: 'Valore dei piloti a parità di vettura', parametri: { periodo: { valori: ['attuale', 'storica'], descrizione: 'attuale se assente' } }, campi: ['periodo', 'anni', 'classifica'],
    rispondi: (q, l) => s('statistiche').paritaAuto(q.periodo ?? 'attuale', l) },
  { percorso: '/statistiche/sorprese', titolo: 'Chi ha fatto meglio o peggio della previsione', parametri: { anno: ANNO, round: ROUND }, campi: ['anno', 'sorprese', 'delusioni'],
    rispondi: (q, l) => s('previsioni').sorprese(q, l) },
  { percorso: '/aggiornamenti-tecnici', titolo: 'Cronologia delle novità tecniche dichiarate alla FIA', parametri: { scuderia: { schema: SLUG, descrizione: 'Slug della scuderia' }, anno: ANNO }, campi: ['gareDocumentate', 'riepilogo', 'cronologia', 'linguaDescrizioni'],
    rispondi: (q, l) => s('aggiornamentiTecnici').aggiornamentiTecnici(q.scuderia, l, q.anno) },
  { percorso: '/previsioni/weekend', titolo: 'Previsione del prossimo GP, aggiornata da sola con sessioni e penalità', campi: ['gp', 'fase', 'aggiornataIl', 'classifica', 'sostituzioni', 'penalita', 'ricercaPenalita'], dinamica: true,
    rispondi: (q, l) => s('previsioni').weekend(l) },
  { percorso: '/previsioni/simulatore', titolo: 'Che cosa cambia con pioggia o penalità', parametri: { pioggia: { valori: ['true', 'false'], descrizione: 'false se assente' }, penalita: { schema: '^[a-z0-9_-]+:(\\d{1,2}|fondo|box)(,[a-z0-9_-]+:(\\d{1,2}|fondo|box)){0,5}$', descrizione: 'Posti in griglia per pilota, per esempio leclerc:5,norris:fondo,russell:box' } }, campi: ['gp', 'scenario', 'classifica', 'metodo'], dinamica: true,
    rispondi: (q, l) => s('previsioni').simulatore({ pioggia: q.pioggia === 'true', penalita: q.penalita }, l) },
  { percorso: '/previsioni/campionato', titolo: 'Simulazione del campionato e chi può ancora vincere', campi: ['anno', 'gareRestanti', 'piloti', 'scuderie', 'simulazioni'],
    rispondi: (q, l) => s('previsioni').campionato(l) },
  { percorso: '/previsioni/consigli', titolo: 'Scelte sicure, azzardi e piloti da evitare', campi: ['gp', 'sicuri', 'azzardi', 'daEvitare'],
    rispondi: (q, l) => s('previsioni').consigli(l) },
  { percorso: '/sondaggio', titolo: 'Domande del sondaggio del weekend', campi: ['gp', 'stato', 'apreIl', 'chiudeIl', 'domande', 'opzioni'], dinamica: true,
    rispondi: (q, l) => s('sondaggio').sondaggio(l) },
  { percorso: '/wrapped', titolo: 'Riepilogo del weekend da pubblicare il lunedì', parametri: { round: ROUND }, campi: ['gp', 'partecipanti', 'domande', 'podio', 'condivisione'],
    rispondi: (q, l) => s('sondaggio').wrapped(q, l) },
  { percorso: '/widget', titolo: 'Dati compatti per widget, Apple Watch, Siri e schermata di blocco', parametri: { pilota }, campi: ['prossimoGp', 'prossimaSessione', 'primi', 'pilota', 'frasi'], dinamica: true,
    rispondi: (q, l) => s('contenuti').widget(q.pilota, l) },
  { percorso: '/per-te', titolo: 'Home costruita sui piloti preferiti', parametri: { piloti: { schema: '^[a-z0-9_-]+(,[a-z0-9_-]+){0,5}$', obbligatorio: true, descrizione: 'Da 1 a 6 slug separati da virgola' }, anno: ANNO }, campi: ['prossimoGp', 'piloti'], dinamica: true,
    rispondi: (q, l) => s('contenuti').perTe(q.piloti, l, q.anno) },
  { percorso: '/confronti/multiplo', titolo: 'Confronto fra due, tre o quattro piloti', parametri: { piloti: { schema: '^[a-z0-9_-]+(,[a-z0-9_-]+){1,3}$', obbligatorio: true, descrizione: 'Da 2 a 4 slug separati da virgola' }, anno: ANNO }, campi: ['piloti', 'migliori'],
    rispondi: (q, l) => s('contenuti').confronto(q.piloti, l, q.anno) },
  { percorso: '/glossario', titolo: 'Parole della Formula 1 spiegate', campi: ['voci'],
    rispondi: (q, l) => ({ voci: require('../i18n/app').glossario(l) }) },
  { percorso: '/eventi', titolo: 'Novità in ordine: penalità, qualifica, previsione, risultati, sondaggio', parametri: { dopo: { tipo: 'intero', min: 0, max: 1e9, descrizione: 'Ultimo id già letto; 0 se assente' } }, campi: ['ultimoId', 'eventi'], dinamica: true,
    rispondi: (q, l) => s('contenuti').eventi(q.dopo ?? 0, l) },
  { percorso: '/automazione/weekend', titolo: 'Stato di ricerche, previsione, risultati e controllo del lunedì', campi: ['ricerche', 'previsioneCalcolataIl', 'controlloLunedi', 'inErrore'], dinamica: true,
    rispondi: () => s('contenuti').automazione() },
];
// Percorsi legati a una persona, mai in cache, con le scritture che accettano: tutti gli altri restano di sola lettura.
const PERSONALI = Object.freeze({ '/sondaggio/voto': ['POST', 'DELETE'], '/dispositivi': ['POST', 'DELETE'], '/wrapped/personale': [] });

const cache = cachePubblica({ secondiBrowser: 60, secondiCondivisi: ambiente.durataCacheApi, massimoVoci: ambiente.massimoVociCacheApi, percorsiDinamici: VOCI.filter((v) => v.dinamica).map((v) => v.percorso) });

function leggiParametri(regole = {}, req) {
  const out = {}, nomi = [...Object.keys(regole), 'lingua'];
  if (Object.keys(req.query).some((k) => !nomi.includes(k) || Object.hasOwn(req.params, k))) throw new ErroreApp(400, 'PARAMETRO_NON_VALIDO');
  for (const [k, r] of Object.entries(regole)) {
    const v = req.params[k] ?? req.query[k];
    if (v === undefined) { if (r.obbligatorio) throw new ErroreApp(400, 'PARAMETRO_MANCANTE'); continue; }
    if (typeof v !== 'string' || v.length > 400) throw new ErroreApp(400, 'PARAMETRO_NON_VALIDO');
    if (r.tipo === 'intero') { const n = Number(v); if (!/^\d{1,10}$/.test(v) || n < r.min || n > r.max) throw new ErroreApp(400, 'PARAMETRO_NON_VALIDO'); out[k] = n; continue; }
    if (r.valori ? !r.valori.includes(v) : !new RegExp(r.schema, 'u').test(v)) throw new ErroreApp(400, 'PARAMETRO_NON_VALIDO');
    out[k] = v;
  }
  return out;
}
function rispondiErrore(e, req, res, next) {
  if (res.headersSent) return next(e);
  const corpo = e.type === 'entity.parse.failed' || e.type === 'entity.too.large' ? new ErroreApp(e.type === 'entity.too.large' ? 413 : 400, 'CORPO_NON_VALIDO') : e;
  if (corpo instanceof ErroreApp) return res.status(corpo.stato).set('Cache-Control', 'no-store').json({ errore: corpo.codice });
  if (e.code === '42P01' || e.code === '3F000') return res.status(503).set('Cache-Control', 'no-store').json({ errore: 'FUNZIONE_NON_ATTIVA' }); // tabelle non ancora create
  console.error('Funzioni app:', e.message); next(e);
}
function creaRouterFunzioni() {
  const router = express.Router(), corpo = express.json({ limit: '4kb', strict: true }), personali = express.Router();
  const freno = rateLimit({ windowMs: 15 * 60000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, handler: (req, res) => res.status(429).set('Cache-Control', 'no-store').json({ errore: 'TROPPE_RICHIESTE' }) });
  const lingua = (req, res, next) => { const l = req.query.lingua ?? 'it'; if (typeof l !== 'string' || !linguaSupportata(l)) throw new ErroreApp(400, 'LINGUA_NON_SUPPORTATA'); res.locals.lingua = l; res.set('Content-Language', l); next(); };
  const manda = (f, stato = 200) => async (req, res) => { res.status(stato).json(await f(res.locals.q, res.locals.lingua, req)); }, privato = (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };
  const solo = (regole) => (req, res, next) => { res.locals.q = leggiParametri(regole, req); next(); };
  personali.post('/sondaggio/voto', freno, lingua, solo({}), corpo, manda((q, l, req) => s('sondaggio').vota(req.body), 201));
  personali.delete('/sondaggio/voto', freno, lingua, solo({}), manda((q, l, req) => s('sondaggio').cancella(req.get('X-Partecipante'))));
  personali.get('/wrapped/personale', lingua, solo({ round: ROUND }), manda((q, l, req) => s('sondaggio').personale(req.get('X-Partecipante'), q, l)));
  personali.post('/dispositivi', freno, lingua, solo({}), corpo, manda((q, l, req) => s('notifiche').registra(req.body), 201));
  personali.delete('/dispositivi', freno, lingua, solo({}), corpo, manda((q, l, req) => s('notifiche').rimuovi(req.body?.token)));
  router.use(Object.keys(PERSONALI), privato); router.use(personali);
  router.get('/calendario.ics', lingua, solo({ sessioni: { valori: ['tutte', 'principali'] } }), (req, res) => res.set({ 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="formula1.ics"', 'Cache-Control': 'public, max-age=3600' }).send(s('calendario').ics(res.locals.lingua, { solo: res.locals.q.sessioni === 'principali' ? ['qualifica', 'sprint', 'gara'] : null })));
  // I parametri si controllano prima della cache: una richiesta sbagliata non occupa memoria.
  for (const v of VOCI) router.get(v.percorso, lingua, solo(v.parametri), cache, manda(v.rispondi));
  router.use(rispondiErrore);
  return router;
}
const scritturaConsentita = (percorso, metodo) => PERSONALI[percorso.replace(/\/$/, '')]?.includes(metodo) ?? false;

// Codice d'errore 404 da mostrare come esempio, secondo il gruppo di percorsi; gli altri gruppi non ne hanno uno tipico.
const ASSENTI = { archivio: 'STAGIONE_NON_DISPONIBILE', statistiche: 'STAGIONE_NON_DISPONIBILE', 'aggiornamenti-tecnici': 'SCUDERIA_NON_TROVATA', sessioni: 'SESSIONE_NON_TROVATA', piste: 'CIRCUITO_NON_TROVATO', piloti: 'PILOTA_NON_TROVATO', previsioni: 'PREVISIONE_NON_DISPONIBILE', sondaggio: 'SONDAGGIO_NON_DISPONIBILE', wrapped: 'WRAPPED_NON_DISPONIBILE' };
const LINGUA = { name: 'lingua', in: 'query', schema: { type: 'string', enum: Object.keys(LINGUE_SUPPORTATE), default: 'it' } }, errore = (description, codice) => ({ description, content: { 'application/json': { schema: { $ref: '#/components/schemas/ErroreBreve' }, ...(codice ? { example: { errore: codice } } : {}) } } });
const NON_VALIDI = errore('Parametri non validi', 'PARAMETRO_NON_VALIDO'), ERRORI = { 400: NON_VALIDI, 503: errore('Database non disponibile (SUPABASE_NON_DISPONIBILE) o tabelle della funzione assenti (FUNZIONE_NON_ATTIVA)', 'FUNZIONE_NON_ATTIVA') };
const param = (k, r, dove) => ({ name: k, in: dove, ...(dove === 'path' || r.obbligatorio ? { required: true } : {}), ...(r.descrizione ? { description: r.descrizione } : {}), schema: r.tipo === 'intero' ? { type: 'integer', minimum: r.min, maximum: r.max } : r.valori ? { type: 'string', enum: r.valori } : { type: 'string', pattern: r.schema } });
const json = (schema) => ({ content: { 'application/json': { schema } } }), id = (p) => `${p.replace(/:/g, '').replace(/[^A-Za-z]+(.)?/g, (_, c) => (c ? `_${c}` : '')).replace(/^_/, '')}_v2`;
// Contratto di una voce di sola lettura; lo usano anche le API MotoGP.
function descriviVoce({ percorso: p, titolo, parametri: regole = {}, campi }, { base = '', etichetta = 'Funzioni app', assenti = ASSENTI, tipo = null } = {}) {
  const inPath = new Set([...p.matchAll(/:([A-Za-z]+)/g)].map((m) => m[1])), corpo = tipo ? { content: { [tipo]: { schema: { type: 'string' } } } } : json({ type: 'object', required: campi, properties: Object.fromEntries(campi.map((c) => [c, {}])) });
  return { [`/api/v2${base}${p.replace(/:([A-Za-z]+)/g, '{$1}')}`]: { get: { operationId: id(base + p), tags: [etichetta], summary: titolo, parameters: [...Object.entries(regole).map(([k, r]) => param(k, r, inPath.has(k) ? 'path' : 'query')), LINGUA], responses: { 200: { description: titolo, ...corpo }, 304: { description: 'La copia indicata con If-None-Match è ancora valida' }, 404: errore('Dato non ancora disponibile o inesistente', assenti[p.split('/')[1]]), 429: { description: 'Oltre 1000 richieste in 15 minuti dallo stesso indirizzo' }, ...ERRORI } } } };
}
function contratto() {
  const linguaP = LINGUA, errori = ERRORI, paths = Object.assign({}, ...VOCI.map((v) => descriviVoce(v)));
  const partecipante = { name: 'X-Partecipante', in: 'header', required: true, description: 'UUID v4 casuale creato dall\'app sul dispositivo', schema: { type: 'string', format: 'uuid' } }, slug = { type: 'string', pattern: SLUG }, { ARGOMENTI } = require('../services/app/notifiche'), { slugNoti } = require('../services/app/iscritti'), { FASCE_RITIRI } = require('../i18n/app'), { DOMANDE } = require('../services/app/sondaggio');
  const risposta = ({ tipo, risposte: n }) => { const una = tipo === 'fascia' ? { type: 'string', enum: Object.keys(FASCE_RITIRI) } : slug; return n > 1 ? { type: 'array', items: una, minItems: n, maxItems: n, uniqueItems: true } : una; };
  const risposte = { type: 'object', minProperties: 1, additionalProperties: false, properties: Object.fromEntries(Object.entries(DOMANDE).map(([k, d]) => [k, risposta(d)])) }, ok = (d) => ({ description: d, ...json({ type: 'object' }) }), limite = { 429: errore('Oltre 30 scritture in 15 minuti dallo stesso indirizzo', 'TROPPE_RICHIESTE') };
  paths['/api/v2/sondaggio/voto'] = { post: { operationId: 'vota_sondaggio_v2', tags: ['Funzioni app'], summary: 'Invia o modifica le risposte finché il sondaggio è aperto', requestBody: { required: true, ...json({ type: 'object', required: ['partecipante', 'risposte'], additionalProperties: false, properties: { partecipante: { type: 'string', format: 'uuid' }, risposte } }) }, responses: { 201: ok('Voto registrato'), 409: errore('Sondaggio chiuso', 'SONDAGGIO_CHIUSO'), ...limite, ...errori } },
    delete: { operationId: 'cancella_voti_v2', tags: ['Funzioni app'], summary: 'Cancella tutti i voti del partecipante', parameters: [partecipante], responses: { 200: ok('Voti cancellati'), ...limite, ...errori } } };
  paths['/api/v2/wrapped/personale'] = { get: { operationId: 'wrapped_personale_v2', tags: ['Funzioni app'], summary: 'Punteggio personale del weekend', parameters: [partecipante, param('round', ROUND, 'query'), linguaP], responses: { 200: ok('Risultato personale'), 404: errore('Voto o risultati assenti', 'VOTO_NON_TROVATO'), ...errori } } };
  paths['/api/v2/dispositivi'] = { post: { operationId: 'registra_dispositivo_v2', tags: ['Funzioni app'], summary: 'Iscrive un iPhone alle notifiche', requestBody: { required: true, ...json({ type: 'object', required: ['token'], additionalProperties: false, properties: { token: { type: 'string', pattern: '^[0-9A-Fa-f]{64,200}$' }, ambiente: { type: 'string', enum: ['produzione', 'sviluppo'] }, lingua: linguaP.schema, preferiti: { type: 'array', items: slug, maxItems: slugNoti().length }, argomenti: { type: 'array', items: { type: 'string', enum: ARGOMENTI } } } }) }, responses: { 201: ok('Dispositivo iscritto'), ...limite, ...errori } },
    delete: { operationId: 'rimuovi_dispositivo_v2', tags: ['Funzioni app'], summary: 'Toglie un iPhone dalle notifiche', requestBody: { required: true, ...json({ type: 'object', required: ['token'], properties: { token: { type: 'string' } } }) }, responses: { 200: ok('Dispositivo rimosso'), ...limite, ...errori } } };
  paths['/api/v2/calendario.ics'] = { get: { operationId: 'calendario_ics_v2', tags: ['Funzioni app'], summary: 'Calendario da aggiungere al telefono', parameters: [param('sessioni', { valori: ['tutte', 'principali'] }, 'query'), linguaP], responses: { 200: { description: 'File iCalendar', content: { 'text/calendar': { schema: { type: 'string' } } } }, 400: NON_VALIDI } } };
  return paths;
}
module.exports = { creaRouterFunzioni, contratto, leggiParametri, rispondiErrore, descriviVoce, scritturaConsentita, percorsiPersonali: Object.keys(PERSONALI), percorsiFunzioni: [...VOCI.map((v) => v.percorso), '/calendario.ics', ...Object.keys(PERSONALI)], VOCI, svuotaCache: () => { cache.svuota(); } };
