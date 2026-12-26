const test = require('node:test');
const assert = require('node:assert/strict');
const { GRUPPI, CRITERI, LIVELLI_CARICO, confrontaCircuiti, confrontaCalendario } = require('../services/similaritaCircuitiV3');
const { costruisci } = require('../scripts/costruisciSimilaritaV3');
const catalogo = require('../data/similarita-circuiti-v3.json');
const circuiti = Object.values(catalogo.circuiti);
const perId = new Map(circuiti.map((c) => [c.circuitId, c]));
const confronta = (a, b) => confrontaCircuiti(perId.get(a), perId.get(b));

test('i pesi scelti restano in proporzione e sono riportati a 100', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(GRUPPI).map(([k, g]) => [k, g.peso])), { rettilinei: 20, velocitaMassima: 8,
    curveLenteMedie: 10, curveVeloci: 10, carico: 20, frenata: 20, cambiDirezione: 10, temperature: 10, tipologia: 2 });
  assert.ok(Math.abs(CRITERI.reduce((s, c) => s + c.pesoPercentuale, 0) - 100) < 1e-9);
  const peso = (g) => CRITERI.filter((c) => c.gruppo === g).reduce((s, c) => s + c.pesoPercentuale, 0);
  assert.ok(Math.abs(peso('carico') / peso('curveVeloci') - 2) < 1e-9);
  assert.ok(Math.abs(peso('rettilinei') - 100 * 20 / 110) < 1e-9);
});

test('ogni pista è identica a sé stessa, ogni coppia è simmetrica e utilizzabile', () => {
  assert.equal(circuiti.length, 25);
  for (const [i, a] of circuiti.entries()) {
    assert.equal(confronta(a.circuitId, a.circuitId).similaritaPercentuale, 100, a.slug);
    for (const b of circuiti.slice(i + 1)) {
      const r = confronta(a.circuitId, b.circuitId);
      assert.ok(r.utilizzabileInPrevisione, `${a.slug}/${b.slug}`);
      assert.ok(r.similaritaPercentuale >= 0 && r.similaritaPercentuale <= 100);
      assert.equal(r.similaritaPercentuale, confronta(b.circuitId, a.circuitId).similaritaPercentuale);
    }
  }
});

test('le piste 2026 hanno tutti i criteri, ogni valore ha fonte e metodo', () => {
  for (const c of circuiti) {
    const mancanti = CRITERI.filter((k) => !c.campi[k.chiave]).map((k) => k.chiave);
    assert.deepEqual(mancanti, c.round === null ? ['zoneRettilineo'] : [], c.slug);
    for (const [k, v] of Object.entries(c.campi)) assert.ok(v.fonti.length && v.fonti.every((u) => u.startsWith('https://')) && v.metodo, `${c.slug} ${k}`);
    assert.ok(LIVELLI_CARICO.includes(c.campi.caricoAerodinamico.valore), c.slug);
  }
});

test('il catalogo salvato corrisponde alle fonti', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(costruisci())), catalogo);
});

test('le piste gemelle superano le opposte', () => {
  for (const [a, gemella, opposta] of [['monza', 'las-vegas', 'hungaroring'], ['baku', 'montreal', 'marina-bay'],
    ['hungaroring', 'zandvoort', 'monza'], ['silverstone', 'suzuka', 'hungaroring'], ['marina-bay', 'monaco', 'spa-francorchamps'],
    ['baku', 'las-vegas', 'monaco']])
    assert.ok(confronta(a, gemella).similaritaPercentuale > confronta(a, opposta).similaritaPercentuale + 10, `${a}: ${gemella} / ${opposta}`);
});

test('con pochi dati il confronto non è utilizzabile', () => {
  const vuoto = confrontaCircuiti({ circuitId: 'a', campi: {} }, { circuitId: 'b', campi: {} });
  assert.equal(vuoto.similaritaPercentuale, null);
  assert.equal(vuoto.utilizzabileInPrevisione, false);
  assert.deepEqual(confrontaCalendario('assente'), []);
});
