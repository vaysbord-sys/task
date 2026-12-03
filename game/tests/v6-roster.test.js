/* v6-roster.test.js — V6 Barracks catalogue (docs/V6-hub.md §3): one card per roster hero of every playable army,
 * id 'army:role:variant', rarity by role, real art on disk, EN+RU name/blurb, ip 'timuraji', alt art as its own card,
 * and LOCKED placeholders for the 11 armies of docs/armies/README.md. Names and supers must mirror js/data.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const R = require('../js/data-roster.js').roster;
const GAME = path.join(__dirname, '..');
/* Latin words in RU text (Roman numerals allowed, as in tests/i18n-ui.test.js) */
const LATIN = { test: s => (String(s).match(/[A-Za-z]{2,}/g) || []).some(w => !/^[IVXLC]+$/.test(w)) };

test('v6 roster 1: every card is complete, unique, correctly ranked and its art exists', () => {
  const ids = new Set();
  const want = { P: 'common', N: 'rare', B: 'rare', R: 'rare', Q: 'epic', K: 'legendary' };
  R.CARDS.forEach(c => {
    assert.match(c.id, /^[a-z]+:[KQRBNP]:[a-z0-9-]+$/, c.id);
    assert.equal(c.id, c.army + ':' + c.role + ':' + c.variant);
    assert.ok(!ids.has(c.id), 'duplicate ' + c.id); ids.add(c.id);
    assert.equal(c.rarity, want[c.role], c.id + ' rarity');
    assert.equal(c.ip, 'timuraji');
    assert.ok(R.army(c.army) && R.army(c.army).playable, c.id + ' army playable');
    assert.ok(fs.existsSync(path.join(GAME, c.art)), c.id + ' art ' + c.art);
    ['name', 'title', 'blurb', 'superName', 'superLine'].forEach(f => {
      assert.ok(c[f] && c[f].en && c[f].ru, c.id + '.' + f);
      assert.ok(!LATIN.test(c[f].ru), c.id + '.' + f + ' RU has Latin: ' + c[f].ru);
    });
    assert.ok(c.blurb.en.length <= 90 && c.blurb.ru.length <= 90, c.id + ' blurb is one line');
  });
});

test('v6 roster 2: each playable army has 16 heroes (one per roster slot) and exactly 6 base cards K Q R B N P', () => {
  ['tokugawa', 'maurya', 'china'].forEach(a => {
    const heroes = R.cards({ army: a, alt: false });
    assert.equal(heroes.length, 16, a);
    const base = R.baseCards(a);
    assert.deepEqual(base.map(c => c.role), ['K', 'Q', 'R', 'B', 'N', 'P'], a);
    assert.equal(R.cards({ army: a }).filter(c => c.base).length, 6);
  });
  assert.equal(R.cardForKey('tokugawa.N2').id, 'tokugawa:N:tadakatsu');
  // two different knight arts are two different cards (jp-rider vs jp-cavalry-shingen)
  assert.notEqual(R.cardForKey('tokugawa.N1').art, R.cardForKey('tokugawa.N2').art);
});

test('v6 roster 3: alt-art cards point at an existing hero, have their own art, and keep the hero\'s role', () => {
  const alts = R.cards({ alt: true });
  assert.ok(alts.length >= 1);
  alts.forEach(c => {
    const b = R.card(c.altOf);
    assert.ok(b && !b.alt, c.id + ' altOf');
    assert.equal(b.role, c.role); assert.equal(b.army, c.army);
    assert.notEqual(b.art, c.art);
  });
});

test('v6 roster 4: the 11 future armies are locked placeholders with names, an era and an unlock level', () => {
  const locked = R.ARMIES.filter(a => !a.playable);
  const ids = locked.map(a => a.id).sort();
  assert.deepEqual(ids, ['aztec', 'crusaders', 'fiji', 'maori', 'maya', 'mongols', 'rome', 'rus', 'sparta', 'vikings', 'zulu']);
  locked.forEach(a => {
    assert.ok(a.name.en && a.name.ru && a.era.en && a.era.ru, a.id);
    assert.ok(!LATIN.test(a.name.ru) && !LATIN.test(a.king.ru), a.id + ' RU');
    assert.ok(a.unlockLevel > 1, a.id);
    assert.equal(a.ip, 'timuraji');
    assert.equal(R.cards({ army: a.id }).length, 0, a.id + ' has no cards yet');
  });
  assert.deepEqual(R.IPS.map(i => i.id), ['timuraji']);
});

test('v6 roster 5: names, titles and super names mirror js/data.js ROSTER (no drift)', () => {
  const BC = require('./load.js');
  const D = BC.data.ROSTER;
  R.cards({ alt: false }).forEach(c => {
    const e = D[c.army][c.slot];
    assert.ok(e, c.key);
    assert.deepEqual(c.name, e.name, c.id + ' name');
    assert.deepEqual(c.title, e.title, c.id + ' title');
    assert.equal(c.art, 'assets/cut/' + e.art + '.webp', c.id + ' art');
    if (e.super) assert.deepEqual(c.superName, e.super.name, c.id + ' super');
  });
});
