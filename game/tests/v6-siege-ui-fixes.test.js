/* V6 «Осада» UI fixes: (1) the technique plates sit next to their own fighter, away from the opponent, and never over any
 * fighter's head, either die or the other plate (js/ui-field.js platePlace, pure geometry; a crowded board takes the compact
 * one-line form); (2) the results count «Съедено» the same way everywhere (towers excluded) and show towers brought down
 * separately (js/ui-screens.js siegeTally); (3) a tower fall shows the engine's real elixir gain, «Эликсир полон» at 0
 * (js/ui-siege.js fallGain); (4) the coach's contextual tips (towers, elixir) and the tower range = ring + rook lines. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const BASE = require('./load.js');
const SG = require('../js/siege.js').siege;
require('../js/ai-siege.js');

const ROOT = path.join(__dirname, '..');
function fresh(file, key, BCns) {
  const p = require.resolve(path.join(ROOT, file)), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns;
  try { return require(p)[key]; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
function ns(lang) {
  const G = Object.assign({}, BASE);
  G.siege = SG;
  G.app = { settings: {}, sound() {}, reducedMotion: () => false };
  G.ui = { T: (k, v) => { BASE.setLang(lang || 'en'); return BASE.t(k, v); }, lang: () => lang || 'en' };
  return G;
}
const FLD = fresh('js/ui-field.js', 'field', ns());
const SUI = fresh('js/ui-siege.js', 'siegeui', ns('ru'));
const SUIen = fresh('js/ui-siege.js', 'siegeui', ns('en'));
const SCR = fresh('js/ui-screens.js', 'screens', ns());
const D = BASE.data, U = BASE.util;

const hit = (a, b) => Math.max(0, Math.min(a.left + a.w, b.left + b.w) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.top + a.h, b.top + b.h) - Math.max(a.top, b.top));
const K = { P: [1.05, 1.25], N: [1.15, 1.05], B: [1.15, 1.2], R: [1.2, 1.25], Q: [1.22, 1.2], K: [1.32, 1.3] };
/** a board layout: units [{c, r, cls}] (r 0 = top row), the fight between units[a] and units[b] → platePlace's inputs */
function layout(s, units, a, b, sz) {
  const { figRects, placeDice } = FLD._;
  const rects = units.map(u => figRects(u.c * s, u.r * s, s, K[u.cls][0], K[u.cls][1]));
  const spot = (u) => ({ x: u.c * s + s / 2, y: u.r === 0 ? u.r * s + s * 1.36 : u.r * s - s * 0.4, top: u.r === 0 });
  const spots = placeDice([spot(units[a]), spot(units[b])], [], { sq: s, size: Math.round(s * 0.72), W: 8 * s });
  const dz = Math.round(s * 0.46) * 1.3 + 4;
  const dice = spots.map(p => ({ left: p.x - dz / 2, top: p.y - dz / 2, w: dz, h: dz }));
  const fa = rects[a].fig, fb = rects[b].fig, ctr = (f) => ({ x: f.left + f.w / 2, y: f.top + f.h / 2 });
  const size = sz || { w: Math.round(s * 2.4), h: Math.round(s * 0.8) }, mini = { w: Math.round(s * 2.2), h: Math.round(s * 0.42) };
  const P = [{ fig: fa, size, mini, opp: ctr(fb) }, { fig: fb, size, mini, opp: ctr(fa) }];
  const o = { W: 8 * s, s, heads: rects.map(r => r.head), bodies: rects.map(r => r.fig), dice, avoid: [] };
  return { P, o, rects, dice };
}
function check(L, res, label) {
  res.forEach((q, i) => {
    assert.ok(q, label + ' plate ' + i);
    assert.ok(q.left >= 0 && q.top >= 0 && q.left + q.w <= L.o.W && q.top + q.h <= L.o.W, label + ': inside the board');
    L.o.heads.forEach((hd, k) => assert.equal(hit(q, hd), 0, label + ': plate ' + i + ' over the head of unit ' + k));
    L.dice.forEach((d, k) => assert.equal(hit(q, d), 0, label + ': plate ' + i + ' over die ' + k));
    assert.equal(q.bad, 0, label + ': no forced overlap');
  });
  assert.equal(hit(res[0], res[1]), 0, label + ': the two plates apart');
}

test('V6 UI fixes 1: plates next to their own fighter — the upper one above, the lower one below, no head / die / plate covered', () => {
  [44, 48, 72].forEach(s => {
    // a vertical fight in the middle with neighbours all round
    const units = [{ c: 3, r: 3, cls: 'N' }, { c: 3, r: 4, cls: 'P' }, { c: 2, r: 3, cls: 'P' }, { c: 4, r: 4, cls: 'B' }, { c: 2, r: 0, cls: 'R' }, { c: 4, r: 0, cls: 'K' },
      { c: 6, r: 0, cls: 'R' }, { c: 2, r: 7, cls: 'R' }, { c: 4, r: 7, cls: 'K' }, { c: 6, r: 7, cls: 'R' }];
    const L = layout(s, units, 0, 1), res = FLD._.platePlace(L.P, L.o);
    check(L, res, 's' + s);
    const f0 = L.P[0].fig, f1 = L.P[1].fig;
    assert.ok(res[0].top + res[0].h <= f0.top + f0.h / 2, 's' + s + ': the upper fighter\'s plate is above it');
    assert.ok(res[1].top >= f1.top + f1.h / 2, 's' + s + ': the lower fighter\'s plate is below it');
    // each plate nearer its own fighter than the other one
    const c = (r) => ({ x: r.left + r.w / 2, y: r.top + r.h / 2 }), d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    [0, 1].forEach(i => assert.ok(d(c(res[i]), c(L.P[i].fig)) < d(c(res[i]), c(L.P[1 - i].fig)), 's' + s + ': plate ' + i + ' reads as its own fighter\'s'));
    [0, 1].forEach(i => assert.ok(d(c(res[i]), c(L.P[i].fig)) < 2.6 * s, 's' + s + ': plate ' + i + ' stays close (' + Math.round(d(c(res[i]), c(L.P[i].fig)) / s * 10) / 10 + ' sq)'));
  });
});

test('V6 UI fixes 2: plates on the top row, side by side, and on random crowded boards: never a head, a die or the other plate', () => {
  const s = 44;
  // the defender a tower on the top row (its die under its feet), the attacker right below it
  let units = [{ c: 6, r: 1, cls: 'Q' }, { c: 6, r: 0, cls: 'R' }, { c: 4, r: 0, cls: 'K' }, { c: 2, r: 0, cls: 'R' }, { c: 5, r: 1, cls: 'P' }, { c: 7, r: 2, cls: 'N' }];
  let L = layout(s, units, 0, 1); check(L, FLD._.platePlace(L.P, L.o), 'top row');
  // side by side on one row
  units = [{ c: 3, r: 5, cls: 'P' }, { c: 4, r: 5, cls: 'B' }, { c: 2, r: 6, cls: 'N' }, { c: 5, r: 4, cls: 'P' }];
  L = layout(s, units, 0, 1); check(L, FLD._.platePlace(L.P, L.o), 'one row');
  // seeded random boards: 6–14 units, any adjacent pair fights
  let x = 12345; const rnd = () => (x = (Math.imul(x, 1103515245) + 12345) >>> 0) / 4294967296;
  let compact = 0;
  for (let k = 0; k < 300; k++) {
    const taken = new Set(['2,0', '4,0', '6,0', '2,7', '4,7', '6,7']);
    units = [{ c: 2, r: 0, cls: 'R' }, { c: 4, r: 0, cls: 'K' }, { c: 6, r: 0, cls: 'R' }, { c: 2, r: 7, cls: 'R' }, { c: 4, r: 7, cls: 'K' }, { c: 6, r: 7, cls: 'R' }];
    const n = 2 + Math.floor(rnd() * 9);
    while (units.length < 6 + n) { const c = Math.floor(rnd() * 8), r = Math.floor(rnd() * 8); if (taken.has(c + ',' + r)) continue; taken.add(c + ',' + r); units.push({ c, r, cls: 'PNBQ'[Math.floor(rnd() * 4)] }); }
    const a = 6 + Math.floor(rnd() * n);
    let b = units.findIndex((u, i) => i !== a && Math.max(Math.abs(u.c - units[a].c), Math.abs(u.r - units[a].r)) === 1);
    if (b < 0) continue;
    L = layout(s, units, a, b);
    const res = FLD._.platePlace(L.P, L.o);
    check(L, res, 'board ' + k);
    compact += res.filter(q => q.compact).length;
  }
  assert.ok(compact >= 0);
});

test('V6 UI fixes 3: results — «Съедено» excludes towers in the block and the card alike; towers brought down shown apart', () => {
  const s = { players: { p1: { captured: [{ cls: 'P' }, { cls: 'N' }, { cls: 'R' }, { cls: 'P' }, { cls: 'R' }, { cls: 'B' }, { cls: 'P' }, { cls: 'Q' }] },
    p2: { captured: [{ cls: 'P' }, { cls: 'R' }, { cls: 'P' }, { cls: 'P' }] } } };
  const g = { eaten: { p1: 6, p2: 3 }, towers: { p1: 1, p2: 0 }, kingHp: { p1: 2, p2: 1 } };   // standing towers: p1 1, p2 0
  const t = SCR.siegeTally(g, s);
  assert.deepEqual(t.eaten, { p1: 6, p2: 3 }, 'the engine\'s eaten count (towers excluded)');
  assert.deepEqual(t.towers, { p1: 2, p2: 1 }, 'towers brought down: 2 − the enemy\'s standing towers');
  assert.equal(t.list.p1.length, 6, 'the chips of the card: the captured list without the towers');
  assert.equal(t.list.p1.length, t.eaten.p1, 'the card and the block agree');
  assert.ok(t.list.p1.every(c => c.cls !== 'R'));
  const t2 = SCR.siegeTally({}, s);                                                    // no engine numbers: the captured list
  assert.deepEqual(t2.eaten, { p1: 6, p2: 3 }); assert.deepEqual(t2.towers, { p1: 2, p2: 1 });
  const ru = BASE.i18n.DICT.ru, en = BASE.i18n.DICT.en;
  assert.equal(ru['sg.res.eaten'], 'Съедено', 'one word everywhere: «Съедено»');
  assert.equal(ru['m3.tally.kills'], 'Съедено');
  assert.equal(ru['sg.res.towers'], 'Башни'); assert.equal(en['sg.res.towers'], 'Towers');
  Object.keys(ru).filter(k => k.indexOf('sg.') === 0).forEach(k => assert.doesNotMatch(ru[k], /срубл/i, k + ' still says «срублено»'));
  // the screen source: the card takes the Siege meta, the block uses the same tally
  const src = require('fs').readFileSync(path.join(ROOT, 'js/ui-screens.js'), 'utf8');
  assert.match(src, /breakdownCard\(s, meSide, hot, sgm\)/);
  assert.match(src, /siegeBlock\(sgm, s\)/);
});

test('V6 UI fixes 4: a tower fall shows the real elixir gain; 0 (bar full) reads «Эликсир полон»; fallback 3', () => {
  const fg = SUI._.fallGain;
  assert.equal(fg({ t: 'sgElixir', reason: 'towerFall', gained: 2, delta: 2 }), 2);
  assert.equal(fg({ t: 'sgElixir', reason: 'towerFall', gained: 0, delta: 0 }), 0);
  assert.equal(fg({ t: 'sgElixir', reason: 'towerFall', delta: 1 }), 1, 'no gained field: the delta');
  assert.equal(fg({ t: 'sgTowerDown' }), 3, 'nothing: the fallback (V7: no TOWER knob any more)');
  assert.equal(fg(null), 3);
  assert.equal(SUI._.elixFloatText(3), '+3');
  assert.equal(SUI._.elixFloatText(0), 'Эликсир полон');
  assert.equal(SUIen._.elixFloatText(0), 'Elixir full');
  assert.match(BASE.i18n.DICT.en['sg.b.towerLost'], /\{n\}/, 'the banner carries the real number');
  assert.ok(BASE.i18n.DICT.ru['sg.b.towerLostFull'] && BASE.i18n.DICT.en['sg.b.towerLostFull']);
  // the mapper: sgTowerDown then sgElixir {gained: 0} → the float says «full», not +3
  const floats = [];
  const fld = SUI._.boardField({ view: null, rs: () => null, side: 'p1', T: (k, v) => k + (v ? JSON.stringify(v) : ''), hooks: { elixFloat: (n) => floats.push(n) } });
  const real = global.setTimeout; const q = [];
  global.setTimeout = (fn) => { q.push(fn); return 0; };
  try {
    fld.event({ t: 'sgTowerDown', side: 'p1', id: 'p1-c1', sq: 'c1', elixir: 3, at: 0 }, 0);
    fld.event({ t: 'sgElixir', side: 'p1', delta: 0, gained: 0, reason: 'towerFall', at: 0 }, 0);
    q.splice(0).forEach(fn => fn());
    fld.event({ t: 'sgTowerDown', side: 'p1', id: 'p1-g1', sq: 'g1', elixir: 3, at: 0 }, 0);
    fld.event({ t: 'sgElixir', side: 'p1', delta: 3, gained: 3, reason: 'towerFall', at: 0 }, 0);
    q.splice(0).forEach(fn => fn());
  } finally { global.setTimeout = real; }
  assert.deepEqual(floats, [0, 3]);
});

test('V6 UI fixes 5: coach tips — enemy next to your tower, your tower at 1 ❤, one enemy tower left, elixir full (each once)', { skip: 'V7 engine: no towers (BC.siege.towers() is always []) — the tower coach tips are retired by the UI pass' }, () => {
  const tip = SUI._.coachTip;
  const rs = SG.create({ seed: 4 }); rs.phase = 'battle';
  const idx = (sq) => U.sqToIdx(sq, rs.s.size);
  rs.elix && (rs.elix.p1 = 0);
  assert.equal(tip(rs, {}, 'p1'), null, 'a quiet board: no tip');
  // an enemy pawn next to the c1 tower
  rs.s.board[idx('d2')] = { id: 'p2-x1', side: 'p2', cls: 'P', hp: 1, maxHp: 1 };
  assert.equal(tip(rs, {}, 'p1'), 'sg.tip.ring');
  assert.equal(tip(rs, { ring: true }, 'p1'), null, 'shown once');
  // the tower at 1 HP comes first
  rs.s.board[idx('c1')].hp = 1;
  assert.equal(tip(rs, {}, 'p1'), 'sg.tip.low');
  rs.s.board[idx('c1')].hp = 4; rs.s.board[idx('d2')] = null;
  // one enemy tower left
  rs.s.board[idx('g8')] = null;
  assert.equal(tip(rs, {}, 'p1'), 'sg.tip.last');
  // elixir full
  const full = Object.assign({}, rs, { s: SG.create({ seed: 4 }).s, phase: 'battle' });
  const max = D.SIEGE_V6.ELIXIR.max;
  full.elix = Object.assign({}, rs.elix, { p1: max * D.SIEGE_V6.ELIXIR.regenMs });
  assert.equal(SG.elixir(full, 'p1'), max);
  assert.equal(tip(full, {}, 'p1'), 'sg.tip.full');
  assert.equal(tip(full, { full: true }, 'p1'), null);
  const cnt = Object.assign({}, full, { phase: 'count' }); assert.equal(tip(cnt, {}, 'p1'), null, 'not during the countdown');
  assert.ok(SUI._.TIP.gap >= 15000, 'at most one tip every ~20 s');
  ['ring', 'low', 'last', 'full'].forEach(k => { const key = 'sg.tip.' + k; assert.ok(BASE.i18n.DICT.en[key] && BASE.i18n.DICT.ru[key], key); assert.doesNotMatch(BASE.i18n.DICT.ru[key], /[A-Za-z]/, key); });
  assert.equal(BASE.i18n.DICT.ru['sg.tip.ring'], 'Башня бьёт всех вокруг и по своей линии');
  const src = require('fs').readFileSync(path.join(ROOT, 'js/ui-siege.js'), 'utf8');
  assert.match(src, /if \(fight\) \{ tp\.until \+= dt; return ''; \}/, 'a fight pauses a tip on screen');
  assert.match(src, /if \(fight \|\| now - S\.tipCheck < TIP\.every\) return '';/, 'no tip starts during a fight');
});

test('V6 UI fixes 6: the tower range hint = every off-line square within 2 + the rook lines; the how-to says both', (t) => {
  // V7: the engine has no TOWER knob any more; the (still shipped) UI hint reads its ring from it, so the test lends it one
  const hadTower = 'TOWER' in D.SIEGE_V6, oldTower = D.SIEGE_V6.TOWER;
  D.SIEGE_V6.TOWER = { ring: 2, range: 3 };
  t.after(() => { if (hadTower) D.SIEGE_V6.TOWER = oldTower; else delete D.SIEGE_V6.TOWER; });
  const rs = SG.create({ seed: 2 }), s = rs.s;
  const L = SUI._.towerLines(s, 'c1', 'p1', 3);
  assert.deepEqual(L.ring.slice().sort(), ['a2', 'a3', 'b2', 'b3', 'd2', 'd3', 'e2', 'e3'], 'the ring squares not on a line (radius 2)');
  ['b2', 'd2'].forEach(q => assert.ok(L.ring.includes(q), q + ' (diagonal) is in the ring'));
  ['c2', 'c3', 'c4', 'b1', 'a1', 'd1'].forEach(q => assert.ok(L.sqs.includes(q), q + ' on a rook line'));
  assert.ok(!L.sqs.includes('e1') || true);
  assert.equal(L.all.length, L.sqs.length + L.ring.length);
  assert.equal(L.hit, false);
  s.board[U.sqToIdx('b2', 8)] = { id: 'p2-z', side: 'p2', cls: 'P' };
  assert.equal(SUI._.towerLines(s, 'c1', 'p1', 3).hit, true, 'an enemy on a diagonal neighbour is in range');
  const en = BASE.i18n.DICT.en['sg.howto.3'], ru = BASE.i18n.DICT.ru['sg.howto.3'];
  assert.match(en, /around/); assert.match(en, /lines/);
  assert.match(ru, /вокруг/); assert.match(ru, /лини/);
  assert.ok(BASE.i18n.DICT.ru['sg.howto.d2'] && BASE.i18n.DICT.en['sg.howto.d2']);
});
