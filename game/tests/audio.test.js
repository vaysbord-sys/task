/* audio.test.js — REDESIGN §8 / acceptance A12: the per-army cue set exists, the two armies sound different, every
 * primitive renders clean (finite, no clipping, faded ends), and Node stays a silent no-op. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const AU = require('../js/audio.js').audio;
const SY = AU.synth;

const CUE_NAMES = ['select', 'move', 'attack', 'tick', 'land', 'hit', 'clash', 'miss', 'crit', 'ko', 'armour', 'turn', 'victory', 'defeat',
  'tap', 'cardLift', 'spirit', 'crown', 'star', 'heartBreak', 'whoosh'];
const SR = 22050;
const peak = x => { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (!(a < Infinity)) return Infinity; if (a > m) m = a; } return m; };
const diff = (a, b) => { const n = Math.max(a.length, b.length); let d = 0; for (let i = 0; i < n; i++) d += Math.abs((a[i] || 0) - (b[i] || 0)); return d / n; };

test('audio: cues() includes every §8 cue name; v1 names still resolve', () => {
  const have = AU.cues();
  CUE_NAMES.forEach(c => assert.ok(have.includes(c), c));
  ['pick', 'place', 'kill', 'death', 'cut', 'repel', 'diceLand', 'card', 'coin'].forEach(c => assert.ok(SY.voices(c, { army: 'maurya' }).length > 0, c));
  assert.equal(SY.voices('no-such-cue', {}).length, 0);
});

test('audio: Tokugawa and Maurya render different buffers for every army-flavoured cue', () => {
  ['select', 'move', 'attack', 'tick', 'hit', 'clash', 'miss', 'crit', 'ko', 'armour', 'turn', 'victory', 'defeat'].forEach(c => {
    const t = SY.renderCue(c, { army: 'tokugawa' }, SR), m = SY.renderCue(c, { army: 'maurya' }, SR);
    assert.ok(diff(t, m) > 1e-3, c + ' sounds the same for both armies');
    const pt = SY.voices(c, { army: 'tokugawa' }).map(v => v[0]), pm = SY.voices(c, { army: 'maurya' }).map(v => v[0]);
    assert.notDeepEqual(pt, pm, c + ' uses the same instruments');
  });
  // samurai instruments vs Indian instruments
  assert.ok(SY.voices('attack', { army: 'tokugawa' }).some(v => v[0] === 'katana'));
  assert.ok(SY.voices('move', { army: 'tokugawa' }).some(v => v[0] === 'koto'));
  assert.ok(SY.voices('move', { army: 'maurya' }).some(v => v[0] === 'sitar'));
  assert.ok(SY.voices('miss', { army: 'maurya' }).some(v => v[0] === 'bansuri'));
  assert.ok(SY.voices('crit', { army: 'maurya' }).some(v => v[0] === 'conch'));
  assert.ok(SY.voices('attack', { army: 'maurya', cls: 'N' }).some(v => v[0] === 'trumpet'), 'the elephant trumpets');
  assert.ok(SY.voices('attack', { piece: { army: 'maurya', cls: 'N' } }).some(v => v[0] === 'trumpet'));
});

test('audio: every primitive and cue renders finite, unclipped and with quiet edges', () => {
  Object.keys(SY.PRIMS).forEach(name => {
    const x = SY.render(name, SR);
    const p = peak(x);
    assert.ok(p > 0.05 && p <= 0.96, name + ' peak ' + p);
    assert.ok(Math.abs(x[x.length - 1]) < 0.02, name + ' ends with a click');
    assert.ok(x.length / SR <= SY.PRIMS[name][0] + 0.01);
  });
  ['tokugawa', 'maurya'].forEach(army => CUE_NAMES.forEach(c => {
    const x = SY.renderCue(c, { army }, SR), p = peak(x);
    assert.ok(p > 0.02 && p < 2.2, army + ' ' + c + ' peak ' + p);
    assert.ok(x.length / SR < 3, army + ' ' + c + ' is short');
  }));
});

test('audio: armyOf reads the render prefix first, then the army; Node play() is a silent no-op', () => {
  assert.equal(AU.armyOf({ skin: 'cut/in-elephant.webp', army: 'squad' }), 'maurya');
  assert.equal(AU.armyOf({ skin: 'cut/jp-rider.webp', army: 'maurya' }), 'tokugawa');
  assert.equal(AU.armyOf({ army: 'maurya' }), 'maurya');
  assert.equal(AU.armyOf({ army: 'west', persona: { art: 'in-king' } }), 'maurya');
  assert.equal(AU.play('move', { army: 'maurya' }), 0);
  assert.equal(AU.play('nonsense'), 0);
});
