// Importa da un rilascio F1DB le gare concluse della stagione, senza passare dal catalogo editoriale dei GP.
const { createHash } = require('node:crypto');
const { TIPI, righeSessione, snake } = require('../preparaPostGp');
const { inserisciRecord } = require('../salvaPostGpAutomatico');
const riga = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [snake(k), Array.isArray(v) ? v.join(';') : v]));

const lettore = (fonte) => (n) => (fonte.nomi.includes(`f1db-${n}.json`) ? fonte.carica(`f1db-${n}.json`) : []);

// Gare concluse del rilascio. L'impronta cambia quando F1DB corregge i risultati: allora verifica e misure si ripetono.
function gareComplete(fonte, anno) {
  const file = lettore(fonte);
  const risultati = file('races-race-results').filter((r) => r.year === anno), qualifiche = file('races-qualifying-results').filter((r) => r.year === anno);
  const conta = (v) => { const m = new Map(); for (const r of v) m.set(r.raceId, (m.get(r.raceId) || 0) + 1); return m; }, nr = conta(risultati), nq = conta(qualifiche);
  // Una gara entra solo completa: niente classifiche a metà.
  return file('races').filter((r) => r.year === anno && nr.get(r.id) >= 10 && nq.get(r.id) >= 10).map((g) => { const mie = (v) => v.filter((r) => r.raceId === g.id), gara = mie(risultati);
    return { raceId: g.id, round: g.round, circuitId: g.circuitId, risultati: gara, impronta: createHash('sha256').update(JSON.stringify([gara, mie(qualifiche), mie(file('races-starting-grid-positions')), mie(file('races-pit-stops'))])).digest('hex').slice(0, 16) }; });
}
// Iscritti, telai, motori e totali dei motoristi: cambiano a ogni gara insieme ai risultati.
function iscritti(annuali, scelti) {
  const base = ['year', 'entrant_id', 'constructor_id', 'engine_manufacturer_id'], di = (n, k) => new Set(annuali(n).map((r) => r[k]));
  return [['f1db.entrant', ['id'], scelti('entrants', di('seasons-entrants', 'entrant_id'))], ['f1db.chassis', ['id'], scelti('chassis', di('seasons-entrants-chassis', 'chassis_id'))], ['f1db.engine', ['id'], scelti('engines', di('seasons-entrants-engines', 'engine_id'))],
    ['f1db.season_entrant', ['year', 'entrant_id'], annuali('seasons-entrants')], ['f1db.season_entrant_constructor', base, annuali('seasons-entrants-constructors')],
    ['f1db.season_entrant_chassis', [...base, 'chassis_id'], annuali('seasons-entrants-chassis')], ['f1db.season_entrant_engine', [...base, 'engine_id'], annuali('seasons-entrants-engines')],
    ['f1db.season_entrant_tyre_manufacturer', [...base, 'tyre_manufacturer_id'], annuali('seasons-entrants-tyre-manufacturers')], ['f1db.season_entrant_driver', [...base, 'driver_id'], annuali('seasons-entrants-drivers')],
    ['f1db.season_engine_manufacturer', ['year', 'engine_manufacturer_id'], annuali('seasons-engine-manufacturers')], ['f1db.season_tyre_manufacturer', ['year', 'tyre_manufacturer_id'], annuali('seasons-tyre-manufacturers')]];
}
// `rounds`: le gare da scrivere, cioè quelle già confrontate con la classifica FIA.
function prepara(fonte, anno, rounds) {
  const file = lettore(fonte), gare = file('races').filter((r) => r.year === anno && rounds.includes(r.round)), id = new Set(gare.map((g) => g.id));
  const sessioni = Object.entries(TIPI).flatMap(([n, [tipo, prefisso]]) => righeSessione(file(`races-${n}`).filter((r) => id.has(r.raceId)), tipo, prefisso));
  // Anche chi è iscritto ma non ha ancora girato: le tabelle degli iscritti lo richiamano.
  const elenco = file('seasons-entrants-drivers').filter((r) => r.year === anno).map(riga), usati = (k) => new Set([...sessioni, ...elenco].map((r) => r[k]).filter(Boolean)), scelti = (n, ids) => file(n).filter((r) => ids.has(r.id)).map(riga);
  const circuiti = new Set(gare.map((g) => g.circuitId)), tracciati = new Set(gare.map((g) => g.circuitLayoutId)), gp = new Set(gare.map((g) => g.grandPrixId));
  const annuali = (n) => file(n).filter((r) => r.year === anno && (r.raceId === undefined || id.has(r.raceId))).map(riga);
  const tabelle = [['f1db.season', ['year'], file('seasons').filter((r) => r.year === anno).map(riga)], ['f1db.driver', ['id'], scelti('drivers', usati('driver_id'))], ['f1db.constructor', ['id'], scelti('constructors', usati('constructor_id'))],
    ['f1db.engine_manufacturer', ['id'], scelti('engine-manufacturers', usati('engine_manufacturer_id'))], ['f1db.tyre_manufacturer', ['id'], scelti('tyre-manufacturers', usati('tyre_manufacturer_id'))], ['f1db.grand_prix', ['id'], scelti('grands-prix', gp)],
    ['f1db.circuit', ['id'], scelti('circuits', circuiti)], ['f1db.circuit_layout', ['id'], scelti('circuits-layouts', tracciati)], ['f1db.race', ['id'], gare.map(riga)], ['f1db.race_data', ['race_id', 'type', 'position_display_order'], sessioni],
    ['f1db.race_driver_standing', ['race_id', 'position_display_order'], annuali('races-driver-standings')], ['f1db.race_constructor_standing', ['race_id', 'position_display_order'], annuali('races-constructor-standings')],
    ['f1db.season_driver', ['year', 'driver_id'], annuali('seasons-drivers')], ['f1db.season_constructor', ['year', 'constructor_id'], annuali('seasons-constructors')], ...iscritti(annuali, scelti)];
  return { gare: gare.map((g) => ({ raceId: g.id, round: g.round, circuitId: g.circuitId })), tabelle };
}
async function salva(client, piano) {
  if (!piano.gare.length) return;
  await client.query('begin');
  try {
    await client.query("set local statement_timeout='120s'");
    const ids = piano.gare.map((g) => g.raceId);
    // Una rettifica può accorciare una classifica: le righe della gara sono riscritte per intero, nella stessa transazione.
    for (const [tabella, chiave, righe] of piano.tabelle) {
      if (chiave[0] === 'race_id') { const ordine = JSON.stringify(righe.map((r) => Object.fromEntries(chiave.map((k) => [k, r[k]])))), pari = chiave.map((k) => `x->>'${k}'=t.${k}::text`).join(' and ');
        await client.query(`delete from ${tabella} t where t.race_id=any($1::int[]) and not exists(select 1 from jsonb_array_elements($2::jsonb) x where ${pari})`, [ids, ordine]); }
      await inserisciRecord(client, tabella, righe, chiave);
    }
    await client.query('commit');
  } catch (e) { await client.query('rollback').catch(() => {}); throw e; }
}
module.exports = { gareComplete, prepara, salva };
