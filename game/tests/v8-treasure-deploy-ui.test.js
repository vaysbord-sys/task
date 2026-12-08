/* V8 «Сокровища» — OWNER-FIX-2 ADDENDUM 18 / 19 on the screen (js/ui-treasure.js, mounted over a tiny fake DOM, tests/dom-shim.js):
 * the deployment (the hand of free widgets, tap a widget then a cell, move / take back a figure, «Как обычно», the hidden enemy
 * behind the veil, «В бой!» and the 30 s countdown → beginBattle), the clocks with an injected time source (the 5:00 battle clock
 * → timeUp → the end of match by points; the 15 s turn timer → passTurn; paused while the app is hidden or the menu is open; the
 * enemy's turn costs a flat charge), the points on the General widgets and the results breakdown (js/ui-screens.js). */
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
function ns(lang, log) {
  const G = Object.assign({}, BASE);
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
  const UI = fresh('js/ui-treasure.js', 'treasureui', ns(o.lang || 'ru', log));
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
async function settle(M, ms) { const end = Date.now() + (ms || 3000); while (Date.now() < end) { await new Promise(r => setTimeout(r, 15)); if (M.S.phase === 'plan' || M.S.phase === 'over') return; } }

test('V8 deploy UI 1: the match opens in the deployment — free hand widgets per type, «В бой!», the countdown ring, the veil, the cells', () => {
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
    assert.equal(M.q('[data-testid="tr-dep-auto"]').textContent, 'Как обычно');
    assert.equal(M.q('[data-testid="tr-dep-left"]').textContent, '30', 'the 30 s ring in the turn chip');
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
    assert.equal(M.rs.phase, 'plan', 'beginBattle'); assert.equal(M.S.phase, 'plan');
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

test('V8 deploy UI 4: the 30 s deployment countdown at 0 → beginBattle (the engine places what is left); nothing to buy while deploying', async () => {
  const M = mount();
  try {
    assert.ok(left(M.X.hand()) > 0);
    M.X.advance(10000);
    assert.equal(M.q('[data-testid="tr-dep-left"]').textContent, '20');
    assert.equal(M.TR_buy = TR.canBuy(M.rs, 'p1', 'foot'), 'phase', 'the engine sells nothing while deploying');
    for (let i = 0; i < 25; i++) M.clock.add(1000);                  // the real ticker: 1 s steps (a throttled tab is capped at 1 s)
    assert.notEqual(M.rs.phase, 'deploy', 'time up → beginBattle');
    await settle(M);
    assert.equal(M.S.phase, 'plan');
    assert.ok(M.rs.units.filter(u => u.side === 'p1').every(u => u.placed !== false), 'the rest placed by the engine');
  } finally { M.done(); }
});

test('V8 clock UI 1: the 15 s turn timer → passTurn; the 5:00 runs in real time (animations too) and pauses while hidden or under the menu', async () => {
  const M = mount({ deploy: false });
  try {
    assert.equal(M.S.phase, 'plan'); assert.equal(M.rs.side, 'p1');
    M.clock.add(800); M.clock.add(800);
    assert.ok(M.S.clk.turn < 15000 && M.S.clk.match < 300000);
    // hidden app: no time passes
    M.dom.setHidden(true); const t0 = M.S.clk.turn;
    for (let i = 0; i < 30; i++) M.clock.add(1000);
    assert.equal(M.S.clk.turn, t0, 'paused while hidden'); assert.equal(M.X.paused(), true);
    M.dom.setHidden(false); assert.equal(M.X.paused(), false);
    // the menu (a .layer sheet) pauses too; the buy sheet does not
    const lay = M.dom.document.createElement('div'); lay.className = 'layer'; M.dom.document.body.appendChild(lay);
    assert.equal(M.X.paused(), true); lay.className = 'layer tr-buy-sheet'; assert.equal(M.X.paused(), false); lay.remove();
    const round0 = M.rs.round;
    M.X.advance(16000);
    assert.notEqual(M.S.phase, 'plan', 'the turn passed');
    assert.ok(M.log.toasts.some(t => /врем|ход/i.test(t)), 'a toast says why');
    assert.ok(M.rs.side === 'p2' || M.rs.round > round0, 'passTurn');
    const m0 = M.S.clk.match, turn0 = M.S.clk.turn, ph0 = M.S.phase;
    // owner: the 5:00 is real time — playback and the enemy's turn eat it too; the 15 s turn timer stays yours only
    for (let i = 0; i < 5; i++) M.clock.add(1000);
    assert.ok(M.S.clk.match <= m0 - 4000, 'animations and the enemy turn run the real-time clock ' + (m0 - M.S.clk.match));
    if (ph0 !== 'plan' && M.S.phase !== 'plan') assert.equal(M.S.clk.turn, turn0, 'the turn timer runs only on your turn');
    assert.equal(M.X.UIK().animMul, 0.5, 'every animation plays twice as fast');
    await settle(M, 8000);
  } finally { M.done(); }
});

test('V8 clock UI 1b: the clock hitting 0 during the enemy turn lets the animation finish, then the match ends by points', async () => {
  const M = mount({ deploy: false });
  try {
    M.X.endTurn();
    assert.notEqual(M.S.phase, 'plan');
    M.S.clk.match = 500; M.X.advance(800);
    assert.equal(M.S.clk.match, 0);
    assert.ok(!M.rs.over || M.rs.over.reason === 'time', 'no cut mid-animation');
    await settle(M, 12000);
    assert.ok(M.rs.over, 'the match ended at the turn change ' + M.S.phase + ' ' + M.S.clkDue); assert.ok(['time', 'draw'].indexOf(M.rs.over.reason) >= 0, 'by the clock: ' + M.rs.over.reason);
  } finally { M.done(); }
});

test('V8 clock UI 2: the 5:00 battle clock (mm:ss, red in the last 30 s) at 0 → timeUp → the end of match by points', async () => {
  const M = mount({ deploy: false });
  try {
    const chip = () => M.q('[data-testid="tr-clock"]');
    assert.equal(chip().textContent, '5:00');
    M.S.clk.match = 31000; M.S.clk.turn = 15000; M.X.advance(500);
    assert.equal(chip().textContent, '0:31'); assert.ok(!chip().parentNode.classList.contains('late') && !M.q('.tr-turn').classList.contains('late'));
    M.X.advance(1000);
    assert.equal(chip().textContent, '0:30'); assert.ok(M.q('.tr-turn').classList.contains('late'), 'red in the last 30 s');
    M.S.clk.turn = 15000; M.X.advance(14000); M.S.clk.turn = 15000; M.X.advance(14000);
    assert.ok(M.S.clk.match <= 2000);
    M.S.clk.turn = 15000; M.X.advance(5000);
    assert.ok(M.rs.over, 'timeUp ends the match'); assert.equal(M.rs.over.reason === 'time' || M.rs.over.reason === 'draw', true);
    assert.ok(M.rs.over.score && M.rs.over.score.p1 && M.rs.over.score.p2, 'the score travels with the result');
    assert.equal(M.S.phase, 'over');
    await new Promise(r => setTimeout(r, 300));
    assert.equal(M.log.finished.length, 1, 'the normal end-of-match flow (finishTreasure)');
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
