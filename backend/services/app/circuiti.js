// Pagine delle piste: storia, neutralizzazioni, peso della qualifica, sorpassi, gomme e strategie.
const dati = require('./dati'), cal = require('./calendario'), { riepiloghi } = require('./gareMisurate');
const { arrotonda, media, mediana } = require('./calcoli');
const { ErroreApp } = require('./errore');
const { confrontaCalendario } = require('../similaritaCircuitiV3');
const { nomeGp } = require('../../i18n/app');
const { arrivato } = dati;
const CATALOGO = Object.values(require('../../data/similarita-circuiti-v3.json').circuiti);
const PRIORI = 3; // gare "virtuali" alla media generale: con 3-4 edizioni una percentuale grezza ingannerebbe

function richiedi(id) { if (!cal.corrente().gare.some((g) => g.circuitId === id) && !CATALOGO.some((c) => c.circuitId === id)) throw new ErroreApp(404, 'CIRCUITO_NON_TROVATO'); return id; }

function neutralizzazioni(id, tutte) {
  const qui = tutte.filter((g) => g.circuitId === id);
  const voce = (test) => { const generale = tutte.filter(test).length / tutte.length, si = qui.filter(test).length;
    return { probabilitaPercentuale: Math.round((100 * (si + PRIORI * generale)) / (qui.length + PRIORI)), gareConEvento: si, mediaTuttiICircuiti: Math.round(100 * generale) }; };
  return { gareOsservate: qui.length, safetyCar: voce((g) => g.safetyCar > 0), safetyCarOVirtual: voce((g) => g.safetyCar + g.vsc > 0), bandieraRossa: voce((g) => g.bandiereRosse > 0),
    edizioni: qui.map((g) => ({ anno: g.anno, safetyCar: g.safetyCar, vsc: g.vsc, bandiereRosse: g.bandiereRosse, pioggia: g.pioggia, fonte: g.fonte })), affidabilita: qui.length >= 4 ? 'media' : qui.length ? 'bassa' : 'solo_media_generale' };
}
function correlazioneRanghi(a, b) { const r = (v) => { const o = v.map((x, i) => i).sort((i, j) => v[i] - v[j]), k = []; o.forEach((i, n) => { k[i] = n; }); return k; }, x = r(a), y = r(b), n = x.length; return n < 3 ? null : 1 - (6 * x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0)) / (n * (n * n - 1)); }
function pesoQualifica(righe) {
  const accordi = [], variazioni = [], guadagni = [], ritiri = []; let pole = 0, prima = 0, conPole = 0, vinteFuori = 0;
  for (const { gara: g, qualifica: q } of dati.perGara(righe)) {
    const ok = g.filter((r) => arrivato(r) && q.get(r.pilota));
    if (ok.length < 8) continue;
    const c = correlazioneRanghi(ok.map((r) => q.get(r.pilota)), ok.map((r) => r.posizione)); if (c !== null) accordi.push(c);
    const griglia = ok.filter((r) => r.griglia); griglia.forEach((r) => variazioni.push(Math.abs(r.griglia - r.posizione)));
    if (griglia.length) guadagni.push(Math.max(...griglia.map((r) => r.griglia - r.posizione)));
    ritiri.push(g.filter((r) => !arrivato(r)).length);
    const vince = g.find((r) => r.posizione === 1), qv = vince && q.get(vince.pilota);
    if (qv) { conPole++; if (qv === 1) pole++; if (qv <= 2) prima++; if (qv > 5) vinteFuori++; }
  }
  return { gareOsservate: conPole, vittorieDallaPole: conPole ? Math.round((100 * pole) / conPole) : null, vittorieDaiPrimiDue: conPole ? Math.round((100 * prima) / conPole) : null, vittorieDaOltreIlQuinto: conPole ? Math.round((100 * vinteFuori) / conPole) : null,
    accordoQualificaGara: accordi.length ? Math.round(100 * Math.max(0, media(accordi))) : null, posizioniCambiateInMedia: variazioni.length ? arrotonda(media(variazioni), 1) : null, rimontaMassimaMedia: guadagni.length ? arrotonda(media(guadagni), 1) : null, ritiriPerGara: ritiri.length ? arrotonda(media(ritiri), 1) : null };
}

async function strategie(id) {
  const gare = (await riepiloghi()).filter((g) => g.circuitId === id), asciutte = gare.filter((g) => !g.pioggia), usate = new Map(), durate = {}, soste = [], primeSoste = []; let tot = 0;
  for (const g of asciutte) for (const s of Object.values(g.stint)) {
    if (!s.every(([m]) => 'SMH'.includes(m)) || s.length < 2) continue;
    const giriGara = Math.max(...Object.values(g.stint).map((x) => x.at(-1)[2])); if (s.at(-1)[2] < giriGara - 2) continue; // solo chi arriva in fondo
    const sigla = s.map(([m]) => m).join('-'); if (!usate.has(sigla)) usate.set(sigla, []); usate.get(sigla).push(s); tot++; soste.push(s.length - 1); primeSoste.push(s[0][2]);
    for (const [m, giri] of s) (durate[m] ||= []).push(giri);
  }
  const elenco = [...usate].sort((a, b) => b[1].length - a[1].length).slice(0, 5).map(([sigla, v]) => ({ mescole: sigla.split('-'), soste: sigla.split('-').length - 1, quotaPercentuale: Math.round((100 * v.length) / tot), casi: v.length, giriSosta: v[0].slice(0, -1).map((_, i) => Math.round(mediana(v.map((s) => s[i][2])))) }));
  return { circuitoId: id, disponibile: tot >= 10, piuProbabile: tot >= 10 ? elenco[0] : null, alternative: tot >= 10 ? elenco.slice(1) : [], sosteMedie: soste.length ? arrotonda(media(soste), 1) : null, primaSostaGiroMediano: primeSoste.length ? Math.round(mediana(primeSoste)) : null,
    durataMedianaPerMescola: Object.fromEntries(Object.entries(durate).map(([m, v]) => [m, Math.round(mediana(v))])), campione: { gareAsciutte: asciutte.length, gareBagnateEscluse: gare.length - asciutte.length, strategie: tot }, legenda: { S: 'SOFT', M: 'MEDIUM', H: 'HARD' } };
}

async function gomme(id, anno = null) {
  const righe = await dati.conMemoria(`gomme|${id}`, () => dati.righe(`select r.year anno,t.driver_id pilota,t.constructor_id scuderia,t.stint_number stint,t.label etichetta,t.compound mescola,t.pirelli_code codice,t.laps_completed giri,t.lap_start "giroInizio",t.lap_end "giroFine",
    t.duration_score::float durata,t.performance_score::float tenuta,t.relative_degradation_percent_per_lap::float "degradoPercentualePerGiro",t.clean_laps "giriPuliti" from ratings.tyre_stint t join f1db.race r on r.id=t.race_id where r.circuit_id=$1 order by r.year desc,t.driver_id,t.stint_number`, [id]));
  const scelte = righe.filter((r) => !anno || r.anno === anno), a = await dati.anagrafica();
  const schede = [...Map.groupBy(scelte.filter((r) => r.mescola), (r) => `${r.anno}|${r.mescola}`).values()].map((v) => { const g = v.filter((r) => Number.isFinite(r.degradoPercentualePerGiro)), top = v.reduce((m, r) => (r.giri > m.giri ? r : m)), n = (k) => { const x = v.map((r) => r[k]).filter(Number.isFinite); return x.length ? arrotonda(media(x), 1) : null; };
    return { anno: v[0].anno, mescola: v[0].mescola, codicePirelli: v[0].codice, set: v.length, durataMedianaGiri: Math.round(mediana(v.map((r) => r.giri))), durataMassimaGiri: top.giri, durataMassimaDi: a.pilota(top.pilota), punteggioDurata: n('durata'), punteggioTenuta: n('tenuta'), degradoPercentualePerGiro: g.length ? arrotonda(mediana(g.map((r) => r.degradoPercentualePerGiro)), 3) : null, stintMisurati: g.length }; });
  return { circuitoId: id, anni: [...new Set(righe.map((r) => r.anno))], mescole: schede, set: anno ? scelte.map(({ pilota, scuderia, ...r }) => ({ pilota: a.pilota(pilota), scuderia: a.scuderia(scuderia), ...r })) : [] };
}

function simili(id, massimo = 5) {
  const c = CATALOGO.find((x) => x.circuitId === id); if (!c) return [];
  const calendario = new Set(cal.corrente().gare.map((g) => g.circuitId));
  return confrontaCalendario(c.slug).filter((x) => x.utilizzabileInPrevisione && calendario.has(x.circuitId)).slice(0, massimo).map((x) => ({ circuitoId: x.circuitId, similaritaPercentuale: arrotonda(x.similaritaPercentuale, 1) }));
}
async function prospettoPiloti(id) {
  const p = (await dati.prospetto(cal.stagione())).filter((r) => r.circuitId === id && r.overall !== null).sort((a, b) => b.overall - a.overall), a = await dati.anagrafica();
  return p.map((r, i) => ({ posizione: i + 1, pilota: a.pilota(a.pilotaDaSlug.get(r.pilota)?.id ?? r.pilota), overall: r.overall, gara: r.gara, qualifica: r.qualifica, passo: r.passo, gomme: r.gomme, gareCircuito: r.gareCircuito, base: r.base }));
}

const piste = () => dati.conMemoria('piste', async () => new Map((await dati.righe('select id,name nome,full_name "nomeCompleto",place_name luogo,country_id paese,type tipo,direction senso,latitude::float latitudine,longitude::float longitudine,length::float "lunghezzaKm",turns curve,total_races_held "gareDisputate" from f1db.circuit')).map(({ id, ...r }) => [id, r])));
const senzaDettagli = ({ tipo, senso, ...r } = {}) => r; // tipo e senso di marcia stanno solo nella pagina della pista
// Con poche edizioni la percentuale vale poco: il numero di gare osservate le sta sempre accanto.
const safetyCarBreve = (n) => ({ safetyCarPercentuale: n.safetyCar.probabilitaPercentuale, gareOsservate: n.gareOsservate, affidabilita: n.affidabilita });
async function elenco(lingua) {
  const [m, gare] = await Promise.all([piste(), riepiloghi()]);
  return cal.corrente().gare.map((g) => ({ circuitoId: g.circuitId, gp: nomeGp(g.circuitId, lingua), round: g.round, ...senzaDettagli(m.get(g.circuitId)), ...safetyCarBreve(neutralizzazioni(g.circuitId, gare)) }));
}
async function scheda(id, lingua) {
  richiedi(id);
  const a = await dati.anagrafica(), c = CATALOGO.find((x) => x.circuitId === id);
  const [tutte, gare, comeCiSiFerma, recenti, vincitori, pp] = await Promise.all([piste(), riepiloghi(), strategie(id),
    dati.risultatiCircuito(id, 2014), dati.conMemoria(`vincitori|${id}`, () => dati.righe("select r.year anno,d.driver_id pilota,d.constructor_id scuderia from f1db.race_data d join f1db.race r on r.id=d.race_id where r.circuit_id=$1 and d.type='RACE_RESULT' and d.position_number=1 order by r.year desc", [id])), prospettoPiloti(id)]);
  const anagrafe = tutte.get(id); if (!anagrafe) throw new ErroreApp(404, 'CIRCUITO_NON_TROVATO');
  const conta = (k, f) => [...Map.groupBy(vincitori, (r) => r[k])].map(([x, v]) => ({ ...f(x), vittorie: v.length })).sort((x, y) => y.vittorie - x.vittorie).slice(0, 5);
  const g = cal.corrente().gare.find((x) => x.circuitId === id);
  return { circuitoId: id, gp: nomeGp(id, lingua), ...anagrafe, prossimaEdizione: cal.vista(g, lingua), caratteristiche: c ? Object.fromEntries(Object.entries(c.campi).map(([k, v]) => [k, { valore: v.valore, stato: v.stato }])) : null,
    pisteSimili: simili(id).map((s) => ({ ...s, gp: nomeGp(s.circuitoId, lingua) })), neutralizzazioni: neutralizzazioni(id, gare), qualifica: pesoQualifica(recenti), strategie: comeCiSiFerma,
    alboDOro: vincitori.slice(0, 15).map((v) => ({ anno: v.anno, pilota: a.pilota(v.pilota), scuderia: a.scuderia(v.scuderia) })), piuVincenti: { piloti: conta('pilota', a.pilota), scuderie: conta('scuderia', a.scuderia) }, prospetto: pp };
}
module.exports = { richiedi, piste, strategie, gomme, simili, elenco, scheda };
