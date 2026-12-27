// Dopo ogni gara della stagione: voti di passo e gomme, stint e neutralizzazioni, misurati e salvati senza interventi.
const statoApp = require('./stato'), dati = require('./dati');
const { inserisciVoti, inserisciStint } = require('../archivioTabelle');
const { VERSIONE_STINT } = require('../giri/misuraGara');
const CHIAVE = 'app_gare'; // riepiloghi delle gare nuove, che si aggiungono a quelli del file 2023-2026

async function leggiRiepiloghi(query) { return (await query('select status from editorial.automation_state where job_name=$1', [CHIAVE])).rows[0]?.status?.gare ?? []; }
async function salva(client, { raceId, voti, stint, riepilogo }) {
  await client.query('begin');
  try {
    // La gara è riscritta per intero: dopo una rettifica non restano righe vecchie.
    for (const t of ['driver_race_rating', 'tyre_stint']) await client.query(`delete from ratings.${t} where race_id=$1`, [raceId]);
    await inserisciVoti(client, voti); await inserisciStint(client, stint, VERSIONE_STINT);
    const altre = (await leggiRiepiloghi((...a) => client.query(...a))).filter((g) => g.raceId !== raceId);
    await statoApp.scrivi(client, CHIAVE, { gare: [...altre, riepilogo].sort((a, b) => a.raceId - b.raceId) });
    await client.query('commit');
  } catch (e) { await client.query('rollback').catch(() => {}); throw e; }
}
let base = null;
const riepiloghi = () => dati.conMemoria('riepiloghi-gare', async () => {
  base ||= dati.leggiGz('riepilogo-gare-2023-2026.json.gz').gare;
  const nuove = await leggiRiepiloghi(async (...a) => ({ rows: await dati.righe(...a) })), note = new Set(nuove.map((g) => g.raceId));
  return nuove.length ? [...base.filter((g) => !note.has(g.raceId)), ...nuove] : base;
});
module.exports = { salva, riepiloghi };
