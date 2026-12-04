/* v2-qa-fixes.test.js — the V2 QA round (docs/V2-mechanics.md §1, §3–§5, §7, §8): the V2 character card numbers, no V1
 * counters on V2 pieces, growth notices, settings words, Random gifts per side, the ready hint, skills that gain nothing. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, I = BC.i18n;
const V2 = require('../js/ui-v2.js');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const vars = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
const at = (s, q) => s.board[BC.util.sqToIdx(q, s.size)];

function m2(p1, p2) {
  if (!p1.some(e => e.cls === 'K')) p1 = p1.concat([{ sq: 'a1', cls: 'K' }]);
  if (!p2.some(e => e.cls === 'K')) p2 = p2.concat([{ sq: 'h8', cls: 'K' }]);
  return E.newMatch({ board: 'sekigahara8', tier: 'v4', mech: 'v2', seed: 41, clock: { ms: D.MATCH_MS }, setup: { p1, p2 } });
}

test('V2 QA 1: the character card reads V2 numbers (attack = rank, defence = DEF + armour ≤ 3, XP to the next rank), not COMBAT4', () => {
  const s = m2([{ sq: 'd4', cls: 'B' }], [{ sq: 'e6', cls: 'R' }]);
  const b = at(s, 'd4');
  let c = V2.cardOf(b, s, D);
  assert.deepEqual([c.atk, c.def, c.rank, c.next], [0, 0, 0, 1], 'a fresh V2 bishop is ±0 (V1 COMBAT4 says +1 / +1 / +1)');
  assert.equal(c.skill.id, 'volley'); assert.equal(c.used, false);
  b.xp = 2.5; b.rank = 2; b.pips = 2; b.sword = 1; b.fame = false;
  c = V2.cardOf(b, s, D);
  assert.deepEqual([c.atk, c.def, c.xp, c.next], [2, 2, 2.5, D.COMBAT_V2.rankXp(3)]);
  const k = at(s, 'a1'); k.pips = 3;
  assert.equal(V2.cardOf(k, s, D).def, 3, 'King DEF +2 and 3 pips stay at the +3 cap');
  s.players.p1.sk2 = { B: true };
  assert.equal(V2.cardOf(b, s, D).used, true);
  assert.equal(V2.cardOf({ cls: 'P', hp: 2 }, s, D), null, 'a V1 piece has no V2 card');
  const hud = rd('js/ui-hud.js');
  assert.match(hud, /if \(v2Of\(info\)\) return D\(\)\.COMBAT_V2\.CLS\[p\.cls\]/, 'combat4Of checks the mechanics');
  assert.match(hud, /data-testid': 'cc-v2-stats'/);
  assert.match(hud, /T\('v2\.sw\.' \+ cls \+ '\.w'\)/, 'V2 strengths / weaknesses instead of the roster\'s V1 text');
});

test('V2 QA 2: V2 pieces show no V1 ⭐ / 🩸 / 🛡 counters (board units, battle plates, card)', () => {
  assert.match(rd('js/ui-board.js'), /v1c = p\.xp === undefined/);
  assert.match(rd('js/ui-board.js'), /if \(p\.kos && v1c\)/);
  const fx = rd('js/ui-fx.js');
  assert.match(fx, /ui\(\)\.badgeRow\(p, isV2 \? \{ none: true \} : null\)/);
  assert.match(fx, /if \(C\.mechV2\) TL\.at\(badgeAt/, 'V2 pops its own badge after a blow');
  assert.match(rd('js/ui-app.js'), /\(o\.none \? \[\] : BADGE_KINDS\)/);
});

test('V2 QA 3: growth events become notices (rank, fame, Slayer, pips, Last stand, Banner) in the UI language', () => {
  const evs = [{ t: 'rank', id: 'a', rank: 3 }, { t: 'fame', id: 'a', name: 'Eng' }, { t: 'slayer', id: 'a', of: 'b', name: 'Eng', victim: 'Foe', xp: 2.345 },
    { t: 'pips', id: 'b', delta: 1 }, { t: 'pips', id: 'c', delta: -1 }, { t: 'pips', id: 'c', delta: 0 }, { t: 'lastStand2', id: 'd', name: 'X' },
    { t: 'banner', id: 'k', squares: ['d2', 'e2'] }, { t: 'move' }];
  const n = V2.notesOf(evs, id => ({ a: 'Ии', b: 'Враг' })[id] || null);
  assert.deepEqual(n.map(x => x.kind), ['rank', 'fame', 'slayer', 'pip', 'crack', 'stand', 'banner']);
  assert.deepEqual(n.map(x => x.big), [false, true, true, false, false, true, true]);
  assert.equal(n[2].text, 'v2.ev.slayer', 'pure (no i18n bound in node): the key');
  // the engine names a Slayer's victim by id, and a named attacker felled by a backfire makes the defender the Slayer
  let s = m2([{ sq: 'd4', cls: 'N', xp: 8, hp: 1 }], [{ sq: 'e6', cls: 'R' }]);
  assert.equal(at(s, 'd4').fame, true);
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', faces: [1, 20] });
  const sl = r.events.find(e => e.t === 'slayer');
  assert.ok(sl, 'Slayer event on a backfire kill');
  assert.equal(sl.id, at(r.state, 'e6').id); assert.ok(sl.of && sl.of.indexOf('p1') === 0);
  s = m2([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'R', xp: 8 }]);
  const r2 = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', faces: [20, 1] });
  assert.ok(r2.events.find(e => e.t === 'slayer').of.indexOf('p2') === 0);
  const fx = rd('js/ui-fx.js');
  assert.match(fx, /if \(ev\.v2\) v2Board\(V, related, ctx\)/);
  assert.match(fx, /text: v2say\[who\] \|\| null/, 'Slayer / Last stand quips in the battle');
  assert.match(rd('js/ui-hud.js'), /notice: notice/);
});

test('V2 QA 4: settings — Mechanics says «V1 · Classic / V2 · Growth», sits apart from Board mode, and a running match says it keeps its rules', () => {
  const app = rd('js/ui-app.js'), scr = rd('js/ui-screens.js');
  assert.match(app, /T\('mech\.' \+ v \+ '\.s'\)/);
  assert.match(scr, /mech\.now/); assert.match(scr, /mech\.next/);
  const iMech = scr.indexOf("row(T('mech.set')"), iBm = scr.indexOf("row(T('bm.set')"), iView = scr.indexOf("row(T('set.view')");
  assert.ok(iMech > 0 && iMech < iView && iView < iBm, 'Mechanics, then View, then Board mode');
});

test('V2 QA 5: Random gifts — P2 does not get a mirror image of P1 (each side its own draw)', () => {
  const src = rd('js/ui-v2.js');
  assert.match(src, /\(side === 'p2' \? 0x2545F49 : 0\)/);
  const s = E.newMatch({ board: 'sekigahara8', tier: 'v4', mode: 'hotseat', armies: { p1: 'tokugawa', p2: 'shu' }, human: ['p1', 'p2'], seed: 1234, mech: 'v2' });
  const file = id => { const i = s.board.findIndex(x => x && x.id === id); return BC.util.idxToSq(i, s.size)[0]; };
  let mirrored = 0;
  for (let i = 1; i <= 100; i++) {
    const seed = (1234 + 7919 * i) >>> 0, a = E.randomGifts(s, 'p1', seed), b = E.randomGifts(s, 'p2', (seed + 0x2545F49) >>> 0);
    assert.ok(E.giftsValid(s, 'p2', b).ok);
    if (['sword1', 'shield1', 'sword2', 'shield2'].every(k => file(a[k]) === file(b[k]))) mirrored++;
  }
  assert.ok(mirrored < 15, 'mirrored ' + mirrored + ' / 100');
});

test('V2 QA 6/7/8/9/11: line icons, own-square gift badges, the ready hint, the banner fade, the why-tip over the row', () => {
  const css = rd('css/board.css'), src = rd('js/ui-v2.js'), fx = rd('js/ui-fx.js');
  assert.match(css, /@media \(max-height:740px\) and \(max-width:999px\)\{\s*\.cine-v4\.v2l \.plate4 \.pl-chips/, 'desktop 1280×720 keeps full-size lines');
  assert.match(css, /\.v2-lines \.vl\{ font-size:14px;/);
  assert.match(css, /\.gf-bd\{ position:absolute; left:2px; top:2px;/);
  assert.match(src, /GIFT_KEYS\.every\(function \(x\) \{ return placed\[x\]; \}\) \? T\('gf\.ready'\)/);
  assert.match(fx, /C\.mechV2 && C\.human && !g\.laneA\) setTimeout/);
  assert.match(css, /\.cine-v4\.v2l \.sup-tip\{ bottom:auto; top:50%;/);
  ['rank', 'gift', 'grit', 'wounds', 'fame', 'cornered', 'def', 'pips', 'stand', 'banner', 'spear', 'cap', 'exposed'].forEach(k => assert.ok(/lineIcon/.test(src) && src.indexOf("'" + k + "'") > 0, k));
  const l = V2.linesOf([{ kind: 'rank', value: 2 }, { kind: 'exposed', value: -2 }], 'def');
  assert.equal(l[0].num, '−2');
});

test('V2 QA 10: a class skill that changes nothing is not armable; Volley says it removes the backfire', () => {
  assert.equal(V2.skillGain({ slot: 'plain', available: true, delta: { ko: 0, wound: 0, backfire: 0 } }), null);
  assert.equal(V2.skillGain({ slot: 'skill', available: false, delta: { ko: 0, wound: 0, backfire: 0 } }), null);
  assert.equal(V2.skillGain({ slot: 'skill', available: true, delta: { ko: 0.2, wound: -0.2, backfire: 0 } }), 'gain');
  assert.equal(V2.skillGain({ slot: 'skill', available: true, delta: { ko: 0, wound: 0, backfire: -0.05 } }), 'nobf');
  assert.equal(V2.skillGain({ slot: 'skill', available: true, delta: { ko: 0, wound: 0, backfire: 0 } }), 'none');
  // engine: Ram on a 1-❤ knight gains nothing, Volley from range only removes backfire
  let s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'N', hp: 1 }]);
  assert.equal(V2.skillGain(E.skillsFor(s, 'd4', 'd6')[1]), 'none');
  s = m2([{ sq: 'c3', cls: 'B' }], [{ sq: 'f6', cls: 'R' }]);
  assert.equal(V2.skillGain(E.skillsFor(s, 'c3', 'f6')[1]), 'nobf');
  s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'N', hp: 2 }]);
  assert.equal(V2.skillGain(E.skillsFor(s, 'd4', 'd6')[1]), 'gain');
  s = m2([{ sq: 'd4', cls: 'R' }], [{ sq: 'd6', cls: 'N' }]);
  assert.equal(V2.skillGain(E.skillsFor(s, 'd4', 'd6')[1]), 'none', 'a wound ×2 on a fresh 3 ❤ piece still only wounds');
  assert.match(rd('js/ui-fx.js'), /if \(gain === 'none'\) op = Object\.assign\(\{\}, op, \{ affordable: false, available: false, why: 'noGain' \}\)/);
});

test('V2 QA strings: every new key in EN and RU, same placeholders, RU without Latin words', () => {
  const keys = ['mech.v1.s', 'mech.v2.s', 'mech.next', 'mech.now', 'v2.cc.rank', 'v2.cc.xp', 'v2.cc.career', 'v2.sw.Q.s',
    'v2.sw.P.w', 'v2.sw.N.w', 'v2.sw.B.w', 'v2.sw.R.w', 'v2.sw.Q.w', 'v2.sw.K.w', 'v2.ev.rank', 'v2.ev.fame', 'v2.ev.slayer', 'v2.ev.pip',
    'v2.ev.crack', 'v2.ev.stand', 'v2.ev.banner', 'v2.rib.fame', 'v2.rib.slayer', 'v2.q.stand', 'v2.q.slayer', 'sk2.why.noGain', 'sk2.nobf', 'res.careerUp'];
  keys.forEach(k => {
    assert.ok(I.DICT.en[k] && I.DICT.ru[k], 'missing ' + k);
    assert.equal(vars(I.DICT.ru[k]), vars(I.DICT.en[k]), 'placeholders ' + k);
    assert.equal(String(I.DICT.ru[k]).replace(/\{\w+\}/g, '').match(/[A-Za-z]{2,}/g), null, 'Latin in RU ' + k);
  });
  // every literal key the V2 UI module reads exists
  const src = rd('js/ui-v2.js'), re = /\bT\(\s*'([a-zA-Z0-9_.]+)'(?!\s*\+)/g; let m; const miss = [];
  while ((m = re.exec(src))) if (!m[1].endsWith('.') && !(m[1] in I.DICT.en && m[1] in I.DICT.ru)) miss.push(m[1]);
  assert.deepEqual(miss, []);
});
