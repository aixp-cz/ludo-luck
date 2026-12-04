'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');
const fs = require('fs');
const path = require('path');
const Ludo = require('../docs/engine.js');

const MACHINE = Ludo.strategies.machine.pick;
const LEADER = Ludo.strategies.leader.pick;
const STRATS = { leader: LEADER, machine: MACHINE };

function mix(a, b, c) {
  let h = (a ^ 0x9E3779B9) >>> 0;
  h = Math.imul(h ^ (b + 0x7F4A7C15), 0x85EBCA6B) >>> 0;
  h = Math.imul(h ^ (h >>> 13) ^ (c + 0x165667B1), 0xC2B2AE35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// dohraje partii z daneho stavu; vraci viteze (-1 pri limitu)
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

function rolloutPick(state, player, ctx, die, moves, N, rng, stats) {
  // dedup nasazeni
  const ms = []; let dep = false;
  for (const m of moves) { if (m.deploy) { if (dep) continue; dep = true; } ms.push(m); }
  if (ms.length < 2) return ms[0];
  const base = (rng() * 4294967296) >>> 0;
  const wins = new Array(ms.length).fill(0);
  for (let k = 0; k < N; k++) {
    const seed = mix(base, k, 1);
    for (let i = 0; i < ms.length; i++) {
      const c = Ludo.cloneState(state);
      const cc = { player: ctx.player, triesLeft: ctx.triesLeft };
      const again = Ludo.afterRoll(c, cc, die, ms[i]);
      const w = finish(c, player, cc, again, Ludo.makeRng(seed));
      if (w === player) wins[i]++;
    }
  }
  let bi = 0;
  for (let i = 1; i < ms.length; i++) if (wins[i] > wins[bi]) bi = i;
  const chosen = ms[bi];
  stats.decisions++;
  if (key(chosen) !== key(LEADER(state, player, die, ms))) stats.diffLeader++;
  if (key(chosen) !== key(MACHINE(state, player, die, ms, rng))) stats.diffMachine++;
  return chosen;
}

function playOne(seat, others, N, rng) {
  const state = Ludo.newGame();
  const stats = { decisions: 0, diffLeader: 0, diffMachine: 0 };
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
        else if (player === seat) m = rolloutPick(state, player, ctx, die, moves, N, rng, stats);
        else m = others(state, player, die, moves, rng);
      }
      again = Ludo.afterRoll(state, ctx, die, m);
    } while (again && state.winner < 0);
    turns++; player = (player + 1) & 3;
  }
  return { win: state.winner === seat ? 1 : 0, finished: state.winner >= 0, stats };
}

if (!isMainThread) {
  const { id, seed, N, other, deadline, maxGames } = workerData;
  const others = STRATS[other];
  let g = 0;
  while ((maxGames ? g < maxGames : Date.now() < deadline)) {
    const rng = Ludo.makeRng(mix(seed, id, g + 1));
    const seat = Math.floor(rng() * 4);
    const r = playOne(seat, others, N, rng);
    parentPort.postMessage({ win: r.win, finished: r.finished, ...r.stats });
    g++;
  }
  process.exit(0);
}

// ---------------- main ----------------
const SEED = 20260412;
const W = Math.max(1, os.availableParallelism() - 2);
const T0 = Date.now();
const BUDGET_MS = 8.5 * 60 * 1000;

function runPhase(cfg, durMs, maxGames) {
  return new Promise((resolve) => {
    const acc = { games: 0, wins: 0, unfinished: 0, decisions: 0, diffLeader: 0, diffMachine: 0 };
    const deadline = Date.now() + durMs;
    const t = Date.now();
    let alive = W;
    const workers = [];
    const perW = maxGames ? Math.ceil(maxGames / W) : 0;
    for (let i = 0; i < W; i++) {
      const w = new Worker(__filename, { workerData: { id: i, seed: SEED, N: cfg.N, other: cfg.other, deadline, maxGames: perW } });
      workers.push(w);
      w.on('message', (m) => {
        acc.games++; acc.wins += m.win; if (!m.finished) acc.unfinished++;
        acc.decisions += m.decisions; acc.diffLeader += m.diffLeader; acc.diffMachine += m.diffMachine;
      });
      w.on('error', (e) => console.error('worker error', e));
      w.on('exit', () => { if (--alive === 0) { clearTimeout(hard); resolve({ ...acc, ms: Date.now() - t }); } });
    }
    // tvrdy kill 40 s po terminu (workery normalne dokonci rozehranou partii)
    const hard = setTimeout(() => { workers.forEach((w) => w.terminate()); }, durMs + 40000);
  });
}

function summarize(cfg, r) {
  const p = r.wins / r.games;
  return {
    config: cfg.name, N: cfg.N, opponents: '3x ' + cfg.other, games: r.games,
    wins: r.wins, winPct: +(100 * p).toFixed(2),
    ci95HalfWidthPp: +(196 * Math.sqrt(p * (1 - p) / r.games)).toFixed(2),
    baselinePct: 25, unfinished: r.unfinished, phaseSeconds: +(r.ms / 1000).toFixed(1),
    gamesPerSec: +(r.games / (r.ms / 1000)).toFixed(3)
  };
}

(async () => {
  console.log('workers', W);
  const sp = await runPhase({ N: 60, other: 'leader' }, 0, 20);
  const rate = sp.games / (sp.ms / 1000);
  console.log(`speed test N=60 vs leader: ${sp.games} games in ${(sp.ms / 1000).toFixed(1)}s = ${rate.toFixed(2)} games/s (all workers)`);
  const remaining = BUDGET_MS - (Date.now() - T0);
  const dA = remaining * 0.45, dB = remaining * 0.25, dC = remaining * 0.30;
  const estA = rate * dA / 1000;
  let NA = 60, NC = 15, reduced = false;
  if (estA < 3000) { NA = 40; NC = 10; reduced = true; }
  console.log(`estimated A games with N=60: ${estA.toFixed(0)}; using N=${NA}, C N=${NC}` + (reduced ? ' (REDUCED)' : ''));
  const cfgs = [
    { name: 'A', N: NA, other: 'leader', d: dA },
    { name: 'B', N: NA, other: 'machine', d: dB },
    { name: 'C', N: NC, other: 'leader', d: dC }
  ];
  const out = { meta: { seed: SEED, workers: W, budgetMs: BUDGET_MS, nReduced: reduced, speedTest: { N: 60, games: sp.games, seconds: +(sp.ms / 1000).toFixed(1), gamesPerSec: +rate.toFixed(3) }, note: 'workery dokoncuji rozehranou partii po uplynuti rozpoctu (bez zkresleni zahozenim); seat rollout hrace losovan' }, results: {} };
  for (const c of cfgs) {
    const r = await runPhase(c, c.d);
    const s = summarize(c, r);
    if (c.name === 'A') {
      s.decisions = r.decisions;
      s.disagreeLeaderPct = +(100 * r.diffLeader / r.decisions).toFixed(2);
      s.disagreeMachinePct = +(100 * r.diffMachine / r.decisions).toFixed(2);
    }
    out.results[c.name] = s;
    console.log(JSON.stringify(s));
  }
  out.meta.wallClockSeconds = +((Date.now() - T0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(__dirname, 'rollout-results.json'), JSON.stringify(out, null, 2));
  console.log('done', out.meta.wallClockSeconds, 's');
})();
