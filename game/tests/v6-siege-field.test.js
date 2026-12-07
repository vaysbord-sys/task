/* V6 «Осада» on the board (js/ui-field.js + js/ui-siege.js boardField): the field's additive fight options (plates, figs:false,
 * quips:false) resolve without a DOM, norm() and the rt timeline are byte-for-byte the f323f78 ones (Auto Battle unchanged),
 * and every sample of tests/fixtures/siege-events.sample.json goes through the Siege event mapper headlessly — with the real
 * BC.field and BC.anim (no DOM: no-ops) and with recording fakes that check what the mapper asks for. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BASE = require('./load.js');

const ROOT = path.join(__dirname, '..');
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/siege-events.sample.json'), 'utf8'));
const RTFX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/rt-events.json'), 'utf8'));
function fresh(file, key, BCns) {
  const p = require.resolve(path.join(ROOT, file)), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns;
  try { return require(p)[key]; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
function ns(extra) {
  const G = Object.assign({}, BASE, extra || {});
  G.techniques = require('../js/data-techniques.js').techniques;
  G.app = Object.assign({ settings: { rtEnemyEmotes: true }, sound() {}, reducedMotion: () => false }, G.app || {});
  G.ui = { T: (k) => k, lang: () => 'en' };
  return G;
}
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
/** a match-like rs for the samples: tokugawa (p1) vs maurya (p2), the King / tower ids of the fixture */
function rsOf() {
  return { t: 0, s: { size: 8, board: [], players: { p1: { army: 'tokugawa' }, p2: { army: 'maurya' } }, cfg: { armies: { p1: 'tokugawa', p2: 'maurya' } } }, stats: {} };
}

test('V6 field 1: fight(ev, {plates, figs:false, quips:false}) without a DOM resolves (a no-op), with or without the options', async () => {
  const G = ns();
  const F = fresh('js/ui-field.js', 'field', G);
  assert.equal(F.attach(null, { mode: 'rt' }), false);
  const ev = FX.samples.rtFight, plates = fresh('js/ui-siege.js', 'siegeui', Object.assign(G, { engine: {} }))._.platesFor(ev, rsOf(), 'ru');
  assert.ok(plates && plates.att && plates.def, 'the mapper builds two plates for a fight');
  const res = await Promise.all([F.fight(ev, { mode: 'rt', plates, figs: false, quips: false }), F.fight(ev, { mode: 'rt' }), F.fight(ev, { mode: 'rt', plates })]);
  res.forEach(r => assert.ok(r == null || r.attId === ev.attId, 'resolves (no DOM: nothing drawn)'));
  assert.deepEqual(F.busyIds(), []);
});

test('V6 field 2: norm() and the rt timeline are the f323f78 ones (hash over the fixtures\' fights and every lock / mode)', () => {
  const F = fresh('js/ui-field.js', 'field', ns());
  const out = { norm: {}, tl: {} };
  Object.keys(FX.samples).filter(k => FX.samples[k].t === 'rtFight').forEach(k => { out.norm['sg:' + k] = F._.norm(FX.samples[k]); });
  Object.keys(RTFX.samples).filter(k => RTFX.samples[k].t === 'rtFight').forEach(k => { out.norm['rt:' + k] = F._.norm(RTFX.samples[k]); });
  [false, true].forEach(rd => [false, true].forEach(cp => [undefined, 1800, 2400, 3000].forEach(L => { out.tl[rd + '|' + cp + '|' + L] = F._.timeline('rt', rd, cp, L); })));
  assert.equal(fnv(JSON.stringify(out)), 3391662956, 'norm / timeline drifted from f323f78');
  const t = F._.timeline('rt', false, false, 2400);
  assert.equal(t.impact, 1240); assert.equal(t.result, 1320);
});

test('V6 field 3: every sample goes through the Siege event mapper with the real BC.field and BC.anim (no DOM)', () => {
  const G = ns({ engine: {} });
  G.field = fresh('js/ui-field.js', 'field', G);
  G.anim = fresh('js/ui-anim.js', 'anim', G);
  const sui = fresh('js/ui-siege.js', 'siegeui', G);
  const rs = rsOf();
  const F = sui._.boardField({ view: {}, rs: () => rs, side: 'p1', T: (k) => k, hooks: {} });
  Object.keys(FX.samples).forEach(k => assert.doesNotThrow(() => F.event(Object.assign({}, FX.samples[k]), 0), k));
  FX.beats.events.forEach((e, i) => assert.doesNotThrow(() => F.event(Object.assign({}, e), 0), 'beat ' + i + ' ' + e.t));
  assert.doesNotThrow(() => F.after([{ e: FX.samples.rtMove, beat: FX.samples.beatStart }], [FX.samples.rtDrop], () => 0));
  assert.deepEqual(F.busy(), []);
  F.destroy();
});

test('V6 field 4: the mapper asks the field for figs:false + plates (the V7 talk on), and moves figures through BC.anim on the field clock', () => {
  const calls = [];
  const rec = (name, ret) => function () { calls.push([name].concat([].slice.call(arguments))); return ret; };
  const field = { attach: rec('attach', true), detach: rec('detach'), fight: rec('fight', Promise.resolve(null)), banner: rec('banner', Promise.resolve()), float: rec('float'),
    streak: rec('streak'), emote: rec('emote'), shake: rec('shake'), countdown: rec('countdown'), tick: rec('tick'), busyIds: () => [], _: { timeline: () => ({ impact: 1240, result: 1320, end: 2400 }) } };
  const figs = {};
  const unit = (id, sq) => { figs[id] = { id }; return { el: { classList: { contains: () => false } }, fig: figs[id], shadow: {}, sqName: sq }; };
  const anim = { T: { walk: { tailMs: 100 }, tower: { shakeMs: 300, sinkMs: 600 } } };
  ['cue', 'settle', 'walk', 'attack', 'hit', 'stumble', 'ko', 'deploy', 'tower', 'king', 'cheer'].forEach(n => { anim[n] = rec('anim.' + n, Promise.resolve()); });
  const G = ns({ engine: {}, field, anim });
  const sui = fresh('js/ui-siege.js', 'siegeui', G);
  const fs0 = FX.samples.rtFight;
  const V = { units: {}, sq: 48, xy: (sq) => ({ x: (sq.charCodeAt(0) - 97) * 48, y: (8 - Number(sq.slice(1))) * 48 }) };
  V.units[fs0.attId] = unit(fs0.attId, fs0.from); V.units[fs0.defId] = unit(fs0.defId, fs0.to);
  const hooks = { rangeOn: rec('hook.rangeOn') };
  const F = sui._.boardField({ view: V, rs: () => rsOf(), side: 'p1', T: (k) => k, hooks });
  F.event(Object.assign({}, FX.samples.beatStart_fight || FX.samples.beatStart, { actor: fs0.attId, targetId: fs0.defId, kind: 'fight', cueMs: 300 }), 0);
  assert.ok(calls.some(c => c[0] === 'anim.cue' && c[1] === figs[fs0.attId] && c[2] === 300), 'the actor gets the 300 ms cue');
  F.event(Object.assign({}, fs0), 200);
  const f = calls.find(c => c[0] === 'fight');
  assert.ok(f, 'the fight plays on the board');
  assert.equal(f[2].figs, false); assert.notEqual(f[2].quips, false, 'V7: Siege fights talk again'); assert.equal(f[2].lateMs, 200);
  assert.ok(f[2].plates && f[2].plates.att && f[2].plates.def, 'with the technique plates');
  const at = calls.find(c => c[0] === 'anim.attack');
  assert.ok(at, 'the attacker lunges through BC.anim');
  assert.equal(at[1], figs[fs0.attId]); assert.equal(at[2], figs[fs0.defId]);
  assert.equal(at[4].contactAt, 1240 - 200, 'contact on the field clock (impact − late)');
  F.event({ t: 'beatEnd', side: fs0.side, n: 9, actor: fs0.attId, result: 'done', at: 3000 }, 0);
  assert.ok(calls.some(c => c[0] === 'anim.settle' && c[1] === figs[fs0.attId]), 'beatEnd settles the actor');
  assert.ok(F.calm.st.focus.length === 0 && !F.calm.st.veil, 'beatEnd clears focus and veil');
});
