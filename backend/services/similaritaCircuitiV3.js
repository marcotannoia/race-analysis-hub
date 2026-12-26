// Somiglianza tra circuiti v3: nove gruppi di criteri tecnici, misurati allo stesso modo
// su ogni pista. La pioggia resta fuori: è già valutata a parte dal modello previsionale. Metodo: docs/similarita-circuiti/METODO-V3.md
const VERSIONE = 'similarita-tecnica-v3';
const LIVELLI_CARICO = Object.freeze(['minimo', 'basso', 'medio-basso', 'medio', 'medio-alto', 'alto', 'massimo']);
const TIPOLOGIE = Object.freeze({ permanente: 0, ibrido: 1, cittadino: 2 });

// Pesi scelti dall'utente (somma 110): sono riportati a 100 mantenendo le proporzioni.
// Dentro un gruppo i criteri pesano uguale. "scala" è la differenza che porta la somiglianza a zero.
const GRUPPI = Object.freeze({
  rettilinei: { nome: 'Rettilinei e zone di sorpasso', peso: 20, criteri: [
    ['trattoPienoGasM', 'Tratto più lungo a pieno gas', 'm', 1000],
    ['pienoGasPercentuale', 'Giro a pieno gas', '% distanza', 20],
    ['zoneRettilineo', 'Zone Straight Mode 2026', 'zone', 4]] },
  velocitaMassima: { nome: 'Velocità massima', peso: 8, criteri: [['velocitaMassimaKmh', 'Velocità massima', 'km/h', 26]] },
  curveLenteMedie: { nome: 'Curve lente e medie', peso: 10, criteri: [['curveLenteMedie', 'Numero di curve sotto 210 km/h', 'curve', 6]] },
  curveVeloci: { nome: 'Curve veloci', peso: 10, criteri: [['curveVeloci', 'Numero di curve oltre 210 km/h', 'curve', 8]] },
  carico: { nome: 'Carico aerodinamico', peso: 20, criteri: [['caricoAerodinamico', 'Livello di carico aerodinamico', 'livello', 4]] },
  frenata: { nome: 'Frenata e trazione', peso: 20, criteri: [
    ['energiaFrenata', 'Energia dissipata in frenata', 'kJ/kg/km', 1.8],
    ['frenateForti', 'Frenate oltre 80 km/h', 'numero', 4],
    ['velocitaMinimaKmh', 'Velocità minima', 'km/h', 32]] },
  cambiDirezione: { nome: 'Cambi di direzione', peso: 10, criteri: [['cambiDirezionePerKm', 'Cambi di direzione', '1/km', 1.6]] },
  temperature: { nome: 'Temperature', peso: 10, criteri: [
    ['temperaturaAriaC', 'Temperatura media aria', '°C', 10],
    ['temperaturaAsfaltoC', 'Temperatura media asfalto', '°C', 18]] },
  tipologia: { nome: 'Tipo di pista', peso: 2, criteri: [['tipologia', 'Permanente, ibrido o cittadino', 'categoria', 2]] },
});
const TOTALE_PESI = Object.values(GRUPPI).reduce((s, g) => s + g.peso, 0);
const CRITERI = Object.freeze(Object.entries(GRUPPI).flatMap(([gruppo, g]) => g.criteri.map(([chiave, nome, unita, scala]) =>
  Object.freeze({ chiave, nome, unita, scala, gruppo, pesoPercentuale: 100 * g.peso / TOTALE_PESI / g.criteri.length }))));

const round = (n) => Math.round(n * 10000) / 10000;
const limita = (n) => Math.max(0, Math.min(1, n));

function numero(chiave, valore) {
  if (chiave === 'caricoAerodinamico') { const i = LIVELLI_CARICO.indexOf(valore); return i < 0 ? null : i; }
  if (chiave === 'tipologia') return Object.hasOwn(TIPOLOGIE, valore) ? TIPOLOGIE[valore] : null;
  return Number.isFinite(valore) ? valore : null;
}

function confrontaCircuiti(primo, secondo) {
  const dettagli = CRITERI.map((criterio) => {
    const a = primo?.campi?.[criterio.chiave], b = secondo?.campi?.[criterio.chiave];
    const x = numero(criterio.chiave, a?.valore), y = numero(criterio.chiave, b?.valore);
    const quota = x === null || y === null ? null : limita(1 - Math.abs(x - y) / criterio.scala);
    return { chiave: criterio.chiave, nome: criterio.nome, unita: criterio.unita, scala: criterio.scala,
      gruppo: criterio.gruppo, pesoPercentuale: round(criterio.pesoPercentuale),
      valorePrimo: a?.valore ?? null, valoreSecondo: b?.valore ?? null,
      similaritaPercentuale: quota === null ? null : round(100 * quota),
      fontiPrimo: a?.fonti || [], fontiSecondo: b?.fonti || [],
      qualitaPrimo: a?.stato ?? 'mancante', qualitaSecondo: b?.stato ?? 'mancante',
      metodoPrimo: a?.metodo ?? null, metodoSecondo: b?.metodo ?? null,
      stato: quota === null ? 'dati_mancanti_o_non_omogenei' : 'confrontabile' };
  });
  // Pesi esatti: quelli nei dettagli sono arrotondati per la risposta.
  const validi = dettagli.map((d, i) => ({ valore: d.similaritaPercentuale, peso: CRITERI[i].pesoPercentuale }))
    .filter((d) => d.valore !== null);
  const copertura = validi.reduce((s, d) => s + d.peso, 0);
  const somma = validi.reduce((s, d) => s + d.valore * d.peso, 0);
  // Un dato mancante rinormalizza i pesi; sotto il 75% dei pesi il confronto non è utilizzabile.
  const utilizzabile = copertura >= 75 - 1e-9;
  const parziale = copertura ? round(somma / copertura) : null;
  return { versione: VERSIONE,
    similaritaPercentuale: utilizzabile ? parziale : null, similaritaParzialePercentuale: parziale,
    coperturaPercentuale: round(copertura),
    intervalloPercentuale: { minimo: round(somma / 100), massimo: round(Math.min(100, somma / 100 + 100 - copertura)) },
    campiConfrontati: validi.length, campiTotali: CRITERI.length,
    criteriConStime: dettagli.filter((d) => d.qualitaPrimo === 'stimato' || d.qualitaSecondo === 'stimato').length,
    utilizzabileInPrevisione: utilizzabile, dettagli };
}

function confrontaCalendario(slug, { catalogo = require('../data/similarita-circuiti-v3.json') } = {}) {
  const corrente = catalogo.circuiti[slug];
  if (!corrente) return [];
  return Object.values(catalogo.circuiti).filter((c) => c.slug !== slug).map((c) => ({
    slug: c.slug, circuitId: c.circuitId, nome: c.nome, round: c.round,
    ...confrontaCircuiti(corrente, c),
  })).sort((a, b) => (b.similaritaPercentuale ?? -1) - (a.similaritaPercentuale ?? -1) || a.slug.localeCompare(b.slug));
}

module.exports = { VERSIONE, GRUPPI, CRITERI, LIVELLI_CARICO, confrontaCircuiti, confrontaCalendario };
