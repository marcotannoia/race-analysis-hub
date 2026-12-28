// Prima della prima gara nessuno ha una posizione nel mondiale.
export const posizioneMondiale = (classifica) =>
  classifica.posizione ? `P${classifica.posizione}` : '—'
