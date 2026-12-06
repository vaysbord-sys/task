'use strict';
/* V5 «Автобитва» real time — the scheduler (js/rt.js): matches always finish with a winner, PER_TICK and fight caps, locks,
   command tokens, elixir math (start 5, cap 10, ×2 in double tempo, waste counted), the 4-card hand + next cycle, card and
   order legality, overtime (first kill wins) and the duel (never a draw), determinism (hash + replay from the human log),
   AI legality and the no-peek proxy. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const RT = require('../js/rt.js').rt;
const A = require('../js/ai-rt.js').airt;
const D = BC.data, X = D.RT_V5, U = BC.util;

function mk(o) { return RT.create(Object.assign({ seed: 9, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, o || {})); }
function tick(rs, inputs) { return RT.step(rs, (inputs || []).map((x, k) => Object.assign({ tick: rs.tick + 1, seq: k + 1 }, x))).events; }
function toPlay(rs) { while (rs.phase === 'count') tick(rs); }

test('matches finish: every AI level pairing ends with a winner by regicide, time, overtime or duel; no engine errors', () => {
  const reasons = {};
  for (const [a, b] of [['rookie', 'veteran'], ['veteran', 'warlord'], ['warlord', 'rookie']]) {
    for (let seed = 1; seed <= 4; seed++) {
      const r = RT.run({ seed, ai: { p1: a, p2: b }, human: [] }, {}, null, { noEvents: true });
      const o = r.rs.over;
      assert.ok(o, 'over');
      assert.ok(o.winner === 'p1' || o.winner === 'p2');
      assert.ok(['regicide', 'time', 'ot', 'duel'].indexOf(o.reason) >= 0, o.reason);
      assert.ok(r.rs.t <= X.CLOCK.ms + X.CLOCK.otMs, 'ends by 240 s');
      assert.equal(r.rs.errors, 0);
      reasons[o.reason] = (reasons[o.reason] || 0) + 1;
    }
  }
  assert.ok(reasons.regicide >= 1);
});

test('scheduler: ≤ PER_TICK actions per side per tick, ≤ 3 live fights (≤ 2 per side), locked pieces never act, tokens ≤ cap', () => {
  const rs = mk({ seed: 21, ai: { p1: 'warlord', p2: 'veteran' }, human: [] });
  let maxF = 0;
  while (!rs.over && rs.t < 120000) {
    const lockedBefore = Object.keys(rs.lock).filter(id => rs.lock[id] > rs.t + X.TICK);   // still locked at the tick about to run
    const evs = tick(rs);
    const per = { p1: 0, p2: 0 };
    evs.forEach(e => {
      if (e.t === 'rtMove' || e.t === 'rtFight') {
        per[e.side]++;
        const actor = e.t === 'rtFight' ? e.attId : e.id;
        assert.equal(lockedBefore.indexOf(actor), -1, 'a locked piece acted: ' + actor);
      }
    });
    assert.ok(per.p1 <= X.PER_TICK && per.p2 <= X.PER_TICK, JSON.stringify(per));
    const lf = RT.liveFights(rs, null);
    maxF = Math.max(maxF, lf);
    assert.ok(lf <= X.FIGHT.max);
    assert.ok(RT.liveFights(rs, 'p1') <= X.FIGHT.perSide && RT.liveFights(rs, 'p2') <= X.FIGHT.perSide);
    assert.ok(rs.tokens.p1 <= X.TOKENS.cap && rs.tokens.p2 <= X.TOKENS.cap && rs.tokens.p1 >= 0 && rs.tokens.p2 >= 0);
  }
  assert.ok(maxF >= 1, 'fights happen');
});

test('elixir: starts at 5, +1 per 2.8 s, capped at 10 with the overflow counted as waste, ×2 in double tempo', () => {
  const rs = mk({ autoCards: 'off', ai: { p1: null, p2: null }, human: ['p1', 'p2'] });
  assert.equal(RT.elixir(rs, 'p1'), X.ELIXIR.start);
  toPlay(rs);
  const e0 = rs.elix.p1;
  for (let k = 0; k < X.ELIXIR.regenMs / X.TICK; k++) tick(rs);
  assert.equal(rs.elix.p1 - e0, X.ELIXIR.regenMs, 'one elixir per regenMs');
  assert.equal(RT.elixir(rs, 'p1'), X.ELIXIR.start + 1);
  rs.elix.p1 = X.ELIXIR.max * X.ELIXIR.regenMs; const w0 = rs.wasted.p1;
  tick(rs);
  assert.equal(RT.elixir(rs, 'p1'), X.ELIXIR.max);
  assert.ok(rs.wasted.p1 > w0, 'overflow is counted');
  rs.phase = 'double'; rs.elix.p2 = 0;
  for (let k = 0; k < X.ELIXIR.regenFastMs / X.TICK; k++) tick(rs);
  assert.equal(RT.elixir(rs, 'p2'), 1, 'double tempo: one elixir per regenFastMs');
});

test('cards: a 4-card hand + next from 8 distinct cards; playing cycles the card to the back; cost paid; illegal plays rejected', () => {
  const rs = mk({ autoCards: 'off' });
  const h0 = RT.hand(rs, 'p1');
  assert.equal(h0.cards.length, X.HAND); assert.ok(h0.next);
  assert.equal(new Set(rs.hand.p1).size, X.DECK);
  assert.ok(h0.cards.some(id => D.RT_CARDS[id].cost <= 3), 'the opening hand holds a cheap card');
  assert.equal(RT.validate(rs, { side: 'p1', kind: 'card', card: h0.cards[0] }), 'count', 'no cards in the countdown');
  toPlay(rs);
  rs.elix.p1 = X.ELIXIR.max * X.ELIXIR.regenMs;
  const notIn = D.RT_CARD_IDS.find(id => rs.hand.p1.slice(0, 4).indexOf(id) < 0);
  assert.equal(RT.validate(rs, { side: 'p1', kind: 'card', card: notIn }), 'hand');
  let id = h0.cards.find(c => { const tg = RT.cardTargets(rs, 'p1', c); return !tg.reason; });
  const tg = RT.cardTargets(rs, 'p1', id);
  const inp = { side: 'p1', kind: 'card', card: id };
  if (tg.kind === 'squares') inp.sq = tg.list[0];
  if (tg.kind === 'pieces') inp.targetId = tg.list[0];
  const el0 = RT.elixir(rs, 'p1');
  const evs = tick(rs, [inp]);
  assert.ok(evs.some(e => e.t === 'rtCard' && e.card === id && e.side === 'p1'));
  assert.equal(rs.hand.p1[rs.hand.p1.length - 1], id, 'the played card goes to the back');
  assert.equal(RT.hand(rs, 'p1').cards.indexOf(h0.next) >= 0, true, 'next enters the hand');
  assert.ok(RT.elixir(rs, 'p1') <= el0 - D.RT_CARDS[id].cost + 1);
  rs.elix.p1 = 0;
  const c2 = RT.hand(rs, 'p1').cards.find(c => D.RT_CARDS[c].cost > 0);
  const evs2 = tick(rs, [{ side: 'p1', kind: 'card', card: c2, sq: 'e4', targetId: 'x' }]);
  assert.ok(evs2.some(e => e.t === 'rtReject' && e.why === 'elixir'));
  assert.equal(D.rtDeck(['pawn', 'pawn']).join(), D.RT_DECKS.default.join(), 'bad decks fall back to the default');
});

test('orders: an attack order on a legal target is queued and resolves; ≤ 3 per side; cancel and hold work; enemy pieces refused', () => {
  const rs = mk({ autoCards: 'off' });
  toPlay(rs);
  const s = rs.s;
  const mine = s.board.map((p, i) => ({ p, i })).filter(x => x.p && x.p.side === 'p1' && x.p.cls !== 'K');
  const enemy = s.board.find(p => p && p.side === 'p2');
  assert.equal(RT.validate(rs, { side: 'p1', kind: 'order', id: enemy.id, to: 'e4' }), 'piece');
  const ins = [];
  mine.slice(0, 4).forEach(x => { const sq = U.idxToSq(x.i + 8 * 2, 8); if (!s.board[x.i + 16]) ins.push({ side: 'p1', kind: 'order', id: x.p.id, to: sq }); });
  const evs = tick(rs, ins);
  const queued = evs.filter(e => e.t === 'rtOrder' && e.state === 'queued').length;
  assert.equal(queued, ins.length);
  const live = Object.values(rs.orders).filter(o => o.side === 'p1').length;
  assert.ok(live <= X.ORDERS.max, 'at most ' + X.ORDERS.max + ' orders: ' + live);
  const anyId = Object.keys(rs.orders)[0];
  const evc = tick(rs, [{ side: 'p1', kind: 'cancel', id: anyId }]);
  assert.ok(evc.some(e => e.t === 'rtOrder' && e.id === anyId && e.state === 'cancel'));
  tick(rs, [{ side: 'p1', kind: 'hold', id: mine[5].p.id }]);
  assert.ok(rs.hold[mine[5].p.id]);
  for (let k = 0; k < X.ORDERS.ttl / X.TICK + 5; k++) tick(rs);
  assert.equal(Object.values(rs.orders).filter(o => o.side === 'p1').length, 0, 'orders end (done, blocked or expired) within the TTL');
});

test('end: time-up with a lead wins; a tie goes to overtime where the first kill wins; still tied at 240 s → duel; never a draw', () => {
  let rs = mk(); toPlay(rs);
  rs.t = X.CLOCK.ms - X.TICK; rs.phase = 'double'; rs.score = { p1: 3, p2: 3 };
  let evs = tick(rs);
  assert.equal(rs.over, null, 'a tie at 180 s is not the end');
  assert.equal(rs.phase, 'ot');
  assert.ok(evs.some(e => e.t === 'rtPhase' && e.phase === 'ot'));
  rs.score = { p1: 4, p2: 3 };
  tick(rs);
  assert.equal(rs.over && rs.over.reason, 'ot', 'the first kill in overtime ends it');
  rs = mk(); toPlay(rs);
  rs.t = X.CLOCK.ms + X.CLOCK.otMs - X.TICK; rs.phase = 'ot'; rs.score = { p1: 2, p2: 2 };
  tick(rs);
  assert.equal(rs.over.reason, 'duel');
  assert.ok(rs.over.winner === 'p1' || rs.over.winner === 'p2', 'the duel picks a winner');
  assert.ok(rs.over.duel && rs.over.duel.rolls.length >= 1);
  rs = mk(); toPlay(rs);
  rs.t = X.CLOCK.doubleAt - X.TICK;
  evs = tick(rs);
  assert.equal(rs.phase, 'double', 'double tempo at 120 s');
  assert.ok(evs.some(e => e.t === 'rtPhase' && e.phase === 'double'));
  // surrender is a loss, recorded as such
  rs = mk(); toPlay(rs);
  RT.surrender(rs, 'p1');
  assert.equal(rs.over.winner, 'p2'); assert.equal(rs.over.reason, 'surrender');
});

test('determinism: same seed + same inputs → same hash; a replay of the human log reproduces the match', () => {
  const cfg = { seed: 33, ai: { p1: null, p2: 'veteran' }, human: ['p1'] };
  const a = RT.run(cfg, { p1: 'good' }, null, { noEvents: true });
  const b = RT.run(cfg, { p1: 'good' }, null, { noEvents: true });
  assert.equal(RT.hash(a.rs), RT.hash(b.rs));
  assert.ok(a.rs.log.length > 0, 'the human acted');
  const rs = RT.create(cfg), byTick = {};
  a.rs.log.forEach(x => { (byTick[x.tick] = byTick[x.tick] || []).push(x); });
  while (!rs.over && rs.t < X.CLOCK.ms + X.CLOCK.otMs + 1000) RT.step(rs, (byTick[rs.tick + 1] || []).map(x => Object.assign({}, x)));
  assert.equal(RT.hash(rs), RT.hash(a.rs), 'replay = seed + human log');
  assert.notEqual(RT.hash(RT.run({ seed: 34, ai: cfg.ai, human: ['p1'] }, {}, null, { noEvents: true }).rs), RT.hash(a.rs));
});

test('AI legality: AI and sim policies never trip the engine; AI card plays are never rejected', () => {
  for (const pol of ['good', 'spam', 'handsOff']) {
    const r = RT.run({ seed: 41, ai: { p1: null, p2: 'warlord' }, human: ['p1'] }, { p1: pol });
    assert.equal(r.rs.errors, 0, pol);
    assert.equal(r.events.filter(e => e.t === 'rtReject' && e.side === 'p2').length, 0);
    assert.ok(r.rs.over);
  }
});

test('no peek: the AI card brain ignores the opponent hand and elixir', () => {
  const rs = mk({ seed: 52 });
  while (!rs.over && rs.t < 30000) tick(rs);
  const before = JSON.stringify(A.cards(rs, 'p2', 'veteran'));
  rs.hand.p1 = rs.hand.p1.slice().reverse(); rs.elix.p1 = 0;
  assert.equal(JSON.stringify(A.cards(rs, 'p2', 'veteran')), before);
  rs.elix.p1 = X.ELIXIR.max * X.ELIXIR.regenMs;
  assert.equal(JSON.stringify(A.cards(rs, 'p2', 'veteran')), before);
});

test('event contract: a fresh seed-7 run (good play, the pilot off at 20 s and on at 30 s) emits every event type in tests/fixtures/rt-events.json with the same fields', () => {
  const fx = require('./fixtures/rt-events.json');
  const pol = (rs, side) => {
    const out = A.policies.good(rs, side);
    if (rs.t === 20000) out.push({ kind: 'pilot', on: false });
    if (rs.t === 30000) out.push({ kind: 'pilot', on: true });
    return out;
  };
  const r = RT.run({ seed: 7, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: pol });
  const first = {};
  r.events.forEach(e => { if (!first[e.t]) first[e.t] = e; });
  Object.keys(fx.samples).forEach(t => {
    assert.ok(first[t], 'event type ' + t);
    Object.keys(fx.samples[t]).forEach(k => assert.ok(k in first[t], t + '.' + k));
  });
  ['rtFight', 'rtMove', 'rtDrop', 'rtCast', 'rtCard', 'rtScore', 'rtPilot', 'rtEnd'].forEach(t => assert.ok(fx.samples[t], 'fixture has ' + t));
  assert.deepEqual(Object.keys(fx.samples.rtPilot).sort(), ['at', 'on', 'side', 't']);
});
