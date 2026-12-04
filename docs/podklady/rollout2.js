'use strict';
// Pocitac s rozumem (H), tie-break test (T), kontrola harnessu (K: machine bez rolloutu).
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');
const fs = require('fs');
const path = require('path');
const Ludo = require('../docs/engine.js');

const MACHINE = Ludo.strategies.machine.pick;
const LEADER = Ludo.strategies.leader.pick;

function mix(a, b, c) {
  let h = (a ^ 0x9E3779B9) >>> 0;
  h = Math.imul(h ^ (b + 0x7F4A7C15), 0x85EBCA6B) >>> 0;
  h = Math.imul(h ^ (h >>> 13) ^ (c + 0x165667B1), 0xC2B2AE35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function finish(state, player, ctx, again, rng) {
  for (let steps = 0; steps < 20000; steps++) {
    if (state.winner >= 0) return state.winner;
    if (!again) { player = (player + 1) & 3; ctx = Ludo.startTurn(state, player); }
    const die = 1 + Math.floor(rng() * 6);
    const moves = Ludo.legalMoves(state, player, die);
    if (moves.length) {
      const m = moves.length === 1 ? moves[0] : MACHINE(state, player, die, moves, rng);
      again = Ludo.afterRoll(state, ctx, die, m);
    } else again = Ludo.afterRoll(state, ctx, die, null);
  }
  return -1;
}

const key = (m) => m.from + ',' + m.to;

// vrati pole vyher [i][k] pro kazdy tah (par. dohrávky: stejny seed k)
function simulate(state, player, ctx, die, ms, N, base) {
  const res = ms.map(() => new Uint8Array(N));
  for (let k = 0; k < N; k++) {
    const seed = mix(base, k, 1);
    for (let i = 0; i < ms.length; i++) {
      const c = Ludo.cloneState(state);
      const cc = { player: ctx.player, triesLeft: ctx.triesLeft };
      const again = Ludo.afterRoll(c, cc, die, ms[i]);
      const w = finish(c, player, cc, again, Ludo.makeRng(seed));
      if (w === player) res[i][k] = 1;
    }
  }
  return res;
}

function decide(mode, state, player, ctx, die, moves, N, rng, stats) {
  const mm = MACHINE(state, player, die, moves, rng);
  if (mode === 'K') return mm;
  const ms = []; let dep = false;
  for (const m of moves) { if (m.deploy) { if (dep) continue; dep = true; } ms.push(m); }
  if (ms.length < 2) return mm;
  let mi = ms.findIndex((m) => key(m) === key(mm));
  if (mi < 0) mi = ms.findIndex((m) => m.deploy && mm.deploy);
  if (mi < 0) mi = 0;
  const base = (rng() * 4294967296) >>> 0;
  const res = simulate(state, player, ctx, die, ms, N, base);
  if (mode === 'T') {
    const wins = res.map((a) => a.reduce((s, x) => s + x, 0));
    let bi = 0;
    for (let i = 1; i < ms.length; i++) if (wins[i] > wins[bi]) bi = i;
    return (wins[bi] - wins[mi] >= 4) ? ms[bi] : ms[mi];
  }
  // H
  stats.decisions++;
  let bestZ = -Infinity, bestI = -1, bestD = 0;
  for (let i = 0; i < ms.length; i++) {
    if (i === mi) continue;
    let sum = 0, sq = 0;
    for (let k = 0; k < N; k++) { const d = res[i][k] - res[mi][k]; sum += d; sq += d * d; }
    const D = sum / N;
    const varr = Math.max(0, (sq - N * D * D) / (N - 1));
    const se = Math.sqrt(varr) / Math.sqrt(N);
    const z = se > 0 ? D / se : (D > 0 ? Infinity : (D < 0 ? -Infinity : 0));
    if (bestI < 0 || D > bestD || (D === bestD && z > bestZ)) { bestZ = z; bestI = i; bestD = D; }
  }
  stats.absD.push(Math.abs(bestD));
  if (bestD > 0 && bestZ >= 2.5) { stats.deviate++; return ms[bestI]; }
  return ms[mi];
}

function playOne(mode, seat, others, N, rng) {
  const state = Ludo.newGame();
  const stats = { decisions: 0, deviate: 0, absD: [] };
  let player = 0, turns = 0;
  while (state.winner < 0 && turns < 5000) {
    const ctx = Ludo.startTurn(state, player);
    let again;
    do {
      const die = 1 + Math.floor(rng() * 6);
      const moves = Ludo.legalMoves(state, player, die);
      let m = null;
      if (moves.length) {
        if (moves.length === 1) m = moves[0];
        else if (player === seat) m = decide(mode, state, player, ctx, die, moves, N, rng, stats);
        else m = others(state, player, die, moves, rng);
      }
      again = Ludo.afterRoll(state, ctx, die, m);
    } while (again && state.winner < 0);
    turns++; player = (player + 1) & 3;
  }
  return { win: state.winner === seat ? 1 : 0, finished: state.winner >= 0, stats };
}

if (!isMainThread) {
  const { id, seed, mode, N, deadline, maxGames } = workerData;
  let g = 0;
  while (Date.now() < deadline && (!maxGames || g < maxGames)) {
    const rng = Ludo.makeRng(mix(seed, id, g + 1));
    const seat = Math.floor(rng() * 4);
    const r = playOne(mode, seat, LEADER, N, rng);
    parentPort.postMessage({ win: r.win, finished: r.finished, decisions: r.stats.decisions, deviate: r.stats.deviate, absD: r.stats.absD });
    g++;
  }
  process.exit(0);
}

const SEED = 20260413;
const W = Math.max(1, os.availableParallelism() - 2);
const T0 = Date.now();

function runPhase(mode, N, durMs, maxGames) {
  return new Promise((resolve) => {
    const acc = { games: 0, wins: 0, unfinished: 0, decisions: 0, deviate: 0, absD: [] };
    const deadline = Date.now() + durMs;
    const t = Date.now();
    let alive = W;
    const perW = maxGames ? Math.ceil(maxGames / W) : 0;
    const workers = [];
    for (let i = 0; i < W; i++) {
      const w = new Worker(__filename, { workerData: { id: i, seed: SEED, mode, N, deadline, maxGames: perW } });
      workers.push(w);
      w.on('message', (m) => {
        acc.games++; acc.wins += m.win; if (!m.finished) acc.unfinished++;
        acc.decisions += m.decisions; acc.deviate += m.deviate;
        for (const x of m.absD) acc.absD.push(x);
      });
      w.on('error', (e) => console.error('worker error', e));
      w.on('exit', () => { if (--alive === 0) { clearTimeout(hard); resolve({ ...acc, ms: Date.now() - t }); } });
    }
    const hard = setTimeout(() => workers.forEach((w) => w.terminate()), durMs + 30000);
  });
}

const pct = (r) => {
  const p = r.wins / r.games;
  return { games: r.games, winPct: +(100 * p).toFixed(2), ci95HalfWidthPp: +(196 * Math.sqrt(p * (1 - p) / r.games)).toFixed(2) };
};
const quant = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };

(async () => {
  console.log('workers', W);
  const min = 60000;
  const rK = await runPhase('K', 0, 1.0 * min, 40000);
  const K = pct(rK); console.log('K', JSON.stringify(K), 'sec', rK.ms / 1000);
  const rH = await runPhase('H', 200, 3.5 * min, 0);
  const H = { N: 200, ...pct(rH), decisions: rH.decisions, deviatePct: +(100 * rH.deviate / rH.decisions).toFixed(2),
    absDMedianPp: +(100 * quant(rH.absD, 0.5)).toFixed(2), absDP90Pp: +(100 * quant(rH.absD, 0.9)).toFixed(2),
    note: 'absD = |D| nejlepsi alternativy vs machine tah, zatizeno sumem (max pres alternativy)' };
  console.log('H', JSON.stringify(H), 'sec', rH.ms / 1000);
  const rT = await runPhase('T', 60, 1.5 * min, 0);
  const T = { N: 60, ...pct(rT) }; console.log('T', JSON.stringify(T), 'sec', rT.ms / 1000);
  const out = { meta: { seed: SEED, workers: W, wallClockSeconds: +((Date.now() - T0) / 1000).toFixed(1), unfinished: { K: rK.unfinished, H: rH.unfinished, T: rT.unfinished }, phaseSeconds: { K: rK.ms / 1000, H: rH.ms / 1000, T: rT.ms / 1000 } }, results: { H, T, K } };
  fs.writeFileSync(path.join(__dirname, 'rollout2-results.json'), JSON.stringify(out, null, 2));
  console.log('done', out.meta.wallClockSeconds);
})();
