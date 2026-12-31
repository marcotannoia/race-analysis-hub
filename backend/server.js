const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, ".env"), quiet: true });

const app = require("./app");
const collegaDatabase = require("./config/database");
const ambiente = require("./config/ambiente");
const { avviaMonitorPenalitaFia } = require("./services/penalitaFia");
const { creaRiprova } = require("./utils/riprovaDatabase");

async function avviaServer() {
  try {
    // Un riavvio del database durante l'avvio non deve far fallire la pubblicazione.
    const riprova = creaRiprova();
    await riprova(collegaDatabase);
    if (collegaDatabase.usaPostgres()) await riprova(() => require('./services/runtimeF1db').caricaRuntime(collegaDatabase.getPool(),true));
    await riprova(() => require('./routes/admin').ricaricaMeteoGare()).catch((e) => console.error('Meteo gare non ricaricato:', e.message));
    await riprova(() => require('./services/modificheDashboard').ricaricaModifiche()).catch((e) => console.error('Modifiche dashboard non ricaricate:', e.message));
    await riprova(() => require('./services/qualificaGp').ricaricaQualifica()).catch((e) => console.error('Qualifica non ricaricata:', e.message));
    if (!collegaDatabase.usaPostgres()) {
      await require("./services/aggiornamentoSingaporeConcluso").applicaAggiornamentoSingapore();
    }

    if (collegaDatabase.usaPostgres()) await riprova(() => require('./services/app/stato').ricarica()).catch((e) => console.error('Stato app non ricaricato:', e.message));

    const server = app.listen(ambiente.porta, ambiente.host, () => {
      console.log(`Server avviato su ${ambiente.host}:${ambiente.porta}`);
    });

    server.requestTimeout = 60000;
    server.headersTimeout = 65000;
    server.keepAliveTimeout = 5000;

    const fermaMonitorPenalita = ambiente.monitorFiaAbilitato
      ? avviaMonitorPenalitaFia() : () => {};
    const fermaMonitorAggiornamenti = ambiente.monitorFiaAbilitato
      ? require('./services/aggiornamentiFia').avviaMonitorAggiornamentiFia() : () => {};
    const fermaAggiornamentoGp = require('./services/aggiornamentoAutomaticoGp').avviaAggiornamentoAutomaticoGp();
    const fermaAggiornamentoQualifica = require('./services/qualificaGp').avviaAggiornamentoQualifica();
    const fermaAutomazioneApp = require('./services/app/automazione').avviaAutomazioneApp({
      // Previsioni e risultati nuovi compaiono anche in home, schede e classifiche, che hanno una memoria propria.
      alCambio: () => { require('./relational/funzioniApp').svuotaCache(); require('./middleware/cacheApiV1').svuota(); },
    });
    const fermaAutomazioneMotogp = require('./services/motogp/aggiorna').avviaAutomazioneMotogp({ alCambio: () => require('./relational/funzioniMotogp').svuotaCache() });

    server.on("error", (errore) => {
      console.error("Impossibile avviare il server:", errore.message);
      process.exit(1);
    });

    let chiusuraInCorso = false;

    async function arrestaServer(segnale) {
      if (chiusuraInCorso) {
        return;
      }

      chiusuraInCorso = true;
      fermaMonitorPenalita();
      fermaMonitorAggiornamenti();
      fermaAggiornamentoGp();
      fermaAggiornamentoQualifica();
      fermaAutomazioneApp();
      fermaAutomazioneMotogp();
      console.log(`Arresto del server richiesto da ${segnale}`);

      const arrestoForzato = setTimeout(() => process.exit(1), 10000);
      arrestoForzato.unref();

      server.close(async () => {
        await collegaDatabase.chiudiDatabase();
        clearTimeout(arrestoForzato);
        process.exit(0);
      });
    }

    process.on("SIGTERM", () => arrestaServer("SIGTERM"));
    process.on("SIGINT", () => arrestaServer("SIGINT"));
  } catch (errore) {
    console.error("Impossibile avviare il server:", errore.message);
    process.exit(1);
  }
}

avviaServer();
