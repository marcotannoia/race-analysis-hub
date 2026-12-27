// Dopo la gara: legge risultati e giri, misura passo, gomme e neutralizzazioni e prepara le righe da salvare.
const { giriPercorsi } = require('./comuni'), { setDellaGara } = require('./setGomme'), { analizzaPasso } = require('./passo'), { analizzaSet } = require('./degrado');
const { valutaGare } = require('../archivioStagioni');
const API = 'https://api.openf1.org/v1', SERIE = ['laps', 'stints', 'pit', 'race_control', 'weather', 'intervals'], OBBLIGATORIE = SERIE.filter((x) => x !== 'pit');
const TAU = 0.04948, VERSIONE_STINT = 'stint-gomme-v1'; // scala di data/stint-gomme-2025-2026.json.gz: gare nuove e archivio restano confrontabili

async function leggiGara(query, anno, round) {
  const righe = async (sql, v) => (await query(sql, v)).rows, [gara] = await righe('select id "raceId",year anno,round,circuit_id "circuitId",date::text data from f1db.race where year=$1 and round=$2', [anno, round]);
  if (!gara) throw new Error(`Gara ${anno}/${round} non in archivio`);
  const dati = await righe(`select type tipo,driver_id "driverId",constructor_id "constructorId",driver_number numero,position_number "positionNumber",position_text "positionText",race_points::float points,race_laps laps,race_pit_stops "pitStops",race_time_penalty_millis "timePenaltyMillis",race_reason_retired "reasonRetired",pit_stop_lap lap
    from f1db.race_data where race_id=$1 and type in ('RACE_RESULT','QUALIFYING_RESULT','STARTING_GRID_POSITION','PIT_STOP') order by type,position_display_order`, [gara.raceId]);
  const di = (tipo) => dati.filter((r) => r.tipo === tipo).map((r) => ({ ...r, raceId: gara.raceId, numero: Number(r.numero) }));
  const codici = await righe('select compound mescola,pirelli_code codice from ratings.tyre_nomination where race_id=$1', [gara.raceId]);
  return { gara, risultati: di('RACE_RESULT'), qualifiche: di('QUALIFYING_RESULT'), griglie: di('STARTING_GRID_POSITION'), soste: di('PIT_STOP'), codici: Object.fromEntries(codici.map((x) => [x.mescola, x.codice])) };
}
// OpenF1 accetta poche richieste al secondo: una alla volta, con una pausa.
async function scaricaGiri(meetingKey, leggi, pausa = 700) {
  const [sessione] = await leggi(`${API}/sessions?meeting_key=${meetingKey}&session_name=Race`); if (!sessione) throw new Error('Sessione di gara assente su OpenF1');
  const raw = {}; for (const s of SERIE) { await new Promise((r) => setTimeout(r, pausa)); raw[s] = await leggi(`${API}/${s}?session_key=${sessione.session_key}`); }
  return { raw, fonti: Object.fromEntries(SERIE.map((s) => [s, { url: `${API}/${s}?session_key=${sessione.session_key}` }])) };
}
function controlla({ risultati }, raw, minimo) {
  const vuote = OBBLIGATORIE.filter((s) => !raw[s]?.length); if (vuote.length) throw new Error(`Dati dei giri non ancora completi: ${vuote.join(', ')}`);
  const attesi = risultati.reduce((s, r) => s + giriPercorsi(r, raw.laps), 0); if (raw.laps.length < minimo * attesi) throw new Error(`Giri incompleti: ${raw.laps.length} su ${attesi}`);
}
const conta = (messaggi, test) => messaggi.filter(test).length;
function misura({ gara, risultati, qualifiche, griglie, soste, codici }, { raw, fonti }, { fonteRisultati, minimo = 0.9 }) {
  controlla({ risultati }, raw, minimo);
  const giriSosta = new Map([...Map.groupBy(soste, (r) => r.driverId)].map(([d, v]) => [d, v.map((r) => r.lap)])), sets = setDellaGara(raw, risultati, giriSosta), numeri = new Map(risultati.map((r) => [r.driverId, r.numero]));
  const stint = analizzaSet(raw, risultati, sets, { tau: TAU, codici }).map((x) => ({ ...x, raceId: gara.raceId, fonti: [fonti.stints.url, fonti.laps.url] }));
  const visto = (x) => (x.confiniCerti && x.mescola ? x.mescola : '?')[0]; // una mescola senza riscontro ai box non si mostra
  const messaggi = raw.race_control.map((r) => ({ testo: r.message || '', bandiera: r.flag }));
  return { raceId: gara.raceId, stint,
    voti: valutaGare({ risultati, qualifiche, griglie, soste, stint, fonteRisultati, evidenze: { sessioni: [{ raceId: gara.raceId, fonti, piloti: analizzaPasso(raw, risultati, sets) }] } }),
    riepilogo: { ...gara, safetyCar: conta(messaggi, (r) => r.testo.includes('SAFETY CAR DEPLOYED') && !r.testo.includes('VIRTUAL')), vsc: conta(messaggi, (r) => r.testo.includes('VIRTUAL SAFETY CAR DEPLOYED')), bandiereRosse: conta(messaggi, (r) => r.bandiera === 'RED'), pioggia: raw.weather.some((r) => r.rainfall), fonte: fonti.race_control.url,
      stint: Object.fromEntries([...numeri].filter(([, n]) => sets.get(n).length).map(([d, n]) => [d, sets.get(n).map((x) => [visto(x), x.giri, x.fine])])) } };
}
module.exports = { VERSIONE_STINT, leggiGara, scaricaGiri, misura };
