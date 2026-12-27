const test = require('node:test'); const assert = require('node:assert/strict');
const { misura } = require('../services/giri/misuraGara'), { setGomme } = require('../services/giri/setGomme'), { erf } = require('../services/giri/degrado'), { arrotonda, finestreNeutralizzazione } = require('../services/giri/comuni');
const fs = require('node:fs'), path = require('node:path'), { PGlite } = require('@electric-sql/pglite');
const INIZIO = Date.parse('2027-03-14T15:00:00Z'), GIRI = 40, PILOTI = 12, a = (s) => new Date(INIZIO + s * 1000).toISOString();

// Gara costruita: dal pilota 1 al 12 cresce il degrado; tutti fanno una sosta al giro 20, con una safety car al giro 30.
function gara({ senza = null } = {}) {
  const numeri = Array.from({ length: PILOTI }, (_, i) => i + 1), raw = { laps: [], stints: [], pit: [], intervals: [], weather: Array.from({ length: 80 }, (_, i) => ({ date: a(i * 60), rainfall: 0 })), race_control: [{ date: a(29 * 90), message: 'SAFETY CAR DEPLOYED', flag: null }, { date: a(30 * 90), message: 'SAFETY CAR IN THIS LAP', flag: null }] };
  for (const n of numeri) {
    for (let g = 1; g <= GIRI; g++) { const eta = g <= 20 ? g - 1 : g - 21, t = (g - 1) * 90 + n * 2; raw.laps.push({ driver_number: n, lap_number: g, date_start: a(t), lap_duration: 88 + n * 0.01 + eta * (0.02 + n * 0.01) - g * 0.03, is_pit_out_lap: g === 21 }); raw.intervals.push({ driver_number: n, date: a(t - 1), interval: n === 1 ? null : 2, gap_to_leader: n === 1 ? 0 : n * 2 }); }
    raw.stints.push({ driver_number: n, stint_number: 1, compound: 'MEDIUM', lap_start: 1, lap_end: 20, tyre_age_at_start: 0 }, { driver_number: n, stint_number: 2, compound: 'HARD', lap_start: 20, lap_end: 40, tyre_age_at_start: 0 }); raw.pit.push({ driver_number: n, lap_number: 20 });
  }
  if (senza) raw[senza] = [];
  const base = numeri.map((n) => ({ raceId: 9, driverId: `p${n}`, constructorId: `s${n >> 1}`, numero: n, positionNumber: n, positionText: String(n), points: 0, laps: GIRI, reasonRetired: null }));
  return [{ gara: { raceId: 9, anno: 2027, round: 1, circuitId: 'x', data: '2027-03-14' }, risultati: base, qualifiche: base, griglie: base, soste: numeri.map((n) => ({ raceId: 9, driverId: `p${n}`, lap: 20 })), codici: { HARD: 'C1' } }, { raw, fonti: Object.fromEntries(Object.keys(raw).map((k) => [k, { url: `https://api.openf1.org/v1/${k}` }])) }, { fonteRisultati: 'https://github.com/f1db/f1db' }];
}
test('misura di una gara: chi degrada meno ha i voti migliori e i set seguono le soste', () => {
  const m = misura(...gara()), voto = (d) => m.voti.find((x) => x.driverId === d), set = (d) => m.stint.filter((x) => x.driverId === d);
  assert.equal(m.voti.length, PILOTI); assert.equal(m.stint.length, 2 * PILOTI); assert.ok(m.voti.every((x) => Number.isFinite(x.overall) && x.copertura === 100));
  assert.ok(voto('p1').gomme > voto('p12').gomme && voto('p1').passo > voto('p12').passo); assert.ok(set('p1')[0].overallPrestazione > 50 && set('p12')[0].overallPrestazione < 50);
  assert.deepEqual(set('p5').map((x) => [x.giroInizio, x.giroFine, x.codicePirelli, x.verificato, x.fineStint]), [[1, 20, null, true, 'pit'], [21, 40, 'C1', true, 'arrivo']], 'il confine anticipato da OpenF1 torna sulla sosta ufficiale');
  assert.deepEqual([m.riepilogo.safetyCar, m.riepilogo.vsc, m.riepilogo.pioggia, m.riepilogo.stint.p1], [1, 0, false, [['M', 20, 20], ['H', 20, 40]]]);
});
test('dati dei giri incompleti: nessun voto inventato', () => {
  assert.throws(() => misura(...gara({ senza: 'intervals' })), /non ancora completi: intervals/);
  const [dati, giri, opzioni] = gara(); giri.raw.laps = giri.raw.laps.filter((x) => x.lap_number <= 20); assert.throws(() => misura(dati, giri, opzioni), /Giri incompleti/); assert.equal(misura(dati, giri, { ...opzioni, minimo: 0.4 }).voti.length, PILOTI);
});
test('set di gomme, neutralizzazioni e arrotondamenti', () => {
  const s = (n, da, eta, compound = 'HARD') => ({ stint_number: n, lap_start: da, lap_end: 60, tyre_age_at_start: eta, compound });
  assert.deepEqual(setGomme([s(1, 1, 0), s(2, 30, 0)], 50, new Set([31])).map((x) => [x.inizio, x.fine, x.verificato]), [[1, 30, true], [31, 50, true]]);
  assert.deepEqual(setGomme([s(1, 1, 0), s(2, 30, 0, 'SOFT')], 50, new Set()).map((x) => x.verificato), [false, false], 'un confine senza sosta non è verificato');
  assert.deepEqual(finestreNeutralizzazione([{ date: a(100), message: 'RED FLAG', flag: 'RED' }]).map(([x, y]) => [x - INIZIO / 1000, y]), [[100, Infinity]]);
  assert.deepEqual([arrotonda(0.5, 0), arrotonda(1.5, 0), arrotonda(2.345, 2), arrotonda(null)], [0, 2, 2.35, null]); assert.ok(Math.abs(erf(1) - 0.8427007929497149) < 1e-14 && Math.abs(erf(-3.5) + 0.9999992569016276) < 1e-14);
});

test('voti e stint entrano nelle tabelle vere; una rettifica riscrive la gara e un errore annulla tutto', async () => {
  const { salva } = require('../services/app/gareMisurate'), db = new PGlite(), m = misura(...gara()), conta = async (tabella) => (await db.query(`select count(*)::int n from ratings.${tabella}`)).rows[0].n;
  const sql = fs.readFileSync(path.join(__dirname, '../../supabase/migrations/20261226160000_race_archive_and_tyre_ratings.sql'), 'utf8'), tabella = (nome) => sql.match(new RegExp(`create table ${nome} \\([\\s\\S]*?\\n\\);`))[0];
  try {
    await db.exec(`create schema f1db;create schema ratings;create schema editorial;create table f1db.race(id int primary key);create table f1db.driver(id varchar primary key);create table f1db.constructor(id varchar primary key);insert into f1db.race values(9);${tabella('ratings.driver_race_rating')}${tabella('ratings.tyre_stint')}create table editorial.automation_state(job_name text primary key,status jsonb,checked_at timestamptz,updated_at timestamptz);`);
    for (const v of m.voti) { await db.query('insert into f1db.driver values($1)', [v.driverId]); await db.query('insert into f1db.constructor values($1) on conflict do nothing', [v.constructorId]); }
    await salva(db, m); assert.deepEqual([await conta('driver_race_rating'), await conta('tyre_stint')], [PILOTI, 2 * PILOTI]);
    await salva(db, { ...m, stint: m.stint.slice(0, 5) }); assert.equal(await conta('tyre_stint'), 5); const stato = async () => (await db.query("select status from editorial.automation_state where job_name='app_gare'")).rows[0].status.gare; assert.deepEqual((await stato()).map((g) => g.raceId), [9]);
    await assert.rejects(salva(db, { ...m, stint: [{ ...m.stint[0], giroFine: 0 }] })); assert.deepEqual([await conta('driver_race_rating'), await conta('tyre_stint')], [PILOTI, 5], 'resta la versione precedente');
  } finally { await db.close(); }
});
