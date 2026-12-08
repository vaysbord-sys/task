/* BASH BATTLE — OWNER-FIX-2 ADDENDUM 27, stage A:
 *   A1 forgiving placement: TR.nearestDrop (the drag ray projected onto the own zone → the nearest free legal cell; ties → nearest
 *      the release point), the deployment drop and the live card drop that missed every cell still place a figure;
 *   A2 the deploy zone is 4 rows deep;
 *   A3 the flank menu commands: 'capture' («Захватить форт / замок») and 'help' («На помощь»), the order input's stay flag;
 *   A4 hold-to-talk per flank: voice.parse with a held flank scope (ctx.lane), RU + EN, phrases that name the flank themselves,
 *      the hold → release → run cycle over a fake SpeechRecognition, and the flank buttons' mics on the battle screen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const path = require('path');
const BASE = require('./load.js');
BASE.data.TREASURE_V8.V9 = Object.assign({}, BASE.data.TREASURE_V8.V9, { on: false });   // V9 (ADDENDUM 29) has its own screen tests (v9-ui): these pin the pre-V9 screen
const SHIM = require('./dom-shim.js');
const { TR, X, fresh, only, put, ok, why } = require('./v8-treasure-helpers.js');
const ROOT = path.join(__dirname, '..');
global.BC = BASE;
const V = require('../js/voice.js').voice;

const rt = (seed, extra) => fresh(seed == null ? 1 : seed, Object.assign({ rt: true }, extra || {}));
const tick = (rs, n) => { let evs = []; for (let i = 0; i < (n || 1) && !rs.over; i++) evs = evs.concat(ok(rs, { kind: 'tick', ms: X.TIME.stepMs })); return evs; };
const dep = () => fresh(1, { rt: true, deployPhase: true });
const xy = (p) => p && [p.x, p.y];

/* ---------------------------------------------------------------- A2 + A1: the engine */
test('A2: the deploy zone is four rows (y 25 / 75 / 125 / 175 for p1, 975 … 825 for p2); a place / buy at row 4 is legal, below it "zone"', () => {
  assert.equal(X.DEPLOY.rows, 4);
  const d = dep();
  const ys = Array.from(new Set(TR.deployCells(d, 'p1').map(c => c.y))).sort((a, b) => a - b);
  assert.deepEqual(ys, [25, 75, 125, 175]);
  const ys2 = Array.from(new Set(TR.deployCells(d, 'p2').map(c => c.y))).sort((a, b) => b - a);
  assert.deepEqual(ys2, [975, 925, 875, 825]);
  assert.equal(TR.place(d, 'p1', 'F-CL', 250, 175).ok, true, 'row 4 is yours');
  assert.equal(TR.place(d, 'p1', 'F-C', 250, 210).why, 'zone');
  const rs = rt(7, { auto: false });
  rs.elixir.p1 = 40;
  assert.equal(why(rs, { kind: 'buy', unit: 'foot', x: 300, y: 175 }), null, 'a live card at row 4');
  assert.equal(why(rs, { kind: 'buy', unit: 'foot', x: 300, y: 230 }), 'zone', 'the engine stays strict (the screen forgives)');
});

test('A1 TR.nearestDrop: the drag ray projected onto the zone → the nearest free cell; ties → nearest the release point; p2 mirrored', () => {
  const d = dep();
  // released below the zone: the ray leaves the zone at its bottom edge near x 358 → the cell (350, 175)
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', { x: 300, y: -50 }, { x: 450, y: 600 })), [350, 175]);
  // released off to the right of the field, the ray clips the zone's right part
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', { x: 300, y: -50 }, { x: 650, y: 100 })), [550, 75]);
  // the ray leaves at (325, 200): (300, 175) and (350, 175) are equally near → the one nearer the release point (350, 450)
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', { x: 300, y: -50 }, { x: 350, y: 450 })), [350, 175]);
  // inside the zone between cells: the nearest cell to the release point itself
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', null, { x: 333, y: 140 })), [350, 125]);
  // no drag start (a tap far below): clamped into the zone
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', null, { x: 300, y: 900 })), [300, 175]);
  // p2 deploys at the top of its field (y 800 … 1000)
  assert.deepEqual(xy(TR.nearestDrop(d, 'p2', { x: 300, y: 1050 }, { x: 300, y: 300 })), [300, 825]);
  assert.equal(TR.nearestDrop(d, 'p1', { x: 0, y: 0 }, { x: NaN, y: 1 }), null, 'garbage → null');
});

test('A1 TR.nearestDrop: a taken cell → the nearest free one; the moved figure\'s own cell (and a cannon\'s own gunners) count as free; a full zone → null', () => {
  const d = dep();
  assert.equal(TR.place(d, 'p1', 'F-CL', 350, 175).ok, true);
  // (350, 175) is taken now: the ray's exit (≈358, 200) → (400, 175)
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', { x: 300, y: -50 }, { x: 450, y: 600 })), [400, 175]);
  // moving that same figure: its own cell is free for it
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', { x: 350, y: 175 }, { x: 450, y: 600 }, { id: 'p1:F-CL' })), [350, 175]);
  // o.ignore frees more cells
  assert.deepEqual(xy(TR.nearestDrop(d, 'p1', { x: 300, y: -50 }, { x: 450, y: 600 }, { ignore: ['p1:F-CL'] })), [350, 175]);
  // a cannon with its gunner: the gunner's cell is free for its own cannon only
  const live = rt(1);
  const g = TR.unit(live, 'p1:G-L');
  assert.deepEqual([g.x, g.y], [50, 75]);
  assert.deepEqual(xy(TR.nearestDrop(live, 'p1', null, { x: 50, y: 70 }, { id: 'p1:CN-L' })), [50, 75], 'the cannon may drop onto its own gunner');
  assert.notDeepEqual(xy(TR.nearestDrop(live, 'p1', null, { x: 50, y: 70 }, { id: 'p1:F-L' })), [50, 75], 'anyone else is moved off it');
  // fill every free cell: nothing left → null
  TR.deployCells(d, 'p1').filter(c => c.free).forEach((c, i) => d.units.push(Object.assign({}, TR.unit(d, 'p1:F-CL'), { id: 'p1:Z' + i, x: c.x, y: c.y })));
  assert.equal(TR.deployCells(d, 'p1').filter(c => c.free).length, 0);
  assert.equal(TR.nearestDrop(d, 'p1', { x: 300, y: -50 }, { x: 450, y: 600 }), null);
});

/* ---------------------------------------------------------------- A3: capture / help / stay */
test('A3 capture: a real flank command (not an alias) — the lane fort as objective (the castle for the centre), «Захватить форт» does not stop to loot', () => {
  assert.ok(TR.FLANK_CMDS.indexOf('capture') >= 0 && TR.FLANK_CMDS.indexOf('help') >= 0);
  assert.deepEqual(['L', 'C', 'R'].map(l => { const r = rt(4); ok(r, { kind: 'flank', side: 'p1', lane: l, cmd: 'capture' }); return [r.flank.p1[l].cmd, r.flank.p1[l].objective]; }),
    [['capture', 'gate:w'], ['capture', 'gate:big'], ['capture', 'gate:e']]);
  // a sack lies by the road: «Атаковать» picks it up (FLANK.loot — with the looting game on, GOLD.on), «Захватить форт» marches
  // on to the fort
  const act = {}, goldWas = X.GOLD.on;
  const look = cmd => {
    const rs = rt(4);
    only(rs, ['p1:F-L', 'p2:F-C']);
    put(rs, 'p1:F-L', 100, 400); put(rs, 'p2:F-C', 500, 900);
    rs.sacks.push({ id: 'sk9', x: 130, y: 420, gold: 3 });
    ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd });
    return TR.flankAction(rs, 'p1:F-L');
  };
  X.GOLD.on = true;
  try { for (const cmd of ['attack', 'capture']) act[cmd] = look(cmd); } finally { X.GOLD.on = goldWas; }
  assert.equal(act.attack.kind, 'post', 'attack loots');
  assert.deepEqual([act.capture.kind, act.capture.target], ['march', 'gate:w'], 'capture heads for the fort');
  // owner, after Stage B: gold-taking paused (GOLD.on false) — the attack walks past the sack to its fort
  if (goldWas === false) assert.deepEqual([look('attack').kind, look('attack').target], ['march', 'gate:w'], 'no looting while the gold is paused');
  assert.ok(X.FLANK.capture && X.FLANK.capture.aggro > 0, 'FLANK.capture.aggro: its engage radius');
  // contact still fights
  const rs = rt(4);
  only(rs, ['p1:F-L', 'p2:F-L']);
  rs.islands.forEach(i => { i.rubble = true; });
  put(rs, 'p1:F-L', 100, 400); put(rs, 'p2:F-L', 100, 460);
  ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'capture' });
  assert.equal(TR.flankAction(rs, 'p1:F-L').kind, 'fight', 'an enemy in contact bars the way: fought');
});

test('A3 help: helpLane picks the weakest neighbour with enemies (fallback: an edge helps the centre, the centre the weaker edge); the free figures change flank; lane all → attack', () => {
  let rs = rt(4);
  assert.deepEqual(['L', 'C', 'R'].map(l => TR.helpLane(rs, 'p1', l)), ['C', 'L', 'C'], 'no enemies in reach: edges → centre, the centre → L on a tie');
  // the right edge is the one under pressure: the centre helps it
  rs = rt(4);
  rs.units.filter(u => u.side === 'p2' && TR.mobile(u)).forEach((u, i) => { u.x = 480 + (i % 4) * 25; u.y = 260 + Math.floor(i / 4) * 30; u.wing = 'R'; });
  const pr = TR.flankPower(rs, 'p1', 'R');
  assert.ok(pr.foe > 0, 'enemies on the right');
  assert.equal(TR.helpLane(rs, 'p1', 'C'), 'R');
  assert.equal(TR.helpLane(rs, 'p1', 'L'), 'R', 'the left: the centre has no enemies, the far edge has');
  // the command: an event per side, members move to the target flank (u.wing), the flank remembers where it helps
  rs = rt(4);
  const carrier = TR.unit(rs, 'p1:H-L'); carrier.gold = 1;
  const ev = ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'help' });
  const h = ev.find(e => e.t === 'help');
  assert.ok(h && h.side === 'p1' && h.lane === 'L' && h.to === 'C', JSON.stringify(h));
  assert.deepEqual(h.ids.slice().sort(), ['p1:A-L', 'p1:F-L'], 'the gold carrier keeps hauling');
  assert.equal(rs.flank.p1.L.help, 'C');
  h.ids.forEach(id => assert.ok(TR.flankUnits(rs, 'p1', 'C').indexOf(id) >= 0, id + ' now in the centre'));
  assert.equal(TR.unit(rs, 'p1:CN-L').wing, 'L', 'the cannon stays (not mobile)');
  // the next command forgets the help target (the hash shape stays the old one)
  ok(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'hold' });
  assert.equal('help' in rs.flank.p1.L, false);
  // «Все фланги: на помощь» has nobody to help: it is «Атаковать»
  const all = ok(rt(4), { kind: 'flank', side: 'p1', lane: 'all', cmd: 'help' }).filter(e => e.t === 'flank');
  assert.deepEqual(all.map(e => e.cmd), ['attack', 'attack', 'attack']);
});

test('A3 the order input\'s stay flag: «займите …» holds HOLD.stayMs on arrival (a plain order HOLD.ms)', () => {
  assert.ok(X.HOLD.stayMs > X.HOLD.ms);
  assert.equal(why(rt(1), { kind: 'order', side: 'p1', ids: ['p1:F-L'], to: { x: 150, y: 200 }, stay: true }), null);
  for (const stay of [true, false]) {
    const rs = rt(1);
    only(rs, ['p1:F-L', 'p1:F-R', 'p2:F-R']);
    ok(rs, { kind: 'order', side: 'p1', ids: ['p1:F-L'], to: { x: 150, y: 200 }, stay });
    const u = TR.unit(rs, 'p1:F-L');
    assert.equal(!!u.order.stay, stay);
    let h = null;
    for (let i = 0; i < 150 && !h; i++) h = tick(rs).find(e => e.t === 'hold' && e.id === 'p1:F-L' && e.arrived);
    assert.ok(h, 'arrived and holding');
    assert.equal(h.leftMs, stay ? X.HOLD.stayMs : X.HOLD.ms);
  }
});

/* ---------------------------------------------------------------- A4: voice.parse with a flank scope */
function battle(seed) {
  const rs = TR.create({ seed: seed || 7, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: true });
  TR.autoDeploy(rs, 'p1'); TR.autoDeploy(rs, 'p2');
  assert.ok(TR.apply(rs, { kind: 'begin' }).ok);
  return rs;
}
const RS = battle();
const NAMES = V.namesOf(RS, 'p1');
const brief = (list) => list && list.map(i => [i.cmd, i.scope, i.target || null]);
// [phrase, lang, held lane | null, expected]
const SCOPED = [
  ['лучники, на помощь', 'ru', 'L', [['help', { lane: 'L', type: 'archer' }, null]]],
  ['держите форт', 'ru', 'R', [['hold', { lane: 'R' }, { kind: 'fort' }]]],
  ['нападайте на лучников противника', 'ru', 'C', [['attack', { lane: 'C' }, { kind: 'unit', type: 'archer' }]]],
  ['займите зону противника', 'ru', 'L', [['occupy', { lane: 'L' }, { kind: 'zone' }]]],
  ['займите левую крепость', 'ru', 'C', [['occupy', { lane: 'C' }, { kind: 'fort', lane: 'L' }]]],
  ['на помощь', 'ru', 'R', [['help', { lane: 'R' }, null]]],
  ['на помощь центру', 'ru', 'L', [['help', { lane: 'L' }, { kind: 'lane', lane: 'C' }]]],
  ['archers, help', 'en', 'L', [['help', { lane: 'L', type: 'archer' }, null]]],
  ['hold the fort', 'en', 'R', [['hold', { lane: 'R' }, { kind: 'fort' }]]],
  ['attack the enemy archers', 'en', 'C', [['attack', { lane: 'C' }, { kind: 'unit', type: 'archer' }]]],
  ['occupy the enemy zone', 'en', 'L', [['occupy', { lane: 'L' }, { kind: 'zone' }]]],
  ['occupy the left fort', 'en', 'C', [['occupy', { lane: 'C' }, { kind: 'fort', lane: 'L' }]]],
  // phrases that name the flank themselves need no held scope
  ['лучники с правого фланга на помощь', 'ru', null, [['help', { lane: 'R', type: 'archer' }, null]]],
  ['правый фланг на помощь', 'ru', null, [['help', { lane: 'R' }, null]]],
  ['левый фланг займите левую крепость', 'ru', null, [['occupy', { lane: 'L' }, { kind: 'fort', lane: 'L' }]]],
  ['центр займите зону противника', 'ru', null, [['occupy', { lane: 'C' }, { kind: 'zone' }]]],
  ['archers on the right flank help', 'en', null, [['help', { lane: 'R', type: 'archer' }, null]]],
  ['left flank capture the fort', 'en', null, [['occupy', { lane: 'L' }, { kind: 'fort' }]]],
];
test('A4 voice.parse with a held flank (ctx.lane) and without it (the phrase names the flank), RU + EN', () => {
  for (const [t, lang, lane, want] of SCOPED) {
    const got = brief(V.parse(t, lang, { names: NAMES, lane: lane || undefined }));
    assert.deepEqual(got, want, (lane || '-') + ' «' + t + '»');
  }
  // a held scope never overrides a flank the phrase names, nor named heroes
  assert.deepEqual(brief(V.parse('правый фланг стоять', 'ru', { names: NAMES, lane: 'L' })), [['hold', { lane: 'R' }, null]]);
  // without a held flank a bare «на помощь» is no flank's
  const bare = V.parse('на помощь', 'ru', { names: NAMES });
  assert.ok(!bare || !bare[0].scope.lane, 'no lane without a scope');
});

test('A4 the plans on the real engine: «на помощь» / «займите» / «держите форт» → the flank help / capture; a target stays personal orders (stay for a zone)', () => {
  const plan = (t, lang, lane) => { const rs = battle(); const it = V.parse(t, lang, { names: NAMES, lane: lane || undefined })[0]; return { rs, it, p: V.plan(rs, 'p1', it) }; };
  let r = plan('на помощь', 'ru', 'L');
  assert.deepEqual(r.p.inputs, [{ kind: 'flank', lane: 'L', cmd: 'help' }]);
  r = plan('держите форт', 'ru', 'R');
  assert.deepEqual(r.p.inputs, [{ kind: 'flank', lane: 'R', cmd: 'capture' }]);
  r = plan('left flank capture the fort', 'en');
  assert.deepEqual(r.p.inputs, [{ kind: 'flank', lane: 'L', cmd: 'capture' }]);
  // another flank's fort: personal attack orders on its gate
  r = plan('займите левую крепость', 'ru', 'C');
  assert.equal(V.flankScope(r.it), null);
  assert.ok(r.p.inputs.length && r.p.inputs.every(i => (i.kind === 'order' && i.target === 'gate:w') || (i.kind === 'attack' && i.target === 'gate:w')), JSON.stringify(r.p.inputs));
  // the enemy zone: a move with stay into its middle on that lane
  r = plan('займите зону противника', 'ru', 'L');
  assert.equal(r.p.inputs.length, 1);
  const z = r.p.inputs[0];
  assert.equal(z.kind, 'order'); assert.equal(z.stay, true);
  assert.ok(z.to.y >= 1000 - X.DEPLOY.rows * X.DEPLOY.cell && z.to.x < 200, JSON.stringify(z.to));
  assert.ok(r.p.inputs.every(i => TR.apply(r.rs, Object.assign({ side: 'p1' }, i)).ok), 'the engine takes it');
  // the archers of the left flank help: a move to the neighbour's figures
  r = plan('лучники, на помощь', 'ru', 'L');
  assert.equal(r.p.inputs.length, 1); assert.equal(r.p.inputs[0].kind, 'order');
  assert.ok(r.p.ids.every(id => TR.unit(r.rs, id).type === 'archer'));
  // attack the enemy archers: an order on an archer
  r = plan('нападайте на лучников противника', 'ru', 'C');
  assert.ok(r.p.inputs.length >= 1);
  const tgt = r.p.inputs[0].target;
  assert.equal(TR.unit(r.rs, tgt).type, 'archer'); assert.equal(TR.unit(r.rs, tgt).side, 'p2');
});

/* ---------------------------------------------------------------- A4: hold-to-talk over a fake recognizer */
function fakeRec() {
  const made = [];
  function Rec() { this.started = 0; this.aborted = 0; made.push(this); }
  Rec.prototype.start = function () { this.started++; };
  Rec.prototype.stop = function () { if (this.onend) this.onend(); };
  Rec.prototype.abort = function () { this.aborted++; };
  Rec.made = made;
  return Rec;
}
function result(list, idx) {
  const results = list.map(([alts, fin]) => { const r = alts.map(t => ({ transcript: t, confidence: 0.9 })); r.isFinal = !!fin; return r; });
  return { resultIndex: idx || 0, results };
}
function stage(o) {
  o = o || {};
  const dom = SHIM.install({ width: 390, height: 844 });
  const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  if (o.pref) store['bc1.voice'] = o.pref;
  BASE.setLang('ru');
  const rs = battle(), applied = [];
  const root = dom.document.createElement('div'); dom.document.body.appendChild(root);
  const box = dom.document.createElement('div'); root.appendChild(box);
  const R = fakeRec();
  V.attach({ rs: () => rs, side: 'p1', apply: (inp) => { applied.push(inp); return TR.apply(rs, Object.assign({ side: 'p1' }, inp)); }, toast() {},
    lang: () => 'ru', root, box, stage: box, paused: () => false, Recognition: R });
  return { rs, applied, R, q: s => root.querySelector(s), done() { V.detach(); dom.restore(); delete global.localStorage; } };
}

test('A4 hold-to-talk: words heard while a flank is held wait; the release runs them scoped to that flank; a final upgrades within the grace; cancel drops', () => {
  const M = stage({ pref: 'on' });
  try {
    const r = M.R.made[0]; r.onstart();
    assert.equal(V.holdStart('L'), true);
    assert.equal(V.holding(), 'L');
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Левый фланг: говори…');
    r.onresult(result([[['на помощь'], false]]));
    assert.equal(M.applied.length, 0, 'nothing runs while the button is held');
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Левый фланг: на помощь');
    assert.equal(V.holdEnd('L'), 1, 'the release runs the phrase');
    assert.deepEqual(M.applied.map(i => [i.kind, i.lane, i.cmd]), [['flank', 'L', 'help']]);
    assert.equal(M.rs.flank.p1.L.cmd, 'help');
    assert.equal(V.holding(), null);
    // its final arrives after the release: the same intent → no repeat
    r.onresult(result([[['на помощь.'], true]]));
    assert.equal(M.applied.length, 1);
    // a result index a finished hold took never runs as free talk; the next index (no button held) is free talk again
    r.onresult(result([[['на помощь'], true]], 0));
    assert.equal(M.applied.length, 1, 'index 0 belonged to the hold');
    r.onresult(result([[['на помощь'], true], [['центр в атаку'], true]], 1));
    assert.equal(M.applied.length, 2, 'free talk still works between holds');
    assert.equal(M.rs.flank.p1.C.cmd, 'attack');
    // the next hold: the partial runs on release, its final adds the target (an upgrade) within the grace
    V.holdStart('R');
    r.onresult(result([[['x'], true], [['x'], true], [['держите'], false]], 2));
    assert.equal(M.applied.length, 2);
    V.holdEnd('R');
    const n = M.applied.length;
    assert.equal(n, 3);
    assert.equal(M.rs.flank.p1.R.cmd, 'hold', 'the partial «держите» ran at the release: the right flank holds');
    r.onresult(result([[['x'], true], [['x'], true], [['держите форт'], true]], 2));
    assert.ok(M.applied.length > n, 'the final upgraded it');
    assert.equal(M.rs.flank.p1.R.cmd, 'capture');
    // cancel (the finger slid off): nothing runs
    V.holdStart('C');
    r.onresult(result([[['x'], true], [['x'], true], [['x'], true], [['отступить'], false]], 3));
    const m = M.applied.length;
    assert.equal(V.holdEnd('C', true), 0);
    assert.equal(M.applied.length, m); assert.equal(V.holding(), null);
  } finally { M.done(); }
});

/* ---------------------------------------------------------------- the battle screen */
function mountScreen(o) {
  o = o || {};
  const dom = SHIM.install({ width: 390, height: 844 });
  const log = { toasts: [] };
  const G = Object.assign({}, BASE);
  G.art8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  G.lines = require(path.join(ROOT, 'js/data-lines.js')).lines;
  G.app = { settings: {}, progress: { hints: { treasureHowto2: true, treasureHowto: true } }, sound() {}, haptic() {}, toast(t) { log.toasts.push(t); },
    reducedMotion: () => true, speed: () => 'instant', saveProgress() {}, go() {} };
  G.ui = { h: SHIM.h, T: (k, v) => { BASE.setLang('ru'); return BASE.t(k, v); }, lang: () => 'ru', icon: () => SHIM.h('i') };
  G.match = { finishTreasure() {} };
  const Rec = o.unsupported ? null : fakeRec();
  if (Rec) { dom.window.webkitSpeechRecognition = Rec; global.window.webkitSpeechRecognition = Rec; }
  const keep = require.cache[require.resolve('../js/voice.js')], keepUI = require.cache[require.resolve('../js/ui-treasure.js')];
  const gWas = global.BC;
  delete require.cache[require.resolve('../js/voice.js')]; delete require.cache[require.resolve('../js/ui-treasure.js')];
  global.BC = G;
  G.voice = require('../js/voice.js').voice;
  const UI = require('../js/ui-treasure.js').treasureui;
  require.cache[require.resolve('../js/voice.js')] = keep;
  if (keepUI) require.cache[require.resolve('../js/ui-treasure.js')] = keepUI; else delete require.cache[require.resolve('../js/ui-treasure.js')];
  global.BC = gWas;
  const X8 = UI._;
  let t = 1000; X8.setClock(() => t);
  const store = o.pref ? { 'bc1.voice': o.pref } : {};
  global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const rs = o.rs || battle();
  const el = dom.document.createElement('div'); dom.document.body.appendChild(el);
  UI.screen.mount(el, { rs, meta: { opponent: 'veteran' } });
  return { UI, X: X8, S: X8.S(), G, rs, Rec, log, el, q: s => el.querySelector(s),
    done() { try { UI.screen.unmount(); } catch (e) { /* done */ } X8.setClock(null); delete global.localStorage; dom.restore(); } };
}

test('A3/A4 screen: each flank button wears a mic (dimmed «?» without voice → the explanation sheet); the menu opens above the button; tap on the mic enables voice; hold → talk to that flank', () => {
  let M = mountScreen({ unsupported: true });
  try {
    for (const l of ['L', 'C', 'R']) {
      const mic = M.q('[data-testid="tr-fl-mic-' + l + '"]');
      assert.ok(mic && M.q('[data-testid="tr-fl-' + l + '"]').contains(mic), l + ': the mic sits in its button');
      assert.equal(mic.getAttribute('data-state'), 'na', 'no voice here: dimmed');
    }
    assert.equal(M.X.flank.mic('L'), 'explain');
    assert.ok(M.q('[data-testid="vc-sheet"]'), 'the sheet that says why');
    // holding the button without voice selects the flank (as before)
    M.X.flank.hold('C', false);
    assert.ok(M.S.sel && (M.S.sel.ids || []).length, 'the centre selected');
  } finally { M.done(); }
  M = mountScreen({ pref: 'off' });
  try {
    const S = M.S;
    assert.equal(M.G.voice.state(), 'off', 'voice available, not switched on');
    M.X.flank.render();
    assert.equal(M.q('[data-testid="tr-fl-mic-L"]').getAttribute('data-state'), 'off');
    // the menu: attached ABOVE its button (never over the cards)
    const b = S.flB.C.el;
    b.getBoundingClientRect = () => ({ left: 130, top: 700, width: 130, height: 44, right: 260, bottom: 744 });
    S.root.getBoundingClientRect = () => ({ left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844 });
    M.X.flank.tap('C');
    const F = S.fan;
    assert.ok(F && F.lane === 'C' && M.q('[data-testid="tr-fan"]'));
    assert.ok(F.sp.bottom < 700 && F.sp.top >= 0, 'above the button: ' + F.sp.top + '…' + F.sp.bottom);
    assert.equal(parseFloat(F.el.style.top) + parseFloat(F.el.style.height), F.sp.bottom);
    assert.ok(F.sp.left <= 195 && F.sp.left + F.sp.width >= 195, 'its button lies under it');
    assert.equal(M.q('[data-testid="tr-fan-capture"] .tr-fan-l').textContent, 'Захватить замок', 'the centre takes the castle');
    M.X.flank.pick('capture');
    assert.equal(S.fan, null);
    assert.equal(M.rs.flank.p1.C.cmd, 'capture');
    assert.equal(M.q('[data-testid="tr-fl-C"]').getAttribute('data-cmd'), 'capture');
    // touch hold with voice off: a hint, the mic nudges, nothing starts
    M.log.toasts.length = 0;
    assert.equal(M.X.flank.hold('L', false), false);
    assert.ok(M.q('[data-testid="tr-fl-mic-L"]').classList.contains('nudge'));
    // a tap on the mic switches voice on (inside the tap) and keeps it running
    assert.equal(M.X.flank.mic('L'), 'on');
    assert.equal(M.G.voice.enabled(), true);
    const r = M.Rec.made[M.Rec.made.length - 1]; r.onstart();
    M.X.flank.render();
    assert.equal(M.q('[data-testid="tr-fl-mic-L"]').getAttribute('data-state'), 'on');
    // hold the left button: talk to the left flank
    assert.equal(M.X.flank.hold('L', false), true);
    M.X.flank.render();
    assert.equal(M.q('[data-testid="tr-fl-mic-L"]').getAttribute('data-state'), 'talk');
    assert.ok(M.q('[data-testid="tr-fl-L"]').classList.contains('talk'));
    r.onresult(result([[['отступить'], false]]));
    assert.equal(M.rs.flank.p1.L.cmd, 'attack', 'waits for the release');
    M.X.flank.release('L');
    assert.equal(M.rs.flank.p1.L.cmd, 'retreat', 'the left flank retreats');
    assert.equal(M.rs.flank.p1.C.cmd, 'capture', 'the others keep theirs');
    assert.equal(M.q('[data-testid="tr-fl-mic-L"]').getAttribute('data-state'), 'on');
  } finally { M.done(); }
});

test('A1 screen: a deployment drag released off your rows (on the enemy half) still places the figure on a free cell of your rows; over the cards it cancels', () => {
  const rs = TR.create({ seed: 7, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: true });
  const M = mountScreen({ rs, unsupported: true });
  try {
    const S = M.S, doc = global.document;
    assert.equal(S.phase, 'deploy');
    const placed = () => S.rs.units.filter(u => u.side === 'p1' && u.type === 'foot' && u.placed !== false);
    const n0 = placed().length;
    const drag = (ex, ey) => {
      const w = M.q('[data-testid="tr-hand-foot"]'); assert.ok(w, 'the foot widget');
      w.dispatchEvent({ type: 'pointerdown', clientX: 100, clientY: 780, pointerId: 5, pointerType: 'touch', bubbles: true });
      doc.dispatchEvent({ type: 'pointermove', clientX: 120, clientY: 720, pointerId: 5 });
      doc.dispatchEvent({ type: 'pointermove', clientX: ex, clientY: ey, pointerId: 5 });
      doc.dispatchEvent({ type: 'pointerup', clientX: ex, clientY: ey, pointerId: 5 });
    };
    // released (the figure lifted 44 px above the finger) over the middle of the ENEMY half: field (300, 600)
    const p = M.X.px(300, 600);
    drag(p.x, p.y + 60 + 44);
    assert.equal(placed().length, n0 + 1, 'a missed cell still places a figure');
    const cells = TR.deployCells(S.rs, 'p1');
    assert.ok(placed().every(f => f.y <= 175 && cells.some(c => c.x === f.x && c.y === f.y)), 'on a cell of your rows');
    // released over the cards / the command bar: cancelled
    drag(200, 830);
    assert.equal(placed().length, n0 + 1, 'over the cards: nothing placed');
  } finally { M.done(); }
});

test('A1 screen: a live card dropped past your rows buys at the nearest free cell along the drag (the engine gets a legal cell)', () => {
  const M = mountScreen({ unsupported: true });
  try {
    const S = M.S, doc = global.document, buys = [], ap0 = TR.apply;
    M.rs.elixir.p1 = 10; S.ds = TR.clone(M.rs); M.X.renderAll();
    const tile = M.q('[data-testid="tr-buy-foot"]'); assert.ok(tile);
    const p = M.X.px(300, 520);
    TR.apply = function (rs0, inp) { if (inp && inp.kind === 'buy') buys.push(inp); return ap0.apply(this, arguments); };
    try {
      tile.dispatchEvent({ type: 'pointerdown', clientX: 100, clientY: 780, pointerId: 3, pointerType: 'touch', bubbles: true });
      doc.dispatchEvent({ type: 'pointermove', clientX: 120, clientY: 700, pointerId: 3 });
      doc.dispatchEvent({ type: 'pointermove', clientX: p.x, clientY: p.y + 60 + 40, pointerId: 3 });
      doc.dispatchEvent({ type: 'pointerup', clientX: p.x, clientY: p.y + 60 + 40, pointerId: 3 });
    } finally { TR.apply = ap0; }
    assert.equal(buys.length, 1, 'bought (a missed cell is no refusal)');
    const b = buys[0];
    assert.equal(b.unit, 'foot');
    assert.ok(b.y <= 175 && Math.abs(b.x - 300) <= 100, 'a cell of your rows near the drag: ' + [b.x, b.y]);
    assert.ok(TR.deployCells(TR.create({ seed: 7, rt: true }), 'p1').some(c => c.x === b.x && c.y === b.y), 'a cell centre');
    assert.ok(M.rs.elixir.p1 < 10, 'paid');
  } finally { M.done(); }
});
