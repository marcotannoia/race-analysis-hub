const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PESI,
  PESO_PENALITA,
  calcolaSimilaritaCircuiti,
  creaClassificaEditoriale: creaClassificaPrevisionale,
  selezionaCircuitiSimili,
  valutaAggiornamento,
  valutaAndamentoScuderia,
  valutaCompatibilitaVettura,
  valutaPenalita,
  valutaPenalitaFia,
  valutaRisultatiCircuitiSimili,
} = require("../services/classificaPrevisionale");

test("i pesi previsionali sommano a cento e prioritizzano il fit con il circuito", () => {
  assert.equal(
    Object.values(PESI).reduce((totale, peso) => totale + peso, 0),
    100,
  );
  assert.deepEqual(PESI, {
    compatibilitaVetturaCircuito: 34, risultatiCircuitiSimili: 26,
    qualifica2026: 3, storicoPersonale: 2, aggiornamentiTecnici: 10,
    andamento2026: 5, passoGaraRecente: 8, andamentoScuderiaRecente: 2,
    meteoEsperienzaPilota: 8, meteoScuderia: 2,
  });
  assert.equal(
    PESI.compatibilitaVetturaCircuito + PESI.risultatiCircuitiSimili,
    60,
  );
});

test("la selezione usa i nuovi criteri completi e mantiene leggibile la similarità legacy", () => {
  assert.equal(
    calcolaSimilaritaCircuiti(
      { efficienzaAerodinamica: 100, frenata: 100 },
      { efficienzaAerodinamica: 100, frenata: 100 },
    ),
    100,
  );
  assert.equal(
    calcolaSimilaritaCircuiti(
      { efficienzaAerodinamica: 100, frenata: 100 },
      { efficienzaAerodinamica: 50, frenata: 50 },
    ),
    50,
  );

  const simili = selezionaCircuitiSimili("azerbaigian-baku", [
    { grandPrixId: "netherlands", etichetta: "Zandvoort", round: 12 },
    { grandPrixId: "italy", etichetta: "Monza", round: 13 },
    { grandPrixId: "spain", etichetta: "Madring", round: 14 },
  ]);

  assert.equal(simili.length, 2);
  assert.ok(simili.every(c => c.versione === "similarita-tecnica-v3" && c.utilizzabileInPrevisione));
  assert.ok(simili[0].similaritaPercentuale >= simili[1].similaritaPercentuale);
});

test("i risultati dei circuiti simili usano dati pilota e scuderia senza penalizzare un assente", () => {
  const circuitiSimili = [
    {
      similaritaPercentuale: 90,
      evento: {
        piloti: { pilota: { gara: 1 } },
        scuderie: { team: { gara: { PIL: 1, ALT: 3 } } },
      },
    },
    {
      similaritaPercentuale: 80,
      evento: {
        piloti: { pilota: { gara: null } },
        scuderie: { team: { gara: { ALT: 2, RIS: 4 } } },
      },
    },
  ];

  const valore = valutaRisultatiCircuitiSimili(
    circuitiSimili,
    "pilota",
    "PIL",
    "team",
  );
  assert.ok(valore > 90);
});

test("una penalità confermata incide fino al 35% e lascia il 65% agli altri fattori", () => {
  const penalita = valutaPenalita(
    "Penalità confermata: arretramento di almeno 10 posizioni sulla griglia.",
  );

  assert.equal(PESO_PENALITA, 35);
  assert.deepEqual(penalita, { posizioni: 10, valore: 0 });
  assert.equal(valutaPenalita("Nessuna penalità confermata."), null);
});

test("il fondo griglia non diventa una penalità lieve quando manca il numero di posizioni", () => {
  assert.deepEqual(
    valutaPenalita("Penalità confermata: partenza dal fondo della griglia a Monza."),
    { posizioni: null, valore: 0 },
  );
  assert.equal(valutaPenalita("Nessuna penalità da scontare a Monza confermata al 4 settembre 2026."), null);
  assert.deepEqual(valutaPenalita("Penalità confermata: 3 posizioni in griglia."), { posizioni: 3, valore: 70 });
});

test("somma le penalità FIA confermate per vettura senza contare quelle altrui", () => {
  const decisioni = [
    { numeroVettura: 41, posizioni: 10, partenzaPitLane: false },
    { numeroVettura: 41, posizioni: 5, partenzaPitLane: false },
    { numeroVettura: 44, posizioni: 3, partenzaPitLane: false },
  ];
  assert.deepEqual(valutaPenalitaFia(decisioni, "41"), { posizioni: 15, valore: 0 });
  assert.deepEqual(valutaPenalitaFia(decisioni, "44"), { posizioni: 3, valore: 70 });
  assert.equal(valutaPenalitaFia(decisioni, "1"), null);
});

test("una buona affinità con la pista non nasconde una scuderia debole", () => {
  const compatibilita = valutaCompatibilitaVettura(10, 92);

  assert.equal(compatibilita, 38.7);
  assert.ok(compatibilita < 50);
});

test("gli aggiornamenti contano solo se reali e pertinenti al circuito", () => {
  const assente = valutaAggiornamento(
    "La squadra non ha ancora comunicato aggiornamenti specifici per il circuito.", "it", { curvaVeloce: 96 },
  );
  const annunciato = valutaAggiornamento(
    "La squadra ha annunciato un pacchetto da verificare. Sarebbe utile nelle curve veloci.", "it", { curvaVeloce: 96 },
  );
  const confermato = valutaAggiornamento(
    "La squadra ha confermato per Zandvoort un pacchetto direttamente utile nelle curve in appoggio.", "it", { curvaVeloce: 96 },
  );
  const inefficace = valutaAggiornamento(
    "Intervento sulle curve veloci. L'aggiornamento non ha portato vantaggi reali nelle prove.", "it", { curvaVeloce: 96 },
  );
  const solaAffidabilita = valutaAggiornamento(
    "Intervento esclusivamente di affidabilità che non cerca un vantaggio aerodinamico.", "it", { curvaVeloce: 96 },
  );
  const mirato = valutaAggiornamento(
    "La squadra ha confermato per Zandvoort un intervento mirato direttamente utile nelle curve veloci.", "it", { curvaVeloce: 96 },
  );
  const ampio = valutaAggiornamento(
    "La squadra ha confermato per Zandvoort un ampio pacchetto direttamente utile nelle curve veloci.", "it", { curvaVeloce: 96 },
  );
  const quasiCertoMaNonUfficiale = valutaAggiornamento(
    "Non è ancora una presentazione ufficiale FIA, ma la squadra ha preparato i componenti.", "it", { curvaVeloce: 96 },
  );

  assert.equal(assente.valore, 50);
  assert.equal(annunciato.valore, 50);
  assert.equal(confermato.valore, 50);
  assert.equal(inefficace.valore, 50);
  assert.equal(solaAffidabilita.valore, assente.valore);
  assert.match(solaAffidabilita.stato, /affidabilità/i);
  assert.equal(ampio.valore, mirato.valore);
  assert.equal(quasiCertoMaNonUfficiale.valore, assente.valore);
  assert.equal(quasiCertoMaNonUfficiale.evidenza, 0);
});

test("crea una classifica spiegabile per il solo Gran Premio corrente", () => {
  const scuderie = [
    {
      slug: "team-a",
      nome: "Team A",
      abbreviazione: "TMA",
      colore: "#112233",
      classifica2026: { posizione: 1, punti: 100, vittorie: 2 },
    },
    {
      slug: "team-b",
      nome: "Team B",
      abbreviazione: "TMB",
      colore: "#445566",
      classifica2026: { posizione: 2, punti: 80, vittorie: 1 },
    },
  ];
  const piloti = [
    {
      slug: "pilota-a",
      nome: "Pilota A",
      codice: "PIA",
      numero: "1",
      nazionalitaIso2: "IT",
      nazionalitaIso3: "ITA",
      scuderia: scuderie[0],
      classifica2026: { posizione: 1, punti: 60, vittorie: 2 },
    },
    {
      slug: "pilota-b",
      nome: "Pilota B",
      codice: "PIB",
      numero: "2",
      nazionalitaIso2: "FR",
      nazionalitaIso3: "FRA",
      scuderia: scuderie[1],
      classifica2026: { posizione: 2, punti: 40, vittorie: 0 },
    },
  ];
  const analisiPiloti = piloti.map((pilota, indice) => ({
    pilota,
    scuderia: scuderie[indice],
    considerazioni: indice === 0 ? "FAVORITO — molto adatto" : "OUTSIDER — da verificare",
    posizioniStoriche: { 2025: indice === 0 ? "P1" : "P2" },
    passoGara: {},
    gomme: {},
    penalita: "Nessuna penalità confermata.",
  }));
  const analisiScuderie = scuderie.map((scuderia, indice) => ({
    scuderia,
    considerazioni: indice === 0 ? "FAVORITA — vettura adatta" : "DA VALUTARE — incerta",
    aggiornamentiInArrivo:
      indice === 0
        ? "Pacchetto confermato per il circuito e direttamente utile."
        : "Nessun aggiornamento confermato.",
    passoGara: {},
    gomme: {},
  }));
  const snapshot = {
    andamento2026: {
      eventi: [
        {
          piloti: {
            "pilota-a": { gara: 1, qualifica: 1 },
            "pilota-b": { gara: 2, qualifica: 2 },
          },
        },
      ],
    },
  };

  const risultato = creaClassificaPrevisionale({
    gara: {
      slug: "gara-corrente",
      nome: "Gran Premio corrente",
      circuito: "Circuito",
      confidenza: "MEDIA",
    },
    piloti,
    scuderie,
    analisiPiloti,
    analisiScuderie,
    snapshot,
  });

  assert.equal(risultato.classifica.length, 2);
  assert.equal(risultato.classifica[0].pilota.slug, "pilota-a");
  assert.equal(risultato.classifica[0].posizione, 1);
  assert.equal(
    risultato.classifica[0].pilota.abbreviazioneNome,
    "PIA",
  );
  assert.equal(risultato.classifica[0].pilota.numeroVettura, "1");
  assert.equal(
    risultato.classifica[0].pilota.nazionalitaIso3,
    "ITA",
  );
  assert.equal(
    risultato.classifica[0].scuderia.abbreviazione,
    "TMA",
  );
  assert.equal(risultato.classifica[0].scuderia.colore, "#112233");
  assert.equal(risultato.classifica[0].fattori.length, 8);
  assert.equal(risultato.modello, "statistico-editoriale-v4.1");
  assert.equal("avvertenza" in risultato, false);
  assert.equal("aggiornatoIl" in risultato, false);
  const evento1 = { round: 1, ...snapshot.andamento2026.eventi[0] };
  const baseArgs = { gara: { slug: "gara-corrente", ordineCalendario: 2 }, piloti, scuderie,
    analisiPiloti, analisiScuderie };
  const prima = creaClassificaPrevisionale({ ...baseArgs, snapshot: { andamento2026: { eventi: [evento1] } } });
  const contaminato = creaClassificaPrevisionale({ ...baseArgs, snapshot: { andamento2026: { eventi: [
    { round: 3, piloti: { "pilota-a": { gara: 22, qualifica: 22 } } }, evento1,
    { round: 2, piloti: { "pilota-a": { gara: 22, qualifica: 22 } } }] } } });
  assert.deepEqual(contaminato, prima);
});

test("usa lo schieramento della gara e ignora i piloti senza analisi corrente", () => {
  const redBull = {
    slug: "red_bull",
    nome: "Red Bull Racing",
    abbreviazione: "RBR",
    colore: "#3671C6",
    classifica2026: { posizione: 4, punti: 100, vittorie: 0 },
  };
  const racingBulls = {
    slug: "rb",
    nome: "Racing Bulls",
    abbreviazione: "RB",
    colore: "#6692FF",
    classifica2026: { posizione: 5, punti: 70, vittorie: 0 },
  };
  const lawson = {
    slug: "lawson",
    nome: "Liam Lawson",
    codice: "LAW",
    numero: "30",
    nazionalitaIso2: "NZ",
    nazionalitaIso3: "NZL",
    scuderia: racingBulls,
    classifica2026: { posizione: 9, punti: 49, vittorie: 0 },
  };
  const hadjar = {
    slug: "hadjar",
    nome: "Isack Hadjar",
    codice: "HAD",
    numero: "6",
    nazionalitaIso2: "FR",
    nazionalitaIso3: "FRA",
    scuderia: redBull,
    classifica2026: { posizione: 8, punti: 68, vittorie: 0 },
  };
  const analisiLawson = {
    pilota: lawson,
    scuderia: redBull,
    considerazioni: "TOP 10 — sostituto",
    posizioniStoriche: { 2025: "P14" },
    passoGara: {},
    gomme: {},
  };

  const risultato = creaClassificaPrevisionale({
    gara: { slug: "italia-monza", nome: "GP Italia", circuito: "Monza", confidenza: "MEDIA" },
    piloti: [lawson, hadjar],
    scuderie: [redBull, racingBulls],
    analisiPiloti: [analisiLawson],
    analisiScuderie: [
      { scuderia: redBull, considerazioni: "TOP 10", passoGara: {}, gomme: {} },
      { scuderia: racingBulls, considerazioni: "DA VALUTARE", passoGara: {}, gomme: {} },
    ],
    snapshot: { andamento2026: { eventi: [] } },
  });

  assert.equal(risultato.classifica.length, 1);
  assert.equal(risultato.classifica[0].pilota.slug, "lawson");
  assert.equal(risultato.classifica[0].scuderia.slug, "red_bull");
  const { creaProfiloCircuito } = require("../services/profiliTecnici");
  const indiceTecnico = creaProfiloCircuito("italia-monza", [redBull, racingBulls])
    .compatibilita.find(({ scuderia }) => scuderia.slug === "red_bull").indice;
  assert.equal(
    risultato.classifica[0].fattori.find(({ chiave }) => chiave === "compatibilitaVetturaCircuito").valutazione,
    indiceTecnico,
  );
});

test("la classifica applica i pesi condizionali al pilota penalizzato", () => {
  const scuderia = {
    slug: "team-a",
    nome: "Team A",
    abbreviazione: "TMA",
    colore: "#112233",
    classifica2026: { posizione: 1, punti: 100, vittorie: 2 },
  };
  const pilota = {
    slug: "pilota-a",
    nome: "Pilota A",
    codice: "PIA",
    numero: "1",
    nazionalitaIso2: "IT",
    nazionalitaIso3: "ITA",
    scuderia,
    classifica2026: { posizione: 1, punti: 100, vittorie: 2 },
  };
  const baseAnalisi = {
    pilota,
    scuderia,
    considerazioni: "FAVORITO — molto adatto",
    posizioniStoriche: { 2025: "P1" },
    passoGara: {},
    gomme: {},
  };
  const parametri = {
    gara: { slug: "gara", nome: "Gara", circuito: "Circuito", confidenza: "MEDIA" },
    piloti: [pilota],
    scuderie: [scuderia],
    analisiScuderie: [{
      scuderia,
      considerazioni: "FAVORITA — vettura adatta",
      aggiornamentiInArrivo: "Nessun aggiornamento confermato.",
      passoGara: {},
      gomme: {},
    }],
    snapshot: { andamento2026: { eventi: [{ piloti: { "pilota-a": { gara: 1, qualifica: 1 } } }] } },
  };
  const senzaPenalita = creaClassificaPrevisionale({
    ...parametri,
    analisiPiloti: [{ ...baseAnalisi, penalita: "Nessuna penalità confermata." }],
  }).classifica[0];
  const conPenalita = creaClassificaPrevisionale({
    ...parametri,
    analisiPiloti: [{
      ...baseAnalisi,
      penalita: "Penalità confermata: arretramento di almeno 10 posizioni sulla griglia.",
    }],
  }).classifica[0];
  const conDecisioneFia = creaClassificaPrevisionale({
    ...parametri,
    analisiPiloti: [{ ...baseAnalisi, penalita: "Nessuna penalità confermata." }],
    datiLiveFia: { penalitaGriglia: [
      { numeroVettura: 1, posizioni: 10, partenzaPitLane: false },
    ] },
  }).classifica[0];

  assert.equal(conPenalita.fattori.length, 9);
  assert.equal(
    conPenalita.fattori.reduce((totale, fattore) => totale + fattore.pesoPercentuale, 0),
    100,
  );
  assert.equal(conPenalita.fattori.at(-1).pesoPercentuale, 35);
  assert.equal(conPenalita.fattori.at(-1).valutazione, 0);
  assert.equal(conPenalita.indice, Math.round((senzaPenalita.indice * 0.65) * 10) / 10);
  assert.equal(conDecisioneFia.indice, conPenalita.indice);
  const argsStorico = { ...parametri, analisiPiloti: [{ ...baseAnalisi,
    posizioniStoriche: { 2025: "P20" },
    overallSemantici: { campi: { risultatiGara: { campione: 0, overall: null } } } }] };
  const storico = creaClassificaPrevisionale(argsStorico).classifica[0].fattori.find(f => f.chiave === "storicoPersonale");
  assert.equal(storico.valutazione, 50);
  for (const punti of [0, 100]) {
    const args = { ...parametri, piloti: [{ ...pilota, classifica2026: { posizione: 22, punti, vittorie: 0 } }] };
    const base = creaClassificaPrevisionale({ ...args, analisiPiloti: [baseAnalisi] }).classifica[0];
    let precedente = base.indice;
    for (const posizioni of [1, 3, 5, 10, 20]) {
      const risultato = creaClassificaPrevisionale({ ...args, analisiPiloti: [{ ...baseAnalisi,
        penalita: `Penalità confermata: ${posizioni} posizioni in griglia.` }] }).classifica[0];
      assert.ok(risultato.indice <= precedente, `${posizioni}: una penalità non migliora l'indice`);
      const atteso = Math.round(base.indice * (0.65 + 0.35 * Math.max(0, 100 - posizioni * 10) / 100) * 10) / 10;
      assert.ok(Math.abs(risultato.indice - atteso) <= 0.1);
      assert.ok(Math.abs(risultato.fattori.reduce((s, f) => s + f.contributo, 0) - risultato.indice) <= 0.3);
      precedente = risultato.indice;
    }
  }
});

test("gli aggiornamenti generici o estranei alle richieste non danno bonus", () => {
  const testo = "La squadra ha confermato per il circuito un intervento direttamente utile nelle curve lente.";
  assert.equal(valutaAggiornamento(testo, "it", { curvaLenta: 50 }).valore, 50);
  assert.equal(valutaAggiornamento(testo, "it", { curvaLenta: 100 }).valore, 50);
  assert.equal(valutaAggiornamento(testo).valore, 50);
  assert.equal(valutaAggiornamento("La squadra ha confermato per il circuito un ampio pacchetto.", "it", { curvaLenta: 100 }).valore, 50);
  assert.equal(valutaAggiornamento("Il nuovo fondo non migliora la trazione.", "it", { trazione: 100 }).valore, 50);
});

test("un punteggio editoriale non certifica il beneficio prestazionale degli aggiornamenti", () => {
  const pilota = {
    aggiornamentiInArrivo:
      "Aggiornamento confermato per il circuito e direttamente utile in frenata.",
    vantaggioAggiornamentiTecnici: 72,
  };

  const valutazione = valutaAggiornamento(
    pilota.aggiornamentiInArrivo,
    "it",
    { frenata: 92 },
    pilota.vantaggioAggiornamentiTecnici,
    "confermato",
  );

  assert.equal(valutazione.valore, 50);
  assert.match(valutazione.stato, /confermato/i);
  const indisponibile = valutaAggiornamento(pilota.aggiornamentiInArrivo, "it", { frenata: 92 }, 72, "nessunPacchetto");
  assert.equal(indisponibile.valore, 50);
  assert.match(indisponibile.stato, /Nessun pacchetto/i);
});

test("la forma scuderia usa le due vetture storiche e soltanto gli ultimi tre GP", () => {
  const evento = (gara) => ({ scuderie: { team: { gara } }, piloti: {} });
  const ultimi = [evento({ A: 1, B: 1 }), evento({ A: 12, B: 12 }), evento({ SOSTITUTO: null, B: null })];
  // P1=100, P12=50; risultati mancanti esclusi, pesi temporali 1,2.
  assert.equal(valutaAndamentoScuderia(ultimi, "team"), 200 / 3);
  assert.equal(valutaAndamentoScuderia([evento({ A: 22, B: 22 }), ...ultimi], "team"), 200 / 3);
  assert.equal(valutaAndamentoScuderia([], "team"), 50);
  assert.equal(valutaAndamentoScuderia([{}], "team"), 50);
});


test("il ritiro classificato non diventa rendimento regolare della scuderia", () => {
  const evento = { scuderie: { team: { gara: { A: 20, B: 1 }, garaRegolare: { A: false, B: true } } } };
  assert.equal(valutaAndamentoScuderia([evento], "team"), 100);
  assert.equal(valutaAndamentoScuderia([{ scuderie: { team: { gara: { A: null } } } }], "team"), 50);
});
