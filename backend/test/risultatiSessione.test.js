const test = require('node:test'); const assert = require('node:assert/strict');
const dati = require('../services/app/dati'), cal = require('../services/app/calendario'), { risultati, tempo } = require('../services/app/risultatiSessione');
const DOPO = Date.parse('2027-03-12T12:45:00Z');

// Archivio minimo: due piloti noti, nessun risultato importato salvo quelli passati.
function banco(t, { archivio = [] } = {}) {
  cal.imposta(require('../data/sessioni-2027.json')); dati.svuota();
  const piloti = new Map([['george-russell', { id: 'george-russell', nome: 'George Russell', cognome: 'Russell', numero: '63' }], ['charles-leclerc', { id: 'charles-leclerc', nome: 'Charles Leclerc', cognome: 'Leclerc', numero: '16' }]]);
  t.mock.method(dati, 'anagrafica', async () => ({ piloti, pilota: (id) => ({ id, slug: id.split('-').at(-1), nome: piloti.get(id)?.nome ?? id }), scuderia: (id) => ({ id, slug: id }) }));
  t.mock.method(dati, 'gare', async () => (archivio.length ? [{ round: 1, raceId: 1200 }] : [])); t.mock.method(dati, 'sessione', async () => archivio);
}
function openF1({ nome = 'Practice 1', righe }) {
  const chiamate = [], schede = [[63, 'George', 'Russell', 'Mercedes'], [16, 'Charles', 'Leclerc', 'Ferrari'], [99, 'Mario', 'Esordiente', 'Alpine']].map(([n, first_name, last_name, team_name]) => ({ driver_number: n, first_name, last_name, full_name: `${first_name} ${last_name}`, name_acronym: last_name.slice(0, 3).toUpperCase(), team_name }));
  return { chiamate, leggi: async (url) => { chiamate.push(url); return url.includes('/sessions?') ? [{ session_name: nome, session_key: 7 }] : url.includes('/session_result') ? righe : schede; } };
}
const riga = (n, position, duration, gap_to_leader, altro = {}) => ({ driver_number: n, position, duration, gap_to_leader, number_of_laps: 20, dnf: false, dns: false, dsq: false, ...altro });

test('libere: ordine, tempi e distacchi; chi non è in archivio resta visibile e senza scheda', async (t) => {
  banco(t); const o = openF1({ righe: [riga(99, 3, 93.1, 0.359), riga(16, 2, 92.861, 0.12), riga(63, 1, 92.741, 0)] });
  const r = await risultati(1, 'fp1', 'it', { adesso: DOPO, leggi: o.leggi });
  assert.equal(r.stato, 'disponibile'); assert.deepEqual(r.classifica.map((x) => [x.testo, x.pilota.nome, x.tempo, x.distacco, x.punti]), [['1', 'George Russell', '1:32.741', null, null], ['2', 'Charles Leclerc', '1:32.861', '+0.120', null], ['3', 'Mario Esordiente', '1:33.100', '+0.359', null]]);
  assert.equal(r.classifica[2].pilota.slug, null); assert.equal(r.classifica[1].scuderia.id, 'ferrari');
  await risultati(1, 'fp1', 'en', { adesso: DOPO, leggi: o.leggi }); assert.equal(o.chiamate.length, 3, 'la seconda richiesta usa la memoria');
});
test('qualifica: turni separati e miglior tempo dell’ultimo turno disputato', async (t) => {
  banco(t); const o = openF1({ nome: 'Qualifying', righe: [riga(63, 1, [93.03, 92.241, 91.52], [0, 0, 0]), riga(16, 2, [96.151, null, null], [3.121, null, null])] });
  const { classifica: [a, b] } = await risultati(1, 'qualifica', 'it', { adesso: Date.parse('2027-03-13T20:00:00Z'), leggi: o.leggi });
  assert.deepEqual([a.q1, a.q2, a.q3, a.tempo, a.distacco], ['1:33.030', '1:32.241', '1:31.520', '1:31.520', null]); assert.deepEqual([b.q1, b.q2, b.q3, b.tempo, b.distacco], ['1:36.151', null, null, '1:36.151', '+3.121']);
});
test('gara: ritiri in fondo, doppiati e punti', async (t) => {
  banco(t); const o = openF1({ nome: 'Race', righe: [riga(99, null, null, null, { dnf: true, points: 0 }), riga(63, 1, 5595.607, 0, { points: 25 }), riga(16, 2, 5601.122, '+1 LAP', { points: 18 })] });
  const { classifica } = await risultati(1, 'gara', 'it', { adesso: Date.parse('2027-03-14T18:00:00Z'), leggi: o.leggi });
  assert.deepEqual(classifica.map((x) => [x.testo, x.tempo, x.distacco, x.punti]), [['1', '1:33:15.607', null, 25], ['2', '1:33:21.122', '+1 LAP', 18], ['DNF', null, null, 0]]);
});
test('prima, durante e subito dopo: nessuna lettura inutile e nessun risultato inventato', async (t) => {
  banco(t); const o = openF1({ righe: [] }), stato = async (ora, f = o.leggi) => { const r = await risultati(1, 'fp1', 'it', { adesso: Date.parse(ora), leggi: f }); assert.deepEqual(r.classifica, []); return r.stato; };
  assert.equal(await stato('2027-03-12T11:00:00Z'), 'futura'); assert.equal(await stato('2027-03-12T12:00:00Z'), 'in_corso'); assert.equal(o.chiamate.length, 0);
  assert.equal(await stato('2027-03-12T12:31:00Z'), 'in_attesa'); t.mock.method(console, 'error', () => {}); const lette = o.chiamate.length; await stato('2027-03-12T12:31:30Z'); assert.equal(o.chiamate.length, lette, 'mezzo minuto dopo non si richiede'); assert.equal(await stato('2027-03-12T12:33:00Z', async () => { throw new Error('giù'); }), 'in_attesa');
  const pronto = openF1({ righe: [riga(63, 1, 92.7, 0)] }); assert.equal((await risultati(1, 'fp1', 'it', { adesso: DOPO, leggi: pronto.leggi })).stato, 'disponibile', 'l’attesa non resta in memoria');
  await assert.rejects(risultati(1, 'fp3', 'it', { adesso: DOPO, leggi: o.leggi }), { codice: 'SESSIONE_NON_TROVATA' });
});
test('i risultati verificati in archivio hanno la precedenza', async (t) => {
  banco(t, { archivio: [{ posizione: 1, testo: '1', pilota: 'charles-leclerc', scuderia: 'ferrari', tempo: '1:33:15.607', distacco: null, giri: 57, punti: 25 }] }); const o = openF1({ righe: [] });
  const r = await risultati(1, 'gara', 'it', { adesso: Date.parse('2027-03-20T18:00:00Z'), leggi: o.leggi }); assert.equal(r.classifica[0].pilota.id, 'charles-leclerc'); assert.equal(o.chiamate.length, 0);
});
test('tempi: arrotondamento al minuto', () => { assert.equal(tempo(59.9996), '1:00.000'); assert.equal(tempo(0), null); assert.equal(tempo(null), null); });
