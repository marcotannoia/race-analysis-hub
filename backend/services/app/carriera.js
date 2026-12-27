// Carriera, record, traguardi vicini e posto nelle classifiche di sempre.
const dati = require('./dati'), cal = require('./calendario'), iscritti = require('./iscritti');
const { arrotonda } = require('./calcoli');
const { nomeStorico } = require('../../i18n/app');

const TOTALI = `select d.driver_id pilota,count(distinct d.race_id) filter (where d.type='RACE_RESULT' and coalesce(d.position_text,'') not in ('DNS','DNQ','DNPQ','DNP','EX'))::int partenze,count(distinct d.race_id) filter (where d.type='RACE_RESULT' and d.position_number=1)::int vittorie,
  count(distinct d.race_id) filter (where d.type='RACE_RESULT' and d.position_number<=3)::int podi,count(distinct d.race_id) filter (where d.type='RACE_RESULT' and d.race_pole_position)::int pole,count(distinct d.race_id) filter (where d.type='RACE_RESULT' and d.race_fastest_lap)::int "giriVeloci",
  coalesce(sum(d.race_points) filter (where d.type in ('RACE_RESULT','SPRINT_RACE_RESULT')),0)::float punti,min(r.year)::int esordio,max(r.year)::int ultima from f1db.race_data d join f1db.race r on r.id=d.race_id where d.type in ('RACE_RESULT','SPRINT_RACE_RESULT') group by 1`;
const totali = () => dati.conMemoria('totali', () => dati.righe(TOTALI));
const PASSI = { vittorie: [5, 10, 25, 50, 75, 100, 125], podi: [10, 25, 50, 75, 100, 150, 200, 250], pole: [5, 10, 25, 50, 75, 100, 125], partenze: [50, 100, 150, 200, 250, 300, 350, 400, 450, 500], punti: [100, 250, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000] };
const VICINO = { vittorie: 3, podi: 5, pole: 3, partenze: 24, punti: 250 };
// Traguardi vicini di chi corre ancora: prima le prime volte, poi i numeri tondi.
function traguardiDi(mio) {
  // La prima volta si annuncia solo a chi ci è già andato vicino.
  const prime = [['podi', mio.punti >= 30], ['pole', mio.podi >= 3], ['vittorie', mio.podi >= 3]].filter(([k, vicino]) => !mio[k] && vicino).map(([tipo]) => ({ tipo, traguardo: 1, attuale: 0, mancano: 1 }));
  const tondi = Object.entries(PASSI).map(([tipo, passi]) => ({ tipo, traguardo: passi.find((x) => x > mio[tipo]), attuale: mio[tipo] })).filter((t) => t.traguardo - t.attuale <= VICINO[t.tipo]);
  return [...prime, ...tondi.map((t) => ({ ...t, mancano: arrotonda(t.traguardo - t.attuale, 1) }))];
}
// Prossimo nome da raggiungere nelle classifiche di sempre.
function primatiDi(mio, tutti, a) {
  return ['vittorie', 'podi', 'pole', 'partenze'].map((k) => { const davanti = tutti.filter((x) => x[k] > mio[k]).sort((x, y) => x[k] - y[k]), sopra = davanti[0];
    return { tipo: k, posizioneDiSempre: 1 + davanti.length, valore: mio[k], prossimo: sopra ? { pilota: a.pilota(sopra.pilota), valore: sopra[k], mancano: sopra[k] - mio[k] } : null }; });
}
function serieMassima(righe, test) { let serie = 0, massima = 0; for (const r of righe) { serie = test(r) ? serie + 1 : 0; massima = Math.max(massima, serie); } return massima; }

async function carriera(slug, lingua) {
  const id = await dati.idPilota(slug), [a, tutti, risultati, stagioni] = await Promise.all([dati.anagrafica(), totali(), dati.risultatiPilota(id),
    dati.conMemoria(`titoli|${id}`, () => dati.righe('select year anno,position_number posizione,points::float punti from f1db.season_driver_standing where driver_id=$1 order by year', [id]))]);
  const mio = tutti.find((x) => x.pilota === id); if (!mio) return { pilota: a.pilota(id), totali: null, titoli: 0, stagioni: [], scuderie: [], record: null, traguardi: [], primati: [] };
  const { pilota: _id, ...valori } = mio, attivo = iscritti.noto(a.piloti.get(id).slug), prima = risultati.find((r) => r.posizione === 1), arrivi = risultati.filter((r) => r.posizione).map((r) => r.posizione);
  return { pilota: { ...a.pilota(id), attivo }, totali: valori, titoli: stagioni.filter((x) => x.posizione === 1 && x.anno < cal.stagione()).length, primaVittoria: prima ? { anno: prima.anno, circuitoId: prima.circuitId, gp: nomeStorico(prima.gpId, prima.nomeGpBreve, lingua) } : null,
    record: { podiConsecutivi: serieMassima(risultati, (r) => r.posizione && r.posizione <= 3), gareAPuntiConsecutive: serieMassima(risultati, (r) => r.punti > 0), migliorArrivo: arrivi.length ? Math.min(...arrivi) : null },
    stagioni, scuderie: [...Map.groupBy(risultati, (r) => r.scuderia)].map(([s, v]) => ({ scuderia: a.scuderia(s), gare: v.length, dal: v[0].anno, al: v.at(-1).anno })), traguardi: attivo ? traguardiDi(mio) : [], primati: primatiDi(mio, tutti, a) };
}
async function prossimiTraguardi() {
  const [a, tutti] = await Promise.all([dati.anagrafica(), totali()]), per = new Map(tutti.map((x) => [x.pilota, x]));
  return iscritti.slugNoti().flatMap((slug) => { const id = iscritti.idDi(slug), mio = per.get(id); return mio ? traguardiDi(mio).map((t) => ({ pilota: { ...a.pilota(id), attivo: true }, ...t })) : []; })
    .sort((x, y) => x.mancano / VICINO[x.tipo] - y.mancano / VICINO[y.tipo]);
}
module.exports = { carriera, prossimiTraguardi };
