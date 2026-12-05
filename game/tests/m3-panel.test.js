/* V3 "Brawl" — the panel round (docs/V3-mechanics.md "Panel round"): readability, pace, decisive endings */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { BC, E, CM, mk, phase, K1, K2 } = require('./m3-helpers.js');
Object.assign(BC, require('../js/data-generals.js'));
global.BC = BC;
Object.assign(BC, require('../js/data-v3.js'));
BC.v3 = BC.v3 || require('../js/data-v3.js').v3;
if (!BC.lines) BC.lines = require('../js/data-lines.js').lines;
const U3 = require('../js/ui-m3.js').m3ui;
const rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };

test('m3 panel: data — passive NPCs (3 a match at 1:00 / 1:35 / 2:10, 2 on board, leave at 3:00), Recruit off by flag, switched-off features stay off', () => {
  assert.strictEqual(CM.NPC.total, 3); assert.strictEqual(CM.NPC.max, 2);
  assert.deepStrictEqual(CM.NPC.at, [60000, 95000, 130000]); assert.strictEqual(CM.NPC.leave, 180000);
  assert.deepStrictEqual(CM.NPC.kinds.filter(k => CM.NPC[k].aggro), ['robber','thug'], 'owner: only robber and thug strike');
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '../js/data.js'), 'utf8'), /RECRUIT:\{ off:false,/, 'owner keeps Recruit on');
  assert.ok(CM.WX.off && !CM.SPELL.off && !CM.NPC.on && CM.UI.phaseText === false, 'round 7: weather and phase banners off, the spell back on, NPCs off');
});

test('m3 panel: Recruit off (flag) → no recruit action, no DECEPTION row against a piece (hire of an NPC stays)', () => {
  CM.RECRUIT.off = true; try {
  const s = phase(mk({ p1: [K1, { sq: 'd4', cls: 'N' }], p2: [K2, { sq: 'f5', cls: 'P' }] }), 'mayhem');
  assert.ok(!E.legalActions(s).some(a => a.type === 'recruit'));
  assert.deepStrictEqual(E.m3.deceitRows(s, 'd4', 'f5'), []);
  assert.throws(() => E.apply(s, { type: 'recruit', from: 'd4', to: 'f5', faces: [20, 1] }), /off/);
  } finally { CM.RECRUIT.off = false; }
});

test('m3 panel: generals — only at the key moments, at most once every 12 s, one general', () => {
  const s = phase(mk(null, { seed: 21 }), 'mayhem');
  assert.strictEqual(U3.GEN_GAP, 12000);
  assert.strictEqual(U3.genLine(s, [{ t: 'move' }], s, 'p1', 1e9), null, 'a plain move: silence');
  const g = U3.genLine(s, [{ t: 'm3bounty', side: 'p2', id: 'x', rank: 3 }], s, 'p1', 2e9);
  assert.ok(g && g.item.side === 'p2' && g.pri === 'bounty' && g.item.text.en && !/[A-Za-z]/.test(g.item.text.ru));
  assert.strictEqual(U3.genLine(s, [{ t: 'm3hunt', side: 'p1', gold: 6 }], s, 'p1', 2e9 + 5000), null, '< 12 s later: dropped');
  assert.ok(U3.genLine(s, [{ t: 'm3hunt', side: 'p1', gold: 6 }], s, 'p1', 2e9 + 12001));
});

test('m3 panel: UI wiring — one message slot, the 2.8 s battle window, red arrow preview, score chip, no wrong quips', () => {
  const m3 = rd('js/ui-m3.js'), fx = rd('js/ui-fx.js'), hud = rd('js/ui-hud.js'), css = rd('css/m3.css');
  assert.deepStrictEqual(U3.MSG, { result: 5, bounty: 4, npc: 3, afford: 2, quip: 1 });
  assert.deepStrictEqual(U3.MSG_MS, { banner: 1600, bubble: 2200 });
  assert.match(m3, /q\.p <= 1 \? 1000 : 2500/, 'a quip waiting > 1 s is dropped');
  assert.match(fx, /var M3_T = \{ aiThrow: 150, A: 600, roAtt: 620, dStart: 120, D: 750, cmp: 780, R: 1450,/);
  assert.match(fx, /var M3_AUTO = 2800 - M3_T\.aiThrow - M3_T\.tap\.minor;/);
  assert.match(fx, /hum\.indexOf\(ev\.side\) < 0 && hum\.indexOf\(dSide\) < 0\) return npcBoardFight/);
  assert.doesNotMatch(hud, /BC\.m3ui\.arrow\(/, 'round 7: no arrow — red path squares'); assert.match(hud, /'data-testid': 'turn-chip'/);
  assert.match(m3, /W \* 0\.45/); assert.match(m3, /flip = p\.x \+ Bd\.sq \/ 2 > W \* 0\.6/);
  assert.match(css, /color-mix\(in srgb, var\(--tk\) 35%, transparent\)/);
  ['m3.score.a11y', 'm3.npc.leave'].forEach(k => { assert.ok(BC.i18n.DICT.en[k] && BC.i18n.DICT.ru[k], k); assert.ok(!/[A-Za-z]/.test(BC.i18n.DICT.ru[k].replace(/\{[a-z]+\}/g, '')), k); });
  assert.doesNotMatch(BC.i18n.DICT.ru['m3.bounty.ann'], /\+2/, 'no "+2" outside the battle window');
  const v3 = rd('js/data-v3.js') + rd('js/data-lines.js');
  assert.doesNotMatch(v3, /Туман рассеивается|Ограбьте/);
  const Q = require('../js/data-v3.js').v3.QUIPS;
  Object.keys(Q).forEach(a => ['robbed', 'lootOk', 'lootFail', 'evFog', 'evStorm'].forEach(k => assert.ok(!Q[a][k], a + '.' + k)));
});
