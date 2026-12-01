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

test('fixer2 2: a lost fight says why (fightResult.reason / fallen)', () => {
  let s = C.enterChapter(C.newCampaign(3), 1);
  const m = E.newMatch(C.buildMatchCfg(s, '1-1'));
  m.over = { winner: 'p2', reason: 'rout' };
  const r = C.fightResult(s, '1-1', m);
  assert.equal(r.won, false); assert.equal(r.reason, 'rout');
  const m2 = E.newMatch(C.buildMatchCfg(s, '1-1'));
  m2.over = { winner: 'p2', reason: 'cap' };
  assert.equal(C.fightResult(s, '1-1', m2).reason, 'cap');
});

test('fixer2 3: the 1-1 gang leader has a title of his own, not the class name, and no enemy wears the Tokugawa King', () => {
  let s = C.enterChapter(C.newCampaign(3), 1);
  const cfg = C.buildMatchCfg(s, '1-1'), m = E.newMatch(cfg);
  const lead = m.board.filter(p => p && p.side === 'p2' && p.leader)[0];
  const d = C.describePiece(s, '1-1', lead);
  assert.ok(d && d.title && d.title.en && d.title.ru, 'leader title');
  assert.notEqual(lead.skin, 'cut/jp-kabuto-warlord.webp'); assert.notEqual(lead.skin, 'cut/jp-shogun-ieyasu.webp');
});

test('fixer2 4: the new UI strings exist in English and Russian', () => {
  const keys = ['camp.objCourierLeft', 'camp.objCourierLast', 'camp.escaped', 'camp.whyTime', 'camp.whyRout', 'camp.whyEscaped', 'camp.whyFell',
    'camp.whyLeft', 'res.crowns', 'res.guardKing', 'res.nextNormal'];
  const D = BC.i18n.DICT;
  keys.forEach(k => { assert.ok(D.en[k], 'en ' + k); assert.ok(D.ru[k], 'ru ' + k); assert.ok(!/[A-Za-z]{3,}/.test(D.ru[k].replace(/\{\w+\}/g, '')), 'ru has no Latin: ' + k); });
  assert.equal(D.en['res.crowns'], 'Crown target reached');
});
