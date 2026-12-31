// Correzioni verificate da almeno due fonti, applicate sopra l'archivio e sopra la stagione in corso senza modificarli.
const documento = require('../../data/motogp/correzioni.json');
const uguale = (a, b) => (a ?? null) === (b ?? null);
function applica(riga, campi) {
  const nuova = { ...riga }; let cambiata = false;
  for (const [k, [prima, dopo]] of Object.entries(campi)) if (uguale(riga[k], prima)) { cambiata = true; if (dopo === null) delete nuova[k]; else nuova[k] = dopo; }
  return cambiata ? { ...nuova, controllata: true } : riga;
}
// Una voce vale solo finché la fonte riporta ancora il valore sbagliato: se la fonte si corregge, la voce non fa più nulla.
function correggi(stagione, { voci, confermate = {} } = documento) {
  const mie = Map.groupBy(voci.filter((v) => v.dove.anno === stagione.anno), (v) => v.dove.round);
  const gare = stagione.gare.map((g) => {
    let gara = g; const dellaGara = mie.get(g.round) ?? [];
    for (const v of dellaGara.filter((x) => !x.dove.pilota)) { const { controllata, ...x } = applica(gara, v.campi); gara = x; }
    for (const sessione of ['gara', 'sprint', 'qualifica']) {
      const per = new Map(dellaGara.filter((x) => x.dove.sessione === sessione).map((x) => [x.dove.pilota, x.campi])), sicure = new Set(confermate[`${stagione.anno}-${g.round}-${sessione}`]);
      if (!gara[sessione] || (!per.size && !sicure.size)) continue;
      const righe = gara[sessione].map((r) => {
        const { controllata, ...x } = per.has(r.p) ? applica(r, per.get(r.p)) : r;
        if (!controllata && !(sicure.has(r.p) && x.stato)) return x;
        const { stato, letture, ...pulita } = x; return pulita;
      });
      gara = { ...gara, [sessione]: per.size ? righe.sort((a, b) => (a.pos ?? 999) - (b.pos ?? 999)) : righe };
    }
    const prove = Object.keys(gara.prove ?? {}).filter((k) => confermate[`${stagione.anno}-${g.round}-${k}`]);
    return prove.length ? { ...gara, proveConfermate: prove } : gara;
  });
  return { ...stagione, gare };
}
module.exports = { correggi, documento };
