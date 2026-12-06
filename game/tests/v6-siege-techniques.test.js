/* V6 «Осада» technique plates (js/data-techniques.js, BC.techniques): the culture × class × band table is complete and
 * bilingual (RU without Latin, no CJK in any shown string), the bands follow the roll total (common ≤ 9, strong 10–16,
 * legendary 17+), and plate() builds «Название · сила N» for every playable army (an unknown army falls back to a table). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const TQ = require('../js/data-techniques.js').techniques;

const CJK = /[⺀-⿿぀-ヿ㐀-䶿一-鿿豈-﫿]/;
const cells = (fn) => Object.keys(TQ.TABLE).forEach(cu => TQ.CLASSES.forEach(cls => ['common', 'strong', 'legendary'].forEach(tier => {
  const c = TQ.TABLE[cu][cls][tier];
  (Array.isArray(c) ? c : [c]).forEach((x, i) => fn(x, cu, cls, tier, i));
})));

test('V6 techniques 1: three cultures × six classes × three bands, every cell EN + RU with a status И / П / Л', () => {
  assert.deepEqual(Object.keys(TQ.TABLE).sort(), ['china', 'india', 'japan']);
  assert.deepEqual(TQ.CLASSES, ['P', 'N', 'B', 'R', 'Q', 'K']);
  let n = 0;
  cells((x, cu, cls, tier) => {
    n++;
    const id = cu + '.' + cls + '.' + tier;
    assert.ok(x && typeof x.en === 'string' && x.en.length >= 3, id + ' en');
    assert.ok(typeof x.ru === 'string' && x.ru.length >= 3, id + ' ru');
    assert.ok(['И', 'П', 'Л'].includes(x.st), id + ' status');
  });
  assert.ok(n >= 54, 'at least one technique per cell (' + n + ')');
});

test('V6 techniques 2: RU without Latin, no CJK in any shown string, names short enough for a plate', () => {
  cells((x, cu, cls, tier) => {
    const id = cu + '.' + cls + '.' + tier;
    assert.doesNotMatch(x.ru, /[A-Za-z]/, id + ' RU has Latin: ' + x.ru);
    assert.doesNotMatch(x.ru + x.en, CJK, id + ' has CJK');
    assert.ok(x.en.length <= 32 && x.ru.length <= 32, id + ' too long for a plate');
  });
});

test('V6 techniques 3: the band follows the roll total (≤ 9 common, 10–16 strong, ≥ 17 legendary)', () => {
  [[-3, 'common'], [0, 'common'], [1, 'common'], [9, 'common'], [10, 'strong'], [16, 'strong'], [17, 'legendary'], [26, 'legendary']]
    .forEach(([n, t]) => assert.equal(TQ.tierOf(n), t, 'total ' + n));
  assert.equal(TQ.tierOf(undefined), 'common');
});

test('V6 techniques 4: plate() for every playable army (Tokugawa → Japan, Maurya → India, China), EN and RU', () => {
  assert.equal(TQ.cultureOf('tokugawa'), 'japan');
  assert.equal(TQ.cultureOf('maurya'), 'india');
  assert.equal(TQ.cultureOf('china'), 'china');
  const p = TQ.plate('maurya', 'R', 14, 'ru');
  assert.equal(p.text, 'Стена слонов · сила 14');
  assert.equal(p.tier, 'strong'); assert.equal(p.n, 14); assert.equal(p.culture, 'india');
  assert.equal(TQ.plate('tokugawa', 'P', 17, 'en').text, 'Arquebus volley · power 17');
  assert.equal(TQ.plate('maurya', 'K', 16, 'en').text, 'Five hundred elephants · power 16');
  assert.equal(TQ.plate('tokugawa', 'P', 9, 'ru').text, 'Стена длинных копий · сила 9');
  assert.equal(TQ.plate('china', 'N', 0, 'en').n, 1, 'a total below 1 reads as 1');
  ['tokugawa', 'maurya', 'china'].forEach(a => TQ.CLASSES.forEach(cls => [3, 12, 20].forEach(n => ['en', 'ru'].forEach(lg => {
    const q = TQ.plate(a, cls, n, lg);
    assert.ok(q.name && q.text.indexOf(' · ') > 0, a + cls + n + lg);
    assert.equal(q.text, q.name + ' · ' + q.power);
    if (lg === 'ru') assert.doesNotMatch(q.text, /[A-Za-z]/);
  }))));
});

test('V6 techniques 5: unknown armies and classes fall back; variants are stable per seed', () => {
  const u = TQ.plate('no-such-army', 'P', 5, 'en');
  assert.ok(['japan', 'china', 'india'].includes(u.culture));
  assert.ok(u.name.length > 0);
  if (BC.data && BC.data.ARMIES) Object.keys(BC.data.ARMIES).forEach(a => {
    const q = TQ.plate(a, 'Q', 11, 'ru');
    assert.ok(q.name.length > 0, a);
  });
  assert.equal(TQ.lookup('china', 'Z', 'common').en, TQ.lookup('china', 'P', 'common').en, 'unknown class → pawn row');
  const a1 = TQ.lookup('china', 'R', 'strong', 'fight7a'), a2 = TQ.lookup('china', 'R', 'strong', 'fight7a');
  assert.equal(a1, a2, 'same seed, same variant');
  assert.equal(TQ.lookup('china', 'R', 'strong').en, TQ.TABLE.china.R.strong[0].en, 'no seed → the first variant');
  const seen = new Set(); for (let i = 0; i < 40; i++) seen.add(TQ.lookup('china', 'R', 'strong', 'f' + i).en);
  assert.equal(seen.size, 2, 'both variants show up over many fights');
  assert.equal(TQ.plate('tokugawa', 'R', 12, 'en', { level: 3 }).text, TQ.plate('tokugawa', 'R', 12, 'en').text, 'level: a hook, ignored for now');
});
