/* V3 "Brawl" — owner round 2 (2026-12-04): the battle window's STRIKE / DECEPTION sections (Theft, Strike + Theft, Recruit),
 * the auto-loot on every wounding blow, the King "like everyone" (V3 2 HP, V2 3 HP, no Royal Armour), the reserve prices,
 * the promoted piece's new figure, the green / red outlines and the i18n rows (docs/V3-mechanics.md §3, §4, §13). */
'use strict';
const test = (function (test0) {   // panel round: Recruit is off by flag (RECRUIT.off); these tests switch it back on per test
  const CMr = require('./m3-helpers.js').CM;
  return function (name, fn) {
    return test0(name, function (t) {
      CMr.RECRUIT.off = false;
      let r; try { r = fn(t); } catch (e) { CMr.RECRUIT.off = true; throw e; }
      if (r && typeof r.then === 'function') return r.then(function (v) { CMr.RECRUIT.off = true; return v; }, function (e) { CMr.RECRUIT.off = true; throw e; });
      CMr.RECRUIT.off = true; return r;
    });
  };
})(require('node:test'));
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { BC, E, CM, mk, at, phase, facesFor, K1, K2 } = require('./m3-helpers.js');
const UA = require('../js/ui-app.js');
const rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
const n400 = function (p) { return Math.round(p * 400); };
function duel(ph) { const s = mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'e6', cls: 'N' }] }); return ph ? phase(s, ph) : s; }

test('m3 r2: Recruit — a bit easier than before (P 34 %, wounded P 47.5 %), harder vs heavier and ranked pieces, backfire ≤ −12, 2 per match', function () {
  const p = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'f5', cls: 'P' }] }), 'recruit');
  assert.strictEqual(E.m3.recruitOdds(p, 'd4', 'f5').p, 0.34);
  const w = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'f5', cls: 'P', hp: 1 }] }), 'recruit');
  assert.strictEqual(E.m3.recruitOdds(w, 'd4', 'f5').p, 0.475);
  const r = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'f5', cls: 'P', wins: 2 }] }), 'recruit');
  assert.ok(E.m3.recruitOdds(r, 'd4', 'f5').p < 0.34, 'a ranked pawn is harder');
  assert.strictEqual(E.m3.recruitOdds(p, 'd4', 'f5').bfLine, CM.RECRUIT.bf);
  assert.strictEqual(CM.RECRUIT.max, 2);
  // a recruit backfire at −12 exactly: the recruiter takes 1
  const b = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'f5', cls: 'P' }] }), 'recruit');
  const rb = E.apply(b, { type: 'recruit', from: 'd4', to: 'f5', faces: [1, 13] });
  const ev = rb.events.find(function (e) { return e.t === 'm3recruit'; });
  assert.strictEqual(ev.margin, -12); assert.strictEqual(ev.band, 'backfire'); assert.strictEqual(at(rb.state, 'd4').hp, 1);
});

test('m3 r2 (round 5): the battle window rows — superRows (STRIKE, reach-gated) + deceitRows (DECEPTION: Recruit only)', function () {
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'P' }], p2: [K2, { sq: 'e5', cls: 'P' }, { sq: 'd5', cls: 'P' }, { sq: 'e4', cls: 'P' }] }), 'recruit');
  s.players.p1.m3.elixir = 5;
  const sup = E.m3.superRows(s, 'd4', 'e5');
  assert.ok(sup.length >= 1 && sup.every(function (r) { return r.section === 'strike'; }));
  const dr = E.m3.deceitRows(s, 'd4', 'e5');
  assert.deepStrictEqual(dr.map(function (r) { return r.slot; }), ['recruit']);
  assert.ok(dr.every(function (r) { return r.section === 'deceit' && typeof r.p === 'number' && 'available' in r && 'why' in r; }));
  assert.strictEqual(dr[0].available, true);
  // the pawn straight ahead and the one beside it: no blow and no Recruit (round 5: chess capture geometry only)
  ['d5', 'e4'].forEach(function (sq) {
    assert.ok(E.m3.superRows(s, 'd4', sq).filter(function (r) { return r.slot === 'plain'; }).every(function (r) { return !r.available && r.why === 'reach'; }));
    assert.strictEqual(E.m3.deceitRows(s, 'd4', sq)[0].available, false); assert.strictEqual(E.m3.deceitRows(s, 'd4', sq)[0].why, 'range');
  });
  assert.deepStrictEqual(E.m3.optionsAt(s, 'd4', 'e5').map(function (o) { return o.type; }), ['attack', 'recruit']);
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

test('m3 r2 (round 5): economy — prices 6/10/10/15, 3 slots, cap 24, kill purses only', function () {
  assert.deepStrictEqual(CM.PRICE, { P: 6, N: 10, B: 10, R: 15 });
  assert.strictEqual(CM.SLOTS, 3); assert.strictEqual(CM.GOLD.cap, 24); assert.strictEqual(CM.ROB, undefined);
  const s = mk(); assert.strictEqual(s.players.p1.m3.slots, 3);
});

test('m3 r2: the AI may pick Recruit and its pick is always legal', function () {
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
  assert.ok(/BC\.fx\.minorBattle/.test(m3));
  assert.ok(/minorBattle: minorBattle/.test(fx) && /promoAnnounce: promoAnnounce/.test(fx));
  assert.ok(/data-testid': 'm3-opts'/.test(fx) && /k-deceit/.test(fx) && /k-strike/.test(fx));
  assert.ok(/classList\.toggle\('own', p\.side === V\.bottom\)/.test(bd) && /classList\.toggle\('foe', p\.side !== V\.bottom\)/.test(bd));
  // round 4 (owner): no outline round the figures — a soft coloured ground ellipse marks the side
  assert.ok(/--own-base:/.test(css) && /--foe-base:/.test(css) && /\.unit\.foe \.u-shadow\{/.test(css));
  assert.ok(!/drop-shadow\([^)]*var\(--foe-line\)/.test(css) && !/--foe-line/.test(css), 'the red outline is gone');
  assert.ok(/'data-testid': 'reserve-strip'/.test(m3) && /'data-testid': 'coins'/.test(m3) && /\.m3-ri\.lock/.test(m3css));
  assert.ok(/ch\.deceit && ch\.action/.test(app), 'M.attack applies the DECEPTION pick');
  assert.ok(/ev\.t === 'm3recruit'/.test(app), 'the clock holds during a Recruit roll');
});

test('m3 r2: i18n — every new row in both languages, RU without Latin letters', function () {
  const I = BC.i18n;
  const keys = ['m3.sec.strike', 'm3.sec.deceit', 'm3.opt.plain', 'm3.opt.recruit', 'm3.opt.okP', 'm3.opt.landP', 'm3.opt.bfP',
    'm3.opt.recLine', 'm3.why.locked', 'm3.why.recLocked', 'm3.why.range', 'm3.why.reach', 'm3.why.max',
    'm3.why.tried', 'm3.why.queenCap', 'm3.why.status', 'm3.w.recOk', 'm3.w.recFail', 'm3.w.caught', 'm3.w.sub.recOk',
    'm3.w.sub.foeRec', 'm3.w.sub.caught', 'm3.loot', 'm3.coins', 'm3.res.lock', 'm3.res.strip', 'promo.ann', 'promo.ann.to',
    'm3.bounty.ann', 'm3.hunt.rib', 'm3.hunt.q', 'm3.afford', 'm3.npc.title', 'm3.npc.ann', 'm3.spell.used'];
  keys.forEach(function (k) {
    assert.ok(I.DICT.en[k], 'en ' + k); assert.ok(I.DICT.ru[k], 'ru ' + k);
    assert.ok(!/[A-Za-z]/.test(I.DICT.ru[k].replace(/\{[a-z]+\}/g, '')), 'ru has Latin: ' + k + ' = ' + I.DICT.ru[k]);
  });
});
