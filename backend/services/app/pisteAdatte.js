// Piste dove un pilota rende più o meno del solito.
const dati = require('./dati'), cal = require('./calendario'), circuiti = require('./circuiti'), affinita = require('./affinita');
const { ErroreApp } = require('./errore');
const { nomeGp } = require('../../i18n/app');
const { arrivato } = dati;

const scartiPiste = () => dati.conMemoria('scarti-piste', async () => affinita.scarti(await dati.risultatiDal(cal.stagione() - 6), arrivato));
async function piste(slug, lingua) {
  const id = await dati.idPilota(slug), a = await dati.anagrafica(), s = a.piloti.get(id).slug, tutte = await dati.prospetto(cal.stagione()), mie = tutte.filter((r) => r.pilota === s && r.overall !== null);
  if (!mie.length) throw new ErroreApp(404, 'PROSPETTO_NON_DISPONIBILE');
  const posto = (r) => 1 + tutte.filter((x) => x.circuitId === r.circuitId && x.overall > r.overall).length, tendenze = (await scartiPiste()).filter((r) => r.pilota === id), storico = (await dati.risultatiPilota(id)).filter((r) => r.anno >= 2014 && r.posizione);
  const righe = mie.map((r) => { const v = affinita.valore(tendenze, r.circuitId); return { circuitoId: r.circuitId, gp: nomeGp(r.circuitId, lingua), round: cal.corrente().gare.find((g) => g.circuitId === r.circuitId)?.round ?? null, tendenza: v.valore, sessioniOsservate: v.sessioni, overall: r.overall, postoFraIPiloti: posto(r) }; })
    .sort((x, y) => (x.tendenza === null) - (y.tendenza === null) || y.tendenza - x.tendenza || x.postoFraIPiloti - y.postoFraIPiloti); // le piste senza storico in fondo
  const forti = righe.filter((r) => r.tendenza > 0).slice(0, 5);
  return { pilota: a.pilota(id), anno: cal.stagione(), migliori: forti, peggiori: righe.filter((r) => r.tendenza !== null && r.tendenza < 0).slice(-5).reverse(), tutte: righe, accuratezzaPercentuale: affinita.ACCURATEZZA,
    metodo: 'La tendenza confronta ogni gara con la media del pilota nella stessa stagione e scuderia: zero è neutro. È un indizio debole, non una previsione.',
    guardaAnche: forti.map((r) => { const v = storico.filter((x) => x.circuitId === r.circuitoId).map((x) => x.posizione); return { circuitoId: r.circuitoId, gp: r.gp, migliorArrivo: v.length ? Math.min(...v) : null, simili: circuiti.simili(r.circuitoId, 3).map((x) => ({ ...x, gp: nomeGp(x.circuitoId, lingua) })) }; }).filter((x) => x.simili.length) };
}
module.exports = { scartiPiste, piste };
