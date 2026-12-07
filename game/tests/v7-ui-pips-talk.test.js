/* V7 UI round 1 — the owner (2026-12-07): «значки жизни не пиши поверх игроков, сейчас ты закрываешь фигурки этими точками,
 * некрасиво» and «верни комментарии, общение в облачках персонажей друг с другом».
 * (1) HP pips never paint over a figure: the Siege pill sits on the square's bottom edge under the feet, inside its own unit
 *     (z = its row: the row in front paints over it, it paints over no head); the Auto Battle / Classic HP row lives in a status
 *     box that takes its unit's z (the status layer is no stacking context); Auto Battle shows it only on the wounded and the King.
 * (2) Speech bubbles are back (Siege and Auto Battle): one pair at a time, ≈ 45 % of the fights, every King blow, ~2 s a line,
 *     never over a face, a die, a plate, the result word or another bubble; short culture lines (EN / RU ≤ 30, RU no Latin). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BASE = require('./load.js');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
function fresh(file, BCns) {
  const p = require.resolve(path.join(ROOT, file)), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns;
  try { return require(p); } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    global.BC = gWas;
  }
}
const SUI = fresh('js/ui-siege.js', Object.assign({ engine: {} }, BASE)).siegeui;
const FLD = require('../js/ui-field.js').field;
const X = FLD._;
const L = require('../js/data-lines.js').lines;

// the figure box of every class (js/ui-board.js FIG_K / FIG_W, css/board.css .u-fig: feet at 0.88 of the square)
const src = read('js/ui-board.js');
const FK = JSON.parse(src.match(/var FIG_K = (\{[^}]+\})/)[1].replace(/(\w+):/g, '"$1":'));
const FW = JSON.parse(src.match(/var FIG_W = (\{[^}]+\})/)[1].replace(/(\w+):/g, '"$1":'));
const CLS = Object.keys(FK);
const hit = (a, b) => a.left < b.left + b.w && a.left + a.w > b.left && a.top < b.top + b.h && a.top + a.h > b.top;

test('V7 pips 1: the Siege HP pill sits under the feet, inside the square, small but readable, at every board size', () => {
  [38, 40, 44, 47, 56, 72, 90].forEach(s => [1, 2, 3, 4].forEach(n => [false, true].forEach(sh => [false, true].forEach(front => {
    if (sh && n > 3) return;                                       // the keep shield is the King's (≤ 3 HP); towers run to 4
    const b = SUI._.pipBox(s, n, sh, front), w = 'sq ' + s + ' n ' + n + (sh ? ' shield' : '') + (front ? ' front' : '');
    assert.ok(b.d >= 5 && b.d <= 8, w + ': dots 5–8 px (' + b.d + ')');
    assert.ok(b.h >= 9, w + ': pill ≥ 9 px tall');
    assert.ok(b.left >= 0 && b.left + b.w <= s + 0.5, w + ': inside the square side to side');
    assert.ok(b.top >= 0.8 * s, w + ': starts at the feet, far under every head (top ' + b.top + ' ≥ 0.8 sq)');
    assert.ok(b.top + b.h * 0.38 <= s + 0.5, w + ': docked on the square\'s bottom edge');
    if (front) assert.ok(b.left <= 2, w + ': a piece in front: the pill slides to the left edge');
    else assert.ok(Math.abs(b.left + b.w / 2 - s / 2) <= 1, w + ': centred under the feet');
  }))));
});

test('V7 pips 2: the pill never meets the head / upper body of any figure painted UNDER it (its own, beside it, behind it)', () => {
  // the pill lives inside its unit (z = 10 + row): it paints over its own figure, the figures of its row and the rows behind;
  // the rows in front paint over it. Head box = the middle 60 % × the top 55 % of the figure box (what the plates keep clear of).
  [36, 44, 47, 60, 80].forEach(s => [2, 4].forEach(n => [false, true].forEach(front => {
    const b = SUI._.pipBox(s, n, true, front), pill = { left: b.left, top: b.top, w: b.w, h: b.h };
    CLS.forEach(c => [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1]].forEach(([dc, dr]) => {
      const hd = X.figRects(dc * s, dr * s, s, FK[c], FW[c]).head;
      assert.ok(!hit(pill, hd), 'sq ' + s + ' ' + c + ' at ' + dc + ',' + dr + (front ? ' front' : '') + ': the pill meets a head');
    }));
  })));
  const js = read('js/ui-siege.js');
  assert.match(js, /u\.el\.appendChild\(r\.el\)/, 'the pill is a child of its unit (z = its row, its focus)');
  assert.doesNotMatch(js, /S\.over\.appendChild\(r\.el\)/, 'no longer in the overlay above every figure');
  assert.match(js, /'data-testid': 'sg-pips-' \+ x\.kind/, 'test ids kept');
  const css = read('css/siege.css');
  assert.match(css, /\.sg-pips\.crack\{ animation:sg-crack/, 'the crack on a fresh blow stays');
  assert.match(css, /\.sg-pips\{[^}]*background:rgba\(21,6,48,\.86\);[^}]*box-shadow:0 0 0 1px rgba\(255,255,255,\.55\)/, 'a dark pill with a light rim: reads on light and dark squares');
});

test('V7 pips 3: Auto Battle / Classic — the HP row slots in with the figure rows; Auto Battle shows it on the wounded and the King', () => {
  const css = read('css/board.css'), rt = read('css/rt.css'), fld = read('css/field.css');
  assert.doesNotMatch(css.match(/\.b-status\{[^}]*\}/)[0], /z-index/, 'the status layer is no stacking context');
  assert.match(src, /u\.st\.style\.zIndex = String\(10 \+ p\.r\)/, 'each status box takes its unit row z');
  assert.match(src, /u\.hpw\.classList\.toggle\('hp-full', !\(p\.hp < p\.maxHp\)\); u\.hpw\.dataset\.cls = p\.cls;/);
  assert.match(rt, /\.rt \.u-hpw\.hp-full:not\(\[data-cls="K"\]\) \.u-hp\{ display:none; \}/, 'full health, not the King: no bar');
  assert.match(rt, /\.rt \.u-hp, \.rt \.u-hpw\[data-nb\] \.u-hp\{ left:3%; width:auto;/, 'compact, at the left of the feet');
  assert.match(fld, /\.unit\.ff-ko\{ z-index:29 !important; \}/, 'a falling figure paints over the HP rows it swings across');
  assert.match(read('js/ui-field.js'), /vu\.el\.classList\.add\('ff-ko'\)/);
});

test('V7 talk 1: talkPlan — ≈ 45 % of the fights talk, every King blow does, pre / post both happen, a K.O. gets a comrade\'s answer', () => {
  const N = 3000, c = { none: 0, pre: 0, post: 0, king: 0 };
  for (let i = 1; i <= N; i++) {
    const f = X.norm({ fightId: i, attId: 'a', defId: 'd', faces: [1 + (i * 7) % 20, 1 + (i * 11) % 20], kind: ['wound', 'miss', 'ko', 'backfire'][i % 4], dmgDef: 1, killedDef: i % 4 === 2, defCls: 'N', attCls: 'P' });
    const p = X.talkPlan(f); c[p ? p.kind : 'none']++;
    assert.deepEqual(X.talkPlan(f), p, 'deterministic');
    if (p && p.kind === 'post' && f.kind === 'ko') { assert.equal(p.first.who, 'att'); assert.equal(p.first.line, 'win'); assert.equal(p.reply.who, 'ally'); assert.equal(p.reply.of, 'def'); }
    if (p && p.kind === 'pre') { assert.deepEqual([p.first.who, p.first.line, p.reply.who, p.reply.line], ['att', 'pre', 'def', 'preDef'], 'the taunt, then the retort'); }
    if (p && p.kind === 'post' && f.kind === 'wound') { assert.deepEqual([p.first.who, p.first.line, p.reply.who, p.reply.line], ['att', 'win', 'def', 'lose']); }
  }
  const rate = 1 - c.none / N;
  assert.ok(rate >= 0.4 && rate <= 0.5, 'talk rate ' + rate.toFixed(3) + ' ∈ [0.40, 0.50]');
  assert.ok(c.pre > N * 0.12 && c.post > N * 0.2, 'both kinds: ' + JSON.stringify(c));
  for (let i = 1; i <= 200; i++) {
    const k = X.talkPlan(X.norm({ fightId: 'k' + i, attId: 'a', defId: 'K', faces: [i % 20 + 1, 3], kind: 'wound', dmgDef: 1, defCls: 'K' }));
    assert.ok(k && k.kind === 'king' && k.pri === 4, 'a King blow always talks');
    assert.deepEqual([k.first.who, k.reply.who, k.reply.line], ['att', 'def', 'king'], 'the striker brags, the King answers');
    const b = X.talkPlan(X.norm({ fightId: 'b' + i, attId: 'K', defId: 'd', faces: [2, 18], kind: 'backfire', dmgAtt: 1, attCls: 'K', defCls: 'P' }));
    assert.ok(b && b.kind === 'king' && b.reply.who === 'att', 'a King hurt attacking: it answers too');
  }
  assert.equal(X.talkPlan(X.norm({ fightId: 9, attId: 'n', defId: 'd', faces: [1, 2], kind: 'miss', npc: { kind: 'oni' } })), null, 'neutral monsters do not talk');
});

test('V7 talk 2: talkGate — one pair on the board at a time; a King blow replaces it', () => {
  const T = X.TALK;
  assert.ok(T.lineMs >= 1800 && T.lineMs <= 2400, 'a line stays ~2 s');
  assert.ok(T.replyAt > 600 && T.replyAt < T.lineMs, 'the answer comes while the opener is still up (they read as a pair)');
  assert.ok(T.guard > 0 && T.guard < T.pad, 'the guard catches a walker a frame early, yet never flags a bubble just placed (pad > guard)');
  assert.deepEqual(X.talkGate(1000, { until: null }, 2), { ok: true });
  const st = { until: 1000 + T.replyAt + T.lineMs + T.gap };
  assert.equal(X.talkGate(2000, st, 2).why, 'pair', 'a second pair waits');
  assert.ok(X.talkGate(st.until, st, 2).ok, 'free once the pair (and its gap) is over');
  assert.deepEqual(X.talkGate(2000, st, 4), { ok: true, replace: true }, 'a King blow cuts in');
});

test('V7 talk 3: talkPlace — never over a face box or a busy rect (dice, plates, words, bubbles), on the board, near the speaker', () => {
  const s = 44, W = 8 * s, bw = 110, bh = 30;
  const c = { x: 4.5 * s, top: 3 * s - 0.3 * s, bottom: 3.92 * s, s };
  const free = X.talkPlace(c, bw, bh, W, {});
  assert.ok(free && !free.below && !free.side, 'free board: above the head');
  assert.ok(free.top + bh <= c.top - 4, 'the tail gap over the head');
  // a dense board: a face box on every square
  const heads = [];
  for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) heads.push(X.figRects(q * s, r * s, s, 1.2, 1.25).head);
  let rng = 12345; const rnd = () => (rng = (rng * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let placed = 0, nulls = 0;
  for (let k = 0; k < 400; k++) {
    const hs = heads.filter(() => rnd() < 0.45), busy = [];
    for (let j = 0; j < 3; j++) busy.push({ left: rnd() * W, top: rnd() * W, w: s * (0.5 + rnd()), h: s * (0.5 + rnd()) });
    const sx = Math.floor(rnd() * 8), sy = Math.floor(rnd() * 8), cc = { x: (sx + 0.5) * s, top: sy * s - 0.3 * s, bottom: (sy + 0.92) * s, s };
    const p = X.talkPlace(cc, bw, bh, W, { heads: hs, busy });
    if (!p) { nulls++; continue; }
    placed++;
    const q = { left: p.left, top: p.top, w: bw, h: bh };
    hs.concat(busy).forEach(r => assert.ok(!hit(q, { left: r.left - 1.5, top: r.top - 1.5, w: r.w + 3, h: r.h + 3 }), 'clears every face / busy rect with its margin'));
    assert.ok(q.left >= 2 && q.left + bw <= W - 2 && q.top >= 2 && q.top + bh <= W - 2, 'on the board');
    const nx = Math.max(q.left, Math.min(q.left + bw, cc.x)), ny = Math.max(q.top, Math.min(q.top + bh, p.below ? cc.bottom : cc.top));
    assert.ok(Math.hypot(nx - cc.x, ny - (p.below ? cc.bottom : cc.top)) <= X.TALK.far * s, 'near enough to read as its line');
  }
  assert.ok(placed > 150, 'most random boards find a spot (' + placed + ' placed, ' + nulls + ' quiet)');
  assert.equal(X.talkPlace(c, bw, bh, W, { busy: [{ left: 0, top: 0, w: W, h: W }] }), null, 'nowhere free → quiet (never a forced cover)');
  // a King blow looks farther (TALK.farKing), never over a face
  const c2 = { x: 0.5 * s, top: 4 * s - 0.3 * s, bottom: 4.92 * s, s }, wall = [{ left: 0, top: 0, w: 3.3 * s, h: W }];
  assert.equal(X.talkPlace(c2, bw, bh, W, { busy: wall }), null, 'a plain line: the near board is full → quiet');
  const k = X.talkPlace(c2, bw, bh, W, { busy: wall, far: X.TALK.farKing });
  assert.ok(k && k.left >= 3.3 * s + X.TALK.pad, 'a King blow finds the free room farther off');
  assert.ok(X.TALK.farKing > X.TALK.far && X.TALK.farKing <= 6);
  assert.match(read('js/ui-field.js'), /if \(!pl && o\.talk && pri >= 4\) pl = talkPlace\(sp, bw, bh, Wd, \{ heads: R\.heads, busy: R\.busy, far: TALK\.farKing(, H: Hgt\(\))?(, edge: o\.edge)? \}\);/);
});

test('V7 talk 4: culture lines — Japan / China / India + a neutral set, taunt / reply / deploy, short, EN + RU (no Latin)', () => {
  const ARMIES = BASE.data.ARMY_IDS;
  ARMIES.forEach(a => assert.ok(L.TALK[a], a + ' has its talk set'));
  Object.keys(L.TALK).forEach(a => L.TALK_KINDS.forEach(k => {
    const set = L.TALK[a][k];
    assert.ok(Array.isArray(set) && set.length >= 4, a + '.' + k + ' ≥ 4 lines');
    set.forEach(([en, ru]) => {
      assert.ok(en.length <= L.TALK_MAX && ru.length <= L.TALK_MAX, a + '.' + k + ' fits a phone bubble whole: ' + en + ' / ' + ru);
      assert.ok(!/[A-Za-z]/.test(ru) && /[А-Яа-яЁё]/.test(ru), a + '.' + k + ' RU: ' + ru);
      assert.ok(/^[\x20-\x7EōŌ’—–…]+$/.test(en), a + '.' + k + ' EN plain: ' + en);
    });
    assert.equal(new Set(set.map(x => x[1])).size, set.length, a + '.' + k + ' lines differ');
  }));
  assert.equal(L.talk('china', 'reply', 'x1', 'ru'), L.talk('china', 'reply', 'x1', 'ru'), 'deterministic');
  assert.ok(L.talk('nobody', 'deploy', 3, 'en'), 'an unknown army speaks the neutral set');
  assert.ok(X.QUIP.maxLen <= L.TALK_MAX, 'the bubble limit holds the culture lines whole');
});

test('V7 talk 5: wired in — Siege fights talk again, newcomers call out (Siege + Auto Battle), no-DOM calls are no-ops', async () => {
  const sg = read('js/ui-siege.js'), rt = read('js/ui-rt.js'), fd = read('js/ui-field.js');
  assert.doesNotMatch(sg, /quips: false/, 'Siege: no more quips:false');
  assert.match(sg, /Fd\.talkDeploy\(e\.id,/, 'Siege: a landed newcomer may call out');
  assert.match(rt, /Fd\.talkDeploy\(e\.id,/, 'Auto Battle: the same');
  assert.match(fd, /function bubbleGuard\(\)/, 'every frame a bubble is up, faces / dice / plates / words are checked against it');
  assert.match(fd, /if \(!moveBubble\(b\)\) dropBubble\(b, true\);/, 'one reached steps aside to a free spot by its speaker, else goes that frame');
  assert.match(fd, /if \(tx\.scrollHeight > tx\.clientHeight \+ 1\) \{ rm\(el\); return false; \}/, 'a line never shows cut («…»): it widens to fit two lines, else stays quiet');
  assert.match(read('css/field.css'), /\.ff-bub \.ff-bub-t\{ display:-webkit-box; -webkit-line-clamp:2;/, 'two lines at most');
  assert.match(fd, /if \(!pl\) \{ rm\(el\); return false; \}/, 'nowhere free → quiet, an emote too (no forced spot over the speaker)');
  assert.match(read('js/ui-board.js'), /u\.st\.classList\.add\('hopping'\)/, 'a hopping unit\'s HP row hides in flight (it would cross heads)');
  assert.match(read('css/board.css'), /\.u-st\.hopping \.u-hp\{ visibility:hidden; \}/);
  assert.match(fd, /avoid\.push\(\{ left: b\.rect\.x, top: b\.rect\.y, w: b\.rect\.w, h: b\.rect\.h \}\)/, 'plates keep clear of a bubble that is up');
  assert.equal(FLD.talkDeploy('p1-a1'), false);
  assert.equal(FLD.quip('p1-a1', 'Hi', { talk: true }), false);
  const f = await FLD.fight({ fightId: 5, attId: 'a', defId: 'd', faces: [3, 4], kind: 'miss' }, { mode: 'rt' });
  assert.ok(f && f.fightId === 5, 'fight() without a DOM still resolves');
});
