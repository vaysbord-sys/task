/* fixer2.test.js — QA r2 fixes outside the DOM: casual Normal in Quick Battle, campaign defeat reasons, the named gang
 * leader's title, the duplicate-art rule, and the strings the new UI lines read in both languages. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const E = BC.engine, C = BC.campaign, CD = BC.campData;

test('fixer2 1: casual Normal never attacks the King before ply 8 and still plays legal actions', () => {
  for (let g = 0; g < 6; g++) {
    let s = E.newMatch({ board: 'sekigahara8', tier: 'quick', mode: 'ai', armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' },
      human: ['p1'], seed: 900 + g, speed: 'instant' });
    let n = 0;
    while (!s.over && n < 40) {
      let a;
      if (s.turn === 'p1') {
        const acts = E.legalActions(s, { cards: false, strikes: false, fate: false, skills: false }).filter(x => x.type === 'move' || x.type === 'attack');
        a = acts[(n * 5 + g) % acts.length];
      } else {
        a = BC.ai.choose(s, 'veteran', null, { seed: s.cfg.seed, casual: true, slack: 0.55, kingSafePly: 8 });
        if (s.ply < 8 && a.type === 'attack') assert.notEqual(s.board[E._.I(s, a.to)].cls, 'K', 'no King shot at ply ' + s.ply);
      }
      s = E.apply(s, a).state; n++;
    }
  }
});

/* V3 (docs/V3.md §7): a lost mission still says why — resultOf carries the engine's reason and the fallen id */
test('fixer2 2: a lost mission says why (resultOf.reason / fallen)', () => {
  const m = E.newMatch(C.buildCfg('1-2', null, { seed: 3 }));
  m.over = { winner: 'p2', reason: 'lost', fallen: 'tokugawa.R1' };
  const r = C.resultOf('1-2', m);
  assert.equal(r.won, false); assert.equal(r.reason, 'lost'); assert.equal(r.fallen, 'tokugawa.R1');
  const m2 = E.newMatch(C.buildCfg('1-4', null, { seed: 3 }));
  m2.over = { winner: 'p2', reason: 'gate' };
  assert.equal(C.resultOf('1-4', m2).reason, 'gate');
});

/* V3: every named enemy has a title of its own (never the bare class name) */
test('fixer2 3: every named mission enemy has a title of its own, not the class name', () => {
  const clsNames = ['Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'];
  Object.keys(CD.ENEMIES).forEach(id => {
    const e = CD.ENEMIES[id];
    assert.ok(e.title && e.title.en && e.title.ru, id + ' title');
    assert.ok(clsNames.indexOf(e.title.en) < 0, id + ' title is not a class name');
  });
  const s = E.newMatch(C.buildCfg('1-3', null, { seed: 3 }));
  const lead = s.board.filter(p => p && p.side === 'p2' && p.leader)[0];
  assert.equal(E.pieceInfo(s, lead, 'en').title, "Nobunaga's Grandson");
});

test('fixer2 4: the new UI strings exist in English and Russian', () => {
  const keys = ['camp.objCourierLeft', 'camp.objCourierLast', 'camp.escaped', 'camp.whyTime', 'camp.whyRout', 'camp.whyEscaped', 'camp.whyFell',
    'camp.whyLeft', 'res.crowns', 'res.guardKing', 'res.nextNormal'];
  const D = BC.i18n.DICT;
  keys.forEach(k => { assert.ok(D.en[k], 'en ' + k); assert.ok(D.ru[k], 'ru ' + k); assert.ok(!/[A-Za-z]{3,}/.test(D.ru[k].replace(/\{\w+\}/g, '')), 'ru has no Latin: ' + k); });
  assert.equal(D.en['res.crowns'], 'Crown target reached');
});
