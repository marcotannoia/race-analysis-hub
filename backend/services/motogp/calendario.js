// Calendario MotoGP. Le fonti aperte danno il giorno della gara, non gli orari delle sessioni: le date sono quelle del circuito.
const D = require('./dati'), { nomeGp } = require('../../i18n/motogp');
const GIORNO = 86400000, oggiItalia = (adesso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(adesso));
const piuGiorni = (data, n) => new Date(Date.parse(data) + n * GIORNO).toISOString().slice(0, 10);
const corsa = (c, g) => c.viva.gare.some((x) => x.round === g.round);
// Una gara resta "prossima" per tutto il giorno in cui si corre, finché i risultati non sono entrati.
const daCorrere = (c, adesso = Date.now()) => c.viva.calendario.filter((g) => !g.annullata && !corsa(c, g) && g.data >= oggiItalia(adesso)).sort((a, b) => a.data.localeCompare(b.data));
const prossima = (c, adesso) => daCorrere(c, adesso)[0] ?? null;
function vista(c, g, lingua, adesso = Date.now()) {
  if (!g) return null; const oggi = oggiItalia(adesso), sabato = piuGiorni(g.data, -1), venerdi = piuGiorni(g.data, -2);
  return { anno: c.viva.anno, round: g.round, circuitoId: g.circuito, circuito: c.circuiti.get(g.circuito)?.nome ?? null, nome: nomeGp(g.nome, lingua), nomeUfficiale: g.ufficiale ?? null, paeseIso3: g.naz ?? null, data: g.data, inizioWeekend: venerdi, giornoSprint: sabato, sprint: true,
    stato: g.annullata ? 'annullata' : corsa(c, g) || g.data < oggi ? 'conclusa' : oggi >= venerdi ? 'in_corso' : 'futura', risultatiDisponibili: corsa(c, g), giorniAllaGara: Math.max(0, Math.round((Date.parse(g.data) - Date.parse(oggi)) / GIORNO)) };
}
function calendario(c, lingua, adesso = Date.now()) {
  const p = prossima(c, adesso), prima = c.viva.calendario.find((g) => !g.annullata), oggi = oggiItalia(adesso);
  return { anno: c.viva.anno, aggiornatoIl: c.viva.aggiornataIl, orariDisponibili: false, conferme: { calendario: 'pubblicato_modificabile', iscritti: c.viva.gare.length ? 'in_pista' : 'provvisorio' }, inverno: { attivo: !p || oggi < piuGiorni(prima.data, -2), giorniAllaPrimaGara: Math.max(0, Math.round((Date.parse(prima.data) - Date.parse(oggi)) / GIORNO)) }, prossimoGp: vista(c, p, lingua, adesso), gare: c.viva.calendario.map((g) => vista(c, g, lingua, adesso)),
    piloti: c.viva.iscritti.map((x) => ({ pilota: c.pilota(x.p), squadra: c.squadra(x.team), costruttore: c.casa(x.casa), moto: x.modello ?? null })) };
}
const testo = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), compatta = (d) => d.replaceAll('-', '');
function piega(riga) { const righe = []; let r = ''; for (const x of riga) { if (Buffer.byteLength(r + x) > (righe.length ? 74 : 75)) { righe.push(r); r = ''; } r += x; } return [...righe, r].join('\r\n '); }
// Eventi di un giorno intero, senza orari inventati.
function ics(c, lingua) {
  const { anno } = c.viva, quando = c.viva.aggiornataIl ?? `${anno - 1}-12-31T00:00:00Z`, righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Race Analysis Hub//MotoGP//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:MotoGP ${anno}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT12H'];
  for (const g of c.viva.calendario) for (const [tipo, data] of [['Sprint', piuGiorni(g.data, -1)], [null, g.data]]) righe.push('BEGIN:VEVENT', `UID:motogp-${anno}-${g.round}-${tipo ? 'sprint' : 'gara'}@race-analysis-hub.it`, `DTSTAMP:${new Date(quando).toISOString().replace(/[-:]|\.\d{3}/g, '')}`, `DTSTART;VALUE=DATE:${compatta(data)}`, `DTEND;VALUE=DATE:${compatta(piuGiorni(data, 1))}`, `SUMMARY:${testo(nomeGp(g.nome, lingua) + (tipo ? ` – ${tipo}` : ''))}`, `STATUS:${g.annullata ? 'CANCELLED' : 'CONFIRMED'}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  return [...righe, 'END:VCALENDAR'].map(piega).join('\r\n') + '\r\n';
}
module.exports = { GIORNO, oggiItalia, piuGiorni, daCorrere, prossima, vista, calendario, ics };
