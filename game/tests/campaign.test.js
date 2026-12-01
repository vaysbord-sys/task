/* Campaign v2 "The Ivory Road" (REDESIGN.md §10.9, scratchpad campaign.md §15). Pure logic: js/campaign.js + js/data-campaign.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const C = BC.campaign, CD = BC.campData, E = BC.engine;
const CUT = path.join(__dirname, '..', 'assets', 'cut');
const artExists = a => fs.existsSync(path.join(CUT, a + '.webp'));
const FIGHTS = CD.CHAPTERS.flatMap(ch => ch.nodes.filter(n => C.isFight(n)).map(n => ({ ch, n })));
const chapterOf = id => C.nodeAt(id).chapter;

/** a match that ended: p1 wins (or loses) with the given p1 ids removed from the board */
function endMatch(state, id, { won = true, lose = [], kill = [] } = {}) {
  const cfg = C.buildMatchCfg(state, id);
  const m = E.newMatch(cfg);
  m.board = m.board.map(p => (p && (lose.indexOf(p.id) >= 0 || kill.indexOf(p.id) >= 0)) ? null : p);
  m.over = { winner: won ? 'p1' : 'p2', reason: won ? 'leader' : 'rout' };
  return m;
}
function win(state, id, opts) {
  const r = C.fightResult(state, id, endMatch(state, id, opts));
  return C.applyFightResult(state, id, r);
}
/** clear every node of the campaign up to (not including) stopId, the simplest way */
function clearTo(state, stopId) {
  let s = state;
  for (const ch of CD.CHAPTERS) {
    if (!s.entered[ch.n] && C.chapterUnlocked(s, ch.n)) s = C.enterChapter(s, ch.n);
    for (const n of ch.nodes) {
      if (n.id === stopId) return s;
      if (s.cleared[n.id]) continue;
      if (n.type === 'choice') s = C.choose(s, n.id, n.a.cost && s.gold < n.a.cost ? 'b' : 'a').state;
      else if (n.type === 'recruit') s = C.recruit(s, n.id, n.pick[0]);
      else if (n.type === 'camp') s = C.camp(s, n.id);
      else s = win(s, n.id);
    }
  }
  return s;
}

test('1 validateData() is clean: en/ru everywhere, ≤ 90 chars, ordered ids, known characters, squares, one leader, art files, skills', () => {
  assert.deepStrictEqual(C.validateData(artExists), []);
  assert.equal(Object.keys(CD.CHARS).length, 17);
  assert.deepStrictEqual(CD.CHAPTERS.map(c => c.nodes.length), [9, 9, 8]);
  assert.equal(CD.ECON.upgrade[3], 120);
});

test('2 every fight node builds a legal 6×6 basic match with a max squad and Wanted 5', () => {
  let s = C.newCampaign(11);
  Object.keys(CD.CHARS).forEach(id => { if (!s.roster[id]) s.roster[id] = { lvl: 5, fights: 0, wins: 0, kos: 0 }; });
  s.unlocked = 3; s.heat = 5;
  for (const { ch, n } of FIGHTS) {
    s = C.setSquad(s, Object.keys(s.roster).filter(x => x !== 'musashi').slice(0, ch.squadCap));
    const cfg = C.buildMatchCfg(s, n.id);
    let m;
    assert.doesNotThrow(() => { m = E.newMatch(cfg); }, n.id);
    assert.equal(m.size, 6, n.id);
    assert.ok(E.legalActions(m).length > 0, n.id);
    assert.equal(cfg.setup.p1.length, ch.squadCap + 1 + (n.ally ? 1 : 0), n.id + ' squad size');
  }
});

test('3 a new campaign: only 1-1 is current; clearing in order unlocks the next; Ch2 opens on the 1-9 win', () => {
  let s = C.newCampaign(3);
  const ch1 = CD.CHAPTERS[0].nodes;
  assert.equal(C.nodeStatus(s, '1-1'), 'current');
  ch1.slice(1).forEach(n => assert.equal(C.nodeStatus(s, n.id), 'locked', n.id));
  assert.equal(C.chapterUnlocked(s, 2), false);
  assert.equal(C.nodeStatus(s, '2-1'), 'locked');
  s = C.enterChapter(s, 1);
  s = clearTo(s, '1-9');
  assert.equal(C.nodeStatus(s, '1-9'), 'current');
  assert.equal(C.chapterUnlocked(s, 2), false);
  assert.throws(() => C.enterChapter(s, 2));
  s = win(s, '1-9');
  assert.equal(C.chapterUnlocked(s, 2), true);
  assert.equal(C.currentNode(s, 1), null);
  s = C.enterChapter(s, 2);
  assert.equal(C.nodeStatus(s, '2-1'), 'current');
  assert.equal(C.progress(s, 1).done, 9);
});

test('4 Wanted: heist win +2, fight win −1; hunters 0/0/1/1/2/2 by Wanted; 3-7 ignores Wanted', () => {
  let s = clearTo(C.enterChapter(C.newCampaign(4), 1), '1-5');
  s.heat = 0;
  s = win(s, '1-5');
  assert.equal(s.heat, 2);
  s = win(s, '1-5');                         // replay: Wanted +2 again
  assert.equal(s.heat, 4);
  s = clearTo(s, '1-8');
  const h0 = s.heat;
  s = win(s, '1-8');
  assert.equal(s.heat, Math.max(0, h0 - 1));
  [0, 0, 1, 1, 2, 2].forEach((want, heat) => {
    const t = Object.assign({}, s, { heat });
    assert.equal(C.hunterCount(t, '1-8'), want, 'heat ' + heat);
    assert.equal(C.hunterCount(t, '3-7'), 0, '3-7 at heat ' + heat);
    const hunters = C.buildMatchCfg(t, '1-8').setup.p2.filter(e => /^p2-hunter/.test(e.id));
    assert.equal(hunters.length, want);
  });
  const storm = C.buildMatchCfg(Object.assign({}, s, { heat: 5, unlocked: 3 }), '3-7').setup.p2.filter(e => e.hunter);
  assert.equal(storm.length, 2);
  // a camp lowers Wanted by its node value (−2)
  let c = clearTo(C.enterChapter(C.newCampaign(5), 1), '1-6');
  c.heat = 3; c = C.camp(c, '1-6');
  assert.equal(c.heat, 1);
});

test('5 choose B: deterministic per seed; need = clamp(dc − best talent level, 2, 20); a second choose throws', () => {
  const s = clearTo(C.enterChapter(C.newCampaign(77), 1), '1-4');
  const o = C.choiceOdds(s, '1-4');
  const best = Math.max(0, ...Object.keys(s.roster).filter(id => CD.CHARS[id].talent === 'shadow').map(id => s.roster[id].lvl));
  assert.equal(o.need, Math.max(2, Math.min(20, 12 - best)));
  assert.equal(o.p, (21 - o.need) / 20);
  const a = C.choose(s, '1-4', 'b'), b = C.choose(s, '1-4', 'b');
  assert.deepStrictEqual(a.roll, b.roll);
  assert.deepStrictEqual(a.state.choices['1-4'], { opt: 'b', face: a.roll.face, need: a.roll.need, ok: a.roll.ok });
  assert.throws(() => C.choose(a.state, '1-4', 'a'));
  assert.throws(() => C.choose(a.state, '1-4', 'b'));
  // face 20 always succeeds, face 1 always fails: find seeds that roll them
  let seen20 = false, seen1 = false;
  for (let seed = 0; seed < 4000 && !(seen20 && seen1); seed++) {
    const t = Object.assign({}, s, { seed });
    const r = C.choose(t, '1-4', 'b').roll;
    if (r.face === 20) { seen20 = true; assert.equal(r.ok, true); }
    if (r.face === 1) { seen1 = true; assert.equal(r.ok, false); }
    assert.equal(r.ok, r.face === 20 || (r.face !== 1 && r.face >= r.need));
  }
  assert.ok(seen20 && seen1);
  // the gold-gated A option refuses without the gold
  let f = clearTo(C.enterChapter(C.newCampaign(78), 1), '1-9'); f = win(f, '1-9'); f = C.enterChapter(f, 2); f = win(f, '2-1');
  f.gold = 10;
  assert.throws(() => C.choose(f, '2-2', 'a'));
});

test('6 recruit: the pick joins, the other waits, and joins on the chapter boss win', () => {
  let s = clearTo(C.enterChapter(C.newCampaign(6), 1), '1-2');
  s = C.recruit(s, '1-2', 'sakichi');
  assert.ok(s.roster.sakichi);
  assert.equal(s.roster.okuni, undefined);
  assert.deepStrictEqual(s.waiting[1], ['okuni']);
  assert.throws(() => C.recruit(s, '1-2', 'okuni'));
  s = clearTo(s, '1-9');
  const r = C.fightResult(s, '1-9', endMatch(s, '1-9'));
  assert.ok(r.joined.indexOf('okuni') >= 0 && r.joined.indexOf('sakon') >= 0);
  s = C.applyFightResult(s, '1-9', r);
  assert.ok(s.roster.okuni && s.roster.sakon);
  assert.equal(s.waiting[1], undefined);
});

test('7 upgrade costs 60/120/240/480; refuses past the chapter level cap and without gold', () => {
  let s = C.newCampaign(7);
  s.gold = 10000;
  s = C.upgrade(s, 'hachibei');
  assert.equal(s.roster.hachibei.lvl, 2); assert.equal(s.gold, 10000 - 60);
  s = C.upgrade(s, 'hachibei');
  assert.equal(s.roster.hachibei.lvl, 3); assert.equal(s.gold, 10000 - 180);
  assert.equal(C.upgradeCost(s, 'hachibei').reason, 'cap');
  assert.throws(() => C.upgrade(s, 'hachibei'));
  s.unlocked = 3;
  s = C.upgrade(s, 'hachibei'); s = C.upgrade(s, 'hachibei');
  assert.equal(s.gold, 10000 - 900);
  assert.equal(C.upgradeCost(s, 'hachibei').reason, 'max');
  const p = C.newCampaign(7);
  assert.deepStrictEqual(C.upgradeCost(p, 'kotaro'), { cost: 60, ok: false, reason: 'gold' });
});

test('8 setSquad: Musashi is always in, the cap holds, unjoined ids are refused', () => {
  let s = C.newCampaign(8);
  s = C.setSquad(s, ['musashi', 'kotaro']);
  assert.deepStrictEqual(s.squad, ['kotaro']);
  assert.equal(C.squadFormation(s, '1-1')[0].id, 'musashi');
  assert.equal(C.squadFormation(s, '1-1').find(u => u.id === 'musashi').sq, 'd1');
  assert.throws(() => C.setSquad(s, ['okuni']));
  Object.keys(CD.CHARS).forEach(id => { if (!s.roster[id]) s.roster[id] = { lvl: 1, fights: 0, wins: 0, kos: 0 }; });
  const six = Object.keys(s.roster).filter(x => x !== 'musashi').slice(0, 6);
  assert.throws(() => C.setSquad(s, six));
  s.unlocked = 2;
  assert.equal(C.setSquad(s, six).squad.length, 6);
  // a Ch1 replay still fields 5 troops
  assert.equal(C.squadFormation(C.setSquad(s, six), '1-3').length, 6);
});

test('9 medals: 3 for no troop lost, 2 for one, 1 otherwise; new medals pay once', () => {
  let s = clearTo(C.enterChapter(C.newCampaign(9), 1), '1-3');
  const r1 = C.fightResult(s, '1-3', endMatch(s, '1-3', { lose: ['p1-hachibei', 'p1-kotaro'] }));
  assert.equal(r1.medals, 1); assert.equal(r1.gold.medals, 10); assert.equal(r1.gold.node, 40);
  s = C.applyFightResult(s, '1-3', r1);
  const r2 = C.fightResult(s, '1-3', endMatch(s, '1-3', { lose: ['p1-hachibei'] }));
  assert.equal(r2.medals, 2); assert.equal(r2.newMedals, 1); assert.equal(r2.gold.node, 20); assert.equal(r2.gold.medals, 10);
  s = C.applyFightResult(s, '1-3', r2);
  const r3 = C.fightResult(s, '1-3', endMatch(s, '1-3', { lose: ['p1-musashi'] }));   // Musashi's wounds do not count
  assert.equal(r3.medals, 3); assert.equal(r3.newMedals, 1);
  s = C.applyFightResult(s, '1-3', r3);
  const r4 = C.fightResult(s, '1-3', endMatch(s, '1-3'));
  assert.equal(r4.medals, 3); assert.equal(r4.newMedals, 0); assert.equal(r4.gold.medals, 0);
  assert.equal(s.cleared['1-3'].medals, 3);
  // a loss: no medals, no node gold, bounty still pays
  let h = clearTo(C.enterChapter(C.newCampaign(10), 1), '1-8'); h.heat = 2;
  const hid = C.buildMatchCfg(h, '1-8').setup.p2.find(e => /^p2-hunter/.test(e.id)).id;
  const lost = C.fightResult(h, '1-8', endMatch(h, '1-8', { won: false, kill: [hid] }));
  assert.equal(lost.medals, 0); assert.equal(lost.gold.node, 0); assert.equal(lost.gold.bounty, 25);
  const after = C.applyFightResult(h, '1-8', lost);
  assert.equal(after.gold, h.gold + 25); assert.equal(after.heat, 2); assert.equal(C.nodeStatus(after, '1-8'), 'current');
});

test('10 pending next:* is spent by the next fight (even a loss); boss:* only by that chapter\'s boss', () => {
  let s = clearTo(C.enterChapter(C.newCampaign(12), 1), '1-5');
  s.pending = [{ scope: 'next', mod: 'enemyLvl-1' }, { scope: 'boss', mod: 'leaderHurt', ch: 1 }];
  const cfg = C.buildMatchCfg(s, '1-5');
  assert.ok(cfg.setup.p2.every(e => e.lvl === 1));
  const r = C.fightResult(s, '1-5', endMatch(s, '1-5', { won: false }));
  s = C.applyFightResult(s, '1-5', r);
  assert.deepStrictEqual(s.pending, [{ scope: 'boss', mod: 'leaderHurt', ch: 1 }]);
  s = win(s, '1-5');
  assert.equal(s.pending.length, 1);
  s = clearTo(s, '1-9');
  const boss = C.buildMatchCfg(s, '1-9').setup.p2.find(e => e.leader);
  assert.equal(boss.hp, BC.data.CLASSES.R.hp - 1 + (boss.stars >= 3 ? 1 : 0));
  s = win(s, '1-9');
  assert.deepStrictEqual(s.pending, []);
  // squadStar and heroHurt shape your side
  let t = clearTo(C.enterChapter(C.newCampaign(13), 1), '1-3');
  t.pending = [{ scope: 'next', mod: 'squadStar' }, { scope: 'next', mod: 'heroHurt' }];
  const c2 = C.buildMatchCfg(t, '1-3');
  assert.ok(c2.setup.p1.every(e => e.stars === 1));
  const mus = c2.setup.p1.find(e => e.id === 'p1-musashi');
  assert.equal(mus.hp, BC.data.CLASSES.K.hp - 1);
});

test('11 the mirror build (3-5) mirrors ranks 1→6 and 2→5 with levels −1 (min 1)', () => {
  let s = C.newCampaign(14);
  s.unlocked = 3;
  ['okuni', 'genba', 'ii'].forEach(id => { s.roster[id] = { lvl: 3, fights: 0, wins: 0, kos: 0 }; });
  s.roster.hachibei.lvl = 1;
  s = C.setSquad(s, ['okuni', 'genba', 'ii', 'hachibei', 'kotaro']);
  const mine = C.squadFormation(s, '3-5');
  const foes = C.buildMatchCfg(s, '3-5').setup.p2.filter(e => !/^p2-hunter/.test(e.id));
  assert.equal(foes.length, mine.length);
  mine.forEach(u => {
    const want = u.sq[0] + (u.sq[1] === '1' ? '6' : '5');
    const f = foes.find(e => e.sq === want);
    assert.ok(f, u.id + ' → ' + want);
    assert.equal(f.cls, u.cls);
    assert.equal(f.lvl, Math.max(1, u.lvl - 1));
    assert.equal(f.rim, 'shade');
  });
  assert.equal(foes.find(e => e.sq === 'd6').leader, true);
});

test('12 serialize → load round-trips; old or unknown saves load as null; active is cleared on load (J7)', () => {
  let s = clearTo(C.enterChapter(C.newCampaign(15), 1), '1-5');
  s = C.startFight(s, '1-5');
  assert.deepStrictEqual(s.active, { node: '1-5', replay: false });
  const raw = JSON.stringify(C.serialize(s, 1733000000000));
  const back = C.load(raw);
  assert.equal(back.active, null);
  assert.deepStrictEqual(Object.assign({}, back, { active: s.active }), s);
  assert.deepStrictEqual(C.load(C.serialize(s)), Object.assign({}, s, { active: null }));
  assert.equal(C.load({ v: 1, kind: 'campaign', state: s }), null);
  assert.equal(C.load({ v: 1, heroId: 'musashi', phase: 'world', region: 'sekigahara1600' }), null);
  assert.equal(C.load('not json'), null);
  assert.equal(C.load(null), null);
});

test('13 every enemy and character art exists in assets/cut and is never a byte-duplicate render', () => {
  // jp-musashi-hideyoshi = jp-ashigaru and jp-kabuto-warlord = jp-shogun-ieyasu (the Tokugawa King): never in the campaign
  const DUP = ['jp-musashi-hideyoshi', 'jp-kabuto-warlord'];
  Object.entries(CD.CHARS).forEach(([id, c]) => { assert.ok(artExists(c.art), id); assert.ok(!DUP.includes(c.art), id + ' ' + c.art); });
  CD.CHAPTERS.forEach(ch => {
    assert.ok(artExists(ch.hunterArt)); assert.ok(!DUP.includes(ch.hunterArt), ch.id + ' hunterArt');
    assert.notEqual(ch.hunterArt, 'jp-shogun-ieyasu', ch.id + ' hunterArt wears the Tokugawa King');
    ch.nodes.forEach(n => {
      (Array.isArray(n.enemy) ? n.enemy : []).concat(n.ally ? [n.ally] : []).forEach(e => {
        assert.ok(artExists(e.art), n.id + ' ' + e.art); assert.ok(!DUP.includes(e.art), n.id + ' ' + e.art);
        assert.notEqual(e.art, 'jp-shogun-ieyasu', n.id + ' an enemy wears the Tokugawa King');
      });
    });
  });
  assert.equal(CD.CHARS.kumohachi.art, 'jp-cavalry-shingen'); assert.equal(CD.CHARS.kumohachi.cls, 'N');
  assert.equal(CD.CHARS.genba.art, 'jp-fortress-general');
  assert.equal(C.nodeAt('1-3').node.enemy.find(e => e.leader).art, 'jp-fortress-general');
});

test('14 in Ch3, in-brute is used only by the 3-8 leader (in-bhairav), never elsewhere', () => {
  const ch3 = CD.CHAPTERS[2];
  ch3.nodes.forEach(n => (Array.isArray(n.enemy) ? n.enemy : []).forEach(e => assert.notEqual(e.art, 'in-brute', n.id + ' ' + e.sq)));
  assert.notEqual(ch3.hunterArt, 'in-brute');
  assert.equal(C.nodeAt('3-8').node.enemy.find(e => e.leader).art, 'in-bhairav');
  assert.deepStrictEqual(C.nodeAt('2-7').node.b.ok, ['boss:leaderHurt']);
});

test('15 every fight is tier basic on skirmish6; Ch3 enemies are shades except the boss and Chandragupta', () => {
  let s = C.newCampaign(16);
  s.unlocked = 3; s.heat = 4;
  for (const { ch, n } of FIGHTS) {
    const cfg = C.buildMatchCfg(s, n.id);
    assert.equal(cfg.tier, 'basic', n.id); assert.equal(cfg.board, 'skirmish6'); assert.equal(cfg.mode, 'skirmish');
    assert.equal(cfg.skirmish.capWinner, n.type === 'heist' ? 'p2' : undefined, n.id);
    if (ch.n === 3) {
      cfg.setup.p2.forEach(e => {
        const exempt = n.id === '3-8' && (e.leader || e.name.en === 'Chandragupta');
        assert.equal(e.rim, exempt ? undefined : 'shade', n.id + ' ' + e.sq + ' ' + e.name.en);
      });
    } else cfg.setup.p2.forEach(e => assert.equal(e.rim, undefined, n.id));
  }
});

test('heists: the courier never attacks and the round cap is a loss; escort adds a leader ally', () => {
  let s = clearTo(C.enterChapter(C.newCampaign(17), 1), '1-5');
  const cfg = C.buildMatchCfg(s, '1-5');
  const courier = cfg.setup.p2.find(e => e.leader);
  assert.ok(courier.skills.indexOf('courier') >= 0 && courier.courier);
  assert.equal(cfg.skirmish.cap, 10);
  const m = E.newMatch(cfg);
  assert.equal(E.legalMoves(Object.assign({}, m, { turn: 'p2' }), courier.sq).filter(x => x.type === 'attack').length, 0);
  let t = C.newCampaign(18); t.unlocked = 2; t.roster.asandhimitra = undefined;
  const esc = C.buildMatchCfg(t, '2-8').setup.p1.find(e => e.id === 'p1-ally');
  assert.ok(esc && esc.leader && esc.sq === 'c2');
  assert.ok(C.squadFormation(t, '2-8').every(u => u.sq !== 'c2'));
});

test('a fight result: career K.O.s, joins, bounty, rank-ups; the chapter outro flags', () => {
  let s = clearTo(C.enterChapter(C.newCampaign(19), 1), '1-3');
  s.roster.hachibei.kos = 2;
  const f0 = s.roster.hachibei.fights, w0 = s.roster.hachibei.wins;
  const m = endMatch(s, '1-3');
  const r = C.fightResult(s, '1-3', m, { 'p1-hachibei': 2, 'p1-musashi': 1 });
  assert.deepStrictEqual(r.joined, ['genba']);
  assert.equal(r.kos.hachibei, 2); assert.equal(r.kos.musashi, 1);
  assert.deepStrictEqual(r.rankUps, [{ id: 'hachibei', rank: 'veteran' }]);
  s = C.applyFightResult(s, '1-3', r);
  assert.equal(s.roster.genba.lvl, 2);
  assert.equal(s.roster.hachibei.kos, 4); assert.equal(s.roster.hachibei.fights, f0 + 1); assert.equal(s.roster.hachibei.wins, w0 + 1);
  assert.equal(s.attempts['1-3'], 1);
  // the final boss completes the campaign and Chandragupta joins at L5
  let f = C.newCampaign(20);
  f = clearTo(f, '3-8');
  const rf = C.fightResult(f, '3-8', endMatch(f, '3-8'));
  assert.ok(rf.chapterCleared && rf.campaignComplete);
  f = C.applyFightResult(f, '3-8', rf);
  assert.equal(f.complete, true); assert.equal(f.roster.chandragupta.lvl, 5);
  assert.equal(f.unlocked, 3);
});

test('entering a chapter resets Wanted once and fills free squad slots from the bench', () => {
  let s = C.newCampaign(21);
  s = clearTo(s, '1-9'); s = win(s, '1-9');
  s.heat = 3;
  ['harin', 'padma'].forEach(id => { s.roster[id] = { lvl: 4, fights: 0, wins: 0, kos: 0 }; });
  s.squad = s.squad.slice(0, 5);
  const before = s.squad.length;
  s = C.enterChapter(s, 2);
  assert.equal(s.heat, 0);
  assert.equal(s.squad.length, Math.min(6, before + 2));
  s.heat = 2;
  s = C.enterChapter(C.enterChapter(s, 1), 2);
  assert.equal(s.heat, 2, 'only the first entry resets');
});
