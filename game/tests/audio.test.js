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

// ---------------------------------------------------------------- V3 (docs/V3.md §6, Appendix E §3.5 1–7, §2.11)
const D = require('../js/data.js').data;
const ROSTER_IDS = []; Object.keys(D.ROSTER).forEach(a => Object.keys(D.ROSTER[a]).forEach(s => ROSTER_IDS.push(a + '.' + s)));
const ENEMY_IDS = Object.keys(D.CRIES).filter(id => ROSTER_IDS.indexOf(id) < 0);

test('audio V3 1: every new primitive (gaits, archer, die, charge, impacts, clock) renders finite, ≤ .95, with quiet edges', () => {
  ['stepSoft', 'stepLight', 'stomp', 'tread', 'hoof', 'snort', 'eleStomp', 'bowTwang', 'arrowWhizz', 'arrowThunk', 'silk', 'dieTick', 'dieClack',
    'dieTeeter', 'charge', 'impactBody', 'shieldClang', 'woundDrip', 'confettiPop', 'clockTick'].forEach(name => {
    assert.ok(SY.PRIMS[name], name);
    const x = SY.render(name, SR), p = peak(x);
    assert.ok(p > 0.05 && p <= 0.95, name + ' peak ' + p);
    for (let i = 0; i < Math.round(SR * 0.002); i++) assert.ok(Math.abs(x[x.length - 1 - i]) < 0.05, name + ' quiet end');
    assert.ok(Math.abs(x[0]) < 0.02, name + ' quiet start');
  });
  ['clockTick', 'timeUp', 'tallyTick', 'perfect', 'dieSettle', 'winSting', 'confetti', 'shield', 'wound'].forEach(c => {
    const x = SY.renderCue(c, { army: 'maurya', k: 3 }, SR), p = peak(x);
    assert.ok(p > 0.02 && p < 2.4 && x.length / SR < 3, c + ' peak ' + p);
  });
});

test('audio V3 2: gait() maps elephant / horse / archer / rook / king / queen / pawn / people', () => {
  assert.equal(AU.gait({ cls: 'N', art: 'in-elephant' }), 'elephant');
  assert.equal(AU.gait({ cls: 'N', art: 'in-elephant-rider' }), 'elephant');
  assert.equal(AU.gait({ cls: 'N', art: 'jp-rider' }), 'horse');
  assert.equal(AU.gait({ cls: 'N', art: 'jp-cavalry-shingen' }), 'horse');
  assert.equal(AU.gait({ cls: 'N', art: 'china-knight' }), 'horse');
  assert.equal(AU.gait({ cls: 'B', art: 'jp-archer' }), 'archer'); assert.equal(AU.gait({ cls: 'B', art: 'in-archer' }), 'archer');
  assert.equal(AU.gait({ cls: 'R' }), 'rook'); assert.equal(AU.gait({ cls: 'K' }), 'king');
  assert.equal(AU.gait({ cls: 'Q' }), 'queen'); assert.equal(AU.gait({ cls: 'P' }), 'pawn');
  assert.equal(AU.gait({ cls: 'X' }), 'people'); assert.equal(AU.gait({}), 'people');
  assert.equal(AU.gait({ piece: { cls: 'N', persona: { art: 'in-elephant' } } }), 'elephant');
});

test('audio V3 3: move voices end with the slide (≤ dur + 50 ms), differ per gait, ≤ 12 voices; 160 ms gives ≤ 3', () => {
  const lists = {};
  for (const [cls, art] of [['P', 'jp-ashigaru'], ['N', 'jp-rider'], ['N', 'in-elephant'], ['B', 'jp-archer'], ['R', 'in-brute'], ['K', 'jp-shogun-ieyasu'], ['Q', 'jp-queen'], [null, '']]) {
    for (const dur of [300, 460, 700]) for (const army of ['tokugawa', 'maurya', 'china']) {
      const vs = SY.voices('move', { cls, art, army, dur, first: true });
      assert.ok(vs.length > 0 && vs.length <= 12, cls + ' ' + dur + ' ' + vs.length);
      const lastT = Math.max.apply(null, vs.map(v => v[1]));
      assert.ok(lastT <= dur / 1000 + 0.05, cls + ' last voice at ' + lastT);
    }
    lists[cls + art] = SY.voices('move', { cls, art, army: 'tokugawa', dur: 460 }).map(v => v[0]).join(',');
    assert.ok(SY.voices('move', { cls, art, dur: 160 }).length <= 3, cls + ' reduced');
    assert.ok(SY.voices('move', { cls, art, dur: 460, reduced: true }).length <= 3, cls + ' reduced flag');
  }
  assert.equal(new Set(Object.values(lists)).size, Object.keys(lists).length, 'every gait sounds different');
  assert.ok(SY.voices('move', { cls: 'B', art: 'jp-archer' }).some(v => v[0] === 'bowTwang'), 'archers shoot');
  assert.ok(SY.voices('move', { cls: 'R' }).some(v => v[0] === 'stomp'), 'rooks stomp');
  assert.ok(SY.voices('move', { cls: 'K' }).some(v => v[0] === 'tread'), 'the King treads');
  assert.ok(SY.voices('move', { cls: 'N', art: 'jp-rider' }).filter(v => v[0] === 'hoof').length >= 5, 'hooves canter');
  assert.ok(SY.voices('move', { cls: 'N', art: 'in-elephant', first: true }).some(v => v[0] === 'trumpet'), 'the elephant trumpets on its first move');
  assert.ok(SY.voices('move', { cls: 'Q', dur: 460 }).filter(v => v[0] === 'stepLight').length >= 6, 'the queen runs fast');
  assert.ok(SY.voices('attack', { cls: 'B', army: 'maurya' }).some(v => v[0] === 'arrowWhizz'), 'archer attack');
});

test('audio V3 4: every roster person and named enemy has a cry {en, ru} and a valid voice; no duplicate (type, f0, syl)', () => {
  const seen = new Set(), f0s = [];
  ROSTER_IDS.forEach(id => {
    const [a, s] = id.split('.'), e = D.ROSTER[a][s];
    assert.ok(e.cry && e.cry.en && /[А-Яа-яЁё]/.test(e.cry.ru), id + ' cry');
    assert.ok(e.voice && AU.synth.VTYPE[e.voice.type] && e.voice.f0 > 60 && e.voice.f0 < 400 && e.voice.syl, id + ' voice');
    const k = e.voice.type + '|' + e.voice.f0 + '|' + e.voice.syl;
    assert.ok(!seen.has(k), 'duplicate voice ' + k); seen.add(k); f0s.push(e.voice.f0);
  });
  assert.equal(ROSTER_IDS.length >= 32, true);
  assert.ok(Math.min.apply(null, f0s) >= 88 && Math.max.apply(null, f0s) <= 260);
  assert.equal(ENEMY_IDS.length, 13, 'the 13 named campaign enemies');
  ENEMY_IDS.forEach(id => { const c = D.CRIES[id]; assert.ok(c.cry.en && /[А-Яа-яЁё]/.test(c.cry.ru) && AU.synth.VTYPE[c.voice.type], id); });
  Object.keys(D.CRY_CLASS).forEach(k => assert.ok(D.voiceFor('class.' + k), 'class voice ' + k));
});

test('audio V3 5: cryRender for all 45 voices: ≤ 1.4 s, finite, peak ≤ .9, lastAt < length, deterministic', () => {
  ROSTER_IDS.concat(ENEMY_IDS).forEach(id => {
    const r = AU.cryRender(id, SR);
    assert.ok(r && r.data.length / SR <= 1.4 + 1e-9, id + ' length ' + (r && r.data.length / SR));
    const p = peak(r.data);
    assert.ok(p > 0.3 && p <= 0.9 + 1e-6, id + ' peak ' + p);
    assert.ok(r.lastAt >= 0 && r.lastAt < r.data.length / SR, id + ' lastAt');
    const r2 = AU.cryRender(id, SR);
    assert.deepEqual(Array.from(r2.data.slice(0, 4000)), Array.from(r.data.slice(0, 4000)), id + ' seeded');
  });
  // the voices sound different: two roster cries differ
  assert.ok(diff(AU.cryRender('tokugawa.K', SR).data, AU.cryRender('maurya.Q', SR).data) > 1e-3);
});

test('audio V3 6: cry cue: Ieyasu = 5 voices (the army answers the last syllable), Ashoka = 6 (+ conch); echo otherwise; Off = silent', () => {
  const k = SY.voices('cry', { voice: 'tokugawa.K' }), la = SY.cryInfo('tokugawa.K').lastAt;
  assert.equal(k.length, 5);
  assert.equal(k.filter(v => v[4] === la).length, 4, 'four copies start at lastAt');
  const a = SY.voices('cry', { voice: 'maurya.K' });
  assert.equal(a.length, 6); assert.equal(a[5][0], 'conch');
  assert.equal(SY.voices('cry', { voice: 'tokugawa.P1' }).length, 2, 'main + hall echo');
  assert.ok(SY.voices('cry', { voice: 'maurya.N2' }).some(v => v[0] === 'trumpet'), 'Bindusara: trumpet tail');
  assert.ok(SY.renderCue('cry', { voice: 'tokugawa.K' }, SR).length / SR < 2.2);
  assert.equal(SY.voices('cry', { voice: 'nobody.X' }).length, 0, 'unknown voice: bubble only');
  assert.equal(AU.setCries(false), false); assert.equal(AU.play('cry', { voice: 'tokugawa.K' }), 0); AU.setCries(true);
  const w = SY.voices('winSting', { army: 'tokugawa', voice: 'tokugawa.N2' });
  assert.ok(w.some(v => v[0] === 'confettiPop') && w.some(v => /^grunt:man:ha/.test(v[0])), 'win sting + cryWin');
  assert.ok(SY.voices('winSting', { army: 'maurya', mini: true }).every(v => v[0] === 'sitar'), 'mini sting = plucks only');
  assert.ok(SY.voices('duelStart', { voices: ['tokugawa.K', 'maurya.K'] }).filter(v => /^cry:/.test(v[0])).length >= 2);
});

test('audio V3 7: die — 14 tick rates strictly decrease; the settle has 3 clacks; clockTick speeds up in the last 3 s', () => {
  const rates = []; for (let i = 0; i < 14; i++) rates.push(SY.voices('dieTick', { i, army: 'maurya' })[0][3]);
  for (let i = 1; i < 14; i++) assert.ok(rates[i] < rates[i - 1], 'tick ' + i);
  assert.equal(SY.voices('dieSettle', {}).filter(v => v[0] === 'dieClack').length, 3);
  assert.ok(SY.voices('clockTick', { last: true })[0][3] > SY.voices('clockTick', {})[0][3]);
  assert.ok(SY.voices('timeUp', { armies: ['tokugawa', 'maurya'] }).some(v => v[0] === 'conch'));
  assert.ok(SY.voices('timeUp', { armies: ['tokugawa', 'china'] }).some(v => v[0] === 'shaku'));
  assert.equal(AU.play('charge', { loop: true }), 0, 'Node: silent no-op');
});

test('audio V4: dieThrow {role} and tapReady render finite, peak ≤ .9; the defender die sounds lower; graze soft / heavy heavier', () => {
  ['tokugawa', 'maurya'].forEach(army => ['dieThrow', 'tapReady'].forEach(c => {
    [{ army }, { army, role: 'def' }].forEach(o => {
      const x = SY.renderCue(c, o, SR), p = peak(x);
      assert.ok(x.every(Number.isFinite), c + ' finite');
      assert.ok(p > 0.02 && p <= 0.9, army + ' ' + c + ' peak ' + p);
    });
  }));
  assert.ok(AU.cues().indexOf('dieThrow') >= 0 && AU.cues().indexOf('tapReady') >= 0);
  const att = SY.voices('dieTick', { i: 3 }), def = SY.voices('dieTick', { i: 3, role: 'def' });
  assert.ok(Math.abs(def[0][3] / att[0][3] - Math.pow(2, -3 / 12)) < 1e-9, 'def die −3 semitones');
  assert.ok(peak(SY.renderCue('hit', { soft: true }, SR)) < peak(SY.renderCue('hit', {}, SR)), 'graze is softer');
  assert.ok(SY.voices('hit', { heavy: true }).length > SY.voices('hit', {}).length, 'heavy blow layers a second impact');
});

// ---------------------------------------------------------------- V41 (N3): the v2 battle sounds are back
test('audio V41: hit / clash / miss / crit / ko / armour / victory are the v2 mix (Cries Off): no impactBody / woundDrip / whoosh layers', () => {
  const path = require.resolve('../js/audio.js'), keep = require.cache[path];
  delete require.cache[path];
  assert.equal(require('../js/audio.js').audio.criesOn(), false, 'battle cries default Off in a fresh runtime');
  require.cache[path] = keep;
  AU.setCries(false);
  const V2 = {      // the v2 (879e9e8) voice lists: [prim, t, gain, rate]
    tokugawa: { hit: [['taikoBig', 0, 1, 1]], clash: [['steel', 0, 1, 1], ['steel', 0.06, 0.8, 1.03]], miss: [['shaku', 0, 1, 1]], armour: [['gong', 0, 1, 1]] },
    maurya: { hit: [['tablaDha', 0, 1, 1]], clash: [['manjira', 0, 1, 1], ['manjira', 0.05, 0.8, 1.04]], miss: [['bansuri', 0, 1, 1]], armour: [['ghanta', 0, 1, 1], ['gong', 0, 0.35, 1.12]] }
  };
  ['tokugawa', 'maurya'].forEach(army => {
    Object.keys(V2[army]).forEach(c => assert.deepEqual(SY.voices(c, { army, victim: 'tokugawa.P1' }), V2[army][c], army + ' ' + c));
    ['hit', 'clash', 'miss', 'crit', 'ko', 'victory'].forEach(c => {
      const names = SY.voices(c, { army, victim: 'tokugawa.P1', voice: 'tokugawa.K' }).map(v => v[0]);
      assert.ok(!names.some(n => /^(impactBody|woundDrip|whoosh|grunt:|cry:)/.test(n)), army + ' ' + c + ': ' + names);
      const x = SY.renderCue(c, { army, victim: 'tokugawa.P1' }, SR), p = peak(x);
      assert.ok(x.every(Number.isFinite) && p > 0.1 && p <= 1.0, army + ' ' + c + ' peak ' + p + ' (no clipping)');
    });
  });
  assert.equal(SY.voices('crit', { army: 'maurya' })[0][0], 'conch');
  assert.equal(SY.voices('crit', { army: 'tokugawa' }).filter(v => v[0] === 'koto').length, 6, 'the v2 koto run');
  // graze / heavy keep the v2 drum (softer / a second, lower drum)
  assert.equal(SY.voices('hit', { army: 'tokugawa', soft: true })[0][0], 'taikoBig');
  assert.deepEqual(SY.voices('hit', { army: 'maurya', heavy: true }).map(v => v[0]), ['tablaDha', 'bayan']);
  // backfire's hurt: a soft drum while cries are Off, the character's grunt when On
  assert.ok(/^(taikoDon|bayan)$/.test(SY.voices('hurt', { army: 'maurya', voice: 'maurya.P1' })[0][0]));
  AU.setCries(true);
  assert.ok(SY.voices('hit', { army: 'tokugawa', victim: 'tokugawa.P1' }).some(v => /^grunt:/.test(v[0])), 'Cries On: victim grunt');
  assert.ok(/^grunt:/.test(SY.voices('hurt', { voice: 'maurya.P1' })[0][0]));
  AU.setCries(false);
  assert.equal(AU.play('cryWin', { voice: 'tokugawa.K' }), 0);
});

test('audio V41: dice / TAP cues are quieter than the impacts (≤ −3 dBFS peak, RMS well under the hit)', () => {
  const rms = x => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); };
  ['tokugawa', 'maurya'].forEach(army => {
    const hit = rms(SY.renderCue('hit', { army }, SR));
    [['dieTick', { i: 2 }], ['dieClack', { k: 0 }], ['dieSettle', {}], ['dieThrow', {}], ['dieTeeter', {}], ['dieTip', {}], ['tapReady', {}]].forEach(([c, o]) => {
      const x = SY.renderCue(c, Object.assign({ army }, o), SR), p = peak(x);
      assert.ok(p <= 0.75, army + ' ' + c + ' peak ' + p);
      assert.ok(rms(x) < hit * 0.6, army + ' ' + c + ' louder than a hit');
    });
  });
});
