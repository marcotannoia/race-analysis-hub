// Nuovi tentativi all'avvio, solo per interruzioni temporanee di PostgreSQL (per esempio un riavvio).
const CODICI = new Set([
  '57P01', '57P02', '57P03', // arresto, crash, avvio in corso
  '57014', // statement_timeout: database sovraccarico
  '53300', // troppe connessioni
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH',
]);
const MESSAGGI = /Connection terminated|timeout exceeded when trying to connect|not accepting connections|the database system is (starting up|shutting down)/i;

function transitorio(errore) {
  if (!errore) return false;
  if (CODICI.has(errore.code) || /^08/.test(errore.code || '') || MESSAGGI.test(errore.message || '')) return true;
  return Boolean(errore.errors?.some(transitorio)) || transitorio(errore.cause);
}

/** Il limite di durata è condiviso da tutte le operazioni passate alla stessa funzione. */
function creaRiprova({ durataMs = 180000, attesaMassimaMs = 15000, adesso = Date.now,
  attendi = (ms) => new Promise((r) => setTimeout(r, ms)), avvisa = console.warn } = {}) {
  const scadenza = adesso() + durataMs;
  return async function riprova(operazione) {
    for (let attesa = 1000; ; attesa = Math.min(attesa * 2, attesaMassimaMs)) {
      try { return await operazione(); }
      catch (errore) {
        if (!transitorio(errore) || adesso() + attesa > scadenza) throw errore;
        avvisa(`Database non disponibile (${errore.message}): nuovo tentativo tra ${attesa / 1000} s`);
        await attendi(attesa);
      }
    }
  };
}

module.exports = { creaRiprova, transitorio };
