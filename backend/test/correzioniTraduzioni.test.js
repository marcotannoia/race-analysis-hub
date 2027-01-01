const test = require('node:test'), assert = require('node:assert/strict');
const { formatta } = require('../scripts/lib/testiRevisioneSemantica');
const { correggiTesto, correggiDocumento } = require('../scripts/lib/correzioniTraduzioni');
const { METODI, metodo, testoAggiornamentiFia, LINGUE } = require('../i18n/metodi');
const { NOMI, UNITA, NOTE } = require('../i18n/criteriCircuito');

test('singolare e plurale seguono il valore, in francese anche lo zero è singolare', () => {
  const it = '{n} {n|giro|giri}', fr = '{n} {n||tour|tours}';
  assert.deepEqual([0, 1, 2, '1'].map((n) => formatta(it, { n })), ['0 giri', '1 giro', '2 giri', '1 giro']);
  assert.deepEqual([0, 1, 2].map((n) => formatta(fr, { n })), ['0 tour', '1 tour', '2 tours']);
  assert.equal(formatta('{n} giri', {}), '— giri');
});
test('le correzioni ai testi salvati toccano solo gli errori e si possono ripetere', () => {
  const casi = {
    it: ['VER: SOFT, 1 giri di stint; 11 giri confrontabili.', 'VER: SOFT, 1 giro di stint; 11 giri confrontabili.'],
    en: ['1 stint laps; 21 stint laps.', '1 stint lap; 21 stint laps.'],
    fr: ['Dérive 0,5% par tour; 1 tours de relais, 12,1 sessions.', 'Dérive 0,5 % par tour ; 1 tour de relais, 12,1 sessions.'],
    pt: ['Nenhuma participação F1 neste circuito nesta temporada.', 'Nenhuma participação F1 neste circuito nesta época.'],
    es: ['Sesión adquirida: 1 vueltas comparables;', 'Sesión registrada: 1 vuelta comparable;'],
    de: ['1 Stint-Runden, 31 Stint-Runden.', '1 Stint-Runde, 31 Stint-Runden.'],
  };
  for (const [l, [da, a]] of Object.entries(casi)) { assert.equal(correggiTesto(da, l), a); assert.equal(correggiTesto(a, l), a); }
});
test('un documento con gli aggiornamenti FIA li riceve in ogni lingua già presente', () => {
  const originale = { aggiornamentiInArrivo: 'FIA: Front Wing. Vantaggio prestazionale non misurato.', aggiornamentiTecniciUfficiali: { fonte: 'FIA', stato: 'pubblicato', nessunAggiornamento: false, componenti: ['Front Wing'], documentoUrl: 'https://esempio.test/a;b 5%' }, traduzioni: { en: {}, de: {} } };
  const copia = structuredClone(originale), esito = correggiDocumento(originale);
  assert.deepEqual(originale, copia);
  assert.deepEqual(Object.keys(esito.traduzioni), ['en', 'de']);
  for (const l of ['en', 'de']) assert.equal(esito.traduzioni[l].aggiornamentiInArrivo, testoAggiornamentiFia({ componenti: ['Front Wing'] }, l));
  assert.equal(esito.aggiornamentiTecniciUfficiali.documentoUrl, originale.aggiornamentiTecniciUfficiali.documentoUrl);
  assert.equal(testoAggiornamentiFia({ componenti: ['Front Wing'] }, 'it'), originale.aggiornamentiInArrivo);
});
test('note di metodo e criteri dei circuiti hanno sei testi distinti e con gli stessi numeri', () => {
  const numeri = (t) => (t.match(/\d+/g) || []).sort().join();
  for (const [k, v] of Object.entries(METODI)) {
    assert.equal(v.length, LINGUE.length, k); assert.equal(new Set(v).size, LINGUE.length, k);
    for (const l of LINGUE) assert.ok(metodo(k, l, {}).length > 1, `${k} ${l}`);
    for (const t of v) assert.equal(numeri(t), numeri(v[0]), `${k}: ${t}`);
  }
  for (const v of [...Object.values(NOMI), ...Object.values(UNITA)].filter(Array.isArray)) assert.ok(v.length === 6 && v.every(Boolean));
  for (const v of Object.values(NOTE)) if (Array.isArray(v)) for (const t of v) assert.equal(numeri(t), numeri(v[0]), t);
});
test('la correzione del database salva i valori, si ripristina e si ferma se una riga è cambiata', async () => {
  const { PGlite } = require('@electric-sql/pglite'), { differenze, scrivi } = require('../scripts/correggiTestiSalvati');
  const db = new PGlite();
  try {
    await db.exec(`create schema catalog;create schema editorial;
      create table catalog.team(id bigint primary key,name text);
      create table editorial.driver_analysis_text(analysis_id bigint,locale varchar(2),season integer,field text,content text,unique nulls not distinct(analysis_id,locale,season,field));
      create table editorial.team_analysis_text(like editorial.driver_analysis_text including all);
      create table editorial.source_document(collection_name text,mongo_id char(24),payload jsonb,imported_at timestamptz default '2026-01-01',primary key(collection_name,mongo_id));
      insert into catalog.team values(1,'Audi (linea Sauber)'),(2,'Ferrari');
      insert into editorial.driver_analysis_text values(1,'it',null,'gomme','1 giri di stint'),(1,'it',2026,'gomme','1 giri di stint'),(1,'de',2026,'gomme','1 Stint-Runden'),(2,'it',2026,'gomme','5 giri di stint');
      insert into editorial.source_document values('gare','${'a'.repeat(24)}','{"n":1.5,"testo":"1 giri di stint","traduzioni":{"en":{"testo":"1 stint laps"}}}'),('gare','${'b'.repeat(24)}','{"testo":"va bene"}');`);
    const foto = async () => JSON.stringify([(await db.query('select * from catalog.team order by id')).rows, (await db.query('select * from editorial.driver_analysis_text order by analysis_id,locale,season')).rows, (await db.query('select collection_name,mongo_id,payload::text p from editorial.source_document order by mongo_id')).rows]);
    const prima = await foto(), diff = await differenze(db);
    assert.equal(diff.length, 5);
    const fatte = await scrivi(db, diff);
    assert.equal((await differenze(db)).length, 0);
    assert.equal((await db.query("select content from editorial.driver_analysis_text where analysis_id=1 and locale='it' and season is null")).rows[0].content, '1 giro di stint');
    assert.equal((await db.query("select count(*)::int n from editorial.source_document where imported_at>'2026-01-02'")).rows[0].n, 1);
    await scrivi(db, JSON.parse(JSON.stringify(fatte)), 'vecchio');
    assert.equal(await foto(), prima);
    await db.exec("update editorial.driver_analysis_text set content='nuovo testo' where locale='de'");
    await assert.rejects(scrivi(db, diff), /righe scritte/);
  } finally { await db.close(); }
});
