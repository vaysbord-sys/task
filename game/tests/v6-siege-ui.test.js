/* V6 «Осада» screen (js/ui-siege.js, BC.siegeui) and its entry (js/ui-app.js): the size table fits with no scroll at 360×640,
 * 390×844 and 1280×720; the hub's mode segment has three options incl. Siege; '#/siege' is a route that is never resumed
 * (mount without a match → hub); ☰ in Siege is the real-time panel (Resume + Quit); M.finishSiege maps a fixture sgEnd onto
 * the results params (win / loss / draw); the beat tracker keeps ONE focus and the veil only during a fight (beats timeline). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BASE = require('./load.js');

const ROOT = path.join(__dirname, '..');
// V7: the engine fixture of the turn-based Siege (no towers; turns, King ❤ + material)
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/siege-events.json'), 'utf8'));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
function fresh(file, BCns) {
  const p = require.resolve(path.join(ROOT, file)), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns;
  try { return require(p); } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
const SUI = fresh('js/ui-siege.js', Object.assign({ engine: {} }, BASE)).siegeui;

test('V6 siege UI 1: the size table fits with no scroll (phones: board side to side W − 8, ≥ 340 px; desktop beside the panels)', () => {
  [[360, 640], [390, 844], [412, 915], [375, 667]].forEach(([W, H]) => {
    const z = SUI._.sizes(W, H);
    assert.equal(z.desk, false, W + '×' + H + ' is a phone layout');
    const sum = z.top + z.foe + z.board + z.pilot + z.coach + z.turn + z.reserve + z.elix + 7 * z.gap + z.pad;   // V7: + the turn row
    assert.ok(sum <= H, W + '×' + H + ': rows ' + sum + ' > ' + H);
    assert.ok(z.board >= 340, W + '×' + H + ': board ' + z.board);
    assert.equal(z.board, W - 8, W + '×' + H + ': the board goes side to side');
    assert.ok(z.turn >= 28, W + '×' + H + ': the turn row ≥ 28 px (a tap target for «Готово»)');
  });
  const d = SUI._.sizes(1280, 720);
  assert.equal(d.desk, true);
  assert.ok(d.top + d.board + d.pilot + d.coach + 3 * d.gap + d.pad <= 720, 'desktop column fits 720');
  assert.ok(d.board + 2 * d.side + 40 <= 1280, 'desktop: board + both panels fit 1280');
});

test('V6 siege UI 2: the mode segment lists Siege with its «НОВОЕ» ribbon; ≤ 2 taps from the hub', () => {
  const UA = fresh('js/ui-app.js', Object.assign({}, BASE));
  // owner V12: COMMANDER (aibattle) is the first / default card; then Classic / Auto / Siege / BASH BATTLE (treasure)
  // owner: ONE «COMMANDER» card (its version I..IV is a Settings dropdown, IV the default); every version stays a valid mode
  assert.deepEqual(UA.app.PLAY_CARDS, ['aibattle', 'classic', 'auto', 'siege', 'treasure'], 'one COMMANDER card, then the other modes');
  assert.ok(UA.app.PLAY_CARDS.indexOf('siege') >= 0, 'Siege is one of the mode cards');
  assert.deepEqual(UA.app.PLAYS, ['aibattle', 'aibattle2', 'aibattle3', 'aibattle4', 'classic', 'auto', 'siege', 'treasure']);
  assert.deepEqual(UA.app.CMD_VERS, ['aibattle', 'aibattle2', 'aibattle3', 'aibattle4']);
  assert.equal(UA.app.SETTINGS0.play, 'aibattle4', 'COMMANDER IV is the default mode');
  assert.equal(UA.app.SETTINGS0.cmdVer, 'aibattle4', 'the COMMANDER card plays IV by default');
  ['aibattle', 'aibattle2', 'aibattle3', 'aibattle4'].forEach(v => assert.equal(UA.app.playCard(v), 'aibattle', v + ' lights the one COMMANDER card'));
  assert.equal(UA.app.playCard('siege'), 'siege');
  assert.equal(UA.app.normPlay('siege'), 'siege');
  const src = read('js/ui-app.js');
  assert.match(src, /'data-testid', 'play-' \+ b\.dataset\.v/, 'every option has data-testid play-<mode> (play-siege)');
  assert.match(src, /play-siege-new/, 'the «НОВОЕ» ribbon until the first Siege match');
  assert.match(src, /M\.startSiege = function/);
  assert.match(src, /if \(siegePlay && BC\.siege && BC\.siegeui\) \{ M\.startSiege\(/, 'the hub\'s PLAY (M.startMatch) starts a Siege match when Siege is chosen');
  assert.match(read('js/ui-screens.js'), /A\(\)\.current\(\) !== 'siege'/, 'the setup does not push the Classic match screen over Siege');
});

test('V6 siege UI 3: #/siege is a route, and mounting it without a live match goes back to the hub (never saved)', () => {
  const UA = fresh('js/ui-app.js', Object.assign({}, BASE));
  UA.app.go('siege', { probe: 7 });
  assert.equal(UA.app.routeParams('siege').probe, 7, "ROUTES has 'siege'");
  UA.app.go('nowhere', { probe: 8 });
  assert.equal(UA.app.routeParams('hub').probe, 8, 'an unknown route is the hub');
  assert.match(read('js/ui-app.js'), /name === 'siege' && !\(routeParams\.siege && routeParams\.siege\.rs && !routeParams\.siege\.rs\.over\)/, 'the router drops a dead Siege route');
  const gone = [];
  const sui = fresh('js/ui-siege.js', Object.assign({ engine: {} }, BASE, { app: { go: (n, p, o) => gone.push([n, o && o.replace]) }, siege: { create() {} } })).siegeui;
  sui.screen.mount({}, {});
  assert.deepEqual(gone, [['hub', true]], 'no rs → hub');
  const sui2 = fresh('js/ui-siege.js', Object.assign({ engine: {} }, BASE, { app: { go: (n, p, o) => gone.push([n, o && o.replace]) } })).siegeui;
  sui2.screen.mount({}, { rs: {} });
  assert.deepEqual(gone[1], ['hub', true], 'no engine → hub');
});

test('V6 siege UI 4: ☰ in Siege is the real-time panel: Resume + «Выйти из боя», its own how-to sheet', () => {
  const src = read('js/ui-app.js');
  assert.match(src, /if \(ctx\.kind === 'siege'( \|\| ctx\.kind === 'treasure')?( \|\| ctx\.kind === 'aibattle')?\) inRT = true;/);
  const blk = src.slice(src.indexOf('if (inRT) {'), src.indexOf('} else if (inMatch) {'));
  assert.match(blk, /quitBtn\(s, ctx\.onQuit\)/, 'the real-time block has the Quit button');
  assert.match(blk, /'data-testid': 'resume'/);
  assert.match(read('js/ui-siege.js'), /kind: 'siege', onQuit: quit, onHowto:/);
});

test('AI BATTLE entry: startMatch does NOT force the classic match route over a mode that owns its own screen', () => {
  // the regression: startMatch(…) → M.start routes a dedicated real-time screen (rt / siege / treasure / aibattle), then the
  // post-start guard must leave it alone. A mode missing from this list bounces straight back to the hub ("spinning generals").
  const src = read('js/ui-screens.js');
  const m = src.match(/if \(A\(\)\.current\(\) !== 'rt'[^\n]*A\(\)\.go\('match'/);
  assert.ok(m, 'the startMatch post-start guard exists');
  ['rt', 'siege', 'treasure', 'aibattle'].forEach((r) => {
    assert.match(m[0], new RegExp("A\\(\\)\\.current\\(\\) !== '" + r + "'"), r + ' must be excluded from the force-to-match guard');
  });
});

test('V6 siege UI 5: M.finishSiege maps the fixture sgEnd onto the results params (win / loss / draw) and ☰ Quit goes to the hub', () => {
  const end = FX.samples.sgEnd;
  const cases = [['win', Object.assign({}, end)], ['loss', Object.assign({}, end, { winner: 'p2' })], ['draw', Object.assign({}, end, { winner: null, draw: true, reason: 'draw' })]];
  cases.forEach(([kind, over]) => {
    const UA = fresh('js/ui-app.js', Object.assign({}, BASE));
    const m0 = UA.app.progress.matches;
    const rs = { t: over.ms, over, stats: over.stats, s: { board: [], cfg: { armies: { p1: 'tokugawa', p2: 'maurya' } } } };
    UA.match.finishSiege(rs, { kind: 'quick', opponent: 'veteran', siege: true });
    const r = UA.app.routeParams('results');
    assert.equal(r.win, kind === 'win', kind + ': win flag');
    assert.equal(r.draw, kind === 'draw', kind + ': draw flag');
    assert.equal(r.human, 'p1'); assert.equal(r.kind, 'quick');
    assert.equal(r.meta.siege.reason, over.reason);
    assert.ok(!('towers' in r.meta.siege), 'V7: no towers');
    assert.equal(r.meta.siege.kingKill, !!over.kingKill);
    assert.equal(r.meta.siege.turns, over.turns);
    assert.deepEqual(r.meta.siege.eatenValue, over.eatenValue);
    assert.deepEqual(r.meta.siege.kingHp, over.kingHp);
    assert.deepEqual(r.meta.siege.eaten, over.eaten);
    assert.equal(r.meta.siege.late, !!over.late);
    assert.deepEqual(r.meta.siege.stats, over.stats.p1);
    assert.deepEqual(r.meta.siege.foe, over.stats.p2);
    assert.equal(UA.app.progress.matches, m0 + 1, 'counted once');
  });
  const UA = fresh('js/ui-app.js', Object.assign({}, BASE));
  UA.app.go('results', { stale: 1 }, { replace: true });
  UA.match.finishSiege({ t: 5000, over: { winner: 'p2', reason: 'surrender' }, stats: {}, s: { board: [], cfg: { armies: {} } } }, {}, { toHub: true });
  assert.equal(UA.app.routeParams('results').stale, 1, 'Quit does not open the results');
  assert.ok(UA.app.routeParams('hub'), 'Quit lands on the hub');
});

test('V6 siege UI 6: the beat tracker over the beats timeline keeps one focus, the veil only during a fight; beatEnd clears', () => {
  const tr = SUI._.beatTracker(), st = tr.st, evs = FX.beats.events;
  let open = null, fights = 0, veils = 0, starts = 0, waits = 0;
  evs.forEach((e, i) => {
    tr.on(e);
    const id = '#' + i + ' ' + e.t;
    assert.ok(st.focus.length <= 2, id + ': at most the actor and its target');
    assert.ok(new Set(st.focus).size === st.focus.length, id + ': no duplicates');
    if (e.t === 'beatStart') {
      starts++; open = e;
      assert.equal(st.actor, e.actor || null, id + ': the actor');
      assert.equal(st.side, e.side, id + ': the turn marker follows the slot');
      assert.equal(st.veil, false, id + ': no veil during the cue');
      if (e.kind === 'move') assert.deepEqual(st.focus, e.actor ? [e.actor] : [], id + ': a move emphasises its actor only');
    }
    if (e.t === 'rtFight') { fights++; assert.equal(st.veil, true, id + ': veil on'); assert.ok(open, id + ': a fight belongs to an open slot'); }
    if (st.veil) { veils++; assert.ok(open && open.kind === 'fight', id + ': the veil only inside a fight slot (V7: no tower shots)'); }
    if (e.t === 'beatEnd') { assert.deepEqual(st.focus, [], id + ': focus cleared'); assert.equal(st.veil, false, id + ': veil off'); assert.equal(st.side, null, id + ': marker fades'); open = null; }
    if (e.t === 'waitOrder') { waits++; assert.ok(st.wait && st.wait.until === e.until, id + ': your-turn wait'); assert.equal(st.side, e.side); }
    if (e.t === 'pass') assert.equal(st.wait, null, id + ': a pass ends the wait');
  });
  assert.ok(starts >= 3 && fights >= 1 && veils >= 1 && waits >= 1, 'the timeline exercises moves, a fight and a Manual wait');
  // the sim-time safety net: a fight cut by the end of the match never leaves the veil on
  const t2 = SUI._.beatTracker();
  t2.on({ t: 'beatStart', side: 'p1', n: 1, actor: 'a', targetId: 'b', kind: 'fight', at: 0 });
  t2.on({ t: 'rtFight', attId: 'a', defId: 'b', at: 300, lockMs: 2400 });
  assert.equal(t2.tick(2000), false); assert.equal(t2.st.veil, true);
  assert.equal(t2.tick(4000), true); assert.equal(t2.st.veil, false);
  assert.deepEqual(t2.st.focus, ['a']);
});

test('V6 siege UI 7: visual calm in the screen source: no readiness rings / «!» threats; the V7 talk is on; one veil; idle via BC.anim', () => {
  const src = read('js/ui-siege.js'), css = read('css/siege.css');
  assert.doesNotMatch(src, /function rings\(|S\.threats|rtThreat|V\.hop\(/, 'the V5b ring / threat / hop code is gone from Siege');
  assert.match(src, /figs: false,/);
  assert.doesNotMatch(src, /quips: false/, 'V7 (owner: «верни комментарии»): the characters talk in Siege again');
  assert.match(src, /BC\.anim\.idle\(u\.img, \{ id: id \}\)/);
  assert.match(src, /BC\.anim\.clear\(\)/, 'unmount clears every animation');
  assert.match(css, /\.sg\.sg-dim \.sg-veil\{ opacity:\.15;/, 'the veil dims 15 %');
  assert.match(css, /\.sg\.sg-dim \.unit:not\(\.sg-focus\) \.an-idle\{ animation-play-state:paused; \}/);
  assert.match(css, /\.sg \.unit\.sg-focus\{ z-index:35 !important; \}/);
  assert.doesNotMatch(css, /\.sg-ring/, 'no readiness rings');
  const html = read('index.html');
  const at = (s) => { const i = html.indexOf(s); assert.ok(i > 0, 'index.html has ' + s); return i; };
  assert.ok(at('css/rt.css') < at('css/siege.css') && at('css/siege.css') < at('css/anim.css'));
  assert.ok(at('js/ai-rt.js') < at('js/siege.js') && at('js/siege.js') < at('js/ai-siege.js'));
  assert.ok(at('js/ui-field.js') < at('js/data-techniques.js') && at('js/data-techniques.js') < at('js/ui-anim.js'));
  assert.ok(at('js/ui-rt.js') < at('js/ui-siege.js'));
});
