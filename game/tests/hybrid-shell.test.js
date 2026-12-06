'use strict';
/* Hybrid Auto («Автобитва») in the shell (js/ui-app.js): the GAME MODE setting, which matches get the autopilot, the per-ply
   countdown arming and committing exactly one ply, holds, the hand / autopilot counters, the queued spell, the orders, and the
   watchdog's 'auto' verdict (never in Classic). Every flag a test changes is put back. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const UA = require('../js/ui-app.js');
const A = UA.app, M = UA.match, E = BC.engine;

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms) { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > (ms || 4000)) return false; await wait(10); } return true; }
function withSettings(patch, fn) {
  const keep = {}; Object.keys(patch).forEach(k => { keep[k] = A.settings[k]; A.settings[k] = patch[k]; });
  const restore = () => Object.keys(keep).forEach(k => { A.settings[k] = keep[k]; });
  let r;
  try { r = fn(); } catch (e) { restore(); throw e; }
  if (r && typeof r.then === 'function') return r.finally(restore);
  restore(); return r;
}
function stop() {
  try { if (M.autoActive && M.autoActive()) M.meta.auto.on = false; } catch (e) { /* none */ }
  M.autoCancel(); M._aiToken++; M._playSeq = (M._playSeq || 0) + 1;
  M.state = null; M.prelude = null; M.busy = false; M._playing = false; M.lesson = null; M.script = null;
}
function quick(seed, opp) { M.start({ kind: 'quick', opponent: opp || 'rookie', army: 'tokugawa', rival: 'maurya', seed: seed || 11 }); }

test('hybrid shell 1: GAME MODE — Classic by default, two values, unknown values normalise; pace / battles settings', () => {
  assert.equal(A.SETTINGS0.play, 'classic'); assert.equal(A.SETTINGS0.autoPace, 'normal'); assert.equal(A.SETTINGS0.autoView, 'key');
  assert.deepEqual(A.PLAYS, ['classic', 'auto']);
  assert.equal(A.normPlay('auto'), 'auto'); assert.equal(A.normPlay('hybrid'), 'classic'); assert.equal(A.normPlay(undefined), 'classic');
  assert.deepEqual(A.AUTO_PACES, ['calm', 'normal', 'fast']); assert.equal(A.normPace('turbo'), 'normal');
  assert.deepEqual(A.AUTO_VIEWS, ['key', 'all']); assert.equal(A.normAutoView('none'), 'key');
  withSettings({ play: 'classic' }, () => { A.setPlay('auto'); assert.equal(A.settings.play, 'auto'); A.setPlay('nope'); assert.equal(A.settings.play, 'classic'); });
});

test('hybrid shell 2: Classic quick match has no auto block, no meta.auto, the toggle\'s rules', () => {
  withSettings({ play: 'classic', mech: 'v4' }, () => {
    quick(5);
    assert.equal(M.state.cfg.auto, undefined); assert.equal(M.meta.auto, undefined);
    assert.equal(M.state.cfg.mech, 'v4', 'Classic keeps the mechanics toggle');
    assert.equal(M.autoActive(), false); assert.equal(M.autoOn(), false); assert.equal(M.autoArm(), false);
    stop();
  });
});

test('hybrid shell 3: Hybrid Auto forces the V3 Brawl rules on a quick match vs AI and seeds meta.auto; friend / lesson never', () => {
  withSettings({ play: 'auto', mech: 'v1', autoPace: 'fast', autoView: 'all' }, () => {
    quick(6, 'veteran');
    assert.equal(M.state.cfg.mech, 'v3'); assert.deepEqual(M.state.cfg.auto, { v: 1, pace: 'fast', view: 'all' });
    const a = M.meta.auto;
    assert.equal(a.on, true); assert.equal(a.stance, 'steady'); assert.equal(a.focusId, null); assert.equal(a.rally, null); assert.equal(a.spellQ, false);
    assert.equal(a.level, 'veteran'); assert.deepEqual(a.stats, { hand: 0, auto: 0, targets: 0 });
    assert.equal(M.autoActive(), true);
    stop();
    M.start({ kind: 'friend', army: 'tokugawa', rival: 'maurya', seed: 6 });
    assert.equal(M.state.cfg.auto, undefined, 'hot-seat: no autopilot'); assert.equal(M.autoActive(), false);
    stop();
    M.start({ kind: 'lesson', lesson: 'move', army: 'tokugawa', seed: 6 });
    assert.equal(M.state && M.state.cfg.auto, undefined, 'lessons: no autopilot'); assert.equal(M.autoActive(), false);
    stop();
  });
});

test('hybrid shell 4: the countdown — the pace table by phase, the promotion pick, never under minPlyMs, 0 at instant speed', () => {
  withSettings({ play: 'auto' }, () => {
    quick(7);
    const s = M.state, X = BC.data.AUTO_M3;
    const prm = A.params(), was = prm.speed;
    try {
      prm.speed = 'normal';
      ['calm', 'normal', 'fast'].forEach(p => {
        s.cfg.auto.pace = p;
        s.m3.phase = 'chess'; assert.equal(M.autoMs(s), Math.max(X.minPlyMs, X.PACE[p].chess));
        s.m3.phase = 'brawl'; assert.equal(M.autoMs(s), Math.max(X.minPlyMs, X.PACE[p].brawl));
      });
      s.m3.promo = { side: 'p1' }; assert.equal(M.autoMs(s), X.promoMs); s.m3.promo = null;
      prm.speed = 'instant'; assert.equal(M.autoMs(s), 0);
    } finally { prm.speed = was; }
    stop();
  });
});

test('hybrid shell 5: arming plays exactly one ply per own turn; a hold stops it; the hand / autopilot counters', async () => {
  await withSettings({ play: 'auto' }, async () => {
    const msWas = M.autoMs;
    M.autoMs = function () { return 0; };
    const actWas = M.act, log = [];
    M.act = function (action, opts) { const s = M.state; log.push({ ply: s && s.ply, turn: s && s.turn, auto: !!(opts && opts.auto), type: action.type }); return actWas.apply(M, arguments); };
    try {
      quick(8);
      M.meta.auto.on = false;                                  // start by hand
      M.finishPrelude({ first: 'p1' });
      assert.equal(M.state.turn, 'p1'); assert.equal(M._auto, null, 'AUTO off: nothing armed');
      // by hand: a counted hand ply
      const mv = E.legalActions(M.state, {}).find(a => a.type === 'move');
      assert.ok(M.act(mv));
      assert.equal(M.meta.auto.stats.hand, 1); assert.equal(M.meta.auto.stats.auto, 0);
      assert.ok(await until(() => M.myTurn(), 6000), 'the AI answered');
      // AUTO on → armed; a hold keeps the ply waiting
      const ply0 = M.state.ply;
      assert.equal(M.autoToggle(true), true);
      assert.ok(M._auto, 'armed');
      M.autoHold('test');
      assert.ok(M.autoHeld(true).indexOf('test') >= 0);
      await until(() => M._auto && M._auto.plan, 4000);
      await wait(150);
      assert.equal(M.state.ply, ply0, 'held: no ply'); assert.ok(M._auto && M._auto.plan, 'the plan waits');
      const planned = M._auto.plan;
      M.autoRelease('test');
      assert.ok(await until(() => M.meta.auto.stats.auto >= 1, 4000), 'released: the autopilot played');
      const own = log.filter(x => x.auto);
      assert.equal(own[0].type, planned.type, 'the committed action is the planned (ghost) one');
      // several turns: one autopilot ply per own turn (spells keep the ply and do not count)
      await until(() => M.meta.auto.stats.auto >= 4 || (M.state && M.state.over), 15000);
      const byPly = {};
      log.filter(x => x.auto && x.type !== 'spell' && x.type !== 'promo3').forEach(x => { byPly[x.ply] = (byPly[x.ply] || 0) + 1; assert.equal(x.turn, 'p1', 'the autopilot plays only the player\'s side'); });
      Object.keys(byPly).forEach(p => assert.equal(byPly[p], 1, 'ply ' + p + ': exactly one autopilot action'));
      assert.equal(M.meta.auto.stats.hand, 1);
    } finally { M.act = actWas; M.autoMs = msWas; stop(); }
  });
});

test('hybrid shell 6: orders merge into meta.auto; a rally lasts rallyPlies; the queued spell toggles and is spent on arming', () => {
  withSettings({ play: 'auto' }, () => {
    quick(9);
    M.meta.auto.on = false;
    assert.equal(M.setOrders({ stance: 'charge' }), true); assert.equal(M.meta.auto.stance, 'charge');
    M.setOrders({ rally: 'd5', focusId: null }); assert.equal(M.meta.auto.rally, 'd5'); assert.equal(M.meta.auto.rallyLeft, BC.data.AUTO_M3.rallyPlies);
    M.setOrders({ rally: null }); assert.equal(M.meta.auto.rallyLeft, 0);
    assert.equal(M.autoQueueSpell(), true); assert.equal(M.meta.auto.spellQ, true);
    assert.equal(M.autoQueueSpell(), false); assert.equal(M.meta.auto.spellQ, false);
    stop();
  });
});

test('hybrid shell 7: the watchdog\'s auto verdict — overdue countdown on the player\'s ply; never in Classic, never while held', () => {
  const ENV = { route: 'match', hidden: false, cine: false, sheet: false, hist: false, phase: null, phaseAge: null };
  const prm = A.params(), was = prm.speed;
  try {
    prm.speed = 'normal';
    withSettings({ play: 'classic' }, () => {
      quick(10); M.prelude = null; M.state.turn = M.state.cfg.human[0];
      M._wd = { busy: null, cine: null, ai: null, frozen: null, auto: null, fired: [] };
      for (let t = 0; t <= 60000; t += 1000) assert.notEqual(M.wdCheck(t, ENV), 'auto', 'classic: never at ' + t);
      stop();
    });
    withSettings({ play: 'auto' }, () => {
      quick(10); M.prelude = null; M.state.turn = 'p1';
      M._wd = { busy: null, cine: null, ai: null, frozen: null, auto: null, fired: [] };
      const due = M.autoMs(M.state) + BC.data.AUTO_M3.WD_MS;
      assert.equal(M.wdCheck(0, ENV), null);
      assert.equal(M.wdCheck(due - 1, ENV), null);
      assert.equal(M.wdCheck(due, ENV), 'auto');
      M._wd.auto = null;
      M._auto = { tok: M._autoTok, s: M.state, plan: null, holds: { test: 1 } };
      for (let t = 0; t <= due * 2; t += 500) assert.notEqual(M.wdCheck(t, ENV), 'auto', 'held: never');
      M._auto = null;
      M.meta.auto.on = false;
      for (let t = 0; t <= due * 2; t += 500) assert.notEqual(M.wdCheck(1e6 + t, ENV), 'auto', 'AUTO off: never');
      stop();
    });
  } finally { prm.speed = was; }
});

test('hybrid shell 8: the autopilot\'s options — King care on, no super ban, the spell only after the grace / late; the promotion picker holds', () => {
  withSettings({ play: 'auto' }, () => {
    quick(12, 'veteran');
    const s = M.state, side = s.cfg.human[0];
    let o = M.autoOpts(s);
    assert.equal(o.orders.kingCare, true); assert.equal(o.orders.keepSuper, undefined, 'Steady may super'); assert.equal(o.orders.gold, false);
    assert.equal(o.spells, false, 'no charge: no spell');
    s.players[side].m3.spell = 1;
    o = M.autoOpts(s);
    assert.equal(o.spells, false, 'just banked: the player\'s turn to tap'); assert.ok(M.meta.auto.spellAt != null, 'the bank time is kept');
    M.meta.auto.spellAt -= BC.data.AUTO_M3.spellGraceMs;
    assert.equal(M.autoOpts(s).spells, true, 'after the grace the autopilot may cast');
    s.players[side].m3.spell = 0;
    M.autoOpts(s); assert.equal(M.meta.auto.spellAt, null, 'spent: the grace starts over');
    const mu = BC.m3ui, was = mu && mu.pickerOpen;
    if (mu) {
      try { mu.pickerOpen = function () { return true; }; assert.ok(M.autoHeld(true).indexOf('promo') >= 0, 'an open promotion picker holds the countdown'); }
      finally { mu.pickerOpen = was; }
    }
    stop();
  });
});
