/* V7 «Осада» turn UI (js/ui-siege.js) on the V7 engine (js/siege.js: towers gone, a turn = one optional deploy + one move).
 * The owner (2026-12-07): «ход = выставить фигуру из резерва и сразу сходить», «если игрок долго не ходит — король говорит:
 * Делай ход или выставляй фигуру», no towers anywhere. Covered here: turnUI (the cards are active only in your own open turn,
 * they lock after a deploy, «Готово» / «Пропуск» only in a Manual turn, the newcomer marked), «Готово» sends {kind:'endTurn'} and
 * the engine passes the turn, the King's idle line goes through the V7 bubble with the right text, the timeout reads «Ход
 * пропущен», the friendly rejects (turn / deployed), what Auto did, the HP pills (the King + every wounded piece), and that no
 * tower remnant is left in the Siege screen, its styles, the results or the strings. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BASE = require('./load.js');
const SG = require('../js/siege.js').siege;
require('../js/ai-siege.js');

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
const toasts = [];
function ns(lang) {
  const G = Object.assign({}, BASE);
  G.siege = SG;
  G.app = { settings: {}, sound() {}, toast: (t) => toasts.push(t), reducedMotion: () => false };
  G.ui = { T: (k, v) => { BASE.setLang(lang || 'en'); return BASE.t(k, v); }, lang: () => lang || 'en' };
  return G;
}
const SUI = fresh('js/ui-siege.js', 'siegeui', ns('ru'));
const SUIen = fresh('js/ui-siege.js', 'siegeui', ns('en'));
const RU = BASE.i18n.DICT.ru, EN = BASE.i18n.DICT.en;
const X = SUI._;

/** steps rs (the inputs fn may answer each tick) until pred(rs) or ms of sim time → {rs, events} */
function until(rs, pred, ms, inputs) {
  const evs = [], end = rs.t + (ms || 60000);
  while (rs.t < end && !rs.over) {
    const r = SG.step(rs, inputs ? inputs(rs) || [] : []); rs = r.rs; evs.push(...r.events);
    if (pred(rs, r.events)) break;
  }
  return { rs, events: evs };
}
const myOpen = (rs) => { const t = SG.turn(rs); return t.side === 'p1' && t.phase === 'turn'; };
function manualRs(seed) { return SG.create({ seed: seed || 5, pilot: { p1: false } }); }

test('V7 turn UI 1: turnUI — the cards are active only in your own open turn, rest with a short reason otherwise', () => {
  const base = { n: 3, side: 'p1', phase: 'turn', manual: true, deployed: null, moved: false, canDeploy: true, maxAt: 30000, left: 14000, truce: false };
  let u = X.turnUI(base, 'p1');
  assert.equal(u.mine, true); assert.equal(u.open, true); assert.deepEqual(u.cards, { on: true, why: '' }); assert.equal(u.chip, 'sg.turn.mine');
  assert.equal(u.end, 'pass', 'Manual, nothing done yet: a quiet «Пропуск»');
  assert.ok(u.timer && u.timer.secs === 14 && Math.abs(u.timer.frac - 0.7) < 1e-9, 'the subtle timer toward the 20 s pass');
  u = X.turnUI(Object.assign({}, base, { side: 'p2' }), 'p1');
  assert.equal(u.mine, false); assert.equal(u.cards.on, false); assert.equal(u.cards.why, 'sg.card.wait'); assert.equal(u.end, null); assert.equal(u.timer, null);
  assert.equal(u.chip, 'sg.turn.them');
  u = X.turnUI(Object.assign({}, base, { phase: 'move' }), 'p1');
  assert.equal(u.cards.on, false, 'your move started: no deploy any more'); assert.equal(u.cards.why, 'sg.card.next'); assert.equal(u.end, null);
  u = X.turnUI(Object.assign({}, base, { phase: 'done' }), 'p1');
  assert.equal(u.side, 'p2', 'the short gap after your turn reads as theirs'); assert.equal(u.cards.why, 'sg.card.wait');
  u = X.turnUI(Object.assign({}, base, { manual: false, maxAt: null, left: null }), 'p1');
  assert.equal(u.cards.on, true, 'Auto: you may still deploy by hand first'); assert.equal(u.end, null, 'Auto: no «Готово» (the pilot plays the turn)'); assert.equal(u.timer, null);
  assert.equal(X.turnUI(base, 'p1', { count: true }).cards.on, false, 'not during the countdown');
  assert.equal(X.turnUI(base, 'p1', { over: true }).chip, '', 'nothing once the battle is over');
  assert.equal(X.turnUI(null, 'p1').cards.on, false);
  ['sg.card.wait', 'sg.card.one', 'sg.card.next', 'sg.turn.mine', 'sg.turn.them'].forEach(k => assert.ok(EN[k] && RU[k], k));
  assert.equal(RU['sg.turn.mine'], 'Твой ход'); assert.equal(RU['sg.turn.them'], 'Ход соперника');
});

test('V7 turn UI 2: after a deploy the cards lock for the turn, «Готово» shows, the newcomer is marked and cannot move', () => {
  let { rs } = until(manualRs(5), myOpen, 30000);
  assert.ok(myOpen(rs), 'a Manual turn of p1 opens');
  let u = X.turnUI(SG.turn(rs), 'p1');
  assert.equal(u.cards.on, true); assert.equal(u.end, 'pass');
  const sq = SG.legalDeploySquares(rs, 'p1', 'P')[0];
  let r = SG.step(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq, seq: 1 }]); rs = r.rs;
  const dep = r.events.find(e => e.t === 'sgDeploy');
  assert.ok(dep, 'the deploy landed');
  const t = SG.turn(rs);
  assert.equal(t.phase, 'turn', 'the turn stays open for the move');
  u = X.turnUI(t, 'p1');
  assert.equal(u.cards.on, false, 'one deploy per turn: the cards lock'); assert.equal(u.cards.why, 'sg.card.one');
  assert.equal(u.end, 'done', '«Готово» ends the turn without a move');
  assert.equal(u.born, dep.id, 'the newcomer is marked');
  assert.equal(SG.ready(rs, dep.id), 0, 'and it really cannot move this turn');
  // the rest of your pieces can still move (the rooks)
  const rooks = rs.s.board.filter(p => p && p.side === 'p1' && p.cls === 'R');
  assert.ok(rooks.length === 2 && rooks.every(p => SG.ready(rs, p.id) === 1), 'the rooks stay movable');
  // a second deploy is refused with the friendly reason
  r = SG.step(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: SG.legalDeploySquares(rs, 'p1', 'P')[0], seq: 2 }]); rs = r.rs;
  assert.equal((r.events.find(e => e.t === 'rtReject') || {}).why, 'deployed');
  assert.equal(RU['sg.reject.deployed'], 'Только одна высадка за ход'); assert.equal(RU['sg.reject.turn'], 'Сейчас не твой ход');
  assert.equal(RU['sg.done'], 'Готово');
});

test('V7 turn UI 3: «Готово» sends {kind:"endTurn"} and the engine passes the turn; on their turn it only says why', () => {
  let { rs } = until(manualRs(9), myOpen, 30000);
  const sq = SG.legalDeploySquares(rs, 'p1', 'P')[0];
  rs = SG.step(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq, seq: 1 }]).rs;
  const S = { rs, queue: [], seq: 0, toastAt: -1e9, selCls: null, selPiece: null };
  X.setS(S);
  try {
    assert.equal(X.endTurn(), true, 'the button press is taken');
    assert.equal(S.queue.length, 1);
    assert.equal(S.queue[0].kind, 'endTurn'); assert.equal(S.queue[0].side, 'p1');
    assert.equal(X.endTurn(), false, 'a double tap sends it once');
    const r = SG.step(rs, S.queue.splice(0).map(x => Object.assign(x, { tick: rs.tick + 1 })));
    const te = r.events.find(e => e.t === 'turnEnd');
    assert.ok(te && te.side === 'p1' && te.why === 'endTurn' && te.deployed === true && te.moved === false, 'turnEnd {why: endTurn} after the deploy');
    S.rs = r.rs;
    toasts.length = 0;
    assert.equal(X.endTurn(), false, 'not your turn now');
    assert.equal(S.queue.length, 0, 'nothing sent');
    assert.equal(toasts.pop(), 'Сейчас не твой ход');
    // a card tapped on their turn: the short reason, no lift
    S.toastAt = -1e9;
    X.pickCard('P');
    assert.equal(S.selCls, null);
    assert.equal(toasts.pop(), 'Сейчас не твой ход');
  } finally { X.setS(null); }
});

test('V7 turn UI 4: a card tapped after the deploy says «one deploy per turn»; during the countdown «wait for the start»', () => {
  let { rs } = until(manualRs(11), myOpen, 30000);
  rs = SG.step(rs, [{ side: 'p1', kind: 'deploy', cls: 'P', sq: SG.legalDeploySquares(rs, 'p1', 'P')[0], seq: 1 }]).rs;
  const S = { rs, queue: [], seq: 0, toastAt: -1e9, selCls: null, selPiece: null };
  X.setS(S);
  try {
    toasts.length = 0; X.pickCard('N');
    assert.equal(toasts.pop(), 'Только одна высадка за ход');
    S.rs = SG.create({ seed: 3 }); S.toastAt = -1e9;
    X.pickCard('P');
    assert.equal(toasts.pop(), RU['sg.reject.count']);
  } finally { X.setS(null); }
});

test('V7 turn UI 5: the idle hint — after 5 s the King says «Делай ход или выставляй фигуру» in a speech bubble', () => {
  let { rs, events } = until(manualRs(5), (r, ev) => ev.some(e => e.t === 'turnIdle' && e.side === 'p1'), 60000);
  const idle = events.find(e => e.t === 'turnIdle' && e.side === 'p1');
  assert.ok(idle, 'the engine nudges a Manual turn');
  const ts = events.filter(e => e.t === 'turnStart' && e.side === 'p1').pop();
  assert.equal(idle.at - ts.at, 5000, 'after 5 s');
  const n = X.turnNote(idle, 'p1');
  assert.deepEqual([n.say, n.who], ['sg.turn.idle', 'king']);
  assert.equal(X.turnNote(Object.assign({}, idle, { side: 'p2' }), 'p1'), null, 'never for the enemy');
  assert.equal(RU['sg.turn.idle'], 'Делай ход или выставляй фигуру');
  assert.equal(EN['sg.turn.idle'], 'Make a move or deploy a unit');
  // the line goes through the V7 bubble (BC.field.quip: never over a face, a die, a plate or another bubble) of YOUR King
  const calls = [];
  const field = { quip: (id, text, o) => { calls.push({ id, text, o }); return true; } };
  const king = SG.king(rs, 'p1');
  assert.equal(X.kingSay(field, king.id, RU['sg.turn.idle']), true);
  assert.equal(calls[0].id, 'p1-e1'); assert.equal(calls[0].text, 'Делай ход или выставляй фигуру');
  assert.equal(calls[0].o.talk, true, 'a talk bubble (the V7 placement, two lines at most, never cut)');
  assert.equal(X.kingSay({ quip: () => false }, king.id, 'x'), false, 'no room → false (the coach line carries it)');
  assert.equal(X.kingSay(null, king.id, 'x'), false);
  const src = read('js/ui-siege.js');
  assert.match(src, /applyNote\(turnNote\(e, ME, \{ auto: pilotOn\(\), mine: mine \}\), e\);/, 'every event goes through turnNote');
  assert.match(src, /ok = kingSay\(BC\.field, kg && kg\.id, T\(n\.say\)\);\s*\n\s*if \(!ok\) S\.note = \{ k: n\.say, until: t \+ 3000 \};/, 'the bubble first; the coach only when it found no room');
});

test('V7 turn UI 6: the timeout — at 20 s the turn passes and the chip reads «Ход пропущен»; no move → its own line', () => {
  const { events } = until(manualRs(5), (r, ev) => ev.some(e => e.t === 'pass' && e.side === 'p1' && e.why === 'timeout'), 90000);
  const ps = events.find(e => e.t === 'pass' && e.side === 'p1' && e.why === 'timeout');
  assert.ok(ps, 'a Manual turn times out');
  const ts = events.filter(e => e.t === 'turnStart' && e.side === 'p1' && e.n === ps.n).pop();
  assert.equal(ps.at - ts.at, 20000);
  const n = X.turnNote(ps, 'p1');
  assert.equal(n.flash, 'sg.turn.skipped'); assert.equal(n.note, 'sg.turn.timeout');
  assert.equal(RU['sg.turn.skipped'], 'Ход пропущен');
  assert.deepEqual(X.turnNote({ t: 'pass', side: 'p1', why: 'noMove' }, 'p1').note, 'sg.turn.noMove');
  assert.equal(X.turnNote({ t: 'pass', side: 'p1', why: 'endTurn' }, 'p1'), null, 'your own «Готово» needs no line');
  assert.equal(X.turnNote({ t: 'turnStart', side: 'p1', truce: true, manual: true }, 'p1').note, 'sg.turn.truce', 'the opening truce, briefly');
});

test('V7 turn UI 7: Auto says what the pilot did (deploy, then the move and why), without nagging; your own deploy is silent', () => {
  assert.deepEqual(X.turnNote({ t: 'sgDeploy', side: 'p1', cls: 'N' }, 'p1', { auto: true }).note, 'sg.auto.deploy');
  assert.equal(X.turnNote({ t: 'sgDeploy', side: 'p1', cls: 'N' }, 'p1', { auto: true, mine: true }), null, 'the player\'s own deploy in Auto');
  assert.equal(X.turnNote({ t: 'sgDeploy', side: 'p1', cls: 'N' }, 'p1', { auto: false }), null, 'Manual: no narration');
  ['kingStrike', 'king', 'save', 'win', 'free', 'trade', 'quiet'].forEach(c => {
    const n = X.turnNote({ t: 'beatStart', side: 'p1', by: 'brain', chess: c, actor: 'p1-a1' }, 'p1', { auto: true });
    assert.equal(n.note, 'sg.auto.' + c); assert.ok(EN[n.note] && RU[n.note], n.note);
    assert.doesNotMatch(RU[n.note].replace(/\{\w+\}/g, ''), /[A-Za-z]/, n.note);
  });
  assert.equal(X.turnNote({ t: 'beatStart', side: 'p1', by: 'order', chess: null }, 'p1', { auto: true }), null, 'your own order is not narrated');
  assert.equal(X.turnNote({ t: 'turnIdle', side: 'p1' }, 'p1', { auto: true }).say, 'sg.turn.idle', 'idle only ever comes in Manual (the engine)');
});

test('V7 turn UI 8: HP pills for every piece — the King always, any other piece only when wounded (rooks have 2 ❤)', () => {
  const rs = SG.create({ seed: 4 }), s = rs.s, U = BASE.util;
  let L = X.pipList(s);
  assert.deepEqual(L.map(x => x.kind + ':' + x.id).sort(), ['king:p1-e1', 'king:p2-e8'], 'a fresh board: the two Kings only');
  const rook = s.board[U.sqToIdx('a1', 8)];
  assert.equal(rook.cls, 'R'); assert.equal(rook.maxHp, 2, 'a rook takes normal HP (2)');
  rook.hp = 1;
  L = X.pipList(s);
  const r = L.find(x => x.id === rook.id);
  assert.ok(r && r.kind === 'unit' && r.hp === 1 && r.max === 2 && r.side === 'p1', 'a wounded rook shows its pill');
  s.board[U.sqToIdx('d4', 8)] = { id: 'p2-x', side: 'p2', cls: 'P', hp: 1, maxHp: 1 };
  assert.ok(!X.pipList(s).some(x => x.id === 'p2-x'), 'a full-health piece shows none');
  const src = read('js/ui-siege.js');
  assert.match(src, /var list = pipList\(rs\.s, kings\)/, 'the screen paints pipList');
  assert.match(src, /call\('wound', e\.defId, e\.dmgDef, resultIn\(e, late\)\)/, 'a wound waits for its fight\'s result, like the King');
  assert.match(read('css/siege.css'), /\.sg \.u-hpw, \.sg \.u-bdgs, \.sg \.u-v2\{ display:none; \}/, 'one HP display only (the pill under the feet)');
});

test('V7 turn UI 9: no tower remnant in the Siege screen, its styles, the results, the app glue or the Siege strings', () => {
  const sg = read('js/ui-siege.js'), css = read('css/siege.css'), scr = read('js/ui-screens.js'), app = read('js/ui-app.js');
  assert.doesNotMatch(sg, /towers\(|TOWER|sgTower|towerFall|rangeOn|rubble|towerLines|fallGain|elixFloat|sg\.tip\.(ring|low|last)|sg\.keep|towerAlarm|isTowerCls/, 'ui-siege.js');
  assert.doesNotMatch(css, /tower|sg-range|sg-rubble|sg-keep|sg-elix-float/i, 'siege.css');
  assert.doesNotMatch(scr, /tower|башн/i, 'ui-screens.js');
  assert.doesNotMatch(app.slice(app.indexOf('M.startSiege'), app.indexOf('M.preludeFor')), /tower/i, 'ui-app.js Siege glue');
  ['sg.tower', 'sg.keep', 'sg.res.guardKing', 'sg.towerAlarm', 'sg.tip.ring', 'sg.tip.low', 'sg.tip.last', 'sg.b.towerDown', 'sg.b.towerLost', 'sg.b.towerLostFull',
    'sg.b.towers', 'sg.reason.towers', 'sg.reason.timeTowers', 'sg.res.towers', 'sg.line.sgTower', 'sg.line.sgTowerDef', 'sg.line.sgKeep', 'sg.howto.d2']
    .forEach(k => assert.ok(!(k in EN) && !(k in RU), 'retired: ' + k));
  Object.keys(EN).filter(k => /^sg\./.test(k) || /^play\.siege/.test(k)).forEach(k => {
    assert.doesNotMatch(EN[k], /tower/i, k + ' EN'); assert.doesNotMatch(RU[k], /башн/i, k + ' RU');
  });
  assert.doesNotMatch(EN['play.siege.d'] + RU['play.siege.d'], /tower|башн/i, 'the mode choice');
});

test('V7 turn UI 10: the how-to teaches the new game (reserve + elixir, deploy + move, chess moves, King or time) on a lit diagram', () => {
  const en = [1, 2, 3, 4].map(k => EN['sg.howto.' + k]).join(' '), ru = [1, 2, 3, 4].map(k => RU['sg.howto.' + k]).join(' ');
  assert.match(en, /elixir/); assert.match(en, /one action at a time/); assert.match(en, /as in chess/); assert.match(en, /King/); assert.match(en, /time runs out/);
  assert.match(ru, /эликсир/); assert.match(ru, /одной фигуры/); assert.match(ru, /как в шахматах/); assert.match(ru, /короля/); assert.match(ru, /время выйдет/);
  assert.doesNotMatch(en + ru, /\b[a-h][1-8]\b/, 'no square names in the text (the diagram lights the rook squares)');
  const src = read('js/ui-siege.js');
  assert.match(src, /var rook = r === 0 && \(c === 0 \|\| c === 7\), king = r === 0 && c === 4;/, 'the diagram: rooks on the corners, the King in the middle');
  assert.match(src, /T\('sg\.howto\.d2v7'\)/);
  assert.equal(RU['sg.howto.d2v7'], 'здесь стоят твои ладьи');
});

test('V7 turn UI 11: the new contextual tips — a piece under attack, deploy + move in one turn, the King\'s guard, elixir full', () => {
  const tip = X.coachTip, U = BASE.util;
  let rs = SG.create({ seed: 4 }); rs.phase = 'battle';
  rs.elix.p1 = 0;
  // the engine's attack counts are cached per state object (states are replaced, never edited): a fresh s per edit here
  const idx = (q) => U.sqToIdx(q, 8);
  const put = (m) => { const b = rs.s.board.slice(); Object.keys(m).forEach(q => { b[idx(q)] = m[q]; }); rs.s = Object.assign({}, rs.s, { board: b }); };
  assert.equal(tip(rs, {}, 'p1'), 'sg.tip.hang', 'the opening files: their rook a8 strikes your rook a1, nothing covers it');
  put({ a8: null, h8: null });
  assert.equal(tip(rs, {}, 'p1'), null, 'a quiet board: no tip');
  // an enemy knight near your lonely King
  put({ e3: { id: 'p2-n', side: 'p2', cls: 'N', hp: 2, maxHp: 2 } });
  assert.equal(tip(rs, {}, 'p1'), 'sg.tip.king');
  // a guard beside the King: no King tip
  put({ d1: { id: 'p1-g', side: 'p1', cls: 'P', hp: 1, maxHp: 1 } });
  assert.notEqual(tip(rs, {}, 'p1'), 'sg.tip.king', 'a guard beside the King');
  // the knight on d7 strikes c5; nothing of yours covers it
  put({ e3: null, c5: { id: 'p1-h', side: 'p1', cls: 'B', hp: 2, maxHp: 2 }, d7: { id: 'p2-k', side: 'p2', cls: 'N', hp: 2, maxHp: 2 } });
  assert.equal(tip(rs, { king: true }, 'p1'), 'sg.tip.hang');
  assert.equal(tip(rs, { king: true, hang: true }, 'p1'), null, 'each once');
  // elixir full
  rs.elix.p1 = BASE.data.SIEGE_V6.ELIXIR.max * BASE.data.SIEGE_V6.ELIXIR.regenMs;
  assert.equal(tip(rs, { king: true, hang: true }, 'p1'), 'sg.tip.full');
  assert.equal(tip(Object.assign({}, rs, { phase: 'count' }), {}, 'p1'), null, 'not during the countdown');
  // deploy + move in one turn: your open turn, a deploy you can pay and a piece that can move (from turn 3)
  let r = until(manualRs(5), (q) => myOpen(q) && SG.turn(q).n >= 3, 120000, (q) => { const t = SG.turn(q); return t.side === 'p1' && t.phase === 'turn' && t.n < 3 ? [{ side: 'p1', kind: 'endTurn' }] : []; });
  assert.ok(myOpen(r.rs) && SG.turn(r.rs).n >= 3);
  assert.equal(tip(r.rs, { king: true, hang: true, full: true }, 'p1'), 'sg.tip.one');
  ['hang', 'one', 'king', 'full'].forEach(k => { const key = 'sg.tip.' + k; assert.ok(EN[key] && RU[key], key); assert.doesNotMatch(RU[key], /[A-Za-z]/, key); });
  assert.equal(RU['sg.tip.hang'], 'Фигура под боем — уведи или разменяй');
  assert.equal(RU['sg.tip.one'], 'Высади и сходи в один ход');
  assert.equal(RU['sg.tip.king'], 'Король без защиты');
  assert.ok(X.TIP.gap >= 15000, 'at most one tip every ~20 s');
});

test('V7 turn UI 12: the reserve shows a rook card only while a rook is off the board; the score chip is King ❤ + material', () => {
  const rs = SG.create({ seed: 4 });
  const rows = SG.reserveOf(rs, 'p1');
  const R = rows.find(r => r.cls === 'R');
  assert.ok(R && R.n === 0, 'both rooks on the board');
  assert.equal(X.shownRow(R), false, 'no ×0 rook card');
  assert.equal(X.shownRow(Object.assign({}, R, { back: [{ at: 9000 }] })), true, 'a fallen rook on its way back: its card (with the timer)');
  assert.equal(X.shownRow(Object.assign({}, R, { n: 1 })), true);
  assert.ok(rows.filter(X.shownRow).every(r => r.cls !== 'R'));
  const src = read('js/ui-siege.js');
  assert.match(src, /var n = String\(Math\.max\(0, \(sc\[sd\]\.eatenValue \|\| 0\) - S\.pend\[sd\]\)\);/, 'the score shows material eaten (the second tiebreak)');
  assert.match(src, /var hp = sc\[sd\]\.kingHp \|\| 0/, 'and the King ❤ (the first)');
  assert.equal(RU['sg.score'], '❤ короля · съедено');
  assert.equal(SUIen._.turnUI({ n: 1, side: 'p1', phase: 'turn', manual: true, deployed: null, left: 20000 }, 'p1').timer.secs, 20);
});
