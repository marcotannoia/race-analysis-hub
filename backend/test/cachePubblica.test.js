const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const cachePubblica = require("../middleware/cachePubblica");

async function conServer(app, funzione) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((risolvi) => server.once("listening", risolvi));

  try {
    const indirizzo = server.address();
    await funzione(`http://127.0.0.1:${indirizzo.port}`);
  } finally {
    await new Promise((risolvi, rifiuta) => {
      server.close((errore) => (errore ? rifiuta(errore) : risolvi()));
    });
  }
}

test("la cache condivide una sola elaborazione tra richieste simultanee", async () => {
  const app = express();
  let elaborazioni = 0;

  app.use((richiesta, risposta, next) => {
    risposta.locals.lingua = richiesta.query.lingua || "it";
    next();
  });
  app.use(
    "/api/v1",
    cachePubblica({
      secondiBrowser: 60,
      secondiCondivisi: 300,
      massimoVoci: 50,
    }),
  );
  app.get("/api/v1/dati", async (richiesta, risposta) => {
    elaborazioni += 1;
    await new Promise((risolvi) => setTimeout(risolvi, 30));
    risposta.json({ lingua: risposta.locals.lingua, valore: 42 });
  });

  await conServer(app, async (baseUrl) => {
    const risposte = await Promise.all(
      Array.from({ length: 20 }, () =>
        fetch(`${baseUrl}/api/v1/dati?lingua=it`),
      ),
    );
    const corpi = await Promise.all(risposte.map((risposta) => risposta.json()));

    assert.equal(elaborazioni, 1);
    assert.ok(corpi.every((corpo) => corpo.valore === 42));
    assert.ok(
      risposte.every((risposta) =>
        ["MISS", "COALESCED", "HIT"].includes(
          risposta.headers.get("x-app-cache"),
        ),
      ),
    );

    const cacheIt = await fetch(`${baseUrl}/api/v1/dati?lingua=it`);
    assert.equal(cacheIt.headers.get("x-app-cache"), "HIT");

    const cacheEn = await fetch(`${baseUrl}/api/v1/dati?lingua=en`);
    assert.equal(cacheEn.headers.get("x-app-cache"), "MISS");
    assert.equal(elaborazioni, 2);

    const italianoPredefinito = await fetch(`${baseUrl}/api/v1/dati`);
    assert.equal(italianoPredefinito.headers.get("x-app-cache"), "HIT");
    assert.equal(elaborazioni, 2);
  });
});

test("la cache supporta la rivalidazione condizionale tramite ETag", async () => {
  const app = express();

  app.use((richiesta, risposta, next) => {
    risposta.locals.lingua = "it";
    next();
  });
  app.use("/api/v1", cachePubblica());
  app.get("/api/v1/dati", (richiesta, risposta) => {
    risposta.json({ valore: 42 });
  });

  await conServer(app, async (baseUrl) => {
    const prima = await fetch(`${baseUrl}/api/v1/dati`);
    const etag = prima.headers.get("etag");
    assert.ok(etag);

    const rivalidata = await fetch(`${baseUrl}/api/v1/dati`, {
      headers: { "If-None-Match": etag },
    });

    assert.equal(rivalidata.status, 304);
    assert.equal(await rivalidata.text(), "");
    assert.equal(rivalidata.headers.get("etag"), etag);
  });
});

test("la cache non conserva risposte di errore", async () => {
  const app = express();
  let elaborazioni = 0;

  app.use("/api/v1", cachePubblica());
  app.get("/api/v1/errore", (richiesta, risposta) => {
    elaborazioni += 1;
    risposta.status(503).json({ errore: true });
  });

  await conServer(app, async (baseUrl) => {
    const prima = await fetch(`${baseUrl}/api/v1/errore`);
    const seconda = await fetch(`${baseUrl}/api/v1/errore`);

    assert.equal(prima.headers.get("cache-control"), "no-store");
    assert.equal(seconda.headers.get("cache-control"), "no-store");
    assert.equal(elaborazioni, 2);
  });
});

test("le previsioni usano una cache breve e rileggono i dati aggiornati", async () => {
  const app = express();
  let versione = 1;
  app.use("/api/v1", cachePubblica({
    secondiBrowser: 60,
    secondiCondivisi: 300,
    percorsiDinamici: ["/previsioni/piloti"],
    secondiBrowserDinamici: 0,
    secondiCondivisiDinamici: 0.05,
  }));
  app.get("/api/v1/previsioni/piloti", (_richiesta, risposta) => risposta.json({ versione }));

  await conServer(app, async (baseUrl) => {
    const url = `${baseUrl}/api/v1/previsioni/piloti`;
    const prima = await fetch(url);
    assert.match(prima.headers.get("cache-control"), /max-age=0, s-maxage=0\.05/);
    assert.deepEqual(await prima.json(), { versione: 1 });

    versione = 2;
    const inCache = await fetch(url);
    assert.equal(inCache.headers.get("x-app-cache"), "HIT");
    assert.deepEqual(await inCache.json(), { versione: 1 });

    await new Promise((risolvi) => setTimeout(risolvi, 70));
    const aggiornata = await fetch(url);
    assert.equal(aggiornata.headers.get("x-app-cache"), "MISS");
    assert.deepEqual(await aggiornata.json(), { versione: 2 });
  });
});

// Avvia un server con la cache, annulla alcune richieste e controlla che la successiva risponda.
async function rispondeDopoAnnullamenti(contesto, { primaDellaCache = 0, elaborazione = 0, annulla }) {
  const express = require("express");
  const pausa = (ms) => new Promise((risolvi) => setTimeout(risolvi, ms));
  const app = express();
  app.use(async (_richiesta, _risposta, next) => { await pausa(primaDellaCache); next(); });
  app.use(cachePubblica({ secondiCondivisi: 0.05 }));
  app.get("/home", async (_richiesta, risposta) => {
    await pausa(elaborazione);
    risposta.json({ stato: "ok" });
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((risolvi) => server.once("listening", risolvi));
  contesto.after(() => { server.close(); server.closeAllConnections(); });
  const chiedi = (attesa) =>
    fetch(`http://127.0.0.1:${server.address().port}/home`, { signal: AbortSignal.timeout(attesa) });

  await Promise.allSettled(annulla.map(chiedi));
  await pausa(300);
  assert.equal((await chiedi(2000)).status, 200);
}

test("una richiesta annullata durante l'attesa non blocca le successive", (contesto) =>
  rispondeDopoAnnullamenti(contesto, { elaborazione: 100, annulla: [60, 40] }));

test("una richiesta annullata prima di arrivare alla cache non blocca le successive", (contesto) =>
  rispondeDopoAnnullamenti(contesto, { primaDellaCache: 100, annulla: [40] }));

test("anche i percorsi dinamici con parametri usano la cache breve", async () => {
  const app = express();
  app.use("/api", cachePubblica({ percorsiDinamici: ["/sessioni/:round/:sessione"], secondiBrowserDinamici: 15, secondiCondivisiDinamici: 30 }));
  app.get(/.*/, (richiesta, risposta) => risposta.json({}));

  await conServer(app, async (baseUrl) => {
    const cache = async (percorso) => (await fetch(`${baseUrl}/api${percorso}`)).headers.get("cache-control");
    assert.match(await cache("/sessioni/1/gara"), /s-maxage=30,/);
    assert.match(await cache("/sessioni/1"), /s-maxage=300,/);
    assert.match(await cache("/sessioni/1/gara/altro"), /s-maxage=300,/);
  });
});
