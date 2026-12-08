/* ui-treasure-life.js — BC.trlife: the BASH BATTLE field's «liveliness» (OWNER-FIX-2 ADDENDUM 27 STAGE C).
 *
 * The owner: funny speech bubbles at moments; fights shown cool and minimal; figures breathe; they mirror to face where they go
 * or fight; flags flutter a little. Plus the always-on thin HP bar under every figure.
 *
 * What lives here (the screen, js/ui-treasure.js, calls it; nothing here touches the engine):
 *   - phase(id)            the desynced breathing / flag-flutter periods and phases of one figure (CSS variables, from the id)
 *   - faceInit / faceStep  the facing state with hysteresis: a new direction must hold FACE.holdMs and flips are FACE.gapMs
 *                          apart (a forced turn — toward a melee foe or a shot's target — skips the hold, never the flip time)
 *   - moveWant(dx, dy)     the facing a smoothed on-screen motion asks for (−1 left, +1 right, 0 = keep: too small / vertical)
 *   - funFor(e, ctx)       which comic line (data-lines TREASURE_FUN) a battle event earns, and who says it
 *   - funGate / funMark    the bubble rate limiter: one bubble every BUBBLE.gapMs at most on the whole field, the same moment
 *                          not again within BUBBLE.eventGapMs
 *   - hpFrac / groupFrac   the HP bar's fill (a cannon and its gunner share one bar)
 *   - spark / dust         two tiny one-shot FX (an HTML box, transform + opacity only) for the fights
 * Cheap on phones: everything is transform / opacity on HTML boxes (compositor), no SVG filters, no per-frame layout reads;
 * css/treasure-life.css stops every loop under prefers-reduced-motion (and html[data-motion="reduced"]).
 *
 * Pure helpers load in Node (tests/v8-treasure-life.test.js). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.BC = root.BC || {}; root.BC.trlife = api.trlife; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BREATH = { minMs: 2600, maxMs: 3600 };
  var FLAG = { minMs: 1700, maxMs: 2500 };
  /* facing: holdMs a new direction must persist, gapMs between two flips, flipMs the flip itself (CSS: scaleX through 0),
     minDx the smallest smoothed horizontal motion (px) that counts, ratio = |dx| must be ≥ ratio · |dy| (a march straight up the
     field never flips anybody), lockMs how long a fight / a shot keeps a figure facing its foe */
  var FACE = { holdMs: 180, gapMs: 380, flipMs: 120, minDx: 1.6, ratio: 0.5, lockMs: 1400 };
  /* bubbles: gapMs between two bubbles on the field, eventGapMs before the same moment speaks again, standoffMs of quiet (no
     melee, no hit) before somebody remarks on it (never in the first firstMs), dangerR (engine units) around a General that
     counts as «too close», dangerGapMs per General, checkMs how often the quiet / danger checks run */
  var BUBBLE = { gapMs: 5000, eventGapMs: 15000, standoffMs: 15000, firstMs: 20000, dangerR: 170, dangerGapMs: 22000, checkMs: 1000 };

  function hash(s) { s = String(s == null ? '' : s); var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x >>> 0; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /** phase(id) → { bd, bdl, fd, fdl } in ms: the breathing period and (negative) phase delay, the flag flutter period and phase */
  function phase(id) {
    var a = hash('br:' + id), b = hash('fl:' + id);
    var bd = BREATH.minMs + a % (BREATH.maxMs - BREATH.minMs + 1), fd = FLAG.minMs + b % (FLAG.maxMs - FLAG.minMs + 1);
    return { bd: bd, bdl: -((a >>> 9) % bd), fd: fd, fdl: -((b >>> 9) % fd) };
  }

  /** faceInit(base) → the facing state of one figure; base = how its art is drawn (+1 right: yours, −1: the mirrored enemy) */
  function faceInit(base) { return { dir: base < 0 ? -1 : 1, cand: 0, since: 0, last: -1e9 }; }
  /** faceStep(st, want, t, o) → the direction to show now. want: −1 / +1 / 0 (no wish: keep). o.force (a fight, a shot): turn
      at once — but never twice within FACE.flipMs. Otherwise a wish must hold FACE.holdMs and flips stay FACE.gapMs apart. */
  function faceStep(st, want, t, o) {
    o = o || {};
    var hold = o.holdMs != null ? o.holdMs : FACE.holdMs, gap = o.gapMs != null ? o.gapMs : FACE.gapMs;
    if (!want || want === st.dir) { st.cand = 0; return st.dir; }
    if (o.force) { if (t - st.last >= FACE.flipMs) { st.dir = want; st.last = t; st.cand = 0; } return st.dir; }
    if (st.cand !== want) { st.cand = want; st.since = t; return st.dir; }
    if (t - st.since >= hold && t - st.last >= gap) { st.dir = want; st.last = t; st.cand = 0; }
    return st.dir;
  }
  /** moveWant(dx, dy) → the facing a smoothed motion (px) asks for: 0 when it is small or mostly vertical */
  function moveWant(dx, dy) {
    var ax = Math.abs(dx || 0), ay = Math.abs(dy || 0);
    if (ax < FACE.minDx || ax < FACE.ratio * ay) return 0;
    return dx < 0 ? -1 : 1;
  }

  function pside(id) { var s = String(id == null ? '' : id).slice(0, 2); return s === 'p1' || s === 'p2' ? s : null; }
  function isUnitId(id) { return !!pside(id) && !/:K$/.test(String(id)); }
  /** funFor(e, ctx) → { event, id, pri, fun } or null: the comic line a battle event earns and who says it.
      ctx = { has(id) → is that figure on the field, front(side, lane) → the id of that side's front-most figure in the lane } */
  function funFor(e, ctx) {
    ctx = ctx || {};
    var has = ctx.has || function () { return true; };
    var q = function (ev, id) { return id != null && has(id) ? { event: ev, id: id, pri: 2, fun: true } : null; };
    if (!e) return null;
    switch (e.t) {
      case 'flankHorn': return ctx.front ? q('charge', ctx.front(e.side, e.lane)) : null;
      case 'wave': return e.ids && e.ids.length ? q('charge', e.ids[0]) : null;
      case 'damage': return e.by === 'cannon' && !e.killed && isUnitId(e.target) && !e.splash ? q('cannonHit', e.target) : null;
      case 'fight': {
        var res = e.result || e.winner, win = res === 'att' ? e.att : res === 'def' ? e.def : null;
        if (!isUnitId(win)) return null;
        if ((e.killedAtt || []).indexOf(win) >= 0 || (e.killedDef || []).indexOf(win) >= 0) return null;
        return q('duelWon', win);
      }
      case 'retreat': return isUnitId(e.id) ? q('flee', e.id) : null;
      case 'capture': return e.island !== 'big' && isUnitId(e.by) ? q('fortTaken', e.by) : null;
    }
    return null;
  }
  /** funGate(st, t, ev) → may a bubble for moment ev show at time t? (st = { last, ev: {} }; nothing is recorded) */
  function funGate(st, t, ev, o) {
    o = o || BUBBLE;
    if (!st) return true;
    if (st.last != null && t - st.last < o.gapMs) return false;
    if (ev && st.ev && st.ev[ev] != null && t - st.ev[ev] < o.eventGapMs) return false;
    return true;
  }
  /** funMark(st, t, ev): a bubble showed at time t (any bubble: the rule quips count too) */
  function funMark(st, t, ev) { if (!st) return; st.last = t; if (ev) (st.ev = st.ev || {})[ev] = t; }

  /** hpFrac(hp, max) → 0..1 in hundredths, or null when there is nothing to show */
  function hpFrac(hp, max) {
    hp = +hp; max = +max;
    if (!isFinite(hp) || !(max > 0)) return null;
    return Math.round(clamp(hp / max, 0, 1) * 100) / 100;
  }
  /** groupFrac([[hp, max], …]) → the shared bar of a group (a cannon and its gunner: their HP summed over their maxima) */
  function groupFrac(list) {
    var h = 0, m = 0;
    (list || []).forEach(function (p) { if (p && +p[1] > 0) { h += Math.max(0, +p[0] || 0); m += +p[1]; } });
    return m > 0 ? hpFrac(h, m) : null;
  }

  function fxBox(layer, cls, x, y, sz, ms) {
    if (!layer || typeof document === 'undefined') return null;
    var e = document.createElement('i');
    e.className = cls; e.setAttribute('aria-hidden', 'true');
    e.style.left = Math.round(x - sz / 2) + 'px'; e.style.top = Math.round(y - sz / 2) + 'px';
    e.style.width = Math.round(sz) + 'px'; e.style.height = Math.round(sz) + 'px';
    layer.appendChild(e);
    setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, ms);
    return e;
  }
  /** spark(layer, x, y, size): a small white four-ray impact star (≈ 260 ms) */
  function spark(layer, x, y, sz) { return fxBox(layer, 'trl-spark', x, y, sz || 18, 360); }
  /** dust(layer, x, y, size, dir): a low dust puff at the feet, drifting against the charge direction dir (≈ 520 ms) */
  function dust(layer, x, y, sz, dir) {
    var e = fxBox(layer, 'trl-dust', x, y, sz || 26, 620);
    if (e) e.style.setProperty('--dx', Math.round(-(dir || 0) * (sz || 26) * 0.35) + 'px');
    return e;
  }

  return { trlife: { BREATH: BREATH, FLAG: FLAG, FACE: FACE, BUBBLE: BUBBLE, phase: phase, faceInit: faceInit, faceStep: faceStep, moveWant: moveWant,
    funFor: funFor, funGate: funGate, funMark: funMark, hpFrac: hpFrac, groupFrac: groupFrac, spark: spark, dust: dust, hash: hash } };
});
