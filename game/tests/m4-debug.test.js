/* m4-debug.test.js — V4 "Wheels" debug round (owner: «торопите бой, не показываете бойца, колесо работает неправильно,
   считаете неправильно — считайте число побеждённых фигур»). Pure parts of the battle window + the engine facts it reads. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const FX = require('../js/ui-fx.js').fx;
const E = BC.engine, CM4 = BC.data.COMBAT_M4;
const H = require('./m3-helpers.js');
const mk4 = (setup, extra) => H.mk(setup, Object.assign({ mech: 'v4' }, extra || {}));
const duel = (p1, p2) => mk4({ p1: [{ sq: 'e1', cls: 'K' }, Object.assign({ sq: 'd4', cls: 'N' }, p1 || {})], p2: [{ sq: 'e8', cls: 'K' }, Object.assign({ sq: 'e6', cls: 'N' }, p2 || {})] });

const tl = (key, l) => { const l0 = BC.i18n.lang(); try { BC.i18n.setLang(l); return BC.t(key); } finally { BC.i18n.setLang(l0); } };
/** every attack × defence pair, run through the engine with the stops at the sectors' middles */
function allPairs(prep) {
  const out = [];
  const W = E.m3.wheels(duel(), 'd4', 'e6');
  W.att.list.forEach(A => W.def.list.forEach(Dd => {
    const s = duel(); if (prep) prep(s);
    const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', wheel: { a: A.mid, d: Dd.mid } });
    out.push({ A: A.id, D: Dd.id, ev: r.events.find(e => e.t === 'combat'), r });
  }));
  return out;
}

test('m4 debug 1: a V4 battle is never drawn as a dice "trade / even throws" (margin is always 0 without dice)', () => {
  const pairs = allPairs();
  assert.equal(pairs.length, 12);
  pairs.forEach(p => {
    assert.ok(p.ev && p.ev.m4, 'a V4 combat event');
    assert.equal(p.ev.margin, 0, 'no dice → margin 0 (this used to read as "equal throws")');
    assert.equal(FX.tradeOf(p.ev), p.ev.dmgAtt && p.ev.dmgDef ? 'both' : null, p.A + ' vs ' + p.D);
  });
  // V1–V3 dice events keep their trade reading
  assert.equal(FX.tradeOf({ margin: 0, band: 'graze', kind: 'wound', faces: [9, 9] }), 'even');
});

test('m4 debug 2: the result word comes from the wheels (and the HP): a lethal wound is a K.O., blocked is BLOCKED, not MISS', () => {
  allPairs().forEach(p => {
    const key = FX.m4Key(p.ev);
    assert.equal(key, p.ev.killedDef ? 'ko' : (p.ev.killedAtt ? 'counter' : CM4.MATRIX[p.A][p.D]));
  });
  // a 1-HP defender dies on a matrix "wound": the window says K.O., the line says «wound → K.O.»
  const s = duel(); s.board[H.idx('e6')].hp = 1;
  const W = E.m3.wheels(s, 'd4', 'e6'), fa = W.att.list.find(x => x.id === 'feint').mid, fd = W.def.list.find(x => x.id === 'block').mid;
  const ev = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', wheel: { a: fa, d: fd } }).events.find(e => e.t === 'combat');
  assert.equal(ev.m4.res, 'wound'); assert.ok(ev.killedDef);
  assert.equal(FX.m4Key(ev), 'ko');
  assert.equal(FX.m4LineKey(ev), 'wh.r.woundKo');
  assert.equal(tl('wh.r.woundKo', 'en'), 'wound → K.O.');
  const blocked = { m4: { atk: 'slash', dfn: 'block', res: 'blocked' }, band: 'miss', killedDef: false, killedAtt: false };
  assert.equal(FX.m4Key(blocked), 'blocked', 'the dice band says miss — the window must not');
  // every result word exists in EN and RU, and the RU strike names fit the wheel (short words)
  ['ko', 'wound', 'miss', 'blocked', 'counter'].forEach(k => {
    ['en', 'ru'].forEach(l => { const t = tl('wh.word.' + k, l); assert.ok(t && t !== 'wh.word.' + k, k + ' ' + l); });
  });
  ['crush', 'slash', 'feint', 'special', 'block', 'dodge', 'parry', 'open'].forEach(k => assert.ok(tl('wh.' + k, 'ru').length <= 6, k + ' fits the wheel'));
  assert.notEqual(tl('wh.crush', 'ru').toUpperCase() + '!', tl('fx.word.crit', 'ru'), 'the Crush sector is not the crit word any more');
});

test('m4 debug 3: the V4 timeline has no hidden dice — the matrix line ≤ 0.5 s after the stop, the result ≤ 1.2 s, read ≥ 1.4 s', () => {
  [1, 0.5].forEach(k => ['minor', 'wound', 'ko'].forEach(g => {
    const t = FX.timeline4(g, false, k);
    assert.ok(t.cmp <= 500 && t.R <= 1200, g);
    assert.ok(t.tap - t.R >= 1100, g + ': the result is read before TAP (Fast trims to 80 % at most)');
    assert.equal(t.A, 0); assert.equal(t.D, 0);
    if (k === 1) assert.ok(t.tap - t.R >= 1400, g);
  }));
  // with the 2 s auto close, the result is on screen ≥ 1.5 s before the window closes, at every speed
  assert.ok(FX.M3_READ.tap >= 2000 && FX.M3_READ.min >= 1500 && FX.M3_READ.skip >= 600);
  assert.ok(FX.M3_READ.aim >= 800, 'the AI aim beat is readable before the dice fly (it was capped at 0.25 s)');
});

test('m4 debug 4: the wheel brake starts at the spin speed (no lurch), coasts ~¼ turn, and labels never read upside down', () => {
  const W = FX.WHEEL;
  [W.lap, W.defLap].forEach(lap => {
    [0, 0.5, 0.999].forEach(r => {
      const d = FX.brakeDelta(W.brakeMs, lap, r), v0 = 3 * d / W.brakeMs, spin = 1 / lap;   // cubic ease-out: start speed 3Δ/T
      assert.ok(v0 >= spin * 0.84 && v0 <= spin * 1.16, 'the stop starts at the free-spin speed (±15 %), was 6–10× faster');
      assert.ok(d > 0.15 && d < 0.45, 'a visible coast, not a 0.06-turn freeze');
    });
  });
  assert.ok(W.minSpin >= 600, 'no tap is taken before the wheel has really spun');
  assert.ok(W.edge >= 0.015, 'a stop never sits on a sector seam under the pointer tip');
  assert.ok(W.aiWait[0] + W.brakeMs >= 1500 && W.aiWait[1] + W.brakeMs <= 2600, 'the AI defence wheel visibly spins ~1.5–2.5 s');
  // reading direction of a radial label at screen angle t (clockwise from 12): outward unless flipped
  for (let i = 0; i < 360; i++) {
    const t = i / 360, a = t * 2 * Math.PI, fl = FX.wheelFlip(t);
    const dx = (fl ? -1 : 1) * Math.sin(a), dy = (fl ? 1 : -1) * Math.cos(a);   // screen y grows downward
    assert.ok(dx > -0.45 || (Math.abs(dx) < 0.45 && dy < 0), 'label at ' + i + '° reads left-to-right or upward');
    assert.ok(!(dx < -0.2 && dy > 0.2), 'never upside down at ' + i + '°');
  }
});

test('m4 debug 5: the score is the number of enemy pieces taken — the log says "+1 taken", not material points', () => {
  const s = duel(); s.board[H.idx('e6')].hp = 1;
  const W = E.m3.wheels(s, 'd4', 'e6'), fa = W.att.list.find(x => x.id === 'crush').mid, fd = W.def.list.find(x => x.id === 'open').mid;
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', wheel: { a: fa, d: fd } });
  assert.ok(r.events.some(e => e.t === 'death'));
  const line = r.state.log.filter(x => x.kind === 'death').slice(-1)[0];
  assert.match(line.text, /\(\+1 taken\)/);
  assert.doesNotMatch(line.text, /pts/);
  const sc = E.m3.score(r.state);
  assert.equal(sc.p1.total, 1, 'one knight taken = 1, not its 3 material points'); assert.equal(sc.p1.kills, 1); assert.equal(sc.p1.value, 3);
});
