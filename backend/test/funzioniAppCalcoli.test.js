const test = require('node:test'); const assert = require('node:assert/strict');
const web = require('../services/app/penalitaWeb'), cal = require('../services/app/calendario'), calcoli = require('../services/app/calcoli');
const { cercaFia } = require('../services/app/penalitaDocumentiFia');
const testi = require('../i18n/app'), { verificaTestiApp } = require('../i18n/verificaTestiApp');
const iscritti = require('../services/app/iscritti'), sostituzioni = require('../services/app/sostituzioni'), { verificaGare } = require('../services/app/classificaFia'), { classificaTitolari } = require('../services/app/previsioni');
const H = 3600000, piloti = [['leclerc', 'Leclerc'], ['max_verstappen', 'Verstappen'], ['hulkenberg', 'Hülkenberg'], ['norris', 'Norris'], ['perez', 'Pérez']].map(([slug, cognome]) => ({ slug, cognome }));

test('le ricerche partono agli orari chiesti, prima della FP1 e dalla fine della qualifica', () => {
  const fp1 = Date.parse('2027-03-12T11:30:00Z'), fineQualifica = Date.parse('2027-03-13T17:00:00Z'), v = web.scadenze({ fp1, fineQualifica });
  assert.deepEqual(v.map((x) => x.quando), [72, 55, 40, 24, 12, 6, 1].map((h) => fp1 - h * H).concat([1, 6, 12, 20].map((h) => fineQualifica + h * H)));
  for (const g of cal.valide()) { const s = web.scadenzeGp(g); assert.equal(s.at(-1).quando, cal.fine(g, 'qualifica') + 20 * H); assert.ok(s.at(-1).quando < cal.inizio(g, 'gara'), `round ${g.round}: anche l'ultima ricerca precede la gara`); }
  assert.deepEqual(web.daFare(v, { 'fp1-72h': 'x' }, fp1 - 30 * H).map((x) => x.chiave), ['fp1-55h', 'fp1-40h']);
});

test('riconosce le penalità in griglia in inglese e italiano e scarta ipotesi, smentite e penalità di tempo', () => {
  const leggi = (t) => web.estraiNotizia(t, piloti);
  assert.deepEqual(leggi('Leclerc handed five-place grid penalty in Bahrain'), [{ pilotaSlug: 'leclerc', posti: 5, fondo: false }]);
  assert.deepEqual(leggi('Hulkenberg hit with 10-place grid drop after engine change'), [{ pilotaSlug: 'hulkenberg', posti: 10, fondo: false }]);
  assert.deepEqual(leggi('Verstappen to start from the back of the grid'), [{ pilotaSlug: 'max_verstappen', posti: null, fondo: true }]);
  assert.deepEqual(leggi('Pérez, arretramento di tre posizioni in griglia'), [{ pilotaSlug: 'perez', posti: 3, fondo: false }]);
  assert.deepEqual(leggi('Norris partirà dalla pit lane'), [{ pilotaSlug: 'norris', posti: null, fondo: true }]);
  for (const t of ['Five-place grid penalty for Leclerc', 'Leclerc drops five places on the grid after gearbox change', 'Penalità di cinque posizioni in griglia per Leclerc', 'Leclerc sconta cinque posizioni di penalità in griglia']) assert.deepEqual(leggi(t), [{ pilotaSlug: 'leclerc', posti: 5, fondo: false }], t);
  for (const t of ['Norris sent to the back of the grid after engine change', 'Norris starts Bahrain GP from pit lane', 'Norris partirà dal fondo della griglia']) assert.deepEqual(leggi(t), [{ pilotaSlug: 'norris', posti: null, fondo: true }], t);
  for (const t of ['Norris opens up on frustration at the back of the grid', 'Norris: life at the back of the grid is hard', 'Leclerc could face a five-place grid penalty', 'Verstappen avoids 10-place grid penalty', 'Leclerc rischia cinque posizioni in griglia', "Norris's five-second penalty stands", 'Verstappen wins from the front row',
    'Leclerc should get a five-place grid penalty', 'Leclerc expected to receive a five-place grid penalty', 'Leclerc facing five-place grid penalty', 'Leclerc set for five-place grid penalty', 'Verstappen set to start from the back of the grid', 'Leclerc likely to get five-place grid drop', 'Leclerc given suspended five-place grid penalty',
    'Will Leclerc get a five-place grid penalty?', 'Leclerc in line for five-place grid penalty', 'Leclerc five-place grid penalty talk', 'Leclerc dovrebbe scontare cinque posizioni in griglia', 'Leclerc sarebbe penalizzato di cinque posizioni in griglia', 'Leclerc verso una penalità di cinque posizioni in griglia', 'Leclerc, cinque posizioni in griglia in arrivo',
    'Leclerc and Norris both get five-place grid penalties', 'Last season Norris served a five-place grid drop', 'Norris qualified third on the grid']) assert.deepEqual(leggi(t), [], t);
});

test('una notizia vale solo con due editori diversi; la FIA basta da sola', () => {
  const n = (editore, url, posti = 5) => ({ pilotaSlug: 'leclerc', posti, fondo: false, editore, testata: editore, url });
  assert.equal(web.componi([n('motorsport-network', 'https://a.it/1'), n('motorsport-network', 'https://a.it/2')])[0].stato, 'da_confermare');
  assert.equal(web.componi([n('motorsport-network', 'https://a.it/1'), n('bbc', 'https://b.it/2')])[0].stato, 'confermata');
  assert.equal(web.componi([n('motorsport-network', 'https://a.it/1', 5), n('bbc', 'https://b.it/2', 10)])[0].stato, 'da_confermare');
  const [u] = web.componi([n('bbc', 'https://b.it/2', 10), n('sky', 'https://c.it/2', 10)], [{ pilotaSlug: 'leclerc', posti: 5, fondo: false, fonti: [] }]);
  assert.equal(u.stato, 'ufficiale'); assert.equal(u.posti, 5);
});

test('i feed: finestra di date, testo ripulito, feed guasto isolato', async () => {
  const voce = (t, d, l) => `<item><title><![CDATA[${t}]]></title><link>${l}</link><description>&lt;p&gt;x &amp;amp; y&lt;/p&gt;</description>${d ? `<pubDate>${d}</pubDate>` : ''}</item>`;
  const xml = `<rss>${voce('Leclerc handed five-place grid penalty', 'Fri, 12 Mar 2027 10:00:00 GMT', 'https://e.it/ok')}${voce('Norris handed five-place grid penalty', 'Fri, 01 Jan 2027 10:00:00 GMT', 'https://e.it/vecchia')}${voce('Norris handed five-place grid penalty', '', 'https://e.it/senza-data')}${voce('Norris handed five-place grid penalty', 'Fri, 12 Mar 2027 10:00:00 GMT', 'javascript:alert(1)')}</rss>`;
  const r = await web.cercaNotizie(piloti, { da: Date.parse('2027-03-10'), a: Date.parse('2027-03-13'), feed: [['uno', 'Uno', 'https://uno.it'], ['due', 'Due', 'https://due.it']], fetchImpl: async (u) => (u.includes('due') ? new Response('', { status: 500 }) : new Response(xml)) });
  assert.deepEqual(r.notizie.map((x) => x.url), ['https://e.it/ok']); assert.equal(r.feedLetti, 1); assert.deepEqual(r.errori, [{ testata: 'Due', errore: 'HTTP 500' }]);
});

test('documenti FIA: trova la stagione, attribuisce per nome e riporta le sanzioni alla gara dopo', async () => {
  const base = '/documents/championships/fia-formula-one-world-championship-14/season/', riga = (n, url) => `<li class="document-row"><a href="/${url}.pdf"><div class="title">Doc ${n} - Decision - Car ${n} - x</div></a></li>`;
  const pagina = `<div class="event-title active">Saudi Arabian Grand Prix</div>${riga(16, 'uno')}${riga(1, 'due')}<div class="event-title">Bahrain Grand Prix</div>${riga(27, 'tre')}${riga(3, 'quattro')}`.split('<div class="event-title">');
  const testo = (n, nome, sessione, decisione) => `No / Driver ${n} - ${nome} Competitor X Time 12:31 Session ${sessione} Fact y Infringement z Decision ${decisione} Reason x`, dopo = (k) => `Drop of ${k} grid positions for the next Race in which the driver participates.`;
  const doc = { uno: testo(16, 'Charles Leclerc', 'Free Practice 1', dopo(5)), due: testo(1, 'Lando Norris', 'Race', dopo(3)), tre: testo(27, 'Nico Hulkenberg', 'Race', dopo(10)), quattro: testo(3, 'Max Verstappen', 'Qualifying', dopo(5)) }; let pdf = 0;
  const opzioni = { pausa: 0, anno: 2027, evento: 'Saudi Arabian Grand Prix', eventoPrima: 'Bahrain Grand Prix', piloti, estraiPagine: async (b) => [{ elementi: [{ testo: doc[b.toString()] }] }],
    scarica: async (u) => { if (u.endsWith('.pdf')) { pdf++; return Buffer.from(u.split('/').at(-1).slice(0, -4)); } return Buffer.from(u.includes('/event/Saudi') ? pagina[0] : u.includes('/event/Bahrain') ? `<div class="event-title active">${pagina[1]}` : `<option value="${base}season-2027-2099">`); } };
  const r = await cercaFia(opzioni); assert.deepEqual(r.penalita.map((p) => [p.pilotaSlug, p.posti]), [['leclerc', 5], ['hulkenberg', 10]]); assert.equal(pdf, 4);
  await cercaFia({ ...opzioni, esaminati: r.esaminati }); assert.equal(pdf, 4, 'un documento già letto non si riscarica');
  let n = 0; const ferma = await cercaFia({ ...opzioni, scarica: async (u) => { if (u.endsWith('.pdf') && ++n > 1) throw new Error('HTTP 429'); return opzioni.scarica(u); } });
  assert.equal(ferma.stato, 'parziale'); assert.equal(n, 2, 'al primo rifiuto smette'); assert.deepEqual(ferma.penalita.map((p) => p.pilotaSlug), ['leclerc']);
  assert.deepEqual((await cercaFia({ ...opzioni, esaminati: ferma.esaminati })).penalita.map((p) => p.pilotaSlug), ['leclerc', 'hulkenberg'], 'riprende dai mancanti');
  doc.uno = testo(16, 'Charles Leclerc', 'Sprint Qualifying', 'Drop of 3 grid positions for the next Sprint/Race in which the driver participates.');
  assert.deepEqual((await cercaFia({ ...opzioni, sprint: true })).penalita.map((p) => p.pilotaSlug), ['hulkenberg'], 'la sanzione per la sprint non tocca la gara');
  assert.equal((await cercaFia({ ...opzioni, anno: 2028 })).stato, 'stagione_non_pubblicata');
});

test('calendario: 24 GP, 10 sprint, inverno, cancellazioni e file per il telefono', () => {
  const c = cal.calendario('it', Date.parse('2026-12-27T10:00:00Z')); assert.equal(c.gare.length, 24); assert.equal(c.gare.filter((g) => g.sprint).length, 10); assert.equal(c.piloti.length, 22); assert.equal(c.inverno.attivo, true); assert.equal(c.prossimaSessione.tipo, 'test');
  for (const g of c.gare) { assert.ok(g.sessioni.every((s, i, v) => Date.parse(s.fine) > Date.parse(s.inizio) && (!i || s.inizio >= v[i - 1].inizio))); for (const l of testi.LINGUE) assert.notEqual(testi.nomeGp(g.circuitoId, l), g.circuitoId); }
  const righe = [['Practice 1', '12T11:30'], ['Qualifying', '13T16:00'], ['Race', '14T15:00']].map(([session_name, d]) => ({ meeting_key: 1310, session_name, date_start: `2027-03-${d}:00+00:00`, date_end: `2027-03-${d.slice(0, 3)}18:00:00+00:00`, is_cancelled: session_name === 'Race' }));
  const u = cal.unisciSessioni(righe); assert.equal(u.cambi, 1); assert.equal(u.calendario.gare[0].annullata, true); assert.equal(cal.corrente().gare[0].annullata, false);
  cal.imposta(u.calendario); try { assert.equal(cal.prossimoGp(Date.parse('2027-03-01')).circuitId, 'jeddah'); assert.match(cal.ics('it'), /STATUS:CANCELLED/); } finally { cal.imposta(require('../data/sessioni-2027.json')); }
  const f = cal.ics('fr'); assert.ok(f.endsWith('END:VCALENDAR\r\n')); assert.ok(f.split('\r\n').every((r) => Buffer.byteLength(r) <= 75)); assert.equal(f.match(/BEGIN:VEVENT/g).length, 120); assert.equal(new Set(f.match(/UID:.*/g)).size, 120);
});

test('calendario: i GP seguono l\'ordine in cui si corrono, anche dopo uno spostamento, con la data del circuito', () => {
  const base = require('../data/sessioni-2027.json'), ufficiale = require('../data/calendario-2027.json').gare;
  assert.deepEqual(base.gare.map((g) => [g.round, g.circuitId, cal.dataGara(g)]), ufficiale.map(([round, id, , , fine]) => [round, id, fine]));
  const righe = [['Practice 1', '26T11:30'], ['Qualifying', '27T16:00'], ['Race', '28T15:00']].map(([session_name, d]) => ({ meeting_key: 1310, session_name, date_start: `2027-11-${d}:00+00:00`, date_end: `2027-11-${d.slice(0, 3)}18:00:00+00:00`, is_cancelled: false }));
  const { calendario } = cal.unisciSessioni(righe, base); assert.deepEqual(calendario.gare.slice(-3).map((g) => g.circuitId), ['bahrain', 'lusail', 'yas-marina']);
  cal.imposta(calendario); try { assert.equal(cal.prossimoGp(Date.parse('2027-03-01')).circuitId, 'jeddah'); assert.equal(cal.gpPrima(cal.gpPerRound(1)).circuitId, 'las-vegas'); assert.equal(cal.gpPrima(cal.gpPerRound(2)), null); } finally { cal.imposta(base); }
});

const griglia = (n = 22) => Array.from({ length: n }, (_, i) => ({ pilota: `p${i + 1}`, scuderia: `s${i >> 1}`, posizione: i + 1, punteggio: 1.8 - i * 0.17 }));
test('penalità e pioggia spostano i piloti senza perderne nessuno', () => {
  const v = griglia(), { classifica, costi } = calcoli.applicaPenalita(v, [{ pilota: 'p1', posti: 10 }, { pilota: 'p2', fondo: true }, { pilota: 'p22', posti: 5 }]);
  assert.deepEqual(classifica.map((r) => r.posizione), v.map((r) => r.posizione)); assert.equal(new Set(classifica.map((r) => r.pilota)).size, 22);
  assert.equal(calcoli.applicaPenalita(v, [{ pilota: 'p1', posti: 10 }]).classifica[1].pilota, 'p1', 'dieci posti in griglia costano circa una posizione all\'arrivo');
  assert.equal(costi.p22, 0, 'chi è già ultimo non perde posti'); assert.ok(classifica.find((r) => r.pilota === 'p2').posizione > 3);
  assert.deepEqual(calcoli.applicaPenalita(v, [{ pilota: 'assente', posti: 5 }]).classifica.map((r) => r.pilota), v.map((r) => r.pilota));
  assert.deepEqual(calcoli.simulaScenario(v).map((r) => r.pilota), v.map((r) => r.pilota));
});
test('campionato: ripetibile, percentuali a 100, titolo già deciso rispettato', () => {
  const p = griglia().map((r) => ({ ...r, punti: 0 })), gare = Array.from({ length: 5 }, (_, i) => ({ round: i + 1, sprint: i === 0 })), o = calcoli.simulaCampionato({ piloti: p, gare, simulazioni: 400 });
  assert.deepEqual(o, calcoli.simulaCampionato({ piloti: p, gare, simulazioni: 400 })); assert.ok(Math.abs(o.piloti.reduce((s, r) => s + r.titoloPercentuale, 0) - 100) < 1); assert.ok(Math.abs(o.scuderie.reduce((s, r) => s + r.titoloPercentuale, 0) - 100) < 1);
  const deciso = calcoli.simulaCampionato({ piloti: p.map((r) => ({ ...r, punti: r.pilota === 'p9' ? 500 : 0 })), gare, simulazioni: 100 }); assert.equal(deciso.piloti[0].pilota, 'p9'); assert.equal(deciso.piloti[0].titoloPercentuale, 100);
  assert.equal(calcoli.puntiMassimi([{ sprint: true }, { sprint: false }]), 58); assert.equal(calcoli.puntiMassimi([{ sprint: true }], true), 58);
});
test('testi completi nelle sei lingue, con gli stessi segnaposto e numeri; anche i Gran Premi del passato sono tradotti', () => {
  assert.deepEqual(verificaTestiApp().errori, []);
  assert.deepEqual(testi.LINGUE.map((l) => testi.nomeStorico('france', 'France', l)), ['Gran Premio di Francia', 'French Grand Prix', 'Grand Prix de France', 'Grande Prémio de França', 'Gran Premio de Francia', 'Großer Preis von Frankreich']);
  const prima = testi.FRASI.previsto[1]; testi.FRASI.previsto[1] = '{pilota} is forecast'; try { assert.deepEqual(verificaTestiApp().errori, ['FRASI.previsto/en: segnaposto diversi']); } finally { testi.FRASI.previsto[1] = prima; }
});

// Chi c'è davvero in pista: 22 righe come quelle di OpenF1.
const SQUADRE = { red_bull: 'Red Bull Racing', rb: 'Racing Bulls', mclaren: 'McLaren', ferrari: 'Ferrari', mercedes: 'Mercedes', aston_martin: 'Aston Martin', alpine: 'Alpine', williams: 'Williams', haas: 'Haas F1 Team', audi: 'Audi', cadillac: 'Cadillac' };
test('sostituzioni: riconosce titolari, riserve ed esordienti e non si fida di elenchi incompleti', () => {
  const anagrafe = new Map(iscritti.STAGIONE.map((x, i) => [x.id, { id: x.id, slug: x.slug, nome: x.id.replace(/-/g, ' '), cognome: x.id.split('-').slice(1).join(' ') || x.id, numero: String(i + 1) }])); anagrafe.set('arthur-leclerc', { id: 'arthur-leclerc', slug: null, nome: 'Arthur Leclerc', cognome: 'Leclerc', numero: null });
  const riga = (nome, cognome, numero, squadra) => ({ first_name: nome, last_name: cognome, full_name: `${nome} ${cognome.toUpperCase()}`, name_acronym: cognome.slice(0, 3).toUpperCase(), driver_number: numero, team_name: SQUADRE[squadra] });
  const tutti = () => iscritti.STAGIONE.map((x, i) => { const [nome, ...cognome] = x.id.split('-'); return riga(nome, cognome.join(' '), i + 1, x.scuderia); }), senza = (id) => tutti().filter((_, i) => iscritti.STAGIONE[i].id !== id);
  assert.deepEqual(sostituzioni.confronta(tutti(), anagrafe), { iscritti: null });
  const fratello = sostituzioni.confronta([...senza('lewis-hamilton'), riga('Arthur', 'Leclerc', 39, 'ferrari')], anagrafe).iscritti; assert.equal(fratello.length, 22); assert.deepEqual(fratello.filter((x) => x.scuderia === 'ferrari').map((x) => x.id).sort(), ['arthur-leclerc', 'charles-leclerc'], 'stesso cognome, persone diverse');
  const nuovo = sostituzioni.confronta([...senza('lewis-hamilton'), riga('Mario', 'Róssi', 99, 'ferrari')], anagrafe).iscritti.find((x) => x.scuderia === 'ferrari' && x.slug !== 'leclerc'); assert.deepEqual(nuovo, { id: 'mario-rossi', slug: 'mario-rossi', nome: 'Mario Róssi', codice: 'RÓS', numero: 99, scuderia: 'ferrari' });
  assert.deepEqual(sostituzioni.confronta(senza('lewis-hamilton'), anagrafe), { iscritti: null }, 'chi manca senza sostituto resta iscritto');
  assert.equal(sostituzioni.confronta(tutti().slice(0, 12), anagrafe), null); assert.equal(sostituzioni.confronta([...tutti(), riga('Mario', 'Rossi', 99, 'ferrari')], anagrafe), null, 'tre piloti nella stessa scuderia: elenco sbagliato');
  iscritti.imposta(fratello); try { assert.deepEqual(iscritti.sostituzioni(), [{ entra: 'arthur-leclerc', esce: 'lewis-hamilton', scuderia: 'ferrari' }]); assert.ok(iscritti.noto('hamilton') && iscritti.noto('arthur-leclerc')); assert.equal(iscritti.idDi('arthur-leclerc'), 'arthur-leclerc'); assert.ok(cal.calendario('it').piloti.some((p) => p.pilotaSlug === 'arthur-leclerc'));
    const s = { iscritti: fratello, iscrittiPrima: null, classifica: [{ pilota: 'arthur-leclerc', posizione: 1 }] }; assert.equal(classificaTitolari(s)[0].pilota, 'lewis-hamilton', 'per una gara sola il campionato conta il titolare'); assert.equal(classificaTitolari({ ...s, iscrittiPrima: fratello })[0].pilota, 'arthur-leclerc', 'sostituzione ripetuta: vale per la stagione'); } finally { iscritti.imposta(null); }
});

test('risultati: una gara vale solo se coincide con l’ultima classifica finale FIA', async () => {
  const cella = (x, y, testo) => ({ x, y, testo }), risultati = Array.from({ length: 12 }, (_, i) => ({ driverNumber: String(i + 1), points: Math.max(0, 25 - 3 * i), positionNumber: i < 11 ? i + 1 : null, positionText: i < 11 ? String(i + 1) : 'DNF', reasonRetired: i < 11 ? null : 'Engine' }));
  const pagine = (v) => [{ elementi: [cella(60, 700, 'NO'), cella(100, 700, 'DRIVER'), cella(500, 700, 'PTS'), ...v.flatMap((r, i) => [...(r.positionNumber ? [cella(30, 680 - 10 * i, String(r.positionNumber))] : []), cella(60, 680 - 10 * i, r.driverNumber), cella(100, 680 - 10 * i, 'Nome'), cella(500, 680 - 10 * i, String(r.points))])] }];
  const doc = (n, titolo, ora) => `<li class="document-row"><a href="/${n}.pdf"><div class="title"> ${titolo} </div><span class="date-display-single">14.03.27 ${ora}</span></a></li>`, html = (docs) => `<div class="event-title active">Bahrain Grand Prix</div>${docs}`;
  const prova = (docs, tabelle) => verificaGare({ anno: 2027, gare: [{ round: 1, evento: 'Bahrain Grand Prix', risultati }], estraiPagine: async (b) => pagine(tabelle[b.toString()]), scarica: async (u) => Buffer.from(u.endsWith('.pdf') ? u.split('/').at(-1).slice(0, -4) : u.includes('/event/') ? html(docs) : '/documents/championships/fia-formula-one-world-championship-14/season/season-2027-2099') });
  const sbagliata = risultati.map((r) => ({ ...r, points: r.driverNumber === '3' ? 0 : r.points })), finale = doc('finale', 'Doc 60 - Final Race Classification', '19:00'), revisione = doc('revisione', 'Doc 61 - Revised Final Race Classification', '20:00');
  assert.deepEqual(await prova(finale, { finale: risultati }), { verificate: [1], problemi: [] }); assert.deepEqual((await prova(finale + revisione, { finale: sbagliata, revisione: risultati })).verificate, [1], 'conta la revisione');
  assert.match((await prova(finale, { finale: sbagliata })).problemi[0], /round 1: .*vettura 3/); assert.match((await prova(doc('p', 'Doc 50 - Provisional Race Classification', '18:00'), {})).problemi[0], /non ancora disponibile/);
});

test('il calendario riletto dal database, con i campi in altro ordine, non risulta cambiato', () => {
  const base = require('../data/sessioni-2027.json'), nomi = Object.fromEntries(Object.entries(cal.TIPI).map(([k, v]) => [v, k])), girato = { ...base, gare: base.gare.map((g) => ({ ...g, sessioni: g.sessioni.map(({ tipo, inizio, fine }) => ({ fine, tipo, inizio })) })) };
  const righe = base.gare.flatMap((g) => g.sessioni.map((s) => ({ meeting_key: g.meetingKey, session_name: nomi[s.tipo], date_start: s.inizio, date_end: s.fine, is_cancelled: g.annullata })));
  assert.equal(cal.unisciSessioni(righe, girato).cambi, 0);
  righe[0].date_start = new Date(Date.parse(righe[0].date_start) - 1800000).toISOString(); assert.equal(cal.unisciSessioni(righe, girato).cambi, 1);
});
