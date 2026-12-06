'use strict';
/* Hybrid Auto («Автобитва»): headless matches — the player's autopilot (orders, gold kept, steady keeps the supers) against the AI
   with its own orders (foeOrders). Every pick is legal, every match finishes (or ends on time), the score is the count of enemy
   pieces eaten, a King at full health never dies to one blow, and the autopilot side is neither hopeless nor unbeatable. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { BC, E, mk } = require('./m3-helpers.js');
const AI = BC.ai, A3 = AI._m3;

const STANCES = ['steady', 'charge', 'guard'];
function kingHp(s) { const o = {}; s.board.forEach(function (p) { if (p && p.cls === 'K' && !p.npc) o[p.id] = p.hp; }); return o; }

function sim(seed, lvl, foeLvl) {
  let s = mk(null, { seed, mode: 'ai', ai: { p1: null, p2: foeLvl }, human: ['p1'], auto: { v: 1, pace: 'normal', view: 'key' } });
  const eaten = { p1: 0, p2: 0 }, used = { drop: 0, poor: 0 };
  let focusId = null;
  for (let k = 0; k < 320 && !s.over; k++) {
    let a;
    if (s.turn === 'p1') {
      const st = STANCES[Math.floor(k / 24) % 3];                      // the player changes the stance now and then
      if (k % 40 === 10) { const foe = s.board.filter(function (p) { return p && p.side === 'p2' && p.cls !== 'K'; }); focusId = foe.length ? foe[k % foe.length].id : null; }
      const orders = { stance: st, focusId, rally: k % 60 === 30 ? 'd5' : null, gold: false, keepSuper: true };
      const goldBefore = s.players.p1.m3 ? s.players.p1.m3.gold : 0;
      a = AI.plan(s, lvl, null, { deterministic: true, spells: false, orders }).action;
      if (a && (a.type === 'drop' || a.type === 'hire')) { used.drop++; if (goldBefore < BC.data.AUTO_M3.OVERFLOW) used.poor++; }
    } else a = AI.plan(s, foeLvl, null, { deterministic: true, foeOrders: true }).action;
    if (!a) break;
    const kh = kingHp(s);
    const r = E.apply(s, Object.assign({ t: 900 * (k + 1) }, a));          // throws on an illegal action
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
  return { winner: s.over.winner || null, draw: !!s.over.draw || s.over.winner == null, used };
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
