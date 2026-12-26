const test = require('node:test'), assert = require('node:assert/strict');
const a = require('../services/archivioStagioni');

const fonti = { laps: { url: 'https://api.openf1.org/v1/laps?session_key=1' }, stints: { url: 'https://api.openf1.org/v1/stints?session_key=1' } };
const ris = (driverId, pos, extra = {}) => ({ raceId: 1, year: 2026, round: 1, circuitId: 'monza', driverId, constructorId: 'x', positionNumber: pos, positionText: pos ? String(pos) : 'DNF', points: 0, laps: 50, reasonRetired: pos ? null : 'Engine', ...extra });
const risultati = [ris('a', 1), ris('b', 2), ris('c', null, { laps: 20 })];
const qualifiche = risultati.map((r, i) => ({ raceId: 1, year: 2026, round: 1, circuitId: 'monza', driverId: r.driverId, positionNumber: i + 1, positionText: String(i + 1) }));
const p = (driverId, passo, gomme) => ({ driverId, passo: { overall: passo, campione: passo === null ? 0 : 20, deltaMedianoPercentuale: null, }, gomme: { overall: gomme, campione: 1, stint: [], stintComparabili: [] } });
const evidenze = { sessioni: [{ raceId: 1, year: 2026, round: 1, circuitId: 'monza', fonti, piloti: [p('a', 80, 60), p('b', null, null), p('c', 50, null)] }] };
const st = (driverId, stint, da, al, extra = {}) => ({ raceId: 1, driverId, constructorId: 'x', stint, mescola: 'HARD', codicePirelli: 'C3', giroInizio: da, giroFine: al, giri: al - da + 1, verificato: true, overallDurata: 50, overallPrestazione: 60, fonti: ['https://api.openf1.org/v1/stints?session_key=1'], ...extra });
const stint = [st('a', 1, 1, 10, { overallPrestazione: null }), st('a', 2, 11, 50, { overallDurata: 100 }), st('b', 1, 1, 50), st('c', 1, 1, 20)];

test('overall complessivo: pesi rinormalizzati e null sotto la copertura minima', () => {
  assert.deepEqual(a.complessivo({ gara: 100, qualifica: 50, passo: 80, gomme: 60 }), { overall: 78.5, copertura: 100 });
  assert.deepEqual(a.complessivo({ gara: null, qualifica: 50, passo: 100, gomme: null }), { overall: 75, copertura: 50 });
  assert.deepEqual(a.complessivo({ gara: 90, qualifica: null, passo: null, gomme: null }), { overall: null, copertura: 40 });
});

test('per gara: il ritiro non riceve un voto di risultato e il mancante resta null', () => {
  const gare = a.valutaGare({ risultati, qualifiche, griglie: [], soste: [], evidenze, stint, fonteRisultati: 'https://github.com/f1db/f1db' });
  const [x, y, z] = gare;
  assert.equal(x.gara, 100); assert.equal(x.durataGomme, 90); assert.equal(x.prestazioneGomme, 60);
  assert.equal(y.passo, null); assert.equal(z.gara, null); assert.equal(z.ritiro, 'Engine');
  const uso = a.usoGomme({ stint, qualifica: [] });
  assert.deepEqual(uso.map((u) => [u.driverId, u.set, u.giri, u.overall]), [['a', 2, 50, 75], ['b', 1, 50, 55], ['c', 1, 20, 55]]);
  const [m] = a.mescolePerSessione(uso, stint);
  assert.equal(m.durata, 100); assert.equal(m.stintMassimo, 50); assert.equal(m.campione, 3); assert.equal(m.overall, 80);
});

test('prospetto: il circuito senza storico usa solo la stagione e lo dichiara', () => {
  const calendario = ['monza', 'istanbul'].map((circuitId) => ({ stagione: 2027, circuitId }));
  const base = { calendario, piloti: { a: 'a', esordiente: 'zz' }, scuderie: { a: 't', esordiente: 't' }, risultati, qualifiche, evidenze, annoStagione: 2026, fonte: 'https://github.com/f1db/f1db' };
  const prospetto = a.prospettoCircuiti(base), trova = (s, c) => prospetto.find((x) => x.pilota === s && x.circuitId === c);
  assert.equal(trova('a', 'monza').base, 'storico_circuito_e_stagione'); assert.equal(trova('a', 'istanbul').base, 'solo_stagione');
  assert.equal(trova('a', 'istanbul').gareCircuito, 0);
  assert.equal(trova('esordiente', 'monza').overall, null); assert.equal(trova('esordiente', 'monza').base, 'dati_insufficienti');
  const gare = a.valutaGare({ risultati, qualifiche, griglie: [], soste: [], evidenze, stint, fonteRisultati: 'https://x' });
  const uso = a.usoGomme({ stint, qualifica: [] });
  const dati = { gare, stint, uso, mescole: a.mescolePerSessione(uso, stint), prospetto, calendario, numeroPiloti: 2 };
  assert.deepEqual(a.controlla(dati), []);
  assert.ok(a.controlla({ ...dati, stint: [st('b', 1, 1, 49)] }).some((e) => e.includes('giri ufficiali')));
  assert.ok(a.controlla({ ...dati, gare: [{ ...gare[0], overall: 5 }] }).some((e) => e.includes('incoerente')));
});

test('fine stagione: ogni dimensione usa tutti i round e conserva i campioni', () => {
  const r = a.stagioneConclusa({ entita: { a: 'a', assente: 'zz' }, campo: 'driverId', risultati, qualifiche, evidenze, anno: 2026 });
  const v = Object.fromEntries(r.map((x) => [x.dimensione, x.valore]));
  assert.equal(r.length, 7); assert.equal(v.performance, 100); assert.equal(v.completion, 100); assert.equal(v.qualifying, 100);
  assert.ok(v.race_pace > 50 && v.race_pace < 80);
});
