/* timing.js — V52:speed. THE timing table: every duration the game waits on (board hops, the AI's think floor and preview,
 * the battle screen's intro, dice, result beats, TAP, auto-STOP, quips) lives here, keyed by speed, so the pace is tuned
 * in one place. Owner (V52): «долго фигура ходит, долго всплывает меню боя, в меню боя долго всё крутится… оптимизируй,
 * чтобы всё работало так же круто, но в разы быстрее». The show is the same — shorter, overlapped, tap-to-skip everywhere.
 *
 *   BC.timing.NORMAL                Normal-speed table (ms)
 *   BC.timing.get(speed)            'normal' | 'fast' | 'turbo' | 'rm' → the table scaled for that speed (pure, cached)
 *   BC.timing.K                     speed → scale of the battle choreography (normal 1 · fast .5 · turbo .1)
 *
 * Battle timeline (ms from the throw, Normal): the attacker die lands at A; the defender die is thrown at dStart (WHILE the
 * attacker die still tumbles — the two throws overlap) and lands at D; totals are compared at cmp, the result sequence
 * starts at R, the TAP button shows at tap[group]. Auto-close (settings.battleAuto) then closes the screen by itself after
 * tapAuto[setting] ms. Every dice duration is consumed by d20.timing2, so the dice land exactly at A and D. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var NORMAL = {
    // ---- the board (ui-board.js): a hop is an arc + squash; it resolves on landing
    move: { hop: 300, hopStep: 25, hopMax: 380, knight: 340, land: 220, lift: 120, squash: 180, reducedFade: 160 },
    // ---- the AI turn (ui-app.js aiTurn, ui-hud.js aiPreview): the think floor (search runs inside it), the lift preview
    ai: { think: { rookie: 450, veteran: 420, warlord: 380 }, thinkSecond: 300, jitter: 80, previewMove: 420, previewAttack: 1100, winnerWait: 250 },
    // ---- battle screen intro (ui-fx.js intro), ms after mount: scrim in, fighters, plates, tray, hold zone, done
    intro: { in: 0, f: 16, p: 60, s: 80, h: 100, done: 170 },
    // ---- the dice (d20.js timing2): Normal presets
    dice: {
      att: { fly: 110, tumble: 740, teeter: 120, tip: 80, settle: 100, n: 8, bounces: [0.5, 0.2], squash: [0.18, 0.08, 0.04] },
      def: { fly: 100, tumble: 590, teeter: 150, tip: 60, settle: 100, n: 7, bounces: [0.45, 0.18], squash: [0.16, 0.07, 0.035] },
      minTumble: 120, rm: 400
    },
    // ---- battle timeline (ms from the throw)
    battle: { aiThrow: 600, A: 1050, roAtt: 1080, dStart: 1100, D: 2000, cmp: 2040, R: 2440, fade: 240, reroll: 500, rerollCut: 250, rerollExtra: -400,
      tap: { minor: 3700, wound: 4300, ko: 5450 } },
    rm: { aiThrow: 400, A: 400, roAtt: 450, dStart: 500, D: 900, cmp: 950, R: 1150, fade: 200, reroll: 300, rerollCut: 0, rerollExtra: 0,
      tap: { minor: 2150, wound: 2450, ko: 2950 } },
    // ---- result beats (ms, scaled by the speed k): impact, hit-stop, the hearts drain, the K.O. flyers
    result: { impact: 150, impactHeavy: 300, stopHeavy: 90, stopCrit: 150, drainLead: 120, perHeart: 140, drainMax: 600, koAfter: 120,
      koFade: 520, koStar: 200, koStarFly: 500, koEarn: 500, koPts: 300, koPtsFly: 1000, koHop: 500, koWin: 600, badge: 400, winQuip: 450, loseQuip: 1650 },
    // ---- TAP TO CONTINUE: the carry-over guard, auto-close per settings.battleAuto value (2 = quick · 4 = slow)
    tapArm: 300, tapAuto: { 2: 2000, 4: 4000 },
    // ---- the STOP dial's auto-STOP (no bonus): Auto flow (battleAuto on, nobody touched the screen) vs Tap flow / engaged
    stop: { idleAuto: 2500, idleAutoSup: 4000, idle: 3000, idleSup: 6000, first: 3000 },
    // ---- quips: one fixed lane at the foot of the arena; the first exchange stays on screen ≥ preMin ms
    quips: { preMin: 2800, readMin: 2800, postMs: 2800 },   // readMin: the first exchange's time on screen before an AUTO close (V52 round 2)
    // ---- after the battle screen: the K.O. move-in hop does not hold the next turn
    after: { winnerWait: 0 }
  };
  var K = { normal: 1, fast: 0.5, turbo: 0.1, rm: 1 };
  var CACHE = {};
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function scaleAll(o, k, keys) { keys.forEach(function (x) { if (typeof o[x] === 'number') o[x] = Math.round(o[x] * k); }); }
  /** the table for a speed (pure; Fast halves the battle choreography and the hops, keeps reading time and the auto-STOP) */
  function get(speed) {
    speed = K[speed] != null ? speed : 'normal';
    if (CACHE[speed]) return CACHE[speed];
    var t = clone(NORMAL), k = K[speed];
    t.speed = speed; t.k = k;
    if (k !== 1) {
      scaleAll(t.move, k, Object.keys(t.move));
      scaleAll(t.intro, Math.max(k, 0.5), Object.keys(t.intro));
      ['previewMove', 'previewAttack', 'winnerWait'].forEach(function (x) { t.ai[x] = Math.round(t.ai[x] * k); });
      scaleAll(t.result, k, Object.keys(t.result));
      t.tapAuto = { 2: Math.round(t.tapAuto[2] * Math.max(k, 0.6)), 4: Math.round(t.tapAuto[4] * Math.max(k, 0.6)) };
      t.after.winnerWait = Math.round(t.after.winnerWait * k);
    }
    CACHE[speed] = t;
    return t;
  }
  return { timing: { NORMAL: NORMAL, K: K, get: get } };
});
