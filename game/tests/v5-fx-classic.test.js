/* v5-fx-classic.test.js — Classic (turn-based) fights on the board: BC.fx.play awaits BC.field.fight when Battles = on board
   and keeps the battle window when Battles = in window; real-time / Auto Battle always fight on the board, V4 Wheels keeps its
   window; the attack chip row reads the same engine rows as the window (E.supersFor → E.m3.superRows, E.m3.deceitRows, odds);
   Recruit and the King's Duel route to the board; the battleView setting (default 'board', migration, the Settings row). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
/* a private namespace and fresh copies of the UI modules: the whole suite shares one process (tests/index.js), so nothing here
   may touch the shared BC from load.js or the cached ui-app / ui-fx / ui-m3 instances other test files hold */
const BC = Object.assign({}, require('./load.js'));
Object.assign(BC, require('../js/data-generals.js'));
Object.assign(BC, require('../js/data-v3.js'));
function fresh(mods, fn) {
  const keep = {}, gWas = global.BC;
  mods.forEach(m => { const p = require.resolve(m); keep[p] = require.cache[p]; delete require.cache[p]; });
  global.BC = BC;
  try { return fn(); } finally {
    Object.keys(keep).forEach(p => { if (keep[p]) require.cache[p] = keep[p]; else delete require.cache[p]; });
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
const { APP, FX, U3 } = fresh(['../js/ui-app.js', '../js/ui-fx.js', '../js/ui-m3.js'], () => {
  const APP = require('../js/ui-app.js');
  Object.assign(BC, APP);
  return { APP, FX: require('../js/ui-fx.js').fx, U3: require('../js/ui-m3.js').m3ui };
});
BC.fx = FX; BC.m3ui = U3;
const H = require('./m3-helpers.js');
const E = BC.engine;
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** a fake BC.field that records the calls (the real one is DOM-only) */
function fakeField() {
  const calls = [];
  let att = null;
  return {
    calls,
    attach: (v, o) => { att = v; calls.push(['attach', o && o.mode]); return true; },
    attached: () => att, detach: () => { att = null; },
    fight: (ev, o) => { calls.push(['fight', ev.attId, o.mode, o.speedK]); return Promise.resolve({ fightId: 'x', kind: ev.kind }); },
    recruit: (ev, o) => { calls.push(['recruit', ev.band]); return Promise.resolve(true); },
    duel: (ev, o) => { calls.push(['duel', ev.winner]); return Promise.resolve(true); },
    banner: (k) => { calls.push(['banner', k]); return Promise.resolve(); },
    quip: () => true, busyIds: () => [], clear: () => {}
  };
}
/** a fake board view: just enough for play() (no DOM) */
function fakeView() {
  const log = [];
  const B = { squares: {}, units: {}, sq: 48, N: 8, setState: s => log.push(['setState', s && s.ply]), lift: () => {}, hop: () => Promise.resolve(), flash: () => {}, unitSq: () => null, xy: () => ({ x: 0, y: 0 }) };
  return { log, view: { board: B, refreshChrome: () => log.push(['chrome']) } };
}
function withSettings(patch, fn) {
  const S = BC.app.settings, keep = {};
  Object.keys(patch).forEach(k => { keep[k] = S[k]; S[k] = patch[k]; });
  const restore = () => Object.keys(keep).forEach(k => { S[k] = keep[k]; });
  let r;
  try { r = fn(); } catch (e) { restore(); throw e; }
  if (r && typeof r.then === 'function') return r.then(v => { restore(); return v; }, e => { restore(); throw e; });
  restore(); return r;
}
/** Recruit on for the length of fn (another test file may have left CM.RECRUIT.off set: one shared process) */
function recruitOn(fn) {
  const R = BC.data.COMBAT_M3.RECRUIT, was = R.off;
  R.off = false;
  try { return fn(); } finally { R.off = was; }
}
/** a real V3 combat: Knight d4 strikes the pawn on e6 with fixed faces */
function oneFight(faces, extra) {
  const s = H.phase(H.mk({ p1: [H.K1, { sq: 'd4', cls: 'N' }], p2: [H.K2, { sq: 'e6', cls: 'P' }] }, extra), 'brawl');
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', faces: faces || [20, 1] });
  return { prev: s, state: r.state, events: r.events, ev: r.events.find(e => e.t === 'combat') };
}

test('fx-classic 1: the setting — battleView defaults to "board"; a missing / bad value migrates to "board"; boardFights follows it, rt / Auto always on board', () => {
  const A = BC.app;
  assert.equal(A.SETTINGS0.battleView, 'board');
  assert.deepEqual(A.BATTLE_VIEWS, ['board', 'window']);
  assert.equal(A.normBattleView(undefined), 'board');
  assert.equal(A.normBattleView('nonsense'), 'board');
  assert.equal(A.normBattleView('window'), 'window');
  const s = oneFight().prev;
  withSettings({ battleView: 'board' }, () => assert.equal(A.boardFights(s), true));
  withSettings({ battleView: 'window' }, () => assert.equal(A.boardFights(s), false));
  withSettings({ battleView: 'window' }, () => {
    const rt = Object.assign({}, s, { cfg: Object.assign({}, s.cfg, { rt: true }) });
    assert.equal(A.boardFights(rt), true, 'real time always fights on the board');
  });
});

test('fx-classic 2: fieldOn — V3 dice fights on board unless "in window"; Auto Battle always; V4 Wheels / no faces keep the window', () => {
  const f = oneFight();
  const keep = BC.field; BC.field = fakeField();
  try {
    withSettings({ battleView: 'board' }, () => assert.equal(FX.fieldOn({ state: f.state, prev: f.prev }, f.ev), true));
    withSettings({ battleView: 'window' }, () => {
      assert.equal(FX.fieldOn({ state: f.state, prev: f.prev }, f.ev), false);
      const auto = Object.assign({}, f.prev, { cfg: Object.assign({}, f.prev.cfg, { auto: true }) });
      assert.equal(FX.fieldOn({ state: auto, prev: auto }, f.ev), true, 'Auto Battle: always on the board');
    });
    withSettings({ battleView: 'board' }, () => {
      assert.equal(FX.fieldOn({ state: f.state, prev: f.prev }, Object.assign({}, f.ev, { m4: { a: 1 } })), false, 'V4 Wheels keeps its window');
      assert.equal(FX.fieldOn({ state: f.state, prev: f.prev }, Object.assign({}, f.ev, { faces: null })), false);
    });
    BC.field = undefined;
    assert.equal(FX.fieldOn({ state: f.state, prev: f.prev }, f.ev), false, 'no BC.field loaded → the window');
  } finally { BC.field = keep; }
});

test('fx-classic 3: play() awaits BC.field.fight when Battles = on board (mode classic, × speed), then sets the board to the new state', async () => {
  const f = oneFight([20, 1]);
  assert.ok(f.ev && f.ev.faces, 'a V3 combat event with faces');
  const keep = BC.field, FF = fakeField(); BC.field = FF;
  try {
    const { log, view } = fakeView();
    await withSettings({ battleView: 'board', speed: 'normal' }, () => FX.play(f.events, { state: f.state, prev: f.prev, view, action: { type: 'attack', from: 'd4', to: 'e6' } }));
    const fights = FF.calls.filter(c => c[0] === 'fight');
    assert.equal(fights.length, 1, 'one on-board fight: ' + JSON.stringify(FF.calls));
    assert.equal(fights[0][1], f.ev.attId); assert.equal(fights[0][2], 'classic'); assert.equal(fights[0][3], 1);
    assert.ok(FF.calls.some(c => c[0] === 'attach' && c[1] === 'classic'));
    assert.ok(log.some(c => c[0] === 'setState' && c[1] === f.state.ply), 'the board takes the result after the fight');
    // Fast speed passes × 0.5
    FF.calls.length = 0;
    await withSettings({ battleView: 'board', speed: 'fast' }, () => FX.play(f.events, { state: f.state, prev: f.prev, view: fakeView().view }));
    assert.equal(FF.calls.filter(c => c[0] === 'fight')[0][3], 0.5);
  } finally { BC.field = keep; }
});

test('fx-classic 4: Battles = in window keeps the battle window — play() reaches the field only through fieldOn(), which is false', () => {
  const f = oneFight([20, 1]);
  const keep = BC.field; BC.field = fakeField();
  try {
    withSettings({ battleView: 'window' }, () => assert.equal(FX.fieldOn({ state: f.state, prev: f.prev }, f.ev), false));
  } finally { BC.field = keep; }
  // (the window itself needs a DOM: the combat branch tries the board first, then falls through to the unchanged cinematic)
  const fx = rd('js/ui-fx.js'), at = fx.indexOf("if (fieldOn(ctx, ev)) return fieldFight(ev, ctx, related, moveIn, k);");
  assert.ok(at > 0, 'the board hook in play()');
  assert.ok(fx.indexOf('return cinematic(ev, ctx, related);', at) > at, 'the window path is still there after it');
  assert.equal((fx.match(/fieldFight\(/g) || []).length, 2, 'fieldFight is defined once and called once');
});

test('fx-classic 5: chipRows reads the window\'s rows — Strike (K.O. % = odds), Super (cost 5, enabled with elixir), Recruit (p) — and maps each to M.attack\'s choice', () => { recruitOn(() => {
  const s = H.phase(H.mk({ p1: [H.K1, { sq: 'd4', cls: 'P' }], p2: [H.K2, { sq: 'e5', cls: 'P' }] }), 'recruit');
  s.players.p1.elixir = 5; s.players.p1.m3.elixir = 5;
  const rows = U3.chipRows(s, 'd4', 'e5');
  const sup = E.m3.superRows(s, 'd4', 'e5'), dr = E.m3.deceitRows(s, 'd4', 'e5'), od = E.odds(s, 'd4', 'e5', {});
  const plain = rows.find(r => r.slot === 'plain');
  assert.ok(plain && plain.enabled);
  assert.equal(plain.pct, Math.round(od.ko * 100), 'Strike K.O. % = E.odds');
  assert.equal(plain.pct, Math.round(sup.find(r => r.slot === 'plain').odds.ko * 100));
  assert.deepEqual(plain.ch, {});
  const su = rows.find(r => r.slot === 'super'), suE = sup.find(r => r.slot === 'super');
  assert.ok(su, 'the super chip');
  assert.equal(su.pct, Math.round(suE.odds.ko * 100)); assert.equal(su.cost, suE.cost); assert.equal(su.enabled, suE.available && suE.affordable !== false);
  assert.deepEqual(su.ch, { super: true });
  const rc = rows.find(r => r.slot === 'recruit');
  assert.ok(rc, 'the Recruit chip');
  assert.equal(rc.pct, Math.round(dr[0].p * 100));
  assert.deepEqual(rc.ch, { deceit: 'recruit', action: { type: 'recruit', from: 'd4', to: 'e5' } });
  // the order: Strike · Super · (skill) · Recruit
  assert.equal(rows[0].slot, 'plain'); assert.equal(rows[rows.length - 1].slot, 'recruit');
  // no elixir: the super chip is shown but disabled
  s.players.p1.elixir = 0; s.players.p1.m3.elixir = 0;
  const r0 = U3.chipRows(s, 'd4', 'e5').find(r => r.slot === 'super');
  assert.equal(r0.enabled, E.m3.superRows(s, 'd4', 'e5').find(r => r.slot === 'super').available);
  });
});

test('fx-classic 6: chipRow without a DOM — Strike alone resolves {} (the plain blow); the brawl phase without Recruit offers no recruit chip', async () => {
  const s = H.phase(H.mk({ p1: [H.K1, { sq: 'd4', cls: 'N' }], p2: [H.K2, { sq: 'e6', cls: 'P' }] }), 'brawl');
  s.players.p1.elixir = 0; s.players.p1.m3.elixir = 0;
  const rows = U3.chipRows(s, 'd4', 'e6');
  assert.ok(!rows.some(r => r.slot === 'recruit' && r.enabled), 'Recruit is locked in the brawl phase');
  const ch = await U3.chipRow({ state: s, from: 'd4', to: 'e6', side: 'p1', view: null });
  assert.deepEqual(ch, {});
  // a pawn straight ahead is not a target: no blow chips at all
  const s2 = H.phase(H.mk({ p1: [H.K1, { sq: 'd4', cls: 'P' }], p2: [H.K2, { sq: 'd5', cls: 'P' }] }), 'recruit');
  assert.ok(!U3.chipRows(s2, 'd4', 'd5').some(r => r.slot === 'plain' || r.slot === 'super'));
});

test('fx-classic 7: preRoll goes to the chip row (no window) when the match fights on the board, and to the window when not', async () => {
  const s = H.phase(H.mk({ p1: [H.K1, { sq: 'd4', cls: 'N' }], p2: [H.K2, { sq: 'e6', cls: 'P' }] }), 'brawl');
  s.players.p1.elixir = 0; s.players.p1.m3.elixir = 0;
  const keepF = BC.field, keepC = U3.chipRow; BC.field = fakeField();
  let used = 0;
  BC.m3ui = Object.assign({}, U3, { chipRow: ctx => { used++; return Promise.resolve({ via: 'chips', to: ctx.to }); } });
  try {
    const ch = await withSettings({ battleView: 'board' }, () => FX.preRoll({ state: s, from: 'd4', to: 'e6', side: 'p1', view: null }));
    assert.deepEqual(ch, { via: 'chips', to: 'e6' }); assert.equal(used, 1);
    await withSettings({ battleView: 'window' }, () => Promise.resolve().then(() => FX.preRoll({ state: s, from: 'd4', to: 'e6', side: 'p1', view: null })).catch(e => e));
    assert.equal(used, 1, 'in window: the old pre-roll window, not the chips');
  } finally { BC.field = keepF; BC.m3ui = U3; void keepC; }
});

test('fx-classic 8: Recruit and the King\'s Duel play on the board in board mode (the m3recruit and timeUp hooks call BC.field)', () => { recruitOn(() => {
  const m3 = rd('js/ui-m3.js'), fx = rd('js/ui-fx.js');
  assert.match(m3, /if \(fieldBoard\(ctx\)\) return BC\.field\.recruit\(ev, \{ state: ctx\.state \}\)/);
  assert.match(fx, /BC\.field\.duel\(du, \{ state: ctx\.prev \}\)/);
  assert.match(fx, /BC\.field\.banner\('time'/);
  // a real Recruit event has every field the board version reads
  const b = H.phase(H.mk({ p1: [H.K1, { sq: 'd4', cls: 'N' }], p2: [H.K2, { sq: 'f5', cls: 'P' }] }), 'recruit');
  const ev = E.apply(b, { type: 'recruit', from: 'd4', to: 'f5', faces: [19, 2] }).events.find(e => e.t === 'm3recruit');
  ['faces', 'totals', 'band', 'attId', 'defId', 'from', 'to', 'side'].forEach(k => assert.ok(ev[k] != null, 'm3recruit.' + k));
  // a real time-up duel (equal score) carries rolls / bonus / winner
  let s = H.mk({ p1: [H.K1, { sq: 'd4', cls: 'N' }], p2: [H.K2, { sq: 'e6', cls: 'N' }] });
  const r = E.apply(s, { type: 'timeUp' });
  const du = r.events.find(e => e.t === 'duel');
  if (du) { assert.ok(Array.isArray(du.rolls) && du.winner, 'duel rolls / winner'); }
  });
});

test('fx-classic 9: the Settings row "Battles: on board / in window" exists, is disabled in Auto with the note, and the CSS / script are loaded', () => {
  const scr = rd('js/ui-screens.js'), idx = rd('index.html');
  assert.match(scr, /set-bview/); assert.match(scr, /ff\.set\.auto/); assert.match(scr, /setBattleView/);
  assert.match(idx, /css\/field\.css/);
  assert.ok(idx.indexOf('js/ui-field.js') > idx.indexOf('js/ui-board.js') && idx.indexOf('js/ui-field.js') < idx.indexOf('js/ui-fx.js'), 'ui-field.js loads after the board, before ui-fx');
  // setBattleView stores and normalises
  const A = BC.app, was = A.settings.battleView;
  try {
    A.setBattleView('window', true); assert.equal(A.settings.battleView, 'window');
    A.setBattleView('x', true); assert.equal(A.settings.battleView, 'board');
  } finally { A.settings.battleView = was; }
});
