const nomine = require('../data/nomine-pirelli-finale-2026.json');
const testi = require('../scripts/lib/testiEvidenze');

function aggiornaNomine(piano, gare) {
  for (const gara of gare.filter(g => g.stagione === 2026 && nomine.gare[g.slug])) {
    let documento = piano.modifiche.find(d => d.collection_name === 'gare' && d.mongo_id === String(gara._id));
    if (!documento) {
      documento = { collection_name: 'gare', mongo_id: String(gara._id), payload: structuredClone(gara) };
      piano.modifiche.push(documento);
    }
    const g = documento.payload, mescole = nomine.gare[g.slug];
    g.overallSemantici ||= {};
    g.overallSemantici.gomme = { ...g.overallSemantici.gomme, nomina2026: mescole,
      statoNomina: 'confermata_pirelli', fonteNomina: nomine.fonte, pubblicatoIl: nomine.pubblicatoIl };
    g.fonti = [...new Set([...(g.fonti || []), nomine.fonte])];
    g.traduzioni ||= {};
    for (const [lang, t] of Object.entries(testi)) {
      g.traduzioni[lang] ||= {};
      const conferma = t.nomina.replace('{mescole}', mescole);
      const precedente = g.traduzioni[lang].gommeStrategia || (lang === 'it' ? g.gommeStrategia : '') || '';
      // Conserva le osservazioni storiche già presenti dopo la nomina.
      g.traduzioni[lang].gommeStrategia = precedente.includes(t.nonNomina)
        ? precedente.replace(t.nonNomina, conferma)
        : precedente.startsWith(conferma) ? precedente : `${conferma}. ${precedente}`.trim();
      if (lang === 'it') g.gommeStrategia = g.traduzioni[lang].gommeStrategia;
    }
  }
}

module.exports = { aggiornaNomine };
