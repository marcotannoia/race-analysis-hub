const test = require('node:test'), assert = require('node:assert/strict');
const { confronta } = require('../services/allineaF1db');
const { prepara } = require('../services/app/importaStagione');

test('il confronto elenca solo i campi diversi, le righe mancanti e quelle in più', () => {
  const diff = confronta('driver', ['id'], [{ id: 'a', wins: 3, points: '10' }, { id: 'b', wins: 1 }, { id: 'c', wins: 0 }],
    [{ id: 'a', wins: 2, points: 10, note: 'x' }, { id: 'b', wins: 1, points: 5 }, { id: 'z', wins: 9 }], ['id', 'wins', 'points']);
  assert.deepEqual(diff.map((d) => [d.tipo, d.chiave.id, d.campi]), [['modifica', 'a', ['wins']], ['aggiunta', 'c', undefined], ['in più', 'z', undefined]]);
  assert.deepEqual(diff[0].dopo, { id: 'a', wins: 3, points: 10, note: 'x' });
});

test('un campo svuotato dalla fonte è una differenza, uno assente no', () => {
  assert.equal(confronta('race', ['id'], [{ id: 1, distance: null }], [{ id: 1, distance: 300 }], ['id', 'distance']).length, 1);
  assert.equal(confronta('race', ['id'], [{ id: 1 }], [{ id: 1, distance: 300 }], ['id', 'distance']).length, 0);
});

test('la stagione importata porta anche iscritti e motoristi, compreso chi non ha ancora girato', () => {
  const base = { year: 2027, entrantId: 'e', constructorId: 'k', engineManufacturerId: 'm' };
  const file = { races: [{ id: 9, year: 2027, round: 1, circuitId: 'c', circuitLayoutId: 'l', grandPrixId: 'g' }], 'races-race-results': [{ raceId: 9, year: 2027, driverId: 'a', constructorId: 'k', engineManufacturerId: 'm', tyreManufacturerId: 't', positionDisplayOrder: 1 }],
    drivers: [{ id: 'a' }, { id: 'riserva' }, { id: 'altro' }], entrants: [{ id: 'e' }, { id: 'vecchio' }], 'seasons-entrants': [{ year: 2027, entrantId: 'e' }, { year: 2026, entrantId: 'vecchio' }],
    'seasons-entrants-drivers': [{ ...base, driverId: 'a', rounds: [1] }, { ...base, driverId: 'riserva', rounds: null }], 'seasons-engine-manufacturers': [{ year: 2027, engineManufacturerId: 'm', totalPoints: 25 }] };
  const nomi = Object.keys(file).map((n) => `f1db-${n}.json`), piano = prepara({ nomi, carica: (n) => file[n.slice(5, -5)] }, 2027, [1]);
  const righe = Object.fromEntries(piano.tabelle.map(([t, , r]) => [t.slice(5), r]));
  assert.deepEqual(righe.driver.map((r) => r.id), ['a', 'riserva']);
  assert.deepEqual(righe.entrant.map((r) => r.id), ['e']);
  assert.deepEqual(righe.season_entrant_driver.map((r) => r.rounds), ['1', null]);
  assert.equal(righe.season_engine_manufacturer[0].total_points, 25);
});
