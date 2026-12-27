// Dispositivi iscritti e invio delle notifiche Apple. Senza chiave APNs l'invio resta spento e gli eventi si leggono da /eventi.
const http2 = require('node:http2'), { createPrivateKey, sign } = require('node:crypto');
const dati = require('./dati');
const { ErroreApp } = require('./errore');
const { LINGUE, frase } = require('../../i18n/app');
const { slugNoti, noto } = require('./iscritti');
const ARGOMENTI = Object.freeze(['qualifica', 'penalita', 'previsione', 'risultati', 'sondaggio', 'calendario']);
const ARGOMENTO = { qualifica_disponibile: 'qualifica', penalita: 'penalita', previsione_cambiata: 'previsione', risultati_disponibili: 'risultati', sondaggio_aperto: 'sondaggio', wrapped_pronto: 'sondaggio', calendario_cambiato: 'calendario' };
const TOKEN = /^[0-9a-f]{64,200}$/;

function convalida(c) {
  const errore = () => new ErroreApp(400, 'DISPOSITIVO_NON_VALIDO'); if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).some((k) => !['token', 'lingua', 'preferiti', 'argomenti', 'ambiente'].includes(k)) || typeof c.token !== 'string') throw errore();
  const token = c.token.toLowerCase(), lingua = c.lingua ?? 'it', preferiti = c.preferiti ?? [], argomenti = c.argomenti ?? [...ARGOMENTI], ambiente = c.ambiente ?? 'produzione';
  if (!TOKEN.test(token) || !LINGUE.includes(lingua) || !['produzione', 'sviluppo'].includes(ambiente) || !Array.isArray(preferiti) || preferiti.length > slugNoti().length || !preferiti.every((x) => typeof x === 'string' && noto(x)) || !Array.isArray(argomenti) || !argomenti.every((x) => ARGOMENTI.includes(x))) throw errore();
  return { token, lingua, preferiti: [...new Set(preferiti)], argomenti: [...new Set(argomenti)], ambiente };
}
async function registra(corpo) {
  const d = convalida(corpo);
  await dati.righe(`insert into app.device(token,environment,language,favourites,topics) values($1,$2,$3,$4,$5) on conflict(token) do update set environment=excluded.environment,language=excluded.language,favourites=excluded.favourites,topics=excluded.topics,updated_at=now()`, [d.token, d.ambiente, d.lingua, d.preferiti, d.argomenti]);
  return { registrato: true, lingua: d.lingua, preferiti: d.preferiti, argomenti: d.argomenti, invioAttivo: configurato() };
}
async function rimuovi(token) { if (typeof token !== 'string' || !TOKEN.test(token.toLowerCase())) throw new ErroreApp(400, 'DISPOSITIVO_NON_VALIDO'); await dati.righe('delete from app.device where token=$1 returning token', [token.toLowerCase()]); return { rimosso: true }; }

const configurato = (e = process.env) => Boolean(e.APNS_KEY_P8 && e.APNS_KEY_ID && e.APNS_TEAM_ID && e.APNS_TOPIC);
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
function gettone(e = process.env, adesso = Date.now()) { const testo = `${b64({ alg: 'ES256', kid: e.APNS_KEY_ID })}.${b64({ iss: e.APNS_TEAM_ID, iat: Math.floor(adesso / 1000) })}`; return `${testo}.${sign('sha256', Buffer.from(testo), { key: createPrivateKey(e.APNS_KEY_P8.replace(/\\n/g, '\n')), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; }
// Con dei preferiti, le penalità degli altri piloti non disturbano.
const destinatari = (evento, dispositivi) => dispositivi.filter((d) => d.topics.includes(ARGOMENTO[evento.tipo]) && (evento.tipo !== 'penalita' || !d.favourites.length || d.favourites.includes(evento.pilotaSlug)));

// Un solo gettone e una connessione per ambiente, riusati per tutti gli avvisi dello stesso giro.
function apriCanale({ host, env = process.env } = {}) {
  const testate = { authorization: `bearer ${gettone(env)}`, 'apns-topic': env.APNS_TOPIC, 'apns-push-type': 'alert' }, connessioni = new Map();
  const connessione = (ambiente) => {
    let c = connessioni.get(ambiente);
    if (!c || c.closed || c.destroyed) { c = http2.connect(host || (ambiente === 'sviluppo' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com')); c.on('error', () => {}); connessioni.set(ambiente, c); }
    return c;
  };
  // Risponde con lo stato HTTP di Apple, 0 se non raggiungibile.
  const manda = (d, evento) => new Promise((ok) => {
    const r = connessione(d.environment).request({ ':method': 'POST', ':path': `/3/device/${d.token}`, ...testate, 'apns-collapse-id': `evento-${evento.id}` }); let stato = 0;
    r.on('response', (h) => { stato = h[':status']; }); r.on('error', () => {}); r.setTimeout(10000, () => r.close()); r.on('close', () => ok(stato)); r.resume();
    r.end(JSON.stringify({ aps: { alert: { title: frase(evento.tipo, d.language, evento.valori), body: evento.gp?.[d.language] ?? '' }, sound: 'default' }, evento: evento.id, tipo: evento.tipo }));
  });
  return { manda, chiudi: () => { for (const c of connessioni.values()) c.close(); } };
}
async function inviaNuovi(eventi, ultimo, opzioni) {
  const nuovi = eventi.filter((e) => e.id > ultimo); if (!nuovi.length) return ultimo;
  if (!configurato(opzioni?.env)) return nuovi.at(-1).id;
  const dispositivi = await dati.righe('select token,environment,language,favourites,topics from app.device'), scaduti = new Set(), canale = apriCanale(opzioni);
  try {
    for (const e of nuovi) {
      const v = destinatari(e, dispositivi).filter((d) => !scaduti.has(d.token));
      for (let i = 0; i < v.length; i += 50) await Promise.all(v.slice(i, i + 50).map(async (d) => { if (await canale.manda(d, e) === 410) scaduti.add(d.token); }));
    }
  } finally { canale.chiudi(); }
  if (scaduti.size) await dati.righe('delete from app.device where token=any($1) returning token', [[...scaduti]]);
  return nuovi.at(-1).id;
}
module.exports = { ARGOMENTI, ARGOMENTO, registra, rimuovi, configurato, inviaNuovi };
