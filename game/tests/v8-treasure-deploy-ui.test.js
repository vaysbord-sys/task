/* V8 «Сокровища» / BASH BATTLE on the screen (js/ui-treasure.js, mounted over a tiny fake DOM, tests/dom-shim.js):
 * the deployment (ADDENDUM 18 / 21: the hand of free widgets, tap a widget then a cell, move / take back a figure, the lanes, the
 * hidden enemy behind the veil, «В бой!» only with the whole army placed, no countdown), the REAL-TIME battle (ADDENDUM 22: the
 * loop ticks the engine with the real dt, paused while hidden or under the menu; the 5:00 clock → timeUp → points; no turn timer,
 * no End widget — the elixir bar; the cards dragged onto your rows → buy at a cell; the dice on the field; drag commands and box
 * squads → engine inputs), the points on the General widgets and the results breakdown (js/ui-screens.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const BASE = require('./load.js');
const SHIM = require('./dom-shim.js');
const TR = BASE.treasure;
const ROOT = path.join(__dirname, '..');

function fresh(file, key, BCns) {
  const p = require.resolve(path.join(ROOT, file)), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns;
  try { return require(p)[key]; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
function ns(lang, log, o) {
  o = o || {};
  const G = Object.assign({}, BASE);
  if (o.tr) G.treasure = o.tr;                                         // an engine spy / a real-time engine stand-in
  if (o.ai) { G.ai = Object.assign({}, BASE.ai, { treasure: o.ai }); G.aitreasure = o.ai; }
  G.art8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  G.lines = require(path.join(ROOT, 'js/data-lines.js')).lines;
  G.app = { settings: {}, progress: { hints: { treasureHowto2: true, treasureHowto: true } }, sound() {}, haptic() {},
    toast(t) { log.toasts.push(t); }, reducedMotion: () => true, speed: () => 'instant', saveProgress() {}, go(r) { log.go.push(r); } };
  G.ui = { h: SHIM.h, T: (k, v) => { BASE.setLang(lang); return BASE.t(k, v); }, lang: () => lang, icon: () => SHIM.h('i') };
  G.match = { finishTreasure(rs) { log.finished.push(rs.over); } };
  return G;
}
function mount(o) {
  o = o || {};
  const dom = SHIM.install({ width: o.w || 390, height: o.h || 844 });
  const log = { toasts: [], go: [], finished: [] };
  const UI = fresh('js/ui-treasure.js', 'treasureui', ns(o.lang || 'ru', log, o));
  const X = UI._;
  let t = 1000; X.setClock(() => t);
  const rs = TR.create({ seed: o.seed || 7, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: o.deploy !== false });
  const el = dom.document.createElement('div'); dom.document.body.appendChild(el);
  UI.screen.mount(el, { rs, meta: { opponent: 'veteran' } });
  const S = X.S();
  // every line the message lane shows (toasts, banners, hints) lands in log.toasts
  let now0 = S.laneNow;
  Object.defineProperty(S, 'laneNow', { configurable: true, enumerable: true, get: () => now0, set: (v) => { now0 = v; if (v && v.text) log.toasts.push(v.text); } });
  return { UI, X, S, rs, dom, log, el, clock: { add(ms) { t += ms; X.tick(); }, now: () => t },
    q: (sel) => el.querySelector(sel), done() { try { UI.screen.unmount(); } finally { X.setClock(null); dom.restore(); } } };
}
const left = (hd) => Object.keys(hd).reduce((n, k) => n + (hd[k] | 0), 0);
const tick = () => new Promise(r => setTimeout(r, 0));
async function settle(M, ms) { const end = Date.now() + (ms || 3000); while (Date.now() < end) { await new Promise(r => setTimeout(r, 15)); if (M.S.phase === 'live' || M.S.phase === 'over') return; } }

test('V8 deploy UI 1: the match opens in the deployment — free hand widgets per type, «В бой!» waiting for the whole army (no countdown, no «Как обычно»), the veil, the cells', () => {
  const M = mount();
  try {
    assert.equal(M.rs.phase, 'deploy'); assert.equal(M.S.phase, 'deploy');
    const hd = M.X.hand(), types = M.X.handTypes(hd);
    assert.ok(types.length >= 4, 'one widget per type in the hand');
    assert.deepEqual(types.filter(t => ['cannon', 'archer', 'horse', 'foot', 'grenadier'].indexOf(t) >= 0).length, types.length, 'only the shop types');
    assert.ok(types.indexOf('grenadier') >= 0, 'the grenadiers are dealt too (ADDENDUM 20)');
    for (const t of types) {
      const b = M.q('[data-testid="tr-hand-' + t + '"]'); assert.ok(b, 'widget ' + t);
      assert.equal(M.q('[data-testid="tr-hand-n-' + t + '"]').textContent, '×' + hd[t]);
      assert.equal(b.querySelector('.tr-hand-free').textContent, 'бесплатно');
    }
    assert.ok(M.q('[data-testid="tr-cmd"]').classList.contains('deploy'));
    const end = M.q('[data-testid="tr-end"]') || M.S.endB;
    assert.ok(end.classList.contains('go')); assert.ok(end.textContent.indexOf('В бой!') >= 0);
    // ADDENDUM 21: no «Как обычно», no 30 s ring — the chip counts the figures still to place; «В бой!» waits, with the hint
    assert.ok(!M.q('[data-testid="tr-dep-auto"]'), 'no «Как обычно» chip');
    assert.ok(!M.el.querySelector('.tr-ring'), 'no countdown ring');
    assert.equal(M.q('[data-testid="tr-dep-left"]').textContent, String(left(hd)), 'the chip counts what is left to place');
    assert.ok(end.classList.contains('wait') && end.getAttribute('aria-disabled') === 'true', '«В бой!» is disabled while the hand is not empty');
    assert.equal(M.q('[data-testid="tr-end-sub"]').textContent, 'Расставь всё войско');
    const veil = M.q('[data-testid="tr-veil"]'); assert.ok(veil && veil.classList.contains('on'));
    assert.ok(veil.textContent.indexOf('Противник расставляет войска') === 0);
    // the enemy deployed at once, hidden: placed in the engine, not drawn
    assert.ok(M.rs.units.filter(u => u.side === 'p2').every(u => u.placed !== false), 'the AI deployed');
    assert.ok(!Object.keys(M.S.dom).some(id => M.S.dom[id].e.side === 'p2'), 'no enemy figure on screen');
    const dep = M.q('[data-testid="tr-dep"]'); assert.ok(dep.classList.contains('on'));
    assert.ok(/tr-cell free/.test(dep.innerHTML) && /tr-dep-dim/.test(dep.innerHTML), 'free cells lit, the rest dimmed');
    assert.equal(M.X.paused(), false);
  } finally { M.done(); }
});

test('V8 deploy UI 2: tap a widget then a cell places a figure; a bad cell is refused with a reason; a figure moves and goes back to the hand; a widget at 0 is grey', () => {
  const M = mount();
  try {
    const hd0 = M.X.hand(), n0 = left(hd0);
    const cells = TR.deployCells(M.rs, 'p1'), free = cells.filter(c => c.free);
    M.X.handTap('horse'); assert.equal(M.S.dep.sel, 'horse');
    assert.equal(M.S.handB.horse.getAttribute('aria-pressed'), 'true');
    M.X.cellTap(free[0].x, free[0].y);
    const hd1 = M.X.hand();
    assert.equal(hd1.horse, hd0.horse - 1, 'one rider left the hand'); assert.equal(left(hd1), n0 - 1);
    const horse = M.rs.units.find(u => u.side === 'p1' && u.type === 'horse' && u.placed !== false);
    assert.deepEqual([horse.x, horse.y], [free[0].x, free[0].y]);
    assert.ok(M.S.dom[horse.id], 'the figure is drawn on its cell');
    assert.equal(M.q('[data-testid="tr-hand-n-horse"]').textContent, '×' + hd1.horse);
    // the enemy half is not your zone: refused, with the engine's reason
    M.X.handTap('foot'); const before = left(M.X.hand());
    M.X.cellTap(300, 700);
    assert.equal(left(M.X.hand()), before, 'nothing placed'); assert.ok(M.log.toasts.length >= 1, 'the reason shows');
    assert.ok(M.S.handB.foot.classList.contains('nope'), 'the widget shakes');
    // a taken cell
    const r = M.X.place(M.rs.units.find(u => u.side === 'p1' && u.type === 'foot' && u.placed === false).id, free[0].x, free[0].y);
    assert.equal(r.ok, false); assert.equal(r.why, 'taken');
    // move the rider: tap it, tap another cell
    M.X.unitTap(horse.id); assert.equal(M.S.dep.pick, horse.id);
    M.X.cellTap(free[1].x, free[1].y);
    assert.deepEqual([horse.x, horse.y], [free[1].x, free[1].y], 'moved'); assert.equal(left(M.X.hand()), n0 - 1);
    // back to the hand
    M.X.unplace(horse.id); assert.equal(M.X.hand().horse, hd0.horse);
    // empty a type: its widget greys and refuses
    let id; while ((id = (M.rs.units.find(u => u.side === 'p1' && u.type === 'horse' && u.placed === false) || {}).id)) {
      const c = TR.deployCells(M.rs, 'p1').find(c => c.free && TR.check(M.rs, { kind: 'place', side: 'p1', id, x: c.x, y: c.y }) == null);
      assert.ok(c); M.X.place(id, c.x, c.y);
    }
    assert.equal(M.X.hand().horse | 0, 0);
    assert.ok(M.S.handB.horse.classList.contains('off'), 'grey at 0');
    M.S.handB.horse.classList.remove('nope'); M.X.handTap('horse');
    assert.equal(M.S.dep.sel, null, 'nothing to pick'); assert.ok(M.S.handB.horse.classList.contains('nope'), 'the empty widget shakes');
  } finally { M.done(); }
});

test('V8 deploy UI 3: a custom formation (all riders on the left flank) survives «В бой!»; «Как обычно» sets the standard lineup', async () => {
  const M = mount();
  try {
    M.X.auto();
    assert.equal(left(M.X.hand()), 0, '«Как обычно» places everyone');
    assert.ok(M.S.endB.classList.contains('ready'), '«В бой!» glows');
    assert.equal(M.q('[data-testid="tr-dep-count"]').textContent, BASE.i18n.DICT.ru['tr.dep.all'], '«all placed» in the strip');
    // re-do the riders on the left
    const riders = M.rs.units.filter(u => u.side === 'p1' && u.type === 'horse');
    riders.forEach(u => M.X.unplace(u.id));
    const leftCells = () => TR.deployCells(M.rs, 'p1').filter(c => c.free && c.x < 300).sort((a, b) => a.x - b.x || b.y - a.y);
    riders.forEach(u => { const c = leftCells()[0]; const r = M.X.place(u.id, c.x, c.y); assert.ok(r && r.ok, 'rider placed'); });
    const at = riders.map(u => [u.x, u.y]);
    assert.ok(riders.every(u => u.x < 300), 'all riders on the left');
    await M.X.go();
    assert.equal(M.rs.phase, 'plan', 'beginBattle'); assert.equal(M.S.phase, 'live', 'the live battle');
    assert.deepEqual(riders.map(u => [u.x, u.y]), at, 'the formation kept');
    assert.ok(!M.q('[data-testid="tr-veil"]'), 'the veil is gone');
    assert.ok(Object.keys(M.S.dom).some(id => M.S.dom[id].e.side === 'p2'), 'the enemy army revealed');
    assert.ok(!M.q('[data-testid="tr-cmd"]').classList.contains('deploy'), 'the shop is back');
    assert.ok(M.q('[data-testid="tr-clock"]'), 'the battle clock replaces the countdown');
    assert.equal(M.q('[data-testid="tr-clock"]').textContent, '5:00');
    // the formation still reads as the player's rows (homeOut keeps own-zone cells)
    for (const u of riders) assert.ok(M.X.onCell({ x: u.x, y: u.y, side: 'p1' }), 'a rider on its cell centre');
  } finally { M.done(); }
});

test('V8 deploy UI 4 (ADDENDUM 21): no deployment time limit and no auto deploy — «В бой!» starts the battle only with the whole hand placed', async () => {
  const M = mount();
  try {
    const n0 = left(M.X.hand());
    assert.ok(n0 > 0);
    for (let i = 0; i < 90; i++) M.clock.add(1000);                  // 90 s of the real ticker: nothing happens by itself
    assert.equal(M.rs.phase, 'deploy', 'no countdown: still deploying'); assert.equal(M.S.phase, 'deploy');
    assert.equal(left(M.X.hand()), n0, 'nothing placed automatically');
    assert.equal(TR.canBuy(M.rs, 'p1', 'foot'), 'phase', 'the engine sells nothing while deploying');
    // «В бой!» with cards left: refused, the hint shows, the hand shakes
    M.log.toasts.length = 0;
    await M.X.go();
    assert.equal(M.rs.phase, 'deploy', '«В бой!» refused with cards in the hand');
    assert.ok(M.log.toasts.indexOf('Расставь всё войско') >= 0, 'the reason shows');
    M.S.endB.click();
    assert.equal(M.rs.phase, 'deploy', 'a tap on the waiting button does not start either');
    // place every card (one by one through the deploy handlers): the button lights, then starts the battle
    let id;
    while ((id = (M.rs.units.find(u => u.side === 'p1' && u.placed === false && u.type !== 'gunner') || {}).id)) {
      const c = TR.deployCells(M.rs, 'p1').find(c => c.free && TR.check(M.rs, { kind: 'place', side: 'p1', id, x: c.x, y: c.y }) == null);
      assert.ok(c, 'a free cell for ' + id); M.X.place(id, c.x, c.y);
    }
    assert.equal(left(M.X.hand()), 0);
    assert.ok(!M.S.endB.classList.contains('wait') && M.S.endB.getAttribute('aria-disabled') === 'false', '«В бой!» lit');
    assert.ok(M.S.endB.classList.contains('ready'), 'and glowing');
    assert.equal(M.q('[data-testid="tr-end-sub"]').textContent, '');
    await M.X.go();
    assert.notEqual(M.rs.phase, 'deploy', 'beginBattle');
    await settle(M);
    assert.equal(M.S.phase, 'live');
  } finally { M.done(); }
});

test('V8 deploy UI 5 (ADDENDUM 21): the three lanes on the deploy rows — bands, labels, chevrons; a placed figure shows its lane arrow', () => {
  const M = mount();
  try {
    const dep = M.q('[data-testid="tr-dep"]');
    for (const w of ['L', 'C', 'R']) {
      assert.ok(new RegExp('tr-lane-band lane-' + w).test(dep.innerHTML), 'band ' + w);
      assert.ok(new RegExp('tr-lane-chev lane-' + w).test(dep.innerHTML), 'chevrons ' + w);
    }
    assert.ok(/data-testid="tr-lane-L"[^>]*>Левый фланг</.test(dep.innerHTML), 'RU left flank label');
    assert.ok(/data-testid="tr-lane-C"[^>]*>Центр</.test(dep.innerHTML), 'RU centre label');
    assert.ok(/data-testid="tr-lane-R"[^>]*>Правый фланг</.test(dep.innerHTML), 'RU right flank label');
    assert.equal(M.X.laneOf(100), 'L'); assert.equal(M.X.laneOf(199), 'L'); assert.equal(M.X.laneOf(200), 'C');
    assert.equal(M.X.laneOf(400), 'C'); assert.equal(M.X.laneOf(401), 'R'); assert.equal(M.X.laneOf(550), 'R');
    // a figure placed on each flank carries the arrow of its lane
    const free = TR.deployCells(M.rs, 'p1').filter(c => c.free);
    const picks = { L: free.find(c => c.x < 200), C: free.find(c => c.x >= 200 && c.x <= 400), R: free.find(c => c.x > 400) };
    const foot = M.rs.units.filter(u => u.side === 'p1' && u.type === 'foot' && u.placed === false);
    ['L', 'C', 'R'].forEach((w, i) => {
      const u = foot[i], c = picks[w]; assert.ok(u && c, 'a footman and a ' + w + ' cell');
      const r = M.X.place(u.id, c.x, c.y); assert.ok(r && r.ok, 'placed ' + r.why);
      const ar = M.q('[data-testid="tr-lane-ar-' + u.id + '"]');
      assert.ok(ar && ar.classList.contains('lane-' + w), u.id + ' arrow up the ' + w + ' lane');
      assert.equal(M.S.dom[u.id].el.dataset.lane, w);
    });
    // no lane arrows once the battle starts
    M.X.auto();
    return M.X.go().then(() => settle(M)).then(() => {
      assert.ok(!M.el.querySelector('.tr-lane-ar'), 'arrows only while deploying');
      assert.ok(!M.el.querySelector('.tr-lane-l'), 'lane labels only while deploying');
    }).finally(() => M.done());
  } catch (e) { M.done(); throw e; }
});

test('V8 live UI 1 (ADDENDUM 22): real time — no turn timer, no End widget; the 5:00 runs and pauses while hidden or under the menu', async () => {
  const M = mount({ deploy: false });
  try {
    assert.equal(M.S.phase, 'live'); assert.ok(M.S.raf, 'the requestAnimationFrame loop runs');
    assert.equal(M.S.clk.turn, undefined, 'no turn timer');
    assert.ok(!M.q('[data-testid="tr-shop"] [data-testid="tr-end"]'), 'no «End turn» widget in battle');
    assert.ok(M.q('[data-testid="tr-shop"] [data-testid="tr-elxw"]'), 'the elixir bar in its place');
    assert.ok(!M.q('.tr-end-bar.on'), 'no turn bar');
    assert.ok(!M.q('.tr-turn-w'), 'no «whose turn» line under the clock');
    M.clock.add(800); M.clock.add(800);
    assert.ok(M.S.clk.match <= 300000 - 1600, 'the 5:00 runs: ' + M.S.clk.match);
    // hidden app: no time passes
    M.dom.setHidden(true); const m0 = M.S.clk.match;
    for (let i = 0; i < 30; i++) M.clock.add(1000);
    assert.equal(M.S.clk.match, m0, 'paused while hidden'); assert.equal(M.X.paused(), true);
    M.dom.setHidden(false); assert.equal(M.X.paused(), false);
    // the menu (a .layer sheet) pauses too; the buy sheet does not
    const lay = M.dom.document.createElement('div'); lay.className = 'layer'; M.dom.document.body.appendChild(lay);
    assert.equal(M.X.paused(), true);
    const m1 = M.S.clk.match; M.clock.add(1000); assert.equal(M.S.clk.match, m1, 'paused under the menu');
    lay.className = 'layer tr-buy-sheet'; assert.equal(M.X.paused(), false); lay.remove();
    assert.equal(M.X.UIK().animMul, 0.5, 'every animation plays twice as fast');
    for (const k of ['tr.coach.card', 'tr.cmd.hold', 'tr.cmd.holdLeft', 'tr.coach.shop']) {
      const ru = BASE.i18n.DICT.ru[k]; assert.ok(ru && BASE.i18n.DICT.en[k], k);
      assert.ok(!/[A-Za-z]/.test(ru.replace(/\{[a-zA-Z]+\}/g, '')), 'RU without Latin: ' + k);
    }
  } finally { M.done(); }
});

test('V8 live UI 2 (ADDENDUM 22): the loop ticks the engine with the real dt (big gaps clamped), never while hidden; the enemy thinks on its own', async () => {
  const steps = [], seen = [];
  const tr = Object.assign({}, TR, { step(rs, ms) { steps.push(ms); return []; } });
  const M = mount({ deploy: false, tr, ai: { think(rs, side) { seen.push(side); return []; } } });
  try {
    assert.equal(M.S.rt, true, 'a real-time engine is detected (step)');
    M.clock.add(100);
    assert.deepEqual(steps, [100], 'tick called with the frame dt');
    M.clock.add(10); assert.equal(steps.length, 1, 'tiny slices accumulate');
    M.clock.add(30); assert.equal(steps[1], 40, 'then go in one tick');
    M.clock.add(5000); assert.ok(steps[2] <= M.X.RT0.maxTickMs, 'a long gap is clamped: ' + steps[2]);
    M.dom.setHidden(true); const n = steps.length;
    for (let i = 0; i < 10; i++) M.clock.add(500);
    assert.equal(steps.length, n, 'no tick while hidden');
    M.dom.setHidden(false);
    for (let i = 0; i < 4; i++) M.clock.add(500);
    assert.ok(seen.length >= 1 && seen.every(s => s === 'p2'), 'the enemy decides in real time (AI.think)');
    // the frames themselves drive it: a frame with time passed ticks
    const k = steps.length; M.clock.now(); await new Promise(r => setTimeout(r, 5));
    assert.equal(steps.length, k, 'no time passed, no tick');
  } finally { M.done(); }
});

test('V8 live UI 3 (ADDENDUM 22): the 5:00 battle clock (mm:ss, red in the last 30 s) at 0 → timeUp → the end of match by points', async () => {
  const M = mount({ deploy: false });
  try {
    const chip = () => M.q('[data-testid="tr-clock"]');
    assert.equal(chip().textContent, '5:00');
    M.S.clk.match = 31000; M.X.advance(500);
    assert.equal(chip().textContent, '0:31'); assert.ok(!M.q('.tr-turn').classList.contains('late'));
    M.X.advance(1000);
    assert.equal(chip().textContent, '0:30'); assert.ok(M.q('.tr-turn').classList.contains('late'), 'red in the last 30 s');
    if (!M.rs.over) M.X.advance(14000);
    if (!M.rs.over) M.X.advance(14000);
    if (!M.rs.over) { assert.ok(M.S.clk.match <= 2000); M.X.advance(5000); }
    assert.ok(M.rs.over, 'timeUp ends the match');
    if (M.S.clk.match === 0) { assert.equal(M.rs.over.reason === 'time' || M.rs.over.reason === 'draw', true); assert.ok(M.rs.over.score && M.rs.over.score.p1 && M.rs.over.score.p2, 'the score travels with the result'); }
    assert.equal(M.S.phase, 'over');
    await new Promise(r => setTimeout(r, 300));
    assert.equal(M.log.finished.length, 1, 'the normal end-of-match flow (finishTreasure)');
  } finally { M.done(); }
});

test('V8 live UI 4 (ADDENDUM 22): a card dragged onto your rows lights the zone and buys there ({kind:buy, unit, pay, x, y}); tap card + tap cell works too', () => {
  const inputs = [];
  const tr = Object.assign({}, TR, { apply(rs, inp) { if (inp && inp.kind === 'buy') inputs.push(inp); return TR.apply(rs, inp); } });
  const M = mount({ deploy: false, tr });
  try {
    M.rs.purse.p1 = 99; M.S.ds = TR.clone(M.rs); M.X.renderAll();
    const tile = M.q('[data-testid="tr-buy-foot"]'); assert.ok(tile);
    const c = TR.deployCells(M.rs, 'p1').filter(c => c.free).sort((a, b) => b.y - a.y)[0]; assert.ok(c, 'a free cell');
    const p = M.X.px(c.x, c.y), lift = 40, top = 60;
    tile.dispatchEvent({ type: 'pointerdown', clientX: 100, clientY: 780, pointerId: 3, pointerType: 'touch', bubbles: true });
    M.dom.document.dispatchEvent({ type: 'pointermove', clientX: 120, clientY: 700, pointerId: 3 });
    M.dom.document.dispatchEvent({ type: 'pointermove', clientX: p.x, clientY: p.y + top + lift, pointerId: 3 });
    const dep = M.q('[data-testid="tr-dep"]');
    assert.ok(dep.classList.contains('on') && dep.classList.contains('zone'), 'the deploy zone lights while the card is held');
    assert.ok(!dep.classList.contains('broke'), 'green: you can pay for it');
    assert.ok(/tr-cell hover ok/.test(dep.innerHTML), 'the cell under the finger shows green');
    M.dom.document.dispatchEvent({ type: 'pointerup', clientX: p.x, clientY: p.y + top + lift, pointerId: 3 });
    assert.equal(inputs.length, 1, 'one buy');
    assert.equal(inputs[0].unit, 'foot'); assert.equal(inputs[0].x, c.x); assert.equal(inputs[0].y, c.y); assert.ok(inputs[0].pay);
    assert.ok(!dep.classList.contains('on'), 'the zone goes dark after the drop');
    // tap the card, then tap a cell
    M.rs.purse.p1 = 99; M.S.ds = TR.clone(M.rs); M.X.renderAll();
    M.X.tapTile('archer');
    assert.equal(M.S.buySel, 'archer'); assert.equal(M.q('[data-testid="tr-buy-archer"]').getAttribute('aria-pressed'), 'true');
    assert.ok(dep.classList.contains('armed'), 'the zone waits for the square');
    const c2 = TR.deployCells(M.rs, 'p1').filter(c => c.free).sort((a, b) => a.x - b.x)[0];
    M.X.tapGround(c2.x, c2.y);
    assert.equal(inputs.length, 2); assert.equal(inputs[1].unit, 'archer'); assert.equal(inputs[1].x, c2.x); assert.equal(inputs[1].y, c2.y);
    assert.equal(M.S.buySel, null);
    // a tap outside your rows puts the card down
    M.X.tapTile('foot'); M.X.tapGround(300, 500);
    assert.equal(M.S.buySel, null); assert.equal(inputs.length, 2, 'no buy off your rows');
    // a card you cannot pay for: refused with the reason, nothing armed
    M.rs.purse.p1 = 0; M.rs.elixir.p1 = 0; M.S.ds = TR.clone(M.rs); M.X.renderAll();
    M.X.tapTile('cannon');
    assert.equal(M.S.buySel, null); assert.ok(M.q('[data-testid="tr-buy-cannon"]').classList.contains('nope'), 'the card shakes: not affordable');
  } finally { M.done(); }
});

test('V8 live UI 5 (ADDENDUM 21/22): the dice roll on the field beside each fighter (non-blocking, several at once); the winner glows, the loser dims', async () => {
  const M = mount({ deploy: false });
  try {
    const a = M.rs.units.find(u => u.side === 'p1' && u.type === 'foot'), b = M.rs.units.find(u => u.side === 'p2' && u.type === 'foot');
    const c = M.rs.units.filter(u => u.side === 'p1' && u.type === 'foot')[1], d = M.rs.units.filter(u => u.side === 'p2' && u.type === 'foot')[1];
    const e1 = { t: 'fight', att: a.id, def: b.id, attSide: 'p1', defSide: 'p2', faces: [17, 4], totals: { att: 18, def: 4 }, result: 'att' };
    const e2 = { t: 'fight', att: d.id, def: c.id, attSide: 'p2', defSide: 'p1', faces: [9, 12], totals: { att: 9, def: 12 }, result: 'def' };
    const r1 = M.X.dice(e1), r2 = M.X.dice(e2);
    const dice = M.el.querySelectorAll('.tr-fdie');
    assert.equal(dice.length, 4, 'two dice per fight, both fights at once');
    assert.ok(!M.q('.tr-duel'), 'no blocking panel');
    for (const x of dice) assert.ok(/--dz:\s*(2[6-9]|3[0-2])px/.test(x.style.cssText || '') || /^(2[6-9]|3[0-2])px$/.test(x.style.getPropertyValue ? x.style.getPropertyValue('--dz') : ''), 'small: 26–32 px');
    r1.result(); r2.result();
    const att1 = r1.els.find(x => x.i === 0).el, def1 = r1.els.find(x => x.i === 1).el;
    assert.ok(att1.classList.contains('win') && def1.classList.contains('lose'), 'the winner glows, the loser dims');
    assert.ok(/tr-fdie-n">17</.test(att1.innerHTML) && /=18</.test(att1.innerHTML), 'the rolled face on the die, the total beside');
    assert.ok(r2.els.find(x => x.i === 1).el.classList.contains('win'));
    r1.gone(); r2.gone();
    await new Promise(r => setTimeout(r, 200));
    assert.equal(M.el.querySelectorAll('.tr-fdie').length, 0, 'gone after their moment');
  } finally { M.done(); }
});

test('V8 live UI 6 (ADDENDUM 21/22): drag commands → engine inputs (enemy = attack, ground = order + hold, itself = cancel); a box makes a squad', () => {
  const inputs = [];
  const tr = Object.assign({}, TR, { apply(rs, inp) { if (inp && ['order', 'attack', 'group', 'stop'].indexOf(inp.kind) >= 0) inputs.push(inp); return TR.apply(rs, inp); } });
  const M = mount({ deploy: false, tr });
  try {
    const me = M.rs.units.find(u => u.side === 'p1' && u.type === 'foot');
    // drop on itself = cancel, no input
    const r0 = M.X.drag(me.id, { x: me.x, y: me.y });
    assert.ok(r0, 'the drag starts'); assert.equal(r0.hv.kind, 'cancel'); assert.equal(inputs.length, 0);
    // the ground: move + hold — {kind:'order', ids, to}
    const cell = { x: me.x + 100, y: me.y + 450 };          // far enough from the figure on the shim's tiny stage
    const r1 = M.X.drag(me.id, cell);
    assert.ok(r1.reach && r1.reach.length > 0, 'the reach cells show');
    assert.equal(r1.hv.kind, 'move'); assert.ok(/Встать здесь/.test(r1.label), 'the hover label: ' + r1.label);
    const o = inputs.find(i => i.kind === 'order'); assert.ok(o, 'an order input');
    assert.deepEqual(o.ids, [me.id]); assert.ok(o.to && typeof o.to.x === 'number' && typeof o.to.y === 'number', 'to a cell');
    // an enemy: attack with a target
    const foe = M.rs.units.find(u => u.side === 'p2' && u.type === 'foot');
    const hv = M.X.hoverOf(M.rs, me.id, { kind: 'unit', id: foe.id, side: 'p2', type: 'foot' }, { x: foe.x, y: foe.y }, null);
    assert.equal(hv.kind, me.type === 'archer' ? 'shoot' : 'attack');
    const ins = M.X.dropInputs(M.rs, [me.id], me.id, hv);
    assert.ok(ins.length === 1 && (ins[0].kind === 'attack' ? ins[0].target === foe.id : ins[0].target === foe.id), 'attack → target ' + JSON.stringify(ins));
    // the hold badge: a drawn pause icon + seconds left
    assert.equal(M.X.holdOf({ order: { kind: 'move', holdMs: 7200 } }), 8);
    assert.equal(M.X.holdOf({ order: { kind: 'move', holdMs: 0 } }), null);
    // a box on the ground around two of your foot → a squad
    const two = M.rs.units.filter(u => u.side === 'p1' && u.type !== 'gunner' && u.type !== 'cannon').slice(0, 3);
    const xs = two.map(u => u.x), ys = two.map(u => u.y);
    const g = M.X.box(Math.min(...xs) - 30, Math.min(...ys) - 30, Math.max(...xs) + 30, Math.max(...ys) + 120);   // the body point sits above the feet
    assert.ok(g && g.ids && g.ids.length >= 2, 'the box picks a squad');
    assert.ok(M.S.sel.ids && M.S.sel.ids.length >= 2, 'the squad is selected');
    M.X.tapGround(300, 500);
    assert.ok(!M.S.sel.ids, 'a tap on empty ground deselects');
  } finally { M.done(); }
});

test('V8 score UI: the points on both General widgets follow score().total; the results table breaks them down', () => {
  const M = mount({ deploy: false });
  try {
    for (const sd of ['p1', 'p2']) {
      const el = M.q('[data-testid="tr-pts-' + sd + '"]'); assert.ok(el, 'pts ' + sd);
      assert.equal(el.textContent, String(TR.score(M.rs, sd).total));
    }
    M.rs.banked.p1 += 7; M.rs.stats.p1.kills += 2; M.S.ds = TR.clone(M.rs); M.X.renderAll();
    assert.equal(TR.score(M.rs, 'p1').total, M.X.ptsOf('p1').total);
    assert.equal(M.q('[data-testid="tr-pts-p1"]').textContent, String(TR.score(M.rs, 'p1').total));
    // the results breakdown (js/ui-screens.js)
    const log = { toasts: [], go: [], finished: [] };
    const selfWas = Object.getOwnPropertyDescriptor(global, 'self');
    global.self = { BC: ns('ru', log) };                                // ui-screens.js binds root.BC (self in the browser)
    let SC; try { SC = fresh('js/ui-screens.js', 'screens', global.self.BC); } finally { if (selfWas) Object.defineProperty(global, 'self', selfWas); else delete global.self; }
    const g = { score: { p1: TR.score(M.rs, 'p1'), p2: TR.score(M.rs, 'p2') } };
    g.score.p2 = Object.assign({}, g.score.p2, { general: 1, total: g.score.p2.total + 10, points: Object.assign({}, g.score.p2.points, { general: 10 }) });
    const tb = SC.scoreTable(g); assert.ok(tb);
    const row = (k) => tb.querySelector('[data-testid="res-tr-s-' + k + '"]');
    for (const k of ['gold', 'kills', 'general', 'total']) assert.ok(row(k), 'row ' + k);
    assert.equal(row('gold').querySelector('b.me').textContent, String(g.score.p1.points.gold));
    assert.equal(row('kills').querySelector('b.me').textContent, String(g.score.p1.points.kills));
    assert.equal(row('general').querySelector('b.foe').textContent, '+10');
    assert.equal(row('total').querySelector('b.me').textContent, String(g.score.p1.total));
    const dec = g.score.p1.total > g.score.p2.total ? 'b.me' : 'b.foe';
    assert.ok(row('total').querySelector(dec).classList.contains('dec'), 'the winner\'s total stands out');
    assert.equal(SC.scoreTable({}), null, 'no score, no table');
    for (const k of ['tr.res.score', 'tr.res.sGold', 'tr.res.sKills', 'tr.res.sGen', 'tr.res.sTotal', 'tr.genFall.t', 'tr.genFall.s', 'tr.dep.veil', 'tr.dep.free', 'tr.dep.go', 'tr.dep.auto']) {
      const ru = BASE.i18n.DICT.ru[k]; assert.ok(ru && BASE.i18n.DICT.en[k], k);
      assert.ok(!/[A-Za-z]/.test(ru.replace(/\{[a-zA-Z]+\}/g, '')), 'RU without Latin: ' + k);
    }
    assert.equal(BASE.i18n.DICT.ru['tr.genFall.t'], 'Полководец пал!');
    assert.equal(BASE.i18n.DICT.ru['tr.dep.free'], 'бесплатно');
  } finally { M.done(); }
});

test('V8 score UI 2: a fallen General — the banner, the routed units run off, the widget greys with the morale-down marker, +10 points', async () => {
  const M = mount({ deploy: false });
  try {
    const ids = M.rs.units.filter(u => u.side === 'p2' && u.type !== 'cannon' && u.type !== 'gunner').slice(0, 2).map(u => u.id);
    assert.ok(ids.every(id => M.S.dom[id]), 'the doomed figures are on screen');
    // the engine state after the fall: the routed units already removed, the Camp at 0, the General's 10 points to p1
    M.rs.units = M.rs.units.filter(u => ids.indexOf(u.id) < 0);
    M.rs.stats.p1.general = 1; M.rs.camps.p2.hp = 0; M.rs.camps.p2.fallen = true;
    M.S.phase = 'play';
    const seen = [], b0 = M.S.banner;
    const obs = setInterval(() => { if (b0.classList.contains('on')) seen.push(b0.textContent); }, 5);
    await M.X.play([{ t: 'generalFall', side: 'p2', by: 'p1', ids, morale: 1 }, { t: 'routed', side: 'p2', ids, cause: 'general' }]);
    await new Promise(r => setTimeout(r, 60));
    clearInterval(obs);
    assert.ok(seen.some(s => s.indexOf('Полководец пал!') >= 0 && s.indexOf('Треть войска бежит, боевой дух упал') >= 0), 'the two-line banner: ' + seen[0]);
    assert.ok(ids.every(id => !M.S.dom[id]), 'the routed units left the field');
    assert.equal(M.S.fallen.p2, 1);
    const gen = M.q('[data-testid="tr-gen-p2"]');
    assert.ok(gen.classList.contains('fallen'), 'his widget greys'); assert.ok(gen.querySelector('.tr-morale'), 'the morale-down marker');
    assert.equal(TR.score(M.rs, 'p1').points.general, 10);
    M.S.ds = TR.clone(M.rs); M.X.renderAll();
    assert.equal(M.q('[data-testid="tr-pts-p1"]').textContent, String(TR.score(M.rs, 'p1').total));
  } finally { M.done(); }
});
