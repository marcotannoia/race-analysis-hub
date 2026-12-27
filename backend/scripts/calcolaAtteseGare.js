// Che cosa ci si aspettava da ogni pilota in ogni gara, con le sole informazioni anteriori (motore del weekend).
// Alimenta sorprese e delusioni, consigli e simulatore. Legge il database in sola lettura.
//   node backend/scripts/calcolaAtteseGare.js --da 2014 --a 2026
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const motore = require('../services/motoreWeekend');
const { leggiArchivio, indiciModelloPesi } = require('./prevediWeekend');
const arrotonda = (x) => Math.round(x * 1000) / 1000;

function attese(dati, da, a) {
  const esempi = motore.costruisci(dati), partenze = {}, out = [];
  const righe = (id, tipo) => new Map(dati.d.filter((r) => r.id === id && r.type === tipo).map((r) => [r.d, r]));
  for (const e of esempi.filter((x) => x.gara.year >= da && x.gara.year <= a && x.ordine)) {
    const previsioni = {};
    for (const fase of ['giovedi', 'sabato']) {
      partenze[fase] = motore.stima(esempi, fase, e.indice, partenze[fase]);
      previsioni[fase] = new Map(motore.componi(e, fase, partenze[fase], indiciModelloPesi(dati, e, fase)).map((r) => [r.pilota, r]));
    }
    const gara = righe(e.gara.id, 'RACE_RESULT'), qualifica = righe(e.gara.id, 'QUALIFYING_RESULT');
    out.push({ raceId: e.gara.id, anno: e.gara.year, round: e.gara.round, circuitId: e.gara.c,
      piloti: e.piloti.map((p, i) => ({ pilota: p, scuderia: gara.get(p).t, attesoGiovedi: previsioni.giovedi.get(p).posizione, punteggioGiovedi: arrotonda(previsioni.giovedi.get(p).punteggio),
        attesoSabato: previsioni.sabato.get(p).posizione, punteggioSabato: arrotonda(previsioni.sabato.get(p).punteggio),
        qualifica: qualifica.get(p)?.p ?? null, griglia: gara.get(p).g ?? null, arrivo: e.ordine[i], regolare: e.regolari[i] })) });
  }
  return out;
}

async function main() {
  const valore = (n) => Number(process.argv[process.argv.indexOf(`--${n}`) + 1]);
  const da = valore('da') || 2014, a = valore('a') || 2026;
  const gare = attese(await leggiArchivio(), da, a);
  const uscita = process.argv.includes('--uscita') ? process.argv[process.argv.indexOf('--uscita') + 1] : path.join(__dirname, `../data/attese-gare-${da}-${a}.json.gz`);
  fs.writeFileSync(uscita, zlib.gzipSync(JSON.stringify({ versione: motore.VERSIONE, da, a, gare }), { level: 9 }));
  console.log(`${gare.length} gare, ${uscita}`);
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
