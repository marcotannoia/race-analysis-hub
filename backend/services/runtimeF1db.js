// Lo snapshot pubblicato è persistito nell'audit post-GP, non nel disco effimero Render.
const snapshot = require('../data/f1db-v2026.17.0-derivato.json');
let campioniRuntime = null;
let verificatoIl = 0;
let versione = null;
let ultimaModifica = null;
let inCorso;
let evidenzeRuntime = null;

function applicaRuntime(runtime) {
  if (!runtime?.snapshot || !runtime?.campioni) throw new Error('Snapshot runtime incompleto');
  Object.assign(snapshot.metadati, runtime.snapshot.metadati);
  for (const [k,v] of Object.entries(runtime.snapshot)) if(k !== 'metadati') snapshot[k]=v;
  campioniRuntime=runtime.campioni;
  evidenzeRuntime=runtime.evidenze || null;
}

// L'archivio pesa decine di MB: si guarda solo la data dell'ultima modifica e il contenuto si legge se è cambiata.
async function controlla(pool) {
  const {ultimo}=(await pool.query("select max(applied_at)::text ultimo from editorial.post_gp_update")).rows[0];
  if(ultimo && ultimo!==ultimaModifica){
    // Carica il modulo che verifica gli hash dei file di training prima degli input runtime.
    require('./classificaCalibrata');
    const {rows:[riga]}=await pool.query("select applied_at::text versione,payload->'runtime' runtime from editorial.post_gp_update where payload ? 'runtime' order by applied_at desc limit 1");
    if(riga && riga.versione!==versione){
      applicaRuntime(riga.runtime);
      require('../middleware/cacheApiV1').svuota();
      versione=riga.versione;
    }
    ultimaModifica=ultimo;
  }
  verificatoIl=Date.now();
}

async function caricaRuntime(pool, forza=false) {
  if(forza && inCorso){await inCorso.catch(()=>{});return caricaRuntime(pool,true);}
  if (!forza && Date.now()-verificatoIl<30000) return;
  if (!inCorso) inCorso=controlla(pool).finally(()=>{inCorso=null;});
  // Con i dati già in memoria le pagine non aspettano: la novità arriva appena letta.
  if(!forza && ultimaModifica){
    inCorso.catch(e=>console.error('Controllo degli aggiornamenti non riuscito:',e.message));
    return;
  }
  return inCorso;
}

module.exports={applicaRuntime,caricaRuntime,campioniCorrenti:base=>campioniRuntime || base,evidenzeCorrenti:base=>evidenzeRuntime || base};
