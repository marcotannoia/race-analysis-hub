// Pagine dei documenti FIA della stagione in corso: gli indirizzi si trovano da soli, stagione per stagione.
const { semplice: senzaAccenti } = require('./penalitaWeb');
const PAGINA = 'https://www.fia.com/documents/championships/fia-formula-one-world-championship-14', MB = 1024 * 1024;
const semplice = (s) => senzaAccenti(s).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const scaricaPredefinito = (...a) => require('../fontiPostGp').scarica(...a);

function indirizzoStagione(html, anno) { const m = new RegExp(`/documents/championships/fia-formula-one-world-championship-14/season/season-${anno}-\\d+`).exec(html); return m ? `https://www.fia.com${m[0]}` : null; }
const titoloEvento = (html, nome) => [...String(html).matchAll(/<div class="event-title[^"]*">([^<]+)<\/div>/gi)].map((m) => m[1].trim()).find((x) => semplice(x) === semplice(nome)) || null;

// Restituisce null se la FIA non ha ancora aperto la stagione; altrimenti una funzione che legge la pagina di un Gran Premio.
// Ogni Gran Premio ha la sua pagina: quella della stagione mostra solo i documenti dell'ultimo.
async function apriStagione(anno, scarica = scaricaPredefinito) {
  const pagina = async (url) => (await scarica(url, 5 * MB)).toString('utf8'), stagione = indirizzoStagione(await pagina(PAGINA), anno);
  if (!stagione) return null;
  return async (evento) => { const url = `${stagione}/event/${encodeURIComponent(evento)}`, html = await pagina(url); return { url, html, titolo: titoloEvento(html, evento) }; };
}
module.exports = { MB, semplice, scaricaPredefinito, apriStagione };
