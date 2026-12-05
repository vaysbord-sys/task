/* V3 "Brawl" — the docs/V3-quips.js flavour data agrees with the engine and the string rules (docs/V3-mechanics.md §7, §12, §14.15) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const BC = require('./load.js');
const Q = require(path.join(__dirname, '..', 'docs', 'V3-quips.js'));
const CM = BC.data.COMBAT_M3, MOODS = require('../js/data-generals.js').generals.MOODS;
const LATIN = /[A-Za-zÀ-ɏḀ-ỿ]/;

/** every [EN, RU] pair (rows [mood, EN, RU] included) anywhere in a value → [{en, ru, where}] */
function pairs(v, where, out) {
  out = out || [];
  if (Array.isArray(v)) {
    if (v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'string') out.push({ en: v[0], ru: v[1], where });
    else if (v.length === 3 && MOODS.indexOf(v[0]) >= 0 && typeof v[2] === 'string') out.push({ en: v[1], ru: v[2], where, mood: v[0] });
    else v.forEach(function (x, k) { pairs(x, where + '[' + k + ']', out); });
  } else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { pairs(v[k], where + '.' + k, out); });
  return out;
}
function spellShort(army, lang) { const sp = Q.V3_SPELLS[army] || Q.V3_SPELLS._default; return sp.short[lang]; }
function fill(str, army, lang) { return str.replace(/\{spell\}/g, lang ? spellShort(army, 1) : spellShort(army, 0)).replace(/\{(n|s|dir|name|rank|super)\}/g, lang ? '٠' : '0'); }

test('m3 §14.15: RU strings of docs/V3-quips.js contain no Latin letters after placeholders are filled', function () {
  const all = [];
  ['V3_SPELLS', 'V3_HISTORIC', 'V3_PHASES', 'V3_EVENTS', 'V3_QUIPS', 'V3_KING_QUIPS'].forEach(function (k) { pairs(Q[k], k, all); });
  Q.V3_I18N.forEach(function (r) { all.push({ en: r[1], ru: r[2], where: 'V3_I18N.' + r[0] }); });
  assert.ok(all.length >= 320, 'about 325 strings (' + all.length + '): panel round removed the fog / robbing / storm quips');
  all.forEach(function (p) {
    const army = (p.where.split('.')[1] || '').replace(/\[.*$/, '');
    const ru = fill(p.ru, army, 1);
    assert.ok(!LATIN.test(ru), p.where + ': ' + p.ru);
    assert.ok(p.en.length > 0 && p.ru.length > 0, p.where);
  });
});

test('m3 §12: general quips respect EN ≤ 60 / RU ≤ 56 after {spell} is filled; moods come from BC.generals.MOODS', function () {
  Object.keys(Q.V3_QUIPS).forEach(function (army) {
    const sc = Q.V3_QUIPS[army];
    Object.keys(sc).forEach(function (name) {
      assert.ok(sc[name].length >= 2 && sc[name].length <= 3, army + '.' + name + ': 2–3 rows');
      sc[name].forEach(function (row) {
        assert.ok(MOODS.indexOf(row[0]) >= 0, army + '.' + name + ' mood ' + row[0]);
        const en = fill(row[1], army, 0), ru = fill(row[2], army, 1).replace(/\{spell\}/g, '');
        assert.ok(en.length <= 60, army + '.' + name + ' EN ' + en.length + ': ' + en);
        assert.ok(ru.length <= 56, army + '.' + name + ' RU ' + ru.length + ': ' + ru);
      });
    });
  });
});

test('m3 §7, §5: spell ids and historic-name counts in the quips match COMBAT_M3', function () {
  Object.keys(Q.V3_SPELLS).forEach(function (army) {
    const sp = Q.V3_SPELLS[army];
    assert.strictEqual(sp.id, CM.SPELL_BY_ARMY[army], army);
    assert.ok(sp.short[0].length <= 14 && sp.short[1].length <= 14, army + ' short ≤ 14');
  });
  Object.keys(CM.HISTORIC_N).forEach(function (army) { assert.strictEqual(Q.V3_HISTORIC[army].length, CM.HISTORIC_N[army], army); });
  ['rain', 'storm', 'quake', 'gale', 'tsunami', 'fog'].forEach(function (k) { assert.ok(Q.V3_EVENTS[k], k); });
  CM.WX.deck.forEach(function (k) { assert.ok(Q.V3_EVENTS[k], 'deck kind ' + k); });
});
