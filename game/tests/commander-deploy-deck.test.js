/* COMMANDER Batch E — the single-row cycling deploy tray (owner V12: «оставь один ряд, и чтобы видны были картинки, кого ты
 * деплоишь… после того, как войска задеплойены, на его место появляются ещё не задеплойенные, пока ты всех не отправишь в бой»).
 *
 * The screen's deploy hand has two shapes:
 *   • BASH BATTLE / plain V9 deploy — once past five group cards the tray WRAPS into two rows (.many9), every card at once.
 *   • COMMANDER deploy (S.meta.aib) — ONE card-deck row (.aib-deck) windowed to DECK_WIN=4 cards; placing a group drops its
 *     card and slides the next queued род-войск into the window, until all are on the field. The «Осталось: N» / has-more marker
 *     says more are queued behind the four.
 * These tests stand the real engine under the real screen (tests/dom-shim.js) and assert both shapes, the window cap, and the
 * cycling as groups are placed. Pure UI — no golden / determinism surface is touched. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const BASE = require('./load.js');
const SHIM = require('./dom-shim.js');
const TR = BASE.treasure;
const X8 = BASE.data.TREASURE_V8;
const ROOT = path.join(__dirname, '..');

const AREAS = () => [{ id: 'f1', kind: 'forest', x: 300, y: 560, r: 90 },
  { id: 'v1', kind: 'village', x: 110, y: 430, r: 55, owner: 'p1' }];

/** stand the real COMMANDER-less engine under the real screen; `aib` decides the deploy shape (plain V9 vs COMMANDER one-row). */
function mount(o) {
  o = o || {};
  const v9was = X8.V9;
  X8.V9 = Object.assign({}, v9was, { on: true });
  const dom = SHIM.install({ width: 390, height: 844 });
  const rect0 = dom.document._rect;
  dom.document._rect = (el) => (el._cls().indexOf('tr-box') >= 0 ? { left: 6, top: 60, width: 378, height: 600 } : rect0(el));
  const G = Object.assign({}, BASE);
  G.treasure = TR;
  G.art8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  G.lines = require(path.join(ROOT, 'js/data-lines.js')).lines;
  try { G.aibattle = require(path.join(ROOT, 'js/aibattle.js')).aibattle; } catch (e) { /* COMMANDER module optional for the deck shape */ }
  G.app = { settings: {}, progress: { hints: { treasureHowto2: true, treasureHowto: true, tr9ctl: 9 } }, sound() {}, haptic() {},
    reducedMotion: () => true, speed: () => 'instant', saveProgress() {}, go() {} };
  G.ui = { h: SHIM.h, T: (k, v) => { BASE.setLang('ru'); return BASE.t(k, v); }, lang: () => 'ru', icon: () => SHIM.h('i') };
  G.match = { finishTreasure() {}, startAiBattle() {} };
  const p = require.resolve(path.join(ROOT, 'js/ui-treasure.js')), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = G;
  let UI;
  try { UI = require(p).treasureui; } finally { if (keep) require.cache[p] = keep; else delete require.cache[p]; if (gWas === undefined) delete global.BC; else global.BC = gWas; }
  const X = UI._, clock = { t: 1000 };
  X.setClock(() => clock.t);
  const rs = TR.create({ seed: o.seed || 7, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: true });
  rs.areas = AREAS();
  rs.res = { p1: { gold: 7 }, p2: { gold: 5 } };
  rs.elixir = { p1: 6, p2: 4 };
  const el = dom.document.createElement('div'); dom.document.body.appendChild(el);
  // COMMANDER selects the deck shape through S.meta.aib. We mount PLAIN (so the full aib chrome build — rail / radial / spells /
  // generals — never runs under the shim), then flip the flag and re-render: aibDeploy() keys only on meta.aib + phase, and the
  // ground / token / plan renders never read S.aib, so the one-row deck is exercised without the live-battle chrome.
  UI.screen.mount(el, { rs, meta: { opponent: 'veteran' } });
  const S = X.S();
  if (o.aib) { S.meta.aib = true; X.renderAll(true); }
  return { UI, X, V: X.v9, S, rs, dom, el, clock,
    rerender() { X.renderAll(true); },
    row: () => el.querySelector('[data-testid="tr-hand"]') || S.handRow,
    tiles: () => [...(S.handRow.querySelectorAll ? S.handRow.querySelectorAll('.tr-htile') : [])],
    window9: () => [...S.handRow.querySelectorAll('.tr-htile')].map(b => b.getAttribute('data-unit')),
    done() { try { UI.screen.unmount(); } finally { X.setClock(null); dom.restore(); X8.V9 = v9was; } } };
}

test('deck 1: plain V9 deploy keeps the two-row wrap (.many9) past five cards — never the COMMANDER one-row deck', () => {
  const M = mount({ aib: false });
  try {
    assert.equal(M.S.phase, 'deploy');
    const types = M.X.handTypes(M.X.hand());
    assert.ok(types.length >= 6, 'the tokugawa deploy offers six+ group cards (' + types.length + ')');
    const row = M.S.handRow;
    assert.ok(!row.classList.contains('aib-deck'), 'no COMMANDER deck outside aib');
    assert.ok(row.classList.contains('many9'), 'plain V9 wraps into two rows past five cards');
    assert.ok(!row.classList.contains('has-more'), 'the wrap shows every card, so nothing is queued behind');
    assert.equal(M.tiles().length, types.length, 'every group card is on screen in the wrap');
  } finally { M.done(); }
});

test('deck 2: COMMANDER deploy is ONE row (.aib-deck, no .many9) windowed to four cards with a has-more marker', () => {
  const M = mount({ aib: true });
  try {
    assert.equal(M.S.phase, 'deploy');
    assert.ok(M.X.aibDeploy ? M.X.aibDeploy() : true);
    const row = M.S.handRow;
    assert.ok(row.classList.contains('aib-deck'), 'the COMMANDER one-row deck');
    assert.ok(!row.classList.contains('many9'), 'never the two-row wrap in COMMANDER');
    assert.equal(M.tiles().length, 4, 'exactly four cards visible (DECK_WIN)');
    const all = M.X.handTypes(M.X.hand()).filter(t => (M.X.hand()[t] | 0) > 0);
    assert.ok(all.length > 4, 'six+ types remain, so more are queued');
    assert.ok(row.classList.contains('has-more'), 'the has-more marker: queued cards behind the four');
    // the window is the FIRST four of the queue
    assert.deepEqual(M.window9(), all.slice(0, 4), 'the four shown are the front of the queue');
  } finally { M.done(); }
});

test('deck 3: placing a group drops its card and slides the next queued род-войск in — the row stays min(remaining, 4)', () => {
  const M = mount({ aib: true });
  try {
    const field = { x: 150, y: 700 };                                   // a point on p1's half
    const seen = new Set();
    let steps = 0, guard = 0;
    const queueBefore = M.window9().slice();
    assert.equal(queueBefore.length, 4);
    // place the front group; a queued type must take its place and the dropped type must leave the window
    const dropped = queueBefore[0];
    const r = M.V.dropGroup(dropped, field.x, field.y);
    assert.ok(r && r.ok !== false, 'the group was placed');
    M.rerender();
    const after = M.window9();
    assert.ok(after.indexOf(dropped) < 0, 'the placed род-войск left the window');
    assert.equal(after.length, 4, 'a queued card slid in — still four shown (five+ remain)');
    const slidIn = after.filter(t => queueBefore.indexOf(t) < 0);
    assert.equal(slidIn.length, 1, 'exactly one new type slid into the window');
    // keep placing the front group until the queue runs down; the window must always be min(remaining, 4) and only ever shrink past four
    while (M.window9().length && guard++ < 20) {
      const t = M.window9()[0];
      const before = M.window9().length;
      const remainBefore = M.X.handTypes(M.X.hand()).filter(x => (M.X.hand()[x] | 0) > 0).length;
      M.V.dropGroup(t, field.x + (steps % 3) * 40, field.y - (steps % 2) * 30);
      M.rerender();
      steps++;
      const remain = M.X.handTypes(M.X.hand()).filter(x => (M.X.hand()[x] | 0) > 0).length;
      assert.equal(M.window9().length, Math.min(remain, 4), 'the window is always min(remaining, 4)');
      assert.ok(M.window9().indexOf(t) < 0, 'the just-placed type is gone from the window');
      assert.equal(M.S.handRow.classList.contains('has-more'), remain > 4, 'has-more tracks whether any are still queued');
    }
    assert.equal(M.window9().length, 0, 'every group reached the field — the deck empties');
    assert.ok(!M.S.handRow.classList.contains('has-more'), 'nothing queued once the deck is empty');
  } finally { M.done(); }
});

test('deck 4: a long род-войск caption is width-fit (textLength), not clipped, on the deploy card art', () => {
  // the buy-tile name squeezes to the tile when it would overrun — the card art the deck draws (handTileHtml → art8.buyTile)
  const art = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  const longName = 'Боевой монах';
  const svg = art.buyTile({ type: 'shield', side: 'p1', army: 'tokugawa', name: longName, label: longName, gold: '', elixir: null, w: 82, h: 95 });
  assert.ok(svg.indexOf(longName) >= 0 || svg.indexOf('&#') >= 0, 'the name is drawn');
  assert.ok(/textLength=/.test(svg), 'a long caption is width-capped so it fits the narrow card instead of clipping');
  // a short caption is NOT force-fit (keeps natural metrics)
  const short = art.buyTile({ type: 'foot', side: 'p1', army: 'tokugawa', name: 'Пехота', label: 'Пехота', gold: '', elixir: null, w: 82, h: 95 });
  assert.ok(!/textLength=/.test(short), 'a short caption keeps its natural width');
});
