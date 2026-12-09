'use strict';
/* V9 «Экономика и командование» (OWNER-FIX-2 ADDENDUM 29) — voice orders drive the V9 controls: merge («объедини лучников и
   копейщиков»), release («отпусти»), the reinforcement toggles («выключи / включи гренадеров»), the areas («держи / захвати
   деревню», «лучники в засаду»), the group drop / spawn point («высади конницу справа») — and never a manual buy (the engine
   refuses it under V9: 'auto'). Before V9 (cfg.v9 false) the old paths stay: a group, a stop, an elixir buy. The free-form layer
   (js/voice-ai.js) knows the same actions: schema, V9 STATE (resources, income, toggles, areas — no elixir, no cards), toIntent. */
const test = require('node:test');
const assert = require('node:assert/strict');
const BASE = require('./load.js');
const TR = BASE.treasure;
global.BC = BASE;
const V = require('../js/voice.js').voice;
const AI = require('../js/voice-ai.js').voiceAI;
AI.bind({ voice: V, treasure: TR, data: BASE.data });
const X = () => require('../js/data.js').data.TREASURE_V8;

/** the real-time game the screen plays, V9 per match (cfg.v9); dep = still in the deployment */
function battle(dep, v9) {
  const rs = TR.create({ seed: 7, rt: true, v9: v9 !== false, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: true });
  if (dep) return rs;
  TR.autoDeploy(rs, 'p1'); TR.autoDeploy(rs, 'p2');
  assert.ok(TR.apply(rs, { kind: 'begin' }).ok);
  for (let i = 0; i < 60; i++) TR.apply(rs, { kind: 'tick', ms: X().TIME.stepMs });
  return rs;
}
const lang = (t) => /[a-z]/i.test(t) ? 'en' : 'ru';
const parse = (rs, t) => V.parse(t, lang(t), { names: V.namesOf(rs, 'p1') }) || [];
const brief = (L) => L.map(i => [i.cmd, i.scope, i.target || null].concat(i.cmd === 'auto' ? [i.on] : []));
/** say a phrase: parse, plan, apply every input (each must pass); → { its, plans, kinds } */
function say(rs, t) {
  const its = parse(rs, t), plans = [], kinds = [];
  assert.ok(its.length, '«' + t + '» parses');
  for (const it of its) {
    const p = V.plan(rs, 'p1', it, TR);
    plans.push(p);
    for (const inp of p.inputs) {
      const r = TR.apply(rs, Object.assign({ side: 'p1' }, inp));
      assert.ok(r.ok, t + ': ' + JSON.stringify(inp) + ' → ' + r.why);
      kinds.push(inp.kind);
    }
  }
  return { its, plans, kinds };
}

test('V9 voice 1: the parser — merge, release, the toggles, the areas, the group drop (RU and EN)', () => {
  const rs = battle(false);
  const CASES = [
    ['объедини лучников и копейщиков', [['merge', { types: ['archer', 'foot'] }, null]]],
    ['соедините пехоту и конницу', [['merge', { types: ['foot', 'horse'] }, null]]],
    ['левый фланг, объединиться', [['merge', { lane: 'L' }, null]]],
    ['держи деревню', [['hold', { all: true }, { kind: 'village' }]]],
    ['держи рисовое поле', [['hold', { all: true }, { kind: 'rice' }]]],
    ['отпусти', [['release', { all: true }, null]]],
    ['захвати деревню', [['occupy', { all: true }, { kind: 'village' }]]],
    ['захвати вражескую деревню', [['occupy', { all: true }, { kind: 'village', foe: true }]]],
    ['лучники в засаду', [['occupy', { type: 'archer' }, { kind: 'forest' }]]],
    ['все в атаку', [['attack', { all: true }, null]]],
    ['выключи гренадеров', [['auto', { type: 'grenadier' }, null, false]]],
    ['включи гренадеров', [['auto', { type: 'grenadier' }, null, true]]],
    ['хватит гренадеров', [['auto', { type: 'grenadier' }, null, false]]],
    ['высади конницу справа', [['deploy', { type: 'horse' }, { kind: 'lane', lane: 'R' }]]],
    ['merge the archers and spearmen', [['merge', { types: ['archer', 'foot'] }, null]]],
    ['hold the village', [['hold', { all: true }, { kind: 'village' }]]],
    ['release', [['release', { all: true }, null]]],
    ['turn off the grenadiers', [['auto', { type: 'grenadier' }, null, false]]],
    ['pause the grenadiers', [['auto', { type: 'grenadier' }, null, false]]]
  ];
  for (const [t, want] of CASES) {
    const got = brief(parse(rs, t));
    // only the fields the case names (a parser may add the words / the count)
    assert.equal(got.length, want.length, t + ': ' + JSON.stringify(got));
    want.forEach((w, i) => { w.forEach((f, k) => assert.deepEqual(got[i][k], f, t + ' [' + k + ']: ' + JSON.stringify(got[i]))); });
  }
});

test('V9 voice 2: merge / release / toggles / areas become the V9 inputs and apply; nothing is ever a buy', () => {
  let rs = battle(false);
  assert.equal(TR.v9on(rs), true);
  // «объедини лучников и копейщиков» → one merge of every mobile archer and spearman
  let r = say(rs, 'объедини лучников и копейщиков');
  assert.deepEqual(r.kinds, ['merge']);
  const ids = r.plans[0].inputs[0].ids;
  assert.ok(ids.length >= 2 && ids.every(id => ['archer', 'foot'].includes(TR.unit(rs, id).type)), 'archers and spearmen');
  assert.ok(TR.groupInfo(rs, 'p1').length >= 1, 'a group exists');
  // «отпусти» → release
  r = say(rs, 'отпусти');
  assert.deepEqual(r.kinds, ['release']);
  // «выключи / включи гренадеров» → auto toggles
  r = say(rs, 'выключи гренадеров');
  assert.deepEqual(r.kinds, ['auto']);
  assert.equal(rs.spawnAuto.p1.grenadier, false);
  r = say(rs, 'включи гренадеров');
  assert.equal(rs.spawnAuto.p1.grenadier, true);
  r = say(rs, 'выключи всех');
  assert.deepEqual(r.kinds, ['auto', 'auto', 'auto', 'auto', 'auto']);
  assert.ok(Object.values(rs.spawnAuto.p1).every(v => v === false));
  // «держи деревню» / «захвати вражескую деревню» → a stay order into the area for a few figures (not the whole army)
  rs = battle(false);
  r = say(rs, 'держи деревню');
  assert.deepEqual(r.kinds, ['order']);
  let inp = r.plans[0].inputs[0], a = TR.area(rs, 'village:p1');
  assert.equal(inp.stay, true);
  assert.ok(inp.ids.length >= 1 && inp.ids.length <= 3, 'a few figures');
  assert.deepEqual(inp.to, { x: Math.round(a.x), y: Math.round(a.y) }, '«держи» = our own village');
  // «захвати деревню» while ours is still ours → the enemy's; once the enemy holds ours → ours back
  assert.equal(V.plan(rs, 'p1', parse(rs, 'захвати деревню')[0], TR).area, 'village:p2');
  const lost = TR.clone(rs); TR.area(lost, 'village:p1').owner = 'p2';
  assert.equal(V.plan(lost, 'p1', parse(lost, 'захвати деревню')[0], TR).area, 'village:p1');
  r = say(rs, 'захвати вражескую деревню');
  inp = r.plans[0].inputs[0]; a = TR.area(rs, 'village:p2');
  assert.deepEqual(inp.to, { x: Math.round(a.x), y: Math.round(a.y) }, 'the enemy village');
  assert.equal(r.plans[0].area, 'village:p2');
  // «лучники в засаду» → the own forest, archers only
  r = say(rs, 'лучники в засаду');
  inp = r.plans[0].inputs[0];
  assert.equal(r.plans[0].area, 'forest:p1');
  assert.ok(inp.ids.every(id => TR.unit(rs, id).type === 'archer'));
  // «высади конницу справа» in battle → the spawn point moves (dropGroup), no buy
  r = say(rs, 'высади конницу справа');
  assert.deepEqual(r.kinds, ['dropGroup']);
  assert.equal(TR.laneOf(rs.spawn.p1.horse.x), 'R');
  // «купи конницу» under V9: still a spawn-point move, never a buy
  r = say(rs, 'купи двух лучников налево');
  assert.ok(r.kinds.length && r.kinds.every(k => k === 'dropGroup'), JSON.stringify(r.kinds));
  // «все в атаку» keeps working
  r = say(rs, 'все в атаку');
  assert.ok(r.kinds.length >= 1);
  // no phrase plans a buy under V9
  for (const t of ['высади конницу справа', 'двух копейщиков на левый', 'лучника в центр', 'deploy cavalry on the right', 'buy two archers']) {
    for (const it of parse(rs, t)) V.plan(rs, 'p1', it, TR).inputs.forEach(i => assert.notEqual(i.kind, 'buy', t));
  }
});

test('V9 voice 3: the deployment — «высади конницу справа» drops the whole hand group on the right (no buy)', () => {
  const rs = battle(true);
  assert.equal(rs.phase, 'deploy');
  const r = say(rs, 'высади конницу справа');
  assert.deepEqual(r.kinds, ['dropGroup']);
  const horses = rs.units.filter(u => u.side === 'p1' && u.type === 'horse');
  assert.ok(horses.length && horses.every(u => u.placed !== false && TR.laneOf(u.x) === 'R'), 'every horse on the right');
  // execute() hands a group drop to the screen's own drop (the whoosh) when the screen offers one
  const rs2 = battle(true), seen = [];
  const it = parse(rs2, 'лучников налево')[0];
  const p = V.execute({ rs: () => rs2, side: 'p1', TR, apply: (i) => TR.apply(rs2, Object.assign({ side: 'p1' }, i)),
    dropGroup: (t, x, y) => { seen.push([t, TR.laneOf(x)]); return TR.apply(rs2, { kind: 'dropGroup', side: 'p1', type: t, x, y }); } }, it);
  assert.equal(p.applied, 1);
  assert.deepEqual(seen, [['archer', 'L']]);
  // a toggle works in the deployment too
  assert.deepEqual(say(rs2, 'выключи пушки').kinds, ['auto']);
  assert.equal(rs2.spawnAuto.p1.cannon, false);
});

test('V9 voice 4: V9 off — the old paths: merge = group, release = stop, deploy = an elixir buy, areas / toggles = nothing', () => {
  const rs = battle(false, false);
  assert.equal(TR.v9on(rs), false);
  let r = say(rs, 'объедини лучников и копейщиков');
  assert.ok(r.kinds.every(k => k !== 'merge'), JSON.stringify(r.kinds));
  r = say(rs, 'отпусти');
  assert.ok(r.kinds.every(k => k === 'stop'), JSON.stringify(r.kinds));
  rs.elixir.p1 = 10;
  r = say(rs, 'двух копейщиков на левый');
  assert.ok(r.kinds.length && r.kinds.every(k => k === 'buy'), 'elixir buys: ' + JSON.stringify(r.kinds));
  for (const t of ['держи деревню', 'выключи гренадеров']) {
    const its = parse(rs, t);
    its.forEach(it => assert.equal(V.plan(rs, 'p1', it, TR).inputs.length, 0, t));
  }
});

test('V9 voice 5: the free-form layer — V9 actions in the schema, the V9 STATE, toIntent / validate / history', () => {
  const rs = battle(false);
  const pr = AI.prompt('объедини лучников и копейщиков', 'ru', rs, 'p1', {});
  ['"cmd":"merge"', '"cmd":"release"', '"cmd":"auto"', '"village"', 'STATE.v9', 'NO buying'].forEach(k => assert.ok(pr.includes(k), 'prompt has ' + k));
  const st = AI.context(rs, 'p1', {});
  assert.equal(st.v9, true);
  assert.ok(st.res && st.res.gold != null && st.income && st.income.elixir > 0 && st.auto && st.auto.foot === true, 'gold, income, toggles');
  assert.ok(Array.isArray(st.areas) && st.areas.length === 6 && st.areas.some(a => a.kind === 'village' && a.half === 'ours' && a.owner === 'me'), JSON.stringify(st.areas));
  assert.ok(st.elixir != null, 'the elixir (the hybrid economy: it auto-spawns the regulars)');
  assert.equal(st.cards, undefined, 'no cards to buy under V9');
  assert.ok(st.costs && /elixir/.test(st.costs.foot) && /gold/.test(st.costs.cannon), JSON.stringify(st.costs));
  assert.ok(pr.length < 10000, 'compact (' + pr.length + ')');
  // toIntent
  assert.deepEqual(AI.toIntent({ cmd: 'merge', types: ['archer', 'foot'] }), { cmd: 'merge', scope: { types: ['archer', 'foot'] } });
  assert.deepEqual(AI.toIntent({ cmd: 'auto', type: 'grenadier', on: false }), { cmd: 'auto', on: false, scope: { type: 'grenadier' } });
  assert.deepEqual(AI.toIntent({ cmd: 'auto', on: true }), { cmd: 'auto', on: true, scope: { all: true } });
  assert.deepEqual(AI.toIntent({ cmd: 'release' }), { cmd: 'release', scope: { all: true } });
  assert.deepEqual(AI.toIntent({ cmd: 'storm', target: 'village', foe: true }), { cmd: 'occupy', scope: { all: true }, target: { kind: 'village', foe: true } });
  assert.deepEqual(AI.toIntent({ cmd: 'merge', types: ['dragon'] }), { bad: 'type' });
  // validate: every V9 action passes the dry run on a V9 match
  const v = AI.validate({ actions: [{ cmd: 'merge', types: ['archer', 'foot'] }, { cmd: 'auto', type: 'grenadier', on: false }, { cmd: 'hold', target: 'village' },
    { cmd: 'release', lane: 'L' }, { cmd: 'deploy', type: 'horse', to: 'R' }], say: 'Есть' }, rs, 'p1', TR, {});
  assert.equal(v.intents.length, 5, JSON.stringify(v.dropped));
  v.intents.forEach(it => V.plan(rs, 'p1', it, TR).inputs.forEach(i => assert.notEqual(i.kind, 'buy')));
  // history: the schema's own fields
  assert.deepEqual(AI.actionOf({ cmd: 'auto', on: false, scope: { type: 'grenadier' } }), { cmd: 'auto', type: 'grenadier', on: false });
  assert.deepEqual(AI.actionOf({ cmd: 'merge', scope: { types: ['archer', 'foot'] } }), { cmd: 'merge', types: ['archer', 'foot'] });
  assert.deepEqual(AI.actionOf({ cmd: 'occupy', scope: { all: true }, target: { kind: 'village', foe: true } }), { cmd: 'occupy', lane: 'all', target: 'village', foe: true });
  // V9 off: the old STATE (elixir, cards)
  const old = battle(false, false), so = AI.context(old, 'p1', {});
  assert.equal(so.v9, undefined);
  assert.ok(so.elixir != null && so.cards, 'elixir and cards before V9');
});

test('V9 voice 6: the captions — RU words for the new orders and areas have no Latin letters', () => {
  const I = BASE.i18n;
  const keys = ['vc.cmd.merge', 'vc.cmd.release', 'vc.cmd.autoOn', 'vc.cmd.autoOff', 'vc.tgt.village', 'vc.tgt.rice', 'vc.tgt.forest', 'vc.tgt.foeOf', 'vc.tgt.ownOf', 'vc.v9.noBuy'];
  keys.forEach(k => {
    assert.ok(I.DICT.en[k], 'EN ' + k); assert.ok(I.DICT.ru[k], 'RU ' + k);
    assert.ok(!/[A-Za-z]/.test(I.DICT.ru[k]), 'RU without Latin: ' + k + ' = ' + I.DICT.ru[k]);
  });
  const rs = battle(false);
  const lbl = V.plan(rs, 'p1', parse(rs, 'объедини лучников и копейщиков')[0], TR).label;
  assert.ok(typeof lbl === 'string' && lbl.length, 'label');
});
