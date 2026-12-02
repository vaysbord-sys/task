'use strict';
// BUILD_SPEC §12.1 data.test.js (+ §2.3 face registry, §2.5 tutorial, §9 assets)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const D = BC.data, E = BC.engine;

const ASSETS = path.join(__dirname, '..', 'assets');
const NEVER = ['units/jp-kabuto-warlord.webp', 'units/jp-musashi-hideyoshi.webp', 'units/in-bhairav.webp', 'places/jp-castle-vector.webp', 'places/province-castle.webp'];

function allPaths() {
  const out = [];
  Object.entries(D.CHARACTERS).forEach(([id, c]) => ['token', 'portrait', 'flat'].forEach(k => { if (c[k]) out.push([id + '.' + k, c[k]]); }));
  D.CARDS.forEach(c => out.push([c.id + '.art', c.art]));
  Object.values(D.ARMIES).forEach(a => Object.values(a.cosmetics || {}).forEach(v => Object.values(v).forEach(p => out.push([a.id + '.cosmetic', p]))));
  D.CODEX.battles.forEach(b => out.push([b.id, b.art]));
  return out;
}

test('30 cards, 15 per army, unique ids, costs 1–4, valid types and targets', () => {
  assert.equal(D.CARDS.length, 30);
  assert.equal(new Set(D.CARDS.map(c => c.id)).size, 30);
  assert.equal(D.CARDS.filter(c => c.army === 'tokugawa').length, 15);
  assert.equal(D.CARDS.filter(c => c.army === 'maurya').length, 15);
  const kinds = ['attack', 'none', 'ownPiece', 'ownNonKing', 'ownWounded', 'ownPawn', 'enemyNearOwnPawn', 'enemyNonKingWithin2', 'block2x2NearOwnBishop', 'twoOwnNonKingWithin3', 'upTo2Own'];
  D.CARDS.forEach(c => {
    assert.ok(c.cost >= 1 && c.cost <= 4, c.id);
    assert.ok(['strike', 'tactic', 'spell', 'rally'].includes(c.type), c.id);
    assert.ok(kinds.includes(c.target.kind), c.id);
    assert.equal(c.type === 'strike', c.target.kind === 'attack', c.id);
    assert.ok(c.name && c.text && c.short && c.history, c.id);
  });
});

test('every art / token / portrait / flat path exists; no NEVER file is referenced', () => {
  const list = allPaths();
  assert.ok(list.length > 60);
  list.forEach(([who, p]) => {
    assert.ok(fs.existsSync(path.join(ASSETS, p)), who + ' → ' + p);
    assert.ok(!NEVER.includes(p), who + ' references a NEVER file ' + p);
  });
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8').split('\n').filter(l => !/NEVER referenced/.test(l) && !/^\s*\/\/ places\//.test(l)).join('\n');
  NEVER.forEach(p => assert.ok(!src.includes("'" + p + "'"), 'data.js mentions ' + p));
  assert.ok(fs.existsSync(path.join(ASSETS, 'ui', 'logo.webp')));
});

test('face registry: no two real named people share a token; named entries carry hook/facts/source', () => {
  const seen = {};
  Object.entries(D.CHARACTERS).forEach(([id, c]) => {
    if ((c.kind === 'named' || c.kind === 'coach') && !c.fictional) {
      assert.ok(!seen[c.token], `${id} shares ${c.token} with ${seen[c.token]}`);
      seen[c.token] = id;
    }
    if (c.kind === 'named') {
      assert.ok(c.hook && Array.isArray(c.facts) && c.facts.length && c.source, id);
    }
  });
});

test('decks: starter ⊂ pool, unlocks ∪ starter = pool (disjoint), Commander/trait/coach exist', () => {
  for (const army of ['tokugawa', 'maurya']) {
    const a = D.ARMIES[army], pool = D.pool(army);
    assert.equal(a.starter.length, D.DECK_SIZE);
    a.starter.forEach(id => assert.ok(pool.includes(id), id));
    const unl = [].concat(...Object.values(a.unlock));
    assert.equal(unl.length, 7);
    const all = a.starter.concat(unl);
    assert.equal(new Set(all).size, 15, 'disjoint');
    assert.deepEqual(all.slice().sort(), pool.slice().sort());
    assert.deepEqual(D.unlocked(army, 4).slice().sort(), pool.slice().sort());
    assert.ok(D.COMMANDERS[a.commander] && D.COMMANDERS[a.commander].army === army);
    assert.ok(D.TRAITS[a.trait] && D.TRAITS[a.trait].army === army);
    assert.ok(D.CHARACTERS[a.coach] && D.CHARACTERS[a.coach].kind === 'coach');
  }
});

test('army rosters point at characters of the right army and class', () => {
  const CLS8 = { a: 'R', b: 'N', c: 'B', d: 'Q', e: 'K', f: 'B', g: 'N', h: 'R' };
  for (const a of Object.values(D.ARMIES)) {
    Object.entries(a.pieces8).forEach(([k, id]) => {
      const c = D.CHARACTERS[id];
      assert.ok(c && c.army === a.id, a.id + ' ' + k);
      assert.equal(c.cls, k === 'pawn' ? 'P' : CLS8[k[0]], a.id + ' ' + k);
    });
    assert.equal(a.pieces6, undefined, 'V3 §2.9: no 6×6 lineups');
  }
});

test('boards, tiers, classes and constants match GDD §3', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(D.CLASSES).map(([k, c]) => [k, [c.hp, c.str, c.atk, c.grd, c.wp]])),
    { P: [1, 1, 0, 0, 1], N: [2, 2, 1, 0, 2], B: [2, 1, 1, 0, 2], R: [3, 2, 1, 1, 2], Q: [2, 2, 2, 0, 3], K: [3, 2, 1, 2, 0] });
  assert.equal(D.BOARDS.sekigahara8.wpTarget, 10); assert.equal(D.BOARDS.sekigahara8.dusk, 24);
  // V3 §2.9: 8×8 only — no board of another size; skirmish8 hosts lessons and Quick Missions
  Object.values(D.BOARDS).forEach(b => assert.equal(b.size, 8, b.id));
  assert.equal(D.BOARDS.dhauli6, undefined); assert.equal(D.BOARDS.skirmish6, undefined);
  assert.deepEqual(D.BOARDS.skirmish8, { id: 'skirmish8', name: 'Skirmish', size: 8, custom: true, pawnDouble: true, castling: false,
    forts: [], wpTarget: null, dusk: null, roundCap: 16 });
  assert.deepEqual([D.MOD_CLAMP, D.STAR_CAP, D.FATE_CAP, D.FATE_BONUS, D.SPIRIT_CAP, D.HAND_SIZE, D.DECK_SIZE], [5, 3, 2, 3, 6, 4, 8]);
  assert.equal(D.TIERS[1].cards, false); assert.equal(D.TIERS[2].traits, false); assert.equal(D.TIERS[3].commander, true);
  Object.values(D.FIELD_NAMES).forEach(l => assert.equal(l.length, 8));
  assert.equal(new Set(D.HINTS.map(h => h.id)).size, D.HINTS.length);
  Object.values(D.CHRONICLE).forEach(t => (t.match(/\{(\w+)\}/g) || []).forEach(k => assert.ok(['{round}', '{sq}', '{name}', '{target}', '{army}', '{class}'].includes(k), t)));
  assert.deepEqual(D.RENOWN.levels, [0, 100, 250, 450, 700]);
  assert.equal(D.renownLevel(260), 2);
});

test('LESSONS (V3 §4.3, V4 §2.1): 4 lessons on 8×8 skirmish8, tier v4, squares a1–h8, valid goals, no forced faces, coach keys', () => {
  const ok = q => /^[a-h][1-8]$/.test(q);
  assert.deepEqual(D.LESSONS.map(l => l.id), ['move', 'fight', 'special', 'win']);
  assert.equal(D.TUTORIAL, undefined, 'the 6×6 guided match is gone');
  assert.equal(D.tutorialFor('maurya').id, 'move');
  const planned = /^(tut\.(tapTroop|tapDot|knightL|flag|tapEnemy|pct4|dice|ko|wound|miss|backfire|hold4|rare|beatKing|armour4|special\.b)|elixir\.(tipFull|howto))$/;   // V4 §4.2 coach keys
  D.LESSONS.forEach(L => {
    assert.equal(L.board, 'skirmish8'); assert.equal(D.BOARDS[L.board].size, 8); assert.equal(L.tier, 'v4');   // V4 §5.2: lessons moved to v4
    const sqs = L.setup.p1.concat(L.setup.p2).map(e => e.sq).concat(L.flags || [], (L.goal.sq || []));
    sqs.forEach(q => assert.ok(ok(q), L.id + ' ' + q));
    assert.equal(new Set(L.setup.p1.concat(L.setup.p2).map(e => e.sq)).size, L.setup.p1.length + L.setup.p2.length, L.id + ' squares unique');
    assert.ok(['reach', 'attacks', 'special', 'win'].includes(L.goal.kind), L.id);
    assert.equal(JSON.stringify(L).indexOf('forceFace'), -1, 'no forced faces (D10)');
    L.coach.forEach(c => {
      assert.ok(planned.test(c.line), L.id + ' ' + c.line);
      if (BC.i18n.has(c.line)) { const d = BC.i18n.DICT; assert.ok(d.en[c.line] && d.ru[c.line], c.line + ' EN+RU'); }
    });
    // the lesson builds a legal match with roster names and no clock
    const s = E.newMatch(D.lessonCfg(L.id, 'tokugawa', 'maurya'));
    assert.equal(s.cfg.clock, null); assert.equal(s.size, 8);
    s.board.filter(Boolean).forEach(p => assert.ok(p.persona && p.rid, L.id + ' roster name on ' + p.id));
  });
  const s3 = E.newMatch(D.lessonCfg('special', 'maurya'));
  assert.equal(s3.players.p1.elixir, 4, 'lesson 3: 3 + the first turn');
});

test('cards.js covers every card, commander and (if region data is loaded) every skirmish skill and stratagem', () => {
  D.CARDS.forEach(c => assert.ok(BC.cards.CARD_FX[c.id], c.id));
  Object.keys(D.COMMANDERS).forEach(id => assert.ok(BC.cards.COMMANDER_FX[id], id));
  const R1 = BC.region1;
  if (R1 && R1.SKILLS) Object.entries(R1.SKILLS).forEach(([id, sk]) => {
    if (sk.map) return;
    assert.ok(BC.cards.SKILL_FX[id], 'skill ' + id);
    if (sk.uses != null && isFinite(sk.uses)) assert.equal(BC.cards.SKILL_FX[id].uses, sk.uses, 'uses of ' + id);
  });
  if (R1 && R1.STRATAGEMS) Object.keys(R1.STRATAGEMS).forEach(id => assert.ok(BC.cards.STRAT_FX[id], 'stratagem ' + id));
});
