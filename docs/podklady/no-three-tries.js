const L = require('../docs/engine.js'); const V = require('./variants-tuned.json');
const v = V.variants.find(x => x.id === 'threeTries'); console.log('vahy bez tri pokusu:', JSON.stringify(v.weights)); console.log('vahy zaklad:', JSON.stringify(L.machineWeights));
const tuned = L.makeWeighted(v.weights), S = L.strategies, rules = { threeTries: false };
function duel(one, three, N, seed) { const rng = L.makeRng(seed); let w = 0; for (let g = 0; g < N; g++) { const seat = (rng() * 4) | 0; const p = [three, three, three, three]; p[seat] = one; if (L.playGame(p, rules, rng).winner === seat) w++; } const q = w / N; return (100 * q).toFixed(2) + ' ±' + (196 * Math.sqrt(q * (1 - q) / N)).toFixed(2); }
const N = 40000;
console.log('BEZ TRI POKUSU, 1 vs 3:');
console.log(' nasazovac vs 3 vudci   ', duel(S.deployer.pick, S.leader.pick, N, 1));
console.log(' vyladeny  vs 3 vudci   ', duel(tuned, S.leader.pick, N, 2));
console.log(' vyladeny  vs 3 nasazovaci', duel(tuned, S.deployer.pick, N, 3));
console.log(' vudce     vs 3 nasazovaci', duel(S.leader.pick, S.deployer.pick, N, 4));
console.log(' vudce     vs 3 vyladeni ', duel(S.leader.pick, tuned, N, 5));
console.log(' nasazovac vs 3 vyladeni ', duel(S.deployer.pick, tuned, N, 6));
