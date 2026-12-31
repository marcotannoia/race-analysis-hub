const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { PGlite } = require('@electric-sql/pglite');
const D = require('../services/motogp/dati'), F = require('../services/motogp/fonte'), A = require('../services/motogp/aggiorna'), P = require('../services/motogp/pagine'), R = require('../services/motogp/regole'), piloti = require('../services/motogp/piloti');
const { paginaStagione, paginaGara } = require('./fixtures/pagineMotogp');
const ANNO = 2027, base = D.leggiFile(), schede = new Map(base.piloti.map((p) => [p.id, p])), case_ = new Map(base.costruttori.map((c) => [c.id, c.nome])), MESI = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PILOTI = base.futuro.iscritti.map((x) => ({ id: x.p, nome: x.nome, link: x.pagina, naz: x.naz, num: x.num, team: x.team, moto: case_.get(x.casa) }));
const CALENDARIO = base.futuro.calendario.map((g) => ({ round: g.round, data: g.data, giorno: `${Number(g.data.slice(8))} ${MESI[Number(g.data.slice(5, 7)) - 1]}`, naz: g.naz, serie: `${g.nome} motorcycle Grand Prix`, ufficiale: g.ufficiale, sigla: `G${g.round}`, pagina: `${ANNO} ${g.nome} motorcycle Grand Prix`, circuito: base.circuiti.find((c) => c.id === g.circuito).link[0] }));
const ordine = (v, tabella) => v.map((p, i) => ({ nome: p.nome, pos: i + 1, griglia: ((i + 3) % v.length) + 1, tempo: i ? `+${i}.500` : '40:00.000', punti: tabella[i] ?? 0 }));
const corsa = (g, giro) => { const v = [...PILOTI.slice(giro), ...PILOTI.slice(0, giro)], gara = ordine(v, R.GARA); gara[21] = { ...gara[21], pos: null, tempo: 'Accident', punti: 0 }; return { pagina: g.pagina, gara, sprint: ordine(v.toReversed(), R.SPRINT), qualifica: ordine(v, []) }; };
const vuota = () => D.stagioneIniziale();
function mondo({ corse = [], sabato = null }) {
  const m = new Map([[F.titoloStagione(ANNO), { titolo: F.titoloStagione(ANNO), rev: 1, testo: paginaStagione({ anno: ANNO, calendario: CALENDARIO, piloti: PILOTI, corse, costruttori: [['Ducati', 37], ['Aprilia', 30], ['KTM', 20]], squadre: [['Aprilia Racing', 40], ['Ducati Lenovo Team', 30], ['Tech3', 10]] }) }]]);
  for (const c of [...corse, ...(sabato ? [sabato] : [])]) m.set(c.pagina, { titolo: c.pagina, rev: 2, testo: paginaGara({ gp: c.pagina, piloti: PILOTI, ...c, ...(c.annullata || c === sabato ? { gara: [] } : {}) }) });
  return { pagine: m, leggi: async (t) => new Map(t.filter((x) => m.has(x)).map((x) => [x, m.get(x)])) };
}
const costruisci = (corse, extra = {}) => F.costruisci({ base, precedente: vuota(), pagine: mondo({ corse, ...extra }).pagine, oggi: '2027-04-30' });

test('le pagine della stagione danno calendario, iscritti, gara, sprint, qualifica e classifiche', () => {
  const { stagione, attesa } = costruisci([corsa(CALENDARIO[0], 0), corsa(CALENDARIO[1], 3)]);
  assert.deepEqual(stagione.calendario.map((g) => [g.round, g.data, g.circuito, g.nome]), base.futuro.calendario.map((g) => [g.round, g.data, g.circuito, g.nome]));
  assert.deepEqual(stagione.iscritti.map((x) => [x.p, x.casa, x.num]), base.futuro.iscritti.map((x) => [x.p, x.casa, x.num])); assert.equal(stagione.schede.length, 0, 'nessun pilota noto riceve una seconda scheda'); assert.equal(stagione.circuiti.length, 0);
  assert.deepEqual(stagione.gare.map((g) => g.round), [1, 2]); const [g] = stagione.gare; assert.equal(g.gara.length, 22); assert.deepEqual([g.gara[0].p, g.gara[0].pos, g.gara[0].punti, g.gara[0].casa], [PILOTI[0].id, 1, 25, base.futuro.iscritti[0].casa]);
  const fuori = g.gara.find((r) => !r.pos); assert.equal(fuori.esito, 'DNF'); assert.equal(g.sprint[0].p, PILOTI[21].id); assert.equal(g.qualifica.length, 22); assert.deepEqual([g.pole.pilota, g.pole.tempo, g.veloce.giro, g.km], [PILOTI[0].id, 88652, 5, 4.554]);
  assert.equal(stagione.piloti.length, 22); assert.ok(stagione.piloti.every((x) => x.ricalcolati === undefined), 'la somma delle gare dà il totale pubblicato'); assert.deepEqual(stagione.costruttori.map((x) => [x.id, x.punti]), [['ducati', 37], ['aprilia', 30], ['ktm', 20]], 'la riga della fonte non è un costruttore'); assert.equal(stagione.squadre[0].id, 'aprilia-racing');
  assert.deepEqual(attesa.map((x) => x.round), [3, 4, 5].filter((r) => CALENDARIO[r - 1].data <= '2027-04-30'), 'le gare senza pagina restano in attesa');
});

test('prove libere e qualifica sprint entrano con la gara, senza confondersi con Moto2 e senza creare schede', () => {
  const c = { ...corsa(CALENDARIO[0], 0), prove: [['Combined Free Practice 1-2', ['FP1', 'FP2']], ['Free Practice 3', ['FP3']], ['Sprint Qualifying', ['SQ']]] }, { stagione } = costruisci([c]), g = stagione.gare[0];
  assert.deepEqual(Object.keys(g.prove).sort(), ['fp1', 'fp2', 'fp3', 'sq']); assert.equal(g.prove.fp1.length, 22); assert.deepEqual(g.prove.fp1[0], [PILOTI[0].id, 90100]); assert.deepEqual(g.prove.fp2[1], [PILOTI[1].id, 91101]); assert.equal(g.qualifica.length, 22); assert.equal(stagione.schede.length, 0);
  assert.equal(costruisci([corsa(CALENDARIO[0], 0)]).stagione.gare[0].prove, undefined, 'senza tabelle il campo non c’è');
  const vista = require('../services/motogp/archivio').gara(D.componi(stagione), ANNO, 1, 'it'); assert.equal(vista.prove.qualificaSprint[1].distaccoMs, 1); assert.deepEqual(vista.prove.warmUp, []);
});

test('una gara entra solo se le due letture concordano; dopo tre giorni poche righe discordi seguono la tabella mondiale', () => {
  const g = CALENDARIO[0], c = { ...corsa(g, 0), tabella: { [PILOTI[4].nome]: 6, [PILOTI[5].nome]: 5 } }, pagine = mondo({ corse: [c] }).pagine, in_data = (oggi) => F.costruisci({ base, precedente: vuota(), pagine, oggi });
  const subito = in_data(g.data); assert.equal(subito.stagione.gare.length, 0); assert.equal(subito.attesa[0].motivo, 'letture_discordi'); assert.deepEqual(subito.attesa[0].diversi.sort(), [PILOTI[4].id, PILOTI[5].id].sort());
  const dopo = in_data('2027-03-10').stagione.gare[0]; assert.deepEqual([dopo.gara[4].p, dopo.gara[4].stato, dopo.gara[4].letture], [PILOTI[5].id, 'discorde', { en: 6, tb: 5 }]);
  const molte = { ...corsa(g, 0), tabella: Object.fromEntries(PILOTI.slice(0, 6).map((p, i) => [p.nome, 6 - i])) }; assert.equal(F.costruisci({ base, precedente: vuota(), pagine: mondo({ corse: [molte] }).pagine, oggi: '2027-03-12' }).stagione.gare.length, 0, 'molte differenze non si correggono da sole');
});

test('gara annullata con sprint disputata: i punti del sabato valgono, la gara non conta', () => {
  const c = { ...corsa(CALENDARIO[0], 0), gara: [], annullata: true }, { stagione, attesa } = costruisci([c, corsa(CALENDARIO[1], 0)]), g = stagione.gare[0];
  assert.equal(g.annullata, true); assert.equal(g.gara.length, 0); assert.equal(g.sprint[0].punti, 12); assert.ok(!attesa.some((x) => x.round === 1)); assert.equal(stagione.calendario[0].annullata, true);
  const nuovo = D.componi(stagione), prima = D.componi(vuota()), t = piloti.totali(nuovo).get(PILOTI[21].id), t0 = piloti.totali(prima).get(PILOTI[21].id) ?? { vittorieSprint: 0, partenze: 0 }; assert.equal(t.vittorieSprint - t0.vittorieSprint, 2); assert.equal(t.partenze - t0.partenze, 1);
});

test('un esordiente riceve una scheda nuova e un omonimo già in griglia non si sdoppia', () => {
  const nuovo = { ...PILOTI[7], nome: 'Prova Esordiente', link: 'Prova Esordiente' }, v = PILOTI.map((p, i) => (i === 7 ? nuovo : p)), pagine = new Map([[F.titoloStagione(ANNO), { titolo: 'x', rev: 1, testo: paginaStagione({ anno: ANNO, calendario: CALENDARIO, piloti: v, corse: [] }) }]]);
  const { stagione } = F.costruisci({ base, precedente: vuota(), pagine, oggi: '2027-01-10' }); assert.deepEqual(stagione.schede.map((x) => x.id), ['prova-esordiente']); assert.equal(F.costruisci({ base, precedente: stagione, pagine, oggi: '2027-01-11' }).stagione.schede.length, 1);
});

test('tempi, tabelle e pause: i casi strani della fonte non rompono la lettura', () => {
  assert.equal(P.tempoMs('1:28.652'), 88652); assert.equal(P.classifiche('').gara ?? null, null); assert.equal(P.mondiale('testo senza tabelle'), null); assert.throws(() => F.costruisci({ base, precedente: vuota(), pagine: new Map(), oggi: '2027-03-10' }), /assente/);
  const v = vuota(), ora = (d) => Date.parse(d); assert.equal(A.pausa(v, ora('2027-01-10T10:00Z')), 24 * 3600000); assert.equal(A.pausa(v, ora('2027-03-07T15:00Z')), 30 * 60000); assert.equal(A.pausa(v, ora('2027-03-12T10:00Z')), 3 * 3600000, 'risultati attesi e non ancora pubblicati');
});

test('giro completo sul database: giovedì, sabato, domenica, senza ripetere il lavoro', async () => {
  const db = new PGlite(), adesso = (s) => Date.parse(s), chiamate = []; await db.exec('create role anon;create role authenticated;'); await db.exec(fs.readFileSync(path.join(__dirname, '../../supabase/migrations/20261231150000_motogp_live_season.sql'), 'utf8'));
  const client = { query: (s, v) => db.query(s, v) }, prevedi = async ({ gare, prossima }) => { chiamate.push([gare.length, prossima.round, Boolean(prossima.qualifica)]); return { modello: 'prova', anno: ANNO, round: prossima.round, circuito: prossima.circuito, fase: prossima.qualifica ? 'sabato' : 'giovedi', classifica: prossima.iscritti.map((x, i) => ({ p: x.p, casa: x.casa, posizione: i + 1, punteggio: -i })) }; }, leggiDb = async () => (await db.query('select data,update_state from motogp.live_season')).rows[0];
  try {
    const c1 = corsa(CALENDARIO[0], 0), giro = (quando, o) => A.esegui({ client, adesso: adesso(quando), prevedi, leggi: mondo(o).leggi });
    assert.equal((await giro('2027-03-04T10:00:00Z', {})).cambiata, true); assert.deepEqual(chiamate, [[0, 1, false]]); assert.equal((await giro('2027-03-04T10:10:00Z', {})).saltato, true, 'non rilegge prima del tempo');
    await giro('2027-03-06T18:00:00Z', { sabato: c1 }); assert.deepEqual(chiamate.at(-1), [0, 1, true], 'sabato entrano qualifica e sprint'); let r = await leggiDb(); assert.equal(r.data.gare.length, 0); assert.equal(r.data.previsione.fase, 'sabato'); assert.equal(r.data.previsione.giovedi.length, 22);
    await giro('2027-03-07T16:00:00Z', { corse: [c1] }); assert.deepEqual(chiamate.at(-1), [1, 2, false], 'dopo la gara si passa al Gran Premio seguente'); r = await leggiDb(); assert.deepEqual([r.data.gare.length, r.data.storico.map((x) => x.round), r.data.previsione.round], [1, [1], 2]);
    const prima = chiamate.length; assert.equal((await giro('2027-03-07T17:00:00Z', { corse: [c1] })).cambiata, false); assert.equal(chiamate.length, prima, 'senza novità la previsione non si rifà');
    await assert.rejects(giro('2027-03-08T10:00:00Z', {}), /incompleta/); r = await leggiDb(); assert.equal(r.data.gare.length, 1, 'una pagina danneggiata non cancella le gare buone'); assert.match(r.update_state.errore, /incompleta/);
    await db.exec('set role anon'); await assert.rejects(db.query('select * from motogp.live_season')); await db.exec('reset role'); await assert.rejects(db.query("insert into motogp.live_season(season,data) values(2020,'{}')"));
  } finally { await db.close(); }
});
