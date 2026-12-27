// Novità tecniche dichiarate alla FIA. Le descrizioni restano in inglese, come nei documenti.
const dati = require('./dati');
const { nomeGp } = require('../../i18n/app');

async function aggiornamentiTecnici(slug, lingua, anno) {
  const a = await dati.anagrafica(), s = slug ? a.scuderie.get(await dati.idScuderia(slug)).slug : null, righe = await dati.conMemoria('aggiornamenti', () => dati.righe(`select r.gara_slug gara,t.slug scuderia,u.components componenti,u.description descrizione,u.no_upgrade nessuno,g.f1db_race_id "raceId",x.round,x.circuit_id "circuitId",x.year anno,x.date::text data from live_fia.team_upgrade u join live_fia.report r on r.id=u.report_id join catalog.team t on t.id=u.team_id
    left join catalog.grand_prix g on g.slug=r.gara_slug left join f1db.race x on x.id=g.f1db_race_id or (g.f1db_race_id is null and x.year=g.season and x.round=g.calendar_order)`));
  const viste = new Map(righe.map((r) => [`${r.gara}|${r.scuderia}`, { gara: r.gara, round: r.round, anno: r.anno ?? 2026, circuitId: r.circuitId, data: r.data, scuderia: r.scuderia, componenti: r.nessuno ? [] : r.componenti, descrizione: r.nessuno ? '' : r.descrizione, fonte: null }]));
  const gare = new Map((await dati.gare(2026)).map((g) => [g.round, g]));
  for (const d of require('../../data/aggiornamenti-fia-documentati-2026.json').documenti) for (const x of d.scuderie) { const k = `${d.garaSlug}|${x.scuderiaSlug}`, g = gare.get(d.round); viste.set(k, { gara: d.garaSlug, round: d.round, anno: 2026, circuitId: g?.circuitId ?? null, data: g?.data ?? null, scuderia: x.scuderiaSlug, componenti: x.componenti.map((c) => c.componente), descrizione: viste.get(k)?.descrizione || '', fonte: d.fonte }); }
  const elenco = [...viste.values()].filter((r) => (!s || r.scuderia === s) && (!anno || r.anno === anno)).sort((x, y) => x.anno - y.anno || (x.round ?? 99) - (y.round ?? 99) || x.scuderia.localeCompare(y.scuderia));
  const conteggio = [...Map.groupBy(elenco, (r) => r.scuderia)].map(([k, v]) => ({ scuderia: a.scuderia(a.scuderiaDaSlug.get(k)?.id ?? k), componentiNuovi: v.reduce((t, r) => t + r.componenti.length, 0), gareConNovita: v.filter((r) => r.componenti.length).length })).sort((x, y) => y.componentiNuovi - x.componentiNuovi);
  return { gareDocumentate: new Set(elenco.map((r) => r.gara)).size, riepilogo: conteggio, cronologia: elenco.filter((r) => r.componenti.length).map(({ scuderia, circuitId, ...r }) => ({ ...r, circuitoId: circuitId, gp: circuitId ? nomeGp(circuitId, lingua) : null, scuderia: a.scuderia(a.scuderiaDaSlug.get(scuderia)?.id ?? scuderia) })), linguaDescrizioni: 'en' };
}
module.exports = { aggiornamentiTecnici };
