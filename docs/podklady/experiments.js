'use strict';
const { Worker, isMainThread, parentPort } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const os = require('os');
const Ludo = require('../docs/engine.js');

const ORIG_W = { progress: 1, capture: 3, captureValue: 2, deploy: 2, home: 2, dangerAfter: -1.5, dangerBefore: 1, lead: 1, leaveStart: 0.5 };
const CHUNK = 5000;
const SEED = 20241204;

// ---------------- sdilene funkce (worker i main) ----------------
function pickFor(id, weights) {
  if (id === 'cand') return Ludo.makeWeighted(weights);
  return Ludo.strategies[id].pick;
}
function shuffleInPlace(a, rng) {
  for (let i = a.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function mergeInto(acc, r) {
  for (const k in r.sums) {
    const v = r.sums[k];
    if (Array.isArray(v)) { if (!acc.sums[k]) acc.sums[k] = v.map(() => 0); v.forEach((x, i) => acc.sums[k][i] += x); }
    else acc.sums[k] = (acc.sums[k] || 0) + v;
  }
  for (const k in r.lists) { acc.lists[k] = (acc.lists[k] || []).concat(r.lists[k]); }
}

// vlastni smycka s hooky
function playHook(pickFns, rules, rng, onMove) {
  const state = Ludo.newGame(rules), r = state.rules;
  let turns = 0, rolls = 0, player = 0;
  while (state.winner < 0 && turns < 5000) {
    let tries = (r.threeTries && !Ludo.hasPieceOnTrack(state, player)) ? 3 : 1, again;
    do {
      const die = 1 + ((rng() * 6) | 0); rolls++;
      const moves = Ludo.legalMoves(state, player, die);
      again = false;
      if (moves.length) {
        const m = moves.length === 1 ? moves[0] : pickFns[player](state, player, die, moves, rng);
        if (onMove) onMove(state, player, die, moves, m);
        Ludo.applyMove(state, player, m);
        if (state.winner >= 0) break;
        again = die === 6 && r.sixAgain;
      } else if (die === 6 && r.sixAgain) again = true;
      else { tries--; again = tries > 0; }
    } while (again);
    turns++; player = (player + 1) & 3;
  }
  return { state, turns, rolls };
}

const jobs = {
  // p: {ids[4], shuffle, rules, n, seed, weights, collect}
  match(p) {
    const rng = Ludo.makeRng(p.seed);
    const wins = [0, 0, 0, 0], seatWins = [0, 0, 0, 0];
    let unfinished = 0, rolls = 0, turns = 0, captures = 0;
    const lr = [], lt = [];
    const cache = p.ids.map(id => pickFor(id, p.weights));
    for (let g = 0; g < p.n; g++) {
      const perm = [0, 1, 2, 3]; if (p.shuffle) shuffleInPlace(perm, rng);
      const picks = perm.map(i => cache[i]);
      const res = Ludo.playGame(picks, p.rules, rng);
      if (res.winner < 0) unfinished++; else { wins[perm[res.winner]]++; seatWins[res.winner]++; }
      rolls += res.rolls; turns += res.turns;
      captures += res.captures[0] + res.captures[1] + res.captures[2] + res.captures[3];
      if (p.collect) { lr.push(res.rolls); lt.push(res.turns); }
    }
    return { sums: { wins, seatWins, unfinished, rolls, turns, captures, games: p.n }, lists: p.collect ? { rolls: lr, turns: lt } : {} };
  },
  tourn(p) {
    const rng = Ludo.makeRng(p.seed);
    const ids = Object.keys(Ludo.strategies);
    const wins = ids.map(() => 0), part = ids.map(() => 0);
    const cache = ids.map(id => pickFor(id));
    for (let g = 0; g < p.n; g++) {
      const sel = shuffleInPlace(ids.map((_, i) => i), rng).slice(0, 4);
      const res = Ludo.playGame(sel.map(i => cache[i]), undefined, rng);
      sel.forEach(i => part[i]++);
      if (res.winner >= 0) wins[sel[res.winner]]++;
    }
    return { sums: { wins, part, games: p.n }, lists: {} };
  },
  disagree(p) {
    const rng = Ludo.makeRng(p.seed);
    const L = Ludo.strategies.leader.pick, A = Ludo.strategies.aggro.pick;
    let dec = 0, dis = 0, capAvail = 0, capAvailAny = 0, rollsWithMove = 0;
    for (let g = 0; g < p.n; g++) {
      playHook([L, L, L, L], undefined, rng, (s, pl, die, moves, m) => {
        rollsWithMove++;
        const cap = moves.some(x => x.capture);
        if (cap) capAvailAny++;
        if (moves.length >= 2) {
          dec++;
          if (cap) capAvail++;
          if (A(s, pl, die, moves, rng).piece !== L(s, pl, die, moves, rng).piece) dis++;
        }
      });
    }
    return { sums: { dec, dis, capAvail, capAvailAny, rollsWithMove, games: p.n }, lists: {} };
  },
  moments(p) {
    const rng = Ludo.makeRng(p.seed);
    const M = Ludo.strategies.machine.pick, picks = [M, M, M, M];
    const wf = { deploy: 0, captured: 0, capturer: 0, home: 0 }; // vyhry prvniho
    const cnt = { deploy: 0, captured: 0, capturer: 0, home: 0 };
    let capW = 0, capL = 0, games = 0;
    for (let g = 0; g < p.n; g++) {
      const first = { deploy: -1, captured: -1, capturer: -1, home: -1 };
      const { state } = playHook(picks, undefined, rng, (s, pl, die, moves, m) => {
        if (m.deploy && first.deploy < 0) first.deploy = pl;
        if (m.capture && first.captured < 0) { first.captured = m.victim; first.capturer = pl; }
        if (m.to >= 40 && m.from < 40 && first.home < 0) first.home = pl;
      });
      if (state.winner < 0) continue;
      games++;
      for (const k in first) if (first[k] >= 0) { cnt[k]++; if (first[k] === state.winner) wf[k]++; }
      for (let q = 0; q < 4; q++) { if (q === state.winner) capW += state.captures[q]; else capL += state.captures[q]; }
    }
    return { sums: { wf: Object.values(wf), cnt: Object.values(cnt), capW, capL, games }, lists: {} };
  },
  setWeights(p) { Object.assign(Ludo.machineWeights, p.w); return { sums: {}, lists: {} }; }
};

// ---------------- worker ----------------
if (!isMainThread) {
  parentPort.on('message', ({ id, job, p }) => {
    try { parentPort.postMessage({ id, r: jobs[job](p) }); }
    catch (e) { parentPort.postMessage({ id, err: String(e && e.stack || e) }); }
  });
  return;
}

// ---------------- main ----------------
const NW = Math.max(2, os.cpus().length - 2);
const workers = [], idle = [], queue = [], pending = new Map();
let nextId = 1, totalGames = 0;
function dispatch() {
  while (idle.length && queue.length) {
    const w = idle.pop(), t = queue.shift();
    w._cur = t.id; w.postMessage(t);
  }
}
for (let i = 0; i < NW; i++) {
  const w = new Worker(__filename);
  w.on('message', (m) => {
    const pr = pending.get(m.id); pending.delete(m.id);
    idle.push(w);
    if (m.err) pr.rej(new Error(m.err)); else pr.res(m.r);
    dispatch();
  });
  w.on('error', e => { console.error('worker error', e); process.exit(1); });
  workers.push(w); idle.push(w);
}
function submit(job, p) {
  return new Promise((res, rej) => { const id = nextId++; pending.set(id, { res, rej }); queue.push({ id, job, p }); dispatch(); });
}
// rozdeli n partii na chunky s pevnymi seedy
async function run(job, p, n, seed) {
  const acc = { sums: {}, lists: {} };
  const tasks = [];
  const chunks = Math.ceil(n / CHUNK);
  for (let c = 0; c < chunks; c++) {
    const cn = Math.min(CHUNK, n - c * CHUNK);
    tasks.push(submit(job, Object.assign({}, p, { n: cn, seed: (seed * 1000003 + c * 7919 + 13) >>> 0 })));
  }
  const rs = await Promise.all(tasks);
  rs.forEach(r => mergeInto(acc, r));
  totalGames += n;
  return acc;
}

function pct(w, n) { const p = w / n; return { winPct: +(100 * p).toFixed(2), ci: +(196 * Math.sqrt(p * (1 - p) / n)).toFixed(2), games: n }; }
function stats(arr) {
  const a = Float64Array.from(arr).sort();
  const q = f => a[Math.min(a.length - 1, Math.floor(f * a.length))];
  let s = 0; for (const x of a) s += x;
  return { mean: +(s / a.length).toFixed(2), median: q(0.5), p5: q(0.05), p95: q(0.95), min: a[0], max: a[a.length - 1] };
}
const LABEL = {}; for (const id in Ludo.strategies) LABEL[id] = Ludo.strategies[id].label;
const IDS = Object.keys(Ludo.strategies);

const T0 = Date.now();
const R = { meta: {} };
function save(partial) {
  R.meta = { seed: SEED, datum: new Date().toISOString(), node: process.version, casSekundy: +((Date.now() - T0) / 1000).toFixed(1), partiiCelkem: totalGames, dokonceno: Object.keys(R).filter(k => k !== 'meta'), poznamka: partial || '' };
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(R, null, 1));
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'results.js'), 'window.LUDO_RESULTS = ' + JSON.stringify(R) + ';\n');
  console.log('[ulozeno] ' + Object.keys(R).join(',') + '  t=' + R.meta.casSekundy + 's games=' + totalGames);
}

const RULE_VARIANTS = [
  ['base', 'Základní pravidla', {}],
  ['threeTries', 'Bez tří pokusů na nasazení', { threeTries: false }],
  ['sixAgain', 'Šestka nehází znovu', { sixAgain: false }],
  ['mustDeploy', 'Povinné nasazení na šestku', { mustDeploy: true }],
  ['mustCapture', 'Povinné vyhození', { mustCapture: true }],
  ['mustClearStart', 'Povinné uvolnění startu', { mustClearStart: true }],
  ['jumpInHome', 'Zákaz přeskakování v domečku', { jumpInHome: false }],
  ['safeStart', 'Bezpečný start (nelze vyhodit ze startu)', { safeStart: true }],
  ['allStrict', 'Všechno přísné', { mustDeploy: true, mustCapture: true, mustClearStart: true, jumpInHome: false }]
];

async function main() {
  const matchPct = (acc, idx = 0) => pct(acc.sums.wins[idx], acc.sums.games);

  // 1
  const vl = [];
  for (const id of IDS) {
    const a = await run('match', { ids: [id, 'leader', 'leader', 'leader'], shuffle: true }, 60000, SEED + 1);
    vl.push(Object.assign({ id, label: LABEL[id] }, matchPct(a)));
  }
  R.vsLeaders = vl; save('vsLeaders: stroj je zde jeste puvodni vychozi');

  // 2
  {
    const a = await run('tourn', {}, 300000, SEED + 2);
    R.tournament = IDS.map((id, i) => Object.assign({ id, label: LABEL[id] }, pct(a.sums.wins[i], a.sums.part[i]), { participations: a.sums.part[i] }));
    R.tournament.forEach(x => x.games = x.participations);
    save('tournament: stroj puvodni');
  }

  // 3
  {
    const N = 200000, s = SEED + 3;
    const a = await run('match', { ids: ['aggro', 'pacifist', 'pacifist', 'pacifist'], shuffle: true }, N, s);
    const b = await run('match', { ids: ['pacifist', 'aggro', 'aggro', 'aggro'], shuffle: true }, N, s + 1);
    const c = await run('match', { ids: ['aggro', 'aggro', 'pacifist', 'pacifist'], shuffle: true }, N, s + 2);
    const d = await run('match', { ids: ['aggro', 'leader', 'leader', 'leader'], shuffle: true }, N, s + 3);
    const e = await run('disagree', {}, 100000, s + 4);
    const teamW = c.sums.wins[0] + c.sums.wins[1];
    R.capture = {
      aggroVs3Pacifist: Object.assign({ base: 25 }, matchPct(a)),
      pacifistVs3Aggro: Object.assign({ base: 25 }, matchPct(b)),
      aggroTeamVsPacifistTeam: Object.assign({ base: 50 }, pct(teamW, N)),
      aggroVs3Leader: Object.assign({ base: 25 }, matchPct(d)),
      disagree: {
        games: e.sums.games, decisions: e.sums.dec,
        aggroDiffersFromLeaderPct: pct(e.sums.dis, e.sums.dec).winPct, aggroDiffersCi: pct(e.sums.dis, e.sums.dec).ci,
        captureAvailableInDecisionsPct: pct(e.sums.capAvail, e.sums.dec).winPct, captureAvailableCi: pct(e.sums.capAvail, e.sums.dec).ci,
        captureAvailableInAllMovesPct: pct(e.sums.capAvailAny, e.sums.rollsWithMove).winPct,
        movesTotal: e.sums.rollsWithMove,
        poznamka: 'winPct/ci v teto sekci u disagree jsou podily rozhodnuti; "games" je pocet partii 4x leader'
      }
    };
    save('capture');
  }

  // 4 ladeni
  {
    const keys = Object.keys(ORIG_W);
    const tStart = Date.now(), BUDGET = 90000, LAMBDA = 7, FIT_N = 20000;
    const rngT = Ludo.makeRng(SEED + 4);
    const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rngT(); return (u - 3) / Math.sqrt(0.5); };
    let parent = Object.assign({}, ORIG_W), gen = 0, sigma = 0.4;
    const hist = [];
    while (Date.now() - tStart < BUDGET) {
      gen++;
      const cands = [parent];
      for (let i = 0; i < LAMBDA; i++) {
        const w = Object.assign({}, parent);
        // meni 2-3 vahy
        const nm = 2 + ((rngT() * 2) | 0);
        for (let j = 0; j < nm; j++) { const k = keys[(rngT() * keys.length) | 0]; w[k] = +(w[k] + sigma * gauss()).toFixed(2); }
        cands.push(w);
      }
      const gs = SEED + 400 + gen;
      const res = await Promise.all(cands.map(w => run('match', { ids: ['cand', 'leader', 'leader', 'leader'], shuffle: true, weights: w }, FIT_N, gs)));
      const fits = res.map(r => r.sums.wins[0] / FIT_N);
      let bi = 0; fits.forEach((f, i) => { if (f > fits[bi]) bi = i; });
      hist.push({ gen, parentFit: +(100 * fits[0]).toFixed(2), bestFit: +(100 * fits[bi]).toFixed(2) });
      if (bi > 0) parent = cands[bi]; else sigma = Math.max(0.1, sigma * 0.9);
    }
    const tuned = {}; keys.forEach(k => tuned[k] = +parent[k].toFixed(2));
    console.log('tuned', JSON.stringify(tuned), 'gens', gen);
    // overeni na cerstvych datech
    const V = 300000, vs = SEED + 5000;
    const vL = await run('match', { ids: ['cand', 'leader', 'leader', 'leader'], shuffle: true, weights: tuned }, V, vs);
    const vA = await run('match', { ids: ['cand', 'aggro', 'aggro', 'aggro'], shuffle: true, weights: tuned }, V, vs + 1);
    const vO = await run('match', { ids: ['cand', 'machine', 'machine', 'machine'], shuffle: true, weights: tuned }, V, vs + 2); // machine je zatim puvodni
    const vR = await run('match', { ids: ['cand', 'random', 'random', 'random'], shuffle: true, weights: tuned }, V, vs + 3);
    const oL = await run('match', { ids: ['machine', 'leader', 'leader', 'leader'], shuffle: true }, V, vs);
    R.tuning = {
      puvodniVahy: ORIG_W, doladeneVahy: tuned, generaci: gen, lambda: LAMBDA, fitnessPartii: FIT_N, historie: hist,
      overeni: {
        vs3Leader: matchPct(vL), vs3Aggro: matchPct(vA), vs3PuvodniStroj: matchPct(vO), vs3Random: matchPct(vR),
        puvodniStrojVs3Leader: matchPct(oL)
      },
      poznamka: 'overeni na 300 000 partiich s jinym seedem; sdileny seed (common random numbers) v ramci generace'
    };
    // zapis do engine.js
    const ep = path.join(__dirname, '..', 'docs', 'engine.js');
    let src = fs.readFileSync(ep, 'utf8');
    const re = /(Ludo\.machineWeights = \{)[^}]*(\};)/;
    const body = '\n    ' + keys.map(k => k + ': ' + tuned[k]).join(', ') + '\n  ';
    if (!re.test(src)) throw new Error('machineWeights nenalezeno');
    src = src.replace(re, '$1' + body + '$2');
    fs.writeFileSync(ep, src);
    { const ws = idle.splice(0);
      await Promise.all(ws.map(w => new Promise((res, rej) => { const id = nextId++; pending.set(id, { res, rej }); w.postMessage({ id, job: 'setWeights', p: { w: tuned } }); }))); }
    save('tuning; engine.js machineWeights prepsano');
    R._tunedWeights = tuned;
  }
  const MW = R._tunedWeights; delete R._tunedWeights;

  // 5
  {
    const N = 400000, out = {};
    for (const id of ['machine', 'leader']) {
      const a = await run('match', { ids: [id, id, id, id], shuffle: false }, N, SEED + 6);
      out[id] = a.sums.seatWins.map((w, i) => Object.assign({ seat: i + 1 }, pct(w, N)));
      out[id + 'Unfinished'] = a.sums.unfinished;
    }
    R.seat = out; save('seat');
  }

  // 6
  {
    const out = {};
    for (const id of ['machine', 'leader', 'random', 'last']) {
      const a = await run('match', { ids: [id, id, id, id], shuffle: false, collect: true }, 50000, SEED + 7);
      out[id] = { games: 50000, rolls: stats(a.lists.rolls), turns: stats(a.lists.turns), unfinished: a.sums.unfinished };
    }
    R.length = out; save('length');
  }

  // 7
  {
    const out = [];
    for (const [id, label, rules] of RULE_VARIANTS) {
      const N = 60000, s = SEED + 8;
      const a = await run('match', { ids: ['machine', 'machine', 'machine', 'machine'], shuffle: false, rules, collect: true }, N, s);
      const b = await run('match', { ids: ['machine', 'leader', 'leader', 'leader'], shuffle: true, rules }, N, s + 1);
      const c = await run('match', { ids: ['aggro', 'pacifist', 'pacifist', 'pacifist'], shuffle: true, rules }, N, s + 2);
      const rs = stats(a.lists.rolls);
      out.push({
        id, label, rules, games: N,
        rollsMean: rs.mean, rollsMedian: rs.median,
        machineVs3Leader: matchPct(b), aggroVs3Pacifist: matchPct(c),
        capturesPerGame: +(a.sums.captures / N).toFixed(2),
        unfinished: a.sums.unfinished + b.sums.unfinished + c.sums.unfinished
      });
      R.variants = out; save('variants (rozpracovano ' + out.length + '/' + RULE_VARIANTS.length + ')');
    }
  }

  // 8
  if (Date.now() - T0 < 11 * 60 * 1000) {
    const N = 100000;
    const a = await run('moments', {}, N, SEED + 9);
    const names = ['firstDeploy', 'firstCaptured', 'firstCapturer', 'firstHome'];
    const out = {};
    names.forEach((k, i) => out[k] = pct(a.sums.wf[i], a.sums.cnt[i]));
    out.avgCapturesWinner = +(a.sums.capW / a.sums.games).toFixed(3);
    out.avgCapturesLoserEach = +(a.sums.capL / (3 * a.sums.games)).toFixed(3);
    out.games = a.sums.games;
    R.moments = out; save('moments');
  }
  save('hotovo');
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
