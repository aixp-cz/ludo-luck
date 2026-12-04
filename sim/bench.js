'use strict';
const Ludo = require('../docs/engine.js');
const N = 20000, rng = Ludo.makeRng(12345), pk = Ludo.strategies.leader.pick;
const wins = [0, 0, 0, 0]; let turns = 0, none = 0;
const t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) {
  const r = Ludo.playGame([pk, pk, pk, pk], undefined, rng);
  if (r.winner < 0) none++; else wins[r.winner]++;
  turns += r.turns;
}
const ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log(`${N} partií 4x leader: ${ms.toFixed(0)} ms (${(N / ms * 1000).toFixed(0)} partií/s)`);
console.log(`průměr kol: ${(turns / N).toFixed(1)}, bez vítěze: ${none}`);
console.log('výhry podle pořadí: ' + wins.map((w, i) => `P${i} ${(100 * w / N).toFixed(2)}%`).join('  '));
