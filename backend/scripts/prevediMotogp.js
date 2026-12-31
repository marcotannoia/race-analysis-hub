// Previsione del prossimo Gran Premio MotoGP in un processo a parte. Legge da stdin { gare, prossima } e scrive la classifica in JSON.
//   echo '{}' | node backend/scripts/prevediMotogp.js     prima gara della stagione in calendario
const { leggiFile } = require('../services/motogp/dati'), { prevedi, PRIMO_ANNO } = require('../services/motogp/motore');
function calcola({ gare = [], prossima = null }) {
  const f = leggiFile(), g = f.futuro.calendario[0], scelta = prossima ?? { anno: f.futuro.anno, round: g.round, circuito: g.circuito, iscritti: f.futuro.iscritti };
  return prevedi([...f.stagioni.filter((s) => s.anno >= PRIMO_ANNO), { anno: scelta.anno, gare }], scelta);
}
if (require.main === module) { let testo = ''; process.stdin.setEncoding('utf8').on('data', (x) => { testo += x; }).on('end', () => { try { process.stdout.write(JSON.stringify(calcola(JSON.parse(testo || '{}')))); } catch (e) { console.error(e.message); process.exitCode = 1; } }); }
module.exports = { calcola };
