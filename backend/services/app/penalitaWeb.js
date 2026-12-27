// Ricerca automatica delle penalità in griglia: documenti FIA e notizie. Si conservano solo il fatto e il link.
const cal = require('./calendario');
const ORE_DOPO_QUALIFICA = Object.freeze([1, 6, 12, 20]);
const ORE_PRIMA_FP1 = Object.freeze([72, 55, 40, 24, 12, 6, 1]);
// Testate dello stesso editore valgono come una sola fonte. Servono feed con la data: senza, non si sa a quale GP si riferisce la notizia.
const FEED = Object.freeze([
  ['motorsport-network', 'Motorsport.com', 'https://www.motorsport.com/rss/f1/news/'], ['motorsport-network', 'Autosport', 'https://www.autosport.com/rss/f1/news/'],
  ['motorsport-network', 'Motorsport.com Italia', 'https://it.motorsport.com/rss/f1/news/'], ['racefans', 'RaceFans', 'https://www.racefans.net/feed/'],
  ['the-race', 'The Race', 'https://www.the-race.com/rss/'], ['planetf1', 'PlanetF1', 'https://www.planetf1.com/feed'],
  ['bbc', 'BBC Sport', 'https://feeds.bbci.co.uk/sport/formula1/rss.xml'], ['crash', 'Crash.net', 'https://www.crash.net/rss/f1'], ['racingnews365', 'RacingNews365', 'https://racingnews365.com/feed/news.xml'],
  ['formulapassion', 'FormulaPassion', 'https://www.formulapassion.it/feed'], ['sky', 'Sky Sports', 'https://www.skysports.com/rss/12433'],
]);

// Orari richiesti: prima della prima prova libera e dopo la fine della qualifica.
function scadenze({ fp1, fineQualifica }) {
  return [...ORE_PRIMA_FP1.map((h) => ({ chiave: `fp1-${h}h`, quando: fp1 - h * cal.ORA })), ...ORE_DOPO_QUALIFICA.map((h) => ({ chiave: `qualifica+${h}h`, quando: fineQualifica + h * cal.ORA }))]
    .filter((s) => Number.isFinite(s.quando)).sort((a, b) => a.quando - b.quando);
}
const scadenzeGp = (gp) => scadenze({ fp1: cal.inizio(gp, 'fp1'), fineQualifica: cal.fine(gp, 'qualifica') });
const daFare = (elenco, fatte, adesso) => elenco.filter((s) => s.quando <= adesso && !fatte[s.chiave]);

const pulisci = (s) => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]*>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => { const c = Number(n); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; }).replace(/&#x([0-9a-f]+);/gi, (_, n) => { const c = parseInt(n, 16); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const campo = (blocco, nome) => pulisci(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`, 'i').exec(blocco)?.[1]);
function leggiFeed(xml) {
  return [...String(xml).matchAll(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi)].slice(0, 200).map(([b]) => ({
    titolo: campo(b, 'title'), sommario: (campo(b, 'description') || campo(b, 'summary')).slice(0, 600),
    link: campo(b, 'link') || /<link[^>]*href="([^"]+)"/i.exec(b)?.[1] || '', data: Date.parse(campo(b, 'pubDate') || campo(b, 'published') || campo(b, 'updated')) }))
    .filter((x) => x.titolo && /^https:\/\//.test(x.link));
}

const semplice = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'");
const regexCognome = (cognome) => new RegExp(`\\b${semplice(cognome).replace(/[^a-z0-9 ]/g, '.')}\\b`);
const PAROLE = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, quindici: 15, venti: 20 };
const N = `(\\d{1,2}|${Object.keys(PAROLE).join('|')})`;
const POSTI = [new RegExp(`\\b${N}[- ](?:place|position|spot)s?[- ](?:grid[- ])?(?:penalty|penalties|drop)`), new RegExp(`\\b${N}[- ](?:place|position|spot)s?\\b[^.]{0,25}\\bgrid\\b`),
  new RegExp(`\\b${N} (?:posizioni|posti|posizione)\\b[^.]{0,30}\\b(?:griglia|penalita|arretra)`), new RegExp(`(?:arretr\\w+|penali\\w+)[^.]{0,25}\\b${N} (?:posizioni|posti|posizione)\\b`)];
// Serve la partenza o la sanzione: "in fondo alla griglia" da solo può descrivere una stagione difficile.
const FONDO = /\b(?:(?:start(?:s|ed|ing)?|sent|relegated|demoted|drops?|dropped|moved)(?: \w+){0,4} (?:from |to |at )?(?:the )?(?:back|rear) of the (?:\w+ ){0,3}grid|(?:back|rear) of the grid (?:start|penalty)|pit ?-?lane start|start(?:s|ed|ing)?(?: \w+){0,3} from (?:the )?pit ?-?lane|(?:partira|parte|partenza|scatta|scattera|via|retrocesso|penalizzato)(?: \w+){0,4} (?:(?:fondo|ultima fila) (?:alla|della|in|dello) (?:griglia|schieramento)|dalla (?:pit ?-?lane|corsia box)))/;
// La frase deve dire che la sanzione c'è già o che il pilota parte di conseguenza.
const CERTO = /\b(?:handed|hands|given|gets?|got|receiv(?:es?|ed)|hit|hits|incur(?:s|red)|picks? up|serv(?:es?|ed|ing)|tak(?:es?|ing)|took|drops|dropped|demot(?:ed|ion)|relegated|sent|moved|penali[sz]ed|sanctioned|confirm(?:s|ed)|has|starts?|started|starting|will|(?:penalty|penalties|drop) for|penalizzat\w+|penalita (?:di|per|a)|arretra\w*|arretrament\w+|retrocess\w+|sanzionat\w+|inflitt\w+|riceve|ricevuto|sconta|scontera|perde|perdera|prende|partira|parte|partenza|scatta|scattera|via|confermat\w+)\b/;
// Ipotesi, attese, indagini, smentite, richiami a gare passate: non sono penalità in vigore.
const INCERTO = /\b(?:should|ought|expect\w*|fac(?:e|es|ed|ing)|set (?:to|for)|likely|unlikely|loom\w*|threat\w*|investigat\w*|summon\w*|in line for|on course|poised|suspended|pending|await\w*|wait\w*|consider\w*|reportedly|rumou?r\w*|suggest\w*|speculat\w*|whether|unless|want\w*|call(?:s|ed|ing)? for|deserv\w*|demand\w*|almost|nearly|close to|look(?:s|ing)?|seems?|dovr\w+|\w+rebber?o?|verso|probabil\w*|indagat\w*|indagine|investigazion\w*|convocat\w*|attes[aoie]|in arrivo|sembra\w*|pare|ipotesi|minacci\w*|sospes[aoie]|tem(?:e|ono|uta)|timor\w*|forse|in bilico|vicin[oa] a|chied\w+|could|may|might|would|risk\w*|if|possible|potential\w*|fear\w*|avoid\w*|escape\w*|cleared|no (?:grid )?(?:penalty|drop)|without|not (?:been )?(?:penali[sz]ed|given)|overturn\w*|rescind\w*|appeal\w*|last (?:year|season)|rischi\w*|potrebbe\w*|possibil\w*|evita\w*|scampa\w*|nessuna penalita|senza penalita|annullat\w*|scorso anno|se )\b/;

function estraiNotizia(testo, piloti) {
  const trovate = [];
  for (const frase of semplice(testo).split(/(?<=[.!?;])\s+|\s[–—|]\s/)) {
    const m = POSTI.map((r) => r.exec(frase)).find(Boolean), fondo = FONDO.exec(frase);
    if ((!m && !fondo) || !CERTO.test(frase) || INCERTO.test(frase) || frase.trimEnd().endsWith('?')) continue;
    const centro = (m || fondo).index;
    const nomi = piloti.flatMap((p) => { const i = frase.search(regexCognome(p.cognome)); return i < 0 ? [] : [{ slug: p.slug, distanza: Math.abs(i - centro) }]; }).sort((a, b) => a.distanza - b.distanza);
    if (nomi.length !== 1) continue; // con più nomi nella frase l'attribuzione non è sicura
    const posti = m ? Number(m[1]) || PAROLE[m[1]] : null;
    if (m && !(posti >= 1 && posti <= 60)) continue;
    trovate.push({ pilotaSlug: nomi[0].slug, posti: fondo && !m ? null : posti, fondo: Boolean(fondo && !m) });
  }
  return trovate;
}

// Con una sola testata la penalità si mostra, ma non cambia la previsione.
const inVigore = (p) => p.stato !== 'da_confermare';
// Una penalità FIA vale da sola; una notizia vale con due editori diversi concordi.
function componi(notizie, fia = []) {
  const per = new Map(), firma = (x) => (x.fondo ? 'fondo' : String(x.posti));
  for (const n of notizie) { const k = `${n.pilotaSlug}|${firma(n)}`; if (!per.has(k)) per.set(k, []); per.get(k).push(n); }
  const migliori = new Map();
  for (const v of per.values()) {
    const editori = new Set(v.map((x) => x.editore)), p = { pilotaSlug: v[0].pilotaSlug, posti: v[0].posti, fondo: v[0].fondo, stato: editori.size >= 2 ? 'confermata' : 'da_confermare', fontiIndipendenti: editori.size,
      fonti: [...new Map(v.map((x) => [x.url, { nome: x.testata, url: x.url }])).values()].slice(0, 5) };
    const altro = migliori.get(p.pilotaSlug);
    if (!altro || p.fontiIndipendenti > altro.fontiIndipendenti) migliori.set(p.pilotaSlug, p);
  }
  for (const f of fia) migliori.set(f.pilotaSlug, { ...f, stato: 'ufficiale', fontiIndipendenti: 1 });
  return [...migliori.values()].sort((a, b) => a.pilotaSlug.localeCompare(b.pilotaSlug));
}

async function scaricaTesto(url, { fetchImpl = fetch, massimo = 5 * 1024 * 1024 } = {}) {
  const r = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; feed-reader)', Accept: 'application/rss+xml,application/atom+xml,text/xml,text/html;q=0.8' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const parti = []; let n = 0;
  for await (const b of r.body) { n += b.length; if (n > massimo) throw new Error('Risposta troppo grande'); parti.push(b); }
  return Buffer.concat(parti).toString('utf8');
}

async function cercaNotizie(piloti, { da, a, fetchImpl = fetch, feed = FEED } = {}) {
  const esiti = await Promise.allSettled(feed.map(([, , url]) => scaricaTesto(url, { fetchImpl }))), notizie = [], errori = [];
  esiti.forEach((e, i) => {
    const [editore, testata, url] = feed[i];
    if (e.status === 'rejected') return errori.push({ testata, errore: e.reason?.message || 'non raggiungibile' });
    for (const x of leggiFeed(e.value)) {
      const quando = Number.isFinite(x.data) ? x.data : null; // senza data non si sa a quale GP si riferisce
      if (quando === null || quando < da || quando > a) continue;
      for (const p of estraiNotizia(`${x.titolo}. ${x.sommario}`, piloti)) notizie.push({ ...p, editore, testata, url: x.link, pubblicataIl: new Date(quando).toISOString() });
    }
  });
  return { notizie, errori, feedLetti: feed.length - errori.length };
}

module.exports = { FEED, scadenze, scadenzeGp, daFare, semplice, regexCognome, estraiNotizia, inVigore, componi, cercaNotizie };
