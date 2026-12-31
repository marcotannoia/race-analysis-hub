// Simulazione del campionato con i punteggi MotoGP: ogni weekend ha sprint e gara, il costruttore prende la moto meglio piazzata.
const { GARA, SPRINT } = require('./regole'), { arrotonda, media } = require('../app/calcoli');
function casuale(seme) { let a = seme >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function simula({ piloti, gare, costruttori = new Map(), squadre = new Map(), calibrazione: C, simulazioni = 3000, seme = 2027, inizioStagione = false }) {
  const u = casuale(seme), gauss = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()), n = piloti.length, k = C.gara.scalaGiovedi, d = C.deriva, coda = C.codaIntervallo ?? 0.1;
  const case_ = [...new Set([...costruttori.keys(), ...piloti.map((p) => p.casa)])], team = [...new Set([...squadre.keys(), ...piloti.map((p) => p.squadra)])], iC = piloti.map((p) => case_.indexOf(p.casa)), iS = piloti.map((p) => team.indexOf(p.squadra));
  const T = { p: piloti.map(() => new Float64Array(simulazioni)), c: case_.map(() => new Float64Array(simulazioni)), s: team.map(() => new Float64Array(simulazioni)) }, primi = { p: new Array(n).fill(0), c: new Array(case_.length).fill(0), s: new Array(team.length).fill(0) }, podi = new Array(n).fill(0);
  for (let z = 0; z < simulazioni; z++) {
    const fC = case_.map(() => gauss() * (inizioStagione ? d.inizioStagione : d.traGare)), fP = piloti.map(() => gauss() * d.pilota), pP = piloti.map((p) => p.punti), pC = case_.map((x) => costruttori.get(x) ?? 0), pS = team.map((x) => squadre.get(x) ?? 0), vinte = piloti.map((p) => p.vittorie ?? 0);
    for (const g of gare) {
      for (let q = 0; q < fC.length; q++) fC[q] += gauss() * d.perGara;
      for (const tab of g.sprint === false ? [GARA] : [SPRINT, GARA]) {
        const v = []; for (let i = 0; i < n; i++) if (u() >= C.gara.nonClassificati) v.push([k * (piloti[i].punteggio + fC[iC[i]] + fP[i]) - Math.log(-Math.log(1 - u())), i]);
        v.sort((a, b) => b[0] - a[0]); const vista = new Set();
        for (let j = 0; j < tab.length && j < v.length; j++) { const i = v[j][1]; pP[i] += tab[j]; pS[iS[i]] += tab[j]; if (!vista.has(iC[i])) { vista.add(iC[i]); pC[iC[i]] += tab[j]; } }
        if (tab === GARA && v.length) vinte[v[0][1]]++;
      }
    }
    const o = piloti.map((_, i) => i).sort((a, b) => pP[b] - pP[a] || vinte[b] - vinte[a]); primi.p[o[0]]++; for (let j = 0; j < 3 && j < n; j++) podi[o[j]]++;
    for (const [chi, v] of [['p', pP], ['c', pC], ['s', pS]]) { let m = 0; for (let i = 0; i < v.length; i++) { T[chi][i][z] = v[i]; if (v[i] > v[m]) m = i; } if (chi !== 'p') primi[chi][m]++; }
  }
  const quota = (x) => arrotonda((100 * x) / simulazioni, 1), riepilogo = (v) => { const o = Float64Array.from(v).sort(); return { puntiAttesi: Math.round(media([...v])), puntiMinimi: Math.round(o[Math.floor(o.length * coda)]), puntiMassimi: Math.round(o[Math.floor(o.length * (1 - coda))]) }; }, ordina = (v) => v.sort((a, b) => b.puntiAttesi - a.puntiAttesi);
  return { simulazioni, piloti: ordina(piloti.map((p, i) => ({ pilota: p.p, casa: p.casa, squadra: p.squadra, puntiAttuali: p.punti, ...riepilogo(T.p[i]), titoloPercentuale: quota(primi.p[i]), primiTrePercentuale: quota(podi[i]) }))),
    costruttori: ordina(case_.map((x, i) => ({ casa: x, puntiAttuali: costruttori.get(x) ?? 0, ...riepilogo(T.c[i]), titoloPercentuale: quota(primi.c[i]) }))), squadre: ordina(team.map((x, i) => ({ squadra: x, puntiAttuali: squadre.get(x) ?? 0, ...riepilogo(T.s[i]), titoloPercentuale: quota(primi.s[i]) }))) };
}
// Punti massimi ancora in palio: vittoria di sprint e gara; per una squadra primo e secondo posto.
const inPalio = (gare, posti = 1) => gare.reduce((s, g) => s + [GARA, ...(g.sprint === false ? [] : [SPRINT])].reduce((t, x) => t + x.slice(0, posti).reduce((a, b) => a + b, 0), 0), 0);
module.exports = { simula, inPalio };
