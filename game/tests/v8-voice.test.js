/* BASH BATTLE voice commands (js/voice.js, OWNER-FIX-2 ADDENDUM 25 / 25b): the RU + EN parser (morphology, several orders in one
 * phrase, hero names, targets, chatter → null), the executor (intents → the current engine inputs on a real deployed rs, the flank
 * command when the engine has one), the interim / final dedupe, and the UI states with a fake SpeechRecognition over the tiny DOM
 * shim (tests/dom-shim.js); finally the hook inside the real battle screen (js/ui-treasure.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const BASE = require('./load.js');
const SHIM = require('./dom-shim.js');
const TR = BASE.treasure;
const ROOT = path.join(__dirname, '..');
global.BC = BASE;
const V = require('../js/voice.js').voice;

function battle(seed, armies) {
  const rs = TR.create({ seed: seed || 7, armies: armies || { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: true });
  TR.autoDeploy(rs, 'p1'); TR.autoDeploy(rs, 'p2');
  const r = TR.apply(rs, { kind: 'begin' }); assert.ok(r.ok, 'battle begins');
  return rs;
}
const RS = battle();
const CTX = { names: V.namesOf(RS, 'p1') };
// the emulation path (an engine without the JUDGE §2.2 flank input): check() answers 'input' for { kind: 'flank' }, no helpers
const EMU = Object.assign({}, TR, { flankOf: undefined, FLANK_CMDS: undefined,
  check(r0, inp) { if (inp && inp.kind === 'flank') return 'input'; return TR.check(r0, inp); } });
const brief = (list) => list && list.map(i => [i.cmd, i.scope, i.target || null]);

/* ---------------------------------------------------------------- 1. parser */
// [phrase, lang, expected [[cmd, scope, target]] | null]
const CASES = [
  // RU: flanks + verbs, morphology
  ['правый фланг встать', 'ru', [['hold', { lane: 'R' }, null]]],
  ['Правый фланг, стоять!', 'ru', [['hold', { lane: 'R' }, null]]],
  ['левый фланг держать линию', 'ru', [['hold', { lane: 'L' }, null]]],
  ['левого фланга держи', 'ru', [['hold', { lane: 'L' }, null]]],
  ['слева стой', 'ru', [['hold', { lane: 'L' }, null]]],
  ['левый фланг атаковать', 'ru', [['attack', { lane: 'L' }, null]]],
  ['центр в атаку', 'ru', [['attack', { lane: 'C' }, null]]],
  ['центральный атакуйте', 'ru', [['attack', { lane: 'C' }, null]]],
  ['середина атака', 'ru', [['attack', { lane: 'C' }, null]]],
  ['справа вперёд', 'ru', [['advance', { lane: 'R' }, null]]],
  ['вперед', 'ru', [['advance', { all: true }, null]]],
  // RU: types (all their forms)
  ['лучники огонь', 'ru', [['bombard', { type: 'archer' }, null]]],
  ['лучников на правом фланге в атаку', 'ru', [['attack', { lane: 'R', type: 'archer' }, null]]],
  ['лучнику слева стрелять', 'ru', [['bombard', { lane: 'L', type: 'archer' }, null]]],
  ['пехота назад', 'ru', [['retreat', { type: 'foot' }, null]]],
  ['пехотинцы отступить', 'ru', [['retreat', { type: 'foot' }, null]]],
  // ADDENDUM 26: the infantry card is «Копейщик» (EN Spearman); the old words still work
  ['копейщики назад', 'ru', [['retreat', { type: 'foot' }, null]]],
  ['копейщик стоять', 'ru', [['hold', { type: 'foot' }, null]]],
  ['копейщиков в атаку', 'ru', [['attack', { type: 'foot' }, null]]],
  ['пехотинец вперёд', 'ru', [['advance', { type: 'foot' }, null]]],
  ['spearmen hold', 'en', [['hold', { type: 'foot' }, null]]],
  ['spearman attack', 'en', [['attack', { type: 'foot' }, null]]],
  ['infantry retreat', 'en', [['retreat', { type: 'foot' }, null]]],
  ['foot hold', 'en', [['hold', { type: 'foot' }, null]]],
  ['конница справа отход', 'ru', [['retreat', { lane: 'R', type: 'horse' }, null]]],
  ['всадники в атаку', 'ru', [['attack', { type: 'horse' }, null]]],
  ['гренадер на левом фланге штурм', 'ru', [['storm', { lane: 'L', type: 'grenadier' }, null]]],
  ['пушки пли', 'ru', [['bombard', { type: 'cannon' }, null]]],
  ['все назад', 'ru', [['retreat', { all: true }, null]]],
  ['всем стоять', 'ru', [['hold', { all: true }, null]]],
  ['армия штурмуй', 'ru', [['storm', { all: true }, null]]],
  ['отмена приказа', 'ru', [['stop', { all: true }, null]]],
  // RU: targets
  ['левый лучник атакует центральную пушку', 'ru', [['attack', { lane: 'L', type: 'archer' }, { kind: 'unit', type: 'cannon', lane: 'C' }]]],
  ['пушки огонь по замку', 'ru', [['bombard', { type: 'cannon' }, { kind: 'castle' }]]],
  ['огонь по правой пушке', 'ru', [['bombard', { all: true }, { kind: 'unit', type: 'cannon', lane: 'R' }]]],
  ['взять замок', 'ru', [['storm', { all: true }, { kind: 'castle' }]]],
  ['центр, штурмуй левую крепость', 'ru', [['storm', { lane: 'C' }, { kind: 'fort', lane: 'L' }]]],
  ['всадники атакуйте генерала', 'ru', [['attack', { type: 'horse' }, { kind: 'camp' }]]],
  ['правый фланг на лагерь в атаку', 'ru', [['attack', { lane: 'R' }, { kind: 'camp' }]]],
  ['пехота бей ближайшего', 'ru', [['attack', { type: 'foot' }, { kind: 'nearest' }]]],
  // RU: several orders in one phrase
  ['левый фланг встать, правый в атаку', 'ru', [['hold', { lane: 'L' }, null], ['attack', { lane: 'R' }, null]]],
  ['левый фланг стоять а центр вперёд и правый назад', 'ru', [['hold', { lane: 'L' }, null], ['advance', { lane: 'C' }, null], ['retreat', { lane: 'R' }, null]]],
  ['пехота стоять, лучники огонь', 'ru', [['hold', { type: 'foot' }, null], ['bombard', { type: 'archer' }, null]]],
  ['в атаку, центр', 'ru', [['attack', { lane: 'C' }, null]]],
  ['левый и правый фланг держать', 'ru', [['hold', { lane: 'L' }, null], ['hold', { lane: 'R' }, null]]],
  // RU: hero names (fuzzy: Ханзо ~ Хандзо, case endings)
  ['Хаттори, атакуй центральную пушку', 'ru', [['attack', { ids: ['p1:CN-R'] }, { kind: 'unit', type: 'cannon', lane: 'C' }]]],
  ['Хаттори Ханзо огонь по замку', 'ru', [['bombard', { ids: ['p1:CN-R'] }, { kind: 'castle' }]]],
  ['Мусаси вперёд', 'ru', [['advance', { ids: ['p1:F-R'] }, null]]],
  ['Курода Камбэй стреляй', 'ru', [['bombard', { ids: ['p1:CN-L'] }, null]]],
  // EN
  ['right flank hold', 'en', [['hold', { lane: 'R' }, null]]],
  ['Left flank, stand!', 'en', [['hold', { lane: 'L' }, null]]],
  ['centre charge', 'en', [['attack', { lane: 'C' }, null]]],
  ['center attack', 'en', [['attack', { lane: 'C' }, null]]],
  ['middle advance', 'en', [['advance', { lane: 'C' }, null]]],
  ['archers fire', 'en', [['bombard', { type: 'archer' }, null]]],
  ['cannons bombard the castle', 'en', [['bombard', { type: 'cannon' }, { kind: 'castle' }]]],
  ['cavalry on the left charge', 'en', [['attack', { lane: 'L', type: 'horse' }, null]]],
  ['infantry fall back', 'en', [['retreat', { type: 'foot' }, null]]],
  ['everyone retreat', 'en', [['retreat', { all: true }, null]]],
  ['all stop', 'en', [['hold', { all: true }, null]]],
  ['grenadiers storm the castle', 'en', [['storm', { type: 'grenadier' }, { kind: 'castle' }]]],
  ['riders take the right fort', 'en', [['storm', { type: 'horse' }, { kind: 'fort', lane: 'R' }]]],
  ['shoot the general', 'en', [['bombard', { all: true }, { kind: 'camp' }]]],
  ['right flank hold, left flank attack the centre cannon', 'en', [['hold', { lane: 'R' }, null], ['attack', { lane: 'L' }, { kind: 'unit', type: 'cannon', lane: 'C' }]]],
  ['Hattori attack the left cannon', 'en', [['attack', { ids: ['p1:CN-R'] }, { kind: 'unit', type: 'cannon', lane: 'L' }]]],
  ['Hanzo fire', 'en', [['bombard', { ids: ['p1:CN-R'] }, null]]],
  // garbage → null
  ['привет как дела', 'ru', null],
  ['он стоял у окна и смотрел на улицу', 'ru', null],
  ['левый фланг', 'ru', null],
  ['hello there how are you', 'en', null],
  ['', 'en', null],
  ['the weather is nice today', 'en', null]
];

test('voice 1: the parser reads ' + CASES.length + ' RU + EN phrases (morphology, several orders, hero names, targets, chatter → null)', () => {
  assert.ok(CASES.length >= 40);
  for (const [txt, lang, exp] of CASES) assert.deepEqual(brief(V.parse(txt, lang, CTX)), exp, txt);
});

test('voice 2: parser details — spans point into the phrase, ё / case / punctuation do not matter, both tables are tried, names come from the roster', () => {
  const p = V.parse('Левый фланг встать, правый в атаку', 'ru', CTX);
  assert.equal(p.length, 2);
  assert.ok(p[0].span[0] < p[0].span[1] && p[0].span[1] <= p[1].span[0], 'the spans are in order');
  assert.equal(p[1].words, 'правый в атаку');
  assert.deepEqual(brief(V.parse('ВПЕРЁД!!!', 'ru', CTX)), brief(V.parse('вперед', 'ru', CTX)));
  assert.deepEqual(brief(V.parse('archers fire', 'ru', CTX)), [['bombard', { type: 'archer' }, null]], 'an English order heard in RU mode still works');
  const names = V.namesOf(RS, 'p1');
  assert.ok(names.some(n => n.id === 'p1:CN-R' && n.parts.indexOf('хаттори') >= 0 && n.parts.indexOf('hattori') >= 0 && n.parts.indexOf('hanzo') >= 0), 'Hattori Hanzō, RU + EN, diacritics stripped');
  assert.ok(!names.some(n => /GR-/.test(n.id)), 'grenadiers have no roster hero');
  // another army: Maurya names on p2 resolve too
  const n2 = V.namesOf(RS, 'p2');
  assert.deepEqual(brief(V.parse('Пор, в атаку', 'ru', { names: n2 })), [['attack', { ids: [n2.filter(n => n.name.en === 'Porus')[0].id] }, null]]);
  // a dead hero is no longer heard
  const rs2 = battle(); TR.unit(rs2, 'p1:CN-R').hp = 0;
  assert.equal(V.parse('Хаттори огонь', 'ru', { names: V.namesOf(rs2, 'p1') })[0].scope.all, true, 'unknown name → the order goes to everyone (no ids)');
  // the tables are plain data: one table per language
  assert.deepEqual(Object.keys(V.VOCAB).sort(), ['en', 'ru']);
  for (const l of Object.keys(V.VOCAB)) for (const k of ['verb', 'lane', 'type', 'all', 'tnoun', 'near', 'filler']) assert.ok(V.VOCAB[l][k], l + '.' + k);
});

/* ---------------------------------------------------------------- 2. executor */
function run(rs, txt, lang, G) {
  const out = [];
  for (const it of V.parse(txt, lang || 'ru', { names: V.namesOf(rs, 'p1') })) {
    const p = V.plan(rs, 'p1', it, G || TR);
    for (const inp of p.inputs) { const r = TR.apply(rs, Object.assign({ side: 'p1' }, inp)); assert.ok(r.ok, txt + ': ' + JSON.stringify(inp) + ' → ' + r.why); }
    out.push(p);
  }
  return out;
}
const lane = (u) => TR.laneOf(u.x);

test('voice 3: executor — hold = a move order onto each unit\'s own spot (the flank\'s third only); stop / advance clear orders', () => {
  const rs = battle();
  const before = {}; rs.units.forEach(u => { before[u.id] = { x: u.x, y: u.y }; });
  const [p] = run(rs, 'правый фланг встать', 'ru', EMU);
  assert.equal(p.inputs.length, 1); assert.equal(p.inputs[0].kind, 'order'); assert.ok(p.inputs[0].to && !p.inputs[0].target);
  const right = rs.units.filter(u => u.side === 'p1' && u.type !== 'gunner' && u.type !== 'cannon' && lane(u) === 'R');
  assert.ok(right.length >= 2);
  assert.deepEqual(p.ids.slice().sort(), right.map(u => u.id).sort(), 'exactly the mobile units in x 400–600');
  right.forEach(u => { assert.equal(u.order.kind, 'move'); assert.ok(Math.abs(u.order.to.x - before[u.id].x) <= 1 && Math.abs(u.order.to.y - before[u.id].y) <= 1, u.id + ' holds its own spot'); });
  rs.units.filter(u => u.side === 'p1' && lane(u) !== 'R').forEach(u => assert.equal(u.order, null, u.id + ' untouched'));
  assert.equal(p.label, 'Правый фланг: держать линию'.replace('Правый фланг', BASE.t('vc.lane.R')).replace('держать линию', BASE.t('vc.cmd.hold')));
  const [s] = run(rs, 'правый фланг отмена', 'ru', EMU);
  assert.equal(s.inputs[0].kind, 'stop'); right.forEach(u => assert.equal(u.order, null));
  const [a] = run(rs, 'вперёд', 'ru', EMU);
  assert.equal(a.inputs[0].kind, 'stop', 'advance = auto-march (clears holds)');
  // the real engine (flank layer): the same phrase is ONE flank input; the hold lives in rs.flank, no unit order
  const rs2 = battle();
  const [q] = run(rs2, 'правый фланг встать');
  assert.deepEqual(q.inputs, [{ kind: 'flank', lane: 'R', cmd: 'hold' }]);
  assert.equal(rs2.flank.p1.R.cmd, 'hold');
  rs2.units.filter(u => u.side === 'p1').forEach(u => assert.equal(u.order, null, u.id + ' no personal order'));
});

test('voice 4: executor — attack: the nearest foe in each unit\'s lane (or the named target); storm = gate:big (cannons fort:big); bombard = weapons only', () => {
  let rs = battle();
  const [a] = run(rs, 'центр в атаку', 'ru', EMU);
  assert.ok(a.inputs.length >= 1 && a.inputs.every(i => i.kind === 'order' && typeof i.target === 'string'));
  a.ids.forEach(id => { const u = TR.unit(rs, id), e = TR.unit(rs, u.order.target); assert.equal(u.order.kind, 'attack'); assert.equal(lane(u), 'C'); assert.equal(e.side, 'p2'); assert.equal(lane(e), 'C', 'a foe in the same lane'); });
  rs = battle();
  const [h] = run(rs, 'Хаттори, атакуй центральную пушку');
  assert.deepEqual(h.ids, ['p1:CN-R']);
  assert.equal(TR.unit(rs, 'p1:CN-R').order.target, 'p2:CN-R', 'no gun in the centre: the gun nearest to the middle third (ties → nearest)');
  rs = battle();
  const [l] = run(rs, 'левый лучник атакует левую пушку');
  assert.deepEqual(l.ids, ['p1:A-L']); assert.equal(TR.unit(rs, 'p1:A-L').order.target, 'p2:CN-L');
  rs = battle();
  const [st] = run(rs, 'все штурм', 'ru', EMU);
  assert.ok(st.ids.length >= 10);
  st.ids.forEach(id => { const u = TR.unit(rs, id); assert.equal(u.order.target, u.type === 'cannon' ? 'fort:big' : 'gate:big', id); });
  rs = battle();
  const [lf] = run(rs, 'взять левую крепость');
  lf.ids.forEach(id => { const u = TR.unit(rs, id); assert.ok(/:w$/.test(u.order.target), id + ' → the west fort'); });
  rs = battle();
  const [b] = run(rs, 'огонь', 'ru', EMU);
  assert.ok(b.ids.length >= 4);
  b.ids.forEach(id => { const u = TR.unit(rs, id); assert.ok(u.type === 'cannon' || u.type === 'archer', 'weapons only'); assert.equal(u.order.kind, 'attack'); assert.equal(lane(TR.unit(rs, u.order.target)), lane(u), 'the best target in its own lane'); });
  rs = battle();
  const [bc] = run(rs, 'пушки огонь по замку');
  assert.deepEqual(bc.ids.sort(), ['p1:CN-L', 'p1:CN-R']);
  bc.ids.forEach(id => assert.equal(TR.unit(rs, id).order.target, 'fort:big'));
  rs = battle();
  const [g] = run(rs, 'всадники атакуйте генерала');
  g.ids.forEach(id => assert.equal(TR.unit(rs, id).order.target, 'camp:p2'));
});

test('voice 5: executor — retreat to the own rows in the same lane; empty scope → no inputs (why none); the engine flank command is used when it exists', () => {
  let rs = battle();
  rs.units.filter(u => u.side === 'p1' && u.type === 'horse').forEach(u => { u.y = 520; });
  const [r] = run(rs, 'конница назад');
  assert.equal(r.ids.length, rs.units.filter(u => u.side === 'p1' && u.type === 'horse').length);
  assert.ok(r.ids.length >= 3);
  r.ids.forEach(id => { const u = TR.unit(rs, id); assert.equal(u.order.kind, 'move'); assert.ok(u.order.to.y <= 125, id + ' home rows'); assert.equal(TR.laneOf(u.order.to.x), lane(u), 'same lane'); });
  rs = battle();
  rs.units = rs.units.filter(u => !(u.side === 'p1' && u.type === 'grenadier'));
  const p = V.plan(rs, 'p1', V.parse('гренадеры в атаку', 'ru', CTX)[0], TR);
  assert.equal(p.inputs.length, 0); assert.equal(p.why, 'none');
  // the engine that knows { kind: 'flank', lane, cmd } (JUDGE §2.2): whole-flank scopes go through it (no target: the flank
  // command has none), typed / named ones and an attack AT a target do not (voice 15 covers the rest)
  rs = battle();
  const calls = [];
  const G = Object.assign({}, TR, { check(r0, inp) { if (inp.kind === 'flank') { calls.push(inp); return null; } return TR.check(r0, inp); } });
  const pf = V.plan(rs, 'p1', V.parse('левый фланг в атаку', 'ru', CTX)[0], G);
  assert.deepEqual(pf.inputs, [{ kind: 'flank', lane: 'L', cmd: 'attack' }]);
  assert.deepEqual(pf.flank, { lane: 'L', cmd: 'attack', engine: true });
  const pc = V.plan(rs, 'p1', V.parse('левый фланг в атаку на замок', 'ru', CTX)[0], G);
  assert.ok(pc.inputs.length && pc.inputs.every(i => i.kind !== 'flank'), 'an attack at the castle stays personal orders');
  const pt = V.plan(rs, 'p1', V.parse('лучники слева огонь', 'ru', CTX)[0], G);
  assert.ok(pt.inputs.every(i => i.kind !== 'flank'), 'a type on a flank still maps onto per-unit orders');
  const today = TR.check(rs, { kind: 'flank', side: 'p1', lane: 'L', cmd: 'hold' });
  if (today === 'input') assert.equal(V.flankOk(rs, 'p1', TR), false, 'today\'s engine has no flank command (the feature test reads why input)');
  const dep = TR.create({ seed: 7, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: true });
  if (typeof TR.flankOf !== 'function' && !TR.FLANK_CMDS) assert.equal(V.flankOk(dep, 'p1', TR), false, '«phase» during the deployment proves nothing');
});

test('voice 6: execute(api) applies the plan through api.apply (the screen\'s act) and reports what ran', () => {
  const rs = battle(), got = [];
  const api = { rs: () => rs, side: 'p1', TR: EMU, apply: (inp) => { got.push(inp); return TR.apply(rs, Object.assign({ side: 'p1' }, inp)); } };
  const p = V.execute(api, V.parse('левый фланг стоять', 'ru', CTX)[0]);
  assert.equal(got.length, 1); assert.equal(p.applied, 1);
  assert.ok(rs.units.filter(u => u.side === 'p1' && u.type !== 'cannon' && u.type !== 'gunner' && lane(u) === 'L').every(u => u.order && u.order.kind === 'move'));
  // the real engine: one flank input through the same api.apply
  const rs2 = battle(), got2 = [];
  const p2 = V.execute({ rs: () => rs2, side: 'p1', apply: (inp) => { got2.push(inp); return TR.apply(rs2, Object.assign({ side: 'p1' }, inp)); } }, V.parse('левый фланг стоять', 'ru', CTX)[0]);
  assert.equal(p2.applied, 1); assert.deepEqual(got2, [{ kind: 'flank', lane: 'L', cmd: 'hold' }]); assert.equal(rs2.flank.p1.L.cmd, 'hold');
});

/* ---------------------------------------------------------------- 3. interim / final dedupe */
test('voice 7: the tracker runs a clause on the first interim that holds it, never again on the final, upgrades it when a target arrives, and keeps result indices apart', () => {
  const tk = V.makeTracker();
  assert.deepEqual(tk.feed(0, ['левый'], false, 'ru', CTX), []);
  assert.deepEqual(tk.feed(0, ['левый фланг'], false, 'ru', CTX), []);
  let r = tk.feed(0, ['левый фланг в атаку'], false, 'ru', CTX);
  assert.deepEqual(brief(r), [['attack', { lane: 'L' }, null]], 'runs on the interim');
  assert.deepEqual(tk.feed(0, ['левый фланг в атаку'], false, 'ru', CTX), [], 'the same interim again: nothing');
  r = tk.feed(0, ['левый фланг в атаку на центральную пушку'], false, 'ru', CTX);
  assert.deepEqual(brief(r), [['attack', { lane: 'L' }, { kind: 'unit', type: 'cannon', lane: 'C' }]], 'the target arrived: an upgrade');
  r = tk.feed(0, ['левый фланг в атаку на центральную пушку, правый стоять'], false, 'ru', CTX);
  assert.deepEqual(brief(r), [['hold', { lane: 'R' }, null]], 'only the new clause');
  assert.deepEqual(tk.feed(0, ['Левый фланг в атаку на центральную пушку. Правый стоять.'], true, 'ru', CTX), [], 'the final repeats nothing');
  assert.deepEqual(brief(tk.feed(1, ['левый фланг в атаку'], true, 'ru', CTX)), [['attack', { lane: 'L' }, null]], 'a new result index is a new phrase');
  // alternatives: the first one that parses wins
  assert.deepEqual(brief(tk.feed(2, ['привет', 'центр назад'], true, 'ru', CTX)), [['retreat', { lane: 'C' }, null]]);
  tk.reset();
  assert.equal(tk.feed(0, ['левый фланг в атаку'], false, 'ru', CTX).length, 1, 'reset (a new recognition session) forgets');
  // stable: 2 → an interim clause needs two identical parses (the final always runs)
  const t2 = V.makeTracker({ stable: 2 });
  assert.equal(t2.feed(0, ['центр в атаку'], false, 'ru', CTX).length, 0);
  assert.equal(t2.feed(0, ['центр в атаку'], false, 'ru', CTX).length, 1);
  assert.equal(t2.feed(1, ['центр назад'], true, 'ru', CTX).length, 1);
});

/* ---------------------------------------------------------------- 4. UI with a fake SpeechRecognition */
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
  // list: [[transcript alts…, isFinal]]
  const results = list.map(([alts, fin]) => { const r = alts.map(t => ({ transcript: t, confidence: 0.9 })); r.isFinal = !!fin; return r; });
  return { resultIndex: idx || 0, results };
}
function stage(o) {
  o = o || {};
  const dom = SHIM.install({ width: 390, height: 844 });
  const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  if (o.pref) store['bc1.voice'] = o.pref;
  BASE.setLang(o.lang || 'ru');
  const rs = battle(), applied = [], toasts = [];
  const root = dom.document.createElement('div'); dom.document.body.appendChild(root);
  const box = dom.document.createElement('div'); root.appendChild(box);
  const st = dom.document.createElement('div'); box.appendChild(st);
  const tok = dom.document.createElement('div'); tok.className = 'tr-u'; tok.setAttribute('data-id', 'p1:A-R'); st.appendChild(tok);
  let pause = false;
  const R = o.unsupported ? null : fakeRec();
  const api = { rs: () => rs, side: 'p1', apply: (inp) => { applied.push(inp); return TR.apply(rs, Object.assign({ side: 'p1' }, inp)); }, toast: t => toasts.push(t),
    lang: () => o.lang || 'ru', root, box, stage: st, paused: () => pause, Recognition: R };
  V.attach(api);
  return { dom, rs, applied, toasts, root, box, R, store, api, tok, setPause(v) { pause = v; V._.sync(); }, q: s => root.querySelector(s),
    done() { V.detach(); dom.restore(); delete global.localStorage; } };
}

test('voice 8: UI — no SpeechRecognition → a dimmed button that explains where voice works (state unsupported); supported → a 44 px mic button on the field, off, labelled in RU', () => {
  let M = stage({ unsupported: true });
  try {
    assert.equal(V.state(), 'unsupported'); assert.ok(M.q('[data-testid="vc-cap"]'));
    const b0 = M.q('[data-testid="vc-mic"]');
    assert.ok(b0, 'the button stays, so the player can find out why voice is off');
    assert.equal(b0.getAttribute('data-state'), 'unsupported');
    V.tap();
    const sh = M.q('[data-testid="vc-sheet"]');
    assert.ok(sh && sh.getAttribute('data-kind') === 'unsupported');
    assert.ok(!M.R, 'no recognizer at all');
  } finally { M.done(); }
  M = stage();
  try {
    const b = M.q('[data-testid="vc-mic"]');
    assert.ok(b && b.parentNode.parentNode === M.box, 'inside the field box');
    assert.equal(b.getAttribute('data-state'), 'off'); assert.equal(b.getAttribute('aria-pressed'), 'false');
    assert.equal(b.getAttribute('aria-label'), 'Голосовые приказы: выключены');
    assert.equal(M.R.made.length, 0, 'nothing listens before the player agrees');
  } finally { M.done(); }
});

test('voice 9: UI — first tap opens «Голосовые приказы» with 4 examples; «Включить микрофон» starts recognition (ru-RU, continuous, interim, 3 alternatives) → listening; the choice is remembered', () => {
  const M = stage();
  try {
    M.q('[data-testid="vc-mic"]').click();
    const sh = M.q('[data-testid="vc-sheet"]');
    assert.ok(sh); assert.equal(sh.getAttribute('data-kind'), 'ask');
    assert.equal(sh.querySelector('.vc-h').textContent, 'Голосовые приказы');
    assert.equal(sh.querySelectorAll('[data-testid="vc-examples"] li').length, 4);
    const txt = sh.textContent;
    assert.ok(!/[A-Za-z]/.test(txt), 'RU sheet without Latin letters: ' + txt);
    assert.equal(M.q('[data-testid="vc-enable"]').textContent, 'Включить микрофон');
    M.q('[data-testid="vc-enable"]').click();
    assert.equal(M.q('[data-testid="vc-sheet"]'), null, 'the sheet closes');
    assert.equal(M.R.made.length, 1);
    const r = M.R.made[0];
    assert.equal(r.started, 1); assert.equal(r.lang, 'ru-RU'); assert.equal(r.continuous, true); assert.equal(r.interimResults, true); assert.equal(r.maxAlternatives, 3);
    assert.equal(V.state(), 'asking'); assert.equal(M.q('[data-testid="vc-mic"]').getAttribute('data-state'), 'asking');
    r.onstart();
    assert.equal(V.state(), 'listening'); assert.equal(M.q('[data-testid="vc-mic"]').getAttribute('data-state'), 'listening');
    assert.equal(M.store['bc1.voice'], 'on');
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Слушаю…');
    // the next tap turns it off (no sheet), and remembers that
    M.q('[data-testid="vc-mic"]').click();
    assert.equal(V.state(), 'off'); assert.equal(M.store['bc1.voice'], 'off'); assert.ok(r.aborted >= 1);
    assert.equal(M.q('[data-testid="vc-sheet"]'), null);
  } finally { M.done(); }
});

test('voice 10: UI — an interim result runs the order at once (caption + flash), the final does not repeat it, latency is logged', () => {
  const M = stage({ pref: 'on' });
  try {
    assert.equal(M.R.made.length, 1, 'remembered on → listening as soon as the battle runs');
    const r = M.R.made[0]; r.onstart();
    r.onresult(result([[['правый фланг'], false]]));
    assert.equal(M.applied.length, 0);
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'правый фланг', 'the live caption shows what is heard');
    r.onresult(result([[['правый фланг встать', 'правый фланг вставать'], false]]));
    assert.equal(M.applied.length, 1); assert.equal(M.applied[0].kind, 'flank', 'the real engine: one flank input'); assert.equal(M.rs.flank.p1.R.cmd, 'hold');
    const cap = M.q('[data-testid="vc-cap"]');
    assert.equal(cap.textContent, 'Правый фланг: держать линию'); assert.equal(cap.getAttribute('data-kind'), 'cmd');
    assert.ok(M.box.querySelector('.vc-flash.vc-lane-R'), 'the right third flashes');
    assert.ok(M.tok.classList.contains('vc-hit'), 'the commanded figure glows');
    r.onresult(result([[['Правый фланг встать.'], true]]));
    assert.equal(M.applied.length, 1, 'the final does not fire it again');
    assert.ok(V.debug.procMs >= 0 && V.debug.log.length >= 1 && V.debug.log[V.debug.log.length - 1].interim === true);
    assert.ok(V.debug.leadMs >= 0, 'how much sooner than the final');
    assert.ok(M.q('[data-testid="vc-mic"]').getAttribute('data-latency') != null);
    // a second phrase (next result index, resultIndex = 1) runs
    r.onresult(result([[['Правый фланг встать.'], true], [['центр в атаку'], false]], 1));
    assert.ok(M.applied.length >= 2);
    // an order nobody can carry out: a short miss caption, nothing applied
    M.rs.units = M.rs.units.filter(u => !(u.side === 'p1' && u.type === 'grenadier'));
    const n = M.applied.length;
    r.onresult(result([[['Правый фланг встать.'], true], [['центр в атаку'], true], [['гренадеры назад'], true]], 2));
    assert.equal(M.applied.length, n); assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Некому выполнить приказ');
  } finally { M.done(); }
});

test('voice 11: UI — denied permission → denied state + the how-to-allow sheet; paused (menu / hidden / over) stops listening and restarts after; auto-restart on end; key V toggles', async () => {
  let M = stage();
  try {
    M.q('[data-testid="vc-mic"]').click(); M.q('[data-testid="vc-enable"]').click();
    M.R.made[0].onerror({ error: 'not-allowed' });
    assert.equal(V.state(), 'denied');
    const sh = M.q('[data-testid="vc-sheet"]'); assert.ok(sh); assert.equal(sh.getAttribute('data-kind'), 'denied');
    assert.equal(sh.querySelector('.vc-h').textContent, 'Микрофон запрещён');
    M.q('[data-testid="vc-denied-ok"]').click(); assert.equal(M.q('[data-testid="vc-sheet"]'), null);
    M.q('[data-testid="vc-mic"]').click(); assert.ok(M.q('[data-testid="vc-sheet"][data-kind="denied"]'), 'a tap while denied explains again');
  } finally { M.done(); }
  M = stage({ pref: 'on' });
  try {
    const r = M.R.made[0]; r.onstart();
    M.setPause(true);
    assert.ok(r.aborted >= 1, 'stops under the menu / when hidden / when over');
    assert.equal(M.q('[data-testid="vc-mic"]').getAttribute('data-state'), 'paused');
    M.setPause(false);
    assert.equal(M.R.made.length, 2, 'starts again when the battle resumes');
    // the browser ends a session (silence, a network blip): restarted while enabled
    const r2 = M.R.made[1]; r2.onstart(); r2.onend();
    await new Promise(res => setTimeout(res, 250));
    assert.equal(M.R.made.length, 3, 'auto-restart after end');
    // key V (desktop): off, then on again (already agreed → no sheet)
    M.dom.document.dispatchEvent({ type: 'keydown', key: 'v', preventDefault() {} });
    assert.equal(V.state(), 'off');
    M.dom.document.dispatchEvent({ type: 'keydown', key: 'V', preventDefault() {} });
    assert.equal(V.enabled(), true); assert.equal(M.R.made.length, 4);
    assert.equal(M.q('[data-testid="vc-sheet"]'), null, 'no sheet once agreed');
  } finally { M.done(); }
});

test('voice 12: UI — English: en-US, an English sheet, an English caption; detach removes everything', () => {
  const M = stage({ lang: 'en' });
  try {
    M.q('[data-testid="vc-mic"]').click();
    assert.equal(M.q('[data-testid="vc-sheet"] .vc-h').textContent, 'Voice orders');
    M.q('[data-testid="vc-enable"]').click();
    const r = M.R.made[0]; assert.equal(r.lang, 'en-US'); r.onstart();
    r.onresult(result([[['left flank hold'], false]]));
    assert.equal(M.q('[data-testid="vc-cap"]').textContent, 'Left flank: hold the line');
    V.detach();
    assert.equal(M.q('[data-testid="vc"]'), null); assert.equal(V.state(), 'detached'); assert.ok(r.aborted >= 1);
  } finally { M.done(); }
});

/* ---------------------------------------------------------------- 5. the hook in the battle screen + wiring */
function fresh(file, key, BCns) {
  const p = require.resolve(path.join(ROOT, file)), keep = require.cache[p], gWas = global.BC;
  delete require.cache[p]; global.BC = BCns;
  try { return require(p)[key]; } finally {
    if (keep) require.cache[p] = keep; else delete require.cache[p];
    if (gWas === undefined) delete global.BC; else global.BC = gWas;
  }
}
test('voice 13: the battle screen mounts the mic on its field (BC.voice.attach), a spoken order reaches the engine through act(), unmount detaches', () => {
  const dom = SHIM.install({ width: 390, height: 844 });
  const log = { toasts: [] };
  const G = Object.assign({}, BASE);
  G.art8 = require(path.join(ROOT, 'js/art-treasure.js')).art8;
  G.lines = require(path.join(ROOT, 'js/data-lines.js')).lines;
  G.app = { settings: {}, progress: { hints: { treasureHowto2: true, treasureHowto: true } }, sound() {}, haptic() {}, toast(t) { log.toasts.push(t); },
    reducedMotion: () => true, speed: () => 'instant', saveProgress() {}, go() {} };
  G.ui = { h: SHIM.h, T: (k, v) => { BASE.setLang('ru'); return BASE.t(k, v); }, lang: () => 'ru', icon: () => SHIM.h('i') };
  G.match = { finishTreasure() {} };
  const Rec = fakeRec();
  dom.window.webkitSpeechRecognition = Rec; global.window.webkitSpeechRecognition = Rec;
  G.voice = fresh('js/voice.js', 'voice', G);
  const UI = fresh('js/ui-treasure.js', 'treasureui', G);
  const X = UI._;
  let t = 1000; X.setClock(() => t);
  const store = { 'bc1.voice': 'on' }; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const rs = TR.create({ seed: 7, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], deployPhase: true });
  TR.autoDeploy(rs, 'p1'); TR.autoDeploy(rs, 'p2'); TR.apply(rs, { kind: 'begin' });
  const el = dom.document.createElement('div'); dom.document.body.appendChild(el);
  try {
    UI.screen.mount(el, { rs, meta: { opponent: 'veteran' } });
    const S = X.S();
    const mic = el.querySelector('[data-testid="vc-mic"]');
    assert.ok(mic, 'the mic button');
    assert.ok(S.top.contains(mic) && !S.box.contains(mic), 'in the top bar (beside ☰), off the field: it covered enemy figures');
    assert.ok(mic.classList.contains('vc-mic-bar'));
    const kids = S.top.children, at = kids.indexOf(S.micSlot);
    assert.ok(mic.parentNode === S.micSlot && at >= 0 && at <= 1 && kids[at + 1] === S.gen.p1.el, 'first in the bar, right after the menu button (when there is one)');
    assert.equal(G.voice.state(), 'asking', 'remembered on → listening starts with the live battle');
    const r = Rec.made[Rec.made.length - 1]; r.onstart();
    r.onresult(result([[['левый фланг стоять'], false]]));
    assert.equal(S.rs.flank.p1.L.cmd, 'hold', 'the left flank holds (through act → ENG.input → the engine flank command)');
    UI.screen.unmount();
    assert.equal(el.querySelector('[data-testid="vc"]'), null); assert.equal(G.voice.state(), 'detached');
  } finally { try { UI.screen.unmount(); } catch (e) { /* done */ } X.setClock(null); delete global.localStorage; dom.restore(); }
});

test('voice 14: wiring — index.html loads css/voice.css and js/voice.js (after ui-treasure.js); the hook in ui-treasure.js stays tiny; every vc.* key in EN + RU, RU without Latin letters', () => {
  const fs = require('fs');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<link rel="stylesheet" href="css\/voice\.css">/);
  assert.match(html, /<script defer data-late src="js\/voice\.js"><\/script>/);
  assert.ok(html.indexOf('js/ui-treasure.js') < html.indexOf('js/voice.js'));
  const ui = fs.readFileSync(path.join(ROOT, 'js/ui-treasure.js'), 'utf8');
  const hook = ui.split('\n').filter(l => /BC\.voice/.test(l));
  assert.ok(hook.length >= 2 && hook.length <= 5, 'attach + detach + the shared flank emulation only');
  assert.ok(/BC\.voice\.flankPlan\(/.test(ui), 'the flank strip reuses the voice executor\'s emulation (no second copy)');
  const src = fs.readFileSync(path.join(ROOT, 'js/voice.js'), 'utf8');
  const keys = new Set((src.match(/'vc\.[\w.]+'/g) || []).map(s => s.slice(1, -1)));
  ['vc.cmd.', 'vc.lane.', 'vc.type.', 'vc.tgt.', 'vc.tgtLane.'].forEach(pfx => {
    const sub = { 'vc.cmd.': ['hold', 'attack', 'advance', 'storm', 'bombard', 'retreat', 'stop'], 'vc.lane.': ['L', 'C', 'R'], 'vc.tgtLane.': ['L', 'C', 'R'],
      'vc.type.': ['foot', 'archer', 'horse', 'grenadier', 'cannon'], 'vc.tgt.': ['castle', 'fort', 'camp', 'nearest', 'foot', 'archer', 'horse', 'grenadier', 'cannon'] }[pfx];
    sub.forEach(s => keys.add(pfx + s));
  });
  keys.delete('vc.ex.'); [1, 2, 3, 4].forEach(n => keys.add('vc.ex.' + n));
  ['vc.unsupported'].forEach(k => keys.add(k));
  const I = BASE.i18n;
  for (const k of keys) {
    if (/\.$/.test(k)) continue;
    assert.ok(I.DICT.en[k], 'EN ' + k); assert.ok(I.DICT.ru[k], 'RU ' + k);
    assert.ok(!/[A-Za-z]/.test(I.DICT.ru[k]), 'RU without Latin: ' + k + ' = ' + I.DICT.ru[k]);
  }
  const css = fs.readFileSync(path.join(ROOT, 'css/voice.css'), 'utf8');
  for (const c of ['.vc-mic', '.vc-ring', '.vc-cap', '.vc-sheet', '.vc-flash', 'width:44px', 'prefers-reduced-motion', '.vc-mic.vc-mic-bar']) assert.ok(css.includes(c), c);
  assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(src + css), 'no emoji');
});

/* ---------------------------------------------------------------- 4. whole-flank orders → the §2.2 flank input */
/** an engine stand-in that accepts { kind: 'flank', side, lane, cmd } (JUDGE §2.2) and keeps rs.flank */
function flankEngine() {
  const calls = [];
  const G = Object.assign({}, TR, {
    FLANK_CMDS: ['hold', 'attack', 'storm', 'bombard', 'retreat'],
    check(rs, inp) { if (inp && inp.kind === 'flank') return ['L', 'C', 'R', 'all'].includes(inp.lane) && G.FLANK_CMDS.includes(inp.cmd) ? null : 'cmd'; return TR.check(rs, inp); },
    apply(rs, inp) {
      if (!inp || inp.kind !== 'flank') return TR.apply(rs, inp);
      const why = G.check(rs, inp); if (why) return { ok: false, why, events: [] };
      calls.push(inp); rs.flank = rs.flank || { p1: {}, p2: {} };
      (inp.lane === 'all' ? ['L', 'C', 'R'] : [inp.lane]).forEach(l => { rs.flank[inp.side][l] = { cmd: inp.cmd, line: null, since: 0 }; });
      return { ok: true, events: [{ t: 'flank', side: inp.side, lane: inp.lane, cmd: inp.cmd, by: 'input' }] };
    },
    flankOf(rs, side, lane) { return (rs.flank && rs.flank[side] && rs.flank[side][lane]) || { cmd: 'attack', line: null, since: 0 }; }
  });
  G.calls = calls;
  return G;
}
test('voice 15: whole-flank orders → the flank input (hold persists in the engine: no 8 s move order); all flanks → lane "all"; advance = attack; typed / named / targeted scopes stay personal; the screen hears every flank order', () => {
  const G = flankEngine(), rs = battle();
  const p = (txt) => V.plan(rs, 'p1', V.parse(txt, 'ru', CTX)[0], G);
  assert.deepEqual(p('правый фланг встать').inputs, [{ kind: 'flank', lane: 'R', cmd: 'hold' }]);
  assert.deepEqual(p('все назад').inputs, [{ kind: 'flank', lane: 'all', cmd: 'retreat' }]);
  assert.deepEqual(p('центр вперёд').inputs, [{ kind: 'flank', lane: 'C', cmd: 'attack' }], '«вперёд» is the attack alias');
  assert.deepEqual(p('левый фланг на штурм').inputs, [{ kind: 'flank', lane: 'L', cmd: 'storm' }]);
  assert.deepEqual(p('центр огонь').inputs, [{ kind: 'flank', lane: 'C', cmd: 'bombard' }]);
  assert.ok(p('пушки справа огонь по левой пушке').inputs.every(i => i.kind !== 'flank'), 'a type + a unit target: personal');
  assert.ok(p('правый фланг отмена').inputs.every(i => i.kind === 'stop'), 'stop clears personal orders (back to the flank command)');
  // execute through the screen's apply: the order lands in rs.flank, no unit order is given, api.onFlank hears it
  const heard = [];
  const api = { rs: () => rs, side: 'p1', TR: G, apply: (inp) => G.apply(rs, Object.assign({ side: 'p1' }, inp)), onFlank: (l, c, plan) => heard.push([l, c, plan.flank.engine]) };
  const r = V.execute(api, V.parse('левый фланг держать линию', 'ru', CTX)[0]);
  assert.equal(r.applied, 1); assert.deepEqual(G.calls[G.calls.length - 1], { kind: 'flank', lane: 'L', cmd: 'hold', side: 'p1' });
  assert.equal(rs.flank.p1.L.cmd, 'hold', 'the hold persists as the flank\'s command');
  assert.ok(rs.units.filter(u => u.side === 'p1' && lane(u) === 'L').every(u => !u.order), 'no temporary move orders');
  assert.deepEqual(heard, [['L', 'hold', true]]);
  // the shared emulation (no engine): flankPlan gives today's inputs, lane 'all' = the three lanes; the screen still hears it
  const rs2 = battle(), heard2 = [];
  const fp = V.flankPlan(rs2, 'p1', 'all', 'hold', EMU);
  assert.ok(fp.inputs.length === 3 && fp.inputs.every(i => i.kind === 'order' && i.to), 'one hold-in-place order per lane');
  assert.equal(fp.flank.engine, false);
  V.execute({ rs: () => rs2, side: 'p1', TR: EMU, apply: (inp) => TR.apply(rs2, Object.assign({ side: 'p1' }, inp)), onFlank: (l, c) => heard2.push([l, c]) }, V.parse('правый фланг встать', 'ru', CTX)[0]);
  assert.deepEqual(heard2, [['R', 'hold']]);
});

test('voice 16: the artifact «dictation» backend — partial → interim result, final → final result, refusals map to the controller codes', async () => {
  const DR = V._.DictRec;
  const hs = {};
  let started = null, stopped = 0;
  const fake = {
    onPartial: h => { hs.p = h; return () => { hs.p = null; }; },
    onFinal: h => { hs.f = h; return () => { hs.f = null; }; },
    onState: h => { hs.s = h; return () => { hs.s = null; }; },
    start: o => { started = o; return Promise.resolve(); },
    stop: () => { stopped++; return Promise.resolve(); },
  };
  V._.setDict(fake);
  const r = new DR(); r.lang = 'ru-RU';
  const got = []; let began = 0, ended = 0, errs = [];
  r.onresult = e => { const it = e.results[e.resultIndex]; got.push([e.resultIndex, it[0].transcript, it.isFinal]); };
  r.onstart = () => { began++; }; r.onend = () => { ended++; }; r.onerror = e => errs.push(e.error);
  r.start();
  assert.deepEqual(started, { language: 'ru' });
  hs.s({ state: 'listening' }); assert.equal(began, 1);
  hs.p({ text: 'правый фланг' }); hs.p({ text: 'правый фланг держать' }); hs.f({ text: ' правый фланг держать' });
  hs.p({ text: 'левый' }); hs.p({ text: '' });
  assert.deepEqual(got, [[0, 'правый фланг', false], [0, 'правый фланг держать', false], [0, 'правый фланг держать', true], [1, 'левый', false]]);
  hs.s({ state: 'idle', reason: 'viewer_stopped' });
  assert.deepEqual(errs, ['needs-tap']); assert.equal(ended, 1);
  // a refusal → the denied path; not offered → unsupported
  const r2 = new DR(); const e2 = []; r2.onerror = e => e2.push(e.error); r2.onend = () => {};
  r2.start(); hs.s({ state: 'idle', reason: 'not_granted' });
  const r3 = new DR(); r3.onerror = e => e2.push(e.error); r3.onend = () => {};
  r3.start(); hs.s({ state: 'idle', reason: 'unavailable' });
  // the language asked for isn't served: the next tap starts in the viewer's own language; unavailable again → unsupported
  const r3b = new DR(); r3b.onerror = e => e2.push(e.error); r3b.onend = () => {};
  r3b.start(); assert.deepEqual(started, {}); hs.s({ state: 'idle', reason: 'unavailable' });
  assert.deepEqual(e2, ['not-allowed', 'needs-tap-retry', 'unsupported']);
  r3.abort(); assert.ok(stopped >= 1);
  // dictation not offered at all (claude.use resolved null)
  V._.setDict(false);
  const r4 = new DR(); const e4 = []; r4.onerror = e => e4.push(e.error); r4.onend = () => {};
  r4.start(); await new Promise(res => setTimeout(res, 5));
  assert.deepEqual(e4, ['unsupported']);
  V._.setDict(null);
});
