'use strict';
/* V5 «Автобитва» real time — strings and wiring: every rt.* / rtc.* row exists in EN and RU, RU rows carry no Latin letters,
   RU card names fit a card (≤ 11 characters), every card and every reject reason has its text, card icons are not Latin
   letters, and the page loads the real-time files (rt.js, ai-rt.js after the engine; ui-rt.js; rt.css). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const D = BC.data, I = BC.i18n;

const keys = () => Object.keys(I.DICT.en).filter(k => /^rtc?\./.test(k));

test('i18n: every rt.* / rtc.* row has EN and RU; RU has no Latin letters', () => {
  const ks = keys();
  assert.ok(ks.length >= 80, 'rows: ' + ks.length);
  ks.forEach(k => {
    assert.ok(I.DICT.ru[k], 'RU missing ' + k);
    assert.ok(!/[A-Za-z]/.test(I.DICT.ru[k].replace(/\{[a-z]+\}/g, '')), 'Latin in RU ' + k + ': ' + I.DICT.ru[k]);
  });
});

test('i18n: every card has a name and a line in both languages; RU names ≤ 11 characters; icons are not Latin letters', () => {
  D.RT_CARD_IDS.forEach(id => {
    ['en', 'ru'].forEach(l => { assert.ok(I.DICT[l]['rtc.' + id], l + ' rtc.' + id); assert.ok(I.DICT[l]['rtc.' + id + '.d'], l + ' rtc.' + id + '.d'); });
    assert.ok(I.DICT.ru['rtc.' + id].length <= 11, 'RU name too long: ' + I.DICT.ru['rtc.' + id]);
    assert.ok(!/^[A-Za-z]$/.test(D.RT_CARDS[id].icon), 'icon ' + id);
  });
});

test('i18n: every reject reason the scheduler can give has its text; phases and end reasons too', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'rt.js'), 'utf8');
  const reasons = new Set();
  (src.match(/out\.reason = '([a-zA-Z]+)'/g) || []).forEach(m => reasons.add(m.match(/'([a-zA-Z]+)'/)[1]));
  ['elixir', 'target', 'kingDanger', 'other'].forEach(r => reasons.add(r));
  reasons.forEach(r => assert.ok(I.DICT.en['rt.reject.' + r] && I.DICT.ru['rt.reject.' + r], 'rt.reject.' + r));
  ['regicide', 'time', 'ot', 'duel', 'surrender'].forEach(r => assert.ok(I.DICT.ru['rt.reason.' + r], r));
  ['wp', 'haha', 'whoa', 'bring'].forEach(r => assert.ok(I.DICT.ru['rt.emote.' + r], r));
});

test('wiring: index.html loads rt.js and ai-rt.js after the engine and the AI, ui-rt.js and css/rt.css', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const at = f => html.indexOf('src="js/' + f + '"');
  ['engine.js', 'ai.js', 'rt.js', 'ai-rt.js', 'ui-board.js', 'ui-rt.js'].forEach(f => assert.ok(at(f) > 0, f));
  assert.ok(at('rt.js') > at('engine.js') && at('ai-rt.js') > at('ai.js') && at('ai-rt.js') > at('rt.js'));
  assert.ok(at('ui-rt.js') > at('ui-board.js'));
  assert.ok(html.indexOf('href="css/rt.css"') > 0);
  const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui-app.js'), 'utf8');
  assert.ok(/M\.startRT = function/.test(app) && /M\.finishRT = function/.test(app));
  assert.ok(/!s\.state\.cfg\.rt/.test(app), 'a real-time match is never saved');
});
