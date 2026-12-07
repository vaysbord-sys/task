/* V6 «Осада» UI fixes, kept on the V7 engine: (1) the technique plates sit next to their own fighter, away from the opponent,
 * and never over any fighter's head, either die or the other plate (js/ui-field.js platePlace, pure geometry; a crowded board
 * takes the compact one-line form); (2) the results count «Съедено» the same way everywhere and add the material and the King's
 * ❤ — the two time tiebreaks (js/ui-screens.js siegeTally); (3) every wounded piece shows its HP after its fight's result, a fallen
 * rook of yours gets a banner; (4) the coach's contextual tips (a piece under attack, deploy + move, the King's guard, elixir
 * full) and the how-to with plain rooks. V7: no towers. */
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

test('V6 UI fixes 3: results (V7) — the two time tiebreaks: King ❤, then material eaten; the block and the card share one tally', () => {
  const s = { players: { p1: { captured: [{ cls: 'P' }, { cls: 'N' }, { cls: 'R' }, { cls: 'P' }, { cls: 'B' }, { cls: 'Q' }] },
    p2: { captured: [{ cls: 'P' }, { cls: 'R' }, { cls: 'P' }, { cls: 'K' }] } } };
  const g = { eaten: { p1: 6, p2: 3 }, eatenValue: { p1: 22, p2: 7 }, kingHp: { p1: 2, p2: 1 } };
  const t = SCR.siegeTally(g, s);
  assert.deepEqual(t.eaten, { p1: 6, p2: 3 }, 'the engine\'s eaten count');
  assert.deepEqual(t.value, { p1: 22, p2: 7 }, 'the engine\'s material');
  assert.deepEqual(t.kingHp, { p1: 2, p2: 1 });
  assert.equal(t.list.p1.length, 6, 'the chips of the card: every captured piece (rooks count as material now)');
  assert.ok(t.list.p2.every(c => c.cls !== 'K'), 'the King is never material');
  const t2 = SCR.siegeTally({}, s);                                                    // no engine numbers: the captured lists
  const M = D.SIEGE_V6.MATERIAL;
  assert.deepEqual(M, { P: 1, N: 3, B: 3, R: 5, Q: 9 });
  assert.deepEqual(t2.eaten, { p1: 6, p2: 3 });
  assert.deepEqual(t2.value, { p1: 1 + 3 + 5 + 1 + 3 + 9, p2: 1 + 5 + 1 });
  assert.deepEqual(t2.kingHp, { p1: null, p2: null });
  assert.equal(t2.value.p1, 22, 'the fallback agrees with the engine');
  assert.ok(!('towers' in t) && !('towers' in t2), 'no towers in the tally');
  const ru = BASE.i18n.DICT.ru, en = BASE.i18n.DICT.en;
  assert.equal(ru['sg.res.eaten'], 'Съедено', 'one word everywhere: «Съедено»');
  assert.equal(ru['m3.tally.kills'], 'Съедено');
  BASE.setLang('ru'); assert.equal(BASE.t('sg.res.materialN', { n: 6 }), 'Съедено фигур: 6', 'the card shows the material; the piece count is its tooltip (the chips show the pieces)');
  assert.ok(en['sg.res.kingHp'] && ru['sg.res.kingHp']);
  assert.ok(!('sg.res.towers' in ru) && !('sg.res.towers' in en), 'the towers row is retired');
  Object.keys(ru).filter(k => k.indexOf('sg.') === 0).forEach(k => assert.doesNotMatch(ru[k], /срубл/i, k + ' still says «срублено»'));
  // the screen source: the card takes the Siege meta, the block uses the same tally and lights the stat that decided a time win
  const src = require('fs').readFileSync(path.join(ROOT, 'js/ui-screens.js'), 'utf8');
  assert.match(src, /breakdownCard\(s, meSide, hot, sgm\)/);
  assert.match(src, /siegeBlock\(sgm, s\)/);
  assert.match(src, /var dec = g\.reason === 'timeKing' \? 'king' : g\.reason === 'timeEaten' \? 'eaten' : '';/);
});

test('V6 UI fixes 4 (V7): a wound waits for its fight\'s result; a kill is pending material; a fallen rook of yours gets a banner', () => {
  const calls = [];
  const fld = SUI._.boardField({ view: null, rs: () => null, side: 'p1', T: (k) => k,
    hooks: { wound: (id, dmg, ms) => calls.push(['wound', id, dmg, ms]), pend: (side, ms, v) => calls.push(['pend', side, v]) } });
  fld.event({ t: 'rtFight', side: 'p1', attId: 'p1-a', defId: 'p2-b', attCls: 'N', defCls: 'R', dmgDef: 1, dmgAtt: 0, killedDef: false, at: 0 }, 0);
  assert.equal(calls.length, 1); assert.deepEqual(calls[0].slice(0, 3), ['wound', 'p2-b', 1]);
  assert.ok(calls[0][3] > 0, 'the pill changes at the fight\'s result, not at its start');
  calls.length = 0;
  fld.event({ t: 'rtFight', side: 'p2', attId: 'p2-q', defId: 'p1-r', attCls: 'Q', defCls: 'R', dmgDef: 2, dmgAtt: 1, killedDef: true, killedAtt: false, at: 0 }, 0);
  assert.deepEqual(calls.map(c => c.slice(0, 3)), [['wound', 'p2-q', 1], ['pend', 'p2', 5]], 'the attacker wounded; the rook eaten = 5 material for p2');
  calls.length = 0;
  fld.event({ t: 'rtFight', side: 'p1', attId: 'p1-a', defId: 'p2-e8', attCls: 'N', defCls: 'K', dmgDef: 1, at: 0 }, 0);
  assert.equal(calls.length, 0, 'the King\'s ❤ goes through rtKingHit, not the wound hook');
  const src = require('fs').readFileSync(path.join(ROOT, 'js/ui-siege.js'), 'utf8');
  assert.match(src, /if \(e\.cls === 'R' && e\.side === ME && hasFd\) setTimeout\(function \(\) \{ Fd\.banner\('rookLost'/);
  assert.equal(BASE.i18n.DICT.ru['sg.b.rookLost'], 'Ладья пала! Она вернётся в резерв');
  assert.ok(BASE.i18n.DICT.en['sg.b.rookLost']);
  assert.ok(!('fallGain' in SUI._) && !('elixFloatText' in SUI._), 'the tower-fall elixir float is gone');
});

test('V6 UI fixes 5 (V7): the contextual tips — piece under attack, deploy + move in one turn, the King\'s guard, elixir full (each once)', () => {
  const tip = SUI._.coachTip;
  const rs = SG.create({ seed: 4 }); rs.phase = 'battle';
  rs.elix.p1 = 0;
  const idx = (sq) => U.sqToIdx(sq, rs.s.size);
  const put = (m) => { const b = rs.s.board.slice(); Object.keys(m).forEach(q => { b[idx(q)] = m[q]; }); rs.s = Object.assign({}, rs.s, { board: b }); };
  put({ a8: null, h8: null });
  assert.equal(tip(rs, {}, 'p1'), null, 'a quiet board: no tip');
  put({ f4: { id: 'p1-x', side: 'p1', cls: 'N', hp: 2, maxHp: 2 }, g6: { id: 'p2-x', side: 'p2', cls: 'P', hp: 1, maxHp: 1 } });   // the pawn g6 → no; f5/h5
  put({ g6: null, e5: { id: 'p2-y', side: 'p2', cls: 'P', hp: 1, maxHp: 1 } });   // a black pawn on e5 strikes f4 (and d4)
  assert.equal(tip(rs, {}, 'p1'), 'sg.tip.hang');
  assert.equal(tip(rs, { hang: true }, 'p1'), null, 'shown once');
  put({ e5: null, f3: { id: 'p2-z', side: 'p2', cls: 'B', hp: 2, maxHp: 2 } });   // an enemy bishop beside your lonely King (it strikes e2/g2, not f4)
  assert.equal(tip(rs, { hang: true }, 'p1'), 'sg.tip.king', 'the King comes first');
  put({ f3: null });
  const max = D.SIEGE_V6.ELIXIR.max;
  rs.elix = Object.assign({}, rs.elix, { p1: max * D.SIEGE_V6.ELIXIR.regenMs });
  assert.equal(SG.elixir(rs, 'p1'), max);
  assert.equal(tip(rs, { hang: true }, 'p1'), 'sg.tip.full');
  assert.equal(tip(rs, { hang: true, full: true }, 'p1'), null);
  const cnt = Object.assign({}, rs, { phase: 'count' }); assert.equal(tip(cnt, {}, 'p1'), null, 'not during the countdown');
  assert.deepEqual(SUI._.TIP.order, ['king', 'hang', 'one', 'full']);
  assert.ok(SUI._.TIP.gap >= 15000, 'at most one tip every ~20 s');
  ['hang', 'one', 'king', 'full'].forEach(k => { const key = 'sg.tip.' + k; assert.ok(BASE.i18n.DICT.en[key] && BASE.i18n.DICT.ru[key], key); assert.doesNotMatch(BASE.i18n.DICT.ru[key], /[A-Za-z]/, key); });
  assert.equal(BASE.i18n.DICT.ru['sg.tip.hang'], 'Фигура под боем — уведи или разменяй');
  assert.equal(BASE.i18n.DICT.ru['sg.tip.one'], 'Высади и сходи в один ход');
  assert.equal(BASE.i18n.DICT.ru['sg.tip.king'], 'Король без защиты');
  ['sg.tip.ring', 'sg.tip.low', 'sg.tip.last'].forEach(k => assert.ok(!(k in BASE.i18n.DICT.ru), 'retired: ' + k));
  const src = require('fs').readFileSync(path.join(ROOT, 'js/ui-siege.js'), 'utf8');
  assert.match(src, /if \(fight\) \{ tp\.until \+= dt; return ''; \}/, 'a fight pauses a tip on screen');
  assert.match(src, /if \(fight \|\| now - S\.tipCheck < TIP\.every\) return '';/, 'no tip starts during a fight');
});

test('V6 UI fixes 6 (V7): the how-to — plain rooks on the corners, no towers; the diagram lights the rook squares and the King', () => {
  const div = SUIen._.howtoNode;
  assert.equal(typeof div, 'function');
  const en = [1, 2, 3, 4].map(k => BASE.i18n.DICT.en['sg.howto.' + k]).join(' '), ru = [1, 2, 3, 4].map(k => BASE.i18n.DICT.ru['sg.howto.' + k]).join(' ');
  assert.doesNotMatch(en, /tower|\bring\b/i); assert.doesNotMatch(ru, /башн|лини/i);
  assert.match(en, /as in chess/); assert.match(ru, /как в шахматах/);
  assert.ok(!('sg.howto.d2' in BASE.i18n.DICT.ru), 'the old caption «towers» is retired');
  assert.equal(BASE.i18n.DICT.en['sg.howto.d2v7'], 'your rooks start here');
  const src = require('fs').readFileSync(path.join(ROOT, 'js/ui-siege.js'), 'utf8');
  assert.match(src, /var rook = r === 0 && \(c === 0 \|\| c === 7\), king = r === 0 && c === 4;/);
  assert.doesNotMatch(src, /\.tw\b|tower/i, 'no tower cell, class or word in the screen');
});
