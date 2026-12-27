// Piloti e scuderie iscritti: elenco della stagione e, quando corre un sostituto, elenco del Gran Premio in corso.
const MAPPE = require('../../data/campioni-previsionali-2026.json');
const ELENCO = require('../../data/calendario-2027.json').piloti; // slug pilota → slug scuderia
const idDaSlug = { ...MAPPE.mappingPiloti, ...require('../../data/mapping-piloti-supplementari.json') };
const idScuderiaDaSlug = MAPPE.mappingScuderie;
const STAGIONE = Object.entries(ELENCO).map(([slug, scuderia]) => ({ slug, id: idDaSlug[slug], scuderia }));
let delGp = null; // [{ slug, id, scuderia, nome, codice, numero }], null quando corrono i titolari
const imposta = (elenco) => { delGp = elenco ?? null; };
const attuali = () => delGp ?? STAGIONE;
const sostituti = () => (delGp ?? []).filter((x) => !Object.hasOwn(ELENCO, x.slug));
const slugNoti = () => [...Object.keys(ELENCO), ...sostituti().map((x) => x.slug)];
const noto = (slug) => Object.hasOwn(ELENCO, slug) || sostituti().some((x) => x.slug === slug);
const idDi = (slug) => idDaSlug[slug] ?? sostituti().find((x) => x.slug === slug)?.id;
const scuderiaDi = (slug) => attuali().find((x) => x.slug === slug)?.scuderia ?? ELENCO[slug] ?? null;
const chiave = (elenco) => elenco.map((x) => `${x.id}|${x.scuderia}`).sort().join();
const uguali = (a, b) => chiave(a ?? STAGIONE) === chiave(b ?? STAGIONE);
// Chi entra e chi esce rispetto all'elenco della stagione, scuderia per scuderia.
function sostituzioni() {
  if (!delGp) return [];
  const presenti = new Set(delGp.map((x) => x.id)), assenti = STAGIONE.filter((x) => !presenti.has(x.id));
  return sostituti().map((x) => { const i = assenti.findIndex((y) => y.scuderia === x.scuderia); return { entra: x.id, esce: i < 0 ? null : assenti.splice(i, 1)[0].id, scuderia: x.scuderia }; });
}
module.exports = { ELENCO, STAGIONE, idDaSlug, idScuderiaDaSlug, imposta, attuali, slugNoti, noto, idDi, scuderiaDi, uguali, sostituzioni, scheda: (id) => sostituti().find((x) => x.id === id) ?? null };
