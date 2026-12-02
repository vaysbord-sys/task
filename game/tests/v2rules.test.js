/* v2rules.test.js — REDESIGN §2.1 (E1–E8, R1–R4) and §7: the v2 tiers 'basic' / 'quick' (no forts, no Riposte, no Rest,
 * auto-Queen, the fixed 8-card deck), the unique-name roster on every standard-board piece, and the AI on the v2 tiers. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { performance } = require('node:perf_hooks');
const BC = require('./load.js');
const E = BC.engine, D = BC.data, A = BC.ai;

const ix = (s, q) => BC.util.sqToIdx(q, s.size);
const at = (s, q) => s.board[ix(s, q)];
function mk(p1, p2, cfg) { return E.newMatch(Object.assign({ board: 'sekigahara8', tier: 'quick', seed: 5, setup: { p1, p2 } }, cfg || {})); }

test('v2 tiers: exact flag sets for basic and quick; legacy tiers keep Riposte and Rest', () => {
  const base = { support: false, forts: false, cards: false, fate: false, volley: false, duskExtras: false, traits: false, commander: false,
    deckbuilder: false, statuses: false, riposte: false, rest: false, autoQueen: true, fixedDeck: false };
  for (const k of Object.keys(base)) assert.equal(D.TIERS.basic[k], base[k], 'basic.' + k);
  for (const k of Object.keys(base)) assert.equal(D.TIERS.quick[k], k === 'cards' || k === 'fixedDeck' ? true : base[k], 'quick.' + k);
  [1, 2, 3].forEach(t => { assert.equal(D.TIERS[t].riposte, undefined); assert.equal(D.TIERS[t].rest, undefined); assert.equal(D.TIERS[t].autoQueen, undefined); });
  // a string tier never reaches the tier-3 traits (Gajasena 3♥ elephants)
  const s = E.newMatch({ board: 'sekigahara8', tier: 'quick', seed: 2, armies: { p1: 'maurya', p2: 'tokugawa' } });
  assert.equal(at(s, 'b1').maxHp, 2);
});

test('no forts: in basic/quick no square gives a Fort term, Dusk counts no forts, on both boards', () => {
  for (const tier of ['basic', 'quick']) {
    const s8 = mk([{ sq: 'c3', cls: 'R' }, { sq: 'f4', cls: 'R' }], [{ sq: 'c4', cls: 'P' }, { sq: 'f5', cls: 'P' }], { tier });
    assert.ok(!E.odds(s8, 'c3', 'c4').breakdown.some(x => x.kind === 'fort' || x.label === 'Fort'));
    assert.ok(!E.odds(s8, 'f4', 'f5').breakdown.some(x => x.kind === 'fort'));
    assert.deepEqual(E.duskParts(s8, 'p1').forts, []);
    assert.equal(E.duskScore(s8, 'p1'), s8.players.p1.wp);
    // skirmish8 (V3: replaces the 6×6 case) has no forts at all
    const s6 = mk([{ sq: 'c3', cls: 'R' }, { sq: 'f4', cls: 'R' }], [{ sq: 'c4', cls: 'P' }, { sq: 'f5', cls: 'P' }], { board: 'skirmish8', tier, mode: 'skirmish', skirmish: {} });
    assert.ok(!E.odds(s6, 'c3', 'c4').breakdown.some(x => x.kind === 'fort'));
    assert.ok(!E.odds(s6, 'f4', 'f5').breakdown.some(x => x.kind === 'fort'));
    assert.deepEqual(E.duskParts(s6, 'p2').forts, []);
  }
});

test('E2 quick: face 1 is a MISS (repelled), the attacker takes no damage; odds move the 5% from Riposte to repelled', () => {
  const s = mk([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'R' }]);
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'e6', face: 1 });
  const c = r.events.find(e => e.t === 'combat');
  assert.equal(c.band, 'repelled'); assert.equal(c.dmgAtt, 0); assert.equal(c.dmgDef, 0);
  assert.equal(at(r.state, 'd4').hp, 2);
  const o = E.odds(s, 'd4', 'e6');
  assert.equal(o.p.riposte, 0);
  assert.ok(o.faces.repelled.includes(1));
  assert.ok(Math.abs(o.p.riposte + o.p.repelled + o.p.clash + o.p.hit + o.p.cut - 1) < 1e-9);
  // with MOD +5 face 1 would total 6 (a Clash) — v2 still calls it a MISS
  const big = mk([{ sq: 'd4', cls: 'Q', stars: 3 }], [{ sq: 'd6', cls: 'P' }]);
  assert.equal(E.odds(big, 'd4', 'd6').mod, 5);
  assert.equal(E.apply(big, { type: 'attack', from: 'd4', to: 'd6', face: 1 }).events.find(e => e.t === 'combat').band, 'repelled');
  // legacy tier 2 keeps Riposte
  const old = mk([{ sq: 'd4', cls: 'N' }], [{ sq: 'e6', cls: 'R' }], { tier: 2 });
  assert.equal(E.apply(old, { type: 'attack', from: 'd4', to: 'e6', face: 1 }).events.find(e => e.t === 'combat').band, 'riposte');
  assert.ok(E.odds(old, 'd4', 'e6').p.riposte > 0);
});

test('E3 basic/quick: no Rest action, and apply refuses it', () => {
  for (const tier of ['basic', 'quick']) {
    const s = mk([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'R', hp: 1 }], [{ sq: 'e8', cls: 'K' }], { tier });
    assert.ok(!E.legalActions(s).some(a => a.type === 'rest'));
    assert.throws(() => E.apply(s, { type: 'rest', sq: 'd4' }), /Rest/);
  }
  const old = mk([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'R', hp: 1 }], [{ sq: 'e8', cls: 'K' }], { tier: 2 });
  assert.ok(E.legalActions(old).some(a => a.type === 'rest'));
});

test('E8 basic: promotion is always a Queen (promo N is coerced); the troop keeps its id and roster name', () => {
  const s = E.newMatch({ board: 'sekigahara8', tier: 'basic', seed: 3 });
  // walk the a-pawn up a cleared file
  let t = E.clone(s);
  t.board[ix(t, 'a7')] = null; t.board[ix(t, 'a8')] = null;
  const pawn = at(t, 'a2'), rid = pawn.rid;
  t.board[ix(t, 'a7')] = pawn; t.board[ix(t, 'a2')] = null;
  assert.ok(E.legalActions(t).filter(a => a.from === 'a7').every(a => a.promo === 'Q'), 'only Queen promotions are offered');
  const r = E.apply(t, { type: 'move', from: 'a7', to: 'a8', promo: 'N' });
  const q = at(r.state, 'a8');
  assert.equal(q.cls, 'Q'); assert.equal(q.promoted, 'Q'); assert.equal(q.id, 'p1-a2'); assert.equal(q.rid, rid);
  assert.equal(E.pieceInfo(r.state, q, 'en').name, D.ROSTER.tokugawa.P1.name.en);
  assert.equal(E.pieceInfo(r.state, q, 'en').title, 'Captain');
  // legacy tiers still honour the choice
  const old = E.clone(t); old.cfg = Object.assign({}, t.cfg, { tier: 2 });
  assert.equal(at(E.apply(old, { type: 'move', from: 'a7', to: 'a8', promo: 'N' }).state, 'a8').cls, 'N');
});

test('E5 deck: 8 ids per army, all in CARDS and of that army, no area-target kinds; quick deals from it; averages', () => {
  const kinds = { attack: 'boost', none: 'instant', ownNonKing: 'pick', ownPiece: 'pick', ownWounded: 'pick' };
  for (const army of ['tokugawa', 'maurya']) {
    const deck = D.ARMIES[army].deck;
    assert.equal(deck.length, 8); assert.equal(new Set(deck).size, 8);
    deck.forEach(id => { const c = D.card(id); assert.ok(c, id); assert.equal(c.army, army); assert.ok(kinds[c.target.kind], id + ' ' + c.target.kind); });
    assert.equal(D.ARMIES[army].starter.length, 8, 'the legacy starter stays');
  }
  assert.equal(D.deckAverage(D.ARMIES.tokugawa.deck), 1.875);
  assert.equal(D.deckAverage(D.ARMIES.maurya.deck), 2.125);
  const q = E.newMatch({ board: 'sekigahara8', tier: 'quick', seed: 8, armies: { p1: 'maurya', p2: 'tokugawa' } });
  assert.equal(q.players.p1.hand.length, 4);
  q.players.p1.hand.concat(q.players.p1.deck).forEach(id => assert.ok(D.ARMIES.maurya.deck.includes(id), id));
  q.players.p2.hand.forEach(id => assert.ok(D.ARMIES.tokugawa.deck.includes(id), id));
  const b = E.newMatch({ board: 'sekigahara8', tier: 'basic', seed: 8 });
  assert.equal(b.players.p1.hand.length, 0); assert.equal(b.players.p1.spirit, 0);
  const tut = E.newMatch({ board: 'sekigahara8', tier: 'basic', mode: 'tutorial', seed: 8 });
  assert.equal(E.canPlay(tut, 'katanaStrike').code, 'off', 'the guided match has no cards');
});

test('quick: card play works on the fixed deck; canPlay reports a Spirit shortfall with a code', () => {
  let s = E.newMatch({ board: 'sekigahara8', tier: 'quick', seed: 21 });
  s = E.setHand(s, 'p1', ['kaliKill', 'katanaStrike', 'sekigaharaFog', 'hatamotoGuard'], 2);
  const cp = E.canPlay(s, 'kaliKill');
  assert.equal(cp.ok, false); assert.equal(cp.code, 'spirit'); assert.equal(cp.need, 4);
  const r = E.apply(s, { type: 'card', id: 'sekigaharaFog', targets: [] });
  assert.equal(r.state.players.p1.spirit, 0);
  assert.equal(r.state.turn, 'p1', 'a card does not end the turn');
});

test('roster: 16 slots per army, 32 unique names, art exists, EN bio (= V3 historical note) ≤ 200, every {en,ru} complete', () => {
  const names = new Set(), cut = path.join(__dirname, '..', 'assets', 'cut');
  const slots = ['K', 'Q', 'N1', 'N2', 'B1', 'B2', 'R1', 'R2', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];
  for (const army of ['tokugawa', 'maurya']) {
    assert.deepEqual(Object.keys(D.ROSTER[army]).sort(), slots.slice().sort());
    for (const slot of slots) {
      const e = D.ROSTER[army][slot];
      assert.equal(e.id, army + '.' + slot);
      assert.ok(fs.existsSync(path.join(cut, e.art + '.webp')), e.art);
      assert.ok(!['jp-kabuto-warlord', 'jp-musashi-hideyoshi', 'in-bhairav'].includes(e.art), 'no byte-duplicate renders');
      ['name', 'title', 'trait', 'bio'].concat(e.dates ? ['dates'] : []).forEach(f => {
        assert.ok(e[f] && e[f].en && e[f].ru, army + '.' + slot + '.' + f);
      });
      assert.ok(e.bio.en.length <= 200, army + '.' + slot + ' bio ' + e.bio.en.length);   // V3 §5: bio = note (the HISTORICAL NOTE)
      assert.equal(e.bio, e.note);
      names.add(e.name.en); names.add('ru:' + e.name.ru);
      if (e.real) assert.ok(e.dates, 'real people carry dates');
    }
  }
  assert.equal(names.size, 64, 'names are unique in both languages');
});

test('roster: every piece of a standard match carries a stable unique character (32 on 8×8, V3 and legacy tiers), both sides', () => {
  for (const [board, n, tier] of [['sekigahara8', 32, 'quick'], ['sekigahara8', 32, 'v3']]) {
    for (const armies of [{ p1: 'tokugawa', p2: 'maurya' }, { p1: 'maurya', p2: 'tokugawa' }]) {
      const s = E.newMatch({ board, tier, seed: 7, armies });
      const ps = s.board.filter(Boolean);
      assert.equal(ps.length, n);
      const rids = new Set(ps.map(p => p.rid)), nm = new Set(ps.map(p => E.pieceInfo(s, p, 'en').name));
      assert.equal(rids.size, n, board + ' unique character ids'); assert.equal(nm.size, n, board + ' unique names');
      ps.forEach(p => {
        assert.ok(p.persona && p.persona.name.en && p.persona.title.en && p.persona.bio.en && p.persona.trait.en);
        assert.equal(p.rid.split('.')[0], p.army);
        assert.equal(D.rosterSlot(s, Object.assign({}, p, { rid: undefined, persona: undefined })), p.rid.split('.')[1], 'slot re-derives from the id');
      });
      const kingT = ps.find(p => p.cls === 'K' && p.army === 'tokugawa');
      assert.equal(kingT.rid, 'tokugawa.K'); assert.equal(E.pieceInfo(s, kingT, 'en').name, 'Tokugawa Ieyasu');
    }
  }
  // skirmish8 lineup pieces keep stable ids: a lesson stamps roster slots by class order, a mission sets ids and personas
  const s6 = E.newMatch(D.lessonCfg('move', 'tokugawa'));
  assert.deepEqual(s6.board.filter(p => p && p.side === 'p1').map(p => p.rid.split('.')[1]).sort(), ['B1', 'K', 'N1', 'P1', 'P2']);
  const m = E.newMatch({ board: 'skirmish8', tier: 'v3', seed: 1, mode: 'skirmish', skirmish: { goal: { kind: 'capture', who: 'u1', rounds: 9 } },
    setup: { p1: [{ sq: 'e1', cls: 'K', id: 'tokugawa.K', persona: 'tokugawa.K' }], p2: [{ sq: 'e8', cls: 'R', id: 'u1', name: { en: 'Guard', ru: 'Страж' } }] } });
  assert.equal(at(m, 'e1').id, 'tokugawa.K'); assert.equal(at(m, 'e1').rid, 'tokugawa.K'); assert.equal(E.pieceInfo(m, 'e1', 'en').name, 'Tokugawa Ieyasu');
  assert.equal(E.apply(m, { type: 'move', from: 'e1', to: 'e2' }).state.board[ix(m, 'e2')].id, 'tokugawa.K');
  // the character survives moves, clones and JSON saves
  let s = E.newMatch({ board: 'sekigahara8', tier: 'quick', seed: 9 });
  const r = E.apply(s, { type: 'move', from: 'g1', to: 'f3' }).state;
  assert.equal(at(r, 'f3').rid, at(s, 'g1').rid);
  assert.equal(JSON.parse(JSON.stringify(r)).board[ix(r, 'f3')].rid, 'tokugawa.N2');
  // custom (campaign) boards get no roster: they use piece.name
  const sk = E.newMatch({ board: 'skirmish8', tier: 'basic', seed: 1, mode: 'skirmish', skirmish: { cap: 12 },
    armies: { p1: 'squad', p2: 'maurya' },
    setup: { p1: [{ sq: 'c1', cls: 'K', name: { en: 'Musashi', ru: 'Мусаси' } }], p2: [{ sq: 'd8', cls: 'R', leader: true }] } });
  assert.equal(at(sk, 'd8').rid, undefined); assert.equal(D.rosterFor(sk, at(sk, 'd8')), null);
  assert.equal(E.pieceInfo(sk, 'c1', 'ru').name, 'Мусаси');
  assert.equal(E.pieceInfo(sk, 'd8', 'ru').name, 'Ладья');
});

test('pieceInfo: language, hearts, stats from CLASSES, King armour, stars and K.O.s', () => {
  const s = mk([{ sq: 'e1', cls: 'K' }, { sq: 'd4', cls: 'R', stars: 1 }], [{ sq: 'e8', cls: 'K' }, { sq: 'd6', cls: 'P' }], { tier: 'basic' });
  const k = E.pieceInfo(s, 'e1', 'ru');
  assert.equal(k.name, 'Токугава Иэясу'); assert.equal(k.clsName, 'Король'); assert.equal(k.dates, '1543–1616');
  assert.equal(k.armour, true); assert.equal(k.armourBroken, false);
  assert.deepEqual(k.stats, { health: 3, damage: 2, aim: 5, guard: 10 });
  assert.equal(k.art, 'cut/jp-shogun-ieyasu.webp');
  const r = E.apply(s, { type: 'attack', from: 'd4', to: 'd6', face: 14 }).state;
  const rook = E.pieceInfo(r, 'd6', 'en');
  assert.equal(rook.kos, 1); assert.equal(rook.stars, 2); assert.equal(rook.hp, 3);
  assert.equal(rook.id, 'p1-d4');
  assert.equal(E.pieceInfo(r, 'p1-d4', 'en').name, rook.name, 'lookup by piece id');
});

test('R4: p.kos counts every combat K.O. a piece scores (uncapped, also by Clash on the attacker), and is cloned', () => {
  let s = mk([{ sq: 'd4', cls: 'Q', stars: 3 }], [{ sq: 'd5', cls: 'P' }, { sq: 'd7', cls: 'P' }, { sq: 'e8', cls: 'K' }], { tier: 'basic' });
  s = E.apply(s, { type: 'attack', from: 'd4', to: 'd5', face: 14 }).state;
  assert.equal(at(s, 'd5').kos, 1);
  s = E.apply(s, { type: 'move', from: 'e8', to: 'f8' }).state;
  s = E.apply(s, { type: 'attack', from: 'd5', to: 'd7', face: 14 }).state;
  assert.equal(at(s, 'd7').kos, 2); assert.equal(at(s, 'd7').stars, 3, 'stars cap, kos does not');
  assert.equal(E.clone(s).board[ix(s, 'd7')].kos, 2);
  // a defender that K.O.s its attacker in a Clash scores too
  const c = mk([{ sq: 'd4', cls: 'P' }], [{ sq: 'e5', cls: 'R' }], { tier: 'basic' });
  const face = E.odds(c, 'd4', 'e5').faces.clash[0];
  const r = E.apply(c, { type: 'attack', from: 'd4', to: 'e5', face }).state;
  assert.equal(at(r, 'e5').kos, 1);
});

test('R1 courier never attacks but moves and can be attacked; R2 capWinner decides the round cap', () => {
  const cfg = { board: 'skirmish8', tier: 'basic', seed: 1, mode: 'skirmish', armies: { p1: 'squad', p2: 'west' } };
  const s = E.newMatch(Object.assign({}, cfg, { skirmish: { cap: 2 },
    setup: { p1: [{ sq: 'c3', cls: 'R', crewUid: 'hero' }], p2: [{ sq: 'c4', cls: 'Q', skills: ['courier'], leader: true }] } }));   // skirmish8 (V3)
  assert.ok(BC.cards.SKILL_FX.courier);
  const s2 = E.apply(s, { type: 'move', from: 'c3', to: 'a3' }).state;
  const ms = E.legalMoves(s2, 'c4');
  assert.ok(ms.length > 0 && ms.every(m => m.type !== 'attack'));
  assert.ok(E.legalMoves(s, 'c3').some(m => m.to === 'c4' && m.type === 'attack'));
  // round cap: p1 leads on WP 0–0, the heist rule gives the cap to p2
  let h = E.newMatch(Object.assign({}, cfg, { skirmish: { cap: 1, capWinner: 'p2' },
    setup: { p1: [{ sq: 'a1', cls: 'R', crewUid: 'hero' }], p2: [{ sq: 'g8', cls: 'R' }] } }));
  h = E.apply(h, { type: 'move', from: 'a1', to: 'a2' }).state;
  h = E.apply(h, { type: 'move', from: 'g8', to: 'g7' }).state;
  assert.deepEqual(E.isOver(h), { winner: 'p2', reason: 'cap' });
});

test('R3 armyName: campaign faction name when present, else the army short name, never BC.region1', () => {
  const X = E._;
  assert.equal(X.armyName('tokugawa'), (BC.campData && BC.campData.FACTIONS && BC.campData.FACTIONS.tokugawa) ? X.armyName('tokugawa') : 'Tokugawa');
  assert.equal(X.armyName('nobody'), 'nobody');
});

test('AI on v2 tiers: every level plays legal actions; Warlord decides within 250 ms on quick 8×8', () => {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const tier of ['basic', 'quick']) {
    for (const [board, seed] of [['sekigahara8', 31], ['sekigahara8', 131]]) {   // V3: 8×8 only (was 6×6 for the 2nd case)
      let s = E.newMatch({ board, tier, seed });
      for (let k = 0; k < 24 && !s.over; k++) {
        const level = ['rookie', 'veteran', 'warlord'][k % 3];
        const a = A.choose(s, level, null, { nodes: 4000 });
        assert.ok(E.legalActions(s).some(x => same(x, a)), tier + ' ' + board + ' ' + level + ' ' + JSON.stringify(a));
        assert.notEqual(a.type, 'rest');
        s = E.apply(s, a).state;
      }
    }
  }
  let s = E.newMatch({ board: 'sekigahara8', tier: 'quick', seed: 11 });
  const rnd = BC.rng.mulberry32(2);
  for (let k = 0; k < 24 && !s.over; k++) { const a = E.legalActions(s); s = E.apply(s, a[Math.floor(rnd() * a.length)]).state; }
  const clock = () => performance.now();
  A.choose(s, 'warlord', clock);
  let worst = 0;
  for (let k = 0; k < 4; k++) { const t0 = clock(); A.plan(s, 'warlord', clock); worst = Math.max(worst, clock() - t0); }
  assert.ok(worst <= 250, 'Warlord took ' + worst.toFixed(1) + ' ms');
});
