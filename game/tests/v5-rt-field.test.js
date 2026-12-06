/* V5 merge: the real-time screen feeds every rt event to the on-board renderer (BC.field) — no popup, no fallback chips.
   js/ui-rt.js boardField(ctx) is checked against a recording fake BC.field, then against the recorded event samples
   (tests/fixtures/rt-events.json) and a fresh headless match through the real BC.field (no DOM: every call is a no-op). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const BASE = require('./load.js');
const RT = require('../js/rt.js').rt;

const ROOT = path.join(__dirname, '..');
/** a fresh module instance bound to the given namespace (the suite shares one process: restore the cache and global.BC) */
function fresh(file, key, BCns) {
  const p = require.resolve(path.join(ROOT, file)), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns;
  try { return require(p)[key]; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
function freshRtui(BCfake) { return fresh('js/ui-rt.js', 'rtui', Object.assign({ engine: {} }, BCfake)); }
function recorder() {
  const calls = [];
  const rec = (name, ret) => function () { calls.push([name].concat([].slice.call(arguments))); return typeof ret === 'function' ? ret.apply(null, arguments) : ret; };
  const field = {
    attach: rec('attach', true), detach: rec('detach'), fight: rec('fight', Promise.resolve()), cast: rec('cast', Promise.resolve()), drop: rec('drop', true),
    float: rec('float', true), banner: rec('banner', Promise.resolve()), countdown: rec('countdown', Promise.resolve()), tick: rec('tick', true),
    emote: rec('emote', true), threat: rec('threat', true), streak: rec('streak', true), busyIds: rec('busyIds', ['a', 'b'])
  };
  return { calls, field };
}
const board = () => ({ board: [{ id: 'P1', side: 'p1', cls: 'P' }, { id: 'K1', side: 'p1', cls: 'K' }, null, { id: 'K2', side: 'p2', cls: 'K' }] });

test('V5 merge: boardField maps every rt event onto BC.field (fights, casts, drops, banners, streaks, emotes, the end)', () => {
  const r = recorder();
  const sounds = [];
  const rtui = freshRtui({ field: r.field, app: { settings: { rtEnemyEmotes: true }, sound: (c) => sounds.push(c) }, ui: { T: (k) => k } });
  const st = board();
  const F = rtui._.boardField({ view: { el: {} }, rs: () => ({ s: st }), side: 'p1', T: (k) => k });
  assert.strictEqual(r.calls[0][0], 'attach');
  assert.strictEqual(r.calls[0][2].mode, 'rt', 'attached in real-time mode');
  assert.strictEqual(r.calls[0][2].bottom, 'p1', 'my side is the bottom side');
  const ev = (e, late) => F.event(Object.assign({ at: 1000 }, e), late);
  ev({ t: 'rtFight', side: 'p1', attId: 'P1', defId: 'K2', kind: 'wound', faces: [12, 9] }, 200);
  const fight = r.calls.find(c => c[0] === 'fight');
  assert.ok(fight, 'an rtFight plays on the board');
  assert.strictEqual(fight[2].mode, 'rt');
  assert.strictEqual(fight[2].lateMs, 200, 'a frame that ran several ticks starts the fight late, never behind the sim');
  assert.strictEqual(fight[2].state, st);
  ev({ t: 'rtCast', side: 'p1', card: 'fireball', sq: 'd5', tiles: ['d5'], hits: [] });
  assert.ok(r.calls.some(c => c[0] === 'cast' && c[1].sq === 'd5'));
  ev({ t: 'rtDrop', side: 'p1', cls: 'P', to: 'c3', id: 'x1' });
  assert.ok(r.calls.some(c => c[0] === 'drop' && c[1].id === 'x1'));
  ev({ t: 'rtPhase', phase: 'double' }); ev({ t: 'rtPhase', phase: 'ot' }); ev({ t: 'rtPhase', phase: 'normal' });
  assert.deepStrictEqual(r.calls.filter(c => c[0] === 'banner').map(c => c[1]), ['double', 'ot']);
  ev({ t: 'rtStreak', side: 'p1', n: 3 });
  assert.ok(r.calls.some(c => c[0] === 'streak' && c[1] === 'p1' && c[2] === 3));
  ev({ t: 'rtEmote', side: 'p2', key: 'wp' }); ev({ t: 'rtEmote', side: 'p1', key: 'whoa' });
  assert.deepStrictEqual(r.calls.filter(c => c[0] === 'emote').map(c => c[1] + ':' + c[2]), ['p2:gg', 'p1:wow'], 'the screen\'s emote keys map onto the field\'s');
  ev({ t: 'rtThreat', targetId: 'K1', attId: 'K2', on: true });
  const th = r.calls.filter(c => c[0] === 'threat');
  assert.strictEqual(th.length, 2, 'the tether is drawn; the «!» stays on the ring overlay');
  ev({ t: 'rtOrder', side: 'p1', id: 'P1', state: 'fail' });
  assert.ok(r.calls.some(c => c[0] === 'float' && c[1] === 'P1' && c[2] === '?'), 'a failed order shows a grey «?»');
  const nb = r.calls.filter(c => c[0] === 'banner').length;
  ev({ t: 'rtBuff', side: 'p1', kind: 'super', targetId: 'P1' });
  assert.ok(sounds.includes('superArm'));
  assert.strictEqual(r.calls.filter(c => c[0] === 'banner').length, nb + 1, 'arming a super shows the super banner');
  ev({ t: 'rtBuff', side: 'p1', kind: 'wall' });
  assert.ok(r.calls.some(c => c[0] === 'float' && c[1] === 'K1'), 'Wall marks my King');
  ev({ t: 'rtEnd', winner: 'p2', reason: 'regicide' }); ev({ t: 'rtEnd', winner: 'p1', reason: 'time' }); ev({ t: 'rtEnd', winner: 'p2', reason: 'surrender' });
  assert.deepStrictEqual(r.calls.filter(c => c[0] === 'banner').slice(-2).map(c => c[1]), ['kingFalls', 'time'], 'no banner for a surrender');
  assert.deepStrictEqual(F.busy(), ['a', 'b'], 'the board holds the sprites a fight still owns');
  F.countdown(); F.tick(9); F.destroy();
  assert.ok(r.calls.some(c => c[0] === 'countdown') && r.calls.some(c => c[0] === 'tick' && c[1] === 9) && r.calls.some(c => c[0] === 'detach'));
});

test('V5 merge: a match settled by the King\'s Duel shows the Time banner, then two dice over the Kings', async () => {
  const r = recorder();
  r.field.duel = function () { r.calls.push(['duel'].concat([].slice.call(arguments))); return Promise.resolve(true); };
  const rtui = freshRtui({ field: r.field, app: { settings: {}, sound() {} }, ui: { T: (k) => k } });
  const F = rtui._.boardField({ view: {}, rs: () => ({ s: board() }), side: 'p1', T: (k) => k });
  const du = { rolls: [{ p1: 14, p2: 9 }], bonus: { p1: 1, p2: 0 }, winner: 'p1' };
  F.event({ t: 'rtEnd', winner: 'p1', reason: 'duel', duel: du, at: 240000 }, 0);
  await new Promise((res) => setImmediate(res));
  const names = r.calls.map(c => c[0]);
  assert.ok(names.indexOf('banner') >= 0 && names.indexOf('duel') > names.indexOf('banner'));
  assert.strictEqual(r.calls.find(c => c[0] === 'duel')[1], du);
});

test('V5 merge: enemy emotes respect the setting; no BC.field → every call is skipped', () => {
  const r = recorder();
  const rtui = freshRtui({ field: r.field, app: { settings: { rtEnemyEmotes: false }, sound() {} }, ui: { T: (k) => k } });
  const F = rtui._.boardField({ view: {}, rs: () => ({ s: board() }), side: 'p1', T: (k) => k });
  F.event({ t: 'rtEmote', side: 'p2', key: 'haha', at: 0 });
  F.event({ t: 'rtEmote', side: 'p1', key: 'haha', at: 0 });
  assert.deepStrictEqual(r.calls.filter(c => c[0] === 'emote').map(c => c[1]), ['p1']);
  const bare = freshRtui({ app: { settings: {} }, ui: { T: (k) => k } });
  const G = bare._.boardField({ view: {}, rs: () => ({ s: board() }), side: 'p1', T: (k) => k });
  assert.doesNotThrow(() => { G.event({ t: 'rtFight', at: 0 }); G.frame(0); G.destroy(); });
  assert.deepStrictEqual(G.busy(), []);
});

test('V5 merge: the recorded samples and a fresh headless match run through the real BC.field without a DOM', () => {
  const G = Object.assign({}, BASE, { rt: RT });
  G.field = fresh('js/ui-field.js', 'field', G);
  G.app = { settings: { rtEnemyEmotes: true }, sound() {} };
  G.ui = { T: (k) => k, lang: () => 'en' };
  const rtui = fresh('js/ui-rt.js', 'rtui', G);
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/rt-events.json'), 'utf8'));
  const rs = RT.create({ seed: 11, ai: { p1: null, p2: 'veteran' }, human: ['p1'] });
  const F = rtui._.boardField({ view: {}, rs: () => rs, side: 'p1', T: (k) => k });
  Object.keys(fx.samples).forEach((k) => { assert.doesNotThrow(() => F.event(Object.assign({}, fx.samples[k]), 0), k); });
  let n = 0, fights = 0;
  while (!rs.over && n++ < 900) { RT.step(rs, []).events.forEach((e) => { if (e.t === 'rtFight') fights++; F.event(e, 0); }); }
  assert.ok(fights > 0, 'fights happened');
  assert.deepStrictEqual(G.field.busyIds(), [], 'without a DOM nothing stays busy, so the board never holds a sprite');
  F.destroy();
});

test('V5 merge: the real-time screen has no fallback chip renderer left and loads the field before itself', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/ui-rt.js'), 'utf8');
  assert.ok(!/stubField|rt-chip/.test(src), 'the fallback renderer is gone');
  assert.ok(/hold:\s*S\.field\.busy\(\)/.test(src), 'the board keeps the sprites a fight still owns');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.indexOf('js/ui-field.js') > 0 && html.indexOf('js/ui-field.js') < html.indexOf('js/ui-rt.js'));
  assert.ok(!/\.rt-chip/.test(fs.readFileSync(path.join(ROOT, 'css/rt.css'), 'utf8')));
});
