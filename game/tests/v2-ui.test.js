/* v2-ui.test.js — V2 (docs/V2-mechanics.md §5–§8) UI: the Mechanics V1 · V2 setting (default V2), the gifts / kings' roll /
 * badges / readout strings in EN and RU (RU without Latin words), index.html loads js/ui-v2.js, and the pure helpers. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const I = BC.i18n;
const UA = require('../js/ui-app.js');
const A = UA.app;
const V2 = require('../js/ui-v2.js');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const vars = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');

test('V2 ui 1: settings — mechanics defaults to V3 "Brawl" (owner round 3), unknown values normalise to V3, the toggle exists', () => {
  assert.equal(A.SETTINGS0.mech, 'v3');
  assert.equal(A.SETTINGS0.mechV3, undefined, 'the migration mark must not come from defaults');
  assert.equal(A.SETTINGS0.mechR3, undefined, 'the round-3 migration mark must not come from defaults');
  assert.deepEqual(A.MECHS, ['v1', 'v2', 'v3', 'v4']);   // V4 "Wheels" (docs/V3-mechanics.md §14)       // V3 "Brawl" (docs/V3-mechanics.md §11: normMech accepts 'v3')
  assert.equal(A.normMech('v3'), 'v3');
  assert.equal(A.normMech('v1'), 'v1');
  assert.equal(A.normMech('v2'), 'v2');
  assert.equal(A.normMech('V3'), 'v3');
  assert.equal(A.normMech(undefined), 'v3');
  // one-time migrations: the old V1 move (mechV3), then everyone lands on V3 once (mechR3); a later explicit pick sticks
  assert.match(rd('js/ui-app.js'), /if \(!settings\.mechV3\) \{ settings\.mech = 'v1'; settings\.mechV3 = true; \}/);
  assert.match(rd('js/ui-app.js'), /if \(!settings\.mechR3\) \{ settings\.mech = 'v3'; settings\.mechR3 = true; \}/);
  assert.equal(typeof A.setMech, 'function');
  assert.equal(typeof UA.ui.mechSeg, 'function');
  // the settings screen shows it
  assert.match(rd('js/ui-screens.js'), /T\('mech\.set'\)[\s\S]{0,120}mechSeg\(/);
});

test('V2 ui 2: every match the UI starts on tier v4 carries cfg.mech; lessons do not', () => {
  const app = rd('js/ui-app.js'), camp = rd('js/ui-campaign.js');
  assert.match(app, /if \(tier === 'v4'\) cfg\.mech = mech;/);
  assert.match(app, /mc\.mech = M\.mech\(\)/);
  assert.match(camp, /cfg\.mech = match\.mech\(\)/);
  // lessons build their own scripted cfg and never read the setting
  const les = app.slice(app.indexOf('M.startLesson = function'), app.indexOf("{ kind: 'lesson', lesson: L.id"));
  assert.ok(les.length > 50, 'found startLesson');
  assert.doesNotMatch(les, /mech/);
});

const KEYS = [].concat(
  ['mech.set', 'mech.v1.d', 'mech.v2.d'],
  ['title', 'sub', 'random', 'go', 'sword1', 'shield1', 'sword2', 'shield2', 'cat1', 'cat2', 'hint', 'left', 'ready', 'bad',
    'placed', 'player', 'sword', 'shield'].map(k => 'gf.' + k),
  ['title', 'sub', 'first', 'tie', 'you', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map(k => 'kr.' + k),
  ['rank', 'pips', 'sword', 'shield', 'grit', 'fame', 'exposed', 'stand', 'banner'].map(k => 'v2.badge.' + k),
  ['used', 'noJump', 'adjacent'].map(k => 'sk2.why.' + k),
  ['sk2.once', 'v2.lines'],
  ['rank', 'gift', 'grit', 'wounds', 'fame', 'cornered', 'def', 'pips', 'stand', 'banner', 'spear', 'cap', 'exposed'].map(k => 'v2.line.' + k)
);

test('V2 ui 3: strings — every V2 UI key in EN and RU with the same placeholders, RU without Latin words', () => {
  KEYS.forEach(k => {
    assert.ok(I.DICT.en[k] != null && String(I.DICT.en[k]).trim() !== '', 'en missing ' + k);
    assert.ok(I.DICT.ru[k] != null && String(I.DICT.ru[k]).trim() !== '', 'ru missing ' + k);
    assert.equal(vars(I.DICT.ru[k]), vars(I.DICT.en[k]), 'placeholders differ for ' + k);
    const latin = String(I.DICT.ru[k]).replace(/\{\w+\}/g, '').match(/[A-Za-z]{2,}/g);
    assert.equal(latin, null, 'Latin in RU ' + k + ' = ' + I.DICT.ru[k]);
  });
  assert.equal(I.DICT.en['gf.title'], 'The General\'s Gifts');
  assert.equal(I.DICT.ru['gf.title'], 'Дары генерала');
  assert.equal(I.DICT.ru['gf.random'], 'Распределить случайно');
  assert.equal(I.DICT.ru['gf.go'], 'В бой!');
  assert.equal(I.DICT.en['gf.go'], 'To battle!');
});

test('V2 ui 4: every literal key js/ui-v2.js reads is in js/i18n.js in both languages', () => {
  const src = rd('js/ui-v2.js'), re = /\bT\(\s*'([a-zA-Z0-9_.]+)'(?!\s*\+)/g, keys = new Set();
  let m;
  while ((m = re.exec(src))) if (!m[1].endsWith('.')) keys.add(m[1]);
  assert.ok(keys.size > 15, 'found the keys (' + keys.size + ')');
  const missing = [...keys].filter(k => !(k in I.DICT.en) || !(k in I.DICT.ru));
  assert.deepEqual(missing, []);
});

test('V2 ui 5: index.html loads js/ui-v2.js (late, after ui-fx.js for the d20 visuals)', () => {
  const html = rd('index.html');
  const i = html.indexOf('src="js/ui-fx.js"'), j = html.indexOf('src="js/ui-v2.js"');
  assert.ok(i > 0 && j > i, 'ui-v2.js after ui-fx.js');
  assert.match(html, /<script defer data-late src="js\/ui-v2\.js"><\/script>/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'js', 'ui-v2.js')));
});

test('V2 ui 6: pure helpers — badges under a V2 piece, labelled breakdown lines, a kings\' quip', () => {
  assert.deepEqual(V2.badgeKinds({ id: 'x' }), [], 'V1 piece: no V2 badges');
  assert.deepEqual(V2.badgeKinds({ xp: 0, rank: 0 }), []);
  // 2026-12-04: ⭐ per rank (no chevrons), 🩸 per missing heart, 💫 while recovering
  assert.deepEqual(V2.badgeKinds({ xp: 5, rank: 2, hp: 2, maxHp: 3, recov: 'p2-e7', sword: true, shield: true, pips: 5, grit: 1, lsReady: true, banner: true }),
    [['blood', 1], ['stars', 2], ['recover', 1], ['sword', 1], ['shield', 1], ['pips', 3], ['grit', 1], ['stand', 1], ['banner', 1]]);
  const att = V2.linesOf([{ kind: 'rank', value: 2 }, { kind: 'gift', value: 1 }, { kind: 'def', value: 2 }, { kind: 'wounds', value: 0 }], 'att');
  assert.deepEqual(att.map(l => l.kind), ['rank', 'gift']);
  assert.ok(/\+2$/.test(att[0].txt));
  const def = V2.linesOf([{ kind: 'def', value: 2 }, { kind: 'exposed', value: -2 }, { kind: 'rank', value: 1 }], 'def');
  assert.deepEqual(def.map(l => l.kind), ['def', 'exposed']);
  assert.ok(/−2$/.test(def[1].txt));
  assert.deepEqual(V2.linesOf(null, 'att'), []);
  for (let s = 0; s < 40; s++) assert.match(V2.quipKey(s, s % 2 ? 'p1' : 'p2'), /^kr\.q[1-6]$/);
});

test('V2 ui 7: V2 hides the elixir bar and shows class skills in the super row (§7)', () => {
  assert.match(rd('js/ui-hud.js'), /mech\(m\.state\) === 'v2'/);
  const fx = rd('js/ui-fx.js');
  assert.match(fx, /\['plain', 'hero', 'skill', 'charge'\]/);
  assert.match(fx, /elxOn = !mechV2/);
  assert.match(fx, /skill2: C\.skill2/);
});
