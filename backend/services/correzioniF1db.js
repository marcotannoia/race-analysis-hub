// Correzioni verificate da almeno due fonti, applicate sopra i file F1DB senza modificarli.
const documento = require('../data/correzioni-f1db.json');

const senza = (nome) => nome.replace(/^f1db-/, '').replace(/\.json$/, '');
const uguale = (a, b) => (a ?? null) === (b ?? null) || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9);
const corrisponde = (riga, dove) => Object.entries(dove).every(([k, v]) => riga[k] === v);
// Identità di una riga aggiunta: se la fonte la pubblica, la nostra non serve più.
const IDENTITA = { 'races-pit-stops': ['raceId', 'driverId', 'lap'], 'races-fastest-laps': ['raceId', 'driverId'], engines: ['id'] };
const CONTATE = { 'races-pit-stops': true, 'races-fastest-laps': true };
// I totali dei giri comprendono anche gli squalificati: seguono i giri corretti in gara.
const TOTALI_GIRI = { drivers: ['driverId'], constructors: ['constructorId'], 'engine-manufacturers': ['engineManufacturerId'], 'tyre-manufacturers': ['tyreManufacturerId'],
  'seasons-drivers': ['driverId', 'year'], 'seasons-constructors': ['constructorId', 'year'], 'seasons-engine-manufacturers': ['engineManufacturerId', 'year'], 'seasons-tyre-manufacturers': ['tyreManufacturerId', 'year'] };

function correggi(file, righe, voci = documento.voci) {
  const mie = voci.filter((v) => v.file === file);
  if (!mie.length) return righe;
  const indice = new Map();
  const cerca = (dove) => {
    const campo = 'raceId' in dove ? 'raceId' : 'id' in dove ? 'id' : null;
    if (!campo) return righe.findIndex((r) => corrisponde(r, dove));
    if (!indice.size) righe.forEach((r, i) => (indice.get(r[campo]) ?? indice.set(r[campo], []).get(r[campo])).push(i));
    return (indice.get(dove[campo]) ?? []).find((i) => corrisponde(righe[i], dove)) ?? -1;
  };
  const uscita = [...righe];
  for (const v of mie.filter((x) => x.campi)) {
    const i = cerca(v.dove);
    if (i < 0) continue;
    const nuovi = Object.entries(v.campi).filter(([k, [prima]]) => uguale(uscita[i][k], prima)).map(([k, [, dopo]]) => [k, dopo]);
    if (nuovi.length) uscita[i] = { ...uscita[i], ...Object.fromEntries(nuovi) };
  }
  for (const { aggiungi, dopo } of mie.filter((x) => x.aggiungi)) {
    if (uscita.some((r) => IDENTITA[file].every((k) => r[k] === aggiungi[k]))) continue;
    if (!CONTATE[file]) { uscita.push({ ...aggiungi }); continue; }
    const gara = uscita.map((r, i) => [r, i]).filter(([r]) => r.raceId === aggiungi.raceId);
    if (!gara.length) continue; // gara fuori dal periodo caricato
    const posto = dopo ? gara.find(([r]) => corrisponde(r, dopo))?.[1] : undefined;
    uscita.splice((posto ?? gara.at(-1)[1]) + 1, 0, { ...aggiungi });
    let n = 0;
    uscita.forEach((r, i) => { if (r.raceId === aggiungi.raceId) { n += 1; uscita[i] = { ...r, positionDisplayOrder: n, positionNumber: n, positionText: String(n) }; } });
  }
  return uscita;
}

function giriAggiunti(originali, voci) {
  const corretti = correggi('races-race-results', originali, voci);
  return corretti.flatMap((r, i) => (r.laps ?? 0) === (originali[i].laps ?? 0) ? [] : [{ ...r, differenza: (r.laps ?? 0) - (originali[i].laps ?? 0) }]);
}

// Avvolge un lettore di file F1DB: stessi nomi, dati corretti.
function conCorrezioni(carica, voci = documento.voci) {
  const memoria = new Map();
  let giri;
  return (nome) => {
    if (memoria.has(nome)) return memoria.get(nome);
    const file = senza(nome), prefisso = nome.slice(0, nome.indexOf(file)), suffisso = nome.slice(nome.indexOf(file) + file.length);
    let righe = correggi(file, carica(nome), voci);
    if (TOTALI_GIRI[file]) {
      giri ??= giriAggiunti(carica(`${prefisso}races-race-results${suffisso}`), voci);
      const [entita, anno] = TOTALI_GIRI[file], id = anno ? entita : 'id';
      righe = righe.map((r) => {
        const n = giri.filter((g) => g[entita] === r[id] && (!anno || g.year === r.year)).reduce((s, g) => s + g.differenza, 0);
        return n ? { ...r, totalRaceLaps: r.totalRaceLaps + n } : r;
      });
    }
    memoria.set(nome, righe);
    return righe;
  };
}

module.exports = { correggi, conCorrezioni, documento };
