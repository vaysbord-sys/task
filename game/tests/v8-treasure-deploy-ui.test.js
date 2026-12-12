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
BASE.data.TREASURE_V8.V9 = Object.assign({}, BASE.data.TREASURE_V8.V9, { on: false });   // V9 (ADDENDUM 29) has its own screen tests (v9-ui): these pin the pre-V9 screen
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
  G.app = { settings: {}, progress: { hints: Object.assign({ treasureHowto2: true, treasureHowto: true }, o.hints || {}) }, sound() {}, haptic() {},
    toast(t) { log.toasts.push(t); }, reducedMotion: () => true, speed: () => 'instant', saveProgress() {}, go(r) { log.go.push(r); } };
  G.ui = { h: SHIM.h, T: (k, v) => { BASE.setLang(lang); return BASE.t(k, v); }, lang: () => lang, icon: () => SHIM.h('i') };
  G.match = { finishTreasure(rs) { log.finished.push(rs.over); } };
  if (o.voice) G.voice = fresh('js/voice.js', 'voice', G);           // the voice executor (its flank emulation)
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
    assert.deepEqual(types.filter(t => ['cannon', 'archer', 'horse', 'foot', 'grenadier', 'shield'].indexOf(t) >= 0).length, types.length, 'only the shop types + the warrior monk (shield)');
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
    assert.equal(M.q('[data-testid="tr-clock"]').textContent, '4:00');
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

test('V8 live UI 1 (ADDENDUM 22): real time — no turn timer, no End widget; the 4:00 runs and pauses while hidden or under the menu', async () => {
  const M = mount({ deploy: false });
  try {
    assert.equal(M.S.phase, 'live'); assert.ok(M.S.raf, 'the requestAnimationFrame loop runs');
    assert.equal(M.S.clk.turn, undefined, 'no turn timer');
    assert.ok(!M.q('[data-testid="tr-shop"] [data-testid="tr-end"]'), 'no «End turn» widget in battle');
    assert.ok(!M.q('[data-testid="tr-shop"] [data-testid="tr-elxw"]'), 'owner: the 5 cards take the whole row (no elixir widget among them)');
    assert.ok(M.q('[data-testid="tr-wallet"] [data-testid="tr-elxw"]'), 'the thin elixir bar sits in the slim line under the cards');
    assert.ok(!M.q('.tr-end-bar.on'), 'no turn bar');
    assert.ok(!M.q('.tr-turn-w'), 'no «whose turn» line under the clock');
    M.clock.add(800); M.clock.add(800);
    assert.ok(M.S.clk.match <= 240000 - 1600, 'the 4:00 runs: ' + M.S.clk.match);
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

test('V8 live UI 2 (ADDENDUM 22): the loop ticks the engine (TR.step) with the real dt (big gaps clamped), never while hidden; the enemy plans every AI.thinkMs of BATTLE time', async () => {
  const steps = [], seen = [];
  // a real-time engine stand-in: step advances the battle clock rs.t like the engine does
  const tr = Object.assign({}, TR, { step(rs, ms) { steps.push(ms); rs.t = (rs.t || 0) + ms; return []; } });
  const ai = { plan(rs, side, lvl) { seen.push({ side, t: rs.t, lvl }); return []; }, thinkMs: (lvl) => (lvl === 'veteran' ? 1000 : 500) };
  const M = mount({ deploy: false, tr, ai });
  try {
    assert.equal(M.S.rt, true, 'a real-time engine is detected (step)');
    assert.equal(M.X.ENG.pulse, undefined, 'no turn-engine pulse stand-in any more');
    assert.equal(M.X.ENG.thinkMs(), 1000, 'the think period comes from AI.thinkMs(level)');
    M.clock.add(100);
    assert.deepEqual(steps, [100], 'tick called with the frame dt');
    M.clock.add(10); assert.equal(steps.length, 1, 'tiny slices accumulate');
    M.clock.add(30); assert.equal(steps[1], 40, 'then go in one tick');
    M.clock.add(5000); assert.ok(steps[2] <= M.X.RT0.maxTickMs, 'a long gap is clamped: ' + steps[2]);
    M.dom.setHidden(true); const n = steps.length, a0 = seen.length;
    for (let i = 0; i < 10; i++) M.clock.add(500);
    assert.equal(steps.length, n, 'no tick while hidden'); assert.equal(seen.length, a0, 'no AI while hidden');
    M.dom.setHidden(false);
    const t0 = M.rs.t, s0 = seen.length;
    for (let i = 0; i < 60; i++) M.clock.add(100);                 // 6 s of battle time
    const calls = seen.slice(s0);
    assert.ok(calls.length >= 5 && calls.length <= 7, 'about one plan per second of battle time: ' + calls.length + ' in ' + (M.rs.t - t0) + ' ms');
    assert.ok(calls.every(c => c.side === 'p2' && c.lvl === 'veteran'), 'the enemy side at its level');
    for (let i = 1; i < calls.length; i++) assert.ok(calls[i].t - calls[i - 1].t >= 1000, 'spaced by thinkMs of battle time');
    // the frames themselves drive it: a frame with no time passed does not tick
    const k = steps.length; M.clock.now(); await new Promise(r => setTimeout(r, 5));
    assert.equal(steps.length, k, 'no time passed, no tick');
  } finally { M.done(); }
});

test('V8 live UI 2b (ADDENDUM 22): with the real engine the battle clock rs.t follows the real dt and the real AI plans in battle time', () => {
  let plans = 0;
  const AIr = BASE.aitreasure || (BASE.ai && BASE.ai.treasure);
  const ai = Object.assign({}, AIr, { plan(rs, side, lvl) { plans++; return AIr.plan(rs, side, lvl); } });
  const M = mount({ deploy: false, ai });
  try {
    const t0 = M.rs.t || 0;
    for (let i = 0; i < 40; i++) M.clock.add(100);                 // 4 s
    assert.ok(Math.abs((M.rs.t - t0) - 4000) <= 300, 'rs.t advanced with the real dt: ' + (M.rs.t - t0));
    const every = AIr.thinkMs('veteran');
    assert.ok(plans >= Math.floor(4000 / every) - 1 && plans <= Math.ceil(4000 / every) + 1, 'AI.plan every thinkMs(veteran) = ' + every + ' ms: ' + plans);
  } finally { M.done(); }
});

test('V8 live UI 3 (ADDENDUM 22): the 4:00 battle clock (mm:ss, red in the last 30 s) at 0 → timeUp → the end of match by points', async () => {
  const M = mount({ deploy: false });
  try {
    const chip = () => M.q('[data-testid="tr-clock"]');
    assert.equal(chip().textContent, '4:00');
    M.S.clk.match = 31000; M.X.advance(500);
    assert.equal(chip().textContent, '0:31'); assert.ok(!M.q('.tr-turn').classList.contains('late'));
    M.X.advance(1000);
    assert.equal(chip().textContent, '0:30'); assert.ok(M.q('.tr-turn').classList.contains('late'), 'red in the last 30 s');
    if (!M.rs.over && !M.rs.ot) M.X.advance(14000);
    if (!M.rs.over && !M.rs.ot) M.X.advance(14000);
    if (!M.rs.over && !M.rs.ot) { assert.ok(M.S.clk.match <= 2000); M.X.advance(5000); }
    // ADDENDUM 27 B: an even tower count at 5:00 → overtime 1 (the clock shows its minute, the battle goes on) — unless a side
    // destroyed more towers (then timeUp ends it by «towers»)
    if (!M.rs.over) {
      assert.ok(M.rs.ot && M.rs.ot.n === 1, 'overtime 1');
      assert.equal(M.S.phase, 'live');
      assert.ok(/^[01]:\d\d$/.test(chip().textContent), 'the overtime clock: ' + chip().textContent);
      const tag = M.q('[data-testid="tr-ot"]'); assert.ok(tag && /1/.test(tag.textContent) && /×2/.test(tag.textContent), 'the «ОТ1 · ×2» line');
      M.X.advance(500);
      assert.ok(!M.rs.over, 'the overtime runs');
      // the first structure destroyed ends it
      const T = M.rs.structs.p2.L; TR._.structHit(M.rs, T, 'p1', null, 'cannon', T.hp + 1, []);
      M.X.advance(200);
    }
    assert.ok(M.rs.over, 'the match ends');
    assert.ok(['towers', 'otTower', 'hq', 'points'].indexOf(M.rs.over.reason) >= 0, M.rs.over.reason);
    assert.ok(M.rs.over.score && M.rs.over.score.p1 && M.rs.over.score.p2, 'the score travels with the result');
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
    M.rs.elixir.p1 = 10; M.S.ds = TR.clone(M.rs); M.X.renderAll();   // ADDENDUM 24: troops cost elixir only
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
    assert.equal(inputs[0].unit, 'foot'); assert.equal(inputs[0].x, c.x); assert.equal(inputs[0].y, c.y); assert.equal(inputs[0].pay, 'elixir', 'paid with elixir');
    assert.ok(!dep.classList.contains('on'), 'the zone goes dark after the drop');
    // tap the card, then tap a cell
    M.rs.elixir.p1 = 10; M.S.ds = TR.clone(M.rs); M.X.renderAll();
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
    M.rs.purse.p1 = 999; M.rs.elixir.p1 = 0; M.S.ds = TR.clone(M.rs); M.X.renderAll();   // gold is never spent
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
    M.S.sel.unit = a.id;                                   // cleanup: the «=total» pill only for the fight of the unit you handle
    const r1 = M.X.dice(e1); M.S.sel.unit = null;
    const r2 = M.X.dice(e2);
    const dice = M.el.querySelectorAll('.tr-fdie');
    assert.equal(dice.length, 4, 'two dice per fight, both fights at once');
    assert.ok(!M.q('.tr-duel'), 'no blocking panel');
    for (const x of dice) assert.ok(/--dz:\s*(2[0-4])px/.test(x.style.cssText || '') || /^(2[0-4])px$/.test(x.style.getPropertyValue ? x.style.getPropertyValue('--dz') : ''), 'small: 20–24 px');
    r1.result(); r2.result();
    const att1 = r1.els.find(x => x.i === 0).el, def1 = r1.els.find(x => x.i === 1).el;
    assert.ok(att1.classList.contains('win') && def1.classList.contains('lose'), 'the winner glows, the loser dims');
    assert.ok(/tr-fdie-n">17</.test(att1.innerHTML) && /=18</.test(att1.innerHTML), 'the rolled face on the die, the total beside');
    assert.ok(r2.els.find(x => x.i === 1).el.classList.contains('win'));
    // a fight you are not handling: the bare die (the face, no «=total» pill), marked quiet; yours carries the pill
    for (const x of r2.els) { assert.ok(!/tr-fdie-t/.test(x.el.innerHTML) && x.el.classList.contains('quiet'), 'no total pill off focus'); }
    for (const x of r1.els) assert.ok(/tr-fdie-t/.test(x.el.innerHTML) && x.el.classList.contains('focus'), 'the total on your fight');
    assert.ok(/tr-fdie-n">12</.test(r2.els.find(x => x.i === 1).el.innerHTML), 'the face still shows');
    // the rolling flicker never shows a negative face (Date.now() / 53 is past 2^31: `| 0` used to wrap it, «-3» on the die)
    for (const t of [Date.now(), 2 ** 31 * 53 + 5, 1.8e12, 0]) for (let j = 0; j < 2; j++) for (const f of [0, 7, 19]) {
      const v = M.X.flickFace(t, j, f); assert.ok(v >= 0 && v <= 19 && Number.isInteger(v), 'face ' + v);
    }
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
    for (const k of ['kills', 'general', 'total']) assert.ok(row(k), 'row ' + k);
    // (owner, after Stage B: with the gold paused — GOLD.on false — and nothing brought home there is no «Золото домой» row)
    if (row('gold')) assert.equal(row('gold').querySelector('b.me').textContent, String(g.score.p1.points.gold));
    else assert.ok(BASE.data.TREASURE_V8.GOLD.on === false && !g.score.p1.points.gold && !g.score.p2.points.gold, 'the gold row goes only while the gold is paused');
    // «Форты разрушены» (FORTS.wear.pts): a row once a fort was razed, just above «Форты к гонгу»
    const gz = { score: { p1: Object.assign({}, g.score.p1, { total: g.score.p1.total + 5, points: Object.assign({}, g.score.p1.points, { razed: 5 }) }), p2: g.score.p2 } };
    const tz = SC.scoreTable(gz), rz = tz.querySelector('[data-testid="res-tr-s-razed"]');
    assert.ok(rz, 'the razed row'); assert.equal(rz.querySelector('.res-tr-sl').textContent, 'Форты разрушены');
    assert.equal(rz.querySelector('b.me').textContent, '+5'); assert.equal(rz.querySelector('b.foe').textContent, '—');
    assert.equal(tb.querySelector('[data-testid="res-tr-s-razed"]'), null, 'no razed fort → no row');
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

// ---------------------------------------------------------------- ADDENDUM 16 / 22 polish: the power meter, reload rings, clutter
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function aimSetup(o) {
  const fires = [], holds = [];
  const tr = Object.assign({}, TR, {
    apply(rs, inp) { if (inp && inp.kind === 'fire') fires.push(inp); return TR.apply(rs, inp); },
    holdFire(rs, id, on) { holds.push([id, on]); }
  });
  const M = mount(Object.assign({ deploy: false, tr }, o || {}));
  const c = M.rs.units.find(u => u.side === 'p1' && u.type === (o && o.type || 'cannon'));
  const foe = M.rs.units.find(u => u.side === 'p2' && u.type === 'foot');
  foe.x = c.x; foe.y = c.y + 200;                                    // in range, short of the forts
  M.S.ds = TR.clone(M.rs); M.X.renderAll();
  const D = M.S.dom[c.id], F = M.S.dom[foe.id];
  // press the cannon where it is drawn; aim at the target's engine spot (the reticle snaps to engine points)
  const fp = M.X.px(foe.x, foe.y), d = { cx: D.cx, cy: D.cy, size: D.size }, fd = { cx: fp.x, cy: fp.y, size: F.size };
  return { M, c, foe, d, fd, fires, holds };
}

test('ADDENDUM 16 power meter: long-press a cannon → aim; drag onto a target (locks, %); pull down → the meter sweeps; release on green → fire with q ≈ 1', async () => {
  const { M, c, foe, d, fd, fires, holds } = aimSetup();
  try {
    const U = M.X.UIK(), lift = U.aimLift * Math.max(0.8, M.S.k || 1);
    M.X.ptr.down(d.cx, d.cy - d.size * 0.14);
    assert.equal(M.S.ptr.mode, 'down', 'a press first');
    await sleep(U.aimHoldMs + 80);
    assert.equal(M.S.ptr.mode, 'aim', 'the long-press enters aim mode');
    assert.ok(M.q('[data-testid="tr-meter"]'), 'the meter shows beside the weapon');
    assert.deepEqual(holds[0], [c.id, true], 'its automatic fire is held while aiming (engine holdFire)');
    // onto the target: the reticle sits above the finger
    M.X.ptr.move(fd.cx, fd.cy + lift);
    assert.equal(M.S.aim.lock && M.S.aim.lock.target, foe.id, 'the target under the reticle locks');
    const pMid = TR.shotOdds(M.rs, c.id, foe.id).p;
    assert.equal(M.S.aimL.getAttribute('data-p'), String(pMid), 'the chance shown = shotOdds at the middle release');
    // pull straight down: charge
    M.X.ptr.move(fd.cx + 3, fd.cy + lift + U.chargePx + 6);
    assert.equal(M.S.aim.phase, 'charge', 'pulling down charges'); assert.equal(M.S.aim.lock.target, foe.id, 'the lock holds');
    // the needle on green
    const g = U.meterGreen; M.S.aim.t0 = M.clock.now() - U.meterMs * (g[0] + g[1]) / 2;
    M.X.ptr.move(fd.cx + 3, fd.cy + lift + U.chargePx + 8);
    M.X.ptr.up(fd.cx + 3, fd.cy + lift + U.chargePx + 8);
    assert.equal(fires.length, 1, 'one fire input');
    assert.equal(fires[0].cannon, c.id); assert.equal(fires[0].target, foe.id);
    assert.ok(fires[0].q >= 0.95 && fires[0].q <= 1, 'green → q ≈ 1: ' + fires[0].q);
    assert.deepEqual(holds[holds.length - 1], [c.id, false], 'the hold is released');
    assert.ok(!M.q('[data-testid="tr-meter"]'), 'the meter is gone');
    // the reload ring now runs on the cannon
    M.S.ds = TR.clone(M.rs); M.X.renderAll();
    const rl = M.q('[data-testid="tr-rl-' + c.id + '"]');
    assert.ok(rl && !rl.classList.contains('ready'), 'a reload ring that is not full');
    assert.ok(M.X.reloadFrac(c.id) < 1, 'reloading');
  } finally { M.done(); }
});

test('ADDENDUM 16 power meter: the zones (yellow → green → red, q peaks on green, never above 1); no charge = no shot; a quick drag is still the command', async () => {
  const U = BASE.data.TREASURE_V8 && true;
  void U;
  const { M, c, fd, fires } = aimSetup({ type: 'archer' });
  try {
    const K = M.X.UIK(), g = K.meterGreen, at = M.X.meterAt;
    assert.equal(at(0.05).zone, 'y'); assert.equal(at((g[0] + g[1]) / 2).zone, 'g'); assert.equal(at(0.95).zone, 'r');
    assert.ok(at((g[0] + g[1]) / 2).q === 1 && at(g[0]).q >= 0.85 && at(0.05).q < 0.4 && at(0.97).q < 0.25, 'q by zone');
    for (let v = 0; v < 1; v += 0.01) { const q = at(v).q; assert.ok(q >= 0 && q <= 1, 'q in [0,1] at ' + v); }
    // an archer aims too (the engine takes {kind:'fire'} from archers): long-press, target, let go WITHOUT pulling down
    const d = M.S.dom[c.id], lift = K.aimLift * Math.max(0.8, M.S.k || 1);
    M.X.ptr.down(d.cx, d.cy - d.size * 0.14); await sleep(K.aimHoldMs + 80);
    assert.equal(M.S.ptr.mode, 'aim', 'archer aim mode');
    M.X.ptr.move(fd.cx, fd.cy + lift); M.X.ptr.up(fd.cx, fd.cy + lift);
    assert.equal(fires.length, 0, 'no charge, no shot');
    assert.ok(M.log.toasts.some(t => /Потяни вниз/.test(t)), 'it says to pull down');
    // a quick drag from the same figure = the move / attack command, never aim
    M.X.ptr.down(d.cx, d.cy - d.size * 0.14);
    M.X.ptr.move(d.cx + 30, d.cy - 40);
    assert.equal(M.S.ptr.mode, 'drag', 'a quick drag commands');
    await sleep(K.aimHoldMs + 60);
    assert.equal(M.S.ptr.mode, 'drag', 'and stays a command');
    M.X.ptr.up(d.cx + 30, d.cy - 40);
    assert.ok(!M.S.aim, 'no aim');
  } finally { M.done(); }
});

test('Real-time clutter: no word on an AI / automatic shot (a small puff only), the stamp with the roll only on your manual shot, no coin flyer for a bounty, chatter gated per side, the deployment hint stays in the deployment', async () => {
  const M = mount({ deploy: false });
  try {
    const c = M.rs.units.find(u => u.side === 'p2' && u.type === 'cannon'), me = M.rs.units.find(u => u.side === 'p1' && u.type === 'foot');
    M.X.rtEvents([{ t: 'fire', cannon: c.id, weapon: 'cannon', target: me.id, d: 300, p: 50, roll: 70, hit: false, auto: true }]);
    await sleep(120);
    assert.ok(!M.q('[data-testid="tr-stamp"]'), 'an automatic / enemy shot: no ПОПАЛ / МИМО stamp');
    assert.ok([...M.S.over.querySelectorAll('.tr-fxsvg')].some(w => /scale\(0\.6\)/.test(w.innerHTML)), 'a small impact puff');
    // your own manual shot (the power meter): the stamp, with the chance and the roll
    const mc = M.rs.units.find(u => u.side === 'p1' && u.type === 'cannon'), foe0 = M.rs.units.find(u => u.side === 'p2' && u.type === 'foot');
    M.X.rtEvents([{ t: 'fire', cannon: mc.id, weapon: 'cannon', target: foe0.id, d: 300, p: 60, roll: 20, hit: true }]);
    await sleep(120);
    const st = M.q('[data-testid="tr-stamp"]');
    assert.ok(st && st.classList.contains('mine') && st.querySelector('small'), 'your manual shot: the big stamp + the roll');
    await sleep(1200);
    // a bounty: one small «+N», no coin flying to the wallet
    const foe = M.rs.units.find(u => u.side === 'p2' && u.type === 'foot');
    M.X.rtEvents([{ t: 'bounty', side: 'p1', gold: 3, kind: 'foot', n: 1, from: foe.id, purse: 99 }]);
    assert.ok(!M.dom.document.querySelector('.tr-coin'), 'no coin flyer');
    assert.ok(M.q('.tr-float.mini'), 'a small +N');
    // chatter: one line per General per sayGapMs
    assert.equal(M.X.UIK().sayGapMs, 8000);
    M.S.gq = []; M.S.gNow = null; M.S.gLast1 = 0; M.S.gSpoke = {};
    assert.equal(M.X.genSay('p2', 'one', 1000, 1), true);
    M.S.gNow = null; M.S.gq = []; M.S.gLast1 = 0;
    assert.equal(M.X.genSay('p2', 'two', 1000, 1), false, 'the same General again too soon');
    M.clock.add(8100); M.S.gNow = null; M.S.gq = []; M.S.gLast1 = 0;
    assert.equal(M.X.genSay('p2', 'three', 1000, 1), true, 'after the gap');
  } finally { M.done(); }
  const D = mount({ deploy: true });
  try {
    D.X.genSay('p1', 'hint', 4200, 3, 'dephint'); D.X.genSay('p1', 'set', 2600, 2, 'depall');
    D.X.auto();
    await D.X.go();
    await settle(D);
    assert.ok(!(D.S.gq || []).some(r => r.key === 'dephint' || r.key === 'depall'), 'no deployment line queued into the battle');
    assert.ok(!D.S.gNow || (D.S.gNow.key !== 'dephint' && D.S.gNow.key !== 'depall'), 'none showing');
  } finally { D.done(); }
});

test('Owner: the capturer\'s face pops up in the castle / fort window; a change of hands swaps it (old face ducks)', async () => {
  const M = mount({ deploy: false });
  try {
    const me = M.rs.units.find(u => u.side === 'p1' && u.type === 'foot'), foe = M.rs.units.find(u => u.side === 'p2' && u.type === 'horse');
    const isl = M.rs.islands.find(i => i.id === 'w');
    assert.ok(!M.q('[data-testid="tr-win-w"]'), 'no face while nobody holds the fort');
    // owner: the window is BUILT INTO the building (field svg), dark and empty while nobody holds it — no frame floating on top
    // (the buildings stand in the figures' layer since the depth fix: their svg is looked up there as well as in the ground)
    const bldHtml = () => M.S.ground.innerHTML + Object.values(M.S.blds || {}).map(b => b.svg.innerHTML).join('');
    const gw0 = bldHtml();
    assert.ok((gw0.match(/class="tr8-win[" ]/g) || []).length >= 3, 'the castle and both forts draw their own window');
    assert.ok(!/tr8-win-p1|tr8-win-p2/.test(gw0), 'empty windows (no holder colour) at the start');
    // the engine changes hands; the screen plays the capture event
    isl.owner = 'p1'; M.S.ds = TR.clone(M.rs);
    M.X.rtEvents([{ t: 'capture', island: 'w', side: 'p1', by: me.id, fight: false }]);
    const w1 = M.q('[data-testid="tr-win-w"]');
    assert.ok(w1, 'a window face on the captured fort'); assert.equal(w1.getAttribute('data-side'), 'p1');
    assert.equal(w1.getAttribute('data-key'), me.id, 'the face of the figure that took it');
    const want = BASE.art8 ? null : null; void want;
    const A8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
    const art1 = /data-art="([^"]*)"/.exec(A8.peek({ type: me.type, art: me.art ? 'assets/cut/' + me.art + '.webp' : null, army: 'tokugawa', slot: me.slot, side: 'p1' }))[1];
    assert.equal(w1.getAttribute('data-art'), art1, 'cropped from the capturer\'s own cutout: ' + art1);
    const fh = w1.querySelector('.tr-win-face').innerHTML; assert.ok(/tr8-peek/.test(fh) && /<image /.test(fh), 'the face art');
    assert.ok(!w1.classList.contains('big') && M.dom.document.querySelectorAll('.tr-win').length === 1, 'a small fort: a small window, one element');
    // the face box lies exactly over the building's window (field svg units × s / 10), the frame turns the holder's colour
    const g = A8.winGeom(M.S.ds.islands.find(i => i.id === 'w')), k = M.S.s / 10;
    assert.ok(Math.abs(parseFloat(w1.style.width) - g.w * k) < 0.2 && Math.abs(parseFloat(w1.style.height) - g.h * k) < 0.2, 'the window size: ' + w1.style.width + ' × ' + w1.style.height);
    const tm = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(w1.style.transform);
    assert.ok(tm && Math.abs(+tm[1] - g.x * k) < 0.2 && Math.abs(+tm[2] - g.y * k) < 0.2, 'placed on the window: ' + w1.style.transform);
    assert.ok(/tr8-win tr8-win-p1/.test(bldHtml()), 'the built-in window frame takes the holder\'s colour');
    // nothing over the face: the planted capture flag stands on the roof, above the window
    const fl = /tr8-flagplant tr8-p1" transform="translate\(([-\d.]+) ([-\d.]+)\)/.exec([...M.dom.document.querySelectorAll('.tr-fxsvg')].map(e => e.innerHTML).join(''));
    assert.ok(fl && +fl[2] < g.y, 'the capture flag is planted above the window (flag foot y ' + (fl && fl[2]) + ' < window top ' + g.y.toFixed(1) + ')');
    // the tower clearly rises above the window: the castle / fort window is a small part of the building
    const gb = A8.winGeom(M.S.ds.islands.find(i => i.id === 'big'));
    assert.ok(gb.big && gb.w > g.w && gb.w < 26 && g.w < 22, 'castle window ' + gb.w.toFixed(1) + ' > fort window ' + g.w.toFixed(1) + ', both small');
    // the enemy takes it back: the old face ducks, the new one pops up
    isl.owner = 'p2'; M.S.ds = TR.clone(M.rs);
    M.X.rtEvents([{ t: 'capture', island: 'w', side: 'p2', by: foe.id, fight: true }]);
    assert.ok(w1.classList.contains('out'), 'the old face ducks');
    const w2 = [...M.dom.document.querySelectorAll('[data-testid="tr-win-w"]')].find(e => !e.classList.contains('out'));
    assert.ok(w2 && w2 !== w1, 'a new face'); assert.equal(w2.getAttribute('data-side'), 'p2'); assert.equal(w2.getAttribute('data-key'), foe.id);
    await sleep(10);
    // the big castle gets the bigger window; without a named figure the army's General looks out
    const big = M.rs.islands.find(i => i.id === 'big'); big.owner = 'p1'; M.S.ds = TR.clone(M.rs);
    M.X.rtEvents([{ t: 'capture', island: 'big', side: 'p1', by: null }]);
    const wb = M.q('[data-testid="tr-win-big"]');
    assert.ok(wb && wb.classList.contains('big') && wb.getAttribute('data-key') === 'gen', 'the castle: a big window with the General');
    const css = require('fs').readFileSync(path.join(ROOT, 'css/treasure.css'), 'utf8');
    assert.ok(/@keyframes tr-peek-in\{[^}]*translateY/.test(css) && /prefers-reduced-motion: reduce\)\{ \.tr-win-face/.test(css), 'transform-only pop, reduced motion respected');
    const winRule = /\.tr-win\{[^}]*\}/.exec(css)[0];
    assert.ok(!/box-shadow|border:/.test(winRule), 'no separate frame on the face box (the frame is the building\'s own, thin)');
  } finally { M.done(); }
});

/* ---------------------------------------------------------------- JUDGE §2.6 «Фланги»: the flank strip on the battle screen */
/** a stand-in for the §2.2 engine: accepts { kind: 'flank', side, lane, cmd }, keeps rs.flank, answers TR.flankOf, emits the events */
function flankTR() {
  const calls = [];
  const G = Object.assign({}, TR, {
    FLANK_CMDS: ['hold', 'attack', 'storm', 'bombard', 'retreat'],
    check(rs, inp) {
      if (inp && inp.kind === 'flank') {
        if (rs.over) return 'over'; if (rs.phase === 'deploy') return 'phase';
        if (['L', 'C', 'R', 'all'].indexOf(inp.lane) < 0) return 'lane';
        return G.FLANK_CMDS.indexOf(inp.cmd) < 0 ? 'cmd' : null;
      }
      return TR.check(rs, inp);
    },
    apply(rs, inp) {
      if (!inp || inp.kind !== 'flank') return TR.apply(rs, inp);
      const why = G.check(rs, inp); if (why) return { ok: false, why, events: [{ t: 'reject', why }] };
      calls.push(inp);
      const side = inp.side || 'p1', evs = [];
      rs.flank = rs.flank || { p1: {}, p2: {} };
      (inp.lane === 'all' ? ['L', 'C', 'R'] : [inp.lane]).forEach(l => {
        rs.flank[side][l] = { cmd: inp.cmd, line: inp.cmd === 'hold' ? 360 : null, since: rs.t || 0 };
        evs.push({ t: 'flank', side, lane: l, cmd: inp.cmd, line: rs.flank[side][l].line, by: 'input' });
        if (inp.cmd === 'storm') evs.push({ t: 'flankHorn', side, lane: l });
      });
      return { ok: true, events: evs };
    },
    flankOf(rs, side, lane) { const f = rs.flank && rs.flank[side] && rs.flank[side][lane]; return f || { cmd: 'attack', line: null, since: 0 }; }
  });
  G.calls = calls;
  return G;
}

/** an engine WITHOUT the §2.2 flank input (the fallback / emulation paths): no helpers, check() answers 'input' for it */
function noFlankTR() {
  return Object.assign({}, TR, { flankOf: undefined, FLANK_CMDS: undefined, flankUnits: undefined, flankPower: undefined,
    check(rs, inp) { if (inp && inp.kind === 'flank') return 'input'; return TR.check(rs, inp); } });
}

test('V8 flank 1: fallback — no flank engine and no voice emulation: the strip stays hidden; the command bar reserves its height for the cards', () => {
  const M = mount({ deploy: false, w: 360, h: 640, tr: noFlankTR() });
  try {
    const row = M.q('[data-testid="tr-flanks"]');
    assert.ok(row, 'the reserved row exists'); assert.equal(M.X.flankMode(M.S.rs), null);
    assert.equal(row.classList.contains('on'), false, 'hidden: nothing to command');
    assert.equal(M.X.flank.tap('L'), null, 'no fan either');
    assert.equal(M.X.fit(360, 640).cmd, 152, 'low phone: 116 + the 36 px strip slot');
  } finally { M.done(); }
});

test('V8 flank 2: emulated (today\'s engine): the strip shows 3 thirds; tap → a fan of 5 → tap = the command through order inputs (2 taps); swipes; long press selects the flank', () => {
  const M = mount({ deploy: false, voice: true, w: 360, h: 640, tr: noFlankTR() });
  try {
    const S = M.S, X = M.X, row = M.q('[data-testid="tr-flanks"]');
    assert.equal(X.flankMode(S.rs), 'emu');
    assert.ok(row.classList.contains('on'), 'the strip is shown in battle');
    for (const l of ['L', 'C', 'R']) {
      const b = M.q('[data-testid="tr-fl-' + l + '"]');
      assert.ok(b && b.getAttribute('data-cmd') === 'attack', l + ': the default command «Атаковать»');
      assert.ok(M.q('[data-testid="tr-fl-bar-' + l + '"]'), l + ': its power bar');
    }
    assert.deepEqual(['L', 'C', 'R'].map(l => M.q('[data-testid="tr-fl-' + l + '"] .tr-fl-nm').textContent), ['Левый фланг', 'Центр', 'Правый фланг']);
    // tap 1: the menu (ADDENDUM 27 A3: a vertical list above the button)
    X.flank.tap('L');
    const fan = M.q('[data-testid="tr-fan"]');
    assert.ok(fan && S.fan && S.fan.lane === 'L', 'the menu opens above the left button');
    assert.deepEqual(['attack', 'storm', 'capture', 'hold', 'bombard', 'help', 'retreat'].map(c => !!M.q('[data-testid="tr-fan-' + c + '"]')), [true, true, true, true, true, true, true]);
    assert.deepEqual(Array.from(fan.querySelectorAll('.tr-fan-l')).map(e => e.textContent), ['Атаковать', 'Штурм', 'Захватить форт', 'Держать линию', 'Обстрел', 'На помощь', 'Отступить']);
    assert.ok(M.q('[data-testid="tr-fan-attack"]').classList.contains('cur'), 'the current command is highlighted');
    assert.ok(M.q('[data-testid="tr-fan-all"]') && M.q('[data-testid="tr-fan-assist"]'), '«Все фланги» + «Помощник» chips');
    assert.ok(!S.cmd.contains(fan), 'the fan lives over the field, not inside the command bar');
    // tap 2: «Держать линию» → the left flank's mobile units get a hold-in-place order
    X.flank.pick('hold');
    assert.equal(S.fan, null, 'the fan closes');
    const left = S.rs.units.filter(u => u.side === 'p1' && u.hp > 0 && TR.mobile(u) && TR.laneOf(u.x) === 'L');
    assert.ok(left.length && left.every(u => u.order && u.order.kind === 'move'), 'the left flank holds');
    assert.equal(X.flank.state('L').cmd, 'hold');
    assert.equal(M.q('[data-testid="tr-fl-L"]').getAttribute('data-cmd'), 'hold', 'the strip shows it');
    assert.ok(left.every(u => !M.q('[data-testid="tr-pp-' + u.id + '"]')), 'the flank\'s own orders are no «личный приказ»');
    assert.ok(S.flL.innerHTML.includes('data-testid="tr-flb-L"'), 'a banner on the field for the left lane');
    // swipe down on the right third = retreat (orders home), swipe up on the centre = attack
    X.flank.swipe('R', 40);
    assert.equal(X.flank.state('R').cmd, 'retreat');
    S.rs.units.filter(u => u.side === 'p1' && u.hp > 0 && TR.mobile(u) && TR.laneOf(u.x) === 'R').forEach(u => assert.ok(u.order && u.order.to && u.order.to.y <= 125, u.id + ' goes home'));
    X.flank.swipe('L', -40);
    assert.equal(S.fan, null);
    // a personal drag order wears the pip
    const one = left[0];
    X.act({ kind: 'order', ids: [one.id], to: { x: one.x, y: one.y + 50 }, one: true });
    X.renderAll();
    assert.ok(M.q('[data-testid="tr-pp-' + one.id + '"]'), 'a dragged figure wears the «личный приказ» pip');
    // long press = the whole flank as the selected squad
    const r = X.flank.long('C');
    const mid = S.rs.units.filter(u => u.side === 'p1' && u.hp > 0 && TR.mobile(u) && TR.laneOf(u.x) === 'C').map(u => u.id).sort();
    assert.ok(r && (S.sel.ids || [S.sel.unit]).slice().sort().join() === mid.join(), 'the centre flank is selected for drag orders');
  } finally { M.done(); }
});

test('V8 flank 3: the §2.2 engine (stub): fan → { kind: "flank", side: "p1", lane, cmd }; «Все фланги» → lane "all"; swipe up twice = attack then storm; enemy marks, horn ring, x2', () => {
  const tr = flankTR();
  const M = mount({ deploy: false, tr, w: 390, h: 844 });
  try {
    const S = M.S, X = M.X;
    assert.equal(X.flankMode(S.rs), 'engine');
    X.flank.tap('C'); X.flank.pick('hold');
    assert.deepEqual(tr.calls[0], { kind: 'flank', lane: 'C', cmd: 'hold', side: 'p1' }, 'exactly the contract input');
    assert.equal(S.rs.flank.p1.C.cmd, 'hold'); assert.equal(M.q('[data-testid="tr-fl-C"]').getAttribute('data-cmd'), 'hold');
    X.flank.tap('R'); X.flank.all(); assert.ok(S.fan.all, 'the scope chip arms «Все фланги»');
    assert.ok(['L', 'C', 'R'].every(l => M.q('[data-testid="tr-fl-' + l + '"]').classList.contains('all')), 'all three thirds light up');
    X.flank.pick('retreat');
    assert.deepEqual(tr.calls[1], { kind: 'flank', lane: 'all', cmd: 'retreat', side: 'p1' });
    X.flank.swipe('L', -40); X.flank.swipe('L', -40);
    assert.deepEqual(tr.calls.slice(2).map(c => c.cmd), ['attack', 'storm'], 'swipe up = attack, again = storm');
    assert.ok(S.flL.innerHTML.includes('data-testid="tr-horn-L"'), 'the storm horn ring (flankHorn event)');
    // the enemy's commands on the top edge
    S.rs.flank.p2 = { L: { cmd: 'storm' }, C: { cmd: 'hold' }, R: { cmd: 'advance' } };
    X.flank.render();
    for (const [l, c] of [['L', 'storm'], ['C', 'hold'], ['R', 'attack']]) assert.ok(new RegExp('data-lane="' + l + '" data-cmd="' + c + '" data-testid="tr-fle-' + l + '"').test(S.flL.innerHTML), 'enemy ' + l + ' ' + c);
    // an auto switch (storm → hold) shows; a parting strike floats its loss
    X.flank.events([{ t: 'flank', side: 'p1', lane: 'L', cmd: 'hold', by: 'auto' }]);
    S.rs.flank.p1.L = { cmd: 'hold', line: 300 };
    X.flank.render(); assert.equal(M.q('[data-testid="tr-fl-L"]').getAttribute('data-cmd'), 'hold');
    // a capture ring from the engine's capture progress
    const w = S.rs.islands.find(i => i.id === 'w'); w.capture = { side: 'p1', p: 0.5 };
    X.flank.render(); const capH = S.flL.innerHTML + Object.values(S.blds || {}).map(b => b.cap.innerHTML).join('');   // the ring sits in its building
    assert.ok(capH.includes('data-testid="tr-cap-w"') && capH.includes('--p:0.50'));
    delete w.capture;
    // «Двойной эликсир»: a banner, the root and the elixir bar turn gold
    X.flank.x2(true);
    assert.ok(S.root.classList.contains('x2') && S.elxEl.classList.contains('x2'));
    assert.ok(M.log.toasts.includes('Двойной эликсир'), 'the banner');
    // a rejected flank input is refused quietly through act (no crash), the deploy phase hides the strip
    assert.equal(X.flank.cmd('Q', 'hold'), null);
  } finally { M.done(); }
});

test('V8 flank 4: deploy hides the strip; «Помощник» is on for the first 3 battles (cfg.assist), the first battle pulses the strip, the chip toggles it', () => {
  const M = mount({ deploy: true, voice: true });
  try {
    const S = M.S, X = M.X;
    assert.equal(S.phase, 'deploy');
    assert.equal(M.q('[data-testid="tr-flanks"]').classList.contains('on'), false, 'no flank strip while deploying');
    X.auto(); X.go();
  } finally { M.done(); }
  const M2 = mount({ deploy: false, voice: true });
  try {
    const S = M2.S, X = M2.X;
    assert.equal(S.assist, true, 'battle 1: the helper is on'); assert.equal(S.rs.cfg.assist.p1, true, 'handed to the engine as cfg.assist.p1');
    assert.ok(M2.q('[data-testid="tr-flanks"]').classList.contains('coach'), 'the first battle pulses the strip');
    X.flank.tap('C'); X.flank.assist();
    assert.equal(S.assist, false); assert.equal(S.rs.cfg.assist.p1, false);
    assert.equal(M2.q('[data-testid="tr-fan-assist"]').getAttribute('aria-pressed'), 'false');
    X.flank.pick('hold');
    assert.equal(M2.q('[data-testid="tr-flanks"]').classList.contains('coach'), false, 'the pulse ends with the first command');
  } finally { M2.done(); }
  const M3 = mount({ deploy: false, voice: true, hints: { flankBattles: 3, tr8flank: true } });
  try {
    assert.equal(M3.S.assist, false, 'battle 4: off by default'); assert.equal(M3.S.rs.cfg.assist.p1, false);
    assert.equal(M3.q('[data-testid="tr-flanks"]').classList.contains('coach'), false, 'no first-battle pulse any more');
  } finally { M3.done(); }
});

/* ---------------------------------------------------------------- design21 V2 «Пика и картечь» (ADDENDUM 26): the UI side */
const RUD = BASE.i18n.DICT.ru, END = BASE.i18n.DICT.en;
/** an engine whose shop rows carry the squad card's n (TREASURE_V8.SQUAD = { foot: 2 } → row.n) — the stand-in until it lands */
function squadTR(n) {
  return Object.assign({}, TR, { shop(rs, side) { return TR.shop(rs, side).map(r => (r.unit === 'foot' ? Object.assign({}, r, { n: n || 2 }) : r)); } });
}
const laneRecs = (S) => [S.laneNow].concat(S.laneQ || []).filter(Boolean);
const clearLane = (S) => { S.laneQ = []; S.laneNow = null; };

test('V2 UI 1: the infantry is «Копейщик» (EN Spearman) everywhere the player reads it; forts are never «остров»', () => {
  assert.equal(RUD['tr.unit.foot'], 'Копейщик'); assert.equal(END['tr.unit.foot'], 'Spearman');
  assert.equal(RUD['tr.type.foot'], 'Копейщики'); assert.equal(RUD['vc.type.foot'], 'Копейщики');
  for (const k of Object.keys(RUD)) {
    if (!/^(tr|vc)\./.test(k)) continue;
    assert.ok(!/Пехотин|пехотин/.test(RUD[k]), 'no «пехотинец» left: ' + k + ' = ' + RUD[k]);
    assert.ok(!/остров/i.test(RUD[k]), 'a fort is not an island: ' + k + ' = ' + RUD[k]);
    assert.ok(!/Footman|footman/.test(END[k] || ''), 'EN: ' + k);
  }
  assert.equal(RUD['tr.island.w'], 'Западный форт'); assert.equal(RUD['tr.island.e'], 'Восточный форт');
  const M = mount({ deploy: false });
  try {
    assert.equal(M.q('[data-testid="tr-buy-foot"] .tr-tile-nm').textContent, 'Копейщик');
    assert.ok(/aria-label="Копейщик"/.test(M.q('[data-testid="tr-buy-foot"] .tr-tile-pic').innerHTML), 'the card art is labelled «Копейщик»');
  } finally { M.done(); }
});

test('V2 UI 2: the squad card — a row with n > 1 shows «×2» on the art (two figures), the ghost carries n figures; no n → a plain card', () => {
  const A8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  const sq = A8.buyTile({ type: 'foot', side: 'p1', army: 'tokugawa', name: 'Копейщик', gold: null, elixir: 1, n: 2, w: 72, h: 100 });
  const one = A8.buyTile({ type: 'foot', side: 'p1', army: 'tokugawa', name: 'Копейщик', gold: null, elixir: 1, w: 72, h: 100 });
  assert.ok(/class="tr8-squad" data-n="2"/.test(sq) && sq.includes('×2'), 'the ×2 badge on the art');
  assert.equal((sq.match(/<image /g) || []).length, 2, 'two spearmen on a squad card');
  assert.ok(!/tr8-squad/.test(one) && (one.match(/<image /g) || []).length === 1, 'a plain card: one figure, no badge');
  let M = mount({ deploy: false, tr: squadTR(2) });
  try {
    const foot = M.q('[data-testid="tr-buy-foot"]'), horse = M.q('[data-testid="tr-buy-horse"]');
    assert.equal(foot.dataset.n, '2'); assert.ok(/tr8-squad/.test(foot.querySelector('.tr-tile-pic').innerHTML) && foot.querySelector('.tr-tile-pic').innerHTML.includes('×2'));
    assert.ok(foot.title.includes('×2') && foot.title.includes('Отряд из 2'), 'the tip says one card places 2: ' + foot.title);
    assert.equal(horse.dataset.n, '1'); assert.ok(!/tr8-squad/.test(horse.querySelector('.tr-tile-pic').innerHTML), 'other cards stay plain');
    const r = M.X.shopRows(M.rs, 'p1').find(x => x.unit === 'foot'); assert.equal(r.n, 2);
    const g = M.X.squadGhost('foot', 40, 2);
    assert.equal((g.match(/class="tr-ghost-fig"/g) || []).length, 2, 'the drag ghost shows both figures');
    assert.equal((M.X.squadGhost('foot', 40, 1).match(/tr-ghost-fig/g) || []).length, 0, 'one figure: the plain ghost');
  } finally { M.done(); }
  M = mount({ deploy: false });
  try {
    if (!TR.shop(M.rs, 'p1').some(r => r.n > 1)) {
      assert.equal(M.q('[data-testid="tr-buy-foot"]').dataset.n, '1', 'no .n on the engine rows → a plain card');
      assert.ok(!/tr8-squad/.test(M.q('[data-testid="tr-buy-foot"] .tr-tile-pic').innerHTML));
    }
  } finally { M.done(); }
});

test('V2 UI 3: per-type caps — a card at its cap greys out with «макс» (even while the elixir is short); a tap explains; the army limit greys all', () => {
  const M = mount({ deploy: false });
  try {
    const S = M.S, X = M.X, K8 = BASE.data.TREASURE_V8, lim = ((K8.CAPS || {}).type || {}).archer;
    if (lim == null) return;                                           // no per-type caps in this engine
    // room in the army: three spearmen fell (the total limit would grey every card)
    const gone = S.rs.units.filter(u => u.side === 'p1' && u.type === 'foot').slice(0, 3).map(u => u.id);
    S.rs.units = S.rs.units.filter(u => gone.indexOf(u.id) < 0); S.ds = TR.clone(S.rs);
    let guard = 0;
    while (S.rs.units.filter(u => u.side === 'p1' && u.type === 'archer' && u.hp > 0).length < lim && guard++ < 10) {
      S.rs.elixir.p1 = 10; const c = X.ENG.cells().filter(z => z.free)[0];
      assert.ok(X.act(X.ENG.buy('archer', 'elixir', c)), 'buy an archer');
    }
    S.rs.elixir.p1 = 0; X.renderAll();                                 // short of elixir too: the cap still shows
    const tile = M.q('[data-testid="tr-buy-archer"]');
    assert.ok(tile.classList.contains('cap'), 'the archer card is at its cap');
    assert.equal(M.q('[data-testid="tr-max-archer"]').textContent, 'макс');
    assert.ok(tile.title.includes(RUD['tr.reject.typeCap']), tile.title);
    assert.ok(!M.q('[data-testid="tr-buy-horse"]').classList.contains('cap'), 'the other cards are not');
    assert.equal(X.capWhy(S.rs, 'p1', 'archer', null), 'typeCap');
    clearLane(S); X.tapTile('archer');
    assert.ok(M.log.toasts.includes(RUD['tr.reject.typeCap']), 'the tap says why: ' + M.log.toasts.join(' | '));
    // the engine's own reasons: typeCap passes through, 'cap' below the type limit = the army limit, none → null
    assert.equal(X.capWhy(S.rs, 'p1', 'horse', { whyElixir: 'typeCap' }), 'typeCap');
    assert.equal(X.capWhy(S.rs, 'p1', 'horse', { why: 'cap', whyElixir: 'cap' }), 'cap');
    assert.equal(X.capWhy(S.rs, 'p1', 'horse', { whyElixir: 'elixir' }), null);
    assert.equal(X.capWhy(S.rs, 'p1', 'cannon', { whyElixir: 'cannonCap' }), 'cannonCap');
    for (const k of ['tr.reject.typeCap', 'tr.reject.cap', 'tr.reject.side', 'tr.reject.lane', 'tr.reject.cmd', 'tr.max', 'tr.squad', 'tr.res.sFort']) {
      assert.ok(RUD[k] && END[k], k); assert.ok(!/[A-Za-z]/.test(RUD[k].replace(/\{\w+\}/g, '')), 'RU without Latin: ' + k);
    }
    const css = require('fs').readFileSync(path.join(ROOT, 'css/treasure.css'), 'utf8');
    assert.ok(/\.tr-tile\.cap \.tr-tile-max/.test(css) && /\.tr-tile\.bt\.cap \.tr-tile-pic/.test(css) && /grayscale\(1\)/.test(css), 'grey + the mark');
  } finally { M.done(); }
});

test('V2 UI 4: fort points at the gong (SCORE.fort) — the battle-end banner and the results table «Форты к гонгу»', () => {
  const M = mount({ deploy: false });
  try {
    const S = M.S;
    S.rs.rt = true;                                                    // the real-time match (the game creates it with rt: true)
    S.rs.islands.forEach(i => { i.rubble = false; i.owner = i.id === 'e' ? 'p2' : 'p1'; });
    const a = TR.score(S.rs, 'p1').points.fort, b = TR.score(S.rs, 'p2').points.fort;
    clearLane(S);
    TR.apply(S.rs, { kind: 'timeUp' });
    // ADDENDUM 27 B: 0–0 towers → the overtimes; run the second one out at once → the points decide (the forts score)
    if (!S.rs.over && S.rs.ot) { S.rs.ot.n = 2; S.rs.ot.endT = S.rs.t; TR.apply(S.rs, { kind: 'tick', ms: 100 }); }
    assert.ok(S.rs.over && S.rs.over.reason === 'points', 'points after the overtimes');
    M.clock.add(40);                                                   // the loop sees the match is over
    assert.equal(S.phase, 'over');
    if ((BASE.data.TREASURE_V8.SCORE || {}).fort) assert.ok(a === 13 && b === 5, 'forts 5 + castle 8 : fort 5 → ' + a + ' : ' + b);
    if (a || b) {
      const rec = laneRecs(S).find(r => r.sub && r.sub.indexOf('Форты') >= 0);
      assert.ok(rec && rec.sub.includes('Форты к гонгу: +' + a + ' : +' + b), 'the banner: ' + JSON.stringify(laneRecs(S)));
    }
    // the shared results screen (js/ui-screens.js): a «Форты к гонгу» row; none when the match does not count forts
    const log = { toasts: [], go: [], finished: [] };
    const selfWas = Object.getOwnPropertyDescriptor(global, 'self');
    global.self = { BC: ns('ru', log) };
    let SC; try { SC = fresh('js/ui-screens.js', 'screens', global.self.BC); } finally { if (selfWas) Object.defineProperty(global, 'self', selfWas); else delete global.self; }
    const g = { score: { p1: { gold: 0, kills: 0, general: 0, forts: 2, total: 13, points: { gold: 0, kills: 0, general: 0, fort: 13 } },
      p2: { gold: 0, kills: 0, general: 0, forts: 1, total: 5, points: { gold: 0, kills: 0, general: 0, fort: 5 } } } };
    const tb = SC.scoreTable(g), row = tb.querySelector('[data-testid="res-tr-s-fort"]');
    assert.ok(row, 'the fort row'); assert.equal(row.querySelector('.res-tr-sl').textContent, 'Форты к гонгу');
    assert.equal(row.querySelector('b.me').textContent, '+13'); assert.equal(row.querySelector('b.foe').textContent, '+5');
    const kids = [...tb.children].map(e => e.getAttribute('data-testid'));
    assert.ok(kids.indexOf('res-tr-s-fort') === kids.indexOf('res-tr-s-total') - 1, 'just above the total');
    const old = { score: { p1: { gold: 3, kills: 1, general: 0, total: 5, points: { gold: 3, kills: 2, general: 0 } }, p2: { gold: 0, kills: 0, general: 0, total: 0, points: { gold: 0, kills: 0, general: 0 } } } };
    assert.equal(SC.scoreTable(old).querySelector('[data-testid="res-tr-s-fort"]'), null, 'no SCORE.fort → no row');
    // ui-app.finishTreasure hands the engine's score (with points.fort) to the results
    const js = require('fs').readFileSync(path.join(ROOT, 'js/ui-app.js'), 'utf8');
    assert.ok(/score: o\.score \|\|/.test(js));
  } finally { M.done(); }
});

test('V2 UI 5: the canister splash — a «splash» event or a shot with splash: [ids] → a small short burst at each figure hit', () => {
  const M = mount({ deploy: false });
  try {
    const S = M.S, X = M.X;
    const foes = S.rs.units.filter(u => u.side === 'p2' && u.type === 'foot').slice(0, 3).map(u => u.id);
    assert.deepEqual(X.splashIds({ t: 'splash', ids: foes }), foes);
    assert.deepEqual(X.splashIds({ t: 'splash', targets: [{ id: foes[0] }] }), [foes[0]]);
    assert.deepEqual(X.splashIds({ t: 'fire', cannon: 'p1:CN-L', splash: [foes[1], { id: foes[2] }] }), [foes[1], foes[2]]);
    assert.equal(X.splashIds({ t: 'fire', cannon: 'p1:CN-L' }), null); assert.equal(X.splashIds({ t: 'splash', ids: [] }), null);
    X.rtEvents([{ t: 'splash', by: 'p1:CN-L', ids: foes.slice(0, 2) }]);
    const b = S.over.querySelectorAll('.tr-splash');
    assert.equal(b.length, 2, 'one burst per figure hit');
    assert.ok(S.over.querySelector('[data-testid="tr-splash-' + foes[0] + '"]'));
    const px = parseFloat(b[0].style.width); assert.ok(px >= 16 && px <= 34, 'small: ' + px);
    X.splashAt(['nobody']);
    assert.equal(S.over.querySelectorAll('.tr-splash').length, 2, 'an unknown id draws nothing');
    const css = require('fs').readFileSync(path.join(ROOT, 'css/treasure.css'), 'utf8');
    assert.ok(/@keyframes tr-splash\{/.test(css) && /\.tr-splash\{[^}]*animation:tr-splash \.5s/.test(css) && /prefers-reduced-motion: reduce\)\{ \.tr-splash/.test(css), 'short, transform / opacity, reduced motion respected');
  } finally { M.done(); }
});

test('V2 UI 6: polish — a fort taken / lost is a compact pill just above the castle (out of the top 15 %, ~1.5 s); the real flank engine drives the strip', () => {
  const calls = [];
  const spy = Object.assign({}, TR, { apply(rs, inp) { calls.push(inp); return TR.apply(rs, inp); } });
  const M = mount({ deploy: false, tr: spy });
  try {
    const S = M.S, X = M.X;
    clearLane(S);
    const isl = S.rs.islands.find(i => i.id === 'e'); isl.owner = 'p2'; S.ds = TR.clone(S.rs);
    X.rtEvents([{ t: 'capture', island: 'e', side: 'p2', by: null, fight: false }]);
    assert.equal(S.banner.textContent, 'Восточный форт: потерян');
    assert.ok(S.banner.classList.contains('pill') && S.banner.classList.contains('foe'), S.banner.className);
    assert.equal(S.laneNow.ms, 1500);
    assert.ok(S.root.classList.contains('lane-pill'), 'the Generals\' bubbles step aside');
    const css = require('fs').readFileSync(path.join(ROOT, 'css/treasure.css'), 'utf8');
    assert.ok(/\.tr8 > \.tr-banner\.pill\{ top:calc\(var\(--tr-top, 58px\) \+ \(100% - var\(--tr-top, 58px\) - var\(--tr-cmd, 148px\)\) \* 0\.3\); min-height:0; max-width:60%;/.test(css), 'just above the castle (30 % down the field, out of the top 15 %), ≤ 60 % wide');
    assert.ok(!/\.tr-banner\.pill\{ top:calc\(var\(--tr-top, (58|60)px\) \+ 8px\)/.test(css), 'never on the top edge (the enemy General / flank marks)');
    // the real §2.2 engine: the strip sends { kind: 'flank' }; no contact yet → a calm full bar; «Помощник» is a logged input
    if (typeof TR.flankOf === 'function') {
      assert.equal(X.flankMode(S.rs), 'engine');
      X.flank.tap('C'); X.flank.pick('hold');
      assert.equal(S.rs.flank.p1.C.cmd, 'hold'); assert.equal(M.q('[data-testid="tr-fl-C"]').getAttribute('data-cmd'), 'hold');
      const pw = X.flankPower(S.rs, 'p1', 'L');
      if (pw.foe === 0) assert.equal(M.q('[data-testid="tr-fl-bar-L"]').dataset.tone, 'clear');
      X.flank.tap('L'); X.flank.assist();
      assert.ok(calls.some(c => c.kind === 'assist' && c.side === 'p1' && c.on === S.assist), 'the helper toggle is the engine input: ' + JSON.stringify(calls.filter(c => c.kind === 'assist')));
      assert.equal(S.rs.cfg.assist.p1, S.assist);
    }
  } finally { M.done(); }
});

// ---------------------------------------------------------------- the cleanup pass (real-time results, fallen General)
test('Cleanup 1: real-time results — no «Ходов» / «Ставка» / «Боёв выиграно»; the points table (with «Форты к гонгу») + battle time, kills, forts taken; turn saves keep their items', () => {
  const M = mount({ deploy: false });
  try {
    const log = { toasts: [], go: [], finished: [] };
    const selfWas = Object.getOwnPropertyDescriptor(global, 'self');
    global.self = { BC: ns('ru', log) };
    let SC; try { SC = fresh('js/ui-screens.js', 'screens', global.self.BC); } finally { if (selfWas) Object.defineProperty(global, 'self', selfWas); else delete global.self; }
    const score = { p1: { gold: 5, kills: 10, general: 0, total: 30, points: { gold: 5, kills: 20, general: 0, fort: 5 } },
      p2: { gold: 19, kills: 15, general: 0, total: 62, points: { gold: 19, kills: 30, general: 0, fort: 13 } } };
    const base = { reason: 'time', round: 6, campHp: { p1: 100, p2: 100 }, castle: 'p2', banked: { p1: 5, p2: 19 }, stats: { won: 11, kills: 10, heroes: {} }, foe: { kills: 15 }, score };
    const rt = SC.treasureBlock(Object.assign({}, base, { rt: true, ms: 93600, kills: { p1: 10, p2: 15 }, forts: { p1: 1, p2: 3 } }), { reward: { xp: 69, gold: 125 } });
    const q = (el, id) => el.querySelector('[data-testid="' + id + '"]');
    for (const id of ['res-tr-camp', 'res-tr-fights', 'res-tr-gold']) assert.equal(q(rt, id), null, 'gone in real time: ' + id);
    assert.ok(!/Ходов|Ставка|Боёв выиграно/.test(rt.textContent), 'no turn-era words: ' + rt.textContent);
    assert.ok(q(rt, 'res-tr-score') && q(rt, 'res-tr-s-fort'), 'the points table with «Форты к гонгу»');
    assert.equal(q(rt, 'res-tr-time').querySelector('b').textContent, '1:34');
    assert.equal(q(rt, 'res-tr-time').querySelector('small').textContent, 'Время боя');
    assert.equal(q(rt, 'res-tr-kills').querySelector('b').textContent, '10 : 15');
    assert.equal(q(rt, 'res-tr-forts').querySelector('b').textContent, '1 : 3');
    assert.equal(q(rt, 'res-tr-xp').querySelector('b').textContent, '+69');
    assert.ok(/Замок: вражеский/.test(q(rt, 'res-tr-castle').textContent) && /награда \+125 золота/.test(rt.textContent));
    // an old turn-mode save keeps its items
    const turn = SC.treasureBlock(base, null);
    assert.ok(q(turn, 'res-tr-camp') && q(turn, 'res-tr-fights') && /Ходов 6/.test(turn.textContent), 'turn mode unchanged');
    for (const k of ['tr.res.time', 'tr.res.killed', 'tr.res.forts']) {
      const ru = BASE.i18n.DICT.ru[k]; assert.ok(ru && BASE.i18n.DICT.en[k], k);
      assert.ok(!/[A-Za-z]/.test(ru), 'RU without Latin: ' + k);
    }
    // ui-app.finishTreasure hands the real-time facts over
    const js = require('fs').readFileSync(path.join(ROOT, 'js/ui-app.js'), 'utf8');
    assert.ok(/rt: !!rs\.rt \|\|/.test(js) && /ms: rs\.rt \? rs\.t/.test(js) && /forts: \{ p1: \(st\.captures/.test(js));
  } finally { M.done(); }
});

test('Cleanup 2: the fallen General — a grey medallion with the morale-down badge, then «Знамя поднято» swaps it for a flag badge', () => {
  const M = mount({ deploy: false });
  try {
    M.rs.camps.p1.hp = 0; M.rs.camps.p1.fallen = true; M.rs.camps.p1.rallied = false;
    M.S.ds = TR.clone(M.rs); M.X.renderAll();
    const gen = M.q('[data-testid="tr-gen-p1"]'), mor = M.q('[data-testid="tr-morale-p1"]');
    assert.ok(gen.classList.contains('fallen') && !gen.classList.contains('rallied'), 'fallen, morale broken');
    assert.equal(mor.dataset.k, 'down'); assert.equal(mor.title, 'Боевой дух упал');
    M.rs.camps.p1.rallied = true; M.S.ds = TR.clone(M.rs); M.X.renderAll();
    assert.ok(gen.classList.contains('fallen') && gen.classList.contains('rallied'), 'still fallen, the banner raised');
    assert.equal(mor.dataset.k, 'flag'); assert.equal(mor.title, 'Знамя поднято!');
    const css = require('fs').readFileSync(path.join(ROOT, 'css/treasure.css'), 'utf8');
    assert.ok(/\.tr-gen\.fallen \.tr-gen-face::after\{/.test(css) && /\.tr-gen\.fallen\.rallied \.tr-morale\{/.test(css), 'the mourning band, the green badge');
  } finally { M.done(); }
});

test('ADDENDUM 27 B UI: the Ставка + towers are drawn for both sides; a hit flashes and shows its HP bar, a fall shows the rubble and the banner; the overtime banner', async () => {
  const M = mount({ deploy: false });
  try {
    // merge pass: every structure part is its own box in the figures' layer (.tr-toks › .tr-st), stacked by its foot line
    const S = M.S, boxes = () => Array.from(S.tokL.querySelectorAll('.tr-st')), layer = () => ({ innerHTML: boxes().map(b => b.innerHTML).join('') });
    S.rs.rt = true;                                                    // the real-time match (the game creates it with rt: true)
    S.ds = TR.clone(M.rs); M.X.renderAll(true);
    assert.equal(boxes().length, 8, 'two sides × (the Ставка back + front, 2 towers)');
    assert.ok(boxes().every(b => b.parentNode === S.tokL && +b.style.zIndex > 0), 'in the token layer with a depth');
    assert.equal(layer().innerHTML.split('class="tr8-struct ').length - 1, 6, 'two sides × (the Ставка + 2 towers)');
    const hb = boxes().find(b => b.dataset.struct === 'hq:p1' && b.dataset.part === 'back'), hf = boxes().find(b => b.dataset.struct === 'hq:p1' && b.dataset.part === 'front');
    assert.ok(+hb.style.zIndex < +hf.style.zIndex, 'the tent behind the front stakes');
    const gk = S.dom['p1:K'], gz = gk && +gk.el.style.zIndex;
    assert.ok(gz && +hb.style.zIndex <= gz && gz <= +hf.style.zIndex, 'the General stands inside the ring: ' + [hb.style.zIndex, gz, hf.style.zIndex]);
    assert.ok(/data-id="hq:p1"/.test(layer().innerHTML) && /data-id="tower:p2:R"/.test(layer().innerHTML));
    // a hit → the flash class + the HP bar (the engine's own events through the live event path)
    const T = M.rs.structs.p2.L, out = [];
    TR._.structHit(M.rs, T, 'p1', null, 'cannon', 40, out);
    M.X.rtEvents(out);
    assert.ok(/data-id="tower:p2:L" data-state="(ok|hit)"/.test(layer().innerHTML));
    assert.ok(/tr8-tower[^"]*is-flash/.test(layer().innerHTML), 'the hit flash');
    assert.ok(/tr8-st-hp/.test(layer().innerHTML), 'the HP bar while damaged');
    await new Promise(r => setTimeout(r, 400));
    assert.ok(!/is-flash/.test(layer().innerHTML), 'the flash ends');
    // the fall
    const out2 = []; TR._.structHit(M.rs, T, 'p1', null, 'cannon', 999, out2);
    M.X.rtEvents(out2);
    assert.ok(/data-id="tower:p2:L" data-state="down"/.test(layer().innerHTML), 'the rubble');
    assert.ok(M.log.toasts.some(t => /Вражеская башня разрушена/.test(t)), 'the banner: ' + JSON.stringify(M.log.toasts.slice(-3)));
    // HQ FIX: the first tower down opens the enemy Ставка — the dome drops, a pill «Ставка открыта!» hangs over it
    assert.ok(out2.some(e => e.t === 'hqOpen' && e.side === 'p2'));
    const pill = S.over.querySelector('[data-testid="tr-hqopen"]');
    assert.ok(pill && /Ставка открыта!/.test(pill.textContent), 'the open-Ставка pill');
    assert.ok(!/tr8-hq-shield/.test(boxes().filter(b => b.dataset.struct === 'hq:p2').map(b => b.innerHTML).join('')), 'no dome on the open Ставка');
    assert.ok(/tr8-hq-shield/.test(boxes().filter(b => b.dataset.struct === 'hq:p1').map(b => b.innerHTML).join('')), 'our Ставка still shielded');
    // 1–1 at the whistle → overtime 1: «Овертайм: эликсир ×2», the battle goes on
    const out3 = []; TR._.structHit(M.rs, M.rs.structs.p1.R, 'p2', null, 'cannon', 999, out3); M.X.rtEvents(out3);
    S.clk.match = 50; M.X.advance(100);
    assert.ok(M.rs.ot && M.rs.ot.n === 1 && !M.rs.over);
    for (let k = 0; k < 60 && !M.log.toasts.some(t => t === 'Овертайм: эликсир ×2'); k++) { await new Promise(r => setTimeout(r, 100)); M.clock.add(100); }   // the lane shows one line at a time
    assert.ok(M.log.toasts.some(t => t === 'Овертайм: эликсир ×2'), 'the overtime banner: ' + JSON.stringify(M.log.toasts.slice(-4)));
    assert.ok(!M.log.toasts.some(t => t === 'Ставка открыта!'), 'the open-Ставка line is a pill over the Ставка, not a lane banner');
    assert.equal(S.phase, 'live');
  } finally { M.done(); }
});
