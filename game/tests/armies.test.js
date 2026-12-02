/* armies.test.js — V3 §8 (owner point 22): the third playable army, Shu Han (Three Kingdoms China), plus the
 * cutout audit (§8.3, owner point 1). China must be as complete as Tokugawa / Maurya: 16 historical people with EN+RU
 * text, places on the map of China, a unique voice each, one special per class, team colours, cutout art on disk, and
 * full AI-vs-AI V3 matches against both other armies that end by regicide or by the clock. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const D = BC.data, E = BC.engine, A = BC.ai;

const GAME = path.join(__dirname, '..');
const CHINA_BOX = [97, 124, 20, 42.5];                // lon min/max, lat min/max (same box as roster.test.js)
const LATIN_IN_RU = /[А-Яа-яЁё][A-Za-z]|[A-Za-z][А-Яа-яЁё]/;
const SLOTS = ['K', 'Q', 'N1', 'N2', 'B1', 'B2', 'R1', 'R2', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];

test('A1: Shu Han is a playable army with team, map region, glyph gradient and a standard 8×8 lineup', () => {
  assert.deepEqual(D.ARMY_IDS, ['tokugawa', 'maurya', 'china']);
  const a = D.ARMIES.china;
  assert.equal(a.name, 'Shu Han'); assert.equal(a.short, 'Shu'); assert.equal(a.team, 'cn'); assert.equal(a.mapRegion, 'china');
  assert.deepEqual(a.glyphGrad, ['#6EE7B7', '#1FA463', '#0B5E3A']);
  assert.equal(a.dateLine, 'Three Kingdoms · 221–263 CE');
  assert.deepEqual(Object.keys(a.pieces8).sort(), ['a1', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1', 'pawn']);
  assert.equal(a.pieces6, undefined, 'V3 §2.9: 8×8 only');
  const s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 3, armies: { p1: 'china', p2: 'tokugawa' } });
  const own = s.board.filter(p => p && p.army === 'china');
  assert.equal(own.length, 16);
  assert.deepEqual(own.map(p => p.rid).sort(), SLOTS.map(x => 'china.' + x).sort(), 'every start square gets its roster person');
});

test('A2: all 16 Shu Han people are historical and complete in EN and RU, with places inside China', () => {
  const names = new Set();
  assert.deepEqual(Object.keys(D.ROSTER.china).sort(), SLOTS.slice().sort());
  for (const slot of SLOTS) {
    const e = D.ROSTER.china[slot], id = 'china.' + slot;
    assert.equal(e.cls, slot[0], id + ' class');
    ['name', 'title', 'dates', 'sw', 'note', 'trait'].forEach(f => assert.ok(e[f] && e[f].en && e[f].ru, id + '.' + f));
    assert.ok(['record', 'chronicle', 'legend'].includes(e.src), id + ' src');
    assert.equal(e.real, true, id + ' is a real person');
    assert.ok(e.history.en.length >= 3 && e.history.en.length <= 5, id + ' history EN');
    assert.equal(e.history.ru.length, e.history.en.length, id + ' history RU');
    assert.ok(e.places.length >= 2, id + ' places');
    e.places.forEach(p => {
      assert.equal(p.length, 6, id + ' place shape');
      assert.ok(p[0] && p[1] && p[4] && p[5], id + ' place text');
      assert.ok(p[3] >= CHINA_BOX[0] && p[3] <= CHINA_BOX[1] && p[2] >= CHINA_BOX[2] && p[2] <= CHINA_BOX[3], id + ' ' + p[0] + ' inside China');
    });
    assert.equal(e.bio, e.note, id + ' bio = note');
    assert.equal(e.special, D.specialFor('china', e.cls).id, id + ' special');
    assert.ok(fs.existsSync(path.join(GAME, 'assets', 'cut', e.art + '.webp')), id + ' art ' + e.art);
    const ru = JSON.stringify([e.name.ru, e.title.ru, e.dates.ru, e.sw.ru, e.note.ru, e.trait.ru, e.history.ru, e.places.map(p => [p[1], p[5]]), e.cry.ru]);
    assert.ok(!LATIN_IN_RU.test(ru), id + ' Latin inside a Cyrillic word: ' + (ru.match(LATIN_IN_RU) || [])[0]);
    // the novel is always labelled; the class line stays truthful (same stats text as the other armies)
    e.history.en.forEach(t => { if (/Green Dragon|peach garden|straw boats|east wind/i.test(t)) assert.ok(/old novel/.test(t), id + ' novel label: ' + t); });
    names.add(e.name.en); names.add('ru:' + e.name.ru);
  }
  assert.equal(names.size, 32, 'unique names');
  assert.equal(D.ROSTER.china.K.name.en, 'Liu Bei'); assert.equal(D.ROSTER.china.B1.name.ru, 'Чжугэ Лян');
  assert.equal(JSON.stringify(D.ROSTER.china).indexOf('[verify'), -1);
});

test('A3: mirrored art for the second of each pair and odd-file pawns (V3 §8.2)', () => {
  const R = D.ROSTER.china;
  assert.deepEqual(SLOTS.filter(s => R[s].mirror), ['N2', 'B2', 'R2', 'P1', 'P3', 'P5', 'P7']);
  assert.equal(R.N1.art, 'china-knight'); assert.equal(R.N2.art, 'china-knight');
  ['china-king', 'china-queen', 'china-knight', 'china-bishop', 'china-rook', 'china-pawn'].forEach(f =>
    assert.ok(fs.statSync(path.join(GAME, 'assets', 'cut', f + '.webp')).size > 10000, f));
});

test('A4: one Shu Han special per class (K safe · Q dmg · N crit · B dmg · R dmg · P dmg), EN+RU', () => {
  const want = { K: ['hanBanner', 'safe'], Q: ['changbanCharge', 'dmg'], N: ['tigerCharge', 'crit'], B: ['eightTrigrams', 'dmg'],
    R: ['bridgeRoar', 'dmg'], P: ['crossbowVolley', 'dmg'] };
  Object.keys(want).forEach(cls => {
    const sp = D.specialFor('china', cls);
    assert.equal(sp.id, want[cls][0]); assert.equal(sp.perk, want[cls][1]); assert.equal(sp.aim, D.SPECIAL_MOD);
    assert.ok(sp.name.en && sp.name.ru && sp.flavour.en && sp.flavour.ru && sp.fx.en && sp.fx.ru, cls);
    assert.equal(BC.i18n.DICT.ru['sp.china.' + cls + '.name'], sp.name.ru);
  });
  assert.equal(D.specialFor('china', 'N').critFrom, 17); assert.equal(D.specialFor('china', 'K').safeClash, true);
});

test('A5: cries and voices: every person has one, no (type, f0, syl) clash with any other roster or enemy voice', () => {
  const seen = new Map();
  const add = (id, v) => { const k = v.type + '|' + v.f0 + '|' + v.syl; assert.ok(!seen.has(k), id + ' duplicates ' + seen.get(k)); seen.set(k, id); };
  Object.keys(D.ROSTER).forEach(a => Object.keys(D.ROSTER[a]).forEach(s => add(a + '.' + s, D.ROSTER[a][s].voice)));
  Object.keys(D.CRIES).filter(id => !/^(tokugawa|maurya|china)\./.test(id)).forEach(id => add(id, D.CRIES[id].voice));
  SLOTS.forEach(s => {
    const e = D.ROSTER.china[s];
    assert.ok(e.cry.en && /[А-Яа-яЁё]/.test(e.cry.ru), s + ' cry');
    assert.ok(e.voice.f0 >= 88 && e.voice.f0 <= 260, s + ' f0 in the synth range');
    assert.deepEqual(D.voiceFor('china.' + s), e.voice);
  });
  assert.equal(D.ROSTER.china.K.cry.en, 'For the Han!');
  assert.equal(D.ROSTER.china.K.voice.tail, 'army');
});

test('A6: pieceInfo shows a Shu Han troop (name, class, value, special, history) in EN and RU', () => {
  const s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 9, armies: { p1: 'china', p2: 'maurya' } });
  const k = E.pieceInfo(s, 'e1', 'en'), r = E.pieceInfo(s, 'a1', 'ru'), n2 = E.pieceInfo(s, 'g1', 'en');
  assert.equal(k.name, 'Liu Bei'); assert.equal(k.value, 0); assert.equal(k.duel, true); assert.equal(k.special.name, 'Han Banner');
  assert.equal(k.art, 'cut/china-king.webp'); assert.equal(k.voice, 'china.K');
  assert.equal(r.name, 'Чжан Фэй'); assert.equal(r.clsName, 'Ладья'); assert.equal(r.value, 5); assert.equal(r.special.name, 'Рёв на мосту');
  assert.ok(r.history.length >= 3 && r.places.length >= 2 && r.note && r.sw && r.cry);
  assert.equal(n2.name, 'Ma Chao'); assert.equal(n2.mirror, true); assert.equal(n2.value, 3);
  assert.equal(E.pieceInfo(s, 'c2', 'en').name, 'Guan Ping'); assert.equal(E.pieceInfo(s, 'd1', 'en').value, 9);
});

test('A7: UI strings and team colour tokens exist (army.china, army.china.full, hist.army.china, --cn)', () => {
  ['army.china', 'army.china.full', 'hist.army.china', 'hist.china'].forEach(k => {
    assert.ok(BC.i18n.DICT.en[k], 'en ' + k); assert.ok(/[А-Яа-яЁё]/.test(BC.i18n.DICT.ru[k]), 'ru ' + k);
  });
  const css = fs.readFileSync(path.join(GAME, 'css', 'tokens.css'), 'utf8');
  const blk = css.slice(css.indexOf('/* === V3:army:china ==='), css.indexOf('/* === /V3:army:china === */'));
  assert.ok(blk.length > 40, 'delimited china block at the end of tokens.css');
  ['--cn:#1FA463', '--cn-hi:#6EE7B7', '--cn-lo:#0B5E3A', '.unit[data-team="cn"]'].forEach(t => assert.ok(blk.includes(t), t));
});

test('A8: AI-vs-AI V3 matches with Shu Han against both armies stay legal and end by regicide or the clock', () => {
  const pairs = [['china', 'tokugawa'], ['maurya', 'china'], ['tokugawa', 'china'], ['china', 'maurya']];
  let attacks = 0, chinaSpecials = 0;
  pairs.forEach((pair, g) => {
    let s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 8100 + g, clock: { ms: D.MATCH_MS }, armies: { p1: pair[0], p2: pair[1] } });
    let n = 0, left = D.MATCH_MS;
    while (!s.over && n++ < 400) {
      left = Math.max(0, left - 2500);
      if (left === 0) { s = E.apply(s, { type: 'timeUp' }).state; break; }
      const a = A.choose(s, ['rookie', 'veteran'][n % 2], null, { timeLeftMs: left, nodes: 3000 });
      const r = E.apply(s, a);
      assert.ok(r.ok !== false, pair.join('-') + ' illegal ' + JSON.stringify(a));
      if (a.type === 'attack') { attacks++; if (a.special && s.players[s.turn].army === 'china') chinaSpecials++; }
      s = r.state;
    }
    assert.ok(s.over, pair.join('-') + ' ends');
    assert.ok(['regicide', 'time'].includes(s.over.reason), s.over.reason);
    if (s.over.reason === 'time') {
      assert.ok(s.over.score && s.over.score.p1 && s.over.score.p2, 'material + duel breakdown');
      ['p1', 'p2'].forEach(sd => assert.equal(s.over.score[sd].total, s.over.score[sd].material + s.over.score[sd].duel));
    }
  });
  assert.ok(attacks > 10, attacks + ' attacks');
  assert.ok(chinaSpecials > 0, 'the AI uses Shu Han specials (' + chinaSpecials + ')');
});

test('A9: Shu Han matches are deterministic for a seed (same seed + same actions → same end)', () => {
  const run = () => {
    let s = E.newMatch({ board: 'sekigahara8', tier: 'v3', seed: 77, armies: { p1: 'china', p2: 'maurya' } });
    for (let i = 0; i < 40 && !s.over; i++) s = E.apply(s, A.choose(s, 'rookie', null, { nodes: 800 })).state;
    return JSON.stringify(s.board.map(p => p && [p.id, p.hp]));
  };
  assert.equal(run(), run());
});
