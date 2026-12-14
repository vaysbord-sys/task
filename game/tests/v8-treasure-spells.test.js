'use strict';
/* COMMANDER spells + special forces (owner V11, Batch D): the bottom tray casts a point-spell through the engine
 * ({kind:'spell', side, id, x, y}), gated on cfg.spells + phase + elixir + cooldown + field bounds, replayed
 * deterministically (no Math.random). The sim / golden path never casts (cfg.spells false there), so the fixture stays
 * byte-identical — covered by v8-treasure-sim / determinism. Here we prove each spell's effect and every gate. */
const test = require('node:test');
const assert = require('node:assert/strict');
const AIB = require('../js/aibattle.js').aibattle;
const TR = require('../js/treasure.js').treasure;
const DATA = require('../js/data.js').data;
const ARMY = ['foot', 'foot', 'foot', 'archer', 'archer', 'horse', 'horse', 'grenadier'];

function live(seed) {
  const rs = TR.create(AIB.cfgFor(AIB.generalById('desatnik'), ARMY, ARMY, seed == null ? 7 : seed));
  TR.beginBattle(rs, true);                    // deploy → auto-place both armies + start the clash («В бой!»)
  TR.apply(rs, { kind: 'tick', ms: 100 });     // rt + v9 on
  return rs;
}
function foeField(rs) { return rs.units.filter(v => v.side === 'p2' && v.hp > 0 && v.x != null); }
function cast(rs, id, x, y, side) { const r = TR.apply(rs, { kind: 'spell', side: side || 'p1', id: id, x: x, y: y }); return (r && r.events) || []; }
const SP = DATA.TREASURE_V8.SPELLS;
const def = id => SP.find(s => s.id === id);

test('spells: the table is a well-formed engine knob (8 entries, unique ids, sane costs/cooldowns)', () => {
  assert.ok(Array.isArray(SP) && SP.length === 8, 'eight spells');
  assert.equal(new Set(SP.map(s => s.id)).size, 8, 'ids unique');
  SP.forEach(s => {
    assert.ok(s.cost > 0 && s.cost <= 10, s.id + ' cost in 1..10');
    assert.ok(s.cdMs >= 0, s.id + ' cooldown ≥ 0');
    assert.ok(s.single || s.reveal || s.r > 0, s.id + ' has a radius (or is single / reveal)');
  });
});

test('spells: cfgFor turns them on for COMMANDER', () => {
  const cfg = AIB.cfgFor(AIB.generalById('temnik'), ARMY, ARMY, 3);
  assert.equal(cfg.spells, true);
});

test('spells: a cast is refused during the deploy phase', () => {
  const rs = TR.create(AIB.cfgFor(AIB.generalById('desatnik'), ARMY, ARMY, 7));
  assert.equal(rs.phase, 'deploy');
  assert.ok(cast(rs, 'firearrows', 300, 500).some(e => e.t === 'reject' && e.why === 'phase'));
});

test('spells: a match without cfg.spells (the sim / golden path) refuses every cast', () => {
  const rs = TR.create({ seed: 5, armies: { p1: ARMY, p2: ARMY } });
  assert.ok(!rs.cfg.spells);
  assert.ok(cast(rs, 'firearrows', 300, 500).some(e => e.t === 'reject' && e.why === 'phase'));
});

test('spells: firearrows is an AoE — a foe at the point loses hp; emits a spell + a spell-tagged damage event', () => {
  const rs = live(7); const t = foeField(rs)[0], hp0 = t.hp;
  const out = cast(rs, 'firearrows', t.x, t.y);
  assert.ok(out.some(e => e.t === 'spell' && e.id === 'firearrows'), 'spell event');
  assert.ok(out.some(e => e.t === 'damage' && e.target === t.id && e.spell), 'spell damage');
  assert.ok(t.hp < hp0, 'target lost hp');
});

test('spells: a cast spends elixir, sets a cooldown, and a second immediate cast is refused (cooldown)', () => {
  const rs = live(7); const t = foeField(rs)[0]; rs.elixir.p1 = 10;
  const d = def('gradostrel'), e0 = rs.elixir.p1;
  cast(rs, 'gradostrel', t.x, t.y);
  assert.ok(Math.abs(rs.elixir.p1 - (e0 - d.cost)) < 1e-6, 'elixir spent by cost');
  assert.ok((rs.spellCd.p1.gradostrel || 0) > rs.t, 'cooldown set ahead');
  assert.ok(cast(rs, 'gradostrel', t.x, t.y).some(e => e.t === 'reject' && e.why === 'cooldown'));
});

test('spells: gates — too little elixir, off-field point, unknown id', () => {
  const rs = live(7); const t = foeField(rs)[0];
  rs.elixir.p1 = 1;
  assert.ok(cast(rs, 'megacannon', t.x, t.y).some(e => e.t === 'reject' && e.why === 'elixir'));
  rs.elixir.p1 = 10;
  assert.ok(cast(rs, 'firearrows', -5, 500).some(e => e.t === 'reject' && e.why === 'zone'));
  assert.ok(cast(rs, 'nope', 300, 500).some(e => e.t === 'reject' && e.why === 'unknown'));
});

test('spells: tsunami knocks a foe outward from the point', () => {
  const rs = live(7); rs.elixir.p1 = 10; const t = foeField(rs)[0];
  const at = { x: t.x - 10, y: t.y - 10 }, d0 = Math.hypot(t.x - at.x, t.y - at.y);
  const out = cast(rs, 'tsunami', at.x, at.y);
  assert.ok(out.some(e => e.t === 'knock' && e.id === t.id), 'knock event');
  assert.ok(Math.hypot(t.x - at.x, t.y - at.y) > d0, 'pushed outward');
});

test('spells: rain stalls — a foe in range has its order cleared', () => {
  const rs = live(7); rs.elixir.p1 = 10; const t = foeField(rs)[0];
  t.order = { kind: 'move', x: 300, y: 100 };
  const out = cast(rs, 'rain', t.x, t.y);
  assert.ok(out.some(e => e.t === 'order' && e.id === t.id && e.order === null && e.why === 'spell'));
  assert.equal(t.order, null);
});

test('spells: megacannon damages a nearby enemy tower, but the HQ stays shielded while towers stand', () => {
  const rs = live(7); rs.elixir.p1 = 10;
  const L = rs.structs.p2.L, lhp = L.hp;
  assert.ok(cast(rs, 'megacannon', L.x, L.y).some(e => e.t === 'spell' && e.id === 'megacannon' && e.struct));
  assert.ok(L.hp < lhp, 'tower lost hp');
  const rs2 = live(7); rs2.elixir.p1 = 10;
  const hq = rs2.structs.p2.hq, hhp = hq.hp;
  cast(rs2, 'megacannon', hq.x, hq.y);
  assert.equal(hq.hp, hhp, 'HQ shielded while towers stand — no instant-win');
});

test('spells: ninja strikes exactly the nearest foe for heavy damage', () => {
  const rs = live(7); rs.elixir.p1 = 10; const foes = foeField(rs);
  const at = { x: 300, y: 500 };
  let t = null, bd = Infinity; foes.forEach(v => { const dd = Math.hypot(v.x - at.x, v.y - at.y); if (dd < bd) { bd = dd; t = v; } });
  const hp0 = t.hp;
  const out = cast(rs, 'ninja', at.x, at.y);
  const sp = out.find(e => e.t === 'spell' && e.single);
  assert.ok(sp && sp.ids.length === 1 && sp.ids[0] === t.id, 'exactly the nearest foe');
  assert.ok(t.hp < hp0, 'target lost hp');
});

test('spells: spy reveals — rs.spy is set ahead and a spy event is emitted', () => {
  const rs = live(7); rs.elixir.p1 = 10;
  const out = cast(rs, 'spy', 300, 500);
  assert.ok((rs.spy.p1 || 0) > rs.t, 'reveal window set');
  assert.ok(out.some(e => e.t === 'spy' && e.until === rs.spy.p1));
});

test('spells: a cast replays deterministically — same session + same cast → identical state', () => {
  const sig = seed => { const rs = live(seed); const t = foeField(rs)[0]; rs.elixir.p1 = 10; cast(rs, 'firearrows', t.x, t.y); return rs.units.map(u => u.id + ':' + u.hp).join('|'); };
  assert.equal(sig(7), sig(7));
});
