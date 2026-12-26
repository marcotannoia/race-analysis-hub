// Calcola e carica l'archivio 2023+, le gomme 2025+ e il prospetto dei circuiti 2027.
// Uso: node scripts/costruisciArchivioStagioni.js F1DB_JSON [--apply]   (senza --apply: rollback)
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { gunzipSync } = require('node:zlib');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { Client } = require('pg');
const { configurazione } = require('../relational/connessione');
const a = require('../services/archivioStagioni');

const MIGRAZIONE = '20261226160000_race_archive_and_tyre_ratings.sql';
const dati = (n) => path.join(__dirname, '../data', n);
const json = (f) => JSON.parse(f.endsWith('.gz') ? gunzipSync(fs.readFileSync(f)) : fs.readFileSync(f));

function calcola(f1db) {
  const J = (n) => json(path.join(f1db, `f1db-${n}.json`));
  const cal = json(dati('calendario-2027.json')), gomme = json(dati('stint-gomme-2025-2026.json.gz')), evidenze = json(dati('evidenze-giri-archivio-2023-2026.json.gz'));
  const gareF1 = new Map(J('races').map((g) => [g.id, g]));
  const circuiti = new Set(cal.gare.map((g) => g[1]));
  // Tutta la stagione 2026, più ogni edizione 2023-2025 dei circuiti in calendario nel 2027.
  const serve = (r) => { const g = gareF1.get(r.raceId); return g.year === 2026 || (g.year >= 2023 && circuiti.has(g.circuitId)); };
  const prendi = (n) => J(n).filter((r) => r.year >= 2023 && serve(r)).map((r) => ({ ...r, circuitId: gareF1.get(r.raceId).circuitId }));
  const risultati = prendi('races-race-results'), qualifiche = prendi('races-qualifying-results');
  const fonteRisultati = 'https://github.com/f1db/f1db/releases/tag/v2026.23.0';
  const inArchivio = new Set(risultati.map((r) => r.raceId));
  const stint = gomme.stint.filter((s) => inArchivio.has(s.raceId)), qualifica = gomme.qualifica.filter((s) => inArchivio.has(s.raceId));
  const gare = a.valutaGare({ risultati, qualifiche, griglie: prendi('races-starting-grid-positions'), soste: prendi('races-pit-stops'), evidenze, stint, fonteRisultati });
  const uso = a.usoGomme({ stint, qualifica }), mescole = a.mescolePerSessione(uso, stint);
  const mapping = { ...require('../data/campioni-previsionali-2026.json').mappingPiloti, ...require('../data/mapping-piloti-supplementari.json') };
  const piloti = Object.fromEntries(Object.keys(cal.piloti).map((s) => [s, mapping[s]]));
  assert.ok(Object.values(piloti).every(Boolean), 'Pilota 2027 senza identificativo F1DB');
  const calendario = cal.gare.map(([round, circuitId, nome, inizio, gara]) => ({ stagione: cal.stagione, round, circuitId, nome, inizio, gara }));
  const prospetto = a.prospettoCircuiti({ calendario, piloti, scuderie: cal.piloti, risultati, qualifiche, evidenze, annoStagione: 2026, fonte: fonteRisultati });
  const nomine = json(dati('nomine-pirelli-2025-2026.json')).flatMap((n) => {
    const g = [...gareF1.values()].find((x) => x.year === n.year && x.round === n.round);
    return inArchivio.has(g.id) ? ['soft', 'medium', 'hard'].map((k) => ({ raceId: g.id, mescola: k.toUpperCase(), codice: n[k], url: n.url })) : [];
  });
  const base = { risultati, qualifiche, evidenze, anno: 2026 };
  const stagione = { driver: a.stagioneConclusa({ ...base, entita: mapping, campo: 'driverId' }),
    team: a.stagioneConclusa({ ...base, entita: require('../data/campioni-previsionali-2026.json').mappingScuderie, campo: 'constructorId' }) };
  const errori = a.controlla({ gare, stint, uso, mescole, prospetto, calendario, numeroPiloti: Object.keys(piloti).length });
  return { cal, calendario, gare, stint, uso, mescole, prospetto, stagione, fonteRisultati, nomine, versioneStint: gomme.versione, errori };
}

async function inserisci(c, tabella, colonne, tipi, righe) {
  const tipo = colonne.map((k, i) => `${k} ${tipi[i]}`).join(',');
  for (let i = 0; i < righe.length; i += 400) {
    const r = await c.query(`insert into ${tabella}(${colonne.join(',')}) select ${colonne.join(',')} from jsonb_to_recordset($1::jsonb) x(${tipo})`, [JSON.stringify(righe.slice(i, i + 400))]);
    assert.equal(r.rowCount, Math.min(400, righe.length - i));
  }
}

async function carica(c, d) {
  const s = 'smallint', n = 'integer', t = 'text', p = 'numeric', arr = 'text[]';
  // Rigenerazione completa delle sole tabelle derivate di questo archivio.
  for (const x of ['ratings.driver_circuit_outlook', 'ratings.compound_performance', 'ratings.tyre_usage', 'ratings.tyre_stint', 'ratings.tyre_nomination', 'ratings.driver_race_rating', 'catalog.season_lineup', 'catalog.season_calendar']) await c.query(`delete from ${x}`);
  await inserisci(c, 'catalog.season_calendar', ['season', 'round', 'circuit_id', 'name', 'start_date', 'race_date', 'source_url', 'verified_at'], [s, s, t, t, 'date', 'date', t, 'timestamptz'],
    d.calendario.map((g) => ({ season: g.stagione, round: g.round, circuit_id: g.circuitId, name: g.nome, start_date: g.inizio, race_date: g.gara, source_url: d.cal.fonte, verified_at: d.cal.verificatoIl })));
  const id = Object.fromEntries((await c.query('select slug,id from catalog.driver')).rows.map((r) => [r.slug, r.id])), team = Object.fromEntries((await c.query('select slug,id from catalog.team')).rows.map((r) => [r.slug, r.id]));
  await inserisci(c, 'catalog.season_lineup', ['season', 'driver_id', 'team_id', 'source_url', 'verified_at'], [s, 'bigint', 'bigint', t, 'timestamptz'],
    Object.entries(d.cal.piloti).map(([k, v]) => ({ season: d.cal.stagione, driver_id: id[k], team_id: team[v], source_url: d.cal.fontePiloti, verified_at: d.cal.verificatoIl })));
  await inserisci(c, 'ratings.driver_race_rating', ['race_id', 'driver_id', 'constructor_id', 'grid_position', 'qualifying_position', 'race_position', 'race_position_text', 'points', 'laps', 'pit_stops', 'time_penalty_ms', 'retirement_reason', 'race_score', 'qualifying_score', 'race_pace_score', 'race_pace_laps', 'race_pace_delta_percent', 'tyre_management_score', 'tyre_management_stints', 'tyre_duration_score', 'tyre_performance_score', 'overall_score', 'weight_coverage', 'method_version', 'sources'],
    [n, t, t, n, n, n, t, p, n, n, n, t, p, p, p, n, p, p, n, p, p, p, s, t, arr],
    d.gare.map((r) => ({ race_id: r.raceId, driver_id: r.driverId, constructor_id: r.constructorId, grid_position: r.griglia, qualifying_position: r.posizioneQualifica, race_position: r.posizioneGara, race_position_text: r.testoGara, points: r.punti, laps: r.giri, pit_stops: r.soste, time_penalty_ms: r.penalitaMs, retirement_reason: r.ritiro, race_score: r.gara, qualifying_score: r.qualifica, race_pace_score: r.passo, race_pace_laps: r.giriPasso, race_pace_delta_percent: r.deltaPasso, tyre_management_score: r.gomme, tyre_management_stints: r.stintGomme, tyre_duration_score: r.durataGomme, tyre_performance_score: r.prestazioneGomme, overall_score: r.overall, weight_coverage: r.copertura, method_version: a.VERSIONE, sources: r.fonti })));
  await inserisci(c, 'ratings.tyre_nomination', ['race_id', 'compound', 'pirelli_code', 'source_url'], [n, t, t, t], d.nomine.map((x) => ({ race_id: x.raceId, compound: x.mescola, pirelli_code: x.codice, source_url: x.url })));
  await inserisci(c, 'ratings.tyre_stint', ['race_id', 'driver_id', 'constructor_id', 'stint_number', 'label', 'compound', 'pirelli_code', 'lap_start', 'lap_end', 'tyre_age_at_start', 'end_reason', 'boundaries_verified', 'duration_score', 'performance_score', 'relative_degradation_percent_per_lap', 'standard_error', 'clean_laps', 'missing_reason', 'method_version', 'sources'],
    [n, t, t, s, t, t, t, s, s, s, t, 'boolean', p, p, p, p, s, t, t, arr],
    d.stint.map((x) => ({ race_id: x.raceId, driver_id: x.driverId, constructor_id: x.constructorId, stint_number: x.stint, label: x.identificativo, compound: x.mescola, pirelli_code: x.codicePirelli, lap_start: x.giroInizio, lap_end: x.giroFine, tyre_age_at_start: x.etaIniziale, end_reason: x.fineStint, boundaries_verified: x.verificato, duration_score: x.overallDurata, performance_score: x.overallPrestazione, relative_degradation_percent_per_lap: x.degradoRelativo, standard_error: x.errore, clean_laps: x.giriPuliti, missing_reason: x.motivoDegradoAssente, method_version: d.versioneStint, sources: x.fonti })));
  await inserisci(c, 'ratings.tyre_usage', ['race_id', 'session_type', 'driver_id', 'constructor_id', 'compound', 'pirelli_code', 'sets_used', 'laps', 'best_time_ms', 'segments', 'duration_score', 'performance_score', 'overall_score', 'method_version', 'sources'], [n, t, t, t, t, t, s, s, n, 'jsonb', p, p, p, t, arr],
    d.uso.map((x) => ({ race_id: x.raceId, session_type: x.sessione, driver_id: x.driverId, constructor_id: x.constructorId, compound: x.mescola, pirelli_code: x.codicePirelli, sets_used: x.set, laps: x.giri, best_time_ms: x.migliorTempoMs, segments: x.segmenti, duration_score: x.durata, performance_score: x.prestazione, overall_score: x.overall, method_version: d.versioneStint, sources: x.fonti })));
  await inserisci(c, 'ratings.compound_performance', ['race_id', 'session_type', 'compound', 'pirelli_code', 'drivers', 'sets_used', 'laps', 'longest_stint', 'duration_score', 'performance_score', 'overall_score', 'rated_sample', 'method_version'], [n, t, t, t, s, s, n, s, p, p, p, s, t],
    d.mescole.map((x) => ({ race_id: x.raceId, session_type: x.sessione, compound: x.mescola, pirelli_code: x.codicePirelli, drivers: x.piloti, sets_used: x.set, laps: x.giri, longest_stint: x.stintMassimo, duration_score: x.durata, performance_score: x.prestazione, overall_score: x.overall, rated_sample: x.campione, method_version: d.versioneStint })));
  await inserisci(c, 'ratings.driver_circuit_outlook', ['season', 'circuit_id', 'driver_id', 'history_races', 'race_score', 'qualifying_score', 'race_pace_score', 'tyre_management_score', 'completion_score', 'reliability_score', 'overall_score', 'weight_coverage', 'basis', 'details', 'method_version'], [s, t, 'bigint', s, p, p, p, p, p, p, p, s, t, 'jsonb', t],
    d.prospetto.map((x) => ({ season: x.stagione, circuit_id: x.circuitId, driver_id: id[x.pilota], history_races: x.gareCircuito, race_score: x.gara, qualifying_score: x.qualifica, race_pace_score: x.passo, tyre_management_score: x.gomme, completion_score: x.completamento, reliability_score: x.affidabilita, overall_score: x.overall, weight_coverage: x.copertura, basis: x.base, details: x.dettagli, method_version: a.VERSIONE })));
}

async function aggiornaStagione(c, d) {
  const out = {};
  for (const tipo of ['driver', 'team']) {
    const righe = JSON.stringify(d.stagione[tipo].map((r) => ({ ...r, fonti: r.giri ? r.fonti : [d.fonteRisultati] })));
    const modello = "case when x.dimensione='reliability' then 'affidabilita-meccanica-v1' else 'risultati-semantici-v1' end";
    const da = `jsonb_to_recordset($1::jsonb) x(slug text,dimensione text,valore numeric,campione integer,giri boolean,fonti jsonb)
      join catalog.${tipo} e on e.slug=x.slug join ratings.dimension d on d.slug=x.dimensione`;
    const prima = Number((await c.query(`select count(*) n from ratings.${tipo}_score where grand_prix_id is null`)).rows[0].n);
    const r = await c.query(`insert into ratings.${tipo}_score(${tipo}_id,grand_prix_id,dimension_id,model_version,score,sample_size,confidence,source_release)
      select e.id,null,d.id,${modello},x.valore,x.campione,null,case when x.giri then 'OpenF1' else 'F1DB v2026.23.0' end from ${da}
      on conflict(${tipo}_id,grand_prix_id,dimension_id,model_version) do update set score=excluded.score,sample_size=excluded.sample_size,source_release=excluded.source_release,calculated_at=now()`, [righe]);
    assert.equal(r.rowCount, d.stagione[tipo].length, 'Copertura dei punteggi stagionali incompleta');
    const legame = `join ratings.${tipo}_score s on s.${tipo}_id=e.id and s.grand_prix_id is null and s.dimension_id=d.id and s.model_version=${modello}`;
    await c.query(`delete from ratings.${tipo}_score_source f using (select s.id from ${da} ${legame}) v where f.score_id=v.id`, [righe]);
    await c.query(`insert into ratings.${tipo}_score_source(score_id,url) select s.id,u.url from ${da} ${legame} cross join lateral jsonb_array_elements_text(x.fonti) u(url) on conflict do nothing`, [righe]);
    out[tipo] = { prima, scritti: r.rowCount };
  }
  return out;
}

async function main() {
  const f1db = process.argv[2], apply = process.argv.includes('--apply');
  if (!f1db || f1db.startsWith('--')) throw new Error('Indicare la cartella JSON di F1DB');
  const d = calcola(f1db);
  if (d.errori.length) throw new Error(`Controlli non superati (${d.errori.length}):\n${d.errori.slice(0, 15).join('\n')}`);
  const c = new Client(configurazione()); await c.connect();
  try {
    await c.query('begin'); await c.query("set local lock_timeout='5s'");
    await c.query("select pg_advisory_xact_lock(hashtextextended('archivio_stagioni',0))");
    const [version] = MIGRAZIONE.split('_'), sql = fs.readFileSync(path.join(__dirname, '../../supabase/migrations', MIGRAZIONE), 'utf8');
    const fatta = (await c.query('select statements from supabase_migrations.schema_migrations where version=$1', [version])).rows[0];
    if (fatta) assert.equal(fatta.statements.join('\n').trim(), sql.trim(), 'Migrazione diversa dal file locale');
    else { await c.query(sql); await c.query('insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3::text[])', [version, MIGRAZIONE.replace(/^\d+_|\.sql$/g, ''), [sql]]); }
    if (apply) {
      const backup = {};
      for (const t of ['driver', 'team']) backup[t] = { punteggi: (await c.query(`select * from ratings.${t}_score where grand_prix_id is null`)).rows,
        fonti: (await c.query(`select f.* from ratings.${t}_score_source f join ratings.${t}_score s on s.id=f.score_id where s.grand_prix_id is null`)).rows };
      const dir = path.join(__dirname, '../../output/archivio-stagioni'); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `backup-stagione-${Date.now()}.json`), JSON.stringify(backup), { mode: 0o600 });
    }
    await carica(c, d);
    const stagionali = await aggiornaStagione(c, d);
    // I risultati caricati devono coincidere con il corpus F1DB già nel database.
    const diversi = (await c.query(`select count(*)::int n from ratings.driver_race_rating r left join f1db.race_data d on d.race_id=r.race_id and d.driver_id=r.driver_id and d.type='RACE_RESULT'
      where d.race_id is null or d.position_text<>r.race_position_text or d.constructor_id<>r.constructor_id or coalesce(d.race_points,0)<>r.points or d.race_laps is distinct from r.laps`)).rows[0].n;
    assert.equal(diversi, 0, `Risultati diversi dal corpus nel database: ${diversi}`);
    const conteggi = { gare: new Set(d.gare.map((x) => x.raceId)).size, pilotiGara: d.gare.length, conPasso: d.gare.filter((x) => x.passo !== null).length, conGomme: d.gare.filter((x) => x.gomme !== null).length,
      conOverall: d.gare.filter((x) => x.overall !== null).length, stint: d.stint.length, stintDurata: d.stint.filter((x) => x.overallDurata !== null).length, stintPrestazione: d.stint.filter((x) => x.overallPrestazione !== null).length,
      usoGomme: d.uso.length, mescoleSessione: d.mescole.length, nomine: d.nomine.length, prospetto: d.prospetto.length, prospettoConOverall: d.prospetto.filter((x) => x.overall !== null).length };
    await c.query(apply ? 'commit' : 'rollback');
    console.log(JSON.stringify({ stato: apply ? 'applicato' : 'simulazione', ...conteggi, stagionali }, null, 1));
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { await c.end(); }
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
module.exports = { calcola };
