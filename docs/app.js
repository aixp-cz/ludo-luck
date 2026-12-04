/* Člověče, nezlob se — hratelná deska, rádce a výsledky experimentu.
   Závisí na window.Ludo (engine.js); volitelně window.LUDO_RESULTS (results.js). */
(function () {
  'use strict';

  var Ludo = window.Ludo;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- jména a barvy ----------
  var NAME = ['Červený', 'Modrý', 'Žlutý', 'Zelený'];
  var NAME_ACC = ['červeného', 'modrého', 'žlutého', 'zeleného'];
  var COLOR = ['#c8231b', '#1f56b8', '#e8b10c', '#1e8a4c'];
  var DARK = ['#6d1410', '#0f2f6b', '#8a6500', '#0d4d29'];
  var MARK_FILL = ['#fff', '#fff', '#3a2a00', '#fff'];

  var RULE_LABELS = {
    threeTries: ['Tři pokusy na začátku', 'Kdo nemá figurku na cestě, hází až třikrát, než padne šestka.'],
    sixAgain: ['Po šestce znovu', 'Po hodu šestkou hráč hází ještě jednou.'],
    mustDeploy: ['Povinné nasazení', 'Padne-li šestka a jde nasadit, musí se nasadit.'],
    mustCapture: ['Povinné vyhazování', 'Jde-li někoho vyhodit, musí se vyhodit.'],
    mustClearStart: ['Povinné uvolnění startu', 'Stojí-li vlastní figurka na startu a jsou další v zásobníku, musí start opustit.'],
    jumpInHome: ['Přeskakování v domečku', 'V domečku se smí přeskakovat vlastní figurky.'],
    safeStart: ['Nedotknutelný start', 'Figurku stojící na svém startovním poli nelze vyhodit.']
  };

  // ---------- geometrie desky (mřížka 11 × 11) ----------
  var CELL = 40, R = 16;
  // okruh: absolutní pole 0..39, pole 0 = start červeného (vlevo), pohyb po směru hodin
  var TRACK = [[0,4],[1,4],[2,4],[3,4],[4,4],[4,3],[4,2],[4,1],[4,0],[5,0],
               [6,0],[6,1],[6,2],[6,3],[6,4],[7,4],[8,4],[9,4],[10,4],[10,5],
               [10,6],[9,6],[8,6],[7,6],[6,6],[6,7],[6,8],[6,9],[6,10],[5,10],
               [4,10],[4,9],[4,8],[4,7],[4,6],[3,6],[2,6],[1,6],[0,6],[0,5]];
  var HOME = [[[1,5],[2,5],[3,5],[4,5]], [[5,1],[5,2],[5,3],[5,4]],
              [[9,5],[8,5],[7,5],[6,5]], [[5,9],[5,8],[5,7],[5,6]]];
  var YARD = [[[0,0],[1,0],[0,1],[1,1]], [[9,0],[10,0],[9,1],[10,1]],
              [[9,9],[10,9],[9,10],[10,10]], [[0,9],[1,9],[0,10],[1,10]]];
  function cxy(c) { return [c[0] * CELL + CELL / 2, c[1] * CELL + CELL / 2]; }
  function pieceCell(p, i, rel) {
    if (rel < 0) return YARD[p][i];
    if (rel >= 40) return HOME[p][rel - 40];
    return TRACK[Ludo.absPos(p, rel)];
  }

  var SVGNS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  // značka na figurce pro rozlišení bez barev: kruh, čtverec, trojúhelník, kosočtverec
  function mark(p, g) {
    var f = MARK_FILL[p];
    if (p === 0) el('circle', { cx: 0, cy: -2, r: 4.2, fill: f }, g);
    else if (p === 1) el('rect', { x: -4, y: -6, width: 8, height: 8, fill: f }, g);
    else if (p === 2) el('path', { d: 'M0,-7.5 L5.5,2 L-5.5,2 Z', fill: f }, g);
    else el('path', { d: 'M0,-7.5 L5,-2 L0,3.5 L-5,-2 Z', fill: f }, g);
  }

  // ---------- stav aplikace ----------
  var svg = $('board');
  var game = null;          // stav enginu
  var gameId = 0;           // pro zrušení běžících smyček
  var current = 0;          // kdo je na tahu
  var ctx = null;           // kontext tahu (startTurn)
  var humanDie = 0;
  var humanMoves = [];
  var lastMoved = null;     // {p, i}
  var advice = null;        // {pct: [], n: [], done, token}
  var adviceToken = 0;
  var match = { hit: 0, total: 0, undecided: 0 };
  function updateScore() { $('match-score').textContent = 'jasná rozhodnutí: ' + match.hit + ' z ' + match.total + ' správně · nerozhodných: ' + match.undecided; }
  var pieceEls = [];        // [p][i] -> g

  function speed() { return +$('speed').value; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function rollDie() { return 1 + Math.floor(Math.random() * 6); }

  // ---------- kreslení desky ----------
  function drawBoard() {
    svg.textContent = '';
    var defs = el('defs', {}, svg);
    for (var p = 0; p < 4; p++) {
      var g = el('radialGradient', { id: 'wood' + p, cx: '35%', cy: '30%', r: '75%' }, defs);
      el('stop', { offset: '0%', 'stop-color': '#fff', 'stop-opacity': '.55' }, g);
      el('stop', { offset: '35%', 'stop-color': COLOR[p] }, g);
      el('stop', { offset: '100%', 'stop-color': DARK[p] }, g);
    }
    var bg = el('g', { 'aria-hidden': 'true' }, svg);
    // rohové plochy zásobníků
    var corners = [[0, 0], [9, 0], [9, 9], [0, 9]];
    corners.forEach(function (c, p) {
      el('rect', { x: c[0] * CELL + 3, y: c[1] * CELL + 3, width: 2 * CELL - 6, height: 2 * CELL - 6, rx: 14,
        fill: COLOR[p], 'fill-opacity': .16, stroke: COLOR[p], 'stroke-width': 2 }, bg);
    });
    // spojnice okruhu
    var d = TRACK.map(function (c, i) { var x = cxy(c); return (i ? 'L' : 'M') + x[0] + ',' + x[1]; }).join(' ') + ' Z';
    el('path', { d: d, fill: 'none', stroke: '#6b5638', 'stroke-width': 2, opacity: .5 }, bg);
    // políčka okruhu
    TRACK.forEach(function (c, a) {
      var x = cxy(c), startOf = a % 10 === 0 ? a / 10 : -1;
      el('circle', { cx: x[0], cy: x[1], r: R, class: 'cell' + (startOf >= 0 ? ' start' : ''),
        style: startOf >= 0 ? 'fill:' + COLOR[startOf] + ';fill-opacity:.55' : '' }, bg);
      if (startOf >= 0) { var sg = el('g', { transform: 'translate(' + x[0] + ',' + (x[1] + 2) + ') scale(.8)', opacity: .7 }, bg); mark(startOf, sg); }
    });
    // domečky a zásobníky
    for (p = 0; p < 4; p++) {
      HOME[p].forEach(function (c) { var x = cxy(c); el('circle', { cx: x[0], cy: x[1], r: R, class: 'cell', style: 'fill:' + COLOR[p] + ';fill-opacity:.35' }, bg); });
      YARD[p].forEach(function (c) { var x = cxy(c); el('circle', { cx: x[0], cy: x[1], r: R, class: 'cell', style: 'fill:' + COLOR[p] + ';fill-opacity:.25' }, bg); });
    }
    var mid = cxy([5, 5]);
    el('circle', { cx: mid[0], cy: mid[1], r: 11, fill: '#6b5638', opacity: .25 }, bg);
    // šipky vjezdu (směr pohybu) u startů
    [[0, 3.2, 0], [7.2, 0, 90], [10.8, 7.2, 180], [3.2, 10.8, 270]].forEach(function (a) {
      el('path', { d: 'M-6,0 L6,0 M2,-4 L6,0 L2,4', class: 'arrow', transform: 'translate(' + (a[0] * CELL + 4) + ',' + (a[1] * CELL + 4) + ') rotate(' + a[2] + ')' }, bg);
    });

    var targetLayer = el('g', { id: 'targets' }, svg);
    targetLayer.setAttribute('aria-hidden', 'true');
    var pl = el('g', { id: 'pieces' }, svg);
    pieceEls = [];
    for (p = 0; p < 4; p++) {
      pieceEls[p] = [];
      for (var i = 0; i < 4; i++) {
        var pg = el('g', { class: 'piece p' + p, 'data-p': p, 'data-i': i }, pl);
        el('ellipse', { cx: 0, cy: 11, rx: 13, ry: 4, fill: '#000', opacity: .22 }, pg);
        el('circle', { class: 'halo', r: 19 }, pg);
        el('path', { class: 'body', d: 'M-11,10 Q-12,1 -5,-3 A7.5,7.5 0 1 1 5,-3 Q12,1 11,10 Z', fill: 'url(#wood' + p + ')', stroke: DARK[p], 'stroke-width': 1.4 }, pg);
        var mg = el('g', { transform: 'translate(0,-6) scale(.62)' }, pg);
        mark(p, mg);
        el('text', { class: 'odds', y: 26 }, pg);
        pieceEls[p][i] = pg;
        if (p === 0) {
          pg.setAttribute('tabindex', '-1');
          pg.setAttribute('role', 'button');
          (function (idx) {
            pg.addEventListener('click', function () { humanPickPiece(idx); });
            pg.addEventListener('keydown', function (e) {
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); humanPickPiece(idx); }
            });
          })(i);
        }
      }
    }
  }

  function placePieces() {
    for (var p = 0; p < 4; p++) for (var i = 0; i < 4; i++) {
      var rel = game.pos[p][i], x = cxy(pieceCell(p, i, rel));
      var g = pieceEls[p][i];
      g.setAttribute('transform', 'translate(' + x[0] + ',' + x[1] + ')');
      g.style.transform = 'translate(' + x[0] + 'px,' + x[1] + 'px)';
      g.classList.toggle('last-moved', !!(lastMoved && lastMoved.p === p && lastMoved.i === i));
      g.setAttribute('aria-label', NAME[p] + ', figurka ' + (i + 1) + ': ' + describePos(rel));
    }
  }
  function describePos(rel) {
    if (rel < 0) return 'v zásobníku';
    if (rel >= 40) return 'v domečku ' + (rel - 39);
    return rel === 0 ? 'na startu' : 'pole ' + (rel + 1) + ' od startu';
  }

  // ---------- kostka ----------
  var PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  function showDie(n, p) {
    var d = $('die');
    d.textContent = '';
    d.className = 'die p' + p;
    (PIPS[n] || []).forEach(function (k) {
      var i = document.createElement('i');
      i.style.gridArea = (Math.floor((k - 1) / 3) + 1) + ' / ' + ((k - 1) % 3 + 1);
      d.appendChild(i);
    });
    d.setAttribute('data-face', n);
  }
  function animateDie(final, p) {
    var d = $('die'), ms = speed();
    if (ms === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) { showDie(final, p); return Promise.resolve(); }
    var steps = 5, t = Math.min(380, Math.max(150, ms * .7));
    return new Promise(function (res) {
      var k = 0;
      d.classList.remove('rolling'); void d.offsetWidth;
      var iv = setInterval(function () {
        k++;
        if (k >= steps) { clearInterval(iv); showDie(final, p); res(); return; }
        showDie(1 + Math.floor(Math.random() * 6), p);
        d.classList.add('rolling');
      }, t / steps);
    });
  }

  // ---------- log ----------
  function log(text, p, big) {
    var li = document.createElement('li');
    li.textContent = text;
    if (p >= 0) li.style.setProperty('--c', COLOR[p]);
    if (big) li.className = 'big';
    var ul = $('log');
    ul.insertBefore(li, ul.firstChild);
    while (ul.children.length > 10) ul.removeChild(ul.lastChild);
  }
  function setStatus(t) { $('status').textContent = t; }

  function moveText(m) {
    if (m.deploy) return 'nasadit novou figurku' + (m.capture ? ', vyhodí ' + NAME_ACC[m.victim] : '');
    var t = 'figurka ' + (m.piece + 1) + ': ';
    t += m.to >= 40 ? (m.from >= 40 ? 'v domečku o ' + (m.to - m.from) : 'do domečku') : 'o ' + (m.to - m.from) + ' pole' + (m.to - m.from >= 5 ? 'í' : '');
    if (m.to >= 40) t += ' (' + (m.to - 39) + '. místo)';
    if (m.capture) t += ', vyhodí ' + NAME_ACC[m.victim];
    return t;
  }
  function logMove(p, m) {
    if (m.capture) log((p === 0 ? 'Vyhodil jsi ' : NAME[p] + ' vyhodil ') + NAME_ACC[m.victim] + '.', p, true);
    else if (m.deploy) log((p === 0 ? 'Nasadil jsi figurku.' : NAME[p] + ' nasadil figurku.'), p);
    else if (m.to >= 40 && m.from < 40) log((p === 0 ? 'Tvoje figurka' : NAME[p] + ' má figurku') + ' v domečku.', p);
  }

  // ---------- strategie botů ----------
  function botStrategy(p) { var s = $('strat-' + p).value; return Ludo.strategies[s] || Ludo.strategies.machine; }

  // ---------- rollout (dohrání partie z rozehraného tahu) ----------
  // state: stav PO hodu `die` hráčem ctx.player, ještě bez provedení tahu.
  // Provede `move`, pak dohraje partii se všemi čtyřmi hráči jako machine. Vrací vítěze.
  function rollout(state, ctx0, die, move, rng, maxTurns) {
    var s = Ludo.cloneState(state);
    var c = { player: ctx0.player, triesLeft: ctx0.triesLeft };
    var pick = Ludo.strategies.machine.pick;
    var again = Ludo.afterRoll(s, c, die, move);
    var p = c.player, turns = 0;
    maxTurns = maxTurns || 3000;
    while (s.winner < 0 && turns < maxTurns) {
      if (!again) { p = (p + 1) & 3; c = Ludo.startTurn(s, p); turns++; }
      var d = 1 + ((rng() * 6) | 0);
      var ms = Ludo.legalMoves(s, p, d);
      var m = ms.length === 0 ? null : ms.length === 1 ? ms[0] : pick(s, p, d, ms, rng);
      again = Ludo.afterRoll(s, c, d, m);
    }
    return s.winner;
  }

  function startAdvice() {
    var token = ++adviceToken;
    var N = +$('rollouts').value;
    var moves = humanMoves, k = moves.length;
    // common random numbers: dohrávka j používá u každého tahu stejný seed
    var base = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    var seedRng = Ludo.makeRng(base), seeds = new Array(N);
    for (var q = 0; q < N; q++) seeds[q] = (seedRng() * 4294967296) >>> 0;
    var res = [];
    for (var r = 0; r < k; r++) res.push(new Uint8Array(N));
    advice = { res: res, n: 0, N: N, done: false, token: token };
    var snap = Ludo.cloneState(game), ctxSnap = { player: ctx.player, triesLeft: ctx.triesLeft }, die = humanDie;
    function chunk() {
      if (token !== adviceToken) return;
      var t0 = performance.now();
      while (advice.n < N && performance.now() - t0 < 12) {
        for (var i = 0; i < k; i++) res[i][advice.n] = rollout(snap, ctxSnap, die, moves[i], Ludo.makeRng(seeds[advice.n])) === 0 ? 1 : 0;
        advice.n++;
      }
      if (advice.n >= N) advice.done = true;
      renderAdvice();
      if (!advice.done) setTimeout(chunk, 0);
    }
    renderAdvice();
    setTimeout(chunk, 0);
  }
  var MIN_N = 100;
  function pctOf(i) {
    if (!advice || !advice.n) return null;
    var w = 0, a = advice.res[i];
    for (var j = 0; j < advice.n; j++) w += a[j];
    return w / advice.n * 100;
  }
  // Vyhodnocení z dosud spočtených dohrávek (párové rozdíly proti nejlepšímu tahu).
  function analyze() {
    if (!advice || !advice.n || !humanMoves.length) return null;
    var n = advice.n, k = humanMoves.length, wins = [], best = 0, i, j;
    for (i = 0; i < k; i++) { wins.push(pctOf(i)); if (wins[i] > wins[best]) best = i; }
    var worse = new Array(k).fill(false), gap = new Array(k).fill(0);
    for (i = 0; i < k; i++) {
      if (i === best) continue;
      var sum = 0, sq = 0, A = advice.res[best], B = advice.res[i];
      for (j = 0; j < n; j++) { var d = A[j] - B[j]; sum += d; sq += d * d; }
      var D = sum / n, v = n > 1 ? Math.max(0, (sq - n * D * D) / (n - 1)) : 0, se = Math.sqrt(v / n);
      gap[i] = D * 100;
      worse[i] = n >= MIN_N && (se > 0 ? D / se >= 2 : D > 0);
    }
    var clear = n >= MIN_N && k > 1 && worse.every(function (w, x) { return x === best || w; });
    return { best: best, worse: worse, clear: clear, gap: gap, n: n, wins: wins };
  }
  function ciOf(i) {
    var p = pctOf(i) / 100, n = advice.n;
    return Math.round(1.96 * Math.sqrt(p * (1 - p) / n) * 100);
  }

  function hintsOn() { return !$('no-hints').checked; }

  function renderAdvice() {
    var ol = $('moves');
    ol.textContent = '';
    $('advisor').classList.toggle('off', !hintsOn());
    var an = advice && advice.done && hintsOn() && humanMoves.length > 1 ? analyze() : null;
    humanMoves.forEach(function (m, i) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      var cls = 'move-btn', tag = '';
      if (an) {
        if (an.clear) {
          if (i === an.best) { cls += ' best'; tag = 'nejlepší'; } else cls += ' worse';
        } else if (an.worse[i]) cls += ' worse';
        else { cls += ' tie'; tag = 'nelze rozlišit'; }
      }
      b.className = cls;
      var v = pctOf(i);
      var bar = document.createElement('span'); bar.className = 'bar';
      bar.style.width = hintsOn() && v !== null ? v + '%' : '0';
      var lab = document.createElement('span'); lab.className = 'lab';
      var lt = document.createElement('span'); lt.textContent = moveText(m); lab.appendChild(lt);
      if (tag) { var tg = document.createElement('span'); tg.className = 'tag'; tg.textContent = tag; lab.appendChild(tg); }
      var pc = document.createElement('span'); pc.className = 'pct';
      pc.textContent = v === null ? '…' : Math.round(v) + ' % ±' + ciOf(i);
      b.appendChild(bar); b.appendChild(lab); b.appendChild(pc);
      b.setAttribute('aria-label', moveText(m) + (hintsOn() && v !== null && advice.done ? ', odhad výhry ' + Math.round(v) + ' procent, plus minus ' + ciOf(i) + (tag ? ', ' + tag : '') : ''));
      b.addEventListener('click', function () { humanMove(m); });
      li.appendChild(b);
      ol.appendChild(li);
      // procento i nad figurkou na desce
      var t = pieceEls[0][m.piece].querySelector('.odds');
      t.textContent = hintsOn() && v !== null ? Math.round(v) + '%' : '';
    });
  }
  function clearOdds() {
    for (var i = 0; i < 4; i++) pieceEls[0][i].querySelector('.odds').textContent = '';
    $('targets').textContent = '';
  }

  // ---------- průběh hry ----------
  function newGame() {
    gameId++;
    adviceToken++;
    var rules = {};
    Object.keys(RULE_LABELS).forEach(function (k) { var c = $('rule-' + k); if (c) rules[k] = c.checked; });
    game = Ludo.newGame(rules);
    lastMoved = null; humanMoves = []; advice = null;
    $('log').textContent = '';
    $('moves').textContent = '';
    $('verdict').textContent = ''; $('verdict').className = 'verdict';
    drawBoard();
    placePieces();
    showDie(6, 0);
    var opp = [1, 2, 3].map(function (p) { return NAME[p] + ' = ' + botStrategy(p).label; }).join(', ');
    log('Nová hra. Soupeři: ' + opp + '.', -1);
    current = 0;
    beginTurn(gameId);
  }

  function beginTurn(id) {
    if (id !== gameId || game.winner >= 0) return;
    ctx = Ludo.startTurn(game, current);
    game.turn = current;
    if (current === 0) humanReady();
    else botTurn(id);
  }
  function endTurn(id) {
    if (id !== gameId) return;
    if (game.winner >= 0) { gameOver(); return; }
    current = (current + 1) & 3;
    beginTurn(id);
  }

  function humanReady() {
    humanMoves = [];
    var tries = ctx.triesLeft > 1 ? ' (máš ' + ctx.triesLeft + ' pokusy na šestku)' : '';
    setStatus('Jsi na tahu' + tries + '.');
    $('roll').disabled = false;
    $('roll').focus({ preventScroll: true });
  }

  function onRoll() {
    if (current !== 0 || humanMoves.length || game.winner >= 0) return;
    var id = gameId;
    $('roll').disabled = true;
    $('verdict').textContent = '';
    var die = rollDie();
    animateDie(die, 0).then(function () {
      if (id !== gameId) return;
      humanDie = die;
      var moves = Ludo.legalMoves(game, 0, die);
      if (!moves.length) {
        var again = Ludo.afterRoll(game, ctx, die, null);
        $('moves').textContent = '';
        if (again) {
          setStatus('Hodil jsi ' + die + ', nemáš čím táhnout. ' + (die === 6 ? 'Šestka — házíš znovu.' : 'Zkus to znovu (' + ctx.triesLeft + '×).'));
          $('roll').disabled = false; $('roll').focus({ preventScroll: true });
        } else {
          setStatus('Hodil jsi ' + die + ' — nemáš čím táhnout.');
          setTimeout(function () { endTurn(id); }, Math.max(250, speed()));
        }
        return;
      }
      // nasazení libovolné figurky ze zásobníku je tentýž tah — ukaž ho jen jednou
      var seenDeploy = false;
      moves = moves.filter(function (m) { if (!m.deploy) return true; if (seenDeploy) return false; seenDeploy = true; return true; });
      humanMoves = moves;
      setStatus('Hodil jsi ' + die + '. Vyber figurku' + (moves.length > 1 ? ' (' + moves.length + ' možnosti)' : '') + '.');
      moves.forEach(function (m) {
        var g = pieceEls[0][m.piece];
        if (m.deploy) for (var j = 0; j < 4; j++) if (game.pos[0][j] === -1) { pieceEls[0][j].classList.add('movable'); pieceEls[0][j].setAttribute('tabindex', '0'); }
        g.classList.add('movable');
        g.setAttribute('tabindex', '0');
        var x = cxy(pieceCell(0, m.piece, m.to));
        el('circle', { class: 'target', cx: x[0], cy: x[1], r: R + 3 }, $('targets'));
      });
      pieceEls[0][moves[0].piece].focus({ preventScroll: true });
      if (hintsOn()) startAdvice();
      else { advice = null; renderAdvice(); }
    });
  }

  function humanPickPiece(i) {
    var inYard = game.pos[0][i] === -1;
    for (var k = 0; k < humanMoves.length; k++) {
      var m = humanMoves[k];
      if (inYard ? m.deploy : m.piece === i) return humanMove(m);
    }
  }

  function humanMove(m) {
    if (current !== 0 || humanMoves.indexOf(m) < 0) return;
    var id = gameId;
    // vyhodnocení proti rádci
    var verdict = $('verdict');
    if (hintsOn() && advice && humanMoves.length > 1) {
      var an = analyze(), mine = humanMoves.indexOf(m);
      if (an) {
        if (an.clear) {
          var same = an.best === mine;
          match.total++;
          if (same) match.hit++;
          verdict.className = 'verdict ' + (same ? 'good' : 'bad');
          verdict.textContent = same
            ? 'Trefa — rádce to vidí stejně.'
            : 'Rádce by táhl jinak (o ' + Math.round(an.gap[mine]) + ' p. b.): ' + moveText(humanMoves[an.best]) + '.';
        } else {
          match.undecided++;
          verdict.className = 'verdict unsure';
          verdict.textContent = 'Mezi těmito tahy rádce nepozná rozdíl — záleží na kostce.';
        }
        updateScore();
      }
    } else verdict.textContent = '';
    adviceToken++;
    pieceEls[0].forEach(function (g) { g.classList.remove('movable'); g.setAttribute('tabindex', '-1'); });
    clearOdds();
    var die = humanDie;
    humanMoves = [];
    $('moves').textContent = '';
    lastMoved = { p: 0, i: m.piece };
    var again = Ludo.afterRoll(game, ctx, die, m);
    logMove(0, m);
    placePieces();
    if (game.winner >= 0) { gameOver(); return; }
    if (again) { setStatus('Šestka — házíš znovu.'); $('roll').disabled = false; $('roll').focus({ preventScroll: true }); }
    else { $('roll').disabled = true; setTimeout(function () { endTurn(id); }, 120); }
  }

  function botTurn(id) {
    var p = current, strat = botStrategy(p);
    var rng = Math.random;
    setStatus('Hraje ' + NAME[p].toLowerCase() + ' (' + strat.label.toLowerCase() + ')…');
    $('roll').disabled = true;
    (function step() {
      if (id !== gameId) return;
      var die = rollDie();
      animateDie(die, p).then(function () { return wait(speed() * .4); }).then(function () {
        if (id !== gameId) return;
        var moves = Ludo.legalMoves(game, p, die);
        var m = moves.length === 0 ? null : moves.length === 1 ? moves[0] : strat.pick(game, p, die, moves, rng);
        var again = Ludo.afterRoll(game, ctx, die, m);
        if (m) { lastMoved = { p: p, i: m.piece }; logMove(p, m); placePieces(); }
        if (game.winner >= 0) { gameOver(); return; }
        wait(speed() * .6).then(function () {
          if (id !== gameId) return;
          if (again) step(); else endTurn(id);
        });
      });
    })();
  }

  function gameOver() {
    $('roll').disabled = true;
    var w = game.winner;
    var msg = w === 0 ? 'Vyhrál jsi! Všechny figurky jsou doma.' : NAME[w] + ' vyhrál. Zkusíš to znovu?';
    setStatus(msg);
    log(msg, w, true);
    $('newgame').focus({ preventScroll: true });
  }

  // ---------- ovládací prvky ----------
  function fillStrategies() {
    var ids = Object.keys(Ludo.strategies);
    ['strat-all', 'strat-1', 'strat-2', 'strat-3'].forEach(function (sid) {
      var s = $(sid);
      ids.forEach(function (id) {
        var o = document.createElement('option');
        o.value = id; o.textContent = Ludo.strategies[id].label;
        s.appendChild(o);
      });
      s.value = Ludo.strategies.machine ? 'machine' : ids[0];
    });
    function desc() { var st = Ludo.strategies[$('strat-all').value]; $('strat-desc').textContent = st ? st.desc : ''; }
    desc();
    $('strat-all').addEventListener('change', function () {
      var v = this.value;
      [1, 2, 3].forEach(function (p) { $('strat-' + p).value = v; });
      desc();
      newGame();
    });
    [1, 2, 3].forEach(function (p) { $('strat-' + p).addEventListener('change', newGame); });
  }
  function fillRules() {
    var box = $('rules'), def = Ludo.defaultRules();
    Object.keys(RULE_LABELS).forEach(function (k) {
      if (!(k in def)) return;
      var lab = document.createElement('label'); lab.className = 'check';
      var inp = document.createElement('input'); inp.type = 'checkbox'; inp.id = 'rule-' + k; inp.checked = !!def[k];
      inp.addEventListener('change', newGame);
      var sp = document.createElement('span'); sp.textContent = RULE_LABELS[k][0];
      var sm = document.createElement('small'); sm.textContent = RULE_LABELS[k][1];
      sp.appendChild(sm);
      lab.appendChild(inp); lab.appendChild(sp);
      box.appendChild(lab);
    });
  }

  // ================================================================
  //  Výsledky experimentu
  // ================================================================

  /** Vodorovný sloupcový graf.
   *  renderBars(el, [{label, value, ci?:[lo,hi], note?, highlight?}], {unit:'%', max?, refLine?, refLabel?, decimals?})
   *  Vrací vytvořený element. el může být element nebo id. */
  function renderBars(target, rows, opts) {
    opts = opts || {};
    var host = typeof target === 'string' ? document.getElementById(target) : target;
    var unit = opts.unit === undefined ? '%' : opts.unit;
    var dec = opts.decimals === undefined ? 1 : opts.decimals;
    var max = opts.max;
    if (max === undefined) {
      max = 0;
      rows.forEach(function (r) { max = Math.max(max, r.value, r.ci ? r.ci[1] : 0); });
      if (opts.refLine !== undefined) max = Math.max(max, opts.refLine);
      max = max * 1.12 || 1;
    }
    var fmt = function (v) { return v.toLocaleString('cs-CZ', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (unit ? (unit === '%' ? ' %' : ' ' + unit) : ''); };
    var wrap = document.createElement('div');
    wrap.className = 'bars';
    wrap.setAttribute('role', 'list');
    rows.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'b-row' + (r.highlight ? ' hl' : '');
      row.setAttribute('role', 'listitem');
      var lab = document.createElement('div'); lab.className = 'b-label'; lab.textContent = r.label;
      if (r.note) { var n = document.createElement('small'); n.textContent = r.note; lab.appendChild(n); }
      var tr = document.createElement('div'); tr.className = 'b-track';
      var w = Math.max(0, Math.min(100, r.value / max * 100));
      var f = document.createElement('div'); f.className = 'b-fill'; f.style.width = w + '%';
      if (r.color) f.style.background = r.color;
      tr.appendChild(f);
      if (r.ci) {
        var ci = document.createElement('div'); ci.className = 'b-ci';
        ci.style.left = (r.ci[0] / max * 100) + '%';
        ci.style.width = Math.max(0.3, (r.ci[1] - r.ci[0]) / max * 100) + '%';
        tr.appendChild(ci);
      }
      if (opts.refLine !== undefined) {
        var ref = document.createElement('div'); ref.className = 'b-ref'; ref.style.left = (opts.refLine / max * 100) + '%';
        tr.appendChild(ref);
      }
      var val = document.createElement('div'); val.className = 'b-val';
      val.textContent = fmt(r.value) + (r.ci ? ' ±' + ((r.ci[1] - r.ci[0]) / 2).toLocaleString('cs-CZ', { maximumFractionDigits: dec }) : '');
      var right = r.ci ? r.ci[1] : r.value;
      // popisek vždy vpravo od sloupce; místo pro něj drží margin-right na .b-track
      val.style.left = Math.min(100, right / max * 100) + '%';
      tr.appendChild(val);
      row.appendChild(lab); row.appendChild(tr);
      wrap.appendChild(row);
    });
    if (opts.refLine !== undefined && opts.refLabel) {
      var rl = document.createElement('div'); rl.className = 'b-row';
      rl.innerHTML = '<div></div><div class="b-ref-label"></div>';
      rl.lastChild.textContent = '┆ ' + opts.refLabel;
      wrap.appendChild(rl);
    }
    host.appendChild(wrap);
    return wrap;
  }

  var SECTION_IDS = ['res-nahoda', 'res-vyhazovani', 'res-zacina', 'res-delka', 'res-pravidla', 'res-stroj', 'res-metodika'];

  /** Obecné vykreslení: LUDO_RESULTS.sections[id] = { title?, blocks: [ {p:'html'} | {bars:[...], opts:{}, caption?} ] }
   *  Pokud data mají jiný tvar, přepiš window.LudoPage.renderResults. */
  function renderResults(R) {
    var secs = (R && R.sections) || {};
    SECTION_IDS.forEach(function (id) {
      var sec = $(id), body = sec.querySelector('.res-body'), d = secs[id];
      body.textContent = '';
      if (!d) { pending(body); return; }
      if (d.title) sec.querySelector('h3').textContent = d.title;
      (d.blocks || []).forEach(function (b) {
        if (b.p) { var p = document.createElement('p'); p.innerHTML = b.p; body.appendChild(p); }
        if (b.html) { var h = document.createElement('div'); h.innerHTML = b.html; body.appendChild(h); }
        if (b.bars) {
          var fig = document.createElement('figure');
          body.appendChild(fig);
          renderBars(fig, b.bars, b.opts);
          if (b.caption) { var fc = document.createElement('figcaption'); fc.textContent = b.caption; fig.appendChild(fc); }
        }
      });
    });
  }
  function pending(body) {
    var p = document.createElement('p'); p.className = 'res-pending'; p.textContent = 'Výsledky se počítají…';
    body.appendChild(p);
  }
  function initResults() {
    var R = window.LUDO_RESULTS;
    if (!R) { SECTION_IDS.forEach(function (id) { pending($(id).querySelector('.res-body')); }); return; }
    $('results-status').textContent = R.summary || '';
    try { window.LudoPage.renderResults(R); }
    catch (e) { console.error(e); $('results-status').textContent = 'Výsledky se nepodařilo zobrazit.'; }
  }

  // ================================================================
  //  Vlastní stůl: dávková simulace čtveřice povah
  // ================================================================

  /** Běh simulace po dávkách. cfg = {strats:[id×4], rules, n, shuffle, seed}.
   *  Vrací {step(k), done(), progress(), result()}; bez DOM. */
  function createTableRun(cfg) {
    var rng = Ludo.makeRng(cfg.seed >>> 0);
    var wins = [0, 0, 0, 0], played = 0, rolls = 0, caps = 0;
    var picks = cfg.strats.map(function (id) { return (Ludo.strategies[id] || Ludo.strategies.machine).pick; });
    function step(k) {
      var end = Math.min(cfg.n, played + k);
      for (; played < end; played++) {
        // perm[místo u stolu] = „židle" z uživatelova výběru
        var perm = [0, 1, 2, 3];
        if (cfg.shuffle) for (var i = 3; i > 0; i--) { var j = (rng() * (i + 1)) | 0, t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
        var fns = perm.map(function (chair) { return picks[chair]; });
        var g = Ludo.playGame(fns, cfg.rules, rng);
        if (g.winner >= 0) wins[perm[g.winner]]++;
        rolls += g.rolls;
        caps += g.captures[0] + g.captures[1] + g.captures[2] + g.captures[3];
      }
    }
    function result() {
      var n = played || 1;
      return {
        n: played,
        share: wins.map(function (w) {
          var p = w / n, h = 1.96 * Math.sqrt(p * (1 - p) / n);
          return { wins: w, pct: p * 100, ci: [Math.max(0, (p - h) * 100), Math.min(100, (p + h) * 100)] };
        }),
        rollsPerGame: rolls / n,
        capturesPerGame: caps / n
      };
    }
    return { step: step, done: function () { return played >= cfg.n; }, progress: function () { return played / cfg.n; }, result: result };
  }
  /** Synchronní varianta (i pro Node). */
  function simulateTable(cfg) {
    if (cfg.seed === undefined) cfg.seed = Date.now() & 0x7fffffff;
    var run = createTableRun(cfg);
    run.step(cfg.n);
    return run.result();
  }

  function initTable() {
    var seats = $('tbl-seats'), ids = Object.keys(Ludo.strategies);
    var defaults = ['leader', 'aggro', 'last', 'machine'];
    for (var p = 0; p < 4; p++) (function (p) {
      var wrap = document.createElement('div'); wrap.className = 'table-seat';
      var lab = document.createElement('label'); lab.className = 'row'; lab.setAttribute('for', 'tbl-s' + p);
      var dot = document.createElement('span'); dot.className = 'pdot p' + p; dot.setAttribute('aria-hidden', 'true');
      var nm = document.createElement('span'); nm.textContent = 'Hráč ' + (p + 1) + ' · ' + NAME[p];
      var sel = document.createElement('select'); sel.id = 'tbl-s' + p;
      ids.forEach(function (id) {
        var o = document.createElement('option'); o.value = id; o.textContent = Ludo.strategies[id].label; sel.appendChild(o);
      });
      sel.value = Ludo.strategies[defaults[p]] ? defaults[p] : ids[p % ids.length];
      var hint = document.createElement('p'); hint.className = 'hint'; hint.id = 'tbl-d' + p;
      function upd() { var s = Ludo.strategies[sel.value]; sel.title = s ? s.desc : ''; hint.textContent = s ? s.desc : ''; }
      sel.setAttribute('aria-describedby', hint.id);
      sel.addEventListener('change', upd); upd();
      lab.appendChild(dot); lab.appendChild(nm); lab.appendChild(sel);
      wrap.appendChild(lab); wrap.appendChild(hint);
      seats.appendChild(wrap);
    })(p);

    var box = $('tbl-rules'), def = Ludo.defaultRules();
    Object.keys(RULE_LABELS).forEach(function (k) {
      if (!(k in def)) return;
      var lab = document.createElement('label'); lab.className = 'check';
      var inp = document.createElement('input'); inp.type = 'checkbox'; inp.id = 'tbl-rule-' + k; inp.checked = !!def[k];
      var sp = document.createElement('span'); sp.textContent = RULE_LABELS[k][0];
      var sm = document.createElement('small'); sm.textContent = RULE_LABELS[k][1];
      sp.appendChild(sm); lab.appendChild(inp); lab.appendChild(sp); box.appendChild(lab);
    });

    var btn = $('tbl-run'), prog = $('tbl-progress'), out = $('tbl-result');
    var running = null; // token běžící simulace
    function finish(run, cfg, stopped) {
      btn.textContent = 'Odehrát'; prog.hidden = true; running = null;
      var r = run.result();
      out.textContent = '';
      if (!r.n) { out.textContent = 'Nic se neodehrálo.'; return; }
      var rows = r.share.map(function (s, p) {
        return { label: NAME[p] + ' · ' + Ludo.strategies[cfg.strats[p]].label, value: s.pct, ci: s.ci, color: COLOR[p] };
      });
      var fig = document.createElement('figure');
      out.appendChild(fig);
      renderBars(fig, rows, { unit: '%', max: Math.max(45, Math.max.apply(null, rows.map(function (x) { return x.ci[1]; })) * 1.8), refLine: 25, refLabel: 'rovný podíl 25 %' });
      var fc = document.createElement('figcaption');
      fc.textContent = 'Podíl výher na ' + r.n.toLocaleString('cs-CZ') + ' partií' + (stopped ? ' (zastaveno předčasně)' : '') + ', úsečka = 95% interval spolehlivosti.';
      fig.appendChild(fc);
      var p = document.createElement('p');
      p.textContent = 'Jedna partie trvala v průměru ' + r.rollsPerGame.toLocaleString('cs-CZ', { maximumFractionDigits: 0 }) +
        ' hodů kostkou a ' + r.capturesPerGame.toLocaleString('cs-CZ', { maximumFractionDigits: 1 }) + ' vyhození.';
      out.appendChild(p);
    }
    btn.addEventListener('click', function () {
      if (running) { running.stop = true; return; }
      var rules = {};
      Object.keys(RULE_LABELS).forEach(function (k) { var c = $('tbl-rule-' + k); if (c) rules[k] = c.checked; });
      var cfg = {
        strats: [0, 1, 2, 3].map(function (p) { return $('tbl-s' + p).value; }),
        rules: rules, n: +$('tbl-n').value, shuffle: $('tbl-shuffle').checked,
        seed: Date.now() & 0x7fffffff
      };
      var run = createTableRun(cfg), tok = { stop: false };
      running = tok;
      btn.textContent = 'Zastavit'; prog.hidden = false; prog.value = 0;
      out.textContent = 'Počítám…';
      (function tick() {
        if (tok.stop) { finish(run, cfg, true); return; }
        run.step(500);
        prog.value = run.progress() * 100;
        if (run.done()) finish(run, cfg, false);
        else setTimeout(tick, 0);
      })();
    });
  }

  window.LudoPage = { renderBars: renderBars, renderResults: renderResults, sections: SECTION_IDS, rollout: rollout,
    simulateTable: simulateTable, createTableRun: createTableRun };

  // ---------- start ----------
  function init() {
    if (!Ludo) { setStatus('Herní engine (engine.js) se nenačetl.'); initResults(); return; }
    fillStrategies();
    fillRules();
    initTable();
    $('roll').addEventListener('click', onRoll);
    $('newgame').addEventListener('click', newGame);
    $('no-hints').addEventListener('change', function () {
      if (hintsOn()) { if (humanMoves.length && !advice) startAdvice(); else renderAdvice(); }
      else { adviceToken++; advice = null; renderAdvice(); clearOddsOnly(); }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !$('roll').disabled) onRoll();
    });
    newGame();
    initResults();
  }
  function clearOddsOnly() { for (var i = 0; i < 4; i++) pieceEls[0][i].querySelector('.odds').textContent = ''; }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
