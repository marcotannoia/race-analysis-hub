const test = require('node:test');
const assert = require('node:assert/strict');
const motore = require('../services/motoreWeekend');
const cli = require('../scripts/prevediWeekend');

// Archivio inventato: 5 squadre dalla più veloce alla più lenta, con un po' di disordine ripetibile.
function archivio({ anni = [2009, 2010, 2011, 2012], circuiti = ['monza', 'monaco', 'suzuka', 'baku'] } = {}) {
  let seme = 7; const caso = () => { seme = (seme * 16807) % 2147483647; return seme / 2147483647 - 0.5; };
  const gare = [], d = []; let id = 0;
  const piloti = Array.from({ length: 10 }, (_, i) => ({ d: `pilota-${i}`, t: `squadra-${Math.floor(i / 2)}`, passo: i }));
  for (const year of anni) circuiti.forEach((c, k) => {
    id += 1; gare.push({ id, year, round: k + 1, c, data: `${year}-0${k + 1}-10` });
    const sessione = (type, campi) => piloti.map((p) => ({ ...p, v: p.passo + 4 * caso() })).sort((a, b) => a.v - b.v)
      .forEach((p, i) => d.push({ id, type, d: p.d, t: p.t, p: i + 1, o: i + 1, x: String(i + 1), ...campi(p, i) }));
    for (const n of [1, 2, 3]) sessione(`FREE_PRACTICE_${n}_RESULT`, (p) => ({ ft: 80000 + 100 * p.v }));
    sessione('QUALIFYING_RESULT', (p) => ({ q1: 80000 + 100 * p.v }));
    sessione('RACE_RESULT', (p, i) => ({ g: p.passo + 1, l: 50, rt: i ? null : 5000000, rg: i ? i * 3000 : null }));
    sessione('FASTEST_LAP', (p) => ({ flt: 82000 + 100 * p.v }));
  });
  return { gare, d };
}
const somiglianza = () => 70;

test('la previsione di un GP non cambia se si alterano il suo risultato o le gare successive', () => {
  const dati = archivio(), bersaglio = dati.gare[13];
  const alterati = { gare: dati.gare, d: dati.d.map((r) => r.id > bersaglio.id || (r.id === bersaglio.id && ['RACE_RESULT', 'FASTEST_LAP'].includes(r.type))
    ? { ...r, p: 11 - r.p, o: 11 - r.o, g: 11 - r.g } : r) };
  for (const fase of motore.FASI) {
    const [a, b] = [dati, alterati].map((x) => { const e = motore.costruisci(x, { somiglianza }), t = e.find((y) => y.gara.id === bersaglio.id);
      return new Map(motore.componi(t, fase, motore.stima(e, fase, t.indice)).map((r) => [r.pilota, r.punteggio])); });
    for (const [pilota, v] of a) assert.ok(Math.abs(v - b.get(pilota)) < 1e-9, `${fase} ${pilota}`);
  }
});

test('ogni fase usa solo le sessioni già disputate', () => {
  const dati = archivio(), ultimo = dati.gare.at(-1).id;
  const fattori = (tolte) => motore.costruisci({ gare: dati.gare, d: dati.d.filter((r) => r.id !== ultimo || !tolte.includes(r.type)) }, { somiglianza }).at(-1).x;
  const tutto = fattori([]), libere = ['FREE_PRACTICE_1_RESULT', 'FREE_PRACTICE_2_RESULT', 'FREE_PRACTICE_3_RESULT'];
  assert.deepEqual(fattori([...libere, 'QUALIFYING_RESULT']).giovedi, tutto.giovedi);
  assert.deepEqual(fattori([libere[2], 'QUALIFYING_RESULT']).venerdi, tutto.venerdi);
  assert.deepEqual(fattori(['QUALIFYING_RESULT']).prequalifica, tutto.prequalifica);
  assert.notDeepEqual(fattori([libere[2]]).prequalifica, tutto.prequalifica);
});

test('impara chi è più veloce, somma le probabilità a uno e a Monaco dà più peso alla qualifica', () => {
  const e = motore.costruisci(archivio(), { somiglianza }), t = e.at(-1), c = motore.stima(e, 'giovedi', t.indice);
  const classifica = motore.componi(t, 'giovedi', c);
  assert.ok(['pilota-0', 'pilota-1'].includes(classifica[0].pilota));
  assert.ok(['pilota-8', 'pilota-9'].includes(classifica.at(-1).pilota));
  assert.ok(Math.abs(classifica.reduce((s, r) => s + r.probabilitaVittoria, 0) - 1) < 1e-9);
  // Qualifica rovesciata: l'ultimo in pole. A Monaco risale più che altrove.
  const n = t.piloti.length, rovesciata = { ...t, posizioneQualifica: t.piloti.map((_, i) => i) };
  const k = motore.stima(e, 'sabato', t.indice), posizione = (cir) => motore.componi({ ...rovesciata, gara: { ...t.gara, c: cir } }, 'sabato', k)
    .find((r) => r.pilota === t.piloti[n - 1]).posizione;
  assert.ok(posizione('monaco') < posizione('monza'));
});

test('un GP futuro si prevede dai soli iscritti; le fasi non disputate sono rifiutate', async () => {
  const dati = archivio();
  for (const r of dati.gare) r.data = `${r.year}-06-10`;
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => [] });
  const o = await cli.prevedi(dati, { anno: 2012, round: 4, live: true }, { fetchImpl });
  assert.equal(o.fase, 'giovedi');
  assert.equal(o.verifica, null);
  assert.equal(o.classifica.length, 10);
  await assert.rejects(cli.prevedi(dati, { anno: 2012, round: 4, live: true, fase: 'sabato' }, { fetchImpl }), /non ancora disponibile/);
});

test('sessioni OpenF1: solo quelle concluse del weekend, piloti abbinati per cognome, terzi piloti esclusi', async () => {
  const gara = { id: 'x', year: 2027, data: '2027-03-14', iscritti: [{ d: 'max-verstappen', t: 'red-bull' }, { d: 'carlos-sainz-jr', t: 'williams' }] };
  const risposte = { sessions: [
    { session_key: 1, meeting_key: 9, session_name: 'Practice 1', date_start: '2027-03-12T11:00:00Z', date_end: '2027-03-12T12:00:00Z' },
    { session_key: 2, meeting_key: 9, session_name: 'Qualifying', date_start: '2027-03-13T15:00:00Z', date_end: '2027-03-13T16:00:00Z' },
    { session_key: 3, meeting_key: 8, session_name: 'Practice 1', date_start: '2027-02-12T11:00:00Z', date_end: '2027-02-12T12:00:00Z' }],
  drivers: [{ driver_number: 3, last_name: 'Verstappen' }, { driver_number: 55, last_name: 'Sainz' }, { driver_number: 99, last_name: 'Prova' }],
  session_result: [{ position: 2, driver_number: 3, duration: 90.5 }, { position: 1, driver_number: 55, duration: 90.1 }, { position: 3, driver_number: 99, duration: 91 }] };
  const fetchImpl = async (url) => ({ ok: true, status: 200, json: async () => structuredClone(risposte[url.match(/v1\/(\w+)/)[1]]) });
  const righe = await cli.leggiSessioniLive(gara, { fetchImpl, adesso: Date.parse('2027-03-12T20:00:00Z') });
  assert.deepEqual(righe.map((r) => [r.type, r.d, r.ft]), [['FREE_PRACTICE_1_RESULT', 'carlos-sainz-jr', 90100], ['FREE_PRACTICE_1_RESULT', 'max-verstappen', 90500]]);
});

test('calendario 2027: ogni GP ha 22 iscritti con identificativi F1DB', () => {
  for (let round = 1; round <= 24; round++) assert.equal(new Set(cli.garaFutura(2027, round).iscritti.map((i) => i.d)).size, 22);
  assert.throws(() => cli.garaFutura(2027, 25), /non presente/);
});
