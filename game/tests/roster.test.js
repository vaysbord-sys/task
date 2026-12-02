/* roster.test.js — V3 §5 / Appendix A (K1, K2): 32 historical people with EN+RU name, title, dates, sw, note, 3–5 history
 * paragraphs, places inside their map region, a cry and a voice; RU strings without Latin letters inside Cyrillic words;
 * pieceInfo exposes value / special / history for the UI. New armies (China) are checked by tests/armies.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const D = BC.data, E = BC.engine;

const BOX = { japan: [129.3, 142.2, 30.8, 41.6], india: [60, 98, 5, 38.5], china: [97, 124, 20, 42.5] };   // lon min/max, lat min/max
const LATIN_IN_RU = /[А-Яа-яЁё][A-Za-z]|[A-Za-z][А-Яа-яЁё]/;

test('K1: every roster person (Tokugawa, Maurya) is complete in EN and RU, historical, mapped and voiced', () => {
  const names = new Set();
  for (const army of ['tokugawa', 'maurya']) {
    const region = D.ARMIES[army].mapRegion, box = BOX[region];
    assert.ok(box, army + ' map region ' + region);
    for (const slot of Object.keys(D.ROSTER[army])) {
      const e = D.ROSTER[army][slot], id = army + '.' + slot;
      ['name', 'title', 'dates', 'sw', 'note', 'trait'].forEach(f => assert.ok(e[f] && e[f].en && e[f].ru, id + '.' + f));
      assert.ok(['record', 'chronicle', 'legend'].includes(e.src), id + ' src');
      assert.equal(e.real, true, id + ' is a real person');
      assert.ok(e.history.en.length >= 3 && e.history.en.length <= 5, id + ' history EN');
      assert.equal(e.history.ru.length, e.history.en.length, id + ' history RU');
      // K1: every person has at least two map places (maurya.B2 / P8 got their second place in BUILD3)
      assert.ok(e.places.length >= 2, id + ' places');
      e.places.forEach(p => {
        assert.equal(p.length, 6, id + ' place shape');
        assert.ok(p[0] && p[1] && p[4] && p[5], id + ' place text');
        assert.ok(p[3] >= box[0] && p[3] <= box[1] && p[2] >= box[2] && p[2] <= box[3], id + ' ' + p[0] + ' inside ' + region);
      });
      assert.ok(e.cry && e.cry.en && e.cry.ru && e.voice && e.voice.type, id + ' cry + voice');
      assert.equal(e.bio, e.note, id + ' bio = note');
      assert.equal(e.special, D.specialFor(army, e.cls).id, id + ' special id');
      const ru = JSON.stringify([e.name.ru, e.title.ru, e.dates.ru, e.sw.ru, e.note.ru, e.trait.ru, e.history.ru, e.places.map(p => [p[1], p[5]]), e.cry.ru]);
      assert.ok(!LATIN_IN_RU.test(ru), id + ' Latin inside a Cyrillic word: ' + (ru.match(LATIN_IN_RU) || [])[0]);
      names.add(e.name.en); names.add('ru:' + e.name.ru);
    }
  }
  assert.equal(names.size, 64);
  assert.equal(D.ROSTER.tokugawa.P3.name.en, 'Ōkubo Hikozaemon', 'D11: the ashigaru the owner knew is the real Hikozaemon');
  assert.equal(D.ROSTER.tokugawa.P3.art, 'jp-ashigaru');
});

test('K2: no [verify] text in any shipped roster, cry or special string', () => {
  assert.equal(JSON.stringify([D.ROSTER, D.CRIES, D.CRY_CLASS, D.SPECIALS, D.LESSONS]).indexOf('[verify'), -1);
});

test('specials: one per class per army + generic fallback; perks K safe · Q dmg · N crit · B dmg · R dmg · P dmg; EN+RU names', () => {
  const perk = { K: 'safe', Q: 'dmg', N: 'crit', B: 'dmg', R: 'dmg', P: 'dmg' };
  for (const army of D.ARMY_IDS.concat(['_class'])) {
    for (const cls of Object.keys(perk)) {
      const sp = army === '_class' ? D.SPECIALS._class[cls] : D.specialFor(army, cls);
      assert.equal(sp.perk, perk[cls], army + ' ' + cls);
      assert.equal(sp.aim, D.SPECIAL_MOD);
      assert.ok(sp.name.en && sp.name.ru && sp.fx.en && sp.fx.ru, army + ' ' + cls + ' strings');
      assert.equal(BC.i18n.DICT.en['sp.' + (army === '_class' ? '_class' : army) + '.' + cls + '.name'] || sp.name.en, sp.name.en);
    }
  }
  assert.equal(D.specialFor('nobody', 'N').id, 'charge', 'unknown army → generic special');
  assert.equal(D.specialFor('tokugawa', 'N').critFrom, 17); assert.equal(D.specialFor('maurya', 'K').safeClash, true);
  assert.equal(D.specialFor('tokugawa', 'B').id, 'divineWind');
  ['dmg', 'crit', 'safe'].forEach(k => assert.ok(BC.i18n.DICT.en['sp.fx.' + k] && BC.i18n.DICT.ru['sp.fx.' + k], 'sp.fx.' + k));
});

test('armies: team / mapRegion / glyphGrad on every army, ARMY_IDS derived; pieceInfo exposes value, special, history', () => {
  assert.deepEqual(D.ARMY_IDS.slice(0, 2), ['tokugawa', 'maurya']);
  D.ARMY_IDS.forEach(id => { const a = D.ARMIES[id]; assert.ok(a.team && a.mapRegion && a.glyphGrad.length === 3, id); });
  assert.equal(D.ARMIES.tokugawa.team, 'tk'); assert.equal(D.ARMIES.maurya.mapRegion, 'india');
  const s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 1 });
  const r = E.pieceInfo(s, 'a1', 'ru'), k = E.pieceInfo(s, 'e8', 'en');
  assert.equal(r.value, 5); assert.equal(r.clsName, 'Ладья'); assert.equal(r.name, 'Тории Мототада');
  assert.equal(r.special.id, 'tsunamiBlow'); assert.equal(r.special.name, 'Удар цунами'); assert.ok(r.special.effect.indexOf('+15%') === 0);
  assert.ok(r.history.length >= 3 && r.note && r.sw && r.places.length >= 2 && r.cry);
  assert.equal(k.value, 0); assert.equal(k.duel, true); assert.equal(k.name, 'Ashoka'); assert.equal(k.special.perk, 'safe');
  assert.equal(k.voice, 'maurya.K');
  assert.equal(E.pieceInfo(s, 'e2', 'en').value, 1); assert.equal(E.pieceInfo(s, 'd1', 'en').value, 9);
});
