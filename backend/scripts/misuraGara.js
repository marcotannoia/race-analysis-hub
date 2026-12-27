// Misura una gara appena importata e stampa le righe da salvare. Il database è letto in sola lettura.
// --parziale accetta i giri incompleti: OpenF1 a volte non li recupera più (Miami 2025 ne ha poco più della metà).
//   node backend/scripts/misuraGara.js --anno 2027 --round 1 --meeting 1310 --fonte https://github.com/f1db/f1db/releases/tag/v2027.1.0
const path = require('node:path');
const { leggiGara, scaricaGiri, misura } = require('../services/giri/misuraGara');
const { leggiJson } = require('./prevediWeekend');

async function main() {
  const valore = (n) => { const i = process.argv.indexOf(`--${n}`); if (i < 0 || !process.argv[i + 1]) throw new Error(`Manca --${n}`); return process.argv[i + 1]; };
  const anno = Number(valore('anno')), round = Number(valore('round')), meeting = Number(valore('meeting')), fonteRisultati = valore('fonte');
  require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
  const { Client } = require('pg'), client = new Client(require('../relational/connessione').configurazione()); await client.connect(); let dati;
  try { await client.query('set default_transaction_read_only = on'); dati = await leggiGara((sql, v) => client.query(sql, v), anno, round); } finally { await client.end(); }
  console.log(JSON.stringify(misura(dati, await scaricaGiri(meeting, (url) => leggiJson(url, fetch)), { fonteRisultati, minimo: process.argv.includes('--parziale') ? 0.4 : 0.9 })));
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
