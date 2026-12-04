/* V3 "Brawl" — owner round 2 (2026-12-04): the battle window's STRIKE / DECEPTION sections (Theft, Strike + Theft, Recruit),
 * the auto-loot on every wounding blow, the King "like everyone" (V3 2 HP, V2 3 HP, no Royal Armour), the reserve prices,
 * the promoted piece's new figure, the green / red outlines and the i18n rows (docs/V3-mechanics.md §3, §4, §13). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { BC, E, CM, mk, at, phase, facesFor, K1, K2 } = require('./m3-helpers.js');
const UA = require('../js/ui-app.js');
const rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
const n400 = function (p) { return Math.round(p * 400); };
function duel(ph) { const s = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] }); return ph ? phase(s, ph) : s; }

test('m3 r2: Strike + Theft — a blow at −3 (K.O. 247, landed 309 in an even Brawl fight); locked in the chess minute; never with a super', function () {
  const c = duel();
  assert.strictEqual(E.m3.canStrikeRob(c, 'd4', 'e6').why, 'locked');
  const s = duel('brawl');
  assert.strictEqual(E.m3.canStrikeRob(s, 'd4', 'e6').ok, true);
  const o = E.odds(s, 'd4', 'e6', { rob: true });
  assert.strictEqual(o.mod, -CM.STRIKE_ROB.pen);
  assert.ok(o.atk.lines.some(function (l) { return l.kind === 'theft' && l.value === -3; }));
  assert.strictEqual(n400(o.kinds.ko), 247); assert.strictEqual(n400(o.kinds.ko + o.kinds.wound), 309);
  assert.ok(E.legalActions(s).some(function (a) { return a.type === 'attack' && a.from === 'd4' && a.to === 'e6' && a.rob; }));
  assert.throws(function () { E.apply(s, { type: 'attack', from: 'd4', to: 'e6', rob: true, super: true, faces: [20, 1] }); });
  // a knight cannot strike a neighbour it does not attack: Theft yes, Strike + Theft no
  const n = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'P' }] }), 'brawl');
  assert.strictEqual(E.m3.canRob(n, 'd4', 'e5').ok, true);
  assert.strictEqual(E.m3.canStrikeRob(n, 'd4', 'e5').why, 'range');
});

test('m3 r2: Strike + Theft that lands pays the full Theft purse and marks the victim Robbed; a miss pays nothing', function () {
  const s = duel('brawl');
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', rob: true, faces: [20, 1] });
  const cv = r.events.find(function (e) { return e.t === 'combat'; });
  assert.ok(cv.m3.rob); assert.ok(cv.killedDef);
  assert.deepStrictEqual(cv.loot, { side: 'p1', gold: 2 + 3, nominal: 5, theft: true });
  assert.strictEqual(r.state.players.p1.m3.gold, 5);
  assert.ok(r.events.some(function (e) { return e.t === 'm3loot' && e.theft && e.gold === 5 && e.by === at(s, 'd4').id; }));
  // a wound (not a K.O.): the victim lives on, Robbed — no second Theft on it
  const w = duel('brawl');
  const ow = E.odds(w, 'd4', 'e6', { rob: true });
  const rw = E.apply(w, { type: 'attack', from: 'd4', to: 'e6', rob: true, faces: facesFor(-7, ow.mod) });
  assert.strictEqual(at(rw.state, 'e6').hp, 1); assert.strictEqual(at(rw.state, 'e6').m3.robbed, true);
  assert.strictEqual(rw.state.players.p1.m3.gold, 5);
  // a miss: no gold
  const m = duel('brawl');
  const rm = E.apply(m, { type: 'attack', from: 'd4', to: 'e6', rob: true, faces: facesFor(-11, E.odds(m, 'd4', 'e6', { rob: true }).mod) });
  assert.strictEqual(rm.state.players.p1.m3.gold, 0); assert.ok(!rm.events.some(function (e) { return e.t === 'm3loot'; }));
});

test('m3 r2: auto-loot — every blow that wounds loots 1 + ⌊value/2⌋ + rank (King 3); a backfire lets the defender loot the attacker', function () {
  const vals = {};
  ['P', 'N', 'B', 'R', 'Q'].forEach(function (c) {
    const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [K2, { sq: 'd6', cls: c }] }), 'brawl');
    vals[c] = E.m3.lootGold(s, 'd6');
  });
  assert.deepStrictEqual(vals, { P: 1, N: 2, B: 2, R: 3, Q: 5 });
  const k = phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }], p2: [{ sq: 'd6', cls: 'K' }] }), 'brawl');
  assert.strictEqual(E.m3.lootGold(k, 'd6'), CM.LOOT.king);
  assert.ok(E.m3.lootGold(k, 'd6') < E.m3.robGold(k, 'd6'), 'the loot is smaller than a Theft');
  // a plain wound on a rank-2 knight: 1 + 1 + 2
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N', wins: 2 }] }), 'brawl');
  const o = E.odds(s, 'd4', 'e6');
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', faces: facesFor(-7, o.mod) });
  assert.strictEqual(r.events.find(function (e) { return e.t === 'combat'; }).band, 'graze');
  assert.strictEqual(r.state.players.p1.m3.gold, 4);
  assert.ok(r.events.some(function (e) { return e.t === 'm3loot' && !e.theft && e.gold === 4 && e.side === 'p1'; }));
  // a blow that lands nothing loots nothing; a backfire that hurts the attacker pays the defender
  const b = duel('brawl');
  const rb = E.apply(b, { type: 'attack', from: 'd4', to: 'e6', faces: [1, 20] });
  const cb = rb.events.find(function (e) { return e.t === 'combat'; });
  assert.strictEqual(cb.band, 'backfire'); assert.ok(cb.dmgAtt > 0);
  assert.strictEqual(rb.state.players.p2.m3.gold, 2); assert.strictEqual(rb.state.players.p1.m3.gold, 0);
  assert.strictEqual(cb.loot.side, 'p2');
});

test('m3 r2: Recruit — a bit easier than before (P 34 %, wounded P 47.5 %), harder vs heavier and ranked pieces, backfire ≤ −12, 2 per match', function () {
  const p = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'P' }] }), 'recruit');
  assert.strictEqual(E.m3.recruitOdds(p, 'd4', 'e5').p, 0.34);
  const w = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'P', hp: 1 }] }), 'recruit');
  assert.strictEqual(E.m3.recruitOdds(w, 'd4', 'e5').p, 0.475);
  const r = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'P', wins: 2 }] }), 'recruit');
  assert.ok(E.m3.recruitOdds(r, 'd4', 'e5').p < 0.34, 'a ranked pawn is harder');
  assert.strictEqual(E.m3.recruitOdds(p, 'd4', 'e5').bfLine, CM.RECRUIT.bf);
  assert.strictEqual(CM.RECRUIT.max, 2);
  // a recruit backfire at −12 exactly: the recruiter takes 1
  const b = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e5', cls: 'P' }] }), 'recruit');
  const rb = E.apply(b, { type: 'recruit', from: 'd4', to: 'e5', faces: [1, 13] });
  const ev = rb.events.find(function (e) { return e.t === 'm3recruit'; });
  assert.strictEqual(ev.margin, -12); assert.strictEqual(ev.band, 'backfire'); assert.strictEqual(at(rb.state, 'd4').hp, 1);
});

test('m3 r2: the battle window rows — superRows (STRIKE, reach-gated) + deceitRows (DECEPTION: rob · strikeRob · recruit) with odds', function () {
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'P' }], p2: [K2, { sq: 'e5', cls: 'P' }, { sq: 'd5', cls: 'P' }] }), 'brawl');
  s.players.p1.m3.elixir = 5;
  const sup = E.m3.superRows(s, 'd4', 'e5');
  assert.ok(sup.length >= 1 && sup.every(function (r) { return r.section === 'strike'; }));
  const dr = E.m3.deceitRows(s, 'd4', 'e5');
  assert.deepStrictEqual(dr.map(function (r) { return r.slot; }), ['rob', 'strikeRob', 'recruit']);
  assert.ok(dr.every(function (r) { return r.section === 'deceit' && typeof r.p === 'number' && 'available' in r && 'why' in r; }));
  const rob = dr[0], sr = dr[1], rec = dr[2];
  assert.strictEqual(rob.available, true); assert.strictEqual(rob.gold, 3); assert.deepStrictEqual(rob.action, { type: 'rob', from: 'd4', to: 'e5' });
  assert.strictEqual(sr.available, true); assert.strictEqual(sr.action.rob, true); assert.strictEqual(sr.action.type, 'attack');
  assert.ok(Math.abs(sr.p - (sr.ko + sr.wound)) < 1e-9);
  assert.strictEqual(rec.available, false); assert.strictEqual(rec.why, 'locked', 'Recruit opens at 1:30');
  // the pawn straight ahead: not a target for a blow, still for Theft
  const ahead = E.m3.superRows(s, 'd4', 'd5');
  assert.ok(ahead.filter(function (r) { return r.slot === 'plain'; }).every(function (r) { return !r.available && r.why === 'reach'; }));
  const dAhead = E.m3.deceitRows(s, 'd4', 'd5');
  assert.strictEqual(dAhead[0].available, true); assert.strictEqual(dAhead[1].available, false); assert.strictEqual(dAhead[1].why, 'range');
  // optionsAt lists Strike + Theft for the tap hook
  assert.ok(E.m3.optionsAt(s, 'd4', 'e5').some(function (o) { return o.type === 'strikeRob'; }));
});

test('m3 r2: the King is like everyone — V3 2 HP, no armour; V2 3 HP (all pieces), no armour; V1 unchanged', function () {
  const v3 = mk();
  assert.deepStrictEqual([at(v3, 'e1').hp, at(v3, 'e1').maxHp, at(v3, 'e1').armour], [2, 2, false]);
  const v2 = E.newMatch({ tier: 'v4', mech: 'v2', seed: 3 });
  const k2 = v2.board.find(function (p) { return p && p.cls === 'K'; });
  assert.deepStrictEqual([k2.maxHp, k2.armour], [3, false]);
  const v1 = E.newMatch({ tier: 'v4', seed: 3 });
  const k1 = v1.board.find(function (p) { return p && p.cls === 'K'; });
  assert.strictEqual(k1.armour, true, 'V1 keeps its Royal Armour (docs/MECHANICS-V1.md is untouched)');
});

test('m3 r2: economy — prices 5/10/10/15, 3 slots, cap 24, Theft need −9 (≈ 86 %)', function () {
  assert.deepStrictEqual(CM.PRICE, { P: 5, N: 10, B: 10, R: 15 });
  assert.strictEqual(CM.SLOTS, 3); assert.strictEqual(CM.GOLD.cap, 24); assert.strictEqual(CM.ROB.need, -9);
  const s = mk(); assert.strictEqual(s.players.p1.m3.slots, 3);
});

test('m3 r2: the AI may pick Strike + Theft / Theft / Recruit and its pick is always legal', function () {
  const AI = BC.ai;
  for (let seed = 1; seed <= 6; seed++) {
    const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }, { sq: 'c3', cls: 'P' }], p2: [K2, { sq: 'e6', cls: 'N' }, { sq: 'd5', cls: 'P' }, { sq: 'b5', cls: 'B' }] }, { seed }), 'recruit');
    const a = AI.choose(s, 'veteran', null, { deterministic: true });
    assert.doesNotThrow(function () { E.apply(s, a); }, JSON.stringify(a));
  }
});

test('m3 r2: a promoted piece takes its new class\'s figure (a pawn crowned Knight / Queen shows the army\'s rider / queen)', function () {
  const ui = UA.ui;
  const s = mk({ p1: [K1, { sq: 'd4', cls: 'P' }], p2: [K2] }, { armies: { p1: 'tokugawa', p2: 'maurya' } });
  const p = at(s, 'd4');
  const pawnArt = ui.charOf(p, s).art;
  p.cls = 'N'; p.promoted = 'N';
  const nArt = ui.charOf(p, s).art;
  p.cls = 'Q'; p.promoted = 'Q';
  const qArt = ui.charOf(p, s).art;
  assert.notStrictEqual(nArt, pawnArt); assert.notStrictEqual(qArt, pawnArt); assert.notStrictEqual(qArt, nArt);
  const R = BC.data.ROSTER.tokugawa;
  assert.ok(qArt.indexOf(R.Q.art) >= 0, qArt);
  assert.ok(nArt.indexOf(R.N1.art) >= 0, nArt);
});

test('m3 r2: UI wiring — no action fan, the minor roll and the promotion are announced in BC.fx, green / red outlines, the reserve strip', function () {
  const m3 = rd('js/ui-m3.js'), fx = rd('js/ui-fx.js'), css = rd('css/board.css'), m3css = rd('css/m3.css'), bd = rd('js/ui-board.js'), app = rd('js/ui-app.js');
  const tapFn = m3.slice(m3.indexOf('function tap(sq)'), m3.indexOf('function extendSel'));
  assert.ok(tapFn.indexOf('openFan(') < 0, 'the tap hook no longer opens the fan');
  assert.ok(/m\.attack\(from, sq/.test(tapFn), 'a Theft / Recruit-only target opens the battle window');
  assert.ok(/BC\.fx\.minorBattle/.test(m3));
  assert.ok(/minorBattle: minorBattle/.test(fx) && /promoAnnounce: promoAnnounce/.test(fx));
  assert.ok(/data-testid': 'm3-opts'/.test(fx) && /k-deceit/.test(fx) && /k-strike/.test(fx));
  assert.ok(/classList\.toggle\('own', p\.side === V\.bottom\)/.test(bd) && /classList\.toggle\('foe', p\.side !== V\.bottom\)/.test(bd));
  // round 4 (owner): no outline round the figures — a soft coloured ground ellipse marks the side
  assert.ok(/--own-base:/.test(css) && /--foe-base:/.test(css) && /\.unit\.foe \.u-shadow\{/.test(css));
  assert.ok(!/drop-shadow\([^)]*var\(--foe-line\)/.test(css) && !/--foe-line/.test(css), 'the red outline is gone');
  assert.ok(/'data-testid': 'reserve-strip'/.test(m3) && /'data-testid': 'coins'/.test(m3) && /\.m3-ri\.lock/.test(m3css));
  assert.ok(/ch\.deceit && ch\.action/.test(app), 'M.attack applies the DECEPTION pick');
  assert.ok(/ev\.t === 'm3rob' \|\| ev\.t === 'm3recruit'/.test(app), 'the clock holds during a Theft / Recruit roll');
});

test('m3 r2: i18n — every new row in both languages, RU without Latin letters', function () {
  const I = BC.i18n;
  const keys = ['m3.sec.strike', 'm3.sec.deceit', 'm3.opt.plain', 'm3.opt.rob', 'm3.opt.strikeRob', 'm3.opt.recruit', 'm3.opt.okP', 'm3.opt.landP', 'm3.opt.bfP',
    'm3.opt.robLine', 'm3.opt.srLine', 'm3.opt.recLine', 'm3.why.locked', 'm3.why.recLocked', 'm3.why.robbed', 'm3.why.range', 'm3.why.reach', 'm3.why.max',
    'm3.why.tried', 'm3.why.queenCap', 'm3.why.status', 'm3.w.robOk', 'm3.w.robFail', 'm3.w.recOk', 'm3.w.recFail', 'm3.w.caught', 'm3.w.sub.recOk',
    'm3.w.sub.foeRec', 'm3.w.sub.caught', 'm3.loot', 'm3.loot.theft', 'm3.coins', 'm3.res.lock', 'm3.res.strip', 'promo.ann', 'promo.ann.to'];
  keys.forEach(function (k) {
    assert.ok(I.DICT.en[k], 'en ' + k); assert.ok(I.DICT.ru[k], 'ru ' + k);
    assert.ok(!/[A-Za-z]/.test(I.DICT.ru[k].replace(/\{[a-z]+\}/g, '')), 'ru has Latin: ' + k + ' = ' + I.DICT.ru[k]);
  });
});
