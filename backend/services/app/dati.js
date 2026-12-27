// Letture dal database per le funzioni dell'app, conservate in memoria per dieci minuti.
const DURATA = 10 * 60000, MASSIMO = 120;
const zlib = require('node:zlib'), fs = require('node:fs'), path = require('node:path');
const { regolare } = require('../overallSemantici');
const { scheda, idDi } = require('./iscritti');
const { ErroreApp } = require('./errore');
const memoria = new Map();
const db = () => require('../../config/database').getPool();
const leggiGz = (nome) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '../../data', nome))));
const righe = async (sql, valori = []) => (await db().query(sql, valori)).rows;

function conMemoria(chiave, leggi) {
  const v = memoria.get(chiave);
  if (v && v.scade > Date.now()) return v.dato;
  const dato = Promise.resolve().then(leggi);
  memoria.delete(chiave); memoria.set(chiave, { dato, scade: Date.now() + DURATA });
  while (memoria.size > MASSIMO) memoria.delete(memoria.keys().next().value);
  dato.catch(() => memoria.delete(chiave));
  return dato;
}
// Le due regole sulle righe dei risultati: chi è arrivato regolarmente e chi si è ritirato.
const arrivato = (r) => regolare({ positionNumber: r.posizione, positionText: r.testo, reasonRetired: r.ritiro });
const ritirato = (r) => Boolean(r.ritiro) || ['DNF', 'NC'].includes(r.testo);
// Le righe di molte gare, divise per gara: risultati e posizione in qualifica di ogni pilota.
const perGara = (elenco) => [...Map.groupBy(elenco, (r) => r.raceId)].map(([raceId, v]) => ({ raceId, gara: v.filter((r) => r.tipo === 'RACE_RESULT'), qualifica: new Map(v.filter((r) => r.tipo === 'QUALIFYING_RESULT').map((r) => [r.pilota, r.posizione])) }));
const num = (x) => (x === null || x === undefined ? null : Number(x));

const anagrafica = () => conMemoria('anagrafica', async () => {
  const [piloti, scuderie] = await Promise.all([righe(`select d.id,d.name nome,d.last_name cognome,coalesce(c.code,d.abbreviation) codice,coalesce(c.car_number,d.permanent_number) numero,coalesce(c.nationality_iso2,k.alpha2_code) iso2,coalesce(c.nationality_iso3,k.alpha3_code) iso3,c.slug,c.name nome_catalogo
    from f1db.driver d left join catalog.driver c on c.f1db_driver_id=d.id left join f1db.country k on k.id=d.nationality_country_id`),
    righe('select d.id,d.name nome,c.slug,c.name nome_catalogo,c.colour colore,c.abbreviation abbreviazione from f1db.constructor d left join catalog.team c on c.f1db_constructor_id=d.id')]);
  // Il suffisso non compare nei titoli né nei documenti FIA (Carlos Sainz Jr.).
  for (const x of piloti) x.cognome = x.cognome?.replace(/\s+(?:jr|sr)\.?$/i, '');
  const p = new Map(piloti.map((x) => [x.id, x])), s = new Map(scuderie.map((x) => [x.id, x]));
  return { piloti: p, scuderie: s, pilotaDaSlug: new Map(piloti.filter((x) => x.slug).map((x) => [x.slug, x])), scuderiaDaSlug: new Map(scuderie.filter((x) => x.slug).map((x) => [x.slug, x])),
    // Gli stessi oggetti compatti del resto dell'API; un sostituto esordiente non è ancora in archivio.
    pilota: (id) => { const r = scheda(id), x = p.get(id) ?? r, codice = x?.codice ?? null; return { id, slug: x?.slug ?? r?.slug ?? null, nome: x?.nome_catalogo ?? x?.nome ?? id, codice, abbreviazioneNome: codice, numeroVettura: num(x?.numero), nazionalitaIso2: x?.iso2 ?? null, nazionalitaIso3: x?.iso3 ?? null }; },
    scuderia: (id) => { const x = s.get(id); return { id, slug: x?.slug ?? null, nome: x?.nome ?? id, abbreviazione: x?.abbreviazione ?? null, colore: x?.colore ?? null }; } };
});
async function idPilota(slug) { const a = await anagrafica(), id = a.pilotaDaSlug.get(slug)?.id ?? a.piloti.get(slug)?.id ?? idDi(slug); if (!id) throw new ErroreApp(404, 'PILOTA_NON_TROVATO'); return id; }
async function idScuderia(slug) { const a = await anagrafica(), s = a.scuderiaDaSlug.get(slug) || a.scuderie.get(slug); if (!s) throw new ErroreApp(404, 'SCUDERIA_NON_TROVATA'); return s.id; }
const ultimaStagione = () => conMemoria('ultima-stagione', async () => (await righe("select max(r.year)::int anno from f1db.race r where exists(select 1 from f1db.race_data d where d.race_id=r.id and d.type='RACE_RESULT')"))[0].anno);
const gare = (anno) => conMemoria(`gare|${anno}`, () => righe(`select r.id "raceId",r.year anno,r.round,r.date::text data,r.official_name "nomeUfficiale",r.circuit_id "circuitId",c.name circuito,r.laps giri,
  r.sprint_race_date is not null sprint,r.grand_prix_id "gpId",g.name "nomeGpBreve" from f1db.race r join f1db.circuit c on c.id=r.circuit_id join f1db.grand_prix g on g.id=r.grand_prix_id where r.year=$1 and exists(select 1 from f1db.race_data d where d.race_id=r.id and d.type='RACE_RESULT') order by r.round`, [anno]));
const sessione = (raceId, tipo) => conMemoria(`sessione|${raceId}|${tipo}`, () => righe(`select driver_id pilota,constructor_id scuderia,position_number posizione,position_text testo,race_laps giri,race_time tempo,race_gap distacco,race_points::float punti,race_reason_retired ritiro,
  race_grid_position_number griglia,race_pit_stops soste,race_fastest_lap "giroVeloce",qualifying_q1 q1,qualifying_q2 q2,qualifying_q3 q3,qualifying_time "tempoQualifica" from f1db.race_data where race_id=$1 and type=$2 order by position_display_order`, [raceId, tipo]));
// Risultati e qualifiche con i soli campi che servono alle statistiche.
const leggiRisultati = (filtro, anno) => righe(`select r.id "raceId",r.year anno,r.round,r.circuit_id "circuitId",d.type tipo,d.driver_id pilota,d.constructor_id scuderia,d.position_number posizione,d.position_text testo,
  d.race_reason_retired ritiro,d.race_grid_position_number griglia,d.race_points::float punti from f1db.race_data d join f1db.race r on r.id=d.race_id where ${filtro} and d.type in ('RACE_RESULT','QUALIFYING_RESULT') order by r.year,r.round,d.position_display_order`, [anno]);
const leggiRisultatiDal = (anno) => leggiRisultati('r.year>=$1', anno); // senza memoria: per i calcoli su molti anni, che conservano solo l'esito
const risultatiDal = (anno) => conMemoria(`risultati-dal|${anno}`, () => leggiRisultatiDal(anno));
const risultatiAnno = (anno) => conMemoria(`risultati|${anno}`, () => leggiRisultati('r.year=$1', anno));
// Punti di gara e sprint della stagione, per le classifiche mondiali.
const puntiAnno = (anno) => conMemoria(`punti|${anno}`, () => righe(`select d.type tipo,d.driver_id pilota,d.constructor_id scuderia,d.position_number posizione,d.race_points::float punti
  from f1db.race_data d join f1db.race r on r.id=d.race_id where r.year=$1 and d.type in ('RACE_RESULT','SPRINT_RACE_RESULT')`, [anno]));
// Gara e qualifica di ogni edizione recente su una pista, con la squadra di allora.
const edizioniCircuito = (circuitId) => conMemoria(`edizioni|${circuitId}`, () => righe(`select r.year anno,d.type tipo,d.driver_id pilota,d.constructor_id scuderia,d.position_number posizione,d.position_text testo,d.race_reason_retired ritiro
  from f1db.race_data d join f1db.race r on r.id=d.race_id where r.circuit_id=$1 and r.year>=2014 and d.type in ('RACE_RESULT','QUALIFYING_RESULT') order by r.year,r.round,d.position_display_order`, [circuitId]));
const risultatiPilota = (id) => conMemoria(`pilota|${id}`, () => righe(`select r.year anno,r.round,r.circuit_id "circuitId",r.grand_prix_id "gpId",g.name "nomeGpBreve",d.position_number posizione,d.position_text testo,d.constructor_id scuderia,d.race_points::float punti,d.race_reason_retired ritiro
  from f1db.race_data d join f1db.race r on r.id=d.race_id join f1db.grand_prix g on g.id=r.grand_prix_id where d.driver_id=$1 and d.type='RACE_RESULT' order by r.year,r.round,d.position_number nulls last`, [id]));
const risultatiCircuito = (circuitId, dal) => conMemoria(`circuito|${circuitId}|${dal}`, () => righe(`select r.id "raceId",d.type tipo,d.driver_id pilota,d.position_number posizione,d.position_text testo,d.race_reason_retired ritiro,
  d.race_grid_position_number griglia from f1db.race_data d join f1db.race r on r.id=d.race_id where r.circuit_id=$1 and r.year>=$2 and d.type in ('RACE_RESULT','QUALIFYING_RESULT') order by r.year,r.round,d.position_display_order`, [circuitId, dal]));
const prospetto = (anno) => conMemoria(`prospetto|${anno}`, async () => (await righe(`select o.circuit_id "circuitId",c.slug pilota,o.overall_score overall,o.race_score gara,o.qualifying_score qualifica,o.race_pace_score passo,o.tyre_management_score gomme,o.history_races "gareCircuito",o.basis base
  from ratings.driver_circuit_outlook o join catalog.driver c on c.id=o.driver_id where o.season=$1`, [anno])).map((r) => ({ ...r, overall: num(r.overall), gara: num(r.gara), qualifica: num(r.qualifica), passo: num(r.passo), gomme: num(r.gomme) })));
const valutazioni = (anno) => conMemoria(`valutazioni|${anno}`, async () => (await righe(`select v.race_id "raceId",r.round,r.circuit_id "circuitId",v.driver_id pilota,v.constructor_id scuderia,v.grid_position griglia,v.qualifying_position "posizioneQualifica",v.race_position posizione,v.race_position_text testo,
  v.points punti,v.retirement_reason ritiro,v.race_score gara,v.qualifying_score qualifica,v.race_pace_score passo,v.tyre_management_score gomme,v.overall_score overall,v.weight_coverage copertura from ratings.driver_race_rating v join f1db.race r on r.id=v.race_id where r.year=$1 order by r.round,v.race_position nulls last`, [anno]))
  .map((r) => ({ ...r, punti: num(r.punti), gara: num(r.gara), qualifica: num(r.qualifica), passo: num(r.passo), gomme: num(r.gomme), overall: num(r.overall) })));
module.exports = { righe, conMemoria, leggiGz, arrivato, ritirato, perGara, anagrafica, idPilota, idScuderia, ultimaStagione, gare, sessione, leggiRisultatiDal, risultatiDal, risultatiAnno, puntiAnno, edizioniCircuito, risultatiPilota, risultatiCircuito, prospetto, valutazioni, svuota: () => memoria.clear() };
