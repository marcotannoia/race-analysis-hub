const test = require('node:test'), assert = require('node:assert/strict');
const originale = require('../data/f1db-v2026.17.0-derivato.json');
const { campioniCorrenti, caricaRuntime } = require('../services/runtimeF1db');

// Un archivio finto: conta le letture del contenuto, che pesa decine di MB, e quelle della sola data.
function archivio(ultimo) {
  const a = { ultimo, leggere: 0, pesanti: 0, campioni: [ultimo], blocco: null, errore: null };
  a.query = async (sql) => {
    if (sql.includes('payload')) a.pesanti++; else a.leggere++;
    if (a.blocco) await a.blocco;
    if (a.errore) throw a.errore;
    if (!sql.includes('payload')) return { rows: [{ ultimo: a.ultimo }] };
    return { rows: [{ versione: a.ultimo, runtime: { snapshot: { metadati: originale.metadati }, campioni: a.campioni } }] };
  };
  return a;
}
const attendi = () => new Promise((r) => setTimeout(r, 20));

test('il controllo periodico non rilegge il contenuto e non fa aspettare le pagine', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const db = archivio('v1');
  await caricaRuntime(db, true);
  assert.deepEqual(campioniCorrenti(null), ['v1']);
  const pesanti = db.pesanti;

  // Nessuna novità: si legge solo la data.
  t.mock.timers.tick(31000);
  await caricaRuntime(db); await attendi();
  assert.equal(db.pesanti, pesanti); assert.equal(db.leggere, 2);

  // Database lentissimo: la pagina passa subito e la novità arriva appena pronta.
  let sblocca; db.blocco = new Promise((r) => { sblocca = r; }); db.ultimo = 'v2'; db.campioni = ['v2'];
  t.mock.timers.tick(31000);
  const esito = await Promise.race([caricaRuntime(db).then(() => 'subito'), attendi().then(() => 'fermo')]);
  assert.equal(esito, 'subito'); assert.deepEqual(campioniCorrenti(null), ['v1']);
  sblocca(); await attendi();
  assert.deepEqual(campioniCorrenti(null), ['v2']);
});

test('un errore del controllo periodico non rompe le pagine, quello all\'avvio si vede', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 3600000 });
  t.mock.method(console, 'error', () => {});
  const db = archivio('v3'); await caricaRuntime(db, true);
  db.errore = new Error('database assente'); t.mock.timers.tick(31000);
  await caricaRuntime(db); await attendi();
  assert.deepEqual(campioniCorrenti(null), ['v3']);
  await assert.rejects(caricaRuntime(db, true), /database assente/);
});
