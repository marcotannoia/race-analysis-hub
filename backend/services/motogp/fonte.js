// Dalle pagine della stagione in corso ai dati dell'app. Una gara entra solo se due letture indipendenti concordano:
// la pagina della gara e la tabella mondiale della stagione; i punti ricalcolati devono dare il totale pubblicato.
const P = require('./pagine'), R = require('./regole');
const NAZIONI = require('../../scripts/motogp/nazioni.json');
const API = 'https://en.wikipedia.org/w/api.php', AGENTE = 'archivio-gp-ricerca/1.0';
const titoloStagione = (anno) => `${anno} MotoGP World Championship`;
const norma = (s) => String(s ?? '').replace(/\([^)]*\)/g, ' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ı/g, 'i').replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s) => norma(s).replace(/ /g, '-'), pieno = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== false));

async function leggiPagine(titoli, { chiedi = fetch } = {}) {
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'revisions', rvprop: 'ids|timestamp|content', rvslots: 'main', redirects: '1', maxlag: '5', titles: titoli.join('|') });
  const r = await chiedi(API, { method: 'POST', body: q, headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`fonte MotoGP: HTTP ${r.status}`);
  const d = await r.json(); if (d.error) throw new Error(`fonte MotoGP: ${String(d.error.code).slice(0, 60)}`);
  const verso = new Map([...(d.query.normalized ?? []), ...(d.query.redirects ?? [])].map((x) => [x.from, x.to])), per = new Map((d.query.pages ?? []).map((p) => [p.title, p])), out = new Map();
  for (const t of titoli) { let u = t; for (let i = 0; i < 4 && verso.has(u); i++) u = verso.get(u); const rev = per.get(u)?.revisions?.[0]; if (rev) out.set(t, { titolo: u, rev: rev.revid, testo: rev.slots.main.content }); }
  return out;
}

// Riconosce persone, moto e circuiti già in archivio; chi manca riceve una scheda nuova.
function registro(base, precedente) {
  const schede = new Map((precedente.schede ?? []).map((x) => [x.id, x])), circuiti = new Map((precedente.circuiti ?? []).map((x) => [x.id, x])), tutti = [...base.piloti, ...schede.values()];
  const perPagina = new Map(tutti.filter((p) => p.pagina).map((p) => [p.pagina, p.id])), perNome = new Map(tutti.toReversed().flatMap((p) => [p.nome, ...(p.altri ?? [])].map((n) => [norma(n), p.id]))), ids = new Set(tutti.map((p) => p.id));
  // A parità di nome vale chi è iscritto alla stagione, non un omonimo del passato.
  for (const x of precedente.iscritti) { const p = tutti.find((y) => y.id === x.p); if (p) perNome.set(norma(p.nome), p.id); }
  const naz = (b) => NAZIONI[String(b ?? '').replace(/\s+\d{4}.*$/, '').trim().toLowerCase()] ?? null;
  const pilota = (x) => {
    const gia = perPagina.get(x.link) ?? perNome.get(norma(x.nome)); if (gia) return gia;
    let id = slug(x.nome); for (let n = 2; ids.has(id); n++) id = `${slug(x.nome)}-${n}`;
    ids.add(id); schede.set(id, { id, nome: x.nome, naz: naz(x.naz), nascita: null, morte: null, wikidata: null, pagina: x.link, altri: null }); perNome.set(norma(x.nome), id); if (x.link) perPagina.set(x.link, id); return id;
  };
  const case_ = new Set(base.costruttori.map((c) => c.id)), casa = (nome) => { const s = slug(nome); return !s ? null : case_.has(s) ? s : [...case_].find((c) => s.startsWith(`${c}-`)) ?? s; };
  const perLink = new Map([...base.circuiti, ...circuiti.values()].flatMap((c) => [c.nome, ...(c.link ?? [])].map((n) => [norma(n), c.id])));
  const circuito = (link, b) => { const k = norma(link); if (perLink.has(k)) return perLink.get(k); const id = slug(link); circuiti.set(id, { id, nome: link.replace(/\s*\([^)]*\)/, ''), naz: naz(b), lat: null, lon: null, link: [link] }); perLink.set(k, id); return id; };
  const nota = (x) => perPagina.get(x.link) ?? perNome.get(norma(x.nome)) ?? null; // senza creare schede
  return { pilota, nota, casa, circuito, naz, schede, circuiti };
}
const nomeProva = (serie) => (/^motorcycle grand prix of the/i.test(serie) ? serie.replace(/^motorcycle grand prix of (the )?/i, '') : serie.replace(/^\d{4} /, '').replace(/\s+(motorcycle )?grand prix$/i, '')).trim();

function calendario(testo, anno, reg, precedente) {
  const letto = P.calendario(testo, anno); if (letto.length < 10) return { calendario: precedente.calendario, completo: false };
  return { completo: true, calendario: letto.map((g) => pieno({ round: g.round, data: g.data, nome: g.serie ? nomeProva(g.serie) : precedente.calendario.find((x) => x.round === g.round)?.nome ?? g.ufficiale, ufficiale: g.ufficiale, circuito: reg.circuito(g.circuito, g.bandiera), naz: reg.naz(g.bandiera), pagina: g.pagina ?? (g.serie ? `${anno} ${g.serie}` : null) })) };
}
// Confronto riga per riga: ogni piazzato nella pagina della gara deve avere la stessa posizione nella tabella mondiale, e viceversa.
// Della sprint la tabella riporta soltanto chi prende punti.
function concordano(righe, tabella, ultimo = Infinity) {
  const a = new Map(righe.filter((r) => r.pos && r.pos <= ultimo).map((r) => [r.p, r.pos])), b = new Map(tabella.filter((r) => r.pos).map((r) => [r.p, r.pos]));
  const diversi = [...new Set([...a.keys(), ...b.keys()])].filter((p) => a.get(p) !== b.get(p)); return { ok: a.size >= 5 && !diversi.length, diversi };
}
// Dopo tre giorni una o due righe discordi non tengono ferma la gara: vale la tabella mondiale e la riga resta segnata.
const GIORNI_ATTESA = 3, MASSIMO_DISCORDI = 2;
function correggi(righe, tabella, diversi, ultimo = Infinity) {
  const t = new Map(tabella.map((x) => [x.p, x])), fuori = [], visti = new Set();
  for (const r of righe) { const vero = t.get(r.p)?.pos ?? null; if (visti.has(r.p) || (righe.filter((x) => x.p === r.p).length > 1 && r.pos !== vero)) continue; visti.add(r.p);
    fuori.push(diversi.includes(r.p) && r.pos !== vero ? pieno({ ...r, pos: vero, esito: vero ? null : 'DNF', punti: null, stato: 'discorde', letture: { en: r.pos ?? r.esito, tb: vero } }) : r); }
  for (const p of diversi) if (!visti.has(p) && t.get(p)?.pos <= ultimo) fuori.push(pieno({ p, pos: t.get(p).pos, casa: t.get(p).casa, team: t.get(p).team, stato: 'discorde', letture: { tb: t.get(p).pos } }));
  return fuori.sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99));
}

// pagine: Map titolo → { titolo, rev, testo }. Restituisce la stagione aggiornata e l'elenco di ciò che resta in attesa.
function costruisci({ base, precedente, pagine, oggi }) {
  const { anno } = precedente, st = pagine.get(titoloStagione(anno)); if (!st) throw new Error('pagina della stagione assente');
  const reg = registro(base, precedente), { calendario: cal, completo } = calendario(st.testo, anno, reg, precedente), m = P.mondiale(st.testo), attesa = [], gare = [];
  const colonne = m?.gare ?? [], corse = cal.filter((g) => g.data <= oggi), tabella = (m?.piloti ?? []).map((x) => ({ ...x, p: reg.pilota(x) }));
  for (const g of corse) {
    const gia = precedente.gare.find((x) => x.round === g.round && x.circuito === g.circuito), pag = pagine.get(g.pagina), j = colonne.findIndex((c) => c.link === g.pagina || c.link === pag?.titolo);
    // Una gara annullata ha una "C" per tutti nella tabella mondiale; la sprint del sabato può essersi corsa e i suoi punti valgono.
    const annullata = j >= 0 && tabella.filter((x) => x.caselle[j].esito === 'C').length >= 5; if (annullata) g.annullata = true;
    if (!pag) { if (gia) gare.push(gia); else if (!annullata) attesa.push({ round: g.round, motivo: 'pagina_assente' }); continue; }
    const cl = P.classifiche(pag.testo), sc = P.scheda(pag.testo), chi = (r) => ({ ...r, p: reg.pilota(r) }), nome = new Map();
    const riga = (r) => { nome.set(r.p, r); return pieno({ p: r.p, pos: r.pos, esito: r.pos ? null : r.esito, num: r.num, casa: reg.casa(r.moto), moto: r.moto, team: r.team, giri: r.giri, tempo: r.tempo, griglia: r.griglia, pitlane: r.pitlane, punti: r.punti || null }); };
    let gara = (cl.gara ?? []).map(chi).map(riga), sprint = (cl.sprint ?? []).map(chi).map(riga); const qualifica = (cl.qualifica ?? []).map(chi).map((r) => pieno({ p: r.p, pos: r.pos, q1: r.q1, q2: r.q2, griglia: r.griglia, num: r.num, casa: reg.casa(r.moto) }));
    const casella = (k) => (j < 0 ? [] : tabella.map((x) => ({ p: x.p, casa: reg.casa(x.caselle[j].moto ?? x.moto), team: x.caselle[j].team ?? x.team, pos: k === 'sprint' ? x.caselle[j].sprint : x.caselle[j].pos })));
    let vg = gara.length ? concordano(gara, casella('gara')) : null, vs = sprint.length ? concordano(sprint, casella('sprint'), R.SPRINT.length) : null;
    const vecchia = Date.parse(oggi) - Date.parse(g.data) >= GIORNI_ATTESA * 86400000, poche = (v) => v && !v.ok && v.diversi.length <= MASSIMO_DISCORDI && j >= 0 && vecchia;
    if (poche(vg)) { gara = correggi(gara, casella('gara'), vg.diversi); vg = concordano(gara, casella('gara')); }
    if (poche(vs)) { sprint = correggi(sprint, casella('sprint'), vs.diversi, R.SPRINT.length); vs = concordano(sprint, casella('sprint'), R.SPRINT.length); }
    const persona = (x) => { const id = x && reg.pilota(x); return id && nome.has(id) ? id : null; }, pole = persona(sc.pole) ?? qualifica.find((r) => r.pos === 1)?.p ?? null, veloce = persona(sc.veloce);
    const nuova = pieno({ round: g.round, round_stagione: g.round, sigla: colonne[j]?.sigla, nome: g.nome, ufficiale: g.ufficiale, data: g.data, km: sc.km, giri: Math.max(0, ...gara.map((r) => r.giri ?? 0)) || null, circuito: g.circuito, naz: g.naz, fonti: [[pag.titolo, pag.rev]], pole: pole ? { pilota: pole, tempo: sc.poleTempo } : null, veloce: veloce ? { pilota: veloce, tempo: sc.veloceTempo, giro: sc.veloceGiro } : null });
    // Le prove hanno una sola lettura: si tengono solo i tempi dei piloti già presenti nelle classifiche del weekend.
    const prove = Object.fromEntries(Object.entries(P.prove(pag.testo)).map(([k, v]) => [k, v.map((x) => [reg.nota(x), x.tempo]).filter(([p]) => p && (nome.has(p) || qualifica.some((q) => q.p === p))).sort((a, b) => a[1] - b[1])]).filter(([, v]) => v.length)); if (Object.keys(prove).length) nuova.prove = prove;
    if (annullata) { if (vs?.ok) gare.push({ ...nuova, annullata: true, gara: [], sprint, ...(qualifica.length ? { qualifica } : {}) }); else if (gia) gare.push(gia); else if (sprint.length) attesa.push({ round: g.round, motivo: 'letture_discordi', diversi: vs.diversi.slice(0, 12) }); continue; }
    // Sabato la gara manca ancora: qualifica e sprint servono già alla previsione, ma non entrano nell'archivio.
    if (vg?.ok && (!sprint.length || vs.ok)) gare.push({ ...nuova, gara, ...(sprint.length ? { sprint } : {}), ...(qualifica.length ? { qualifica } : {}) });
    else { if (gia) gare.push(gia); attesa.push(pieno({ round: g.round, motivo: !gara.length ? 'gara_non_pubblicata' : j < 0 ? 'tabella_mondiale_assente' : 'letture_discordi', diversi: [...new Set([...(vg?.diversi ?? []), ...(vs?.diversi ?? [])])].slice(0, 12), sabato: qualifica.length >= 8 ? { qualifica, sprint: vs?.ok ? sprint : [] } : null })); }
  }
  // La griglia cambia solo se la pagina è completa; chi corre una gara sola come invitato non entra tra i titolari.
  const elenco = P.iscritti(st.testo).filter((x) => !x.gare || /^all/i.test(x.gare) || !gare.length || x.gare.split(/[,–—-]/).length > 1), iscritti = elenco.length >= 18 && elenco.every((x) => x.moto) ? elenco.map((x) => pieno({ p: reg.pilota(x), nome: x.nome, naz: reg.naz(x.naz), num: x.num, team: x.team, casa: reg.casa(x.moto), modello: x.modello })) : precedente.iscritti;
  const somme = new Map(); for (const g of gare) for (const [k, t] of [['gara', R.GARA], ['sprint', R.SPRINT]]) for (const r of g[k] ?? []) somme.set(r.p, (somme.get(r.p) ?? 0) + (r.punti ?? R.punti(t, r.pos)));
  const piloti = tabella.map((x) => pieno({ p: x.p, pos: x.pos, punti: x.punti, casa: reg.casa(x.moto), team: x.team, ricalcolati: !attesa.length && Math.abs((somme.get(x.p) ?? 0) - x.punti) >= 0.01 ? somme.get(x.p) ?? 0 : null }));
  const classifica = (chi, id) => P.altraClassifica(st.testo, chi).map((x) => ({ pos: x.pos, id: id(x.nome), nome: x.nome, punti: x.punti }));
  return { completo, attesa, stagione: { ...precedente, fonte: [st.titolo, st.rev], calendario: cal, iscritti: [...new Map(iscritti.map((x) => [x.p, x])).values()], gare, piloti: gare.length ? piloti : [], costruttori: gare.length ? classifica('costruttori', reg.casa) : [], squadre: gare.length ? classifica('squadre', slug) : [], schede: [...reg.schede.values()], circuiti: [...reg.circuiti.values()] } };
}
module.exports = { titoloStagione, leggiPagine, costruisci, concordano, norma, slug, nomeProva };
