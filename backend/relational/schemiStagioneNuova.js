// Contratto della stagione in calendario: ha meno campi di quella conclusa, perciò ha schemi suoi.
const rif = (nome) => ({ $ref: `#/components/schemas/${nome}` });
const oNullo = (schema) => ({ oneOf: [schema, { type: 'null' }] });
const oggetto = (properties, facoltativi = []) => ({ type: 'object', required: Object.keys(properties).filter((k) => !facoltativi.includes(k)), properties });
const elenco = (items, altro = {}) => ({ type: 'array', items, ...altro });
const intero = (minimum = 0) => ({ type: 'integer', minimum });
const NULLO = { type: 'null' }, TESTO = { type: 'string' };

function crea(schemi) {
  const gara = schemi.GaraBreve.properties, breve = schemi.PilotaBreve.properties, squadra = schemi.Scuderia.allOf[1].properties;
  // Un esordiente può non avere ancora numero, codice o nazionalità.
  const anagrafica = Object.fromEntries(Object.entries(breve).map(([k, v]) => [k, ['slug', 'nome'].includes(k) ? v : { ...v, type: ['string', 'null'] }]));
  const profilo = { pilota: rif('PilotaStagioneNuova'), indicatori: oNullo(rif('IndicatoriProfilo')), analisi: rif('AnalisiStagioneNuova'), andamentoStagioneCorrente: oNullo(rif('Andamento')),
    previsione: oNullo({ ...oggetto({ posizione: intero(1), totalePiloti: intero(1) }), description: 'Posto nella previsione del prossimo Gran Premio.' }) };
  const scheda = { scuderia: rif('ScuderiaStagioneNuova'), piloti: elenco(rif('PilotaStagioneNuova')), indicatori: oNullo(rif('IndicatoriProfilo')), profiloTecnico: NULLO, analisi: rif('AnalisiStagioneNuova'), andamentoStagioneCorrente: oNullo(rif('Andamento')) };
  const confronto = (tipo, voce) => oggetto({ lingua: rif('CodiceLingua'), tipo: { type: 'string', const: tipo }, elementi: elenco(oggetto(voce), { minItems: 2, maxItems: 2 }) });
  const pilotaBreve = oggetto(anagrafica, Object.keys(anagrafica).filter((k) => !['slug', 'nome'].includes(k)));
  const graduatoria = (tipo, voce) => oggetto({ lingua: rif('CodiceLingua'), stagione: { type: 'integer', minimum: 2027 }, tipo: { type: 'string', const: tipo }, totale: intero(),
    classifica: elenco(oggetto({ posizione: { type: ['integer', 'null'], minimum: 1, description: 'null prima della prima gara.' }, ...voce, punti: { type: 'number', minimum: 0 }, vittorie: intero() })) });
  // Piloti e scuderie come nelle funzioni app: identificativo F1DB e campi null per chi non è in archivio.
  const testoONullo = { type: ['string', 'null'] };
  const pilotaApp = oggetto({ id: TESTO, slug: testoONullo, nome: TESTO, codice: testoONullo, abbreviazioneNome: testoONullo, numeroVettura: { type: ['integer', 'null'] }, nazionalitaIso2: testoONullo, nazionalitaIso3: testoONullo });
  const scuderiaApp = oggetto({ id: TESTO, slug: testoONullo, nome: TESTO, abbreviazione: testoONullo, colore: testoONullo });
  // Home della stagione conclusa chiesta con anno=2026: la previsione arriva senza i dettagli del calcolo.
  const senza = ({ required, properties, ...schema }, campi) => ({ ...schema, required: required.filter((k) => !campi.includes(k)), properties: Object.fromEntries(Object.entries(properties).filter(([k]) => !campi.includes(k))) });
  const previsione = senza(schemi.ClassificaPrevisionale, ['circuitiSimili', 'confrontoCircuiti', 'pesi', 'calibrazione']);
  previsione.properties = { ...previsione.properties, classifica: elenco(senza(schemi.PosizionePrevisionale, ['fattori'])) };
  return {
    HomeSenzaCalcoli: { ...schemi.Home, properties: { ...schemi.Home.properties, classificaPrevisionale: previsione }, description: 'Home con anno=2026: come nella v1, ma la previsione non contiene pesi, fattori e confronto tra circuiti.' },
    ErroreBreve: { ...oggetto({ errore: { type: 'string', pattern: '^[A-Z_]+$', example: 'STAGIONE_NON_DISPONIBILE' } }), description: 'Errore delle funzioni app e delle richieste con anno: solo il codice, senza messaggio.' },
    ClassificaStagioneNuova: { ...oggetto({ posizione: { type: ['integer', 'null'], minimum: 1 }, punti: { type: 'number', minimum: 0 }, vittorie: intero() }), description: 'Conta solo le gare già corse. Prima della prima gara la posizione è null.' },
    PilotaStagioneNuova: oggetto({ ...anagrafica, nazionalita: { type: ['string', 'null'] }, scuderia: rif('ScuderiaBreve'), classifica: rif('ClassificaStagioneNuova') }, ['nazionalita', ...Object.keys(anagrafica).filter((k) => !['slug', 'nome'].includes(k))]),
    ScuderiaStagioneNuova: { allOf: [rif('ScuderiaBreve'), oggetto({ ...squadra, classifica: rif('ClassificaStagioneNuova') })] },
    GaraStagioneNuova: { ...oggetto({ ...gara, slug: { type: 'string', example: 'bahrain' }, paese: NULLO, stagione: { type: 'integer', minimum: 2027 }, ordineAnalisi: NULLO }), description: 'Prossimo Gran Premio. Lo slug è l\'identificativo della pista usato da /piste.' },
    AnalisiStagioneNuova: oggetto({ gara: rif('GaraStagioneNuova'), scuderia: rif('ScuderiaBreve'),
      valutazioni: { ...oggetto(Object.fromEntries(['passoGara', 'gestioneGomme', 'rendimento', 'qualifica'].map((k) => [k, rif('PunteggioNumerico')]))), description: 'Indici attesi sulla pista del prossimo Gran Premio.' },
      valutazioniPerAnno: { type: 'object' },
      datiPerAnno: { ...oggetto(Object.fromEntries(['risultatiGara', 'risultatiQualifica'].map((k) => [k, { type: 'object', additionalProperties: TESTO, example: { 2025: k === 'risultatiGara' ? 'P4 (Ferrari)' : 'Q3 (Ferrari)' } }]))), description: 'Ultime quattro edizioni sulla pista del prossimo Gran Premio.' },
      storicoEdizioni: elenco({}, { maxItems: 0 }), aggiornamentiInArrivo: NULLO, penalita: TESTO, fonti: elenco(TESTO),
      sintesiNumerica: oNullo(oggetto({ valore: rif('PunteggioNumerico'), coperturaPercentuale: { type: 'number', minimum: 0, maximum: 100 }, metricheIncluse: elenco(TESTO), metricheMancanti: elenco(TESTO), fonti: elenco(TESTO) })) }),
    HomeStagioneNuova: oggetto({ lingua: rif('CodiceLingua'), garaAttuale: rif('GaraStagioneNuova'), piloti: elenco(rif('PilotaStagioneNuova')), scuderie: elenco(rif('ScuderiaStagioneNuova')),
      circuitoTecnico: { ...NULLO, description: 'Usare /piste/{circuitoId}.' }, aggiornamentiLive: NULLO, classificaPrevisionale: { ...NULLO, description: 'Usare /previsioni/weekend.' },
      metadati: oggetto({ stagione: { type: 'integer', minimum: 2027 }, totalePiloti: intero(), totaleScuderie: intero(), totaleGareAnalisi: { type: 'integer', const: 0 }, totaleGareCalendario: intero(1) }) }),
    ClassificaPilotiStagioneNuova: graduatoria('piloti', { pilota: rif('PilotaBreveStagioneNuova'), scuderia: rif('ScuderiaBreve') }),
    ClassificaScuderieStagioneNuova: graduatoria('scuderie', { scuderia: rif('ScuderiaBreve') }),
    PilotaBreveStagioneNuova: pilotaBreve,
    PilotaApp: pilotaApp, ScuderiaApp: scuderiaApp,
    RispostaGaraStagioneNuova: oggetto({ lingua: rif('CodiceLingua'), gara: rif('GaraStagioneNuova') }),
    QualificaStagioneNuova: oggetto({ lingua: rif('CodiceLingua'), garaAttuale: rif('GaraStagioneNuova'), disponibile: { type: 'boolean' }, stato: { type: 'string', enum: ['futura', 'in_corso', 'in_attesa', 'disponibile'] },
      classifica: elenco(oggetto({ posizione: { type: ['integer', 'null'], minimum: 1 }, esito: { type: 'string', example: '1' }, tempi: oggetto(Object.fromEntries(['q1', 'q2', 'q3'].map((k) => [k, { type: ['string', 'null'], example: '1:29.306' }]))), pilota: rif('PilotaApp'), scuderia: oNullo(rif('ScuderiaApp')) })) }),
    PrevisioneStagioneNuova: { ...oggetto({ lingua: rif('CodiceLingua'), gara: rif('GaraStagioneNuova'), modello: TESTO, fase: { type: 'string', enum: ['giovedi', 'venerdi', 'prequalifica', 'sabato'] }, aggiornatoIl: { type: 'string', format: 'date-time' },
      classifica: elenco(oggetto({ posizione: intero(1), pilota: rif('PilotaApp'), scuderia: rif('ScuderiaApp'), posizioneSenzaPenalita: intero(1), effettoPenalita: { type: 'number' }, variazioneDaGiovedi: { type: ['integer', 'null'] } })) }), description: 'La stessa previsione di /previsioni/weekend, senza pesi e fattori: il motore del weekend non li usa.' },
    StagioneNuova: { ...oggetto({ stagione: { type: 'integer', minimum: 2027 }, prossimi: elenco(rif('GaraCalendario')), passati: elenco(rif('GaraConclusa')), fonte: rif('FonteAndamento') }), description: 'Senza il campo lingua: la lingua usata è nell\'intestazione Content-Language.' },
    DettaglioPilotaStagioneNuova: oggetto({ lingua: rif('CodiceLingua'), ...profilo }),
    DettaglioScuderiaStagioneNuova: oggetto({ lingua: rif('CodiceLingua'), ...scheda }),
    ConfrontoPilotiStagioneNuova: confronto('piloti', profilo),
    ConfrontoScuderieStagioneNuova: confronto('scuderie', scheda),
  };
}
// Percorso dei servizi v2 e schema della sua risposta per la stagione in calendario.
const RISPOSTA = {
  '/home': 'HomeStagioneNuova', '/stagione': 'StagioneNuova', '/previsioni/piloti': 'PrevisioneStagioneNuova',
  '/classifiche/piloti': 'ClassificaPilotiStagioneNuova', '/classifiche/scuderie': 'ClassificaScuderieStagioneNuova', '/gare/attuale': 'RispostaGaraStagioneNuova', '/gare/attuale/qualifica': 'QualificaStagioneNuova',
  '/piloti/:pilotaSlug': 'DettaglioPilotaStagioneNuova', '/scuderie/:scuderiaSlug': 'DettaglioScuderiaStagioneNuova',
  '/confronti/piloti/:primoPilotaSlug/:secondoPilotaSlug': 'ConfrontoPilotiStagioneNuova', '/confronti/scuderie/:primaScuderiaSlug/:secondaScuderiaSlug': 'ConfrontoScuderieStagioneNuova',
};
const PARAMETRO = { name: 'anno', in: 'query', description: 'Stagione su cui rispondere: quella in calendario, che vale anche senza il parametro, oppure 2026 per la stagione conclusa.', schema: { type: 'integer', minimum: 2026, maximum: 2100 } };

function descrivi(operazione, percorso) {
  const json = operazione.responses[200].content['application/json'];
  json.schema = { anyOf: [rif(RISPOSTA[percorso]), ...(percorso === '/home' ? [rif('HomeSenzaCalcoli')] : []), json.schema] };
  (operazione.parameters ??= []).push(PARAMETRO);
  operazione.description = `${operazione.description ?? ''} Risponde la stagione in calendario, nella forma ${RISPOSTA[percorso]}; con anno=2026 la stagione conclusa, nella forma della v1.`.trim();
  const errore = (description) => ({ description, content: { 'application/json': { schema: { oneOf: [rif('Errore'), rif('ErroreBreve')] } } } });
  operazione.responses[400] = errore('Parametri non validi. Con anno il corpo è ErroreBreve, per esempio CONFRONTO_IDENTICO');
  operazione.responses[404] = errore('Risorsa inesistente. Una stagione sconosciuta risponde ErroreBreve con STAGIONE_NON_DISPONIBILE');
}
module.exports = { crea, descrivi, RISPOSTA };
