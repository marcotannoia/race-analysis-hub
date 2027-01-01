const TESTI_PREVISIONI = Object.freeze({
  it: {
    fattori: {
      scuderiaCompatibilitaPilotaCircuito: "Compatibilità piloti-circuito",
      scuderiaAndamentoUltimi4Gp: "Andamento scuderia negli ultimi 4 GP",
      scuderiaAndamentoUltime4Qualifiche: "Andamento scuderia nelle ultime 4 qualifiche",
      scuderiaStoricoPersonale: "Storico scuderia sul circuito",
      compatibilitaPilotaCircuito: "Compatibilità pilota-circuito",
      andamentoUltimi4Gp: "Andamento pilota negli ultimi 4 GP",
      andamentoUltime4Qualifiche: "Andamento pilota nelle ultime 4 qualifiche",
      storicoPersonaleCircuito: "Storico personale sul circuito",
      andamento2026: "Andamento 2026",
      compatibilitaVetturaCircuito: "Compatibilità vettura-circuito",
      risultatiCircuitiSimili: "Risultati su circuiti simili",
      aggiornamentiTecnici: "Aggiornamenti tecnici pertinenti",
      confidenzaPilotaCircuito: "Confidenza pilota-circuito",
      qualifica2026: "Qualifica 2026",
      andamentoScuderiaRecente: "Andamento scuderia negli ultimi 3 GP",
      storicoPersonale: "Storico personale",
      passoGaraRecente: "Andamento negli ultimi 3 GP",
      gestioneGomme: "Gestione gomme",
      affidabilitaERischi: "Affidabilità e rischi",
      penalita: "Penalità in griglia",
      qualificaGp: "Qualifica di questo GP",
      scuderiaQualificaGp: "Qualifica della scuderia in questo GP",
      meteoEsperienzaPilota: "Esperienza del pilota sul bagnato",
      meteoScuderia: "Storico sul bagnato della coppia piloti",
    },
    stati: {
      nessunaInformazione: "Nessuna informazione",
      vantaggioNonRilevato: "Vantaggio non rilevato",
      pocoPertinente: "Poco pertinente",
      possibile: "Possibile, da verificare",
      giaIntrodotto: "Già introdotto, effetto da confermare",
      nessunPacchetto: "Nessun pacchetto confermato",
      confermato: "Confermato per il circuito",
      annunciato: "Annunciato, da verificare",
      soloAffidabilita: "Intervento di affidabilità",
    },
    note: {
      nessunVantaggio: "Non viene attribuito alcun vantaggio tecnico.",
      vantaggioAssente: "L'aggiornamento non ha mostrato un beneficio reale.",
      pocoPertinente:
        "Il possibile beneficio riguarda aspetti poco rilevanti per questo circuito.",
      nessunPacchetto:
        "Le migliorie ipotetiche non vengono conteggiate come vantaggio.",
      evidenzaAlta:
        "Il vantaggio è pesato in base ad ampiezza e pertinenza con le caratteristiche della pista.",
      evidenzaBassa:
        "Il beneficio resta ridotto finché componenti ed effetto non sono verificati in pista.",
      soloAffidabilita:
        "L'intervento non riceve un bonus prestazionale perché riguarda soltanto l'affidabilità.",
    },
    livelli: { bassa: "bassa", media: "media", alta: "alta" },
    sintesi: (primo, secondo) =>
      `I fattori più favorevoli sono ${primo} e ${secondo}.`,
  },
  en: {
    fattori: {
      scuderiaCompatibilitaPilotaCircuito: "Drivers-circuit compatibility",
      scuderiaAndamentoUltimi4Gp: "Team form over the last 4 Grands Prix",
      scuderiaAndamentoUltime4Qualifiche: "Team form over the last 4 qualifying sessions",
      scuderiaStoricoPersonale: "Team record at this circuit",
      compatibilitaPilotaCircuito: "Driver-circuit compatibility",
      andamentoUltimi4Gp: "Driver form over the last 4 Grands Prix",
      andamentoUltime4Qualifiche: "Driver form over the last 4 qualifying sessions",
      storicoPersonaleCircuito: "Personal record at this circuit",
      andamento2026: "2026 driver performance",
      compatibilitaVetturaCircuito: "Car-circuit compatibility",
      risultatiCircuitiSimili: "Results on similar circuits",
      aggiornamentiTecnici: "Relevant technical upgrades",
      confidenzaPilotaCircuito: "Driver-circuit confidence",
      qualifica2026: "2026 qualifying",
      andamentoScuderiaRecente: "Team performance in the last 3 Grands Prix",
      storicoPersonale: "Personal track record",
      passoGaraRecente: "Trend over the last 3 Grands Prix",
      gestioneGomme: "Tyre management",
      affidabilitaERischi: "Reliability and risks",
      penalita: "Grid penalty",
      qualificaGp: "Qualifying at this Grand Prix",
      scuderiaQualificaGp: "Team qualifying at this Grand Prix",
      meteoEsperienzaPilota: "Driver experience in wet conditions",
      meteoScuderia: "Wet-condition record of the driver pairing",
    },
    stati: {
      nessunaInformazione: "No information available",
      vantaggioNonRilevato: "No benefit observed",
      pocoPertinente: "Limited relevance",
      possibile: "Possible, to be verified",
      giaIntrodotto: "Already introduced, effect to be confirmed",
      nessunPacchetto: "No upgrade package confirmed",
      confermato: "Confirmed for this circuit",
      annunciato: "Announced, to be verified",
      soloAffidabilita: "Reliability-only change",
    },
    note: {
      nessunVantaggio: "No technical advantage is assigned.",
      vantaggioAssente: "The upgrade has not shown a tangible benefit.",
      pocoPertinente:
        "The potential benefit concerns aspects of limited relevance to this circuit.",
      nessunPacchetto:
        "Hypothetical improvements are not counted as an advantage.",
      evidenzaAlta:
        "The advantage is weighted according to its scope and relevance to the circuit characteristics.",
      evidenzaBassa:
        "The benefit remains limited until the components and their effect are verified on track.",
      soloAffidabilita:
        "No performance bonus is assigned because the change only concerns reliability.",
    },
    livelli: { bassa: "low", media: "medium", alta: "high" },
    sintesi: (primo, secondo) =>
      `The strongest factors are ${primo} and ${secondo}.`,
  },
  fr: {
    fattori: {
      scuderiaCompatibilitaPilotaCircuito: "Compatibilité pilotes-circuit",
      scuderiaAndamentoUltimi4Gp: "Forme de l'écurie sur les 4 derniers GP",
      scuderiaAndamentoUltime4Qualifiche: "Forme de l'écurie sur les 4 dernières qualifications",
      scuderiaStoricoPersonale: "Historique de l'écurie sur le circuit",
      compatibilitaPilotaCircuito: "Compatibilité pilote-circuit",
      andamentoUltimi4Gp: "Forme du pilote sur les 4 derniers GP",
      andamentoUltime4Qualifiche: "Forme du pilote sur les 4 dernières qualifications",
      storicoPersonaleCircuito: "Historique personnel sur le circuit",
      andamento2026: "Performance du pilote en 2026",
      compatibilitaVetturaCircuito: "Compatibilité voiture-circuit",
      risultatiCircuitiSimili: "Résultats sur des circuits similaires",
      aggiornamentiTecnici: "Évolutions techniques pertinentes",
      confidenzaPilotaCircuito: "Confiance pilote-circuit",
      qualifica2026: "Qualifications 2026",
      andamentoScuderiaRecente: "Performance de l’écurie sur les 3 derniers Grands Prix",
      storicoPersonale: "Historique personnel",
      passoGaraRecente: "Tendance sur les 3 derniers Grands Prix",
      gestioneGomme: "Gestion des pneus",
      affidabilitaERischi: "Fiabilité et risques",
      penalita: "Pénalité sur la grille",
      qualificaGp: "Qualifications de ce GP",
      scuderiaQualificaGp: "Qualifications de l'écurie sur ce GP",
      meteoEsperienzaPilota: "Expérience du pilote sur piste mouillée",
      meteoScuderia: "Historique sur piste mouillée du duo de pilotes",
    },
    stati: {
      nessunaInformazione: "Aucune information disponible",
      vantaggioNonRilevato: "Aucun avantage constaté",
      pocoPertinente: "Pertinence limitée",
      possibile: "Possible, à vérifier",
      giaIntrodotto: "Déjà introduite, effet à confirmer",
      nessunPacchetto: "Aucun ensemble d'évolutions confirmé",
      confermato: "Confirmé pour ce circuit",
      annunciato: "Annoncé, à vérifier",
      soloAffidabilita: "Modification de fiabilité uniquement",
    },
    note: {
      nessunVantaggio: "Aucun avantage technique n'est attribué.",
      vantaggioAssente: "L'évolution n'a pas montré de bénéfice réel.",
      pocoPertinente:
        "Le bénéfice potentiel concerne des aspects peu pertinents pour ce circuit.",
      nessunPacchetto:
        "Les améliorations hypothétiques ne sont pas comptabilisées comme un avantage.",
      evidenzaAlta:
        "L'avantage est pondéré selon son ampleur et sa pertinence pour les caractéristiques du circuit.",
      evidenzaBassa:
        "Le bénéfice reste limité tant que les composants et leur effet ne sont pas vérifiés en piste.",
      soloAffidabilita:
        "Aucun bonus de performance n'est attribué, car la modification concerne uniquement la fiabilité.",
    },
    livelli: { bassa: "faible", media: "moyenne", alta: "élevée" },
    sintesi: (primo, secondo) =>
      `Les facteurs les plus favorables sont ${primo} et ${secondo}.`,
  },
  pt: {
    fattori: {
      scuderiaCompatibilitaPilotaCircuito: "Compatibilidade pilotos-circuito",
      scuderiaAndamentoUltimi4Gp: "Forma da equipa nos últimos 4 GP",
      scuderiaAndamentoUltime4Qualifiche: "Forma da equipa nas últimas 4 qualificações",
      scuderiaStoricoPersonale: "Histórico da equipa no circuito",
      compatibilitaPilotaCircuito: "Compatibilidade piloto-circuito",
      andamentoUltimi4Gp: "Forma do piloto nos últimos 4 GP",
      andamentoUltime4Qualifiche: "Forma do piloto nas últimas 4 qualificações",
      storicoPersonaleCircuito: "Histórico pessoal no circuito",
      andamento2026: "Desempenho do piloto em 2026",
      compatibilitaVetturaCircuito: "Compatibilidade carro-circuito",
      risultatiCircuitiSimili: "Resultados em circuitos semelhantes",
      aggiornamentiTecnici: "Atualizações técnicas relevantes",
      confidenzaPilotaCircuito: "Confiança piloto-circuito",
      qualifica2026: "Qualificação de 2026",
      andamentoScuderiaRecente: "Desempenho da equipa nos últimos 3 GP",
      storicoPersonale: "Histórico pessoal",
      passoGaraRecente: "Tendência nos últimos 3 Grandes Prémios",
      gestioneGomme: "Gestão dos pneus",
      affidabilitaERischi: "Fiabilidade e riscos",
      penalita: "Penalização na grelha",
      qualificaGp: "Qualificação deste GP",
      scuderiaQualificaGp: "Qualificação da equipa neste GP",
      meteoEsperienzaPilota: "Experiência do piloto em pista molhada",
      meteoScuderia: "Histórico em pista molhada da dupla de pilotos",
    },
    stati: {
      nessunaInformazione: "Nenhuma informação disponível",
      vantaggioNonRilevato: "Nenhum benefício observado",
      pocoPertinente: "Relevância limitada",
      possibile: "Possível, a verificar",
      giaIntrodotto: "Já introduzida, efeito a confirmar",
      nessunPacchetto: "Nenhum pacote de atualizações confirmado",
      confermato: "Confirmado para este circuito",
      annunciato: "Anunciado, a verificar",
      soloAffidabilita: "Alteração apenas de fiabilidade",
    },
    note: {
      nessunVantaggio: "Não é atribuída qualquer vantagem técnica.",
      vantaggioAssente: "A atualização não demonstrou um benefício real.",
      pocoPertinente:
        "O possível benefício diz respeito a aspetos pouco relevantes para este circuito.",
      nessunPacchetto:
        "As melhorias hipotéticas não são contabilizadas como vantagem.",
      evidenzaAlta:
        "A vantagem é ponderada de acordo com a dimensão e a relevância para as características do circuito.",
      evidenzaBassa:
        "O benefício permanece reduzido até que os componentes e o seu efeito sejam verificados em pista.",
      soloAffidabilita:
        "Não é atribuído qualquer bónus de desempenho, porque a alteração diz respeito apenas à fiabilidade.",
    },
    livelli: { bassa: "baixa", media: "média", alta: "alta" },
    sintesi: (primo, secondo) =>
      `Os fatores mais favoráveis são ${primo} e ${secondo}.`,
  },
  es: {
    fattori: {
      scuderiaCompatibilitaPilotaCircuito: "Compatibilidad pilotos-circuito",
      scuderiaAndamentoUltimi4Gp: "Rendimiento de la escudería en los últimos 4 GP",
      scuderiaAndamentoUltime4Qualifiche: "Rendimiento de la escudería en las últimas 4 clasificaciones",
      scuderiaStoricoPersonale: "Historial de la escudería en el circuito",
      compatibilitaPilotaCircuito: "Compatibilidad piloto-circuito",
      andamentoUltimi4Gp: "Rendimiento del piloto en los últimos 4 GP",
      andamentoUltime4Qualifiche: "Rendimiento del piloto en las últimas 4 clasificaciones",
      storicoPersonaleCircuito: "Historial personal en el circuito",
      andamento2026: "Rendimiento del piloto en 2026",
      compatibilitaVetturaCircuito: "Compatibilidad coche-circuito",
      risultatiCircuitiSimili: "Resultados en circuitos similares",
      aggiornamentiTecnici: "Actualizaciones técnicas relevantes",
      confidenzaPilotaCircuito: "Confianza piloto-circuito",
      qualifica2026: "Clasificación de 2026",
      andamentoScuderiaRecente: "Rendimiento del equipo en los últimos 3 GP",
      storicoPersonale: "Historial personal",
      passoGaraRecente: "Tendencia en los últimos 3 Grandes Premios",
      gestioneGomme: "Gestión de neumáticos",
      affidabilitaERischi: "Fiabilidad y riesgos",
      penalita: "Penalización en parrilla",
      qualificaGp: "Clasificación de este GP",
      scuderiaQualificaGp: "Clasificación de la escudería en este GP",
      meteoEsperienzaPilota: "Experiencia del piloto en mojado",
      meteoScuderia: "Historial en mojado de la pareja de pilotos",
    },
    stati: {
      nessunaInformazione: "No hay información disponible",
      vantaggioNonRilevato: "No se ha observado ninguna ventaja",
      pocoPertinente: "Relevancia limitada",
      possibile: "Posible, pendiente de verificación",
      giaIntrodotto: "Ya introducida, efecto pendiente de confirmación",
      nessunPacchetto: "No hay ningún paquete de mejoras confirmado",
      confermato: "Confirmado para este circuito",
      annunciato: "Anunciado, pendiente de verificación",
      soloAffidabilita: "Cambio exclusivo de fiabilidad",
    },
    note: {
      nessunVantaggio: "No se asigna ninguna ventaja técnica.",
      vantaggioAssente: "La actualización no ha mostrado un beneficio real.",
      pocoPertinente:
        "El posible beneficio afecta a aspectos poco relevantes para este circuito.",
      nessunPacchetto:
        "Las mejoras hipotéticas no se contabilizan como una ventaja.",
      evidenzaAlta:
        "La ventaja se pondera según su alcance y relevancia para las características del circuito.",
      evidenzaBassa:
        "El beneficio sigue siendo limitado hasta que los componentes y su efecto se verifiquen en pista.",
      soloAffidabilita:
        "No se asigna ninguna bonificación de rendimiento porque el cambio solo afecta a la fiabilidad.",
    },
    livelli: { bassa: "baja", media: "media", alta: "alta" },
    sintesi: (primo, secondo) =>
      `Los factores más favorables son ${primo} y ${secondo}.`,
  },
  de: {
    fattori: {
      scuderiaCompatibilitaPilotaCircuito: "Fahrer-Strecken-Kompatibilität",
      scuderiaAndamentoUltimi4Gp: "Teamform der letzten 4 Grands Prix",
      scuderiaAndamentoUltime4Qualifiche: "Teamform der letzten 4 Qualifyings",
      scuderiaStoricoPersonale: "Teambilanz auf der Strecke",
      compatibilitaPilotaCircuito: "Fahrer-Strecken-Kompatibilität",
      andamentoUltimi4Gp: "Fahrerform der letzten 4 Grands Prix",
      andamentoUltime4Qualifiche: "Fahrerform der letzten 4 Qualifyings",
      storicoPersonaleCircuito: "Persönliche Bilanz auf der Strecke",
      andamento2026: "Fahrerleistung 2026",
      compatibilitaVetturaCircuito: "Fahrzeug-Strecken-Kompatibilität",
      risultatiCircuitiSimili: "Ergebnisse auf ähnlichen Strecken",
      aggiornamentiTecnici: "Relevante technische Updates",
      confidenzaPilotaCircuito: "Fahrer-Strecken-Vertrauen",
      qualifica2026: "Qualifying 2026",
      andamentoScuderiaRecente: "Teamleistung in den letzten 3 Grands Prix",
      storicoPersonale: "Persönliche Streckenbilanz",
      passoGaraRecente: "Trend der letzten 3 Grands Prix",
      gestioneGomme: "Reifenmanagement",
      affidabilitaERischi: "Zuverlässigkeit und Risiken",
      penalita: "Startplatzstrafe",
      qualificaGp: "Qualifying dieses Grand Prix",
      scuderiaQualificaGp: "Team-Qualifying dieses Grand Prix",
      meteoEsperienzaPilota: "Erfahrung des Fahrers bei Nässe",
      meteoScuderia: "Nassbilanz des Fahrerduos",
    },
    stati: {
      nessunaInformazione: "Keine Informationen verfügbar",
      vantaggioNonRilevato: "Kein Vorteil erkennbar",
      pocoPertinente: "Begrenzte Relevanz",
      possibile: "Möglich, noch zu überprüfen",
      giaIntrodotto: "Bereits eingeführt, Wirkung noch zu bestätigen",
      nessunPacchetto: "Kein Update-Paket bestätigt",
      confermato: "Für diese Strecke bestätigt",
      annunciato: "Angekündigt, noch zu überprüfen",
      soloAffidabilita: "Reine Zuverlässigkeitsänderung",
    },
    note: {
      nessunVantaggio: "Es wird kein technischer Vorteil angerechnet.",
      vantaggioAssente: "Das Update hat keinen tatsächlichen Vorteil gezeigt.",
      pocoPertinente:
        "Der mögliche Vorteil betrifft Aspekte, die für diese Strecke wenig relevant sind.",
      nessunPacchetto:
        "Hypothetische Verbesserungen werden nicht als Vorteil gewertet.",
      evidenzaAlta:
        "Der Vorteil wird entsprechend seinem Umfang und seiner Relevanz für die Streckencharakteristik gewichtet.",
      evidenzaBassa:
        "Der Vorteil bleibt begrenzt, bis die Komponenten und ihre Wirkung auf der Strecke überprüft wurden.",
      soloAffidabilita:
        "Es wird kein Leistungsvorteil angerechnet, da die Änderung nur die Zuverlässigkeit betrifft.",
    },
    livelli: { bassa: "niedrig", media: "mittel", alta: "hoch" },
    sintesi: (primo, secondo) =>
      `Die günstigsten Faktoren sind ${primo} und ${secondo}.`,
  },
});

function testiPrevisione(lingua = "it") {
  return TESTI_PREVISIONI[lingua] || TESTI_PREVISIONI.it;
}

module.exports = { TESTI_PREVISIONI, testiPrevisione };
