// Il controllo del lunedì: dalle 6 (ora italiana) tutto viene riletto e ricalcolato per il prossimo Gran Premio.
// I passi sono quelli di sempre; qui si decide quando ripartono e si verifica che nulla sia rimasto indietro.
const cal = require('./calendario');
const ORA_ITALIANA = 6, GIORNI = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const orologio = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Rome', weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' });
const aRoma = (t) => Object.fromEntries(orologio.formatToParts(t).map((p) => [p.type, p.value]));

// L'ultimo lunedì già cominciato: dopo un fermo del server il controllo saltato si recupera al primo giro.
function settimana(adesso) {
  const r = aRoma(adesso), giorno = GIORNI.indexOf(r.weekday), indietro = giorno === 0 && Number(r.hour) < ORA_ITALIANA ? 7 : giorno;
  const lunedi = (settimane) => { const mezzanotte = Date.UTC(r.year, r.month - 1, r.day - indietro + 7 * settimane), prova = mezzanotte + ORA_ITALIANA * cal.ORA; return prova - (Number(aRoma(prova).hour) - ORA_ITALIANA) * cal.ORA; };
  const apre = lunedi(0); return { data: new Date(apre).toISOString().slice(0, 10), apre, prossimo: lunedi(1) };
}
const firmaRisultati = (i) => JSON.stringify(i.verificate), firmaMisure = (i) => JSON.stringify([i.verificate, i.misurate]);

// Una settimana nuova azzera le attese: ogni passo riparte subito, poi riprova con il suo ritmo.
function apri(s, { adesso, data }) {
  if (s.lunedi?.settimana === data) return;
  s.lunedi = { settimana: data, iniziatoIl: new Date(adesso).toISOString(), completatoIl: null, mancano: [] };
  s.calendarioProvatoIl = 0; s.previsioneProvataIl = 0; s.prospetto.provatoIl = 0; Object.assign(s.importazione, { provataIl: 0, misureProvate: {} });
}
// Che cosa non è ancora pronto per il prossimo GP. Una gara senza classifica FIA o senza giri tiene aperto il controllo.
function mancano(s, { adesso, apre, gp }) {
  const i = s.importazione, corse = cal.valide().filter((g) => cal.fine(g, 'gara') + 2 * cal.ORA <= adesso), fatto = (quando) => Date.parse(quando) >= apre;
  const prove = {
    calendario: fatto(cal.corrente().verificatoIl),
    risultati: corse.every((g) => i.verificate[g.round]) && !i.inAttesa.length,
    voti: Object.keys(i.verificate).every((r) => i.misurate[r] === i.verificate[r]),
    prospetto: fatto(s.prospetto.calcolatoIl) && s.prospetto.firma === firmaMisure(i),
    previsione: !gp || (s.gp?.round === gp.round && s.classifica.length > 0 && fatto(s.calcolataIl) && s.previsioneRisultati === firmaRisultati(i)),
  };
  return Object.keys(prove).filter((k) => !prove[k]);
}
function chiudi(s, ctx) {
  if (s.lunedi.completatoIl) return;
  s.lunedi.mancano = mancano(s, ctx); if (!s.lunedi.mancano.length) s.lunedi.completatoIl = new Date(ctx.adesso).toISOString();
}
module.exports = { settimana, firmaRisultati, firmaMisure, apri, chiudi };
