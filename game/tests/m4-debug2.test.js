/* m4-debug2.test.js — V4 debug round 2 (verifier's second pass): the wheel hint wraps inside its pill, the quip lane never
   sits across both faces on short phones (the fighters step down into the free band over the V4 wheels), V3's dice battles
   and recruit rolls read like a blow (8–12 s), and «+1 taken» flies on the board after the window, not across the word. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
require('./load.js');
const FX = require('../js/ui-fx.js').fx;
const src = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('m4 debug2 1: the attack-wheel hint wraps inside its capped pill (board.css sets nowrap on every .hold-hint)', () => {
  const css = src('css/m3.css');
  const at = css.indexOf('.cine-v4.has-wheel .hold-zone:has(.wheel-btn) .hold-hint{'), rule = at >= 0 ? css.slice(at, css.indexOf('}', at)) : null;
  assert.ok(rule, 'the wheel hint rule');
  assert.match(rule, /max-width:min\(320px, 92vw\)/);
  assert.match(rule, /white-space:normal/, 'the capped hint must be allowed to wrap');
});

test('m4 debug2 2: V3 dice battles keep their own TAP times — the word (R) reads ≥ 2.5 s before TAP in every group', () => {
  const T = FX.timeline('minor', 'normal');
  assert.ok(!T.m3, 'the default V3 pace is not the 2.8 s fastBattle window');
  ['minor', 'wound', 'ko'].forEach((g) => {
    const P = FX.m3Pace(FX.timeline(g, 'normal'));
    assert.ok(P.tap - P.R >= 2500, g + ': ' + (P.tap - P.R) + ' ms of result before TAP');
    assert.ok(P.tap >= FX.timeline(g, 'normal').tap, g + ': never shorter than the V5 table');
    // AI blow: aim beat + throw-to-TAP + the auto close + fade ≥ 8 s, ≤ 12 s
    const total = FX.M3_READ.aim + P.tap + FX.M3_READ.tap + P.fade;
    assert.ok(total >= 8000 && total <= 12000, g + ': ' + total + ' ms');
  });
  const F = FX.m3Pace(FX.timeline('minor', 'fast'));
  assert.ok(F.tap < FX.m3Pace(FX.timeline('minor', 'normal')).tap, 'Fast stays faster');
  const fx = src('js/ui-fx.js');
  assert.match(fx, /if \(m3w && !w4 && !TT\.m3 && !TT\.rm\) TT = m3Pace\(TT\)/, 'the V3 battle uses it');
});

test('m4 debug2 3: the recruit roll uses the blow\'s beats, waits for the result read, and fades out', () => {
  const fx = src('js/ui-fx.js');
  const body = fx.slice(fx.indexOf('function minorRoll4('), fx.indexOf('function superRow('));
  assert.match(body, /if \(m3p\) TT = m3Pace\(TT\)/);
  assert.match(body, /tClose = m3p \? TT\.tap \+ M3_TAP_READ/, 'auto close M3_TAP_READ after TAP');
  assert.match(body, /M3_MIN_READ/, 'a tap closes only after the result has read');
  assert.match(body, /C\.setPhase\('out'\)/, 'an out phase, like a blow');
  assert.match(fx, /wait\(\(C\.mechM3 \? M3_AI_AIM : 420\) \* k\)/, 'the AI aim beat before the roll');
  // AI recruit: aim + throw-to-TAP + auto close ≥ 8 s
  const P = FX.m3Pace(FX.timeline('minor', 'normal'));
  assert.ok(FX.M3_READ.aim + P.tap + FX.M3_READ.tap >= 7900);
});

test('m4 debug2 4: «+1 taken» is flown on the board after the window (ui-m3 post), not inside the battle stage', () => {
  const fx = src('js/ui-fx.js'), m3 = src('js/ui-m3.js');
  assert.ok(!/flyer\(T\('m3\.kill\.plus'\)/.test(fx), 'no kill flyer under the full-screen stage');
  assert.match(m3, /case 'death':[\s\S]{0,300}killFly\(ev/);
  assert.match(m3, /function killFly\(ev, i\)[\s\S]{0,600}sqClientRect\(ev\.sq\)[\s\S]{0,300}T\('m3\.kill\.plus'\)/);
  assert.match(m3, /scoreEl: scoreElOf/);
});

test('m4 debug2 5: the quip lane — phones hang the bubble from whichever lane edge hides less face; V4 fighters step down', () => {
  const fx = src('js/ui-fx.js');
  const m = fx.slice(fx.indexOf('function measure(C)'), fx.indexOf('function placeWord(C)'));
  assert.match(m, /Q_HEADROOM = 0\.06/);
  assert.match(m, /getComputedStyle\(C\.tray\)\.visibility !== 'hidden'/, 'only where no dice tray stands under the fighters');
  assert.match(m, /g\.hz\[1\] - Q_FREE - feet0/, 'bounded by the band over the wheels');
  const q = fx.slice(fx.indexOf('function quip(C, who, kind, o)'), fx.indexOf('function quipHide('));
  assert.match(q, /inter\(b, fa\) \+ inter\(b, fd\)/, 'the face boxes decide');
});
