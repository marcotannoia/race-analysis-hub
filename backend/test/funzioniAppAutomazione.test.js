const test = require('node:test'); const assert = require('node:assert/strict');
const { ciclo } = require('../services/app/automazione'), { vuoto } = require('../services/app/stato'), cal = require('../services/app/calendario');
const iscritti = require('../services/app/iscritti'), { ELENCO, idDaSlug } = iscritti, { conPenalita } = require('../services/app/previsioni');
const CALENDARIO = require('../data/sessioni-2027.json');
const MIN = 60000, H = 60 * MIN, slug = Object.keys(ELENCO), t = (s) => Date.parse(s), FP1 = t('2027-03-12T11:30:00Z'), QUALI = t('2027-03-13T17:00:00Z') /* fine */, GARA = t('2027-03-14T15:00:00Z');

function mondo() {
  const m = { adesso: 0, ricerche: [], previsioni: 0, notizie: [], errore: false, importate: false, inviati: [], sostituti: null, misure: [], pulizie: [] };
  m.dip = { cognomi: async () => slug.map((s) => ({ slug: s, cognome: s })), sessioni: async () => [], risultatiPresenti: async () => m.importate, fia: async () => { if (m.errore) throw new Error('giù'); return { stato: 'stagione_non_pubblicata', penalita: null, esaminati: {} }; },
    notizie: async (_, { da }) => { m.ricerche.push(m.adesso); m.da = da; if (m.errore) return { notizie: [], errori: [], feedLetti: 0 }; return { notizie: m.notizie, errori: [], feedLetti: 12 }; },
    iscritti: async (gp, viste) => (gp.sessioni.slice(0, viste).some((x) => x.tipo !== 'fp1') ? { iscritti: m.sostituti } : null), misura: async ({ gp, parziale }) => { m.misure.push([gp.round, parziale]); if (m.senzaGiri) throw new Error('giri incompleti'); return {}; }, salvaMisura: async () => {},
    importa: async () => { if (m.adesso < GARA + 8 * H) return { versione: 'v1', verificate: {}, inAttesa: m.adesso > GARA + 4 * H ? ['round 1: classifica finale FIA non ancora disponibile'] : [] }; m.importate = true; return { versione: 'v2', fonte: 'https://x.it', verificate: { 1: 'abc' }, inAttesa: [] }; }, pulisciVoti: async (c, anno, round) => { m.pulizie.push(round); }, invia: async (e) => { m.inviati.push(...e.map((x) => x.id)); return e.at(-1)?.id ?? 0; },
    prevedi: async (anno, round, elenco) => { m.previsioni++; const base = elenco ? elenco.map((x) => x.id) : slug.map((x) => idDaSlug[x]), fase = m.adesso >= QUALI + 30 * MIN && round === 1 ? 'sabato' : m.adesso >= FP1 + 90 * MIN && round === 1 ? 'venerdi' : 'giovedi', ordine = fase === 'sabato' ? [...base].reverse() : base; return { modello: 'prova', anno, round, fase, classifica: ordine.map((id, i) => ({ pilota: id, posizione: i + 1, punteggio: 2 - i * 0.18 })) }; } };
  m.client = { query: async () => ({ rows: [] }) }; m.s = vuoto(); iscritti.imposta(null);
  m.vai = async (da, a, passo = 5 * MIN) => { for (m.adesso = da; m.adesso <= a; m.adesso += passo) await ciclo(m.s, { adesso: m.adesso, client: m.client, dip: m.dip }); };
  return m;
}

test('weekend intero senza interventi: ricerche agli orari chiesti, fasi, penalità, avvisi, risultati e wrapped', async () => {
  cal.imposta(CALENDARIO); const m = mondo(); await m.vai(FP1 - 73 * H, FP1 - 10 * H);
  assert.equal(m.s.fase, 'giovedi'); assert.equal(m.previsioni, 1 + 5, 'prima previsione e una per ricerca');
  assert.equal(m.s.eventi.filter((e) => e.tipo === 'sondaggio_aperto').length, 1);
  const n = (editore) => ({ pilotaSlug: slug[0], posti: null, fondo: true, editore, testata: editore, url: `https://${editore}.it/x`, pubblicataIl: new Date(FP1 - 8 * H).toISOString() });
  m.notizie = [n('uno')]; await m.vai(FP1 - 6.5 * H, FP1 - 5 * H); assert.equal(m.s.penalita[0].stato, 'da_confermare'); assert.equal(conPenalita(m.s).classifica[0].pilota, idDaSlug[slug[0]], 'con una sola fonte la previsione non cambia');
  m.notizie = [n('uno'), n('due')]; await m.vai(FP1 - 1.5 * H, FP1); assert.equal(m.s.penalita[0].stato, 'confermata'); assert.notEqual(conPenalita(m.s).classifica[0].pilota, idDaSlug[slug[0]]);
  assert.equal(m.s.eventi.filter((e) => e.tipo === 'penalita').length, 1); assert.ok(m.s.eventi.some((e) => e.tipo === 'previsione_cambiata'));
  await m.vai(FP1, GARA + 2 * H); assert.equal(m.s.fase, 'sabato'); assert.equal(m.s.eventi.filter((e) => e.tipo === 'qualifica_disponibile').length, 1);
  assert.deepEqual(m.ricerche, [...[72, 55, 40, 24, 12, 6, 1].map((h) => FP1 - h * H), ...[1, 6, 12, 20].map((h) => QUALI + h * H)]);
  await m.vai(GARA + 2 * H, t('2027-03-15T07:00:00Z')); // lunedì mattina
  assert.deepEqual(m.pulizie, [1], 'i voti si tengono fino al sondaggio successivo, poi una sola pulizia');
  assert.equal(m.s.gp.round, 2, 'dopo la gara si passa da soli al GP seguente'); assert.deepEqual(m.s.storico.map((x) => [x.round, x.giovedi.length]), [[1, 22]]); assert.deepEqual(m.s.penalita, [], 'le penalità non passano al GP seguente');
  for (const tipo of ['risultati_disponibili', 'wrapped_pronto']) assert.equal(m.s.eventi.filter((e) => e.tipo === tipo).length, 1, tipo);
  assert.deepEqual(m.misure, [[1, false]], 'la gara importata si misura una volta sola'); assert.deepEqual(m.s.importazione.misurate, { 1: 'abc' });
  assert.equal(new Set(m.s.eventi.map((e) => e.id)).size, m.s.eventi.length); assert.equal(m.s.ultimoErrore, null); assert.ok(JSON.stringify(m.s).length < 200000);
});

test('un riavvio recupera gli orari saltati con una sola ricerca; con le fonti irraggiungibili riprova', async () => {
  cal.imposta(CALENDARIO); const m = mondo(); await m.vai(FP1 - 30 * H, FP1 - 30 * H); assert.equal(m.ricerche.length, 1); assert.deepEqual(Object.keys(m.s.ricerche), ['fp1-72h', 'fp1-55h', 'fp1-40h']);
  m.errore = true; await m.vai(FP1 - 24 * H, FP1 - 24 * H + 10 * MIN); assert.equal(m.s.ricerche['fp1-24h'], undefined); assert.equal(m.s.ultimaRicerca.feedLetti, 0);
  m.errore = false; await m.vai(FP1 - 24 * H + 15 * MIN, FP1 - 24 * H + 15 * MIN); assert.ok(m.s.ricerche['fp1-24h']);
});

test('documenti FIA a metà: si completano da soli e la penalità ufficiale entra senza ripetere le notizie', async () => {
  cal.imposta(CALENDARIO); const m = mondo(); let giri = 0;
  m.dip.fia = async () => (++giri === 1 ? { stato: 'parziale', penalita: [], esaminati: {} } : { stato: 'ok', penalita: [{ pilotaSlug: slug[0], posti: null, fondo: true, fonti: [] }], esaminati: {} });
  await m.vai(FP1 - 24 * H, FP1 - 23 * H); assert.equal(giri, 2); assert.equal(m.ricerche.length, 1); assert.equal(m.s.penalita[0].stato, 'ufficiale'); assert.equal(m.s.ultimaRicerca.fia, 'ok'); assert.equal(m.s.eventi.filter((e) => e.tipo === 'penalita').length, 1);
});

test('una previsione fallita conserva la precedente e viene ritentata', async () => {
  cal.imposta(CALENDARIO); const m = mondo(); await m.vai(FP1 - 30 * H, FP1 - 30 * H); const prima = m.s.calcolataIl, prevedi = m.dip.prevedi; m.dip.prevedi = async () => { throw new Error('memoria'); };
  await m.vai(FP1 + 80 * MIN, FP1 + 80 * MIN); assert.match(m.s.ultimoErrore, /previsione: memoria/); assert.equal(m.s.calcolataIl, prima); assert.equal(m.s.classifica.length, 22);
  m.dip.prevedi = prevedi; await m.vai(FP1 + 95 * MIN, FP1 + 95 * MIN); assert.equal(m.s.fase, 'venerdi'); assert.equal(m.s.ultimoErrore, null);
});

test('un sostituto entra da solo in previsione, penalità e sondaggio; dopo due GP uguali parte già iscritto', async () => {
  cal.imposta(CALENDARIO); const m = mondo(), esce = iscritti.STAGIONE[0], entra = { id: 'yuki-tsunoda', slug: 'tsunoda', nome: 'Yuki Tsunoda', codice: 'TSU', numero: 22, scuderia: esce.scuderia }; m.sostituti = [entra, ...iscritti.STAGIONE.slice(1)];
  try {
    await m.vai(FP1 + 80 * MIN, FP1 + 80 * MIN); assert.equal(m.s.iscritti, null, 'nella prima libera i giovani non contano');
    await m.vai(FP1 + 85 * MIN, QUALI + 60 * MIN); assert.ok(m.s.classifica.some((r) => r.pilota === entra.id && r.scuderia === iscritti.idScuderiaDaSlug[esce.scuderia])); assert.ok(!m.s.classifica.some((r) => r.pilota === esce.id));
    assert.deepEqual(iscritti.sostituzioni(), [{ entra: entra.id, esce: esce.id, scuderia: esce.scuderia }]);
    const gp = cal.gpPerRound(2), gp3 = cal.gpPerRound(3); await m.vai(cal.fine(gp, 'gara') - 90 * MIN, cal.fine(gp, 'gara') - 90 * MIN); assert.equal(m.s.gp.round, 2); assert.ok(m.s.iscritti, 'visto anche nel secondo GP');
    await m.vai(cal.fine(gp, 'gara') + 3 * H, cal.fine(gp, 'gara') + 3 * H); assert.equal(m.s.gp.round, 3); assert.ok(m.s.iscritti, 'nel terzo parte già iscritto');
    m.sostituti = null; await m.vai(cal.inizio(gp3, 'qualifica') - 10 * MIN, cal.inizio(gp3, 'qualifica') - 10 * MIN); assert.equal(m.s.iscritti, null, 'il titolare che torna si riprende il posto');
  } finally { iscritti.imposta(null); }
});

test('fine stagione: anche l’ultimo GP lascia la sua previsione; risultati e misure in attesa si riprovano', async () => {
  cal.imposta(CALENDARIO); const m = mondo(), ultimo = cal.valide().at(-1), fine = cal.fine(ultimo, 'gara'); await m.vai(fine - 90 * H, fine - 90 * H); assert.equal(m.s.gp.round, ultimo.round);
  await m.vai(fine + 3 * H, fine + 3 * H + 10 * MIN); assert.equal(cal.prossimoGp(m.adesso), null); assert.deepEqual(m.s.storico.map((x) => [x.round, x.giovedi.length]), [[ultimo.round, 22]]);
  const n = mondo(); await n.vai(GARA + 3 * H, GARA + 5 * H); assert.match(n.s.importazione.inAttesa[0], /round 1: classifica finale FIA/); assert.deepEqual(n.s.importazione.rounds, [], 'nessun risultato prima della conferma FIA');
  n.senzaGiri = true; await n.vai(GARA + 9 * H, GARA + 12 * H); assert.ok(n.s.importazione.rounds.includes(1)); const tentativi = n.misure.length; assert.ok(tentativi >= 3 && tentativi <= 5, String(tentativi)); assert.deepEqual(n.s.importazione.misurate, {});
  n.senzaGiri = false; await n.vai(GARA + 100 * H, GARA + 100 * H + 10 * MIN); assert.deepEqual(n.misure.at(-1), [1, true], 'dopo tre giorni accetta i giri disponibili'); assert.deepEqual(n.s.importazione.misurate, { 1: 'abc' });
});
