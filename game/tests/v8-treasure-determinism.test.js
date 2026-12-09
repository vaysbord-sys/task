'use strict';
/* V8 «Сокровища» / Treasure — determinism: replay(cfg, log) rebuilds the exact state (hash); the golden fixture (veteran v veteran,
   20 seeds) still plays out the same; the engine and AI sources use no Math.random / Date.now / performance.now and no
   transcendental Math (log, sin, cos, tan, atan, pow, exp). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { TR, match } = require('./v8-treasure-helpers.js');
const S = require('../tools/treasure-sim.js');

test('replay: the logged inputs rebuild the same state hash', () => {
  [3, 44].forEach(seed => {
    const m = match(seed, 'warlord', 'veteran');
    const r = TR.replay(m.rs.cfg, m.rs.log);
    assert.equal(TR.hash(r), TR.hash(m.rs));
    assert.deepEqual(r.over, m.rs.over);
  });
});

test('same seed, same match; a different seed, a different match', () => {
  const a = match(9, 'veteran', 'veteran'), b = match(9, 'veteran', 'veteran'), c = match(10, 'veteran', 'veteran');
  assert.equal(TR.hash(a.rs), TR.hash(b.rs));
  assert.notEqual(TR.hash(a.rs), TR.hash(c.rs));
});

test('golden fixture: veteran v veteran plays out exactly as recorded', () => {
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'v8-treasure-golden.json'), 'utf8'));
  assert.equal(fx.rows.length, 20);
  // ADDENDUM 29: the fixture is recorded with V9 on (the default); other files pin V9 off in the one-process suite
  const K8 = require('../js/data.js').data.TREASURE_V8, was = K8.V9.on;
  K8.V9.on = true;
  try {
    fx.rows.forEach(row => {
      const r = S.play(row.seed, 'veteran', 'veteran');
      assert.equal(TR.hash(r.rs), row.hash, 'seed ' + row.seed);
      assert.equal(r.rs.over.reason, row.reason);
      assert.equal(r.rs.over.winner, row.winner);
      assert.equal(r.rs.over.round, row.rounds);
      assert.equal(r.rs.log.length, row.inputs);
    });
  } finally { K8.V9.on = was; }
});

function code(file) {
  // strip comments and string literals, then scan
  return fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/'(?:\\.|[^'\\\n])*'/g, "''");
}
test('sources: no nondeterministic or transcendental calls in the engine, the AI or the sim policy', () => {
  ['js/treasure.js', 'js/ai-treasure.js'].forEach(f => {
    const c = code(f);
    assert.ok(!/Math\.random/.test(c), f + ': Math.random');
    assert.ok(!/Date\.now|new Date/.test(c), f + ': Date');
    assert.ok(!/performance\.now/.test(c), f + ': performance.now');
    assert.ok(!/Math\.(log|log2|log10|log1p|sin|cos|tan|asin|acos|atan|atan2|pow|exp|sinh|cosh|tanh|cbrt|hypot)\b/.test(c), f + ': transcendental Math');
  });
});
