'use strict';
/* V6 «Осада» / Siege — the brains (js/ai-siege.js): the deploy brain only returns legal deploys, reads public info only
   (a proxy throws on the other side's rs.ai, rs.log, rs.pol), answers a piece attacking its tower with a defender that can
   strike it within reactMs / 2, goes for the half of a weakened enemy tower, and AI-vs-AI play has no engine errors. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
require('../js/rt.js');
const SG = require('../js/siege.js').siege;
const A = require('../js/ai-siege.js').aisiege;
const D = BC.data, U = BC.util, X = D.SIEGE_V6;
const LEVELS = ['rookie', 'veteran', 'warlord'];

let SEQ = 0;
function tick(rs, inputs) { return SG.step(rs, (inputs || []).map(x => Object.assign({ tick: rs.tick + 1, seq: ++SEQ }, x))).events; }
function withSetup(extra, cfg) {
  const orig = D.siegeLineup;
  D.siegeLineup = () => { const o = orig(); ['p1', 'p2'].forEach(sd => { o[sd] = o[sd].map(x => Object.assign({}, x, (extra.hp || {})[x.sq] != null ? { hp: extra.hp[x.sq] } : {})).concat((extra[sd]) || []); }); return o; };
  try { return SG.create(cfg); } finally { D.siegeLineup = orig; }
}
const I = (s, sq) => U.sqToIdx(sq, s.size);

test('the deploy brain only returns legal deploys, at every level (30 seeds, sampled through whole matches)', () => {
  let picks = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const lvl = LEVELS[seed % 3], opp = LEVELS[(seed + 1) % 3];
    SG.run({ seed, ai: { p1: lvl, p2: opp }, human: [] }, {}, null, { noEvents: true, onStep: (rs) => {
      if (rs.tick % 13 || rs.over) return;
      ['p1', 'p2'].forEach(side => {
        const p = A.deploy(rs, side, rs.ai[side].level);
        if (!p) return;
        picks++;
        assert.equal(SG.deployWhy(rs, side, p.cls, p.sq), null, side + ' ' + p.cls + '@' + p.sq + ' t ' + rs.t);
        assert.ok(SG.costOf(rs, side, p.cls) <= SG.elixir(rs, side));
      });
    } });
  }
  assert.ok(picks > 300, 'picks ' + picks);
});

test('no peek: the brains read public info only (a proxy throws on the other side\'s rs.ai, rs.log, rs.pol)', () => {
  const guard = (rs, side) => {
    const opp = side === 'p1' ? 'p2' : 'p1';
    const aiP = new Proxy(rs.ai, { get(t, k) { if (k === opp) throw new Error('peeked at rs.ai.' + opp); return t[k]; } });
    return new Proxy(rs, { get(t, k) {
      if (k === 'log' || k === 'pol') throw new Error('peeked at rs.' + String(k));
      if (k === 'ai') return aiP;
      return t[k];
    } });
  };
  let calls = 0;
  for (const lvl of LEVELS) {
    SG.run({ seed: 40 + lvl.length, ai: { p1: 'veteran', p2: lvl }, human: [] }, {}, null, { noEvents: true, onStep: (rs) => {
      if (rs.tick % 17 || rs.over) return;
      const g = guard(rs, 'p2');
      const a = A.deploy(rs, 'p2', lvl), b = A.deploy(g, 'p2', lvl);
      assert.deepEqual(b, a);
      const el = SG._.eligible(rs, 'p2', rs.beat.n + 1);
      const x = A.beat(rs, 'p2', lvl, { eligible: el, n: rs.beat.n + 1 }), y = A.beat(g, 'p2', lvl, { eligible: el, n: rs.beat.n + 1 });
      assert.deepEqual(y, x);
      A.bestShot(g, 'p2'); A.deployList(g, 'p2', lvl); A.threats(g.s, 'p2');
      calls++;
    } });
  }
  assert.ok(calls > 100);
  // the opponent's hidden state does not change a pick
  const rs = SG.run({ seed: 52, ai: { p1: 'veteran', p2: 'veteran' }, human: [] }, {}, 30000, { noEvents: true }).rs;
  const before = JSON.stringify(A.deployList(rs, 'p2', 'veteran'));
  rs.elix.p1 = 0; rs.ai.p1.pending = { cls: 'Q', sq: 'd1', readyAt: rs.t + 1 }; rs.log.push({ tick: 1, kind: 'deploy' });
  assert.equal(JSON.stringify(A.deployList(rs, 'p2', 'veteran')), before);
});

test('defend: an enemy piece striking an own tower → an urgent defender that can strike it, deployed within reactMs / 2', () => {
  for (const lvl of LEVELS) {
    // a p1 bishop on f5 strikes the p2 tower on c8 from outside its reach (every knight square of a tower is inside its ring);
    // p1 is Manual and never orders it
    const rs = withSetup({ p1: [{ sq: 'f5', cls: 'B' }] }, { seed: 5, ai: { p1: null, p2: lvl }, human: ['p1'], pilot: { p1: false } });
    const L = X.AI[lvl];
    let dep = null;
    while (!dep && rs.t < 10000) { const ev = tick(rs); dep = ev.find(e => e.t === 'sgDeploy' && e.side === 'p2'); }
    assert.ok(dep, lvl + ' deployed');
    assert.ok(dep.at <= Math.round(L.reactMs / 2), lvl + ' at ' + dep.at);
    const s = rs.s, kn = s.board.findIndex(p => p && p.id && p.side === 'p1' && p.cls === 'B');
    assert.ok(kn >= 0);
    assert.ok(A.strikesFrom(s, dep.cls, 'p2', I(s, dep.sq), kn), lvl + ' ' + dep.cls + '@' + dep.sq + ' strikes the bishop');
  }
});

test('a weakened enemy tower (1 HP) draws deploys to its half (files a–d vs e–h) in ≥ 70 % of picks', () => {
  let same = 0, n = 0;
  for (const lvl of ['veteran', 'warlord']) {
    for (let seed = 1; seed <= 20; seed++) {
      for (const [sq, half] of [['c1', 'ad'], ['g1', 'eh']]) {
        const rs = withSetup({ hp: { [sq]: 1 } }, { seed, ai: { p1: null, p2: lvl }, human: ['p1'] });
        while (rs.phase === 'count') tick(rs);
        rs.elix.p2 = (6 + (seed % 4)) * X.ELIXIR.regenMs;
        const p = A.deploy(rs, 'p2', lvl);
        if (!p) continue;
        n++;
        const f = p.sq[0];
        if (f >= half[0] && f <= half[1]) same++;
      }
    }
  }
  assert.ok(n >= 60, 'picks ' + n);
  assert.ok(same / n >= 0.7, 'same half ' + same + '/' + n);
});

test('AI vs AI: 0 engine errors over 3 levels × 10 seeds; every match ends; the beat queue keeps ≤ 1 live fight', () => {
  for (const lvl of LEVELS) {
    for (let seed = 1; seed <= 10; seed++) {
      let live = 0;
      const r = SG.run({ seed: seed * 31, ai: { p1: lvl, p2: LEVELS[seed % 3] }, human: [] }, {}, null, { noEvents: true, onStep: (rs) => {
        let n = 0; rs.fights.forEach(f => { if (f.until > rs.t) n++; }); if (n > live) live = n;
      } });
      assert.equal(r.rs.errors, 0, lvl + ' seed ' + seed + ' ' + r.rs.lastError);
      assert.ok(r.rs.over);
      assert.ok(live <= 1);
    }
  }
});
