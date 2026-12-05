/* V3 "Brawl" — the recovery rule and the V3 AI (docs/V3-mechanics.md §9, §10, §14.14) */
'use strict';
const test0 = require('node:test');
// round 5 switched natural events and spells off by data flag (COMBAT_M3.WX.off / SPELL.off); each test here turns them
// back on so their dormant code stays covered, and restores the shipped defaults after
const test = function (name, fn) {
  return test0(name, function (t) {
    const C = global.BC.data.COMBAT_M3, done = function () { C.WX.off = true; C.SPELL.off = true; };
    C.WX.off = false; C.SPELL.off = false;
    let r; try { r = fn(t); } catch (e) { done(); throw e; }
    if (r && typeof r.then === 'function') return r.then(function (v) { done(); return v; }, function (e) { done(); throw e; });
    done(); return r;
  });
};
const assert = require('node:assert');
const { BC, E, CM, mk, at, phase, facesFor, undaze, K1, K2 } = require('./m3-helpers.js');
const AI = BC.ai, D = BC.data;
const LEVELS = ['rookie', 'veteran', 'warlord'];

function key(a) { return [a.type, a.from || '', a.to || '', a.at || '', a.cls === undefined ? '' : String(a.cls), a.super ? 'S' : '', a.skill2 || '', a.promo || ''].join('|'); }
function legalSet(s) { const o = {}; E.legalActions(s, { supers: true, skills2: true }).forEach(function (a) { o[key(a)] = true; }); return o; }
function blockedVs(s, from, actorSq) { return E.legalActions(s, { supers: true, skills2: true }).filter(function (a) { return a.from === from && a.to === actorSq && a.type !== 'move'; }); }

test('m3 §14.14: attacked — the survivor may not strike back at that actor on its next ply, but may act against others', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }, { sq: 'a6', cls: 'N' }], p2: [K2, { sq: 'd6', cls: 'R' }] }), 'brawl');
  s = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', faces: facesFor(-7) }).state;   // a graze
  assert.strictEqual(at(s, 'd6').hp, 1);
  assert.strictEqual(E.m3.statusOf(s, 'd6').recover, 'p1-d4');
  // round 4: the wounded rook is dazed — it sits out this turn entirely; the recovery rule is checked without the daze
  assert.ok(E.m3.statusOf(s, 'd6').dazeNow);
  assert.ok(!E.legalActions(s).some(function (a) { return a.from === 'd6'; }), 'a dazed piece has no action');
  undaze(s);
  assert.deepStrictEqual(blockedVs(s, 'd6', 'd4'), []);
  assert.ok(E.legalActions(s).some(function (a) { return a.from === 'd6' && a.to === 'a6' && a.type === 'attack'; }));
  assert.ok(E.legalActions(s).some(function (a) { return a.from === 'd6' && a.type === 'move'; }));
  assert.throws(function () { E.apply(s, { type: 'attack', from: 'd6', to: 'd4', faces: [20, 1] }); });
  LEVELS.forEach(function (lv) {
    const a = AI.choose(s, lv, null, { deterministic: true });
    assert.ok(legalSet(s)[key(a)], lv + ' picks a legal action');
    assert.ok(!(a.from === 'd6' && a.to === 'd4'), lv + ' never strikes back at the actor');
  });
  // the flag lasts one ply of its side only
  s = E.apply(s, { type: 'move', from: 'h8', to: 'g8' }).state;
  s = E.apply(s, { type: 'move', from: 'a6', to: 'b8' }).state;
  assert.ok(E.legalActions(s).some(function (a) { return a.from === 'd6' && a.to === 'd4' && a.type === 'attack'; }));
});

test('m3 §14.14 (round 5): failed-recruit targets are flagged too; a successful recruit is not', function () {
  let r = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }, { sq: 'g4', cls: 'B' }], p2: [K2, { sq: 'f5', cls: 'P' }] }), 'recruit');
  r = E.apply(r, { type: 'recruit', from: 'd4', to: 'f5', faces: [5, 10] }).state;
  assert.strictEqual(at(r, 'f5').side, 'p2');
  assert.strictEqual(E.m3.statusOf(r, 'f5').recover, 'p1-d4');
  assert.deepStrictEqual(blockedVs(r, 'f5', 'd4'), []);
  assert.ok(E.legalActions(r).some(function (a) { return a.from === 'f5' && a.to === 'g4' && a.type === 'attack'; }));
  let ok = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'f5', cls: 'P' }] }), 'recruit');
  ok = E.apply(ok, { type: 'recruit', from: 'd4', to: 'f5', faces: [20, 1] }).state;
  assert.strictEqual(at(ok, 'f5').m3.rec, null);
});

test('m3 §10: the AI answers a pending rank-3 promotion by rule (pawn → Rook, or Knight when that gives check; B/N/R → Queen)', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'P', wins: 2 }], p2: [K2, { sq: 'e5', cls: 'N' }, { sq: 'a7', cls: 'P' }] }), 'brawl');
  s = E.apply(s, { type: 'attack', from: 'd4', to: 'e5', faces: [20, 1] }).state;
  LEVELS.forEach(function (lv) { assert.deepStrictEqual(AI.choose(s, lv, null, { deterministic: true }), { type: 'promo3', id: 'p1-d4', cls: 'R' }); });
  // a Knight on f7 would check h8
  let n = phase(mk({ p1: [K1, { sq: 'e6', cls: 'P', wins: 2 }], p2: [K2, { sq: 'f7', cls: 'B' }, { sq: 'a7', cls: 'P' }] }), 'brawl');
  n = E.apply(n, { type: 'attack', from: 'e6', to: 'f7', faces: [20, 1] }).state;
  assert.strictEqual(AI.choose(n, 'veteran', null, { deterministic: true }).cls, 'N');
  let q = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: 3 }], p2: [K2, { sq: 'd6', cls: 'N' }] }), 'brawl');      // B/N/R: at rank 4
  q = E.apply(q, { type: 'attack', from: 'd4', to: 'd6', faces: [20, 1] }).state;
  assert.strictEqual(AI.choose(q, 'rookie', null, { deterministic: true }).cls, 'Q');
});

test('m3 §10 (round 4): the AI casts its one-tap spell before its move when the enemy is crowded (Zhuge Volley)', function () {
  const s = phase(mk({ p1: [K1, { sq: 'b2', cls: 'P' }, { sq: 'c2', cls: 'P' }], p2: [K2, { sq: 'd6', cls: 'R' }, { sq: 'e6', cls: 'Q' }, { sq: 'f6', cls: 'R' }, { sq: 'e7', cls: 'B' }] }, { armies: { p1: 'china', p2: 'maurya' } }), 'brawl');
  s.players.p1.m3.spell = 1;
  ['veteran', 'warlord'].forEach(function (lv) {
    const a = AI.choose(s, lv, null, { deterministic: true });
    assert.strictEqual(a.type, 'spell', lv);
    assert.strictEqual(a.at, undefined, lv + ' does not aim (the engine picks the zone)');
    const ev = E.apply(s, a).events.find(function (e) { return e.t === 'm3spell'; });
    assert.ok(ev.tiles.some(function (t) { return ['d6', 'f6', 'e7'].indexOf(t) >= 0; }), lv + ' the random zone holds an eligible enemy');
  });
  s.players.p1.m3.spell = 0;
  assert.notStrictEqual(AI.choose(s, 'veteran', null, { deterministic: true }).type, 'spell');
});

test('m3 §10: headless AI-vs-AI at every level — only legal actions, and the V3 tools (drop, spell) get used, NPCs appear and act', function () {
  const tally = { npc: 0, npcAct: 0, rob: 0, drop: 0, spell: 0, recruit: 0, attack: 0, super: 0 };
  LEVELS.forEach(function (lv, g) {
    const seed = 777 + g * 31;
    let s = E.newMatch({ tier: 'v4', mech: 'v3', seed, mode: 'ai', ai: { p1: lv, p2: lv }, clock: { ms: 300000 }, armies: { p1: ['tokugawa', 'maurya', 'china'][g], p2: ['china', 'tokugawa', 'maurya'][g] } });
    let guard = 0;
    while (!s.over && guard++ < 200) {
      if (s.ply >= CM.MATCH_PLY) { s = E.apply(s, { type: 'timeUp' }).state; break; }
      const a = AI.choose(s, lv, null, { deterministic: true });
      assert.ok(legalSet(s)[key(a)], lv + ' ply ' + s.ply + ': ' + JSON.stringify(a) + ' is legal');
      tally[a.type] = (tally[a.type] || 0) + 1;
      if (a.super) tally.super++;
      const r = E.apply(s, a);
      r.events.forEach(function (e) { if (e.t === 'm3npc') tally.npc++; if (e.t === 'm3npcAct') tally.npcAct++; });
      s = r.state;
    }
    assert.ok(s.over, lv + ' finished');
    assert.ok(['regicide', 'time'].indexOf(s.over.reason) >= 0 || s.over.reason, lv + ' ended: ' + s.over.reason);
  });
  assert.strictEqual(tally.rob, 0, 'round 5: no Theft');
  assert.ok(tally.npc > 0 && tally.npcAct > 0, 'NPCs: ' + tally.npc + ' / ' + tally.npcAct);
  assert.ok(tally.drop > 0, 'drops: ' + tally.drop);
  assert.ok(tally.spell > 0, 'spells: ' + tally.spell);
  assert.ok(tally.attack > tally.drop, 'attacks still dominate');
});

test('m3: V1 / V2 AI paths are untouched by V3 (no m3 state, plan2 / plan unchanged)', function () {
  const s1 = E.newMatch({ tier: 'v4', seed: 5, mode: 'ai', ai: { p1: null, p2: 'veteran' } });
  assert.strictEqual(s1.m3, undefined);
  assert.strictEqual(E.mech(s1) === 'v3', false);
  const a = AI.choose(s1, 'veteran', null, { deterministic: true });
  assert.ok(['move', 'attack'].indexOf(a.type) >= 0);
  assert.ok(D.COMBAT_M3 && AI.L3 && AI.L3.veteran);
});
