// Penalità in griglia dai documenti FIA della stagione in corso. L'indirizzo della stagione si trova da solo.
const { estraiDecisioniEvento, estraiPenalitaGriglia } = require('../penalitaFia');
const { regexCognome } = require('./penalitaWeb'), { MB, semplice, scaricaPredefinito, apriStagione } = require('./paginaFia');

function pilotaDocumento(testo, piloti) {
  const m = /\bNo\s*\/\s*Driver\s+\d{1,2}\s*-\s*(.{3,60})/i.exec(testo); if (!m) return null;
  const nome = semplice(m[1]), trovati = piloti.filter((p) => regexCognome(p.cognome).test(nome));
  return trovati.length === 1 ? trovati[0].slug : null;
}

// Che cosa dice un documento. "La prossima gara a cui partecipa" vuol dire la gara dello stesso weekend, a meno che
// il fatto sia successo in gara: solo allora passa al Gran Premio dopo. Conta la voce Session.
function interpreta(testo, url, piloti) {
  const sessione = (/\bSession\s+(.{3,40}?)\s+Fact\b/i.exec(testo)?.[1] || '').trim(), dopo = /^(?:post[- ]?)?race\b/i.test(sessione);
  // Nei weekend sprint "next Sprint/Race" colpisce la prima delle due che si corre: fino alla sprint non tocca la griglia della gara.
  const soloSprint = /\bnext Sprint\s*\/\s*Race\b/i.test(testo) && (dopo || /^(?:Free Practice|Practice|Sprint)/i.test(sessione));
  const p = estraiPenalitaGriglia(testo, url), pilotaSlug = p && pilotaDocumento(testo, piloti);
  return { dopo, soloSprint, esito: pilotaSlug ? { pilotaSlug, posti: p.partenzaPitLane ? null : p.posizioni, fondo: p.partenzaPitLane } : null };
}
// Più sanzioni allo stesso pilota si sommano; il fondo griglia prevale.
function somma(penalita) {
  return [...Map.groupBy(penalita, (p) => p.pilotaSlug)].map(([pilotaSlug, v]) => {
    const fondo = v.some((p) => p.fondo);
    return { pilotaSlug, posti: fondo ? null : v.reduce((s, p) => s + p.posti, 0), fondo, fonti: v.flatMap((p) => p.fonti) };
  });
}

async function cercaFia({ anno, evento, eventoPrima = null, sprint = false, piloti, esaminati = {}, scarica = scaricaPredefinito, estraiPagine, pausa = 1000 }) {
  estraiPagine ||= require('../aggiornamentiFia').estraiPaginePdf;
  const leggiEvento = await apriStagione(anno, scarica);
  if (!leggiEvento) return { stato: 'stagione_non_pubblicata', penalita: null, esaminati };
  const letti = {}, penalita = []; let interrotta = false;
  // Un documento al secondo: il sito rifiuta le raffiche. Al primo rifiuto si smette e si riprende dai mancanti.
  const leggi = async (url) => {
    if (esaminati[url]) return esaminati[url];
    if (interrotta) return null;
    try {
      if (pausa) await new Promise((r) => setTimeout(r, pausa));
      const pagine = await estraiPagine(await scarica(url, 25 * MB));
      return interpreta(pagine.flatMap((p) => p.elementi.map((e) => e.testo)).join(' ').replace(/\s+/g, ' '), url, piloti);
    } catch { interrotta = true; return null; }
  };
  for (const [nome, precedente] of [[evento, false], [eventoPrima, true]]) {
    if (!nome) continue;
    const { html, titolo } = await leggiEvento(nome);
    for (const { url } of (titolo && estraiDecisioniEvento(html, titolo)) || []) {
      const v = await leggi(url); if (!v) continue;
      letti[url] = v;
      if (v.esito && v.dopo === precedente && !(sprint && v.soloSprint)) penalita.push({ ...v.esito, fonti: [{ nome: 'FIA', url }] });
    }
  }
  return { stato: interrotta ? 'parziale' : 'ok', penalita: somma(penalita), esaminati: letti };
}
module.exports = { cercaFia };
