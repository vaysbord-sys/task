'use strict';
/* Hybrid Auto («Автобитва») UI helpers (js/ui-auto.js), the pure parts: which fights open the full battle window and which play on
   the board with two d20 chips (windowFor / previewQuick), the command row's state (chipState) and the ghost of a planned action
   (ghostFor); plus the files, the i18n rows (RU strictly Cyrillic) and the hooks the other modules carry. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { BC, mk, idx, phase, undaze, K1, K2 } = require('./m3-helpers.js');
const gWas = global.BC;
global.BC = BC;
const AU = require('../js/ui-auto.js').autoui;
if (gWas === undefined) delete global.BC; else global.BC = gWas;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function st() {
  return undaze(phase(mk({ p1: [K1, { sq: 'd4', cls: 'R' }, { sq: 'b2', cls: 'N' }], p2: [K2, { sq: 'd7', cls: 'P' }, { sq: 'g7', cls: 'B' }] },
    { mode: 'ai', ai: { p1: null, p2: 'veteran' }, human: ['p1'], auto: { v: 1, pace: 'normal', view: 'key' } }), 'brawl'));
}
const meta = (o) => ({ auto: Object.assign({ on: true, stance: 'steady', focusId: null, rally: null, rallyLeft: 0, spellQ: false, lastFullMs: -1e9 }, o || {}) });
const fight = (s, from, to, extra) => Object.assign({ t: 'combat', side: s.board[idx(from)].side, attId: s.board[idx(from)].id, defId: s.board[idx(to)].id,
  attCls: s.board[idx(from)].cls, defCls: s.board[idx(to)].cls, faces: [12, 7], m3: {} }, extra || {});

test('hybrid ui 1: windowFor — no fight → null; AUTO off → the classic full window; a hand fight → full at normal pace', () => {
  const s = st();
  assert.equal(AU.windowFor(s, [{ t: 'move' }], { type: 'move' }, meta(), 0, {}), null);
  const ev = [fight(s, 'd4', 'd7')];
  assert.deepEqual(AU.windowFor(s, ev, { type: 'attack' }, meta({ on: false }), 0, {}), { window: 'full', quick: false, why: 'off' });
  assert.deepEqual(AU.windowFor(s, ev, { type: 'attack' }, meta(), 0, { manual: true }), { window: 'full', quick: false, why: 'manual' });
});

test('hybrid ui 2: windowFor — autopilot fights play on the board; a King fight and the first super per 20 s open the quick window', () => {
  const s = st();
  const plain = AU.windowFor(s, [fight(s, 'd4', 'd7')], { type: 'attack', from: 'd4', to: 'd7' }, meta(), 30000, {});
  assert.equal(plain.window, 'board'); assert.equal(plain.quick, false);
  const foe = AU.windowFor(s, [fight(s, 'g7', 'd4')], { type: 'attack' }, meta(), 30000, {});
  assert.equal(foe.window, 'board', 'the AI\'s ordinary fights too');
  const king = AU.windowFor(s, [fight(s, 'd7', 'a1', { attCls: 'P', defCls: 'K' })], { type: 'attack' }, meta(), 30000, {});
  assert.deepEqual(king, { window: 'full', quick: true, why: 'king' });
  const kingById = AU.windowFor(s, [{ t: 'combat', side: 'p2', attId: s.board[idx('d7')].id, defId: s.board[idx('a1')].id, m3: {} }], { type: 'attack' }, meta(), 30000, {});
  assert.equal(kingById.why, 'king', 'a King found by id on the board before the ply');
  const sup = AU.windowFor(s, [fight(s, 'd4', 'd7', { m3: { super: true } })], { type: 'attack', super: true }, meta({ lastFullMs: 5000 }), 30000, {});
  assert.deepEqual(sup, { window: 'full', quick: true, superFull: true, why: 'super' });
  const sup2 = AU.windowFor(s, [fight(s, 'd4', 'd7', { m3: { super: true } })], { type: 'attack', super: true }, meta({ lastFullMs: 25000 }), 30000, {});
  assert.equal(sup2.window, 'board', 'a second super within 20 s stays on the board'); assert.equal(sup2.why, 'gap');
  assert.equal(BC.data.AUTO_M3.window.gapMs, 20000);
});

test('hybrid ui 3: windowFor — Battles: All opens every fight of a player\'s piece (quick); the AI-vs-NPC ones stay on the board', () => {
  const s = st(); s.cfg.auto.view = 'all';
  const mine = AU.windowFor(s, [fight(s, 'd4', 'd7')], { type: 'attack' }, meta(), 0, {});
  assert.deepEqual(mine, { window: 'full', quick: true, why: 'all' });
  const hit = AU.windowFor(s, [fight(s, 'g7', 'd4')], { type: 'attack' }, meta(), 0, {});
  assert.equal(hit.window, 'full', 'my piece defending counts');
  const npc = AU.windowFor(s, [{ t: 'combat', side: 'npc', attId: 'n1', defId: s.board[idx('g7')].id, m3: {} }], { type: 'attack' }, meta(), 0, {});
  assert.equal(npc.window, 'board');
});

test('hybrid ui 4: previewQuick — the AI\'s ordinary attack gets the short board preview; a King target does not', () => {
  const s = st(); s.turn = 'p2';
  assert.equal(AU.previewQuick(s, { type: 'attack', from: 'g7', to: 'd4' }, meta(), 0), true);
  assert.equal(AU.previewQuick(s, { type: 'move', from: 'g7', to: 'f6' }, meta(), 0), false);
  assert.equal(AU.previewQuick(s, { type: 'attack', from: 'g7', to: 'd4' }, meta({ on: false }), 0), false, 'AUTO off: the classic preview');
  assert.equal(AU.previewQuick(s, { type: 'attack', from: 'g7', to: 'a1' }, meta(), 0), false);
});

test('hybrid ui 5: chipState — AUTO / HAND, the stance, focus or rally with its plies, the queued spell', () => {
  assert.deepEqual(AU.chipState(meta()), { on: true, stance: 'steady', icon: '⚖', label: 'auto.on', focus: false, rally: null, rallyLeft: 0, spellQ: false, order: null });
  const off = AU.chipState(meta({ on: false, stance: 'charge' }));
  assert.equal(off.on, false); assert.equal(off.icon, '✋'); assert.equal(off.label, 'auto.hand'); assert.equal(off.stance, 'charge');
  const f = AU.chipState(meta({ stance: 'guard', focusId: 'p2-B-1', spellQ: true }));
  assert.equal(f.icon, '🛡'); assert.equal(f.order, 'focus'); assert.equal(f.focus, true); assert.equal(f.spellQ, true);
  const r = AU.chipState(meta({ rally: 'd5', rallyLeft: 6 }));
  assert.equal(r.order, 'rally'); assert.equal(r.rally, 'd5'); assert.equal(r.rallyLeft, 6);
  assert.equal(AU.chipState(meta({ stance: 'bogus' })).stance, 'steady');
  assert.deepEqual(AU.STANCES, ['charge', 'steady', 'guard']);
});

test('hybrid ui 6: ghostFor — move, attack (super, recruit), drop, promotion, spell, pass', () => {
  assert.deepEqual(AU.ghostFor({ type: 'move', from: 'e2', to: 'e4' }), { kind: 'move', from: 'e2', to: 'e4', promo: null });
  assert.deepEqual(AU.ghostFor({ type: 'attack', from: 'd4', to: 'd7', super: true }), { kind: 'attack', from: 'd4', to: 'd7', super: true, deceit: false });
  assert.equal(AU.ghostFor({ type: 'recruit', from: 'd4', to: 'd7' }).deceit, true);
  assert.deepEqual(AU.ghostFor({ type: 'drop', to: 'c3', cls: 'N' }), { kind: 'drop', to: 'c3', cls: 'N' });
  assert.deepEqual(AU.ghostFor({ type: 'promo3', id: 'x', cls: 'Q' }), { kind: 'promo', id: 'x', cls: 'Q' });
  assert.deepEqual(AU.ghostFor({ type: 'spell' }), { kind: 'spell' });
  assert.deepEqual(AU.ghostFor({ type: 'pass' }), { kind: 'pass' });
  assert.deepEqual(AU.ghostFor(null), { kind: 'pass' });
});

test('hybrid ui 7: files and hooks — index.html loads ui-auto.js (late) and auto.css; the modules carry the hooks', () => {
  const html = read('index.html');
  assert.match(html, /<script defer data-late src="js\/ui-m3\.js"><\/script>\s*<script defer data-late src="js\/ui-auto\.js"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="css\/m3\.css">\s*<link rel="stylesheet" href="css\/auto\.css">/);
  assert.match(read('js/ui-hud.js'), /BC\.autoui\.mount\(/); assert.match(read('js/ui-input.js'), /BC\.autoui\.tap\(sq\)/);
  assert.match(read('js/ui-fx.js'), /if \(ctx\.window === 'board'\) return npcBoardFight\(ev, ctx, related, moveIn, k, true\);/);
  const css = read('css/auto.css');
  ['.auto-row', '.auto-pill', '.auto-st', '.auto-focus', '.auto-ghost', '.focus-badge', '.rally-sq', '.last-chance', '.bf-dice', 'prefers-reduced-motion'].forEach(c => assert.ok(css.indexOf(c) >= 0, c));
  assert.match(css, /grid-template-areas:"opp" "board" "auto" "you"/);
});

test('hybrid ui 8: i18n — every Hybrid Auto key in EN and RU, RU strictly Cyrillic, the same placeholders', () => {
  const I = BC.i18n, D = I.DICT;
  const keys = ['play.set', 'play.classic', 'play.auto', 'play.classic.d', 'play.auto.d', 'auto.on', 'auto.hand', 'auto.toastOn', 'auto.toastOff',
    'st.charge', 'st.steady', 'st.guard', 'st.charge.d', 'st.steady.d', 'st.guard.d', 'auto.focus', 'auto.focus.pick', 'auto.target', 'auto.rally',
    'auto.down', 'auto.queued', 'auto.unqueued', 'auto.last', 'auto.spellAuto', 'auto.foe', 'auto.pace', 'auto.pace.calm', 'auto.pace.normal',
    'auto.pace.fast', 'auto.view', 'auto.view.key', 'auto.view.all', 'auto.rules', 'auto.coach1', 'auto.coach2', 'auto.res', 'a11y.autoBtn',
    'auto.res2', 'auto.castNow', 'auto.kingHint', 'auto.spellWait'];
  keys.forEach(k => {
    assert.ok(D.en[k], 'EN ' + k); assert.ok(D.ru[k], 'RU ' + k);
    assert.doesNotMatch(D.ru[k].replace(/\{\w+\}/g, ''), /[A-Za-z]/, 'RU has no Latin letters: ' + k + ' = ' + D.ru[k]);
    const ph = x => (x.match(/\{\w+\}/g) || []).sort().join(',');
    assert.equal(ph(D.ru[k]), ph(D.en[k]), 'placeholders ' + k);
  });
  assert.match(D.en['auto.res'], /\{hand\}.*\{auto\}.*\{t\}/);
});

test('hybrid ui 9: a Spell tap on the enemy\'s ply queues a banked charge (.ready is false off your turn); the mode is not called "Hybrid" in EN', () => {
  const s = st(); s.turn = 'p2';
  const info = () => BC.engine.m3.spell(s, 'p1');
  assert.equal(AU.queueVerdict(info(), false), 'empty', 'no charge yet');
  s.players.p1.m3.spell = 1;
  assert.equal(info().ready, false, 'the engine\'s ready needs your turn');
  assert.equal(AU.queueVerdict(info(), false), 'queue', 'a banked charge queues on the enemy\'s ply');
  assert.equal(AU.queueVerdict(info(), true), 'queue', 'tap again: unqueue');
  assert.equal(AU.queueVerdict({ charges: 0, used: true }, true), 'used');
  assert.match(read('js/ui-m3.js'), /BC\.autoui\.queueVerdict\(/);
  const D = BC.i18n.DICT;
  assert.doesNotMatch(D.en['play.auto'], /hybrid/i, 'the view toggle already says HYBRID on desktop');
});
