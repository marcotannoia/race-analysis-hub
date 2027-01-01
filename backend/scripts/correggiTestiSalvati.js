// Corregge nel database i testi già scritti, con le regole di lib/correzioniTraduzioni.js.
// Uso: node scripts/correggiTestiSalvati.js [--uscita FILE] [--prova | --apply]   (senza opzioni: sola lettura; --prova scrive, controlla e annulla)
// Ripristino: node scripts/correggiTestiSalvati.js --ripristina FILE [--apply]
const fs = require('node:fs'), path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { Client } = require('pg');
const { configurazione } = require('../relational/connessione');
const { correggiDocumento, correggiTesto } = require('./lib/correzioniTraduzioni');

// Ogni tabella: chiave con i tipi, colonna corretta e regola.
// editorial.post_gp_update resta fuori: conserva i valori precedenti di ogni revisione, che non vanno riscritti.
const TESTI = { analysis_id: 'bigint', locale: 'text', season: 'integer', field: 'text' };
const TABELLE = [
  { nome: 'catalog.team', chiave: { id: 'bigint' }, colonna: 'name', tipo: 'text', regola: (r) => correggiTesto(r.name, 'it') },
  { nome: 'editorial.driver_analysis_text', chiave: TESTI, colonna: 'content', tipo: 'text', regola: (r) => correggiTesto(r.content, r.locale) },
  { nome: 'editorial.team_analysis_text', chiave: TESTI, colonna: 'content', tipo: 'text', regola: (r) => correggiTesto(r.content, r.locale) },
  { nome: 'editorial.source_document', chiave: { collection_name: 'text', mongo_id: 'char(24)' }, colonna: 'payload', tipo: 'jsonb', regola: (r) => correggiDocumento(r.payload), anche: ',imported_at=now()' },
];

async function differenze(c) {
  const esito = [];
  for (const t of TABELLE) {
    const chiavi = Object.keys(t.chiave);
    for (const r of (await c.query(`select ${chiavi},${t.colonna},md5(${t.colonna}::text) impronta from ${t.nome}`)).rows) {
      const nuovo = t.regola(r);
      if (JSON.stringify(nuovo) !== JSON.stringify(r[t.colonna])) esito.push({ tabella: t.nome, chiave: Object.fromEntries(chiavi.map((k) => [k, r[k]])), impronta: r.impronta, vecchio: r[t.colonna], nuovo });
    }
  }
  return esito;
}
// Scrive solo dove il valore è ancora quello letto (stessa impronta): se un altro lavoro lo ha cambiato, tutto si annulla.
// Restituisce le stesse righe con l'impronta del valore scritto, che serve al ripristino.
async function scrivi(c, diff, a = 'nuovo') {
  const fatte = [];
  for (const t of TABELLE) {
    const righe = diff.filter((d) => d.tabella === t.nome), chiavi = Object.keys(t.chiave), passo = t.tipo === 'jsonb' ? 20 : 1000;
    for (let i = 0; i < righe.length; i += passo) {
      const blocco = righe.slice(i, i + passo);
      const r = await c.query(`update ${t.nome} s set ${t.colonna}=x.valore${t.anche || ''}
        from jsonb_to_recordset($1::jsonb) x(n integer,impronta text,${chiavi.map((k) => `${k} ${t.chiave[k]}`)},valore ${t.tipo})
        where ${chiavi.map((k) => (k === 'season' ? 's.season is not distinct from x.season' : `s.${k}=x.${k}`)).join(' and ')} and md5(s.${t.colonna}::text)=x.impronta
        returning x.n,md5(s.${t.colonna}::text) impronta`, [JSON.stringify(blocco.map((d, n) => ({ n, impronta: d.impronta, ...d.chiave, valore: d[a] })))]);
      if (r.rows.length !== blocco.length) throw new Error(`${t.nome}: ${r.rows.length} righe scritte su ${blocco.length}`);
      for (const x of r.rows) fatte.push({ ...blocco[x.n], impronta: x.impronta });
    }
  }
  return fatte;
}

async function main() {
  const args = process.argv.slice(2), apply = args.includes('--apply'), prova = args.includes('--prova'), scrive = apply || prova;
  const dopo = (nome) => (args.includes(nome) ? args[args.indexOf(nome) + 1] : null), uscita = dopo('--uscita'), copia = dopo('--ripristina');
  if (apply && !copia && !uscita) throw new Error('Per scrivere serve --uscita: è la copia dei valori precedenti');
  const c = new Client(configurazione()); await c.connect();
  try {
    const apri = async () => { // senza scadenze una transazione interrotta resterebbe appesa e fermerebbe gli automatismi
      await c.query('begin');
      await c.query("set local lock_timeout='10s'"); await c.query("set local statement_timeout='60s'"); await c.query("set local idle_in_transaction_session_timeout='60s'");
      await c.query('select pg_advisory_xact_lock(182026)');
    };
    if (copia) {
      const righe = JSON.parse(fs.readFileSync(copia));
      await apri();
      const fatte = await scrivi(c, righe, 'vecchio');
      await c.query(apply ? 'commit' : 'rollback');
      return console.log(JSON.stringify({ stato: apply ? 'ripristinato' : 'simulazione', righe: fatte.length }));
    }
    // Lettura e calcolo restano fuori dalla transazione di scrittura: se intanto una riga cambia, l'impronta non torna e nulla viene scritto.
    const diff = await differenze(c), conta = {};
    for (const d of diff) conta[d.tabella] = (conta[d.tabella] || 0) + 1;
    let fatte = diff;
    if (scrive) {
      await apri();
      fatte = await scrivi(c, diff);
      if (prova) { // il ripristino deve riportare ogni riga all'impronta di partenza
        const tornate = await scrivi(c, fatte, 'vecchio'), firma = (l) => l.map((d) => JSON.stringify([d.tabella, d.chiave, d.impronta])).sort().join();
        if (firma(tornate) !== firma(diff)) throw new Error('Il ripristino non riporta ai valori di partenza');
      }
    }
    if (uscita) fs.writeFileSync(uscita, JSON.stringify(fatte), { mode: 0o600 }); // prima del commit: senza copia non si scrive
    if (scrive) await c.query(apply ? 'commit' : 'rollback');
    console.log(JSON.stringify({ stato: apply ? 'applicato' : scrive ? 'prova riuscita, annullata' : 'sola lettura', righe: conta }, null, 1));
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { await c.end(); }
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
module.exports = { differenze, scrivi, TABELLE };
