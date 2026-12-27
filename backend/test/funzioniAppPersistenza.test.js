const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http2 = require('node:http2'), { generateKeyPairSync } = require('node:crypto');
const express = require('express'); const { PGlite } = require('@electric-sql/pglite');
const database = require('../config/database'), dati = require('../services/app/dati'), cal = require('../services/app/calendario'), notifiche = require('../services/app/notifiche'), sondaggio = require('../services/app/sondaggio'), importa = require('../services/app/importaStagione');
const { creaRouterFunzioni, scritturaConsentita, contratto, percorsiFunzioni, VOCI } = require('../relational/funzioniApp');
const MIGRAZIONI = path.join(__dirname, '../../supabase/migrations'), leggi = (nome) => fs.readFileSync(path.join(MIGRAZIONI, fs.readdirSync(MIGRAZIONI).find((f) => f.includes(nome))), 'utf8');
const IO = '11111111-1111-4111-8111-111111111111', ALTRO = '22222222-2222-4222-8222-222222222222', GIOVEDI = Date.parse('2027-03-11T10:00:00Z'), MARTEDI = Date.parse('2027-03-16T10:00:00Z');

async function banco(prepara) {
  const db = new PGlite(); await db.exec('create role anon;create role authenticated;'); if (prepara) await prepara(db); const getPool = database.getPool; database.getPool = () => ({ query: (s, v) => db.query(s, v) }); dati.svuota();
  const app = express(); app.use('/api/v2', creaRouterFunzioni()); const srv = app.listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
  const chiama = async (metodo, url, { corpo, testata } = {}) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/v2${url}`, { method: metodo, headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(testata || {}) }, body: corpo ? (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) : undefined }); return { stato: r.status, json: await r.json().catch(() => null), cache: r.headers.get('cache-control') }; };
  return { db, chiama, chiudi: async () => { srv.closeAllConnections(); srv.close(); database.getPool = getPool; dati.svuota(); await db.close(); } };
}
const F1DB = async (db) => db.exec(`create schema f1db;create schema catalog;create table f1db.country(id text primary key,alpha2_code text,alpha3_code text);create table f1db.driver(id text primary key,name text,last_name text,abbreviation text,permanent_number text,nationality_country_id text);create table f1db.constructor(id text primary key,name text);create table catalog.driver(id int,slug text,name text,f1db_driver_id text,code text,car_number text,nationality_iso2 text,nationality_iso3 text);create table catalog.team(id int,slug text,name text,colour text,f1db_constructor_id text,abbreviation text);
 create table f1db.circuit(id text primary key,name text);create table f1db.grand_prix(id text primary key,name text);create table f1db.race(id int primary key,year int,round int,date date,official_name text,circuit_id text,laps int,sprint_race_date date,grand_prix_id text);
 create table f1db.race_data(race_id int,type text,position_display_order int,driver_id text,constructor_id text,position_number int,position_text text,race_laps int,race_time text,race_gap text,race_points numeric,race_reason_retired text,race_grid_position_number int,race_grid_position_text text,race_pit_stops int,race_time_penalty text,race_fastest_lap boolean,qualifying_q1 text,qualifying_q2 text,qualifying_q3 text,qualifying_time text);`);

test('migrazione: tabelle chiuse al pubblico e vincoli attivi', async () => {
  const b = await banco((db) => db.exec(leggi('app_survey_and_devices')));
  try {
    await assert.rejects(b.db.query("insert into app.survey_vote values(2027,1,$1,'[]')", [IO])); await assert.rejects(b.db.query("insert into app.device(token,environment,language) values('corto','produzione','it')"));
    await b.db.query("insert into app.survey_vote(season,round,participant,answers) values(2027,1,$1,'{}')", [IO]);
    await b.db.exec('set role anon'); await assert.rejects(b.db.query('select * from app.survey_vote')); await b.db.exec('reset role;grant usage on schema app to anon;grant select on app.survey_vote to anon;set role anon'); assert.equal((await b.db.query('select * from app.survey_vote')).rows.length, 0, 'la RLS protegge anche dopo un GRANT per errore'); await b.db.exec('reset role');
  } finally { await b.chiudi(); }
});

test('sondaggio e wrapped: voto, modifica, chiusura, punteggi e risultato personale mai in cache', async (t) => {
  cal.imposta(require('../data/sessioni-2027.json')); t.mock.timers.enable({ apis: ['Date'], now: GIOVEDI });
  const b = await banco(async (db) => { await F1DB(db); await db.exec(leggi('app_survey_and_devices')); const g = [['max-verstappen', 'red-bull', 'max_verstappen'], ['lando-norris', 'mclaren', 'norris'], ['charles-leclerc', 'ferrari', 'leclerc'], ['george-russell', 'mercedes', 'russell']];
    await db.exec("insert into f1db.circuit values('bahrain','B');insert into f1db.grand_prix values('bahrain','Bahrain');insert into f1db.race values(1200,2027,1,'2027-03-14','x','bahrain',57,null,'bahrain')");
    for (const [i, [p, s, slug]] of g.entries()) { await db.query('insert into f1db.driver values($1,$1,$1,$2)', [p, p.slice(0, 3)]); await db.query('insert into f1db.constructor values($1,$1)', [s]); await db.query('insert into catalog.driver values($1,$2,$2,$3)', [i, slug, p]); await db.query('insert into catalog.team values($1,$2,$2,null,$3)', [i, s.replace('-', '_'), s]);
      await db.query("insert into f1db.race_data(race_id,type,position_display_order,driver_id,constructor_id,position_number,position_text,race_points,race_grid_position_number,race_reason_retired) values(1200,'RACE_RESULT',$1,$2,$3,$4,$5,$6,$7,$8)", [i + 1, p, s, i < 3 ? i + 1 : null, i < 3 ? String(i + 1) : 'DNF', [25, 18, 15, 0][i], [2, 1, 9, 4][i], i < 3 ? null : 'Engine']);
      await db.query("insert into f1db.race_data(race_id,type,position_display_order,driver_id,constructor_id,position_number,position_text) values(1200,'QUALIFYING_RESULT',$1,$2,$3,$4,$5)", [i + 1, p, s, [2, 1, 3, 4][i], '1']); } });
  try {
    const voto = (partecipante, risposte) => b.chiama('POST', '/sondaggio/voto', { corpo: { partecipante, risposte } }), giuste = { pole: 'norris', vincitore: 'max_verstappen', podio: ['leclerc', 'max_verstappen', 'norris'], scuderia: 'red_bull', rimonta: 'leclerc', ritiri: '0-1' };
    const s = await b.chiama('GET', '/sondaggio?lingua=en'); assert.equal(s.stato, 200); assert.equal(s.json.stato, 'aperto'); assert.equal(s.json.domande.length, 6); assert.equal(s.json.opzioni.pilota.length, 22);
    assert.equal((await voto(IO, { pole: 'russell' })).stato, 201); const v = await voto(IO, giuste); assert.equal(v.stato, 201); assert.equal(v.cache, 'no-store'); assert.equal((await voto(ALTRO, { vincitore: 'norris', podio: ['norris', 'russell', 'max_verstappen'] })).stato, 201);
    assert.equal((await b.db.query('select count(*)::int n from app.survey_vote')).rows[0].n, 2, 'un nuovo invio sostituisce il voto');
    for (const [corpo, stato] of [[{ partecipante: 'io', risposte: giuste }, 400], [{ partecipante: IO, risposte: { pole: 'hamiltom' } }, 400], [{ partecipante: IO, risposte: { podio: ['norris', 'norris', 'leclerc'] } }, 400], [{ partecipante: IO, risposte: { nome: 'x' } }, 400], ['{', 400], [{ partecipante: IO, risposte: giuste, x: 'y'.repeat(5000) }, 413]]) assert.equal((await b.chiama('POST', '/sondaggio/voto', { corpo })).stato, stato, JSON.stringify(corpo).slice(0, 80));
    assert.equal((await b.chiama('GET', '/wrapped')).stato, 404, 'prima del lunedì il wrapped non esce');
    t.mock.timers.setTime(MARTEDI); dati.svuota(); // si riparte con la memoria vuota, come dopo dieci minuti
    assert.equal((await voto(IO, giuste)).stato, 409, 'il sondaggio del GP seguente apre solo giovedì');
    const w = await b.chiama('GET', '/wrapped?round=1'); assert.equal(w.stato, 200, JSON.stringify(w.json)); assert.equal(w.json.partecipanti, 2); assert.equal(w.json.punteggioMigliore, 55); assert.equal(w.json.punteggioMedio, 32.5); assert.equal(w.json.domande.find((d) => d.id === 'vincitore').hannoIndovinatoPercentuale, 50); assert.ok(w.json.condivisione.testo); assert.ok(!JSON.stringify(w.json).includes(IO));
    assert.deepEqual((await require('../services/app/pisteAdatte').scartiPiste()).map((r) => r.circuitId ?? r.pista ?? 'bahrain').filter((x) => x !== 'bahrain'), [], 'gli scarti per pista si calcolano dai risultati salvati');
    const io = await b.chiama('GET', '/wrapped/personale?round=1', { testata: { 'X-Partecipante': IO } }), altro = await b.chiama('GET', '/wrapped/personale?round=1', { testata: { 'X-Partecipante': ALTRO } });
    assert.deepEqual([io.json.punti, io.json.posizione, io.cache], [55, 1, 'no-store']); assert.deepEqual([altro.json.punti, altro.json.posizione], [10, 2]);
    assert.equal((await b.chiama('GET', '/wrapped/personale?round=1')).stato, 400); assert.equal((await b.chiama('GET', '/wrapped/personale?round=1', { testata: { 'X-Partecipante': IO.replace('1', '3') } })).stato, 404);
    // Con il sondaggio successivo le risposte vecchie spariscono e il wrapped si chiude; quelle nuove restano.
    await b.db.query("insert into app.survey_vote(season,round,participant,answers) values(2027,2,$1,'{}')", [ALTRO]); await sondaggio.pulisciVoti(b.db, 2027, 1);
    assert.deepEqual((await b.db.query('select season,round from app.survey_vote order by 1,2')).rows.map((r) => `${r.season}/${r.round}`), ['2027/1', '2027/1', '2027/2'], 'il GP in corso non si tocca');
    assert.equal((await b.chiama('DELETE', '/sondaggio/voto', { testata: { 'X-Partecipante': IO } })).json.cancellati, 1); assert.equal((await b.chiama('GET', '/wrapped/personale?round=1', { testata: { 'X-Partecipante': IO } })).stato, 404);
    t.mock.timers.setTime(sondaggio.finestra(cal.gpPerRound(2)).apre); dati.svuota(); await sondaggio.pulisciVoti(b.db, 2027, 2);
    assert.deepEqual((await b.db.query('select round from app.survey_vote')).rows, [{ round: 2 }]); assert.equal((await b.chiama('GET', '/wrapped?round=1')).stato, 404, 'senza risposte il wrapped non mostra zeri');
  } finally { await b.chiudi(); }
});

test('senza le tabelle le scritture rispondono 503 chiaro; parametri e metodi controllati', async (t) => {
  cal.imposta(require('../data/sessioni-2027.json')); t.mock.timers.enable({ apis: ['Date'], now: GIOVEDI }); const b = await banco();
  try {
    const r = await b.chiama('POST', '/dispositivi', { corpo: { token: 'a'.repeat(64) } }); assert.deepEqual([r.stato, r.json.errore], [503, 'FUNZIONE_NON_ATTIVA']);
    assert.equal((await b.chiama('GET', '/glossario?lingua=en')).json.voci.length, 24);
    for (const u of ['/glossario?lingua=xx', '/glossario?x=1', '/eventi?dopo=-1', '/piste/Monza!', '/per-te', '/confronti/multiplo?piloti=norris', '/previsioni/simulatore?penalita=norris:x', '/accadde-oggi?giorno=13-40', '/eventi?dopo=1&dopo=2']) assert.equal((await b.chiama('GET', u)).stato, 400, u);
    assert.equal(scritturaConsentita('/sondaggio/voto', 'POST'), true); assert.equal(scritturaConsentita('/sondaggio/voto', 'PUT'), false); assert.equal(scritturaConsentita('/calendario', 'POST'), false);
  } finally { await b.chiudi(); }
});

test('contratto: un percorso documentato per ogni servizio, identificativi unici', () => {
  const c = contratto(), attesi = percorsiFunzioni.map((p) => `/api/v2${p.replace(/:([A-Za-z]+)/g, '{$1}')}`); assert.deepEqual(Object.keys(c).sort(), attesi.sort());
  const id = Object.values(c).flatMap((x) => Object.values(x).map((o) => o.operationId)); assert.equal(new Set(id).size, id.length); assert.equal(new Set(VOCI.map((v) => v.percorso)).size, VOCI.length);
});

test('notifiche: iscrizione, filtri e invio reale a un server HTTP/2 locale', async () => {
  const b = await banco((db) => db.exec(leggi('app_survey_and_devices'))), t = (x) => x.repeat(64), ricevute = [];
  const srv = http2.createServer(); srv.on('stream', (s, h) => { let corpo = ''; s.on('data', (d) => { corpo += d; }); s.on('end', () => { ricevute.push([h[':path'].split('/').at(-1)[0], JSON.parse(corpo), h.authorization]); s.respond({ ':status': h[':path'].includes('ccc') ? 410 : 200 }); s.end(); }); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), env = { APNS_KEY_P8: privateKey.export({ type: 'pkcs8', format: 'pem' }), APNS_KEY_ID: 'K', APNS_TEAM_ID: 'T', APNS_TOPIC: 'x' };
  try {
    for (const corpo of [{ token: t('A'), lingua: 'en', preferiti: ['norris'] }, { token: t('b'), preferiti: ['leclerc'] }, { token: t('c') }, { token: t('d'), argomenti: ['risultati'] }]) assert.equal((await b.chiama('POST', '/dispositivi', { corpo })).stato, 201);
    for (const corpo of [{ token: 'x' }, { token: t('a'), preferiti: ['nessuno'] }, { token: t('a'), argomenti: ['tutto'] }]) assert.equal((await b.chiama('POST', '/dispositivi', { corpo })).stato, 400);
    const evento = { id: 7, tipo: 'penalita', pilotaSlug: 'norris', valori: { pilota: 'Norris' }, gp: { it: 'Gran Premio del Bahrein', en: 'Bahrain Grand Prix' } };
    assert.equal(await notifiche.inviaNuovi([evento], 0, { env: {} }), 7, 'senza chiave non invia'); assert.equal(ricevute.length, 0);
    assert.equal(await notifiche.inviaNuovi([evento], 0, { env, host: `http://127.0.0.1:${srv.address().port}` }), 7);
    assert.deepEqual(ricevute.map((r) => r[0]).sort(), ['a', 'c']); const en = ricevute.find((r) => r[0] === 'a'); assert.equal(en[1].aps.alert.body, 'Bahrain Grand Prix'); assert.match(en[1].aps.alert.title, /Norris/); assert.match(en[2], /^bearer .+\..+\..+$/);
    assert.deepEqual((await b.db.query('select left(token,1) t from app.device order by 1')).rows.map((r) => r.t), ['a', 'b', 'd'], 'i dispositivi scaduti sono tolti');
    assert.equal((await b.chiama('DELETE', '/dispositivi', { corpo: { token: t('a') } })).stato, 200); assert.equal((await b.db.query('select count(*)::int n from app.device')).rows[0].n, 2);
  } finally { srv.close(); await b.chiudi(); }
});

test('importazione stagione: anche le tabelle con la sola chiave, ripetibile e annullata per intero in caso di errore', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon;create role authenticated;create role service_role;'); await db.exec(leggi('bootstrap_f1db_schema'));
    const piano = { gare: [{ raceId: 1, round: 1, circuitId: 'x' }], tabelle: [['f1db.season', ['year'], [{ year: 2027 }]]] }, stagioni = async () => (await db.query('select year from f1db.season order by 1')).rows.map((r) => r.year);
    await importa.salva(db, piano); await importa.salva(db, piano); assert.deepEqual(await stagioni(), [2027]);
    await assert.rejects(importa.salva(db, { ...piano, tabelle: [['f1db.season', ['year'], [{ year: 2028 }]], ['f1db.season', ['year'], [{ anno: 1 }]]] }), /Formato F1DB cambiato/); assert.deepEqual(await stagioni(), [2027]);
  } finally { await db.close(); }
});

test('stato: si salva e si rilegge scaricandolo solo quando cambia; un giro a vuoto aggiorna solo l’ora del controllo', async () => {
  const stato = require('../services/app/stato'), db = new PGlite();
  try {
    await db.exec('create role anon;create role authenticated;create schema editorial;'); await db.exec(leggi('automatic_gp_state'));
    const scaricati = [], client = { query: async (s, v) => { const r = await db.query(s, v); if (/^select/.test(s)) scaricati.push(r.rows.filter((x) => x.status).map((x) => x.chiave).sort()); return r; } };
    await stato.scrivi(client, stato.CHIAVE, { ...stato.vuoto(), fase: 'giovedi', prossimoEvento: 7 });
    await stato.scrivi(client, stato.CHIAVE_CALENDARIO, { ...cal.corrente(), verificatoIl: '2027-01-02T03:04:05.000Z' });
    assert.equal((await stato.ricarica(client)).prossimoEvento, 7); assert.equal(cal.corrente().verificatoIl, '2027-01-02T03:04:05.000Z');
    await db.query("update editorial.automation_state set checked_at='2027-01-05T00:00:00Z'"); const letto = await stato.ricarica(client);
    assert.equal(letto.fase, 'giovedi'); assert.equal(letto.ultimoControlloIl, '2027-01-05T00:00:00.000Z');
    await stato.segnaControllo(client, stato.CHIAVE); assert.ok((await stato.ricarica(client)).ultimoControlloIl > '2026-12-01' && (await stato.ricarica(client)).ultimoControlloIl !== '2027-01-05T00:00:00.000Z');
    await stato.scrivi(client, stato.CHIAVE, { ...letto, fase: 'sabato' }); assert.equal((await stato.ricarica(client)).fase, 'sabato');
    assert.deepEqual(scaricati, [[stato.CHIAVE_CALENDARIO, stato.CHIAVE].sort(), [], [], [], [stato.CHIAVE]]);
  } finally { stato.imposta({}); cal.imposta(require('../data/sessioni-2027.json')); await db.close(); }
});
