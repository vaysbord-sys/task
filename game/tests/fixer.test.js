/* fixer.test.js — QA r1 fixes that live outside the UI's DOM: the guided match's gentle AI, the pause gate, the campaign
 * display flags the engine now keeps through every clone, and the art identity rules for Chapter 1 leaders and couriers. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const UA = require('../js/ui-app.js');
const E = BC.engine, M = UA.match, C = BC.campaign, CD = BC.campData;

function rookie(s) { const r = BC.ai.choose(s, { level: 'rookie', side: s.turn, budget: 20, seed: 1, now: () => Date.now(), clock: () => Date.now() }); return r && r.action ? r.action : r; }

// V3 §4.3 / U §11.2: the gentle-AI checks run on lesson 4's cfg (rookie, King-only moves; the 6×6 guided match is gone)
const L4 = (army, seed) => E.newMatch(BC.data.lessonCfg('win', army, null, seed));
const gentle = s => BC.ai.choose(s, 'rookie', null, { onlyCls: ['K'] });

/* V3 (docs/V3.md §4.3, U §11.2): the guided 6×6 match is gone; the gentle opponent now lives in the lessons. The
   lesson AI never attacks (nobody loses a lesson by accident), walks only its King in lesson 4 ("King-only moves"),
   and is deterministic per seed and ply, so a lesson replays the same. */
test('fixer 1: the lesson AI (lesson 4 cfg, rookie) never attacks and only moves its King while it can', () => {
  for (let g = 0; g < 12; g++) {
    const cfg = M.lessonCfg('win', g % 2 ? 'maurya' : 'tokugawa');
    assert.equal(BC.data.BOARDS[cfg.board].size, 8, 'lessons are 8×8');
    cfg.seed = 1604 + g;
    M.lesson = { id: 'win', flag: null };
    let s = E.newMatch(cfg);
    let n = 0;
    while (!s.over && n < 80) {
      let a;
      if (s.turn === 'p1') {
        const acts = E.legalActions(s, { cards: false, strikes: false, fate: false, skills: false }).filter(x => (x.type === 'move' || x.type === 'attack') && !x.special);
        if (!acts.length) break;
        a = acts[(n * 7 + g) % acts.length]; if (a.promo) a = Object.assign({}, a, { promo: 'Q' });
      } else {
        a = M.lessonAI(s);
        assert.ok(a, 'an action');
        assert.notEqual(a.type, 'attack', 'the lesson AI never attacks');
        const kSq = E.kingSq(s, 'p2');
        const kingCanWalk = E.legalActions(s, { cards: false }).some(x => x.type === 'move' && x.from === kSq);
        if (kingCanWalk) assert.equal(a.from, kSq, 'King-only moves in lesson 4');
        if (a.type === 'pass') break;
      }
      s = E.apply(s, a).state; n++;
    }
  }
  M.lesson = null;
});

test('fixer 2: the lesson AI is deterministic per seed and ply, in every lesson', () => {
  ['move', 'fight', 'special', 'win'].forEach(id => {
    const cfg = M.lessonCfg(id, 'tokugawa');
    M.lesson = { id, flag: id === 'move' ? 'c5' : null };
    const s = E.newMatch(cfg);
    const s1 = E.apply(s, E.legalActions(s, { cards: false }).filter(a => a.type === 'move')[0]).state;
    const a1 = M.lessonAI(s1), a2 = M.lessonAI(s1);
    assert.deepEqual(a1, a2, id);
    assert.ok(a1.type !== 'attack', id + ': never attacks');
    if (id === 'move' && a1.to) assert.notEqual(a1.to, 'c5', 'never steps onto the lesson flag');
  });
  M.lesson = null;
});

test('fixer 3: pause gates the AI: whenRunning waits until unpause', async () => {
  let done = false;
  M.pause();
  const p = M.whenRunning().then(() => { done = true; });
  await new Promise(r => setTimeout(r, 30));
  assert.equal(done, false, 'still waiting while paused');
  M.unpause();
  await p;
  assert.equal(done, true);
  assert.equal(M.paused, false);
  let ran = false; await M.whenRunning().then(() => { ran = true; });
  assert.ok(ran, 'resolves at once while running');
});

/* V3 (docs/V3.md §7): the Ivory Road's hunter/courier flags are gone; mission pieces carry persona, runner, leader and
   art instead, and those must survive every clone the engine makes (fixer 4 keeps its intent). */
test('fixer 4: mission display fields (persona, runner, leader, art) survive every action', () => {
  let m = E.newMatch(C.buildCfg('1-7', null, { seed: 7 }));
  const runner = m.board.find(p => p && p.runner);
  assert.ok(runner, 'Shimazu is flagged as the runner at the start');
  assert.equal(runner.id, 'west.yoshihiro'); assert.ok(runner.leader); assert.equal(runner.persona.name.en, 'Shimazu Yoshihiro');
  for (let i = 0; i < 4 && !m.over; i++) {
    const a = E.legalActions(m, { cards: false, strikes: false, fate: false, skills: false }).filter(x => x.type === 'move')[0];
    if (!a) break;
    m = E.apply(m, a).state;
  }
  const still = m.board.find(p => p && p.id === runner.id);
  if (still) { assert.equal(still.runner, true, 'runner kept after cloning'); assert.equal(still.persona.name.ru, 'Симадзу Ёсихиро'); assert.equal(still.art, runner.art); }
});

/* V3: every rider in a mission is drawn mounted, and no enemy wears the player's King render (fixer 5's intent) */
test('fixer 5: mission riders are drawn mounted, and no enemy wears either army\'s King render', () => {
  const mounted = ['jp-rider', 'jp-cavalry-shingen', 'in-elephant-rider', 'in-elephant', 'jp-dark-samurai'];
  CD.MISSIONS.forEach(mi => mi.p1.concat(mi.p2).forEach(e => {
    const unit = e[0].charAt(0) === '@', p = C.persona(e[0], unit ? e[1] : null);
    if (p.cls === 'N') assert.ok(mounted.indexOf(p.art) >= 0, mi.id + ' rider ' + e[0] + ' is mounted: ' + p.art);
  }));
  CD.MISSIONS.forEach(mi => mi.p2.forEach(e => {
    const unit = e[0].charAt(0) === '@', p = C.persona(e[0], unit ? e[1] : null);
    assert.ok(['jp-shogun-ieyasu', 'in-king'].indexOf(p.art) < 0, mi.id + ' enemy ' + e[0] + ' never wears a King render of the player');
  }));
});
