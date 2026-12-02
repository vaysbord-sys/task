'use strict';
/* V3 QA round fixes: keys the new UI reads, and the map pins that used to cover each other */
const test = require('node:test');
const assert = require('node:assert');
const BC = require('./load.js');
const I = BC.i18n;
const M = require('../js/maps.js').maps;

test('fixer: new player-facing keys exist in English and Russian', () => {
  ['role.value1', 'duel.wins', 'tut.charge'].forEach(k => assert.ok(I.DICT.en[k] && I.DICT.ru[k], k));
  assert.match(I.DICT.en['role.value1'], /\{n\} pt$/);           // "Pawn · 1 pt", not "1 pts"
  assert.match(I.DICT.en['duel.wins'], /\{name\}/);               // the King's Duel names its winner
});

test('fixer: pins on (almost) the same spot fan out instead of hiding each other', () => {
  const s = M.svg('india', [{ lat: 20.3, lon: 85.8 }, { lat: 20.31, lon: 85.81 }]);
  const xs = [...s.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\)"><g class="map-pin/g)].map(m => +m[1]);
  assert.strictEqual(xs.length, 2);
  assert.ok(Math.abs(xs[0] - xs[1]) > 5, 'second pin moved aside');
});
