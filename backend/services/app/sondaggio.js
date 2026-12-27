// Sondaggio del giovedì e wrapped del lunedì. Il voto è legato a un codice casuale creato dall'app, mai a una persona.
const dati = require('./dati'), cal = require('./calendario');
const { ErroreApp } = require('./errore');
const { nomeGp, domanda, fasciaRitiri, FASCE_RITIRI, frase } = require('../../i18n/app');
const iscritti = require('./iscritti');
const previsioni = require('./previsioni');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SCUDERIE = [...new Set(Object.values(iscritti.ELENCO))];

// Da che cosa si sceglie una risposta: opzioni mostrate, valori ammessi e nome da leggere.
const TIPI = {
  pilota: { opzioni: () => iscritti.attuali().map((x) => x.slug), ammessa: (v) => typeof v === 'string' && iscritti.noto(v), nome: (v, a) => a.pilotaDaSlug.get(v)?.nome_catalogo ?? a.pilota(iscritti.idDi(v) ?? v).nome },
  scuderia: { opzioni: () => SCUDERIE, ammessa: (v) => SCUDERIE.includes(v), nome: (v, a) => a.scuderiaDaSlug.get(v)?.nome_catalogo ?? v },
  fascia: { opzioni: () => Object.keys(FASCE_RITIRI), ammessa: (v) => Object.hasOwn(FASCE_RITIRI, v), nome: (v, a, lingua) => fasciaRitiri(v, lingua) },
};
const massimi = (m) => { const x = Math.max(...m.values()); return [...m].filter(([, v]) => v === x).map(([k]) => k); };
const fascia = (n) => (n <= 1 ? '0-1' : n <= 3 ? '2-3' : '4+');
// Ogni domanda sta tutta qui: punti, quante risposte vuole, da che cosa si sceglie e quali sono giuste. Le parità ne accettano più di una.
const DOMANDE = {
  pole: { punti: 10, risposte: 1, tipo: 'pilota', giuste: (e) => e.qualifica.filter((r) => r.posizione === 1).map((r) => e.slug(r.pilota)) },
  vincitore: { punti: 10, risposte: 1, tipo: 'pilota', giuste: (e) => e.gara.filter((r) => r.posizione === 1).map((r) => e.slug(r.pilota)) },
  podio: { punti: 15, risposte: 3, tipo: 'pilota', giuste: (e) => e.gara.filter((r) => r.posizione && r.posizione <= 3).map((r) => e.slug(r.pilota)) },
  scuderia: { punti: 5, risposte: 1, tipo: 'scuderia', giuste: (e) => massimi(e.puntiScuderie) },
  rimonta: { punti: 10, risposte: 1, tipo: 'pilota', giuste: (e) => massimi(e.rimonte) },
  ritiri: { punti: 5, risposte: 1, tipo: 'fascia', giuste: (e) => [fascia(e.ritiri)] },
};
const ID = Object.keys(DOMANDE), MASSIMO = Object.values(DOMANDE).reduce((s, d) => s + d.punti, 0), elenco = (risposta) => [risposta].flat();

function finestra(gp) { const fp1 = cal.inizio(gp, 'fp1'), d = new Date(fp1); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - 4 + 7) % 7)); d.setUTCHours(6, 0, 0, 0);
  // Se le prove iniziano di giovedì prima delle 6 UTC, si apre comunque un giorno prima.
  const apre = Math.min(d.getTime(), fp1 - 12 * cal.ORA), g = new Date(cal.fine(gp, 'gara')); g.setUTCDate(g.getUTCDate() + (((1 - g.getUTCDay() + 7) % 7) || 7)); g.setUTCHours(6, 0, 0, 0); return { apre, chiude: cal.inizio(gp, 'qualifica'), wrapped: g.getTime() }; }
const attivo = (adesso) => { const gp = cal.prossimoGp(adesso); if (!gp) return null; const f = finestra(gp); return { gp, ...f, stato: adesso < f.apre ? 'in_arrivo' : adesso < f.chiude ? 'aperto' : 'chiuso' }; };

function rispostaValida(id, risposta) {
  const { risposte, tipo } = DOMANDE[id], v = elenco(risposta);
  return Array.isArray(risposta) === risposte > 1 && v.length === risposte && new Set(v).size === risposte && v.every(TIPI[tipo].ammessa);
}
function convalida(corpo) {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo) || !UUID.test(corpo.partecipante || '')) throw new ErroreApp(400, 'PARTECIPANTE_NON_VALIDO');
  const r = corpo.risposte;
  if (!r || typeof r !== 'object' || Array.isArray(r) || !Object.keys(r).length || Object.keys(corpo).some((k) => !['partecipante', 'risposte'].includes(k)) || Object.keys(r).some((k) => !Object.hasOwn(DOMANDE, k) || !rispostaValida(k, r[k]))) throw new ErroreApp(400, 'RISPOSTE_NON_VALIDE');
  return { partecipante: corpo.partecipante, risposte: Object.fromEntries(ID.filter((k) => k in r).map((k) => [k, Array.isArray(r[k]) ? [...r[k]].sort() : r[k]])) };
}
async function vota(corpo, adesso = Date.now()) {
  const v = convalida(corpo), s = attivo(adesso); if (s?.stato !== 'aperto') throw new ErroreApp(409, 'SONDAGGIO_CHIUSO');
  await dati.righe(`insert into app.survey_vote(season,round,participant,answers) values($1,$2,$3::uuid,$4::jsonb) on conflict(season,round,participant) do update set answers=excluded.answers,updated_at=now()`, [cal.stagione(), s.gp.round, v.partecipante, JSON.stringify(v.risposte)]);
  return { registrato: true, round: s.gp.round, modificabileFinoAl: new Date(s.chiude).toISOString(), risposte: v.risposte };
}
async function cancella(partecipante) { if (!UUID.test(partecipante || '')) throw new ErroreApp(400, 'PARTECIPANTE_NON_VALIDO'); const r = await dati.righe('delete from app.survey_vote where participant=$1::uuid returning round', [partecipante]); return { cancellati: r.length }; }

// Restano solo le risposte del GP in corso: quelle dei weekend passati si eliminano quando apre il sondaggio successivo.
const pulisciVoti = (client, anno, round) => client.query('delete from app.survey_vote where (season,round)<($1,$2)', [anno, round]);

async function sondaggio(lingua, adesso = Date.now()) {
  const s = attivo(adesso); if (!s) throw new ErroreApp(404, 'SONDAGGIO_NON_DISPONIBILE');
  const a = await dati.anagrafica(), opzioni = (tipo) => TIPI[tipo].opzioni().map((valore) => ({ valore, nome: TIPI[tipo].nome(valore, a, lingua) }));
  const [{ n }] = await dati.righe('select count(*)::int n from app.survey_vote where season=$1 and round=$2', [cal.stagione(), s.gp.round]);
  return { gp: cal.vista(s.gp, lingua, adesso), stato: s.stato, apreIl: new Date(s.apre).toISOString(), chiudeIl: new Date(s.chiude).toISOString(), wrappedIl: new Date(s.wrapped).toISOString(), partecipanti: n, puntiMassimi: MASSIMO,
    domande: ID.map((id) => ({ id, testo: domanda(id, lingua), punti: DOMANDE[id].punti, risposteRichieste: DOMANDE[id].risposte, tipo: DOMANDE[id].tipo })), opzioni: { pilota: opzioni('pilota').sort((x, y) => x.nome.localeCompare(y.nome)), scuderia: opzioni('scuderia'), fascia: opzioni('fascia') } };
}

function soluzioni(gara, qualifica, slug, squadra) {
  const puntiScuderie = new Map(), rimonte = new Map();
  for (const r of gara) { const k = squadra(r.scuderia); puntiScuderie.set(k, (puntiScuderie.get(k) || 0) + (r.punti || 0)); if (dati.arrivato(r) && r.griglia) rimonte.set(slug(r.pilota), r.griglia - r.posizione); }
  const ritiri = gara.filter((r) => dati.ritirato(r) && r.testo !== 'DNS').length, esito = { gara, qualifica, slug, puntiScuderie, rimonte, ritiri };
  return { ritiri, giuste: Object.fromEntries(ID.map((id) => [id, DOMANDE[id].giuste(esito)])) };
}
const indovinate = (id, risposta, giuste) => elenco(risposta).filter((x) => giuste[id].includes(x)).length;
// Con più risposte i punti si dividono: il podio vale 5 punti per ogni pilota giusto.
function punteggio(risposte, giuste) { const perDomanda = Object.fromEntries(ID.map((id) => [id, id in risposte ? (DOMANDE[id].punti / DOMANDE[id].risposte) * indovinate(id, risposte[id], giuste) : 0])); return { totale: Object.values(perDomanda).reduce((a, b) => a + b, 0), perDomanda }; }

// Tutti i voti di un GP, letti una volta sola: il lunedì li chiedono insieme il riepilogo e ogni partecipante.
const votiDi = (round) => dati.conMemoria(`voti|${round}`, async () => (await dati.righe('select answers from app.survey_vote where season=$1 and round=$2', [cal.stagione(), round])).map((v) => v.answers));
const punteggiDi = (round, giuste) => dati.conMemoria(`punteggi|${round}`, async () => (await votiDi(round)).map((r) => punteggio(r, giuste).totale));

async function garaWrapped(round, adesso) {
  const gp = round ? cal.gpPerRound(round) : cal.valide().findLast((g) => finestra(g).wrapped <= adesso); if (!gp || gp.annullata) throw new ErroreApp(404, 'WRAPPED_NON_DISPONIBILE');
  // Dal sondaggio successivo in poi le risposte non ci sono più.
  const seguente = attivo(adesso);
  if (finestra(gp).wrapped > adesso || (seguente && seguente.gp.round > gp.round && seguente.stato !== 'in_arrivo')) throw new ErroreApp(404, 'WRAPPED_NON_DISPONIBILE');
  const g = (await dati.gare(cal.stagione())).find((x) => x.round === gp.round); if (!g) throw new ErroreApp(404, 'RISULTATI_NON_DISPONIBILI');
  const a = await dati.anagrafica(), [gara, qualifica] = await Promise.all([dati.sessione(g.raceId, 'RACE_RESULT'), dati.sessione(g.raceId, 'QUALIFYING_RESULT')]), slug = (id) => a.pilota(id).slug ?? id;
  return { gp, a, gara, ...soluzioni(gara, qualifica, slug, (id) => a.scuderie.get(id)?.slug ?? id) };
}
async function wrapped({ round = null } = {}, lingua, adesso = Date.now()) {
  const { gp, a, gara, giuste, ritiri } = await garaWrapped(round, adesso), voti = await votiDi(gp.round);
  const domande = ID.map((id) => {
    const { tipo, risposte } = DOMANDE[id], opzione = (valore) => ({ valore, nome: TIPI[tipo].nome(valore, a, lingua) }), date = voti.filter((v) => id in v), conta = new Map(); for (const x of date.flatMap((v) => elenco(v[id]))) conta.set(x, (conta.get(x) || 0) + 1);
    const quota = (n) => Math.round((100 * n) / date.length), complete = date.filter((v) => indovinate(id, v[id], giuste) === risposte).length;
    return { id, testo: domanda(id, lingua), rispostaGiusta: giuste[id].map(opzione), risposte: date.length, hannoIndovinatoPercentuale: date.length ? quota(complete) : null, piuVotate: [...conta].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([v, n]) => ({ ...opzione(v), percentuale: quota(n) })) };
  });
  const p = await punteggiDi(gp.round, giuste), sorpresa = await previsioni.sorprese({ anno: cal.stagione(), round: gp.round }, lingua).catch(() => null), vince = domande.find((d) => d.id === 'vincitore');
  const testo = vince.hannoIndovinatoPercentuale !== null ? frase('wrappedVincitore', lingua, { pilota: vince.rispostaGiusta[0]?.nome, percentuale: vince.hannoIndovinatoPercentuale }) : null;
  return { gp: cal.vista(gp, lingua, adesso), partecipanti: voti.length, punteggioMedio: p.length ? Math.round((10 * p.reduce((x, y) => x + y, 0)) / p.length) / 10 : null, punteggioMigliore: p.length ? Math.max(...p) : null, puntiMassimi: MASSIMO, domande,
    podio: gara.filter((r) => r.posizione && r.posizione <= 3).map((r) => ({ posizione: r.posizione, pilota: a.pilota(r.pilota), scuderia: a.scuderia(r.scuderia) })), numeroRitiri: ritiri, sorpresa: sorpresa?.migliorGara ?? null, delusione: sorpresa?.peggiorGara ?? null, condivisione: { titolo: `${nomeGp(gp.circuitId, lingua)} ${cal.stagione()}`, testo } };
}
async function personale(partecipante, { round = null } = {}, lingua, adesso = Date.now()) {
  if (!UUID.test(partecipante || '')) throw new ErroreApp(400, 'PARTECIPANTE_NON_VALIDO');
  const { gp, giuste } = await garaWrapped(round, adesso), [mio] = await dati.righe('select answers risposte from app.survey_vote where season=$1 and round=$2 and participant=$3::uuid', [cal.stagione(), gp.round, partecipante]); if (!mio) throw new ErroreApp(404, 'VOTO_NON_TROVATO');
  const tutti = await punteggiDi(gp.round, giuste), io = punteggio(mio.risposte, giuste);
  return { gp: cal.vista(gp, lingua, adesso), punti: io.totale, puntiMassimi: MASSIMO, posizione: 1 + tutti.filter((x) => x > io.totale).length, partecipanti: tutti.length, meglioDelPercentuale: tutti.length > 1 ? Math.round((100 * tutti.filter((x) => x < io.totale).length) / (tutti.length - 1)) : null, risposte: Object.entries(mio.risposte).map(([id, risposta]) => ({ id, risposta, punti: io.perDomanda[id], puntiDisponibili: DOMANDE[id].punti })), condivisione: { titolo: `${nomeGp(gp.circuitId, lingua)} ${cal.stagione()}`, testo: frase('wrappedPersonale', lingua, { punti: io.totale, massimo: MASSIMO }) } };
}
module.exports = { DOMANDE, finestra, attivo, vota, cancella, pulisciVoti, sondaggio, wrapped, personale };
