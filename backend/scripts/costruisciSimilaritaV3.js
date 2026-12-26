// Costruisce data/similarita-circuiti-v3.json da telemetria omogenea, catalogo v2
// (temperature e tipologia) e fonti tecniche raccolte. Uso: node backend/scripts/costruisciSimilaritaV3.js
const fs = require('node:fs');
const path = require('node:path');
const telemetria = require('../data/telemetria-circuiti-2026.json');
const catalogoV2 = require('../data/similarita-circuiti-2026.json');
const fonti = require('../data/fonti-circuiti-v3.json');
const { CRITERI, VERSIONE } = require('../services/similaritaCircuitiV3');

const METODI = {
  trattoPienoGasM: 'Tratto continuo più lungo con acceleratore ≥95% nel giro di qualifica.',
  pienoGasPercentuale: 'Quota di distanza del giro con acceleratore ≥95%.',
  velocitaMassimaKmh: 'Massimo della velocità nel giro.', velocitaMinimaKmh: 'Minimo della velocità nel giro.',
  curveLenteMedie: 'Curve oltre 1 g laterale e 10 gradi, percorse sotto 210 km/h alla corda.',
  curveVeloci: 'Curve oltre 1 g laterale e 10 gradi, percorse oltre 210 km/h alla corda.',
  energiaFrenata: 'Somma delle riduzioni di v²/2 in frenata, divisa per i km del giro.',
  frenateForti: 'Decelerazioni continue che tolgono almeno 80 km/h.',
  cambiDirezionePerKm: 'Alternanze destra/sinistra con raggio sotto 400 m, per km.',
};

function campi(circuitId, v2) {
  const t = telemetria.circuiti[circuitId], f = fonti.circuiti[circuitId] || {};
  const url = `https://api.openf1.org/v1/laps?session_key=${t.sessionKey}`;
  const nota = t.riportatoAl2026 ? ' Giro 2025 riportato al livello 2026 con lo scarto medio delle piste comuni.' : '';
  const esito = Object.fromEntries(Object.entries(METODI).filter(([k]) => Number.isFinite(t.misure[k]))
    .map(([k, metodo]) => [k, { valore: t.misure[k], stato: t.riportatoAl2026 ? 'stimato' : 'derivato', fonti: [url], metodo: metodo + nota, stagioneMisura: t.stagione }]));
  for (const k of ['temperaturaAriaC', 'temperaturaAsfaltoC', 'tipologia']) {
    const voce = v2?.campi[k] ?? f[k];
    if (voce) esito[k] = { valore: voce.valore, stato: voce.stato, fonti: voce.fonti, metodo: voce.metodo, ...(voce.anni && { anni: voce.anni }) };
  }
  for (const k of ['caricoAerodinamico', 'zoneRettilineo']) if (f[k]) esito[k] = f[k];
  return esito;
}

function costruisci() {
  const perId = new Map(Object.values(catalogoV2.circuiti).map((c) => [c.circuitId, c]));
  const circuiti = {};
  for (const circuitId of [...perId.keys(), ...Object.keys(fonti.aggiuntivi)]) {
    const v2 = perId.get(circuitId), base = v2 || fonti.aggiuntivi[circuitId];
    circuiti[base.slug] = { slug: base.slug, circuitId, grandPrixId: base.grandPrixId, nome: base.nome, round: v2?.round ?? null,
      meteoEdizioni: base.meteoEdizioni || [], campi: campi(circuitId, v2) };
  }
  return { versione: VERSIONE, stagione: 2026, aggiornatoIl: fonti.aggiornatoIl, criteriAttivi: CRITERI.length, circuiti };
}

if (require.main === module) {
  const catalogo = costruisci();
  fs.writeFileSync(path.join(__dirname, '../data/similarita-circuiti-v3.json'), JSON.stringify(catalogo, null, 1) + '\n');
  console.log(`${Object.keys(catalogo.circuiti).length} circuiti, ${CRITERI.length} criteri.`);
}
module.exports = { costruisci };
