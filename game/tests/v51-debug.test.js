/* v51-debug.test.js — V51:debug contracts: the turn watchdog (wdCheck / wdApply), late-finish guards on M.play, the
 * battle-screen bookkeeping that replaced body:has() selectors (html.cine-on / cine-up / cine-cover), the audio idle
 * queue, timeout fallbacks on awaited animations, and the name-tag pass-through on my turn. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const UA = require('../js/ui-app.js');
const M = UA.match, E = BC.engine;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function liveState(turnHuman) {
  const s = E.newMatch({ board: 'sekigahara8', tier: 'v4', mode: 'ai', armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' },
    human: ['p1'], seed: 7, clock: { ms: 300000 } });
  if (!turnHuman) s.turn = 'p2';
  return s;
}
function reset() { M.state = null; M.busy = false; M._playing = false; M.paused = false; M.finished = false; M.lesson = null; M.script = null; M._wd = { busy: null, cine: null, ai: null, frozen: null, fired: [] }; }
const ENV = (o) => Object.assign({ route: 'match', hidden: false, cine: false, sheet: false, hist: false, phase: null, phaseAge: null }, o || {});

test('v51 1: watchdog — busy with nothing on top for 10 s forces the ply on; never earlier, never under a sheet / hidden tab', () => {
  reset(); M.state = liveState(true); M.busy = true;
  assert.equal(M.wdCheck(0, ENV()), null);
  assert.equal(M.wdCheck(9000, ENV()), null);
  assert.equal(M.wdCheck(10000, ENV()), 'busy');
  assert.equal(M.wdCheck(10500, ENV()), null, 'the timer restarts after a verdict');
  M._wd.busy = null;
  assert.equal(M.wdCheck(0, ENV({ sheet: true })), null);
  assert.equal(M.wdCheck(20000, ENV({ sheet: true })), null, 'a sheet waits for the player');
  assert.equal(M.wdCheck(40000, ENV({ hidden: true })), null, 'a hidden tab is frozen on purpose');
  assert.equal(M.wdCheck(60000, ENV({ route: 'hub' })), null, 'only on the match screen');
  M.paused = true; assert.equal(M.wdCheck(90000, ENV()), null, 'paused'); M.paused = false;
  M.state.over = { winner: 'p1' }; assert.equal(M.wdCheck(120000, ENV()), null, 'match over');
  reset();
});

test('v51 2: watchdog — a battle screen nobody drives (not busy) goes after 2 s; a frozen phase after 15 s unless it waits for a person', () => {
  reset(); M.state = liveState(true);
  assert.equal(M.wdCheck(0, ENV({ cine: true })), null);
  assert.equal(M.wdCheck(2000, ENV({ cine: true })), 'cine');
  M.busy = true; M._playing = true;
  assert.equal(M.wdCheck(0, ENV({ cine: true, phase: 'die-def', phaseAge: 14000 })), null);
  assert.equal(M.wdCheck(1000, ENV({ cine: true, phase: 'die-def', phaseAge: 15000 })), 'frozen');
  ['tap', 'duel', 'tally', 'time'].forEach(ph => assert.equal(M.wdCheck(0, ENV({ cine: true, phase: ph, phaseAge: 60000 })), null, ph + ' waits for a person'));
  M._playing = false;
  assert.equal(M.wdCheck(0, ENV({ cine: true, phase: 'hold', phaseAge: 60000 })), null, 'the human STOP dial waits (it has its own idle STOP)');
  M._playing = true;
  assert.equal(M.wdCheck(0, ENV({ cine: true, phase: 'hold', phaseAge: 60000 })), 'frozen', 'the AI hold phase never waits');
  assert.equal(M.wdCheck(0, ENV({ cine: true, phase: 'sequence', phaseAge: 60000, sheet: true })), null);
  reset();
});

test('v51 3: watchdog — an idle AI turn is started after 3 s (not in lessons / scripted missions, not in hot-seat)', () => {
  reset(); M.state = liveState(false);
  assert.equal(M.wdCheck(0, ENV()), null);
  assert.equal(M.wdCheck(3000, ENV()), 'ai');
  M._wd.ai = null; M.lesson = { done: false };
  assert.equal(M.wdCheck(0, ENV()), null); assert.equal(M.wdCheck(9000, ENV()), null, 'lessons hold the AI on purpose');
  M.lesson = null; M.script = {}; M._wd.ai = null;
  assert.equal(M.wdCheck(0, ENV()), null); assert.equal(M.wdCheck(9000, ENV()), null, 'scripts too');
  M.script = null; M._wd.ai = null; M.state.cfg.human = ['p1', 'p2'];
  assert.equal(M.wdCheck(0, ENV()), null); assert.equal(M.wdCheck(9000, ENV()), null, 'hot-seat: both sides are people');
  reset();
});

test('v51 4: wdApply(busy) unsticks the shell: busy off, tokens bumped (late finishes ignored), M.after called, a warning logged', () => {
  reset(); M.state = liveState(true); M.busy = true; M._playing = true;
  const tok = M._aiToken, seq = M._playSeq, after = M.after, warn = console.warn;
  let called = 0, warned = '';
  M.after = () => { called++; }; console.warn = (m) => { warned += m; };
  try { M.wdApply('busy'); } finally { M.after = after; console.warn = warn; }
  assert.equal(M.busy, false); assert.equal(M._playing, false);
  assert.equal(called, 1);
  assert.ok(M._aiToken > tok && M._playSeq > seq);
  assert.match(warned, /watchdog/);
  assert.equal(M._wd.fired[M._wd.fired.length - 1].v, 'busy');
  reset();
});

test('v51 5: a late M.play finish (the watchdog already moved on) never clears the next ply\'s busy flag', async () => {
  reset(); M.state = liveState(true); M.view = null;
  M._playSeq = 40;
  const p = M.play(M.state, [], { type: 'move' }, false, 40);
  M._playSeq = 41; M.busy = true;          // the watchdog moved on and the next turn started
  await p;
  assert.equal(M.busy, true, 'the stale finish left the new turn alone');
  const q = M.play(M.state, [], { type: 'move' }, false, 41);
  await q;
  assert.equal(M.busy, false, 'the current finish still clears it');
  reset();
});

test('v51 6: no body:has(.cine…) selectors remain; the html classes and the cover exist; TAP pulse is compositor-only', () => {
  const css = read('css/board.css') + read('css/style.css');
  assert.ok(!/body:has\(\s*\.cine/.test(css), 'body:has(.cine) re-matches the whole page on every .out toggle');
  assert.ok(!/body:has\(\s*\.sup-banner/.test(css));
  assert.match(css, /html\.cine-cover \.match \.board\{ content-visibility:hidden; \}/);
  assert.ok(!/html\.cine-(cover|up|on)[^{,]*(:not\([^)]*\)|\*)\s*[{,]/.test(css), 'V51:fix: no html.cine-* rule with a :not() / * subject (each toggle would restyle the whole page)');
  assert.match(css, /html\.cine-on \.match \.cc-img\{ animation-play-state:paused !important; \}/, 'V51:fix: the hero card idle loop holds still while a battle screen is up');
  assert.match(css, /html\.cine-on \.match \.u-img\{ animation:none !important; \}/, 'V51:fix (round 2): the board units stop breathing (no paused-animation layers) under a battle screen');
  assert.match(css, /\.cine-v4 \.cine-world\{ will-change:transform; \}/, 'V51:fix (round 2): the battle world keeps a standing layer (the crit punch-in + shake stay on the compositor)');
  assert.match(css, /\.bdg\.new::after\{ opacity:1; \}/, 'V51:fix (round 2): the badge glow fades by opacity (compositor), not by a box-shadow transition');
  const fxs = read('js/ui-fx.js'), qh = fxs.slice(fxs.indexOf('function quipHide('), fxs.indexOf('function quipClear('));
  assert.match(qh, /el\.animate\(\[\{ opacity: 1, transform: 'scale\(1\)' \}, \{ opacity: 0, transform: 'scale\(\.85\)' \}\], \{ duration: 180, easing: 'ease', fill: 'forwards' \}\)/, 'V51:fix (round 2): a quip fades out by WAAPI (a CSS transition after its WAAPI pop-in is refused by the compositor)');
  assert.match(css, /html\.cine-up \.gen-bub\{ visibility:hidden; \}/);
  const m = /@keyframes tapPulse51\{([^@]*?)\}\s*\}/.exec(css);
  assert.ok(m, 'tapPulse51 keyframes');
  assert.ok(!/box-shadow/.test(m[1]), 'the pulse never animates box-shadow');
  assert.match(css, /\.tap-btn\.pulse\{ animation:tapPulse51/);
});

test('v51 7: ui-fx keeps the html classes in step with the battle screens and exports closeAll()', () => {
  const src = read('js/ui-fx.js');
  assert.match(src, /de\.classList\.toggle\('cine-on'/);
  assert.match(src, /de\.classList\.toggle\('cine-up'/);
  assert.match(src, /classList\.add\('cine-cover'\)/);
  assert.equal((src.match(/scrWatch\((rootEl|C\.root)(, true)?\);/g) || []).length, 3, 'every battle-screen mount is watched (v3, v4 — lazily since V52:speed —, time-up)');
  assert.match(src, /closeAll: closeAll/);
  const FX = require('../js/ui-fx.js').fx;
  assert.equal(typeof FX.closeAll, 'function');
  assert.doesNotThrow(() => FX.closeAll(), 'no DOM: a no-op');
});

test('v51 8: audio renders prims / cries from an idle queue that holds while a battle screen is up', async () => {
  const key = require.resolve('../js/audio.js');
  const saved = global.self, cls = new Set(['cine-on']);
  delete require.cache[key];
  global.self = { document: { hidden: false, documentElement: { classList: { contains: c => cls.has(c) } } } };
  let AU;
  try { AU = require('../js/audio.js').audio; } finally { if (saved === undefined) delete global.self; else global.self = saved; delete require.cache[key]; }
  assert.equal(AU.prerender(['tokugawa.ieyasu', 'maurya.chandragupta']), 2);
  assert.equal(AU.idlePending(), 2);
  await new Promise(r => setTimeout(r, 150));
  assert.equal(AU.idlePending(), 2, 'nothing renders while the battle screen is up');
  cls.clear();
  await new Promise(r => setTimeout(r, 900));
  assert.equal(AU.idlePending(), 0, 'the queue drains once the screen is gone');
  const src = read('js/audio.js');
  assert.ok(!/setTimeout\(step, 0\)/.test(src), 'no back-to-back setTimeout(0) render loops');
});

test('v51 9: awaited animations have a timeout fallback; a synchronous fx throw cannot leave M.busy stuck', () => {
  const board = read('js/ui-board.js');
  assert.match(board, /function settle\(an, ms\)/);
  assert.ok(!/an\.finished\.catch\(function \(\) \{\}\)\.then/.test(board), 'hop no longer waits on a bare Animation.finished');
  assert.match(board, /return settle\(an, D\)/);
  const app = read('js/ui-app.js');
  assert.match(app, /catch \(e\) \{ p = Promise\.reject\(e\); \}/);
  assert.match(app, /setInterval\(wdTick, 1000\)/);
  const d20 = read('js/d20.js');
  assert.match(d20, /setTimeout\(function \(\) \{ if \(!done\) end\(\); \}, P\.tm\.total \+ 60\)/, 'a die lands on time even with rAF paused');
});

test('v51 10: on my turn a tap that lands on a leftover name tag over one of my troops selects the troop', () => {
  const inp = read('js/ui-input.js');
  assert.match(inp, /function tagPass\(e\)/);
  assert.match(inp, /if \(!tagPass\(e\)\) return;/);
  const board = read('js/ui-board.js');
  assert.match(board, /V\.tagPassAt && Date\.now\(\) - V\.tagPassAt < 800/);
});

test('v51 11: leaving the match mid-battle drops the selection — back via Continue, the first tap on that troop selects it (no card)', () => {
  reset(); M.state = liveState(true);
  M.ui = { sel: 'e2', card: null, cardMode: null, inspect: null };
  assert.equal(typeof M.resetUI, 'function');
  M.resetUI();
  assert.equal(M.ui.sel, null);
  const hud = read('js/ui-hud.js');
  const un = hud.slice(hud.indexOf('function unmount()'), hud.indexOf('S = null;', hud.indexOf('function unmount()')));
  assert.match(un, /M\(\)\.resetUI\(\)/, 'the match screen unmount resets the selection');
  assert.match(un, /M\(\)\._playing = false/, 'and the "a move is still playing" flag');
  const app = read('js/ui-app.js');
  assert.match(hud, /M\(\)\.clock\.resume\('cine'\)/, 'and releases the clock hold of the battle that went away');
  reset();
});

test('v51 12: a long press opens the card only if the finger is still down one task later (a late pointerup on a busy thread stays a tap)', () => {
  const inp = read('js/ui-input.js');
  assert.match(inp, /var d0 = down;/);
  assert.match(inp, /lpTimer = setTimeout\(function \(\) \{ lpTimer = setTimeout\(function \(\) \{ if \(down !== d0\) return; lpFired = true;/);
});

test('v51 13: an attack chain whose screen went away (back / Continue) resolves late without touching the live turn', async () => {
  // a fresh shell whose BC carries an fx stub (the real one needs a DOM): preRoll resolves only when the test says so
  let release = null, closed = 0, cur = null;
  const stub = { preRoll: () => { cur = { id: 'old' }; return new Promise(r => { release = r; }); }, current: () => cur, closeAll: () => { closed++; cur = null; } };
  const key = require.resolve('../js/ui-app.js'), saved = global.self;
  delete require.cache[key];
  global.self = { BC: Object.assign({}, BC, { fx: stub }) };
  let UA2;
  try { UA2 = require('../js/ui-app.js'); } finally { if (saved === undefined) delete global.self; else global.self = saved; delete require.cache[key]; }
  const M2 = UA2.match, s = liveState(true), me = s.turn, sz = s.size;
  M2.state = s; M2.busy = false; M2.view = null;
  let atk = null;                                  // stage an attack: a foe knight diagonal to one of my pawns
  for (let i = 0; i < s.board.length && !atk; i++) {
    const p = s.board[i]; if (!p || p.side !== me || p.cls !== 'P') continue;
    const r = (i / sz) | 0, c = i % sz;
    for (const rr of [r - 1, r + 1]) for (const cc of [c - 1, c + 1]) {
      if (atk || rr < 0 || rr >= sz || cc < 0 || cc >= sz) continue;
      const j = rr * sz + cc; if (s.board[j]) continue;
      const fi = s.board.findIndex(q => q && q.side !== me && q.cls === 'N'); const f = s.board[fi]; s.board[fi] = null; s.board[j] = f;
      const a = { from: BC.util.idxToSq(i, sz), to: BC.util.idxToSq(j, sz) };
      if ((E.legalMoves(s, a.from) || []).some(m => m.to === a.to && m.type === 'attack')) atk = a; else { s.board[j] = null; s.board[fi] = f; }
    }
  }
  assert.ok(atk, 'an attack to try');
  const p = M2.attack(atk.from, atk.to);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(M2.busy, true); assert.ok(release, 'the STOP screen is up');
  M2._aiToken++;                                   // the screen went away (the match screen's unmount bumps the token)…
  cur = { id: 'new' }; M2.busy = true;             // …and, back via Continue, a newer attack's STOP screen is up
  release({ special: false, power: false, super: false });   // the old dial's idle STOP fires late
  assert.equal(await p, false);
  assert.equal(M2.busy, true, 'the newer attack keeps its busy flag');
  assert.equal(closed, 0, 'the newer battle screen is not closed');
  assert.equal(M2.state.ply, s.ply, 'nothing was applied');
  const src = read('js/ui-fx.js');
  assert.equal((src.match(/C\.abort = cancel;/g) || []).length, 3, 'v3 HOLD, v4 STOP and the wheel can be cancelled by a teardown');
  assert.match(src, /if \(CUR && CUR\.abort\) \{ var ab = CUR\.abort; CUR\.abort = null; ab\(\); \}/);
});

test('v51 14: the TAP button arms by elapsed time (a late 350 ms timer on a loaded phone no longer drops a deliberate tap)', () => {
  const src = read('js/ui-fx.js');
  assert.match(src, /var shownAt = LAST\.tapAt;/);
  // V52:speed — the arm guard comes from THE timing table (BC.timing tapArm, 250 ms; was a literal 350)
  assert.match(src, /if \(!armed && performance\.now\(\) - shownAt >= ARM\) armed = true;\n\s+if \(closed \|\| \(!armed && !force\)\) return( false)?;/);
});

test('v51 15: a name tag ignores the click of the tap that summoned it (no instant card when a troop is tapped on the rival turn)', () => {
  const board = read('js/ui-board.js');
  assert.match(board, /t\.shownAt = Date\.now\(\);/);
  assert.match(board, /if \(Date\.now\(\) - \(V\.tag\.shownAt \|\| 0\) < 400\) return; if \(opts\.onTag && V\.tag\.pid\) opts\.onTag\(V\.tag\.pid\);/);
});

test('v51 16 (fix): the cover goes on at the scrim\'s transitionend, holds through the TAP, skips a skipped battle; a press begun on TAP counts', () => {
  const src = read('js/ui-fx.js');
  assert.match(src, /function scrArm\(up\)/);
  assert.match(src, /scrim\.addEventListener\('transitionend', onEnd\)/, 'the cover waits for the fade-in itself, not a fixed timer');
  assert.match(src, /tid = SCR\.coverT = setTimeout\(go, /, 'a timer stays as the safety net');
  assert.ok(!/dataset\.phase !== 'tap'/.test(src), 'the cover no longer lifts at the TAP (only on out / teardown)');
  assert.match(src, /up\.classList\.contains\('skipped'\) && !de\.classList\.contains\('cine-cover'\)\) coverable = false;/);
  assert.match(src, /b\.addEventListener\('pointerdown', function \(\) \{ pressedOn = true; \}\);/);
  assert.match(src, /if \(pressedOn\) armed = true; close\(false\);/);
  const css = read('css/board.css');
  assert.match(css, /html\.cine-cover \.match > \.m-stage, html\.cine-cover \.match > \.m-top, html\.cine-cover \.match > \.m-right/);
  assert.match(css, /\.cine-v4\[data-phase="sequence"\] \.f-bob/);
  const d20 = read('js/d20.js');
  // V51:fix (round 2): the die is one canvas, redrawn on a pose change only (no 40 CSS-3D face layers); numbers are cached sprites
  assert.match(d20, /var cv = document\.createElement\('canvas'\); cv\.className = 'd20-cv';/, 'one canvas per die');
  assert.ok(!/preserve-3d/.test(d20.slice(d20.indexOf('var CSS ='), d20.indexOf('var injected'))), 'no CSS-3D faces');
  assert.match(d20, /if \(spr\[key\]\) return spr\[key\];/, 'a face number is rendered once, then reused');
});

test('v51 17 (fix round 3): cheaper battle frames — shared face sprites, early cover, quiet HUD refresh, deferred save, stopped loops', () => {
  const d20 = read('js/d20.js');
  assert.match(d20, /var FAM = '', SPRITES = \{\};/, 'the font family and the face sprites are shared by every die of every battle');
  assert.match(d20, /\+ dim, spr = SPRITES;/);
  assert.match(d20, /var key = fontStr\(\) \+ '\|' \+ st \+ '\|' \+ SS \+ /, 'a shared sprite is keyed by everything that draws it (font, size, stroke, scale)');
  assert.match(d20, /SPRITES = \{\}; render\(\);/, 'a late web font drops the shared sprites');
  const fx = read('js/ui-fx.js');
  assert.match(fx, /var early = 0\.65 \* dur \* 1000;/, 'the cover goes on once the ease-out fade is ~99 % opaque');
  assert.match(fx, /scrim\.addEventListener\('transitionstart', onStart\)/);
  assert.match(fx, /if \(t == null \|\| t >= early\) \{ if \(t != null\) go\(\); return; \}/, 'a fade still running is never cut short');
  assert.match(fx, /return afterFrame\(\)\.then\(function \(\) \{ return res; \}\);/, 'the follow-up of a battle runs after the frame that shows the board again');
  assert.match(fx, /setTimeout\(go, 120\);/, 'a hidden tab (no rAF) still goes on');
  const hud = read('js/ui-hud.js');
  assert.match(hud, /if \(quiet\) \{ S\.left\.classList\.add\('on'\); return; \}/, 'a quiet HUD refresh does not force a page reflow');
  const app = read('js/ui-app.js');
  // V52:speed — a plain move saves in an idle moment too (the sync write sat in the tap's task); hidden tab / unload still save at once
  assert.match(app, /var battle = isBattle\(res\.events\);\s*if \(!battle\) idleSave\(\);/, 'a plain move saves in an idle moment');
  assert.match(app, /if \(battle\) idleSave\(\);/, 'a battle ply is saved after its screen, in an idle moment');
  assert.match(app, /requestIdleCallback\(go, \{ timeout: 1500 \}\); else setTimeout\(go, 300\);/);
  const css = read('css/board.css');
  // V52:speed (round 2): the same loops, named by rare classes only (an html-level toggle no longer restyles every <i> / square)
  assert.match(css, /html\.cine-cover \.match \.b-pips\.full \.pip, html\.cine-cover \.match \.elixir \.el-drop, html\.cine-cover \.match \.el-bolt,\s*html\.cine-cover \.match \.t-target::after, html\.cine-cover \.match \.t-pick::after, html\.cine-cover \.match \.unit\.sel \.u-fig\{ animation:none !important; \}/,
    'the hidden match idle loops stop under the cover (and outrank «.elixir[data-value="5"] .el-drops .el-drop.on»)');
});

test('v51 18 (fix round 3, V52): M.act saves a plain move in idle time and a battle ply only after its battle screen', async () => {
  const src = read('js/ui-app.js');
  const i = src.indexOf('var battle = isBattle(res.events);'), j = src.indexOf('if (battle) idleSave();');
  assert.ok(i > 0 && j > i, 'the deferred save follows the play');
  assert.ok(src.slice(i, j).indexOf('M.play(') > 0, 'the idle save is scheduled from the play\'s continuation');
  assert.match(src, /if \(document\.hidden && M\.state && !M\.state\.over && !M\.script\) \{ try \{ M\.save\(\); \}/, 'a tab hidden mid-battle saves at once');
});
