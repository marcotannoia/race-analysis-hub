// Controlla i testi delle funzioni dell'app: sei lingue, nessun vuoto, stessi segnaposto e stessi numeri in ogni lingua.
const { LINGUE, FRASI, DOMANDE, FASCE_RITIRI, SESSIONI, ALTRI_GP, GLOSSARIO } = require('./app');
const GP_STORICI = require('./granPremiStorici');
const segnaposto = (s) => (s.match(/\{\w+\}/g) || []).sort().join(), numeri = (s) => (s.replace(/\{\w+\}/g, '').match(/\d+/g) || []).sort().join();

function verificaTestiApp() {
  const errori = []; let voci = 0;
  const controlla = (nome, testi) => {
    voci++;
    if (testi.length !== LINGUE.length || testi.some((t) => typeof t !== 'string' || !t.trim())) return errori.push(`${nome}: servono ${LINGUE.length} testi non vuoti`);
    testi.forEach((t, i) => { if (segnaposto(t) !== segnaposto(testi[0])) errori.push(`${nome}/${LINGUE[i]}: segnaposto diversi`); if (numeri(t) !== numeri(testi[0])) errori.push(`${nome}/${LINGUE[i]}: numeri diversi`); });
  };
  for (const [gruppo, tabella] of Object.entries({ FRASI, DOMANDE, FASCE_RITIRI, SESSIONI, ALTRI_GP })) for (const [k, testi] of Object.entries(tabella)) controlla(`${gruppo}.${k}`, testi);
  // "Indianapolis 500" è il nome inglese ufficiale: l'unico con un numero in più.
  for (const [k, testi] of Object.entries(GP_STORICI)) controlla(`GP_STORICI.${k}`, k === 'indianapolis' ? testi.map((t) => t.replace(' 500', '')) : testi);
  for (const [codice, ...testi] of GLOSSARIO) for (const [i, parte] of ['termine', 'definizione'].entries()) controlla(`GLOSSARIO.${codice}.${parte}`, testi.map((t) => t?.[i]));
  if (new Set(GLOSSARIO.map((x) => x[0])).size !== GLOSSARIO.length) errori.push('GLOSSARIO: codici ripetuti');
  return { voci, errori };
}
module.exports = { verificaTestiApp };
