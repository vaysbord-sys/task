/* i18n-ui.test.js — translator checks (REDESIGN §9): the EN and RU tables mirror each other, every key the v2 UI asks
 * for lives in js/i18n.js in both languages (not only in a ui-file draft), and no Russian value is left in English. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const I = BC.i18n;

const JS = path.join(__dirname, '..', 'js');
const UI_FILES = ['ui-app.js', 'ui-board.js', 'ui-input.js', 'ui-fx.js', 'ui-hud.js', 'ui-screens.js', 'ui-glyphs.js'];
const vars = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');

/** every literal key passed to T('…') or BC.t('…') in the v2 ui files (dynamic 'prefix.' + x keys are listed below) */
function literalKeys() {
  const keys = new Set();
  UI_FILES.forEach(f => {
    const src = fs.readFileSync(path.join(JS, f), 'utf8');
    const re = /\b(?:T|BC\.t)\(\s*'([a-zA-Z0-9_.]+)'(?!\s*\+)/g;
    let m;
    while ((m = re.exec(src))) if (!m[1].endsWith('.')) keys.add(m[1]);
  });
  return [...keys];
}
const DYNAMIC = [].concat(
  ['P', 'N', 'B', 'R', 'Q', 'K'].map(c => 'cls.' + c),
  ['tokugawa', 'maurya', 'random'].map(a => 'army.' + a),
  ['recruit', 'veteran', 'hero', 'legend'].map(r => 'rank.' + r),
  ['miss', 'clash', 'hit'].map(z => 'zone.' + z),
  ['miss', 'clash', 'hit', 'crit'].map(z => 'fx.' + z),
  ['en', 'ru'].map(l => 'lang.' + l),
  [1, 2, 3, 4, 5, 6, 7, 8].reduce((a, n) => a.concat(['howto.c' + n + '.t', 'howto.c' + n + '.b']), []),
  // V3: 6×6 is gone (no board.6 / board.8 reads); the VIEW toggle, the lessons and the coach lines are read by key
  ['opp.easy', 'opp.normal', 'opp.hard', 'opp.friend'],
  ['cinematic', 'hybrid', 'classic'].reduce((a, v) => a.concat(['view.' + v, 'view.' + v + '.d']), []),
  ['move', 'fight', 'special', 'win'].reduce((a, id) => a.concat(['tut.' + id + '.t', 'tut.' + id + '.b']), []),
  ['tut.tapTroop', 'tut.tapDot', 'tut.knightL', 'tut.flag', 'tut.pct', 'tut.hit', 'tut.miss', 'tut.clash', 'tut.hold', 'tut.rare',
    'tut.armour', 'tut.beatKing', 'elixir.tipFull', 'menu.soundOn', 'menu.soundOff', 'save.old', 'res.time', 'res.draw'],
  ['res.king', 'res.crowns', 'res.limit', 'res.duel', 'res.duelLost', 'res.surrender', 'res.reasonLeader', 'res.reasonRout'],
  ['obj.leader', 'obj.courier', 'obj.escort', 'cardKind.boost', 'cardKind.instant', 'cardKind.pick'],
  // V4 (docs/V4-combat.md §4.4): the battle screen reads these by band / kind / role
  ['backfire', 'miss', 'graze', 'hit', 'heavy', 'crit'].reduce((a, b) => a.concat(['fx.word.' + b, 'band.' + b]), []),
  ['ko', 'wound', 'miss', 'backfire'].map(k => 'fx.chip.' + k),
  ['fx.slot.att', 'fx.slot.def', 'fx.strip', 'fx.stripNone', 'fx.stripAll', 'fx.stripW', 'fx.stripMe', 'fx.stripMeNone', 'fx.stripMeAll', 'fx.stripMeW',
    'fx.tap', 'fx.continue', 'tut.pct4', 'tut.hold4', 'tut.ko', 'tut.wound', 'tut.backfire', 'tut.armour4', 'badge.star', 'badge.drop', 'badge.shield']
);

test('i18n-ui 1: every EN key has a non-empty RU key and vice versa, with the same {placeholders}', () => {
  const en = I.DICT.en, ru = I.DICT.ru;
  Object.keys(en).forEach(k => {
    assert.ok(ru[k] != null && String(ru[k]).trim() !== '', 'ru missing ' + k);
    assert.equal(vars(ru[k]), vars(en[k]), 'placeholders differ for ' + k);
  });
  Object.keys(ru).forEach(k => assert.ok(en[k] != null && String(en[k]).trim() !== '', 'en missing ' + k));
});

test('i18n-ui 2: every key the v2 UI reads is in js/i18n.js in both languages', () => {
  const keys = literalKeys().concat(DYNAMIC);
  assert.ok(keys.length > 120, 'found the ui keys (' + keys.length + ')');
  const missing = keys.filter(k => !(k in I.DICT.en) || !(k in I.DICT.ru));
  assert.deepEqual(missing, [], 'keys missing from js/i18n.js');
});

test('i18n-ui 3: no Russian value is left in English (only K.O., MVP, EN/RU and Roman numerals may be Latin)', () => {
  const bad = [];
  Object.keys(I.DICT.ru).forEach(k => {
    const words = String(I.DICT.ru[k]).replace(/\{\w+\}/g, '').match(/[A-Za-z]{2,}/g) || [];
    // BASH BATTLE and COMMANDER are the owner's chosen brand names — kept Latin even in RU (explicit exceptions)
    if (words.some(w => !/^(MVP|EN|RU|BASH|BATTLE|COMMANDER|[IVXLC]+)$/.test(w))) bad.push(k + ' = ' + I.DICT.ru[k]);
  });
  assert.deepEqual(bad, []);
});

test('i18n-ui 4: the UI\'s draft keys never override the dictionary, and loading the UI keeps the tables symmetric', () => {
  const before = { en: Object.assign({}, I.DICT.en), ru: Object.assign({}, I.DICT.ru) };
  require(path.join(JS, 'ui-app.js'));
  Object.keys(before.ru).forEach(k => assert.equal(I.DICT.ru[k], before.ru[k], 'ui-app.js overrode ru ' + k));
  Object.keys(before.en).forEach(k => assert.equal(I.DICT.en[k], before.en[k], 'ui-app.js overrode en ' + k));
  assert.deepEqual(Object.keys(I.DICT.en).sort(), Object.keys(I.DICT.ru).sort());
});

test('i18n-ui V4: every §4.4 battle-screen key is in EN and RU (RU without Latin words), placeholders match', () => {
  const keys = ['fx.slot.att', 'fx.slot.def', 'fx.ko', 'fx.margin', 'fx.strip', 'fx.stripNone', 'fx.tap', 'fx.continue', 'fx.enter', 'fx.skip',
    'set.battleAuto', 'set.battleAuto.tap', 'set.battleAuto.a2', 'set.battleAuto.a4']
    .concat(['backfire', 'miss', 'graze', 'hit', 'heavy', 'crit'].map(b => 'fx.word.' + b))
    .concat(['ko', 'wound', 'miss', 'backfire'].map(k => 'fx.chip.' + k));
  keys.forEach(k => {
    assert.ok(I.DICT.en[k] && I.DICT.ru[k], 'missing ' + k);
    assert.equal(vars(I.DICT.ru[k]), vars(I.DICT.en[k]), k);
    const latin = String(I.DICT.ru[k]).replace(/\{\w+\}/g, '').match(/[A-Za-z]{2,}/g);
    assert.equal(latin, null, 'Latin in RU ' + k + ' = ' + I.DICT.ru[k]);
  });
  assert.equal(I.DICT.en['fx.tap'], 'TAP TO CONTINUE');
  assert.equal(I.DICT.ru['fx.tap'], 'НАЖМИ — ДАЛЕЕ');   // V42:ru-review — «ДАЛЕЕ» as in tut.next / camp.continue
  assert.equal(I.DICT.ru['fx.chip.ko'], 'Сражён {p}%');   // V42:ru — «нокаут» replaced by «сражён»
});
