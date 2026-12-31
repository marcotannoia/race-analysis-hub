// Lettura delle pagine di Wikipedia (CC BY-SA 4.0) della stagione MotoGP in corso: calendario, tabella mondiale e classifiche delle gare.
// Stesse regole di backend/scripts/motogp/estrai.py, limitate al formato usato dal 2023; la parità è verificata nei test.
const ESITI = { ret: 'DNF', dnf: 'DNF', nc: 'NC', dnq: 'DNQ', dns: 'DNS', dsq: 'DSQ', dq: 'DSQ', wd: 'WD', ex: 'EX', exc: 'EX', c: 'C', dnp: 'DNP', inj: 'DNS', otl: 'NC' };
const INVOLUCRI = 'nowrap|small|smaller|big|nobold|center|left|right|sup|sub|tooltip|abbr|abbreviation|nobr|no wrap|strong|bold', COLLEGAMENTO = '\\[\\[[^\\[\\]{}]*\\]\\]';
const RE_INVOLUCRI = new RegExp(`\\{\\{\\s*(?:${INVOLUCRI})\\s*\\|(?:\\s*(?:align|style)\\s*=\\s*"[^"{}|]*"\\s*\\|)?((?:${COLLEGAMENTO}|[^{}|])*)[^{}]*\\}\\}`, 'gi');
const ENTITA = { amp: '&', nbsp: ' ', ndash: '–', mdash: '—', quot: '"', lt: '<', gt: '>', thinsp: ' ' };
const intero = (s) => { const m = /^\d+/.exec(String(s ?? '').replace(/ /g, '')); return m ? Number(m[0]) : null; };
const numero = (s) => { const m = /\d+(?:[.,]\d+)?/.exec(String(s ?? '').replace('½', '.5')); return m ? Number(m[0].replace(',', '.')) : null; };

function togliModelli(t, nomi) {
  const cerca = new RegExp(`\\{\\{\\s*(?:${nomi})\\s*(?=[|}])`, 'gi'); let out = '', i = 0, m;
  while ((cerca.lastIndex = i, m = cerca.exec(t))) {
    out += t.slice(i, m.index); let p = 0, j = m.index;
    while (j < t.length) { if (t.startsWith('{{', j)) { p++; j += 2; } else if (t.startsWith('}}', j)) { p--; j += 2; if (!p) break; } else j++; }
    i = j;
  }
  return out + t.slice(i);
}
function pulisci(t) {
  t = t.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^<>]*\/\s*>/gi, '').replace(/<ref\b[\s\S]*?<\/ref\s*>/gi, '');
  t = togliModelli(t, 'efn|refn|note|ref label|cite[^|}]*|citation needed|cn|small note|notetag|dagger|double-dagger');
  t = t.replace(/\{\{\s*(?:flag ?icon|flagicon image|flagcountry|flag|flagu|flagdeco|flagathlete)\s*\|\s*([^|{}]*)[^{}]*\}\}/gi, (_, x) => `⟦${x.trim()}⟧`);
  for (let k = 0; k < 4; k++) t = t.replace(RE_INVOLUCRI, '$1').replace(/\{\{\s*(?:sort|hs)\s*\|([^{}|]*)\|([^{}|]*)[^{}]*\}\}/gi, '$2').replace(/\{\{\s*(?:n\/a|na|dunno|nil|—|ndash|mdash|snd)\s*(?:\|[^{}]*)?\}\}/gi, '—').replace(/\{\{\s*0+\s*(?:\|[^{}]*)?\}\}/g, '');
  return t;
}
function testo(r) {
  return r.replace(/\[\[(?:File|Image):[^\]]*\]\]/g, '').replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1').replace(/⟦.*?⟧/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[https?:\/\/\S+ ?([^\]]*)\]/g, '$1').replace(/&(#\d+|[a-z]+);/gi, (x, e) => (e[0] === '#' ? String.fromCodePoint(Number(e.slice(1))) : ENTITA[e.toLowerCase()] ?? x)).replace(/'{2,}/g, '').replace(/\s+/g, ' ').trim();
}
const collegamento = (raw) => { const m = /\[\[(?!File:|Image:)([^\]|]+)(?:\|[^\]]*)?\]\]/.exec(raw); return m ? m[1].split('#')[0].trim().replace(/_/g, ' ') : null; };
const cella = (testa, attr, raw) => ({ testa, attr, raw: raw.trim(), get testo() { return testo(this.raw); }, get link() { return collegamento(this.raw); }, get bandiera() { return /⟦(.*?)⟧/.exec(this.raw)?.[1] ?? null; } });

// Divide fuori da collegamenti e modelli.
function spezza(s, separatori) {
  const out = []; let p = 0, a = 0, i = 0;
  while (i < s.length) {
    const d = s.slice(i, i + 2);
    if (d === '[[' || d === '{{') { p++; i += 2; } else if (d === ']]' || d === '}}') { p--; i += 2; } else if (p <= 0 && separatori.includes(d)) { out.push(s.slice(a, i)); i += 2; a = i; } else i++;
  }
  return [...out, s.slice(a)];
}
function attributi(c) {
  let p = 0, i = 0;
  while (i < c.length) { const d = c.slice(i, i + 2); if (d === '[[' || d === '{{') { p++; i += 2; } else if (d === ']]' || d === '}}') { p--; i += 2; } else if (c[i] === '|' && p <= 0) return [c.slice(0, i), c.slice(i + 1)]; else i++; }
  return ['', c];
}
// Tabelle con le celle già distribuite su righe e colonne, e il percorso dei titoli in cui si trovano.
function tabelle(t) {
  const pila = [], out = [], titoli = []; let percorso = [], n = 0;
  for (const l of t.split('\n')) {
    const s = l.trim().replace(/^[:\s]+/, ''), h = /^(=+) *(.*?) *\1$/.exec(l.trim());
    if (h) { while (titoli.length && titoli.at(-1)[0] >= h[1].length) titoli.pop(); titoli.push([h[1].length, testo(h[2])]); percorso = titoli.map((x) => x[1]); }
    if (s.startsWith('{|')) pila.push({ n: n++, percorso, righe: [] });
    else if (s.startsWith('|}') && !s.startsWith('|}}') && pila.length) out.push(pila.pop());
    else if (pila.length) pila.at(-1).righe.push(l);
  }
  return [...out, ...pila].sort((a, b) => a.n - b.n).map((x) => ({ percorso: x.percorso, griglia: griglia(x.righe) }));
}
function griglia(righe) {
  const R = [], conta = (v, x) => v.reduce((s, r) => s + r.split(x).length - 1, 0); let corrente = [], ultima = null, buf = [];
  const nuova = () => { if (corrente.length) R.push(corrente); corrente = []; };
  for (const l of righe) {
    const s = l.trim(), aperta = buf.length && conta(buf, '{{') > conta(buf, '}}'); buf.push(l);
    if (aperta) continue;
    if (s.startsWith('|-') || s.startsWith('|+')) { nuova(); ultima = null; } else if ('|!'.includes(s[0] ?? '-') && !s.startsWith('|}}')) {
      const testa = s[0] === '!';
      for (const c of spezza(s.slice(1), testa ? ['||', '!!'] : ['||'])) { const [a, b] = attributi(c); ultima = cella(testa, a, b); corrente.push(ultima); }
    } else if (ultima) ultima.raw += `\n${l}`;
    buf = [];
  }
  nuova();
  const G = [], sospese = new Map(), quante = (attr, k) => Number(new RegExp(`${k}\\s*=\\s*"?\\s*(\\d+)`, 'i').exec(attr)?.[1] ?? 1);
  for (const r of R) {
    const g = []; let c = 0, i = 0;
    for (;;) {
      const s = sospese.get(c);
      if (s?.n > 0) { g.push(s.x); s.n--; c++; continue; }
      const x = r[i++];
      if (!x) { if ([...sospese].some(([k, v]) => k > c && v.n > 0)) { g.push(cella(false, '', '')); c++; continue; } break; }
      const rs = quante(x.attr, 'rowspan');
      for (let k = quante(x.attr, 'colspan'); k > 0; k--) { g.push(x); if (rs > 1) sospese.set(c, { x, n: rs - 1 }); c++; }
    }
    if (g.length) G.push(g);
  }
  return G;
}

const CLASSI = /moto ?gp|moto ?[23e]\b|\b(?:125|250|350|500) ?cc/i, minuscolo = (c) => c.testo.toLowerCase().replace(/^[ .]+|[ .]+$/g, '');
// Vero se il titolo più interno che nomina una classe nomina la MotoGP; null se nessun titolo parla di classi.
const regina = (p) => { const x = [...p].reverse().find((t) => CLASSI.test(t)); return x ? /moto ?gp/i.test(x) && !/moto ?[23e]\b/i.test(x) : null; };
const persona = (c) => ({ link: c.link, nome: c.testo.replace(/\s*[[(†‡#*].*$/, '').replace(/^[ .,*†‡]+|[ .,*†‡]+$/g, ''), naz: c.bandiera });
function tempoMs(s) {
  const m = /^(?:(\d+)[:.'])?(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(String(s).trim()); if (!m || !(m[1] || m[3])) return null;
  return (Number(m[1] || 0) * 60 + Number(m[2])) * 1000 + Number((m[3] || '0').padEnd(3, '0'));
}
const COLONNE = { pos: 'pos', position: 'pos', place: 'pos', no: 'num', number: 'num', rider: 'pilota', biker: 'pilota', team: 'team', manufacturer: 'moto', constructor: 'moto', bike: 'moto', motorcycle: 'moto', laps: 'giri', 'time/retired': 'tempo', time: 'tempo', grid: 'griglia', 'final grid': 'griglia', points: 'punti', pts: 'punti', q1: 'q1', q2: 'q2' };
const colonne = (riga) => { const n = {}; riga.forEach((c, i) => { const h = minuscolo(c), k = Object.hasOwn(COLONNE, h) ? COLONNE[h] : null; if (k && !(k in n)) n[k] = i; }); return n; };

// Pagina di una gara: { gara, sprint, qualifica }.
function classifiche(wikitesto) {
  const fuori = {};
  for (const { percorso, griglia: G } of tabelle(pulisci(wikitesto))) {
    const tutto = percorso.join(' / ').toLowerCase(), r = regina(percorso);
    if (G.length < 4 || tutto.includes('standings') || r === false) continue;
    let inizio = G.slice(0, 3).findIndex((g) => 'pilota' in colonne(g)); if (inizio < 0) continue;
    const c = colonne(G[inizio]), sotto = G[inizio + 1] ? colonne(G[inizio + 1]) : {};
    if ('q1' in sotto) { c.q1 = sotto.q1; c.q2 = sotto.q2; inizio++; }
    const q = 'q1' in c || 'q2' in c; if (!q && (!('punti' in c) || tutto.includes('practice'))) continue;
    const tipo = q ? 'qualifica' : percorso.slice(-2).some((x) => /sprint/i.test(x)) ? 'sprint' : 'gara'; if (fuori[tipo]) continue;
    const righe = G.slice(inizio + 1), bandiere = (k) => righe.filter((g) => g[c[k]]?.bandiera).length;
    if ('team' in c && !bandiere('pilota') && bandiere('team') > 3) [c.pilota, c.team] = [c.team, c.pilota];
    const out = [];
    for (const g of righe) {
      const p = g[c.pilota]; if (!p || (p === g[c.pos ?? 0] && (c.pos ?? 0) !== c.pilota)) continue;
      const v = (k) => (k in c ? g[c[k]]?.testo ?? '' : ''), x = persona(p); if (!x.nome || (!x.link && /^(fastest|pole|sources?|notes?|rider|ot)/i.test(x.nome))) continue;
      const pt = v('pos').toLowerCase().replace(/^[ .]+|[ .]+$/g, ''), pos = intero(pt);
      Object.assign(x, { pos, esito: pos ? null : ESITI[pt.replace(/[^a-z]/g, '')] ?? (pt.toUpperCase().slice(0, 4) || null), num: intero(v('num')), moto: v('moto') || null, team: v('team') || null, griglia: intero(v('griglia')) });
      if (q) Object.assign(x, { q1: tempoMs(v('q1')), q2: tempoMs(v('q2')) }); else Object.assign(x, { giri: intero(v('giri')), tempo: v('tempo') || null, punti: numero(v('punti')) ?? 0, pitlane: /pit|pl\b/i.test(v('griglia')) });
      out.push(x);
    }
    if (out.length >= 3) fuori[tipo] = out;
  }
  return fuori;
}

// Prove, warm-up e, dal 2027, qualifica sprint del venerdì: { fp1, pr, fp2, fp3, sq, warmup: [{ link, nome, tempo }] }. La sessione è quella del documento citato nella testata.
const SESSIONI = { FP1: 'fp1', P1: 'fp1', P2: 'pr', PR: 'pr', FP: 'fp2', FP2: 'fp2', FP3: 'fp3', SQ: 'sq', SPQ: 'sq', WUP: 'warmup' };
function prove(wikitesto) {
  const fuori = {}, sessione = (c, s) => {
    const sigla = SESSIONI[/\/MotoGP\/([A-Z]+\d?)\//.exec(c.raw)?.[1]], t = c.raw.toLowerCase(); if (sigla) return sigla;
    if (/\bf?p1\b/.test(t)) return 'fp1'; if (/\bf?p2\b/.test(t)) return s.includes('free practice') ? 'fp2' : 'pr';
    if (/\bf?p3\b/.test(t)) return 'fp3'; if (/sprint qualif/.test(s)) return /\b(time|sq)\b/.test(t) ? 'sq' : null;
    return !t.includes('time result') ? null : s.includes('warm') ? 'warmup' : /\/ practice( session)?$/.test(s) ? 'pr' : 'fp2';
  };
  for (const { percorso, griglia: G } of tabelle(pulisci(wikitesto))) {
    const s = percorso.join(' / ').toLowerCase(); if (!/practice|warm|sprint qualif/.test(s) || /moto ?[23e]\b/.test(s)) continue;
    const chi = (g) => g.findIndex((c) => ['biker', 'rider'].includes(minuscolo(c))), prima = G.slice(0, 4).findIndex((g) => chi(g) >= 0); if (prima < 0) continue;
    const j = chi(G[prima]), per = new Map(); let inizio = prima;
    for (let k = prima; k < Math.min(prima + 3, G.length) && chi(G[k]) >= 0; k++) { inizio = k; G[k].forEach((c, i) => { const x = sessione(c, s); if (x && (!per.has(i) || /\/MotoGP\//.test(c.raw))) per.set(i, x); }); }
    for (const g of G.slice(inizio + 1)) for (const [i, k] of per) { const x = g[j] && persona(g[j]), tempo = tempoMs((g[i]?.testo ?? '').replace(/[^\d:.]/g, '')); if (x?.nome && tempo > 60000 && !(fuori[k] ??= []).some((y) => y.nome === x.nome)) fuori[k].push({ ...x, tempo }); }
  }
  return fuori;
}

// Tabella mondiale: gare in ordine e, per pilota, punti e casella di ogni gara (gara e, in apice, sprint).
function mondiale(wikitesto) {
  for (const { percorso, griglia: G } of tabelle(pulisci(wikitesto))) {
    if (G.length < 8 || G[0].length < 8 || regina(percorso) === false) continue;
    const h = G[0].map(minuscolo); if (!h.slice(0, 3).includes('rider') || !['pos', 'place', 'position'].includes(h[0])) continue;
    const dove = (...nomi) => h.findIndex((x) => nomi.includes(x)), iP = h.indexOf('rider'), iM = dove('bike', 'machine', 'constructor', 'manufacturer'), iT = dove('team'), iPt = dove('pts', 'points');
    const gare = G[0].map((c, i) => ({ i, sigla: c.testo, link: c.link })).filter((g) => g.i > 1 && ![iP, iM, iT, iPt].includes(g.i) && /^[A-Z][A-Za-z0-9]{1,3}$/.test(g.sigla)), piloti = []; let prima = null;
    for (const g of G.slice(1)) {
      const p = g[iP]; if (!p?.testo || g.length < h.length - 1 || /^(rider$|sources?\b|notes?\b)/i.test(p.testo)) continue;
      const caselle = gare.map(({ i }) => { const raw = (g[i]?.raw ?? '').replace(/<br\s*\/?>/g, ' '), apice = testo([...raw.matchAll(/<sup>([\s\S]*?)<\/sup>/g)].map((m) => m[1]).join(' ')), b = testo(raw.replace(/<sup>[\s\S]*?<\/sup>/g, '')).replace(/^[ .*†‡]+|[ .*†‡]+$/g, ''), pos = intero(b);
        return { cella: g[i], pos, esito: pos || !b ? null : ESITI[b.toLowerCase().replace(/[^a-z]/g, '')] ?? b.toUpperCase().slice(0, 4), pole: apice.includes('P'), veloce: apice.includes('F'), sprint: Number(/\d+/.exec(apice)?.[0]) || null }; });
      const riga = { ...persona(p), moto: g[iM]?.testo ?? null, team: g[iT]?.testo ?? null };
      if (prima && p === prima.cella) { caselle.forEach((c, j) => { if (c.cella !== prima.caselle[j].cella && (c.pos || c.esito)) prima.caselle[j] = { ...c, moto: riga.moto, team: riga.team }; }); continue; }
      prima = { cella: p, ...riga, pos: intero(g[0].testo), punti: numero(g[iPt]?.testo) ?? 0, caselle }; piloti.push(prima);
    }
    return { gare: gare.map(({ sigla, link }) => ({ sigla, link })), piloti: piloti.map(({ cella: _c, caselle, ...x }) => ({ ...x, caselle: caselle.map(({ cella: _d, ...c }) => c) })) };
  }
  return null;
}

const MESI = Object.fromEntries('january february march april may june july august september october november december'.split(' ').map((m, i) => [m, i + 1]));
function dataIso(s, anno) {
  const m = [...s.replace(/(\d)(st|nd|rd|th)\b/g, '$1').matchAll(/(\d{1,2})\s+([A-Z][a-z]+)/g)].filter((x) => MESI[x[2].toLowerCase()]).at(-1);
  return m ? `${anno}-${String(MESI[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}
function calendario(wikitesto, anno) {
  const per = new Map();
  for (const { griglia: G } of tabelle(pulisci(wikitesto))) {
    if (G.length < 4) continue;
    const h = G[0].map(minuscolo), ip = h.findIndex((x) => ['grand prix', 'race'].includes(x)), ic = h.findIndex((x) => ['circuit', 'location'].includes(x)), id = h.indexOf('date'), ir = h.indexOf('report');
    if (!['round', 'rnd', 'no'].includes(h[0]) || ip < 0 || id < 0) continue;
    for (const g of G.slice(1)) {
      const round = intero(g[0].testo); if (!round || !g[ip]) continue;
      const r = per.get(round) ?? { round }; per.set(round, r);
      if (ic >= 0) { r.data ??= dataIso(g[id]?.testo ?? '', anno); r.ufficiale ??= g[ip].testo.replace(/[ †‡*]+$/, ''); r.circuito ??= g[ic]?.link ?? g[ic]?.testo ?? null; }
      r.serie ??= g[ip].link; r.bandiera ??= g[ip].bandiera; if (ir >= 0) r.pagina ??= g[ir]?.link ?? null;
    }
  }
  return [...per.values()].filter((r) => r.data && r.circuito).sort((a, b) => a.round - b.round);
}
function altraClassifica(wikitesto, chi) {
  const nomi = chi === 'costruttori' ? ['constructor', 'manufacturer'] : ['team'];
  for (const { percorso, griglia: G } of tabelle(pulisci(wikitesto))) {
    if (G.length < 4 || G[0].length < 3) continue;
    const h = G[0].map(minuscolo), ip = h.findLastIndex((x) => ['pts', 'points'].includes(x)); if (!['pos', 'position', 'place'].includes(h[0]) || !nomi.includes(h[1]) || regina(percorso) === false || ip < 0) continue;
    const visti = new Set(), out = []; let ultimo = null;
    for (const g of G.slice(1)) { if (g.length < 3 || visti.has(g[1]) || !g[1].testo || nomi.includes(g[1].testo.toLowerCase()) || /^(sources?|notes?)\b/i.test(g[1].testo)) continue; visti.add(g[1]); ultimo = intero(g[0].testo) ?? ultimo; out.push({ pos: ultimo, nome: g[1].testo.replace(/\s*[†‡*]+$/, ''), punti: numero((g.length > ip ? g[ip] : g.at(-1)).testo.replace(/\(.*?\)/g, '')) ?? 0 }); }
    if (out.length) return out;
  }
  return [];
}
// Squadre e piloti iscritti; due squadre nella stessa cella valgono una per pilota.
function iscritti(wikitesto) {
  for (const { percorso, griglia: G } of tabelle(pulisci(wikitesto))) {
    const i = G.slice(0, 3).findIndex((g) => { const h = g.map(minuscolo); return h.includes('team') && h.includes('rider') && h.includes('constructor'); });
    if (i < 0 || G.length < 8 || regina(percorso) === false) continue;
    const h = G[i].map(minuscolo), k = (n) => h.indexOf(n), iN = h.findIndex((x) => x.startsWith('no')), iP = k('rider'), iT = k('team'), iG = k('rounds'), righe = G.slice(i + 1).filter((g) => g[iP]?.testo && g[0] !== g[iP] && g[iP].testo.toLowerCase() !== 'rider'), out = [], visti = new Map();
    for (const g of righe) {
      const pezzi = (g[iT]?.raw ?? '').split(/<br\s*\/?>/i).map(testo).filter(Boolean), insieme = new Set(righe.filter((x) => x[iT] === g[iT]).map((x) => x[iP])).size, n = visti.get(g[iT]) ?? 0; visti.set(g[iT], n + 1);
      out.push({ ...persona(g[iP]), team: pezzi.length > 1 && insieme === pezzi.length ? pezzi[n] : g[iT]?.testo ?? null, moto: g[k('constructor')]?.testo ?? null, modello: k('motorcycle') < 0 ? null : g[k('motorcycle')]?.testo ?? null, num: iN < 0 ? null : intero(g[iN]?.testo), gare: iG < 0 ? null : g[iG]?.testo ?? null });
    }
    if (out.length) return out;
  }
  return [];
}
// Riquadro della pagina gara: lunghezza, pole e giro veloce della MotoGP.
function scheda(wikitesto) {
  const t = pulisci(wikitesto), i = t.indexOf('{{Infobox'); if (i < 0) return {};
  const campi = {}; for (const m of t.slice(i, i + 12000).matchAll(/\n\s*\|\s*\|?\s*([A-Za-z_ ]+?(?:_[0-9A-Za-z]+)*)\s*=[ \t]*([^\n]*)/g)) campi[m[1].trim().replace(/ /g, '_')] ??= m[2].trim();
  const chi = (k) => { const v = campi[`${k}_Rider_MotoGP`] ?? ''; return testo(v) ? { link: collegamento(v), nome: testo(v) } : null; }, tempo = (k) => tempoMs(testo(campi[`${k}_Time_MotoGP`] ?? '').split(' ')[0]);
  return { km: numero(campi.Course_km), pole: chi('Pole'), poleTempo: tempo('Pole'), veloce: chi('Fast'), veloceTempo: tempo('Fast'), veloceGiro: Number(/lap (\d+)/i.exec(campi.Fast_Time_MotoGP ?? '')?.[1]) || null };
}
module.exports = { pulisci, tabelle, classifiche, prove, mondiale, calendario, altraClassifica, iscritti, scheda, tempoMs };
