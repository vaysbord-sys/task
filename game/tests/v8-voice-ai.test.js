/* BASH BATTLE free-form voice orders (js/voice-ai.js, BC.voiceAI): Claude reads any phrasing by context. No real Claude here —
 * a fake provider returns canned JSON. Covers: varied RU + EN phrasings → the right engine inputs; validation drops bad actions;
 * null / not_granted / timeout / rate_limited fall back to the keyword path; the prompt carries the live context; routing keeps
 * confident keyword hits local (no call); the recognizer + hold-to-talk hooks in js/voice.js; the wiring. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
// ADDENDUM 29: these tests pin the pre-V9 real-time rules (elixir buys, timed holds, no Ставка cannon); V9 has tests/v9-econ.test.js
require('../js/data.js').data.TREASURE_V8.V9.on = false;
const path = require('path');
const fs = require('fs');
const BASE = require('./load.js');
const SHIM = require('./dom-shim.js');
const TR = BASE.treasure;
const ROOT = path.join(__dirname, '..');
global.BC = BASE;
const V = require('../js/voice.js').voice;
const AI = require('../js/voice-ai.js').voiceAI;
AI.bind({ voice: V, treasure: TR, data: BASE.data });
/* every test file shares one process (tests/index.js): js/voice.js sees BC.voiceAI only while a test here runs (no globals touched) */
const plugIn = () => { V._.setAI(AI); };
const unplug = () => { AI.setProvider(null); AI.reset(); V._.setAI(null); };
const _test = test;
const T = (name, fn) => _test(name, async (t) => { plugIn(); try { await fn(t); } finally { unplug(); } });

/** the real-time game the screen plays; dep = still in the deployment */
function rtBattle(dep) {
  const rs = TR.create({ seed: 7, rt: true, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: true });
  if (dep) return rs;
  TR.autoDeploy(rs, 'p1'); TR.autoDeploy(rs, 'p2');
  assert.ok(TR.apply(rs, { kind: 'begin' }).ok);
  return rs;
}
/** a fake provider: utterance → canned reply (an object, or a function of the request); records every request */
function fake(map) {
  const calls = [];
  const fn = (req) => {
    calls.push(req);
    const r = map[req.utterance];
    if (typeof r === 'function') return r(req);
    return Promise.resolve(r === undefined ? { actions: [] } : JSON.parse(JSON.stringify(r)));
  };
  fn.calls = calls;
  return fn;
}
const laneOf = (x) => TR.laneOf(x);
const applyAll = (rs, ps) => ps.forEach(p => p.inputs.forEach(i => { const r = TR.apply(rs, Object.assign({ side: 'p1' }, i)); assert.ok(r.ok, JSON.stringify(i) + ' → ' + r.why); }));
async function understand(rs, text, lang, ctx) {
  const res = await AI.ask({ text, lang, ctx: Object.assign({ names: V.namesOf(rs, 'p1') }, ctx || {}), rs, side: 'p1', G: TR });
  return { res, plans: res.intents.map(it => V.plan(rs, 'p1', it, TR)) };
}

/* ---------------------------------------------------------------- 1. varied phrasings → engine inputs */
T('voice-ai 1: free-form RU + EN phrasings (fake Claude) become the same intents / engine inputs the keyword path makes', async () => {
  const P = fake({
    'пусть лучники справа прикроют центр': { actions: [{ cmd: 'help', lane: 'R', type: 'archer', to: 'C' }], say: 'Лучники справа прикрывают центр' },
    'кинь пару копейщиков налево': { actions: [{ cmd: 'deploy', type: 'foot', count: 2, to: 'L' }], say: 'Двое копейщиков налево' },
    'конница, обойдите их слева и бейте пушки': { actions: [{ cmd: 'attack', type: 'horse', target: 'unit', tType: 'cannon', tLane: 'L' }], say: 'Конница бьёт пушку слева' },
    'все назад к замку': { actions: [{ cmd: 'retreat', lane: 'all' }], say: 'Все отходят' },
    'send the horses to help the middle': { actions: [{ cmd: 'help', type: 'horse', to: 'C' }], say: 'Riders help the centre' },
    'left side, grab that fort and sit tight': { actions: [{ cmd: 'capture', lane: 'L' }], say: 'Left flank takes its fort' },
    'гаси их пушкари, по гренадёрам в центре': { actions: [{ cmd: 'bombard', type: 'cannon', target: 'unit', tType: 'grenadier', tLane: 'C' }, { cmd: 'nonsense' }], say: 'Пушки по гренадерам' }
  });
  AI.setProvider(P); AI.reset();
  // «пусть лучники справа прикроют центр» → the right archers move up to the centre
  let rs = rtBattle();
  let { res, plans } = await understand(rs, 'пусть лучники справа прикроют центр', 'ru');
  assert.equal(res.fallback, false); assert.equal(res.say, 'Лучники справа прикрывают центр');
  assert.deepEqual(res.intents.map(i => [i.cmd, i.scope, i.target]), [['help', { lane: 'R', type: 'archer' }, { kind: 'lane', lane: 'C' }]]);
  const rightArchers = rs.units.filter(u => u.side === 'p1' && u.type === 'archer' && laneOf(u.x) === 'R').map(u => u.id).sort();
  assert.ok(rightArchers.length >= 1);
  assert.equal(plans[0].inputs[0].kind, 'order'); assert.deepEqual(plans[0].inputs[0].ids.slice().sort(), rightArchers);
  assert.equal(laneOf(plans[0].inputs[0].to.x), 'C', 'they head for the centre third');
  applyAll(rs, plans);
  // «кинь пару копейщиков налево» → elixir cards on the left third of my zone
  rs = rtBattle(); rs.elixir.p1 = 10;
  ({ res, plans } = await understand(rs, 'кинь пару копейщиков налево', 'ru'));
  assert.deepEqual(res.intents.map(i => [i.cmd, i.scope, i.target, i.count]), [['deploy', { type: 'foot' }, { kind: 'lane', lane: 'L' }, 2]]);
  assert.ok(plans[0].inputs.length >= 1);
  plans[0].inputs.forEach(i => { assert.equal(i.kind, 'buy'); assert.equal(i.unit, 'foot'); assert.equal(i.pay, 'elixir'); assert.equal(laneOf(i.x), 'L'); });
  applyAll(rs, plans);
  // «конница, обойдите их слева и бейте пушки» → the riders attack the enemy gun on the left
  rs = rtBattle();
  ({ res, plans } = await understand(rs, 'конница, обойдите их слева и бейте пушки', 'ru'));
  const horses = rs.units.filter(u => u.side === 'p1' && u.type === 'horse' && u.hp > 0).map(u => u.id).sort();
  const inp = plans[0].inputs;
  assert.ok(inp.length >= 1 && inp.every(i => (i.kind === 'order' && i.target === 'p2:CN-L') || (i.kind === 'attack' && i.target === 'p2:CN-L')), JSON.stringify(inp));
  assert.deepEqual(plans[0].ids.slice().sort(), horses);
  applyAll(rs, plans);
  // «все назад к замку» → the engine's flank retreat on every flank
  rs = rtBattle();
  ({ res, plans } = await understand(rs, 'все назад к замку', 'ru'));
  assert.deepEqual(plans[0].inputs, [{ kind: 'flank', lane: 'all', cmd: 'retreat' }]);
  applyAll(rs, plans);
  ['L', 'C', 'R'].forEach(l => assert.equal(rs.flank.p1[l].cmd, 'retreat'));
  // "send the horses to help the middle" → riders (all lanes) move to the centre
  rs = rtBattle();
  ({ res, plans } = await understand(rs, 'send the horses to help the middle', 'en'));
  assert.deepEqual(res.intents.map(i => [i.cmd, i.scope, i.target]), [['shift', { type: 'horse' }, { kind: 'lane', lane: 'C' }]], 'riders from every lane move over to the centre');
  assert.equal(res.say, 'Riders help the centre');
  assert.equal(laneOf(plans[0].inputs[0].to.x), 'C');
  // "left side, grab that fort and sit tight" → the left flank's capture (the engine flank input)
  rs = rtBattle();
  ({ res, plans } = await understand(rs, 'left side, grab that fort and sit tight', 'en'));
  assert.deepEqual(plans[0].inputs, [{ kind: 'flank', lane: 'L', cmd: 'capture' }]);
  // two actions, one nonsense: the valid one stays
  rs = rtBattle();
  ({ res, plans } = await understand(rs, 'гаси их пушкари, по гренадёрам в центре', 'ru'));
  assert.equal(res.intents.length, 1); assert.equal(res.dropped.length, 1); assert.equal(res.dropped[0].why, 'cmd');
  plans[0].inputs.forEach(i => assert.ok(i.target === 'p2:GR-1' || /^p2:/.test(i.target), JSON.stringify(i)));
  assert.equal(P.calls.length, 7, 'one call per phrase, never a retry');
  assert.ok(P.calls.every(c => c.tier === 'quick' && c.signal && typeof c.prompt === 'string'));
});

T('voice-ai 2: context — «ещё двоих туда же», «теперь центр тоже», «отмени» see the rolling history (last 5 utterances) in the prompt', async () => {
  const P = fake({
    'ещё двоих туда же': (req) => {
      assert.ok(/копейщиков налево" -> \[\{"cmd":"deploy","type":"foot","count":2,"to":"L"\}\]/.test(req.prompt), 'the last deploy is in the history');
      return Promise.resolve({ actions: [{ cmd: 'deploy', type: 'foot', count: 2, to: 'L' }], say: 'Ещё двое налево' });
    },
    'теперь центр тоже': { actions: [{ cmd: 'hold', lane: 'C' }], say: 'Центр держит' },
    'отмени': { actions: [{ cmd: 'stop', lane: 'C' }], say: 'Отменено' }
  });
  AI.setProvider(P); AI.reset();
  const rs = rtBattle(); rs.elixir.p1 = 10;
  // the keyword path ran «кинь пару копейщиков налево» (confident): it lands in the history like any executed order
  const its = V.parse('кинь пару копейщиков налево', 'ru', {});
  its.forEach(it => { const p = V.plan(rs, 'p1', it, TR); applyAll(rs, [p]); p.applied = p.inputs.length; AI.remember(it, p); });
  let { res, plans } = await understand(rs, 'ещё двоих туда же', 'ru');
  assert.equal(res.fallback, false, res.why); assert.ok(plans[0].inputs.every(i => i.kind === 'buy' && laneOf(i.x) === 'L'));
  applyAll(rs, plans); res.intents.forEach((it, k) => AI.remember(it, Object.assign(plans[k], { applied: 1 })));
  ({ res, plans } = await understand(rs, 'теперь центр тоже', 'ru'));
  assert.deepEqual(plans[0].inputs, [{ kind: 'flank', lane: 'C', cmd: 'hold' }]);
  res.intents.forEach((it, k) => AI.remember(it, Object.assign(plans[k], { applied: 1 })));
  ({ res } = await understand(rs, 'отмени', 'ru'));
  assert.deepEqual(res.intents.map(i => [i.cmd, i.scope]), [['stop', { lane: 'C' }]]);
  assert.ok(P.calls[2].prompt.includes('"теперь центр тоже" -> [{"cmd":"hold","lane":"C"}]'));
  // the history keeps the last HISTORY_N utterances
  for (let k = 0; k < 8; k++) AI.remember({ cmd: 'hold', scope: { lane: 'L' }, words: 'фраза ' + k }, { inputs: [1], applied: 1 });
  assert.equal(AI.history().length, AI.HISTORY_N);
  assert.equal(AI.history()[AI.HISTORY_N - 1].said, 'фраза 7');
});

/* ---------------------------------------------------------------- 2. validation */
T('voice-ai 3: validation drops every bad action (schema, unknown hero, engine refusal) and keeps the cards\' refusal reason', () => {
  const rs = rtBattle();
  const info = { heroes: V.namesOf(rs, 'p1').map(n => n.id) };
  const bad = [
    null, 'attack', [], { cmd: 'fly' }, { cmd: 'hold', lane: 'top' }, { cmd: 'attack', type: 'dragon' }, { cmd: 'shift', lane: 'L' },
    { cmd: 'shift', lane: 'L', to: 'Q' }, { cmd: 'deploy', count: 2, to: 'L' }, { cmd: 'attack', hero: 'p1:NOPE' },
    { cmd: 'attack', target: 'moon' }, { cmd: 'attack', target: 'unit', tType: 'ghost' }, { cmd: 'attack', target: 'fort', tLane: 'X' }
  ];
  const v = AI.validate({ actions: bad }, rs, 'p1', TR, info);
  assert.equal(v.intents.length, 0);
  assert.equal(v.dropped.length, 6, 'at most 6 actions are read');
  const v2 = AI.validate({ actions: bad.slice(6) }, rs, 'p1', TR, info);
  assert.deepEqual(v2.dropped.map(d => d.why), ['to', 'to', 'type', 'hero', 'target', 'tType']);
  // a well-formed action nobody can carry out (no grenadiers left) is dropped after the dry run
  const rs2 = rtBattle(); rs2.units = rs2.units.filter(u => !(u.side === 'p1' && u.type === 'grenadier'));
  const v3 = AI.validate({ actions: [{ cmd: 'retreat', type: 'grenadier' }, { cmd: 'hold', lane: 'R' }] }, rs2, 'p1', TR, info);
  assert.deepEqual(v3.intents.map(i => [i.cmd, i.scope]), [['hold', { lane: 'R' }]]);
  assert.equal(v3.dropped[0].why, 'none');
  // a deploy the cards refuse (no elixir) → dropped, msg = the card's line
  const rs3 = rtBattle(); rs3.elixir.p1 = 0;
  const v4 = AI.validate({ actions: [{ cmd: 'deploy', type: 'archer', to: 'R' }] }, rs3, 'p1', TR, info);
  assert.equal(v4.intents.length, 0); assert.equal(v4.msg, 'tr.reject.elixir');
  // aliases + clamps: cancel → stop, count 99 → 5, capture → occupy, a hero id from the list, the held flank scopes a bare order
  const hero = info.heroes[0];
  assert.deepEqual(AI.toIntent({ cmd: 'cancel' }, {}), { cmd: 'stop', scope: { all: true } });
  assert.equal(AI.toIntent({ cmd: 'deploy', type: 'foot', count: 99 }, {}).count, 5);
  assert.deepEqual(AI.toIntent({ cmd: 'capture', lane: 'R' }, {}), { cmd: 'occupy', scope: { lane: 'R' } });
  assert.deepEqual(AI.toIntent({ cmd: 'attack', hero }, info), { cmd: 'attack', scope: { ids: [hero] } });
  assert.deepEqual(AI.toIntent({ cmd: 'attack' }, { held: 'L' }), { cmd: 'attack', scope: { lane: 'L' } });
  assert.deepEqual(AI.toIntent({ cmd: 'attack', lane: 'all' }, { held: 'L' }), { cmd: 'attack', scope: { all: true } });
  assert.deepEqual(AI.toIntent({ cmd: 'deploy', type: 'cannon' }, { held: 'R' }).target, { kind: 'lane', lane: 'R' });
  // in the deployment only deploy works: a battle order is dropped by the engine's own check (phase)
  const rd = rtBattle(true);
  const v5 = AI.validate({ actions: [{ cmd: 'attack', lane: 'all' }, { cmd: 'deploy', type: 'archer', to: 'L' }] }, rd, 'p1', TR, info);
  assert.deepEqual(v5.intents.map(i => i.cmd), ['deploy']);
  // say / clarify are trimmed plain text
  const v6 = AI.validate({ actions: [], clarify: '  Какой   фланг?  ' }, rs, 'p1', TR, info);
  assert.equal(v6.clarify, 'Какой фланг?');
});

/* ---------------------------------------------------------------- 3. failures → the keyword path */
T('voice-ai 4: null / not_granted switch the AI off; a timeout and rate_limited fall back without retrying; busy → fallback', async () => {
  const rs = rtBattle();
  // the provider answers null (no Claude here) → fallback, and the AI is off for this view
  let n = 0;
  AI.setProvider(() => { n++; return Promise.resolve(null); }); AI.reset();
  let r = await AI.ask({ text: 'конница обходи', lang: 'ru', rs, side: 'p1', G: TR });
  assert.equal(r.fallback, true); assert.equal(r.why, 'unavailable'); assert.equal(AI.active(), false);
  r = await AI.ask({ text: 'ещё раз', lang: 'ru', rs, side: 'p1', G: TR });
  assert.equal(r.why, 'off'); assert.equal(n, 1, 'never asked again');
  assert.equal(AI.route(['ещё раз'], true, 'ru', {}, null), 'local', 'routing goes local once off');
  // not_granted → off
  AI.setProvider(() => Promise.reject({ code: 'not_granted', message: 'no' }));
  r = await AI.ask({ text: 'x y z', lang: 'en', rs, side: 'p1', G: TR });
  assert.equal(r.why, 'not_granted'); assert.equal(AI.active(), false); assert.equal(AI.state().offWhy, 'not_granted');
  // a timeout: the call is aborted (signal) and the result falls back
  let sig = null;
  AI.setProvider((req) => { sig = req.signal; return new Promise(() => {}); });
  const t0 = AI.opts.timeoutMs; AI.opts.timeoutMs = 40;
  try {
    r = await AI.ask({ text: 'flank left do something clever', lang: 'en', rs, side: 'p1', G: TR });
    assert.equal(r.fallback, true); assert.equal(r.why, 'timeout'); assert.ok(sig && sig.aborted, 'aborted');
    assert.equal(AI.active(), true, 'a timeout does not switch it off');
  } finally { AI.opts.timeoutMs = t0; }
  // rate_limited → backs off (no call while backing off)
  let k = 0;
  AI.setProvider(() => { k++; return Promise.reject({ code: 'rate_limited' }); });
  r = await AI.ask({ text: 'a b c', lang: 'en', rs, side: 'p1', G: TR });
  assert.equal(r.why, 'rate_limited'); assert.equal(AI.active(), false); assert.equal(AI.state().backoff, true);
  r = await AI.ask({ text: 'a b c', lang: 'en', rs, side: 'p1', G: TR });
  assert.equal(r.why, 'backoff'); assert.equal(k, 1);
  // invalid JSON-ish reply → fallback (nothing valid)
  AI.setProvider(() => Promise.resolve({ actions: [{ cmd: 'dance' }] }));
  r = await AI.ask({ text: 'a b c', lang: 'en', rs, side: 'p1', G: TR });
  assert.equal(r.fallback, true); assert.equal(r.why, 'invalid');
  // too many at once → the extra one falls back at once
  AI.setProvider(() => new Promise(res => setTimeout(() => res({ actions: [{ cmd: 'hold', lane: 'L' }] }), 20)));
  const all = await Promise.all([1, 2, 3].map(() => AI.ask({ text: 'a b c', lang: 'en', rs, side: 'p1', G: TR })));
  assert.deepEqual(all.map(x => x.fallback), [false, false, true]); assert.equal(all[2].why, 'busy');
  // the default provider outside claude.ai: unavailable → off
  AI.setProvider(null);
  assert.equal(AI.active(), false, 'no window.claude: the keyword path only');
});

/* ---------------------------------------------------------------- 4. the prompt */
T('voice-ai 5: the prompt holds the schema, phase, elixir, cards, caps, hand, my / enemy units per lane, forts, structures, heroes, held flank, history, the utterance', () => {
  AI.setProvider(fake({})); AI.reset();
  const rs = rtBattle(); rs.elixir.p1 = 6.5;
  AI.remember({ cmd: 'attack', scope: { lane: 'L' }, words: 'левые в бой' }, { inputs: [1], applied: 1 });
  const pr = AI.prompt('пусть лучники справа прикроют центр', 'ru', rs, 'p1', { lane: 'R', names: V.namesOf(rs, 'p1') });
  for (const s of ['"cmd":"hold"', '"cmd":"deploy"', '"cmd":"shift"', '"cmd":"capture"', '"cmd":"help"', '"cmd":"stop"', '"cmd":"push"', 'Копейщик'.toLowerCase().slice(0, 7),
    '"phase":"live"', '"elixir":6.5', '"cards":{', '"foot":{"cost"', '"caps":{', '"mine":{"L":{', '"foe":{"L":{', '"forts":[', '"castle":true', '"heroes":[["p1:',
    'HELD FLANK: R', '"heldFlank":"R"', '"левые в бой" -> [{"cmd":"attack","lane":"L"}]', 'PLAYER SAID (Russian): "пусть лучники справа прикроют центр"', '"say"', '"clarify"', 'Russian'])
    assert.ok(pr.includes(s), 'prompt has ' + s);
  const st = AI.context(rs, 'p1', {});
  assert.ok(st.mine.L.archer + st.mine.C.archer + st.mine.R.archer >= 3);
  assert.ok(st.structures.some(s => s.kind === 'camps' && s.of === 'foe' && s.hp > 0), 'the enemy General\'s camp hp');
  assert.equal(st.forts.length, 3); assert.ok(st.forts.every(f => ['L', 'C', 'R'].includes(f.lane) && f.owner && f.hp > 0));
  // owner pass (Stage B merge): the engine's own structures (rs.structs) and the forts' wear are in the STATE
  assert.deepEqual(st.structures.filter(s => s.kind === 'tower' || s.kind === 'stavka').map(s => [s.kind, s.of, s.lane, s.hp > 0]).sort(),
    [['stavka', 'foe', 'C', true], ['stavka', 'me', 'C', true], ['tower', 'foe', 'L', true], ['tower', 'foe', 'R', true], ['tower', 'me', 'L', true], ['tower', 'me', 'R', true]]);
  assert.ok(st.forts.every(f => f.wearMax > 0 && f.wear === 0), 'fort wear');
  // the deployment: the hand
  const rd = rtBattle(true), sd = AI.context(rd, 'p1', {});
  assert.equal(sd.phase, 'deploy'); assert.ok(sd.hand.archer >= 1 && sd.hand.foot >= 1);
  // towers / Ставка, read defensively whatever their shape (another engine change adds them)
  const rt = rtBattle(); rt.towers = [{ id: 't1', side: 'p2', x: 100, y: 900, hp: 7, hpMax: 10 }, { id: 't2', side: 'p1', x: 500, y: 100, hp: 0, hpMax: 10, destroyed: true }];
  rt.stavka = { p1: { hp: 20, hpMax: 30 }, p2: { hp: 30, hpMax: 30 } };
  const s2 = AI.context(rt, 'p1', {});
  assert.deepEqual(s2.structures.filter(s => s.kind === 'towers'), [{ hp: 7, max: 10, of: 'foe', lane: 'L', id: 't1', kind: 'towers' }, { hp: 0, max: 10, down: true, of: 'me', lane: 'R', id: 't2', kind: 'towers' }]);
  assert.ok(s2.structures.some(s => s.kind === 'stavka' && s.of === 'me' && s.hp === 20 && s.max === 30));
  // p2 speaks from his own end: the engine's L is his R
  const p2 = AI.context(rs, 'p2', {});
  assert.deepEqual(p2.mine.L, st.foe.R); assert.deepEqual(p2.foe.R, st.mine.L);
  assert.ok(pr.length < 9000, 'compact (' + pr.length + ' chars)');
});

/* ---------------------------------------------------------------- 5. routing */
T('voice-ai 6: routing — confident keyword phrases stay local (no call); unsure ones wait for the final words and go to Claude', () => {
  const P = fake({}); AI.setProvider(P); AI.reset();
  const rs = rtBattle(), ctx = { names: V.namesOf(rs, 'p1') };
  for (const t of ['правый фланг встать', 'левый фланг стоять а центр вперёд и правый назад', 'лучники огонь', 'все в атаку', 'Хаттори, атакуй центральную пушку',
    'кинь пару копейщиков налево', 'все назад к замку', 'right flank hold', 'everyone attack', 'archers fire', 'отмена приказа'])
    assert.equal(AI.route([t], true, /[a-z]/i.test(t) ? 'en' : 'ru', ctx, null), 'local', t);
  for (const t of ['пусть лучники справа прикроют центр', 'конница, обойдите их слева и бейте пушки', 'ещё двоих туда же', 'теперь центр тоже', 'send the horses to help the middle',
    'ребята на левом совсем туго подкиньте кого-нибудь'])
    assert.equal(AI.route([t], true, /[a-z]/i.test(t) ? 'en' : 'ru', ctx, null), 'ai', t);
  assert.equal(AI.route(['пусть лучники справа'], false, 'ru', ctx, null), 'wait', 'an unsure interim waits');
  assert.equal(AI.route(['пусть лучники справа прикроют центр'], true, 'ru', ctx, { 0: 'x' }), 'local', 'the keyword path already acted on this phrase');
  // «отмени» with no history is the plain keyword cancel; with a history it is contextual
  assert.equal(AI.route(['отмени'], true, 'ru', ctx, null), 'local');
  AI.remember({ cmd: 'hold', scope: { lane: 'C' }, words: 'центр стой' }, { inputs: [1], applied: 1 });
  assert.equal(AI.route(['отмени'], true, 'ru', ctx, null), 'ai');
  assert.equal(P.calls.length, 0, 'routing never calls the provider');
});

/* ---------------------------------------------------------------- 6. the recognizer hooks (js/voice.js) */
function fakeRec() {
  const made = [];
  function Rec() { this.started = 0; this.aborted = 0; made.push(this); }
  Rec.prototype.start = function () { this.started++; };
  Rec.prototype.stop = function () { if (this.onend) this.onend(); };
  Rec.prototype.abort = function () { this.aborted++; };
  Rec.made = made;
  return Rec;
}
function result(list, idx) {
  const results = list.map(([alts, fin]) => { const r = alts.map(t => ({ transcript: t, confidence: 0.9 })); r.isFinal = !!fin; return r; });
  return { resultIndex: idx || 0, results };
}
function stage(o) {
  o = o || {};
  const dom = SHIM.install({ width: 390, height: 844 });
  const store = { 'bc1.voice': 'on' }; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  BASE.setLang(o.lang || 'ru');
  const rs = rtBattle(), applied = [], toasts = [];
  const root = dom.document.createElement('div'); dom.document.body.appendChild(root);
  const R = fakeRec();
  const api = { rs: () => rs, side: 'p1', apply: (inp) => { applied.push(inp); return TR.apply(rs, Object.assign({ side: 'p1' }, inp)); }, toast: t => toasts.push(t),
    lang: () => o.lang || 'ru', root, box: root, stage: root, paused: () => false, Recognition: R };
  V.attach(api);
  const r = R.made[0]; r.onstart();
  return { dom, rs, applied, toasts, root, r, q: s => root.querySelector(s), done() { V.detach(); dom.restore(); delete global.localStorage; } };
}
const tick = (ms) => new Promise(res => setTimeout(res, ms || 0));

T('voice-ai 7: the recognizer — a confident interim runs at once without Claude; an unsure phrase waits, shows «думаю…», runs Claude\'s actions with its `say` caption', async () => {
  let release;
  const P = fake({ 'пусть лучники справа прикроют центр': () => new Promise(res => { release = () => res({ actions: [{ cmd: 'help', lane: 'R', type: 'archer', to: 'C' }], say: 'Лучники прикрывают центр' }); }) });
  AI.setProvider(P); AI.reset();
  const M = stage();
  try {
    M.r.onresult(result([[['правый фланг встать'], false]]));
    assert.equal(M.applied.length, 1); assert.equal(M.applied[0].kind, 'flank'); assert.equal(P.calls.length, 0, 'no call for a confident phrase');
    M.r.onresult(result([[['правый фланг встать'], true]]));
    assert.equal(M.applied.length, 1); assert.equal(P.calls.length, 0);
    // the unsure phrase: the interim waits (no order, no call)
    M.r.onresult(result([[['правый фланг встать'], true], [['пусть лучники справа'], false]], 1));
    M.r.onresult(result([[['правый фланг встать'], true], [['пусть лучники справа прикроют'], false]], 1));
    assert.equal(M.applied.length, 1); assert.equal(P.calls.length, 0);
    // the final → one call; thinking on the mic + caption
    M.r.onresult(result([[['правый фланг встать'], true], [['пусть лучники справа прикроют центр'], true]], 1));
    assert.equal(P.calls.length, 1);
    assert.equal(M.q('[data-testid="vc-mic"]').getAttribute('data-ai'), 'thinking'); assert.equal(V.thinking(), true);
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'думаю…');
    assert.ok(P.calls[0].prompt.includes('"правый фланг встать" -> [{"cmd":"hold","lane":"R"}]'), 'the local order is in the history');
    release(); await tick(5);
    assert.equal(M.q('[data-testid="vc-mic"]').getAttribute('data-ai'), ''); assert.equal(V.thinking(), false);
    assert.equal(M.applied.length, 2); assert.equal(M.applied[1].kind, 'order');
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Лучники прикрывают центр');
    assert.deepEqual(AI.history().map(h => h.said), ['правый фланг встать', 'пусть лучники справа прикроют центр']);
    // a clarify: shown as a miss caption + toast, nothing applied
    AI.setProvider(fake({ 'ну это самое туда': { actions: [], clarify: 'Какой фланг?' } }));
    M.r.onresult(result([[['a'], true], [['b'], true], [['ну это самое туда'], true]], 2));
    await tick(5);
    assert.equal(M.applied.length, 2); assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Какой фланг?'); assert.ok(M.toasts.includes('Какой фланг?'));
  } finally { M.done(); }
});

T('voice-ai 8: the recognizer — Claude unavailable / refused / slow → the keyword result runs (or «Приказ не понят»); not_granted stops calling', async () => {
  const M = stage();
  try {
    // timeout → the keyword parse of the final words
    AI.setProvider(() => new Promise(() => {})); AI.reset();
    const t0 = AI.opts.timeoutMs; AI.opts.timeoutMs = 30;
    try {
      M.r.onresult(result([[['send the horses to help the middle'], true]]));
      assert.equal(M.applied.length, 0);
      await tick(60);
      assert.ok(M.applied.length >= 1, 'the keyword help ran'); assert.ok(M.applied.every(i => i.kind === 'order'));
    } finally { AI.opts.timeoutMs = t0; }
    // not_granted → the keyword path now, and no further calls
    let n = 0; AI.setProvider(() => { n++; return Promise.reject({ code: 'not_granted' }); });
    const before = M.applied.length;
    M.r.onresult(result([[['x'], true], [['лучники справа, жахните огнём по пушкам'], true]], 1));
    await tick(5);
    assert.equal(n, 1); assert.ok(M.applied.length > before, 'the keyword bombard ran');
    M.r.onresult(result([[['x'], true], [['y'], true], [['конница обходи слева'], true]], 2));
    await tick(5);
    assert.equal(n, 1, 'off for this view');
    // nothing understood by anyone → «Приказ не понят»
    AI.setProvider(fake({ 'ну это самое как его': { actions: [{ cmd: 'dance' }] } }));
    M.r.onresult(result([[['x'], true], [['y'], true], [['z'], true], [['ну это самое как его'], true]], 3));
    await tick(5);
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Приказ не понят');
    // chatter the open mic heard: Claude answers no actions → no order, no «not understood» noise
    AI.setProvider(fake({ 'слушай а что у нас на ужин сегодня': { actions: [] } }));
    const k = M.applied.length;
    M.r.onresult(result([[['x'], true], [['y'], true], [['z'], true], [['w'], true], [['слушай а что у нас на ужин сегодня'], true]], 4));
    await tick(5);
    assert.equal(M.applied.length, k); assert.notEqual(M.q('[data-testid="vc-cap"]').textContent, 'Приказ не понят');
    assert.notEqual(M.q('[data-testid="vc-cap"]').getAttribute('data-kind'), 'think');
  } finally { M.done(); }
});

T('voice-ai 9: hold-to-talk — an unsure phrase said while a flank is held goes to Claude with HELD FLANK in the prompt; a confident one runs locally', async () => {
  const P = fake({ 'прикройте соседей': (req) => { assert.ok(req.prompt.includes('HELD FLANK: L')); return Promise.resolve({ actions: [{ cmd: 'help', lane: 'L', to: 'C' }], say: 'Левый фланг на помощь' }); } });
  AI.setProvider(P); AI.reset();
  const M = stage();
  try {
    V.holdStart('L');
    M.r.onresult(result([[['прикройте соседей'], true]]));
    assert.equal(P.calls.length, 0, 'nothing runs while held');
    V.holdEnd('L');
    assert.equal(P.calls.length, 1);
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Левый фланг: думаю…');
    await tick(5);
    assert.ok(M.applied.length >= 1 && M.applied.every(i => i.kind === 'order'));
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Левый фланг на помощь');
    // a confident phrase on the held flank: local, at once
    const n = M.applied.length;
    V.holdStart('R');
    M.r.onresult(result([[['x'], true], [['стоять'], true]], 1));
    V.holdEnd('R');
    assert.equal(P.calls.length, 1); assert.equal(M.applied.length, n + 1); assert.deepEqual(M.applied[n], { kind: 'flank', lane: 'R', cmd: 'hold' });
    // an unsure partial at the release waits for its final words (holdWaitMs), then asks once
    const P2 = fake({ 'центр, ну это, подсобите правым': { actions: [{ cmd: 'help', lane: 'C', to: 'R' }], say: 'ok' } });
    AI.setProvider(P2);
    V.holdStart('C');
    M.r.onresult(result([[['x'], true], [['y'], true], [['центр, ну это'], false]], 2));
    V.holdEnd('C');
    assert.equal(P2.calls.length, 0, 'the unsure partial waits');
    M.r.onresult(result([[['x'], true], [['y'], true], [['центр, ну это, подсобите правым'], true]], 2));
    await tick(5);
    assert.equal(P2.calls.length, 1); assert.ok(P2.calls[0].prompt.includes('HELD FLANK: C'));
    // no final at all: after holdWaitMs the partial goes out once
    const P3 = fake({ 'правые, ну это': { actions: [{ cmd: 'hold', lane: 'R' }], say: 'ok' } });
    AI.setProvider(P3);
    const hw = AI.opts.holdWaitMs; AI.opts.holdWaitMs = 20;
    try {
      V.holdStart('R');
      M.r.onresult(result([[['x'], true], [['y'], true], [['z'], true], [['правые, ну это'], false]], 3));
      V.holdEnd('R');
      assert.equal(P3.calls.length, 0);
      await tick(40);
      assert.equal(P3.calls.length, 1);
      // an unsure partial that becomes a confident one before the wait ends: local, and no call afterwards
      const P4 = fake({}); AI.setProvider(P4);
      const m = M.applied.length;
      V.holdStart('L');
      M.r.onresult(result([[['x'], true], [['y'], true], [['z'], true], [['w'], true], [['левые ну'], false]], 4));
      V.holdEnd('L');
      M.r.onresult(result([[['x'], true], [['y'], true], [['z'], true], [['w'], true], [['левые ну стоять'], false]], 4));
      await tick(40);
      assert.equal(P4.calls.length, 0); assert.deepEqual(M.applied.slice(m), [{ kind: 'flank', lane: 'L', cmd: 'hold' }]);
    } finally { AI.opts.holdWaitMs = hw; }
  } finally { M.done(); }
});

/* ---------------------------------------------------------------- 7. wiring */
T('voice-ai 10: wiring — index.html loads js/voice-ai.js right after js/voice.js (the build reads that list); new i18n keys RU + EN, RU without Latin; no emoji; voice.js changes stay a hook', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<script defer data-late src="js\/voice\.js"><\/script>\n<script defer data-late src="js\/voice-ai\.js"><\/script>/);
  const I = BASE.i18n;
  for (const k of ['vc.ai.think', 'vc.ai.miss']) {
    assert.ok(I.DICT.en[k], 'EN ' + k); assert.ok(I.DICT.ru[k], 'RU ' + k);
    assert.ok(!/[A-Za-z]/.test(I.DICT.ru[k]), 'RU without Latin: ' + k);
  }
  const src = fs.readFileSync(path.join(ROOT, 'js/voice-ai.js'), 'utf8');
  assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(src), 'no emoji');
  assert.ok(/modelTier: req\.tier \|\| 'quick', cache: false, signal: req\.signal/.test(src), 'quick tier, no cache, abortable');
  assert.ok(/window\.claude\.use\('sample'\)|w\.claude\.use\('sample'\)/.test(src));
  assert.ok(/SERVER CONTRACT/.test(src), 'the server contract is documented');
  const vs = fs.readFileSync(path.join(ROOT, 'js/voice.js'), 'utf8');
  assert.ok((vs.match(/AI\(\)/g) || []).length <= 8, 'voice.js only routes');
  const css = fs.readFileSync(path.join(ROOT, 'css/voice.css'), 'utf8');
  assert.ok(css.includes('[data-ai="thinking"]'));
});
