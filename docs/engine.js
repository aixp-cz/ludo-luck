(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ludo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var Ludo = {};

  Ludo.defaultRules = function () {
    return {
      threeTries: true, sixAgain: true, mustDeploy: false, mustCapture: false,
      mustClearStart: false, jumpInHome: true, safeStart: false
    };
  };

  Ludo.makeRng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  Ludo.newGame = function (rules) {
    var r = Ludo.defaultRules();
    if (rules) for (var k in rules) r[k] = rules[k];
    return {
      pos: [[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]],
      rules: r, turn: 0, winner: -1,
      captures: [0, 0, 0, 0], captured: [0, 0, 0, 0], lastCapturedBy: [-1, -1, -1, -1]
    };
  };

  Ludo.cloneState = function (s) {
    var p = s.pos;
    return {
      pos: [p[0].slice(), p[1].slice(), p[2].slice(), p[3].slice()],
      rules: s.rules, turn: s.turn, winner: s.winner,
      captures: s.captures.slice(), captured: s.captured.slice(),
      lastCapturedBy: s.lastCapturedBy.slice()
    };
  };

  Ludo.absPos = function (player, rel) { return (10 * player + rel) % 40; };

  Ludo.hasPieceOnTrack = function (state, player) {
    var a = state.pos[player];
    for (var i = 0; i < 4; i++) if (a[i] >= 0 && a[i] < 40) return true;
    return false;
  };

  // najde soupere na absolutnim poli abs; vraci q*4+j nebo -1
  function findOpp(pos, player, abs) {
    for (var q = 0; q < 4; q++) {
      if (q === player) continue;
      var rel = (abs - 10 * q + 40) % 40;
      var a = pos[q];
      if (a[0] === rel) return q * 4;
      if (a[1] === rel) return q * 4 + 1;
      if (a[2] === rel) return q * 4 + 2;
      if (a[3] === rel) return q * 4 + 3;
    }
    return -1;
  }

  Ludo.legalMoves = function (state, player, die) {
    var pos = state.pos, mine = pos[player], rules = state.rules;
    var moves = [];
    var anyCapture = false, anyDeploy = false;
    var startOccupied = mine[0] === 0 || mine[1] === 0 || mine[2] === 0 || mine[3] === 0;
    var hasStack = mine[0] < 0 || mine[1] < 0 || mine[2] < 0 || mine[3] < 0;
    var i, j, from, to, k, blocked, v, q, vp, cap;
    for (i = 0; i < 4; i++) {
      from = mine[i];
      if (from === -1) {
        if (die !== 6 || startOccupied) continue;
        to = 0;
      } else {
        to = from + die;
        if (to > 43) continue;
        blocked = false;
        for (j = 0; j < 4; j++) if (mine[j] === to) { blocked = true; break; }
        if (blocked) continue;
        if (!rules.jumpInHome) {
          for (k = (from + 1 > 40 ? from + 1 : 40); k < to; k++) {
            for (j = 0; j < 4; j++) if (mine[j] === k) { blocked = true; break; }
            if (blocked) break;
          }
          if (blocked) continue;
        }
      }
      q = -1; vp = -1; cap = false;
      if (to < 40) {
        v = findOpp(pos, player, (10 * player + to) % 40);
        if (v >= 0) {
          q = v >> 2; vp = v & 3;
          if (rules.safeStart && pos[q][vp] === 0) continue;
          cap = true;
        }
      }
      if (cap) anyCapture = true;
      if (from === -1) anyDeploy = true;
      moves.push({ piece: i, from: from, to: to, deploy: from === -1, capture: cap, victim: q, victimPiece: vp });
    }
    if (moves.length > 1) {
      var f;
      if (rules.mustCapture && anyCapture) {
        f = moves.filter(function (m) { return m.capture; });
        if (f.length) moves = f;
      }
      if (rules.mustDeploy && die === 6 && anyDeploy) {
        f = moves.filter(function (m) { return m.deploy; });
        if (f.length) moves = f;
      }
      if (rules.mustClearStart && startOccupied && hasStack) {
        f = moves.filter(function (m) { return m.from === 0; });
        if (f.length) moves = f;
      }
    }
    return moves;
  };

  Ludo.applyMove = function (state, player, m) {
    var mine = state.pos[player];
    mine[m.piece] = m.to;
    if (m.capture) {
      state.pos[m.victim][m.victimPiece] = -1;
      state.captures[player]++;
      state.captured[m.victim]++;
      state.lastCapturedBy[m.victim] = player;
    }
    if (m.to >= 40 && mine[0] >= 40 && mine[1] >= 40 && mine[2] >= 40 && mine[3] >= 40) state.winner = player;
  };

  Ludo.danger = function (state, player, rel) {
    if (rel < 0 || rel >= 40) return 0;
    var abs = (10 * player + rel) % 40, n = 0, q, j, r, d, a;
    for (q = 0; q < 4; q++) {
      if (q === player) continue;
      a = state.pos[q];
      var hasStack = false;
      for (j = 0; j < 4; j++) {
        r = a[j];
        if (r === -1) hasStack = true;
        else if (r < 40) {
          d = (abs - (10 * q + r) % 40 + 40) % 40;
          if (d >= 1 && d <= 6 && r + d < 40) n++;
        }
      }
      if (hasStack && 10 * q === abs) n++;
    }
    return n;
  };

  // ---- krokove API ----
  Ludo.startTurn = function (state, player) {
    return { player: player, triesLeft: (state.rules.threeTries && !Ludo.hasPieceOnTrack(state, player)) ? 3 : 1 };
  };

  Ludo.afterRoll = function (state, ctx, die, move) {
    if (move) {
      Ludo.applyMove(state, ctx.player, move);
      if (state.winner >= 0) return false;
      return die === 6 && state.rules.sixAgain;
    }
    if (die === 6 && state.rules.sixAgain) return true;
    ctx.triesLeft--;
    return ctx.triesLeft > 0;
  };

  // ---- strategie ----
  function leader(moves) {
    var b = moves[0];
    for (var i = 1; i < moves.length; i++) if (moves[i].to > b.to) b = moves[i];
    return b;
  }
  function filt(moves, fn) {
    var r = [];
    for (var i = 0; i < moves.length; i++) if (fn(moves[i])) r.push(moves[i]);
    return r;
  }

  Ludo.makeWeighted = function (w) {
    return function (state, player, die, moves) {
      var best = moves[0], bs = -Infinity;
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i];
        var W = w;
        var s = (W.progress || 0) * (m.to - (m.from > 0 ? m.from : 0)) / 6
          + (W.capture || 0) * (m.capture ? 1 : 0)
          + (W.captureValue || 0) * (m.capture ? state.pos[m.victim][m.victimPiece] / 40 : 0)
          + (W.deploy || 0) * (m.deploy ? 1 : 0)
          + (W.home || 0) * (m.to >= 40 && m.from < 40 ? 1 : 0)
          + (W.dangerAfter || 0) * Ludo.danger(state, player, m.to)
          + (W.dangerBefore || 0) * (m.from < 0 ? 0 : Ludo.danger(state, player, m.from))
          + (W.lead || 0) * (m.to / 43)
          + (W.leaveStart || 0) * (m.from === 0 ? 1 : 0);
        if (s > bs) { bs = s; best = m; }
      }
      return best;
    };
  };

  Ludo.machineWeights = {
    progress: 1.8, capture: 3, captureValue: 2.27, deploy: 1.87, home: 2.14, dangerAfter: -2.44, dangerBefore: -0.15, lead: 2.58, leaveStart: -0.54
  };
  // váhy vyladěné pro hru bez tří pokusů (sim/tune-variants.js, varianta threeTries)
  Ludo.machineWeightsNoThreeTries = {
    progress: -0.18, capture: 3.88, captureValue: 3.3, deploy: 3.25, home: 0.13,
    dangerAfter: -1.32, dangerBefore: -0.07, lead: 0.92, leaveStart: 0.13
  };

  function pickSwarm(state, player, die, moves) {
    var dep = filt(moves, function (m) { return m.deploy; });
    if (dep.length) return leader(dep);
    var mine = state.pos[player], best = null, bv = Infinity;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i], n = 0, sum = 0, sq = 0;
      for (var j = 0; j < 4; j++) {
        var r = j === m.piece ? m.to : mine[j];
        if (r >= 0 && r < 40) { n++; sum += r; sq += r * r; }
      }
      var v = n > 1 ? sq / n - (sum / n) * (sum / n) : 0;
      if (v < bv - 1e-9 || (Math.abs(v - bv) <= 1e-9 && m.to > best.to)) { bv = v; best = m; }
    }
    return best;
  }

  var S = {};
  function def(id, label, desc, pick) { S[id] = { id: id, label: label, desc: desc, pick: pick }; }

  def('random', 'Náhodný', 'Losuje mezi všemi legálními tahy.',
    function (s, p, d, moves, rng) { return moves[(rng() * moves.length) | 0]; });
  def('leader', 'Vůdce', 'Táhne figurkou, která skončí nejdál.',
    function (s, p, d, moves) { return leader(moves); });
  def('last', 'Opatrný', 'Táhne figurkou nejvíc vzadu (nasazení má přednost).',
    function (s, p, d, moves) {
      var b = moves[0];
      for (var i = 1; i < moves.length; i++) if (moves[i].from < b.from) b = moves[i];
      return b;
    });
  def('aggro', 'Vyhazovač', 'Může-li vyhodit, vyhodí (nejvíc postoupivší figurku); jinak táhne jako vůdce.',
    function (s, p, d, moves) {
      var b = null, bv = -1;
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i];
        if (m.capture) {
          var v = s.pos[m.victim][m.victimPiece];
          if (v > bv) { bv = v; b = m; }
        }
      }
      return b || leader(moves);
    });
  def('pacifist', 'Pacifista', 'Nikdy nevyhodí, má-li jiný tah; jinak táhne jako vůdce.',
    function (s, p, d, moves) {
      var f = filt(moves, function (m) { return !m.capture; });
      return leader(f.length ? f : moves);
    });
  def('deployer', 'Nasazovač', 'Může-li nasadit, nasadí; jinak táhne jako vůdce.',
    function (s, p, d, moves) {
      var f = filt(moves, function (m) { return m.deploy; });
      return leader(f.length ? f : moves);
    });
  def('coward', 'Zbabělec', 'Volí tah, po kterém jsou jeho figurky nejméně ohrožené.',
    function (s, p, d, moves) {
      var mine = s.pos[p], best = null, bv = Infinity;
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i], t = 0;
        for (var j = 0; j < 4; j++) t += Ludo.danger(s, p, j === m.piece ? m.to : mine[j]);
        if (t < bv || (t === bv && m.to > best.to)) { bv = t; best = m; }
      }
      return best;
    });
  def('avenger', 'Mstitel', 'Vyhazuje jen toho, kdo vyhodil jeho; jinak táhne jako vůdce.',
    function (s, p, d, moves) {
      var who = s.lastCapturedBy[p];
      var f = who >= 0 ? filt(moves, function (m) { return m.capture && m.victim === who; }) : [];
      if (f.length) return leader(f);
      f = filt(moves, function (m) { return !m.capture; });
      return leader(f.length ? f : moves);
    });
  def('homer', 'Domácí', 'Může-li dojít do domečku, udělá to; jinak táhne jako vůdce.',
    function (s, p, d, moves) {
      var f = filt(moves, function (m) { return m.to >= 40 && m.from < 40; });
      return leader(f.length ? f : moves);
    });
  def('swarm', 'Peloton', 'Drží figurky pohromadě (nejmenší rozptyl pozic); nasazení má přednost.', pickSwarm);
  def('machine', 'Stroj', 'Vážené hodnocení tahů (postup, vyhazování, nebezpečí, nasazení); pro hru bez tří pokusů má vlastní váhy.',
    function (s, p, d, moves, rng) {
      var w = s.rules.threeTries === false ? Ludo.machineWeightsNoThreeTries : Ludo.machineWeights;
      return Ludo.makeWeighted(w)(s, p, d, moves, rng);
    });
  Ludo.strategies = S;

  // ---- hra ----
  Ludo.playGame = function (pickFns, rules, rng, maxTurns) {
    if (maxTurns === undefined) maxTurns = 5000;
    var state = Ludo.newGame(rules), r = state.rules;
    var turns = 0, rolls = 0, player = 0;
    var pos = state.pos;
    while (state.winner < 0 && turns < maxTurns) {
      var tries = (r.threeTries && !Ludo.hasPieceOnTrack(state, player)) ? 3 : 1;
      var again;
      do {
        var die = 1 + ((rng() * 6) | 0);
        rolls++;
        var moves = Ludo.legalMoves(state, player, die);
        again = false;
        if (moves.length) {
          var m = moves.length === 1 ? moves[0] : pickFns[player](state, player, die, moves, rng);
          Ludo.applyMove(state, player, m);
          if (state.winner >= 0) break;
          again = die === 6 && r.sixAgain;
        } else if (die === 6 && r.sixAgain) again = true;
        else { tries--; again = tries > 0; }
      } while (again);
      turns++;
      player = (player + 1) & 3;
    }
    state.turn = player;
    return { winner: state.winner, turns: turns, rolls: rolls, captures: state.captures, captured: state.captured };
  };

  return Ludo;
});
