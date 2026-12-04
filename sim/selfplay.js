'use strict';
// Kolik se da jeste ziskat proti vyladenym soupernum (A: zakladni pravidla, B: threeTries:false).
const { Worker, isMainThread, parentPort } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const os = require('os');
const Ludo = require('../docs/engine.js');

const CHUNK = 4000;
const SEED = 58116302;
const LAMBDA = 7, FIT_N = 16000, VER_N = 150000, EVO_MS = 110000;

function shuffleInPlace(a, rng) {
  for (let i = a.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
const jobs = {
  match(p) {
    const rng = Ludo.makeRng(p.seed);
    let wins = 0, unfinished = 0;
    const cand = Ludo.makeWeighted(p.weights), opp = Ludo.makeWeighted(p.oppWeights);
    const cache = [cand, opp, opp, opp];
    for (let g = 0; g < p.n; g++) {
      const perm = [0, 1, 2, 3]; shuffleInPlace(perm, rng);
      const res = Ludo.playGame(perm.map(i => cache[i]), p.rules, rng);
      if (res.winner < 0) unfinished++; else if (perm[res.winner] === 0) wins++;
    }
    return { wins, unfinished, games: p.n };
  }
};
if (!isMainThread) {
  parentPort.on('message', ({ id, job, p }) => {
    try { parentPort.postMessage({ id, r: jobs[job](p) }); }
    catch (e) { parentPort.postMessage({ id, err: String(e && e.stack || e) }); }
  });
  return;
}

const NW = Math.max(2, os.cpus().length - 2);
const workers = [], idle = [], queue = [], pending = new Map();
let nextId = 1;
function dispatch() { while (idle.length && queue.length) { const w = idle.pop(), t = queue.shift(); w.postMessage(t); } }
for (let i = 0; i < NW; i++) {
  const w = new Worker(__filename);
  w.on('message', (m) => {
    const pr = pending.get(m.id); pending.delete(m.id); idle.push(w);
    if (m.err) pr.rej(new Error(m.err)); else pr.res(m.r);
    dispatch();
  });
  w.on('error', e => { console.error('worker error', e); process.exit(1); });
  workers.push(w); idle.push(w);
}
function submit(job, p) { return new Promise((res, rej) => { const id = nextId++; pending.set(id, { res, rej }); queue.push({ id, job, p }); dispatch(); }); }
async function run(p, n, seed) {
  const tasks = [];
  for (let c = 0; c * CHUNK < n; c++) tasks.push(submit('match', Object.assign({}, p, { n: Math.min(CHUNK, n - c * CHUNK), seed: (seed * 1000003 + c * 7919 + 13) >>> 0 })));
  const rs = await Promise.all(tasks);
  let wins = 0, games = 0, unfinished = 0;
  rs.forEach(r => { wins += r.wins; games += r.games; unfinished += r.unfinished; });
  return { wins, games, unfinished };
}
function pct(a) { const p = a.wins / a.games; return { winPct: +(100 * p).toFixed(2), ci: +(196 * Math.sqrt(p * (1 - p) / a.games)).toFixed(2), games: a.games, unfinished: a.unfinished }; }

const T0 = Date.now();
const SETUPS = [
  { key: 'A', rules: {}, start: Ludo.machineWeights },
  { key: 'B', rules: { threeTries: false }, start: Ludo.machineWeightsNoThreeTries }
];
const out = { meta: { seed: SEED, workers: NW, wallClockSeconds: 0 } };
function save() { out.meta.wallClockSeconds = +((Date.now() - T0) / 1000).toFixed(1); fs.writeFileSync(path.join(__dirname, 'selfplay-results.json'), JSON.stringify(out, null, 1)); }

async function main() {
  for (let si = 0; si < SETUPS.length; si++) {
    const S = SETUPS[si];
    const START = Object.assign({}, S.start), keys = Object.keys(START);
    const rngT = Ludo.makeRng(SEED + si * 101 + 1);
    const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rngT(); return (u - 3) / Math.sqrt(0.5); };
    let parent = Object.assign({}, START), gen = 0, sigma = 0.4;
    const tStart = Date.now();
    do {
      gen++;
      const cands = [parent];
      for (let i = 0; i < LAMBDA; i++) {
        const w = Object.assign({}, parent);
        const nm = 2 + ((rngT() * 2) | 0);
        for (let j = 0; j < nm; j++) { const k = keys[(rngT() * keys.length) | 0]; w[k] = +(w[k] + sigma * gauss()).toFixed(2); }
        cands.push(w);
      }
      const gs = SEED + 1000 * (si + 1) + gen;
      const res = await Promise.all(cands.map(w => run({ weights: w, oppWeights: START, rules: S.rules }, FIT_N, gs)));
      let bi = 0; res.forEach((r, i) => { if (r.wins > res[bi].wins) bi = i; });
      if (bi > 0) parent = cands[bi]; else sigma = Math.max(0.1, sigma * 0.9);
    } while (Date.now() - tStart < EVO_MS);
    const tuned = {}; keys.forEach(k => tuned[k] = +parent[k].toFixed(2));
    const vs = SEED + 900000 + si * 10;
    const a = await run({ weights: tuned, oppWeights: START, rules: S.rules }, VER_N, vs + 1);
    const c = await run({ weights: START, oppWeights: START, rules: S.rules }, VER_N, vs + 2);
    out[S.key] = { rules: S.rules, generations: gen, weights: tuned, tuned: pct(a), control: pct(c) };
    save();
    console.log(S.key, 'gen', gen, 'tuned', JSON.stringify(pct(a)), 'control', JSON.stringify(pct(c)), 't=', ((Date.now() - T0) / 1000).toFixed(0));
  }
  save();
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
