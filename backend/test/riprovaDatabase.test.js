const test = require('node:test'), assert = require('node:assert/strict');
const { creaRiprova, transitorio } = require('../utils/riprovaDatabase');

const errore = (message, code) => Object.assign(new Error(message), code ? { code } : {});
function orologio() {
  const o = { t: 0, attese: [], avvisi: [] };
  o.opzioni = { adesso: () => o.t, attendi: async (ms) => { o.attese.push(ms); o.t += ms; }, avvisa: (m) => o.avvisi.push(m) };
  return o;
}

test('riprova gli errori del riavvio del database e poi prosegue', async () => {
  const o = orologio(), sequenza = [errore('terminating connection due to administrator command', '57P01'),
    errore('the database system is not accepting connections', '57P03'), errore('connect ECONNREFUSED', 'ECONNREFUSED')];
  let chiamate = 0;
  const esito = await creaRiprova(o.opzioni)(async () => { chiamate++; if (sequenza.length) throw sequenza.shift(); return 'ok'; });
  assert.equal(esito, 'ok'); assert.equal(chiamate, 4);
  assert.deepEqual(o.attese, [1000, 2000, 4000]); assert.equal(o.avvisi.length, 3);
});

test('configurazione e credenziali errate falliscono subito', async () => {
  for (const e of [errore('password authentication failed', '28P01'), errore('relation "x" does not exist', '42P01'), errore('SUPABASE_DB_URL non configurata')]) {
    const o = orologio(); let chiamate = 0;
    await assert.rejects(creaRiprova(o.opzioni)(async () => { chiamate++; throw e; }), e);
    assert.equal(chiamate, 1); assert.deepEqual(o.attese, []);
  }
});

test('il limite è complessivo per tutto l’avvio e restituisce l’ultimo errore', async () => {
  const o = orologio(), riprova = creaRiprova({ ...o.opzioni, durataMs: 60000 });
  const giu = errore('timeout exceeded when trying to connect');
  await assert.rejects(riprova(async () => { throw giu; }), giu);
  assert.ok(o.t <= 60000 && o.t > 40000); assert.ok(Math.max(...o.attese) <= 15000);
  const prima = o.attese.length; o.t = 60000;
  await assert.rejects(riprova(async () => { throw giu; }), giu);
  assert.equal(o.attese.length, prima);
});

test('riconosce gli errori anche se racchiusi e quelli senza codice di pg', () => {
  assert.ok(transitorio(errore('Connection terminated unexpectedly')));
  assert.ok(transitorio(errore('sovraccarico', '53300')));
  assert.ok(transitorio(Object.assign(new AggregateError([errore('x', 'ECONNREFUSED')]))));
  assert.ok(transitorio(new Error('lettura', { cause: errore('x', '08006') })));
  assert.equal(transitorio(undefined), false);
});
