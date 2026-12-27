class ErroreApp extends Error { constructor(stato, codice) { super(codice); this.stato = stato; this.codice = codice; } }
module.exports = { ErroreApp };
