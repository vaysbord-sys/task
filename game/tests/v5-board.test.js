/* v5-board.test.js — V5:board (owner: the view toggle under the board, board mode V2, the general advisor).
 *  (a) the Classic / Historical toggle lives in the bottom-right corner directly under the board;
 *  (b) board mode V1 / V2 is a persisted setting (hub + settings); in V2 the side to move shows Classic pieces and the mover
 *      keeps them until its move has resolved; lessons / campaign stay V1;
 *  (c) the general advisor: event priority, ≤ 1 line per 3 plies, on / off setting, never in lessons / missions. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const UA = require('../js/ui-app.js');
const HUD = require('../js/ui-hud.js').hud;
const A = UA.app;
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const block = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b); assert.ok(i >= 0 && j > i, 'block ' + a); return src.slice(i, j); };

test('V5 board 1: settings — board mode defaults to V1, unknown values normalise, the advisor defaults on', () => {
  assert.equal(A.SETTINGS0.boardMode, 'v1');
  assert.equal(A.SETTINGS0.advisor, true);
  assert.deepEqual(A.BOARD_MODES, ['v1', 'v2']);
  assert.equal(A.normBoardMode('v2'), 'v2');
  assert.equal(A.normBoardMode('V3'), 'v1');
  assert.equal(A.normBoardMode(undefined), 'v1');
  assert.equal(typeof A.setBoardMode, 'function');
  assert.equal(typeof A.setAdvisor, 'function');
  assert.equal(typeof UA.ui.boardSeg, 'function');
});

test('V5 board 2: strings — every V5:board key in EN and RU, RU without Latin letters', () => {
  const src = rd('js/i18n.js');
  const blk = block(src, '// ===== V5:board', '// ===== /V5:board =====');
  const keys = [...blk.matchAll(/\['([a-z0-9.]+)',/g)].map(m => m[1]);
  ['bm.title', 'bm.set', 'bm.v1.d', 'bm.v2.d', 'bm.toast1', 'bm.toast2', 'adv.set'].forEach(k => assert.ok(keys.includes(k), 'key ' + k));
  const I = BC.i18n.DICT;
  keys.forEach(k => {
    assert.ok(I.en[k] && I.ru[k], 'both languages: ' + k);
    assert.doesNotMatch(I.ru[k], /[A-Za-z]/, 'RU has no Latin: ' + k);
  });
});

test('V5 board 3: the view toggle is a child of the board wrap, pinned bottom-right under the board, and the phone keeps a row for it', () => {
  const hud = rd('js/ui-hud.js');
  assert.match(hud, /S\.viewBar = h\('div\.m-viewbar', \{ 'data-testid': 'match-viewbar' \}, ui\(\)\.viewSeg\('m-view'\)\);\s*S\.boardWrap\.appendChild\(S\.viewBar\);/);
  assert.match(hud, /reserve = \(H <= 700 \? 236 : \(H <= 740 \? 262 : 300\)\) \+ 46;/, 'phone layout reserves the toggle row');
  const css = block(rd('css/board.css'), '/* ===== V5:board ===== */', '/* ===== /V5:board ===== */');
  assert.match(css, /\.m-viewbar\{ position:absolute; right:0; top:calc\(100% \+ 10px\);/, 'right edge, just below the board');
  assert.match(css, /\.match:not\(\.desk\) \.m-board[^{]*\{ margin-bottom:56px; \}/, 'the row under the phone board');
  // the toggle keeps the three view modes (it is the shared VIEW segment)
  assert.deepEqual(A.VIEWS, ['cinematic', 'hybrid', 'classic']);
});

test('V5 board 4: V2 — the side to move is Classic; the mover stays Classic while its move resolves; nobody after the end', () => {
  const ds = HUD._v5.dualSide;
  assert.equal(ds({ playing: false, over: false, turn: 'p1' }), 'p1');
  assert.equal(ds({ playing: false, over: false, turn: 'p2' }), 'p2');
  assert.equal(ds({ playing: true, over: false, turn: 'p2' }), undefined, 'keep the current side mid-move');
  assert.equal(ds({ playing: false, over: true, turn: 'p2' }), null);
  const board = rd('js/ui-board.js');
  assert.match(board, /V\.setDual = function \(on, side\)/);
  assert.match(board, /dualMark\(u, p\);/, 'new / updated units pick up the V2 mark');
  const hud = rd('js/ui-hud.js');
  assert.match(hud, /function v2On\(\) \{[\s\S]*?m\.lesson \|\| m\.script\) return false;[\s\S]*?k === 'quick' \|\| k === 'friend';/, 'lessons and campaign stay V1');
  const css = block(rd('css/board.css'), '/* ===== V5:board ===== */', '/* ===== /V5:board ===== */');
  assert.match(css, /html:not\(\[data-view="classic"\]\) \.board\.v2 \.unit\.v2c \.u-fig\{ opacity:0; scale:\.6; \}/);
  assert.match(css, /html:not\(\[data-view="classic"\]\) \.board\.v2 \.unit\.v2c \.u-cls\{ opacity:1; scale:1; \}/);
  assert.match(css, /transition:opacity \.25s ease, scale \.25s/, 'a ~250 ms morph');
});

test('V5 board 5: advisor events — priority, once-only first blood / king danger, side filter', () => {
  const ev = HUD._v5.advEvents;
  const mem = () => ({ firsts: {}, peril: {}, elFull: {} });
  const snap = (p1, p2) => ({ p1, p2 });
  const start = snap({ 'p1-Q': 'Q', 'p1-P1': 'P', 'p1-K': 'K' }, { 'p2-R1': 'R', 'p2-P1': 'P', 'p2-K': 'K' });
  const none = { peril: {}, full: {} };
  // p1 takes a pawn first: first blood for p1, lost piece for p2
  let m = mem();
  let c = ev(start, snap({ 'p1-Q': 'Q', 'p1-P1': 'P', 'p1-K': 'K' }, { 'p2-R1': 'R', 'p2-K': 'K' }), none, m, {});
  assert.deepEqual(c.map(x => x.e + ':' + x.side), ['firstBlood:p1', 'lostPiece:p2']);
  // a later rook capture is a big capture, not a second first blood
  c = ev(snap({ 'p1-Q': 'Q', 'p1-K': 'K' }, { 'p2-R1': 'R', 'p2-K': 'K' }), snap({ 'p1-Q': 'Q', 'p1-K': 'K' }, { 'p2-K': 'K' }), none, m, { only: 'p1' });
  assert.deepEqual(c.map(x => x.e), ['bigCapture']);
  // king danger outranks everything, fires once while the danger lasts
  const k = { peril: { p1: true }, full: { p1: true } };
  c = ev(start, start, k, m, { only: 'p1', elixir: true });
  assert.deepEqual(c.map(x => x.e), ['kingInDanger', 'elixirReady']);
  c = ev(start, start, k, m, { only: 'p1', elixir: true });
  assert.deepEqual(c, [], 'no repeat while it lasts');
  // pawn losses: at most one sigh per 8 plies; officers always count
  const m2 = mem(), pawnGone = snap({ 'p1-Q': 'Q', 'p1-K': 'K' }, start.p2), qGone = snap({ 'p1-P1': 'P', 'p1-K': 'K' }, start.p2);
  assert.deepEqual(ev(start, pawnGone, none, m2, { only: 'p1', ply: 10 }).map(x => x.e), ['lostPiece']);
  assert.deepEqual(ev(start, pawnGone, none, m2, { only: 'p1', ply: 13 }).map(x => x.e), [], 'pawn again too soon');
  assert.deepEqual(ev(start, qGone, none, m2, { only: 'p1', ply: 14 }).map(x => x.e), ['lostPiece'], 'an officer always counts');
  // time low joins when pending
  c = ev(start, start, none, mem(), { timePending: true, home: 'p2', only: 'p2' });
  assert.deepEqual(c.map(x => x.e + ':' + x.side), ['timeLow:p2']);
  // every event the advisor can raise has general lines (js/data-lines.js)
  const L = require('../js/data-lines.js').lines;
  ['matchStart', 'firstBlood', 'bigCapture', 'lostPiece', 'kingInDanger', 'elixirReady', 'timeLow', 'victory', 'defeat'].forEach(e => assert.ok(L.EVENTS.includes(e), e));
});

test('V5 board 6: advisor rate limit (≤ 1 line per 3 plies), ~2.5 s on screen, settings switch, quick / friend only', () => {
  const { advGate, ADV_GAP, ADV_MS } = HUD._v5;
  assert.equal(ADV_GAP, 3);
  assert.ok(ADV_MS >= 2200 && ADV_MS <= 3000, 'auto-hides after ~2.5 s');
  assert.equal(advGate(3, 0), true);
  assert.equal(advGate(2, 0), false);
  assert.equal(advGate(1, 0, true), true, 'forced lines (match start) skip the gate');
  let shown = 0, last = -99;
  for (let ply = 0; ply < 30; ply++) if (advGate(ply, last)) { shown++; last = ply; }
  assert.ok(shown <= 10, 'at most one line per 3 plies over 30 plies');
  const hud = rd('js/ui-hud.js');
  assert.match(hud, /function advOn\(\) \{[\s\S]*?A\(\)\.settings\.advisor === false \|\| !advLines\(\) \|\| !m\.state \|\| m\.lesson \|\| m\.script\) return false;/);
  assert.match(hud, /if \(document\.querySelector\('\.cine'\)\) return false;/, 'never over the battle screen');
  const scr = rd('js/ui-screens.js');
  assert.match(scr, /row\(T\('adv\.set'\), onOff\(S\.advisor !== false/, 'settings has the on / off row');
  assert.match(scr, /row\(T\('bm\.set'\), ui\(\)\.boardSeg\('set-bm'\)/, 'settings has the board mode row');
  assert.match(scr, /'data-testid': 'hub-board-mode'/, 'the hub shows the V1 / V2 switch');
});
