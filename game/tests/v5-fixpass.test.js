'use strict';
/* V5 fix pass — the verifier's findings, as contracts:
   1 the Classic watchdog never fires while a fight plays on the board (BC.field), and its busy grace counts per ply
   2 a live late game: urgency (the last minute while level / behind, all of overtime, long stalls), reinforcement waves at
     double tempo and overtime, any card cycles at a full bar, overtime ends on a kill, no King shield carries into overtime
   3 a level-on-kills ending decided by value is reason 'value' (never a "Duel of Kings" with no dice)
   9 a King strikes only at full ❤ with a near-sure blow; Kings are never killed by one blow
   + the AI sends its own emotes (rate-limited, seeded); bubbles never land on a live die; dice glow by outcome */
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load.js');
const RT = require('../js/rt.js').rt;
const A = require('../js/ai-rt.js').airt;
const UA = require('../js/ui-app.js');
const FLD = require('../js/ui-field.js').field;
const M = UA.match, E = BC.engine, D = BC.data, X = D.RT_V5;

function mk(o) { return RT.create(Object.assign({ seed: 9, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, o || {})); }
function toPlay(rs) { while (rs.phase === 'count') RT.step(rs, []); }
function runTo(rs, ms, sink) { while (!rs.over && rs.t < ms) { const r = RT.step(rs, []); if (sink) r.events.forEach(e => sink.push(e)); } }

// ---------------------------------------------------------------- 1 watchdog
const ENV = (o) => Object.assign({ route: 'match', hidden: false, cine: false, sheet: false, hist: false, phase: null, phaseAge: null, field: false }, o || {});
function wdReset() { M.state = null; M.busy = false; M._playing = false; M.paused = false; M.finished = false; M.lesson = null; M.script = null; M._wd = { busy: null, cine: null, ai: null, frozen: null, auto: null, fired: [] }; }
test('fix 1: Classic watchdog — a fight on the board (BC.field busy) never trips "busy"; the grace restarts after it', () => {
  wdReset();
  M.state = E.newMatch({ board: 'sekigahara8', tier: 'v4', mech: 'v3', mode: 'ai', armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], seed: 7, clock: { ms: 240000 } });
  M.busy = true;
  for (let t = 0; t <= 19000; t += 1000) assert.equal(M.wdCheck(t, ENV({ field: true })), null, 'board fight at ' + t);
  assert.equal(M.wdCheck(20000, ENV()), null, 'the 10 s grace starts when the board fight ends');
  assert.equal(M.wdCheck(29000, ENV()), null);
  assert.equal(M.wdCheck(30000, ENV()), 'busy', 'a real hang is still caught');
  M.busy = false; M.state.turn = 'p2';
  for (let t = 0; t <= 15000; t += 1000) assert.notEqual(M.wdCheck(100000 + t, ENV({ field: true })), 'ai', 'the AI is not nudged mid-fight');
  wdReset();
});
test('fix 1: the board-fight exemption is capped (WD_MS.field) — a show that never ends is still caught as "busy"', () => {
  wdReset();
  M.state = E.newMatch({ board: 'sekigahara8', tier: 'v4', mech: 'v3', mode: 'ai', armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], seed: 7, clock: { ms: 240000 } });
  M.busy = true;
  let v = null, at = null;
  for (let t = 0; t <= 40000 && !v; t += 500) { v = M.wdCheck(t, ENV({ field: true })); at = t; }
  assert.equal(v, 'busy');
  assert.ok(at >= M.WD_MS.field + M.WD_MS.busy && at <= M.WD_MS.field + M.WD_MS.busy + 500, 'caught at ' + at);
  wdReset();
});
test('fix 1: a tap after the result beat never loses the fight\'s end (the hang behind the Classic stall)', async () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'ui-field.js'), 'utf8');
  const i = src.indexOf('self.skipTo = function'), body = src.slice(i, src.indexOf('};', i));
  assert.ok(body.indexOf('if (tMs <= el) return;') < body.indexOf('timers.forEach(clearTimeout)'), 'the early return comes before the timers are cleared');
});
test('fix 1: M.play / the AI turn reset the busy grace (it counts per ply, never across a chain of plies)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'ui-app.js'), 'utf8');
  const play = src.slice(src.indexOf('M.play = function'), src.indexOf('M.after = function'));
  assert.ok(/M\._wd\.busy = null/.test(play), 'M.play resets W.busy');
  assert.ok(/M\.busy = false; M\._playing = false; M\._wd\.busy = null/.test(play), 'play-done resets W.busy');
  const ai = src.slice(src.indexOf('M.aiTurn = function'), src.indexOf('M.aiTurn = function') + 400);
  assert.ok(/M\._wd\.busy = null/.test(ai), 'the AI turn resets W.busy');
  assert.ok(/field: fb > 0/.test(src), 'wdTick reports BC.field fights');
});

// ---------------------------------------------------------------- 2 late game
test('fix 2: urgency — 0 early, ≥ 0.5 in the last minute when level / behind, 0 when ahead, 1 in overtime, ramps on a stall', () => {
  const rs = mk(); toPlay(rs);
  rs.t = 10000; rs.lastClash = 9000;
  assert.equal(A.urgency(rs, 'p1'), 0);
  rs.t = X.CLOCK.ms - 30000; rs.lastClash = rs.t; rs.score = { p1: 3, p2: 3 };
  assert.ok(A.urgency(rs, 'p1') >= 0.5 && A.urgency(rs, 'p2') >= 0.5, 'level in the last minute');
  rs.score = { p1: 4, p2: 3 };
  assert.equal(A.urgency(rs, 'p1'), 0, 'ahead: no push');
  assert.ok(A.urgency(rs, 'p2') >= 0.5, 'behind: push');
  rs.phase = 'ot'; assert.equal(A.urgency(rs, 'p1'), 1);
  rs.phase = 'normal'; rs.t = 60000; rs.lastClash = 60000 - X.URGENCY.stallMs - X.URGENCY.stallRampMs; rs.score = { p1: 0, p2: 0 };
  assert.ok(Math.abs(A.urgency(rs, 'p1') - 0.6) < 1e-9, 'a full stall ramps to 0.6');
});
test('fix 2: reinforcement waves — WAVE.n free pawns per side at double tempo (rtDrop wave:true), the army cap honoured', () => {
  const rs = mk({ seed: 31, ai: { p1: 'veteran', p2: 'veteran' }, human: [] }), evs = [];
  toPlay(rs);
  rs.t = X.CLOCK.doubleAt - 200; rs.score = { p1: 0, p2: 0 };
  runTo(rs, X.CLOCK.doubleAt + 100, evs);
  const waves = evs.filter(e => e.t === 'rtDrop' && e.wave);
  ['p1', 'p2'].forEach(side => {
    const n = waves.filter(e => e.side === side).length;
    assert.ok(n === X.WAVE.n || RT.armySize(rs.s, side) >= X.ARMY_CAP, side + ' got ' + n);
  });
  waves.forEach(e => assert.equal(e.cls, X.WAVE.cls));
});
test('fix 2: a full bar never sits on a clogged hand — spells and orders cycle (autopilot and AI)', () => {
  const deck = ['volley', 'fireball', 'heal', 'bind', 'hunt', 'wall', 'super', 'charge'];
  const rs = mk({ seed: 5, decks: { p1: deck, p2: deck } });
  runTo(rs, 90000);
  assert.ok(rs.stats.p1.autoCards >= 2, 'the autopilot cycled ' + rs.stats.p1.autoCards + ' cards');
  assert.ok(rs.stats.p2.cards >= 3, 'the AI played ' + rs.stats.p2.cards);
  const pk = (function () { const r2 = mk({ seed: 5, decks: { p1: deck } }); toPlay(r2); r2.elix.p1 = X.ELIXIR.max * X.ELIXIR.regenMs; return A.cycle(r2, 'p1'); })();
  assert.ok(pk && deck.indexOf(pk.card) >= 0, 'cycle picks a card: ' + JSON.stringify(pk));
});
test('fix 2: overtime is sudden death — no King shield carries in, and it ends on a kill (never on a dice-less "duel")', () => {
  const rs = mk({ seed: 77, ai: { p1: 'veteran', p2: 'veteran' }, human: [] }), evs = [];
  toPlay(rs);
  rs.t = X.CLOCK.ms - 100; rs.phase = 'double'; rs.grace = { p1: rs.t + 5000, p2: rs.t + 5000 };
  const sc = E.rt.score(rs.s); rs.score = { p1: sc.p1.kills, p2: sc.p2.kills };
  runTo(rs, X.CLOCK.ms + 100, evs);
  assert.equal(rs.phase, 'ot');
  assert.ok(rs.grace.p1 <= rs.t && rs.grace.p2 <= rs.t, 'no grace carried into overtime');
  // from a level overtime start, the fight is pressed: nearly every overtime ends on a kill, not on the clock
  let kill = 0, n = 0; const why = {};
  for (let k = 0; k < 10; k++) {
    const r2 = mk({ seed: 4000 + k * 7919, ai: { p1: null, p2: 'veteran' } });
    toPlay(r2); runTo(r2, 25000);
    if (r2.over) continue;
    n++;
    r2.s.players.p1.captured.length = r2.s.players.p2.captured.length = 0; r2.score = { p1: 0, p2: 0 };
    r2.t = X.CLOCK.ms - 100; r2.phase = 'double'; r2.lastClash = r2.t;
    runTo(r2, X.CLOCK.ms + X.CLOCK.otMs + 1000);
    why[r2.over.reason] = (why[r2.over.reason] || 0) + 1;
    if (r2.over.reason === 'ot' || r2.over.reason === 'regicide') kill++;
  }
  assert.ok(n >= 5 && kill / n >= 0.7, 'overtime endings ' + JSON.stringify(why));
});

// ---------------------------------------------------------------- 3 value ending
test('fix 3: level on eaten pieces at the end of overtime, decided by their value → reason "value" (duel null)', () => {
  const rs = mk({ seed: 12 }), evs = [];
  toPlay(rs);
  rs.s.players.p1.captured.push({ cls: 'N', pts: 3 });
  rs.s.players.p2.captured.push({ cls: 'P', pts: 1 });
  rs.score = { p1: 1, p2: 1 };
  rs.phase = 'ot'; rs.t = X.CLOCK.ms + X.CLOCK.otMs - 100; rs.lastClash = rs.t;
  const r = RT.step(rs, []); r.events.forEach(e => evs.push(e));
  assert.ok(rs.over, 'over');
  assert.equal(rs.over.reason, 'value');
  assert.equal(rs.over.duel, null);
  assert.equal(rs.over.winner, 'p1');
  assert.ok(BC.i18n.DICT.ru['rt.reason.value'] && BC.i18n.DICT.ru['ff.b.value'], 'labelled in both languages');
  assert.ok(!/[A-Za-z]/.test(BC.i18n.DICT.ru['rt.reason.value'] + BC.i18n.DICT.ru['ff.b.value']));
});

// ---------------------------------------------------------------- 9 Kings
test('fix 9: a King strikes only at full ❤ with ≥ KING.attackMin to land; no King ever dies to one blow; the royal guard counts', () => {
  let kingAtt = 0;
  for (let k = 0; k < 24; k++) {
    RT.run({ seed: 900 + k * 131, ai: { p1: k % 2 ? 'warlord' : null, p2: 'veteran' }, human: k % 2 ? [] : ['p1'] }, { p1: 'handsOff' }, null, { noEvents: true, onStep: (rs, evs) => {
      evs.forEach(e => {
        if (e.t !== 'rtFight') return;
        if (e.attCls === 'K') { kingAtt++; assert.ok(e.ev.attHpBefore == null || e.ev.attHpBefore >= 2, 'a wounded King attacked'); }
        if (e.defCls === 'K' && e.killedDef) assert.ok(e.ev.defHpBefore == null || e.ev.defHpBefore <= 1, 'a King died to one blow');
      });
    } });
  }
  assert.ok(kingAtt > 0, 'Kings still fight when it is safe (' + kingAtt + ')');
  // the guard: +KING.guardDef defence per own piece next to the King (real time only, capped at guardMax)
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'engine.js'), 'utf8');
  assert.ok(/rtGuard/.test(src) && X.KING.guardDef >= 1 && X.KING.guardMax >= X.KING.guardDef);
});

// ---------------------------------------------------------------- AI emotes
test('AI emotes: the AI side sends rtEmote (ai:true) on its streaks / King blows / the end, never two within EMOTE.gapMs', () => {
  let total = 0;
  for (let k = 0; k < 6; k++) {
    const r = RT.run({ seed: 300 + k * 17, ai: { p1: null, p2: 'veteran' }, human: ['p1'] }, { p1: 'handsOff' }, null, {});
    const em = r.events.filter(e => e.t === 'rtEmote');
    em.forEach(e => { assert.equal(e.side, 'p2'); assert.equal(e.ai, true); assert.ok(['wp', 'haha', 'whoa', 'bring'].indexOf(e.key) >= 0); });
    const mid = em.filter(e => e.at < r.rs.over.t);
    for (let i = 1; i < mid.length; i++) assert.ok(mid[i].at - mid[i - 1].at >= X.EMOTE.gapMs, 'gap');
    total += em.length;
  }
  assert.ok(total >= 6, 'the AI emotes (' + total + ')');
});

// ---------------------------------------------------------------- the field: bubbles and dice
test('field: bubblePlace keeps a bubble off every busy rect (dice, fight squares, other bubbles) or returns null', () => {
  const P = FLD._.bubblePlace, hit = FLD._.rectsHit;
  const c = { x: 200, y: 200, s: 44, dice: false };
  const free = P(c, 90, 28, 352, []);
  assert.ok(free && !free.below, 'above by default');
  const above = { x: free.left, y: free.top, w: 90, h: 28 };
  const p2 = P(c, 90, 28, 352, [above]);
  assert.ok(p2 && !hit({ x: p2.left, y: p2.top, w: 90, h: 28 }, [above]), 'moves round the piece');
  const all = [{ x: 0, y: 0, w: 352, h: 352 }];
  assert.equal(P(c, 90, 28, 352, all), null, 'nowhere free → null (a plain quip stays quiet)');
  assert.ok(FLD._.QUIP.maxLen <= 32, 'quips fit a tiny bubble whole');
});
test('field: the glow follows the outcome (wound from behind lights the attacker, backfire hurts the attacker)', () => {
  const n = FLD._.norm;
  const w = n({ attId: 'a', defId: 'd', faces: [5, 10], totals: { att: 7, def: 10 }, kind: 'wound', dmgDef: 1 });
  assert.equal(w.winner, 'att'); assert.equal(w.hurt, 'def'); assert.equal(w.margin, -3);
  const b = n({ attId: 'a', defId: 'd', faces: [1, 18], totals: { att: 1, def: 18 }, kind: 'backfire', dmgAtt: 1 });
  assert.equal(b.winner, 'def'); assert.equal(b.hurt, 'att');
  const m = n({ attId: 'a', defId: 'd', faces: [3, 12], totals: { att: 3, def: 12 }, kind: 'miss' });
  assert.equal(m.winner, 'def'); assert.equal(m.hurt, null);
  ['ko', 'wound', 'miss', 'backfire'].forEach(k => { assert.ok(BC.i18n.DICT.ru['ff.gap.' + k]); assert.ok(!/[A-Za-z]/.test(BC.i18n.DICT.ru['ff.gap.' + k])); });
});

// ---------------------------------------------------------------- the screen: inline emotes never pause
test('screen: four inline emote buttons (no sheet: a sheet would pause the match); the hub default for Auto Battle is Normal', () => {
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui-rt.js'), 'utf8');
  assert.ok(/div\.rt-emos/.test(src), 'inline emote group');
  assert.ok(!/function emotes\(\)/.test(src), 'no emote sheet');
  assert.deepEqual(require('../js/ui-rt.js').rtui._.EMOTES, ['wp', 'haha', 'whoa', 'bring']);
  const scr = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui-screens.js'), 'utf8');
  assert.ok(/A\(\)\.settings\.play !== 'auto' \? 'rookie' : 'veteran'/.test(scr), 'Auto Battle starts on Normal');
});
test('fix 1: a Classic super fight keeps its speed factor (the 250 ms pre-beat shifted t.k too → a 9-minute fight)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'ui-field.js'), 'utf8');
  const i = src.indexOf('function fight(ev, o)'), body = src.slice(i, src.indexOf('var sc = Sched(t.k', i));
  assert.ok(body.indexOf('t.k = rt ? 1') > body.indexOf('if (pre) Object.keys(t)'), 't.k is set after the beat shifts');
  assert.ok(body.indexOf('t.k = rt ? 1') > body.indexOf('if (f.kingDies && !rmo)'));
});
