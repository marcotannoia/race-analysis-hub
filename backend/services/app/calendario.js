// Calendario della stagione con gli orari di ogni sessione, conto alla rovescia e file per il calendario del telefono.
const BASE = require('../../data/sessioni-2027.json');
const { attuali } = require('./iscritti');
const { nomeGp, nomeSessione } = require('../../i18n/app');
const ORA = 3600000, GIORNO = 24 * ORA;
const TIPI = { 'Practice 1': 'fp1', 'Practice 2': 'fp2', 'Practice 3': 'fp3', 'Sprint Qualifying': 'qualifica_sprint', Sprint: 'sprint', Qualifying: 'qualifica', Race: 'gara' };
let dati = BASE;

const inizio = (gp, tipo) => { const s = gp.sessioni.find((x) => x.tipo === tipo); return s ? Date.parse(s.inizio) : NaN; };
const fine = (gp, tipo) => { const s = gp.sessioni.find((x) => x.tipo === tipo); return s ? Date.parse(s.fine) : NaN; };
const valide = () => dati.gare.filter((g) => !g.annullata);
const haSprint = (gp) => gp.sessioni.some((s) => s.tipo === 'sprint');
const gpPerRound = (round) => dati.gare.find((g) => g.round === round) || null;
// Un GP resta "prossimo" fino a due ore dopo la fine prevista della gara.
const prossimoGp = (adesso = Date.now()) => valide().find((g) => fine(g, 'gara') + 2 * ORA > adesso) || null;
const ultimoGp = (adesso = Date.now()) => valide().filter((g) => fine(g, 'gara') + 2 * ORA <= adesso).at(-1) || null;

// L'ultimo GP corso prima di questo: conta la data, perché una gara spostata tiene il suo numero di round.
const gpPrima = (gp) => valide().findLast((g) => inizio(g, 'gara') < inizio(gp, 'gara')) || null;
// Il giorno della gara è quello del circuito: a Las Vegas si corre il sabato sera, quando in UTC è già domenica.
const dataGara = (gp) => { const [, segno, ore, minuti] = /^([+-]?)(\d{2}):(\d{2})/.exec(gp.scartoOrario); return new Date(inizio(gp, 'gara') + (segno === '-' ? -1 : 1) * (ore * ORA + minuti * 60000)).toISOString().slice(0, 10); };

function vista(gp, lingua = 'it', adesso = Date.now()) {
  if (!gp) return null;
  const f1 = inizio(gp, 'fp1'), termine = fine(gp, 'gara');
  return { anno: dati.stagione, round: gp.round, circuitoId: gp.circuitId, nome: nomeGp(gp.circuitId, lingua), sprint: haSprint(gp),
    stato: gp.annullata ? 'annullata' : adesso >= termine ? 'conclusa' : adesso >= f1 ? 'in_corso' : 'futura', scartoOrario: gp.scartoOrario,
    sessioni: gp.sessioni.map((s) => ({ ...s, nome: nomeSessione(s.tipo, lingua), stato: adesso >= Date.parse(s.fine) ? 'conclusa' : adesso >= Date.parse(s.inizio) ? 'in_corso' : 'futura' })) };
}

function calendario(lingua = 'it', adesso = Date.now()) {
  const prossimo = prossimoGp(adesso), primo = valide()[0];
  const eventi = [...dati.test.flatMap((t) => t.giorni.map((g) => ({ tipo: 'test', round: null, circuitoId: 'bahrain', ...g }))),
    ...valide().flatMap((g) => g.sessioni.map((s) => ({ ...s, round: g.round, circuitoId: g.circuitId })))].filter((s) => Date.parse(s.fine) > adesso)
    .sort((a, b) => Date.parse(a.inizio) - Date.parse(b.inizio));
  const s = eventi[0];
  const mancano = s ? Math.max(0, Date.parse(s.inizio) - adesso) : null;
  return { anno: dati.stagione, aggiornatoIl: dati.verificatoIl, fonte: dati.fonte,
    inverno: { attivo: adesso < inizio(primo, 'fp1') || !prossimo, giorniAllaPrimaGara: adesso < inizio(primo, 'gara') ? Math.ceil((inizio(primo, 'gara') - adesso) / GIORNO) : 0, test: dati.test },
    prossimaSessione: s ? { ...s, nome: nomeSessione(s.tipo, lingua), secondiAllInizio: Math.round(mancano / 1000), inCorso: mancano === 0 } : null,
    prossimoGp: vista(prossimo, lingua, adesso), gare: dati.gare.map((g) => vista(g, lingua, adesso)),
    piloti: attuali().map((x) => ({ pilotaSlug: x.slug, scuderiaSlug: x.scuderia })) };
}

const istanteIcs = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
const testoIcs = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
// RFC 5545: righe di al massimo 75 byte, spezzate senza dividere un carattere.
function piega(riga) {
  const righe = []; let r = '';
  for (const c of riga) { if (Buffer.byteLength(r + c) > (righe.length ? 74 : 75)) { righe.push(r); r = ''; } r += c; }
  return [...righe, r].join('\r\n ');
}
function ics(lingua = 'it', { solo = null } = {}) {
  const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Race Analysis Hub//Calendario//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:Formula 1 ${dati.stagione}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT12H'];
  for (const g of dati.gare) for (const s of g.sessioni) {
    if (solo && !solo.includes(s.tipo)) continue;
    righe.push('BEGIN:VEVENT', `UID:${dati.stagione}-${g.circuitId}-${s.tipo}@race-analysis-hub.it`, `DTSTAMP:${istanteIcs(dati.verificatoIl)}`, `DTSTART:${istanteIcs(s.inizio)}`, `DTEND:${istanteIcs(s.fine)}`,
      `SUMMARY:${testoIcs(`${nomeGp(g.circuitId, lingua)} – ${nomeSessione(s.tipo, lingua)}`)}`, `STATUS:${g.annullata ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT');
  }
  return [...righe, 'END:VCALENDAR'].map(piega).join('\r\n') + '\r\n';
}

// OpenF1 a volte pubblica una fine uguale all'inizio: si usa la durata normale della sessione.
const DURATA = { gara: 2 * ORA };
const fineValida = (tipo, a, b) => new Date(Date.parse(b) > Date.parse(a) ? b : Date.parse(a) + (DURATA[tipo] || ORA)).toISOString().replace('.000', '');

// Il database restituisce i campi in un altro ordine: si confrontano i valori, non il testo.
const orari = (sessioni) => JSON.stringify(sessioni.map((s) => [s.tipo, Date.parse(s.inizio), Date.parse(s.fine)]));
// Rilegge gli orari: spostamenti e cancellazioni entrano senza toccare il codice.
function unisciSessioni(righe, base = dati, adesso = Date.now()) {
  const nuovo = structuredClone(base); let cambi = 0;
  for (const g of nuovo.gare) {
    const mie = righe.filter((r) => r.meeting_key === g.meetingKey && TIPI[r.session_name]);
    if (!mie.some((r) => TIPI[r.session_name] === 'gara') || !mie.some((r) => TIPI[r.session_name] === 'qualifica')) continue;
    const sessioni = mie.map((r) => ({ tipo: TIPI[r.session_name], inizio: new Date(r.date_start).toISOString().replace('.000', ''), fine: fineValida(TIPI[r.session_name], r.date_start, r.date_end) }))
      .sort((a, b) => a.inizio.localeCompare(b.inizio));
    const annullata = mie.some((r) => TIPI[r.session_name] === 'gara' && r.is_cancelled === true);
    if (orari(sessioni) !== orari(g.sessioni) || annullata !== g.annullata) { cambi++; g.sessioni = sessioni; g.annullata = annullata; }
  }
  nuovo.gare.sort((a, b) => inizio(a, 'gara') - inizio(b, 'gara')); // una gara spostata passa al suo posto nell'elenco
  nuovo.verificatoIl = new Date(adesso).toISOString();
  return { calendario: nuovo, cambi };
}
const imposta = (nuovo) => { if (nuovo?.stagione === BASE.stagione && nuovo.gare?.length === BASE.gare.length) dati = nuovo; };

module.exports = { ORA, GIORNO, TIPI, valide, haSprint, prossimoGp, ultimoGp, gpPerRound, gpPrima, dataGara, inizio, fine, vista, calendario, ics, unisciSessioni, imposta, corrente: () => dati, stagione: () => dati.stagione };
