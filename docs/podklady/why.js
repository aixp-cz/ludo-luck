const L = require('../docs/engine.js');
const S = L.strategies;
function run(picks, rules, N, seed) {
  const rng = L.makeRng(seed);
  const acc = { capBy: [0,0,0,0], capOf: [0,0,0,0], wins: [0,0,0,0], deployCaps: 0, victimOnOwnStart: 0, victimOnAttackerStart: 0, caps: 0, onTrackSum: 0, samples: 0 };
  for (let g = 0; g < N; g++) {
    const st = L.newGame(rules); let p = 0;
    while (st.winner < 0) {
      const ctx = L.startTurn(st, p); let again = true;
      while (again) {
        const die = 1 + ((rng() * 6) | 0);
        const mv = L.legalMoves(st, p, die);
        let m = null;
        if (mv.length) {
          m = mv.length === 1 ? mv[0] : picks[p](st, p, die, mv, rng);
          if (m.capture) { acc.caps++; if (m.deploy) acc.deployCaps++; if (st.pos[m.victim][m.victimPiece] === 0) acc.victimOnOwnStart++; }
        }
        again = L.afterRoll(st, ctx, die, m);
        if (st.winner >= 0) break;
      }
      let n = 0; for (let q = 0; q < 4; q++) for (const r of st.pos[q]) if (r >= 0 && r < 40) n++;
      acc.onTrackSum += n; acc.samples++;
      p = (p + 1) & 3;
    }
    acc.wins[st.winner]++;
    for (let q = 0; q < 4; q++) { acc.capBy[q] += st.captures[q]; acc.capOf[q] += st.captured[q]; }
  }
  return acc;
}
const N = 20000, f = (x) => (x / N).toFixed(2);
let a = run([S.last.pick, S.leader.pick, S.leader.pick, S.leader.pick], {}, N, 7);
console.log('OPATRNY (misto 1) vs 3 vudci: byl vyhozen/partii', f(a.capOf[0]), '| vudci prumer', f((a.capOf[1]+a.capOf[2]+a.capOf[3])/3), '| sam vyhodil', f(a.capBy[0]), 'vudci', f((a.capBy[1]+a.capBy[2]+a.capBy[3])/3), '| vyhry %', (100*a.wins[0]/N).toFixed(2));
const M = S.machine.pick;
for (const [name, rules] of [['zaklad', {}], ['povinne nasazeni', { mustDeploy: true }], ['bez tri pokusu', { threeTries: false }]]) {
  a = run([M, M, M, M], rules, N, 11);
  console.log(name.padEnd(18), 'vyhozeni/partii', f(a.caps), '| z toho nasazenim', f(a.deployCaps), '| obet stala na svem startu', f(a.victimOnOwnStart), '| figurek na okruhu prumerne', (a.onTrackSum / a.samples).toFixed(2));
}
