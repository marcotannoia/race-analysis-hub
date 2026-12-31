// Punteggi della classe regina, per le funzioni che simulano o verificano i risultati della stagione in corso.
const GARA = Object.freeze([25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]), SPRINT = Object.freeze([12, 9, 7, 6, 5, 4, 3, 2, 1]);
const punti = (tabella, posizione) => (posizione ? tabella[posizione - 1] ?? 0 : 0);
// Il costruttore prende i punti della sua moto meglio piazzata, la squadra quelli di tutti i suoi piloti titolari.
function puntiCostruttori(righe, tabella) { const m = new Map(); for (const r of righe) if (r.casa) m.set(r.casa, Math.max(m.get(r.casa) ?? 0, punti(tabella, r.pos))); return m; }
module.exports = { GARA, SPRINT, punti, puntiCostruttori };
