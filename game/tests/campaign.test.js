/* campaign.test.js — V3 "Quick Missions" (docs/V3.md §7, Appendix B §2.6 test list). Rewritten from the v2 Ivory Road
 * tests: the spirit of the old ones stays (data validates, every art exists, jp-musashi-hideyoshi is never used, every
 * string is {en, ru}, the save round-trips and drops old saves), plus the new rules: 8×8 setups, one goal and 3 stars
 * per mission, starsFor on scripted final states, every goal kind winning and losing in a tiny engine fight, and every
 * mission running headless to an end with the AI on both sides inside its round limit. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const C = BC.campaign, CD = BC.campData, E = BC.engine;
const CUT = path.join(__dirname, '..', 'assets', 'cut');
const artExists = a => fs.existsSync(path.join(CUT, a + '.webp'));
const RU_LATIN_OK = /^(MVP|EN|RU|[IVXLC]+)$/;

function strings(o, where, out) {
  if (o && typeof o === 'object' && 'en' in o && 'ru' in o && typeof o.en === 'string') { out.push([where, o]); return out; }
  if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (k !== 'voice') strings(o[k], where + '.' + k, out); });
  return out;
}
/** apply actions in order (tests may force a face; the UI never does, V3 D10) */
function run(s, actions) { actions.forEach(a => { if (!s.over) s = E.apply(s, a).state; }); return s; }
// V4 (missions on tier v4): faces = [attacker, defender]; face stays for legacy tiers. 20 vs 1 = a CRITICAL
const atk = (from, to, face) => { const f = face == null ? 20 : face; return { type: 'attack', from, to, face: f, faces: [f, 21 - f] }; };
const mv = (from, to) => ({ type: 'move', from, to });
/** a tiny mission object in the Appendix B shape, built through the same buildCfg as the real ones */
function tiny(over) {
  return Object.assign({ id: 't-' + over.kind, ch: 1, ai: 'rookie', rounds: 3, icon: 'flag', enemy: 'west', place: 'seki',
    title: { en: 'T', ru: 'Т' }, goal: { en: 'G', ru: 'З' }, chip: { en: 'G', ru: 'З' }, intro: { en: 'I', ru: 'В' }, history: { en: 'H', ru: 'И' },
    stars: [['win'], ['roundsMax', 1], ['lostMax', 0]], reward: { cards: [] } }, over);
}
const game = m => E.newMatch(C.buildCfg(m, null, { seed: 7 }));
/** a quiet move for the side to act with any piece but `keep` (a non-attacking move, so nothing else changes) */
function quiet(s, keep) {
  const a = E.legalActions(s, { cards: false }).find(x => x.type === 'move' && !(keep || []).some(id => { const p = s.board[E._.I(s, x.from)]; return p && p.id === id; }));
  return a || { type: 'pass' };
}

test('campaign 1: validateData() is clean — kinds, {en,ru}, squares on 8×8, no square twice, people resolve, art files, map pins', () => {
  assert.deepEqual(C.validateData(artExists), []);
});

test('campaign 2: 2 chapters × 8 missions; each builds a legal v3 8×8 match with no clock, no rout, no levels, one goal and 3 stars', () => {
  assert.equal(CD.CHAPTERS.length, 2);
  CD.CHAPTERS.forEach(ch => assert.equal(C.missionsOf(ch.n).length, 8, ch.id));
  CD.MISSIONS.forEach(m => {
    const cfg = C.buildCfg(m.id);
    assert.equal(cfg.board, 'skirmish8'); assert.equal(BC.data.BOARDS[cfg.board].size, 8);
    assert.equal(cfg.tier, 'v4'); assert.equal(cfg.clock, null, m.id + ' has no clock');   // V4 §5.2: missions moved to v4
    assert.equal(cfg.skirmish.rout, false); assert.equal(cfg.skirmish.levels, false);
    assert.equal(cfg.skirmish.goal.kind, m.kind); assert.equal(cfg.skirmish.goal.rounds, m.rounds);
    assert.equal(m.stars.length, 3); assert.deepEqual(m.stars[0], ['win']);
    const s = E.newMatch(cfg);
    assert.equal(s.size, 8);
    assert.equal(s.board.filter(Boolean).length, m.p1.length + m.p2.length, m.id + ': every piece placed');
    const g = E.goalState(s);
    assert.equal(g.kind, m.kind); assert.equal(g.roundsLeft, m.rounds);
    if (g.who) assert.ok(s.board.some(p => p && p.id === g.who), m.id + ': goal piece on the board ' + g.who);
    (g.protect || []).forEach(id => assert.ok(s.board.some(p => p && p.id === id && p.side === 'p1'), m.id + ': protect ' + id));
    assert.ok(s.players.p1.elixir > 0 || s.players.p1.elixir === 0, 'elixir tier on');
  });
});

test('campaign 3: every player-facing string is {en, ru}, Russian has no Latin words, names are real people', () => {
  const all = strings({ CHAPTERS: CD.CHAPTERS, MISSIONS: CD.MISSIONS, ENEMIES: CD.ENEMIES, UNITS: CD.UNITS, UNIT_TEXT: CD.UNIT_TEXT, FACTIONS: CD.FACTIONS, PLACES: CD.PLACES }, 'campData', []);
  assert.ok(all.length > 200, 'found the strings (' + all.length + ')');
  all.forEach(([where, o]) => {
    assert.ok(o.en.trim() && o.ru.trim(), where + ' empty');
    const words = o.ru.match(/[A-Za-z]{2,}/g) || [];
    assert.ok(words.every(w => RU_LATIN_OK.test(w)), where + ' ru has Latin: ' + o.ru);
  });
  Object.keys(CD.ENEMIES).forEach(id => {
    const e = CD.ENEMIES[id];
    assert.ok(['record', 'chronicle', 'legend'].indexOf(e.src) >= 0, id + ' src');
    assert.ok(e.cry && e.cry.en && e.cry.ru && e.voice, id + ': battle cry and voice (Appendix C)');
    assert.equal(e.id, id);
    assert.ok(e.region === 'japan' || e.region === 'india', id + ' map region');
  });
});

test('campaign 4: every piece art exists in assets/cut and jp-musashi-hideyoshi is never used', () => {
  CD.MISSIONS.forEach(m => m.p1.concat(m.p2).forEach(e => {
    const unit = e[0].charAt(0) === '@', p = C.persona(e[0], unit ? e[1] : null);
    assert.ok(p, m.id + ' ' + e.join(' '));
    assert.ok(artExists(p.art), m.id + ': ' + p.art);
    assert.notEqual(p.art, 'jp-musashi-hideyoshi');
  }));
  Object.keys(CD.UNITS).forEach(u => ['P', 'N', 'B', 'R', 'Q', 'K'].forEach(c => { if (CD.UNITS[u][c]) assert.ok(artExists(CD.UNITS[u][c]), u + '.' + c); }));
});

test('campaign 5: personas — roster ids stay roster ids, named enemies carry their card, units share an unnamed-soldier card', () => {
  const r = C.persona('tokugawa.K');
  assert.equal(r.persona, 'tokugawa.K'); assert.equal(r.cls, 'K');
  const en = C.persona('west.ishida');
  assert.equal(en.cls, 'K'); assert.equal(en.persona.name.en, 'Ishida Mitsunari'); assert.ok(en.persona.places.length >= 1);
  const u = C.persona('@iga', 'P');
  assert.equal(u.persona.name.en, 'Iga guides'); assert.equal(u.persona.unit, 'iga'); assert.ok(u.persona.note.ru);
  assert.equal(C.persona('@iga', 'Q'), null, 'a unit has only its listed classes');
  // on the board: the engine resolves the persona; pieceInfo shows name, title and value
  const s = E.newMatch(C.buildCfg('1-1'));
  const king = s.board.find(p => p && p.id === 'tokugawa.K'), guide = s.board.find(p => p && p.side === 'p1' && p.cls === 'P');
  assert.equal(E.pieceInfo(s, king, 'en').name, 'Tokugawa Ieyasu');
  assert.equal(E.pieceInfo(s, guide, 'ru').name, 'Проводники из Иги');
  assert.equal(E.pieceInfo(s, guide, 'en').value, 1);
});

test('campaign 6: progress — only 1-1 opens a new save; clearing in order unlocks the next; Chapter 2 waits for 1-8', () => {
  let s = C.newSave();
  assert.equal(C.status(s, '1-1'), 'open');
  assert.equal(C.status(s, '1-2'), 'locked');
  assert.equal(C.status(s, '2-1'), 'locked');
  assert.equal(C.chapterUnlocked(s, 2), false);
  const win = id => { const st = game(C.mission(id)); st.over = { winner: 'p1', reason: 'goal' }; return C.applyResult(s, id, C.resultOf(id, st)); };
  C.missionsOf(1).forEach((m, i) => {
    assert.equal(C.status(s, m.id), 'open', m.id);
    const ap = win(m.id); s = ap.save;
    assert.equal(C.status(s, m.id), 'cleared');
    assert.equal(ap.chapterCleared, i === 7, 'chapter cleared on 1-8 only');
    if (i === 7) assert.equal(ap.unlockedChapter, 2);
  });
  assert.equal(C.chapterUnlocked(s, 2), true);
  assert.equal(C.status(s, '2-1'), 'open');
  assert.equal(C.nextMission(s), '2-1');
  assert.equal(C.chapterStars(s, 1).cleared, 8);
  assert.equal(C.chapterStars(s, 1).max, 24);
  assert.equal(C.totalStars(s).max, 48);
});

test('campaign 7: starsFor on scripted final states (rounds, losses, alive, unhurt, K.O. target, K.O. counts); a loss earns none', () => {
  const m = C.mission('1-3');                                  // win · roundsMax 10 · alive P1 + P7
  let s = game(m);
  s.over = { winner: 'p1', reason: 'goal' }; s.round = 6;
  assert.deepEqual(C.starsFor(m, s), [true, true, true]);
  s.round = 11; assert.deepEqual(C.starsFor(m, s), [true, false, true], 'too slow');
  s.round = 4; s.board[s.board.findIndex(p => p && p.id === 'tokugawa.P7')] = null;
  assert.deepEqual(C.starsFor(m, s), [true, true, false], 'Ikeda fell');
  s.over = { winner: 'p2', reason: 'time' };
  assert.deepEqual(C.starsFor(m, s), [false, false, false]);

  const m2 = C.mission('1-2');                                 // win · unhurt R1 · lostMax 2
  s = game(m2); s.over = { winner: 'p1', reason: 'goal' };
  assert.deepEqual(C.starsFor(m2, s), [true, true, true]);
  const torii = s.board.find(p => p && p.id === 'tokugawa.R1'); torii.hp = torii.maxHp - 1;
  const pawns = s.board.map((p, i) => p && p.side === 'p1' && p.cls === 'P' ? i : -1).filter(i => i >= 0);
  pawns.slice(0, 3).forEach(i => { s.board[i] = null; });
  assert.deepEqual(C.starsFor(m2, s), [true, false, false], 'hurt and 3 lost');

  const m4 = C.mission('1-4');                                 // win · unhurt Q · ko Yukimura
  s = game(m4); s.over = { winner: 'p1', reason: 'goal' };
  assert.deepEqual(C.starsFor(m4, s), [true, true, false]);
  s.board[s.board.findIndex(p => p && p.id === 'west.yukimura')] = null;
  assert.deepEqual(C.starsFor(m4, s), [true, true, true]);

  const m5 = C.mission('2-5');                                 // win · lostMax 3 · kosMin 3
  s = game(m5); s.over = { winner: 'p1', reason: 'goal' };
  assert.deepEqual(C.starsFor(m5, s), [true, true, false]);
  s.board.forEach((p, i) => { if (p && p.side === 'p2' && p.cls === 'P') s.board[i] = null; });
  assert.deepEqual(C.starsFor(m5, s), [true, true, true]);

  const m8 = C.mission('2-8');                                 // win · kosMax 3 · kosMax 1
  s = game(m8); s.over = { winner: 'p1', reason: 'goal' };
  assert.deepEqual(C.starsFor(m8, s), [true, true, true]);
  let n = 0; s.board.forEach((p, i) => { if (p && p.side === 'p2' && n < 2) { s.board[i] = null; n++; } });
  assert.deepEqual(C.starsFor(m8, s), [true, true, false]);
  const r = C.resultOf(m8, s);
  assert.equal(r.kos, 2); assert.equal(r.lost, 0); assert.equal(r.n, 2);
});

test('campaign 8: star lines read from the Appendix B table in both languages', () => {
  const T = (spec, lang) => { BC.i18n.setLang(lang); const L = C.starLine(spec); const v = Object.assign({}, L.vars); if (L.names) v.name = L.names.map(o => o[lang]).join(' & '); return BC.t(L.key, v); };
  assert.equal(T(['win'], 'en'), 'Complete the goal');
  assert.equal(T(['roundsMax', 9], 'en'), 'Win within 9 rounds');
  assert.equal(T(['lostMax', 0], 'en'), 'Lose nobody');
  assert.equal(T(['lostMax', 2], 'ru'), 'Потеряй не больше 2');
  assert.equal(T(['unhurt', 'tokugawa.R1'], 'en'), 'Torii Mototada keeps full health');
  assert.equal(T(['ko', 'west.yukimura'], 'ru'), 'Срази: Санада Юкимура');   // V42:ru-review — K.O. is «сразить» across the game
  assert.equal(T(['kosMax', 0], 'en'), 'Knock out nobody');
  assert.equal(T(['kosMin', 3], 'ru'), 'Срази хотя бы 3');
  BC.i18n.setLang('en');
});

test('campaign 9: applyResult keeps the best stars, unlocks history cards once (reward + named enemies), and a loss changes nothing', () => {
  const m = C.mission('1-4'), st = game(m);
  st.over = { winner: 'p1', reason: 'goal' };
  let ap = C.applyResult(C.newSave(), '1-4', C.resultOf(m, st));
  assert.equal(ap.best, 2); assert.equal(ap.first, true);
  assert.deepEqual(ap.cards.sort(), ['tokugawa.Q', 'west.masayuki', 'west.yukimura'].sort());
  const s1 = ap.save;
  ap = C.applyResult(s1, '1-4', { won: true, stars: [true, false, false], n: 1 });
  assert.equal(ap.save.stars['1-4'], 2, 'never downgraded'); assert.deepEqual(ap.cards, [], 'cards only once');
  ap = C.applyResult(s1, '1-4', { won: true, stars: [true, true, true], n: 3 });
  assert.equal(ap.save.stars['1-4'], 3); assert.equal(ap.newStars, 1);
  const lost = C.applyResult(s1, '1-5', { won: false, stars: [false, false, false], n: 0, reason: 'time' });
  assert.equal(lost.save.stars['1-5'], undefined); assert.equal(lost.save.played['1-5'], true);
  assert.equal(s1.stars['1-5'], undefined, 'the input save is never touched');
});

test('campaign 10: the save round-trips; old v2 saves and junk load as null; unknown ids are dropped', () => {
  let s = C.newSave();
  s.stars['1-1'] = 3; s.stars['1-2'] = 1; s.cards.push('tokugawa.K', 'west.ishida'); s.seenIntro.ch1 = true; s.hints['1-1'] = true;
  const raw = C.serialize(s, 1234);
  assert.equal(raw.v, 3); assert.equal(raw.kind, 'missions'); assert.equal(raw.savedAt, 1234);
  assert.deepEqual(C.load(JSON.parse(JSON.stringify(raw))), Object.assign(C.newSave(), { savedAt: 1234, stars: { '1-1': 3, '1-2': 1 }, cards: ['tokugawa.K', 'west.ishida'], seenIntro: { ch1: true }, hints: { '1-1': true } }));
  assert.equal(C.load({ v: 2, kind: 'campaign', state: {} }), null, 'the v2 Ivory Road save');
  assert.equal(C.load(null), null); assert.equal(C.load({ v: 3, kind: 'match' }), null);
  const junk = C.load({ v: 3, kind: 'missions', stars: { '9-9': 3, '1-1': 7 }, cards: ['nobody.X', 'tokugawa.K'] });
  assert.deepEqual(junk.stars, { '1-1': 3 }); assert.deepEqual(junk.cards, ['tokugawa.K']);
  assert.equal(C.KEY, 'bc3.campaign'); assert.deepEqual(C.OLD_KEYS, ['bc2.campaign', 'bc1.campaign']);
});

// ---------------------------------------------------------------- every goal kind wins and loses in a tiny scripted fight
test('campaign 11: reach / mercy — the walker on a flag wins; the round limit or the walker falling loses', () => {
  ['reach', 'mercy'].forEach(kind => {
    const m = tiny({ kind, target: { who: 'tokugawa.K', sq: ['e3'] }, p1: [['tokugawa.K', 'e2']], p2: [['@raider', 'P', 'a7']] });
    let s = run(game(m), [mv('e2', 'e3')]);
    assert.equal(s.over.winner, 'p1'); assert.equal(s.over.reason, 'goal');
    assert.deepEqual(C.resultOf(m, s).stars, [true, true, true]);
    s = run(game(m), [mv('e2', 'd1'), mv('a7', 'a6'), mv('d1', 'c1'), mv('a6', 'a5'), mv('c1', 'b1'), mv('a5', 'a4')]);
    assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'time');
    const m2 = tiny({ kind, target: { who: 'tokugawa.P1', sq: ['a8'] }, p1: [['tokugawa.P1', 'd4'], ['tokugawa.K', 'h1']], p2: [['@raider', 'P', 'e5']] });
    s = run(game(m2), [mv('h1', 'g1'), atk('e5', 'd4')]);
    assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'lost'); assert.equal(s.over.fallen, 'tokugawa.P1');
  });
});

test('campaign 12: survive — every protected id alive past the limit wins; a protected id falling loses', () => {
  const m = tiny({ kind: 'survive', rounds: 2, protect: ['tokugawa.P1'], p1: [['tokugawa.P1', 'd4'], ['@eastSpear', 'P', 'h2']], p2: [['@westSpear', 'P', 'a7'], ['@westSpear', 'P', 'e5']] });
  let s = run(game(m), [mv('h2', 'h3'), mv('a7', 'a6'), mv('h3', 'h4'), mv('a6', 'a5')]);
  assert.equal(s.over.winner, 'p1'); assert.equal(s.over.reason, 'goal');
  s = run(game(m), [mv('h2', 'h3'), atk('e5', 'd4')]);
  assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'lost'); assert.equal(s.over.fallen, 'tokugawa.P1');
});

test('campaign 13: capture / king — knocking out the target wins; time loses; the player King falling loses', () => {
  const m = tiny({ kind: 'capture', target: { who: 'west.konishi' }, p1: [['tokugawa.N1', 'c3'], ['tokugawa.K', 'h1']], p2: [['west.konishi', 'd5'], ['west.ukita', 'a8']] });
  let s = game(m), n = 0;
  while (!s.over && n++ < 6) { s = run(s, [atk('c3', 'd5')]); if (!s.over) s = run(s, [quiet(s, ['west.konishi'])]); }
  assert.equal(s.over.winner, 'p1'); assert.equal(s.over.reason, 'goal');
  s = game(m); n = 0;
  while (!s.over && n++ < 12) s = run(s, [quiet(s, s.turn === 'p1' ? [] : ['west.konishi'])].map(a => a.type === 'move' && s.turn === 'p2' && s.board[E._.I(s, a.to)] ? quiet(s, ['west.konishi']) : a));
  assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'time');
  const k = tiny({ kind: 'king', rounds: 6, target: { who: 'west.ishida' }, p1: [['tokugawa.Q', 'd4'], ['tokugawa.K', 'a1']], p2: [['west.ishida', 'e5'], ['west.ukita', 'h8']] });
  s = game(k); n = 0;
  while (!s.over && n++ < 5) { s = run(s, [atk('d4', 'e5')]); if (!s.over) s = run(s, [quiet(s, ['west.ishida'])]); }
  assert.equal(s.over.winner, 'p1'); assert.equal(s.over.reason, 'goal', 'the armoured King needs more than one hit, then falls');
  const l = tiny({ kind: 'king', target: { who: 'west.ishida' }, p1: [['tokugawa.P1', 'a2'], ['tokugawa.K', 'd4']], p2: [['west.ishida', 'h8'], ['west.ukita', 'e5']] });
  s = game(l); n = 0;
  while (!s.over && n++ < 6) { s = run(s, [quiet(s, ['tokugawa.K'])]); if (!s.over) s = run(s, [atk('e5', 'd4')]); }
  assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'lost');
});

test('campaign 14: hold — the limit passed with the gate clear wins; an enemy on the gate loses', () => {
  const m = tiny({ kind: 'hold', rounds: 1, icon: 'gate', squares: ['d1'], p1: [['@numataGuard', 'P', 'h2']], p2: [['@sanadaSpear', 'P', 'd3']] });
  let s = run(game(m), [mv('h2', 'h3'), mv('d3', 'd2')]);
  assert.equal(s.over.winner, 'p1'); assert.equal(s.over.reason, 'goal');
  const m2 = Object.assign({}, m, { rounds: 3 });
  s = run(game(m2), [mv('h2', 'h3'), mv('d3', 'd2'), mv('h3', 'h4'), mv('d2', 'd1')]);
  assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'gate');
});

test('campaign 15: stop — knocking out the runner wins; the runner on your back row escapes', () => {
  const m = tiny({ kind: 'stop', icon: 'hand', target: { who: 'west.yoshihiro', escape: 'rank1' }, p1: [['tokugawa.N1', 'h5'], ['tokugawa.P1', 'a2']], p2: [['west.yoshihiro', 'e3', { runner: 'rank1' }]] });
  let s = run(game(m), [quiet(game(m), [])]);
  s = run(s, [mv('e3', 'd1')]);
  assert.equal(s.over.winner, 'p2'); assert.equal(s.over.reason, 'escaped');
  const m2 = tiny({ kind: 'stop', icon: 'hand', target: { who: 'west.yoshihiro' }, p1: [['tokugawa.Q', 'c5'], ['tokugawa.P1', 'a2']], p2: [['west.yoshihiro', 'e7', { runner: 'rank1' }], ['west.ukita', 'h8']] });
  s = game(m2); let n = 0;
  while (!s.over && n++ < 4) { s = run(s, [atk('c5', BC.util.idxToSq(s.board.findIndex(p => p && p.id === 'west.yoshihiro'), 8))]); if (!s.over) s = run(s, [quiet(s, ['west.yoshihiro'])]); }
  assert.equal(s.over.winner, 'p1'); assert.equal(s.over.reason, 'goal');
});

test('campaign 16: altWin — knocking out Ōtani wins 1-6 at once', () => {
  const m = C.mission('1-6'), s0 = game(m);
  const i = s0.board.findIndex(p => p && p.id === 'west.otani');
  const s = E.clone(s0); s.board[i] = null;
  const r = E.apply(s, E.legalActions(s, { cards: false }).find(a => a.type === 'move')).state;
  assert.equal(r.over.winner, 'p1'); assert.equal(r.over.reason, 'goal');
});

// ---------------------------------------------------------------- the mission AI and headless runs
function bot(s, level, salt) { return BC.ai.choose(s, level, null, { seed: (s.cfg.seed ^ salt) >>> 0, nodes: 250 }); }
function headless(id, seed) {
  const m = C.mission(id);
  let s = E.newMatch(C.buildCfg(id, null, { seed })), n = 0;
  while (!s.over && n++ < 600) {
    let a = s.turn === 'p1' ? bot(s, 'rookie', 0x11) : (C.missionAI(s, m.ai) || bot(s, m.ai, 0x22));
    if (a.promo) a = Object.assign({}, a, { promo: 'Q' });
    s = E.apply(s, a).state;
  }
  return { m, s };
}
test('campaign 17: every mission runs headless to an end with the AI on both sides, inside its round limit', () => {
  CD.MISSIONS.forEach((m0, k) => {
    const { m, s } = headless(m0.id, 100 + k);
    assert.ok(s.over, m.id + ' ended');
    assert.ok(['goal', 'time', 'lost', 'escaped', 'gate'].indexOf(s.over.reason) >= 0, m.id + ' reason ' + s.over.reason);
    assert.ok(s.round <= m.rounds + 1, m.id + ' within its limit (' + s.round + ')');
    const r = C.resultOf(m, s);
    assert.equal(r.won, s.over.winner === 'p1');
    assert.equal(r.stars.length, 3);
  });
});

test('campaign 18: missionAI is deterministic; hold steps onto a free gate; a capture target holds its ground', () => {
  const s = E.newMatch(C.buildCfg('2-4', null, { seed: 5 }));
  const s1 = E.apply(s, E.legalActions(s, { cards: false }).find(a => a.type === 'move')).state;
  assert.deepEqual(C.missionAI(s1, 'veteran'), C.missionAI(s1, 'veteran'));
  // capture: across a few p2 turns the target never walks
  let st = s1, sus = 'legend.susima';
  for (let i = 0; i < 6 && !st.over; i++) {
    if (st.turn === 'p2') {
      const a = C.missionAI(st, 'veteran');
      const ti = st.board.findIndex(p => p && p.id === sus);
      if (a && a.type === 'move') assert.notEqual(a.from, BC.util.idxToSq(ti, 8), 'Susima holds his ground');
      st = E.apply(st, a || bot(st, 'veteran', 3)).state;
    } else st = E.apply(st, bot(st, 'rookie', 4)).state;
  }
  // hold: a p2 piece next to a gate steps on it
  const m = tiny({ kind: 'hold', rounds: 4, icon: 'gate', squares: ['d1'], p1: [['@numataGuard', 'P', 'h2']], p2: [['@sanadaSpear', 'P', 'd2'], ['@sanadaSpear', 'P', 'a7']] });
  const h0 = run(game(m), [mv('h2', 'h3')]);
  const g0 = C.missionAI(h0, 'veteran'); assert.equal(g0.from, 'd2'); assert.equal(g0.to, 'd1');
  assert.equal(C.missionAI(game(C.mission('1-1')), 'rookie'), null, 'p1 to move: no p2 action');
});

test('campaign 19: every camp.* key the campaign screens read exists in EN and RU with the same placeholders', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui-campaign.js'), 'utf8');
  const keys = new Set();
  let mm; const re = /\bT\(\s*'([a-zA-Z0-9_.]+)'/g;
  while ((mm = re.exec(src))) if (!mm[1].endsWith('.')) keys.add(mm[1]);
  C.KINDS.forEach(kd => keys.add('camp.kind.' + kd));
  CD.MISSIONS.forEach(m => m.stars.forEach(sp => keys.add(C.starLine(sp).key)));
  const D = BC.i18n.DICT, vars = s => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
  assert.ok(keys.size > 30, 'found the keys (' + keys.size + ')');
  keys.forEach(k => {
    assert.ok(D.en[k], 'en ' + k); assert.ok(D.ru[k], 'ru ' + k);
    assert.equal(vars(D.en[k]), vars(D.ru[k]), k);
  });
});
