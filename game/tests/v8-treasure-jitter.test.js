'use strict';
/* V8 BASH BATTLE — the owner's bug "near the castle the fighters move randomly: now behind it, now in front of it, strangely
 * placed; they must move smoothly and never jump around — if they go around, they go around":
 *   engine — going around a fort hugs one ring on ONE side, kept until past it (the old route flipped between a flank point and
 *            a "wedged" side rule and could ping-pong for good); a unit standing in a fort whose capture still runs walks out of
 *            it (it was thrown onto the rim, 40+ units in one step, and walked back in); walking never moves a figure farther in
 *            one tick than its SPEED (the forced displacements of the rules — a walk-in, a retreat, a winner's step-in — stay as
 *            they were: the screen walks them);
 *   screen — every figure is walked to its new spot at a capped speed (no visible jump), and the castle / forts stand in the
 *            figures' layer at the depth of their foot line: a figure whose feet are above it is drawn behind the building, below
 *            it in front; the screen never shoves a figure walking past a fort to another spot. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { TR, X, only, put, ok } = require('./v8-treasure-helpers.js');
const S = require('../tools/treasure-sim.js');

const STEP = X.TIME.stepMs;
const bound = u => (X.SPEED[u.type] || 0) * STEP / 1000 + 4 + Math.SQRT2;   // one step of travel + the banked MOVE_MIN + integer-rounding slack: both from/to are rounded to ints by pt(), so a near-axis-aligned step's measured length can exceed the true travel by up to √2
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function rt(seed) { return TR.create({ seed, ai: { p1: null, p2: null }, human: ['p1', 'p2'], rt: true, flank: false }); }
function tick(rs, n) { const ev = []; for (let i = 0; i < (n || 1) && !rs.over; i++) ev.push(...ok(rs, { kind: 'tick', ms: STEP })); return ev; }

test('jitter 1: AI v AI matches — no figure near a fort ever WALKS farther in one tick than its speed allows', () => {
  let near = 0, forced = 0, worst = 0, where = '';
  [101, 138, 175, 212].forEach(seed => {
    const prev = {};
    S.play(seed, 'veteran', 'veteran', { clockMs: 150000, onEvents(rs, side, inp, evs) {
      if (inp.kind !== 'tick') return;
      // the rules' forced displacements this tick (unchanged): a walk-in, a retreat, a won fight's step-in
      const rule = {};
      (evs || []).forEach(e => { if ((e.t === 'enter' || e.t === 'retreat') && e.id) rule[e.id] = 1; if (e.t === 'fight' && e.att) rule[e.att] = 1; });
      rs.units.forEach(u => {
        if (u.x == null) return;
        const p = prev[u.id]; prev[u.id] = { x: u.x, y: u.y };
        if (!p || u.type === 'gunner' || !rs.islands.some(i => !i.rubble && d2(u, i) <= i.r + 120)) return;
        near++;
        if (rule[u.id]) { forced++; return; }
        const over = d2(u, p) - bound(u);
        if (over > worst) { worst = over; where = seed + ' ' + u.id + ' t' + rs.t + ' ' + JSON.stringify(p) + ' → ' + u.x + ',' + u.y; }
      });
    } });
  });
  assert.ok(near > 20000 && forced > 0, 'enough samples near the forts: ' + near + ' (forced ' + forced + ')');
  assert.ok(worst <= 1e-9, 'a walking jump beyond the speed bound: ' + worst.toFixed(1) + ' at ' + where);
});

test('jitter 2: a walk straight at the castle picks ONE side, hugs the ring and gets past (no flip, no ping-pong)', () => {
  [[300, 700, 300, 300], [300, 300, 300, 700], [296, 680, 304, 320], [180, 650, 420, 350]].forEach(([x0, y0, x1, y1]) => {
    const rs = rt(7); only(rs, ['p1:H-L', 'p2:CN-L']); rs.auto = false;
    put(rs, 'p1:H-L', x0, y0);
    ok(rs, { kind: 'order', ids: ['p1:H-L'], to: { x: x1, y: y1 } });
    const big = TR.island(rs, 'big'), u = TR.unit(rs, 'p1:H-L');
    let side = 0, flips = 0, back = 0, last = null, minD = Infinity;
    for (let i = 0; i < 160 && u.order && !u.order.holdMs; i++) {
      const p = { x: u.x, y: u.y };
      tick(rs);
      minD = Math.min(minD, d2(u, big));
      // the side of the straight start → goal line the unit is on while it is by the castle
      const L = Math.hypot(x1 - x0, y1 - y0), cr = ((x1 - x0) * (u.y - y0) - (y1 - y0) * (u.x - x0)) / L;
      if (d2(u, big) < big.r + 40 && Math.abs(cr) > 4) { const s = Math.sign(cr); if (side && s !== side) flips++; side = s; }
      // progress: never a step back along the travel direction (beyond rounding)
      const mv = { x: u.x - p.x, y: u.y - p.y };
      if (last && mv.x * last.x + mv.y * last.y < -1) back++;
      if (Math.abs(mv.x) + Math.abs(mv.y) > 0) last = mv;
    }
    assert.equal(flips, 0, 'one side all the way round ' + [x0, y0, x1, y1]);
    assert.equal(back, 0, 'no step back ' + [x0, y0, x1, y1]);
    assert.ok(minD >= big.r, 'never inside the castle');
    assert.ok(d2(u, { x: x1, y: y1 }) <= 10, 'got there: ' + u.x + ',' + u.y + ' for ' + [x1, y1]);
  });
});

test('jitter 3: a walking unit keeps its detour side (u.detour.rho) for its destination; pathOf stays outside the castle buffer', () => {
  const rs = rt(7); only(rs, ['p1:H-L', 'p2:CN-L']); rs.auto = false;
  put(rs, 'p1:H-L', 300, 650);
  ok(rs, { kind: 'order', ids: ['p1:H-L'], to: { x: 300, y: 330 } });
  const u = TR.unit(rs, 'p1:H-L'), seen = new Set();
  for (let i = 0; i < 80 && u.order && !u.order.holdMs; i++) { tick(rs); if (u.detour) seen.add(u.detour.isl + ':' + u.detour.rho); }
  assert.equal(seen.size, 1, 'one detour, one side: ' + [...seen]);
  const big = TR.island(rs, 'big');
  const rs2 = rt(7); only(rs2, ['p1:H-L', 'p2:CN-L']); put(rs2, 'p1:H-L', 300, 700);
  const w = TR.pathOf(rs2, 'p1:H-L', { x: 300, y: 300 });
  assert.ok(w.length >= 4, 'tangent, arc, tangent: ' + JSON.stringify(w));
  for (let i = 1; i < w.length; i++) for (let k = 0; k <= 10; k++) {
    const q = { x: w[i - 1].x + (w[i].x - w[i - 1].x) * k / 10, y: w[i - 1].y + (w[i].y - w[i - 1].y) * k / 10 };
    assert.ok(d2(q, big) >= big.r + 15, 'route clear of the castle: ' + JSON.stringify(q));
  }
});

test('jitter 4: a unit standing in a fort it may not enter (capture still running) walks out — never thrown onto the rim', () => {
  const rs = rt(5); only(rs, ['p1:F-L', 'p2:CN-L']); rs.auto = false;
  const big = TR.island(rs, 'big'), u = put(rs, 'p1:F-L', big.yards.p1.x, big.yards.p1.y);
  assert.equal(big.owner, 'npc');
  ok(rs, { kind: 'order', ids: ['p1:F-L'], to: { x: 120, y: 330 } });
  let prev = { x: u.x, y: u.y }, worst = 0;
  for (let i = 0; i < 40; i++) { tick(rs); worst = Math.max(worst, d2(u, prev) - bound(u)); prev = { x: u.x, y: u.y }; }
  assert.ok(worst <= 1e-9, 'no jump out of the fort: ' + worst.toFixed(1));
  assert.ok(!TR.islandAt(rs, u), 'it got out: ' + u.x + ',' + u.y);
});

/** the battle screen mounted on the DOM shim (seed 7, no deployment): fn({ X2, St, el, rs, G, snap }) */
function withScreen(fn) {
  const SHIM = require('./dom-shim.js'), BASE = require('./load.js'), ROOT = path.join(__dirname, '..');
  BASE.data.TREASURE_V8.V9 = Object.assign({}, BASE.data.TREASURE_V8.V9, { on: false });   // V9 (ADDENDUM 29) has its own screen tests (v9-ui): these pin the pre-V9 screen
  const dom = SHIM.install({ width: 390, height: 844 });
  const p = require.resolve(path.join(ROOT, 'js/ui-treasure.js')), keep = require.cache[p], gWas = global.BC;
  const G = Object.assign({}, BASE);
  G.art8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  G.lines = require(path.join(ROOT, 'js/data-lines.js')).lines;
  G.app = { settings: {}, progress: { hints: { treasureHowto2: true, treasureHowto: true } }, sound() {}, haptic() {}, toast() {}, reducedMotion: () => true, speed: () => 'instant', saveProgress() {}, go() {} };
  G.ui = { h: SHIM.h, T: (k, v) => BASE.t(k, v), lang: () => 'ru', icon: () => SHIM.h('i') };
  G.match = { finishTreasure() {} };
  delete require.cache[p]; global.BC = G;
  let UI;
  try { UI = require(p).treasureui; } finally { if (keep) require.cache[p] = keep; else delete require.cache[p]; if (gWas === undefined) delete global.BC; else global.BC = gWas; }
  const X2 = UI._;
  let t = 1000; X2.setClock(() => t);
  try {
    const rs = TR.create({ seed: 7, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: false });
    const el = dom.document.createElement('div'); dom.document.body.appendChild(el);
    UI.screen.mount(el, { rs, meta: { opponent: 'veteran' } });
    const St = X2.S();
    const snap = () => { const f = St.fast; St.fast = true; St.ds = TR.clone(rs); X2.renderAll(true); St.fast = f; };   // placed at once, no glide
    fn({ X2, St, el, rs, G, snap });
  } finally { try { UI.screen.unmount(); } finally { X2.setClock(null); dom.restore(); } }
}

test('jitter 5: the screen walks a figure to a spot the rules moved it to (a walk-in, a retreat): never a jump, at its capped speed', () => {
  withScreen(({ X2, St, rs, snap }) => {
    const me = rs.units.filter(u => u.side === 'p1' && (u.type === 'horse' || u.type === 'foot'));
    const a = me[0], b = me[1];
    put(rs, a.id, 300, 300); put(rs, b.id, 200, 250); snap();
    St.phase = 'live'; St.raf = St.raf || 1;                               // the live battle's frame loop, driven by hand below
    put(rs, a.id, 300, 460); put(rs, b.id, 200, 210);                      // a gate → yard walk-in sized jump, a 40-unit retreat
    St.ds = TR.clone(rs); X2.renderAll(true);
    [a, b].forEach(u => { const d = St.dom[u.id]; assert.ok(Math.hypot(d.tx - d.cx, d.ty - d.cy) > 1, 'a new display target for ' + u.id); });
    let ts = 5000; const arrived = {};
    for (let f = 0; f < 900 && Object.keys(arrived).length < 2; f++) {
      const c0 = [a, b].map(u => ({ x: St.dom[u.id].cx, y: St.dom[u.id].cy }));
      ts += 33; X2.glide(ts);
      [a, b].forEach((u, k) => {
        const d = St.dom[u.id], step = Math.hypot(d.cx - c0[k].x, d.cy - c0[k].y), cap = X2.glideCap(d) * 33 / 1000;
        assert.ok(step <= cap + 1e-6, u.id + ' frame step ' + step.toFixed(2) + ' px > cap ' + cap.toFixed(2));
        if (Math.hypot(d.tx - d.cx, d.ty - d.cy) < 0.01) arrived[u.id] = 1;
      });
    }
    assert.equal(Object.keys(arrived).length, 2, 'both walked all the way to their spots');
  });
});

test('jitter 6: the screen: the castle and forts are drawn in the figures\' layer at their foot line; behind → under, in front → over', () => {
  withScreen(({ X2, St, el, rs, G, snap }) => {
    const toks = el.querySelector('.tr-toks');
    const blds = [...el.querySelectorAll('.tr-bld')];
    assert.equal(blds.length, 3, 'the castle and both forts are in the figures\' layer');
    blds.forEach(b => assert.equal(b.parentNode, toks));
    assert.ok(!/class="tr8-castle"/.test(St.ground.innerHTML), 'not in the ground any more');
    const castle = el.querySelector('[data-testid="tr-bld-big"]');
    assert.ok(/class="tr8-castle"/.test(St.blds.big.svg.innerHTML), 'the castle svg');
    const k = St.s / 10, foot = G.art8.bldFoot({ id: 'big', x: 300, y: 500, r: 80 });
    assert.equal(+castle.style.zIndex, 10 + Math.round(foot * k / 3), 'the castle\'s depth is its foot line');
    // a figure behind the castle (feet above the foot line) is under it, one in front over it
    // (the shim's stage is tiny, 1 px per field unit, so a token is large next to the castle: the spots keep a token's height off)
    const me = rs.units.filter(u => u.side === 'p1' && u.type === 'foot');
    put(rs, me[0].id, 260, 680); put(rs, me[1].id, 340, 400); snap();
    const zb = +castle.style.zIndex, z0 = +St.dom[me[0].id].el.style.zIndex, z1 = +St.dom[me[1].id].el.style.zIndex;
    assert.ok(z0 < zb, 'behind the castle → drawn under it (' + z0 + ' < ' + zb + ')');
    assert.ok(z1 > zb, 'in front → drawn over it (' + z1 + ' > ' + zb + ')');
    // a figure walking past the castle's side is drawn where the engine has it (no shove off the "mound")
    rs.units = rs.units.filter(u => u.id === me[2].id); put(rs, me[2].id, 205, 470); snap();   // alone: no squad spreading on the tiny stage
    const d = St.dom[me[2].id], ep = X2.px(205, 470);
    assert.ok(Math.hypot(d.tx - ep.x, d.ty - ep.y) < 1, 'drawn on its engine spot beside the castle: ' + [d.tx, d.ty] + ' v ' + [ep.x, ep.y]);
  });
});
