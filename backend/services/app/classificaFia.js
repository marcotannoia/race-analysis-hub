// Confronta i risultati F1DB di una gara con la classifica finale FIA, prima di pubblicarli.
const { apriStagione, scaricaPredefinito } = require('./paginaFia');
const { estraiDocumentiFia, estraiPaginePdf } = require('../aggiornamentiFia');

async function verificaGare({ anno, gare, scarica = scaricaPredefinito, estraiPagine = estraiPaginePdf }) {
  const { documentoFinale, estraiClassifica, confrontaClassifica } = require('../fontiPostGp'), verificate = [], problemi = [];
  const evento = await apriStagione(anno, scarica); if (!evento) throw new Error('stagione FIA non ancora pubblicata');
  for (const g of gare) {
    try {
      const { url, html, titolo } = await evento(g.evento); if (!titolo) throw new Error('evento FIA non trovato');
      const doc = documentoFinale(estraiDocumentiFia(html, url)); if (!doc) throw new Error('classifica finale FIA non ancora disponibile');
      confrontaClassifica(estraiClassifica(await estraiPagine(await scarica(doc.url))), g.risultati); verificate.push(g.round);
    } catch (e) { problemi.push(`round ${g.round}: ${e.message}`); }
  }
  return { verificate, problemi };
}
module.exports = { verificaGare };
