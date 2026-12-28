// Indici per gara (2023+), uso delle gomme (2025+) e prospetto dei circuiti della stagione nuova.
// Riusa le formule pubblicate: posizione relativa, storico attenuato, stima v2 dei giri.
const { indicePosizione, regolare, round, media, descriviCampione, completamento, trend, attenuaStorico } = require('./overallSemantici');
const { selezionaEvidenze, stimaEvidenze } = require('./evidenzePrestazioni');
const { affidabilitaMeccanica } = require('./affidabilitaMeccanica');

const VERSIONE = 'archivio-gare-v1';
// Pesi dell'overall complessivo: esito 40, qualifica 25, passo 25, gomme 10.
// Gli elementi non misurati sono esclusi e i pesi rinormalizzati; sotto 50 niente overall.
const PESI = Object.freeze({ gara: 40, qualifica: 25, passo: 25, gomme: 10 });
const COPERTURA_MINIMA = 50;

function complessivo(valori) {
  let somma = 0, copertura = 0;
  for (const [k, peso] of Object.entries(PESI)) if (Number.isFinite(valori[k])) { somma += peso * valori[k]; copertura += peso; }
  return { overall: copertura >= COPERTURA_MINIMA ? round(somma / copertura) : null, copertura };
}
function mediaPesata(righe, valore, peso) {
  const valide = righe.filter((r) => Number.isFinite(r[valore]));
  const den = valide.reduce((s, r) => s + r[peso], 0);
  return den ? round(valide.reduce((s, r) => s + r[valore] * r[peso], 0) / den) : null;
}
const raggruppa = (righe, chiave) => {
  const m = new Map();
  for (const r of righe) { const k = chiave(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
};
const chiave = (r) => `${r.raceId}|${r.driverId}`;

function valutaGare({ risultati, qualifiche, griglie, soste, evidenze, stint, fonteRisultati }) {
  // Come negli overall pubblicati, anche la qualifica è rapportata ai partecipanti del GP.
  const partecipanti = raggruppa(risultati, (r) => r.raceId);
  const q = new Map(qualifiche.map((r) => [chiave(r), r])), g = new Map(griglie.map((r) => [chiave(r), r]));
  const pit = raggruppa(soste, chiave), st = raggruppa(stint, chiave);
  const giri = new Map(evidenze.sessioni.flatMap((s) => s.piloti.map((p) => [`${s.raceId}|${p.driverId}`, { ...p, fonti: s.fonti }])));
  return risultati.map((r) => {
    const k = chiave(r), quali = q.get(k), e = giri.get(k), miei = st.get(k) || [];
    const valori = {
      gara: regolare(r) ? indicePosizione(r.positionNumber, partecipanti.get(r.raceId).length) : null,
      qualifica: Number.isInteger(quali?.positionNumber) ? indicePosizione(quali.positionNumber, partecipanti.get(r.raceId).length) : null,
      passo: e?.passo.overall ?? null, gomme: e?.gomme.overall ?? null,
    };
    const c = complessivo(valori);
    return { raceId: r.raceId, driverId: r.driverId, constructorId: r.constructorId,
      griglia: g.get(k)?.positionNumber ?? null, posizioneQualifica: quali?.positionNumber ?? null,
      posizioneGara: r.positionNumber ?? null, testoGara: r.positionText, punti: r.points ?? 0, giri: r.laps ?? null,
      soste: pit.has(k) ? pit.get(k).length : r.pitStops ?? null, penalitaMs: r.timePenaltyMillis ?? null, ritiro: r.reasonRetired ?? null,
      ...valori, giriPasso: e?.passo.campione ?? 0, deltaPasso: e?.passo.deltaMedianoPercentuale ?? null, stintGomme: e?.gomme.campione ?? 0,
      durataGomme: mediaPesata(miei, 'overallDurata', 'giri'), prestazioneGomme: mediaPesata(miei, 'overallPrestazione', 'giri'),
      overall: c.overall, copertura: c.copertura,
      fonti: [fonteRisultati, ...(e ? [e.fonti.laps.url, e.fonti.stints.url] : [])] };
  });
}

const mediaDue = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? round((a + b) / 2) : null);

function usoGomme({ stint, qualifica }) {
  const uso = [];
  for (const righe of raggruppa(stint.filter((s) => s.mescola), (s) => `${chiave(s)}|${s.mescola}`).values()) {
    const s = righe[0], durata = mediaPesata(righe, 'overallDurata', 'giri'), prestazione = mediaPesata(righe, 'overallPrestazione', 'giri');
    uso.push({ raceId: s.raceId, sessione: 'RACE', driverId: s.driverId, constructorId: s.constructorId, mescola: s.mescola, codicePirelli: s.codicePirelli,
      set: righe.length, giri: righe.reduce((n, x) => n + x.giri, 0), migliorTempoMs: null, segmenti: [],
      durata, prestazione, overall: mediaDue(durata, prestazione), fonti: s.fonti });
  }
  for (const s of qualifica) uso.push({ raceId: s.raceId, sessione: 'QUALIFYING', driverId: s.driverId, constructorId: s.constructorId, mescola: s.mescola,
    codicePirelli: s.codicePirelli, set: s.set, giri: s.giri, migliorTempoMs: s.migliorTempoMs, segmenti: s.segmenti,
    durata: null, prestazione: s.overallPrestazione, overall: s.overallPrestazione, fonti: s.fonti });
  return uso;
}

function mescolePerSessione(uso, stint) {
  const longest = new Map(), perGara = new Map();
  for (const s of stint.filter((x) => x.verificato && x.mescola)) {
    const k = `${s.raceId}|${s.mescola}`;
    longest.set(k, Math.max(longest.get(k) || 0, s.giri)); perGara.set(s.raceId, Math.max(perGara.get(s.raceId) || 0, s.giri));
  }
  return [...raggruppa(uso, (u) => `${u.raceId}|${u.sessione}|${u.mescola}`).values()].map((righe) => {
    const u = righe[0], gara = u.sessione === 'RACE', max = gara ? longest.get(`${u.raceId}|${u.mescola}`) ?? null : null;
    // Durata della mescola: suo stint più lungo contro il più lungo della gara con qualsiasi mescola.
    const durata = max ? round(100 * max / perGara.get(u.raceId)) : null;
    const base = gara ? stint.filter((s) => s.raceId === u.raceId && s.mescola === u.mescola) : righe.map((r) => ({ overallPrestazione: r.prestazione, giri: 1 }));
    const prestazione = mediaPesata(base, 'overallPrestazione', 'giri');
    return { raceId: u.raceId, sessione: u.sessione, mescola: u.mescola, codicePirelli: u.codicePirelli, piloti: righe.length,
      set: righe.reduce((n, r) => n + r.set, 0), giri: righe.reduce((n, r) => n + r.giri, 0), stintMassimo: max, durata, prestazione,
      overall: gara ? mediaDue(durata, prestazione) : prestazione, campione: base.filter((b) => Number.isFinite(b.overallPrestazione)).length };
  });
}

// `recenti` (gara → numero progressivo) sono le gare che descrivono la forma attuale; se manca, valgono quelle di `annoStagione`.
function prospettoCircuiti({ calendario, piloti, scuderie, risultati, qualifiche, evidenze, annoStagione, fonte, recenti = null }) {
  const numerosita = new Map();
  for (const r of risultati) numerosita.set(r.raceId, (numerosita.get(r.raceId) || 0) + 1);
  const conFonte = (m) => ({ ...m, fonti: [fonte] });
  const recente = (r) => (recenti ? recenti.has(r.raceId) : r.year === annoStagione);
  // Le gare recenti possono stare a cavallo di due stagioni: per le stime contano come una sola, in ordine.
  const forma = { sessioni: evidenze.sessioni.filter(recente).map((s) => ({ ...s, year: annoStagione, round: recenti?.get(s.raceId) ?? s.round })) };
  const ultimo = Math.max(0, ...forma.sessioni.map((s) => s.round)) + 1;
  const out = [];
  for (const [slug, driverId] of Object.entries(piloti)) {
    const rs = risultati.filter((r) => r.driverId === driverId), qs = qualifiche.filter((r) => r.driverId === driverId);
    const sr = rs.filter(recente), qr = qs.filter(recente);
    const giri = selezionaEvidenze(forma, { year: annoStagione, driverId });
    const stagione = { gara: conFonte(descriviCampione(sr, 'gara', numerosita)), qualifica: conFonte(descriviCampione(qr, 'qualifica', numerosita)),
      passo: stimaEvidenze(giri, 'passo', ultimo), gomme: stimaEvidenze(giri, 'gomme', ultimo),
      completamento: conFonte(completamento(sr)), affidabilita: conFonte(affidabilitaMeccanica(sr)) };
    for (const c of calendario) {
      const qui = (r) => r.circuitId === c.circuitId, edizioni = rs.filter(qui), qe = qs.filter(qui);
      const giriQui = evidenze.sessioni.filter((s) => s.circuitId === c.circuitId).flatMap((s) => s.piloti.filter((p) => p.driverId === driverId).map((p) => ({ year: s.year, ...p })));
      const osservato = (tipo) => { const v = giriQui.map((p) => p[tipo].overall).filter(Number.isFinite); return { overall: v.length ? round(media(v)) : null, campione: v.length }; };
      const storico = { gara: descriviCampione(edizioni, 'gara', numerosita), qualifica: descriviCampione(qe, 'qualifica', numerosita), passo: osservato('passo'), gomme: osservato('gomme') };
      const valori = {}, dettagli = {};
      for (const k of Object.keys(PESI)) {
        const a = attenuaStorico({ overall: storico[k].overall, campione: storico[k].campione }, stagione[k]);
        valori[k] = a.overall ?? stagione[k].overall ?? null;
        dettagli[k] = { circuito: storico[k].overall, campioneCircuito: storico[k].campione, stagione: stagione[k].overall, campioneStagione: stagione[k].campione, valore: valori[k] };
      }
      const t = complessivo(valori), conStorico = Object.values(storico).some((x) => x.campione > 0);
      out.push({ stagione: c.stagione, circuitId: c.circuitId, pilota: slug, scuderia: scuderie[slug], gareCircuito: edizioni.length, ...valori,
        completamento: stagione.completamento.overall, affidabilita: stagione.affidabilita.overall, overall: t.overall, copertura: t.copertura,
        base: conStorico ? 'storico_circuito_e_stagione' : Object.values(valori).some(Number.isFinite) ? 'solo_stagione' : 'dati_insufficienti',
        dettagli: { indici: dettagli, pesi: PESI, stagioneRiferimento: annoStagione, edizioni: edizioni.sort((a, b) => a.year - b.year).map((r) => ({ anno: r.year, scuderia: r.constructorId, gara: r.positionText,
          qualifica: qe.find((x) => x.raceId === r.raceId)?.positionText ?? null, passo: giriQui.find((p) => p.year === r.year)?.passo.overall ?? null, gomme: giriQui.find((p) => p.year === r.year)?.gomme.overall ?? null })) } });
    }
  }
  return out;
}

// Punteggi di fine stagione (senza GP): stesse dimensioni e formule degli overall pubblicati.
function stagioneConclusa({ entita, campo, risultati, qualifiche, evidenze, anno }) {
  const numerosita = new Map();
  for (const r of risultati) numerosita.set(r.raceId, (numerosita.get(r.raceId) || 0) + 1);
  const ultimo = Math.max(...risultati.filter((r) => r.year === anno).map((r) => r.round));
  return Object.entries(entita).flatMap(([slug, id]) => {
    const rs = risultati.filter((r) => r[campo] === id && r.year === anno), qs = qualifiche.filter((r) => r[campo] === id && r.year === anno);
    if (!rs.length) return [];
    const giri = selezionaEvidenze(evidenze, { year: anno, ...(campo === 'driverId' ? { driverId: id } : { constructorIds: [id] }) });
    const m = { performance: descriviCampione(rs, 'gara', numerosita), qualifying: descriviCampione(qs, 'qualifica', numerosita), completion: completamento(rs),
      trend: trend(rs, numerosita), race_pace: stimaEvidenze(giri, 'passo', ultimo + 1), tyre_management: stimaEvidenze(giri, 'gomme', ultimo + 1), reliability: affidabilitaMeccanica(rs) };
    return Object.entries(m).map(([dimensione, v]) => ({ slug, dimensione, valore: v.overall ?? null, campione: v.campione || 0,
      giri: ['race_pace', 'tyre_management'].includes(dimensione), fonti: v.fonti }));
  });
}

function controlla({ gare, stint, uso, mescole, prospetto, calendario, numeroPiloti }) {
  const errori = [], nel = (v) => v === null || v === undefined || (Number.isFinite(v) && v >= 0 && v <= 100);
  for (const [nome, righe, campi] of [['gare', gare, ['gara', 'qualifica', 'passo', 'gomme', 'durataGomme', 'prestazioneGomme', 'overall']],
    ['stint', stint, ['overallDurata', 'overallPrestazione']], ['uso', uso, ['durata', 'prestazione', 'overall']],
    ['mescole', mescole, ['durata', 'prestazione', 'overall']], ['prospetto', prospetto, ['gara', 'qualifica', 'passo', 'gomme', 'completamento', 'affidabilita', 'overall']]])
    for (const r of righe) for (const c of campi) if (!nel(r[c])) errori.push(`${nome}: ${c} fuori scala ${JSON.stringify(r).slice(0, 120)}`);
  for (const r of gare) {
    const v = Object.keys(PESI).map((k) => r[k]).filter(Number.isFinite);
    if (r.overall !== null && (r.overall < Math.min(...v) - 0.1 || r.overall > Math.max(...v) + 0.1)) errori.push(`Overall incoerente ${chiave(r)}`);
    if (r.ritiro && r.gara !== null) errori.push(`Ritiro con indice gara ${chiave(r)}`);
  }
  const uff = new Map(gare.map((r) => [chiave(r), r.giri]));
  for (const [k, v] of raggruppa(stint, chiave)) {
    // Gli squalificati non hanno giri in classifica: vale il cronometraggio.
    if (uff.get(k) !== null && v.reduce((n, s) => n + s.giri, 0) !== uff.get(k)) errori.push(`Giri degli stint diversi dai giri ufficiali ${k}`);
    v.forEach((s, i) => { if (s.giroInizio !== (i ? v[i - 1].giroFine + 1 : 1)) errori.push(`Stint non contigui ${k}`); });
  }
  if (prospetto.length !== calendario.length * numeroPiloti) errori.push('Prospetto incompleto');
  return errori;
}
module.exports = { VERSIONE, PESI, complessivo, mediaPesata, valutaGare, usoGomme, mescolePerSessione, prospettoCircuiti, stagioneConclusa, controlla };
