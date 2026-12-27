// Ricava dall'archivio dei giri il riepilogo compatto usato dall'app: safety car, bandiere rosse, pioggia e stint.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const { leggiGz } = require('../services/app/dati');

function riepiloga(archivio) {
  return { versione: 'riepilogo-gare-v1', fonte: 'https://openf1.org/docs/', legenda: 'stint: [mescola S/M/H/I/W, giri, ultimo giro]',
    gare: archivio.sessioni.map((x) => ({ raceId: x.raceId, anno: x.year, round: x.round, circuitId: x.circuitId, data: x.data, safetyCar: x.riepilogo.safetyCar, vsc: x.riepilogo.vsc, bandiereRosse: x.riepilogo.bandiereRosse, pioggia: x.riepilogo.pioggiaRegistrata, fonte: x.fonti.race_control.url,
      stint: Object.fromEntries(x.piloti.filter((p) => p.gomme.stint?.length).map((p) => [p.driverId, p.gomme.stint.map((t) => [(t.mescola || '?')[0], t.giri, t.giroFine])])) })) };
}
const uscita = process.argv[2] || path.join(__dirname, '../data/riepilogo-gare-2023-2026.json.gz'), o = riepiloga(leggiGz('evidenze-giri-archivio-2023-2026.json.gz'));
fs.writeFileSync(uscita, zlib.gzipSync(JSON.stringify(o), { level: 9 })); console.log(`${o.gare.length} gare in ${uscita}`);
