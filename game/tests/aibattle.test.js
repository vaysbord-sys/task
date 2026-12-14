'use strict';
/* AI BATTLE (js/aibattle.js) — the command-freeze duel's PURE brain/config layer. The battlefield is the real-time Treasure
   engine verbatim (covered by the v8/v9 suites); here we pin only what AI BATTLE adds: the auto-fight match cfg (no held /
   hand-deploy side so the player's army auto-advances), the opening lane orders, the flank-free player brain (planMe), the
   named-general ladder, and the Commands-purse maths (cost / base-HP read / comeback band). No DOM. */
const test = require('node:test');
const assert = require('node:assert/strict');
const AIB = require('../js/aibattle.js').aibattle;
const TR = require('../js/treasure.js').treasure;
const DATA = require('../js/data.js').data;
const AIBK = () => DATA.AIB;

const ARMY = ['foot', 'foot', 'foot', 'archer', 'archer', 'horse', 'horse', 'grenadier'];
function rtMatch(seed, general) {
  const gen = general || AIB.generalById('desatnik');
  const rs = TR.create(AIB.cfgFor(gen, ARMY, ARMY, seed == null ? 7 : seed));
  TR.beginBattle(rs, true);                  // owner deploy phase: auto-place both armies + start the clash (what the UI's «В бой!» does)
  TR.apply(rs, { kind: 'tick', ms: 100 });   // the engine turns on rt + v9 at battle start
  return rs;
}

test('AIB knobs are present and sane', () => {
  const k = AIBK();
  assert.ok(k, 'BC.data.AIB exists');
  assert.equal(k.clockMs, 180000);
  assert.ok(k.tokens && k.tokens.cap >= k.tokens.start, 'token cap >= start');
  assert.ok(Array.isArray(k.generals) && k.generals.length === 3, 'three generals');
});

test('cfgFor builds a flank-commanded, hand-deploy player match: p1 NOT held (flank-driven) + hand-deploy + human, p2 on the general tier', () => {
  const cfg = AIB.cfgFor(AIB.generalById('temnik'), ARMY, ARMY, 3);
  assert.equal(cfg.deployPhase, true, 'owner: a manual pre-battle placement phase — the player sets the starting army, then «В бой!»');
  assert.ok(!cfg.hold, 'p1 is NOT held: the lane doctrines drive its figures through flankAction');
  assert.equal(cfg.handDeploy, true, 'p1 reinforces by hand from the deploy tray');
  assert.ok(cfg.elixMul > 1, 'the elixir trickle is sped up for faster deploys');
  assert.deepEqual(cfg.human, ['p1']);
  assert.equal(cfg.ai.p1, null, 'the player drives p1, not the engine brain');
  assert.equal(cfg.ai.p2, 'warlord', 'temnik → warlord tier');
  assert.deepEqual(cfg.armies, { p1: ARMY, p2: ARMY });
});

test('a lane doctrine actually drives p1 figures: after a flank order, flankAction returns an action for a p1 unit', () => {
  const rs = rtMatch(5);
  assert.equal(TR.flankOn(rs), true, 'the flank layer is live for a non-held side');
  // hold the centre, then storm it: the engine must accept both and flankAction must yield a (non-null) plan for a p1 figure
  ['hold', 'storm'].forEach((cmd) => {
    const inp = { kind: 'flank', side: 'p1', lane: 'C', cmd };
    assert.equal(TR.check(rs, inp), null, 'engine accepts ' + cmd + ' on C');
    TR.apply(rs, inp);
  });
  const mover = rs.units.find((u) => u.side === 'p1' && u.hp > 0 && (u.type === 'foot' || u.type === 'horse') && TR.laneOf(u.x) === 'C');
  assert.ok(mover, 'a p1 melee figure stands on the centre lane');
  const act = TR.flankAction(rs, mover);
  assert.ok(act && act.kind, 'flankAction gives that figure a concrete action under the lane doctrine');
});

test('toughen scales both sides\' structs and the live islands by the multiplier (mul<=1 is a no-op)', () => {
  const rs = rtMatch(11);
  const hq0 = rs.structs.p1.hq.hpMax, foeHq0 = rs.structs.p2.hq.hpMax;
  const isl = (rs.islands || []).find((i) => i && i.hp > 0), isl0 = isl ? isl.hpMax : null;
  AIB.toughen(rs, 2);
  assert.equal(rs.structs.p1.hq.hpMax, hq0 * 2, 'p1 HQ doubled');
  assert.equal(rs.structs.p2.hq.hpMax, foeHq0 * 2, 'p2 HQ doubled too (both sides)');
  if (isl) assert.equal(isl.hpMax, isl0 * 2, 'a live island doubled');
  const hq1 = rs.structs.p1.hq.hpMax;
  AIB.toughen(rs, 1);
  assert.equal(rs.structs.p1.hq.hpMax, hq1, 'mul<=1 leaves HP untouched');
});

test('the match actually starts: rt on, both lineups auto-placed, structs built', () => {
  const rs = rtMatch(11);
  assert.ok(rs.rt, 'real-time match');
  assert.ok(rs.units.length > 20, 'both lineups on the field');
  assert.ok(rs.structs && rs.structs.p1 && rs.structs.p2, 'HQ + towers for both sides');
});

test('the general ladder maps to the three engine tiers (unknown → veteran)', () => {
  assert.equal(AIB.tierOf(AIB.generalById('rekrut')), 'rookie');
  assert.equal(AIB.tierOf(AIB.generalById('desatnik')), 'veteran');
  assert.equal(AIB.tierOf(AIB.generalById('temnik')), 'warlord');
  assert.equal(AIB.generalById('nope').id, AIBK().generals[0].id, 'unknown id → first rung');
  assert.equal(AIB.tierOf({ tier: 'bogus' }), 'veteran', 'bad tier → veteran');
});

test('openingFlanks: three p1 lane orders matching AIB.opening, all legal on a fresh match', () => {
  const op = AIBK().opening;
  const fs = AIB.openingFlanks();
  assert.equal(fs.length, 3);
  const rs = rtMatch(5);
  fs.forEach((f) => {
    assert.equal(f.kind, 'flank');
    assert.equal(f.side, 'p1');
    assert.equal(f.cmd, op[f.lane], 'cmd comes from AIB.opening');
    assert.equal(TR.check(rs, f), null, 'the engine accepts the opening order on ' + f.lane);
  });
});

test('planMe gives the strongest brain MINUS the flanks (a lane order can never be overwritten)', () => {
  const rs = rtMatch(9);
  const inp = AIB.planMe(rs);
  assert.ok(Array.isArray(inp));
  assert.ok(!inp.some((x) => x && x.kind === 'flank'), 'no flank input ever leaks from planMe');
  const dead = TR.create(AIB.cfgFor(AIB.generalById('rekrut'), ARMY, ARMY, 1));
  dead.over = { winner: 'p2', reason: 'hq' };
  assert.deepEqual(AIB.planMe(dead), [], 'an ended match plans nothing');
});

test('Commands cost: per AIB.cost, default 1', () => {
  const c = AIBK().cost;
  assert.equal(AIB.costOf('hold'), c.hold);
  assert.equal(AIB.costOf('storm'), c.storm);
  assert.equal(AIB.costOf('attack'), c.attack);
  assert.equal(AIB.costOf('mystery'), 1, 'an unknown verb costs 1');
});

test('structHp sums HQ + both towers and drops destroyed structures', () => {
  const rs = rtMatch(4);
  const full = AIB.structHp(rs, 'p1');
  assert.ok(full > 0 && full === AIB.structHpMax(rs, 'p1'), 'full HP at the start');
  rs.structs.p1.L.down = true;   // knock a tower out
  assert.ok(AIB.structHp(rs, 'p1') < full, 'a downed tower no longer counts');
});

test('the comeback band: behind past the threshold speeds Command regen', () => {
  const rs = rtMatch(8);
  const base = AIB.regenMs(rs);
  assert.equal(AIB.behind(rs), false, 'even at the start');
  // gut the player's base-HP to fall well behind
  ['hq', 'L', 'R'].forEach((k) => { if (rs.structs.p1[k]) rs.structs.p1[k].hp = 1; });
  assert.equal(AIB.behind(rs), true, 'now trailing hard');
  assert.ok(AIB.regenMs(rs) < base, 'Commands regen faster while behind');
  assert.ok(AIB.regenMs(rs) >= 2000, 'but never below the 2s floor');
});

test('deterministic: the same seed yields the same auto-fight outcome', () => {
  const run = (seed) => {
    const r = TR.create(AIB.cfgFor(AIB.generalById('desatnik'), ARMY, ARMY, seed));
    TR.beginBattle(r, true);                   // owner deploy phase: auto-place both armies, then the clash runs
    for (let g = 0; !r.over && g < 4000; g++) TR.apply(r, { kind: 'tick', ms: 100 });
    return { winner: (r.over && r.over.winner) || null, reason: (r.over && r.over.reason) || null, t: r.t };
  };
  assert.deepEqual(run(21), run(21));
  const out = run(21);
  assert.ok(out.reason, 'the match concludes decisively (no hang)');
});
