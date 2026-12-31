// Segue da sola la stagione in corso: legge le pagine aperte, accetta una gara solo quando due letture concordano e rifà la previsione.
// Pochi accessi alle fonti: una lettura al giorno, ogni mezz'ora solo da sabato pomeriggio a lunedì.
const path = require('node:path'), { execFile } = require('node:child_process'), D = require('./dati'), F = require('./fonte'), cal = require('./calendario');
const MINUTO = 60000, ORA = 60 * MINUTO, INTERVALLO = 10 * MINUTO, LOCK = 270128, LOCK_F1 = 270127, db = () => require('../../config/database');
function prevediInProcesso(ingresso) {
  return new Promise((ok, no) => { const p = execFile(process.execPath, ['--max-old-space-size=64', '--max-semi-space-size=2', path.join(__dirname, '../../scripts/prevediMotogp.js')], { timeout: 180000, maxBuffer: 1024 * 1024 }, (e, out, err) => { if (e) return no(new Error(String(err || e.message).trim().split('\n').at(-1).slice(0, 200))); try { ok(JSON.parse(out)); } catch { no(new Error('risposta illeggibile')); } }); p.stdin.on('error', () => {}); p.stdin.end(JSON.stringify(ingresso)); });
}
// Ogni quanto rileggere: spesso quando si corre, una volta al giorno altrimenti.
function pausa(viva, adesso) {
  const vicina = viva.calendario.some((g) => { const d = Date.parse(g.data); return !g.annullata && adesso >= d - 12 * ORA && adesso <= d + 48 * ORA; }), manca = viva.calendario.some((g) => !g.annullata && Date.parse(g.data) < adesso && adesso - Date.parse(g.data) < 10 * 24 * ORA && !viva.gare.some((x) => x.round === g.round));
  return vicina ? 30 * MINUTO : manca ? 3 * ORA : 24 * ORA;
}
// Pagine utili: la stagione, le gare senza risultati e, per dieci giorni, quelle appena entrate (correzioni e penalità).
function daLeggere(viva, adesso) { const recenti = viva.calendario.filter((g) => { const d = Date.parse(g.data); return g.pagina && adesso >= d - 36 * ORA && ((!g.annullata && !viva.gare.some((x) => x.round === g.round)) || adesso - d < 10 * 24 * ORA); }).slice(-12); return [F.titoloStagione(viva.anno), ...recenti.map((g) => g.pagina)]; }
// Il database restituisce i campi in un altro ordine: si confrontano con le chiavi ordinate.
const ordinate = (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
const firma = (v) => JSON.stringify([v.calendario, v.iscritti, v.gare, v.piloti, v.costruttori, v.squadre], ordinate), ingressi = (v, gp, s) => JSON.stringify([gp?.round, gp?.circuito, v.gare.map((g) => [g.round, g.gara.length, g.fonti]), v.iscritti.map((x) => [x.p, x.casa]), s?.qualifica?.map((r) => [r.p, r.pos]) ?? null, s?.sprint?.map((r) => [r.p, r.pos]) ?? null]);

// Un giro completo sopra la stagione salvata; non scrive nulla da solo.
async function giro(viva, { adesso = Date.now(), leggi = F.leggiPagine, prevedi = prevediInProcesso } = {}) {
  const base = D.leggiFile(), oggi = cal.oggiItalia(adesso), pagine = await leggi(daLeggere(viva, adesso)), { stagione, attesa } = F.costruisci({ base, precedente: viva, pagine, oggi: cal.piuGiorni(oggi, 1) });
  // Meno gare, molti meno iscritti o una classifica che perde punti: la pagina è danneggiata, si tiene la versione buona. Una penalità toglie pochi punti e passa.
  const punti = (v) => (v ?? []).reduce((s, x) => s + (x.punti ?? 0), 0), persa = ['piloti', 'costruttori', 'squadre'].some((k) => punti(stagione[k]) < punti(viva[k]) * 0.9);
  if (persa || stagione.gare.length < viva.gare.length || stagione.iscritti.length < 18) throw new Error('lettura incompleta della stagione');
  const nuova = { ...stagione, storico: viva.storico ?? [], previsione: viva.previsione ?? null }, c = D.componi(nuova), gp = cal.prossima(c, adesso), sabato = attesa.find((x) => x.round === gp?.round)?.sabato ?? null, chiave = ingressi(nuova, gp, sabato), a = { controllatoIl: new Date(adesso).toISOString(), attesa: attesa.map(({ sabato: _, ...x }) => x), errore: null };
  const passata = viva.previsione; if (passata && gp?.round !== passata.round && passata.giovedi && nuova.gare.some((g) => g.round === passata.round)) nuova.storico = [...nuova.storico.filter((x) => x.round !== passata.round), { round: passata.round, giovedi: passata.giovedi }];
  if (gp && passata?.chiave !== hash(chiave)) {
    try { const o = await prevedi({ gare: nuova.gare, prossima: { anno: nuova.anno, round: gp.round, circuito: gp.circuito, iscritti: nuova.iscritti.map(({ p, casa }) => ({ p, casa })), ...(sabato ?? {}) } }), stesso = passata?.round === gp.round; nuova.previsione = { ...o, chiave: hash(chiave), calcolataIl: new Date(adesso).toISOString(), giovedi: o.fase === 'giovedi' ? o.classifica.map((r) => r.p) : stesso ? passata.giovedi : null }; }
    catch (e) { a.errore = `previsione: ${e.message}`; }
  }
  return { viva: { ...nuova, aggiornamento: a }, cambiata: firma(nuova) !== firma(viva) || nuova.previsione?.chiave !== passata?.chiave };
}
const hash = (s) => require('node:crypto').createHash('sha256').update(s).digest('base64url').slice(0, 22);

async function esegui({ client, adesso = Date.now(), prevedi = prevediInProcesso, ...dip }) {
  // Il server ha poca memoria: il calcolo aspetta quello della Formula 1 e non gira mai insieme.
  const uno = async (i) => { await client.query('select pg_advisory_lock($1)', [LOCK_F1]); try { return await prevedi(i); } finally { await client.query('select pg_advisory_unlock($1)', [LOCK_F1]); } };
  const { anno } = D.leggiFile().futuro; if (!(await client.query('select pg_try_advisory_lock($1) ok', [LOCK])).rows[0].ok) return { saltato: true };
  try {
    const { rows: [r] } = await client.query('select data,update_state stato from motogp.live_season where season=$1', [anno]), viva = r?.data ?? D.stagioneIniziale(), stato = r?.stato ?? {};
    if (stato.provatoIl && adesso - Date.parse(stato.provatoIl) < (stato.errore ? Math.max(ORA, pausa(viva, adesso)) : pausa(viva, adesso))) return { saltato: true };
    const segna = (errore) => JSON.stringify({ provatoIl: new Date(adesso).toISOString(), errore });
    try {
      const { viva: nuova, cambiata } = await giro(viva, { adesso, ...dip, prevedi: uno }), { aggiornataIl, ...salvata } = nuova;
      await client.query('insert into motogp.live_season(season,data,update_state,updated_at) values($1,$2::jsonb,$3::jsonb,to_timestamp($4)) on conflict(season) do update set data=excluded.data,update_state=excluded.update_state,updated_at=excluded.updated_at', [anno, JSON.stringify(salvata), segna(nuova.aggiornamento.errore), adesso / 1000]); return { cambiata: cambiata || !r };
    } catch (e) {
      await client.query('insert into motogp.live_season(season,data,update_state) values($1,$2::jsonb,$3::jsonb) on conflict(season) do update set update_state=excluded.update_state', [anno, JSON.stringify({ ...viva, aggiornataIl: undefined }), segna(e.message.slice(0, 200))]); throw e;
    }
  } finally { await client.query('select pg_advisory_unlock($1)', [LOCK]).catch(() => {}); }
}
function avviaAutomazioneMotogp({ alCambio = () => {}, intervallo = INTERVALLO } = {}) {
  let inCorso = false, assente = false;
  const passo = async () => {
    if (inCorso || assente || !db().usaPostgres() || !db().databaseConnesso()) return; inCorso = true; let client;
    try { client = await db().getPool().connect(); if ((await esegui({ client })).cambiata) { D.svuota(); alCambio(); } }
    catch (e) { if (['42P01', '3F000'].includes(e.code)) { assente = true; console.warn('MotoGP: tabella della stagione non ancora creata, risponde l’archivio.'); } else console.error('Aggiornamento MotoGP:', e.message); }
    finally { client?.release(); inCorso = false; }
  };
  const primo = setTimeout(passo, 90000), timer = setInterval(passo, intervallo); primo.unref(); timer.unref(); return () => { clearTimeout(primo); clearInterval(timer); };
}
module.exports = { giro, esegui, pausa, daLeggere, prevediInProcesso, avviaAutomazioneMotogp };
