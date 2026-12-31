const test = require('node:test'); const assert = require('node:assert/strict'); const express = require('express');
const D = require('../services/motogp/dati'), testi = require('../i18n/motogp'), { LINGUE_SUPPORTATE } = require('../i18n/lingue');
const { BASE, VOCI, creaRouterMotogp, contratto, percorsiMotogp } = require('../relational/funzioniMotogp'), app_ = require('../relational/funzioniApp');
const LINGUE = Object.keys(LINGUE_SUPPORTATE), c = D.componi(D.stagioneIniziale());
const VALORI = { pilotaSlug: 'marc-marquez', circuitoId: 'mugello-circuit', anno: '2025', round: '5' }, TIPO = { '/record/:tipo': 'vittorie', '/classifiche/:tipo': 'costruttori' };
const DOMANDE = { '/confronti': 'piloti=marco-bezzecchi,pedro-acosta', '/per-te': 'piloti=marco-bezzecchi,manuel-gonzalez', '/widget': 'pilota=pedro-acosta', '/accadde-oggi': 'giorno=06-13', '/previsioni/simulatore': 'pioggia=true&penalita=marco-bezzecchi:fondo' };
const indirizzo = (p) => p.replace(/:(\w+)/g, (_, k) => (k === 'tipo' ? TIPO[p] : VALORI[k]));
let srv, base; test.before(async () => { const app = express(); app.use(BASE, creaRouterMotogp({ contesto: async () => c })); srv = app.listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r)); base = `http://127.0.0.1:${srv.address().port}${BASE}`; }); test.after(() => { srv.closeAllConnections(); srv.close(); });
const chiedi = async (p, q = '') => { const r = await fetch(`${base}${p}${q ? `?${q}` : ''}`), testo = await r.text(); let json = null; try { json = JSON.parse(testo); } catch { /* il calendario non è JSON */ } return { stato: r.status, json, testo, testate: r.headers }; };

test('ogni servizio risponde in sei lingue con i campi del contratto e senza testi mancanti', async () => {
  for (const v of VOCI) for (const lingua of LINGUE) { const r = await chiedi(indirizzo(v.percorso), [DOMANDE[v.percorso], `lingua=${lingua}`].filter(Boolean).join('&')), dove = `${v.percorso} ${lingua}`;
    assert.equal(r.stato, 200, `${dove}: ${r.testo.slice(0, 200)}`); for (const campo of v.campi) assert.ok(campo in r.json, `${dove}: manca ${campo}`); assert.doesNotMatch(r.testo, /undefined|NaN|\[object|\{[a-z]+\}/, dove); assert.equal(r.testate.get('content-language'), lingua); }
});

test('nomi dei Gran Premi e testi tradotti in ogni lingua', () => {
  const nomi = new Set(c.stagioni.flatMap((s) => s.gare.map((g) => g.nome)).concat(c.viva.calendario.map((g) => g.nome)));
  for (const n of nomi) for (const l of LINGUE) { const t = testi.nomeGp(n, l); assert.ok(t && !/undefined/.test(t), `${n} ${l}`); }
  for (const l of LINGUE) assert.equal(testi.glossario(l).length, testi.glossario('it').length); assert.notDeepEqual(testi.glossario('de'), testi.glossario('it'));
  assert.equal(testi.nomeGp('Thailand', 'it'), 'Gran Premio di Thailandia');
});

test('richieste sbagliate: errori chiari, mai un errore interno', async () => {
  for (const [p, q] of [['/calendario', 'lingua=xx'], ['/calendario', 'x=1'], ['/classifiche/marche', ''], ['/archivio/gare/2025/99', ''], ['/archivio/gare', 'anno=1900'], ['/piste/Mugello!', ''], ['/confronti', ''], ['/confronti', 'piloti=marco-bezzecchi'], ['/accadde-oggi', 'giorno=13-40'], ['/previsioni/simulatore', 'penalita=marco-bezzecchi:x'], ['/piloti', 'limite=1000'], ['/confronti', 'piloti=marco-bezzecchi,nessuno']]) assert.equal((await chiedi(p, q)).stato, 400, `${p}?${q}`);
  for (const [p, q] of [['/piloti/nessuno/carriera', ''], ['/piste/nessuna', ''], ['/archivio/gare/2025/30', ''], ['/archivio/gare', 'anno=2090'], ['/sconosciuto', '']]) { const r = await chiedi(p, q); assert.equal(r.stato, 404, `${p}?${q} ${r.testo.slice(0, 120)}`); assert.match(r.json.errore, /^[A-Z_]+$/); }
});

test('numeri di carriera uguali a quelli noti della classe regina', async () => {
  // vittorie, titoli, podi, pole
  for (const [slug, v] of Object.entries({ 'giacomo-agostini': [68, 8, 88], 'valentino-rossi': [89, 7, 199, 55], 'mick-doohan': [54, 5, 95, 58], 'jorge-lorenzo': [47, 3, 114, 43], 'casey-stoner': [38, 2, 69, 39], 'mike-hailwood': [37, 4, 48], 'dani-pedrosa': [31, 0, 112, 31], 'kevin-schwantz': [25, 1, 51, 29], 'barry-sheene': [19, 2, 40, 19] })) { const { json: j } = await chiedi(`/piloti/${slug}/carriera`), x = [j.totali.vittorie, j.titoli, j.totali.podi, j.totali.pole]; assert.deepEqual(x.slice(0, v.length), v, slug); }
  const s = (await chiedi('/stagioni')).json.stagioni, campione = (a) => s.find((x) => x.anno === a).campione.pilota.slug; assert.equal(s.length, 78); assert.deepEqual([1949, 1983, 2006, 2020, 2024, 2026].map(campione), ['leslie-graham', 'freddie-spencer', 'nicky-hayden', 'joan-mir', 'jorge-martin', 'marc-marquez']);
});

test('archivio: posizioni in ordine, punti da regolamento, totali di stagione uguali alla somma delle gare dal 1993', () => {
  for (const s of c.stagioni) { const somma = new Map(); for (const g of s.gare) { for (const k of ['gara', 'sprint']) { const v = g[k] ?? [], visti = new Set(); for (const r of v) { assert.ok(c.piloti.has(r.p), `${s.anno} ${g.sigla} ${r.p}`); assert.ok(!visti.has(r.p), `${s.anno} ${g.sigla} ${k} ${r.p} due volte`); visti.add(r.p); somma.set(r.p, (somma.get(r.p) ?? 0) + (r.punti ?? 0)); } const pos = v.filter((r) => r.pos).map((r) => r.pos); assert.deepEqual(pos, pos.toSorted((a, b) => a - b), `${s.anno} ${g.sigla}`); } assert.ok(c.circuiti.has(g.circuito)); }
    if (s.anno >= 1993) for (const x of s.piloti) assert.equal(somma.get(x.p) ?? 0, x.punti, `${s.anno} ${x.p}`); }
});

test('2027: 22 gare, 22 iscritti, regole nuove, previsione e campionato completi', async () => {
  const cal = (await chiedi('/calendario')).json; assert.equal(cal.anno, 2027); assert.equal(cal.gare.length, 22); assert.equal(cal.piloti.length, 22); assert.deepEqual([cal.gare[0].data, cal.gare.at(-1).data], ['2027-03-07', '2027-11-28']); assert.equal(cal.orariDisponibili, false);
  const reg = (await chiedi('/regolamento')).json; assert.equal(reg.cilindrataCc, 850); assert.equal(reg.puntiGara.length, 15); assert.equal(reg.puntiSprint.length, 9);
  const prev = (await chiedi('/previsioni/weekend')).json; assert.equal(prev.classifica.length, 22); assert.equal(new Set(prev.classifica.map((r) => r.pilota.slug)).size, 22); assert.equal(prev.fase, 'giovedi');
  const camp = (await chiedi('/previsioni/campionato')).json; assert.equal(camp.gareRestanti, 22); assert.equal(camp.puntiDisponibili.piloti, 22 * 37); const somma = camp.piloti.reduce((a, x) => a + (x.probabilitaTitolo ?? x.titoloPercentuale ?? 0), 0); assert.ok(somma === 0 || Math.abs(somma - 100) < 2 || Math.abs(somma - 1) < 0.02, `somma ${somma}`);
  assert.equal(camp.squadre.length, 11, 'undici squadre: i nomi con lo sponsor non le raddoppiano'); assert.ok(camp.squadre.some((x) => x.squadra.slug === 'lcr-honda'));
  const base_ = (await chiedi('/previsioni/simulatore')).json.classifica.map((r) => r.pilota.slug), fondo = (await chiedi('/previsioni/simulatore', `penalita=${base_[0]}:fondo`)).json.classifica.map((r) => r.pilota.slug); assert.ok(fondo.indexOf(base_[0]) > 0, 'partire in fondo costa posizioni');
});

test('prove, sprint più veloce, curve ufficiali e novità 2027', async () => {
  const g = (await chiedi('/archivio/gare/2025/5')).json; assert.equal(g.prove.pratica[0].posizione, 1); assert.equal(g.prove.pratica[0].distaccoMs, 0); assert.deepEqual(g.proveConfermate, ['pratica']); assert.equal(g.giroVeloceSprint.pilota.slug, 'marc-marquez'); assert.equal(g.prove.warmUp.length, 22);
  const vuota = (await chiedi('/archivio/gare/1975/3')).json; assert.equal(vuota.giroVeloceSprint, null); assert.deepEqual(Object.values(vuota.prove), [[], [], [], [], [], []]);
  for (const a of [2023, 2024, 2025]) for (const x of c.perAnno.get(a).gare) assert.ok(x.qualifica?.length >= 18, `${a} ${x.round}: qualifica mancante`);
  assert.deepEqual((await chiedi('/piste/sachsenring')).json.curve, { numero: 13, destra: 3, sinistra: 10, controllo: 'confermato' }); assert.equal((await chiedi('/piste/red-bull-ring')).json.curve, null, 'fonti discordi: nessun valore');
  assert.deepEqual((await chiedi('/calendario')).json.conferme, { calendario: 'pubblicato_modificabile', iscritti: 'provvisorio' }); assert.ok((await chiedi('/regolamento', 'anno=2027')).json.voci.some((x) => x.codice === 'formato'));
});

test('una squadra resta una sola anche quando cambia sponsor nelle pagine', async () => {
  for (const [nome, anno, atteso] of [['Castrol Honda LCR', 2026, 'LCR Honda'], ['Trackhouse MotoGP Team', 2026, 'SuperFile Trackhouse MotoGP Team'], ['Red Bull KTM Factory', 2026, 'Red Bull KTM Factory Racing'], ['Yamaha Factory Racing', 2026, 'Yamaha Factory Racing'], ['Mission Winnow Ducati', 2019, 'Ducati Team'], ['Team HRC', 2019, 'Team HRC'], ['Pro Honda LCR', 2027, 'LCR Honda'], ['Honda HRC Castrol', 2027, 'Honda HRC Castrol']]) assert.equal(c.squadraUfficiale(nome, anno).nome, atteso, `${nome} ${anno}`);
  const { json: j } = await chiedi('/statistiche/affidabilita', 'anno=2025'); assert.ok(j.squadre.length <= 14, String(j.squadre.length)); assert.equal(j.squadre.reduce((a, x) => a + x.partenze, 0), j.piloti.reduce((a, x) => a + x.partenze, 0));
});

test('calendario per il telefono valido: una voce per sprint e gara, righe corte', async () => {
  for (const l of LINGUE) { const r = await chiedi('/calendario.ics', `lingua=${l}`); assert.equal(r.stato, 200); assert.match(r.testate.get('content-type'), /text\/calendar/); assert.equal((r.testo.match(/BEGIN:VEVENT/g) ?? []).length, 44); assert.ok(r.testo.split('\r\n').every((x) => Buffer.byteLength(x) <= 75), l); assert.ok(r.testo.endsWith('END:VCALENDAR\r\n')); assert.equal(new Set(r.testo.match(/^UID:.+$/gm)).size, 44); }
});

test('contratto MotoGP completo, con identificativi diversi da quelli della Formula 1', () => {
  const doc = contratto(); assert.deepEqual(Object.keys(doc).sort(), percorsiMotogp.map((p) => `/api/v2${p.replace(/:([A-Za-z]+)/g, '{$1}')}`).sort());
  const id = [...Object.values(doc), ...Object.values(app_.contratto())].flatMap((x) => Object.values(x).map((o) => o.operationId)); assert.equal(new Set(id).size, id.length);
});

test('senza la tabella della stagione le API rispondono dal file; un altro guasto si legge nei registri', async (t) => {
  const database = require('../config/database'), prima = database.getPool, righe = t.mock.method(console, 'error', () => {}), errore = (code) => () => ({ query: async () => { throw Object.assign(new Error('x'), { code }); } });
  try { D.svuota(); database.getPool = errore('42P01'); assert.equal((await D.contesto()).viva.anno, 2027); assert.equal(righe.mock.callCount(), 0); D.svuota(); database.getPool = errore('57P01'); assert.equal((await D.contesto()).viva.anno, 2027); assert.equal(righe.mock.callCount(), 1); } finally { database.getPool = prima; D.svuota(); }
});
