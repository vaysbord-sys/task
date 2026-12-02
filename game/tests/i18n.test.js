/* i18n.test.js — REDESIGN §9.6: the EN/RU dictionary is complete and symmetric, placeholders match, lookups fall back
 * correctly, the language persists through a throwing localStorage, and every deck card and roster string has both. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const I = BC.i18n, D = BC.data;

function withLang(l, fn) { const was = I.lang(); I.setLang(l); try { fn(); } finally { I.setLang(was); } }
const vars = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');

test('i18n 1: every EN key has a RU key and vice versa, and no value is empty', () => {
  const en = Object.keys(I.DICT.en), ru = Object.keys(I.DICT.ru);
  assert.ok(en.length > 150, 'the core table is loaded (' + en.length + ' keys)');
  en.forEach(k => assert.ok(I.DICT.ru[k] != null && String(I.DICT.ru[k]).trim() !== '', 'ru missing ' + k));
  ru.forEach(k => assert.ok(I.DICT.en[k] != null && String(I.DICT.en[k]).trim() !== '', 'en missing ' + k));
});

test('i18n 2: {var} placeholders match between EN and RU for every key', () => {
  Object.keys(I.DICT.en).forEach(k => assert.equal(vars(I.DICT.ru[k]), vars(I.DICT.en[k]), k));
});

test('i18n 3: t fills vars; a missing key returns the key (or the fallback); a missing RU value falls back to EN', () => {
  withLang('en', () => {
    assert.equal(BC.t('match.needSpirit', { n: 3 }), 'Need 3 Spirit');
    assert.equal(BC.t('no.such.key'), 'no.such.key');
    assert.equal(BC.t('no.such.key', null, 'Plan B'), 'Plan B');
    assert.equal(BC.t('fx.hitChance', { p: 75 }), 'HIT 75%');
  });
  I.extend({ en: { 'test.onlyEn': 'Only {x}' } });
  withLang('ru', () => {
    assert.equal(BC.t('match.needSpirit', { n: 3 }), 'Нужно духа: 3');
    assert.equal(BC.t('test.onlyEn', { x: 'English' }), 'Only English');
    assert.equal(BC.t('btn.play'), 'ИГРАТЬ');
  });
  delete I.DICT.en['test.onlyEn'];
});

test('i18n 4: tx({en,ru}) and BC.t follow setLang; listeners hear the switch; bad codes are ignored', () => {
  const heard = [];
  const off = I.on(l => heard.push(l));
  const was = I.lang();
  I.setLang('en');
  assert.equal(BC.tx({ en: 'Rook', ru: 'Ладья' }), 'Rook');
  I.setLang('ru');
  assert.equal(I.lang(), 'ru');
  assert.equal(BC.tx({ en: 'Rook', ru: 'Ладья' }), 'Ладья');
  assert.equal(BC.tx({ en: 'Only English' }), 'Only English');
  assert.equal(BC.tx('plain {n}', { n: 2 }), 'plain 2');
  assert.equal(BC.tx(null), '');
  assert.equal(I.setLang('de'), 'ru', 'unknown language is ignored');
  BC.setLang('en');
  assert.equal(I.lang(), 'en');
  off();
  I.setLang(was);
  assert.ok(heard.includes('ru') && heard.includes('en'));
});

test('i18n 5: setLang survives a throwing localStorage and persists the raw string when storage works', () => {
  const saved = global.localStorage;
  try {
    global.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    assert.doesNotThrow(() => I.setLang('ru'));
    assert.equal(I.lang(), 'ru');
    const store = {};
    global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
    I.setLang('en'); I.setLang('ru');
    assert.equal(store['bc1.lang'], 'ru', 'raw string, not JSON');
  } finally {
    I.setLang('en');
    if (saved === undefined) delete global.localStorage; else global.localStorage = saved;
  }
});

test('i18n 6: all 16 deck cards have card.<id>.name and .fx in both languages; card kinds and classes exist', () => {
  ['tokugawa', 'maurya'].forEach(army => D.ARMIES[army].deck.forEach(id => {
    ['name', 'fx'].forEach(f => {
      assert.ok(I.DICT.en['card.' + id + '.' + f], 'en card.' + id + '.' + f);
      assert.ok(I.DICT.ru['card.' + id + '.' + f], 'ru card.' + id + '.' + f);
    });
  }));
  ['boost', 'instant', 'pick'].forEach(k => assert.ok(I.has('cardKind.' + k)));
  Object.keys(D.CLASSES).forEach(c => assert.ok(I.has('cls.' + c)));
  ['tokugawa', 'maurya'].forEach(a => { assert.ok(I.has('army.' + a)); assert.ok(I.has('army.' + a + '.full')); });
});

test('i18n 7: every ROSTER {en,ru} has both keys, and the roster strings are registered as roster.<army>.<slot>.<field>', () => {
  Object.entries(D.ROSTER).forEach(([army, slots]) => Object.entries(slots).forEach(([slot, e]) => {
    ['name', 'title', 'trait', 'bio'].concat(e.dates ? ['dates'] : []).forEach(f => {
      assert.ok(e[f].en && e[f].ru, army + '.' + slot + '.' + f);
      assert.equal(I.DICT.ru['roster.' + army + '.' + slot + '.' + f], e[f].ru);
    });
  }));
  withLang('ru', () => assert.equal(BC.t('roster.maurya.K.name'), 'Ашока'));
});

test('i18n: the §9.5 core keys the UI relies on are all present', () => {
  // V3 §2.9 / §4.13 / U §11.2: board.6, board.8, howto.r3b, guide.goal, match.turnsLeft (6×6 and crown-race text) are retired
  const must = ['btn.play', 'btn.fight', 'btn.playAgain', 'hub.campaign', 'hub.army', 'hub.mode', 'opp.easy', 'opp.normal', 'opp.hard',
    'opp.friend', 'howto.title', 'howto.r1', 'howto.r2', 'howto.r3', 'howto.more',
    'howto.c1.t', 'howto.c7.b', 'match.yourTurn', 'match.captain', 'hint.details', 'fx.miss', 'fx.clash',
    'fx.hit', 'fx.crit', 'fx.ko', 'fx.armour', 'fx.hitChance', 'fx.need', 'fx.duel', 'zone.miss', 'zone.clash', 'zone.hit',
    'chip.star', 'chip.aim', 'chip.guard', 'chip.level', 'chip.card', 'char.health', 'char.damage', 'char.aim', 'char.guard',
    'char.armourText', 'char.thisMatch', 'char.career', 'rank.recruit', 'rank.legend', 'res.victory', 'res.defeat', 'res.mvp',
    'res.king', 'res.rankUp', 'res.cardsNew', 'pause.title', 'pause.surrender', 'pause.sure', 'set.title', 'set.reset',
    'guide.tapTroop', 'guide.move', 'guide.attack', 'toast.oldSave', 'lang.en', 'lang.ru', 'a11y.pause',
    'sp.fx.dmg', 'sp.fx.crit', 'sp.fx.safe'];
  must.forEach(k => assert.ok(I.DICT.en[k] && I.DICT.ru[k], k));
});
