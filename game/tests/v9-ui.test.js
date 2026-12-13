/* V9 «Экономика и командование» on the screen (OWNER-FIX-2 ADDENDUM 29 §4–7; js/ui-treasure.js over tests/dom-shim.js):
 * no flank widget, the lane lines, the elixir bar + gold HUD (the hybrid economy), GROUP cards in the deployment (dropGroup + the whoosh), live
 * cards that toggle {kind:'auto'}, tap-to-select with the action list and a quip, double-tap commands (enemy → attack, ground →
 * order stay with a flag, a held figure → release), merge → the General's star, the fog of the forests and their count badge.
 * The V9 engine is built in parallel: these tests stand a small stand-in over the real engine for the new input kinds and
 * state (dropGroup / auto / merge / release; rs.res / rs.areas / rs.spawn; TR.visible / TR.forestOf / TR.nextSpawn), and
 * also check the screen's fallbacks on an engine that does not know them yet. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const BASE = require('./load.js');
const SHIM = require('./dom-shim.js');
const TR = BASE.treasure;
const X8 = BASE.data.TREASURE_V8;
const ROOT = path.join(__dirname, '..');
// the V9 knob is switched on per mount (and restored on done): `npm test` runs every test file in ONE process (tests/index.js)

const FOREST = { id: 'f1', kind: 'forest', x: 300, y: 560, r: 90 };
const AREAS = () => [Object.assign({}, FOREST), { id: 'v1', kind: 'village', x: 110, y: 430, r: 55, owner: 'p1' },
  { id: 'r1', kind: 'rice', x: 490, y: 430, w: 120, h: 90, owner: null, capture: { side: 'p2', p: 0.4 } }];
function inForest(rs, x, y) { return (rs.areas || []).filter(a => a.kind === 'forest' && Math.hypot(x - a.x, y - a.y) <= a.r)[0] || null; }

/** a stand-in for the V9 engine over the real one: the new kinds are checked / applied here, everything else goes through */
function v9Engine(log) {
  const E = Object.assign({}, TR);
  const KINDS = { dropGroup: 1, auto: 1, merge: 1, release: 1 };
  E.check = function (rs, inp) { if (KINDS[inp.kind]) return null; return TR.check(rs, inp); };
  E.apply = function (rs, inp) {
    log.push(JSON.parse(JSON.stringify(inp)));
    if (!KINDS[inp.kind]) return TR.apply(rs, inp);
    const side = inp.side, out = [];
    if (inp.kind === 'dropGroup') {
      const mine = rs.units.filter(u => u.side === side && u.type === inp.type);
      mine.forEach(u => { if (u.placed !== false) TR.unplace(rs, side, u.id); });
      const ids = [];
      mine.forEach(u => { const c = TR.nearestDrop(rs, side, null, { x: inp.x, y: inp.y }, { id: u.id }) || { x: inp.x, y: inp.y }; if (TR.place(rs, side, u.id, c.x, c.y).ok) ids.push(u.id); });
      rs.spawn = rs.spawn || {}; rs.spawn[side] = rs.spawn[side] || {}; rs.spawn[side][inp.type] = { x: inp.x, y: inp.y };
      out.push({ t: 'dropGroup', side, type: inp.type, ids, x: inp.x, y: inp.y });
    } else if (inp.kind === 'auto') {
      // (rs.auto is the engine's auto-march flag — a boolean — so this stand-in keeps the spawn switches in rs.spawnAuto)
      rs.spawnAuto = rs.spawnAuto || {}; rs.spawnAuto[side] = rs.spawnAuto[side] || {}; rs.spawnAuto[side][inp.type] = !!inp.on;
    } else if (inp.kind === 'merge') {
      const g = 'g' + (rs.grpN = (rs.grpN || 0) + 1);
      inp.ids.forEach(id => { const u = TR.unit(rs, id); u.group = g; u.star = false; });
      const gen = inp.ids[0]; TR.unit(rs, gen).star = true;
      out.push({ t: 'merge', side, ids: inp.ids.slice(), group: g, general: gen }, { t: 'general', side, id: gen, group: g });
    } else if (inp.kind === 'release') {
      inp.ids.forEach(id => { const u = TR.unit(rs, id); if (u) u.order = null; });
    }
    return { ok: true, events: out };
  };
  E.visible = function (rs, viewer, u) {
    if (!u || u.side === viewer) return true;
    const f = inForest(rs, u.x, u.y); if (!f) return true;
    return rs.units.some(o => o.side === viewer && o.placed !== false && o.x != null && inForest(rs, o.x, o.y) === f);
  };
  E.forestOf = function (rs, x, y) { const f = inForest(rs, x, y); return f ? f.id : null; };
  E.nextSpawn = function (rs, side) {
    return { foot: { cost: { elixir: 2 }, have: 2, pct: 0.66, eta: 1.5 }, archer: { cost: { elixir: 3 }, have: 1, pct: 0.25, eta: 6 }, horse: { cost: { elixir: 3 }, pct: 0.1 },
      grenadier: { cost: { gold: 6 }, pct: 0 }, cannon: { cost: { gold: 8 }, pct: 1 } };
  };
  // (the HUD's rate here is the measured one: the stand-in has no TR.income — the real engine's is covered by v9-econ)
  delete E.income;
  return E;
}
/** an engine that does not know the V9 kinds yet (the real engine has them now: they are refused here as unknown input) */
function legacyEngine() {
  const E = Object.assign({}, TR), KINDS = { dropGroup: 1, auto: 1, merge: 1, release: 1 };
  E.check = function (rs, inp) { return KINDS[inp.kind] ? 'input' : TR.check(rs, inp); };
  E.apply = function (rs, inp) { return KINDS[inp.kind] ? { ok: false, why: 'input', events: [] } : TR.apply(rs, inp); };
  ['income', 'nextSpawn', 'visible', 'forestOf'].forEach(k => { delete E[k]; });
  return E;
}

function mount(o) {
  o = o || {};
  const v9was = X8.V9;
  if (o.v9 !== false) X8.V9 = Object.assign({}, v9was, { on: true });
  const dom = SHIM.install({ width: 390, height: 844 });
  const rect0 = dom.document._rect;                                    // a phone-sized field box (the shim's default is 80 × 100)
  dom.document._rect = (el) => (el._cls().indexOf('tr-box') >= 0 ? { left: 6, top: 60, width: 378, height: 600 } : rect0(el));
  const log = { toasts: [], inputs: [] };
  const G = Object.assign({}, BASE);
  G.treasure = o.legacy ? legacyEngine() : v9Engine(log.inputs);
  G.art8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  G.lines = require(path.join(ROOT, 'js/data-lines.js')).lines;
  G.app = { settings: {}, progress: { hints: { treasureHowto2: true, treasureHowto: true, tr9ctl: 9 } }, sound() {}, haptic() {}, toast(t) { log.toasts.push(t); },
    reducedMotion: () => true, speed: () => 'instant', saveProgress() {}, go() {} };
  G.ui = { h: SHIM.h, T: (k, v) => { BASE.setLang('ru'); return BASE.t(k, v); }, lang: () => 'ru', icon: () => SHIM.h('i') };
  G.match = { finishTreasure() {} };
  const p = require.resolve(path.join(ROOT, 'js/ui-treasure.js')), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = G;
  let UI;
  try { UI = require(p).treasureui; } finally { if (keep) require.cache[p] = keep; else delete require.cache[p]; if (gWas === undefined) delete global.BC; else global.BC = gWas; }
  const X = UI._, clock = { t: 1000 };
  X.setClock(() => clock.t);
  const rs = TR.create({ seed: o.seed || 7, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: o.deploy === true });
  rs.areas = AREAS();
  if (o.legacy) delete rs.spawnAuto;                                   // an engine without the V9 kinds has no spawn switches either
  rs.res = { p1: { gold: 7 }, p2: { gold: 5 } };
  rs.elixir = { p1: 6, p2: 4 };
  if (o.prep) o.prep(rs);
  const el = dom.document.createElement('div'); dom.document.body.appendChild(el);
  UI.screen.mount(el, { rs, meta: { opponent: 'veteran' } });
  const S = X.S();
  return { UI, X, V: X.v9, S, rs, dom, log, el, clock, q: (s) => el.querySelector(s), qa: (s) => el.querySelectorAll(s),
    done() { try { UI.screen.unmount(); } finally { X.setClock(null); dom.restore(); X8.V9 = v9was; } } };
}
const own = (rs, type) => rs.units.filter(u => u.side === 'p1' && u.placed !== false && u.x != null && (!type || u.type === type) && u.type !== 'gunner' && u.type !== 'cannon');
const foe = (rs) => rs.units.filter(u => u.side === 'p2' && u.placed !== false && u.x != null && u.type !== 'gunner');
/** move a unit (engine + the screen's copy) and redraw */
function put(M, id, x, y) {
  const u = TR.unit(M.rs, id); u.x = x; u.y = y; M.S.ds = TR.clone(M.rs); M.X.renderAll(true);
  Object.keys(M.S.dom).forEach(k => { const d = M.S.dom[k]; if (d.tx != null) { d.cx = d.tx; d.cy = d.ty; } });   // no glide in a test
}
/** a ground point with no figure near it (stage px apart from every token) */
function emptyAt(M, y) {
  for (let x = 40; x <= 560; x += 20) {
    const p = M.X.px(x, y);
    if (!Object.keys(M.S.dom).some(id => { const d = M.S.dom[id]; return Math.hypot(d.cx - p.x, d.cy - p.y) < 60; })) return { x, y };
  }
  return null;
}

test('V9 UI 1: the flank widget is gone in V9 (the field takes its row), lane lines at the thirds, the resource HUD replaces the elixir wallet', () => {
  const M = mount();
  try {
    assert.equal(M.S.phase, 'live'); assert.ok(M.V.on(), 'V9 on');
    assert.ok(M.q('[data-testid="treasure"]').classList.contains('v9'));
    assert.equal(M.q('[data-testid="tr-flanks"]'), null, 'no flank widget');
    assert.equal(M.S.flB, null);
    assert.equal(M.q('[data-testid="tr-wallet"]'), null, 'no buy-sheet wallet');
    assert.ok(M.q('[data-testid="tr-res"] [data-testid="tr-elixir"]'), 'the elixir bar (as before V9) in the HUD');
    // the field grows into the flank row: a taller stage than the pre-V9 layout
    const UIk = M.X.fit(390, 844, { v9: true }), old = M.X.fit(390, 844, {});
    assert.equal(old.cmd - UIk.cmd, 42, 'the command bar loses the flank strip');
    assert.equal(UIk.boxH - old.boxH, 42, 'the field grows into it');
    const lanes = M.q('[data-testid="tr-lanes"]');
    assert.ok(lanes, 'the lane layer');
    const html = lanes.innerHTML;
    assert.equal((html.match(/tr8-lane-line/g) || []).length, 2, 'two lane lines (BC.art8.laneLines)');
    assert.match(html, /data-x="200"/); assert.match(html, /data-x="400"/);
    assert.ok(M.q('[data-testid="tr-res"]'), 'resource HUD');
    assert.ok(M.q('[data-testid="tr-mic-slot"]'), 'the top-bar mic stays');
  } finally { M.done(); }
});

test('V9 UI 2: HUD — the elixir bar as before V9 + gold from rs.res with its +rate; a held village marks gold', () => {
  const M = mount();
  try {
    M.V.render();
    assert.equal(M.q('[data-testid="tr-elxw-n"]').textContent, '6', 'the elixir number');
    assert.equal(M.q('[data-testid="tr-res-n-gold"]').textContent, '7');
    assert.equal(M.q('[data-testid="tr-res-n-bread"]'), null, 'no bread');
    assert.equal(M.q('[data-testid="tr-res-n-rice"]'), null, 'no rice');
    assert.ok(M.q('[data-testid="tr-res-gold"]').classList.contains('held'), 'our village pays gold');
    // income (averaged over the last 6 s of battle time): +12 gold in 6 s → +2,0 per second, and the counter bumps
    M.rs.t = 10000; M.V.render();
    M.rs.t = 16000; M.rs.res.p1.gold = 19; M.rs.elixir.p1 = 9; M.clock.t += 1000; M.V.render();
    assert.equal(M.q('[data-testid="tr-res-n-gold"]').textContent, '19');
    assert.equal(M.q('[data-testid="tr-res-r-gold"]').textContent, '+2,0');
    assert.ok(M.q('[data-testid="tr-res-gold"]').classList.contains('tick'), 'a subtle income tick');
    assert.match(M.q('[data-testid="tr-res-gold"]').title, /Золото: 19/);
    assert.equal(M.q('[data-testid="tr-elxw-n"]').textContent, '9');
  } finally { M.done(); }
});

test('V9 UI 3: deployment — GROUP cards (type ×N); dragging a group sends dropGroup, the group whooshes in staggered ~40 ms, a spawn marker', () => {
  const M = mount({ deploy: true });
  try {
    assert.equal(M.S.phase, 'deploy');
    const n = M.rs.units.filter(u => u.side === 'p1' && u.type === 'foot').length;
    const card = M.q('[data-testid="tr-hand-foot"]');
    assert.ok(card, 'the foot group card');
    assert.ok(card.classList.contains('grp9'), 'a group card');
    assert.equal(M.q('[data-testid="tr-hand-n-foot"]').textContent, '×' + n);
    assert.equal(M.q('[data-testid="tr-flanks"]'), null);
    // no lane names on the V9 deploy screen (the faint lane lines and the band tint stay)
    const dep = M.q('[data-testid="tr-dep"]');
    assert.ok(dep && /tr-lane-band lane-L/.test(dep.innerHTML), 'the lane bands stay');
    assert.equal(M.q('[data-testid="tr-lane-L"]'), null, 'no «Левый фланг» label');
    assert.equal(M.q('[data-testid="tr-lane-C"]'), null, 'no «Центр» label');
    assert.equal(M.q('[data-testid="tr-lane-R"]'), null, 'no «Правый фланг» label');
    assert.ok(!/Левый фланг|Правый фланг/.test(dep.innerHTML), 'no flank words on the deploy rows');
    // drop the group (the forgiving point of the rows): one dropGroup input, every foot figure on the field
    const r = M.V.dropGroup('foot', 300, 90);
    assert.ok(r && !r.legacy, 'the engine took dropGroup');
    const dg = M.log.inputs.filter(i => i.kind === 'dropGroup');
    assert.equal(dg.length, 1); assert.equal(dg[0].type, 'foot'); assert.equal(dg[0].side, 'p1');
    assert.ok(Number.isFinite(dg[0].x) && Number.isFinite(dg[0].y));
    assert.equal(r.ids.length, n, 'the whole group landed');
    const w = M.V.whoosh();
    assert.equal(w.length, n, 'each figure whooshes in');
    assert.deepEqual(w.map(x => x.delay), w.map((x, i) => i * 40), 'staggered 40 ms');
    assert.ok(M.q('[data-testid="tr-spm-foot"]'), 'the spawn marker');
    assert.ok(card.classList.contains('placed'), 'the card reads «on the field»');
    // the armed-card path: tap the card, tap a cell of your rows → the archers land there
    M.X.handTap('archer'); M.X.cellTap(150, 120);
    assert.equal(M.log.inputs.filter(i => i.kind === 'dropGroup' && i.type === 'archer').length, 1, 'tap card + tap cell → dropGroup');
    assert.ok(M.q('[data-testid="tr-spm-archer"]'));
  } finally { M.done(); }
});

test('V9 UI 4: deployment on an engine without dropGroup — the screen places the group figure by figure (fallback)', () => {
  const M = mount({ deploy: true, legacy: true });
  try {
    const ids = M.rs.units.filter(u => u.side === 'p1' && u.type === 'archer').map(u => u.id);
    const r = M.V.dropGroup('archer', 200, 80);
    assert.ok(r && r.legacy, 'fallback');
    ids.forEach(id => assert.notEqual(TR.unit(M.rs, id).placed, false, id + ' placed'));
    assert.ok(M.q('[data-testid="tr-spm-archer"]'));
  } finally { M.done(); }
});

test('V9 UI 5: live cards — cost + a ring to the next spawn, no manual drops; a tap toggles {kind:"auto"} and shows «Пауза»', () => {
  const M = mount();
  try {
    M.V.render();
    const tile = M.S.tileB.foot;
    assert.ok(tile.classList.contains('sp9'));
    assert.ok(M.q('[data-testid="tr-sp-cost-foot"]').innerHTML.indexOf('<b>2</b>') >= 0, 'cost 2 elixir');
    assert.equal(M.q('[data-testid="tr-sp-cost-foot"]').dataset.res, 'elixir');
    assert.equal(M.q('[data-testid="tr-sp-cost-cannon"]').dataset.res, 'gold', 'a special costs gold');
    assert.equal(M.q('[data-testid="tr-sp-ring-foot"]').dataset.p, '0.65', 'the ring (pct, quantised)');
    assert.ok(M.q('[data-testid="tr-sp-ring-cannon"]').classList.contains('full'));
    assert.equal(tile.dataset.auto, 'on');
    const r = M.V.cardTap('foot');
    assert.deepEqual(r, { type: 'foot', on: false, legacy: false });
    const a = M.log.inputs.filter(i => i.kind === 'auto');
    assert.deepEqual(a.map(i => [i.type, i.on, i.side]), [['foot', false, 'p1']]);
    assert.ok(tile.classList.contains('paused')); assert.equal(tile.dataset.auto, 'off');
    assert.equal(M.q('[data-testid="tr-sp-off-foot"]').textContent, 'Пауза');
    M.V.cardTap('foot');
    assert.equal(tile.dataset.auto, 'on', 'tap again → on');
    assert.equal(M.log.inputs.filter(i => i.kind === 'buy').length, 0, 'no manual drop');
    // an engine spawn pops at the marker
    const before = M.S.spPop9;
    M.V.events([{ t: 'spawn', side: 'p1', type: 'foot', x: 300, y: 60 }]);
    assert.equal(M.S.spPop9, before + 1);
  } finally { M.done(); }
});

test('V9 UI 6: a tap only selects (lift + quip, NO orders popup); deselect clears', () => {
  const M = mount();
  try {
    const u = own(M.rs, 'foot')[0];
    M.V.tapUnit(u.id);
    const sel = M.S.sel.unit || (M.S.sel.ids || [])[0];
    assert.ok(sel, 'selected');
    assert.ok(M.S.dom[u.id].el.classList.contains('sel'), 'the selected look');
    assert.equal(M.q('[data-testid="tr-act9"]'), null, 'no orders popup in V9 (tap / swipe command instead)');
    const q = M.V.quip();
    assert.ok(q && q.ev === 'cmdSelect' && q.text, 'a quip');
    const L = require(path.join(ROOT, 'js/data-lines.js')).lines;
    assert.ok(L.TREASURE_CMD.cmdSelect.length >= 25, '25+ select lines');
    assert.ok(L.TREASURE_CMD.cmdSelect.some(p => p[1] === q.text), 'a RU select line');
    // rate-limited: another select at once says nothing new
    M.V.deselect(); M.clock.t += 400; M.V.tapUnit(u.id);
    assert.equal(M.V.quip().text, q.text, 'rate-limited');
    M.V.deselect();
    assert.equal(M.q('[data-testid="tr-act9"]'), null, 'still no popup');
    assert.ok(!M.S.sel.unit && !(M.S.sel.ids && M.S.sel.ids.length), 'cleared');
  } finally { M.done(); }
});

test('V9 UI 7: double-tap an enemy with a figure selected → attack it', () => {
  const M = mount();
  try {
    const u = own(M.rs, 'foot')[0], e = foe(M.rs).filter(x => x.type !== 'cannon')[0];
    put(M, e.id, Math.min(560, u.x + 40), u.y + 120);
    M.V.tapUnit(u.id);
    M.clock.t += 500;                                                  // a separate tap later
    M.V.dblUnit(e.id);
    const att = M.log.inputs.filter(i => (i.kind === 'order' && i.target === e.id) || (i.kind === 'attack' && i.target === e.id));
    assert.ok(att.length >= 1, 'an attack order on the enemy: ' + JSON.stringify(M.log.inputs.slice(-3)));
    assert.equal(M.V.quip().ev, 'cmdAttack');
    assert.equal(M.q('[data-testid="tr-act9"]'), null, 'the list closes after the command');
  } finally { M.done(); }
});

test('V9 UI 8: double-tap the ground → move there and hold (order stay) with a flag; double-tap the held figure → release', () => {
  const M = mount();
  try {
    const u = own(M.rs, 'foot')[0];
    M.V.tapUnit(u.id);
    M.clock.t += 500;
    const g = emptyAt(M, 320); assert.ok(g, 'an empty ground point');
    M.V.dbl(g.x, g.y);
    const ord = M.log.inputs.filter(i => i.kind === 'order' && i.stay === true);
    assert.equal(ord.length, 1, 'order stay');
    assert.ok(ord[0].ids.indexOf(u.id) >= 0);
    assert.ok(Math.abs(ord[0].to.x - g.x) <= 12 && Math.abs(ord[0].to.y - g.y) <= 12, 'to the tapped point');
    assert.ok(M.X.v9.held(TR.unit(M.rs, u.id)), 'held');
    assert.equal(M.qa('[data-testid="tr-flag9"]').length, 1, 'a hold flag');
    assert.equal(M.V.quip().ev, 'cmdHold');
    // the double-tap window: 300 ms
    assert.equal(M.X.v9.V9U.dblMs, 300);
    M.clock.t += 600;
    M.V.dblUnit(u.id);
    const rel = M.log.inputs.filter(i => i.kind === 'release');
    assert.equal(rel.length, 1, 'release'); assert.ok(rel[0].ids.indexOf(u.id) >= 0);
    assert.ok(!M.X.v9.held(TR.unit(M.rs, u.id)), 'released');
    assert.equal(M.qa('[data-testid="tr-flag9"]').length, 0, 'the flag goes');
  } finally { M.done(); }
});

test('V9 UI 9: with a squad selected, a SINGLE ground tap sends it there (move + hold) and clears the selection', () => {
  const M = mount();
  try {
    const u = own(M.rs, 'foot')[0], g = emptyAt(M, 320); assert.ok(g, 'an empty ground point');
    M.V.tapUnit(u.id);
    M.clock.t += 500; M.V.tap(g.x, g.y);                                // one tap = the command (tap where they go)
    const ord = M.log.inputs.filter(i => i.kind === 'order' && i.stay === true);
    assert.equal(ord.length, 1, 'one hold order from one tap');
    assert.ok(ord[0].ids.indexOf(u.id) >= 0);
    assert.ok(Math.abs(ord[0].to.x - g.x) <= 12 && Math.abs(ord[0].to.y - g.y) <= 12, 'to the tapped point');
    assert.ok(!M.S.sel.unit && !(M.S.sel.ids && M.S.sel.ids.length), 'selection cleared after the command');
    // a second lone ground tap commands nothing (nothing is selected now)
    M.clock.t += 500; M.V.tap(g.x, g.y);
    assert.equal(M.log.inputs.filter(i => i.kind === 'order' && i.stay === true).length, 1, 'no extra order');
  } finally { M.done(); }
});

test('V9 UI 10: SWIPE one squad onto another → merge: the General\'s star badge, his line, the group outline', () => {
  const M = mount();
  try {
    const [a, b] = own(M.rs, 'foot');
    put(M, a.id, 160, 300); put(M, b.id, 360, 300);                    // apart, so the drag onto b is a clear gesture
    M.V.tapUnit(a.id);
    M.clock.t += 300;
    M.X.drag(a.id, b.id);                                              // drop a's squad onto b = merge (no popup)
    const mg = M.log.inputs.filter(i => i.kind === 'merge');
    assert.equal(mg.length, 1, 'one merge'); assert.deepEqual(mg[0].ids.slice().sort(), [a.id, b.id].sort());
    const gen = TR.unit(M.rs, a.id).star ? a.id : b.id;
    assert.ok(M.q('[data-testid="tr-star-' + gen + '"]'), 'the star badge');
    assert.ok(M.q('[data-testid="tr-star-' + gen + '"]').innerHTML.indexOf('svg') >= 0);
    assert.ok(M.S.dom[a.id].el.classList.contains('g9') && M.S.dom[b.id].el.classList.contains('g9'), 'the group outline');
    assert.equal(M.V.quip().ev, 'cmdGeneral', 'the General\'s line');
  } finally { M.done(); }
});

test('V9 UI 11: merge on an engine without it → {kind:"group"} and a General picked by the screen (star badge anyway)', () => {
  const M = mount({ legacy: true });
  try {
    const ids = own(M.rs, 'foot').slice(0, 2).map(u => u.id).concat(own(M.rs, 'horse').slice(0, 1).map(u => u.id));
    const r = M.V.merge(ids);
    assert.ok(r && r.legacy, 'fallback');
    assert.ok(r.general, 'a General');
    if (ids.length === 3) assert.equal(TR.unit(M.rs, r.general).type, 'horse', 'the most expensive leads');
    assert.ok(M.q('[data-testid="tr-star-' + r.general + '"]'), 'the star badge');
    // auto on the old engine: the card remembers
    const c = M.V.cardTap('archer');
    assert.ok(c && c.legacy && c.on === false);
    assert.ok(M.S.tileB.archer.classList.contains('paused'));
  } finally { M.done(); }
});

test('V9 UI 12: fog — an enemy in a forest none of yours stands in is not drawn; own figures in it wear the canopy look and the forest counts them', () => {
  const M = mount();
  try {
    const e = foe(M.rs).filter(x => x.type !== 'cannon')[0];
    put(M, e.id, FOREST.x, FOREST.y);
    assert.equal(M.S.dom[e.id], undefined, 'hidden in the forest');
    assert.equal(M.q('[data-testid="tr-fcount-f1"]').textContent, '', 'none of ours inside');
    const [a, b] = own(M.rs, 'foot');
    put(M, a.id, FOREST.x - 30, FOREST.y - 20);
    put(M, b.id, FOREST.x + 30, FOREST.y + 10);
    M.V.render();
    assert.ok(M.S.dom[e.id], 'one of ours in the same forest sees him');
    assert.ok(M.S.dom[a.id].el.classList.contains('canopy'), 'under the canopy');
    assert.equal(M.q('[data-testid="tr-fcount-f1"]').textContent, '2', 'the count badge');
    assert.ok(M.q('[data-testid="tr-fcount-f1"]').classList.contains('on'));
    assert.match(M.q('[data-testid="tr-canopy9"]').innerHTML, /tr8-forest/, 'the forest tops over our figures (BC.art8.forest canopy)');
  } finally { M.done(); }
});

test('V9 UI 13: the areas — BC.art8 forest / village / rice on the ground, owner tint, the capture ring', () => {
  const M = mount();
  try {
    M.V.render();
    const svg = M.S.areaSvg.innerHTML;
    assert.match(svg, /tr8-forest/); assert.match(svg, /tr8-village/); assert.match(svg, /tr8-rice/);
    assert.match(svg, /tr8-own-p1/, 'our village wears our colour');
    assert.match(svg, /data-cap="40"/, 'the rice field capture ring at 40 %');
    assert.equal(M.q('[data-testid="tr-area-v1"]').dataset.own, 'mine');
    assert.match(M.q('[data-testid="tr-area-v1"]').title, /Деревня/);
    M.rs.areas[2].owner = 'p2'; M.rs.areas[2].capture = null; M.S.ds = TR.clone(M.rs); M.V.render();
    assert.equal(M.q('[data-testid="tr-area-r1"]').dataset.own, 'foe');
    assert.match(M.S.areaSvg.innerHTML, /tr8-own-p2/);
  } finally { M.done(); }
});

test('V9 UI 16: no green after deployment — once every group is down the zone and its cells are gone; neutral card band', () => {
  const M = mount({ deploy: true });
  try {
    const css = require('fs').readFileSync(path.join(ROOT, 'css/treasure.css'), 'utf8');
    const types = [...new Set(M.rs.units.filter(u => u.side === 'p1' && u.placed === false && u.type !== 'gunner').map(u => u.type))];
    assert.ok(/tr-dep-zone/.test(M.q('[data-testid="tr-dep"]').innerHTML), 'the zone shows while something is left to place');
    types.forEach((t, i) => M.V.dropGroup(t, 60 + i * 110, 90));
    assert.ok(!M.rs.units.some(u => u.side === 'p1' && u.placed === false), 'everything placed');
    M.X.renderAll(true);
    const dep = M.q('[data-testid="tr-dep"]').innerHTML;
    assert.ok(!/tr-dep-zone|tr-cell/.test(dep), 'no zone, no cells under the placed troops');
    // the V9 overrides (owner feedback): a group card is GREEN only while its troops still wait to deploy; once placed it turns
    // GREY and locks, and the deploy cells / lane bands / live ring stay neutral — no green there
    const v9css = css.slice(css.indexOf('NO GREEN once a group is deployed'));
    assert.ok(v9css.length > 100, 'the V9 override block');
    ['.tr8.v9 .tr-htile .tr-hand-free', '.tr8.v9 .tr-htile.grp9.placed', '.tr8.v9 .tr-cell.hover.ok', '.tr8.v9 .tr-sp-ring', '.tr8.v9 .tr-lane-band.lane-L'].forEach(k => assert.ok(v9css.includes(k), k));
    const GREEN = /#(5FD38A|2E9A5C|8CF59F|6CFF8E|9BE58A|9CF5B4|5EE0C8)/i;
    const lineOf = (sel) => v9css.split('\n').filter(l => l.indexOf(sel) >= 0).join('\n');
    assert.ok(GREEN.test(lineOf('.tr8.v9 .tr-htile.grp9:not(.placed)')), 'a group card still waiting to deploy is green');
    ['.tr8.v9 .tr-htile.grp9.placed', '.tr8.v9 .tr-cell.hover.ok', '.tr8.v9 .tr-sp-ring', '.tr8.v9 .tr-lane-band'].forEach(k => assert.ok(!GREEN.test(lineOf(k)), 'neutral (no green): ' + k));
  } finally { M.done(); }
});

test('V9 UI 17: a double tap is a command only — never the character card (nothing selected: nothing, or the last selection attacks)', () => {
  const M = mount();
  try {
    const u = own(M.rs, 'foot')[0], e = foe(M.rs).filter(x => x.type !== 'cannon')[0];
    put(M, e.id, Math.min(560, u.x + 40), u.y + 120);
    // nothing ever selected: a double tap on an enemy does nothing (no card, no order)
    const n0 = M.log.inputs.length;
    M.V.dblUnit(e.id);
    assert.equal(M.dom.document.querySelector('[data-testid="tr-cc-type"]'), null, 'no character card');
    assert.equal(M.log.inputs.length, n0, 'no order');
    // select, let go (a lone ground tap), then double-tap the enemy: the last selection attacks it
    M.V.tapUnit(u.id); M.clock.t += 500;
    M.S.sel.unit = null; M.S.sel.ids = null;                            // let go (what a lone ground tap does after dblMs)
    M.clock.t += 500;
    M.V.dblUnit(e.id);
    assert.equal(M.dom.document.querySelector('[data-testid="tr-cc-type"]'), null, 'still no card');
    const att = M.log.inputs.filter(i => (i.kind === 'order' && i.target === e.id) || (i.kind === 'attack' && i.target === e.id));
    assert.ok(att.length >= 1, 'the last selection attacks: ' + JSON.stringify(M.log.inputs.slice(-3)));
    const src = require('fs').readFileSync(path.join(ROOT, 'js/ui-treasure.js'), 'utf8');
    const d9 = src.slice(src.indexOf('function double9('), src.indexOf('function targetHint9('));
    assert.ok(!/openCard/.test(d9), 'double9 never opens the card');
  } finally { M.done(); }
});

test('V9 UI 14: strings — every V9 key in EN + RU, RU without Latin; the command lines short', () => {
  const src = require('fs').readFileSync(path.join(ROOT, 'js/ui-treasure.js'), 'utf8');
  const keys = new Set((src.match(/'tr\.v9\.[a-zA-Z0-9_.]+'/g) || []).map(s => s.slice(1, -1)).filter(k => !k.endsWith('.')));
  ['attack', 'hold', 'merge', 'release', 'cancel'].forEach(k => keys.add('tr.v9.act.' + k));
  ['elixir', 'gold'].forEach(k => keys.add('tr.v9.res.' + k));
  ['village', 'rice'].forEach(k => keys.add('tr.v9.held.' + k));
  ['forest', 'village', 'rice'].forEach(k => keys.add('tr.v9.area.' + k));
  BASE.setLang('en'); const en = k => BASE.t(k); const EN = {}; keys.forEach(k => { EN[k] = en(k); });
  BASE.setLang('ru'); const RU = {}; keys.forEach(k => { RU[k] = BASE.t(k); });
  keys.forEach(k => {
    assert.ok(EN[k] && EN[k] !== k, 'EN ' + k); assert.ok(RU[k] && RU[k] !== k, 'RU ' + k);
    assert.ok(!/[A-Za-z]/.test(RU[k].replace(/\{\w+\}/g, '')), 'RU without Latin: ' + k);
  });
  const L = require(path.join(ROOT, 'js/data-lines.js')).lines;
  L.TR_CMD_EVENTS.forEach(ev => L.TREASURE_CMD[ev].forEach(([e, r]) => {
    assert.ok(e.length <= 36 && r.length <= 34, ev + ': ' + r);
    assert.ok(!/[A-Za-z]/.test(r), 'RU without Latin: ' + r);
  }));
  assert.equal(L.trSay('cmdHold', 'x', 'ru').length > 0, true);
});

test('V9 UI 15: V9 off — the pre-V9 screen (flank widget, elixir wallet) stays', () => {
  const was = X8.V9; X8.V9 = Object.assign({}, was, { on: false });
  const M = mount({ v9: false });
  try {
    assert.ok(!M.V.on());
    assert.ok(M.q('[data-testid="tr-flanks"]'), 'the flank widget');
    assert.ok(M.q('[data-testid="tr-wallet"]'), 'the elixir wallet');
    assert.equal(M.q('[data-testid="tr-lanes"]'), null);
  } finally { M.done(); X8.V9 = was; }
});

// ADDENDUM 30 §2: the three new roles on the screen — live cards, deploy reserves, spawn lanes, the AoE feedback, the HQ moment.
test('V9 UI 18: the new roles are live cards — paused by default, cost in gold / elixir, the toggle arms them; the 8-card tray scrolls', () => {
  const M = mount();
  try {
    assert.deepEqual(M.X.SHOP9.filter(t => ['shield', 'mortar', 'skirmisher'].indexOf(t) >= 0).sort(), ['mortar', 'shield', 'skirmisher']);
    M.V.render();
    ['shield', 'mortar', 'skirmisher'].forEach(t => {
      assert.ok(M.q('[data-testid="tr-buy-' + t + '"]'), t + ' live card');
      assert.ok(M.S.tileB[t].classList.contains('sp9'), t + ' spawn card');
      assert.equal(M.S.tileB[t].dataset.auto, 'off', t + ' starts paused');
    });
    assert.equal(M.q('[data-testid="tr-sp-cost-mortar"]').dataset.res, 'gold', 'mortar costs gold');
    assert.equal(M.q('[data-testid="tr-sp-cost-shield"]').dataset.res, 'elixir', 'shield costs elixir');
    assert.equal(M.q('[data-testid="tr-sp-cost-skirmisher"]').dataset.res, 'elixir', 'skirmisher costs elixir');
    const r = M.V.cardTap('mortar');
    assert.deepEqual([r.type, r.on], ['mortar', true]);
    assert.equal(M.log.inputs.filter(i => i.kind === 'auto' && i.type === 'mortar' && i.on === true).length, 1);
    assert.equal(M.S.tileB.mortar.dataset.auto, 'on');
    assert.ok(M.q('[data-testid="tr-shop"]').classList.contains('many9'), 'the live tray scrolls');
  } finally { M.done(); }
});

test('V9 UI 19: the deploy roster carries ONLY the starting army group cards — the reinforcement reserves are not here (they appear later as live cards); no «В бой!» button', () => {
  const M = mount({ deploy: true });
  try {
    // the reinforcement-only roles are NOT in the deploy roster (owner feedback: they show later, under the field, in the live tray)
    ['mortar', 'skirmisher'].forEach(t => {
      assert.equal(M.q('[data-testid="tr-hand-' + t + '"]'), null, t + ' is not a deploy card');
    });
    // owner V10 set6: the warrior monk IS a shield that starts in the army, so it DOES get a deploy card (a group card)
    assert.ok(M.q('[data-testid="tr-hand-shield"]'), 'the warrior monk (shield) is a deploy card');
    assert.ok(M.q('[data-testid="tr-hand-shield"]').classList.contains('grp9'), 'the monk is a group card, not a reserve toggle');
    // only the group cards are shown, each a grp9 card with troops to place
    const cards = Array.from(M.qa('[data-testid^="tr-hand-"]')).filter(b => b.classList.contains('tr-htile'));
    assert.ok(cards.length >= 1 && cards.every(b => b.classList.contains('grp9')), 'every deploy card is a group card');
    assert.ok(!cards.some(b => b.classList.contains('rsv9')), 'no reserve toggles in the deploy roster');
    // the «В бой!» button is gone in V9 (the battle auto-starts); the hand takes the whole row
    assert.equal(M.q('[data-testid="tr-hand"] [data-testid="tr-end"]'), null, 'no «В бой!» widget in the deploy hand');
    assert.ok(M.q('[data-testid="tr-hand"]').classList.contains('no-end'), 'the cards take the whole row');
  } finally { M.done(); }
});

test('V9 UI 19b: once every group is on the field the battle starts on its own (no button press)', () => {
  const M = mount({ deploy: true });
  try {
    const types = [...new Set(M.rs.units.filter(u => u.side === 'p1' && u.placed === false && u.type !== 'gunner').map(u => u.type))];
    types.forEach((t, i) => M.V.dropGroup(t, 60 + i * 110, 90));
    assert.ok(!M.rs.units.some(u => u.side === 'p1' && u.placed === false), 'everything placed');
    assert.ok(M.S.dep.goT, 'an auto-start is scheduled once the hand is empty');
  } finally { M.done(); }
});

test('V9 UI 20: up to 3 spawn lanes per type draw a marker each — the drop reads as a spreading line, not single-file', () => {
  const M = mount();
  try {
    M.rs.spawn = M.rs.spawn || { p1: {}, p2: {} };
    M.rs.spawn.p1.mortar = { x: 300, y: 120, lanes: [[150, 120], [300, 120], [450, 120]] };
    assert.equal(M.V.lanes('mortar').length, 3, 'three lanes read off rs.spawn');
    M.V.render();
    assert.ok(M.q('[data-testid="tr-spm-mortar"]'), 'the primary lane marker');
    assert.ok(M.q('[data-testid="tr-spm-mortar-1"]'), 'a second lane marker');
    assert.ok(M.q('[data-testid="tr-spm-mortar-2"]'), 'a third lane marker');
    assert.ok(M.q('[data-testid="tr-spm-mortar-1"]').classList.contains('lane'), 'the extra lanes are the fainter marker');
  } finally { M.done(); }
});

test('V9 UI 21: a splash draws the AoE shock-ring (tinted by source); a mortar shell also arcs in; a clump sets off «Скучились!»', () => {
  const M = mount();
  try {
    const uid = M.rs.units.filter(u => u.side === 'p1' && u.x != null)[0].id;
    M.V.events([{ t: 'splash', side: 'p1', cannon: uid, at: { x: 300, y: 500 }, r: 90, pct: 70, src: 'cannon', ids: [] }]);
    const blast = M.q('[data-testid="tr-blast9"]');
    assert.ok(blast, 'the blast ring');
    assert.equal(blast.dataset.src, 'cannon');
    assert.ok(blast.classList.contains('src-cannon'));
    M.V.events([{ t: 'splash', side: 'p1', cannon: uid, at: { x: 320, y: 520 }, r: 110, pct: 70, src: 'mortar', ids: [] }]);
    assert.ok(M.qa('[data-testid="tr-blast9"][data-src="mortar"]').length >= 1, 'a mortar blast ring');
    assert.ok([].slice.call(M.qa('.tr-fxsvg')).some(w => /tr8-mortar-arc/.test(w.innerHTML)), 'the mortar arc flies in');
    M.rs.clump = { p1: true, p2: false };
    M.V.clump();
    assert.equal(M.q('[data-testid="tr-coach"]').textContent, 'Скучились!');
    M.q('[data-testid="tr-coach"]').textContent = '';
    M.V.clump();
    assert.equal(M.q('[data-testid="tr-coach"]').textContent, '', 'throttled while still clumped');
    M.rs.clump = { p1: false, p2: true };
    M.V.clump(); M.V.clump();
    assert.equal(M.q('[data-testid="tr-coach"]').textContent, '', 'only our own clump warns');
  } finally { M.done(); }
});

test('V9 UI 22: hqOpen on OUR side -> a red screen-edge flash + «Ставка под ударом!»; the enemy’s HQ opening does not', () => {
  const M = mount();
  try {
    M.V.events([{ t: 'hqOpen', side: 'p1', id: 'hq:p1', hit: true }]);
    assert.ok(M.q('[data-testid="tr-edge9"]'), 'the danger edge flash');
    assert.ok(M.q('[data-testid="tr-edge9"]').classList.contains('hq'));
    assert.equal(M.q('[data-testid="tr-coach"]').textContent, 'Ставка под ударом!');
    const e0 = M.q('[data-testid="tr-edge9"]'); if (e0 && e0.remove) e0.remove();
    M.q('[data-testid="tr-coach"]').textContent = '';
    M.V.events([{ t: 'hqOpen', side: 'p2', id: 'hq:p2', hit: true }]);
    assert.equal(M.q('[data-testid="tr-edge9"]'), null, 'no flash when it is the enemy HQ');
    assert.notEqual(M.q('[data-testid="tr-coach"]').textContent, 'Ставка под ударом!');
  } finally { M.done(); }
});

test('V9 UI 23: results — «Форты к гонгу» shows on a gong (time) ending but is hidden on an HQ sudden-death ending', () => {
  const score = () => ({ p1: { total: 10, points: { fort: 5 } }, p2: { total: 20, points: { fort: 0 } } });
  let M = mount();
  try {
    M.S.laneNow = null; M.S.laneQ = [];                               // clear any coach line so the result banner shows at once
    M.rs.over = { winner: 'p2', reason: 'time', score: score() };
    M.X.advance(16);
    assert.equal(M.S.phase, 'over');
    assert.ok(M.S.laneNow && /Форты к гонгу/.test(M.S.laneNow.sub || ''), 'the gong result shows the forts');
  } finally { M.done(); }
  M = mount();
  try {
    M.S.laneNow = null; M.S.laneQ = [];
    M.rs.over = { winner: 'p2', reason: 'hq', score: score() };
    M.X.advance(16);
    assert.equal(M.S.phase, 'over');
    assert.ok(!/Форты к гонгу/.test((M.S.laneNow && M.S.laneNow.sub) || ''), 'no fort line on an HQ ending');
  } finally { M.done(); }
});

test('V9 UI 24: the new roles have their own voice (trSay by type); names and lines are RU without Latin', () => {
  const L = require(path.join(ROOT, 'js/data-lines.js')).lines;
  ['shield', 'mortar', 'skirmisher'].forEach(t => {
    assert.ok(L.TREASURE_CMD_TYPE[t], t + ' quip set');
    ['cmdSelect', 'cmdGeneral', 'cmdAttack', 'cmdHold'].forEach(ev => {
      const line = L.trSay(ev, 'seed:' + t + ':' + ev, 'ru', t);
      assert.ok(line && line.length > 0, t + ' ' + ev);
      assert.ok(!/[A-Za-z]/.test(line), 'RU without Latin: ' + t + ' ' + ev + ' ' + line);
      (L.TREASURE_CMD_TYPE[t][ev] || []).forEach(pairLine => {
        assert.ok(pairLine[0].length <= 40 && pairLine[1].length <= 40, t + '/' + ev + ': ' + pairLine[1]);
        assert.ok(!/[A-Za-z]/.test(pairLine[1]), 'RU: ' + pairLine[1]);
      });
    });
  });
  assert.ok(/[A-Za-z]/.test(L.trSay('cmdSelect', 's', 'en', 'mortar')), 'EN present');
  assert.ok(L.trSay('cmdSelect', 's', 'ru', 'horse').length > 0, 'a classic type falls back');
  BASE.setLang('ru');
  ['shield', 'mortar', 'skirmisher'].forEach(t => {
    ['tr.unit.' + t, 'tr.type.' + t, 'tr.info.' + t].forEach(k => {
      const ru = BASE.t(k);
      assert.ok(ru && ru !== k, k);
      assert.ok(!/[A-Za-z]/.test(ru.replace(/\{\w+\}/g, '')), 'RU without Latin: ' + k + ' ' + ru);
    });
  });
  ['tr.v9.clump', 'tr.st.hqUnderAttack', 'tr.v9.reserve'].forEach(k => {
    const ru = BASE.t(k);
    assert.ok(ru && ru !== k, k);
    assert.ok(!/[A-Za-z]/.test(ru.replace(/\{\w+\}/g, '')), 'RU without Latin: ' + k + ' ' + ru);
  });
});

// owner V10 set6 selection model: tap = point select · box = area select that FORMS a named group · double-tap a figure = its whole flank
test('V9 UI 26: a box / lasso over 2+ figures FORMS a named group (merge), not an ad-hoc multi-select', () => {
  const M = mount();
  try {
    const foots = own(M.rs, 'foot');
    assert.ok(foots.length >= 2, 'two foot to box');
    own(M.rs).forEach(u => { if (u.id !== foots[0].id && u.id !== foots[1].id) put(M, u.id, 40, 980); });   // clear the field
    put(M, foots[0].id, 300, 300); put(M, foots[1].id, 330, 300);
    M.clock.t += 500;
    M.X.box(250, 250, 380, 360);                                       // a lasso around the two
    const mg = M.log.inputs.filter(i => i.kind === 'merge');
    assert.equal(mg.length, 1, 'the box forms them into one group');
    assert.deepEqual(mg[0].ids.slice().sort(), [foots[0].id, foots[1].id].sort());
    assert.ok(M.S.sel.group, 'a named group, not an ad-hoc selection');
  } finally { M.done(); }
});

test('V9 UI 27: double-tap your figure → selects its WHOLE flank as a named group, with a «whole flank» toast', () => {
  const M = mount();
  try {
    BASE.setLang('ru');
    const u = own(M.rs, 'foot')[0];
    M.clock.t += 600;
    M.V.dblUnit(u.id);
    const mg = M.log.inputs.filter(i => i.kind === 'merge');
    assert.equal(mg.length, 1, 'the flank merges into one named group');
    assert.ok(mg[0].ids.indexOf(u.id) >= 0, 'the tapped figure is in it');
    assert.ok(mg[0].ids.length >= 2, 'the WHOLE flank, not just the one figure');
    assert.ok(M.S.sel.group, 'a named group selection');
    const ru = BASE.t('tr.v9.flankSel');                                // the «whole flank» prompt — RU, no Latin
    assert.ok(ru && ru !== 'tr.v9.flankSel' && !/[A-Za-z]/.test(ru.replace(/\{\w+\}/g, '')), 'RU flank prompt: ' + ru);
  } finally { M.done(); }
});
