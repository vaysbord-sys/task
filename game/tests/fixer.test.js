/* fixer.test.js — QA r1 fixes that live outside the UI's DOM: the guided match's gentle AI, the pause gate, the campaign
 * display flags the engine now keeps through every clone, and the art identity rules for Chapter 1 leaders and couriers. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const UA = require('../js/ui-app.js');
const E = BC.engine, M = UA.match, C = BC.campaign, CD = BC.campData;

function rookie(s) { const r = BC.ai.choose(s, { level: 'rookie', side: s.turn, budget: 20, seed: 1, now: () => Date.now(), clock: () => Date.now() }); return r && r.action ? r.action : r; }

test('fixer 1: the guided match AI only walks for its first turns and never attacks the King', () => {
  for (let g = 0; g < 12; g++) {
    let s = E.newMatch({ board: 'dhauli6', tier: 'basic', mode: 'tutorial', armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'rookie' }, human: ['p1'], seed: 1600 + g });
    let n = 0;
    while (!s.over && n < 120) {
      let a;
      if (s.turn === 'p1') {
        const acts = E.legalActions(s, { cards: false, strikes: false, fate: false, skills: false }).filter(x => x.type === 'move' || x.type === 'attack');
        a = acts[(n * 7 + g) % acts.length]; if (a.promo) a = Object.assign({}, a, { promo: 'Q' });
      } else {
        a = M.tutorialAI(s, rookie);
        assert.ok(a, 'an action');
        if (Math.floor(s.ply / 2) < 6) {
          const quiet = E.legalActions(s, { cards: false, strikes: false, fate: false, skills: false }).some(x => x.type === 'move');
          if (quiet) assert.equal(a.type, 'move', 'quiet move on AI turn ' + Math.floor(s.ply / 2));
        }
        if (a.type === 'attack') assert.notEqual(a.to, E.kingSq(s, 'p1'), 'never attacks the King');
      }
      s = E.apply(s, a).state; n++;
    }
  }
});

test('fixer 2: the guided AI is deterministic per seed and ply', () => {
  const s = E.newMatch({ board: 'dhauli6', tier: 'basic', mode: 'tutorial', armies: { p1: 'maurya', p2: 'tokugawa' }, ai: { p1: null, p2: 'rookie' }, human: ['p1'], seed: 1600 });
  const s1 = E.apply(s, E.legalActions(s, { cards: false }).filter(a => a.type === 'move')[0]).state;
  assert.deepEqual(M.tutorialAI(s1, rookie), M.tutorialAI(s1, rookie));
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

test('fixer 4: campaign display flags (hunter, courier, mirror) survive every action', () => {
  const s = C.newCampaign(7);
  const cfg = C.buildMatchCfg(s, '1-5', {});
  let m = E.newMatch(cfg);
  const courier = m.board.find(p => p && p.courier);
  assert.ok(courier, 'the courier is flagged at the start');
  for (let i = 0; i < 4 && !m.over; i++) {
    const a = E.legalActions(m, { cards: false, strikes: false, fate: false, skills: false }).filter(x => x.type === 'move')[0];
    if (!a) break;
    m = E.apply(m, a).state;
  }
  const still = m.board.find(p => p && p.id === courier.id);
  if (still) assert.equal(still.courier, true, 'courier flag kept after cloning');
});

test('fixer 5: Chapter 1 leaders and couriers have their own art, and a courier that moves as a Knight is drawn mounted', () => {
  const mounted = ['jp-rider', 'jp-cavalry-shingen', 'in-elephant-rider', 'in-elephant'];
  CD.CHAPTERS.forEach(ch => ch.nodes.forEach(n => (Array.isArray(n.enemy) ? n.enemy : []).forEach(e => {
    if (e.courier && e.cls === 'N') assert.ok(mounted.indexOf(e.art) >= 0, n.id + ' knight courier is mounted: ' + e.art);
  })));
  const crewArt = ['hachibei', 'denkichi', 'kotaro'].map(id => CD.CHARS[id].art);
  ['1-1', '1-5'].forEach(id => {
    const lead = C.nodeAt(id).node.enemy.find(e => e.leader);
    assert.ok(crewArt.indexOf(lead.art) < 0, id + ' leader never wears a crew render');
  });
});
