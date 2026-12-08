/* V8 «Сокровища» / Treasure screen (js/ui-treasure.js + css/treasure.css) after owner correction #1 (Addenda A–C): the pure
 * helpers the screen is built on — the phone / desktop fit, stage ↔ engine coordinates, the slingshot aim, wing selection
 * (gunners never, cannons only with the cannon filter and a full crew, fresh / carrying / in-contact units left out of a plain
 * march), token options (gunners drawn as infantry, a cart shows its 4 faces, a cannon without a built-in gunner), the shop rows
 * (gold first, elixir when gold is short), the fight view (both d20 faces, the bonuses), the ironic lines per event, the results
 * state — and that the strings exist in EN and RU (no Latin letters in RU), the event lines are short, and the files are wired. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BASE = require('./load.js');
BASE.data.TREASURE_V8.V9 = Object.assign({}, BASE.data.TREASURE_V8.V9, { on: false });   // V9 (ADDENDUM 29) has its own screen tests (v9-ui): these pin the pre-V9 screen
const TR = BASE.treasure;

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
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
  G.app = { settings: {}, progress: { hints: {} }, sound() {}, toast() {}, reducedMotion: () => false };
  G.ui = { T: (k, v) => { BASE.setLang(lang || 'en'); return BASE.t(k, v); }, lang: () => lang || 'en' };
  return G;
}
const UI = fresh('js/ui-treasure.js', 'treasureui', ns('ru'));
const X = UI._;
const RU = BASE.i18n.DICT.ru, EN = BASE.i18n.DICT.en;
const K = BASE.data.TREASURE_V8;
const mk = (seed) => TR.create({ seed: seed || 5, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'] });

test('V8 UI 1: fit — phone keeps the field tall with a compact top bar and a thumb-zone command bar; desktop puts a side panel', () => {
  const ph = X.fit(390, 844);
  assert.equal(ph.desk, false); assert.equal(ph.low, false);
  assert.ok(ph.top <= 60 && ph.cmd <= 192, 'compact bars (the General widgets up top; the flank strip, one widget row and the wallet strip below)');
  assert.ok(ph.stageH >= 0.75 * 844 - ph.top, 'the field covers most of the phone');
  assert.ok(ph.stageW <= 390, 'no horizontal overflow');
  const lo = X.fit(360, 640);
  assert.equal(lo.low, true); assert.ok(lo.cmd < ph.cmd && lo.stageW <= 360);
  const dk = X.fit(1280, 720);
  assert.equal(dk.desk, true); assert.equal(dk.cmd, 0); assert.ok(dk.side >= 280);
  assert.ok(dk.stageW + dk.side + 40 <= 1280 && dk.stageH <= 720 - dk.top);
});

test('V8 UI 2: stage ↔ engine coordinates round-trip; y = 0 (p1 base) is the bottom of the screen', () => {
  const s = 6.3;
  assert.deepEqual(X.toStage(0, 0, 10), { x: 0, y: 1000 });
  assert.deepEqual(X.toStage(600, 1000, 10), { x: 600, y: 0 });
  for (const [x, y] of [[300, 500], [90, 435], [512, 61]]) {
    const p = X.toStage(x, y, s), b = X.fromStage(p.x, p.y, s);
    assert.ok(Math.abs(b.x - x) <= 1 && Math.abs(b.y - y) <= 1);
  }
  assert.deepEqual(X.fromStage(-50, 9999, s), { x: 0, y: 0 }, 'clamped onto the field');
});

test('V8 UI 3: the slingshot — pulling back (down for p1) shoots forward; a short pull is not a shot; the snap picks the nearest target', () => {
  const from = { x: 300, y: 100 };
  const m = X.aimMap(0, 120, 'p1', from);
  assert.equal(m.ok, true); assert.ok(m.to.y > from.y + 100, 'forward = up the field');
  assert.ok(Math.abs(m.to.x - from.x) < 2);
  const r = X.aimMap(-60, 120, 'p1', from); assert.ok(r.to.x > from.x, 'pull left → shot to the right');
  assert.equal(X.aimMap(0, 2, 'p1', from).ok, false, 'a tiny pull is no shot');
  const longer = X.aimMap(0, 200, 'p1', from); assert.ok(longer.range >= m.range, 'a longer pull reaches further');
  const p2 = X.aimMap(0, -120, 'p2', { x: 300, y: 900 }); assert.ok(p2.to.y < 900, 'p2 shoots down the field');
  const list = [{ target: 'a', x: 100, y: 400 }, { target: 'b', x: 300, y: 420 }];
  assert.equal(X.snapTarget(list, { x: 290, y: 410 }, 60).target, 'b');
  assert.equal(X.snapTarget(list, { x: 500, y: 900 }, 60), null);
  // ADDENDUM 20: the owner's curve — about half near the gun, best just past the forts, rare deep in the enemy half
  assert.equal(X.liveP(100), 50);
  assert.ok(X.liveP(440) > X.liveP(100), 'just past the forts is surest');
  assert.ok(X.liveP(625) < X.liveP(100), 'deep shots are rare');
  assert.equal(X.liveP(99999), 0);
});

test('V8 UI 4: wing selection — no gunners, cannons only with the cannon filter, fresh units stay out', () => {
  const rs = mk(5);
  for (const w of ['L', 'C', 'R']) {
    const s = X.wingIds(rs, 'p1', w, 'all');
    assert.ok(s.ids.length > 0, 'wing ' + w + ' has troops');
    assert.ok(s.ids.every(id => { const u = TR.unit(rs, id); return u.type !== 'gunner' && u.type !== 'cannon'; }), 'no gunner / cannon in a plain wing pick');
  }
  const cn = X.wingIds(rs, 'p1', 'L', 'cannon');
  assert.deepEqual(cn.ids.map(id => TR.unit(rs, id).type), ['cannon'], 'the cannon filter takes the crewed cannon');
  const tc = X.typeCounts(rs, 'p1', 'L');
  assert.equal(tc.cannon, 1); assert.equal(tc.all, tc.cart + tc.horse + tc.foot + tc.archer + tc.grenadier);
  assert.equal(tc.archer, 1, 'the left wing has one archer');
  // a gold carrier stays out of a march
  const h = rs.units.find(u => u.side === 'p1' && u.type === 'horse' && u.wing === 'C');
  h.gold = 3;
  assert.ok(!X.wingIds(rs, 'p1', 'C', 'all').ids.includes(h.id));
  h.gold = 0;
  // an enemy next to a unit: out of a plain march, in for an attack drag
  const f = rs.units.find(u => u.side === 'p1' && u.type === 'foot' && u.wing === 'L');
  const e = rs.units.find(u => u.side === 'p2' && u.type === 'foot');
  e.x = f.x; e.y = f.y + 60;
  assert.equal(X.inContact(rs, f.id), true);
  const plain = X.wingIds(rs, 'p1', 'L', 'all'), att = X.wingIds(rs, 'p1', 'L', 'all', true);
  assert.ok(!plain.ids.includes(f.id) && plain.contact >= 1); assert.ok(att.ids.includes(f.id));
});

test('V8 UI 5: token options — gunners as infantry with their art, an archer as itself, a cannon without a built-in gunner', () => {
  const rs = mk(5);
  const g = rs.units.find(u => u.type === 'gunner'), c = rs.units.find(u => u.type === 'cannon'), a = rs.units.find(u => u.type === 'archer');
  const og = X.tokenOpts(g); assert.equal(og.type, 'foot'); assert.equal(og.hpMax, K.HP.gunner || 1);
  if (g.art) assert.ok(/assets\/cut\//.test(og.art));
  const oc = X.tokenOpts(c, { angle: 12.4 }); assert.equal(oc.gunner, false); assert.equal(oc.angle, 12); assert.equal(oc.hpMax, X.hpMax('cannon'));
  const oa = X.tokenOpts(a); assert.equal(oa.type, 'archer'); assert.equal(oa.hpMax, X.hpMax('archer'));
  assert.equal(X.hpMax('horse'), K.HP.rider || 2);
  const svg = BASE.art8 ? BASE.art8.token(og) : null; void svg;
});

test('V8 UI 6 (ADDENDUM 24): shop rows — troops cost elixir only: a tap pays elixir when it is enough, nothing otherwise; gold never pays', () => {
  const rs = mk(5);
  rs.purse.p1 = 999; rs.elixir.p1 = 0;
  let r = X.shopRows(rs, 'p1');
  assert.deepEqual(r.map(x => x.unit).sort(), ['archer', 'cannon', 'foot', 'grenadier', 'horse']);
  assert.ok(r.every(x => x.pay === null && x.why === 'elixir'), 'a full purse buys nothing: gold is the treasure');
  rs.elixir.p1 = K.PRICE_ELIXIR.horse;
  r = X.shopRows(rs, 'p1');
  assert.equal(r.find(x => x.unit === 'horse').pay, 'elixir');
  if (K.PRICE_ELIXIR.cannon > K.PRICE_ELIXIR.horse) { assert.equal(r.find(x => x.unit === 'cannon').pay, null); assert.equal(r.find(x => x.unit === 'cannon').why, 'elixir'); }
  r.forEach(x => { assert.equal(typeof x.priceElixir, 'number'); assert.ok(x.pay === null || x.pay === 'elixir'); });
  // the card shows the elixir price only (no gold chip), the buy sheet has no gold button, the wallet calls gold «Казна»
  const tile = require(path.join(ROOT, 'js/art-treasure.js')).art8.buyTile({ type: 'foot', side: 'p1', gold: null, elixir: 1, w: 72, h: 100 });
  assert.ok(/tr8-elx-only/.test(tile), 'an elixir-only card');
  const js = fs.readFileSync(path.join(ROOT, 'js/ui-treasure.js'), 'utf8');
  assert.ok(!/'tr-pay-gold-'/.test(js) && !/buy\(t, S && S\.sel\.wing, 'gold'\)/.test(js), 'no gold pay path');
  assert.ok(/pay: 'elixir', x: cell\.x/.test(js), 'the engine buy pays elixir');
  assert.equal(BASE.i18n.DICT.ru['tr.treasure'], 'Казна');
});

test('V8 UI 7: fightView — both d20 faces and totals, the defender bonus includes the terrain; camp / gate ids map to display ids', () => {
  assert.equal(X.dispId('camp:p2'), 'p2:K');
  assert.equal(X.dispId('gate:big', 'p1'), 'gate:big:p1');
  assert.equal(X.dispId('p1:F-CR'), 'p1:F-CR');
  const e = { t: 'fight', id: 4, ply: 9, attSide: 'p1', defSide: 'p2', att: 'p1:F-CR', def: 'p2:F-CR', faces: [14, 6], totals: [16, 9], result: 'att', p: 0.62,
    sides: { att: { bonus: 2, terrain: 0, roll: 14, total: 16 }, def: { bonus: 1, terrain: 2, roll: 6, total: 9 } }, killedDef: ['p2:F-CR'], killedAtt: [], hitsDef: 1, hitsAtt: 0 };
  const v = X.fightView(e);
  assert.deepEqual(v.faces, [14, 6]); assert.deepEqual(v.totals, [16, 9]);
  assert.deepEqual(v.mods, { att: 2, def: 3 });
  assert.equal(v.kind, 'ko'); assert.equal(v.killedDef, true); assert.equal(v.killedAtt, false);
  const c = X.fightView(Object.assign({}, e, { def: 'camp:p2', result: 'att', killedDef: [] }));
  assert.equal(c.defId, 'p2:K'); assert.equal(c.defCls, 'K'); assert.equal(c.killedDef, false, 'the General is never «killed» by a Camp hit');
  const m = X.fightView(Object.assign({}, e, { result: 'def', hitsDef: 0, hitsAtt: 0, killedDef: [] }));
  assert.equal(m.kind, 'miss');
});

test('V8 UI 8: the ironic lines — each event maps to a line that exists in EN and RU', () => {
  const L = require('../js/data-lines.js').lines;
  const cases = [
    [{ t: 'fire', hit: false, p: 80, cannon: 'p1:CN-L' }, {}, 'missHigh'],
    [{ t: 'fight', faces: [20, 3], att: 'a', def: 'b', attSide: 'p1', result: 'att' }, {}, 'nat20'],
    [{ t: 'fight', faces: [12, 9], att: 'a', def: 'b', attSide: 'p1', result: 'att', p: 0.3 }, {}, 'winLow'],
    [{ t: 'cannonWreck', cannon: 'p2:CN-L' }, { speaker: 'p1:F-CR' }, 'cannonWreck'],
    [{ t: 'silenced', cannon: 'p2:CN-L' }, { speaker: 'p1:F-CR' }, 'silenced'],
    [{ t: 'anchored', cannon: 'p2:CN-L' }, { speaker: 'p2:G-L1' }, 'anchored'],
    [{ t: 'wreck', crew: ['p1:x1', 'p1:x2', 'p1:x3', 'p1:x4'] }, {}, 'cartWreck'],
    [{ t: 'capture', island: 'big', by: 'p1:H-CL' }, {}, 'castleTaken'],
    [{ t: 'campHit', side: 'p2' }, {}, 'campHit']
  ];
  for (const [e, ctx, ev] of cases) {
    const q = X.quipFor(e, ctx);
    assert.ok(q && q.event === ev, e.t + ' → ' + ev);
  }
  assert.equal(X.quipFor({ t: 'fire', hit: false, p: 30 }), null, 'a long-shot miss needs no joke');
  assert.equal(X.quipFor({ t: 'capture', island: 'w', by: 'x' }), null);
  {
    for (const ev of L.TR_EVENTS) {
      const set = L.TREASURE[ev];
      assert.ok(set && set.length === 3, ev + ': three lines');
      set.forEach(([en, ru]) => {
        assert.ok(en.length <= 46, 'EN ≤ 46: ' + en); assert.ok(ru.length <= 42, 'RU ≤ 42: ' + ru);
        assert.ok(!/[A-Za-z]/.test(ru), 'RU without Latin: ' + ru);
      });
    }
    assert.ok(!L.TR_EVENTS.includes('cannonTaken'), 'cannons are wrecked, not captured');
  }
});

test('V8 UI 9: resultState — both Generals, the scoring heroes, a Treasure reason the Classic results never mistake for its own', () => {
  const rs = mk(5);
  rs.over = { winner: 'p1', reason: 'camp' };
  rs.stats.p1.heroes = { N1: { kills: 2, routed: false, moment: 'nat20' }, P3: { kills: 0 } };
  const s = X.resultState(rs);
  assert.equal(s.over.winner, 'p1'); assert.equal(s.over.reason, 'tr-camp'); assert.equal(s.treasure, true);
  assert.ok(s.board.some(b => b.id === 'p1-K') && s.board.some(b => b.id === 'p2-K'));
  assert.ok(s.board.some(b => b.id === 'p1-N1' && b.kos === 2)); assert.ok(!s.board.some(b => b.id === 'p1-P3'));
});

test('V8 UI 10: every tr.* string the screen uses exists in EN and RU; RU has no Latin letters', () => {
  const src = read('js/ui-treasure.js');
  const keys = new Set((src.match(/['"]tr\.[a-zA-Z0-9_.]+['"]/g) || []).map(s => s.slice(1, -1)).filter(k => !k.endsWith('.')));
  const dyn = { 'tr.unit.': ['foot', 'horse', 'cart', 'cannon', 'gunner'], 'tr.info.': ['foot', 'horse', 'cart', 'cannon'], 'tr.type.': ['all', 'cart', 'horse', 'foot', 'cannon'],
    'tr.wing.': ['L', 'C', 'R'], 'tr.wingS.': ['L', 'C', 'R'], 'tr.state.': ['ready', 'anchored', 'silenced'], 'tr.island.': ['big', 'w', 'e'],
    'tr.reason.': TR.REASONS, 'tr.reject.': TR.WHYS.filter(w => w !== 'turn' || true) };
  Object.keys(dyn).forEach(p => dyn[p].forEach(s => keys.add(p + s)));
  for (const k of keys) {
    assert.ok(EN[k], 'EN ' + k); assert.ok(RU[k], 'RU ' + k);
    assert.ok(!/[A-Za-z]/.test(RU[k].replace(/\{[a-zA-Z]+\}/g, '').replace(/BASH BATTLE/g, '')), 'RU without Latin: ' + k + ' = ' + RU[k]);
  }
  assert.ok(!EN['tr.cannonTaken'], 'the old «captured» line is gone');
  // the how-to: six short lines (line 0 = the deployment, ADDENDUM 18)
  for (let i = 0; i <= 5; i++) assert.ok(RU['tr.howto.' + i].length <= 60 && EN['tr.howto.' + i].length <= 60, 'short how-to line ' + i);
  assert.equal(X.HOWTO.length, 6);
});

test('V8 UI 11: wiring — index.html loads the art + screen scripts and both CSS files; the build bundles them; the CSS keeps the minimal look', () => {
  const html = read('index.html');
  for (const f of ['js/treasure.js', 'js/ai-treasure.js', 'js/art-treasure.js', 'js/ui-treasure.js', 'css/treasure.css', 'css/treasure-art.css']) assert.ok(html.includes(f), f);
  assert.ok(html.indexOf('js/ui-field.js') < html.indexOf('js/ui-treasure.js'), 'BC.field first');
  const css = read('css/treasure.css');
  for (const c of ['.tr-top', '.tr-box', '.tr-cmd', '.tr-seg', '.tr-end', '.tr-tile', '.tr-cost.gold', '.tr-cost.elx', '.tr-types', '.tr-plate', '.tr-buy-sheet', '.tr-howto', '.tr8.desk', '.tr8.low']) assert.ok(css.includes(c), c);
  assert.ok(!/dashed|stroke-dasharray/.test(css), 'no dashed lines');
  assert.ok(/\.tr8\.match/.test(css), 'overrides the shared .match padding');
  const js = read('js/ui-treasure.js');
  for (const id of ['tr-end', 'tr-wing-', 'tr-buy-', 'tr-buy-sheet', 'tr-pay-elixir-', 'tr-aim', 'tr-odds-p', 'tr-howto']) assert.ok(js.includes(id), 'testid ' + id);
  // ADDENDUM 21/22: a fight rolls small d20 dice ON THE FIELD beside each fighter — never a centred blocking panel
  assert.ok(/function fieldDice\(e, fv\)/.test(js) && /'tr-fdie-'/.test(js) && !/BC\.d20\.create\(/.test(js) && !/'div\.tr-duel/.test(js), 'fights roll on the field');
  assert.ok(/\.tr-fdie\{/.test(css) && !/\.tr-duel\{/.test(css), 'the field dice are styled; the duel panel is gone');
  assert.ok(!/(Clash Royale|Royale|Supercell)/i.test(js + css), 'no commercial game names');
});

test('V8 UI r3 / ADDENDUM 17-18: the start lineup IS the engine formation, drawn on the General line, marked home, no shields; a moved figure is drawn where it is', () => {
  const rs = mk(7), unitsOut = () => rs.units.map(u => ({ id: u.id, kind: 'unit', type: u.type, side: u.side, x: u.x, y: u.y, size: 60, o: { defend: true } }));
  // no remap table any more: x always stays the engine x; without the Generals' drawn spots y stays the engine y too
  assert.deepEqual(X.HOME, {});
  let out = unitsOut(); X.homeOut(out);
  out.forEach(e => { const u = TR.unit(rs, e.id); assert.equal(e.x, u.x); assert.equal(e.y, u.y); assert.ok(e.home, e.id + ' home'); assert.equal(e.o.defend, false, 'no shield at the start'); });
  // with the Generals drawn a step off their Camps (the art's campSpot), the whole start formation takes the same step:
  // row 1 (the riders) is ONE line with the General, the tile pitch between the rows stays 50
  out = unitsOut().concat([{ id: 'p1:K', kind: 'general', side: 'p1', x: 300, y: 38 }, { id: 'p2:K', kind: 'general', side: 'p2', x: 300, y: 920 }]);
  X.homeOut(out);
  const at = id => out.find(e => e.id === id);
  ['H-L', 'H-CL', 'H-R'].forEach(k => { assert.equal(at('p1:' + k).y, 38); assert.equal(at('p2:' + k).y, 920); });
  assert.equal(at('p1:A-CL').y - at('p1:H-L').y, 50); assert.equal(at('p1:F-CR').y - at('p1:A-CL').y, 50);
  assert.equal(at('p2:H-L').y - at('p2:A-CL').y, 50); assert.equal(at('p2:A-CL').y - at('p2:F-CR').y, 50);
  assert.equal(at('p1:G-L').x, at('p1:CN-L').x, 'the gunner is drawn straight behind its gun');
  assert.equal(at('p1:CN-L').y - at('p1:G-L').y, 50);
  // the engine state is untouched
  assert.equal(TR.unit(rs, 'p1:F-CR').x, 400); assert.equal(TR.unit(rs, 'p1:F-CR').y, 125, 'engine lineup unchanged');
  // a moved figure is drawn where it stands (no step, not home, keeps its shield)
  const moved = [{ id: 'p1:F-CR', kind: 'unit', type: 'foot', side: 'p1', x: 260, y: 400, size: 60, o: { defend: true } }, { id: 'p1:K', kind: 'general', side: 'p1', x: 300, y: 38 }];
  X.homeOut(moved); assert.deepEqual([moved[0].x, moved[0].y], [260, 400]);
  assert.ok(!moved[0].home); assert.equal(moved[0].o.defend, true);
});

test('V8 UI ADDENDUM 17: token sizes, archers as tall as the infantry, riders a little smaller than before', () => {
  const src = read('js/ui-treasure.js'), m = /tokenPx: \{([^}]*)\}/.exec(src), px = {};
  m[1].split(',').forEach(kv => { const p = kv.split(':'); px[p[0].trim()] = +p[1]; });
  // the archer cutout is drawn at 56 / 58 of the foot height inside its token (art-treasure tokenInner), so 56 vs 54 = same height
  assert.ok(Math.abs(px.archer * 56 - px.foot * 58) <= 58, 'archer drawn as tall as the infantry ' + px.archer + ' / ' + px.foot);
  // ADDENDUM 17: figures "slightly bigger than a tile" (tile = 50 field units ≈ 33 css px on a phone) so the rows read apart;
  // the rider a bit bigger than a foot soldier, the General the tallest on the back row
  assert.ok(px.foot >= 36 && px.foot <= 46, 'foot ~1.2 tile ' + px.foot);
  assert.ok(px.horse > px.foot && px.horse <= px.foot * 1.25, 'rider a little bigger than foot ' + px.horse);
  assert.ok(px.general >= px.horse, 'General not smaller than a rider ' + px.general);
});

test('V8 UI r3: no pile-ups — a bought figure on the carts / General steps to a free spot, off the forts; a clean row stays put', () => {
  const ex = 1.6, ey = 1.5, isl = K.ISLANDS.map(r => ({ id: r.id, x: r.x, y: r.y, r: r.r }));
  const cart = { id: 'p1:CT-L', kind: 'unit', type: 'cart', side: 'p1', x: 260, y: 120, size: 80 };
  const gen = { id: 'p1:K', kind: 'general', type: 'general', side: 'p1', x: 300, y: 38, size: 64 };
  const buy = { id: 'p1:H20', kind: 'unit', type: 'horse', side: 'p1', x: 262, y: 118, size: 70, bought: true };
  // how much of the face / torso (top half of the box) of whoever stands behind is hidden by the other one
  const cover = (a, b) => { const p = X.vbox(a, ex, ey), q = X.vbox(b, ex, ey), bk = p.b <= q.b ? p : q, fr = bk === p ? q : p;
    const R = { l: bk.l, r: bk.r, t: bk.t, b: bk.t + (bk.b - bk.t) / 2 };
    return Math.max(0, Math.min(R.r, fr.r) - Math.max(R.l, fr.l)) * Math.max(0, Math.min(R.b, fr.b) - Math.max(R.t, fr.t)) / ((R.r - R.l) * (R.b - R.t)); };
  assert.ok(cover(buy, cart) > 0.8, 'spawned on top of the cart');
  X.freeSpots([cart, buy], [gen], ex, ey, isl);
  assert.ok(cover(buy, cart) <= 0.2, 'stepped clear of the cart: ' + cover(buy, cart).toFixed(2));
  assert.ok(cover(buy, gen) <= 0.2, 'and of the General');
  assert.ok(buy.x > 20 && buy.x < 580 && buy.y > 0 && buy.y < 1000, 'inside the field');
  isl.forEach(I => assert.ok(Math.hypot(buy.x - I.x, buy.y - I.y) > I.r, 'not on a fort mound'));
  // a row of infantry shoulder to shoulder (formation mates) is left alone
  const row = [0, 1, 2, 3].map(i => ({ id: 'p1:F' + i, kind: 'unit', type: 'foot', side: 'p1', x: 150 + i * 60, y: 240, size: 54 }));
  const before = row.map(e => e.x + ',' + e.y).join(' ');
  X.freeSpots(row, [], ex, ey, isl);
  assert.equal(row.map(e => e.x + ',' + e.y).join(' '), before);
});

test('V8 UI r3: one text layer at a time — the guards\' surrender notice goes to the lane; the odds pill avoids faces', () => {
  const js = read('js/ui-treasure.js');
  assert.ok(/toast\(T\('tr\.guardsGo'\)\)/.test(js), 'surrender notice in the message lane');
  assert.ok(!/floatText\([^;]*tr\.guardsGo/.test(js), 'no floating surrender text beside the bubble');
  assert.ok(/never over a face/.test(js) && /var faces = \[\]/.test(js), 'the pill tries spots beside / under when it would hide a head');
});

test('V8 UI r3: the attack odds pill is compact — "You N vs M" stays together and the rest wraps', () => {
  const js = read('js/ui-treasure.js');
  const css = read('css/treasure.css');
  assert.ok(/span\.tr-vsg/.test(js), 'the head-to-head count is one unbreakable group');
  assert.ok(/\.tr-plate\.atk\{[^}]*max-width:min\(236px/.test(css), 'attack pill is capped at ~236px, not the whole field width');
  assert.ok(/\.tr-plate\.atk \.tr-plate-s\{[^}]*flex-wrap:wrap/.test(css), 'tags wrap to a second line');
  assert.ok(/\.tr-vsg\{[^}]*white-space:nowrap/.test(css), 'the count never splits across lines');
});

test('V8 UI r3 / ADDENDUM 22: the field dice never hush live bubbles (fights come every second); wreck notices go to the lane, not over the crew', () => {
  const js = read('js/ui-treasure.js'), fld = read('js/ui-field.js');
  assert.ok(/function hush\(\) \{ F\.bubbles\.slice\(\)\.forEach\(function \(b\) \{ dropBubble\(b, true\); \}\); \}/.test(fld), 'field exposes hush (drops at once)');
  assert.ok(/hush: hush/.test(fld), 'hush exported');
  const dice = js.slice(js.indexOf('function fieldDice(e, fv)'), js.indexOf('function bumpKills(e)'));
  assert.ok(dice.length > 200 && !/hush/.test(dice), 'the small on-field dice leave the speech bubbles alone');
  assert.ok(/toast\(T\('tr\.wreck'\)\)/.test(js) && /toast\(T\('tr\.cannonWreck'\)\)/.test(js), 'wreck notices in the message lane');
  assert.ok(!/floatText\([^;]*tr\.(wreck|cannonWreck)/.test(js), 'no wreck label floating over the offloaded crew');
});

test('V8 BASH BATTLE: one manual mode — renamed, wing toggle gone, action-budget strip + price-split tiles wired in', () => {
  const js = read('js/ui-treasure.js');
  const css = read('css/treasure.css');
  // renamed everywhere the player sees it (the brand stays Latin in RU by the owner's explicit choice)
  assert.equal(EN['play.treasure'], 'BASH BATTLE');
  assert.equal(RU['play.treasure'], 'BASH BATTLE');
  assert.ok(/BASH BATTLE/.test(EN['tr.howto.title']) && /BASH BATTLE/.test(RU['tr.howto.title']), 'how-to title carries the brand');
  // the wing segmented control is not in the command bar; ADDENDUM 22: no «End turn» in battle — the elixir bar takes its place
  assert.ok(!/S\.shopRow\.appendChild\(S\.elxW\)/.test(js) && !/S\.shopRow\.appendChild\(S\.endB\)/.test(js), 'owner: the 5 fighter cards fill the row (no elixir / End widget in it)');
  assert.ok(/S\.wallet = h\('button\.tr-wallet'[^\n]*S\.elxEl, S\.goldEl\)/.test(js) && /c\.appendChild\(S\.row1\); c\.appendChild\(S\.wallet\)/.test(js), 'the slim elixir + Казна line sits UNDER the cards');
  assert.ok(/\.tr-elxw\{[^}]*height:7px/.test(css) && /repeating-linear-gradient\(90deg[^)]*var\(--cap/.test(css) && /scaleX\(/.test(js), 'a thin elixir bar, one segment per elixir, filling by scaleX');
  assert.ok(/'tr-flanks'/.test(js) && /\.tr-flanks\.on\{ display:grid; \}/.test(css) && /\.tr-flanks\{[^}]*repeat\(3,/.test(css) && /c\.appendChild\(S\.flankRow\); c\.appendChild\(S\.row1\)/.test(js), 'the flank strip (3 thirds) right above the cards, shown once it has commands');
  assert.ok(!/function endTurn\(/.test(js) && !/kind: 'endTurn' \}\)\.events/.test(js.slice(0, js.indexOf('var ENG = {'))), 'no turn machinery on the screen (outside the engine adapter)');
  assert.ok(!/S\.wingRow/.test(js) && !/S\.row2 = /.test(js), 'no wing row / second row in the command bar');
  // ADDENDUM 17: the action-budget chip strip is gone — the budget reads on the board (spent figures dimmed)
  assert.ok(!/'tr-budget'/.test(js) && !/function buildBudget\(/.test(js) && !/\.tr-budget\{/.test(css), 'no budget chip strip');
  // ADDENDUM 21: no per-turn budget at all — no spent figures on the board
  assert.ok(!/G\.canAct\(rs, u\.id\)/.test(js) && !/classList\.toggle\('spent'/.test(js) && !/\.tr-u\.spent/.test(css), 'no spent / budget UI');
  // the shop offers the five BASH BATTLE unit types (cannon, archer, rider, grenadier — ADDENDUM 20 —, infantry) and no cart
  assert.ok(/var SHOP = \['cannon', 'archer', 'horse', 'grenadier', 'foot'\]/.test(js), 'shop types are cannon/archer/horse/grenadier/foot');
  // price-split buy tiles use the art buyTile
  assert.ok(/ART\(\)\.buyTile\(/.test(js), 'tiles render via A.buyTile (price-split)');
  assert.ok(/\.tr-tile\.bt /.test(css) && /\.tr-card\.bt /.test(css), 'price-split tile / card styles present');
  // status + fight: the token carries rank/wounded/defend, and the duel figure asks for the HP bar (o.fight)
  assert.ok(/o\.rank = TR\(\)\.rankOf/.test(js) && /o\.wounded = /.test(js) && /o\.defend = /.test(js), 'tokens carry rank/wounded/defend');
  // character card from the top, tap anywhere to close
  assert.ok(/tr-cc-top/.test(js) && /\.cc-layer\.tr-cc-top/.test(css), 'card slides in from the top');
  assert.ok(/addEventListener\('pointerdown', tapClose/.test(js), 'a single tap anywhere closes the card');
});

test('V8 HUD r4: top = ☰ + two General widgets (face, kills, Camp, elixir droplets) + the round; bottom = wallet strip + one widget row', () => {
  const js = read('js/ui-treasure.js'), css = read('css/treasure.css');
  // top: the General widgets with their face portraits and the engine kill counts; no gold / elixir pills up top any more
  assert.ok(/ART\(\)\.portrait\(/.test(js) && /'tr-gen-' \+ sd/.test(js) && /'tr-kills-' \+ sd/.test(js), 'General widgets with face + kills');
  assert.ok(/\.kills\) \|\| 0/.test(js) && /S\.ds\.stats \|\| rs\.stats/.test(js), 'kills read from the stats');
  assert.ok(!/tr-gold-top/.test(js) && !/S\.goldTop/.test(js), 'gold is not on top');
  assert.ok(/dropsSvg\(/.test(js) && /'tr-elixir-top'/.test(js), 'elixir droplets up top');
  // UI-FIXES #9: five BIG droplets, each worth 2 elixir (half-filled for an odd amount)
  const d = X.dropsSvg(3, 10);
  assert.equal((d.match(/class="tr-drop/g) || []).length, 5, 'five droplets for cap 10');
  assert.equal((d.match(/class="tr-drop full"/g) || []).length, 1, '3 elixir = one full droplet');
  assert.equal((d.match(/class="tr-drop half"/g) || []).length, 1, '… and one half droplet');
  assert.equal((X.dropsSvg(10, 10).match(/class="tr-drop full"/g) || []).length, 5, 'full purse = five full droplets');
  // the Generals' quips hang under their widgets
  assert.ok(/function genSay\(/.test(js) && /genSay\(gen, gt\)/.test(js) && /genSay\(FOE, t/.test(js), 'General quips anchored to the widgets');
  assert.ok(/\.tr-gsay\{/.test(css) && /\.tr-gen\{/.test(css), 'widgets + bubbles styled');
  // the message lane floats over the field, not over the top bar
  assert.ok(/\.tr8 > \.tr-coach, \.tr8 > \.tr-banner\{ top:calc\(var\(--tr-top, 58px\) \+ \(100% - var\(--tr-top, 58px\) - var\(--tr-cmd, 148px\)\)/.test(css), 'lane below the HUD');
  // bottom: the wallet strip (gold + elixir, opens the buy sheet) and the tiles drawn at their measured size
  assert.ok(/'tr-wallet'/.test(js) && /\.tr-wallet\{/.test(css), 'wallet strip');
  assert.ok(/function measureTiles\(/.test(js) && /S\.tileWH\.w/.test(js), 'buy tiles drawn at the real widget size');
  assert.ok(/grid-template-columns:repeat\(var\(--n, 5\), minmax\(0, 1fr\)\); gap/.test(css) && /S\.shopRow\.style\.setProperty\('--n', String\(SHOP\.length\)\)/.test(js), 'owner: every buy card (5 with the grenadier) across the full row');
});

test('UI-FIXES #3: every army\'s General has his own short voice for every battle event; bubbles lie over the top bar beside the face', () => {
  const L = require('../js/data-lines.js').lines;
  for (const a of Object.keys(K.CULTURE).concat(['_default'])) {
    for (const ev of L.TR_GEN_EVENTS) {
      const set = L.TR_GEN[a][ev];
      assert.ok(set && set.length >= 3, a + ' ' + ev);
      set.forEach(([en, ru]) => { assert.ok(en.length <= 50 && ru.length <= 46, a + ' ' + ev + ': ' + ru); assert.ok(!/[A-Za-z]/.test(ru), 'RU without Latin: ' + ru); });
    }
    assert.ok(L.trGen(a, 'start', 7, 'ru'));
  }
  const js = read('js/ui-treasure.js'), css = read('css/treasure.css');
  for (const ev of ['start', 'kill', 'loss', 'bigWon', 'bigLost', 'gold', 'ownGenFell', 'foeGenFell', 'clock']) assert.ok(js.includes("'" + ev + "'"), 'the screen voices ' + ev);
  assert.ok(/genSay\(ME, text, ms \|\| 3400, 2/.test(js), 'coach hints are spoken by your General');
  assert.ok(/\.tr-gsay\{ position:absolute; top:50%; left:46px;/.test(css), 'desktop: the bubble sits over the bar, beside the face');
  assert.ok(/-webkit-line-clamp:3/.test(css) && /max-width:min\(calc\(100% - 50px\)/.test(css), 'three short lines at most, inside its own widget (never over the clock)');
  // V2 polish (owner screenshots): on a phone the bubble covered the widget's chips → it hangs in its own lane under the widget,
  // clamped, two lines, and steps aside for a pill banner
  assert.ok(/\.tr8:not\(\.desk\) \.tr-gsay\{ top:calc\(100% \+ 5px\); left:2px; max-width:min\(calc\(100% \+ 34px\), 230px\)/.test(css), 'phone: under its widget, clamped');
  // cleanup: the bubble hangs below the points pill (which pokes 6 px under the medallion) and the medallion stacks above it
  assert.ok(/\.tr8:not\(\.desk\) \.tr-gsay\{ top:calc\(100% \+ 8px\); \}/.test(css) && /\.tr-gen-face\{ z-index:6; \}/.test(css), 'a quip never covers the score chip');
  assert.ok(/\.tr8:not\(\.desk\) \.tr-gsay \.tr-gsay-t\{ -webkit-line-clamp:2; \}/.test(css) && !/\.tr8\.lane-pill \.tr-gsay\.on\{ opacity:0; \}/.test(css), 'the pill banner no longer reaches the bubbles');
});

test('UI-FIXES #2/#6: the gun group carries ONE flag (the gunner\'s); the gunner has a linstock; the cannon tile frames the gun', () => {
  const A = require('../js/art-treasure.js').art8;
  assert.ok(!/tr8-headflag/.test(A.token({ type: 'cannon', side: 'p1', army: 'tokugawa', gunner: false })), 'no flag on a gun drawn without its gunner');
  assert.ok(/tr8-headflag/.test(A.token({ type: 'foot', side: 'p1', army: 'tokugawa', crewman: true })) && /tr8-linstock/.test(A.token({ type: 'foot', side: 'p1', crewman: true })), 'the gunner: flag + linstock');
  assert.ok(!/tr8-linstock/.test(A.token({ type: 'foot', side: 'p1' })), 'a plain footman has none');
  const g = TR.unit(mk(5), 'p1:G-L'); if (g) assert.equal(X.tokenOpts(g).crewman, true);
  const t = A.buyTile({ type: 'cannon', side: 'p1', army: 'tokugawa', name: 'X', gold: 8, elixir: 10, w: 68, h: 102 });
  const m = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(t);
  assert.ok(m && +m[3] * 38 >= 68 * 0.6, 'the gun spans ≥ 60 % of the tile width');
  assert.ok(/tr8-linstock/.test(t), 'the tile gunner holds his linstock');
});

/* ---------------------------------------------------------------- JUDGE §2.6 «Фланги»: the flank strip's pure helpers */
test('V8 flank UI 1: swipe mapping — up = attack (storm when already attacking), down = retreat, a short move = nothing (the fan)', () => {
  assert.equal(X.swipeCmd('hold', -40), 'attack');
  assert.equal(X.swipeCmd('attack', -40), 'storm');
  assert.equal(X.swipeCmd('storm', -40), 'attack');
  assert.equal(X.swipeCmd('attack', 40), 'retreat');
  assert.equal(X.swipeCmd('hold', 10), null); assert.equal(X.swipeCmd('hold', -10), null);
  assert.deepEqual(X.FLANK_CMDS, ['hold', 'attack', 'storm', 'bombard', 'retreat', 'capture', 'help'], 'the owner\'s five + ADDENDUM 27 capture / help');
  assert.deepEqual(X.MENU_CMDS, ['attack', 'storm', 'capture', 'hold', 'bombard', 'help', 'retreat'], 'ADDENDUM 27 A3: the menu in the owner\'s order');
});

test('V8 flank UI 2 (ADDENDUM 27 A3): the menu — a vertical list attached above the button (never over the cards), inside a 360 px screen for every third', () => {
  for (const W of [360, 390, 430]) {
    for (const base of [520, 300]) {
      const third = W / 3;
      for (let i = 0; i < 3; i++) {
        const cx = third * (i + 0.5), g = X.menuGeom(cx, base, W, 7);
        assert.ok(g.left >= 8 && g.left + g.width <= W - 8, W + ' ' + i + ' inside the screen: ' + g.left + '+' + g.width);
        assert.ok(g.bottom < base, 'the menu ends above the button (never over the cards)');
        assert.ok(g.top >= 0, 'room above: ' + g.top);
        assert.ok(g.itemH >= 34 && g.itemH <= 42, 'large items: ' + g.itemH);
        assert.equal(g.bottom - g.top, 7 * g.itemH + g.chipsH + 12, 'seven items + the chips row');
        assert.ok(cx >= g.left && cx <= g.left + g.width, 'attached to its button: the button centre lies under the menu');
      }
    }
  }
  assert.equal(X.menuGeom(195, 600, 390, 7).itemH, 42, 'a roomy phone: the full 42 px items');
  assert.equal(X.menuLabel('capture', 'L'), X.menuLabel('capture', 'R'));
  assert.notEqual(X.menuLabel('capture', 'C'), X.menuLabel('capture', 'L'), 'the centre takes the castle');
});

test('V8 flank UI 3: power per lane (own vs enemy, hp share), capture progress, double elixir', () => {
  const rs = mk(9);
  if (rs.phase === 'deploy') { TR.autoDeploy(rs, 'p1'); TR.autoDeploy(rs, 'p2'); TR.apply(rs, { kind: 'begin' }); }
  // the engine's TR.flankPower counts only the foes within reach of our front (FLANK power radius): at the start nobody is in
  // contact → foe 0, a big ratio; the UI passes it through
  for (const l of ['L', 'C', 'R']) {
    const p = X.flankPower(rs, 'p1', l);
    assert.ok(p.own > 0 && p.foe >= 0 && p.ratio > 0, l + ' our flank has power at the start');
    if (typeof TR.flankPower === 'function') { const e = TR.flankPower(rs, 'p1', l); assert.equal(p.own, e.own); assert.equal(p.foe, e.foe); }
  }
  // the fallback (no TR.flankPower): Σ type weight × hp share of everyone standing in the lane
  const G0 = Object.assign(ns('ru'), { treasure: Object.assign({}, TR, { flankPower: undefined }) });
  const XF = fresh('js/ui-treasure.js', 'treasureui', G0)._;
  for (const l of ['L', 'C', 'R']) { const p = XF.flankPower(rs, 'p1', l); assert.ok(p.own > 0 && p.foe > 0, l + ' both armies stand in every lane'); }
  const C0 = XF.flankPower(rs, 'p1', 'C');
  rs.units.filter(u => u.side === 'p2' && TR.laneOf(u.x) === 'C').forEach(u => { u.hp = 0; });
  const C1 = XF.flankPower(rs, 'p1', 'C');
  assert.equal(C1.foe, 0); assert.equal(C1.own, C0.own); assert.ok(C1.ratio > 5, 'no enemy left there = far ahead');
  assert.deepEqual(X.captureOf(rs, { id: 'w', capture: { side: 'p1', p: 0.4 } }), { side: 'p1', p: 0.4 });
  assert.equal(X.captureOf(rs, { id: 'e' }), null);
  assert.equal(X.captureOf(rs, { id: 'e', capture: { side: 'npc', p: 1 } }), null);
  const late = K.ELIXIR.late;
  try {
    delete K.ELIXIR.late;
    assert.equal(X.x2Of({}, 30000), false, 'no ELIXIR.late → never');
    assert.equal(X.x2Of({ elixirMul: 2 }, 200000), true, 'the engine\'s own flag wins');
    K.ELIXIR.late = { ms: 60000, mul: 2 };
    assert.equal(X.x2Of({}, 59000), true); assert.equal(X.x2Of({}, 61000), false); assert.equal(X.x2Of({}, 0), false);
  } finally { if (late === undefined) delete K.ELIXIR.late; else K.ELIXIR.late = late; }
});

test('V8 flank UI 4: feature detect — today\'s engine has no flank input; a stub with the §2.2 helpers is seen as the engine', () => {
  const rs = mk(9);
  const today = TR.check(rs, { kind: 'flank', side: 'p1', lane: 'C', cmd: 'hold' });
  if (today === 'input' || today === 'phase') {
    assert.equal(X.flankEngine(rs), false, 'TR.check(…{kind:"flank"}) is "input" / "phase" today');
    assert.equal(X.flankMode(rs), null, 'no engine and no voice emulation → no strip');
  }
  const UI2 = fresh('js/ui-treasure.js', 'treasureui', Object.assign(ns('ru'), { treasure: Object.assign({}, TR, { flankOf: () => ({ cmd: 'hold', line: 300, since: 0 }) }) }));
  assert.equal(UI2._.flankEngine(rs), true);
  assert.equal(UI2._.flankStateOf(rs, 'p1', 'L', {}).cmd, 'hold');
  const G3 = Object.assign(ns('ru'), { treasure: Object.assign({}, TR, { flankOf: undefined, FLANK_CMDS: undefined, check: (r, i) => (i.kind === 'flank' ? 'input' : TR.check(r, i)) }) });
  G3.voice = { flankPlan() { return { inputs: [] }; } };
  assert.equal(fresh('js/ui-treasure.js', 'treasureui', G3)._.flankMode(rs), 'emu', 'no engine flank → the voice executor\'s emulation');
});

test('V8 flank UI 5: strings — every flank / x2 / capture / helper key in EN + RU, RU without Latin letters, the owner\'s exact lines; icons for the 5 commands', () => {
  const keys = ['tr.flank.L', 'tr.flank.C', 'tr.flank.R', 'tr.flank.all', 'tr.flank.backQ', 'tr.flank.stormQ', 'tr.flank.coach', 'tr.flank.sel', 'tr.flank.tip', 'tr.flank.enemy',
    'tr.flank.personal', 'tr.flank.waver', 'tr.x2', 'tr.x2sub', 'tr.capture', 'tr.rally', 'tr.assist', 'tr.assist.on', 'tr.assist.off', 'tr.fortPts',
    // ADDENDUM 27: the menu, «На помощь», the flank mics
    'tr.flank.menu.storm', 'tr.flank.menu.capture', 'tr.flank.menu.captureC', 'tr.flank.say.captureC', 'tr.flank.helpTo', 'tr.flank.mic', 'tr.flank.micHint',
    'tr.flank.micOn', 'tr.flank.micFirst', 'tr.flank.tipV'];
  ['L', 'C', 'R', 'all'].forEach(l => keys.push('tr.flank.name.' + l));
  X.FLANK_CMDS.forEach(c => { keys.push('tr.flank.cmd.' + c, 'tr.flank.short.' + c, 'tr.flank.say.' + c); });
  for (const k of keys) {
    assert.ok(EN[k], 'EN ' + k); assert.ok(RU[k], 'RU ' + k);
    assert.ok(!/[A-Za-z]/.test(RU[k].replace(/\{\w+\}/g, '')), 'RU without Latin: ' + k + ' = ' + RU[k]);
    assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(RU[k] + EN[k]), 'no emoji: ' + k);
  }
  const t = (k, v) => { BASE.setLang('ru'); return BASE.t(k, v); };
  try {
    assert.deepEqual(['L', 'C', 'R'].map(l => t('tr.flank.' + l)), ['Левый фланг', 'Центр', 'Правый фланг']);   // ADDENDUM 27 A3
    assert.equal(t('tr.flank.all'), 'Все фланги');
    assert.deepEqual(X.FLANK_CMDS.map(c => t('tr.flank.cmd.' + c)), ['Держать линию', 'Атаковать', 'Штурм замка', 'Обстрел', 'Отступить', 'Захватить форт', 'На помощь']);
    // the menu reads exactly the owner's list (the centre: «Захватить замок»)
    assert.deepEqual(X.MENU_CMDS.map(c => X.menuLabel(c, 'L')), ['Атаковать', 'Штурм', 'Захватить форт', 'Держать линию', 'Обстрел', 'На помощь', 'Отступить']);
    assert.equal(X.menuLabel('capture', 'C'), 'Захватить замок');
    assert.equal(t('tr.flank.say.hold', { f: t('tr.flank.name.L') }), 'Левый фланг — держать линию!');
    assert.equal(t('tr.flank.say.storm', { f: t('tr.flank.name.C') }), 'Центр — на штурм!');
    assert.equal(t('tr.flank.waver', { f: t('tr.flank.name.R') }), 'Правый фланг дрогнул!');
    assert.equal(t('tr.x2'), 'Двойной эликсир'); assert.equal(t('tr.rally'), 'Знамя поднято!'); assert.equal(t('tr.assist'), 'Помощник');
  } finally { BASE.setLang('en'); }
  const A8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  X.FLANK_CMDS.forEach(c => { const s = A8.flankIcon(c, 20); assert.ok(/^<svg[^>]+viewBox="0 0 24 24"/.test(s) && /currentColor/.test(s), c); });
  assert.equal(A8.flankIcon('advance', 20), A8.flankIcon('attack', 20)); assert.equal(A8.flankIcon('nope'), '');
  const css = read('css/treasure.css');
  for (const c of ['.tr-flanks.on', '.tr-fl-bar', '.tr-fan-b', '.tr-fan-chip', '.tr-flb', '.tr-fle', '.tr-cap', '.tr-pp', '.tr-w-elx.x2', '.tr-mic-slot', '.tr-fan.tr-flm', '.tr-fl-mic[data-state="na"]']) assert.ok(css.includes(c), c);
});

test('V8 UI x2: «Двойной эликсир» lights only from the x2 event or the last minute, never from flankArrive', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../js/ui-treasure.js'), 'utf8');
  assert.ok(/else if \(e\.t === 'x2' \|\| e\.t === 'doubleElixir' \|\| e\.t === 'elixirLate'\) S\.x2Ev = true;/.test(src));
  assert.ok(!/\n\s*else S\.x2Ev = true;/.test(src), 'no catch-all that turns any flank event into double elixir');
});
