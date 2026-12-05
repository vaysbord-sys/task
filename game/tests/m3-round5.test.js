/* V3 "Brawl" — owner round 5 (2026-12-05): strict chess attack geometry for every piece-targeting action, V2's bounty hunt,
 * kill-only coins (no Theft / Strike + Theft / loot / chest), one spell per match, neutral NPCs in Mayhem, the AI preview of
 * NPC strikes and the cinematic shop (docs/V3-mechanics.md §3, §4, §5, §7, §8.4). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { BC, E, CM, mk, at, idx, phase, K1, K2 } = require('./m3-helpers.js');
const U = BC.util;
const rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
const WIN = [20, 1];

/** an independent chess capture check: may the piece on a capture on d (sliders blocked by any piece in between)? */
function chessCaptures(s, a, d) {
  const p = s.board[a], N = s.size, ac = a % N, ar = (a - ac) / N, dc = d % N, dr = (d - dc) / N, x = dc - ac, y = dr - ar;
  const clear = function () {
    const sx = Math.sign(x), sy = Math.sign(y), n = Math.max(Math.abs(x), Math.abs(y));
    for (let k = 1; k < n; k++) if (s.board[(ar + sy * k) * N + ac + sx * k]) return false;
    return true;
  };
  const range = p.npc ? p.npc.range : 99, dist = Math.max(Math.abs(x), Math.abs(y));
  switch (p.cls) {
    case 'P': return Math.abs(x) === 1 && y === (p.side === 'p1' ? 1 : -1);
    case 'N': return (Math.abs(x) === 1 && Math.abs(y) === 2) || (Math.abs(x) === 2 && Math.abs(y) === 1);
    case 'K': return dist === 1;
    case 'B': return Math.abs(x) === Math.abs(y) && x !== 0 && dist <= range && clear();
    case 'R': return (x === 0) !== (y === 0) && dist <= range && clear();
    case 'Q': return (Math.abs(x) === Math.abs(y) || x === 0 || y === 0) && dist > 0 && dist <= range && clear();
    default: return false;
  }
}
const TARGETING = { attack: 1, recruit: 1, rob: 1 };
/** every legal piece-targeting action of the side to move (all options on), checked against chess capture geometry */
function checkAll(s, label) {
  let n = 0;
  E.legalActions(s, { supers: true, skills2: true, drops: false, spells: false }).forEach(function (a) {
    if (!TARGETING[a.type]) return;
    n++;
    const f = idx(a.from), t = idx(a.to);
    assert.ok(chessCaptures(s, f, t), label + ': ' + JSON.stringify(a) + ' (' + s.board[f].cls + ' ' + s.board[f].side + ') breaks chess capture geometry');
    assert.notStrictEqual(a.type, 'rob', 'no Theft any more');
  });
  return n;
}

test('m3 r5 3: every V3 target-action (attack, super, class skill, recruit) follows chess capture geometry — all classes, both sides', function () {
  // a crowded middle: pawns face each other head-on and side by side, sliders are blocked, knights jump
  const crowd = {
    p1: [{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'P' }, { sq: 'e4', cls: 'P' }, { sq: 'c3', cls: 'N' }, { sq: 'f4', cls: 'B' }, { sq: 'a4', cls: 'R' }, { sq: 'd3', cls: 'Q' }, { sq: 'h4', cls: 'P' }],
    p2: [{ sq: 'e8', cls: 'K' }, { sq: 'd5', cls: 'P' }, { sq: 'e5', cls: 'P' }, { sq: 'c4', cls: 'P' }, { sq: 'g4', cls: 'P' }, { sq: 'b5', cls: 'N' }, { sq: 'g5', cls: 'B' }, { sq: 'a6', cls: 'R' }, { sq: 'd6', cls: 'Q' }, { sq: 'e3', cls: 'N' }]
  };
  let total = 0;
  [11, 12, 13].forEach(function (seed) {
    ['recruit', 'mayhem'].forEach(function (ph) {
      const s = phase(mk(crowd, { seed }), ph);
      s.players.p1.elixir = 5; s.players.p2.elixir = 5;
      total += checkAll(s, 'p1 ' + ph);
      s.turn = 'p2';
      total += checkAll(s, 'p2 ' + ph);
    });
  });
  // the standard army after a few AI plies, the King next to enemies
  let s = phase(mk(null, { seed: 21 }), 'mayhem');
  for (let k = 0; k < 24 && !s.over; k++) { total += checkAll(s, 'ply ' + s.ply); s = E.apply(s, BC.ai.choose(s, 'rookie', null, { deterministic: true })).state; }
  assert.ok(total > 40, 'enough target-actions checked: ' + total);
  // the owner's case: a pawn never strikes or recruits sideways or straight ahead
  const side = phase(mk({ p1: [K1, { sq: 'd4', cls: 'P' }], p2: [K2, { sq: 'c4', cls: 'P' }, { sq: 'e4', cls: 'N' }, { sq: 'd5', cls: 'B' }, { sq: 'e5', cls: 'R' }] }), 'mayhem');
  const pa = E.legalActions(side).filter(function (a) { return a.from === 'd4' && TARGETING[a.type]; }).map(function (a) { return a.to; });
  assert.deepStrictEqual(Array.from(new Set(pa)), ['e5']);
});

test('m3 r5 1: rank 3 makes a named veteran — announcement, +2 to hit it, its killer takes rank × 2 more coins and the hunter ribbon', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: 2, promoted3: true }], p2: [K2, { sq: 'd6', cls: 'N' }, { sq: 'b5', cls: 'B' }] }), 'brawl');
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', faces: WIN });
  const ev = r.events.find(function (e) { return e.t === 'm3bounty'; });
  assert.ok(ev && ev.id === 'p1-d4' && ev.rank === 3 && ev.name, 'the bounty announcement');
  s = r.state;
  assert.strictEqual(at(s, 'd6').fame, true);
  const h = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R', wins: 3 }], p2: [K2, { sq: 'b6', cls: 'B' }] }), 'brawl');
  h.turn = 'p2';
  // the bishop b6 hits d4 (diagonal) at +2 Bounty
  const ob = E.odds(h, 'b6', 'd4');
  assert.ok(ob.atk.lines.some(function (l) { return l.kind === 'fame' && l.value === 2; }));
  const k = E.apply(h, { type: 'attack', from: 'b6', to: 'd4', faces: WIN });
  assert.strictEqual(k.state.players.p2.m3.gold, CM.KILL.R + 3 + 3 * CM.BOUNTY.mult);
  const cev = k.events.find(function (e) { return e.t === 'combat'; });
  assert.ok(cev.hunt && cev.hunt.gold === 6 && cev.loot.gold === CM.KILL.R + 3 + 6);
  assert.strictEqual(E.m3.bountyGold(h, 'd4'), 6);
});

test('m3 r5 5: coins only from kills — a wound, a miss and a backfire that does not kill pay nothing; no chest at the grant ticks', function () {
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'B' }] }), 'brawl');
  [[5, 13], [1, 15], [1, 20]].forEach(function (f) {
    const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', faces: f });
    assert.strictEqual(r.state.players.p1.m3.gold + r.state.players.p2.m3.gold, 0, JSON.stringify(f));
    assert.ok(!r.events.some(function (e) { return e.t === 'm3loot'; }));
  });
  const k = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', faces: WIN });
  assert.strictEqual(k.state.players.p1.m3.gold, CM.KILL.B);
  assert.strictEqual(E.m3.killGold(s, 'e6'), CM.KILL.B);
});

test('m3 r5 7: one spell per side per match — after the cast the charge never returns; the API reports used', function () {
  let s = phase(mk({ p1: [K1, { sq: 'd2', cls: 'P' }], p2: [K2, { sq: 'd5', cls: 'P' }, { sq: 'e5', cls: 'N' }, { sq: 'c5', cls: 'B' }] }), 'brawl');
  s.players.p1.m3.spell = 1;
  const r = E.apply(s, { type: 'spell' });
  s = r.state;
  assert.strictEqual(s.players.p1.m3.casts, 1); assert.strictEqual(E.m3.spell(s, 'p1').used, true);
  assert.ok(!E.legalActions(s).some(function (a) { return a.type === 'spell'; }));
});

test('m3 r5 4: NPCs — drop every 15 s of Mayhem (ply column too), never next to a King, middle ranks, max 3, neutral, no score', function () {
  CM.NPC.on = true; try {   // round 7: NPCs are off by default (owner) — the dormant code stays covered
  let s = mk(null, { seed: 5, clock: null });
  const evs = [];
  for (let k = 0; k < 120 && !s.over; k++) {
    const acts = E.legalActions(s, { spells: false, robs: false, drops: false });
    const a = acts.find(function (x) { return x.type === 'move'; }) || acts[0];
    const r = E.apply(s, a);
    evs.push.apply(evs, r.events.map(function (e) { return Object.assign({ ply: r.state.ply }, e); }));
    s = r.state;
    assert.ok(E.m3.npcCount(s) <= CM.NPC.max);
  }
  const drops = evs.filter(function (e) { return e.t === 'm3npc'; });
  const SC = E.m3.sched(s);
  assert.ok(drops.length >= 2, 'drops: ' + drops.length);
  assert.strictEqual(drops[0].ply, SC.plyOf(SC.npcAt(0)), 'panel round: the first drop at 1:00 (ply column)');
  drops.forEach(function (d) { assert.ok(CM.NPC.kinds.indexOf(d.kind) >= 0 && d.name && d.name.ru && !/[A-Za-z]/.test(d.name.ru)); });
  const npc = s.board.find(function (p) { return p && p.npc; });
  if (npc) {
    assert.strictEqual(npc.side, 'npc'); assert.ok(npc.hp >= 1 && npc.hp <= 2);
    const sc = E.m3.score(s), mat = { p1: 0, p2: 0 };
    s.board.forEach(function (p) { if (p && !p.npc) mat[p.side] += BC.data.MATERIAL[p.cls] || 0; });
    assert.deepStrictEqual([sc.p1.material, sc.p2.material], [mat.p1, mat.p2], 'NPCs never count for material');
  }
  // the drop square: never next to a King, the middle 4 ranks while any is free
  const t = phase(mk({ p1: [K1], p2: [K2] }, { seed: 9 }), 'mayhem');
  for (let k = 0; k < 20; k++) {
    const i = E._.m3NpcSquare(t), r = Math.floor(i / 8);
    assert.ok(r >= 2 && r <= 5, 'middle ranks');
    assert.ok(U.cheb(i, idx('a1'), 8) > 1 && U.cheb(i, idx('h8'), 8) > 1);
  }
  } finally { CM.NPC.on = false; }
});

test('m3 r5 4: an NPC strikes either side through the dice battle, never takes the King\'s last heart, steps toward the nearest piece; players kill it for coins', function () {
  CM.NPC.thug.aggro = true;   // panel round: no NPC is aggro by default; the dormant strike code stays covered here
  try { npcStrikeBody(); } finally { CM.NPC.thug.aggro = true; }
});
function npcStrikeBody() {
  // a thug (rook, range 2) next to a p1 pawn
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'P' }], p2: [K2, { sq: 'g7', cls: 'P' }] }), 'mayhem');
  const env = { ev: [], faces: [20, 1] };
  E._.m3NpcSpawn(s, env);
  const n = s.board.find(function (p) { return p && p.npc; });
  s.board[s.board.indexOf(n)] = null;
  n.cls = 'R'; n.npc = { kind: 'thug', range: 2 }; s.board[idx('d6')] = n;
  E._.m3NpcAct(s, env);
  const cev = env.ev.find(function (e) { return e.t === 'combat'; });
  assert.ok(cev && cev.npc === 'thug' && cev.side === 'npc' && cev.to === 'd4', 'it strikes the pawn two squares down its file');
  assert.ok(env.ev.some(function (e) { return e.t === 'm3npcAct' && e.act === 'attack'; }));
  assert.ok(cev.lines.att.some(function (l) { return l.kind === 'npc'; }), 'the wild line');
  assert.strictEqual(at(s, 'd4').hp, 1, 'a landed NPC blow takes 1 heart (never a K.O. outright)');
  // the King: left at 1 HP
  const k = phase(mk({ p1: [{ sq: 'd4', cls: 'K', hp: 1 }], p2: [K2] }), 'mayhem');
  const e2 = { ev: [], faces: [20, 1] };
  E._.m3NpcSpawn(k, e2);
  const n2 = k.board.find(function (p) { return p && p.npc; });
  k.board[k.board.indexOf(n2)] = null; n2.cls = 'Q'; n2.npc = { kind: 'thug', range: 1 }; k.board[idx('d5')] = n2;
  E._.m3NpcAct(k, e2);
  assert.strictEqual(at(k, 'd4').cls, 'K'); assert.strictEqual(at(k, 'd4').hp, 1);
  assert.ok(e2.ev.find(function (e) { return e.t === 'combat'; }).kingSpared);
  // nothing in reach: a step toward the nearest piece
  const m = phase(mk({ p1: [K1, { sq: 'b4', cls: 'P' }], p2: [K2] }), 'mayhem');
  const e3 = { ev: [] };
  E._.m3NpcSpawn(m, e3);
  const n3 = m.board.find(function (p) { return p && p.npc; });
  m.board[m.board.indexOf(n3)] = null; n3.cls = 'R'; n3.npc = { kind: 'thug', range: 2 }; m.board[idx('e5')] = n3;
  E._.m3NpcAct(m, e3);
  const mv = e3.ev.find(function (e) { return e.t === 'm3npcAct'; });
  assert.strictEqual(mv.act, 'move');
  assert.strictEqual(U.cheb(idx(mv.to), idx('b4'), 8), 1, 'it closes on the pawn');
  // a player kills an NPC: its purse, no capture record, no material
  const p = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2] }), 'mayhem');
  E._.m3NpcSpawn(p, { ev: [] });
  const n4 = p.board.find(function (q) { return q && q.npc; });
  p.board[p.board.indexOf(n4)] = null; n4.npc = { kind: 'robber', range: 1 }; n4.cls = 'N'; p.board[idx('d7')] = n4;
  assert.ok(E.legalActions(p).some(function (a) { return a.type === 'attack' && a.to === 'd7'; }), 'players attack NPCs with normal chess geometry');
  assert.ok(!E.legalActions(p).some(function (a) { return a.type === 'recruit' && a.to === 'd7'; }), 'never recruit an NPC');
  const r = E.apply(p, { type: 'attack', from: 'd4', to: 'd7', faces: WIN });
  assert.strictEqual(r.state.players.p1.m3.gold, CM.NPC.robber.gold);
  assert.strictEqual(r.state.players.p1.captured.length, 0);
  assert.ok(r.events.some(function (e) { return e.t === 'm3npcGone' && e.by === 'p1'; }));
}

test('m3 r5 4: the AI handles NPCs — it takes a free NPC purse and never crashes with NPCs on the board', function () {
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }, { sq: 'a2', cls: 'P' }], p2: [K2, { sq: 'h7', cls: 'P' }, { sq: 'g7', cls: 'P' }] }), 'mayhem');
  E._.m3NpcSpawn(s, { ev: [] });
  const n = s.board.find(function (q) { return q && q.npc; });
  s.board[s.board.indexOf(n)] = null; n.npc = { kind: 'robber', range: 1 }; n.cls = 'N'; n.hp = 1; s.board[idx('d7')] = n;
  ['rookie', 'veteran', 'warlord'].forEach(function (lv) {
    const a = BC.ai.choose(s, lv, null, { deterministic: true });
    assert.doesNotThrow(function () { E.apply(s, a); });
    if (lv !== 'rookie') assert.deepStrictEqual([a.type, a.from, a.to], ['attack', 'd4', 'd7'], lv);
  });
});

test('m3 r5 2/6: UI wiring — NPC strikes previewed before their battle, AI drops / spells highlighted, the cinematic shop and the affordable alert', function () {
  const hud = rd('js/ui-hud.js'), fx = rd('js/ui-fx.js'), m3 = rd('js/ui-m3.js'), bd = rd('js/ui-board.js'), css = rd('css/m3.css');
  assert.ok(/npcPreview/.test(hud) && /npcPreview/.test(fx), 'the battle of an NPC strike waits for its preview');
  assert.ok(/ev\.npc/.test(fx));
  assert.ok(/action\.type === 'drop'/.test(hud) && /action\.type === 'spell'/.test(hud) && /action\.type === 'recruit'/.test(hud), 'AI drops, spells and recruits are shown first');
  assert.ok(/'data-testid': 'shop-portrait'/.test(m3) && /b\.classList\.add\('ping'\)/.test(m3) && /\.m3-ri\.can/.test(css) && /\.m3-ri\.ping\{/.test(css), 'panel round: the afford card is now a gold pulse on the portrait');
  assert.ok(/npc-/.test(bd) && /onerror/.test(bd), 'NPC art falls back when a file is missing');
  assert.ok(/m3bounty/.test(m3) && /m3hunt|ev\.hunt/.test(fx));
  ['m3.bounty.ann', 'm3.hunt.rib', 'm3.hunt.q', 'm3.afford', 'm3.npc.title', 'm3.npc.ann', 'm3.spell.used'].forEach(function (k) {
    assert.ok(BC.i18n.DICT.en[k] && BC.i18n.DICT.ru[k], k);
  });
});

test('m3 r5: an NPC vs a non-human piece resolves on the board (no battle window); the combat event names the defender side', () => {
  const fx = require('fs').readFileSync(require('path').join(__dirname, '..', 'js/ui-fx.js'), 'utf8');
  assert.match(fx, /if \(ev\.npc && hum\.indexOf\(ev\.defSide\) < 0\) return npcBoardFight\(/);
  assert.match(fx, /function npcBoardFight\(ev, ctx, related, moveIn, k\)/);
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/engine.js'), 'utf8'), /side: 'npc', defSide: def\.side,/);
});

test('m3 r5 (owner) + round 7: natural events stay off; the commander spell is back ON (one per side a match); NPCs off; no phase text', () => {
  const CM5 = BC.data.COMBAT_M3, data = rd('js/data.js');
  assert.match(data, /SPELL:\{ off:false,/); assert.match(data, /WX:\{ off:true,/); assert.match(data, /NPC:\{ on:false,/); assert.match(data, /UI:\{ phaseText:false, badges1:true, fastBattle:false, wheel:false \}/);
  CM5.WX.off = true; CM5.SPELL.off = false; CM5.NPC.on = false;   // the shipped defaults (another test file may have flipped them)
  let s = E.newMatch({ tier: 'v4', mech: 'v3', seed: 77, mode: 'ai', ai: { p1: 'veteran', p2: 'veteran' }, clock: { ms: 240000 }, armies: { p1: 'tokugawa', p2: 'maurya' } });
  let wx = 0, charge = 0, npc = 0, legal = 0;
  for (let i = 0; i < 160 && !s.result; i++) {
    const acts = E.legalActions(s, {});
    if (acts.some(a => a.type === 'spell')) legal++;
    const mv = acts.filter(a => a.type === 'move'); if (!mv.length) break;
    const r = E.apply(s, Object.assign({ t: Math.min(239000, i * 1600) }, mv[(i * 7) % mv.length]));
    r.events.forEach(e => { if (/^m3wx/.test(e.t)) wx++; if (e.t === 'm3charge') charge++; if (e.t === 'm3npc') npc++; });
    s = r.state;
  }
  assert.strictEqual(wx, 0, 'no telegraph / weather'); assert.ok(charge >= 2, 'each side gets its spell charge: ' + charge);
  assert.ok(legal > 0, 'the spell becomes castable'); assert.strictEqual(npc, 0, 'no NPC drops');
  const m3 = require('fs').readFileSync(require('path').join(__dirname, '..', 'js/ui-m3.js'), 'utf8');
  assert.match(m3, /if \(!BC\.data\.COMBAT_M3\.SPELL\.off\) row\.appendChild\(spB\)/);
  assert.match(m3, /UI\.phaseText === false\) \{ sound/);
});

test('m3 r5 (owner) + panel round: at most 3 NPCs a whole match, 2 on the board; none strikes; any NPC in reach is hired for coins', () => {
  assert.strictEqual(CM.NPC.total, 3); assert.strictEqual(CM.NPC.max, 2);
  assert.deepStrictEqual(CM.NPC.kinds.filter(k => CM.NPC[k].aggro), ['robber','thug']);
  CM.NPC.kinds.forEach(k => { const h = CM.NPC[k].hire; assert.ok(h >= 4 && h <= 8, k + ' hire ' + h);
    const say = CM.NPC.SAY[k]; ['appear', 'hire', 'die'].concat(CM.NPC[k].aggro ? ['attack'] : []).forEach(w => {
      assert.ok(say[w] && say[w][0] && say[w][1] && say[w][1].length <= 50 && say[w][0].length <= 50 && !/[A-Za-z]/.test(say[w][1]), k + ' ' + w); }); });
  // the whole-match cap
  const s = phase(mk({ p1: [K1], p2: [K2] }), 'mayhem');
  const env = { ev: [] };
  for (let i = 0; i < 8; i++) { E._.m3NpcSpawn(s, env); s.board.forEach((p, j) => { if (p && p.npc) s.board[j] = null; }); }
  assert.strictEqual(env.ev.filter(e => e.t === 'm3npc').length, 3);
  assert.ok(env.ev.some(e => e.t === 'm3npcSkip' && e.reason === 'total'));
  assert.ok(env.ev.find(e => e.t === 'm3npc').say, 'an appearing NPC says a line');
  // a peaceful monk never strikes a piece in reach
  const m = phase(mk({ p1: [K1, { sq: 'd4', cls: 'P' }], p2: [K2] }), 'mayhem');
  E._.m3NpcSpawn(m, { ev: [] });
  const n = m.board.find(p => p && p.npc); m.board[m.board.indexOf(n)] = null; n.cls = 'B'; n.npc = { kind: 'monk', range: 8 }; m.board[idx('f6')] = n;
  const e2 = { ev: [] }; for (let i = 0; i < 6; i++) E._.m3NpcAct(m, e2);
  assert.ok(!e2.ev.some(e => e.t === 'combat'), 'the monk never attacks');
  // hire: a rook reaches the thief, pays 5, the thief joins p1 with its art and short pattern
  const h = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2] }), 'mayhem');
  E._.m3NpcSpawn(h, { ev: [] });
  const t = h.board.find(p => p && p.npc); h.board[h.board.indexOf(t)] = null; t.cls = 'Q'; t.npc = { kind: 'thief', range: 1 }; t.skin = 'npc-thief'; h.board[idx('d7')] = t;
  h.players.p1.m3.gold = 4;
  assert.strictEqual(E.m3.canHire(h, 'd4', 'd7').why, 'gold');
  h.players.p1.m3.gold = 9;
  assert.ok(E.legalActions(h).some(a => a.type === 'hire' && a.from === 'd4' && a.to === 'd7'));
  assert.strictEqual(E.m3.deceitRows(h, 'd4', 'd7')[0].slot, 'hire');
  const r = E.apply(h, { type: 'hire', from: 'd4', to: 'd7' });
  const hp = at(r.state, 'd7');
  assert.ok(hp.side === 'p1' && !hp.npc && hp.hired.kind === 'thief' && hp.skin === 'npc-thief');
  assert.strictEqual(r.state.players.p1.m3.gold, 4); assert.strictEqual(r.state.turn, 'p2');
  assert.ok(r.events.some(e => e.t === 'm3hire' && e.gold === 5 && e.say));
  // Play starts the match at once (no Tutorial sheet)
  assert.doesNotMatch(rd('js/ui-screens.js'), /if \(!done && !pr\.chooserSeen\) \{ chooser\(st\); return; \}/);
});

test('m3 panel round: NPCs drop at 1:00 / 1:35 / 2:10 (clock column) and any still standing leaves at 3:00', () => {
  CM.NPC.on = true; try {   // round 7: NPCs are off by default (owner) — the dormant code stays covered
  const SC = E.m3.sched(mk({ p1: [K1], p2: [K2] }));
  assert.deepStrictEqual([0, 1, 2].map(k => SC.npcAt(k)), [60000, 95000, 130000]);
  assert.strictEqual(SC.npcAt(3), Infinity); assert.strictEqual(SC.npcLeave, 180000);
  const s = phase(mk({ p1: [K1], p2: [K2] }), 'mayhem');
  s.m3.stamped = true;
  const env = { ev: [] };
  s.m3.t = 61000; E._.m3Boundary(s, env);
  assert.strictEqual(E.m3.npcCount(s), 1);
  s.m3.t = 100000; E._.m3Boundary(s, env);
  s.m3.t = 135000; E._.m3Boundary(s, env);
  assert.ok(E.m3.npcCount(s) <= 2);
  s.m3.t = 181000; E._.m3Boundary(s, env);
  assert.strictEqual(E.m3.npcCount(s), 0);
  assert.ok(env.ev.some(e => e.t === 'm3npcLeave'));
  } finally { CM.NPC.on = false; }
});
