// Gare passate, stagione per stagione, e vittorie e nascite di un giorno del calendario.
const dati = require('./dati'), gareMisurate = require('./gareMisurate');
const { ErroreApp } = require('./errore');
const { nomeStorico, frase } = require('../../i18n/app');
const { voti } = require('./pagelle'), { arrivato } = dati;

async function garaArchivio(anno, round, lingua) {
  const g = (await dati.gare(anno)).find((x) => x.round === round); if (!g) throw new ErroreApp(404, 'GARA_NON_TROVATA');
  const a = await dati.anagrafica(), [riepiloghi, gara, qualifica, sprint, votiAnno] = await Promise.all([gareMisurate.riepiloghi(), dati.sessione(g.raceId, 'RACE_RESULT'), dati.sessione(g.raceId, 'QUALIFYING_RESULT'), dati.sessione(g.raceId, 'SPRINT_RACE_RESULT'), anno >= 2023 ? voti(anno) : []]);
  const v = new Map(votiAnno.filter((r) => r.raceId === g.raceId).map((r) => [r.pilota, r])), riep = riepiloghi.find((x) => x.raceId === g.raceId);
  const { raceId, circuitId, gpId, nomeGpBreve, ...resto } = g;
  return { ...resto, circuitoId: circuitId, gp: nomeStorico(gpId, nomeGpBreve, lingua), condizioni: riep ? { pioggia: riep.pioggia, safetyCar: riep.safetyCar, vsc: riep.vsc, bandiereRosse: riep.bandiereRosse } : null,
    gara: gara.map((r) => ({ posizione: r.posizione, testo: r.testo, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia), griglia: r.griglia, posizioniGuadagnate: arrivato(r) && r.griglia ? r.griglia - r.posizione : null, giri: r.giri, tempo: r.tempo, distacco: r.distacco, punti: r.punti ?? 0, soste: r.soste, ritiro: r.ritiro, giroVeloce: r.giroVeloce === true, voto: v.get(r.pilota)?.overall ?? null, stint: riep?.stint[r.pilota]?.map(([mescola, giri, fine]) => ({ mescola, giri, ultimoGiro: fine })) ?? null })),
    qualifica: qualifica.map((r) => ({ posizione: r.posizione, testo: r.testo, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia), q1: r.q1, q2: r.q2, q3: r.q3, tempo: r.tempoQualifica })), sprint: sprint.map((r) => ({ posizione: r.posizione, testo: r.testo, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia), punti: r.punti ?? 0 })) };
}
async function elencoArchivio(anno, lingua) {
  const gare = await dati.gare(anno); if (!gare.length) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE');
  const a = await dati.anagrafica(), podi = Map.groupBy(await dati.conMemoria(`podi|${anno}`, () => dati.righe("select d.race_id \"raceId\",d.position_number posizione,d.driver_id pilota,d.constructor_id scuderia from f1db.race_data d join f1db.race r on r.id=d.race_id where r.year=$1 and d.type='RACE_RESULT' and d.position_number<=3 order by d.position_number", [anno])), (r) => r.raceId);
  return gare.map(({ raceId, circuitId, gpId, nomeGpBreve, ...g }) => ({ ...g, circuitoId: circuitId, gp: nomeStorico(gpId, nomeGpBreve, lingua), podio: (podi.get(raceId) || []).map((r) => ({ posizione: r.posizione, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia) })) }));
}

async function accaddeOggi(giorno, lingua) {
  const [gare, nati, a] = await Promise.all([dati.righe(`select r.year anno,r.circuit_id "circuitId",g.id "gpId",g.name gp,d.driver_id pilota,d.constructor_id scuderia from f1db.race r join f1db.grand_prix g on g.id=r.grand_prix_id join f1db.race_data d on d.race_id=r.id and d.type='RACE_RESULT' and d.position_number=1 where to_char(r.date,'MM-DD')=$1 order by r.year desc`, [giorno]),
    dati.righe(`select d.id pilota,extract(year from d.date_of_birth)::int anno from f1db.driver d where to_char(d.date_of_birth,'MM-DD')=$1 and exists(select 1 from f1db.race_data x where x.driver_id=d.id and x.type='RACE_RESULT' and x.position_number=1)`, [giorno]), dati.anagrafica()]);
  return { giorno, eventi: [...gare.map((r) => { const p = a.pilota(r.pilota), gp = nomeStorico(r.gpId, r.gp, lingua); return { tipo: 'vittoria', anno: r.anno, pilota: p, scuderia: a.scuderia(r.scuderia), circuitoId: r.circuitId, testo: frase('vittoria', lingua, { anno: r.anno, pilota: p.nome, gp }) }; }),
    ...nati.map((r) => { const p = a.pilota(r.pilota); return { tipo: 'nascita', anno: r.anno, pilota: p, testo: frase('nascita', lingua, { anno: r.anno, pilota: p.nome }) }; })].sort((x, y) => y.anno - x.anno) };
}
module.exports = { garaArchivio, elencoArchivio, accaddeOggi };
