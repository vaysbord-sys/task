/* TIMURAJI · Battle Chess — data-generals.js (BC.generals)
 * V5 generals' banter: after every resolved ply the two armies' generals (the same men as BC.lines.general(army):
 * Honda Tadakatsu, Chanakya, Zhuge Liang, else the court Adviser) comment on the board — their troops, the enemy's
 * troops, the swing of the match — in a speech bubble above their portrait, and the other general may snap back.
 * Display-only text (no rules read it). Pure and deterministic: no DOM, no clock, no Math.random. docs/V5-generals.md.
 *
 * API:
 *   BC.generals.analyse(prev, next, events, side, ctx?) → [{id, side, pr, …}] scenario tags from `side`'s point of view,
 *        most important first. ctx = {stats (memory.stats before this ply), timeLeftMs, mover}. Never mutates anything.
 *   BC.generals.advance(stats, events, opts?) → the next stats object (streaks, quiet plies, deaths, time-low flag).
 *   BC.generals.react({prev, next, events, side, mover, armies:{p1,p2}, memory, timeLeftMs, only}) → [] or
 *        [{role:'line', side, army, mood, text:{en,ru}, scenario, delayMs:0, ttlMs}, {role:'retort', …, delayMs:1200}?]
 *        (updates `memory`; side = the home side, whose general gets a small priority bonus; only = the one side whose
 *        general may open an exchange (the other may still retort); mute = a side whose general never speaks)
 *   BC.generals.newMemory() → the per-match memory object the caller keeps.
 *   BC.generals.SCENARIOS, POOLS, GENERIC, RETORT, ESC, LIMITS, MOODS, lines(pool, scenario, kind), general(army)
 * Limits (tests/v5-generals.test.js): RU ≤ 70 / EN ≤ 75 characters after {super}/{foe} are filled; RU has no Latin. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  var LIMITS = { ru: 70, en: 75 };
  var MOODS = ['gloat', 'despair', 'rage', 'deadpan', 'heroic', 'panic'];
  var MAT = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  var AVAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 10 };      // attacker value (a King defends too)
  var OFFICER = { N: 1, B: 1, R: 1 };
  var TIME_LOW_MS = 60000;
  var RETORT_MS = 1800, TTL_MS = 3500, SAME_GAP = 6;   // V53: each line ≥ 3.5 s on screen (owner: 2–3 s to read every phrase)

  /* The scenario table. pr = priority (higher wins); val = +1 good for the speaker, −1 bad, 0 neutral (picks the
     escalation fallback); brk = may break the cooldown; ret = retort chance in % (the enemy general answers);
     max = at most this many lines per side per match (the minor, repetitive situations). */
  var SCENARIOS = {
    queenLost:         { pr: 96, val: -1, brk: true,  ret: 85 },
    kingCornered:      { pr: 92, val: -1, brk: true,  ret: 80 },
    enemyKingCornered: { pr: 90, val: 1,  brk: true,  ret: 80 },
    upsetKill:         { pr: 88, val: 1,  brk: true,  ret: 75 },
    pawnFellsOfficer:  { pr: 86, val: 1,  brk: true,  ret: 75 },
    comeback:          { pr: 82, val: 1,  brk: false, ret: 70 },
    collapse:          { pr: 80, val: -1, brk: false, ret: 70 },
    legendSlain:       { pr: 87, val: 1,  brk: true,  ret: 75 },      // V2: our piece cut down an enemy Legend (rank ≥ 4)
    legendQueen:       { pr: 84, val: 1,  brk: true,  ret: 70 },      // V2: our Legend crowned a Queen on the spot
    promotion:         { pr: 78, val: 1,  brk: false, ret: 60 },
    rankUp:            { pr: 66, val: 1,  brk: false, ret: 45, max: 4 },   // V2: one of ours rose in rank
    recover:           { pr: 32, val: 0,  brk: false, ret: 40, max: 3 },   // V2: one of ours survived a blow and must catch its breath
    kingHit:           { pr: 76, val: -1, brk: false, ret: 60 },
    winningBig:        { pr: 74, val: 1,  brk: false, ret: 65 },
    losingBadly:       { pr: 73, val: -1, brk: false, ret: 65 },
    superUsed:         { pr: 70, val: 1,  brk: false, ret: 55 },
    enemySuper:        { pr: 69, val: -1, brk: false, ret: 55 },
    firstBlood:        { pr: 68, val: 1,  brk: false, ret: 60 },
    officerLost:       { pr: 64, val: -1, brk: false, ret: 55 },
    bigSwing:          { pr: 62, val: 1,  brk: false, ret: 55 },
    hotStreak:         { pr: 60, val: 1,  brk: false, ret: 60 },
    coldStreak:        { pr: 59, val: -1, brk: false, ret: 60 },
    luckySurvival:     { pr: 58, val: 1,  brk: false, ret: 50 },
    enemyLuckySurvival:{ pr: 57, val: -1, brk: false, ret: 50 },
    kingExposed:       { pr: 56, val: -1, brk: false, ret: 50 },
    materialLead:      { pr: 52, val: 1,  brk: false, ret: 50 },
    backfire:          { pr: 50, val: -1, brk: false, ret: 60 },
    timeLow:           { pr: 48, val: 0,  brk: false, ret: 50, max: 1 },
    enemyBlunder:      { pr: 46, val: 1,  brk: false, ret: 55 },
    sacrifice:         { pr: 45, val: 1,  brk: false, ret: 55 },
    elixirIdle:        { pr: 40, val: -1, brk: false, ret: 50, max: 2 },
    evenDragging:      { pr: 36, val: 0,  brk: false, ret: 50, max: 3 },
    quietStretch:      { pr: 34, val: 0,  brk: false, ret: 45, max: 3 },
    retreat:           { pr: 30, val: 0,  brk: false, ret: 50, max: 4 },
    capture:           { pr: 20, val: 1,  brk: false, ret: 35 }
  };
  var SCEN_IDS = Object.keys(SCENARIOS);

  // ---------------------------------------------------------------- helpers
  function other(sd) { return sd === 'p1' ? 'p2' : 'p1'; }
  /** FNV-1a over the string form of the arguments → stable non-negative int */
  function hash() {
    var h = 2166136261;
    for (var a = 0; a < arguments.length; a++) {
      var s = String(arguments[a]);
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      h ^= 124; h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function opt(name, key) {      // BC.data / BC.lines in the browser; require() in node
    var R = (typeof self !== 'undefined' && self.BC) || BC;      // late-bound: works whatever the script order
    if (R[key]) return R[key];
    if (typeof require === 'function') { try { return require('./' + name + '.js')[key]; } catch (e) { return null; } }
    return null;
  }
  function material() { var D = opt('data', 'data'); return (D && D.MATERIAL) || MAT; }

  // ---------------------------------------------------------------- board features (cached per state object)
  var FEAT = typeof WeakMap === 'function' ? new WeakMap() : null;
  /** {N, mat:{p1,p2}, byId:{id:{cls,side,i}}, att:{p1,p2} attacker counts per square, low:{p1,p2} cheapest attacker,
   *  king:{p1,p2}:{i, safe, attacked, near, def, cornered, exposed}} — plain chess geometry, display-only accuracy */
  function feat(s) {
    if (FEAT) { var c = FEAT.get(s); if (c) return c; }
    var N = s.size || 8, B = s.board, M = material(), n = N * N;
    var f = { N: N, mat: { p1: 0, p2: 0 }, byId: {}, att: { p1: new Uint8Array(n), p2: new Uint8Array(n) },
              low: { p1: new Uint8Array(n).fill(99), p2: new Uint8Array(n).fill(99) }, king: {}, kidx: { p1: -1, p2: -1 } };
    var i, p;
    function mark(sd, t, v) { f.att[sd][t]++; if (v < f.low[sd][t]) f.low[sd][t] = v; }
    function slide(sd, c, r, dc, dr, v) {
      var x = c + dc, y = r + dr;
      while (x >= 0 && y >= 0 && x < N && y < N) { var t = y * N + x; mark(sd, t, v); if (B[t]) break; x += dc; y += dr; }
    }
    for (i = 0; i < n; i++) {
      p = B[i]; if (!p || (p.side !== 'p1' && p.side !== 'p2')) continue;
      var sd = p.side, c = i % N, r = (i - c) / N, v = AVAL[p.cls] || 1, k;
      f.byId[p.id] = { cls: p.cls, side: sd, i: i };
      if (p.cls === 'K') f.kidx[sd] = i; else f.mat[sd] += M[p.cls] || 0;
      if (p.cls === 'P') {
        var r1 = r + (sd === 'p1' ? 1 : -1);
        if (r1 >= 0 && r1 < N) { if (c > 0) mark(sd, r1 * N + c - 1, v); if (c < N - 1) mark(sd, r1 * N + c + 1, v); }
      } else if (p.cls === 'N') {
        for (k = 0; k < 8; k++) { var x = c + KN[k][0], y = r + KN[k][1]; if (x >= 0 && y >= 0 && x < N && y < N) mark(sd, y * N + x, v); }
      } else if (p.cls === 'K') {
        for (k = 0; k < 8; k++) { var kx = c + A8[k][0], ky = r + A8[k][1]; if (kx >= 0 && ky >= 0 && kx < N && ky < N) mark(sd, ky * N + kx, v); }
      } else {
        if (p.cls === 'B' || p.cls === 'Q') for (k = 0; k < 4; k++) slide(sd, c, r, DG[k][0], DG[k][1], v);
        if (p.cls === 'R' || p.cls === 'Q') for (k = 0; k < 4; k++) slide(sd, c, r, OR[k][0], OR[k][1], v);
      }
    }
    ['p1', 'p2'].forEach(function (sd) {
      var ki = f.kidx[sd], foe = other(sd);
      if (ki < 0) { f.king[sd] = null; return; }
      var c = ki % N, r = (ki - c) / N, safe = 0, near = 0, def = 0;
      for (var k = 0; k < 8; k++) {
        var x = c + A8[k][0], y = r + A8[k][1]; if (x < 0 || y < 0 || x >= N || y >= N) continue;
        var t = y * N + x, q = B[t];
        if (q && q.side === sd) { def++; continue; }
        if (!f.att[foe][t]) safe++;
      }
      for (var y2 = Math.max(0, r - 2); y2 <= Math.min(N - 1, r + 2); y2++) for (var x2 = Math.max(0, c - 2); x2 <= Math.min(N - 1, c + 2); x2++) {
        var q2 = B[y2 * N + x2]; if (q2 && q2.side === foe && q2.cls !== 'P') near++;
      }
      var attacked = f.att[foe][ki] > 0;
      var cornered = safe <= 1 && (attacked || near >= 2);
      f.king[sd] = { i: ki, safe: safe, attacked: attacked, near: near, def: def, cornered: cornered,
                     exposed: !cornered && (attacked || near >= 2 || (near >= 1 && def === 0)) };
    });
    if (FEAT) FEAT.set(s, f);
    return f;
  }
  var KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  var A8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  var DG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], OR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function sqIdx(sq, N) {
    if (typeof sq !== 'string' || sq.length < 2) return -1;
    var c = sq.charCodeAt(0) - 97, r = parseInt(sq.slice(1), 10) - 1;
    return c >= 0 && c < N && r >= 0 && r < N ? r * N + c : -1;
  }

  // ---------------------------------------------------------------- stats across plies (streaks, quiet, first blood)
  function newStats() { return { deaths: 0, fail: { p1: 0, p2: 0 }, ko: { p1: 0, p2: 0 }, quiet: 0, timeLow: false }; }
  function kindOf(ev) {
    if (ev.kind) return ev.kind;
    if (ev.killedDef) return 'ko';
    if (ev.band === 'backfire' || ev.band === 'riposte' || ev.band === 'clash') return ev.dmgAtt > 0 ? 'backfire' : 'none';
    return ev.dmgDef > 0 ? 'wound' : 'none';
  }
  /** pure: stats after this ply's events (does not mutate `stats`) */
  function advance(stats, events, o) {
    var st = stats || newStats();
    var out = { deaths: st.deaths, fail: { p1: st.fail.p1, p2: st.fail.p2 }, ko: { p1: st.ko.p1, p2: st.ko.p2 }, quiet: st.quiet + 1, timeLow: st.timeLow };
    for (var i = 0; i < (events || []).length; i++) {
      var ev = events[i];
      if (ev.t === 'death') out.deaths++;
      else if (ev.t === 'combat' && (ev.side === 'p1' || ev.side === 'p2')) {
        var k = kindOf(ev), sd = ev.side;
        out.quiet = 0;
        if (k === 'ko') { out.ko[sd]++; out.fail[sd] = 0; }
        else if (k === 'none' || k === 'backfire') { out.fail[sd]++; out.ko[sd] = 0; }
        else { out.fail[sd] = 0; out.ko[sd] = 0; }
      }
    }
    if (o && o.timeLeftMs != null && o.timeLeftMs > 0 && o.timeLeftMs <= TIME_LOW_MS) out.timeLow = true;
    return out;
  }

  // ---------------------------------------------------------------- the analyser
  function superName(id) {
    if (!id) return null;
    var D = opt('data', 'data');
    if (!D || typeof D.superFor !== 'function') return null;
    try {
      var rid = id === 'charge' ? 'charge' : String(id).replace('_', '.');
      var r = D.superFor(rid);
      return r && r.name ? { en: r.name.en, ru: r.name.ru } : null;
    } catch (e) { return null; }
  }
  /** pure: scenario tags for `side` on the ply prev → next (events = E.apply(prev, a).events), most important first */
  function analyse(prev, next, events, side, ctx) {
    ctx = ctx || {};
    var out = [];
    if (!prev || !next || !prev.board || !next.board) return out;
    var foe = other(side), fp = feat(prev), fn = feat(next), seen = {};
    function add(id, extra) {
      if (seen[id]) return; seen[id] = true;
      var t = { id: id, side: side, pr: SCENARIOS[id].pr };
      if (extra) for (var k in extra) t[k] = extra[k];
      out.push(t);
    }
    var lead0 = fp.mat[side] - fp.mat[foe], lead1 = fn.mat[side] - fn.mat[foe], d = lead1 - lead0;
    var st0 = ctx.stats || newStats(), st1 = advance(st0, events, ctx);
    var deaths = 0, firstKill = null;
    events = events || [];
    for (var e = 0; e < events.length; e++) {
      var ev = events[e];
      if (ev.t === 'death') {
        deaths++;
        var by = ev.by || other(ev.side);
        if (firstKill == null) firstKill = by;
        if (ev.side === side) {
          if (ev.cls === 'Q') add('queenLost', { cls: 'Q' });
          else if (OFFICER[ev.cls]) add('officerLost', { cls: ev.cls });
        } else if (ev.side === foe) add('capture', { cls: ev.cls, pr: SCENARIOS.capture.pr + (MAT[ev.cls] || 0) });
      } else if (ev.t === 'combat') {
        var k = kindOf(ev), ko = typeof ev.ko === 'number' ? ev.ko : (typeof ev.kill === 'number' ? ev.kill : null);
        var aw = fp.byId[ev.attId], dw = fp.byId[ev.defId];
        var aCls = ev.attCls || (aw && aw.cls), dCls = ev.defCls || (dw && dw.cls);
        if (ev.side === side) {
          if (ev.killedDef && ko != null && ko <= 0.35) add('upsetKill', { ko: ko, cls: dCls });
          if (!ev.killedDef && ko != null && ko >= 0.75) add('enemyLuckySurvival', { ko: ko, cls: dCls });
          if (k === 'backfire') add('backfire', { cls: aCls, killed: !!ev.killedAtt });
          if (ev.killedDef && aCls === 'P' && dCls && dCls !== 'P' && dCls !== 'K') add('pawnFellsOfficer', { cls: dCls });
          if (ev.super) add('superUsed', { superId: ev.super, superName: superName(ev.super) });
        } else if (ev.side === foe) {
          if (!ev.killedDef && ko != null && ko >= 0.75) add('luckySurvival', { ko: ko, cls: dCls });
          if (dCls === 'K' && !ev.killedDef && (ev.dmgDef > 0 || ev.armourCrack === 'def')) add('kingHit');
          if (ev.super) add('enemySuper', { superId: ev.super, superName: superName(ev.super) });
        }
      } else if (ev.t === 'promote') {
        var pw = fn.byId[ev.id];
        if (pw && pw.side === side && !events.some(function (x) { return x.t === 'legendQueen' && x.id === ev.id; })) add('promotion', { cls: ev.cls });
      } else if (ev.t === 'legendQueen') {           // V2 (2026-12-04): rank 4 → Queen
        var lw = fn.byId[ev.id];
        if (lw && lw.side === side) add('legendQueen', { cls: ev.from });
      } else if (ev.t === 'rank') {
        var rw = fn.byId[ev.id];
        if (rw && rw.side === side) add('rankUp', { rank: ev.rank });
      } else if (ev.t === 'slayer' && ev.rank >= 4) {
        var sw = fn.byId[ev.id];
        if (sw && sw.side === side) add('legendSlain', { rank: ev.rank });
      } else if (ev.t === 'recover') {
        var cw = fn.byId[ev.id];
        if (cw && cw.side === side) add('recover');
      } else if (ev.t === 'move' && !ev.capture) {
        var mw = fn.byId[ev.id];
        if (!mw) continue;
        var v = MAT[mw.cls] || 0, from = sqIdx(ev.from, fp.N), to = sqIdx(ev.to, fn.N), own = mw.side, opp = other(own);
        if (from < 0 || to < 0 || mw.cls === 'K' || v < 3) continue;
        var danger = fn.att[opp][to] > 0 && (!fn.att[own][to] || fn.low[opp][to] < v);
        if (own === side) {
          if (fp.att[opp][from] > 0 && (!fp.att[own][from] || fp.low[opp][from] < v) && !fn.att[opp][to]) add('retreat', { cls: mw.cls });
          else if (danger) add('sacrifice', { cls: mw.cls });
        } else if (danger) add('enemyBlunder', { cls: mw.cls });
      }
    }
    if (firstKill === side && !st0.deaths) add('firstBlood');
    // the board as a whole
    var k0 = fp.king[side], k1 = fn.king[side], e0 = fp.king[foe], e1 = fn.king[foe];
    if (k1 && k1.cornered && !(k0 && k0.cornered)) add('kingCornered');
    else if (k1 && k1.exposed && !(k0 && (k0.exposed || k0.cornered))) add('kingExposed');
    if (e1 && e1.cornered && !(e0 && e0.cornered)) add('enemyKingCornered');
    if (lead0 <= -3 && lead1 >= 0) add('comeback', { lead: lead1 });
    if (lead0 >= 3 && lead1 <= 0) add('collapse', { lead: lead1 });
    if (lead0 < 8 && lead1 >= 8) add('winningBig', { lead: lead1 });
    if (lead0 > -8 && lead1 <= -8) add('losingBadly', { lead: lead1 });
    if (d >= 5) add('bigSwing', { delta: d });
    if (lead0 <= 0 && lead1 >= 2 && !seen.comeback) add('materialLead', { lead: lead1 });
    var ply0 = prev.ply || 0, ply1 = next.ply || 0;
    if (ply1 >= 24 && Math.abs(lead1) <= 2 && Math.floor(ply1 / 12) > Math.floor(ply0 / 12)) add('evenDragging', { lead: lead1 });
    // streaks and the clock
    if (st1.fail[side] > st0.fail[side] && st1.fail[side] >= 3 && st1.fail[side] % 2 === 1) add('coldStreak', { n: st1.fail[side] });
    if (st1.ko[side] > st0.ko[side] && st1.ko[side] >= 3 && st1.ko[side] % 2 === 1) add('hotStreak', { n: st1.ko[side] });
    if (st1.quiet > st0.quiet && st1.quiet >= 8 && st1.quiet % 8 === 0) add('quietStretch', { n: st1.quiet });
    var P0 = prev.players && prev.players[side], P1 = next.players && next.players[side];
    if (P1 && P1.fullTurns != null && (P1.fullTurns === 3 || P1.fullTurns === 6) && (!P0 || (P0.fullTurns || 0) < P1.fullTurns)) add('elixirIdle', { turns: P1.fullTurns });
    if (st1.timeLow && !st0.timeLow) add('timeLow', { pr: SCENARIOS.timeLow.pr + (lead1 < 0 ? 6 : 0) });
    // V3 "Brawl" (docs/V3-mechanics.md §12): the scenarios js/data-v3.js registered (only V3 states carry their events)
    HOOKS.forEach(function (fn) { try { fn(prev, next, events, side, function (id, extra) { if (SCENARIOS[id]) add(id, extra); }, ctx); } catch (e) { /* display only */ } });
    out.sort(function (a, b) { return b.pr - a.pr || (a.id < b.id ? -1 : 1); });
    return out;
  }

  // ---------------------------------------------------------------- lines (filled below)
  var POOLS = {}, GENERIC = {}, RETORT = {}, ARMY_RETORT = {}, ESC = {}, ESC_VAL = {};
  /* V3 "Brawl" (docs/V3-mechanics.md §12): js/data-v3.js registers its scenarios, pools (army → scenario → rows) and an
     analyse hook here at load. Kept apart from POOLS so V1 / V2 matches pick exactly the lines they always did. */
  var POOLS3 = {}, HOOKS = [];
  function register3(o) {
    if (!o) return;
    Object.keys(o.scenarios || {}).forEach(function (k) { SCENARIOS[k] = o.scenarios[k]; });
    Object.keys(o.pools || {}).forEach(function (a) { POOLS3[a] = o.pools[a]; });
    if (typeof o.analyse === 'function' && HOOKS.indexOf(o.analyse) < 0) HOOKS.push(o.analyse);
  }
  var SHORT = { tokugawa: ['Honda', 'Хонда'], maurya: ['Chanakya', 'Чанакья'], china: ['Zhuge Liang', 'Чжугэ Лян'], _default: ['Adviser', 'Советник'] };

  // [mood, EN, RU]. GENERIC[scenario] = the speaking general's lines (any army; the court Adviser too);
  // RETORT[scenario] = the OTHER general's answer. {super} = the super's name, {foe} = the other general's short name.
  GENERIC.queenLost = [
    ['despair', 'Our queen has fallen. I\'ll inform the poets. They\'ll be thrilled.', 'Ферзь пал. Сообщу поэтам. Они обожают такие сюжеты.'],
    ['deadpan', 'That was our strongest piece. Was.', 'Это была наша сильнейшая фигура. Была.'],
    ['rage', 'Who let the queen wander off alone? Names. I want names.', 'Кто отпустил ферзя гулять одного? Имена. Мне нужны имена.'],
    ['despair', 'Without the queen, Sire, we are mostly pawns with opinions.', 'Без ферзя, государь, мы в основном пешки с мнением.'],
    ['panic', 'The queen is down! Everyone act natural!', 'Ферзь пал! Всем делать вид, что так и задумано!'],
    ['deadpan', 'Write it down: queen lost, morale lost. Lunch also lost.', 'Запишите: ферзь потерян, боевой дух тоже. И обед.']];
  RETORT.queenLost = [
    ['gloat', 'Your queen sends her regrets. From our side of the board.', 'Ваш ферзь передаёт привет. С нашей стороны доски.'],
    ['gloat', 'We\'ll look after your queen. In the box, with the others.', 'Мы позаботимся о вашем ферзе. В коробке, с остальными.'],
    ['deadpan', 'A queen for nothing. My treasurer is weeping with joy.', 'Ферзь даром. Мой казначей плачет от счастья.'],
    ['heroic', 'That\'s how a queen falls. Take notes.', 'Вот так падают ферзи. Конспектируйте.'],
    ['gloat', 'Sorry, was that important? It looked important.', 'Ой, это было важно? Выглядело важным.']];

  GENERIC.kingCornered = [
    ['panic', 'The king is boxed in! Someone open a window!', 'Короля зажали! Кто-нибудь, откройте окно!'],
    ['panic', 'Sire, the walls are closing in. Literally. They\'re enemy troops.', 'Государь, стены сжимаются. Буквально. Это вражеские войска.'],
    ['deadpan', 'Our king now has a corner office. Not the good kind.', 'У короля теперь угловой кабинет. Не тот, о котором мечтал.'],
    ['despair', 'Three squares to live in, and all of them overlooked.', 'Три клетки на жизнь, и все простреливаются.'],
    ['heroic', 'Cornered? Then this corner is a fortress. Hold!', 'Загнали в угол? Значит, угол — крепость. Стоять!'],
    ['panic', 'Protect the king! Or at least stand nearby looking brave!', 'Защитить короля! Или хотя бы стойте рядом с храбрым видом!']];
  RETORT.kingCornered = [
    ['gloat', 'Cosy little corner. Shall we send flowers?', 'Уютный уголок. Цветы прислать?'],
    ['gloat', 'Knock knock. It\'s the entire army.', 'Тук-тук. Это вся армия.'],
    ['deadpan', 'Your king may resign standing up. We\'re not monsters.', 'Ваш король может сдаться стоя. Мы не звери.'],
    ['gloat', 'Checkmate is a strong word. I\'ll be using it shortly.', 'Мат — сильное слово. Скоро я его скажу.'],
    ['rage', 'Stop wriggling, Majesty. It\'s undignified.', 'Хватит вертеться, ваше величество. Несолидно.']];

  GENERIC.enemyKingCornered = [
    ['gloat', 'Their king has run out of board. And ideas.', 'Их королю кончилась доска. И идеи.'],
    ['heroic', 'Close the ring! History is watching, and lunch is getting cold.', 'Смыкайте кольцо! История смотрит. И обед стынет.'],
    ['gloat', 'Look at him in that corner. Like a cat that broke a vase.', 'Гляньте на него в углу. Как кот, разбивший вазу.'],
    ['deadpan', 'Enemy king located. Position: unfortunate.', 'Вражеский король обнаружен. Положение: незавидное.'],
    ['gloat', 'Majesty, you\'re surrounded. By admirers with spears.', 'Ваше величество, вы окружены. Поклонниками с копьями.']];
  RETORT.enemyKingCornered = [
    ['deadpan', 'He\'s not cornered. He\'s contemplating. Quietly. In a corner.', 'Он не загнан. Он размышляет. Тихо. В углу.'],
    ['rage', 'A king in a corner is still a king. Mostly.', 'Король в углу — всё ещё король. В основном.'],
    ['panic', 'Nobody panic! Except a little. Quietly.', 'Без паники! Ну, разве что чуть-чуть. Шёпотом.'],
    ['heroic', 'Great victories start in corners. Allegedly.', 'Великие победы начинаются в углах. Говорят.'],
    ['deadpan', 'A tactical corner. Very fashionable this season.', 'Тактический угол. В этом сезоне очень модно.']];

  GENERIC.upsetKill = [
    ['gloat', 'The odds said no. Our lad said «watch this».', 'Шансы говорили «нет». Наш боец сказал «смотри».'],
    ['heroic', 'Against all odds! Someone fetch a bard. Two bards.', 'Вопреки всему! Позовите барда. Двух бардов.'],
    ['deadpan', 'Statistically impossible. Practically done.', 'Статистически невозможно. Практически сделано.'],
    ['gloat', 'Never tell my soldiers the odds. They can\'t count anyway.', 'Не говорите моим солдатам о шансах. Они всё равно не считают.'],
    ['gloat', 'One chance in four. We took it and kept the change.', 'Один шанс из четырёх. Мы взяли его и сдачу оставили.']];
  RETORT.upsetKill = [
    ['rage', 'That roll should be investigated. By a priest.', 'Этот бросок надо расследовать. Со священником.'],
    ['rage', 'Lucky. Pure, shameless, undeserved luck.', 'Повезло. Чистое, наглое, незаслуженное везение.'],
    ['deadpan', 'I have filed a complaint with the dice.', 'Я подал жалобу на кости.'],
    ['despair', 'Of all the days to be unlucky, {foe}…', 'Из всех дней для невезения, {foe}, выпал этот…'],
    ['rage', 'Enjoy it. It won\'t happen twice. It mustn\'t.', 'Радуйтесь. Дважды такое не повторится. Не должно.']];

  GENERIC.pawnFellsOfficer = [
    ['heroic', 'A pawn! A humble pawn! Give that man a surname!', 'Пешка! Простая пешка! Дайте этому человеку фамилию!'],
    ['gloat', 'Felled by a farmer. That\'ll look lovely in their chronicle.', 'Сражён крестьянином. Чудно будет смотреться в их летописи.'],
    ['heroic', 'Today a pawn, tomorrow a legend, on Friday a sergeant.', 'Сегодня пешка, завтра легенда, в пятницу — десятник.'],
    ['deadpan', 'We\'ll promote him. Then ask where he got that spear.', 'Повысим его. Потом спросим, где он взял копьё.'],
    ['gloat', 'Their officer, our pawn. The exchange rate is excellent.', 'Их офицер, наша пешка. Курс обмена отличный.']];
  RETORT.pawnFellsOfficer = [
    ['rage', 'Beaten by a pawn. I\'ll be hearing about this until I\'m old.', 'Побит пешкой. Мне это до старости припоминать будут.'],
    ['despair', 'His mother will be told he tripped. Over a pawn.', 'Матери скажем, что он споткнулся. О пешку.'],
    ['deadpan', 'That pawn has been noted. And will be dealt with.', 'Пешка взята на заметку. С ней разберутся.'],
    ['rage', 'Who trains your pawns? I want to hire him.', 'Кто учит ваши пешки? Хочу переманить учителя.']];

  GENERIC.comeback = [
    ['heroic', 'Written off at noon. Back in business by teatime.', 'В полдень нас списали. К чаю мы снова в деле.'],
    ['gloat', 'Remember when you were winning? Lovely times.', 'Помните, как вы выигрывали? Славные были времена.'],
    ['heroic', 'The wind has turned! Mostly because we pushed it.', 'Ветер переменился! В основном потому, что мы дули.'],
    ['deadpan', 'Level again. You may burn the surrender letter.', 'Снова поровну. Письмо о сдаче можно сжечь.'],
    ['heroic', 'Back from the brink. I always liked the brink.', 'Вернулись с самого края. Я всегда любил край.']];
  RETORT.comeback = [
    ['rage', 'That lead was mine! I was saving it for later!', 'Это было моё преимущество! Я его берёг!'],
    ['deadpan', 'Level is not winning. Calm down.', 'Поровну — ещё не победа. Успокойтесь.'],
    ['despair', 'We had it. We had it right there.', 'Было же. Вот оно было, прямо тут.'],
    ['rage', 'Enjoy the view. You won\'t be up there for long.', 'Наслаждайтесь видом. Наверху вы ненадолго.']];

  GENERIC.collapse = [
    ['despair', 'We were winning. I had a speech ready.', 'Мы же выигрывали. У меня речь была готова.'],
    ['rage', 'Where did our lead go? Who was guarding it?', 'Куда делось наше преимущество? Кто его охранял?'],
    ['deadpan', 'Our lead has left the field. Without permission.', 'Преимущество покинуло поле. Без разрешения.'],
    ['despair', 'From triumph to «it\'s complicated» in one move.', 'От триумфа до «всё сложно» за один ход.'],
    ['panic', 'Nobody mention the lead. It\'s a sore subject now.', 'Про преимущество ни слова. Теперь это больная тема.']];
  RETORT.collapse = [
    ['gloat', 'Easy come, easy go. Mostly go.', 'Легко пришло, легко ушло. В основном ушло.'],
    ['gloat', 'Your lead? Oh, we borrowed it. Permanently.', 'Ваше преимущество? Мы его одолжили. Навсегда.'],
    ['deadpan', 'And that is why you don\'t celebrate early.', 'Вот поэтому и не празднуют заранее.'],
    ['heroic', 'Never count a warrior out. Especially this one.', 'Никогда не списывай воина. Особенно этого.']];

  GENERIC.promotion = [
    ['heroic', 'A pawn walked the whole board and got a crown. Respect.', 'Пешка прошла всю доску и получила корону. Уважаю.'],
    ['gloat', 'Promoted in the field. The paperwork can wait.', 'Повышен прямо в бою. Бумаги подождут.'],
    ['heroic', 'Eight squares of mud, and now look at him!', 'Восемь клеток грязи — и вы только посмотрите на него!'],
    ['deadpan', 'New rank, same boots. He is very proud.', 'Новое звание, старые сапоги. Он очень горд.'],
    ['gloat', 'Career growth! Our recruiting posters write themselves.', 'Карьерный рост! Плакаты для вербовки пишутся сами.']];
  RETORT.promotion = [
    ['rage', 'Who let a pawn walk all that way? Was everyone asleep?', 'Кто дал пешке пройти всю доску? Все спали?'],
    ['deadpan', 'Lovely. A peasant in a crown. Very stylish.', 'Мило. Крестьянин в короне. Очень стильно.'],
    ['rage', 'Stop him! He\'s getting ideas above his station!', 'Остановите его! Он возомнил о себе!'],
    ['deadpan', 'We\'ll take that crown back. With interest.', 'Корону мы заберём. С процентами.']];

  // V2 (2026-12-04): named ranks, Legend → Queen, Legends slain, the recovery rule
  GENERIC.rankUp = [
    ['heroic', 'Another stripe earned in blood. Wear it well, soldier.', 'Ещё одна нашивка, заработанная кровью. Носи с честью.'],
    ['gloat', 'Promotion on the battlefield. The best kind of paperwork.', 'Повышение прямо в бою. Лучший вид бумажной работы.'],
    ['deadpan', 'He ranks up. His ego ranks up faster.', 'Ранг растёт. Самомнение — ещё быстрее.'],
    ['heroic', 'Look at him! A recruit this morning, a terror by noon.', 'Утром новобранец, к полудню — гроза врагов!'],
    ['rage', 'Good. Now go and earn the next one. Quickly!', 'Хорошо. Теперь заработай следующий. Быстро!']];
  RETORT.rankUp = [
    ['deadpan', 'A shiny new rank. It will look lovely on the grave.', 'Новенький ранг. На надгробии будет смотреться чудно.'],
    ['rage', 'Stop feeding him my soldiers!', 'Хватит кормить его моими солдатами!'],
    ['gloat', 'The higher they climb, the louder they fall.', 'Чем выше залез, тем громче падать.'],
    ['deadpan', 'Noted. That one goes to the top of my list.', 'Учтено. Этот теперь первый в моём списке.']];
  GENERIC.legendQueen = [
    ['heroic', 'A Legend wears the crown now! Kneel, or run!', 'Легенда надела корону! На колени — или бегите!'],
    ['gloat', 'From the ranks to the throne in one battle. Our school!', 'Из строя на трон за одну битву. Наша школа!'],
    ['heroic', 'Every soldier carries a queen\'s crown in his pack.', 'Каждый солдат носит в ранце корону ферзя.'],
    ['deadpan', 'He asked for a raise. We gave him a kingdom.', 'Он просил прибавку. Мы дали ему полцарства.'],
    ['gloat', 'Our new Queen was a nobody yesterday. Beware nobodies.', 'Вчера наш ферзь был никем. Бойтесь никого.']];
  RETORT.legendQueen = [
    ['panic', 'A new Queen? Where do they keep getting these?', 'Ещё ферзь? Где они их только берут?'],
    ['rage', 'We made that Legend! With our own dead!', 'Эту легенду сделали мы! Нашими же павшими!'],
    ['deadpan', 'A crown on a grunt. It still bleeds the same.', 'Корона на рядовом. Кровь у него та же.'],
    ['despair', 'We should have killed him when he was a nobody.', 'Надо было убить его, пока он был никем.']];
  GENERIC.legendSlain = [
    ['gloat', 'Their Legend is a legend no more. Just a story.', 'Их легенда больше не легенда. Просто сказка.'],
    ['heroic', 'The Immortal bled. Tell the poets they were wrong.', 'Бессмертный истёк кровью. Поэты ошиблись.'],
    ['gloat', 'Bounty collected! The bigger the name, the sweeter.', 'Награда получена! Чем громче имя, тем слаще.'],
    ['deadpan', 'Legends die like everyone else. Just with more paperwork.', 'Легенды гибнут как все. Только бумаг больше.'],
    ['heroic', 'Felled a Legend! Today a hero was born in our ranks.', 'Сразили легенду! Сегодня в наших рядах родился герой.']];
  RETORT.legendSlain = [
    ['despair', 'Our Legend… gone. Fetch the bards. Sad songs only.', 'Наша легенда… пала. Зовите певцов. Только грустное.'],
    ['rage', 'That was my best! You will pay for every rank!', 'Это был мой лучший! Заплатите за каждый ранг!'],
    ['deadpan', 'Years of training. One bad afternoon.', 'Годы выучки. Один неудачный день.'],
    ['rage', 'Find the one who did it. Bring me his name.', 'Найдите того, кто это сделал. Мне нужно его имя.']];
  GENERIC.recover = [
    ['deadpan', 'Still standing. Barely. Let him catch his breath.', 'Ещё стоит. Едва. Дайте отдышаться.'],
    ['heroic', 'He took the blow and lived. Revenge can wait a turn.', 'Он выдержал удар. Месть подождёт один ход.'],
    ['panic', 'He is seeing stars! Someone point him the right way!', 'У него звёзды в глазах! Разверните его правильно!'],
    ['deadpan', 'Dazed, not dead. That counts as a good day here.', 'Оглушён, но жив. По местным меркам — удачный день.'],
    ['rage', 'Shake it off! Then go and hit someone else!', 'Встряхнись! И ударь кого-нибудь другого!']];
  RETORT.recover = [
    ['gloat', 'Ringing ears? That was the opening act.', 'Звенит в ушах? Это была только увертюра.'],
    ['deadpan', 'Let him rest. We will come back for him.', 'Пусть отдохнёт. Мы за ним вернёмся.'],
    ['gloat', 'Wobbling already? We barely started.', 'Уже шатается? Мы только начали.'],
    ['heroic', 'Next time he won\'t get up. Mark it.', 'В следующий раз не встанет. Запомните.']];

  GENERIC.kingHit = [
    ['panic', 'They hit the king! The actual king! Do something!', 'Они ударили короля! Настоящего короля! Сделайте что-нибудь!'],
    ['rage', 'How dare they touch His Majesty! In front of everyone!', 'Как они посмели тронуть его величество! При всех!'],
    ['panic', 'The crown is dented. Nobody tell him.', 'Корона помята. Ему не говорите.'],
    ['deadpan', 'The king has taken a blow. He will take it personally.', 'Король получил удар. И воспринял его лично.'],
    ['heroic', 'The king still stands! Wobbly, but he stands!', 'Король стоит! Шатается, но стоит!']];
  RETORT.kingHit = [
    ['gloat', 'Just a love tap, Majesty. The next one won\'t be.', 'Это было ласково, ваше величество. Дальше — не будет.'],
    ['gloat', 'That crown will need polishing. And straightening.', 'Корону придётся почистить. И выпрямить.'],
    ['deadpan', 'We knocked. Nobody answered. So we knocked harder.', 'Мы постучали. Никто не открыл. Постучали сильнее.'],
    ['heroic', 'Today the armour. Tomorrow the throne.', 'Сегодня — доспех. Завтра — трон.']];

  GENERIC.winningBig = [
    ['gloat', 'At this point we\'re only continuing out of politeness.', 'Сейчас мы продолжаем исключительно из вежливости.'],
    ['heroic', 'Victory is near! Start polishing the statues.', 'Победа близка! Начищайте статуи.'],
    ['gloat', 'Their army is now, technically, a delegation.', 'Их армия теперь, строго говоря, делегация.'],
    ['deadpan', 'We are winning. I\'ve stopped counting. Out of mercy.', 'Мы выигрываем. Я перестал считать. Из милосердия.'],
    ['gloat', 'Shall we offer terms? Their terms: lose more slowly.', 'Предложим условия? Их условия: проигрывать медленнее.']];
  RETORT.winningBig = [
    ['rage', 'It\'s not over until the king falls. Ours won\'t.', 'Не кончено, пока не пал король. А наш не падёт.'],
    ['deadpan', 'Counting chickens again? Ours bite.', 'Опять цыплят считаете? Наши кусаются.'],
    ['heroic', 'Fewer of us, but better looking. And still here.', 'Нас меньше, но мы красивее. И мы ещё тут.'],
    ['despair', 'Yes, yes. No need to rub it in. Rub it in quietly.', 'Да-да. Не надо сыпать соль на рану. Сыпьте тише.']];

  GENERIC.losingBadly = [
    ['despair', 'Sire, the situation is… let\'s say «educational».', 'Государь, положение… скажем так, поучительное.'],
    ['despair', 'We have fewer soldiers than excuses. And excuses are running low.', 'Солдат у нас меньше, чем отговорок. А отговорки кончаются.'],
    ['deadpan', 'Our army has been reduced to a strongly worded letter.', 'Наша армия сократилась до гневного письма.'],
    ['heroic', 'Fewer of us means more glory each. Don\'t do the maths.', 'Нас меньше — значит, славы каждому больше. Не считайте.'],
    ['panic', 'Is it too late to say this was a training exercise?', 'Ещё не поздно сказать, что это были учения?']];
  RETORT.losingBadly = [
    ['gloat', 'Educational indeed. Lesson one: we win.', 'Поучительно, да. Урок первый: мы побеждаем.'],
    ['gloat', 'Surrender now and you may keep the flag. A small one.', 'Сдавайтесь, и флаг оставим. Маленький.'],
    ['deadpan', 'Your troops can wait in the box. It\'s warmer there.', 'Ваши войска могут подождать в коробке. Там теплее.'],
    ['gloat', 'Don\'t be sad, {foe}. Someone has to lose. Today it\'s you.', 'Не грустите, {foe}. Кто-то должен проиграть. Сегодня вы.']];

  GENERIC.superUsed = [
    ['heroic', '{super}! Write it in big letters!', '«{super}»! Пишите крупными буквами!'],
    ['gloat', 'That was {super}. Remember it. They\'ll teach it one day.', 'Это был «{super}». Запомните. Его будут изучать.'],
    ['heroic', 'Elixir well spent! The alchemists may have a raise.', 'Эликсир потрачен с толком! Алхимикам — прибавку.'],
    ['deadpan', 'Expensive. Loud. Worth every drop.', 'Дорого. Громко. Стоило каждой капли.'],
    ['gloat', 'Special moves for special occasions. Like your defeat.', 'Особые приёмы для особых случаев. Например, вашего поражения.']];
  RETORT.superUsed = [
    ['deadpan', 'Very pretty. Did it come with a manual?', 'Очень красиво. Инструкция прилагалась?'],
    ['rage', 'Show-off. Real soldiers just hit things.', 'Позёр. Настоящие воины просто бьют.'],
    ['deadpan', 'All that elixir for that? Shocking value.', 'Столько эликсира ради этого? Сомнительная покупка.'],
    ['heroic', 'Fireworks don\'t win wars. Discipline does. And spears.', 'Фейерверки войн не выигрывают. Дисциплина выигрывает. И копья.']];

  GENERIC.enemySuper = [
    ['deadpan', 'They\'ve used {super}. Very dramatic. Very expensive.', 'Они применили «{super}». Драматично. И дорого.'],
    ['rage', 'Supers? We\'re doing supers now? Fine. Noted.', 'Суперприёмы? Ах, мы теперь так? Ладно. Учтём.'],
    ['panic', 'What was THAT? Is that even allowed?', 'Что это было?! Так вообще можно?'],
    ['deadpan', 'Ooh, sparkles. Our troops are thoroughly unimpressed.', 'О, блёстки. Наши войска совершенно не впечатлены.'],
    ['despair', 'Their alchemists are better than ours. Ours mostly nap.', 'Их алхимики лучше наших. Наши в основном спят.']];
  RETORT.enemySuper = [
    ['gloat', 'Allowed, legal and deeply satisfying.', 'Можно, законно и очень приятно.'],
    ['gloat', 'That was {super}. I\'d frame it, if I were you.', 'Это был «{super}». Я бы на вашем месте повесил в рамочку.'],
    ['gloat', 'Unimpressed? Your troops are lying down.', 'Не впечатлены? Ваши войска лежат.'],
    ['heroic', 'Some save elixir. Some make history.', 'Кто-то копит эликсир. Кто-то пишет историю.']];

  GENERIC.firstBlood = [
    ['gloat', 'First strike! The scribes may begin.', 'Первый удар! Летописцы, начинайте.'],
    ['heroic', 'The first of many. I\'ve ordered extra ink.', 'Первый из многих. Я заказал побольше чернил.'],
    ['gloat', 'One down. Shall I count aloud? I shall count aloud.', 'Один есть. Считать вслух? Буду считать вслух.'],
    ['deadpan', 'And so it begins. Somebody note the time.', 'Итак, началось. Кто-нибудь, засеките время.'],
    ['gloat', 'We scored first. Tradition says we win. I just made that up.', 'Мы открыли счёт. По традиции побеждаем. Традицию я придумал.']];
  RETORT.firstBlood = [
    ['deadpan', 'One piece. Don\'t strain yourself celebrating.', 'Одна фигура. Не надорвитесь от радости.'],
    ['rage', 'Enjoy your little point. We\'re coming for the rest.', 'Радуйтесь своему очку. Мы идём за остальным.'],
    ['deadpan', 'We let you have that one. For morale. Yours.', 'Мы вам его подарили. Для боевого духа. Вашего.'],
    ['heroic', 'The first strike is nothing. The last one is everything.', 'Первый удар — ничто. Последний — всё.']];

  GENERIC.officerLost = [
    ['despair', 'We\'ve lost an officer. Promote the loudest pawn.', 'Мы потеряли офицера. Повысьте самую громкую пешку.'],
    ['deadpan', 'One officer fewer. The paperwork is lighter, at least.', 'На одного офицера меньше. Бумажной работы тоже.'],
    ['rage', 'That was a trained officer! Do you know what training costs?', 'Это был обученный офицер! Знаете, сколько стоит обучение?'],
    ['despair', 'He had such a future. And such a nice helmet.', 'У него было такое будущее. И такой славный шлем.'],
    ['deadpan', 'Officer down. His helmet survived. Small mercies.', 'Офицер выбыл. Шлем уцелел. И на том спасибо.']];
  RETORT.officerLost = [
    ['gloat', 'Officers are just pawns with better hats.', 'Офицер — это пешка в шляпе получше.'],
    ['gloat', 'Send more. We\'re collecting the set.', 'Присылайте ещё. Мы собираем коллекцию.'],
    ['deadpan', 'Your officer has been relieved of duty. By us.', 'Ваш офицер освобождён от службы. Нами.'],
    ['gloat', 'That\'s one clever plan fewer on your side.', 'Минус один хитрый план на вашей стороне.']];

  GENERIC.bigSwing = [
    ['gloat', 'Now that\'s what I call a trade. They gave, we took.', 'Вот это я понимаю — обмен. Они отдали, мы взяли.'],
    ['heroic', 'A mighty blow! The scales tip our way!', 'Могучий удар! Весы клонятся к нам!'],
    ['gloat', 'A big catch today. Fetch the larger basket.', 'Знатный улов. Несите корзину побольше.'],
    ['deadpan', 'Gain noted. Smugness levels rising.', 'Прибыль учтена. Самодовольство растёт.'],
    ['gloat', 'That hurt them. I could hear it from here.', 'Им это больно. Я отсюда слышу.']];
  RETORT.bigSwing = [
    ['rage', 'That was a loan! I want it back with interest!', 'Это был заём! Верну с процентами!'],
    ['despair', 'Ouch. Write that down in small letters.', 'Ой. Запишите мелким почерком.'],
    ['deadpan', 'A setback. A large, heavy, expensive setback.', 'Неудача. Большая, тяжёлая, дорогая неудача.'],
    ['heroic', 'Take it. There\'s plenty more where that came from.', 'Забирайте. У нас таких ещё много.']];

  GENERIC.hotStreak = [
    ['gloat', 'Three in a row! Somebody stop us. No, please don\'t.', 'Три подряд! Кто-нибудь, остановите нас. Нет, не надо.'],
    ['heroic', 'The gods of the dice are on our side today!', 'Боги костей сегодня за нас!'],
    ['gloat', 'We\'re on fire. Figuratively. Safety first.', 'Мы в ударе. Образно. Техника безопасности.'],
    ['deadpan', 'Another one. Rather repetitive. I like it.', 'Ещё один. Однообразно. Мне нравится.'],
    ['gloat', 'Keep rolling like that and they\'ll ban us.', 'Будем так бросать — нас запретят.']];
  RETORT.hotStreak = [
    ['rage', 'Check those dice! They\'re stuffed with luck!', 'Проверьте их кости! Они набиты удачей!'],
    ['despair', 'Could we have one turn where nobody falls? Just one?', 'Можно ход, где никто не падает? Один?'],
    ['deadpan', 'Lucky streaks end. Usually right after the gloating.', 'Везение кончается. Обычно сразу после хвастовства.'],
    ['rage', 'Enjoy it, {foe}. Luck has a short memory.', 'Наслаждайтесь, {foe}. У удачи короткая память.']];

  GENERIC.coldStreak = [
    ['rage', 'Three misses! Are my soldiers attacking or waving?', 'Три промаха! Мои солдаты атакуют или машут?'],
    ['despair', 'Our dice have defected. I suspected as much.', 'Наши кости перешли к врагу. Я так и подозревал.'],
    ['deadpan', 'Another miss. The enemy is starting to pity us.', 'Опять мимо. Враг начинает нас жалеть.'],
    ['rage', 'Who blessed these dice? Find him. Make him do it again.', 'Кто освящал эти кости? Найдите его. Пусть переосвятит.'],
    ['panic', 'Aim at the enemy! Not there! The one in front!', 'Цельтесь во врага! Не туда! Который спереди!']];
  RETORT.coldStreak = [
    ['gloat', 'Missed again? We\'ll start charging for lessons.', 'Снова мимо? Начнём брать плату за уроки.'],
    ['gloat', 'Your soldiers fight like poets. Lots of feeling, no impact.', 'Ваши солдаты бьются как поэты: чувств много, толку нет.'],
    ['deadpan', 'Please, keep attacking. We find it relaxing.', 'Прошу, атакуйте ещё. Нас это успокаивает.'],
    ['gloat', 'Keep rolling, {foe}. Your dice work for us now.', 'Бросайте ещё, {foe}. Ваши кости теперь служат нам.']];

  GENERIC.luckySurvival = [
    ['heroic', 'Still standing! Tell the enemy we\'re made of oak.', 'Стоит! Передайте врагу: мы из дуба.'],
    ['gloat', 'Missed! Our man has a lucky charm. And very fast legs.', 'Мимо! У нашего оберег. И очень быстрые ноги.'],
    ['heroic', 'Three chances in four, and he\'s still here. A legend.', 'Три шанса из четырёх — а он жив. Легенда.'],
    ['deadpan', 'He survived. He is as surprised as you are.', 'Он выжил. Сам удивлён не меньше вашего.'],
    ['gloat', 'Your «sure thing» has just become a funny story.', 'Ваше «наверняка» стало анекдотом.']];
  RETORT.luckySurvival = [
    ['rage', 'He was ours! He was supposed to fall over!', 'Он был наш! Он должен был упасть!'],
    ['rage', 'Unbelievable. Is he made of furniture?', 'Невероятно. Он что, из мебели?'],
    ['deadpan', 'Lucky once. Let\'s see about twice.', 'Повезло раз. Посмотрим на второй.'],
    ['despair', 'My soldiers swung at the air. With great confidence.', 'Мои солдаты рубили воздух. Очень уверенно.']];

  GENERIC.enemyLuckySurvival = [
    ['rage', 'How is he still standing? That was a sure thing!', 'Как он ещё стоит? Это было наверняка!'],
    ['rage', 'Three chances in four and we missed. Somebody is cursed.', 'Три шанса из четырёх — и мимо. Кто-то проклят.'],
    ['deadpan', 'The enemy survived. Out of spite, mostly.', 'Враг выжил. Из вредности, в основном.'],
    ['despair', 'We had him. We had him, and then we didn\'t.', 'Он был у нас в руках. А потом не был.'],
    ['rage', 'Next time hit him with the sharp end, please.', 'В следующий раз бейте острым концом, пожалуйста.']];
  RETORT.enemyLuckySurvival = [
    ['gloat', '«Sure things» are for amateurs.', '«Наверняка» — это для любителей.'],
    ['heroic', 'My soldiers don\'t fall. They lean. Dramatically.', 'Мои солдаты не падают. Они кренятся. Эффектно.'],
    ['gloat', 'Missed? How embarrassing. For you.', 'Промах? Как неловко. Для вас.'],
    ['deadpan', 'He refuses to fall. We discussed it. He won\'t.', 'Он отказывается падать. Мы обсуждали. Ни в какую.']];

  GENERIC.kingExposed = [
    ['panic', 'The king is in the open! Someone find him a hedge!', 'Король на открытом месте! Найдите ему кустик!'],
    ['panic', 'Sire, the enemy can see you. Worse, they can reach you.', 'Государь, враг вас видит. Хуже того — дотянется.'],
    ['deadpan', 'The king is enjoying the fresh air. Too much of it.', 'Король дышит свежим воздухом. Слишком свежим.'],
    ['rage', 'Where are the bodyguards? On a tea break?', 'Где телохранители? На чайном перерыве?'],
    ['despair', 'Our king\'s defence is mostly hope and a nice cloak.', 'Защита короля — это в основном надежда и хороший плащ.']];
  RETORT.kingExposed = [
    ['gloat', 'Your king looks lonely. We\'ll keep him company.', 'Ваш король одинок. Мы составим ему компанию.'],
    ['gloat', 'What a clear view of your king from here.', 'Отсюда ваш король как на ладони.'],
    ['deadpan', 'We\'re not hunting the king. We\'re approaching. Briskly.', 'Мы не охотимся на короля. Просто приближаемся. Бодро.'],
    ['gloat', 'Hold still, Majesty. We\'re coming to say hello.', 'Не двигайтесь, ваше величество. Мы идём поздороваться.']];

  GENERIC.materialLead = [
    ['gloat', 'We\'re ahead. I\'d like that carved somewhere.', 'Мы впереди. Это нужно где-нибудь высечь.'],
    ['heroic', 'The lead is ours! Now hold it like a hot pie.', 'Перевес наш! Держите его, как горячий пирог.'],
    ['deadpan', 'Ahead on points. Nobody do anything clever.', 'Мы ведём по очкам. Только без умничанья.'],
    ['gloat', 'Count the pieces, Sire. Then count them again. Lovely.', 'Пересчитайте фигуры, государь. И ещё раз. Прелесть.']];
  RETORT.materialLead = [
    ['deadpan', 'A small lead. Like a small cough. It goes away.', 'Небольшой перевес. Как кашель. Проходит.'],
    ['rage', 'Points are not a crown. Calm down.', 'Очки — не корона. Успокойтесь.'],
    ['heroic', 'We fight best from behind. Ask history.', 'Мы лучше всего бьёмся, отставая. Спросите историю.'],
    ['deadpan', 'Enjoy it. It\'s only on loan.', 'Наслаждайтесь. Это вам на время.']];

  GENERIC.backfire = [
    ['deadpan', 'Our man attacked. Himself, mainly.', 'Наш боец атаковал. В основном себя.'],
    ['rage', 'Sharp end AWAY from you! We\'ve been over this!', 'Острым концом ОТ себя! Мы же это проходили!'],
    ['despair', 'He tripped over his own heroism.', 'Он споткнулся о собственный героизм.'],
    ['deadpan', 'A self-inflicted setback. Very efficient.', 'Неудача собственными силами. Очень экономно.'],
    ['panic', 'Medic! He hit himself. Very hard. With enthusiasm.', 'Лекаря! Он попал по себе. Сильно. С энтузиазмом.']];
  RETORT.backfire = [
    ['gloat', 'Please, carry on. You\'re doing our job for us.', 'Продолжайте, прошу. Вы делаете нашу работу.'],
    ['gloat', 'We didn\'t even touch him. Remarkable.', 'Мы его даже не трогали. Удивительно.'],
    ['deadpan', 'Shall we send you a training dummy? Or a mirror?', 'Прислать вам чучело для тренировок? Или зеркало?'],
    ['gloat', 'Your army is its own worst enemy. We come second.', 'Ваша армия — сама себе худший враг. Мы — второй.']];

  GENERIC.timeLow = [
    ['panic', 'The sand is running out! Move! Anything! Anywhere!', 'Песок кончается! Ходите! Хоть как! Хоть куда!'],
    ['deadpan', 'One minute left. Plenty of time for a disaster.', 'Осталась минута. Самое время для катастрофы.'],
    ['heroic', 'One minute! Legends have been made in less.', 'Одна минута! Легенды творились и быстрее.'],
    ['panic', 'Sire, the hourglass is giving me looks.', 'Государь, песочные часы на меня косо смотрят.'],
    ['deadpan', 'Time is short. Count the points. Pray if we\'re behind.', 'Время на исходе. Считайте очки. Если отстаём — молитесь.']];
  RETORT.timeLow = [
    ['deadpan', 'Tick tock. Not that we\'re counting. We are.', 'Тик-так. Не то чтобы мы считали. Считаем.'],
    ['gloat', 'Hurry, hurry. Mistakes come faster that way.', 'Скорее-скорее. Так и ошибки быстрее.'],
    ['heroic', 'For the brave, a minute is an eternity.', 'Для храбрых минута — вечность.'],
    ['deadpan', 'Relax. Panic only takes a second.', 'Расслабьтесь. Паника — дело секундное.']];

  GENERIC.enemyBlunder = [
    ['gloat', 'Did they just walk into that? They did! Lovely!', 'Они что, сами туда пришли? Пришли! Прелесть!'],
    ['gloat', 'A gift! And we didn\'t even get them anything.', 'Подарок! А мы им даже ничего не приготовили.'],
    ['deadpan', 'Enemy piece in a terrible spot. I\'m not complaining.', 'Вражеская фигура в ужасном месте. Я не жалуюсь.'],
    ['gloat', 'Their general moves as if we were paying him.', 'Их генерал ходит так, будто мы ему платим.'],
    ['gloat', 'A stroll onto our spears. Bold. Unwise, but bold.', 'Прогулка на наши копья. Смело. Глупо, но смело.']];
  RETORT.enemyBlunder = [
    ['deadpan', 'It\'s bait. Obviously bait. Entirely intentional bait.', 'Это приманка. Очевидно. Совершенно намеренная приманка.'],
    ['heroic', 'A calculated risk. I calculated it. Roughly.', 'Просчитанный риск. Я считал. Примерно.'],
    ['rage', 'Who moved that? Who? Step forward!', 'Кто это сходил? Кто? Шаг вперёд!'],
    ['deadpan', 'Part of the plan. Page forty. Smudged.', 'Часть плана. Страница сорок. Размазана.']];

  GENERIC.sacrifice = [
    ['heroic', 'A sacrifice for the cause! He volunteered. Sort of.', 'Жертва во имя дела! Он вызвался. Почти сам.'],
    ['heroic', 'Sometimes you give a piece to take a kingdom.', 'Иногда отдают фигуру, чтобы взять царство.'],
    ['deadpan', 'That\'s a sacrifice. Or a mistake. History will decide.', 'Это жертва. Или ошибка. Рассудит история.'],
    ['gloat', 'Go on, take the bait. I dare you.', 'Ну, берите приманку. Смелее.'],
    ['heroic', 'Brave lad. Walks into danger like it owes him money.', 'Храбрец. Идёт на опасность, как к должнику.']];
  RETORT.sacrifice = [
    ['gloat', 'A sacrifice? Accepted. Gift-wrapped, please.', 'Жертва? Принимаю. Заверните, пожалуйста.'],
    ['deadpan', '«Sacrifice» is a big word for «oops».', '«Жертва» — красивое слово для «ой».'],
    ['gloat', 'Free pieces! It\'s like market day.', 'Бесплатные фигуры! Прямо ярмарка.'],
    ['deadpan', 'Bait? We\'ll eat it, hook and all.', 'Приманка? Съедим вместе с крючком.']];

  GENERIC.elixirIdle = [
    ['deadpan', 'The elixir is full. It\'s just sitting there, judging us.', 'Эликсир полон. Стоит и осуждает нас.'],
    ['rage', 'A full flask, Sire! Are we saving it for a wedding?', 'Полная фляга, государь! На свадьбу бережём?'],
    ['deadpan', 'The alchemists ask whether their work will ever be used.', 'Алхимики спрашивают, пригодится ли их труд хоть когда-нибудь.'],
    ['despair', 'Elixir brewed, bottled, ignored. The story of my life.', 'Эликсир сварен, разлит, забыт. Вся моя жизнь.'],
    ['panic', 'Use the elixir! It\'s going off! It smells funny!', 'Пустите эликсир в дело! Он портится! Странно пахнет!'],
    ['deadpan', 'We hoard elixir like a dragon hoards gold. Less usefully.', 'Копим эликсир, как дракон золото. Только толку меньше.']];
  RETORT.elixirIdle = [
    ['gloat', 'Keep saving it. We adore a thrifty enemy.', 'Копите дальше. Обожаем бережливого врага.'],
    ['deadpan', 'A full flask and an empty head.', 'Фляга полна, а голова пуста.'],
    ['gloat', 'Save it for your medics. You\'ll need them.', 'Приберегите для лекарей. Пригодится.'],
    ['deadpan', 'Elixir doesn\'t drink itself, {foe}.', 'Эликсир сам себя не выпьет, {foe}.']];

  GENERIC.evenDragging = [
    ['deadpan', 'Still even. My beard has grown an inch.', 'Всё ещё поровну. У меня борода отросла.'],
    ['deadpan', 'Neither side is winning. The bards are getting bored.', 'Никто не побеждает. Барды заскучали.'],
    ['despair', 'At this rate we\'ll still be here at harvest.', 'Так можно до урожая простоять.'],
    ['heroic', 'A battle of equals! Someone must blink first. Not us.', 'Битва равных! Кто-то моргнёт первым. Не мы.'],
    ['deadpan', 'An even match. I\'d call it thrilling if I were awake.', 'Равная партия. Назвал бы захватывающей, если бы не спал.']];
  RETORT.evenDragging = [
    ['deadpan', 'Bored? Resign. I\'m told it\'s very refreshing.', 'Скучно? Сдайтесь. Говорят, очень бодрит.'],
    ['heroic', 'Patience wins wars. Impatience writes the apology.', 'Терпение выигрывает войны. Нетерпение пишет извинения.'],
    ['deadpan', 'We\'re not stalling. We\'re marinating.', 'Мы не тянем время. Мы его маринуем.'],
    ['gloat', 'Even? For now. My plan is slow, but heavy.', 'Поровну? Пока. Мой план медленный, но тяжёлый.']];

  GENERIC.quietStretch = [
    ['deadpan', 'Nobody has hit anybody for ages. Is this a picnic?', 'Давно никто никого не бил. Это что, пикник?'],
    ['rage', 'Attack, you cowards! Politely, but attack!', 'В атаку, трусы! Вежливо, но в атаку!'],
    ['deadpan', 'Lots of walking, very little war. Good for the knees.', 'Много ходьбы, мало войны. Полезно для коленей.'],
    ['despair', 'The troops are asking if they may sit down.', 'Войска спрашивают, можно ли присесть.'],
    ['deadpan', 'Both armies admiring the scenery. Lovely scenery.', 'Обе армии любуются пейзажем. Пейзаж хорош.']];
  RETORT.quietStretch = [
    ['deadpan', 'We\'re waiting for your mistake. Take your time.', 'Ждём вашей ошибки. Не торопитесь.'],
    ['gloat', 'Come over here and say that. Oh, you won\'t.', 'Подойдите и скажите это. А, не подойдёте.'],
    ['deadpan', 'Enjoy the quiet. It\'s on our schedule.', 'Наслаждайтесь тишиной. Она у нас по расписанию.'],
    ['heroic', 'The calm before our storm.', 'Затишье перед нашей бурей.']];

  GENERIC.retreat = [
    ['deadpan', 'Not a retreat. An advance in the other direction.', 'Это не отступление. Это наступление в другую сторону.'],
    ['deadpan', 'A strategic withdrawal. With dignity. And speed.', 'Стратегический отход. С достоинством. И скоростью.'],
    ['heroic', 'He lives to fight another turn. Several, ideally.', 'Он ещё повоюет. Желательно не один ход.'],
    ['gloat', 'Ha! Too slow. He\'s already gone.', 'Ха! Поздно. Его уже нет.'],
    ['deadpan', 'Our man remembered an urgent appointment elsewhere.', 'Наш боец вспомнил о срочной встрече. Где-то там.']];
  RETORT.retreat = [
    ['gloat', 'Run, run! We\'ll catch up after tea.', 'Бегите-бегите! Догоним после чая.'],
    ['deadpan', 'Running away, but with excellent posture.', 'Убегает, но с прекрасной осанкой.'],
    ['gloat', 'Retreat all you like. The board is only so big.', 'Отступайте сколько угодно. Доска не бесконечна.'],
    ['deadpan', 'We call that «running». You call it strategy. Cute.', 'Мы это зовём «бегством». Вы — стратегией. Мило.']];

  GENERIC.capture = [
    ['gloat', 'Another one for the collection.', 'Ещё один в коллекцию.'],
    ['deadpan', 'Enemy piece removed. The board looks tidier already.', 'Вражеская фигура убрана. На доске сразу чище.'],
    ['gloat', 'And stay down! Comfortably. In the box.', 'И лежать! Удобно. В коробке.'],
    ['heroic', 'Forward! The enemy is thinning out nicely.', 'Вперёд! Враг редеет как надо.'],
    ['gloat', 'Tell your friends. Actually, they\'ll find out.', 'Расскажи друзьям. Хотя они сами узнают.'],
    ['deadpan', 'One fewer. I do enjoy simple arithmetic.', 'Минус один. Обожаю простую арифметику.']];
  RETORT.capture = [
    ['deadpan', 'Take him. We have more. Somewhere.', 'Забирайте. У нас ещё есть. Где-то.'],
    ['rage', 'You\'ll pay for that. In instalments.', 'Вы за это заплатите. В рассрочку.'],
    ['deadpan', 'He was retiring anyway.', 'Он всё равно собирался на покой.'],
    ['despair', 'Noted. Mourned. Moving on.', 'Записано. Оплакано. Идём дальше.'],
    ['rage', 'That one had a name! I forget it, but he had one!', 'У него было имя! Не помню какое, но было!']];

  // ---------------------------------------------------------------- escalations: the 2nd («again») and 3rd+ («tradition»)
  // time the same scenario happens to the same side in one match
  ESC.capture = {
    again: [['gloat', 'Another? We\'ll need a bigger box.', 'Ещё один? Нужна коробка побольше.'],
            ['deadpan', 'Again. They simply keep handing them over.', 'Опять. Они их просто раздают.'],
            ['gloat', 'Same again, please. Delicious.', 'Повторите, пожалуйста. Восхитительно.'],
            ['deadpan', 'Another one. They should start charging admission.', 'Ещё один. Им пора брать плату за вход.']],
    tradition: [['deadpan', 'Taking their pieces is becoming a tradition.', 'Брать их фигуры становится традицией.'],
            ['gloat', 'I\'ve lost count. Somebody else count. Out loud.', 'Я сбился со счёта. Считайте кто-нибудь. Вслух.'],
            ['gloat', 'At this rate their army will fit in a teacup.', 'Так их армия скоро поместится в чашке.'],
            ['deadpan', 'Again. I\'m running out of ways to be smug.', 'Опять. У меня кончаются способы злорадствовать.']] };
  ESC.officerLost = {
    again: [['despair', 'Another officer? We\'re running out of helmets.', 'Ещё офицер? У нас кончаются шлемы.'],
            ['rage', 'Again! Officers don\'t grow on trees!', 'Опять! Офицеры на деревьях не растут!'],
            ['despair', 'A second officer gone. The mess tent is very quiet.', 'Второй офицер выбыл. В походной столовой тихо.'],
            ['deadpan', 'Another one. I\'ll order condolence cards in bulk.', 'Ещё один. Закажу открытки с соболезнованиями оптом.']],
    tradition: [['despair', 'Losing officers is becoming a tradition. A bad one.', 'Терять офицеров становится традицией. Дурной.'],
            ['deadpan', 'Our officer corps is now me. And I\'m nervous.', 'Весь наш офицерский корпус — это я. И я нервничаю.'],
            ['rage', 'Again?! That\'s it, I\'m promoting the horses.', 'Опять?! Всё, повышаю лошадей.'],
            ['despair', 'Again. The recruiting poster needs updating.', 'Снова. Вербовочный плакат придётся переделать.']] };
  ESC.superUsed = {
    again: [['gloat', 'Another super! Our alchemists are thriving.', 'Ещё суперприём! Алхимики процветают.'],
            ['heroic', 'Again! The enemy should invest in earplugs.', 'Снова! Врагу пора купить беруши.'],
            ['gloat', 'Encore! They loved it the first time.', 'На бис! В первый раз им очень понравилось.'],
            ['deadpan', 'Once more, with elixir.', 'Ещё раз, с эликсиром.']],
    tradition: [['gloat', 'Supers every other turn. We\'re spoiling them.', 'Суперприёмы через ход. Балуем мы их.'],
            ['deadpan', 'At this point it\'s not a super, it\'s a habit.', 'Это уже не суперприём, а привычка.'],
            ['heroic', 'Another super! History is running out of pages.', 'Опять суперприём! У истории кончаются страницы.'],
            ['gloat', 'Our troops have stopped saying «wow». The enemy hasn\'t.', 'Наши уже не говорят «ух ты». А враг — говорит.']] };
  ESC.enemySuper = {
    again: [['deadpan', 'Another super. Their cauldron must be the size of a lake.', 'Ещё суперприём. У них, видимо, котёл размером с озеро.'],
            ['rage', 'Again with the sparkles! Fight properly!', 'Опять блёстки! Деритесь нормально!'],
            ['deadpan', 'Their elixir budget is frankly outrageous.', 'Их бюджет на эликсир просто возмутителен.'],
            ['despair', 'Another one. I\'ve stopped flinching. Mostly.', 'Ещё один. Я уже не вздрагиваю. Почти.']],
    tradition: [['deadpan', 'Their supers are becoming a tradition. A loud one.', 'Их суперприёмы становятся традицией. Громкой.'],
            ['rage', 'Who sells them all this elixir? I want a word.', 'Кто им продаёт столько эликсира? Хочу поговорить.'],
            ['despair', 'Again. Our troops now flinch at sunsets.', 'Опять. Наши теперь вздрагивают от закатов.'],
            ['deadpan', 'Super, super, super. Do they own a normal move?', 'Супер, супер, супер. У них обычные ходы есть?']] };
  ESC.kingExposed = {
    again: [['panic', 'The king is in the open again! Who keeps opening the door?', 'Король опять на виду! Кто всё время открывает дверь?'],
            ['rage', 'Again? The king is not a weather vane! Cover him!', 'Опять? Король не флюгер! Прикройте его!'],
            ['deadpan', 'His Majesty has gone for another walk. Unescorted.', 'Его величество снова гуляет. Без охраны.'],
            ['despair', 'Exposed again. The king says he «likes the view».', 'Опять открыт. Король говорит, что ему «нравится вид».']],
    tradition: [['deadpan', 'The king\'s daily stroll is now a tradition.', 'Ежедневная прогулка короля стала традицией.'],
            ['panic', 'Again?! I\'m buying the king a very large shield.', 'Опять?! Куплю королю очень большой щит.'],
            ['despair', 'At this point the king is simply sightseeing.', 'Король уже просто осматривает достопримечательности.'],
            ['rage', 'Bodyguards! Any of you! Report to the king! Today!', 'Телохранители! Хоть кто-нибудь! К королю! Сегодня!']] };
  ESC.kingCornered = {
    again: [['panic', 'Cornered again! The king says he\'s getting used to it.', 'Опять загнали! Король говорит, что привыкает.'],
            ['despair', 'Back in the corner. He\'s put up curtains.', 'Снова в углу. Он там уже шторы повесил.'],
            ['rage', 'A corner again! Who designed this kingdom? Too many corners!', 'Опять угол! Кто строил это царство? Слишком много углов!'],
            ['deadpan', 'The king has returned to his favourite corner.', 'Король вернулся в свой любимый угол.']],
    tradition: [['despair', 'Our king and corners: a love story.', 'Наш король и углы: история любви.'],
            ['deadpan', 'This corner should pay the king rent. He lives there now.', 'Пусть угол платит королю аренду. Он там живёт.'],
            ['panic', 'Cornered a third time! I\'m writing my memoirs. Briefly.', 'В третий раз в углу! Пишу мемуары. Коротко.'],
            ['despair', 'Again. I\'ve started calling it «the royal corner».', 'Опять. Я уже зову его «царский угол».']] };
  ESC.enemyKingCornered = {
    again: [['gloat', 'Back in the corner, Majesty? It suits you.', 'Снова в углу, ваше величество? Вам идёт.'],
            ['gloat', 'We\'ve cornered him again. He makes it so easy.', 'Мы снова загнали его. Он так облегчает задачу.'],
            ['heroic', 'Again! Tighten the ring, and this time keep it tight!', 'Снова! Сжимайте кольцо и на этот раз держите!'],
            ['deadpan', 'Enemy king, corner, us. A familiar picture.', 'Вражеский король, угол, мы. Знакомая картина.']],
    tradition: [['gloat', 'Cornering their king is now our national sport.', 'Загонять их короля — наш национальный спорт.'],
            ['gloat', 'Again! We should name that corner after him.', 'Опять! Назовём этот угол в его честь.'],
            ['deadpan', 'Same king, same corner. This is becoming a tradition.', 'Тот же король, тот же угол. Это становится традицией.'],
            ['heroic', 'Third time pays for all. Finish it!', 'Бог любит троицу. Добиваем!']] };
  ESC.enemyBlunder = {
    again: [['gloat', 'Another gift! Is it our birthday?', 'Ещё подарок! У нас что, день рождения?'],
            ['gloat', 'They did it again. Somebody hug their general.', 'Опять. Обнимите кто-нибудь их генерала.'],
            ['deadpan', 'Another blunder. I almost feel bad. Almost.', 'Ещё одна ошибка. Мне почти неловко. Почти.'],
            ['gloat', 'Onto our spears again. They must like the view.', 'Снова на наши копья. Видно, вид нравится.']],
    tradition: [['gloat', 'Their blunders are a tradition now. We cherish it.', 'Их ошибки уже традиция. Мы её бережём.'],
            ['deadpan', 'Again. I suspect their general secretly works for us.', 'Опять. Подозреваю, их генерал тайно на нас работает.'],
            ['gloat', 'Keep it up and we\'ll send a thank-you letter.', 'Продолжайте, и мы пришлём благодарственное письмо.'],
            ['deadpan', 'Another one. I\'ve stopped writing them down. Too many.', 'Ещё ошибка. Я перестал записывать. Слишком много.']] };
  ESC.luckySurvival = {
    again: [['heroic', 'He survived AGAIN! The man is a castle with legs.', 'Он СНОВА выжил! Это крепость на ножках.'],
            ['gloat', 'Missed again! Our lads are made of luck.', 'Опять мимо! Наши ребята сделаны из удачи.'],
            ['deadpan', 'Survived again. He\'s starting to be smug about it.', 'Опять выжил. Он начинает этим гордиться.'],
            ['heroic', 'Twice they swung, twice we laughed!', 'Дважды они замахивались, дважды мы смеялись!']],
    tradition: [['gloat', 'Our survivors have formed a club. Membership: growing.', 'Наши выжившие основали клуб. Членство растёт.'],
            ['heroic', 'Unbreakable! Write it on the banners!', 'Несгибаемые! Пишите это на знамёнах!'],
            ['deadpan', 'Surviving the impossible is now a tradition.', 'Выживать в невозможном стало традицией.'],
            ['gloat', 'The odds keep losing to us. Poor odds.', 'Шансы опять проиграли нам. Бедные шансы.']] };
  ESC.enemyLuckySurvival = {
    again: [['rage', 'He survives AGAIN! What is he made of, stubbornness?', 'ОПЯТЬ выжил! Из чего он, из упрямства?'],
            ['despair', 'Another sure thing, another miracle. For them.', 'Опять наверняка, опять чудо. Для них.'],
            ['rage', 'Again! I want those dice examined by a priest!', 'Опять! Пусть кости осмотрит священник!'],
            ['deadpan', 'Survived again. I\'m starting to admire him. Quietly.', 'Опять выжил. Я начинаю им восхищаться. Тихо.']],
    tradition: [['rage', 'A third miracle! Their god of luck is working overtime.', 'Третье чудо! Их бог удачи работает сверхурочно.'],
            ['despair', 'Our «sure things» have become a running joke.', 'Наше «наверняка» стало дежурной шуткой.'],
            ['deadpan', 'Their survival is becoming a tradition. I hate traditions.', 'Их живучесть становится традицией. Ненавижу традиции.'],
            ['rage', 'I\'m not angry. I\'m just going to shout a little.', 'Я не злюсь. Я просто немного покричу.']] };
  ESC.elixirIdle = {
    again: [['deadpan', 'The elixir is full again. It\'s starting to sulk.', 'Эликсир снова полон. Он уже дуется.'],
            ['rage', 'Full again and unused! Is it decorative?', 'Опять полон и без дела! Он что, для красоты?'],
            ['despair', 'Another full flask, another wasted chance.', 'Опять полная фляга, опять упущенный шанс.'],
            ['deadpan', 'The alchemists have stopped brewing. In protest.', 'Алхимики бросили варить. В знак протеста.']],
    tradition: [['deadpan', 'Hoarding elixir is becoming a tradition.', 'Копить эликсир становится традицией.'],
            ['rage', 'A third full flask! Drink it, throw it, do something!', 'Третья полная фляга! Выпейте, плесните, сделайте что-нибудь!'],
            ['despair', 'At this point we could open an elixir shop.', 'Пора открывать лавку с эликсиром.'],
            ['deadpan', 'The flask is so full it has started to hum.', 'Фляга так полна, что начала гудеть.']] };
  ESC.kingHit = {
    again: [['panic', 'They hit the king again! He\'s taking it very personally!', 'Опять ударили короля! Он принимает это очень близко!'],
            ['rage', 'Again! Does nobody respect the crown any more?', 'Опять! Неужели короны больше никто не уважает?'],
            ['despair', 'Another blow to the king. And to my career.', 'Ещё удар по королю. И по моей карьере.'],
            ['deadpan', 'The king has been hit again. He would like a word.', 'Короля снова ударили. Он хочет поговорить.']],
    tradition: [['panic', 'Hitting our king has become their favourite hobby!', 'Бить нашего короля стало их любимым занятием!'],
            ['despair', 'The royal armourer has asked for a raise.', 'Королевский оружейник просит прибавки.'],
            ['deadpan', 'Again. The king\'s armour is now mostly dents.', 'Опять. Королевский доспех теперь в основном из вмятин.'],
            ['rage', 'That\'s it. Nobody touches the king. Nobody! Again!', 'Всё. Короля никто не трогает. Никто! Опять!']] };
  // the shared fallback escalations by valence (+1 good for the speaker, −1 bad, 0 neutral)
  ESC_VAL[1] = {
    again: [['gloat', 'Again! I could get used to this.', 'Опять! К этому можно привыкнуть.'],
            ['deadpan', 'Same again. Lovely.', 'Повторяем. Прелестно.'],
            ['gloat', 'Twice! Somebody start a chronicle.', 'Дважды! Заведите кто-нибудь летопись.'],
            ['heroic', 'Once more! Glory loves repetition.', 'Ещё раз! Слава любит повторение.']],
    tradition: [['gloat', 'This is becoming a tradition. A delightful one.', 'Это становится традицией. Чудесной.'],
            ['deadpan', 'Again. No longer surprised. Still smug, though.', 'Опять. Я уже не удивляюсь. Но злорадствую.'],
            ['gloat', 'A third time! Next year we\'ll hold a festival.', 'Третий раз! В следующем году устроим праздник.'],
            ['heroic', 'Again and again! The bards will need a longer song.', 'Снова и снова! Бардам нужна песня подлиннее.']] };
  ESC_VAL[-1] = {
    again: [['despair', 'Again? Really? Again?', 'Опять? Серьёзно? Опять?'],
            ['rage', 'Not this again! We only just had this!', 'Только не это снова! Только что же было!'],
            ['despair', 'Twice. I\'m starting to see a pattern.', 'Дважды. Я начинаю видеть закономерность.'],
            ['deadpan', 'Again. Wonderful. Truly wonderful.', 'Снова. Чудесно. Просто чудесно.']],
    tradition: [['despair', 'This is becoming a tradition. A terrible one.', 'Это становится традицией. Ужасной.'],
            ['deadpan', 'A third time. We should print a calendar.', 'Третий раз. Пора печатать календарь.'],
            ['rage', 'Again?! I\'m writing to whoever is in charge of luck.', 'Опять?! Напишу тому, кто заведует удачей.'],
            ['despair', 'At this point it isn\'t bad luck, it\'s a hobby.', 'Это уже не невезение, а хобби.']] };
  ESC_VAL[0] = {
    again: [['deadpan', 'Again. I\'ve seen this somewhere before.', 'Опять. Где-то я это уже видел.'],
            ['deadpan', 'Same situation, same faces.', 'Та же ситуация, те же лица.'],
            ['deadpan', 'Twice now. I\'m taking notes.', 'Уже дважды. Я конспектирую.'],
            ['deadpan', 'As I said last time…', 'Как я уже говорил в прошлый раз…']],
    tradition: [['deadpan', 'This is becoming a tradition.', 'Это становится традицией.'],
            ['deadpan', 'Again. We could set the clocks by it.', 'Опять. По этому можно сверять часы.'],
            ['deadpan', 'A third time. Nobody is surprised. Nobody.', 'Третий раз. Никто не удивлён. Никто.'],
            ['deadpan', 'Every time. Every single time.', 'Каждый раз. Каждый божий раз.']] };

  // ---------------------------------------------------------------- per-army voices: the 12 most common scenarios
  // POOLS[army][scenario] = that army's general speaking; ARMY_RETORT[army][scenario] = that general answering the other side
  POOLS.tokugawa = {      // Honda Tadakatsu: 57 battles unscarred, the spear Tonbokiri, Lord Ieyasu who waits, Sekigahara fog
    capture: [['gloat', 'Into the chronicle with you. Small print.', 'В летопись тебя. Мелким шрифтом.'],
              ['deadpan', 'Fifty-seven battles taught me one thing: they fall over.', 'Пятьдесят семь битв научили меня одному: они падают.'],
              ['gloat', 'Tonbokiri didn\'t even wake up for that one.', 'Тонбокири ради этого даже не проснулся.'],
              ['heroic', 'For the House of Tokugawa! And for lunch!', 'За дом Токугава! И за обед!']],
    officerLost: [['despair', 'An officer down. Naomasa will say he warned me.', 'Офицер пал. Наомаса скажет, что предупреждал.'],
              ['rage', 'Who touched my officer? I\'m coming over. With a spear.', 'Кто тронул моего офицера? Сейчас подойду. С копьём.'],
              ['deadpan', 'Lost an officer. Write it small. Very small.', 'Потеряли офицера. Пишите мелко. Очень мелко.'],
              ['despair', 'He wasn\'t me. That\'s why he got hit.', 'Он не был мной. Поэтому его и задели.']],
    superUsed: [['deadpan', '{super}. In my day we just hit harder.', '«{super}». В моё время просто били сильнее.'],
              ['heroic', '{super}! Even Lord Ieyasu stopped waiting for that.', '«{super}»! Даже господин Иэясу перестал ждать.'],
              ['gloat', 'That\'s the Eastern Army. Fog, fury and style.', 'Вот она, Восточная армия. Туман, ярость и стиль.'],
              ['heroic', 'Sekigahara had nothing like that. Well, almost.', 'При Сэкигахаре такого не было. Ну, почти.']],
    enemySuper: [['deadpan', '{super}? Cute. I\'ve survived worse at breakfast.', '«{super}»? Мило. Я переживал и похуже за завтраком.'],
              ['rage', 'Magic tricks on a battlefield. Where is their honour?', 'Фокусы на поле боя. Где их честь?'],
              ['deadpan', 'They spend elixir. We spend patience. We have more.', 'Они тратят эликсир. Мы — терпение. Его у нас больше.'],
              ['despair', 'Even the antlers on my helmet flinched.', 'Даже рога на моём шлеме вздрогнули.']],
    kingExposed: [['panic', 'Lord Ieyasu is in the open! He hates the open!', 'Господин Иэясу на открытом месте! Он это ненавидит!'],
              ['deadpan', 'Milord is exposed. He was a hostage at six. He\'ll cope.', 'Господин открыт. В шесть лет он был заложником. Справится.'],
              ['rage', 'Who left the shogun unguarded? Naomasa? Hanzō? Anyone?', 'Кто оставил сёгуна без охраны? Наомаса? Хандзо? Хоть кто?'],
              ['panic', 'Hanzō! You got him out of Iga once. Do it again!', 'Хандзо! Ты уже выводил его из Ига. Давай снова!']],
    kingCornered: [['panic', 'The shogun is cornered! Fushimi all over again!', 'Сёгун в углу! Опять Фусими!'],
              ['deadpan', 'Milord is boxed in. He says it\'s just like his childhood.', 'Господина зажали. Говорит, совсем как в детстве.'],
              ['heroic', 'Mototada held Fushimi to the last. We hold this corner!', 'Мототада держал Фусими до конца. Мы держим этот угол!'],
              ['despair', 'If milord falls, two hundred and fifty years of peace go too.', 'Падёт господин — пропадут двести пятьдесят лет мира.']],
    enemyKingCornered: [['gloat', 'Their king is cornered. Even Ieyasu would stop waiting.', 'Их король в углу. Даже Иэясу перестал бы ждать.'],
              ['heroic', 'Close in! Like the fog at Sekigahara: silent, then everywhere!', 'Сжимайте! Как туман у Сэкигахары: тихо, а потом везде!'],
              ['gloat', 'The cuckoo is in the cage. Now we wait for it to sing.', 'Кукушка в клетке. Теперь подождём, пока запоёт.'],
              ['deadpan', 'Corner secured. Tonbokiri is humming.', 'Угол занят. Тонбокири напевает.']],
    bigSwing: [['gloat', 'A prize worth a tea ceremony.', 'Такой трофей стоит чайной церемонии.'],
              ['heroic', 'A crushing blow! The East rises!', 'Сокрушительный удар! Восток поднимается!'],
              ['gloat', 'Like Kobayakawa changing sides: sudden and delicious.', 'Как Кобаякава, перешедший к нам: внезапно и вкусно.'],
              ['deadpan', 'A major gain. I allow myself one smile. There. Done.', 'Крупная прибыль. Позволю себе одну улыбку. Всё.']],
    enemyBlunder: [['gloat', 'They walked onto my spear. Very considerate.', 'Они пришли прямо на моё копьё. Как любезно.'],
              ['gloat', 'A Kobayakawa-grade decision. Thank you.', 'Решение уровня Кобаякавы. Спасибо.'],
              ['deadpan', 'Even in the Sekigahara fog nobody stood there.', 'Даже в тумане Сэкигахары там никто не стоял.'],
              ['gloat', 'A dragonfly once landed on Tonbokiri. Once.', 'На Тонбокири однажды села стрекоза. Однажды.']],
    luckySurvival: [['heroic', 'Not a scratch! He learned from the best. Me.', 'Ни одной раны! Учился у лучшего. У меня.'],
              ['gloat', 'Missed! Eastern armour, Western excuses.', 'Мимо! Восточный доспех, западные отговорки.'],
              ['heroic', 'I did fifty-seven battles unscathed. He\'s on his way.', 'Я прошёл пятьдесят семь битв без ран. Он на верном пути.'],
              ['deadpan', 'He survived. I\'ll tell him it was technique.', 'Выжил. Скажу ему, что это техника.']],
    hotStreak: [['gloat', 'Three in a row! I\'m counting. I\'m good at counting.', 'Три подряд! Я считаю. Я хорошо считаю.'],
              ['heroic', 'Like the Red Devils at Sekigahara. Unstoppable!', 'Как красные дьяволы у Сэкигахары. Не остановить!'],
              ['gloat', 'A streak worth a haiku. I don\'t write haiku. Still.', 'Такая серия достойна хокку. Я не пишу хокку. Но всё же.'],
              ['deadpan', 'Another. My record is fifty-seven. Catch up.', 'Ещё один. Мой рекорд — пятьдесят семь. Догоняйте.']],
    firstBlood: [['gloat', 'First strike. Battle fifty-eight has properly begun.', 'Первый удар. Битва пятьдесят восьмая началась как надо.'],
              ['heroic', 'First, like Ii Naomasa in the fog!', 'Первыми, как Ии Наомаса в тумане!'],
              ['deadpan', 'One down. Lord Ieyasu nods. Slowly. He does everything slowly.', 'Один есть. Господин Иэясу кивнул. Медленно. Он всё делает медленно.'],
              ['gloat', 'The East strikes first. As the chronicle demands.', 'Восток бьёт первым. Как требует летопись.']] };
  ARMY_RETORT.tokugawa = {
    capture: [['deadpan', 'A scratch. I wouldn\'t know. I\'ve never had one.', 'Ранение. Не знаю, что это: у меня их не бывало.'],
              ['deadpan', 'Lord Ieyasu says: wait. So we wait. Then we take two.', 'Господин Иэясу говорит: ждать. Ждём. Потом берём двух.'],
              ['rage', 'That was one of mine! I\'ll remember your face.', 'Это был мой! Я запомню твоё лицо.'],
              ['deadpan', 'Ashigaru are like rice. A new crop every year.', 'Асигару как рис. Каждый год новый урожай.']],
    officerLost: [['gloat', 'Officers fall. I don\'t. Note the difference.', 'Офицеры падают. Я — нет. Почувствуйте разницу.'],
              ['gloat', 'Battle fifty-eight. Still no scratches. Unlike yours.', 'Пятьдесят восьмая битва. Ни одной раны. Не то что у вас.'],
              ['deadpan', 'Send another. Tonbokiri is still hungry.', 'Присылайте ещё. Тонбокири не наелся.'],
              ['gloat', 'Even the dragonfly on my spear lasted longer.', 'Даже стрекоза на моём копье продержалась дольше.']],
    superUsed: [['deadpan', 'Flashy. Was a spear not available?', 'Эффектно. Копья не нашлось?'],
              ['deadpan', 'Fifty-seven battles. I\'ve seen fireworks before.', 'Пятьдесят семь битв. Фейерверки я видал.'],
              ['rage', 'Tricks! Even Hanzō fights more honestly. Barely.', 'Фокусы! Даже Хандзо дерётся честнее. Едва.'],
              ['deadpan', 'Hm. Not bad. Kobayakawa would change sides for that.', 'Хм. Недурно. Кобаякава за такое перебежал бы.']],
    enemySuper: [['gloat', 'That was {super}. Tell your grandchildren. Quietly.', 'Это был «{super}». Расскажете внукам. Шёпотом.'],
              ['gloat', 'Honour is winning. Ask Lord Ieyasu.', 'Честь — это побеждать. Спросите господина Иэясу.'],
              ['deadpan', 'Breakfast is over. This is lunch.', 'Завтрак кончился. Это обед.'],
              ['heroic', 'The Eastern Army does nothing by halves.', 'Восточная армия ничего не делает вполсилы.']],
    kingExposed: [['gloat', 'Your king is out for a stroll. Tonbokiri loves a stroll.', 'Ваш король гуляет. Тонбокири обожает прогулки.'],
              ['deadpan', 'Lord Ieyasu would never stand there. He\'d wait. Elsewhere.', 'Господин Иэясу там бы не стоял. Он ждал бы. В другом месте.'],
              ['gloat', 'Naomasa, red armour on. Go and say hello.', 'Наомаса, красные доспехи. Сходи поздоровайся.'],
              ['gloat', 'Even Komatsuhime keeps her gate shut. Your king doesn\'t.', 'Даже Комацу-химэ держит ворота на замке. А ваш король — нет.']],
    kingCornered: [['gloat', 'Cornered. Like a cuckoo that wouldn\'t sing.', 'Загнан. Как кукушка, что не хотела петь.'],
              ['gloat', 'Fifty-seven battles, and this is the easiest corner yet.', 'Пятьдесят семь битв, и это самый лёгкий угол.'],
              ['deadpan', 'Lord Ieyasu says: wait. We waited. Enough.', 'Господин Иэясу говорит: жди. Мы ждали. Хватит.'],
              ['gloat', 'Your king has the corner. We have everything else.', 'У вашего короля — угол. У нас — всё остальное.']],
    enemyKingCornered: [['deadpan', 'Lord Ieyasu is not cornered. He is waiting. In a corner.', 'Господин Иэясу не загнан. Он ждёт. В углу.'],
              ['heroic', 'Fushimi held for days. We\'ll hold longer.', 'Фусими держался много дней. Мы продержимся дольше.'],
              ['rage', 'Hands off the shogun! He\'s very patient. I am not!', 'Руки прочь от сёгуна! Он терпеливый, а я — нет!'],
              ['deadpan', 'A hostage at six, cornered at sixty. He\'s used to it.', 'В шесть — заложник, в шестьдесят — в углу. Ему не привыкать.']],
    bigSwing: [['rage', 'Fine. That stung. My pride, not me. I\'m never hit.', 'Ладно. Это задело. Гордость, не меня. Меня не задевают.'],
              ['deadpan', 'A big loss. Lord Ieyasu has lost bigger, and still won.', 'Большая потеря. Господин Иэясу терял больше — и побеждал.'],
              ['rage', 'Enjoy it. I\'m writing your name on my spear.', 'Радуйтесь. Пишу ваше имя на своём копье.'],
              ['deadpan', 'Mikatagahara was worse. And we still became shogun.', 'При Микатагахаре было хуже. А сёгунами стали мы.']],
    enemyBlunder: [['deadpan', 'Bait. Lord Ieyasu taught me patience. And bait.', 'Приманка. Господин Иэясу научил меня терпению. И приманкам.'],
              ['rage', 'Who moved there? Hanzō, was that you, invisibly?', 'Кто туда сходил? Хандзо, это ты, незаметно?'],
              ['deadpan', 'It\'s the fog. Sekigahara fog. It gets everywhere.', 'Это туман. Туман Сэкигахары. Везде пролезает.'],
              ['heroic', 'Bold, not foolish. Ii Naomasa charges first too.', 'Смело, а не глупо. Ии Наомаса тоже бросается первым.']],
    luckySurvival: [['rage', 'Three in four! Even a dragonfly couldn\'t dodge that!', 'Три из четырёх! От такого и стрекоза бы не увернулась!'],
              ['deadpan', 'He lives. For now. Patience, Ieyasu style.', 'Жив. Пока. Терпение, по заветам Иэясу.'],
              ['rage', 'That was a sure thing! Tonbokiri is embarrassed.', 'Это было наверняка! Тонбокири стыдно.'],
              ['despair', 'Missed. Write it smaller than small.', 'Промах. Пишите мельче мелкого.']],
    hotStreak: [['rage', 'Enough! Even Lord Ieyasu\'s patience has edges.', 'Хватит! Даже у терпения Иэясу есть края.'],
              ['deadpan', 'Luck. Mine lasted fifty-seven battles. Yours won\'t.', 'Везение. Моё длилось пятьдесят семь битв. Ваше — нет.'],
              ['rage', 'Hanzō, find out what\'s inside their dice!', 'Хандзо, выясни, что у них внутри костей!'],
              ['despair', 'Three in a row. I\'ll need a very long chronicle.', 'Три подряд. Понадобится очень длинная летопись.']],
    firstBlood: [['deadpan', 'First? Ieyasu often lost first. Then won.', 'Первые? Иэясу часто проигрывал первым. Потом побеждал.'],
              ['rage', 'Enjoy your little head start.', 'Радуйтесь своей маленькой форе.'],
              ['deadpan', 'We let you go first. Manners. Eastern manners.', 'Мы пропустили вас вперёд. Вежливость. Восточная.'],
              ['heroic', 'The fog hides us. Then it doesn\'t. Then you\'re sorry.', 'Туман нас скрывает. Потом нет. Потом вы жалеете.']] };

  POOLS.maurya = {        // Chanakya: the Arthashastra, spies, the treasury, the Nandas, his untied hair, Ashoka's stone edicts
    capture: [['deadpan', 'Enemy piece acquired. Filed under «assets».', 'Вражеская фигура приобретена. Учтена как актив.'],
              ['gloat', 'As per the Arthashastra, chapter «Taking Things».', 'Согласно Артхашастре, глава «Брать чужое».'],
              ['gloat', 'The treasury grows, the enemy shrinks. The books balance.', 'Казна растёт, враг тает. Баланс сходится.'],
              ['heroic', 'For the empire! And for my ledgers.', 'За империю! И за мои счётные книги.']],
    officerLost: [['despair', 'An officer lost. Do you know how hard loyal ones are to find?', 'Офицер потерян. Знаете, как трудно найти верного?'],
              ['deadpan', 'Officer lost. I\'ll deduct it from the enemy\'s future.', 'Офицер потерян. Вычту из будущего врага.'],
              ['rage', 'That was a trained officer! Trained by ME!', 'Это был обученный офицер! Мной обученный!'],
              ['deadpan', 'An officer down. The plan has a footnote for that.', 'Офицер выбыл. В плане есть сноска на этот случай.']],
    superUsed: [['gloat', '{super}. Planned, costed, delivered.', '«{super}». Спланировано, оплачено, доставлено.'],
              ['heroic', '{super}! That is what a proper budget buys.', '«{super}»! Вот что даёт правильный бюджет.'],
              ['deadpan', 'Expensive, but cheaper than losing. I did the sums.', 'Дорого, но дешевле поражения. Я посчитал.'],
              ['gloat', 'The Arthashastra calls that «persuasion».', 'В Артхашастре это называется «убеждение».']],
    enemySuper: [['deadpan', '{super}? Their treasurer must be weeping.', '«{super}»? Их казначей, наверное, рыдает.'],
              ['rage', 'That was not in my plan. I will add it. Angrily.', 'Этого не было в плане. Допишу. Злобно.'],
              ['deadpan', 'Lovely. Now they\'re broke. Also we\'re hurt. A mixed day.', 'Мило. Теперь они нищие. А мы побиты. Так себе день.'],
              ['despair', 'My spies said nothing. Their bonuses are cancelled.', 'Шпионы молчали. Премии отменяю.']],
    kingExposed: [['panic', 'Ashoka is in the open! I raised his grandfather for this?', 'Ашока на виду! Я ради этого его деда растил?'],
              ['deadpan', 'The king is exposed. Somewhere a spy is taking notes.', 'Царь открыт. Где-то шпион делает пометки.'],
              ['rage', 'Guards! I pay you to stand here, not over there!', 'Охрана! Я плачу, чтобы вы стояли тут, а не там!'],
              ['deadpan', 'His Majesty prefers non-violence. The enemy doesn\'t.', 'Его величество за ненасилие. Враг — нет.']],
    kingCornered: [['panic', 'The emperor is cornered! This was in no draft of the plan!', 'Царя загнали в угол! Этого не было ни в одном черновике!'],
              ['despair', 'Cornered. Ashoka will want to carve an edict about it.', 'В углу. Ашока захочет высечь об этом указ.'],
              ['heroic', 'I untied my hair for the Nandas. I\'ll untie it again!', 'Ради Нандов я распустил волосы. Распущу снова!'],
              ['deadpan', 'Cornered king. Plan B is also cornered. Plan C, then.', 'Царь в углу. План Б тоже в углу. Значит, план В.']],
    enemyKingCornered: [['gloat', 'Their king is cornered. Exactly where I filed him.', 'Их король в углу. Ровно там, куда я его подшил.'],
              ['heroic', 'Close the net! As we did to the Nandas!', 'Затягивайте сеть! Как с Нандами!'],
              ['deadpan', 'Enemy king, corner. The paperwork is almost done.', 'Вражеский король, угол. Бумаги почти готовы.'],
              ['gloat', 'Time to tie my hair back. We\'re nearly finished.', 'Пора завязать волосы. Почти закончили.']],
    bigSwing: [['gloat', 'A major acquisition. I\'ll need a thicker ledger.', 'Крупное приобретение. Понадобится книга потолще.'],
              ['heroic', 'A mighty blow! Even Chandragupta would nod.', 'Великий удар! Даже Чандрагупта кивнул бы.'],
              ['gloat', 'That is what we call a hostile takeover.', 'Это у нас называется «враждебное поглощение».'],
              ['deadpan', 'A large gain. I allow myself half a smile. Budget.', 'Большая прибыль. Позволю себе полуулыбку. Бюджет.']],
    enemyBlunder: [['gloat', 'They moved there? My spies didn\'t even have to try.', 'Они туда пошли? Шпионам даже стараться не пришлось.'],
              ['gloat', 'Free resources. The Arthashastra says: accept.', 'Бесплатные ресурсы. Артхашастра велит: брать.'],
              ['deadpan', 'That move goes in my book. Under «Don\'t».', 'Этот ход — в мою книгу. В раздел «Не делать».'],
              ['gloat', 'Are they sure? I\'d like that in writing.', 'Они уверены? Мне бы это письменно.']],
    luckySurvival: [['heroic', 'He survived! My spies bribed fate. Probably.', 'Выжил! Мои шпионы подкупили судьбу. Видимо.'],
              ['gloat', 'Missed! The odds were wrong. I could have told them.', 'Мимо! Шансы ошиблись. Я мог бы им сказать.'],
              ['deadpan', 'Survived against the odds. I\'ll invoice the gods.', 'Выжил вопреки шансам. Выставлю богам счёт.'],
              ['heroic', 'Mauryan soldiers don\'t fall. Not on a budget day.', 'Воины Маурьев не падают. Особенно в день сметы.']],
    hotStreak: [['gloat', 'Three in a row. Exactly as forecast. Roughly.', 'Три подряд. Точно по прогнозу. Примерно.'],
              ['heroic', 'Like Chandragupta\'s elephants! Nothing stops us!', 'Как слоны Чандрагупты! Нас не остановить!'],
              ['gloat', 'Another! My ledger is purring.', 'Ещё один! Моя счётная книга мурлычет.'],
              ['deadpan', 'Efficient. Very. The budget allows me one tear.', 'Эффективно. Очень. Смета позволяет одну слезу.']],
    firstBlood: [['deadpan', 'First strike. I\'ve already sent the tax collector.', 'Первый удар. Сборщика налогов я уже выслал.'],
              ['gloat', 'The first strike goes to the plan. And the plan is mine.', 'Первый удар — за планом. А план — мой.'],
              ['heroic', 'Forward, like Chandragupta against the Nandas!', 'Вперёд, как Чандрагупта на Нандов!'],
              ['gloat', 'One. The Nandas also thought one was nothing.', 'Один. Нанды тоже думали, что один — это ничего.']] };
  ARMY_RETORT.maurya = {
    capture: [['deadpan', 'A loss. Budgeted in advance. Line forty-two.', 'Потеря. Заложена в смету. Строка сорок два.'],
              ['deadpan', 'My spies saw that coming. They just didn\'t tell me.', 'Мои шпионы это предвидели. Просто не сказали.'],
              ['rage', 'He was on the payroll! I want a refund.', 'Он был у меня на жалованье! Верните деньги.'],
              ['deadpan', 'Expendable. In chapter ten, everyone is.', 'Расходный материал. В десятой главе все такие.']],
    officerLost: [['gloat', 'An officer! The Nandas lost them faster. Not by much.', 'Офицер! Нанды теряли их быстрее. Но ненамного.'],
              ['gloat', 'Your officer\'s replacement is already one of my spies.', 'Замена вашего офицера — уже мой шпион.'],
              ['deadpan', 'One officer fewer. Your plans just got simpler.', 'Минус офицер. Ваши планы стали проще.'],
              ['gloat', 'I\'d send condolences, but stationery costs money.', 'Послал бы соболезнования, но бумага стоит денег.']],
    superUsed: [['deadpan', 'Impressive. Wasteful, but impressive.', 'Впечатляет. Расточительно, но впечатляет.'],
              ['deadpan', 'My spies reported that. Late. Their pay will be late too.', 'Шпионы доложили. С опозданием. Жалованье тоже задержу.'],
              ['rage', 'Showmanship! Real victories are quiet, and on paper.', 'Показуха! Настоящие победы тихие и на бумаге.'],
              ['deadpan', 'Noted. Countermeasure drafted. Chapter twelve.', 'Учтено. Контрмера составлена. Глава двенадцатая.']],
    enemySuper: [['gloat', 'It was in the plan. Everything is in the plan.', 'Это было в плане. Всё есть в плане.'],
              ['gloat', 'Broke? I paid in advance. With your future.', 'Нищие? Я заплатил заранее. Вашим будущим.'],
              ['deadpan', 'Money well spent. I checked twice.', 'Деньги потрачены с умом. Я проверил дважды.'],
              ['gloat', 'Write that down. I already did. In stone.', 'Запишите. Я уже записал. В камне.']],
    kingExposed: [['gloat', 'An exposed king. Chapter seven: what to do next.', 'Открытый король. Глава седьмая: что делать дальше.'],
              ['gloat', 'Your king is out of position. And soon out of office.', 'Ваш король не на месте. И скоро не у дел.'],
              ['deadpan', 'My spies have already measured his square.', 'Мои шпионы уже обмерили его клетку.'],
              ['gloat', 'I overthrew the Nandas with less. Much less.', 'Я свергал Нандов с меньшим. Гораздо меньшим.']],
    kingCornered: [['gloat', 'Checkmate is just a very small treaty.', 'Мат — это просто очень маленький договор.'],
              ['gloat', 'Cornered. I wrote this scene a week ago.', 'В углу. Эту сцену я написал неделю назад.'],
              ['deadpan', 'Your king may sign the surrender there. Plenty of room.', 'Ваш король может подписать сдачу там. Места хватит.'],
              ['gloat', 'Even Seleucus negotiated faster. And he got elephants.', 'Даже Селевк договорился быстрее. И получил слонов.']],
    enemyKingCornered: [['deadpan', 'A strategic corner. Very defensible. On paper.', 'Стратегический угол. Очень надёжный. На бумаге.'],
              ['rage', 'Hands off the emperor! He is Beloved of the Gods!', 'Руки прочь от царя! Он — Возлюбленный богами!'],
              ['deadpan', 'The emperor is meditating. In a corner. With purpose.', 'Царь медитирует. В углу. Целенаправленно.'],
              ['heroic', 'My plan has a page about corners. A short page.', 'В моём плане есть страница про углы. Короткая.']],
    bigSwing: [['rage', 'Enjoy it. I\'m adding interest to your account.', 'Радуйтесь. Начисляю вам проценты.'],
              ['deadpan', 'A loss. I\'ll reclassify it as an investment.', 'Потеря. Переоформлю как инвестицию.'],
              ['deadpan', 'Painful. Not fatal. Chapter nine, paragraph four.', 'Больно. Не смертельно. Глава девятая, пункт четыре.'],
              ['despair', 'That was the expensive one. Of course it was.', 'Это был самый дорогой. Ну конечно.']],
    enemyBlunder: [['deadpan', 'Bait. Costed, approved and entirely intentional.', 'Приманка. Оценена, одобрена и вполне намеренна.'],
              ['deadpan', 'A feint. Even my feints have feints.', 'Ложный манёвр. Даже у моих уловок есть уловки.'],
              ['rage', 'Who moved that piece without a signed order?', 'Кто сдвинул фигуру без подписанного приказа?'],
              ['deadpan', 'Chapter eleven: appear weak. It\'s going splendidly.', 'Глава одиннадцатая: кажись слабым. У нас отлично выходит.']],
    luckySurvival: [['rage', 'Three in four! I\'m auditing those dice.', 'Три из четырёх! Устрою костям ревизию.'],
              ['deadpan', 'He survived. I\'ll reschedule his fall.', 'Выжил. Перенесу его падение на потом.'],
              ['despair', 'A sure thing, gone. Like the Nanda treasury.', 'Верное дело — пропало. Как казна Нандов.'],
              ['deadpan', 'Fortune is unreliable. That is why I write plans.', 'Удача ненадёжна. Поэтому я пишу планы.']],
    hotStreak: [['rage', 'Enough! I\'m sending spies into their dice bag!', 'Хватит! Засылаю шпионов к ним в мешочек с костями!'],
              ['deadpan', 'Lucky streaks always return to the average. Look it up.', 'Везение всегда возвращается к среднему. Проверьте.'],
              ['despair', 'Three in a row. That\'s not a streak, it\'s a tax.', 'Три подряд. Это не серия, это налог.'],
              ['deadpan', 'Noted. Their luck will be confiscated.', 'Учтено. Их удача будет конфискована.']],
    firstBlood: [['deadpan', 'We let you score first. It makes you careless.', 'Мы дали вам открыть счёт. Это расслабляет.'],
              ['deadpan', 'A first loss. Already in the budget, line one.', 'Первая потеря. Уже в смете, первая строка.'],
              ['rage', 'Enjoy it. Your account is already overdrawn.', 'Радуйтесь. Ваш счёт уже в минусе.'],
              ['deadpan', 'Striking first is easy. I plan for the last strike.', 'Ударить первым легко. Я планирую последний удар.']] };

  POOLS.china = {         // Zhuge Liang: the fan, the stars, borrowed arrows, the empty fort, the east wind, Meng Huo ×7
    capture: [['deadpan', 'Captured. Release him? Meng Huo took seven tries. No.', 'Пленён. Отпустить? С Мэн Хо вышло семь раз. Нет.'],
              ['gloat', 'Another arrow returned to sender.', 'Ещё одна стрела вернулась к отправителю.'],
              ['deadpan', 'One fewer. The fan moved slightly. That was applause.', 'Минус один. Веер шевельнулся. Это аплодисменты.'],
              ['heroic', 'For the Han! And for the novel they\'ll write about us!', 'За Хань! И за роман, который о нас напишут!']],
    officerLost: [['despair', 'An officer fallen. Liu Bei will weep. He\'s good at it.', 'Офицер пал. Лю Бэй заплачет. Он это умеет.'],
              ['deadpan', 'Officer lost. Wei Yan suggested a shortcut. This was it.', 'Офицер потерян. Вэй Янь предлагал короткий путь. Вот он.'],
              ['rage', 'My officer! I shall write a very stern memorial about this.', 'Мой офицер! Напишу об этом очень суровый доклад.'],
              ['despair', 'Even the stars look away.', 'Даже звёзды отвернулись.']],
    superUsed: [['heroic', '{super}! Someone write a novel. The 14th century will do.', '«{super}»! Напишите роман. Четырнадцатый век подойдёт.'],
              ['gloat', 'That was {super}. The east wind sends its regards.', 'Это был «{super}». Восточный ветер передаёт привет.'],
              ['deadpan', 'Expensive, elegant, eternal. Like my fan.', 'Дорого, изящно, вечно. Как мой веер.'],
              ['heroic', 'Like the fire at Red Cliffs! Smaller. Still warm.', 'Как огонь у Красной скалы! Поменьше. Но тёплый.']],
    enemySuper: [['deadpan', '{super}? The east wind is unimpressed.', '«{super}»? Восточный ветер не впечатлён.'],
              ['rage', 'They borrowed that from someone. I\'ll find out whom.', 'Они это у кого-то позаимствовали. Узнаю у кого.'],
              ['deadpan', 'Loud. Bright. Clumsy. Like Zhang Fei at a banquet.', 'Громко, ярко, неуклюже. Как Чжан Фэй на пиру.'],
              ['despair', 'Even my fan flinched. The fan never flinches.', 'Даже мой веер дрогнул. Веер никогда не дрожит.']],
    kingExposed: [['panic', 'My lord is exposed! He came to my hut three times; I owe him a wall!', 'Господин открыт! Он трижды приходил ко мне — я должен ему стену!'],
              ['deadpan', 'His Majesty is exposed. He\'ll cry. It usually works.', 'Государь открыт. Он заплачет. Обычно помогает.'],
              ['rage', 'Zhang Fei! Stand on a bridge! Any bridge! Near him!', 'Чжан Фэй! Встань на мост! Любой мост! Рядом с ним!'],
              ['deadpan', 'The emperor stands in the open. Like an empty fort. A bluff, I hope.', 'Император на виду. Как пустая крепость. Надеюсь, блеф.']],
    kingCornered: [['panic', 'Liu Bei is cornered! Where is Zhao Yun when you need him?', 'Лю Бэя загнали! Где Чжао Юнь, когда он нужен?'],
              ['despair', 'Cornered. The stars warned me. I didn\'t listen.', 'В углу. Звёзды предупреждали. Я не послушал.'],
              ['heroic', 'A corner, then! I held a fort with a zither. We\'ll manage.', 'Значит, угол! Я держал крепость с цитрой. Справимся.'],
              ['deadpan', 'Our emperor is cornered. He\'s weeping. Strategically.', 'Императора загнали. Он плачет. Стратегически.']],
    enemyKingCornered: [['gloat', 'Their king is cornered. The fan is doing a little dance.', 'Их король в углу. Веер слегка пританцовывает.'],
              ['heroic', 'Close the ring! The east wind blows our way!', 'Сжимайте кольцо! Восточный ветер дует в нашу сторону!'],
              ['deadpan', 'Cornered. Exactly as the stars and I agreed.', 'Загнан. Ровно как мы со звёздами договорились.'],
              ['gloat', 'Meng Huo was caught seven times. One will do for him.', 'Мэн Хо пленили семь раз. Этому хватит одного.']],
    bigSwing: [['gloat', 'A prize worth a hundred thousand arrows.', 'Добыча стоит ста тысяч стрел.'],
              ['heroic', 'Everything turns, like the fire at Red Cliffs!', 'Всё переменилось, как огонь у Красной скалы!'],
              ['gloat', 'We borrowed their strength. We won\'t be returning it.', 'Позаимствовали их силу. Возвращать не будем.'],
              ['deadpan', 'A large gain. The fan speeds up. Slightly.', 'Крупная прибыль. Веер ускорился. Слегка.']],
    enemyBlunder: [['gloat', 'They walked into it. I didn\'t even need fog.', 'Сами пришли. Мне даже туман не понадобился.'],
              ['gloat', 'A gift! Like arrows sent to straw boats.', 'Подарок! Как стрелы в соломенные лодки.'],
              ['deadpan', 'An empty square would be safer. Even an empty fort.', 'Пустая клетка была бы безопаснее. Даже пустая крепость.'],
              ['gloat', 'The fan predicted that. The fan is very wise.', 'Веер это предсказал. Веер очень мудр.']],
    luckySurvival: [['heroic', 'He lives! Like Zhao Yun at Changban, untouched!', 'Жив! Как Чжао Юнь при Чанбане — ни единой раны!'],
              ['gloat', 'Missed! The east wind blew your blade aside.', 'Мимо! Восточный ветер отвёл ваш клинок.'],
              ['deadpan', 'He survived. The stars owed me a favour.', 'Выжил. Звёзды были мне должны.'],
              ['heroic', 'Three chances in four. We had the fourth. And the fan.', 'Три шанса из четырёх. У нас был четвёртый. И веер.']],
    hotStreak: [['gloat', 'Three in a row! The arrows keep coming back to us.', 'Три подряд! Стрелы так и возвращаются к нам.'],
              ['heroic', 'Like the Five Tiger Generals! Unstoppable!', 'Как пять генералов-тигров! Не остановить!'],
              ['deadpan', 'Another. The fan is getting tired. The good kind of tired.', 'Ещё один. Веер устаёт. Приятно устаёт.'],
              ['gloat', 'A streak! Write it down before the novel exaggerates it.', 'Серия! Запишите, пока роман не приукрасил.']],
    firstBlood: [['deadpan', 'First strike, as the stars wrote. In neat handwriting.', 'Первый удар, как писали звёзды. Аккуратным почерком.'],
              ['heroic', 'The first arrow flies! Ninety-nine thousand to go.', 'Первая стрела летит! Осталось девяносто девять тысяч.'],
              ['gloat', 'One. Liu Bei visited three times; we strike at once.', 'Один. Лю Бэй приходил трижды, а мы бьём сразу.'],
              ['gloat', 'First strike to Shu. The fan permits a smile.', 'Первый удар за Шу. Веер разрешает улыбку.']] };
  ARMY_RETORT.china = {
    capture: [['deadpan', 'Take him. We have a hundred thousand more. Borrowed.', 'Берите. У нас ещё сто тысяч. Взаймы.'],
              ['deadpan', 'I foresaw that. I chose not to mention it.', 'Я это предвидел. Решил не упоминать.'],
              ['rage', 'That was one of ours! Zhang Fei will shout at you.', 'Это был наш! Чжан Фэй на вас накричит.'],
              ['deadpan', 'A trifle. The fan remains calm.', 'Пустяк. Веер спокоен.']],
    officerLost: [['gloat', 'An officer. Caught like straw boats catch arrows.', 'Офицер. Пойман, как соломенные лодки ловят стрелы.'],
              ['gloat', 'Your officer has gone to borrow arrows. From us.', 'Ваш офицер ушёл одалживать стрелы. У нас.'],
              ['deadpan', 'One commander fewer. Your strategy just got shorter.', 'Минус полководец. Ваша стратегия стала короче.'],
              ['gloat', 'Even Cao Cao kept his officers longer. Not much longer.', 'Даже Цао Цао берёг офицеров дольше. Ненамного.']],
    superUsed: [['deadpan', 'Pretty. I once did that with straw boats and fog.', 'Красиво. Я такое делал соломенными лодками и туманом.'],
              ['deadpan', 'Brute force. The least elegant of the stratagems.', 'Грубая сила. Самая неизящная из стратагем.'],
              ['rage', 'Hm. Now I am slightly cross. The fan has stopped.', 'Хм. Теперь я слегка сердит. Веер остановился.'],
              ['deadpan', 'Noted. I\'ll answer with something cleverer. Later.', 'Учтено. Отвечу чем-то поумнее. Позже.']],
    enemySuper: [['gloat', 'Unimpressed? The east wind works for us.', 'Не впечатлены? Восточный ветер у нас на службе.'],
              ['gloat', 'Clumsy? It worked. Elegance is optional when it works.', 'Неуклюже? Сработало. Изящество не обязательно.'],
              ['deadpan', 'That was {super}. Chapter sixty-two, if you\'re reading.', 'Это был «{super}». Глава шестьдесят вторая, если читаете.'],
              ['gloat', 'Borrowed? Everything is borrowed. Ask Cao Cao\'s arrows.', 'Позаимствовано? Всё взаймы. Спросите стрелы Цао Цао.']],
    kingExposed: [['gloat', 'Your king is as open as my fort gate. Mine was a trick.', 'Ваш король открыт, как мои ворота. Но у меня был трюк.'],
              ['gloat', 'An exposed king. Even the stars are pointing at him.', 'Король на виду. Даже звёзды на него указывают.'],
              ['deadpan', 'I read your king\'s position. It says: «come in».', 'Я прочёл позицию вашего короля. Там написано: «входите».'],
              ['gloat', 'Ma Chao, at the gallop. Go and say hello.', 'Ма Чао, галопом. Поздоровайся.']],
    kingCornered: [['gloat', 'Cornered. Like Cao Cao at Huarong. He escaped. You won\'t.', 'В углу. Как Цао Цао у Хуажуна. Он ушёл. Вы — нет.'],
              ['gloat', 'Captured once. Shall I release him? Seven times, perhaps?', 'Пленим раз. Отпустить? Раз семь, может?'],
              ['deadpan', 'The stars said «corner». The stars are rarely wrong.', 'Звёзды сказали: угол. Звёзды редко ошибаются.'],
              ['gloat', 'A corner. The fan approves. Gently.', 'Угол. Веер одобряет. Мягко.']],
    enemyKingCornered: [['deadpan', 'Lord Liu Bei is not cornered. He is composing a lament.', 'Господин Лю Бэй не загнан. Он сочиняет плач.'],
              ['heroic', 'A corner is an empty fort. Come in, if you dare.', 'Угол — это пустая крепость. Входите, если смеете.'],
              ['rage', 'Hands off the Han! There are rules! Probably!', 'Руки прочь от Хань! Есть же правила! Наверное!'],
              ['deadpan', 'A corner. I\'ve escaped worse with a fan and a smile.', 'Угол. Я выбирался из худшего с веером и улыбкой.']],
    bigSwing: [['rage', 'That stung. The fan has been put down. Be afraid.', 'Это задело. Веер отложен. Бойтесь.'],
              ['deadpan', 'A setback. I had six northern campaigns. I know setbacks.', 'Неудача. У меня было шесть северных походов. Я привык.'],
              ['deadpan', 'Painful. Like Jieting. Someone will answer for it.', 'Больно. Как при Цзетине. Кто-то за это ответит.'],
              ['despair', 'Even the zither sounds sad now.', 'Даже цитра теперь звучит грустно.']],
    enemyBlunder: [['deadpan', 'An empty fort. It looks weak. That\'s the point.', 'Пустая крепость. Выглядит слабо. В этом и смысл.'],
              ['deadpan', 'Bait. Thirty-six stratagems, and this is number seven.', 'Приманка. Тридцать шесть стратагем, это седьмая.'],
              ['rage', 'Ma Su! Did you move that? Not again!', 'Ма Су! Это ты сходил? Только не снова!'],
              ['deadpan', 'Wei Yan called it a shortcut. I call it a mistake.', 'Вэй Янь называл это коротким путём. Я — ошибкой.']],
    luckySurvival: [['rage', 'Three in four! Now the stars are lying to me?', 'Три из четырёх! Теперь и звёзды мне врут?'],
              ['deadpan', 'He lives. Seven captures, seven releases. Patience.', 'Жив. Семь пленений, семь освобождений. Терпение.'],
              ['deadpan', 'Missed. I shall consult the stars. Sternly.', 'Мимо. Посовещаюсь со звёздами. Строго.'],
              ['despair', 'Even Huang Zhong would have hit that. At seventy.', 'Даже Хуан Чжун попал бы. В семьдесят лет.']],
    hotStreak: [['rage', 'Enough! Did they borrow the east wind from me?', 'Хватит! Они что, одолжили у меня восточный ветер?'],
              ['deadpan', 'Lucky streaks end. Ask anyone who fought me.', 'Везение кончается. Спросите любого, кто воевал со мной.'],
              ['despair', 'Three in a row. I need a longer song for the zither.', 'Три подряд. Нужна песня для цитры подлиннее.'],
              ['deadpan', 'Noted. A stratagem is being prepared. A mean one.', 'Учтено. Готовлю стратагему. Вредную.']],
    firstBlood: [['deadpan', 'You struck first. So did Cao Cao. Look how that went.', 'Вы ударили первыми. Цао Цао тоже. Сами знаете, чем кончилось.'],
              ['deadpan', 'A first loss. The stars had a footnote about it.', 'Первая потеря. У звёзд была сноска.'],
              ['heroic', 'Let them lead. The east wind comes later.', 'Пусть ведут. Восточный ветер приходит позже.'],
              ['rage', 'One piece. One! Zhang Fei is already shouting.', 'Одна фигура. Одна! Чжан Фэй уже кричит.']] };

  // ---------------------------------------------------------------- the director
  function newMemory() { return { stats: newStats(), last: -99, count: {}, at: {}, used: {}, said: 0, log: [] }; }
  function poolOf(army) { return POOLS[army] ? army : '_default'; }
  function general(army) {
    var L = opt('data-lines', 'lines'), g = L && L.general ? L.general(army) : null;
    var sh = SHORT[army] || SHORT._default;
    return { name: g ? g.name : { en: sh[0], ru: sh[1] }, title: g ? g.title : { en: '', ru: '' }, art: g ? g.art : null,
             src: g ? g.src : null, short: { en: sh[0], ru: sh[1] } };
  }
  function toLine(x) { return { mood: x[0], en: x[1], ru: x[2] }; }
  /** a pool's raw lines as [{mood, en, ru}]; kind ∈ line | retort | again | tradition */
  function lines(pool, scen, kind) {
    var src;
    if (kind === 'retort') src = pool && ARMY_RETORT[pool] ? ARMY_RETORT[pool][scen] : RETORT[scen];
    else if (kind === 'again' || kind === 'tradition') src = ESC[scen] ? ESC[scen][kind] : null;
    else src = pool && POOLS[pool] ? POOLS[pool][scen] : GENERIC[scen];
    return (src || []).map(toLine);
  }
  function fill(t, tag, foeArmy) {
    var sn = tag.superName || { en: 'a super', ru: 'суперприём' }, fs = SHORT[foeArmy] || SHORT._default, sp = tag.spell || { en: 'spell', ru: 'чары' };
    return { en: t.en.replace('{super}', sn.en).replace('{foe}', fs[0]).replace('{spell}', sp.en), ru: t.ru.replace('{super}', sn.ru).replace('{foe}', fs[1]).replace('{spell}', sp.ru) };
  }
  function choose(cands, mem, seed) {
    var free = cands.filter(function (c) { return !mem.used[c.en]; });
    return free.length ? free[seed % free.length] : null;
  }
  function pickLine(tag, army, foeArmy, mem, h, kind) {
    var pool = poolOf(army), sid = tag.id, cands = [];
    if (tag.m3) {                                  // V3: the general's own V3 rows only (no generic, no escalation, no retort)
      if (kind === 'retort') return null;
      var p3 = POOLS3[army] || POOLS3._default || {};
      return choose((p3[sid] || []).map(toLine), mem, h >>> 3);
    }
    if (kind === 'retort') {
      var own = ARMY_RETORT[pool] && ARMY_RETORT[pool][sid] ? lines(pool, sid, 'retort') : [];
      var gen = lines(null, sid, 'retort');
      cands = own.length && (h % 3 !== 0) ? own : gen;
      return choose(cands, mem, h >>> 3) || choose(own.concat(gen), mem, h >>> 5);
    }
    var n = (mem.count[sid + ':' + tag.side] || 0) + 1;
    if (n >= 2) {
      var lvl = n === 2 ? 'again' : 'tradition';
      var esc = ESC[sid] ? lines(null, sid, lvl) : (ESC_VAL[SCENARIOS[sid].val] || {})[lvl] || [];
      if (!ESC[sid]) esc = esc.map(toLine);
      var e = choose(esc, mem, h >>> 4);
      if (e && (n <= 3 || h % 2 === 0)) return e;
    }
    var mine = POOLS[pool] && POOLS[pool][sid] ? lines(pool, sid, 'line') : [];
    var all = lines(null, sid, 'line');
    cands = mine.length && (h % 5 < 3) ? mine : all;
    return choose(cands, mem, h >>> 3) || choose(mine.concat(all), mem, h >>> 6);
  }
  /** the director: → [] or [line, retort?]; see the header and docs/V5-generals.md §4 */
  function react(o) {
    o = o || {};
    var mem = o.memory || newMemory(), prev = o.prev, next = o.next, events = o.events || [];
    if (!prev || !next) return [];
    var ctx = { stats: mem.stats, timeLeftMs: o.timeLeftMs, mover: o.mover || prev.turn };
    var tags = analyse(prev, next, events, 'p1', ctx).concat(analyse(prev, next, events, 'p2', ctx));
    mem.stats = advance(mem.stats, events, ctx);
    if (next.over || !tags.length) return [];
    var armies = o.armies || { p1: next.players && next.players.p1 && next.players.p1.army, p2: next.players && next.players.p2 && next.players.p2.army };
    var seed = (next.cfg && next.cfg.seed) || 0, ply = next.ply || 0, gap = ply - mem.last;
    var ranked = tags.filter(function (t) {
      var S = SCENARIOS[t.id];
      if ((o.only && t.side !== o.only) || o.mute === t.side) return false;
      if (S.max && (mem.count[t.id + ':' + t.side] || 0) >= S.max) return false;
      if (ply - (mem.at[t.id + ':' + t.side] == null ? -99 : mem.at[t.id + ':' + t.side]) < SAME_GAP) return false;   // same scenario, same side
      if (S.brk) return gap >= 1;
      if (gap < (t.pr >= 40 ? 2 : 3)) return false;
      if (t.pr < 40 && hash(seed, ply, 'quiet', t.id) % 100 >= 55) return false;    // minor chatter: about every other time
      return true;
    }).map(function (t) {
      var j = (hash(seed, ply, t.id, t.side) % 7) - 3 + (o.side && t.side === o.side ? 2 : 0);
      return { t: t, score: t.pr + j };
    }).sort(function (a, b) { return b.score - a.score; });
    for (var r = 0; r < ranked.length; r++) {
      var tag = ranked[r].t, sp = tag.side, fo = other(sp), army = armies[sp], foeArmy = armies[fo];
      var h = hash(seed, ply, tag.id, sp, 'line');
      var ln = pickLine(tag, army, foeArmy, mem, h, 'line');
      if (!ln) continue;
      var key = tag.id + ':' + sp;
      mem.count[key] = (mem.count[key] || 0) + 1;
      mem.at[key] = ply;
      mem.used[ln.en] = 1; mem.last = ply; mem.said++;
      var res = [{ role: 'line', side: sp, army: army || null, mood: ln.mood, text: fill(ln, tag, foeArmy), scenario: tag.id, n: mem.count[key], delayMs: 0, ttlMs: TTL_MS }];
      var hr = hash(seed, ply, tag.id, fo, 'retort');
      if (hr % 100 < SCENARIOS[tag.id].ret && o.mute !== fo) {
        var rt = pickLine(tag, foeArmy, army, mem, hr, 'retort');
        if (rt) {
          mem.used[rt.en] = 1;
          res.push({ role: 'retort', side: fo, army: foeArmy || null, mood: rt.mood, text: fill(rt, tag, army), scenario: tag.id, delayMs: RETORT_MS, ttlMs: TTL_MS });
        }
      }
      if (mem.log.length < 400) mem.log.push(ply + ':' + key);
      return res;
    }
    return [];
  }

  return { generals: { SCENARIOS: SCENARIOS, SCEN_IDS: SCEN_IDS, POOLS: POOLS, GENERIC: GENERIC, RETORT: RETORT, ARMY_RETORT: ARMY_RETORT,
    ESC: ESC, ESC_VAL: ESC_VAL, SHORT: SHORT, LIMITS: LIMITS, MOODS: MOODS, TIME_LOW_MS: TIME_LOW_MS, RETORT_MS: RETORT_MS, TTL_MS: TTL_MS, SAME_GAP: SAME_GAP,
    analyse: analyse, advance: advance, react: react, register3: register3, POOLS3: POOLS3, newMemory: newMemory, newStats: newStats, feat: feat, lines: lines, general: general, hash: hash } };
});
