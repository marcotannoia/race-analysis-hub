// Confronta le tabelle F1DB dell'archivio con la fonte corretta e scrive solo le differenze.
const { snake, righeSessione, TIPI } = require('./preparaPostGp');

const ANNO = 2023;
// [file, tabella, chiave]. L'ordine rispetta le dipendenze fra tabelle.
const TABELLE = [
  ['tyre-manufacturers', 'tyre_manufacturer', ['id']], ['engine-manufacturers', 'engine_manufacturer', ['id']], ['constructors', 'constructor', ['id']],
  ['engines', 'engine', ['id']], ['chassis', 'chassis', ['id']], ['drivers', 'driver', ['id']], ['grands-prix', 'grand_prix', ['id']],
  ['circuits', 'circuit', ['id']], ['circuits-layouts', 'circuit_layout', ['id']], ['entrants', 'entrant', ['id']], ['races', 'race', ['id']],
  ['seasons-entrants', 'season_entrant', ['year', 'entrant_id']],
  ['seasons-entrants-constructors', 'season_entrant_constructor', ['year', 'entrant_id', 'constructor_id', 'engine_manufacturer_id']],
  ['seasons-entrants-chassis', 'season_entrant_chassis', ['year', 'entrant_id', 'constructor_id', 'engine_manufacturer_id', 'chassis_id']],
  ['seasons-entrants-engines', 'season_entrant_engine', ['year', 'entrant_id', 'constructor_id', 'engine_manufacturer_id']],
  ['seasons-entrants-tyre-manufacturers', 'season_entrant_tyre_manufacturer', ['year', 'entrant_id', 'constructor_id', 'engine_manufacturer_id', 'tyre_manufacturer_id']],
  ['seasons-entrants-drivers', 'season_entrant_driver', ['year', 'entrant_id', 'constructor_id', 'engine_manufacturer_id', 'driver_id']],
  ['seasons-constructors', 'season_constructor', ['year', 'constructor_id']], ['seasons-engine-manufacturers', 'season_engine_manufacturer', ['year', 'engine_manufacturer_id']],
  ['seasons-tyre-manufacturers', 'season_tyre_manufacturer', ['year', 'tyre_manufacturer_id']], ['seasons-drivers', 'season_driver', ['year', 'driver_id']],
  ['seasons-driver-standings', 'season_driver_standing', ['year', 'position_display_order']], ['seasons-constructor-standings', 'season_constructor_standing', ['year', 'position_display_order']],
  ['races-driver-standings', 'race_driver_standing', ['race_id', 'position_display_order']], ['races-constructor-standings', 'race_constructor_standing', ['race_id', 'position_display_order']],
];
const uguali = (a, b) => (a ?? null) === (b ?? null) || (a != null && b != null && String(a) !== '' && String(b) !== '' && typeof a !== 'boolean' && Number(a) === Number(b));
const daFonte = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [snake(k), Array.isArray(v) ? v.join(';') : v]));

function confronta(tabella, chiave, attese, presenti, colonne) {
  const id = (r) => JSON.stringify(chiave.map((k) => r[k])), prima = new Map(presenti.map((r) => [id(r), r])), diff = [];
  for (const r of attese) {
    const p = prima.get(id(r)); prima.delete(id(r));
    const riga = Object.fromEntries(colonne.map((c) => [c, r[c] ?? null]));
    if (!p) { diff.push({ tabella, tipo: 'aggiunta', chiave: Object.fromEntries(chiave.map((k) => [k, r[k]])), prima: null, dopo: riga }); continue; }
    // Un campo che la fonte non pubblica non viene toccato.
    const campi = colonne.filter((c) => c in r && !uguali(p[c], r[c]));
    if (campi.length) diff.push({ tabella, tipo: 'modifica', chiave: Object.fromEntries(chiave.map((k) => [k, r[k]])), campi, prima: p, dopo: { ...p, ...Object.fromEntries(campi.map((c) => [c, r[c] ?? null])) } });
  }
  for (const p of prima.values()) diff.push({ tabella, tipo: 'in più', chiave: Object.fromEntries(chiave.map((k) => [k, p[k]])), prima: p, dopo: null });
  return diff;
}

async function differenze(client, carica, { dal = ANNO } = {}) {
  const out = [], leggi = async (t, w, p = []) => (await client.query(`select to_jsonb(t) r from f1db.${t} t ${w}`, p)).rows.map((x) => x.r);
  const colonne = Object.create(null); // senza prototipo: esiste una tabella "constructor"
  for (const r of (await client.query("select table_name t,column_name c from information_schema.columns where table_schema='f1db' order by ordinal_position")).rows) (colonne[r.t] ??= []).push(r.c);
  const gare = new Set(carica('f1db-races.json').filter((r) => r.year >= dal).map((r) => r.id));
  // Delle anagrafiche interessano solo le voci presenti nelle stagioni considerate.
  const attive = (file, campo) => new Set(carica(`f1db-${file}.json`).filter((r) => r.year >= dal).map((r) => r[campo]));
  const ANAGRAFICHE = { driver: ['seasons-entrants-drivers', 'driverId'], constructor: ['seasons-entrants-constructors', 'constructorId'], engine_manufacturer: ['seasons-entrants-constructors', 'engineManufacturerId'],
    tyre_manufacturer: ['seasons-entrants-tyre-manufacturers', 'tyreManufacturerId'], engine: ['seasons-entrants-engines', 'engineId'], chassis: ['seasons-entrants-chassis', 'chassisId'],
    entrant: ['seasons-entrants', 'entrantId'], grand_prix: ['races', 'grandPrixId'], circuit: ['races', 'circuitId'], circuit_layout: ['races', 'circuitLayoutId'] };
  for (const [file, tabella, chiave] of TABELLE) {
    let righe = carica(`f1db-${file}.json`), dove = '', parametri = [];
    if (Object.hasOwn(ANAGRAFICHE, tabella)) { const s = attive(...ANAGRAFICHE[tabella]); righe = righe.filter((r) => s.has(r.id)); dove = 'where t.id=any($1::text[])'; parametri = [[...s]]; }
    if (chiave.includes('year')) { righe = righe.filter((r) => r.year >= dal); dove = 'where t.year>=$1'; parametri = [dal]; }
    if (chiave.includes('race_id')) { righe = righe.filter((r) => r.year >= dal); dove = 'where t.race_id=any($1::int[])'; parametri = [[...gare]]; }
    if (tabella === 'race') { righe = righe.filter((r) => r.year >= dal); dove = 'where t.year>=$1'; parametri = [dal]; }
    out.push(...confronta(tabella, chiave, righe.map(daFonte), await leggi(tabella, dove, parametri), colonne[tabella]));
  }
  for (const [file, [tipo, prefisso]] of Object.entries(TIPI)) {
    let righe; try { righe = carica(`f1db-races-${file}.json`); } catch (e) { if (/assente/.test(e.message) || e.code === 'ENOENT') continue; throw e; }
    const attese = righeSessione(righe.filter((r) => gare.has(r.raceId)), tipo, prefisso);
    if (!attese.length) continue;
    out.push(...confronta('race_data', ['race_id', 'type', 'position_display_order'], attese, await leggi('race_data', 'where t.race_id=any($1::int[]) and t.type=$2', [[...gare], tipo]), colonne.race_data));
  }
  return out;
}

// Aggiunte e modifiche in blocco; le righe in più restano al loro posto, perché vanno guardate da una persona.
async function scrivi(client, diff) {
  const ordine = [...TABELLE.map((x) => x[1]), 'race_data'], fatti = Object.create(null);
  for (const tabella of ordine) {
    const mie = diff.filter((d) => d.tabella === tabella && d.dopo);
    for (const [tipo, sql] of [['modifica', true], ['aggiunta', false]]) {
      const righe = mie.filter((d) => d.tipo === tipo);
      for (let i = 0; i < righe.length; i += 400) {
        const gruppo = righe.slice(i, i + 400), colonne = Object.keys(gruppo[0].dopo), chiave = Object.keys(gruppo[0].chiave);
        const r = await client.query(sql
          ? `update f1db.${tabella} t set ${colonne.filter((c) => !chiave.includes(c)).map((c) => `"${c}"=x."${c}"`).join(',')} from jsonb_populate_recordset(null::f1db.${tabella},$1::jsonb) x where ${chiave.map((c) => `t."${c}"=x."${c}"`).join(' and ')}`
          : `insert into f1db.${tabella} select * from jsonb_populate_recordset(null::f1db.${tabella},$1::jsonb)`, [JSON.stringify(gruppo.map((d) => d.dopo))]);
        if (r.rowCount !== gruppo.length) throw new Error(`Scrittura incompleta in ${tabella}: ${r.rowCount} di ${gruppo.length}`);
        fatti[tabella] = (fatti[tabella] || 0) + r.rowCount;
      }
    }
  }
  return fatti;
}

// Riporta i valori precedenti a partire dalla copia salvata prima della scrittura.
async function ripristina(client, copia) {
  const inverse = copia.filter((d) => d.tipo === 'modifica').map((d) => ({ ...d, prima: d.dopo, dopo: d.prima })), aggiunte = copia.filter((d) => d.tipo === 'aggiunta');
  const fatti = await scrivi(client, inverse);
  for (const tabella of ['race_data', ...TABELLE.map((x) => x[1]).reverse()]) for (const d of aggiunte.filter((x) => x.tabella === tabella)) {
    const k = Object.keys(d.chiave), r = await client.query(`delete from f1db.${tabella} where ${k.map((c, i) => `"${c}"=$${i + 1}`).join(' and ')}`, Object.values(d.chiave));
    if (r.rowCount !== 1) throw new Error(`Riga aggiunta non trovata in ${tabella}`);
    fatti[tabella] = (fatti[tabella] || 0) + 1;
  }
  return fatti;
}

module.exports = { ripristina, TABELLE, confronta, differenze, scrivi };
