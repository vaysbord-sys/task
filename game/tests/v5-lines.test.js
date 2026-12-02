/* V5 comedy lines (js/data-lines.js → BC.lines): every roster hero of every army has pre / preDef / win / lose in EN and RU,
 * in-battle lines fit a 360 px phone (RU ≤ 42 chars), RU has no Latin letters, generals cover every event with 3 lines,
 * picks are deterministic, and index.html loads the file right after data.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const L = require('../js/data-lines.js').lines;
const D = BC.data;
const LATIN = /[A-Za-z]/;

function checkPair(o, where, lim) {
  assert.ok(o && typeof o.en === 'string' && typeof o.ru === 'string', where + ' {en, ru}');
  assert.ok(o.en.trim() && o.ru.trim(), where + ' not empty');
  assert.ok(/[А-Яа-яЁё]/.test(o.ru), where + ' RU is Russian: ' + o.ru);
  assert.ok(!LATIN.test(o.ru), where + ' Latin in RU: ' + o.ru);
  assert.ok(o.ru.length <= lim.ru, where + ' RU ' + o.ru.length + ' > ' + lim.ru + ': ' + o.ru);
  assert.ok(o.en.length <= lim.en, where + ' EN ' + o.en.length + ' > ' + lim.en + ': ' + o.en);
  assert.ok(!/\[verify/i.test(o.en + o.ru), where + ' [verify]');
}

test('V5 lines 1: every ROSTER hero (all armies, all 16 slots) has pre/preDef/win/lose, 2 options, EN+RU, within limits', () => {
  let n = 0;
  D.ARMY_IDS.forEach(army => {
    const R = D.ROSTER[army];
    assert.ok(R, army + ' roster');
    assert.equal(Object.keys(R).length, 16, army + ' has 16 slots');
    Object.keys(R).forEach(slot => {
      assert.ok(L.hasHero(army, slot), army + '.' + slot + ' has its own lines');
      const h = L.hero(army, slot);
      L.KINDS.forEach(k => {
        assert.ok(Array.isArray(h[k]) && h[k].length >= 2, army + '.' + slot + '.' + k + ' ≥ 2 options');
        h[k].forEach((o, i) => checkPair(o, army + '.' + slot + '.' + k + '[' + i + ']', L.LIMITS.hero));
        const en = h[k].map(o => o.en), ru = h[k].map(o => o.ru);
        assert.equal(new Set(en).size, en.length, army + '.' + slot + '.' + k + ' EN options differ');
        assert.equal(new Set(ru).size, ru.length, army + '.' + slot + '.' + k + ' RU options differ');
        n++;
      });
    });
  });
  assert.ok(n >= 3 * 16 * 4);
  assert.deepEqual(Object.keys(L.HERO).sort(), D.ARMY_IDS.slice().sort(), 'no lines for an army that does not exist');
});

test('V5 lines 2: class fallback for unknown army/slot; the owner\'s favourites survive', () => {
  ['K', 'Q', 'N', 'B', 'R', 'P'].forEach(c => {
    const h = L.hero('west', c + '1');
    L.KINDS.forEach(k => h[k].forEach((o, i) => checkPair(o, 'class ' + c + '.' + k + '[' + i + ']', L.LIMITS.hero)));
    assert.deepEqual(h, L.hero('nobody', c));
  });
  assert.equal(L.hasHero('west', 'N1'), false);
  assert.ok(L.hero(null, null).pre.length >= 2, 'null → pawn fallback');
  assert.ok(L.hero('china', 'Q').pre.some(o => o.ru === 'Я — Чжао Цзылун!'));
  assert.ok(L.hero('tokugawa', 'P4').preDef.some(o => o.ru === 'Зачем драться? Переходи к нам!'));
  assert.equal(D.ROSTER.china.Q.cry.ru, 'Я — Чжао Цзылун!');
  assert.equal(D.ROSTER.tokugawa.P4.cry.ru, 'Переходи к нам!');
});

test('V5 lines 3: generals — one real figure per army with cut art; every event has 3 lines EN+RU', () => {
  const want = { tokugawa: 'Honda Tadakatsu', maurya: 'Chanakya', china: 'Zhuge Liang' };
  D.ARMY_IDS.concat(['nobody']).forEach(army => {
    const g = L.general(army);
    assert.ok(g.name.en && g.name.ru && g.title.en && g.title.ru, army + ' general name/title');
    assert.ok(!LATIN.test(g.name.ru + g.title.ru), army + ' general RU');
    if (want[army]) {
      assert.equal(g.name.en, want[army]);
      assert.equal(g.army, army);
      assert.equal(g.src, 'cut/' + g.art + '.webp');
      assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', g.src)), army + ' art file ' + g.src);
    } else {
      assert.equal(g.army, null, 'fallback adviser');
    }
    L.EVENTS.forEach(e => {
      assert.equal((g.lines[e] || []).length, 3, army + ' ' + e + ' has 3 lines');
      g.lines[e].forEach((o, i) => checkPair(o, army + ' general ' + e + '[' + i + ']', L.LIMITS.general));
    });
  });
});

test('V5 lines 4: picks are deterministic, cover the options and follow the language', () => {
  assert.equal(L.pick('china', 'Q', 'pre', 7, 'ru'), L.pick('china', 'Q', 'pre', 7, 'ru'));
  assert.equal(L.say('maurya', 'victory', 'p1-e1@12', 'en'), L.say('maurya', 'victory', 'p1-e1@12', 'en'));
  const seen = new Set();
  for (let s = 0; s < 40; s++) seen.add(L.pick('tokugawa', 'N2', 'win', s, 'en'));
  assert.equal(seen.size, 2, 'both options reachable');
  const g = new Set();
  for (let s = 0; s < 60; s++) g.add(L.say('china', 'matchStart', 'seed' + s, 'ru'));
  assert.equal(g.size, 3, 'all three general lines reachable');
  const ru = L.pick('maurya', 'B1', 'lose', 3, 'ru'), en = L.pick('maurya', 'B1', 'lose', 3, 'en');
  assert.ok(/[А-Яа-я]/.test(ru) && /[A-Za-z]/.test(en));
  assert.equal(L.pick('tokugawa', 'K', 'nope', 1, 'en'), '');
  assert.equal(L.say('tokugawa', 'nope', 1, 'en'), '');
});

test('V5 lines 5: roster cries stay short and Russian; index.html loads data-lines.js once, right after data.js', () => {
  D.ARMY_IDS.forEach(army => Object.keys(D.ROSTER[army]).forEach(slot => {
    const c = D.ROSTER[army][slot].cry;
    assert.ok(c.ru.length <= 42 && c.en.length <= 46 && !LATIN.test(c.ru), army + '.' + slot + ' cry ' + c.ru);
  }));
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.equal(html.split('js/data-lines.js"').length - 1, 1, 'one tag');
  const i = html.indexOf('js/data.js"'), j = html.indexOf('js/data-lines.js"');
  assert.ok(i > 0 && j > i, 'after data.js');
  const between = html.slice(i, j);
  assert.equal((between.match(/<script/g) || []).length, 1, 'directly after data.js');
});
