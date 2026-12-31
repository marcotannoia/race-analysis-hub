// Costruisce pagine nello stesso formato della fonte, con piloti e risultati scelti dal test.

function paginaStagione({ anno, calendario, piloti, corse, costruttori = [], squadre = [] }) {
  const intestazioni = calendario.map((g) => `! [[${g.pagina}|${g.sigla}]]<br />{{flagicon|${g.naz}}}`).join('\n');
  const punti = (nome) => corse.reduce((s, c) => s + (c.gara.find((r) => r.nome === nome)?.punti ?? 0) + (c.sprint.find((r) => r.nome === nome)?.punti ?? 0), 0);
  const casella = (nome, g) => { const c = corse.find((x) => x.pagina === g.pagina); if (!c) return '| '; const r = c.annullata ? 'C' : c.tabella?.[nome] ?? c.gara.find((x) => x.nome === nome)?.pos ?? 'DNS', s = c.sprint.find((x) => x.nome === nome); return `| ${r}${s && s.pos <= 9 ? `<sup>${s.pos}</sup>` : ''}`; };
  const classifica = [...piloti].sort((a, b) => punti(b.nome) - punti(a.nome));
  return `{{Short description|test}}
==Teams and riders==
{| class="wikitable"
!Team
!Constructor
!Motorcycle
!No.
!Rider
!Rounds
${piloti.map((p) => `|-\n| {{flagicon|ITA}} [[${p.team}]]\n! [[${p.moto}]]\n| ${p.moto} X\n| ${p.num}\n| {{flagicon|${p.naz}}} [[${p.link ?? p.nome}|${p.nome}]]\n| All`).join('\n')}
|}
==Calendar==
{| class="wikitable"
!Round
!Date
!Grand Prix
!Circuit
${calendario.map((g) => `|-\n! ${g.round}\n| ${g.giorno}\n|{{flagicon|${g.naz}}} [[${g.serie}|${g.ufficiale}]]\n|[[${g.circuito}]], [[Città]]`).join('\n')}
|}
==Results and standings==
===Riders' standings===
{| class="wikitable"
! Pos.
! Rider
! Bike
! Team
${intestazioni}
! Pts
${classifica.map((p, i) => `|-\n! ${i + 1}\n| {{flagicon|${p.naz}}} [[${p.link ?? p.nome}|${p.nome}]]\n| [[${p.moto}]]\n| [[${p.team}]]\n${calendario.map((g) => casella(p.nome, g)).join('\n')}\n! ${punti(p.nome)}`).join('\n')}
|}
===Constructors' standings===
{| class="wikitable"
! Pos.
! Constructor
${intestazioni}
! Pts
${costruttori.map(([n, v], i) => `|-\n! ${i + 1}\n| [[${n}]]\n${calendario.map(() => '| 1').join('\n')}\n! ${v}`).join('\n')}
|-
| colspan="${calendario.length + 3}" | Source: test
|}
===Teams' standings===
{| class="wikitable"
! Pos.
! Team
${intestazioni}
! Pts
${squadre.map(([n, v], i) => `|-\n! ${i + 1}\n| [[${n}]]\n${calendario.map(() => '| 1').join('\n')}\n! ${v}`).join('\n')}
|}
`;
}
// Tabelle delle prove: la sessione si riconosce dal documento citato nella testata.
const tabellaProve = (titolo, sigle, v, chi) => `====${titolo}====\n{| class="wikitable"\n! rowspan="2" | Pos.\n! rowspan="2" | No.\n! rowspan="2" | Biker\n! rowspan="2" | Team\n! rowspan="2" | Constructor\n! colspan="${sigle.length}" | Time results\n|-\n${sigle.map((x) => `! [https://esempio.test/MotoGP/${x}/Classification.pdf ${x}]`).join('\n')}\n${v.map((r, i) => `|-\n! ${i + 1}\n${chi(r.nome)}\n${sigle.map((_, k) => `| 1:3${k}.${String(100 + i)}`).join('\n')}`).join('\n')}\n|}`;
function paginaGara({ gp, piloti, gara = [], sprint = [], qualifica = [], prove = [], km = 4.554 }) {
  const di = (n) => piloti.find((p) => p.nome === n), chi = (n) => { const p = di(n); return `| ${p.num}\n| {{flagicon|${p.naz}}} [[${p.link ?? p.nome}|${p.nome}]]\n| [[${p.team}]]\n| [[${p.moto}]]`; };
  const risultati = (v) => `{| class="wikitable"\n! Pos.\n! No.\n! Rider\n! Team\n! Manufacturer\n! Laps\n! Time/Retired\n! Grid\n! Points\n${v.map((r) => `|-\n! ${r.pos ?? 'Ret'}\n${chi(r.nome)}\n| ${r.giri ?? 20}\n| ${r.tempo ?? (r.pos ? '+1.000' : 'Accident')}\n| ${r.griglia}\n| ${r.punti || ''}`).join('\n')}\n|}`;
  return `{{Infobox Grand Prix motorcycle race report
| Grand Prix = ${gp}
| Course_km = ${km}
| Pole_Rider_MotoGP = [[${di(qualifica[0]?.nome)?.link ?? qualifica[0]?.nome ?? ''}]]
| Pole_Time_MotoGP = 1:28.652
| Fast_Rider_MotoGP = [[${di(gara[0]?.nome)?.link ?? gara[0]?.nome ?? ''}]]
| Fast_Time_MotoGP = 1:30.487 on lap 5
}}
${prove.length ? `==Practice session==\n===MotoGP===\n${prove.map(([t, sigle]) => tabellaProve(t, sigle, qualifica, chi)).join('\n')}\n===Moto2===\n${tabellaProve('Practice', ['FP1'], qualifica.toReversed(), chi)}\n` : ''}==Qualifying==
===MotoGP===
{| class="wikitable"
! Pos.
! No.
! Rider
! Team
! Constructor
! Q1
! Q2
! Final<br />grid
${qualifica.map((r) => `|-\n! ${r.pos}\n${chi(r.nome)}\n| Qualified to Q2\n| 1:${28 + r.pos / 10}00\n| ${r.pos}`).join('\n')}
|}
${sprint.length ? `==MotoGP Sprint==\n${risultati(sprint)}\n` : ''}${gara.length ? `==Race==\n===MotoGP===\n${risultati(gara)}\n===Moto2===\n${risultati(gara.toReversed().map((r, i) => ({ ...r, pos: i + 1 })))}\n` : ''}`;
}
module.exports = { paginaStagione, paginaGara };
