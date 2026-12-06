/* v5-fx-lane.test.js — V5b board FX (owner: «кто кого атакует — не прямыми линиями, а подсветкой дорожки клеток; атакуемый —
   тёмно-красным; кубики чуть медленнее»): laneSquares (rook, bishop, queen, pawn, knight, adjacent = empty), the no-line rule
   (a fight / a threat / a recruit on a fake DOM never makes a line element; the lane tiles sit under the troops), the dark-red
   target class, several fights at once never stack a tint, and the timing scale (dice 1.5× slower, rt beats × the live lock,
   Classic inside the watchdog's board-fight allowance). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = Object.assign({}, require('./load.js'));      // a private namespace: the suite shares one process (tests/index.js)
const F = (function () {
  const p = require.resolve('../js/ui-field.js'), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BC;
  try { return require('../js/ui-field.js').field; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
})();
const X = F._;
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ------------------------------------------------------------------ a tiny fake DOM (just what BC.field touches)
class Node0 {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.attrs = {}; this.dataset = {}; this._c = new Set();
    this.textContent = ''; this.isConnected = true;
    const st = {}; st.setProperty = (k, v) => { st[k] = v; }; this.style = st;
  }
  get className() { return Array.from(this._c).join(' '); }
  set className(v) { this._c = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
  get classList() {
    const s = this._c;
    return { add: (...a) => a.forEach(x => s.add(x)), remove: (...a) => a.forEach(x => s.delete(x)), contains: (x) => s.has(x),
      toggle: (x, on) => { const v = on === undefined ? !s.has(x) : !!on; if (v) s.add(x); else s.delete(x); return v; } };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] != null ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { if (c.parentNode && c.parentNode.removeChild) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) { if (c.parentNode && c.parentNode.removeChild) c.parentNode.removeChild(c); c.parentNode = this; const i = this.children.indexOf(ref); if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  get firstChild() { return this.children[0] || null; }
  animate() { return { cancel() {}, onfinish: null }; }
  getAnimations() { return []; }
  addEventListener() {} removeEventListener() {}
  get offsetWidth() { return 100; } get offsetHeight() { return 28; }
  closest() { return null; } contains() { return false; }
  all() { const out = []; (function walk(n) { (n.children || []).forEach(c => { if (c instanceof Node0) { out.push(c); walk(c); } }); })(this); return out; }
}
function withDom(fn) {
  const had = Object.prototype.hasOwnProperty.call(global, 'document'), was = global.document;
  global.document = { createElement: (t) => new Node0(t), createTextNode: (s) => ({ nodeType: 3, data: String(s), parentNode: null }),
    addEventListener() {}, removeEventListener() {}, body: new Node0('body'), querySelector: () => null };
  const done = () => { if (had) global.document = was; else delete global.document; };
  try { const r = fn(); if (r && typeof r.then === 'function') return r.finally(done); done(); return r; } catch (e) { done(); throw e; }
}
/** a fake board view: N×N, 48 px squares, p1 at the bottom; pieces = {id: {sq, side, cls}} */
function fakeView(pieces, N) {
  N = N || 8;
  const el = new Node0('div'), squares = new Node0('div'), units = new Node0('div'), fx = new Node0('div'), over = new Node0('div');
  el.appendChild(squares); el.appendChild(units); el.appendChild(fx); el.appendChild(over);
  const V = { el, fxLayer: fx, overlay: over, sq: 48, N, units: {}, squares: {}, lanes: null, lifted: [] };
  const board = Object.keys(pieces).map(id => Object.assign({ id, hp: 1 }, pieces[id]));
  V.state = { board, size: N };
  board.forEach(p => { V.units[p.id] = { sqName: p.sq, piece: p, el: new Node0('div') }; });
  V.xy = (sq) => { const c = sq.charCodeAt(0) - 97, r = N - parseInt(sq.slice(1), 10); return { x: c * 48, y: r * 48, r, c }; };
  V.anchor = (k) => { const sq = V.units[k] ? V.units[k].sqName : (/^[a-z]\d+$/.test(k || '') ? k : null); if (!sq) return null; const p = V.xy(sq); return { x: p.x + 24, y: p.y, sq, r: p.r, c: p.c, s: 48 }; };
  V.laneLayer = () => { if (!V.lanes) { V.lanes = new Node0('div'); V.lanes.className = 'b-lanes'; el.insertBefore(V.lanes, units); } return V.lanes; };
  V.unitPiece = (id) => V.units[id] ? V.units[id].piece : null;
  V.unitFig = () => null; V.unitHpw = () => null; V.unitSq = (id) => V.units[id] ? V.units[id].sqName : null;
  V.lift = (id, on) => V.lifted.push([id, on]); V.setState = () => {}; V.flash = () => {}; V.hitStop = () => 0; V.syncUnit = () => true; V.sqClientRect = () => null;
  return V;
}
const byCls = (root, c) => root.all().filter(n => n._c.has(c));
const LINE_RX = /tether|line|arrow/;                       // the old straight-line classes (.ff-tether, .ff-tether.arrow, .m3-arrow)
function noLines(V) {
  [V.el].forEach(root => root.all().forEach(n => {
    assert.ok(n.tagName !== 'SVG' && n.tagName !== 'LINE', 'no svg / line element (' + n.tagName + ')');
    assert.ok(!LINE_RX.test(n.className) || n._c.has('ff-lines'), 'no line class: ' + n.className);
  }));
}

// ------------------------------------------------------------------ 1. laneSquares (pure)
test('lane 1: laneSquares — rook / bishop / queen: every square strictly between, in travel order', () => {
  const L = X.laneSquares;
  assert.deepEqual(L('a1', 'a5', 'R'), ['a2', 'a3', 'a4']);
  assert.deepEqual(L('h8', 'c8', 'R'), ['g8', 'f8', 'e8', 'd8']);
  assert.deepEqual(L('c1', 'h6', 'B'), ['d2', 'e3', 'f4', 'g5']);
  assert.deepEqual(L('f8', 'b4', 'B'), ['e7', 'd6', 'c5']);
  assert.deepEqual(L('d1', 'd8', 'Q'), ['d2', 'd3', 'd4', 'd5', 'd6', 'd7']);
  assert.deepEqual(L('d4', 'g7', 'Q'), ['e5', 'f6']);
  assert.deepEqual(L('d4', 'a4', 'Q'), ['c4', 'b4']);
  assert.deepEqual(L('a10', 'a7', 'R'), ['a9', 'a8'], 'a 10×10 board reads two-digit ranks');
});
test('lane 2: laneSquares — pawn (diagonal strike = no lane, a two-square push crosses one), knight (its long leg, the L\'s turn last)', () => {
  const L = X.laneSquares;
  assert.deepEqual(L('e4', 'f5', 'P'), []);
  assert.deepEqual(L('e5', 'd4', 'P'), []);
  assert.deepEqual(L('e2', 'e4', 'P'), ['e3']);
  assert.deepEqual(L('b1', 'c3', 'N'), ['b2', 'b3']);
  assert.deepEqual(L('g1', 'e2', 'N'), ['f1', 'e1']);
  assert.deepEqual(L('d4', 'b5', 'N'), ['c4', 'b4']);
  assert.deepEqual(L('d4', 'e2', 'N'), ['d3', 'd2']);
  assert.deepEqual(L('d4', 'c6', 'N'), ['d5', 'd6']);
  // the knight reading matches the Classic AI preview (ui-hud.js attackPath: two along the longer leg, then the turn)
  const hud = read('js/ui-hud.js');
  assert.match(hud, /if \(Math\.abs\(dr\) === 2\) \{ out\.push\(\(fr \+ Math\.sign\(dr\)\) \* n \+ fc, \(fr \+ 2 \* Math\.sign\(dr\)\) \* n \+ fc\); \}/);
});
test('lane 3: laneSquares — adjacent = empty lane (every class), off-line shots walk like a King, junk → []', () => {
  const L = X.laneSquares;
  ['R', 'B', 'Q', 'P', 'K', 'N', null].forEach(c => { assert.deepEqual(L('e4', 'e5', c), [], c + ' adjacent'); assert.deepEqual(L('e4', 'f3', c), [], c + ' adjacent diagonal'); });
  assert.deepEqual(L('a1', 'c2', 'B'), ['b2'], 'not a knight: diagonal first, then straight');
  assert.deepEqual(L('a1', 'd2', 'R'), ['b2', 'c2']);
  assert.deepEqual(L('e4', 'e4', 'R'), []);
  assert.deepEqual(L(null, 'e4', 'R'), []); assert.deepEqual(L('e4', undefined, 'R'), []); assert.deepEqual(L('zz', '#', 'R'), []);
  // always strictly between: never the ends, never a repeat
  const s = L('a1', 'h8', 'Q');
  assert.equal(s.length, 6); assert.ok(!s.includes('a1') && !s.includes('h8')); assert.equal(new Set(s).size, s.length);
});

// ------------------------------------------------------------------ 2. the no-line rule + the dark-red target (fake DOM)
test('lane 4: a Classic board fight draws the lane (attacker outline, crossed squares, dark-red target) under the troops — no line element', async () => {
  await withDom(async () => {
    const V = fakeView({ r1: { sq: 'a1', side: 'p1', cls: 'R' }, k2: { sq: 'a6', side: 'p2', cls: 'N' } });
    F.attach(V, { mode: 'classic', reduced: false, bottom: 'p1' });
    const p = F.fight({ t: 'combat', side: 'p1', attId: 'r1', defId: 'k2', from: 'a1', to: 'a6', attCls: 'R', defCls: 'N', faces: [15, 6], totals: { att: 16, def: 6 }, mods: { att: 1, def: 0 }, kind: 'wound', dmgDef: 1 },
      { mode: 'classic', speedK: 1 });
    assert.ok(V.lanes, 'the lane layer was made');
    assert.equal(V.el.children.indexOf(V.lanes), 1, 'the lanes sit right above the squares, under the troops (before the unit layer)');
    const lane = byCls(V.lanes, 'ff-lane'), tgt = byCls(V.lanes, 'ff-tgt'), from = byCls(V.lanes, 'ff-from');
    assert.deepEqual(lane.map(n => n.attrs['data-sq']), ['a2', 'a3', 'a4', 'a5'], 'every square the rook crosses');
    assert.equal(tgt.length, 1); assert.equal(tgt[0].attrs['data-sq'], 'a6', 'the attacked square is the dark-red target');
    assert.equal(from.length, 1); assert.equal(from[0].attrs['data-sq'], 'a1');
    assert.ok(lane.every(n => n.attrs['data-team'] === 'tk'), 'the lane is in the attacker\'s army colour');
    assert.ok(lane.every(n => /^-?\d+deg$/.test(n.style['--dir'])), 'each lane square points toward the target');
    assert.equal(lane[0].style['--dir'], '-90deg', 'up the board');
    assert.equal(byCls(V.fxLayer, 'ff-lane').length + byCls(V.fxLayer, 'ff-tgt').length, 0, 'nothing of the lane over the troops');
    assert.equal(byCls(V.fxLayer, 'ff-die').length, 2, 'the two dice still roll over the squares');
    noLines(V);
    F.clear();
    await p;
    assert.equal(V.lanes.children.length, 0, 'the lane goes with the fight');
    F.detach();
  });
});
test('lane 5: real time — a knight\'s L lane, several fights at once never light a square twice, the targets stay dark red; a threat flashes a light lane', async () => {
  await withDom(async () => {
    const V = fakeView({ q1: { sq: 'a1', side: 'p1', cls: 'Q' }, e1: { sq: 'e5', side: 'p2', cls: 'P' }, b1: { sq: 'h1', side: 'p1', cls: 'B' }, e2: { sq: 'd5', side: 'p2', cls: 'P' },
      n1: { sq: 'g1', side: 'p2', cls: 'N' }, w1: { sq: 'e2', side: 'p1', cls: 'P' } });
    F.attach(V, { mode: 'rt', reduced: false, bottom: 'p1' });
    const base = { t: 'rtFight', faces: [12, 9], totals: { att: 12, def: 9 }, mods: { att: 0, def: 0 }, kind: 'wound', dmgDef: 1, lockMs: 2400 };
    const p1 = F.fight(Object.assign({}, base, { fightId: 'f1', side: 'p1', attId: 'q1', defId: 'e1', from: 'a1', to: 'e5', attCls: 'Q', defCls: 'P' }), { mode: 'rt' });
    const p2 = F.fight(Object.assign({}, base, { fightId: 'f2', side: 'p1', attId: 'b1', defId: 'e2', from: 'h1', to: 'd5', attCls: 'B', defCls: 'P' }), { mode: 'rt' });
    const p3 = F.fight(Object.assign({}, base, { fightId: 'f3', side: 'p2', attId: 'n1', defId: 'w1', from: 'g1', to: 'e2', attCls: 'N', defCls: 'P', ranged: false }), { mode: 'rt' });
    const lit = byCls(V.lanes, 'ff-lane').map(n => n.attrs['data-sq']);
    // a1→e5 crosses b2 c3 d4; h1→d5 crosses g2 f3 e4 — no overlap here; g1→e2 (knight) crosses f1 e1
    assert.deepEqual(lit.slice().sort(), ['b2', 'c3', 'd4', 'e1', 'e4', 'f1', 'f3', 'g2'].sort());
    assert.equal(new Set(lit).size, lit.length, 'no square lit twice');
    assert.deepEqual(byCls(V.lanes, 'ff-tgt').map(n => n.attrs['data-sq']).sort(), ['d5', 'e2', 'e5']);
    assert.equal(byCls(V.lanes, 'ff-lane').filter(n => n.attrs['data-team'] === 'mr').length, 2, 'the knight\'s lane is in its own army colour');
    // a fourth fight whose lane runs over squares already lit: those squares are not lit again; its own target still goes dark red
    const V4 = { fightId: 'f4', side: 'p1', attId: 'q1', defId: 'n1', from: 'a1', to: 'g1', attCls: 'Q', defCls: 'N' };
    const before = byCls(V.lanes, 'ff-lane').length;
    const p4 = F.fight(Object.assign({}, base, V4, { from: 'c3', to: 'c7' }), { mode: 'rt' });   // c3 is lit by f1 (its lane) — c4 c5 c6 are new
    const now = byCls(V.lanes, 'ff-lane').map(n => n.attrs['data-sq']);
    assert.equal(now.filter(s => s === 'c3').length, 1, 'c3 stays lit once');
    assert.equal(now.length, before + 3);
    assert.ok(byCls(V.lanes, 'ff-tgt').some(n => n.attrs['data-sq'] === 'c7'), 'its target is dark red');
    assert.ok(byCls(V.lanes, 'ff-lane').some(n => n._c.has('lite')), 'compact (> 3 live fights): the new lane is lighter');
    noLines(V);
    F.clear(); await Promise.all([p1, p2, p3, p4]);
    // the threat telegraph: the same lane, light and short, a «!» — still no line
    F.threat('w1', 'q1', true); F.threat('w1', null, false);
    const thr = V.lanes.all();
    assert.ok(thr.length >= 2, 'a lane flash for the threat');
    assert.ok(thr.every(n => n._c.has('threat')), 'every threat tile is the light kind');
    assert.ok(thr.some(n => n._c.has('ff-tgt') && n.attrs['data-sq'] === 'e2'), 'the threatened square goes (light) dark red');
    noLines(V);
    F.clear();
    assert.equal(V.lanes.children.length, 0, 'clear() drops the threat flash too');
    F.detach();
  });
});
test('lane 6: a ranged shot runs down the lane (no streak line); Recruit draws the lane with a gold target; reduced motion keeps the lane', async () => {
  await withDom(async () => {
    const V = fakeView({ b1: { sq: 'c1', side: 'p1', cls: 'B' }, t1: { sq: 'f4', side: 'p2', cls: 'R' }, h1: { sq: 'a3', side: 'p1', cls: 'Q' }, n2: { sq: 'c5', side: 'npc', cls: 'P' } });
    F.attach(V, { mode: 'classic', reduced: false, bottom: 'p1' });
    const p = F.fight({ t: 'combat', side: 'p1', attId: 'b1', defId: 't1', from: 'c1', to: 'f4', attCls: 'B', faces: [18, 3], totals: { att: 18, def: 3 }, kind: 'miss', ranged: true },
      { mode: 'classic', speedK: 0.1 });
    await p;                                                     // runs every beat, the lunge (the shot) included
    noLines(V);
    const r = F.recruit({ faces: [14, 6], totals: { att: 14, def: 6 }, ok: true, band: 'ok', attId: 'h1', defId: 'n2', from: 'a3', to: 'c5', side: 'p1' }, { speedK: 1 });
    assert.deepEqual(byCls(V.lanes, 'ff-lane').map(n => n.attrs['data-sq']), ['b4']);
    const tg = byCls(V.lanes, 'ff-tgt');
    assert.equal(tg.length, 1); assert.ok(tg[0]._c.has('recruit'), 'Recruit: the gold target, not the dark red of a blow');
    noLines(V);
    F.clear(); await r;
    F.attach(V, { mode: 'classic', reduced: true, bottom: 'p1' });
    const q = F.fight({ t: 'combat', side: 'p1', attId: 'b1', defId: 't1', from: 'c1', to: 'f4', attCls: 'B', faces: [9, 3], kind: 'wound', dmgDef: 1 }, { mode: 'classic', speedK: 1 });
    assert.equal(byCls(V.lanes, 'ff-lane').length, 2, 'reduced motion: the lane still shows (no draw-in animation)');
    assert.equal(byCls(V.lanes, 'ff-tgt').length, 1);
    F.clear(); await q;
    F.detach();
  });
});
test('lane 7: the source and the CSS — no line drawing left in ui-field.js; the target is dark red with a strong rim; the lanes live under .b-units', () => {
  const src = read('js/ui-field.js');
  assert.ok(!/ff-tether|function tether|function arrow|createElementNS|<line/.test(src), 'no tether / arrow / svg line in BC.field');
  assert.match(src, /out\.tgt = sqTile\(o\.to, 'ff-tgt' \+ x, o\.team\);/, 'the attacked square is always lit');
  const css = read('css/field.css');
  assert.ok(!/\.ff-tether/.test(css), 'the tether rules are gone');
  const tgt = css.match(/\n\.ff-tgt\{ z-index:3;[^}]*\}/);
  assert.ok(tgt, '.ff-tgt rule');
  assert.match(tgt[0], /background:rgba\(122,15,23,\.8\d?\)/, 'a dark-red (#7a0f17) fill');
  assert.match(tgt[0], /inset 0 0 0 3px #E8323F/, 'a strong red rim');
  assert.match(css, /\.ff-lane\{ z-index:1; background:repeating-linear-gradient\(135deg, rgba\(var\(--lc\)/, 'a hatched lane tint in the army colour (never the flat tint of an occupied square)');
  assert.match(css, /\.b-lanes\{ position:absolute; inset:0; pointer-events:none; z-index:1; \}/);
  const board = read('js/ui-board.js');
  assert.match(board, /V\.laneLayer = function \(\) \{\s*if \(!V\.lanes\) \{ V\.lanes = h\('div\.b-lanes', \{ 'aria-hidden': 'true' \}\); el\.insertBefore\(V\.lanes, unitLayer\); \}/);
});

// ------------------------------------------------------------------ 3. timing: dice 1.5× slower, rt beats × the live lock
test('lane 8: the timing scale — dice 1.5× slower (tumble, settle, flicker, duel), rt beats × lock / 2400, Classic inside the watchdog allowance', () => {
  const V5 = { rtTumble: 520, rtSettle: 80, classicTumble: 900, classicEnd: 2060, spin: 60, duelFaces: 600 };   // the V5 values
  const r = X.timeline('rt', false, false, 2400), c = X.timeline('classic');
  assert.equal(r.tumble, V5.rtTumble * 1.5, 'rt tumble at the doubled lock');
  assert.equal(r.totals - r.faces, V5.rtSettle * 1.5, 'rt settle → totals');
  assert.equal(c.tumble, V5.classicTumble * 1.5); assert.equal(c.end, V5.classicEnd * 1.5);
  assert.equal(X.SPIN_MS, V5.spin * 1.5, 'the face flicker'); assert.equal(X.DUEL_T.faces, V5.duelFaces * 1.5);
  // rt scales to whatever lock the engine sets (the rtFight carries lockMs): every beat × lock / 2400, the end = the lock
  [1200, 1800, 2400, 3000].forEach(L => {
    const t = X.timeline('rt', false, false, L);
    assert.equal(t.end, L); assert.equal(t.tumble, Math.round(780 * L / 2400)); assert.equal(t.stop, 60, 'the hit-stop is a duration: never scaled');
  });
  assert.equal(X.timeline('rt').lock, X.lockMs(), 'no lock given → D.RT_V5.FIGHT.ms');
  const src = read('js/ui-field.js');
  assert.match(src, /var t = timeline\(mode, rmo, compact, rt \? \(o\.lockMs \|\| ev\.lockMs \|\| 0\) : 0\);/, 'a fight reads its own lock');
  // the dice land, the totals show and the result plays well before the lock lets the pieces go
  assert.ok(r.result < r.fade && r.fade < r.end && r.end - r.result >= 800, 'the result has ≥ 0.8 s on the board');
  // Classic: the slowest show (a super pre-beat + King falls slow-motion, at Normal) stays far inside WD_MS.field
  const app = read('js/ui-app.js'), wd = +(/M\.WD_MS = \{[^}]*field: (\d+)/.exec(app) || [])[1];
  assert.ok(wd > 0);
  const slow = c.totals + (c.end - c.totals) * 2 + 250;
  assert.ok(slow < wd / 2, 'King falls in Classic ' + slow + ' ms vs the ' + wd + ' ms allowance');
  // reduced motion: rt ends on the lock, Classic shorter than its full show
  assert.equal(X.timeline('rt', true, false, 2400).end, 2400); assert.ok(X.timeline('classic', true).end < c.end);
});
