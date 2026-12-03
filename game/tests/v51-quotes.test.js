/* V5.1 hero quotes (js/data-quotes.js → BC.quotes): every roster hero of every army has a character sketch and exactly
 * 10 unique tap quotes in EN and RU (RU ≤ 80 / EN ≤ 85 chars, RU without Latin letters); no quote is shared between
 * heroes or copied from data-lines.js, data-generals.js or the roster's cries / super lines; next() cycles through all
 * 10 without repeats (and never repeats back-to-back across cycles); unknown army/slot falls back by class letter. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const Q = require('../js/data-quotes.js').quotes;
const L = require('../js/data-lines.js').lines;
const D = BC.data;
const LATIN = /[A-Za-z]/;
const CLASSES = ['K', 'Q', 'R', 'B', 'N', 'P'];
const norm = s => String(s).toLowerCase().replace(/[\s.,!?…«»"'’—–-]+/g, ' ').trim();

function checkPair(o, where, lim) {
  assert.ok(o && typeof o.en === 'string' && typeof o.ru === 'string', where + ' {en, ru}');
  assert.ok(o.en.trim() && o.ru.trim(), where + ' not empty');
  assert.ok(/[А-Яа-яЁё]/.test(o.ru), where + ' RU is Russian: ' + o.ru);
  assert.ok(!LATIN.test(o.ru), where + ' Latin in RU: ' + o.ru);
  assert.ok(o.ru.length <= lim.ru, where + ' RU ' + o.ru.length + ' > ' + lim.ru + ': ' + o.ru);
  assert.ok(o.en.length <= lim.en, where + ' EN ' + o.en.length + ' > ' + lim.en + ': ' + o.en);
  assert.ok(o.en === o.en.trim() && o.ru === o.ru.trim(), where + ' no stray spaces');
  assert.ok(!/\[verify|TODO|undefined/i.test(o.en + o.ru), where + ' placeholder');
}

function everyHero(fn) {
  D.ARMY_IDS.forEach(army => Object.keys(D.ROSTER[army]).forEach(slot => fn(army, slot)));
}

test('V51 quotes 1: every ROSTER hero (all armies, all 16 slots) has a character and exactly 10 quotes, EN+RU, within limits', () => {
  let n = 0;
  D.ARMY_IDS.forEach(army => {
    const R = D.ROSTER[army];
    assert.equal(Object.keys(R).length, 16, army + ' has 16 slots');
    Object.keys(R).forEach(slot => {
      const where = army + '.' + slot;
      assert.ok(Q.has(army, slot), where + ' has its own quotes');
      assert.equal(Q.key(army, slot), where);
      const c = Q.character(army, slot);
      checkPair(c, where + ' character', { en: 100, ru: 100 });
      const list = Q.list(army, slot);
      assert.equal(list.length, 10, where + ' has exactly 10 quotes');
      assert.equal(list.length, Q.COUNT);
      list.forEach((o, i) => checkPair(o, where + '[' + i + ']', Q.LIMITS));
      assert.equal(new Set(list.map(o => norm(o.en))).size, 10, where + ' EN quotes unique');
      assert.equal(new Set(list.map(o => norm(o.ru))).size, 10, where + ' RU quotes unique');
      n += list.length;
    });
  });
  assert.equal(n, D.ARMY_IDS.length * 16 * 10);
  assert.deepEqual(Object.keys(Q.HERO).sort(), D.ARMY_IDS.slice().sort(), 'no quotes for an army that does not exist');
  Object.keys(Q.HERO).forEach(army => assert.deepEqual(Object.keys(Q.HERO[army]).sort(), Object.keys(D.ROSTER[army]).sort(),
    army + ': quote slots match the roster slots'));
  assert.deepEqual(Q.LIMITS, { ru: 80, en: 85 });
});

test('V51 quotes 2: no quote is shared between heroes (or class fallbacks), and none is copied from existing lines', () => {
  const seenEn = new Map(), seenRu = new Map();
  const add = (o, where) => {
    const e = norm(o.en), r = norm(o.ru);
    assert.ok(!seenEn.has(e), where + ' EN duplicates ' + seenEn.get(e) + ': ' + o.en);
    assert.ok(!seenRu.has(r), where + ' RU duplicates ' + seenRu.get(r) + ': ' + o.ru);
    seenEn.set(e, where); seenRu.set(r, where);
  };
  everyHero((army, slot) => Q.list(army, slot).forEach((o, i) => add(o, army + '.' + slot + '[' + i + ']')));
  CLASSES.forEach(c => Q.list(null, c).forEach((o, i) => add(o, 'class ' + c + '[' + i + ']')));
  assert.equal(seenEn.size, (D.ARMY_IDS.length * 16 + CLASSES.length) * 10);

  // everything the game already says: battle lines, general lines, roster cries and super lines, generals' banter
  const old = new Set();
  const put = s => { if (typeof s === 'string' && s.trim()) old.add(norm(s)); };
  everyHero((army, slot) => {
    const h = L.hero(army, slot);
    L.KINDS.forEach(k => h[k].forEach(o => { put(o.en); put(o.ru); }));
    const e = D.ROSTER[army][slot];
    if (e.cry) { put(e.cry.en); put(e.cry.ru); }
    if (e.super && e.super.line) { put(e.super.line.en); put(e.super.line.ru); }
  });
  CLASSES.forEach(c => { const h = L.hero('nobody', c); L.KINDS.forEach(k => h[k].forEach(o => { put(o.en); put(o.ru); })); });
  D.ARMY_IDS.concat(['nobody']).forEach(army => {
    const g = L.general(army);
    L.EVENTS.forEach(ev => (g.lines[ev] || []).forEach(o => { put(o.en); put(o.ru); }));
  });
  const gsrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'data-generals.js'), 'utf8');
  (gsrc.match(/'(?:[^'\\\n]|\\.)*'/g) || []).forEach(s => put(s.slice(1, -1).replace(/\\'/g, '\'')));
  assert.ok(old.size > 500, 'collected the existing lines (' + old.size + ')');
  seenEn.forEach((where, s) => assert.ok(!old.has(s), where + ' EN copies an existing line: ' + s));
  seenRu.forEach((where, s) => assert.ok(!old.has(s), where + ' RU copies an existing line: ' + s));
});

test('V51 quotes 3: next() cycles through all 10 without repeats, reshuffles, never repeats back-to-back', () => {
  everyHero((army, slot) => {
    const all = Q.list(army, slot).map(o => o.en);
    const mem = {};
    let prev = null;
    for (let cycle = 0; cycle < 4; cycle++) {
      const got = [];
      for (let i = 0; i < 10; i++) {
        const o = Q.next(army, slot, mem);
        assert.ok(o && o.en && o.ru, army + '.' + slot + ' next returns {en, ru}');
        assert.ok(all.indexOf(o.en) >= 0, army + '.' + slot + ' next returns one of its own quotes');
        assert.notEqual(o.en, prev, army + '.' + slot + ' no back-to-back repeat (cycle ' + cycle + ')');
        prev = o.en;
        got.push(o.en);
      }
      assert.equal(new Set(got).size, 10, army + '.' + slot + ' cycle ' + cycle + ' uses all 10 once');
    }
  });
});

test('V51 quotes 4: next() is deterministic per memory, independent per hero, varies with memory.seed', () => {
  const run = (mem, army, slot, k) => Array.from({ length: k }, () => Q.next(army, slot, mem).en);
  assert.deepEqual(run({}, 'tokugawa', 'K', 25), run({}, 'tokugawa', 'K', 25), 'same fresh memory → same order');
  const m = {};
  const a1 = run(m, 'china', 'N1', 3);
  run(m, 'maurya', 'B1', 7);                              // another hero's taps do not disturb this one
  const a2 = run(m, 'china', 'N1', 7);
  assert.equal(new Set(a1.concat(a2)).size, 10, 'china.N1 still completes its cycle of 10 after other heroes were tapped');
  const orders = new Set([0, 1, 2, 3, 4, 5].map(seed => run({ seed: seed }, 'china', 'K', 10).join('|')));
  assert.ok(orders.size >= 3, 'memory.seed changes the order');
  // no memory object → still a valid quote; pick() speaks the requested language
  const free = Q.next('maurya', 'K');
  assert.ok(Q.list('maurya', 'K').some(o => o.en === free.en));
  const ru = Q.pick('china', 'R1', {}, 'ru'), en = Q.pick('china', 'R1', {}, 'en');
  assert.ok(Q.list('china', 'R1').some(o => o.ru === ru) && !LATIN.test(ru));
  assert.ok(Q.list('china', 'R1').some(o => o.en === en));
  // a corrupted memory entry is rebuilt, not trusted
  const bad = { 'tokugawa.Q': { order: [1, 2], pos: 9 } };
  const fixed = Q.next('tokugawa', 'Q', bad);
  assert.ok(Q.list('tokugawa', 'Q').some(o => o.en === fixed.en));
  assert.equal(bad['tokugawa.Q'].order.length, 10);
});

test('V51 quotes 5: class fallback for unknown army / slot / custom pieces', () => {
  CLASSES.forEach(c => {
    const list = Q.list('west', c + '1');
    assert.equal(list.length, 10, 'class ' + c + ' has 10 quotes');
    list.forEach((o, i) => checkPair(o, 'class ' + c + '[' + i + ']', Q.LIMITS));
    assert.deepEqual(list, Q.list('nobody', c));
    assert.deepEqual(list, Q.list(null, c.toLowerCase() + '2'));
    checkPair(Q.character('west', c), 'class ' + c + ' character', { en: 100, ru: 100 });
    assert.equal(Q.key('west', c + '2'), 'class.' + c);
    assert.equal(Q.has('west', c + '1'), false);
  });
  assert.equal(Q.has('tokugawa', 'X9'), false, 'unknown slot of a real army');
  assert.deepEqual(Q.list('tokugawa', 'N9'), Q.list(null, 'N'), 'unknown slot of a real army → its class letter');
  assert.deepEqual(Q.list(null, null), Q.list(null, 'P'), 'nothing known → pawn');
  assert.deepEqual(Q.list('china', 'Z1'), Q.list(null, 'P'), 'unknown class letter → pawn');
  const mem = {};
  const got = Array.from({ length: 10 }, () => Q.next('campaign', 'R', mem).en);
  assert.equal(new Set(got).size, 10, 'fallback cycles too');
  assert.ok(mem['class.R'], 'fallback memory key');
  // list() hands out copies: editing them does not change the data
  const l = Q.list('china', 'Q'); l[0].en = 'changed';
  assert.notEqual(Q.list('china', 'Q')[0].en, 'changed');
});

test('V51 quotes 6: file shape — UMD like data-lines.js, no DOM / clock / randomness', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'data-quotes.js'), 'utf8');
  assert.ok(/module\.exports = api/.test(src) && /root\.BC = Object\.assign\(root\.BC \|\| \{\}, api\)/.test(src), 'UMD header');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.ok(!/Math\.random|Date\.now|new Date|document\.|window\./.test(code), 'pure');
  assert.ok(!/[Цц]арапин|[Яя]блочк/.test(src), 'house style words');
});
