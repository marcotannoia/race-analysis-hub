const risorse=Object.keys(require('./risorse'));
const originale=require('../docs/openapi');
const SCHEMI={valutazioni:'Valutazione',prospetto:'Prospetto'};
const indice={type:['number','null'],minimum:0,maximum:100};
const Prospetto={type:'object',description:'Indice atteso di un pilota su un circuito della stagione nuova, dai dati osservati. Non è un risultato né una probabilità.',
  required:['anno','round','circuito_id','pilota_slug','scuderia_slug','overall','base'],properties:{
    anno:{type:'integer'},round:{type:'integer'},circuito_id:{type:'string'},gara:{type:'string'},data:{type:'string',format:'date'},
    pilota_slug:{type:'string'},pilota:{type:'string'},scuderia_slug:{type:'string'},
    overall:{...indice,description:'Media pesata: risultato 40, qualifica 25, passo 25, gomme 10; pesi rinormalizzati sui dati presenti.'},
    risultato:indice,qualifica:indice,passo:indice,gestione_gomme:indice,completamento:indice,affidabilita:indice,
    copertura_pesi:{type:'integer',minimum:0,maximum:100},gare_circuito:{type:'integer',minimum:0,description:'Gare del pilota su questo circuito dal 2023.'},
    base:{type:'string',enum:['storico_circuito_e_stagione','solo_stagione','dati_insufficienti']},
    dettagli:{type:'object'},metodo:{type:'string'},calcolato_il:{type:'string',format:'date-time'},fonti:{type:'array',items:{type:'string',format:'uri'}}}};
module.exports={openapi:'3.1.0',servers:[{url:'/'}],security:[],info:{title:'Race Analysis Hub — API relazionale',version:'2.0.0',license:require('../docs/openapi').info.license,
  description:'API pubblica e anonima. Comprende tre gruppi: elenchi relazionali paginati (massimo 100 righe), servizi applicativi con la struttura della v1 e funzioni dell\'app. '+
    'Sola lettura, tranne il voto al sondaggio e la registrazione di un telefono: 30 scritture ogni 15 minuti per indirizzo. '+
    'Valutazioni numeriche da 0 a 100; null significa dati insufficienti. I punteggi descrittivi non sono probabilità. '+
    'Le risorse GP sono limitate al GP in archivio; i risultati includono le sue edizioni precedenti. Il prospetto copre invece tutti i circuiti della stagione nuova. '+
    'Home, stagione, classifiche, Gran Premio attuale, previsione, schede e confronti rispondono sulla stagione in calendario; anno=2026 richiama la stagione conclusa. '+
    'Tempi e sessioni provengono da OpenF1 (CC BY-NC-SA 4.0, uso non commerciale); risultati e classifiche da F1DB (CC BY 4.0).'},
  paths:Object.fromEntries(risorse.map(r=>[`/api/v2/${r}`,{get:{operationId:`elenca_${r}_v2`,summary:`Elenco ${r}`,parameters:[
    {name:'limit',in:'query',schema:{type:'integer',minimum:1,maximum:100,default:100}},
    {name:'offset',in:'query',schema:{type:'integer',minimum:0,maximum:1000000,default:0}},
    ...require('./risorse')[r].filtri.map(name=>({name,in:'query',schema:{type:'string'}}))
  ],responses:{200:{description:'Pagina di risultati',content:{'application/json':{schema:{type:'object',required:['dati','paginazione'],properties:{dati:{type:'array',items:SCHEMI[r]?{$ref:`#/components/schemas/${SCHEMI[r]}`}:{type:'object'}},paginazione:{type:'object'}}}}}},400:{description:'Parametri non validi'},503:{description:'Database non disponibile'}}}}])),
  components:{schemas:{Valutazione:{type:'object',required:['analisi_id','anno','metrica','valore','campione','stato'],properties:{
    analisi_id:{type:'string'},anno:{type:'integer'},metrica:{type:'string'},
    valore:{type:'number',nullable:true,minimum:0,maximum:100},campione:{type:'integer',minimum:0},
    stato:{type:'string'},metodo:{type:'string'},ultimo_round_incluso:{type:['integer','null']},f1_analisi:{type:'object'}
  }}}}};

// I servizi compositi condividono il contratto applicativo, con testi editoriali e indici numerici v2.
const documento=module.exports;
const valutazione=documento.components.schemas.Valutazione;
documento.components=structuredClone(originale.components);
documento.components.schemas.Valutazione=valutazione;
documento.components.schemas.Prospetto=Prospetto;
documento.components.schemas.Valutazione.properties.valore={type:['number','null'],minimum:0,maximum:100};
const base=documento.components.schemas.AnalisiBase;
// Testi editoriali preservati, affidabilità meccanica numerica nella v2.
base.properties.affidabilita = {type:['number','null'],minimum:0,maximum:100};
base.properties.nota_bene = {type:'string'};
base.properties.considerazioni_finali = {type:'string'};
documento.components.schemas.Prestazioni.properties.affidabilita={type:['string','null'],description:'Testo editoriale compatibile con il client pubblicato. Il valore numerico è in analisi.affidabilita e analisi.valutazioni.affidabilita.'};
documento.components.schemas.ValutazioniNumeriche.properties.affidabilita={type:['number','null'],minimum:0,maximum:100};
for(const campo of ['aggiornatoIl','calcolatoIl']) documento.components.schemas.ClassificaPrevisionale.properties[campo]={type:'string',format:'date-time'};
documento.tags=originale.tags;
const stagioneNuova=require('./schemiStagioneNuova');
Object.assign(documento.components.schemas,stagioneNuova.crea(documento.components.schemas));
for(const [percorso] of require('./applicazione').percorsi){
  const chiave=percorso.replace(/:([A-Za-z]+)/g,'{$1}');
  const definizione=structuredClone(originale.paths[chiave]);
  definizione.get.operationId += '_v2';
  if (stagioneNuova.RISPOSTA[percorso]) stagioneNuova.descrivi(definizione.get,percorso);
  documento.paths['/api/v2'+chiave]=definizione;
}
documento.paths['/api/v2/health']={get:{operationId:'health_v2',summary:'Verifica accesso al database importato',responses:{200:{description:'Database disponibile'},503:{description:'Database non disponibile'}}}};
documento.paths['/api/v2/revisione-post-gp']={get:{operationId:'revisione_post_gp_v2',summary:'Giri osservati, revisione del modello e pattern esplorativi per i prossimi GP',responses:{200:{description:'Revisione con copertura, fonti, cutoff e limiti',content:{'application/json':{schema:{type:'object'}}}},404:{description:'Revisione non ancora disponibile'},503:{description:'Database non disponibile'}}}};
documento.paths['/api/v2']={get:{operationId:'indice_v2',summary:'Risorse e servizi disponibili',responses:{200:{description:'Indice API v2'}}}};
documento.paths['/api/v2/automazione']={get:{operationId:'automazione_gp_v2',summary:'Stato del controllo automatico post-GP',responses:{
  200:{description:'Configurazione, ultimo controllo e ultimo aggiornamento',content:{'application/json':{schema:{type:'object',properties:{
    abilitata:{type:'boolean'},intervalloMinuti:{type:'integer'},stato:{type:'string'},ultimoControlloIl:{type:'string',format:'date-time'},
    garaAttuale:{type:'string'},ultimoAggiornamentoIl:{type:'string',format:'date-time'},ultimoErrore:{type:['string','null']}}}}}},
  503:{description:'Database non disponibile'}}}};

delete documento.components.schemas.GaraBreve.properties.stato.const;
documento.components.schemas.GaraBreve.properties.stato.enum=['attuale'];
for(const p of ['/api/v2/gare/{garaSlug}','/api/v2/gare/{garaSlug}/piloti/{pilotaSlug}/analisi','/api/v2/gare/{garaSlug}/scuderie/{scuderiaSlug}/analisi'])
  documento.paths[p].get.description='Disponibile esclusivamente il Gran Premio attuale; gli altri GP restituiscono 404. Valutazioni numeriche 0–100 o null.';
Object.assign(documento.paths,require('./funzioniApp').contratto(),require('./funzioniMotogp').contratto());
documento.tags=[...(documento.tags || []),{name:'Funzioni app',description:'Calendario, piste, archivio, piloti, previsione automatica, sondaggio e servizi per l\'app.'},{name:'MotoGP',description:'Classe regina dal 1949 e stagione in corso. Dati da Wikipedia (CC BY-SA 4.0), Wikidata (CC0), OpenStreetMap (ODbL 1.0) e Open-Meteo (CC BY 4.0). Servizio non affiliato a MotoGP o Dorna.'}];
