// Prospetto dei circuiti della stagione in calendario, ricalcolato dal database quando entra una gara nuova.
// Formule e pesi sono quelli dell'archivio; cambiano solo le gare che descrivono la forma attuale.
const cal = require('./calendario'), iscritti = require('./iscritti');
const { prospettoCircuiti, VERSIONE } = require('../archivioStagioni');
const PRIMO_ANNO = 2023; // da quando esistono i voti di passo e gomme
const n = (x) => (x === null || x === undefined ? null : Number(x));

// La forma attuale è lunga quanto la stagione precedente: ogni gara nuova prende il posto della più vecchia.
// Prima della prima gara coincide quindi con l'ultima stagione intera, e i numeri non saltano da una gara all'altra.
function gareRecenti(gare, anno) {
  const corse = gare.filter((g) => g.anno >= anno - 1 && g.anno <= anno).sort((a, b) => a.anno - b.anno || a.round - b.round), quante = gare.filter((g) => g.anno === anno - 1).length || corse.length;
  return corse.slice(-quante);
}

// Le letture stanno su una sola connessione, perciò una dopo l'altra.
async function calcola(client, anno = cal.stagione()) {
  const leggi = async (sql, valori) => (await client.query(sql, valori)).rows;
  const circuiti = cal.corrente().gare.map((g) => g.circuitId);
  const risultati = await leggi(`select r.id "raceId",r.year,r.round,r.circuit_id "circuitId",d.type tipo,d.driver_id "driverId",d.constructor_id "constructorId",d.position_number "positionNumber",d.position_text "positionText",d.race_laps laps,d.race_reason_retired "reasonRetired"
    from f1db.race_data d join f1db.race r on r.id=d.race_id where r.year between $1 and $2 and (r.year>=$2::int-1 or r.circuit_id=any($3::text[])) and d.type in ('RACE_RESULT','QUALIFYING_RESULT') order by r.year,r.round,d.type,d.position_display_order`, [PRIMO_ANNO, anno, circuiti]);
  const voti = await leggi(`select v.race_id "raceId",r.year,r.round,r.circuit_id "circuitId",v.driver_id "driverId",v.constructor_id "constructorId",v.race_pace_score passo,v.race_pace_laps "giriPasso",v.race_pace_delta_percent delta,v.tyre_management_score gomme
    from ratings.driver_race_rating v join f1db.race r on r.id=v.race_id where r.year between $1 and $2 order by r.year,r.round,v.driver_id`, [PRIMO_ANNO, anno]);
  const gara = risultati.filter((r) => r.tipo === 'RACE_RESULT'), gare = [...new Map(gara.map((r) => [r.raceId, { raceId: r.raceId, anno: r.year, round: r.round }])).values()], recenti = gareRecenti(gare, anno);
  if (!recenti.length) throw new Error('nessuna gara recente');
  const sessioni = [...Map.groupBy(voti, (v) => v.raceId).values()].map((v) => ({ raceId: v[0].raceId, year: v[0].year, round: v[0].round, circuitId: v[0].circuitId, fonti: { laps: { url: '' }, stints: { url: '' } },
    piloti: v.map((x) => ({ driverId: x.driverId, constructorId: x.constructorId, passo: { overall: n(x.passo), campione: x.giriPasso ?? 0, deltaMedianoPercentuale: n(x.delta) }, gomme: { overall: n(x.gomme), stint: [], stintComparabili: [] } })) }));
  return prospettoCircuiti({ calendario: cal.corrente().gare.map((g) => ({ stagione: anno, round: g.round, circuitId: g.circuitId })), piloti: Object.fromEntries(iscritti.STAGIONE.map((x) => [x.slug, x.id])), scuderie: iscritti.ELENCO,
    risultati: gara, qualifiche: risultati.filter((r) => r.tipo === 'QUALIFYING_RESULT'), evidenze: { sessioni }, annoStagione: recenti.at(-1).anno, recenti: new Map(recenti.map((g, i) => [g.raceId, i + 1])), fonte: '' });
}

// colonna: [tipo SQL, campo della riga calcolata]
const VALORI = { history_races: ['smallint', 'gareCircuito'], race_score: ['numeric', 'gara'], qualifying_score: ['numeric', 'qualifica'], race_pace_score: ['numeric', 'passo'], tyre_management_score: ['numeric', 'gomme'], completion_score: ['numeric', 'completamento'],
  reliability_score: ['numeric', 'affidabilita'], overall_score: ['numeric', 'overall'], weight_coverage: ['smallint', 'copertura'], basis: ['text', 'base'], details: ['jsonb', 'dettagli'] };
// Un solo comando: o entra tutto o non cambia nulla. Si riscrivono soltanto le righe diverse, per non far crescere il database.
async function salva(client, righe) {
  const colonne = Object.keys(VALORI), dati = righe.map((r) => ({ season: r.stagione, circuit_id: r.circuitId, pilota: r.pilota, ...Object.fromEntries(colonne.map((c) => [c, r[VALORI[c][1]]])) }));
  const attesi = (await client.query('select count(*)::int n from ratings.driver_circuit_outlook where season=$1', [righe[0].stagione])).rows[0].n;
  if (attesi && attesi !== righe.length) throw new Error(`prospetto incompleto: ${righe.length} righe invece di ${attesi}`);
  const { rowCount } = await client.query(`insert into ratings.driver_circuit_outlook as o(season,circuit_id,driver_id,${colonne.join(',')},method_version)
    select x.season,x.circuit_id,d.id,${colonne.map((c) => `x.${c}`).join(',')},$2 from jsonb_to_recordset($1::jsonb) x(season smallint,circuit_id text,pilota text,${colonne.map((c) => `${c} ${VALORI[c][0]}`).join(',')}) join catalog.driver d on d.slug=x.pilota
    on conflict(season,circuit_id,driver_id) do update set ${colonne.map((c) => `${c}=excluded.${c}`).join(',')},method_version=excluded.method_version,calculated_at=now()
    where (${colonne.map((c) => `o.${c}`).join(',')}) is distinct from (${colonne.map((c) => `excluded.${c}`).join(',')})`, [JSON.stringify(dati), VERSIONE]);
  return rowCount;
}
const aggiorna = async (client) => salva(client, await calcola(client));
module.exports = { gareRecenti, calcola, salva, aggiorna };
