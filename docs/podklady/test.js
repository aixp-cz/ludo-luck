'use strict';
const assert = require('assert');
const Ludo = require('../docs/engine.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok', name); }
function g(rules) { return Ludo.newGame(rules); }
const ids = (ms) => ms.map(m => m.piece);

t('deploy only on 6', () => {
  const s = g();
  for (let d = 1; d <= 5; d++) assert.strictEqual(Ludo.legalMoves(s, 0, d).length, 0);
  const m = Ludo.legalMoves(s, 0, 6);
  assert.strictEqual(m.length, 4); assert(m[0].deploy && m[0].to === 0 && m[0].from === -1);
});
t('own piece blocks deploy and move', () => {
  const s = g(); s.pos[0] = [0, -1, 3, -1];
  assert.strictEqual(Ludo.legalMoves(s, 0, 6).filter(m => m.deploy).length, 0);
  s.pos[0] = [0, 3, -1, -1];
  assert.strictEqual(Ludo.legalMoves(s, 0, 3).filter(m => m.piece === 0).length, 0);
});
t('capture', () => {
  const s = g(); s.pos[0] = [5, -1, -1, -1]; s.pos[1] = [(15 - 10 + 40) % 40 + 0, -1, -1, -1];
  // player1 rel r -> abs (10+r)%40 ; want abs 8 => rel 38
  s.pos[1] = [38, -1, -1, -1];
  const ms = Ludo.legalMoves(s, 0, 3);
  assert.strictEqual(ms.length, 1); assert(ms[0].capture && ms[0].victim === 1 && ms[0].victimPiece === 0);
  Ludo.applyMove(s, 0, ms[0]);
  assert.strictEqual(s.pos[1][0], -1); assert.strictEqual(s.pos[0][0], 8);
  assert.strictEqual(s.captures[0], 1); assert.strictEqual(s.captured[1], 1); assert.strictEqual(s.lastCapturedBy[1], 0);
});
t('exact roll into home, no overshoot', () => {
  const s = g(); s.pos[0] = [40, 41, 38, -1];
  assert.deepStrictEqual(Ludo.legalMoves(s, 0, 6).map(m => m.piece), [3]);
  s.pos[0] = [39, -1, -1, -1];
  assert.strictEqual(Ludo.legalMoves(s, 0, 4)[0].to, 43);
  assert.strictEqual(Ludo.legalMoves(s, 0, 5).length, 0);
});
t('no capture in home; win', () => {
  const s = g(); s.pos[0] = [43, 42, 41, 39]; s.pos[1] = [-1, -1, -1, -1];
  const m = Ludo.legalMoves(s, 0, 1);
  assert.strictEqual(m.length, 1); assert(!m[0].capture);
  Ludo.applyMove(s, 0, m[0]);
  assert.strictEqual(s.winner, 0);
});
t('jumpInHome=false', () => {
  const s = g({ jumpInHome: false }); s.pos[0] = [38, 41, -1, -1];
  assert.strictEqual(Ludo.legalMoves(s, 0, 4).filter(m => m.piece === 0).length, 0); // 38->42 passes 41
  assert.strictEqual(Ludo.legalMoves(s, 0, 2).filter(m => m.piece === 0).length, 1); // 40
  const s2 = g(); s2.pos[0] = [38, 41, -1, -1];
  assert.strictEqual(Ludo.legalMoves(s2, 0, 4).filter(m => m.piece === 0).length, 1);
});
t('mustCapture', () => {
  const s = g({ mustCapture: true }); s.pos[0] = [5, 20, -1, -1]; s.pos[1] = [38, -1, -1, -1];
  const ms = Ludo.legalMoves(s, 0, 3);
  assert.strictEqual(ms.length, 1); assert(ms[0].capture);
  const s2 = g(); s2.pos[0] = [5, 20, -1, -1]; s2.pos[1] = [38, -1, -1, -1];
  assert.strictEqual(Ludo.legalMoves(s2, 0, 3).length, 2);
});
t('mustDeploy', () => {
  const s = g({ mustDeploy: true }); s.pos[0] = [5, -1, -1, -1];
  const ms = Ludo.legalMoves(s, 0, 6); assert(ms.length === 3 && ms.every(m => m.deploy));
  const s2 = g(); s2.pos[0] = [5, -1, -1, -1];
  assert.strictEqual(Ludo.legalMoves(s2, 0, 6).length, 4);
});
t('mustClearStart', () => {
  const s = g({ mustClearStart: true }); s.pos[0] = [0, 7, -1, -1];
  const ms = Ludo.legalMoves(s, 0, 3); assert.deepStrictEqual(ids(ms), [0]);
  s.pos[0] = [0, 7, 9, 13]; assert.strictEqual(Ludo.legalMoves(s, 0, 3).length, 4);
});
t('safeStart', () => {
  const s = g({ safeStart: true }); s.pos[0] = [5, -1, -1, -1]; s.pos[1] = [0, -1, -1, -1]; // abs 10
  assert.strictEqual(Ludo.legalMoves(s, 0, 5).length, 0);
  const s2 = g(); s2.pos[0] = [5, -1, -1, -1]; s2.pos[1] = [0, -1, -1, -1];
  assert(Ludo.legalMoves(s2, 0, 5)[0].capture);
});
t('danger', () => {
  const s = g(); s.pos[1] = [0, -1, -1, -1]; // abs 10
  assert.strictEqual(Ludo.danger(s, 0, 13), 1);
  assert.strictEqual(Ludo.danger(s, 0, 17), 0);
  assert.strictEqual(Ludo.danger(s, 0, 10), 1 + 0); // abs10: opp1 piece at same field d=0 ->0, stack of p1 start=10 ->+1
  assert.strictEqual(Ludo.danger(s, 0, 45), 0);
});
t('three tries', () => {
  const s = g(); let c = Ludo.startTurn(s, 0);
  assert.strictEqual(c.triesLeft, 3);
  assert.strictEqual(Ludo.afterRoll(s, c, 2, null), true);
  assert.strictEqual(Ludo.afterRoll(s, c, 3, null), true);
  assert.strictEqual(Ludo.afterRoll(s, c, 4, null), false);
  c = Ludo.startTurn(s, 0); assert.strictEqual(Ludo.afterRoll(s, c, 6, null), true);
  const s2 = g({ threeTries: false }); c = Ludo.startTurn(s2, 0);
  assert.strictEqual(c.triesLeft, 1); assert.strictEqual(Ludo.afterRoll(s2, c, 2, null), false);
  const s3 = g(); s3.pos[0] = [5, -1, -1, -1]; c = Ludo.startTurn(s3, 0);
  assert.strictEqual(c.triesLeft, 1);
  const mv = Ludo.legalMoves(s3, 0, 6)[0];
  assert.strictEqual(Ludo.afterRoll(s3, c, 6, mv), true);
  assert.strictEqual(Ludo.afterRoll(s3, c, 2, Ludo.legalMoves(s3, 0, 2)[0]), false);
});
t('determinism', () => {
  const ks = Object.keys(Ludo.strategies);
  const mk = (seed) => { const r = Ludo.makeRng(seed); return Ludo.playGame([0,1,2,3].map(i => Ludo.strategies[ks[(i+seed)%ks.length]].pick), undefined, r); };
  assert.deepStrictEqual(mk(42), mk(42));
});
t('2000 random games finish', () => {
  const rng = Ludo.makeRng(7), pk = Ludo.strategies.random.pick;
  for (let i = 0; i < 2000; i++) {
    const r = Ludo.playGame([pk, pk, pk, pk], undefined, rng);
    assert(r.winner >= 0 && r.winner < 4); assert(r.turns < 5000);
  }
});
t('all strategies play legal games', () => {
  const rng = Ludo.makeRng(3);
  const rules = { mustCapture: true, mustDeploy: true, mustClearStart: true, safeStart: true, jumpInHome: false };
  for (const id in Ludo.strategies) {
    const pk = Ludo.strategies[id].pick;
    for (let i = 0; i < 20; i++) assert(Ludo.playGame([pk, pk, pk, pk], rules, rng).winner >= 0, id);
  }
});
console.log(n + ' testů prošlo');
