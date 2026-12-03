/* v52-speed.test.js — V52:speed (owner: «долго фигура ходит, долго всплывает меню боя, в меню боя долго всё крутится…
 * оптимизируй, чтобы всё работало так же круто, но в разы быстрее»). Pins THE timing table (js/timing.js) and checks that
 * every consumer reads it: the board hop, the AI think floor, the battle intro / dice / timeline / TAP, the STOP dial's
 * auto-STOP, the quip lane; and that the sliced AI search (ai.planAsync) picks exactly the move ai.plan picks. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BC = require('./load.js');
const TM = require('../js/timing.js').timing;
const FX = require('../js/ui-fx.js').fx;
const D20 = require('../js/d20.js').d20;
const E = BC.engine, A = BC.ai, D = BC.data, RNG = BC.rng, I = BC.i18n;
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LATIN = /[A-Za-z]/;

test('v52 1: THE timing table — Normal values (ms)', () => {
  const N = TM.NORMAL;
  assert.deepEqual(N.move, { hop: 150, hopStep: 8, hopMax: 165, knight: 165, land: 150, lift: 90, squash: 140, reducedFade: 120 });
  assert.deepEqual(N.ai.think, { rookie: 300, veteran: 280, warlord: 240 });
  assert.equal(N.ai.thinkSecond, 220); assert.equal(N.ai.jitter, 60);
  assert.equal(N.ai.previewMove, 110); assert.equal(N.ai.previewAttack, 190);
  assert.deepEqual(N.intro, { in: 0, f: 16, p: 60, s: 80, h: 100, done: 170 });
  assert.deepEqual([N.battle.aiThrow, N.battle.A, N.battle.dStart, N.battle.D, N.battle.cmp, N.battle.R], [240, 660, 300, 960, 990, 1150]);
  assert.deepEqual(N.battle.tap, { minor: 1500, wound: 1650, ko: 1850 });
  assert.deepEqual([N.battle.reroll, N.battle.rerollCut, N.battle.rerollExtra], [400, 200, -260]);
  assert.equal(N.tapArm, 250); assert.deepEqual(N.tapAuto, { 2: 400, 4: 1400 });
  assert.deepEqual(N.stop, { idleAuto: 650, idleAutoSup: 700, idle: 2000, idleSup: 3000, first: 3000 });
  assert.deepEqual(N.quips, { preMin: 1800, postMs: 1500 });
  assert.equal(N.after.winnerWait, 0, 'the K.O. move-in hop never holds the next turn');
});

test('v52 2: get(speed) — Fast halves the hops, intro, result beats; keeps auto-STOP and reading time; pure + cached', () => {
  const n = TM.get('normal'), f = TM.get('fast');
  assert.equal(TM.get('normal'), n, 'cached');
  assert.equal(TM.get('bogus').speed, 'normal');
  assert.equal(f.k, 0.5);
  assert.equal(f.move.hop, 75); assert.equal(f.move.knight, 83);
  assert.equal(f.intro.done, 85);
  assert.equal(f.result.koFade, 160);
  assert.deepEqual(f.stop, n.stop, 'the auto-STOP is reading time: same at every speed');
  assert.deepEqual(f.quips, n.quips);
  assert.deepEqual(f.tapAuto, { 2: 240, 4: 840 });
  assert.equal(TM.NORMAL.move.hop, 150, 'get() never mutates the Normal table');
});

test('v52 3: the battle timeline and both dice come from the table; the dice land exactly at A and D at every speed', () => {
  const N = TM.NORMAL.battle;
  const n = FX.timeline('minor', 'normal');
  ['aiThrow', 'A', 'dStart', 'D', 'cmp', 'R', 'reroll'].forEach(x => assert.equal(n[x], N[x], x));
  [['normal', 1], ['fast', 0.5], ['turbo', 0.1]].forEach(([sp, k]) => {
    const t = FX.timeline('ko', sp);
    assert.equal(D20.timing2('att', k).land, t.A, sp + ' A');
    assert.equal(t.dStart + D20.timing2('def', k).land, t.D, sp + ' D');
  });
  const rm = FX.timeline('ko', 'rm');
  assert.equal(D20.timing2('att', 1, true).land, rm.A);
  assert.equal(rm.dStart + D20.timing2('def', 1, true).land, rm.D);
  // the budgets: dice spin (attacker throw → compare) ≤ 1.1 s Normal / ≤ 0.7 s Fast; the TAP inside 2 s
  assert.ok(n.cmp <= 1100); assert.ok(FX.timeline('ko', 'fast').cmp <= 700);
  assert.ok(FX.timeline('ko', 'normal').tap <= 2000);
  // a die still tumbles a while: ≥ 6 faces at Normal, each throw ≥ 0.6 s of motion
  assert.ok(D20.timing2('att', 1).n >= 6 && D20.timing2('att', 1).land >= 600);
});

test('v52 4: the STOP dial auto-STOP — Auto flow untouched 0.65 s (0.7 s with supers), engaged / Tap 2 s (3 s), first STOP 3 s; never > 3 s', () => {
  const tb = TM.get('normal');
  assert.equal(FX.stopIdle(false, false, false, true, tb), 650);
  assert.equal(FX.stopIdle(true, false, false, true, tb), 700);
  assert.equal(FX.stopIdle(false, true, false, true, tb), 2000);
  assert.equal(FX.stopIdle(true, true, false, true, tb), 3000);
  assert.equal(FX.stopIdle(false, false, false, false, tb), 2000);
  assert.equal(FX.stopIdle(true, false, false, false, tb), 3000);
  assert.equal(FX.stopIdle(false, false, true, true, tb), 3000);
  assert.equal(FX.stopIdle(true, false, true, false, tb), 3000);
  for (const a of [0, 1]) for (const b of [0, 1]) for (const c of [0, 1]) for (const d of [0, 1]) assert.ok(FX.stopIdle(!!a, !!b, !!c, !!d, tb) <= 3000);
  assert.equal(FX.stopIdle(true, true, false, false, TM.get('fast')), 3000, 'Fast keeps reading time');
});

test('v52 5: the auto battle fits its budget on paper (STOP + throw → TAP + auto-close + fade ≤ 3.2 s Normal, ≤ 2.2 s Fast)', () => {
  const n = TM.get('normal'), f = TM.get('fast');
  const tl = FX.timeline('ko', 'normal'), tf = FX.timeline('ko', 'fast');
  assert.ok(n.stop.idleAutoSup + tl.tap + n.tapAuto[2] + tl.fade <= 3200, 'your own K.O. with the super row (the slowest auto case)');
  assert.ok(n.stop.idleAuto + FX.timeline('minor', 'normal').tap + n.tapAuto[2] + tl.fade <= 3200, 'your own minor battle');
  assert.ok(tl.aiThrow + tl.tap + n.tapAuto[2] + tl.fade <= 3200, 'an AI attack (no STOP)');
  assert.ok(tf.aiThrow + tf.tap + f.tapAuto[2] + tf.fade <= 2200, 'Fast AI attack');
});

test('v52 6: consumers read the table (board hop, AI floor + preview, intro, TAP arm / auto-close, quips, dice presets)', () => {
  const board = read('js/ui-board.js'), app = read('js/ui-app.js'), hud = read('js/ui-hud.js'), fx = read('js/ui-fx.js'), d20 = read('js/d20.js');
  assert.match(board, /BC\.timing/);
  assert.match(app, /BC\.timing && BC\.timing\.NORMAL\.ai/);
  assert.match(hud, /aiPv\('previewAttack'/);
  assert.match(fx, /TS\(\)\.intro|TSx\.tapArm|tapAuto\[/);
  assert.match(fx, /stopIdle\(/);
  assert.match(d20, /NORMAL\.dice/);
  const html = read('index.html');
  const u = html.indexOf('js/util.js'), t = html.indexOf('js/timing.js'), d = html.indexOf('js/d20.js'), f = html.indexOf('js/ui-fx.js');
  assert.ok(u > 0 && t > u && d > t && f > t, 'index.html loads timing.js right after util.js, before every consumer');
});

test('v52 7: quips — one fixed lane at the foot of the arena (no lane A/B), the first lines stay ≥ 1.6 s', () => {
  const fx = read('js/ui-fx.js');
  assert.match(fx, /g\.laneQ = \[/);
  assert.match(fx, /lane-q/);
  assert.ok(TM.NORMAL.quips.preMin >= 1600);
  const css = read('css/board.css');
  assert.match(css, /===== V52:speed =====/);
  assert.match(css, /\.quip\.lane-q/);
});

test('v52 8: settings — Auto · quick is the default (one-time move off the old Tap default); RU strings have no Latin', () => {
  const app = read('js/ui-app.js');
  assert.match(app, /battleAuto: 2,/);
  assert.match(app, /if \(!settings\.autoV52\) \{ if \(settings\.battleAuto === 0\) settings\.battleAuto = 2; settings\.autoV52 = true; \}/);
  ['set.battleAuto.quick', 'set.battleAuto.slow', 'set.battleAuto.tapShort'].forEach(k => {
    assert.ok(I.DICT.en[k] && I.DICT.ru[k], k);
    assert.ok(!LATIN.test(I.DICT.ru[k]), k + ' RU has no Latin');
  });
  const i18n = read('js/i18n.js');
  assert.ok(i18n.indexOf('// ===== V52:speed') > 0 && i18n.indexOf('// ===== /V52:speed =====') > i18n.indexOf('// ===== V52:speed'));
});

/* the sliced AI: the same search, yielded in small steps — same move, same node count, same value as ai.plan */
const PLAIN = { cards: false, strikes: false, fate: false, skills: false, specials: true };
function v4match(seed) {
  return E.newMatch({ tier: 'v4', board: 'sekigahara8', mode: 'ai', seed, armies: seed % 2 ? { p1: 'maurya', p2: 'tokugawa' } : { p1: 'tokugawa', p2: 'maurya' },
    ai: { p1: 'warlord', p2: 'warlord' }, human: [], clock: { ms: D.MATCH_MS } });
}
function positions(n, seed0) {
  const out = [];
  for (let g = 0; out.length < n && g < 50; g++) {
    let s = v4match(seed0 + g); const rnd = RNG.mulberry32(seed0 * 31 + g);
    for (let ply = 0; ply < 40 && !s.over; ply++) {
      if (ply % 7 === 3) out.push(s);
      const acts = E.legalActions(s, PLAIN), atk = acts.filter(a => a.type === 'attack');
      s = E.apply(s, atk.length && rnd() < 0.5 ? atk[Math.floor(rnd() * atk.length)] : acts[Math.floor(rnd() * acts.length)]).state;
    }
  }
  return out.slice(0, n);
}

test('v52 9: ai.planAsync == ai.plan (same action, nodes, value) at every level; it yields many small slices; cancel stops it', async () => {
  assert.equal(typeof A.planAsync, 'function');
  const P = positions(8, 5);
  let slicedMany = 0;
  for (const s of P) for (const lv of ['rookie', 'veteran', 'warlord']) {
    const a = A.plan(s, lv, null, { timeLeftMs: 120000 });
    const j = A.planAsync(s, lv, null, { timeLeftMs: 120000 }, { slice: 0.5 });
    const b = await j.promise;
    assert.deepEqual(b.action, a.action, lv + ' ply ' + s.ply);
    assert.equal(b.nodes, a.nodes);
    assert.ok(Math.abs((a.value || 0) - (b.value || 0)) < 1e-12);
    if (b.slices > 3) slicedMany++;
  }
  assert.ok(slicedMany >= 6, 'the warlord search is cut into slices');
  // the object form (as ui-app calls it) and cancel
  const s = P[P.length - 1];
  const j2 = A.planAsync(s, { level: 'warlord', timeLeftMs: 120000 }, { slice: 0.2 });
  j2.cancel();
  const r = await Promise.race([j2.promise.then(() => 'resolved'), new Promise(res => setTimeout(() => res('pending'), 300))]);
  assert.equal(r, 'pending', 'a cancelled search never resolves');
});

test('v52 10: the shell starts the AI early (during the player\'s own show) — in a Worker when it can, else sliced — and picks the running job up', () => {
  const app = read('js/ui-app.js');
  assert.match(app, /M\.aiStart = function \(s\)/);
  assert.match(app, /A\.planAsync\(s, opts, aiSched\)/, 'the sliced main-thread search (fallback)');
  assert.match(app, /new Worker\(/, 'the AI worker (a blob that importScripts the rules)');
  assert.match(app, /ai worker: timeout/, 'a silent worker falls back');
  assert.match(app, /if \(!opts\.ai && !M\.lesson && !M\.script\) \{[^]{0,200}afterPaint\(function \(\) \{ if \(M\.state === sAI\) \{ try \{ M\.aiStart\(sAI\); \}/);
  assert.match(app, /var job = M\.aiStart\(s\);/);
});

test('v52 11: frame work — the battle screen mounts in two halves, the html classes and dice faces go after its first frame', () => {
  const fx = read('js/ui-fx.js');
  assert.match(fx, /C\._host = view && view\.root \|\| document\.body;/, 'build4 builds the screen off-document');
  assert.match(fx, /if \(!opts\.human\) nextTask\(function \(\) \{ geoGo\(\); \}\);/, 'an AI attack is put in the page + measured in a task of its own');
  assert.match(fx, /if \(C\.mountNow\) nextTask\(C\.mountNow\);/, 'the player\'s attack mounts in the task right behind the tap\'s (round 2: no 100–170 ms tap task)');
  assert.match(fx, /if \(CUR !== C \|\| C\._closed\) return;/, 'a screen closed before its mount task never shows');
  assert.match(fx, /if \(C\.fitNames && !C\._fitDone\)/, 'the super names are fitted inside measure (one layout, every class on)');
  assert.match(fx, /root\._scrLazy = true;/, 'the page-wide html.cine-* restyle waits for the screen\'s first frame');
  assert.match(fx, /if \(stage && fresh\) armed = true;/, 'a fresh tap anywhere closes the result at once; only a rapid repeat is held off');
  const d20 = read('js/d20.js');
  assert.match(d20, /lazyRaf = setTimeout\(function \(\) \{ lazyRaf = 0; if \(dirty\) render\(\); \}, 0\)/, 'a die face draws in a task of its own, not in the frame');
  const css = read('css/board.css');
  assert.match(css, /@keyframes tapPop\{ 0%\{ transform:translateX\(-50%\) scale\(\.6\); \}/, 'TAP can be hit from its first frame');
  assert.match(css, /\.match\.still \.u-img\{ animation-play-state:paused; \}/, 'the troops hold still while the AI thinks');
  const hud = read('js/ui-hud.js');
  assert.match(hud, /S\.thinkingOn = !!on; calm\(\);/, 'round 2: the troops also hold still while the board is locked (calm)');
  assert.match(hud, /function lock\(on\) \{ if \(S\) \{ S\.locked = on; S\.root\.classList\.toggle\('locked', !!on\); calm\(\); \} \}/);
  assert.match(hud, /if \(el\.innerHTML !== box\.innerHTML\) \{ box\.innerHTML = ''; while \(el\.firstChild\) box\.appendChild\(el\.firstChild\); \}/,
    'a banner is swapped only when it changed (no portrait / hearts re-layout every landing)');
});

test('v52 12: the save waits for the human\'s quiet turn; the audio synth renders in a Worker', () => {
  const app = read('js/ui-app.js');
  assert.match(app, /if \(M\.busy \|\| M\._playing \|\| \(M\.state && !M\.state\.over && M\.myTurn && !M\.myTurn\(\)\)\) return;/, 'never during a hop, the AI\'s think or a battle');
  assert.match(app, /if \(saveDue\) idleSave\(\);/, 'the due save goes in the human\'s turn');
  const au = read('js/audio.js');
  assert.ok(au.indexOf("'importScripts(' + JSON.stringify(url) + ');' + AW_SHIM") > 0, 'the synth worker importScripts audio.js itself');
  assert.match(au, /if \(!awRender\(name, sr\)\) idleQ\(function \(\) \{ ensureBuffer\(name\); \}\);/, 'the worker first, the idle queue as the fallback');
  assert.match(au, /owed\.forEach\(function \(k\) \{ const name = k\.split\('@'\)\[0\]; idleQ/, 'a failed worker hands its jobs back to the idle queue');
  const b = read('tools/build.js');
  assert.match(b, /'audio-core\.js'/, 'the built page ships the synth for the worker');
  // the worker's render == the main thread's render (same pure function)
  const AU = require('../js/audio.js').audio;
  const x = AU.synth.render('tap', 22050), y = AU.synth.render('tap', 22050);
  assert.ok(x && x.length > 100 && x === y, 'render is cached and deterministic');
  // a voice's cry renders in the worker from the voice resolved on the main thread (no roster there): sample-identical
  assert.match(au, /if \(!awCry\(id\)\) idleQ\(/, 'cries go to the worker first too');
  const D = require('../js/data.js').data, id = 'maurya.' + Object.keys(D.ROSTER.maurya)[0];
  const c1 = AU.synth.cryRender(id, 22050), c2 = AU.synth.cryRender(JSON.parse(JSON.stringify(D.voiceFor(id))), 22050, id);
  assert.ok(c1 && c2 && c1.lastAt === c2.lastAt && c1.data.length === c2.data.length && c1.data.every((v, i) => v === c2.data[i]), 'worker cry == main-thread cry');
});
