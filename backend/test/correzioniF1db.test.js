const test = require('node:test'), assert = require('node:assert/strict');
const { correggi, conCorrezioni, documento } = require('../services/correzioniF1db');

const gara = (driverId, extra = {}) => ({ raceId: 1, year: 2025, driverId, constructorId: 'x', engineManufacturerId: 'm', tyreManufacturerId: 'p', laps: 50, ...extra });

test('ogni correzione dichiara almeno due fonti, un motivo e valori diversi', () => {
  assert.ok(documento.voci.length > 100);
  for (const v of documento.voci) {
    assert.ok(new Set(v.fonti).size >= 2, JSON.stringify(v));
    assert.ok(v.motivo);
    if (v.campi) for (const [k, [a, b]] of Object.entries(v.campi)) assert.notDeepEqual(a, b, k);
    else assert.ok(v.aggiungi);
  }
  const chiavi = documento.voci.filter((v) => v.campi).flatMap((v) => Object.keys(v.campi).map((k) => JSON.stringify([v.file, v.dove, k])));
  assert.equal(new Set(chiavi).size, chiavi.length, 'stesso campo corretto due volte');
});

test('testo e millisecondi corretti dicono lo stesso tempo', () => {
  const ms = (t) => t.replace('+', '').split(':').reduce((s, x) => s * 60 + Number(x), 0) * 1000;
  for (const v of documento.voci) {
    const dopo = v.campi ? Object.fromEntries(Object.entries(v.campi).map(([k, x]) => [k, x[1]])) : v.aggiungi;
    for (const k of Object.keys(dopo).filter((x) => x.endsWith('Millis'))) {
      const testo = dopo[k.slice(0, -6)];
      assert.equal(testo === null, dopo[k] === null, JSON.stringify(v));
      if (testo) assert.equal(Math.round(ms(testo)), dopo[k], JSON.stringify(v));
    }
  }
});

test('corregge solo se la fonte ha ancora il valore sbagliato e non tocca l’originale', () => {
  const voci = [{ file: 'races-race-results', dove: { raceId: 1, driverId: 'a' }, campi: { gapMillis: [526, null] }, fonti: ['x', 'y'] }];
  const originale = [gara('a', { gapMillis: 526 }), gara('b', { gapMillis: 526 })];
  assert.deepEqual(correggi('races-race-results', originale, voci).map((r) => r.gapMillis), [null, 526]);
  assert.equal(originale[0].gapMillis, 526);
  assert.equal(correggi('races-race-results', [gara('a', { gapMillis: 7 })], voci)[0].gapMillis, 7);
});

test('una sosta mancante entra al suo posto e rinumera la gara; se la fonte la pubblica non si duplica', () => {
  const sosta = (driverId, stop, lap, n) => ({ raceId: 1, driverId, stop, lap, positionDisplayOrder: n, positionNumber: n, positionText: String(n) });
  const voci = [{ file: 'races-pit-stops', aggiungi: { raceId: 1, driverId: 'b', stop: 1, lap: 5 }, dopo: { driverId: 'a', stop: 1 }, fonti: ['x', 'y'] }];
  const righe = [sosta('a', 1, 4, 1), sosta('a', 2, 9, 2), { ...sosta('z', 1, 3, 1), raceId: 2 }];
  const r = correggi('races-pit-stops', righe, voci);
  assert.deepEqual(r.map((x) => [x.raceId, x.driverId, x.lap, x.positionDisplayOrder, x.positionText]), [[1, 'a', 4, 1, '1'], [1, 'b', 5, 2, '2'], [1, 'a', 9, 3, '3'], [2, 'z', 3, 1, '1']]);
  assert.equal(correggi('races-pit-stops', r, voci).length, 4);
});

test('i totali dei giri seguono i giri corretti', () => {
  const voci = [{ file: 'races-race-results', dove: { raceId: 1, driverId: 'a' }, campi: { laps: [null, 50] }, fonti: ['x', 'y'] }];
  const file = { 'f1db-races-race-results.json': [gara('a', { laps: null }), gara('b')], 'f1db-drivers.json': [{ id: 'a', totalRaceLaps: 100 }, { id: 'b', totalRaceLaps: 100 }],
    'f1db-seasons-drivers.json': [{ year: 2025, driverId: 'a', totalRaceLaps: 10 }, { year: 2024, driverId: 'a', totalRaceLaps: 10 }] };
  const carica = conCorrezioni((n) => file[n], voci);
  assert.deepEqual(carica('f1db-drivers.json').map((r) => r.totalRaceLaps), [150, 100]);
  assert.deepEqual(carica('f1db-seasons-drivers.json').map((r) => r.totalRaceLaps), [60, 10]);
});
