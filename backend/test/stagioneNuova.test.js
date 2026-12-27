const test = require('node:test'); const assert = require('node:assert/strict');
const express = require('express');
const { classifica, RISPOSTE } = require('../services/app/stagioneNuova');
const { creaRouterApplicazione } = require('../relational/applicazione');

const riga = (pilota, posizione, punti, tipo = 'RACE_RESULT') => ({ pilota, posizione, punti, tipo });

test('prima della prima gara tutti a zero e senza posizione', () => {
  const c = classifica([], 'pilota', ['a', 'b']);
  assert.deepEqual([...c.values()], [{ posizione: null, punti: 0, vittorie: 0 }, { posizione: null, punti: 0, vittorie: 0 }]);
});

test('la sprint dà punti ma non vittorie, e a parità decidono i piazzamenti', () => {
  const c = classifica([riga('a', 2, 18), riga('b', 1, 25), riga('a', 1, 8, 'SPRINT_RACE_RESULT'), riga('c', 3, 15), riga('d', 4, 15)], 'pilota', ['d', 'c', 'b', 'a']);
  assert.deepEqual(c.get('a'), { posizione: 1, punti: 26, vittorie: 0 });
  assert.deepEqual(c.get('b'), { posizione: 2, punti: 25, vittorie: 1 });
  assert.equal(c.get('c').posizione, 3); assert.equal(c.get('d').posizione, 4);
});

test('i servizi: senza anno e nel 2026 rispondono quelli di sempre, altri anni sono rifiutati', async (t) => {
  const nomi = ['home', 'stagione', 'elencaLingue', 'classificaPrevisionale', 'classificaPiloti', 'classificaScuderie', 'dettaglioPilota', 'dettaglioScuderia', 'garaAttuale', 'qualificaGaraAttuale', 'analisiPilotaPerGara', 'analisiScuderiaPerGara', 'dettaglioGara', 'confrontoPiloti', 'confrontoScuderie'];
  const previsione = { modello: 'x', confrontoCircuiti: {}, classifica: [{ posizione: 1, fattori: [1], dettagliFattori: {} }] };
  const app = express().use(creaRouterApplicazione(Object.fromEntries(nomi.map((n) => [n, (q, r) => r.json(n === 'home' ? { classificaPrevisionale: previsione } : { nome: n })]))));
  const server = app.listen(0); t.after(() => server.close());
  const leggi = async (p) => { const r = await fetch(`http://127.0.0.1:${server.address().port}${p}`); return [r.status, await r.json()]; };
  assert.deepEqual((await leggi('/home'))[1].classificaPrevisionale, previsione);
  assert.deepEqual((await leggi('/home?anno=2026'))[1].classificaPrevisionale, { modello: 'x', classifica: [{ posizione: 1 }] });
  assert.deepEqual(await leggi('/stagione?anno=2026'), [200, { nome: 'stagione' }]);
  assert.deepEqual(await leggi('/home?anno=2025'), [404, { errore: 'STAGIONE_NON_DISPONIBILE' }]);
  assert.equal((await leggi('/classifiche/piloti?anno=2027'))[0], 400);
});

test('ogni percorso della stagione nuova esiste fra i servizi v2', () => {
  const noti = new Set(require('../relational/applicazione').percorsi.map(([p]) => p));
  for (const p of Object.keys(RISPOSTE)) assert.ok(noti.has(p), p);
  const { paths } = require('../relational/openapi');
  assert.ok(paths['/api/v2/home'].get.parameters.some((p) => p.name === 'anno'));
});
