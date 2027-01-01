// Correzioni ai testi già salvati: le stesse dei modelli in testiEvidenze.js e testiRevisioneSemantica.js.
// Ripeterle non cambia nulla. I numeri, le sigle e i nomi restano identici.
const { testoAggiornamentiFia } = require('../../i18n/metodi');

const REGOLE = {
  it: [
    [/\b1 giri confrontabili\b/g, '1 giro confrontabile'], [/\b1 giri di stint\b/g, '1 giro di stint'], [/\b1 stint confrontabili\b/g, '1 stint confrontabile'],
    [/\bdai 1 GP precedenti\b/g, 'dal 1 GP precedente'], [/\b1 esiti regolari\b/g, '1 esito regolare'], [/\b1 sessioni\b/g, '1 sessione'], [/\b1 gare\b/g, '1 gara'], [/\b1 interventi SC\b/g, '1 intervento SC'],
    [/; 1 giri(?=[;.])/g, '; 1 giro'],
  ],
  en: [
    [/\bno recorded cause does not rule out other incidents/g, 'the absence of a recorded cause does not rule out other incidents'],
    [/\b1 comparable (lap|stint)s\b/g, '1 comparable $1'], [/\b1 stint laps\b/g, '1 stint lap'], [/\bthe 1 preceding GPs\b/g, 'the 1 preceding GP'], [/\b1 regular outcomes\b/g, '1 regular outcome'],
    [/\b1 sessions\b/g, '1 session'], [/\b1 races\b/g, '1 race'], [/; 1 laps(?=[;.])/g, '; 1 lap'],
    [/\bSession acquired:/g, 'Session recorded:'], [/\bAcquired history:/g, 'Recorded history:'], [/the 2026 nomination is not yet confirmed by acquired sources/g, 'the 2026 selection is not yet confirmed by the sources consulted'],
  ],
  fr: [
    [/aucune cause enregistrée n'exclut d'autres incidents/g, "l'absence de cause enregistrée n'exclut pas d'autres incidents"],
    [/modèle sémantique, pas probabilités/g, 'modèle sémantique, pas des probabilités'], [/les plus faibles, pas résultats/g, 'les plus faibles, pas des résultats'], [/Estimation, pas probabilité\./g, "C'est une estimation, pas une probabilité."],
    [/jusqu’au tour de championnat/g, 'jusqu’à la manche'], [/derniers 3 GP/g, '3 derniers GP'], [/Session acquise/g, 'Séance enregistrée'], [/Historique acquis\b/g, 'Historique enregistré'],
    [/ ?; nomination 2026 pas encore confirmée par les sources acquises/g, ' ; la sélection 2026 n’est pas encore confirmée par les sources consultées'],
    [/\b([01]) tours comparables(?= ?;)/g, '$1 tour comparable'], [/\b([01]) tours de relais/g, '$1 tour de relais'], [/\b([01]) relais comparables/g, '$1 relais comparable'], [/à partir des 1 GP précédents/g, 'à partir du 1 GP précédent'],
    [/(?<![\d,.])([01]) résultats réguliers/g, '$1 résultat régulier'], [/(?<![\d,.])([01]) sessions\b/g, '$1 session'], [/(?<![\d,.])([01]) courses\b/g, '$1 course'], [/(?<![\d,.])([01]) interventions SC/g, '$1 intervention SC'], [/; ([01]) tours(?=[;.]| ;)/g, '; $1 tour'],
    [/^(?:Aucune sanction|Aucune pénalité|Aucun penalty) n’a été publiée? pour (.+?) (?:chez|à) Zandvoort\./, 'Aucune pénalité n’a été publiée pour $1 à Zandvoort.'],
    [/car une substitution hors quota ou une décision/g, 'car un remplacement hors quota ou une décision'],
    [/Il a déjà purgé un penalty à Spa lié à de nouveaux éléments de l’unité de puissance : ce penalty ne se transfère pas automatiquement, mais un remplacement supplémentaire hors quota pourrait en générer un autre\./g, 'Il a déjà purgé à Spa une pénalité liée à de nouveaux éléments de l’unité de puissance : elle n’est pas reportée automatiquement, mais un nouveau remplacement hors quota pourrait en entraîner une autre.'],
    [/(?<=[^\s;]);(?= |$)/gm, ' ;'], [/(\d)%/g, '$1 %'],
  ],
  pt: [
    [/nesta temporada/g, 'nesta época'], [/Evidência da temporada atual/g, 'Dados da época atual'], [/Sessão adquirida:/g, 'Sessão recolhida:'], [/Histórico adquirido:/g, 'Histórico recolhido:'],
    [/nomeação 2026 ainda não confirmada pelas fontes adquiridas/g, 'seleção 2026 ainda não confirmada pelas fontes consultadas'],
    [/\b1 voltas comparáveis/g, '1 volta comparável'], [/\b1 voltas de stint/g, '1 volta de stint'], [/\b1 stints comparáveis/g, '1 stint comparável'], [/a partir dos 1 GP anteriores/g, 'a partir do 1 GP anterior'],
    [/\b1 resultados regulares/g, '1 resultado regular'], [/\b1 sessões/g, '1 sessão'], [/\b1 corridas/g, '1 corrida'], [/\b1 intervenções SC/g, '1 intervenção SC'], [/; 1 voltas(?=[;.])/g, '; 1 volta'],
    [/^Não foi publicad[ao] (?:qualquer|nenhum) (?:penalização|penalidade|penálti) para (.+?) (?:no|em) Zandvoort\./, 'Não foi publicada qualquer penalização para $1 em Zandvoort.'],
    [/Já cumpriu uma penalidade em Spa ligada a novos elementos da unidade de potência: essa penalidade não se transfere automaticamente, mas uma substituição adicional fora da quota pode gerar outra\./g, 'Já cumpriu em Spa uma penalização ligada a novos elementos da unidade de potência: essa penalização não transita automaticamente, mas uma nova substituição fora da quota pode originar outra.'],
  ],
  es: [
    [/Clasificación y calificación difieren de la parrilla de salida/g, 'El resultado de carrera y la clasificación difieren de la parrilla de salida'], [/rendimiento y calificación son índices/g, 'rendimiento y clasificación son índices'],
    [/Sesión adquirida:/g, 'Sesión registrada:'], [/Histórico adquirido:/g, 'Histórico registrado:'], [/por las fuentes adquiridas/g, 'por las fuentes consultadas'],
    [/\b1 vueltas comparables/g, '1 vuelta comparable'], [/\b1 vueltas de tanda/g, '1 vuelta de tanda'], [/\b1 tandas comparables/g, '1 tanda comparable'], [/a partir de los 1 GP anteriores/g, 'a partir del 1 GP anterior'],
    [/\b1 resultados regulares/g, '1 resultado regular'], [/\b1 sesiones/g, '1 sesión'], [/\b1 carreras/g, '1 carrera'], [/\b1 intervenciones SC/g, '1 intervención SC'], [/; 1 vueltas(?=[;.])/g, '; 1 vuelta'],
    [/^No se ha publicado (?:ninguna|ningún) (?:penalización|sanción|penalti) para (.+?) en Zandvoort\./, 'No se ha publicado ninguna penalización para $1 en Zandvoort.'],
    [/Ya ha cumplido un penalti en Spa vinculado a nuevos elementos de la unidad de potencia: ese penalti no se transfiere automáticamente, pero una sustitución adicional fuera de la cuota podría generar otro\./g, 'Ya ha cumplido en Spa una penalización vinculada a nuevos elementos de la unidad de potencia: esa sanción no se traslada automáticamente, pero otra sustitución por encima del cupo podría generar una nueva.'],
    [/una sustitución fuera de cuota o una decisión/g, 'una sustitución por encima del cupo o una decisión'],
  ],
  de: [
    [/keine erfasste Ursache schließt andere Zwischenfälle nicht aus/g, 'fehlt eine erfasste Ursache, schließt das andere Zwischenfälle nicht aus'],
    [/\b1 vergleichbare Runden/g, '1 vergleichbare Runde'], [/\b1 Stint-Runden/g, '1 Stint-Runde'], [/\b1 vergleichbaren Stints/g, '1 vergleichbaren Stint'], [/aus den 1 vorherigen GP/g, 'aus dem 1 vorherigen GP'],
    [/\b1 regulären Ergebnissen/g, '1 regulären Ergebnis'], [/\b1 Sessions/g, '1 Session'], [/; 1 Runden(?=[;.])/g, '; 1 Runde'],
    [/^(?:Es wurde keine Strafe für (.+?) in Zandvoort veröffentlicht\.)/, 'Es wurde für $1 in Zandvoort keine Strafe veröffentlicht.'],
    [/Die Situation muss in den FIA-Dokumenten des Wochenendes erneut überprüft werden, da eine Substitution außerhalb der Quoten oder eine Entscheidung der Stewards dies ändern kann\./g, 'Die Lage muss in den FIA-Dokumenten des Wochenendes erneut geprüft werden, da ein Austausch über das Kontingent hinaus oder eine Entscheidung der Stewards sie ändern kann.'],
    [/Er hat bereits eine Strafe in Spa verbüßt, die mit neuen Elementen der Antriebseinheit verbunden ist: Diese Strafe wird nicht automatisch übertragen, aber ein weiterer Ersatz außerhalb der Quote könnte eine weitere hervorrufen\./g, 'Er hat bereits in Spa eine Strafe wegen neuer Komponenten der Antriebseinheit verbüßt: Sie wird nicht automatisch übertragen, aber ein weiterer Austausch über das Kontingent hinaus könnte eine neue nach sich ziehen.'],
  ],
};
// Il nome della scuderia conteneva una spiegazione in italiano: Sauber resta fra le denominazioni storiche.
const correggiNome = (testo) => testo.replaceAll('Audi (linea Sauber)', 'Audi');
const correggiTesto = (testo, lingua) => REGOLE[lingua].reduce((t, [da, a]) => t.replace(da, a), correggiNome(testo));

// Il testo fuori da "traduzioni" è italiano; dentro, la lingua è quella della chiave. I link non si toccano.
function correggi(valore, lingua = 'it') {
  if (typeof valore === 'string') return /^https?:/.test(valore) ? valore : correggiTesto(valore, lingua);
  if (Array.isArray(valore)) return valore.map((v) => correggi(v, lingua));
  if (!valore || typeof valore !== 'object') return valore;
  return Object.fromEntries(Object.entries(valore).map(([k, v]) => [k, k === 'traduzioni' && v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).map(([l, t]) => [l, REGOLE[l] ? correggi(t, l) : t])) : correggi(v, lingua)]));
}
// Gli aggiornamenti FIA erano stati scritti solo in italiano: dai dati ufficiali salvati si ricava il testo in ogni lingua.
function correggiDocumento(documento) {
  const esito = correggi(documento), fia = esito.aggiornamentiTecniciUfficiali;
  if (fia?.fonte === 'FIA' && esito.traduzioni) for (const [l, t] of Object.entries(esito.traduzioni)) {
    t.aggiornamentiInArrivo = testoAggiornamentiFia({ ritirato: fia.stato === 'ritirato', nessunAggiornamento: fia.nessunAggiornamento, componenti: fia.componenti }, l);
  }
  return esito;
}
module.exports = { REGOLE, correggiTesto, correggi, correggiDocumento };
