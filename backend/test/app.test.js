const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.RATE_LIMIT_MAX = "1000";

const app = require("../app");

async function conServer(funzione) {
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

test("l'indice v1 espone versione, documentazione e header di sicurezza", async () => {
  await conServer(async (baseUrl) => {
    const risposta = await fetch(`${baseUrl}/api/v1`, {
      headers: { Origin: "https://app.example.com" },
    });
    const corpo = await risposta.json();

    assert.equal(risposta.status, 200);
    assert.equal(corpo.nome, "Race Analysis Hub API");
    assert.equal(corpo.versione, "1.16.0");
    assert.equal(corpo.linguaPredefinita, "it");
    assert.equal(corpo.lingueSupportate.length, 6);
    assert.equal(corpo.endpoint.lingue, "/api/v1/lingue");
    assert.equal(corpo.endpoint.health, "/api/v1/health");
    assert.equal(corpo.endpoint.gare, "/api/v1/gare");
    assert.equal(corpo.endpoint.stagione, "/api/v1/stagione");
    assert.equal(
      corpo.endpoint.classificaPrevisionale,
      "/api/v1/previsioni/piloti",
    );
    assert.equal(corpo.documentazione, "/api/docs");
    assert.deepEqual(corpo.attribuzioneDati, {
      nome: "F1DB",
      url: "https://github.com/f1db/f1db/releases/tag/v2026.17.0",
      licenza: "CC BY 4.0",
      licenzaUrl: "https://creativecommons.org/licenses/by/4.0/",
      versione: "v2026.17.0",
      modifiche:
        "Sottoinsieme filtrato, rinominato e normalizzato da Race Analysis Hub; nessun risultato sportivo è stato stimato.",
    });
    assert.equal(risposta.headers.get("access-control-allow-origin"), "*");
    assert.match(risposta.headers.get("x-request-id"), /^[0-9a-f-]{36}$/);
    assert.equal(risposta.headers.get("x-content-type-options"), "nosniff");
  });
});

test("la stagione espone Sepang dalla release F1DB aggiornata senza duplicarlo", async () => {
  await conServer(async (baseUrl) => {
    const risposta = await fetch(`${baseUrl}/api/v1/stagione?lingua=it`);
    const corpo = await risposta.json();
    assert.equal(risposta.status, 200);
    assert.equal(corpo.lingua, "it");
    assert.equal(corpo.stagione, 2026);
    assert.equal(corpo.passati.length, 17);
    assert.equal(corpo.prossimi.length, 6);
    const madrid = corpo.passati.at(-4);
    assert.equal(madrid.round, 14);
    assert.equal(madrid.qualifiche[0].codice, "NOR");
    assert.equal(madrid.gara[0].codice, "ANT");
    const baku = corpo.passati.at(-3);
    assert.equal(baku.round, 15);
    assert.equal(baku.qualifiche[0].codice, "RUS");
    assert.equal(baku.gara[0].codice, "RUS");
    const sepang = corpo.passati.at(-2);
    assert.equal(sepang.round, 16);
    assert.equal(sepang.nome, "Gran Premio del Bahrein in Malesia");
    assert.equal(sepang.circuito, "Sepang International Circuit");
    assert.equal(sepang.qualifiche.length, 22);
    assert.equal(sepang.gara.length, 22);
    assert.equal(sepang.qualifiche[0].codice, "VER");
    assert.equal(sepang.gara[0].codice, "VER");
    assert.equal(corpo.prossimi[0].nome, "Gran Premio degli Stati Uniti");
    const singapore = corpo.passati.at(-1);
    assert.equal(singapore.round, 17);
    assert.deepEqual(singapore.gara.slice(0,3).map(p => p.codice), ["VER", "LEC", "ANT"]);
    assert.equal(corpo.fonte.versione, "v2026.17.0");
  });
});

test("la stagione localizza tutti i nomi dei GP e l'attribuzione F1DB", async () => {
  const attesi = {
    it: ["Gran Premio d'Australia", "Gran Premio di Abu Dhabi"],
    en: ["Australian Grand Prix", "Abu Dhabi Grand Prix"],
    fr: ["Grand Prix d'Australie", "Grand Prix d'Abou Dabi"],
    pt: ["Grande Prémio da Austrália", "Grande Prémio de Abu Dhabi"],
    es: ["Gran Premio de Australia", "Gran Premio de Abu Dabi"],
    de: ["Großer Preis von Australien", "Großer Preis von Abu Dhabi"],
  };

  await conServer(async (baseUrl) => {
    for (const [lingua, [primo, ultimo]] of Object.entries(attesi)) {
      const risposta = await fetch(
        `${baseUrl}/api/v1/stagione?lingua=${lingua}`,
      );
      const corpo = await risposta.json();
      const gare = [...corpo.passati, ...corpo.prossimi].sort(
        (a, b) => a.round - b.round,
      );

      assert.equal(corpo.lingua, lingua);
      assert.equal(gare.length, 23);
      assert.equal(gare[0].nome, primo);
      assert.equal(gare.at(-1).nome, ultimo);
      assert.equal(risposta.headers.get("content-language"), lingua);
      if (lingua !== "it") {
        assert.notEqual(
          corpo.fonte.modifiche,
          "Sottoinsieme filtrato, rinominato e normalizzato da Race Analysis Hub; nessun risultato sportivo è stato stimato.",
        );
      }
    }
  });
});

test("l'API v1 rifiuta metodi di scrittura", async () => {
  await conServer(async (baseUrl) => {
    const risposta = await fetch(`${baseUrl}/api/v1/piloti`, {
      method: "POST",
    });
    const corpo = await risposta.json();

    assert.equal(risposta.status, 405);
    assert.equal(corpo.errore.codice, "METODO_NON_CONSENTITO");
    assert.equal(risposta.headers.get("allow"), "GET, HEAD, OPTIONS");
  });
});

test("gli endpoint non versionati non espongono piu i documenti MongoDB", async () => {
  await conServer(async (baseUrl) => {
    const risposta = await fetch(`${baseUrl}/api/piloti/leclerc`);
    const corpo = await risposta.json();

    assert.equal(risposta.status, 410);
    assert.equal(corpo.errore.codice, "VERSIONE_API_OBSOLETA");
    assert.equal(JSON.stringify(corpo).includes("_id"), false);
  });
});

test("l'API v1 rifiuta query e identificatori non previsti", async () => {
  await conServer(async (baseUrl) => {
    const query = await fetch(`${baseUrl}/api/v1?stato=futura`);
    const queryCorpo = await query.json();
    assert.equal(query.status, 400);
    assert.equal(queryCorpo.errore.codice, "PARAMETRO_QUERY_NON_VALIDO");
    assert.equal(query.headers.get("cache-control"), "no-store");

    const slug = await fetch(`${baseUrl}/api/v1/piloti/slug%20non%20valido`);
    const slugCorpo = await slug.json();
    assert.equal(slug.status, 400);
    assert.equal(slugCorpo.errore.codice, "IDENTIFICATORE_NON_VALIDO");
    assert.equal(slug.headers.get("cache-control"), "no-store");

    const lingua = await fetch(`${baseUrl}/api/v1?lingua=nl`);
    const linguaCorpo = await lingua.json();
    assert.equal(lingua.status, 400);
    assert.equal(linguaCorpo.errore.codice, "LINGUA_NON_SUPPORTATA");
    assert.equal(lingua.headers.get("cache-control"), "no-store");
  });
});

test("l'API v1 espone e seleziona le sei lingue", async () => {
  await conServer(async (baseUrl) => {
    const elenco = await fetch(`${baseUrl}/api/v1/lingue`);
    const corpoElenco = await elenco.json();
    assert.equal(elenco.status, 200);
    assert.equal(corpoElenco.linguaPredefinita, "it");
    assert.deepEqual(
      corpoElenco.lingue.map((lingua) => lingua.codice),
      ["it", "en", "fr", "pt", "es", "de"],
    );

    const francese = await fetch(`${baseUrl}/api/v1?lingua=fr`);
    const corpoFrancese = await francese.json();
    assert.equal(francese.status, 200);
    assert.equal(corpoFrancese.lingua, "fr");
    assert.equal(corpoFrancese.lingueSupportate[1].nome, "Anglais");
    assert.equal(francese.headers.get("content-language"), "fr");

    const lingueTedesche = await fetch(`${baseUrl}/api/v1/lingue?lingua=de`);
    const corpoLingueTedesche = await lingueTedesche.json();
    assert.equal(corpoLingueTedesche.lingue[0].nome, "Italienisch");
    assert.equal(corpoLingueTedesche.lingue[5].nome, "Deutsch");
  });
});

test("l'API v1 localizza anche i messaggi di errore", async () => {
  await conServer(async (baseUrl) => {
    const metodo = await fetch(`${baseUrl}/api/v1/piloti?lingua=de`, {
      method: "POST",
    });
    const corpoMetodo = await metodo.json();
    assert.equal(metodo.status, 405);
    assert.equal(metodo.headers.get("content-language"), "de");
    assert.equal(
      corpoMetodo.errore.messaggio,
      "Diese öffentliche API erlaubt ausschließlich Lesezugriffe",
    );

    const query = await fetch(`${baseUrl}/api/v1?lingua=fr&pagina=2`);
    const corpoQuery = await query.json();
    assert.equal(query.status, 400);
    assert.equal(
      corpoQuery.errore.messaggio,
      "Paramètres de requête non pris en charge : pagina",
    );
  });
});

test("specifica OpenAPI e documentazione Swagger sono pubbliche", async () => {
  await conServer(async (baseUrl) => {
    const specifica = await fetch(`${baseUrl}/api/v1/openapi.json`);
    const corpo = await specifica.json();
    assert.equal(specifica.status, 200);
    assert.equal(corpo.openapi, "3.1.0");
    assert.equal(corpo.info.version, "1.16.0");
    assert.ok(corpo.paths["/lingue"]);
    assert.ok(corpo.paths["/gare/attuale"]);
    assert.ok(corpo.paths["/previsioni/piloti"]);
    assert.equal(
      corpo.components.schemas.Home.properties.classificaPrevisionale.$ref,
      "#/components/schemas/ClassificaPrevisionale",
    );
    assert.equal(
      corpo.components.schemas.AnalisiBase.properties.datiPerAnno.$ref,
      "#/components/schemas/DatiAnalisiPerAnno",
    );
    assert.equal(
      corpo.components.schemas.AnalisiBase.properties.notaBene.deprecated,
      true,
    );

    const documentazione = await fetch(`${baseUrl}/api/docs/`);
    assert.equal(documentazione.status, 200);
    assert.match(await documentazione.text(), /id="swagger-ui"/);
    const avvio = await (await fetch(`${baseUrl}/api/docs/swagger-ui-init.js`)).text();
    for (const versione of ["v1", "v2"]) assert.ok(avvio.includes(`/api/${versione}/openapi.json`));
    assert.match(
      documentazione.headers.get("content-security-policy"),
      /default-src 'none'/,
    );
  });
});
