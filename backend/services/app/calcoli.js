// Calcoli puri su classifiche previste: penalità, pioggia, simulazione del campionato, sorprese.
const { media } = require('../overallSemantici');
const C = require('../../data/calibrazione-app.json');
const PUNTI = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], PUNTI_SPRINT = [8, 7, 6, 5, 4, 3, 2, 1];
const arrotonda = (x, n = 2) => Number(x.toFixed(n));
const mediana = (v) => { if (!v.length) return null; const o = [...v].sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2; };

// Posizioni perse in gara per una penalità in griglia; "fondo" vale i posti fino all'ultima fila, i box un posto in più.
function costoPenalita(p, posizione, n) {
  const posti = p.box ? n - posizione + 1 : p.fondo ? Math.max(0, n - posizione) : Math.min(p.posti || 0, Math.max(0, n - posizione));
  return arrotonda(posti * C.penalita.posizioniPerPosto);
}
// Sposta ogni pilota di un numero intero di posizioni; a parità chi perde posti resta dietro, chi ne guadagna passa davanti.
function sposta(classifica, spostamenti) {
  return classifica.map((r) => { const s = Math.sign(spostamenti[r.pilota] || 0) * Math.round(Math.abs(spostamenti[r.pilota] || 0)); return { r, s, chiave: r.posizione + s }; })
    .sort((a, b) => a.chiave - b.chiave || a.s - b.s || a.r.posizione - b.r.posizione)
    .map(({ r }, i) => ({ ...r, posizione: i + 1, posizioneSenzaModifiche: r.posizione }));
}
function applicaPenalita(classifica, penalita) {
  const costi = {};
  for (const p of penalita) { const r = classifica.find((x) => x.pilota === p.pilota); if (r) costi[p.pilota] = Math.max(costi[p.pilota] || 0, costoPenalita(p, r.posizione, classifica.length)); }
  return { classifica: sposta(classifica, costi), costi };
}
const effettoPioggia = (pilota) => C.pioggia.piloti[pilota] || { posizioniGuadagnate: 0, gare: 0 };

function simulaScenario(classifica, { pioggia = false, penalita = [] } = {}) {
  const { costi } = applicaPenalita(classifica, penalita), spostamenti = {};
  for (const r of classifica) spostamenti[r.pilota] = (costi[r.pilota] || 0) - (pioggia ? effettoPioggia(r.pilota).posizioniGuadagnate : 0);
  return sposta(classifica, spostamenti).map((r) => ({ ...r, effettoPenalita: arrotonda(costi[r.pilota] || 0), effettoPioggia: pioggia ? arrotonda(-effettoPioggia(r.pilota).posizioniGuadagnate) : 0, campionePioggia: effettoPioggia(r.pilota).gare }));
}

// Generatore ripetibile: stessi dati, stessa risposta.
function casuale(seme) { let a = seme >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function simulaCampionato({ piloti, gare, simulazioni = 3000, seme = 2027, inizioStagione = false }) {
  const u = casuale(seme), gauss = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  const squadre = [...new Set(piloti.map((p) => p.scuderia))], idx = piloti.map((p) => squadre.indexOf(p.scuderia)), n = piloti.length;
  const totali = piloti.map(() => new Float64Array(simulazioni)), squadraTot = squadre.map(() => new Float64Array(simulazioni)), titoli = new Array(n).fill(0), podi = new Array(n).fill(0), titoliSquadra = new Array(squadre.length).fill(0);
  const k = C.gara.scalaGiovedi, d = C.deriva;
  for (let s = 0; s < simulazioni; s++) {
    const forzaS = squadre.map(() => gauss() * (inizioStagione ? d.inizioStagione : d.traGare)), forzaP = piloti.map(() => gauss() * d.pilota), punti = piloti.map((p) => p.punti), vittorie = piloti.map((p) => p.vittorie || 0);
    for (const g of gare) {
      for (let q = 0; q < squadre.length; q++) forzaS[q] += gauss() * d.perGara;
      for (const [tabella, attiva] of [[PUNTI_SPRINT, g.sprint], [PUNTI, true]]) {
        if (!attiva) continue;
        const v = [];
        for (let i = 0; i < n; i++) if (u() >= C.gara.nonClassificati) v.push([k * (piloti[i].punteggio + forzaS[idx[i]] + forzaP[i]) - Math.log(-Math.log(1 - u())), i]);
        v.sort((a, b) => b[0] - a[0]);
        for (let j = 0; j < tabella.length && j < v.length; j++) punti[v[j][1]] += tabella[j];
        if (tabella === PUNTI && v.length) vittorie[v[0][1]]++;
      }
    }
    const ordine = piloti.map((_, i) => i).sort((a, b) => punti[b] - punti[a] || vittorie[b] - vittorie[a]);
    titoli[ordine[0]]++; for (let j = 0; j < 3 && j < n; j++) podi[ordine[j]]++;
    for (let i = 0; i < n; i++) { totali[i][s] = punti[i]; squadraTot[idx[i]][s] += punti[i]; }
    let m = 0; for (let q = 1; q < squadre.length; q++) if (squadraTot[q][s] > squadraTot[m][s]) m = q; titoliSquadra[m]++;
  }
  const riepilogo = (v) => { const o = Float64Array.from(v).sort(); return { puntiAttesi: Math.round(media([...v])), puntiMinimi: Math.round(o[Math.floor(o.length * 0.1)]), puntiMassimi: Math.round(o[Math.floor(o.length * 0.9)]) }; };
  const quota = (x) => arrotonda((100 * x) / simulazioni, 1);
  return { simulazioni, piloti: piloti.map((p, i) => ({ pilota: p.pilota, scuderia: p.scuderia, puntiAttuali: p.punti, ...riepilogo(totali[i]), titoloPercentuale: quota(titoli[i]), primiTrePercentuale: quota(podi[i]) })).sort((a, b) => b.puntiAttesi - a.puntiAttesi),
    scuderie: squadre.map((s, q) => ({ scuderia: s, ...riepilogo(squadraTot[q]), titoloPercentuale: quota(titoliSquadra[q]) })).sort((a, b) => b.puntiAttesi - a.puntiAttesi) };
}
// Il massimo è il primo posto; per una scuderia, primo e secondo.
const puntiMassimi = (gare, perScuderia = false) => { const migliori = (tabella) => tabella[0] + (perScuderia ? tabella[1] : 0); return gare.reduce((s, g) => s + migliori(PUNTI) + (g.sprint ? migliori(PUNTI_SPRINT) : 0), 0); };

// Sorpresa = posizioni guadagnate rispetto all'attesa, fra i soli piloti arrivati regolarmente.
function scostamenti(gara, attesa = 'attesoGiovedi') {
  const regolari = gara.piloti.filter((p) => p.regolare), posti = (k) => new Map([...regolari].sort((a, b) => a[k] - b[k]).map((p, i) => [p.pilota, i + 1])), attesi = posti(attesa), arrivi = posti('arrivo');
  return regolari.map(({ pilota, scuderia }) => ({ pilota, scuderia, attesa: attesi.get(pilota), arrivo: arrivi.get(pilota), scarto: attesi.get(pilota) - arrivi.get(pilota) }));
}
module.exports = { arrotonda, media, mediana, applicaPenalita, simulaScenario, simulaCampionato, puntiMassimi, scostamenti, calibrazione: C };
