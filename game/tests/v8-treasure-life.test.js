'use strict';
/* V8 BASH BATTLE — OWNER-FIX-2 ADDENDUM 27 STAGE C «liveliness»: the facing hysteresis, the bubble rate limiter, the comic lines
   (RU + EN, no Latin in RU), the desynced breath / flag phases, the always-on HP bar's fill, the flag cloth as its own HTML box,
   and the cheap-on-phones contract (transform / opacity loops, all stopped under reduced motion). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const LF = require('../js/ui-treasure-life.js').trlife;
const L = require('../js/data-lines.js').lines;
const A = require('../js/art-treasure.js').art8;
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('facing: a wish must hold, flips stay apart, a jittery motion never flickers, a fight turns at once', () => {
  const F = LF.FACE;
  let st = LF.faceInit(1);
  assert.equal(st.dir, 1);
  assert.equal(LF.faceStep(st, -1, 0), 1, 'a new wish does not flip at once');
  assert.equal(LF.faceStep(st, -1, F.holdMs - 1), 1, 'not before holdMs');
  assert.equal(LF.faceStep(st, -1, F.holdMs), -1, 'held long enough → flip');
  // jitter: the wish alternates every 50 ms → never flips back
  for (let t = F.holdMs + 50, w = 1; t < 3000; t += 50, w = -w) assert.equal(LF.faceStep(st, w, t), -1, 'no flicker at ' + t);
  // a steady wish after the jitter flips, and the next flip needs gapMs since the last one
  st = LF.faceInit(1);
  LF.faceStep(st, -1, 1000); LF.faceStep(st, -1, 1000 + F.holdMs);
  assert.equal(st.dir, -1); const flipT = st.last;
  LF.faceStep(st, 1, flipT + 1); assert.equal(LF.faceStep(st, 1, flipT + F.holdMs + 1), F.holdMs + 1 >= F.gapMs ? 1 : -1);
  assert.equal(LF.faceStep(st, 1, flipT + F.gapMs), 1, 'flips again once gapMs passed');
  // no wish keeps the facing
  assert.equal(LF.faceStep(st, 0, 99999), 1);
  // forced (a melee foe / a shot target): at once, but never twice inside the flip itself
  st = LF.faceInit(-1);
  assert.equal(LF.faceStep(st, 1, 500, { force: true }), 1);
  assert.equal(LF.faceStep(st, -1, 500 + F.flipMs - 1, { force: true }), 1, 'the flip animation finishes first');
  assert.equal(LF.faceStep(st, -1, 500 + F.flipMs, { force: true }), -1);
  assert.ok(F.flipMs >= 100 && F.flipMs <= 160, 'a quick flip (~120 ms)');
});

test('facing: moveWant reads only a clear horizontal motion', () => {
  assert.equal(LF.moveWant(0, 0), 0);
  assert.equal(LF.moveWant(0.5, 0), 0, 'too small');
  assert.equal(LF.moveWant(3, 0), 1); assert.equal(LF.moveWant(-3, 1), -1);
  assert.equal(LF.moveWant(2, 9), 0, 'a march up the field keeps the facing');
});

test('bubbles: one every gapMs on the whole field, the same moment not again within eventGapMs', () => {
  const B = LF.BUBBLE, st = { last: null, ev: {} };
  assert.ok(B.gapMs >= 4000 && B.gapMs <= 6000, 'about one bubble every 4–6 s');
  assert.equal(LF.funGate(st, 0, 'charge'), true);
  LF.funMark(st, 0, 'charge');
  assert.equal(LF.funGate(st, B.gapMs - 1, 'flee'), false, 'too soon after any bubble');
  assert.equal(LF.funGate(st, B.gapMs, 'flee'), true);
  assert.equal(LF.funGate(st, B.gapMs, 'charge'), false, 'the same moment waits longer');
  assert.equal(LF.funGate(st, B.eventGapMs, 'charge'), true);
  LF.funMark(st, 20000, null);                                       // a rule quip counts for the gap too
  assert.equal(LF.funGate(st, 20000 + B.gapMs - 1, 'standoff'), false);
  // a simulated busy minute: candidates every 300 ms → at most 60 / gap bubbles
  const s2 = { last: null, ev: {} }, evs = ['charge', 'cannonHit', 'duelWon', 'flee', 'fortTaken', 'standoff', 'genDanger'];
  let n = 0;
  for (let t = 0, i = 0; t < 60000; t += 300, i++) { const ev = evs[i % evs.length]; if (LF.funGate(s2, t, ev)) { LF.funMark(s2, t, ev); n++; } }
  assert.ok(n <= Math.ceil(60000 / B.gapMs) && n >= 8, 'calm but alive: ' + n + ' bubbles a minute');
});

test('bubbles: funFor picks the moment and the speaker', () => {
  const has = () => true, ctx = { has, front: (sd, lane) => sd + ':F-' + lane };
  assert.deepEqual(LF.funFor({ t: 'flankHorn', side: 'p1', lane: 'L' }, ctx), { event: 'charge', id: 'p1:F-L', pri: 2, fun: true });
  assert.equal(LF.funFor({ t: 'wave', ids: ['p2:H-L'] }, ctx).event, 'charge');
  assert.equal(LF.funFor({ t: 'damage', by: 'cannon', target: 'p1:F-C', killed: false }, ctx).id, 'p1:F-C');
  assert.equal(LF.funFor({ t: 'damage', by: 'cannon', target: 'p1:F-C', killed: true }, ctx), null, 'the dead say nothing');
  assert.equal(LF.funFor({ t: 'damage', by: 'archer', target: 'p1:F-C' }, ctx), null);
  assert.equal(LF.funFor({ t: 'damage', by: 'cannon', target: 'camp:p1' }, ctx), null);
  assert.equal(LF.funFor({ t: 'fight', att: 'p1:H-L', def: 'p2:F-L', result: 'att', killedDef: ['p2:F-L'] }, ctx).id, 'p1:H-L');
  assert.equal(LF.funFor({ t: 'fight', att: 'p1:H-L', def: 'p2:F-L', result: 'def', killedAtt: [] }, ctx).id, 'p2:F-L');
  assert.equal(LF.funFor({ t: 'fight', att: 'p1:H-L', def: 'gate:big', result: 'def' }, ctx), null, 'gate guards are not duellists here');
  assert.equal(LF.funFor({ t: 'retreat', id: 'p2:F-R' }, ctx).event, 'flee');
  assert.equal(LF.funFor({ t: 'capture', island: 'w', by: 'p1:F-L' }, ctx).event, 'fortTaken');
  assert.equal(LF.funFor({ t: 'capture', island: 'big', by: 'p1:F-L' }, ctx), null, 'the castle has its own line (castleTaken)');
  assert.equal(LF.funFor({ t: 'retreat', id: 'p2:F-R' }, { has: () => false }), null, 'a figure no longer on the field');
  assert.equal(LF.funFor({ t: 'move' }, ctx), null);
});

test('bubbles: the comic lines exist in RU and EN, short, RU without Latin letters, reachable through trSay', () => {
  const evs = L.TR_FUN_EVENTS;
  assert.deepEqual(evs.slice().sort(), ['cannonHit', 'charge', 'duelWon', 'flee', 'fortTaken', 'genDanger', 'standoff']);
  let n = 0;
  for (const ev of evs) {
    const set = L.TREASURE_FUN[ev];
    assert.ok(set && set.length >= 3, ev + ': several lines');
    for (const [en, ru] of set) {
      n++;
      assert.ok(en && ru, ev + ': both languages');
      assert.ok(en.length <= 36, 'EN ≤ 36: ' + en); assert.ok(ru.length <= 34, 'RU ≤ 34: ' + ru);
      assert.ok(!/[A-Za-z]/.test(ru), 'RU without Latin: ' + ru);
      assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(en + ru), 'no emoji: ' + en);
    }
    assert.ok(L.trSay(ev, 'seed:' + ev, 'ru').length > 0 && /[А-Яа-я]/.test(L.trSay(ev, 'seed:' + ev, 'ru')));
    assert.ok(/[A-Za-z]/.test(L.trSay(ev, 'seed:' + ev, 'en')));
  }
  assert.ok(n >= 20 && n <= 40, '20–40 lines per language: ' + n);
  assert.ok(!evs.some(ev => L.TR_EVENTS.includes(ev)), 'no clash with the rule-reminder events');
});

test('breath and flags: a desynced period and phase per figure, the same every run', () => {
  const a = LF.phase('p1:F-L'), b = LF.phase('p1:F-CL'), c = LF.phase('p2:F-L');
  assert.deepEqual(a, LF.phase('p1:F-L'), 'deterministic');
  for (const p of [a, b, c]) {
    assert.ok(p.bd >= LF.BREATH.minMs && p.bd <= LF.BREATH.maxMs && p.bdl <= 0 && -p.bdl < p.bd);
    assert.ok(p.fd >= LF.FLAG.minMs && p.fd <= LF.FLAG.maxMs && p.fdl <= 0 && -p.fdl < p.fd);
  }
  assert.ok(new Set([a.bdl, b.bdl, c.bdl]).size === 3, 'neighbours do not breathe in step');
});

test('HP bar: fills from hp / max; a cannon and its gunner share one bar', () => {
  assert.equal(LF.hpFrac(100, 100), 1); assert.equal(LF.hpFrac(34, 100), 0.34); assert.equal(LF.hpFrac(-5, 100), 0);
  assert.equal(LF.hpFrac(5, 0), null); assert.equal(LF.hpFrac('x', 3), null);
  assert.equal(LF.groupFrac([[100, 100], [50, 50]]), 1);
  assert.equal(LF.groupFrac([[100, 100], [0, 50]]), 0.67, 'the gunner fell: two thirds left');
  assert.equal(LF.groupFrac([]), null);
  // the screen draws it for every unit and the General, always (not only when wounded)
  const js = read('js/ui-treasure.js'), css = read('css/treasure-life.css');
  assert.ok(/function renderHp\(d, e\)/.test(js) && /renderHp\(d, e\);/.test(js), 'renderTokens draws the bar');
  assert.ok(/e\.kind === 'general'/.test(js.slice(js.indexOf('function hpOf('), js.indexOf('function renderHp('))), 'the General has one');
  assert.ok(/e\.type === 'gunner'\) return null/.test(js), 'the gunner shares the gun\'s bar');
  assert.ok(/\.tr-hp\{[^}]*height:3px/.test(css) && /\.tr-hp\.full\{ opacity:\.5; \}/.test(css), 'thin, quieter at full HP');
  assert.ok(/\.tr-hp-f\{[^}]*transition:transform/.test(css), 'the fill shrinks smoothly (transform)');
  assert.ok(/\.tr-u\[data-side="p2"\] \.tr-hp-f\{ background:#FF6B5A; \}/.test(css), 'team tinted');
});

test('flags: with flagLayer the token SVG keeps the pole, the cloth comes as its own HTML box', () => {
  const plain = A.token({ type: 'foot', side: 'p1', army: 'tokugawa', slot: 'P1' });
  assert.ok(plain.indexOf('tr8-pennant-cloth') > 0, 'the plain token (cards, shop) is unchanged');
  const tp = A.tokenParts({ type: 'foot', side: 'p1', army: 'tokugawa', slot: 'P1', flagLayer: true });
  assert.ok(tp.svg.indexOf('tr8-pennant-cloth') < 0 && tp.svg.indexOf('tr8-headflag') > 0, 'pole only in the SVG');
  assert.ok(/^<i class="tr8-cloth tr8-p1 is-l"/.test(tp.cloth) && /left:-?[\d.]+%;top:-?[\d.]+%;width:[\d.]+%/.test(tp.cloth), 'the cloth box (yours flies left)');
  const foe = A.tokenParts({ type: 'horse', side: 'p2', army: 'maurya', flagLayer: true });
  assert.ok(/^<i class="tr8-cloth tr8-p2"/.test(foe.cloth), 'the enemy cloth flies right');
  assert.equal(A.tokenParts({ type: 'guard', side: 'npc', flagLayer: true }).cloth, '', 'the guards carry no flag');
  assert.ok(/^<svg /.test(A.token({ type: 'horse', side: 'p2' })), 'token() still returns the SVG string');
  assert.equal(A.tokenParts({ type: 'horse', side: 'p2' }).cloth, '', 'no cloth box unless asked');
});

test('cheap on phones: loops are transform / opacity on HTML boxes, all stopped under reduced motion; the files load', () => {
  const css = read('css/treasure-life.css'), js = read('js/ui-treasure.js'), html = read('index.html');
  assert.ok(html.indexOf('js/ui-treasure-life.js') > 0 && html.indexOf('js/ui-treasure-life.js') < html.indexOf('js/ui-treasure.js"'), 'loaded before the screen');
  assert.ok(html.indexOf('css/treasure-life.css') > html.indexOf('css/treasure.css'), 'the stylesheet after treasure.css');
  const keyframes = css.match(/@keyframes [\w-]+\{[^@]*?\} \}/g) || [];
  assert.ok(keyframes.length >= 5);
  keyframes.forEach(k => { const props = (k.match(/[a-z-]+(?=:)/g) || []).filter(p => !/^(from|to)$/.test(p)); props.forEach(p => assert.ok(p === 'transform' || p === 'opacity', 'only transform / opacity animate: ' + p + ' in ' + k.slice(0, 40))); });
  assert.ok(!/filter\s*:/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'no filters');
  const rm = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.ok(/\.tr-u-bre, \.tr8-cloth/.test(rm) && /animation:none/.test(rm) && /\.trl-spark, \.trl-dust\{ display:none; \}/.test(rm), 'reduced motion stops them');
  assert.ok(/html\[data-motion="reduced"\] \.tr-u-bre/.test(css), 'and the in-game setting too');
  // the figure box: fig › face (flip) › bre (breath) › art
  assert.ok(/h\('div\.tr-u-bre', art\), face = h\('div\.tr-u-face', bre\)/.test(js) && /h\('div\.tr-u-fig', face\)/.test(js));
  assert.ok(/\.tr-u\.flip \.tr-u-face\{ transform:scaleX\(-1\); \}/.test(css) && /\.tr-u-face\{[^}]*transition:transform 120ms/.test(css), 'a quick flip through scaleX 0');
  assert.ok(/\.tr-u\.walk \.tr-u-bre, \.tr-u\.tr-fighting \.tr-u-bre/.test(css), 'no breath while walking or fighting');
  // the facing reads no layout per frame: faceFrame uses only numbers kept on the figure record
  const ff = js.slice(js.indexOf('function faceFrame('), js.indexOf('function faceFrame(') + 600);
  assert.ok(!/getBoundingClientRect|offset(Width|Height|Top|Left)|getComputedStyle/.test(ff));
});
