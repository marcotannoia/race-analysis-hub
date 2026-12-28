// Chi chiama arriva passando da Cloudflare (davanti a Render) e, dal dominio pubblico, anche da CloudFront.
// Senza saltare i loro nodi, i limiti di richieste conterebbero i nodi e non le persone.
const { BlockList, isIP } = require("node:net");
const { cloudflare, cloudfront } = require("../data/reti-intermediari.json");

const reti = new BlockList();
for (const rete of [...cloudflare, ...cloudfront]) {
  const [indirizzo, bit] = rete.split("/");
  reti.addSubnet(indirizzo, Number(bit), isIP(indirizzo) === 6 ? "ipv6" : "ipv4");
}

function eIntermediario(indirizzo) {
  const versione = isIP(indirizzo);
  return versione !== 0 && reti.check(indirizzo, versione === 6 ? "ipv6" : "ipv4");
}

// Regola "trust proxy" di Express: i primi salti sono fidati sempre, poi solo i nodi conosciuti. Con un nodo nuovo,
// non ancora in elenco, il limite torna a contare quel nodo finché non si aggiorna il file.
const creaFiducia = (salti) => (indirizzo, salto) => salto < salti || eIntermediario(indirizzo);

module.exports = { creaFiducia, eIntermediario };
