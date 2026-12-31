// Archivio MotoGP in memoria: stagioni concluse dal file, stagione in corso dal database quando c'è, altrimenti dal file.
const zlib = require('node:zlib'), fs = require('node:fs'), path = require('node:path');
const { ErroreApp } = require('../app/errore');
const { nomeGp } = require('../../i18n/motogp');
const { correggi } = require('./correzioni');
const ISO2 = require('../../data/motogp/nazioni-iso2.json');
const FILE = path.join(__dirname, '../../data/motogp/archivio.json.gz'), DURATA = 5 * 60000;
let base = null, corrente = null;

function leggiFile() { if (!base) { const f = JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE))); base = { ...f, stagioni: f.stagioni.map((s) => correggi(s)) }; } return base; }
// La stagione in corso ha la stessa forma di quelle concluse, più calendario e aggiornamento.
const stagioneIniziale = () => { const f = leggiFile().futuro; return { ...f, gare: [], piloti: [], costruttori: [], squadre: [], schede: [], aggiornataIl: null }; };
async function leggiCorrente() {
  const anno = leggiFile().futuro.anno;
  try { const { rows } = await require('../../config/database').getPool().query('select data,updated_at from motogp.live_season where season=$1', [anno]); if (rows[0]) return { ...correggi(rows[0].data), aggiornataIl: new Date(rows[0].updated_at).toISOString() }; } catch (e) {
    // Senza tabella o senza database l'archivio resta comunque consultabile.
    if (!['42P01', '3F000'].includes(e.code)) console.error('Stagione MotoGP dal file:', e.message);
  }
  return stagioneIniziale();
}
// Perché un pilota non ha finito, quando la fonte lo dice: "ritirato" da solo non basta.
const CADUTA = /crash|accident|collision|\bfall\b|\bfell\b|cadut|incident|contatto|collisione/i, GUASTO = /engine|mechanical|technical|gearbox|chain|electr|brake|clutch|suspension|\boil\b|\bfuel\b|puncture|power|motore|tecnic|elettr|freni|cambio|catena|frizione|guasto/i;
function causa(r) { if (r.pos) return null; const t = [r.motivo, r.tempo].filter(Boolean).join(' '); return CADUTA.test(t) ? 'caduta' : GUASTO.test(t) ? 'guasto' : null; }
// Il nome più simile per parole in comune; nessuno se è lontano da tutti o a metà fra due.
const parole = (n) => new Set(n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x && !['team', 'motogp', 'racing', 'the', 'gp'].includes(x)));
function piuVicina(nome, elenco) {
  const a = parole(nome), v = elenco.map((n) => { const b = parole(n), comuni = [...a].filter((x) => b.has(x)).length; return [comuni / (a.size + b.size - comuni || 1), n]; }).sort((x, y) => y[0] - x[0]);
  return v[0]?.[0] >= 1 / 3 && v[0][0] > (v[1]?.[0] ?? 0) ? v[0][1] : null;
}
function componi(viva) {
  const b = leggiFile(), stagioni = viva.gare.length ? [...b.stagioni, viva] : b.stagioni;
  const piloti = new Map([...b.piloti, ...(viva.schede ?? [])].map((p) => [p.id, p])), circuiti = new Map(b.circuiti.map((c) => [c.id, c])), case_ = new Map(b.costruttori.map((c) => [c.id, c.nome]));
  for (const c of viva.circuiti ?? []) if (!circuiti.has(c.id)) circuiti.set(c.id, c);
  const griglia = new Map(viva.iscritti.map((x) => [x.p, x])), perAnno = new Map(stagioni.map((s) => [s.anno, s]));
  const casa = (id) => (id ? { slug: id, nome: case_.get(id) ?? id } : null), slugSquadra = (nome) => nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const squadra = (nome) => (nome ? { slug: slugSquadra(nome), nome } : null), nomiUfficiali = new Map();
  // Una squadra cambia nome con lo sponsor, anche da una pagina all'altra o da un pilota all'altro: per i conti vale il nome della classifica.
  function elencoUfficiale(anno) {
    const s = anno === viva.anno ? viva : perAnno.get(anno); if (s?.squadre?.length) return s.squadre.map((x) => x.nome);
    if (anno !== viva.anno) return []; const per = Map.groupBy(viva.iscritti.filter((x) => x.team), (x) => x.team), soli = [...per].filter(([, v]) => v.length === 1).map(([n]) => n);
    return [...[...per.keys()].filter((n) => !soli.includes(n)), ...(b.stagioni.at(-1).squadre ?? []).map((x) => x.nome).filter((n, _, v) => soli.filter((x) => piuVicina(x, v) === n).length > 1)];
  }
  function squadraUfficiale(nome, anno) {
    if (!nome) return null; const k = `${anno}|${nome}`; if (!nomiUfficiali.has(anno)) nomiUfficiali.set(anno, elencoUfficiale(anno));
    if (!nomiUfficiali.has(k)) nomiUfficiali.set(k, squadra(piuVicina(nome, nomiUfficiali.get(anno)) ?? nome)); return nomiUfficiali.get(k);
  }
  return { stagioni, viva, piloti, circuiti, griglia, perAnno, memoria: new Map(), casa, ultima: b.stagioni.at(-1).anno, squadra, squadraUfficiale,
    pilota: (id) => { const p = piloti.get(id); return { slug: id, nome: p?.nome ?? id, nazionalitaIso3: p?.naz ?? null, nazionalitaIso2: ISO2[p?.naz] ?? null, numero: griglia.get(id)?.num ?? null, attivo: griglia.has(id) }; } };
}
async function contesto() {
  if (corrente && corrente.scade > Date.now()) return corrente.dato;
  const dato = leggiCorrente().then(componi); corrente = { dato, scade: Date.now() + DURATA };
  dato.catch(() => { corrente = null; }); return dato;
}
// Un calcolo per versione dei dati: quando la stagione si aggiorna il contesto cambia e la memoria riparte vuota.
function una(c, chiave, calcola) { if (!c.memoria.has(chiave)) c.memoria.set(chiave, calcola()); return c.memoria.get(chiave); }
const stagione = (c, anno) => { const s = c.perAnno.get(anno); if (!s) throw new ErroreApp(404, 'STAGIONE_NON_DISPONIBILE'); return s; };
const richiediPilota = (c, slug) => { if (!c.piloti.has(slug)) throw new ErroreApp(404, 'PILOTA_NON_TROVATO'); return slug; };
const richiediCircuito = (c, id) => { if (!c.circuiti.has(id)) throw new ErroreApp(404, 'CIRCUITO_NON_TROVATO'); return id; };
const FUORI = new Set(['DNS', 'DNQ', 'DNP', 'WD', 'EX', 'C']); // iscritti che non hanno preso il via
const partito = (r) => Boolean(r.pos) || !FUORI.has(r.esito), corse = (s) => s.gare.filter((g) => !g.annullata && g.gara?.length);
const vistaGp = (c, anno, g, lingua) => ({ anno, round: g.round, data: g.data, gp: nomeGp(g.nome, lingua), circuitoId: g.circuito, circuito: c.circuiti.get(g.circuito)?.nome ?? null });
// Ogni partecipazione di ogni pilota, in ordine di tempo.
const partecipazioni = (c) => una(c, 'partecipazioni', () => { const m = new Map(); for (const s of c.stagioni) for (const g of corse(s)) for (const r of g.gara) { if (!m.has(r.p)) m.set(r.p, []); m.get(r.p).push({ anno: s.anno, g, r }); } return m; });
module.exports = { causa, contesto, stagioneIniziale, leggiFile, componi, una, stagione, richiediPilota, richiediCircuito, partito, corse, vistaGp, partecipazioni, svuota: () => { corrente = null; } };
