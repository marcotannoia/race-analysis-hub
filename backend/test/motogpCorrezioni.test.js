const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const D = require('../services/motogp/dati'), { correggi, documento } = require('../services/motogp/correzioni');
const grezzo = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '../data/motogp/archivio.json.gz')))), corretto = D.leggiFile();
const riga = (archivio, { anno, round, sessione, pilota }) => { const g = archivio.stagioni.find((s) => s.anno === anno).gare.find((x) => x.round === round); return pilota ? g[sessione].find((r) => r.p === pilota) : g; };
const chiave = (d) => [d.anno, d.round, d.sessione, d.pilota].join(' ');

test('ogni correzione ha valore prima e dopo, motivo e almeno due fonti, e trova la sua riga', () => {
  const viste = new Set();
  for (const v of documento.voci) {
    const dove = chiave(v.dove); assert.ok(!viste.has(dove), `${dove} due volte`); viste.add(dove);
    assert.ok(v.motivo.length > 10, dove); assert.ok(new Set(v.fonti).size >= 2, `${dove}: meno di due fonti`); assert.ok(riga(grezzo, v.dove), dove);
    for (const [campo, [prima, dopo]] of Object.entries(v.campi)) { assert.notEqual(prima, dopo, dove); assert.equal(riga(grezzo, v.dove)[campo] ?? null, prima, `${dove} ${campo}: la fonte è cambiata`); assert.equal(riga(corretto, v.dove)[campo] ?? null, dopo, `${dove} ${campo}`); }
  }
});

test('chi parte: nessuna griglia 2023-2026 ha due piloti nello stesso posto', () => {
  const doppi = []; for (const s of corretto.stagioni.filter((x) => x.anno >= 2023)) for (const g of s.gare) for (const k of ['gara', 'sprint']) { const v = (g[k] ?? []).filter(D.partito).map((r) => r.griglia).filter(Boolean); if (new Set(v).size !== v.length) doppi.push(`${s.anno} ${g.round} ${k}`); }
  assert.deepEqual(doppi, []);
});

test('la correzione si spegne quando la fonte si corregge, vale anche per la stagione in corso e non tocca i dati di partenza', () => {
  const voci = [{ dove: { anno: 2027, round: 1, sessione: 'gara', pilota: 'a' }, campi: { pos: [2, 1] } }, { dove: { anno: 2027, round: 1, sessione: 'gara', pilota: 'b' }, campi: { pos: [1, 2] } }];
  const s = { anno: 2027, gare: [{ round: 1, gara: [{ p: 'b', pos: 1, stato: 'una_fonte' }, { p: 'a', pos: 2 }, { p: 'c', pos: 3, stato: 'una_fonte' }] }] }, copia = structuredClone(s);
  const dopo = correggi(s, { voci }).gare[0].gara; assert.deepEqual(dopo, [{ p: 'a', pos: 1 }, { p: 'b', pos: 2 }, { p: 'c', pos: 3, stato: 'una_fonte' }]); assert.deepEqual(s, copia);
  const gia = { anno: 2027, gare: [{ round: 1, gara: dopo }] }; assert.deepEqual(correggi(gia, { voci }).gare[0].gara, dopo, 'applicata due volte non cambia nulla');
  assert.deepEqual(correggi(s, { voci: [], confermate: { '2027-1-gara': ['c'] } }).gare[0].gara[2], { p: 'c', pos: 3 });
});

test('giri, distacchi e prove 2023-2026 sono coerenti', () => {
  for (const s of corretto.stagioni.filter((x) => x.anno >= 2023)) for (const g of s.gare) {
    const dove = `${s.anno} ${g.round}`;
    for (const k of ['gara', 'sprint']) { const primo = (g[k] ?? []).find((r) => r.pos === 1); if (!primo) continue; for (const r of g[k]) { assert.ok((r.giri ?? 0) <= primo.giri, `${dove} ${k} ${r.p} ha più giri del vincitore`); if (r.pos > 1 && /^\+[\d.:]+$/.test(r.tempo ?? '')) assert.equal(r.giri, primo.giri, `${dove} ${k} ${r.p}`); if (r.pos > 1) assert.match(r.tempo ?? '', /^\+/, `${dove} ${k} ${r.p}: serve un distacco`); } }
    for (const [k, v] of Object.entries(g.prove ?? {})) { assert.equal(new Set(v.map(([p]) => p)).size, v.length, `${dove} ${k}`); assert.deepEqual(v.map((x) => x[1]), v.map((x) => x[1]).toSorted((a, b) => a - b)); }
  }
});
