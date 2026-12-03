/* v5-battle.test.js — the V5 battle window's pure parts (owner V5: quips, dice clarity, elixir + supers in battle):
 * the stretched timeline and the reroll beat that keeps the TAP time, the super row's % (exact from engine odds), the VFX map
 * covering every SUPER_VFX id, the sprite hook, the quip speaker lookup, the new strings and the super sounds. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const FX = require('../js/ui-fx.js').fx;
const D20 = require('../js/d20.js').d20;
const L = require('../js/data-lines.js').lines;
const AU = require('../js/audio.js').audio;
const E = BC.engine, D = BC.data, I = BC.i18n;
const LATIN = /[A-Za-z]/;

function duel(persona, el1, el2) {
  return E.newMatch({ board: 'sekigahara8', tier: 'v4', seed: 41, clock: { ms: D.MATCH_MS }, elixirStart: { p1: el1, p2: el2 },
    setup: { p1: [{ sq: 'd4', cls: persona.split('.')[1].replace(/\d+$/, ''), persona }, { sq: 'a1', cls: 'K' }], p2: [{ sq: 'e5', cls: 'P' }, { sq: 'h8', cls: 'K' }] } });
}

test('v5-battle 1 (V53): the dice spin ~2 s with a read beat (the V5 pace the owner liked), K.O. TAP ≤ 5.5 s at Normal', () => {
  const n = FX.timeline('ko', 'normal');
  assert.ok(n.cmp <= 2100 && n.D >= 1800, 'both dice land, compared within 2.1 s');
  assert.ok(n.R - n.cmp >= 150, 'zones + margin flyer get their own beat');
  assert.ok(n.tap <= 5500, 'K.O. TAP ≤ 5.5 s at Normal');
  const f = FX.timeline('ko', 'fast');
  assert.equal(f.tap, Math.round(n.tap / 2));
  assert.ok(f.cmp <= 1100);
  assert.ok(FX.timeline('ko', 'turbo').tap <= 700);
  assert.ok(FX.timeline('ko', 'rm').tap <= 3000);
});

test('v5-battle 2 (V52): a rerolled throw keeps the TAP time — first faces land rerollCut early, the re-tumble ends at D', () => {
  [['normal', 1], ['fast', 0.5]].forEach(([sp, k]) => {
    const t = FX.timeline('minor', sp), cut = Math.round(t.rerollCut);
    assert.equal(D20.timing2('att', k, false, -Math.round(t.rerollCut / k)).land, t.A - cut, sp + ' first attacker face');
    assert.equal(t.dStart - cut + D20.timing2('def', k, false, -Math.round(t.rerollCut / k)).land, t.D - t.reroll, sp + ' first defender face lands at D − reroll');
    assert.equal(D20.timing2('def', k, false, Math.round(t.rerollExtra / k)).land, t.reroll, sp + ' the re-tumble lands exactly at D');
  });
  const rm = FX.timeline('minor', 'rm');
  assert.equal(rm.reroll, 300, 'reduced motion: the reroll adds a 300 ms snap');
  assert.equal(D20.timing2('att', 1, true, -200).land, rm.A, 'reduced motion ignores the extra spin');
});

test('v5-battle 3: the super row % is exact — every option\'s headline = engine odds with that option', () => {
  ['tokugawa.P1', 'tokugawa.Q', 'tokugawa.N2', 'tokugawa.B2', 'tokugawa.R2'].forEach(rid => {
    const s = duel(rid, 5, 0);
    const ops = E.supersFor(s, 'd4', 'e5', {});
    assert.ok(ops && ops.length >= 2, rid + ' has options');
    ops.forEach(op => {
      const o = E.odds(s, 'd4', 'e5', { super: op.slot === 'hero', special: op.slot === 'charge' });
      assert.deepEqual(FX.headOf(op.odds), FX.headOf(o), rid + ' ' + op.slot);
      if (op.slot === 'hero') assert.ok(op.vfx && FX.VFX_KIND[op.vfx], rid + ' super has a VFX kind');
    });
    // a super changes the total by its declared amount (never a die face): the readout's ⚡ part = the super's own line
    const hero = ops.find(op => op.slot === 'hero');
    const plain = E.odds(s, 'd4', 'e5', {}), sup = E.odds(s, 'd4', 'e5', { super: true });
    assert.equal(sup.atk.mod - plain.atk.mod, FX.supAimOf(sup.atk.lines), rid + ' ⚡ = the super line (' + hero.type + ')');
  });
});

test('v5-battle 4: unaffordable supers are flagged with what is missing (buttons grey out, the tip says how much)', () => {
  const s = duel('tokugawa.P1', 1, 0);
  s.players.p1.elixir = 1;
  const ops = E.supersFor(s, 'd4', 'e5', {});
  const hero = ops.find(op => op.slot === 'hero'), ch = ops.find(op => op.slot === 'charge');
  assert.equal(hero.affordable, false); assert.equal(hero.missing, hero.cost - 1);
  assert.equal(ch.affordable, false, '«Натиск» is hidden from the row when it cannot be paid');
  assert.equal(ops.find(op => op.slot === 'plain').affordable, true);
});

test('v5-battle 5: every SUPER_VFX id has a VFX kind and a procedural stand-in; the sprite hook is declared, not probed', () => {
  D.SUPER_VFX.forEach(id => {
    assert.ok(['proj', 'area', 'slash'].includes(FX.VFX_KIND[id]), id + ' kind');
    assert.ok(Array.isArray(FX.VFX_ART[id]) && /<(path|circle|ellipse)/.test(FX.VFX_ART[id][1]), id + ' art');
  });
  const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'vfx', 'sprites.js'), 'utf8');
  assert.match(src, /BC\.VFX_SPRITES\s*=\s*\[/);
  const g = global.BC; global.BC = { VFX_SPRITES: [] };
  try {
    assert.equal(FX.vfxSprite('fx_dragon'), false);
    global.BC.VFX_SPRITES.push('fx_dragon');
  } finally { global.BC = g; }
});

test('v5-battle 6: quips find the speaker by roster id (army.slot) and every kind has a line in EN and RU', () => {
  assert.deepEqual(FX.armySlot({ rid: 'tokugawa.Q', army: 'tokugawa', cls: 'Q' }), { army: 'tokugawa', slot: 'Q' });
  assert.deepEqual(FX.armySlot({ army: 'maurya', cls: 'N' }), { army: 'maurya', slot: 'N' });
  const s = duel('tokugawa.Q', 5, 5);
  s.board.filter(Boolean).forEach(p => {
    const as = FX.armySlot(p);
    ['pre', 'preDef', 'win', 'lose'].forEach(kind => {
      const en = L.pick(as.army, as.slot, kind, 'seed', 'en'), ru = L.pick(as.army, as.slot, kind, 'seed', 'ru');
      assert.ok(en && ru, p.rid + ' ' + kind);
      assert.ok(!LATIN.test(ru), p.rid + ' RU ' + kind + ': ' + ru);
    });
  });
});

test('v5-battle 7: bubble geometry — a rect test that never lets a quip box touch a fighter box', () => {
  const fig = [100, 200, 200, 400];
  assert.equal(FX.hitRect([90, 150, 210, 198], fig, 2), false, 'above the head');
  assert.equal(FX.hitRect([90, 150, 210, 230], fig, 2), true, 'over the face');
  assert.equal(FX.hitRect([90, 402, 210, 450], fig, 2), false, 'under the feet');
});

test('v5-battle 8: strings — zone words, HP cost, super row; RU has no Latin letters', () => {
  const keys = ['v5b.att.ko', 'v5b.att.wound', 'v5b.att.none', 'v5b.att.backfire', 'v5b.def.ko', 'v5b.def.wound', 'v5b.def.none', 'v5b.def.backfire',
    'v5b.hp', 'v5b.noDmg', 'v5b.armour', 'sup.plain', 'sup.row', 'sup.need', 'sup.again', 'sup.heal', 'sup.splash', 'sup.stunned', 'fx.elixir'];
  keys.forEach(k => {
    assert.ok(I.DICT.en[k] && I.DICT.ru[k], k);
    assert.ok(!LATIN.test(String(I.DICT.ru[k]).replace(/\{\w+\}/g, '')), 'Latin in RU ' + k);
  });
  assert.equal(I.DICT.ru['v5b.def.ko'], 'Сражён'); assert.equal(I.DICT.ru['v5b.def.wound'], 'Ранение'); assert.equal(I.DICT.ru['v5b.att.none'], 'Промах');
});

test('v5-battle 9: super sounds — elixir drop, arm by type family, VFX by kind; finite, unclipped', () => {
  const have = AU.cues();
  ['elixir', 'superArm', 'superFx'].forEach(c => assert.ok(have.includes(c), c));
  const SY = AU.synth, SR = 22050;
  const cases = [['elixir', { k: 0 }], ['elixir', { k: 4 }], ['superFx', { kind: 'proj' }], ['superFx', { kind: 'area', army: 'maurya' }], ['superFx', { kind: 'slash' }]];
  D.SUPER_TYPES && Object.keys(D.SUPER_TYPES).forEach(t => cases.push(['superArm', { type: t }], ['superArm', { type: t, army: 'maurya' }]));
  ['charge', 'reroll'].forEach(t => cases.push(['superArm', { type: t }]));
  cases.forEach(([c, o]) => {
    assert.ok(SY.voices(c, o).length > 0, c + ' ' + JSON.stringify(o));
    const x = SY.renderCue(c, o, SR);
    let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); assert.ok(a < Infinity); if (a > m) m = a; }
    assert.ok(m <= 0.95, c + ' peak ' + m);
  });
  assert.notDeepEqual(SY.voices('superArm', { type: 'ward' }).map(v => v[0]), SY.voices('superArm', { type: 'aim' }).map(v => v[0]));
});
