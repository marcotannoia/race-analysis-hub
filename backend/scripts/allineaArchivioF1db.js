// Allinea l'archivio F1DB dal 2023 alla release indicata, con le correzioni verificate.
// Uso: node scripts/allineaArchivioF1db.js CARTELLA_JSON [--uscita FILE] [--prova | --apply]   (senza opzioni: sola lettura; --prova scrive, controlla e annulla)
// Ripristino: node scripts/allineaArchivioF1db.js --ripristina FILE [--apply]
const fs = require('node:fs'), path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { Client } = require('pg');
const { configurazione } = require('../relational/connessione');
const { conCorrezioni } = require('../services/correzioniF1db');
const { differenze, scrivi, ripristina } = require('../services/allineaF1db');

async function main() {
  const [cartella] = process.argv.slice(2), apply = process.argv.includes('--apply'), scrive = apply || process.argv.includes('--prova'), i = process.argv.indexOf('--uscita');
  if (cartella === '--ripristina') {
    const c = new Client(configurazione()); await c.connect();
    try {
      await c.query('begin'); await c.query('select pg_advisory_xact_lock(182026)');
      const fatti = await ripristina(c, JSON.parse(fs.readFileSync(process.argv[3])));
      await c.query(apply ? 'commit' : 'rollback');
      console.log(JSON.stringify({ stato: apply ? 'ripristinato' : 'simulazione', fatti }, null, 1));
    } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { await c.end(); }
    return;
  }
  if (!cartella || cartella.startsWith('--')) throw new Error('Indicare la cartella JSON di F1DB');
  const uscita = i > 0 ? process.argv[i + 1] : null;
  if (apply && !uscita) throw new Error('Per scrivere serve --uscita: è la copia dei valori precedenti');
  const carica = conCorrezioni((n) => JSON.parse(fs.readFileSync(path.join(cartella, n))));
  const c = new Client(configurazione()); await c.connect();
  try {
    await c.query(scrive ? 'begin' : 'begin read only');
    if (scrive) { await c.query("set local lock_timeout='10s'"); await c.query('select pg_advisory_xact_lock(182026)'); }
    const diff = await differenze(c, carica), conta = {};
    for (const d of diff) { const k = `${d.tabella} ${d.tipo}`; conta[k] = (conta[k] || 0) + 1; }
    if (uscita) fs.writeFileSync(uscita, `[\n${diff.map((d) => JSON.stringify(d)).join(',\n')}\n]\n`, { mode: 0o600 });
    let scritte = null;
    if (scrive) {
      scritte = await scrivi(c, diff);
      const resto = (await differenze(c, carica)).filter((d) => d.tipo !== 'in più');
      if (resto.length) throw new Error(`Restano ${resto.length} differenze: ${JSON.stringify(resto[0]).slice(0, 400)}`);
      if (!apply) { // il ripristino deve riportare esattamente ai valori di partenza
        await ripristina(c, diff);
        const dopo = (await differenze(c, carica)).map((d) => JSON.stringify(d)).sort().join(), atteso = diff.map((d) => JSON.stringify(d)).sort().join();
        if (dopo !== atteso) throw new Error('Il ripristino non riporta ai valori di partenza');
      }
    }
    await c.query(apply ? 'commit' : 'rollback');
    console.log(JSON.stringify({ stato: apply ? 'applicato' : scrive ? 'prova riuscita, annullata' : 'sola lettura', differenze: conta, scritte }, null, 1));
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { await c.end(); }
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
