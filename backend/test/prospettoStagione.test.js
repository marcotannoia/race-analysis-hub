const test = require('node:test'); const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { gareRecenti, calcola, salva } = require('../services/app/prospetto'), cal = require('../services/app/calendario'), { STAGIONE } = require('../services/app/iscritti');

test('la forma attuale è lunga quanto la stagione precedente e scorre di una gara alla volta', () => {
  const g = (anno, n) => Array.from({ length: n }, (_, i) => ({ raceId: anno * 100 + i + 1, anno, round: i + 1 })), id = (v) => v.map((x) => x.raceId);
  assert.deepEqual(id(gareRecenti([...g(2025, 3), ...g(2026, 4)], 2027)), id(g(2026, 4)), 'prima della prima gara vale il 2026 intero');
  assert.deepEqual(id(gareRecenti([...g(2027, 1), ...g(2026, 4)], 2027)), [202602, 202603, 202604, 202701]);
  assert.deepEqual(id(gareRecenti([...g(2026, 4), ...g(2027, 6)], 2027)), [202703, 202704, 202705, 202706]);
});

test('una gara 2027 entra nel prospetto e si riscrivono solo le righe cambiate', async () => {
  cal.imposta(require('../data/sessioni-2027.json')); const db = new PGlite();
  try {
    await db.exec(`create schema f1db;create schema ratings;create schema catalog;create table catalog.driver(id int primary key,slug text);
      create table f1db.race(id int primary key,year int,round int,circuit_id text);create table f1db.race_data(race_id int,type text,position_display_order int,driver_id text,constructor_id text,position_number int,position_text text,race_laps int,race_reason_retired text);
      create table ratings.driver_race_rating(race_id int,driver_id text,constructor_id text,race_pace_score numeric(5,2),race_pace_laps int,race_pace_delta_percent numeric,tyre_management_score numeric(5,2));
      create table ratings.driver_circuit_outlook(season smallint,circuit_id text,driver_id bigint,history_races smallint,race_score numeric(5,2),qualifying_score numeric(5,2),race_pace_score numeric(5,2),tyre_management_score numeric(5,2),completion_score numeric(5,2),reliability_score numeric(5,2),overall_score numeric(5,2),weight_coverage smallint,basis text,details jsonb,method_version text,calculated_at timestamptz default now(),primary key(season,circuit_id,driver_id));`);
    for (const [i, x] of STAGIONE.entries()) await db.query('insert into catalog.driver values($1,$2)', [i + 1, x.slug]);
    const gara = async (id, anno, round, pista, ordine) => { await db.query('insert into f1db.race values($1,$2,$3,$4)', [id, anno, round, pista]);
      for (const [i, x] of ordine.entries()) { for (const tipo of ['RACE_RESULT', 'QUALIFYING_RESULT']) await db.query('insert into f1db.race_data values($1,$2,$3,$4,$5,$3,$3::int::text,57,null)', [id, tipo, i + 1, x.id, x.scuderia]); await db.query('insert into ratings.driver_race_rating values($1,$2,$3,$4,30,0,50)', [id, x.id, x.scuderia, 100 - i * 4]); } };
    await gara(1, 2026, 1, 'monza', STAGIONE); await gara(2, 2026, 2, 'bahrain', STAGIONE);
    const prima = await calcola(db); assert.equal(prima.length, 24 * 22); assert.equal(await salva(db, prima), 24 * 22); assert.equal(await salva(db, await calcola(db)), 0, 'senza novità non si riscrive nulla');
    const di = (v, pista) => v.find((r) => r.pilota === STAGIONE.at(-1).slug && r.circuitId === pista), voto = di(prima, 'bahrain').overall;
    await gara(3, 2027, 1, 'bahrain', [...STAGIONE].reverse()); const dopo = await calcola(db);
    assert.ok(di(dopo, 'bahrain').overall > voto, 'chi vince la prima gara 2027 sale'); assert.equal(di(dopo, 'bahrain').gareCircuito, 2); assert.equal(di(dopo, 'bahrain').dettagli.stagioneRiferimento, 2027); assert.equal(di(dopo, 'bahrain').dettagli.indici.gara.campioneStagione, 2, 'la gara nuova prende il posto della più vecchia');
    assert.ok(await salva(db, dopo) > 0); assert.equal((await db.query('select count(*)::int n from ratings.driver_circuit_outlook')).rows[0].n, 24 * 22);
    await assert.rejects(salva(db, dopo.slice(1)), /incompleto/);
  } finally { await db.close(); }
});
