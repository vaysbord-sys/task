/* V6 hero animation (js/ui-anim.js, BC.anim): the pure plans. Walks end inside their slot, an attack connects exactly at the
 * field's impact, a whole fight fits the beat (lock 2400 + settle 600), reduced motion only fades, normal plans touch only
 * transform / opacity, the idle phase is a hash of the piece id, the heavy gate lets one heavy animation run, and every call
 * without a DOM or with a null element resolves. No DOM here. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

function freshAnim(BCns) {
  const p = require.resolve(path.join(__dirname, '..', 'js', 'ui-anim.js')), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns || { app: { reducedMotion: () => false } };
  try { return require(p).anim; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
const A = freshAnim();
const P = A._.plan, END = A._.endOf;
const LOCK = 2400, SETTLE = 600, BEAT = LOCK + SETTLE, IMPACT = 1240, RESULT = 1320;
const props = (plan) => { const s = new Set(); plan.forEach(st => st.keyframes.forEach(k => Object.keys(k).forEach(x => { if (x !== 'offset' && x !== 'easing') s.add(x); }))); return s; };
const KINDS = [
  ['cue', { ms: 300 }], ['walk', { ms: 1100, path: [{ x: -96, y: 0 }, { x: -48, y: 0 }, { x: 0, y: 0 }] }],
  ['attack', { kind: 'melee', contactAt: IMPACT, vec: { x: 0, y: -1 }, layer: true }], ['attack', { kind: 'ranged', contactAt: IMPACT, lane: [{ x: 0, y: 0 }, { x: 0, y: -96 }] }],
  ['attack', { kind: 'tower', contactAt: IMPACT, lane: [{ x: 0, y: 0 }, { x: 96, y: 0 }] }],
  ['hit', { tone: 'red', delay: IMPACT }], ['stumble', { delay: RESULT }], ['ko', { delay: RESULT, layer: true }], ['deploy', { ms: 1200, layer: true }],
  ['tower', { what: 'shot' }], ['tower', { what: 'hit', delay: RESULT }], ['tower', { what: 'down', delay: RESULT }], ['king', { what: 'flinch', delay: IMPACT }],
  ['king', { what: 'fall', delay: RESULT }], ['cheer', { n: 6 }]
];

test('V6 anim 1: a walk ends inside its slot (≤ o.ms) for every path length and slot, reduced included', () => {
  [1, 2, 3, 5].forEach(n => {
    const path0 = []; for (let k = n; k >= 0; k--) path0.push({ x: -48 * k, y: k % 2 ? -48 : 0 });
    path0[path0.length - 1] = { x: 0, y: 0 };
    [300, 700, 1100, 1200 - A.T.walk.tailMs].forEach(ms => {
      [false, true].forEach(rd => {
        const p = P('walk', { ms, path: path0, reduced: rd });
        assert.ok(p.length > 0, 'a walk plans something');
        assert.ok(END(p) <= ms + 0.5, 'walk ' + n + ' sq in ' + ms + ' ms ends at ' + END(p) + (rd ? ' (reduced)' : ''));
      });
    });
  });
});

test('V6 anim 2: an attack connects exactly at o.contactAt (the lunge peak, the streak arrival)', () => {
  [600, IMPACT, 1500].forEach(c => {
    const m = P('attack', { kind: 'melee', contactAt: c, vec: { x: 1, y: 0 }, reduced: false }), fig = m.find(s => s.el === 'fig');
    const peak = fig.keyframes[2];
    assert.equal(Math.round(fig.opts.delay + peak.offset * fig.opts.duration), c, 'melee lunge peak at ' + c);
    ['ranged', 'tower'].forEach(kind => {
      const r = P('attack', { kind, contactAt: c, lane: [{ x: 0, y: 0 }, { x: 0, y: -144 }], reduced: false }), st = r.find(s => s.el === 'fx:streak');
      assert.ok(st, kind + ' draws a streak along the lane');
      assert.equal(st.opts.delay + st.opts.duration, c, kind + ' streak lands at ' + c);
    });
  });
});

test('V6 anim 3: every plan of a fight ends inside the beat (lock 2400 + settle 600)', () => {
  KINDS.filter(k => ['attack', 'hit', 'stumble', 'ko', 'tower', 'king'].includes(k[0])).forEach(([kind, o]) => {
    [false, true].forEach(rd => {
      const p = P(kind, Object.assign({ reduced: rd }, o));
      assert.ok(END(p) <= BEAT, kind + ' ' + (o.kind || o.what || '') + (rd ? ' reduced' : '') + ' ends at ' + END(p));
    });
  });
});

test('V6 anim 4: reduced motion only fades (opacity); normal plans animate only transform / opacity', () => {
  KINDS.forEach(([kind, o]) => {
    const n = props(P(kind, Object.assign({ reduced: false }, o)));
    n.forEach(x => assert.ok(x === 'transform' || x === 'opacity', kind + ' animates ' + x));
    const r = props(P(kind, Object.assign({ reduced: true }, o)));
    r.forEach(x => assert.equal(x, 'opacity', kind + ' (reduced) animates ' + x));
  });
  assert.equal(P('cheer', { n: 4, reduced: true }).length, 0, 'no win hop with reduced motion');
});

test('V6 anim 5: the idle breathing phase is a deterministic hash of the piece id (no Math.random)', () => {
  const a = A._.phaseOf('p1-r1'), b = A._.phaseOf('p1-r1'), c = A._.phaseOf('p2-r1');
  assert.deepEqual(a, b);
  assert.ok(a.dur !== c.dur || a.delay !== c.delay, 'two pieces breathe out of step');
  const ids = []; for (let i = 0; i < 24; i++) ids.push('p' + (1 + i % 2) + '-r' + i);
  const ph = ids.map(A._.phaseOf);
  ph.forEach(x => { assert.ok(x.dur >= A.T.idle.minMs && x.dur <= A.T.idle.maxMs); assert.ok(x.delay <= 0 && -x.delay < x.dur); });
  assert.ok(new Set(ph.map(x => x.dur + ':' + x.delay)).size >= 20, 'phases spread out');
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'js', 'ui-anim.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /Math\.random\(/);
});

test('V6 anim 6: the heavy gate lets at most one heavy animation run', () => {
  const X = freshAnim();
  assert.equal(X._.heavy, 0);
  assert.equal(X._.heavyTake(), true);
  assert.equal(X._.heavyTake(), false, 'a second heavy request is refused (it plays its light version)');
  assert.equal(X._.heavy, 1);
  X._.heavyGive();
  assert.equal(X._.heavy, 0);
  assert.equal(X._.heavyTake(), true);
  X.clear();
  assert.equal(X._.heavy, 0, 'clear() resets the gate');
  const light = P('ko', { light: true, reduced: false, layer: true });
  assert.ok(!light.some(s => /^fx:(dust|debris|dring)/.test(s.el)), 'the light K.O. has no heavy fx');
});

test('V6 anim 7: every call without a DOM / with a null element resolves without throwing', async () => {
  const X = freshAnim();
  const calls = [
    () => X.cue(null, 300), () => X.walk(null, [{ x: -48, y: 0 }, { x: 0, y: 0 }], { ms: 1100 }), () => X.attack(null, null, 'melee', { contactAt: IMPACT }),
    () => X.attack(null, null, 'tower', { contactAt: IMPACT, lane: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }), () => X.hit(null, {}), () => X.stumble(null, {}), () => X.ko(null, {}),
    () => X.deploy(null, { ms: 1200 }), () => X.tower(null, 'shot', {}), () => X.tower(null, 'hit', {}), () => X.tower(null, 'down', {}), () => X.tower(null, 'rubble', {}),
    () => X.king(null, 'flinch', {}), () => X.king(null, 'fall', {}), () => X.cheer([], {}), () => X.cheer(null, {})
  ];
  for (const c of calls) { const r = c(); assert.ok(r && typeof r.then === 'function', 'returns a promise'); await r; }
  assert.doesNotThrow(() => { const h = X.idle(null, { id: 'x' }); h.stop(); X.settle(null); X.bind(null); X.pause(); X.resume(); X.clear(); });
  assert.equal(X._.heavy, 0);
});
