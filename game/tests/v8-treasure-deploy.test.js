'use strict';
/* V8 BASH BATTLE — the deployment phase (OWNER-FIX-2 ADDENDUM 18): cfg.deployPhase, deployCells / place / unplace / autoDeploy /
   beginBattle / hand, the zone and snap rules, the cannon + gunner pair, buying refused while deploying, replay of a deployed
   match, and the AI deployment templates (BC.ai.treasure.deploy) — valid for every template and both sides. */
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const { TR, AIT, X, fresh, ok } = require('./v8-treasure-helpers.js');

const dep = (seed, extra) => fresh(seed, Object.assign({ deployPhase: true }, extra || {}));
const cellKey = u => u.x + ',' + u.y;

test('deploy knobs and the start of a deploy-phase game: every starting unit in the hand, nothing else accepted', () => {
  assert.deepEqual(X.DEPLOY, { cell: 50, rows: 4, seconds: 30 });   // ADDENDUM 27 A2: rows 3 → 4
  const rs = dep(1);
  assert.equal(rs.phase, 'deploy'); assert.equal(rs.round, 1);
  assert.equal(rs.units.length, 38);   // owner V10 set6: 19 a side (4 archers + monk)
  rs.units.forEach(u => { assert.equal(u.placed, false); assert.equal(u.x, null); assert.equal(u.y, null); });
  for (const s of ['p1', 'p2']) assert.deepEqual(TR.hand(rs, s), { horse: 3, archer: 4, foot: 5, grenadier: 2, cannon: 2, shield: 1 });
  // the General is fixed (not a unit, never placed); the Camp stays where it is
  assert.deepEqual([rs.camps.p1.x, rs.camps.p1.y, rs.camps.p2.x, rs.camps.p2.y], [300, 25, 300, 975]);
  // nothing but deployment: buy, order, fire, endTurn, timeUp all refused with 'phase'
  assert.equal(TR.check(rs, { kind: 'buy', unit: 'foot', side: 'p1' }), 'phase');
  assert.equal(TR.apply(rs, { kind: 'buy', unit: 'foot', side: 'p1' }).why, 'phase');
  assert.equal(TR.canBuy(rs, 'p1', 'foot'), 'phase');
  assert.ok(TR.shop(rs, 'p1').every(r => r.why === 'phase' && r.whyElixir === 'phase'));
  assert.equal(TR.check(rs, { kind: 'endTurn' }), 'phase');
  assert.equal(TR.check(rs, { kind: 'fire', cannon: 'p1:CN-L', target: 'p2:F-L' }), 'phase');
  assert.equal(TR.check(rs, { kind: 'order', ids: ['p1:F-L'], to: { x: 300, y: 300 } }), 'phase');
  assert.equal(TR.timeUp(rs)[0].why, 'phase');
  assert.equal(TR.canFire(rs, 'p1:CN-L'), 'phase'); assert.equal(TR.canOrder(rs, ['p1:F-L']), 'phase'); assert.equal(TR.canAct(rs, 'p1:F-L'), false);
  // unplaced units are not on the field: no value, no targets, no threat
  assert.equal(TR.value(rs, 'p1'), 0); assert.equal(TR.threat(rs, 'p1', { x: 300, y: 900 }), 0);
  ['phase', 'zone', 'taken', 'unknown'].forEach(w => assert.ok(TR.WHYS.indexOf(w) >= 0, w));
});

test('deployCells: 11 × 4 cells a side (x = 50k, y = 25 / 75 / 125 / 175, p2 mirrored), the General\'s cell excluded, free flags', () => {
  const rs = dep(2);
  for (const s of ['p1', 'p2']) {
    const cs = TR.deployCells(rs, s), ys = s === 'p1' ? [25, 75, 125, 175] : [975, 925, 875, 825];
    // ADDENDUM 27 B: the two back-corner cells are the towers' (the Ставка stands on the General's cell) → 11 × 4 − 1 − 2 = 41 of 44
    const N = 11 * ys.length - 1 - (rs.structs ? 2 : 0);
    assert.equal(cs.length, N); assert.equal(N, 41);
    cs.forEach(c => { assert.equal(c.x % 50, 0); assert.ok(c.x >= 50 && c.x <= 550); assert.ok(ys.indexOf(c.y) >= 0); assert.equal(c.free, true); });
    assert.ok(!cs.some(c => c.x === 300 && c.y === ys[0]), 'the General\'s cell is not offered');
    assert.equal(new Set(cs.map(cellKey)).size, N);
  }
  TR.place(rs, 'p1', 'F-L', 150, 125);
  assert.equal(TR.deployCells(rs, 'p1').find(c => c.x === 150 && c.y === 125).free, false);
  assert.equal(TR.deployCells(rs, 'p1').filter(c => !c.free).length, 1);
});

test('place: snaps to the nearest cell centre; zone / taken / phase / unknown errors; moving a placed unit; full ids work too', () => {
  const rs = dep(3);
  let r = TR.place(rs, 'p1', 'F-L', 162, 131);
  assert.deepEqual([r.ok, r.x, r.y, r.why], [true, 150, 125, null]);
  assert.deepEqual(r.events.map(e => [e.t, e.id, e.x, e.y]), [['place', 'p1:F-L', 150, 125]]);
  const u = TR.unit(rs, 'p1:F-L'); assert.equal(u.placed, true); assert.deepEqual([u.x, u.y], [150, 125]);
  assert.deepEqual(TR.hand(rs, 'p1'), { horse: 3, archer: 4, foot: 4, grenadier: 2, cannon: 2, shield: 1 });
  // outside the zone (row 5, the enemy half, off the field), the General's cell, another unit's cell, unknown keys
  assert.equal(TR.place(rs, 'p1', 'F-CL', 250, 210).why, 'zone');
  assert.equal(TR.place(rs, 'p1', 'F-CL', 250, 900).why, 'zone');
  assert.equal(TR.place(rs, 'p1', 'F-CL', -5, 50).why, 'zone');
  assert.equal(TR.place(rs, 'p2', 'F-CL', 250, 100).why, 'zone', 'p2 deploys at the top only');
  assert.equal(TR.place(rs, 'p1', 'F-CL', 302, 22).why, 'taken', 'the General\'s cell');
  assert.equal(TR.place(rs, 'p1', 'F-CL', 140, 130).why, 'taken');
  assert.equal(TR.place(rs, 'p1', 'nope', 250, 125).why, 'unknown');
  assert.equal(TR.place(rs, 'p1', 'p2:F-L', 250, 125).why, 'unknown', 'not the own unit');
  assert.equal(TR.unit(rs, 'p1:F-CL').placed, false, 'a refused place changes nothing');
  // edge columns: x 10 → 50, x 590 → 550; y 149 → row 3
  assert.deepEqual([TR.place(rs, 'p1', 'H-L', 10, 60).x, TR.place(rs, 'p1', 'H-R', 590, 149).x, TR.unit(rs, 'p1:H-R').y], [50, 550, 125]);
  // moving a placed unit = the same call; its old cell frees up; its own cell is fine
  r = TR.place(rs, 'p1', 'p1:F-L', 450, 75);
  assert.deepEqual([r.ok, r.x, r.y], [true, 450, 75]);
  assert.equal(TR.place(rs, 'p1', 'F-L', 455, 70).ok, true, 'onto its own cell');
  assert.equal(TR.place(rs, 'p1', 'F-CL', 150, 125).ok, true, 'the old cell is free again');
  // p2 mirrored
  r = TR.place(rs, 'p2', 'F-L', 160, 880);
  assert.deepEqual([r.x, r.y], [150, 875]);
  assert.equal(TR.place(rs, 'p2', 'A-L', 300, 980).why, 'taken', 'p2 General cell');
  // after the battle starts: phase (ADDENDUM 21: units still in the hand → 'hand' unless forced)
  assert.equal(TR.beginBattle(rs)[0].why, 'hand');
  TR.beginBattle(rs, true);
  assert.equal(TR.place(rs, 'p1', 'F-L', 150, 125).why, 'phase');
  assert.equal(TR.unplace(rs, 'p1', 'F-L').why, 'phase');
});

test('a cannon brings its gunner: behind if free, else beside; it may take its gunner\'s cell; no room → the gunner waits', () => {
  const rs = dep(4);
  let r = TR.place(rs, 'p1', 'CN-L', 200, 125);
  assert.ok(r.ok);
  assert.deepEqual(r.events.map(e => [e.id, e.x, e.y]), [['p1:CN-L', 200, 125], ['p1:G-L', 200, 75]], 'gunner one row behind');
  // behind taken → the left neighbour
  TR.place(rs, 'p1', 'A-L', 400, 75);
  r = TR.place(rs, 'p1', 'CN-R', 400, 125);
  assert.deepEqual([TR.unit(rs, 'p1:G-R').x, TR.unit(rs, 'p1:G-R').y], [350, 125]);
  // a cannon on row 1 (behind is off the zone) → beside it
  TR.place(rs, 'p1', 'CN-L', 500, 25);
  assert.deepEqual([TR.unit(rs, 'p1:G-L').x, TR.unit(rs, 'p1:G-L').y], [450, 25]);
  // a cannon may take its own gunner's cell (the gunner moves behind / beside it)
  r = TR.place(rs, 'p1', 'CN-L', 450, 25);
  assert.ok(r.ok);
  const g = TR.unit(rs, 'p1:G-L');
  assert.ok(g.placed && !(g.x === 450 && g.y === 25));
  assert.equal(Math.abs(g.x - 450) + Math.abs(g.y - 25), 50, 'right next to the gun');
  // the gunner can be placed on its own
  assert.ok(TR.place(rs, 'p1', 'G-L', 50, 125).ok);
  // no free neighbour at all → the place still succeeds, the gunner waits in the hand; autoDeploy finds it a cell
  const r2 = dep(5);
  // ADDENDUM 27 B: (50, 25) is the left tower's cell — never free, so no footman needs to stand there
  [['F-CL', 150, 25], ['F-CR', 50, 75], ['F-R', 100, 75], ['A-L', 150, 75]].forEach(p => assert.ok(TR.place(r2, 'p1', p[0], p[1], p[2]).ok));
  const rc = TR.place(r2, 'p1', 'CN-L', 100, 25);
  assert.equal(rc.ok, true);
  assert.equal(TR.unit(r2, 'p1:G-L').placed, false, 'no room: the gunner stays in the hand');
  TR.autoDeploy(r2, 'p1');
  assert.equal(TR.unit(r2, 'p1:G-L').placed, true);
});

test('unplace: back to the hand (a cannon takes its gunner); unknown key', () => {
  const rs = dep(6);
  TR.place(rs, 'p1', 'CN-L', 50, 125); TR.place(rs, 'p1', 'H-L', 100, 25);
  let r = TR.unplace(rs, 'p1', 'CN-L');
  assert.equal(r.ok, true);
  assert.deepEqual(r.events.map(e => [e.t, e.id]), [['unplace', 'p1:CN-L'], ['unplace', 'p1:G-L']]);
  assert.equal(TR.unit(rs, 'p1:G-L').placed, false); assert.equal(TR.unit(rs, 'p1:CN-L').x, null);
  assert.deepEqual(TR.hand(rs, 'p1'), { horse: 2, archer: 4, foot: 5, grenadier: 2, cannon: 2, shield: 1 });
  r = TR.unplace(rs, 'p1', 'H-L'); assert.ok(r.ok); assert.equal(TR.hand(rs, 'p1').horse, 3);
  assert.equal(TR.unplace(rs, 'p1', 'zzz').why, 'unknown');
  assert.ok(TR.unplace(rs, 'p1', 'H-L').ok, 'unplacing a unit in the hand is a no-op');
});

test('autoDeploy fills the default formation (or the nearest free cell); beginBattle = the same shape as a normal start', () => {
  const rs = dep(7), normal = fresh(7);
  const ev = TR.autoDeploy(rs, 'p1');
  assert.equal(ev.length, 19); assert.ok(ev.every(e => e.t === 'place'));
  TR.unitsOf(rs, 'p1').forEach(u => { const n = TR.unit(normal, u.id); assert.deepEqual([u.x, u.y], [n.x, n.y], u.id + ' on its default cell'); });
  assert.deepEqual(TR.hand(rs, 'p1'), { horse: 0, archer: 0, foot: 0, grenadier: 0, cannon: 0, shield: 0 });
  // a default cell taken → the nearest free cell
  const r2 = dep(8);
  TR.place(r2, 'p2', 'A-L', 100, 975);      // H-L's default cell
  TR.autoDeploy(r2, 'p2');
  const h = TR.unit(r2, 'p2:H-L');
  assert.ok(h.placed); assert.notDeepEqual([h.x, h.y], [100, 975]);
  assert.equal(Math.hypot(h.x - 100, h.y - 975), 50, 'a neighbouring cell');
  assert.equal(new Set(TR.unitsOf(r2, 'p2').map(cellKey)).size, 19, 'one unit per cell');
  // beginBattle: both sides autoDeployed, the flags dropped, phase plan / round 1 / p1 — the same state as a normal start
  const evs = TR.beginBattle(rs);
  const d = evs.find(e => e.t === 'deployed');
  assert.ok(d); assert.equal(d.units.p1.length, 19); assert.equal(d.units.p2.length, 19);
  assert.equal(rs.phase, 'plan'); assert.equal(rs.round, 1); assert.equal(rs.side, 'p1'); assert.equal(rs.ply, 0);
  rs.units.forEach(u => assert.equal('placed' in u, false));
  // ADDENDUM 22: beginBattle starts the real-time clock (rs.rt, t 0); everything else = the normal start
  assert.equal(rs.rt, true); assert.equal(rs.t, 0); assert.equal(d.rt, true);
  // (owner, after Stage B: GOLD.on false — the real-time battle begins with empty forts; the turn-mode start keeps its gold)
  if (X.GOLD.on === false) { rs.islands.forEach(i => assert.equal(i.gold, 0, i.id + ' empty')); normal.islands.forEach(i => { i.gold = 0; }); }
  assert.equal(TR.hash(rs), TR.hash(normal), 'all-default deployment = the normal start (hash)');
  const strip = o => { const c = JSON.parse(JSON.stringify(o)); delete c.log; delete c.cfg; delete c.rt; return c; };
  assert.deepEqual(strip(rs), strip(normal), 'same state shape');
  assert.equal(TR.beginBattle(rs)[0].why, 'phase', 'only once');
  // the battle runs normally afterwards
  ok(rs, { kind: 'buy', unit: 'foot', side: 'p1' });
  ok(rs, { kind: 'tick', ms: 1000 });
  assert.equal(rs.t, 1000);
});

test('a deployed match replays exactly from its log (place / unplace / autoDeploy / begin are logged inputs)', () => {
  const cfg = { seed: 9, ai: { p1: null, p2: null }, human: ['p1', 'p2'], deployPhase: true };
  const rs = TR.create(cfg);
  TR.place(rs, 'p1', 'H-L', 50, 125); TR.place(rs, 'p1', 'CN-L', 300, 125); TR.unplace(rs, 'p1', 'H-L');
  AIT.deploy(rs, 'p2', { level: 'veteran', template: 'leftHook' });
  TR.beginBattle(rs, true);
  ok(rs, { kind: 'tick', ms: 2500 }); ok(rs, { kind: 'tick', ms: 750 });
  const rp = TR.replay(rs.cfg, rs.log);
  assert.equal(TR.hash(rp), TR.hash(rs));
  assert.equal(rp.phase, 'plan');
  assert.deepEqual(rs.log.slice(0, 3).map(i => i.kind), ['place', 'place', 'unplace']);
});

test('AI deployment: every template, both sides, valid (all 16 placed, one per cell, all in the zone, not the General\'s cell)', () => {
  assert.ok(AIT.TEMPLATES.length >= 4 && AIT.TEMPLATES.length <= 8);
  for (const t of AIT.TEMPLATES) {
    for (const s of ['p1', 'p2']) {
      const rs = dep(10);
      const r = AIT.deploy(rs, s, { level: 'veteran', template: t });
      assert.equal(r.template, t);
      const us = TR.unitsOf(rs, s);
      assert.ok(us.every(u => u.placed === true), t + ' ' + s + ': all placed');
      assert.equal(new Set(us.map(cellKey)).size, 19, t + ' ' + s + ': one per cell');
      const cells = new Set(TR.deployCells(rs, s).map(cellKey));
      us.forEach(u => assert.ok(cells.has(cellKey(u)), t + ' ' + s + ' ' + u.id + ' in the zone, not the General\'s cell'));
      // the template is laid out exactly (no fallback needed), and each gunner stands next to its cannon
      AIT.templateCells(rs, s, t).forEach(c => { const u = TR.unit(rs, c.id); assert.deepEqual([u.x, u.y], [c.x, c.y], t + ' ' + c.id); });
      us.filter(u => u.type === 'gunner').forEach(g => { const c = TR.unit(rs, g.cannon); assert.equal(Math.abs(g.x - c.x) + Math.abs(g.y - c.y), 50); });
      assert.deepEqual(TR.unitsOf(rs, TR.other(s)).filter(u => u.placed).length, 0, 'the other side untouched');
    }
  }
  // classic = the default formation
  const rs = dep(11); AIT.deploy(rs, 'p2', { template: 'classic' });
  const n = fresh(11);
  TR.unitsOf(rs, 'p2').forEach(u => assert.deepEqual([u.x, u.y], [TR.unit(n, u.id).x, TR.unit(n, u.id).y]));
  // mirrors
  const a = dep(12), b = dep(12);
  AIT.deploy(a, 'p1', { template: 'leftHook' }); AIT.deploy(b, 'p1', { template: 'rightHook' });
  const horsesA = TR.unitsOf(a, 'p1').filter(u => u.type === 'horse').map(u => u.x).sort((x, y) => x - y);
  const horsesB = TR.unitsOf(b, 'p1').filter(u => u.type === 'horse').map(u => 600 - u.x).sort((x, y) => x - y);
  assert.deepEqual(horsesA, horsesB);
  assert.ok(horsesA.every(x => x <= 150), 'left hook: the cavalry on the left');
});

test('AI deployment: deterministic choice from the seed + level; rookie mostly classic; veteran varied; re-deploy over a placed side; never touches the dice', () => {
  const pick = (seed, lv, s) => AIT.chooseTemplate(dep(seed), s || 'p2', lv);
  assert.equal(pick(5, 'veteran'), pick(5, 'veteran'));
  const count = lv => { const c = {}; for (let s = 1; s <= 120; s++) { const t = pick(s, lv); c[t] = (c[t] || 0) + 1; } return c; };
  const rk = count('rookie'), vt = count('veteran'), wl = count('warlord');
  assert.ok(rk.classic >= 60, 'rookie mostly classic ' + JSON.stringify(rk));
  assert.ok(Object.keys(vt).length >= 5, 'veteran varied ' + JSON.stringify(vt));
  assert.ok(Object.keys(wl).length >= 5, 'warlord varied ' + JSON.stringify(wl));
  assert.ok(Object.values(vt).every(n => n < 60), 'no template dominates the veteran ' + JSON.stringify(vt));
  // the dice seed never matters
  const a = dep(7), b = dep(7); b.diceSeed = 12345;
  assert.equal(AIT.deploy(a, 'p2', { level: 'warlord' }).template, AIT.deploy(b, 'p2', { level: 'warlord' }).template);
  // counter-aware (warlord): an enemy massed on the left, already placed → often a refused left flank; always valid
  let refused = 0;
  for (let s = 1; s <= 40; s++) {
    const rs = dep(s);
    AIT.deploy(rs, 'p1', { template: 'leftHook' });
    const t = AIT.deploy(rs, 'p2', { level: 'warlord' }).template;
    if (t === 'refusedLeft') refused++;
    assert.equal(new Set(TR.unitsOf(rs, 'p2').map(cellKey)).size, 19);
  }
  assert.ok(refused >= 10, 'counter-aware sometimes ' + refused);
  // deploy over an already placed side (the UI may have auto-placed it): still a clean template
  const rs = dep(13); TR.autoDeploy(rs, 'p2');
  AIT.deploy(rs, 'p2', { template: 'centrePunch' });
  AIT.templateCells(rs, 'p2', 'centrePunch').forEach(c => { const u = TR.unit(rs, c.id); assert.deepEqual([u.x, u.y], [c.x, c.y]); });
  // plan() does nothing while deploying; after beginBattle the AI plays
  const r2 = dep(14);
  assert.deepEqual(AIT.plan(r2, 'p1', 'veteran'), []);
  AIT.deploy(r2, 'p1', { level: 'veteran' }); AIT.deploy(r2, 'p2', { level: 'veteran' }); TR.beginBattle(r2);
  const ins = AIT.plan(r2, 'p1', 'veteran');
  assert.ok(ins.every(i => i.kind !== 'endTurn'), 'real time: no endTurn in the plan');
  ins.forEach(i => assert.equal(TR.apply(r2, i).ok, true, JSON.stringify(i)));
});
