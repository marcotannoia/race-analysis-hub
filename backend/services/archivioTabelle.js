// Scrittura delle valutazioni misurate nelle tabelle ratings: le usano l'archivio storico e l'aggiornamento dopo ogni gara.
const assert = require('node:assert/strict');
const { VERSIONE } = require('./archivioStagioni');
const S = 'smallint', N = 'integer', T = 'text', P = 'numeric', A = 'text[]';

async function inserisci(c, tabella, colonne, tipi, righe) {
  const tipo = colonne.map((k, i) => `${k} ${tipi[i]}`).join(',');
  for (let i = 0; i < righe.length; i += 400) {
    const r = await c.query(`insert into ${tabella}(${colonne.join(',')}) select ${colonne.join(',')} from jsonb_to_recordset($1::jsonb) x(${tipo})`, [JSON.stringify(righe.slice(i, i + 400))]);
    assert.equal(r.rowCount, Math.min(400, righe.length - i));
  }
}
// colonna: [tipo SQL, campo della riga calcolata]
const VOTI = { race_id: [N, 'raceId'], driver_id: [T, 'driverId'], constructor_id: [T, 'constructorId'], grid_position: [N, 'griglia'], qualifying_position: [N, 'posizioneQualifica'], race_position: [N, 'posizioneGara'], race_position_text: [T, 'testoGara'], points: [P, 'punti'], laps: [N, 'giri'], pit_stops: [N, 'soste'], time_penalty_ms: [N, 'penalitaMs'], retirement_reason: [T, 'ritiro'],
  race_score: [P, 'gara'], qualifying_score: [P, 'qualifica'], race_pace_score: [P, 'passo'], race_pace_laps: [N, 'giriPasso'], race_pace_delta_percent: [P, 'deltaPasso'], tyre_management_score: [P, 'gomme'], tyre_management_stints: [N, 'stintGomme'], tyre_duration_score: [P, 'durataGomme'], tyre_performance_score: [P, 'prestazioneGomme'], overall_score: [P, 'overall'], weight_coverage: [S, 'copertura'], sources: [A, 'fonti'] };
const STINT = { race_id: [N, 'raceId'], driver_id: [T, 'driverId'], constructor_id: [T, 'constructorId'], stint_number: [S, 'stint'], label: [T, 'identificativo'], compound: [T, 'mescola'], pirelli_code: [T, 'codicePirelli'], lap_start: [S, 'giroInizio'], lap_end: [S, 'giroFine'], tyre_age_at_start: [S, 'etaIniziale'], end_reason: [T, 'fineStint'], boundaries_verified: ['boolean', 'verificato'],
  duration_score: [P, 'overallDurata'], performance_score: [P, 'overallPrestazione'], relative_degradation_percent_per_lap: [P, 'degradoRelativo'], standard_error: [P, 'errore'], clean_laps: [S, 'giriPuliti'], missing_reason: [T, 'motivoDegradoAssente'], sources: [A, 'fonti'] };
const scrivi = (tabella, mappa) => (c, righe, versione) => { const voci = Object.entries(mappa);
  return inserisci(c, tabella, [...Object.keys(mappa), 'method_version'], [...voci.map(([, [tipo]]) => tipo), T], righe.map((r) => ({ ...Object.fromEntries(voci.map(([colonna, [, campo]]) => [colonna, r[campo]])), method_version: versione }))); };
module.exports = { inserisci, inserisciVoti: (c, righe) => scrivi('ratings.driver_race_rating', VOTI)(c, righe, VERSIONE), inserisciStint: scrivi('ratings.tyre_stint', STINT) };
