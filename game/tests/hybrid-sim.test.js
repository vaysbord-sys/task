'use strict';
/* Hybrid Auto («Автобитва»): headless matches — the player's autopilot (orders, gold kept, King care, the spell after the grace) against the AI
   with its own orders (foeOrders). Every pick is legal, every match finishes (or ends on time), the score is the count of enemy
   pieces eaten, a King at full health never dies to one blow, and the autopilot side is neither hopeless nor unbeatable. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { BC, E, mk } = require('./m3-helpers.js');
const AI = BC.ai, A3 = AI._m3;

const STANCES = ['steady', 'charge', 'guard'];
function kingHp(s) { const o = {}; s.board.forEach(function (p) { if (p && p.cls === 'K' && !p.npc) o[p.id] = p.hp; }); return o; }

/** the shell's autopilot options (ui-app.js autoOpts): the orders + gold kept + King care; the spell after the grace (autoSpell3) */
function pilotOpts(s, lvl, orders, bankedMs, leftMs) {
  const o = { deterministic: true, budget: 250, seed: s.cfg.seed, humanSide: 'p2', spells: A3.autoSpell3(s, 'p1', bankedMs, leftMs),
    orders: Object.assign({ gold: false, kingCare: true }, orders) };
  if (lvl === 'veteran') { o.casual = true; o.slack = 0.55; o.kingSafePly = 8; }
  return o;
}
function foeOpts(s, lvl) {
  const o = { deterministic: true, budget: 250, seed: s.cfg.seed, humanSide: 'p1', foeOrders: true };
  if (lvl === 'veteran') { o.casual = true; o.slack = 0.55; o.kingSafePly = 8; }
  return o;
}
function sim(seed, lvl, foeLvl, handsOff) {
  let s = mk(null, { seed, mode: 'ai', ai: { p1: null, p2: foeLvl }, human: ['p1'], auto: { v: 1, pace: 'normal', view: 'key' } });
  const eaten = { p1: 0, p2: 0 }, used = { drop: 0, poor: 0, spell: 0 };
  let focusId = null, banked = null;
  for (let k = 0; k < 320 && !s.over; k++) {
    let a;
    const t = 1200 * (k + 1);
    if (s.turn === 'p1') {
      const st = handsOff ? 'steady' : STANCES[Math.floor(k / 24) % 3];   // the player changes the stance now and then (or never touches it)
      if (!handsOff && k % 40 === 10) { const foe = s.board.filter(function (p) { return p && p.side === 'p2' && p.cls !== 'K'; }); focusId = foe.length ? foe[k % foe.length].id : null; }
      const orders = { stance: st, focusId, rally: !handsOff && k % 60 === 30 ? 'd5' : null };
      const goldBefore = s.players.p1.m3 ? s.players.p1.m3.gold : 0;
      const sp = E.m3.spell(s, 'p1');
      if (sp.charges > 0 && !sp.used) { if (banked == null) banked = t; } else banked = null;
      a = AI.plan(s, lvl, null, pilotOpts(s, lvl, orders, banked == null ? 0 : t - banked, Math.max(0, 240000 - t))).action;
      if (a && a.type === 'spell') used.spell++;
      if (a && (a.type === 'drop' || a.type === 'hire')) { used.drop++; if (goldBefore < BC.data.AUTO_M3.OVERFLOW) used.poor++; }
    } else a = AI.plan(s, foeLvl, null, foeOpts(s, foeLvl)).action;
    if (!a) break;
    const kh = kingHp(s);
    const r = E.apply(s, Object.assign({ t }, a));                      // throws on an illegal action
    r.events.forEach(function (e) {
      if (e.t === 'death' && (e.by === 'p1' || e.by === 'p2') && e.cls !== 'K') eaten[e.by]++;
      if (e.t === 'death' && e.cls === 'K' && e.id && kh[e.id] != null) assert.ok(kh[e.id] <= 1, 'seed ' + seed + ' ply ' + k + ': a King at ' + kh[e.id] + ' HP died to one blow');
    });
    s = r.state;
    if (focusId && !s.board.some(function (p) { return p && p.id === focusId; })) focusId = null;
    const sc = E.m3.score(s);
    assert.equal(sc.p1.total, eaten.p1, 'seed ' + seed + ' ply ' + k + ': p1 score = pieces eaten');
    assert.equal(sc.p2.total, eaten.p2, 'seed ' + seed + ' ply ' + k + ': p2 score = pieces eaten');
  }
  if (!s.over) s = E.apply(s, { type: 'timeUp' }).state;
  assert.ok(s.over, 'seed ' + seed + ': the match is over');
  assert.equal(s.over.score.p1.total, eaten.p1); assert.equal(s.over.score.p2.total, eaten.p2);
  return { winner: s.over.winner || null, draw: !!s.over.draw || s.over.winner == null, used, kingDead: s.over.reason === 'regicide' && s.over.winner === 'p2' };
}

test('hybrid sim 1: rookie autopilot vs rookie AI with orders — legal, finished, score = eaten, Kings take two blows, no poor drops', () => {
  let ok = 0, n = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const r = sim(seed, 'rookie', 'rookie');
    n++; if (r.winner === 'p1' || r.draw) ok++;
    assert.equal(r.used.poor, 0, 'seed ' + seed + ': the autopilot never spends under the overflow line');
  }
  const share = ok / n;
  assert.ok(share >= 0.2 && share <= 0.8, 'the autopilot side wins or draws ' + Math.round(share * 100) + '% (20–80%)');
});

test('hybrid sim 2: veteran autopilot vs veteran AI (a few games) stays legal and finishes', () => {
  for (let seed = 31; seed <= 32; seed++) {
    const r = sim(seed, 'veteran', 'veteran');
    assert.ok(r.winner === 'p1' || r.winner === 'p2' || r.draw);
    assert.equal(r.used.poor, 0);
  }
});

test('hybrid sim 3: the engine keeps cfg.auto in the state and the save (JSON) — the shell reads it back', () => {
  const s = mk(null, { seed: 3, mode: 'ai', ai: { p1: null, p2: 'veteran' }, human: ['p1'], auto: { v: 1, pace: 'fast', view: 'all' } });
  assert.deepEqual(s.cfg.auto, { v: 1, pace: 'fast', view: 'all' });
  const back = JSON.parse(JSON.stringify(s));
  assert.deepEqual(back.cfg.auto, s.cfg.auto);
  const plain = mk(null, { seed: 3, mode: 'ai', ai: { p1: null, p2: 'veteran' }, human: ['p1'] });
  assert.equal(plain.cfg.auto, undefined, 'a classic match has no auto block');
  assert.equal(typeof A3.autoOrders3(s, 'veteran', 'p2').stance, 'string');
});

test('hybrid sim 4: hands-off at Normal (veteran, Steady, no orders) is a fair fight, not a near-certain loss; the autopilot casts its spell', () => {
  let wins = 0, lost = 0, kingDead = 0, spells = 0;
  const N = 10, SP = BC.data.COMBAT_M3.SPELL, wo = SP.woundOnly;
  SP.woundOnly = true;                       // the game's own spells (other test files load with the per-army effects on)
  try {
    for (let seed = 1; seed <= N; seed++) {
      const r = sim(1000 + seed, 'veteran', 'veteran', true);
      if (r.winner === 'p1') wins++; else if (r.winner === 'p2') lost++;
      if (r.kingDead) kingDead++;
      if (r.used.spell) spells++;
      assert.equal(r.used.poor, 0);
    }
  } finally { SP.woundOnly = wo; }
  const share = wins / N;
  if (process.env.HY_LOG) console.log('hands-off', { wins, lost, kingDead, spells, N });
  assert.ok(share >= 0.3 && share <= 0.75, 'hands-off wins ' + Math.round(share * 100) + '% (30–75%), lost ' + lost + ', King killed ' + kingDead);
  assert.ok(kingDead <= N * 0.6, 'the player\'s King falls in ' + kingDead + ' of ' + N + ' (it fell in nearly all before King care and supers)');
  assert.ok(spells >= N * 0.6, 'the autopilot cast its spell in ' + spells + ' of ' + N + ' matches');
});
