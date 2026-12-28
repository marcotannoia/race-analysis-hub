const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.TRUST_PROXY = '1'; // come su Render
const app = require('../app');

// Render aggiunge in fondo il nodo di Cloudflare; dal dominio pubblico c'è prima anche quello di CloudFront.
const CLOUDFLARE = ['104.16.10.1', '172.70.3.9', '2606:4700::1'], CLOUDFRONT = ['130.176.1.5', '130.176.130.7'];
const TELEFONO_A = '203.0.113.10', TELEFONO_B = '198.51.100.20';

async function conServer(funzione) {
  const server = app.listen(0, '127.0.0.1'); await new Promise((ok) => server.once('listening', ok));
  try { await funzione(`http://127.0.0.1:${server.address().port}`); } finally { await new Promise((ok) => server.close(ok)); }
}
const catena = (...indirizzi) => ({ 'X-Forwarded-For': indirizzi.join(', ') });

test('la stessa persona resta la stessa qualunque nodo attraversi', () => conServer(async (base) => {
  const chi = async (...c) => (await fetch(`${base}/api/v1/lingue`, { headers: catena(...c) })).headers.get('ratelimit-policy').match(/pk=:(.*?):/)[1];
  const attesa = await chi(TELEFONO_A, CLOUDFLARE[0]);
  for (const nodo of CLOUDFLARE) {
    assert.equal(await chi(TELEFONO_A, nodo), attesa);
    for (const bordo of CLOUDFRONT) assert.equal(await chi(TELEFONO_A, bordo, nodo), attesa);
  }
  assert.notEqual(await chi(TELEFONO_B, CLOUDFRONT[0], CLOUDFLARE[0]), attesa);
  // Un indirizzo inventato da chi chiama sta prima del suo e non lo fa sembrare un altro.
  assert.equal(await chi('192.0.2.99', TELEFONO_A, CLOUDFLARE[0]), attesa);
}));

test('chi esaurisce gli invii del sondaggio non blocca gli altri', () => conServer(async (base) => {
  const invia = async (telefono) => (await fetch(`${base}/api/v2/sondaggio/voto`, { method: 'DELETE', headers: catena(telefono, CLOUDFRONT[0], CLOUDFLARE[0]) })).status;
  for (let i = 0; i < 30; i++) assert.equal(await invia(TELEFONO_A), 400); // senza codice: arriva al server ma non tocca il database
  assert.equal(await invia(TELEFONO_A), 429);
  assert.equal(await invia(TELEFONO_B), 400);
}));
