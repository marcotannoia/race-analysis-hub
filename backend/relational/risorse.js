// Contratto condiviso tra router e OpenAPI: gli elenchi restano paginati.
module.exports = {
  piloti: { tabella: 'f1_piloti', filtri: [] },
  scuderie: { tabella: 'f1_scuderie', filtri: [] },
  gare: { tabella: 'f1_gare', filtri: ['anno', 'stato'] },
  circuiti: { tabella: 'f1_circuiti', filtri: [] },
  iscrizioni: { tabella: 'f1_iscrizioni', filtri: ['anno', 'gara', 'pilota', 'scuderia'] },
  risultati: { tabella: 'f1_risultati', filtri: ['anno', 'gara', 'pilota', 'scuderia', 'sessione'] },
  metriche: { tabella: 'f1_metriche', filtri: [] },
  'stint-gomme': { tabella: 'f1_stint_gomme', filtri: ['anno', 'pilota', 'mescola'] },
  mescole: { tabella: 'f1_mescole', filtri: ['anno', 'sessione', 'mescola'] },
  // Unica lista non legata al GP attuale: copre tutti i circuiti della stagione nuova.
  prospetto: { tabella: 'f1_prospetto', filtri: ['anno', 'circuito', 'pilota', 'scuderia'] },
  valutazioni: { tabella: 'f1_valutazioni', filtri: ['anno', 'metrica', 'gara', 'pilota', 'scuderia'] },
};
