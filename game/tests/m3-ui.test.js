/* V3 "Brawl" — the match UI (js/ui-m3.js, css/m3.css; docs/V3-mechanics.md §11–§12): sizes by breakpoint, the phase chip
   and progress ticks, the fan placement, the Kings' bubble beats, unit badges, i18n coverage, and the hooks in the V1 / V2 UI
   files that keep them inert outside V3. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
Object.assign(BC, require('../js/data-generals.js'));
global.BC = BC;
Object.assign(BC, require('../js/data-v3.js'));
const U3 = require('../js/ui-m3.js').m3ui;
const H = require('./m3-helpers.js');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const LATIN = /[A-Za-z]{2,}/;
// a minimal BC.ui for the string parts (the module reads BC.ui lazily)
BC.ui = { T: (k, v) => BC.t(k, v), lang: () => 'en', h: () => null };
BC.v3 = BC.v3 || require('../js/data-v3.js').v3;

test('m3 ui 1: §11 size table — 360×640, 390×844, 1280×720', () => {
  const s = U3.sizes(360, 640, false);
  assert.equal(s.bp, 's'); assert.equal(s.bs, 352); assert.equal(s.top, 40); assert.equal(s.opp, 92); assert.equal(s.you, 124); assert.equal(s.btn, 44);
  assert.ok(s.top + 10 + s.opp + s.gap + s.bs + s.gap + s.you <= 640, 'fits 640 tall');
  const m = U3.sizes(390, 844, false);
  assert.equal(m.bp, 'l'); assert.equal(m.bs, 382); assert.equal(m.opp, 136); assert.equal(m.you, 168); assert.equal(m.btn, 52); assert.equal(m.w, 382);
  const d = U3.sizes(1280, 720, true);
  assert.equal(d.desk, true); assert.equal(d.bs, 570, 'min(720, H−150, W−312−340−48)'); assert.equal(d.w, 340);
  assert.ok(U3.sizes(320, 480, false).bs >= 240, 'the minimum stays 240');
  [44, 52].forEach(b => assert.ok(b >= 44, 'buttons ≥ 44 px'));
});

test('m3 ui 2: the phase chip reads "BRAWL · 3:12" and the progress ticks follow §1 / §8', () => {
  const CMu = BC.data.COMBAT_M3; CMu.UI.phaseText = true; CMu.WX.off = false;   // the dormant phase-name chip / weather ticks (round 5 turns them off)
  try {
  assert.equal(U3.chipText('brawl', 192000), 'BRAWL · 3:12');
  assert.equal(U3.chipText('mayhem', null), 'MAYHEM');
  assert.equal(U3.fmt(59001), '1:00');
  // round 4: a 4:00 match — phase ticks at 0:30 / 0:44 / 0:58 (the banners), then a weather tick every 18.2 s (no quake)
  const t = U3.ticks(240000, false);
  assert.deepEqual(t.filter(x => x.kind === 'phase').map(x => x.v), [30000, 44000, 58000]);
  assert.deepEqual(t.filter(x => x.kind === 'phase').map(x => x.phase), ['brawl', 'recruit', 'mayhem']);
  assert.deepEqual(t.filter(x => x.kind === 'weather').map(x => x.v), [58000, 76200, 94400, 112600, 130800, 149000, 167200, 185400, 203600, 221800]);
  assert.equal(t.filter(x => x.kind === 'quake').length, 0);
  t.forEach(x => assert.ok(x.at > 0 && x.at < 1));
  // a 5:00 clock: the opening stays 0:30, the rest stretched ×1.8 (of the 3:00 base)
  const t5 = U3.ticks(300000, false);
  assert.deepEqual(t5.filter(x => x.kind === 'phase').map(x => x.v), [30000, 48000, 66000]);
  assert.deepEqual(t5.filter(x => x.kind !== 'phase').slice(0, 3).map(x => x.v), [66000, 89400, 112800]);
  const p = U3.ticks(0, true);
  assert.ok(p.some(x => x.kind === 'phase' && x.v === 20) && p.some(x => x.kind === 'weather'), 'untimed: ply ticks (0:30 = ply 20)');
  assert.equal(U3.starsText(2), '⭐⭐'); assert.equal(U3.starsText(4), '⭐4');
  } finally { CMu.UI.phaseText = false; CMu.WX.off = true; }
  // round 5 (owner): by default the chip is the clock only and no weather tick is drawn
  assert.equal(U3.chipText('brawl', 192000), '3:12');
  // panel round: WX.off → no event / grant / phase ticks at all, only the three NPC marks (1:00 / 1:35 / 2:10)
  CMu.NPC.on = true; try { assert.deepEqual(U3.ticks(240000, false).map(x => x.kind + ':' + x.v), ['npc:60000', 'npc:95000', 'npc:130000']); } finally { CMu.NPC.on = false; }
  assert.deepEqual(U3.ticks(240000, false), [], 'round 7: NPCs off — no marks');
});

test('m3 ui 3: the action fan stays inside the board and above the target when there is room', () => {
  const pos = U3.fanPlace(0, 0, 44, 3, 352, 40);
  pos.forEach(p => { assert.ok(p.x >= 2 && p.x + 40 <= 350); assert.ok(p.y >= 2 && p.y + 40 <= 350); });
  const mid = U3.fanPlace(176, 176, 44, 3, 352, 40);
  assert.ok(mid.every(p => p.y + 40 <= 176), 'above the target square');
  assert.ok(U3.fanPlace(308, 200, 44, 3, 352, 40).every(p => p.x + 40 <= 350), 'clamped at the right edge');
});

test('m3 ui 4: Kings speak one beat — phase → the top King; event → the worse-affected King; spell → the caster', () => {
  const s = H.mk(null, { mode: 'ai' });
  const prev = s;
  assert.deepEqual(U3.kingBeat(prev, [{ t: 'm3phase', phase: 'brawl' }], 'p1'), { side: 'p2', key: 'brawl', mood: 'heroic' });
  assert.equal(U3.kingBeat(prev, [{ t: 'm3phase', phase: 'recruit' }], 'p1'), null, 'Recruit unlocked is a toast, not a King line');
  const p1id = s.board.find(p => p && p.side === 'p1' && p.cls === 'P').id;
  const wx = U3.kingBeat(prev, [{ t: 'm3wx', kind: 'quake', hits: [{ id: p1id, dmg: 1 }] }], 'p1');
  assert.equal(wx.side, 'p1'); assert.equal(wx.key, 'quake'); assert.equal(wx.mood, 'deadpan');
  assert.equal(U3.kingBeat(prev, [{ t: 'm3wx', kind: 'rain', hits: [] }], 'p1').side, 'p2', 'a tie: the top King');
  assert.equal(U3.kingBeat(prev, [{ t: 'm3spell', side: 'p1', army: 'tokugawa' }], 'p1').key, 'cry');
  assert.equal(U3.kingText('tokugawa', 'cry').en, BC.v3.spellOf('tokugawa').cry[0]);
  assert.ok(U3.kingText('maurya', 'mayhem').ru && !LATIN.test(U3.kingText('maurya', 'mayhem').ru));
  // withKing: the King first, the generals 1.8 s later; V1 / V2 states pass through untouched
  BC.engine.m3 && (BC.engine = BC.engine);
  const gens = [{ side: 'p1', text: { en: 'x', ru: 'х' }, delayMs: 0 }];
  const out = U3.withKing(prev, [{ t: 'm3phase', phase: 'mayhem' }], gens, 'p1', s);
  assert.equal(out.length, 2); assert.equal(out[0].role, 'king'); assert.equal(out[0].side, 'p2'); assert.equal(out[1].delayMs, 1800);
  const v1 = BC.engine.newMatch({ tier: 'v4', mech: 'v1', seed: 3, mode: 'hotseat' });
  assert.equal(U3.withKing(v1, [{ t: 'm3phase', phase: 'mayhem' }], gens, 'p1', v1), gens);
  assert.equal(U3.on(v1), false); assert.equal(U3.on(s), true);
});

test('m3 ui 5: unit badges — statuses in §11 priority order, at most 2 on small squares, then stars and blood', () => {
  const p = { cls: 'R', hp: 1, maxHp: 2, m3: { rank: 2, robbed: true, st: { bound: true, stun: true, curse: true } } };
  // panel round (badges1): one mark per piece — 💫 > 🎯 (a glow ring: no badge) > ⭐N; an NPC: its kind emoji only
  // round 7 (owner): 💫 and the rank chevrons share one row at the feet (+ the hearts, added by badgesEl); 🎯 = a glow ring
  // wheel round (owner): + 🩸 when wounded, ⭐ on the veteran (bounty piece), 🛡 on a defence bonus; no hearts
  assert.deepEqual(U3.badgeKinds(p, { mired: true }, 2), [['blood', 1], ['chev', 2]]);
  assert.deepEqual(U3.badgeKinds(p, { daze: true }, 2), [['daze', 1], ['blood', 1], ['chev', 2]]);
  assert.deepEqual(U3.badgeKinds(Object.assign({ fame: true }, p), null, 2), [['blood', 1], ['chev', 2], ['vet', 1]]);
  assert.notEqual(U3.badgeKey(p, null, 2), U3.badgeKey(Object.assign({}, p, { hp: 2 }), null, 2), 'a lost heart re-draws the row');
  assert.match(U3.chevSvg(2), /<path class="ch"/);
  assert.deepEqual(U3.badgeKinds({ cls: 'R', npc: { kind: 'thug' } }, null, 2), [['npc', 'thug']]);
  BC.data.COMBAT_M3.UI.badges1 = false;
  try { badgesOld(p); } finally { BC.data.COMBAT_M3.UI.badges1 = true; }
});
function badgesOld(p) {
  const k2 = U3.badgeKinds(p, { mired: true }, 2).map(x => x[0]);
  assert.deepEqual(k2, ['bound', 'stun', 'stars', 'blood']);
  const k3 = U3.badgeKinds(p, { mired: true }, 3).map(x => x[0]);
  assert.deepEqual(k3, ['bound', 'stun', 'mired', 'stars', 'blood']);
  assert.deepEqual(U3.badgeKinds({ cls: 'P', hp: 2, maxHp: 2, xp: 0 }, null, 2), [], 'no V3 badges on a V1 / V2 piece');
  assert.equal(U3.badgeKey({ cls: 'P', hp: 2, maxHp: 2 }, null, 2), '');
  assert.notEqual(U3.badgeKey(p, { mired: true }, 2), U3.badgeKey(p, { mired: false }, 3));
}

test('m3 ui 6: every T(\'…\') key in ui-m3.js exists in EN and RU; RU has no Latin words; the event rules fill {dir}', () => {
  const src = rd('js/ui-m3.js');
  const re = /\bT\(\s*'([a-zA-Z0-9_.]+)'(?!\s*\+)/g; let m; const keys = new Set();
  while ((m = re.exec(src))) if (!m[1].endsWith('.')) keys.add(m[1]);
  assert.ok(keys.size >= 30, 'the V3 UI asks for its strings by key (' + keys.size + ')');
  keys.forEach(k => {
    assert.ok(BC.i18n.has(k), 'i18n has ' + k);
    const ru = BC.i18n.fill(BC.i18n.DICT.ru[k] || '', { n: 1, s: 1, name: 'Имя', army: 'Армия', stars: '⭐⭐', title: 'Бывалый' });
    assert.ok(ru, k + ' has RU');
    if (/^m3\.|^mech\.v3/.test(k)) assert.ok(!LATIN.test(ru), k + ' RU: ' + ru);
  });
  assert.equal(U3.eventRule('gale', 'e'), 'Row blown 1 square right');
  assert.ok(!/\{dir\}/.test(U3.eventRule('gale', null)));
});

test('m3 ui 7: the V3 UI is wired in — late script + stylesheet, hooks guarded by m3ui.on(), the board\'s .b-wx layer', () => {
  const html = rd('index.html');
  assert.match(html, /<script defer data-late src="js\/ui-m3\.js"><\/script>/);
  assert.match(html, /<script defer data-late src="js\/data-v3\.js"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="css\/m3\.css">/);
  const hud = rd('js/ui-hud.js'), board = rd('js/ui-board.js'), input = rd('js/ui-input.js'), scr = rd('js/ui-screens.js');
  assert.match(hud, /BC\.m3ui && BC\.m3ui\.on\(m\.state\)\) BC\.m3ui\.mount\(/);
  assert.match(hud, /BC\.m3ui\.genLine\(prev, events, s, m\.bottomSide\(\)\)/);   // panel round: the V3 generals go through genLine + the one message slot
  assert.match(board, /h\('div\.b-wx', \{ 'aria-hidden': 'true' \}\)/);
  assert.match(board, /el\.insertBefore\(wxLayer, unitLayer\)/);
  assert.match(board, /v1c = p\.xp === undefined && !p\.m3/);
  assert.match(input, /s\.m3 && BC\.m3ui && BC\.m3ui\.tap\(sq\)/);
  assert.match(scr, /BC\.m3ui\.topBar\(top, wrap\)/);
  const css = rd('css/m3.css');
  assert.match(css, /\.b-wx\{[^}]*z-index:1;[^}]*pointer-events:none/);
  assert.match(css, /\.wx-t\.wx-tele\{ background:rgba\(255,226,122,\.2\);/);
  assert.match(css, /\.wx-band\{[^}]*z-index:61;[^}]*pointer-events:none/);
  ['wx-rain', 'wx-storm', 'wx-flood', 'wx-fog', 'wx-gale'].forEach(c => assert.ok(css.indexOf('.wx-t.' + c) >= 0, c));
});

test('m3 ui 8: BC.fx.play is wrapped only for V3 states (V1 / V2 go straight to the original choreography)', () => {
  const calls = [];
  const saved = BC.fx;
  BC.fx = { play: function (ev, ctx) { calls.push(ctx.state.cfg.mech); return Promise.resolve('orig'); } };
  U3.wrapPlay();
  assert.equal(BC.fx.play._m3, true);
  const v1 = BC.engine.newMatch({ tier: 'v4', mech: 'v1', seed: 3, mode: 'hotseat' });
  return BC.fx.play([], { state: v1 }).then(r => {
    assert.equal(r, 'orig'); assert.deepEqual(calls, ['v1']);
    const s3 = H.mk(null, { mode: 'ai' });
    return BC.fx.play([], { state: s3 });                 // no match screen mounted: also the original
  }).then(r => { assert.equal(r, 'orig'); BC.fx = saved; });
});
