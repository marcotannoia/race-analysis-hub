// Partecipazioni Câmara verificate per Las Vegas e confermate da Haas per il finale 2026. Senza --apply verifica e annulla la transazione.
const fs = require('node:fs'), path = require('node:path'), { gzipSync } = require('node:zlib');
const { descriviCampione, completamento, trend, attenuaStoriciAnalisi } = require('../services/overallSemantici');
const { aggiornaPasso } = require('../services/revisionePostGp');
const CONFERMA_URL = 'https://www.formula1.com/en/latest/article/haas-confirm-camara-will-drive-for-the-team-in-final-races-of-2026.2wYY9ymhyqr7rXcuK6S7bj';
const NOTE = {
  it: 'Câmara ha corso a Las Vegas ed è confermato da Haas per Qatar e Abu Dhabi. Statistiche personali; nessun dato di Ocon o Hirakawa trasferito.',
  en: 'Câmara raced in Las Vegas and Haas confirmed him for Qatar and Abu Dhabi. Personal statistics; no Ocon or Hirakawa data transferred.',
  fr: 'Câmara a couru à Las Vegas et Haas le confirme pour le Qatar et Abu Dhabi. Statistiques personnelles ; aucune donnée d’Ocon ou Hirakawa transférée.',
  pt: 'Câmara correu em Las Vegas e foi confirmado pela Haas para Qatar e Abu Dhabi. Estatísticas pessoais; nenhum dado de Ocon ou Hirakawa transferido.',
  es: 'Câmara corrió en Las Vegas y Haas lo confirmó para Qatar y Abu Dhabi. Estadísticas personales; ningún dato de Ocon o Hirakawa transferido.',
  de: 'Câmara fuhr in Las Vegas und wurde von Haas für Katar und Abu Dhabi bestätigt. Persönliche Statistiken; keine Daten von Ocon oder Hirakawa übernommen.',
};

function preparaSostituzione(documents, runtime) {
  const piloti = documents.filter(d => d.collection_name === 'piloti').map(d => d.payload);
  const precedente = piloti.find(p => p.slug === 'hirakawa'), camara = piloti.find(p => p.slug === 'camara');
  if (!precedente || !camara) throw new Error('Anagrafiche Hirakawa/Câmara mancanti');
  const c = runtime.campioni, driverId = c.mappingPiloti.camara;
  if (driverId !== 'rafael-camara') throw new Error('Mapping Câmara non verificato');
  const numerosita = new Map(Object.entries(c.numerosita).map(([id, n]) => [Number(id), n]));
  const modifiche = [];
  for (const gara of documents.filter(d => d.collection_name === 'gare').map(d => d.payload)
    .filter(g => g.stagione === 2026 && g.ordineCalendario >= 21)) {
    const righe = documents.filter(d => d.collection_name === 'analisiGare' && d.payload.gara === gara._id);
    const vecchia = righe.find(d => d.payload.pilota === precedente._id);
    const presente = righe.find(d => d.payload.pilota === camara._id);
    if (!vecchia && presente) continue;
    if (!vecchia || presente) throw new Error(`Partecipazioni inattese: ${gara.slug}`);
    if (vecchia.payload.scuderia !== camara.scuderia) throw new Error('Scuderia Câmara diversa dal sedile sostituito');
    const rs = c.risultati.filter(r => r.driverId === driverId && r.year === 2026 && r.round < gara.ordineCalendario);
    const qs = c.qualifiche.filter(r => r.driverId === driverId && r.year === 2026 && r.round < gara.ordineCalendario);
    const rendimento = descriviCampione(rs, 'gara', numerosita), qualifica = descriviCampione(qs, 'qualifica', numerosita);
    const storicoVuoto = () => descriviCampione([], 'gara', numerosita);
    const payload = {
      _id: vecchia.payload._id, pilota: camara._id, scuderia: camara.scuderia, gara: gara._id,
      posizioniStoriche: {}, spiegazionePosizioni: { 2026: NOTE.it }, qualificheStoriche: {},
      andamentoPerAnno: {}, passoGara: {}, gomme: {}, considerazioni: '', penalita: '', affidabilita: '',
      aggiornamentiInArrivo: '', vantaggioAggiornamentiTecnici: null, statoAggiornamentiTecnici: '', storicoEdizioni: [],
      partecipazione: { stato: 'confermata', confermaUfficiale: true, verificataIl: '2026-11-22', sostituisce: 'hirakawa', fonte: CONFERMA_URL },
      fonti: [c.fonte, CONFERMA_URL],
      traduzioni: Object.fromEntries(Object.entries(NOTE).map(([l, testo]) => [l, { spiegazionePosizioni: { 2026: testo } }])),
      overallSemantici: { ultimoRoundIncluso: rs.length ? Math.max(...rs.map(r => r.round)) : null,
        stagioneCorrente: { rendimento, qualifica, completamento: completamento(rs),
          affidabilita: require('../services/affidabilitaMeccanica').affidabilitaMeccanica(rs) },
        campi: { risultatiGara: storicoVuoto(), risultatiQualifica: storicoVuoto(), andamentoPerAnno: trend(rs, numerosita) } },
    };
    for (const m of [...Object.values(payload.overallSemantici.stagioneCorrente), ...Object.values(payload.overallSemantici.campi)]) m.fonti = [c.fonte];
    aggiornaPasso(payload, gara, c, runtime.evidenze, camara, false);
    attenuaStoriciAnalisi(payload);
    modifiche.push({ ...vecchia, payload, garaSlug: gara.slug });
  }
  return { precedente, camara, modifiche };
}

async function main() {
  require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
  process.env.DATA_PROVIDER = 'postgres';
  const db = require('../config/database'), apply = process.argv.includes('--apply');
  await db(); const client = await db.getPool().connect();
  const dir = path.resolve(__dirname, '../../output/post-gp/2026-11-22'); fs.mkdirSync(dir, { recursive: true });
  try {
    const fonti = require('../services/fontiPostGp');
    const fonte = await fonti.acquisisciRelease(await fonti.ultimaRelease(), 2026);
    const risultati = fonte.carica('f1db-races-race-results.json').filter(r => r.year === 2026 && r.round === 21);
    if (!risultati.some(r => r.driverId === 'rafael-camara' && r.constructorId === 'haas' && Number(r.driverNumber) === 51)) throw new Error('Partecipazione Las Vegas non verificata');
    const provaFia = await fonti.verificaFinale('usa-las-vegas', risultati);
    const risposta = await fetch(CONFERMA_URL, { signal: AbortSignal.timeout(30000) });
    if (!risposta.ok) throw new Error('Conferma Haas non accessibile');
    const testo = await risposta.text();
    if (!testo.includes('Haas have confirmed') || !testo.includes('Qatar and Abu Dhabi')) throw new Error('Conferma finale stagione non riconosciuta');
    const provaTeam = { url: CONFERMA_URL, sha256: require('node:crypto').createHash('sha256').update(testo).digest('hex'), acquisitoIl: new Date().toISOString() };
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(182026)');
    await client.query("set local statement_timeout='60s'");
    const audit = (await client.query("select grand_prix_id,payload from editorial.post_gp_update where payload ? 'runtime' order by applied_at desc limit 1 for update")).rows[0];
    if (audit.payload.runtime.snapshot.metadati.versione !== fonte.versione) throw new Error('Corpus non allineato alla fonte verificata');
    const documents = (await client.query("select collection_name,mongo_id,payload from editorial.source_document where collection_name in ('gare','piloti','scuderie','analisiGare','analisiScuderie')")).rows;
    const piano = preparaSostituzione(documents, audit.payload.runtime);
    if (!piano.modifiche.length) { await client.query('rollback'); console.log('Sostituzione già applicata'); return; }
    if (piano.modifiche.length !== 3) throw new Error('Attese tre sostituzioni nei GP rimanenti');
    const preview = documents.map(d => piano.modifiche.find(x => x.collection_name === d.collection_name && x.mongo_id === d.mongo_id) || d);
    const piloti = preview.filter(d => d.collection_name === 'piloti').map(d => d.payload);
    const scuderie = preview.filter(d => d.collection_name === 'scuderie').map(d => d.payload);
    const gara = preview.find(d => d.collection_name === 'gare' && d.payload.stato === 'attuale').payload;
    require('../services/runtimeF1db').applicaRuntime(audit.payload.runtime);
    const classifica = require('../services/classificaDinamica').creaClassificaDinamica({ gara, piloti, scuderie,
      analisiPiloti: preview.filter(d => d.collection_name === 'analisiGare' && d.payload.gara === gara._id)
        .map(d => ({ ...d.payload, pilota: piloti.find(p => p._id === d.payload.pilota), scuderia: scuderie.find(t => t._id === d.payload.scuderia) })) });
    if (classifica.classifica.length !== 22 || !classifica.classifica.some(p => p.pilota.slug === 'camara') || classifica.classifica.some(p => ['ocon','hirakawa'].includes(p.pilota.slug)))
      throw new Error('La previsione deve includere 22 piloti, con Câmara e senza Ocon/Hirakawa');
    const backup = { documents, tabelle: {} };
    for (const table of ['catalog.entry', 'catalog.season_driver', 'editorial.driver_analysis', 'editorial.driver_analysis_text',
      'ratings.driver_score', 'ratings.driver_score_source', 'ratings.driver_score_evidence'])
      backup.tabelle[table] = (await client.query(`select * from ${table}`)).rows;
    const zipped = gzipSync(JSON.stringify(backup));
    let fileBackup = null;
    if (apply) {
      fileBackup = path.join(dir, `backup-partecipazioni-${Date.now()}.json.gz`);
      fs.writeFileSync(fileBackup, zipped, { mode: 0o600 });
      console.log(`Backup partecipazioni: ${fileBackup}`);
    }
    const ids = (await client.query("select id,slug from catalog.driver where slug in ('hirakawa','camara')")).rows;
    const oldId = ids.find(d => d.slug === 'hirakawa').id, newId = ids.find(d => d.slug === 'camara').id;
    const scores = [];
    const mapping = { reliability: ['stagioneCorrente','affidabilita'], performance: ['stagioneCorrente','rendimento'],
      qualifying: ['stagioneCorrente','qualifica'], completion: ['stagioneCorrente','completamento'],
      annual_trend: ['campi','andamentoPerAnno'], race_pace: ['campi','passoGara'], tyre_management: ['campi','gestioneGomme'],
      race_results: ['campi','risultatiGara'], qualifying_results: ['campi','risultatiQualifica'] };
    for (const d of piano.modifiche) {
      const entry = (await client.query(`select e.* from catalog.entry e join catalog.grand_prix g on g.id=e.grand_prix_id
        where g.slug=$1 and e.driver_id=$2 and g.season=2026 and g.calendar_order>=21 for update of e`, [d.garaSlug, oldId])).rows[0];
      if (!entry) throw new Error(`Iscrizione da sostituire assente: ${d.garaSlug}`);
      await client.query('insert into catalog.entry(grand_prix_id,driver_id,team_id) values($1,$2,$3)', [entry.grand_prix_id, newId, entry.team_id]);
      const changed = await client.query(`update editorial.driver_analysis set driver_id=$1,technical_upgrade_advantage=null,
        technical_upgrade_state='',updated_at=now() where grand_prix_id=$2 and driver_id=$3 returning id`, [newId, entry.grand_prix_id, oldId]);
      if (changed.rowCount !== 1) throw new Error('Analisi normalizzata assente');
      await client.query('delete from editorial.driver_analysis_text where analysis_id=$1', [changed.rows[0].id]);
      await client.query('delete from ratings.driver_score where driver_id=$1 and grand_prix_id=$2', [oldId, entry.grand_prix_id]);
      await client.query('delete from catalog.entry where driver_id=$1 and grand_prix_id=$2', [oldId, entry.grand_prix_id]);
      const written = await client.query("update editorial.source_document set payload=$1::jsonb,imported_at=now() where collection_name='analisiGare' and mongo_id=$2", [JSON.stringify(d.payload), d.mongo_id]);
      if (written.rowCount !== 1) throw new Error('Snapshot da sostituire assente');
      for (const [dimensione, [sezione, campo]] of Object.entries(mapping)) {
        const m = d.payload.overallSemantici[sezione][campo];
        scores.push({ gp: entry.grand_prix_id, dimensione, valore: m.overall ?? null, campione: m.campione || 0, fonti: m.fonti || [] });
      }
    }
    const batch = JSON.stringify(scores);
    const inserted = await client.query(`insert into ratings.driver_score(driver_id,grand_prix_id,dimension_id,model_version,score,sample_size,confidence,source_release)
      select $2,x.gp,d.id,case when x.dimensione='reliability' then 'affidabilita-meccanica-v1' else 'risultati-semantici-v1' end,x.valore,x.campione,null,$3
      from jsonb_to_recordset($1::jsonb) x(gp bigint,dimensione text,valore numeric,campione integer)
      join ratings.dimension d on d.slug=x.dimensione`, [batch, newId, audit.payload.runtime.campioni.fonte]);
    if (inserted.rowCount !== scores.length) throw new Error('Copertura punteggi incompleta');
    await client.query(`insert into ratings.driver_score_source(score_id,url) select s.id,u.url
      from jsonb_to_recordset($1::jsonb) x(gp bigint,dimensione text,fonti jsonb)
      join ratings.dimension d on d.slug=x.dimensione join ratings.driver_score s on s.driver_id=$2 and s.grand_prix_id=x.gp and s.dimension_id=d.id
      cross join lateral jsonb_array_elements_text(x.fonti) u(url) on conflict do nothing`, [batch, newId]);
    await client.query(`update editorial.post_gp_update set payload=jsonb_set(payload,'{rosterConfermatoBackup}',$2::jsonb),applied_at=now() where grand_prix_id=$1`,
      [audit.grand_prix_id, JSON.stringify({ encoding: 'gzip-base64', data: zipped.toString('base64'), confermaUfficiale: true, provaFia, provaTeam })]);
    const report = { da: 'hirakawa', a: 'camara', confermaUfficiale: true, provaFia, provaTeam, gare: piano.modifiche.map(d => d.garaSlug),
      dati: 'Risultati e giri personali di Câmara; storico circuito non disponibile lasciato nullo.', pilotiPrevisti: classifica.classifica.length,
      punteggi: scores.length, dryRun: !apply, backup: fileBackup };
    await client.query(apply ? 'commit' : 'rollback');
    fs.writeFileSync(path.join(dir, apply ? 'partecipazioni-applicate.json' : 'partecipazioni-simulazione.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report, null, 2));
  } catch (e) { await client.query('rollback'); throw e; }
  finally { client.release(); await db.chiudiDatabase(); }
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { preparaSostituzione };
