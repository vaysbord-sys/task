/* V5b screen (owner's V5 comments): the real-time board side to side like the Classic board, the ☰ menu button back with
 * «Выйти из боя» (a loss, straight back to the hub — real time and Classic), the Manual | Auto switch under the board (BC.rt
 * input {kind:'pilot'}, remembered in settings.rtPilot), and the results screen on one viewport. The one-screen results are a
 * layout property: they are measured with Playwright (no DOM here); these tests pin the size table, the wiring and the flows. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
Object.assign(BC, require('../js/rt.js'), require('../js/ai-rt.js'));
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** a fresh module instance bound to the given namespace (the suite shares one process: restore the cache and global.BC) */
function fresh(file, key, BCns) {
  const p = require.resolve(path.join(ROOT, file)), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns;
  try { return require(p)[key]; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
const RTUI = require('../js/ui-rt.js').rtui;
const M3 = require('../js/ui-m3.js').m3ui;

// ---------------------------------------------------------------- 1. the board as wide as the Classic board
test('V5b size table: phones put the board side to side exactly like Classic (W − 8), the desktop keeps the Classic proportion', () => {
  [[360, 640], [390, 844], [412, 915], [375, 667], [360, 740]].forEach(([W, H]) => {
    const z = RTUI._.sizes(W, H), c = M3.sizes(W, H, false);
    assert.equal(z.desk, false);
    assert.equal(z.bs, c.bs, W + 'x' + H + ': the real-time board is the Classic board size');
    assert.equal(z.bs, W - 8, W + 'x' + H + ': side to side');
    const rows = z.top + z.score + z.foe + z.pilot + z.coach + z.hand + z.elix + 7 * z.gap + z.pad;
    assert.ok(rows + Math.floor(z.bs / 8) * 8 <= H, W + 'x' + H + ': board + hand + elixir + switch fit without scroll (' + (rows + z.bs) + ')');
    assert.ok(z.hand >= 72, 'cards stay tappable');
  });
  // 1280×720: the Classic desktop board (min(720, H − 150, …)) — the score left of it, the hand right of it
  const d = RTUI._.sizes(1280, 720), cd = M3.sizes(1280, 720, true);
  assert.equal(d.desk, true);
  assert.equal(Math.floor(d.bs / 8), Math.floor(cd.bs / 8), 'same board as Classic on 1280×720');
  assert.ok(d.top + d.pilot + d.coach + 2 * d.gap + 2 * d.pad + Math.floor(d.bs / 8) * 8 <= 720);
  // a tall phone: the spare height grows the cards, never a band above the board
  const t = RTUI._.sizes(390, 844);
  assert.ok(t.hand > 104 && t.hand <= 140);
});

test('V5b layout: no dead band above the board (the board no longer takes flex:1), the switch sits between the board and the hand', () => {
  const css = rd('css/rt.css'), src = rd('js/ui-rt.js');
  assert.match(css, /\.rt-board\{ flex:none; align-items:center; \}/);
  assert.doesNotMatch(css, /\.rt-board\{ flex:1 1 auto/);
  assert.match(css, /\.rt-pilot\{[^}]*height:var\(--rt-pilot/);
  const iBoard = src.indexOf("center.appendChild(S.wrap)"), iPilot = src.indexOf('center.appendChild(pilotRow())'), iHand = src.indexOf("sideR.appendChild(h('div.rt-handrow'");
  assert.ok(iBoard > 0 && iPilot > iBoard && iHand > iPilot, 'board → switch → hand');
});

// ---------------------------------------------------------------- 2–3. the menu button and «Выйти из боя»
test('V5b menu: the real-time top bar carries the Classic ☰ button; its panel has Resume and «Выйти из боя» (with a confirm)', () => {
  const src = rd('js/ui-rt.js'), app = rd('js/ui-app.js');
  assert.match(src, /ui\(\)\.menuButton\(function \(\) \{ return \{ kind: 'rt', onQuit: quit \}; \}\)/, 'the same menuButton as Classic (data-testid=menu)');
  assert.match(src, /h\('div\.rt-tr', emo, menuB\)/, 'top right, as in Classic');
  assert.match(src, /'data-testid': 'rt-flag'/, 'the surrender flag stays');
  assert.match(app, /var inRT = ctx\.kind === 'rt';/);
  assert.match(app, /if \(inRT\) \{[\s\S]{0,400}quitBtn\(s, ctx\.onQuit\)/);
  assert.match(app, /quitBtn\(s, function \(\) \{ M\.quit\(\); \}\)/, 'Classic quick / friend matches get the same option');
  assert.match(app, /'data-testid': 'menu-quit'/); assert.match(app, /'data-testid': 'quit-yes'/); assert.match(app, /T\('menu\.quitAsk'\)/);
  assert.match(app, /openSettings\(inMatch \|\| inRT\)/, 'settings open as a sheet over the battle (never leave the screen)');
  // the driver pauses while any sheet is open (the menu and the confirm are both .layer)
  assert.match(src, /function paused\(\) \{ return document\.hidden \|\| !!document\.querySelector\('\.layer:not\(\.out\)'\); \}/);
});

const UA = require('../js/ui-app.js');
function rtMatch(seed) {
  return BC.rt.create({ seed, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'],
    decks: { p1: BC.data.rtDeck(BC.data.RT_DECKS.default) }, autoCards: 'guard' });
}
test('V5b quit (real time): the screen surrenders, the loss is counted, and the hub comes next (no results screen)', () => {
  const app = UA.app, M = UA.match;
  const rs = rtMatch(41);
  for (let i = 0; i < 60; i++) BC.rt.step(rs, []);
  const m0 = app.progress.matches, w0 = app.progress.wins, s0 = app.progress.lossStreak || 0;
  // the screen's quit(), on a stub screen state, through the real M.finishRT
  const calls = [];
  const rtui = fresh('js/ui-rt.js', 'rtui', Object.assign({}, BC, { match: M, app: { go: (r) => calls.push(r), settings: {} } }));
  rtui._.setS({ rs, meta: { kind: 'quick', opponent: 'veteran', army: 'tokugawa', rival: 'maurya', humanSide: 'p1', rt: true }, done: false });
  rtui._.quit();
  assert.equal(rs.over && rs.over.reason, 'surrender');
  assert.equal(rs.over.winner, 'p2', 'a loss');
  assert.equal(app.progress.matches, m0 + 1);
  assert.equal(app.progress.wins, w0);
  assert.equal(app.progress.lossStreak, s0 + 1);
  assert.notEqual(app.routeParams('results').state, rs.s, 'the results screen was not opened');
  assert.equal(rtui._.S().done, true, 'the end timers are off');
  rtui._.setS(null);
  // the normal end still opens the results screen
  const rs2 = rtMatch(42); BC.rt.surrender(rs2, 'p1');
  M.finishRT(rs2, { kind: 'quick', opponent: 'veteran', rt: true });
  assert.equal(app.routeParams('results').state, rs2.s);
});

test('V5b quit (Classic): «Выйти из боя» resigns through the existing surrender path, counts a loss and goes to the hub', async () => {
  const app = UA.app, M = UA.match;
  M.start({ kind: 'quick', army: 'tokugawa', rival: 'maurya', opponent: 'veteran', seed: 5 });
  assert.ok(M.state && !M.state.over);
  const st = M.state, m0 = app.progress.matches, s0 = app.progress.lossStreak || 0;
  M.quit();
  assert.equal(app.progress.matches, m0 + 1, 'counted');
  assert.equal(app.progress.lossStreak, s0 + 1, 'as a loss');
  assert.equal(M.state, null, 'the match is gone');
  assert.equal(M.hasSave(), false, 'no save to resume');
  assert.equal(M._quitToHub, false);
  await new Promise(r => setTimeout(r, 600));            // M.finish opens the results 450 ms later on the normal path
  const shown = app.routeParams('results').state;
  assert.ok(!shown || (shown.cfg && shown.cfg.seed !== st.cfg.seed) || shown === undefined, 'straight to the hub, not the results screen');
});

// ---------------------------------------------------------------- 4. the Manual | Auto switch
function pilotRig(rs, settings) {
  const saved = [], toasts = [];
  const app = { settings: settings || {}, saveSettings: () => saved.push(Object.assign({}, app.settings)), sound() {}, toast: (t) => toasts.push(t) };
  const rtui = fresh('js/ui-rt.js', 'rtui', Object.assign({}, BC, { app, ui: { T: (k) => k } }));
  const S = { rs, queue: [], seq: 0, pilotLocal: app.settings.rtPilot !== false, pilotWant: null, pilotTries: 0, pilotSentTick: -1, pilotEl: null, root: null, selPiece: null };
  rtui._.setS(S);
  return { rtui, S, app, saved, toasts };
}
test('V5b switch: Manual sends BC.rt input {kind:"pilot", side:"p1", on:false} and remembers it in settings.rtPilot', () => {
  const rs = rtMatch(7);
  const { rtui, S, app, saved } = pilotRig(rs);
  assert.equal(rtui._.pilotOn(), true, 'Auto by default');
  rtui._.setPilot(false);
  assert.deepEqual(S.queue.map(x => [x.kind, x.side, x.on]), [['pilot', 'p1', false]]);
  assert.equal(app.settings.rtPilot, false); assert.ok(saved.length >= 1);
  assert.equal(rtui._.pilotOn(), false, 'the switch shows the choice at once');
  rtui._.setPilot(false);
  assert.equal(S.queue.filter(x => x.kind === 'pilot').length, 1, 'never two pilot inputs in one tick');
  // through the real engine: an engine with the pilot input takes it; one without rejects it quietly (no crash, no toast event)
  while (rs.phase === 'count') BC.rt.step(rs, []);
  const inputs = S.queue.splice(0).map(x => Object.assign(x, { tick: rs.tick + 1 }));
  const r = BC.rt.step(rs, inputs);
  if (rs.pilot) {
    assert.equal(rs.pilot.p1, false, 'the engine took Manual');
    assert.ok(r.events.some(e => e.t === 'rtPilot' && e.side === 'p1' && e.on === false));
  } else {
    assert.ok(!r.events.some(e => e.t === 'rtReject' && e.kind !== 'pilot'), 'a rejected pilot input never shows as an order reject');
  }
  rtui._.syncPilot();
  assert.equal(rtui._.pilotOn(), false, 'the switch stays on Manual either way (engine truth or the local choice)');
  assert.equal(S.pilotWant, null);
  rtui._.setPilot(true);
  assert.equal(app.settings.rtPilot, true);
});
test('V5b switch: it follows rs.pilot.p1 every frame; a refused choice is re-sent at most 3 times, never during the countdown', () => {
  const rs = { tick: 10, phase: 'count', over: null, pilot: { p1: true, p2: true } };
  const { rtui, S } = pilotRig(rs);
  rtui._.setPilot(false);
  assert.equal(S.queue.length, 1);
  S.queue.length = 0; rs.tick = 11;                       // the tick ran, the engine kept Auto (counting down)
  rtui._.syncPilot();
  assert.equal(S.queue.length, 0, 'no re-send during the countdown');
  assert.equal(rtui._.pilotOn(), false, 'the choice still shows');
  rs.phase = 'live';
  for (let k = 0; k < 5; k++) { rtui._.syncPilot(); S.queue.length = 0; rs.tick++; }
  assert.equal(S.pilotTries, 3, 'three sends in all');
  rtui._.syncPilot();
  assert.equal(S.pilotWant, null);
  assert.equal(rtui._.pilotOn(), true, 'after three refusals the switch shows the engine (Auto)');
  rs.pilot.p1 = false; rtui._.syncPilot();
  assert.equal(rtui._.pilotOn(), false, 'and it follows the engine when it changes');
});
test('V5b switch: a remembered Manual is sent at mount; the event rtPilot and the reject path are wired; Manual shows its coach line', () => {
  const src = rd('js/ui-rt.js');
  assert.match(src, /pilotLocal: A\(\)\.settings\.rtPilot !== false/);
  assert.match(src, /if \(!S\.pilotLocal && !\(hasPilot\(\) && S\.rs\.pilot\[ME\] === false\)\) \{ S\.pilotWant = false; sendPilot\(false\); \}/);
  assert.match(rd('js/ui-app.js'), /pilot: \{ p1: settings\.rtPilot !== false \}/, 'M.startRT starts a remembered Manual through cfg.pilot');
  assert.match(src, /case 'rtPilot': if \(e\.side === ME\)/);
  assert.match(src, /case 'rtReject': if \(e\.side === ME && e\.kind !== 'pilot'\) reject\(e\.why\)/);
  assert.match(src, /if \(!pilotOn\(\)\) k = 'rt\.pilot\.coach';/);
  assert.match(src, /'data-testid': 'rt-pilot-' \+ v/);
});

// ---------------------------------------------------------------- 5. the results screen on one viewport (CSS contract; measured with Playwright)
test('V5b results: phones and desktop are exactly one viewport tall; the portraits take what is left; the button is never sticky-overlaid', () => {
  const css = rd('css/rt.css');
  const blk = css.slice(css.indexOf('V5b results'));
  assert.match(blk, /@media \(max-width:999px\), \(max-height:599px\)\{\s*\.results\.v41\{ height:100vh; height:100dvh; min-height:0; overflow:hidden;/);
  assert.match(blk, /\.results\.v41 \.res-podium\{ flex:1 1 0; min-height:64px;/);
  assert.match(blk, /\.results\.v41 \.rh-stage\{ flex:1 1 0; min-height:0; height:auto; \}/);
  assert.match(blk, /@media \(min-width:1000px\) and \(min-height:600px\)\{\s*\.results\.v41\{ height:100vh; height:100dvh;/);
  const scr = rd('js/ui-screens.js');
  assert.match(scr, /Math\.round\(rtm\.wasted \|\| 0\)/, 'elixir wasted is a whole number');
});

// ---------------------------------------------------------------- 6. i18n
test('V5b i18n: every new row has EN and RU, RU without Latin letters', () => {
  const D = BC.i18n.DICT;
  ['menu.quit', 'menu.quitAsk', 'menu.quitYes', 'menu.quitNo', 'menu.quitDone', 'rt.pilot', 'rt.pilot.manual', 'rt.pilot.auto', 'rt.pilot.manual.d',
    'rt.pilot.auto.d', 'rt.pilot.coach', 'rt.pilot.toastManual', 'rt.pilot.toastAuto'].forEach(k => {
    assert.ok(D.en[k], 'en ' + k); assert.ok(D.ru[k], 'ru ' + k);
    assert.ok(!/[A-Za-z]/.test(D.ru[k]), 'ru ' + k + ' has Latin: ' + D.ru[k]);
  });
  assert.equal(D.ru['menu.quit'], 'Выйти из боя');
  assert.equal(D.ru['menu.quitAsk'], 'Выйти? Бой будет засчитан как поражение.');
  assert.equal(D.en['menu.quitAsk'], 'Quit? The battle counts as a loss.');
  assert.equal(D.ru['rt.pilot.manual'] + ' | ' + D.ru['rt.pilot.auto'], 'Вручную | Авто');
  assert.equal(D.ru['rt.pilot.coach'], 'Ты управляешь: тапни фигуру, затем клетку');
  assert.equal(D.en['rt.pilot.coach'], "You're in control: tap a piece, then a square");
});
