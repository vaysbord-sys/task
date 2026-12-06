/* v5-fx-field.test.js — V5 fights on the board (js/ui-field.js, BC.field): the pure parts — the beat tables (rt inside the
   sim lock, Classic × speed, reduced motion, compact), dice placement with no overlap, the quip gate (≤ 2, 700 ms gap, 6 s per
   piece, priority, wait for the dice), the banner queue (one at a time, priority, ≤ 1.5 s wait, King falls always), the shake
   and sound gates, norm() over real engine fights and a stub real-time event stream, every API a no-op without a DOM, and the
   ff.* strings (RU without Latin letters). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = Object.assign({}, require('./load.js'));      // a private namespace: the suite shares one process (tests/index.js)
Object.assign(BC, require('../js/data-generals.js'));
Object.assign(BC, require('../js/data-v3.js'));
BC.audio = require('../js/audio.js').audio;
const F = (function () {
  const p = require.resolve('../js/ui-field.js'), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BC;
  try { return require('../js/ui-field.js').field; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
})();
const H = require('./m3-helpers.js');
const E = BC.engine, X = F._;
const I = BC.i18n;

test('fx-field 1: the real-time timeline ends inside the sim lock (D.RT_V5.FIGHT.ms, else 1200) in every variant; impact before result', () => {
  const lock = X.lockMs();
  assert.ok(lock >= 1000 && lock <= 3000, 'lock ' + lock);
  [lock, 1200, 2400].forEach(L => [[false, false], [true, false], [false, true]].forEach(([rm, cp]) => {
    const t = X.timeline('rt', rm, cp, L === lock ? undefined : L);
    assert.equal(t.mode, 'rt'); assert.equal(t.lock, L);
    Object.keys(t).forEach(k => { if (typeof t[k] === 'number' && k !== 'lock') assert.ok(t[k] <= L, 'rt ' + k + ' = ' + t[k] + ' (lock ' + L + ', rm ' + rm + ', compact ' + cp + ')'); });
    assert.ok(t.end <= L);
    assert.ok(t.impact <= t.result && t.result <= t.end, 'impact → result → end');
    assert.ok(t.totals >= t.faces, 'totals after the faces');
  }));
  // the table itself is never mutated by a variant (V5b: written for the doubled 2400 ms lock, scaled to the live one)
  assert.equal(X.RT_T.tumble, 780); assert.equal(X.RT_T.end, 2400); assert.equal(X.RT_BASE, 2400);
});

test('fx-field 2: the Classic beats (V5b ×1.5) — tumble 0–1350, totals + chips 1350–1650 (chips 1.8 s), lunge 1650, impact 1800, move-in 2850–3090', () => {
  const t = X.timeline('classic');
  assert.equal(t.tumble, 1350); assert.equal(t.faces, 1350);
  assert.ok(t.totals >= 1350 && t.totals <= 1650, 'totals in 1350–1650');
  assert.equal(t.chipsMs, 1800);
  assert.equal(t.lunge, 1650); assert.equal(t.impact, 1800);
  assert.ok(t.result > t.impact && t.result <= 2850);
  assert.equal(t.hop, 2850); assert.equal(t.end, 3090);
  // reduced motion: faces at once, totals at 150, no lunge / hit-stop, the result at 250
  const r = X.timeline('classic', true);
  assert.equal(r.tumble, 0); assert.equal(r.faces, 0); assert.equal(r.totals, 150); assert.equal(r.lunge, null); assert.equal(r.stop, 0);
  assert.equal(r.result, 250); assert.ok(r.end < t.end);
  const rr = X.timeline('rt', true, false, 2400);
  assert.equal(rr.end, 2400, 'reduced motion never changes the real-time lock');
  assert.equal(X.timeline('rt', true).end, X.lockMs());
  // compact: no tumble, the faces at 0, the totals soon after
  const c = X.timeline('rt', false, true, 2400);
  assert.equal(c.tumble, 0); assert.equal(c.faces, 0); assert.equal(c.totals, 300); assert.equal(c.compact, true);
  assert.equal(X.timeline('classic', false, true).totals, 200);
});

test('fx-field 3: compact mode starts when more than 3 fight visuals are live; pools hold 8 dice, 6 words, 4 puffs', () => {
  assert.equal(X.isCompact(0), false); assert.equal(X.isCompact(2), false);
  assert.equal(X.isCompact(3), true, 'the 4th live fight goes compact'); assert.equal(X.isCompact(7), true);
  assert.deepEqual(X.POOL_MAX, { die: 8, word: 6, puff: 4 });
});

test('fx-field 4: placeDice — dice never overlap: sideways ±0.3 sq first, then stacked 26 px (down on the top row); clamped to the board', () => {
  const sq = 48, size = 30, o = { sq, size, W: sq * 8 };
  const over = (a, b) => Math.abs(a.x - b.x) < size && Math.abs(a.y - b.y) < size;
  // four fights all wanting the same spot
  let active = [];
  for (let n = 0; n < 4; n++) {
    const p = X.placeDice([{ x: 120, y: 100 }, { x: 168, y: 100 }], active, o);
    active = active.concat(p);
  }
  for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) assert.ok(!over(active[i], active[j]), 'dice ' + i + ' and ' + j + ' overlap');
  // the first die sits exactly where it was asked
  assert.deepEqual(X.placeDice([{ x: 120, y: 100 }], [], o)[0], { x: 120, y: 100 });
  // a partly crowded spot: tries sideways (±0.3 sq) before stacking
  const side = X.placeDice([{ x: 120, y: 100 }], [{ x: 100, y: 100 }], o)[0];
  assert.deepEqual(side, { x: Math.round(120 + sq * 0.3), y: 100 });
  // the very same spot: sideways is not enough, so it stacks up by 26 px steps
  const up = X.placeDice([{ x: 120, y: 100 }], [{ x: 120, y: 100 }], o)[0];
  assert.ok(up.y < 100 && (100 - up.y) % 26 === 0, 'stacked up: ' + JSON.stringify(up));
  // top row: stacks downward (into the board), never up off it
  const top = X.placeDice([{ x: 120, y: 10, top: true }], [{ x: 120, y: 10 }, { x: 106, y: 10 }, { x: 134, y: 10 }], o)[0];
  assert.ok(top.y > 10, 'top row stacks down');
  // clamped inside the board width
  const edge = X.placeDice([{ x: 2, y: 100 }], [], o)[0];
  assert.ok(edge.x >= size / 2 && edge.x <= o.W - size / 2);
});

test('fx-field 5: quipGate — ≤ 2 live, one per piece, 700 ms between, 6 s per piece, waits for the dice (≤ 1 s), priority replaces', () => {
  const Q = X.QUIP;
  assert.deepEqual([Q.cap, Q.gap, Q.cool, Q.stale], [2, 700, 6000, 1000]);
  const st = { live: [], lastAt: null, cool: {} };
  assert.deepEqual(X.quipGate(1000, st, { pieceId: 'a', pri: 2 }), { ok: true });
  st.live.push({ pieceId: 'a', pri: 2, until: 3000 }); st.lastAt = 1000; st.cool.a = 1000;
  assert.equal(X.quipGate(1300, st, { pieceId: 'b', pri: 2 }).why, 'gap', '700 ms between bubbles');
  assert.equal(X.quipGate(1800, st, { pieceId: 'a', pri: 2 }).why, 'piece', 'one bubble per piece');
  assert.ok(X.quipGate(1800, st, { pieceId: 'b', pri: 1 }).ok);
  st.live.push({ pieceId: 'b', pri: 1, until: 3500 }); st.lastAt = 1800; st.cool.b = 1800;
  // cap 2: a lower / equal priority is dropped, a higher one replaces the lowest live bubble
  assert.equal(X.quipGate(2600, st, { pieceId: 'c', pri: 1 }).why, 'cap');
  assert.deepEqual(X.quipGate(2600, st, { pieceId: 'c', pri: 3 }), { ok: true, replace: 'b' });
  // the 6 s per-piece cooldown (after the bubble is gone)
  const st2 = { live: [], lastAt: 0, cool: { a: 0 } };
  assert.equal(X.quipGate(5000, st2, { pieceId: 'a', pri: 2 }).why, 'cool');
  assert.ok(X.quipGate(6100, st2, { pieceId: 'a', pri: 2 }).ok);
  // a King skips the gap and the cooldown (but still one per piece and the dice wait)
  assert.ok(X.quipGate(100, { live: [], lastAt: 50, cool: { k: 50 } }, { pieceId: 'k', pri: 4 }).ok);
  // the speaker's dice tumble: wait, then drop once older than 1 s
  assert.deepEqual(X.quipGate(1500, st2, { pieceId: 'z', pri: 2, diceUp: true, born: 1000 }), { ok: false, wait: true, why: 'dice' });
  assert.equal(X.quipGate(2100, st2, { pieceId: 'z', pri: 2, diceUp: true, born: 1000 }).why, 'stale');
  // expired bubbles do not count
  assert.ok(X.quipGate(9000, { live: [{ pieceId: 'a', pri: 4, until: 8000 }, { pieceId: 'b', pri: 4, until: 8000 }], lastAt: 7000, cool: {} }, { pieceId: 'c', pri: 1 }).ok);
});

test('fx-field 6: quipPri — King 4 > Queen / named hero 3 > own piece 2 > enemy 1', () => {
  assert.equal(X.quipPri({ cls: 'K', side: 'p2' }, 'p1'), 4);
  assert.equal(X.quipPri({ cls: 'Q', side: 'p2' }, 'p1'), 3);
  assert.equal(X.quipPri({ cls: 'N', side: 'p2', fame: 1 }, 'p1'), 3);
  assert.equal(X.quipPri({ cls: 'P', side: 'p1' }, 'p1'), 2);
  assert.equal(X.quipPri({ cls: 'P', side: 'p2' }, 'p1'), 1);
  assert.equal(X.quipPri(null), 1);
});

test('fx-field 7: bannerQueue — one at a time; priority kingFalls > ot > double > super > streak; a lower one waits ≤ 1.5 s; King falls always shows', () => {
  const P = X.BANNER_PRI;
  assert.ok(P.kingFalls > P.ot && P.ot > P.double && P.double > P.super && P.super > P.streak2);
  const q = X.bannerQueue();
  assert.equal(q.push({ key: 'double' }, 0), 'show');
  assert.equal(q.push({ key: 'streak2' }, 100), 'queue');
  assert.equal(q.push({ key: 'super' }, 200), 'queue');
  assert.equal(q.push({ key: 'ot' }, 300), 'queue');
  assert.equal(q.size(), 3);
  let r = q.done(1000);
  assert.equal(r.next.key, 'ot', 'the highest waiting banner goes next'); assert.deepEqual(r.dropped, []);
  r = q.done(1700);
  assert.equal(r.next.key, 'super', 'super (born 200) still within 1.5 s');
  assert.deepEqual(r.dropped.map(x => x.key), ['streak2'], 'streak2 waited > 1.5 s: dropped');
  r = q.done(2800);
  assert.equal(r.next, null);
  // King falls cuts whatever is showing and never drops
  const k = X.bannerQueue();
  k.push({ key: 'double' }, 0);
  assert.equal(k.push({ key: 'kingFalls' }, 10), 'preempt');
  assert.equal(k.current().key, 'kingFalls');
  k.push({ key: 'kingFalls' }, 20);
  assert.equal(k.done(5000).next.key, 'kingFalls', 'a second King falls waits as long as it takes');
  assert.equal(k.clear().length, 0);
});

test('fx-field 8: the shake gate (≤ 1 per 300 ms, a stronger one may cut in) and the audio gate (60 ms / cue, 6 per 250 ms, dice 1 per 300 ms, result priority)', () => {
  const s = X.shakeGate();
  assert.deepEqual(s.req(2, 140, 0), { px: 2, ms: 140 });
  assert.equal(s.req(2, 140, 100), null);
  assert.deepEqual(s.req(4, 220, 150), { px: 4, ms: 220 }, 'a stronger shake wins inside the window');
  assert.equal(s.req(3, 140, 400), null);
  assert.ok(s.req(1, 140, 460));
  assert.equal(s.req(0, 100, 2000), null, 'zero px is no shake');
  const g = X.soundGate();
  assert.equal(g.ok('hit', 0), true); assert.equal(g.ok('hit', 30), false, 'same cue within 60 ms');
  assert.equal(g.ok('hit', 70), true);
  g.reset();
  assert.equal(g.ok('dieThrow', 0), true); assert.equal(g.ok('dieSettle', 200), false, 'dice cues ≤ 1 / 300 ms'); assert.equal(g.ok('dieSettle', 320), true);
  g.reset();
  let n = 0; ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'].forEach((c, i) => { if (g.ok(c, i * 10)) n++; });
  assert.equal(n, 6, '≤ 6 cues per 250 ms');
  g.reset();
  assert.equal(g.ok('ko', 0), true); assert.equal(g.ok('miss', 50), false, 'a lower result cue right after a K.O. is dropped');
  assert.equal(g.ok('peril', 60), true, 'a higher one still plays');
  assert.ok(X.streakRate(1) === 1 && X.streakRate(2) > 1 && X.streakRate(3) > X.streakRate(2));
});

function engineFights(n) {
  const out = [];
  for (let seed = 1; seed <= 8 && out.length < n; seed++) {
    let s = H.mk(null, { seed, mode: 'ai', ai: { p1: 'rookie', p2: 'rookie' } });
    for (let k = 0; k < 220 && !s.over && out.length < n; k++) {
      const a = BC.ai.choose(s, 'rookie', null, { deterministic: true });
      if (!a) break;
      const r = E.apply(s, Object.assign({ t: 900 * (k + 1) }, a));
      r.events.forEach(e => { if (e.t === 'combat' && e.faces) out.push({ ev: e, prev: s, state: r.state }); });
      s = r.state;
    }
  }
  return out;
}

test('fx-field 9: norm() over real V3 engine fights — totals, winner by outcome, margin, kinds, King blows, ids kept', () => {
  const fs = engineFights(40);
  assert.ok(fs.length >= 20, 'found ' + fs.length + ' fights');
  const kinds = {};
  fs.forEach(({ ev }) => {
    const f = X.norm(ev);
    assert.equal(f.attId, ev.attId); assert.equal(f.defId, ev.defId); assert.equal(f.from, ev.from); assert.equal(f.to, ev.to);
    assert.deepEqual(f.faces, ev.faces);
    assert.ok(f.totals && typeof f.totals.att === 'number' && typeof f.totals.def === 'number');
    assert.ok(['ko', 'wound', 'miss', 'backfire'].indexOf(f.kind) >= 0, 'kind ' + f.kind);
    // the glow follows the outcome: a landed blow (K.O. / wound) lights the attacker, a miss or a backfire the defender
    assert.equal(f.winner, f.kind === 'ko' || f.kind === 'wound' ? 'att' : 'def');
    assert.equal(f.hurt, f.kind === 'ko' || f.kind === 'wound' ? 'def' : f.kind === 'backfire' ? 'att' : null);
    assert.equal(f.margin, f.totals.att - f.totals.def);
    assert.equal(f.tie, f.totals.att === f.totals.def);
    if (f.kind === 'ko') assert.ok(ev.killedDef || ev.killedAtt);
    if (ev.defCls === 'K') { assert.equal(f.king, true); assert.equal(f.kingFight, true); }
    kinds[f.kind] = (kinds[f.kind] || 0) + 1;
  });
  assert.ok(Object.keys(kinds).length >= 2, 'several result kinds: ' + JSON.stringify(kinds));
  assert.equal(X.norm({ kind: 'none', faces: [3, 9], totals: { att: 3, def: 9 } }).kind, 'miss');
  assert.equal(X.norm(null), null);
});

test('fx-field 10: a King needs 2 landed blows — the first blow reads kingBlowDef without kingDies, the K.O. reads kingDies', () => {
  const blow = X.norm({ attId: 'a', defId: 'k', defCls: 'K', faces: [18, 2], totals: { att: 20, def: 4 }, kind: 'wound', dmgDef: 1 });
  assert.equal(blow.kingBlowDef, true); assert.equal(blow.kingDies, false);
  const ko = X.norm({ attId: 'a', defId: 'k', defCls: 'K', faces: [18, 2], totals: { att: 20, def: 4 }, kind: 'ko', dmgDef: 1, killedDef: true });
  assert.equal(ko.kingDies, true);
  const back = X.norm({ attId: 'k', defId: 'b', attCls: 'K', faces: [1, 19], totals: { att: 1, def: 19 }, kind: 'backfire', dmgAtt: 1 });
  assert.equal(back.kingBlowAtt, true); assert.equal(back.winner, 'def');
});

/* a stub of the real-time event stream (Workstream A's rtFight shape: the engine combat event plus fightId / lateMs) */
function rtStream() {
  return [
    { t: 'rtFight', fightId: 'f1', at: 0, side: 'p1', attId: 'p1-N1', defId: 'p2-P3', from: 'c3', to: 'd5', attCls: 'N', defCls: 'P', faces: [17, 4], mods: { att: 1, def: 0 }, kind: 'ko', killedDef: true, dmgDef: 1, movedIn: true },
    { t: 'rtFight', fightId: 'f2', at: 120, side: 'p2', attId: 'p2-B1', defId: 'p1-P5', from: 'f8', to: 'b4', attCls: 'B', defCls: 'P', faces: [6, 14], mods: { att: 0, def: 1 }, kind: 'miss', ranged: true },
    { t: 'rtFight', fightId: 'f3', at: 200, side: 'p1', attId: 'p1-Q', defId: 'p2-K', from: 'd1', to: 'e8', attCls: 'Q', defCls: 'K', faces: [15, 9], mods: { att: 2, def: 1 }, kind: 'wound', dmgDef: 1, king: true, kingHp: 1 },
    { t: 'rtFight', fightId: 'f4', at: 260, side: 'p2', attId: 'p2-R1', defId: 'p1-R1', from: 'a8', to: 'a1', attCls: 'R', defCls: 'R', faces: [2, 19], kind: 'backfire', dmgAtt: 1 }
  ];
}

test('fx-field 11: a stub real-time stream — each record normalises; fightIds kept; totals = faces + mods; busy ids; all no-ops without a DOM', async () => {
  const st = rtStream();
  const fs = st.map(X.norm);
  assert.deepEqual(fs.map(f => f.fightId), ['f1', 'f2', 'f3', 'f4']);
  assert.deepEqual(fs[0].totals, { att: 18, def: 4 }); assert.equal(fs[0].winner, 'att'); assert.equal(fs[0].movedIn, true);
  assert.equal(fs[1].ranged, true); assert.equal(fs[1].winner, 'def');
  assert.equal(fs[2].king, true); assert.equal(fs[2].kingHp, 1); assert.equal(fs[2].kingDies, false);
  assert.equal(fs[3].kind, 'backfire');
  // without a DOM: nothing throws, promises resolve, nothing is busy (so a node sim never waits on visuals)
  assert.equal(F.attach(null, { mode: 'rt' }), false);
  const res = await Promise.all(st.map(ev => F.fight(ev, { mode: 'rt' })));
  assert.equal(res.length, 4);
  assert.deepEqual(F.busyIds(), []);
});

test('fx-field 12: every BC.field call is a no-op without a DOM (node): no throw, promises resolve, quip → false', async () => {
  const keys = ['attach', 'detach', 'attached', 'fight', 'cast', 'drop', 'float', 'scoreFly', 'quip', 'banner', 'countdown', 'tick', 'emote',
    'kingHit', 'threat', 'shake', 'streak', 'recruit', 'duel', 'busyIds', 'clear'];
  keys.forEach(k => assert.equal(typeof F[k], 'function', 'BC.field.' + k));
  F.detach();
  assert.equal(F.attached(), null);
  await F.fight({ attId: 'a', defId: 'b', faces: [5, 5] });
  await F.cast({ t: 'rtCast', side: 'p1', spell: 'volley', tiles: ['d4'] });
  F.drop({ t: 'death', id: 'x', sq: 'e4' });
  F.float('e4', '−1 ❤', 'dmg');
  F.scoreFly('e4', 'p1');
  assert.equal(F.quip('p1-N1', 'Hi'), false);
  await F.banner('double');
  await F.countdown(3);
  F.tick(10); F.emote('p1', 'gg'); F.kingHit('p2', 1, 2000); F.threat('a', 'b', true); F.shake(2, 140); F.streak('p1', 3);
  await F.recruit({ faces: [12, 5], totals: { att: 12, def: 5 }, ok: true, band: 'ok', attId: 'a', defId: 'b', from: 'd4', to: 'e5', side: 'p1' });
  await F.duel({ rolls: [{ p1: 12, p2: 8 }], bonus: { p1: 0, p2: 0 }, winner: 'p1' });
  F.clear();
  assert.deepEqual(F.busyIds(), []);
  assert.deepEqual(Object.keys(F.EMOTES).sort(), ['bring', 'gg', 'haha', 'wow']);
});

test('fx-field 13: the ff.* strings — EN and RU for every key, the placeholders match, RU without Latin letters (K.O. aside)', () => {
  const keys = Object.keys(I.DICT.en).filter(k => k.indexOf('ff.') === 0);
  assert.ok(keys.length >= 30, 'ff.* keys: ' + keys.length);
  const vars = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
  keys.forEach(k => {
    assert.ok(k in I.DICT.ru, 'missing RU ' + k);
    assert.equal(vars(I.DICT.ru[k]), vars(I.DICT.en[k]), 'placeholders ' + k);
    const latin = String(I.DICT.ru[k]).replace(/\{\w+\}/g, '').match(/[A-Za-z]/g);
    assert.equal(latin, null, 'Latin in RU ' + k + ' = ' + I.DICT.ru[k]);
  });
  ['ff.ko', 'ff.miss', 'ff.dmg', 'ff.b.double', 'ff.b.ot', 'ff.b.kingFalls', 'ff.b.super', 'ff.set', 'ff.set.board', 'ff.set.window', 'ff.set.auto', 'ff.chip.strike', 'ff.chip.ko']
    .forEach(k => assert.ok(I.DICT.en[k] && I.DICT.ru[k], k));
  assert.equal(I.DICT.ru['ff.set.auto'], 'В Автобитве бои всегда на доске');
  assert.equal(I.DICT.en['ff.dmg'].replace('{n}', '1'), '−1 ❤');
});
