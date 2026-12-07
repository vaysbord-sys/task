/* V6 «Осада» strings (js/i18n.js, the "V6 siege" block): every sg.* and play.siege* key has EN and RU, RU carries no Latin
 * letters, every deploy reject reason (contract §2.4) and every end reason (Over.reason) has its own line, and every key the
 * Siege screen asks for by name exists. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');

const I = BC.i18n, D = I.DICT;
const ROOT = path.join(__dirname, '..');
const SG = I.keys().filter(k => /^sg\./.test(k) || /^play\.siege/.test(k));

test('V6 siege i18n 1: every sg.* / play.siege* key has EN and RU; RU has no Latin letters', () => {
  assert.ok(SG.length >= 60, 'the Siege block is there (' + SG.length + ' keys)');
  SG.forEach(k => {
    assert.ok(typeof D.en[k] === 'string' && D.en[k].length > 0, k + ' EN');
    assert.ok(typeof D.ru[k] === 'string' && D.ru[k].length > 0, k + ' RU');
    assert.doesNotMatch(D.ru[k].replace(/\{[a-zA-Z]+\}/g, ''), /[A-Za-z]/, k + ' RU has Latin: ' + D.ru[k]);
  });
});

test('V6 siege i18n 2: every deploy reject reason and every end reason has its own line', () => {
  ['side', 'over', 'count', 'cls', 'none', 'elixir', 'square', 'rank', 'occupied', 'reserved', 'attacked', 'pawnRank', 'queenCap', 'other', 'turn', 'deployed']
    .forEach(w => assert.ok(D.en['sg.reject.' + w] && D.ru['sg.reject.' + w], 'sg.reject.' + w));
  ['regicide', 'timeKing', 'timeEaten', 'ot', 'draw', 'surrender']
    .forEach(r => assert.ok(D.en['sg.reason.' + r] && D.ru['sg.reason.' + r], 'sg.reason.' + r));
  ['towers', 'timeTowers'].forEach(r => assert.ok(!D.en['sg.reason.' + r] && !D.ru['sg.reason.' + r], 'V7 retired: sg.reason.' + r));
});

test('V6 siege i18n 3: every literal key the Siege screen and the results ask for exists in both languages', () => {
  const src = ['js/ui-siege.js', 'js/ui-screens.js', 'js/ui-app.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const used = new Set((src.match(/T\('((?:sg|play\.siege)[\w.]*)'/g) || []).map(m => m.slice(3, -1)).filter(k => !/\.$/.test(k)));
  assert.ok(used.size >= 15, 'found the screen\'s keys (' + used.size + ')');
  used.forEach(k => assert.ok(D.en[k] && D.ru[k], 'missing ' + k));
  ['sg.turn.wait', 'sg.howto.1', 'sg.howto.2', 'sg.howto.3', 'sg.howto.4', 'sg.howto.title', 'sg.howto.ok'].forEach(k => assert.ok(D.en[k] && D.ru[k], k));
  assert.doesNotMatch(D.en['sg.howto.4'] + D.ru['sg.howto.4'], /3:00/, 'the how-to does not hard-code the clock');
  assert.match(D.en['sg.howto.2'], /one action at a time/i, 'the how-to explains the turns');
});
