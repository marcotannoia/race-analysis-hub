// Riconosce da solo i sostituti: confronta gli iscritti con i piloti visti da OpenF1 nelle sessioni del weekend.
const dati = require('./dati'), cal = require('./calendario'), iscritti = require('./iscritti');
const { leggiJson, API } = require('../qualificaGp');
const { semplice } = require('./penalitaWeb');
const SQUADRE = [[/red bull racing/i, 'red_bull'], [/racing bulls/i, 'rb'], [/mclaren/i, 'mclaren'], [/ferrari/i, 'ferrari'], [/mercedes/i, 'mercedes'], [/aston martin/i, 'aston_martin'], [/alpine/i, 'alpine'], [/williams/i, 'williams'], [/haas/i, 'haas'], [/audi/i, 'audi'], [/cadillac/i, 'cadillac']];
const parole = (s) => semplice(s || '').split(/[^a-z]+/).filter(Boolean);

// Stesso cognome non basta (Charles e Arthur Leclerc): serve anche il nome, che può essere abbreviato, o il numero.
const stessaPersona = (riga, p) => parole(riga.last_name).join() === parole(p.cognome).join() && (parole(riga.first_name).some((x) => parole(p.nome).some((y) => x.slice(0, 3) === y.slice(0, 3))) || Number(p.numero) === riga.driver_number);
function riconosci(riga, piloti) {
  const trovati = iscritti.STAGIONE.map((x) => piloti.get(x.id)).filter((p) => p && stessaPersona(riga, p)), noti = trovati.length ? trovati : [...piloti.values()].filter((p) => stessaPersona(riga, p));
  if (noti.length > 1) return null;
  const [p] = noti, id = p?.id ?? parole(riga.full_name).join('-'); // un esordiente non è ancora in archivio: F1DB usa nome-cognome
  return id && { id, slug: iscritti.STAGIONE.find((x) => x.id === id)?.slug ?? p?.slug ?? id, nome: p?.nome_catalogo ?? p?.nome ?? `${riga.first_name} ${riga.last_name}`, codice: riga.name_acronym, numero: riga.driver_number };
}
const squadra = (riga) => SQUADRE.find(([nome]) => nome.test(riga.team_name))?.[1];
// Restituisce null quando l'elenco letto non è affidabile; altrimenti { iscritti }, a sua volta null se corrono i titolari.
function confronta(righe, piloti) {
  const letti = righe.map((r) => { const chi = riconosci(r, piloti), scuderia = squadra(r); return chi && scuderia ? { ...chi, scuderia } : null; });
  if (letti.length < 18 || letti.includes(null) || new Set(letti.map((x) => x.id)).size !== letti.length || [...Map.groupBy(letti, (x) => x.scuderia).values()].some((v) => v.length > 2)) return null;
  // Chi non è sceso in pista e non ha un sostituto resta iscritto.
  for (const x of iscritti.STAGIONE) if (!letti.some((y) => y.id === x.id) && letti.filter((y) => y.scuderia === x.scuderia).length < 2) { const p = piloti.get(x.id); letti.push({ id: x.id, slug: x.slug, nome: p?.nome_catalogo ?? p?.nome ?? x.slug, codice: p?.codice ?? null, numero: p?.numero ?? null, scuderia: x.scuderia }); }
  return { iscritti: iscritti.uguali(letti, null) ? null : letti.sort((a, b) => a.slug.localeCompare(b.slug)) };
}
// Nella prima libera girano spesso giovani al posto dei titolari: contano solo le sessioni successive.
async function leggiIscritti(gp, viste, { leggi = leggiJson, sessioni } = {}) {
  const ultima = gp.sessioni.slice(0, viste).findLast((s) => s.tipo !== 'fp1'); if (!ultima) return null;
  const sessione = (await sessioni(cal.stagione())).find((r) => r.meeting_key === gp.meetingKey && cal.TIPI[r.session_name] === ultima.tipo); if (!sessione) return null;
  return confronta(await leggi(`${API}/drivers?session_key=${sessione.session_key}`), (await dati.anagrafica()).piloti);
}
module.exports = { riconosci, squadra, confronta, leggiIscritti };
