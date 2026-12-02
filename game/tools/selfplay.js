#!/usr/bin/env node
/* TIMURAJI · Battle Chess — self-play contract runner (BUILD_SPEC §12.2, GDD §8.3).
 *
 *   node tools/selfplay.js [--games 2000] [--board sekigahara8] [--tier 2|3|basic|quick|v3] [--level warlord]   (V3: 8×8 only)
 *                          [--workers 4] [--seed 1] [--decks starter|random] [--ladder] [--json] [--quiet]
 *
 * Plays AI-vs-AI matches through the real engine with cards, alternating which army moves first (game g: P1 is
 * Tokugawa when g is even), and prints the P-table. Exit code 1 if a measured band fails.
 *   P1 first-player win rate 48–52% · P2 each army 47–53% · P3 median length (8×8 11–20 rounds)
 *   P4 ending mix (Tier 3: WP 60–92%, regicide 5–35%, Dusk ≤ 15%) · P5 snowball · P6 upsets · P7 card flow (8×8)
 *   P8 card health (win rate when played ≤ 58% with ≥ 2,000 plays) · P10 King-initiated attacks ≤ 15%
 *   --ladder adds P9: Veteran vs Rookie (≥ 65%) and Warlord vs Veteran (≥ 60%), each over --games games.
 *   V4: --v4gates [--quick] prints the docs/V4-combat.md §8.4 gate table (exit 1 on a FAIL); --v4match warlord,veteran
 *   [--games 200] plays one pairing (bots: rookie veteran warlord v3warlord v3veteran greedy random).
 * Not measured here: P8's "Warlord-optimised decks" share (needs a deck optimiser), P11 (campaign finale), P12 (playtest).
 * The AI runs without a clock (deterministic search inside its beams), so a run is reproducible from --seed.
 */
'use strict';
const path = require('path');
const os = require('os');
const { fork } = require('child_process');
const BC = require(path.join(__dirname, '..', 'tests', 'load.js'));
const E = BC.engine, D = BC.data, AI = BC.ai;

const argv = process.argv.slice(2);
// V4 (docs/V4-combat.md §8.4): `--v4gates [--quick] [--workers n]` and `--v4match A,B [--games n]` run the two-dice
// tier (real engine, 5:00 clock, 4 s per action, colours swapped every game). Code at the end of this file.
if (argv.includes('--v4gates') || argv.includes('--v4match') || argv.includes('--v4worker')) { v4main(argv); return; }
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 && argv[i + 1] != null && !argv[i + 1].startsWith('--') ? argv[i + 1] : def; }
const flag = function (n) { return argv.includes('--' + n); };
const OPT = {
  games: +arg('games', 2000), board: arg('board', 'sekigahara8'), tier: (function (t) { return /^\d+$/.test(String(t)) ? +t : t; })(arg('tier', 3)), level: arg('level', 'warlord'),
  workers: Math.max(1, +arg('workers', Math.min(4, os.cpus().length))), seed: +arg('seed', 1), decks: arg('decks', 'starter'),
  ladder: flag('ladder'), json: flag('json'), quiet: flag('quiet')
};

// ------------------------------------------------------------------ one game
function randomDeck(army, seed) {
  const pool = D.pool(army);
  for (let t = 0; t < 200; t++) {
    const d = BC.rng.shuffled(pool, (seed + t * 7919) >>> 0).slice(0, D.DECK_SIZE);
    const avg = D.deckAverage(d);
    if (avg >= 2.0 && avg <= 2.4) return d;
  }
  return D.ARMIES[army].starter.slice();
}
function playGame(g, o) {
  const armies = g % 2 === 0 ? { p1: 'tokugawa', p2: 'maurya' } : { p1: 'maurya', p2: 'tokugawa' };
  const seed = (BC.rng.hash32(o.seed >>> 0, g >>> 0, 0x5E1F) >>> 0) || 1;
  const levels = o.levels || { p1: o.level, p2: o.level };
  const cfg = { board: o.board, tier: o.tier, mode: 'ai', armies, ai: levels, human: [], seed };
  if (o.decks === 'random' && o.tier >= 3) cfg.decks = { p1: randomDeck(armies.p1, seed ^ 1), p2: randomDeck(armies.p2, seed ^ 2) };
  let s = E.newMatch(cfg);
  const B = D.BOARDS[o.board], snapRound = 8;
  const rec = { g, seed, armies, levels, firstKill: null, wpAtSnap: null, queenDeaths: 0, queenByPawn: 0, legend: false,
    cards: { p1: 0, p2: 0 }, wasted: { p1: 0, p2: 0 }, plays: [], attacks: 0, kingAttacks: 0, decisions: 0, ms: 0 };
  const intended = { dawn: 1, vengeance: 1, kachidoki: 2, spies: 1 };
  const t0 = Date.now();
  let guard = 0;
  while (!s.over && guard++ < 2000) {
    const side = s.turn, round = s.round;
    const a = AI.choose(s, levels[side], null, { seed });
    rec.decisions++;
    if (a.type === 'attack' || (a.type === 'skill' && a.id === 'arquebus')) {
      rec.attacks++;
      const p = s.board[E._.I(s, a.from)];
      if (p && p.cls === 'K') rec.kingAttacks++;
    }
    const pre = s;
    const r = E.apply(s, a);
    s = r.state;
    for (const ev of r.events) {
      if (ev.t === 'card' && (ev.kind === 'card' || ev.kind === 'strike' || ev.kind === 'commander')) {
        rec.cards[ev.side]++; rec.plays.push({ side: ev.side, id: ev.kind === 'commander' ? 'commander:' + D.ARMIES[s.players[ev.side].army].commander : ev.id });
      } else if (ev.t === 'spirit' && intended[ev.reason]) {
        rec.wasted[ev.side] += intended[ev.reason] - ev.delta;
      } else if (ev.t === 'death') {
        if (!rec.firstKill) rec.firstKill = ev.by;
      } else if (ev.t === 'legend') rec.legend = true;
      else if (ev.t === 'combat') {
        const att = pre.board[E._.I(pre, ev.from)], def = pre.board[E._.I(pre, ev.to)];
        if (ev.killedDef && def && def.cls === 'Q') { rec.queenDeaths++; if (att && att.cls === 'P') rec.queenByPawn++; }
        if (ev.killedAtt && att && att.cls === 'Q') { rec.queenDeaths++; if (def && def.cls === 'P') rec.queenByPawn++; }
      }
    }
    if (round === snapRound && s.round === snapRound + 1 && !s.over) rec.wpAtSnap = { p1: s.players.p1.wp, p2: s.players.p2.wp };
  }
  rec.ms = Date.now() - t0;
  rec.winner = s.over ? s.over.winner : null;
  rec.reason = s.over ? s.over.reason : 'stuck';
  rec.rounds = Math.min(s.round, B.dusk || s.round);
  rec.wp = { p1: s.players.p1.wp, p2: s.players.p2.wp };
  return rec;
}

// ------------------------------------------------------------------ worker mode
if (flag('worker')) {
  process.on('message', function (m) {
    if (m.cmd === 'run') { process.send({ rec: playGame(m.g, m.o) }); }
    else if (m.cmd === 'exit') process.exit(0);
  });
  return;
}

function runMany(o, games) {
  return new Promise(function (resolve) {
    const out = [], W = Math.min(o.workers, games);
    if (W <= 1) { for (let g = 0; g < games; g++) { out.push(playGame(g, o)); progress(out.length, games); } resolve(out); return; }
    let next = 0, live = W;
    for (let w = 0; w < W; w++) {
      const child = fork(__filename, ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      const feed = function () { if (next < games) child.send({ cmd: 'run', g: next++, o }); else { child.send({ cmd: 'exit' }); } };
      child.on('message', function (m) { out.push(m.rec); progress(out.length, games); feed(); });
      child.on('exit', function () { if (--live === 0) resolve(out.sort(function (a, b) { return a.g - b.g; })); });
      feed();
    }
  });
}
let lastP = 0;
function progress(n, tot) {
  if (OPT.quiet || OPT.json) return;
  const now = Date.now();
  if (n === tot || now - lastP > 2000) { lastP = now; process.stderr.write('\r  ' + n + '/' + tot + ' games'); if (n === tot) process.stderr.write('\n'); }
}

// ------------------------------------------------------------------ the P-table
function pct(x) { return (100 * x).toFixed(1) + '%'; }
function ci(p, n) { return n ? '±' + (196 * Math.sqrt(Math.max(p * (1 - p), 1e-9) / n)).toFixed(1) : ''; }
function median(a) { const b = a.slice().sort(function (x, y) { return x - y; }); return b.length ? (b.length % 2 ? b[b.length >> 1] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : NaN; }
function band(v, lo, hi) { return v >= lo && v <= hi; }

function table(recs, o) {
  const rows = [];
  const n = recs.length, decided = recs.filter(function (r) { return r.winner; });
  const p1w = decided.filter(function (r) { return r.winner === 'p1'; }).length / n;
  rows.push({ id: 'P1', metric: 'first-player win rate', value: pct(p1w) + ' ' + ci(p1w, n), band: '48–52%', ok: band(p1w, 0.48, 0.52) });
  const tw = decided.filter(function (r) { return r.armies[r.winner] === 'tokugawa'; }).length / n;
  rows.push({ id: 'P2', metric: 'army win rate (Tokugawa / Maurya)', value: pct(tw) + ' / ' + pct(1 - tw - (n - decided.length) / n) + ' ' + ci(tw, n), band: '47–53%', ok: band(tw, 0.47, 0.53) });
  const med = median(recs.map(function (r) { return r.rounds; }));
  const lb = [11, 20];
  rows.push({ id: 'P3', metric: 'median match length (rounds)', value: String(med), band: lb[0] + '–' + lb[1], ok: band(med, lb[0], lb[1]) });
  const by = function (k) { return recs.filter(function (r) { return k.indexOf(r.reason) >= 0; }).length / n; };
  const wp = by(['wp']), reg = by(['regicide']), dusk = by(['dusk', 'duel']);
  rows.push({ id: 'P4', metric: 'endings WP / regicide / Dusk', value: pct(wp) + ' / ' + pct(reg) + ' / ' + pct(dusk),
    band: o.tier >= 3 ? 'WP 60–92 · reg 5–35 · Dusk ≤15' : '(Tier 3 contract)',
    ok: o.tier >= 3 ? (band(wp, 0.60, 0.92) && band(reg, 0.05, 0.35) && dusk <= 0.15) : null });
  const fk = decided.filter(function (r) { return r.firstKill; });
  const fkw = fk.filter(function (r) { return r.firstKill === r.winner; }).length / Math.max(1, fk.length);
  const lead = 4;
  const ahead = recs.filter(function (r) { return r.wpAtSnap && Math.abs(r.wpAtSnap.p1 - r.wpAtSnap.p2) >= lead && r.winner; });
  const aw = ahead.filter(function (r) { return (r.wpAtSnap.p1 > r.wpAtSnap.p2 ? 'p1' : 'p2') === r.winner; }).length / Math.max(1, ahead.length);
  rows.push({ id: 'P5', metric: 'snowball: first-kill side wins · ≥' + lead + ' WP ahead at R8 wins',
    value: pct(fkw) + ' · ' + (ahead.length ? pct(aw) + ' (n=' + ahead.length + ')' : 'n=0'), band: '≤60 · 58–80',
    ok: fkw <= 0.60 && (ahead.length < 20 || band(aw, 0.58, 0.80)) });
  const qd = recs.reduce(function (a, r) { return a + r.queenDeaths; }, 0), qp = recs.reduce(function (a, r) { return a + r.queenByPawn; }, 0);
  const leg = recs.filter(function (r) { return r.legend; }).length / n;
  rows.push({ id: 'P6', metric: 'Queen deaths by Pawns · games with a Legend', value: (qd ? pct(qp / qd) : 'n/a') + ' · ' + pct(leg), band: '≥20 · 30–80',
    ok: (qd < 20 || qp / qd >= 0.20) && band(leg, 0.30, 0.80) });
  const cps = recs.reduce(function (a, r) { return a + r.cards.p1 + r.cards.p2; }, 0) / (2 * n);
  const waste = recs.reduce(function (a, r) { return a + r.wasted.p1 + r.wasted.p2; }, 0) / (2 * n);
  rows.push({ id: 'P7', metric: 'cards played per side · Spirit wasted at cap', value: cps.toFixed(1) + ' · ' + waste.toFixed(2),
    band: o.board === 'sekigahara8' ? '6–12 · ≤1.5' : '(8×8 contract)', ok: o.board === 'sekigahara8' ? (band(cps, 6, 12) && waste <= 1.5) : null });
  // P8: win rate when played, per card
  const cardStats = {};
  recs.forEach(function (r) {
    const seen = {};
    r.plays.forEach(function (p) {
      const k = p.side + ':' + p.id;
      if (seen[k]) return; seen[k] = true;
      const c = cardStats[p.id] = cardStats[p.id] || { plays: 0, wins: 0 };
      c.plays++; if (r.winner === p.side) c.wins++;
    });
  });
  let worst = null;
  Object.keys(cardStats).forEach(function (id) { const c = cardStats[id]; c.wr = c.wins / c.plays; if (c.plays >= 100 && (!worst || c.wr > worst.wr)) worst = Object.assign({ id }, c); });
  const p8bad = Object.keys(cardStats).filter(function (id) { return cardStats[id].plays >= 2000 && cardStats[id].wr > 0.58; });
  rows.push({ id: 'P8', metric: 'highest win-rate-when-played (≥100 games)', value: worst ? worst.id + ' ' + pct(worst.wr) + ' (n=' + worst.plays + ')' : 'n/a',
    band: '≤58% at 2,000+ plays', ok: p8bad.length ? false : null });
  const atk = recs.reduce(function (a, r) { return a + r.attacks; }, 0), ka = recs.reduce(function (a, r) { return a + r.kingAttacks; }, 0);
  rows.push({ id: 'P10', metric: 'King-initiated attacks', value: atk ? pct(ka / atk) : 'n/a', band: '≤15%', ok: atk ? ka / atk <= 0.15 : null });
  rows.push({ id: 'P11', metric: 'campaign finale (L2 crew vs Veteran)', value: 'not measured here', band: '45–60%', ok: null });
  return { rows, cardStats };
}

function printTable(title, rows) {
  console.log('\n' + title);
  const w = [4, 52, 34, 30];
  const line = function (c) { return c.map(function (x, k) { return String(x).padEnd(w[k]); }).join(' ') ; };
  console.log(line(['#', 'metric', 'value', 'band']) + ' result');
  rows.forEach(function (r) { console.log(line([r.id, r.metric, r.value, r.band]) + ' ' + (r.ok === null || r.ok === undefined ? '—' : (r.ok ? 'PASS' : 'FAIL'))); });
}

(async function main() {
  const t0 = Date.now();
  const o = Object.assign({}, OPT);
  const recs = await runMany(o, o.games);
  const secs = (Date.now() - t0) / 1000;
  const { rows, cardStats } = table(recs, o);
  let ladder = [];
  if (o.ladder) {
    const pairs = [['veteran', 'rookie', 0.65], ['warlord', 'veteran', 0.60]];
    for (const [hi, lo, need] of pairs) {
      const o2 = Object.assign({}, o, { seed: o.seed + 77 });
      const res = [];
      const half = Math.ceil(o.games / 2);
      res.push.apply(res, (await runMany(Object.assign({}, o2, { levels: { p1: hi, p2: lo } }), half)).map(function (r) { return r.winner === 'p1'; }));
      res.push.apply(res, (await runMany(Object.assign({}, o2, { seed: o2.seed + 1, levels: { p1: lo, p2: hi } }), half)).map(function (r) { return r.winner === 'p2'; }));
      const wr = res.filter(Boolean).length / res.length;
      ladder.push({ id: 'P9', metric: hi + ' beats ' + lo, value: pct(wr) + ' ' + ci(wr, res.length) + ' (n=' + res.length + ')', band: '≥' + (need * 100) + '%', ok: wr >= need });
    }
  }
  const all = rows.concat(ladder);
  const avgMs = recs.reduce(function (a, r) { return a + r.ms; }, 0) / recs.length;
  const avgDec = recs.reduce(function (a, r) { return a + r.decisions; }, 0) / recs.length;
  if (o.json) {
    console.log(JSON.stringify({ opts: o, secs, rows: all, cardStats }, null, 1));
  } else {
    printTable('Self-play · ' + o.board + ' · Tier ' + o.tier + ' · ' + o.level + ' vs ' + o.level + ' · ' + recs.length + ' games · decks ' + o.decks +
      ' · ' + secs.toFixed(0) + ' s (' + (avgMs / 1000).toFixed(2) + ' s/game, ' + (avgMs / avgDec).toFixed(0) + ' ms/decision)', all);
    if (!o.quiet) {
      console.log('\ncards (games played in · win rate when played):');
      Object.keys(cardStats).sort(function (a, b) { return cardStats[b].plays - cardStats[a].plays; })
        .forEach(function (id) { console.log('  ' + id.padEnd(30) + String(cardStats[id].plays).padStart(6) + '  ' + pct(cardStats[id].wr)); });
      const stuck = recs.filter(function (r) { return !r.winner; }).length;
      if (stuck) console.log('\nundecided games: ' + stuck);
    }
  }
  const failed = all.filter(function (r) { return r.ok === false; });
  process.exitCode = failed.length ? 1 : 0;
})();

// ====================================================================== V4 gates (docs/V4-combat.md §8.4)
/* One match = tier v4, sekigahara8, 5:00 clock, 4 s of clock per action (battles pause the clock), {type:'timeUp'} at
 * 0:00 (material + the seeded King's Duel). Bots: rookie / veteran / warlord (BC.ai), v3warlord / v3veteran (frozen V3
 * AI, tools/ai-v3-baseline.js), greedy (1-ply EV), random. Game g: bot A plays p1 when g is even (colours swapped every
 * game), armies swap every two games. Real time uses the §3.2 battle timeline (Normal speed). */
function v4bot(kind) {
  if (process.env.AI_PRESS && AI._v4) AI._v4.set('press', +process.env.AI_PRESS);    // tuning experiments only
  if (process.env.AI_TUNE && AI._v4) { const t = JSON.parse(process.env.AI_TUNE); Object.keys(t).forEach(function (k) { AI._v4.set(k, t[k]); }); }
  ['rookie', 'veteran', 'warlord'].forEach(function (lv) { const e = process.env['AI_L4_' + lv]; if (e && AI.L4) Object.assign(AI.L4[lv], JSON.parse(e)); });
  const PLAIN = { cards: false, strikes: false, fate: false, skills: false };
  if (kind === 'random') return function (s, c) {
    const acts = E.legalActions(s, PLAIN), a = acts[Math.floor(c.rnd() * acts.length)];
    return a.type === 'attack' ? Object.assign({}, a, { special: false, power: c.rnd() < 0.3 }) : a;
  };
  if (kind === 'greedy') return function (s, c) {
    const acts = E.legalActions(s, PLAIN);
    let best = null, bv = -Infinity;
    acts.forEach(function (a) { const v = AI.ev1(s, a, s.turn); if (v > bv) { bv = v; best = a; } });
    return best.type === 'attack' ? Object.assign({}, best, { special: false, power: c.rnd() < 0.55 }) : best;
  };
  if (kind === 'v3warlord' || kind === 'v3veteran' || kind === 'v3rookie') {
    const V3 = require('./ai-v3-baseline.js').aiV3, lv = kind.slice(2);
    return function (s, c) { return V3.plan(s, lv, null, { timeLeftMs: c.timeLeftMs }).action; };
  }
  return function (s, c) { return AI.plan(s, kind, null, { timeLeftMs: c.timeLeftMs }).action; };
}
function v4game(g, o) {
  const V4TL = { introAI: 0.6, introHuman: 1.0, tap: { minor: 4.2, wound: 4.8, ko: 6.2 }, after: 1.0 };   // §3.2, seconds
  const A = o.bots[0], B = o.bots[1], swap = g % 2 === 1;
  const sideBot = swap ? { p1: B, p2: A } : { p1: A, p2: B };
  const armies = (g >> 1) % 2 ? { p1: 'maurya', p2: 'tokugawa' } : { p1: 'tokugawa', p2: 'maurya' };
  const seed = (BC.rng.hash32(o.seed >>> 0, g >>> 0, 0x4A11) >>> 0) || 1;
  const lv = function (b) { return /^(rookie|veteran|warlord)$/.test(b) ? b : 'veteran'; };
  let s = E.newMatch({ tier: 'v4', board: 'sekigahara8', mode: 'ai', seed, armies, ai: { p1: lv(sideBot.p1), p2: lv(sideBot.p2) }, human: [], clock: { ms: D.MATCH_MS } });
  const bots = { p1: v4bot(sideBot.p1), p2: v4bot(sideBot.p2) };
  const rnd = BC.rng.mulberry32((seed * 2654435761) >>> 0);
  let clock = D.MATCH_MS;
  const st = { g, seed, swap, actions: 0, turns: { p1: 0, p2: 0 }, attacks: { p1: 0, p2: 0 }, battles: 0, captures: 0, nochange: 0, backfire: 0,
    specials: 0, woundSum: 0, woundN: 0, battleSec: 0, clockSec: 0, think: { p1: [], p2: [] }, positions: [] };
  let guard = 0;
  while (!s.over && guard++ < 1000) {
    if (clock <= 0) { s = E.apply(s, { type: 'timeUp' }).state; break; }
    const side = s.turn;
    if (o.sample && st.actions % o.sample === 3) st.positions.push({ s: JSON.stringify(s), t: clock });
    const t0 = process.hrtime.bigint();
    const a = bots[side](s, { rnd, timeLeftMs: clock });
    st.think[side].push(Number(process.hrtime.bigint() - t0) / 1e6);
    const r = E.apply(s, a);
    s = r.state; st.actions++; st.turns[side]++;
    clock -= o.spa; st.clockSec += o.spa / 1000;
    r.events.forEach(function (ev) {
      if (ev.t === 'death') st.captures++;
      if (ev.t !== 'combat') return;
      st.battles++; st.attacks[side]++;
      if (ev.special) st.specials++;
      if (!ev.dmgDef && !ev.dmgAtt && !ev.killedDef && !ev.armourCrack) st.nochange++;
      if (ev.band === 'backfire') st.backfire++;
      const k = ev.killedDef || ev.killedAtt ? 'ko' : (ev.band === 'hit' || ev.band === 'heavy' || ev.band === 'crit' ? 'wound' : 'minor');
      st.battleSec += (side === 'p1' ? V4TL.introHuman : V4TL.introAI) + V4TL.tap[k] + V4TL.after;
    });
    let w = 0;
    for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && p.hp < p.maxHp) w++; }
    st.woundSum += w; st.woundN++;
  }
  st.reason = s.over ? s.over.reason : 'stuck';
  const dA = s.players.p1.wp - s.players.p2.wp;
  st.matA = swap ? -dA : dA;
  st.duelA = s.over && s.over.duel ? ((s.over.duel.winner === 'p1') !== swap ? 1 : 0) : null;
  st.winner = s.over ? s.over.winner : null;
  st.scoreA = st.winner == null ? 0.5 : ((st.winner === 'p1') !== swap ? 1 : 0);
  st.p1score = st.winner == null ? 0.5 : (st.winner === 'p1' ? 1 : 0);
  st.realMin = (st.clockSec + st.battleSec) / 60;
  st.thinkA = swap ? st.think.p2 : st.think.p1; st.thinkB = swap ? st.think.p1 : st.think.p2;
  st.attA = swap ? st.attacks.p2 : st.attacks.p1; st.attB = swap ? st.attacks.p1 : st.attacks.p2;
  st.turnsA = swap ? st.turns.p2 : st.turns.p1; st.turnsB = swap ? st.turns.p1 : st.turns.p2;
  delete st.think; delete st.attacks; delete st.turns;
  return st;
}
function v4many(o, games) {
  return new Promise(function (resolve) {
    const out = [], W = Math.min(o.workers, games);
    if (W <= 1) { for (let g = 0; g < games; g++) out.push(v4game(g, o)); resolve(out); return; }
    let next = 0, live = W;
    for (let w = 0; w < W; w++) {
      const child = fork(__filename, ['--v4worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      const feed = function () { if (next < games) child.send({ cmd: 'run', g: next++, o }); else child.send({ cmd: 'exit' }); };
      child.on('message', function (m) { out.push(m.rec); if (!o.quiet) process.stderr.write('\r  ' + o.bots.join(' vs ') + ' ' + out.length + '/' + games + '   '); feed(); });
      child.on('exit', function () { if (--live === 0) { if (!o.quiet) process.stderr.write('\n'); resolve(out.sort(function (a, b) { return a.g - b.g; })); } });
      feed();
    }
  });
}
function q(arr, p) { const b = arr.slice().sort(function (x, y) { return x - y; }); return b.length ? b[Math.min(b.length - 1, Math.floor(p * b.length))] : NaN; }
function mean(arr) { return arr.length ? arr.reduce(function (a, b) { return a + b; }, 0) / arr.length : NaN; }
function v4summary(recs) {
  const n = recs.length, sum = function (f) { return recs.reduce(function (a, r) { return a + f(r); }, 0); };
  const battles = sum(function (r) { return r.battles; });
  return {
    n, scoreA: sum(function (r) { return r.scoreA; }) / n, p1score: sum(function (r) { return r.p1score; }) / n,
    captures: sum(function (r) { return r.captures; }) / n, wounded: sum(function (r) { return r.woundSum; }) / Math.max(1, sum(function (r) { return r.woundN; })),
    nochange: sum(function (r) { return r.nochange; }) / Math.max(1, battles), backfire: sum(function (r) { return r.backfire; }) / Math.max(1, battles),
    specials: sum(function (r) { return r.specials; }) / n,
    atkPerTurnA: sum(function (r) { return r.attA; }) / Math.max(1, sum(function (r) { return r.turnsA; })),
    atkPerTurnB: sum(function (r) { return r.attB; }) / Math.max(1, sum(function (r) { return r.turnsB; })),
    regicide: recs.filter(function (r) { return r.reason === 'regicide'; }).length / n, timeUp: recs.filter(function (r) { return r.reason === 'time'; }).length / n,
    regA: recs.filter(function (r) { return r.reason === 'regicide' && r.scoreA === 1; }).length / n, regB: recs.filter(function (r) { return r.reason === 'regicide' && r.scoreA === 0; }).length / n,
    timeA: recs.filter(function (r) { return r.reason === 'time'; }).reduce(function (x, r) { return x + r.scoreA; }, 0) / Math.max(1, recs.filter(function (r) { return r.reason === 'time'; }).length),
    draws: recs.filter(function (r) { return r.winner == null; }).length / n,
    realP50: q(recs.map(function (r) { return r.realMin; }), 0.5), realP90: q(recs.map(function (r) { return r.realMin; }), 0.9),
    thinkA50: q([].concat.apply([], recs.map(function (r) { return r.thinkA; })), 0.5), thinkA95: q([].concat.apply([], recs.map(function (r) { return r.thinkA; })), 0.95),
    thinkB50: q([].concat.apply([], recs.map(function (r) { return r.thinkB; })), 0.5), thinkB95: q([].concat.apply([], recs.map(function (r) { return r.thinkB; })), 0.95)
  };
}
function f1(x) { return (100 * x).toFixed(1) + '%'; }
async function v4main(argv) {
  const arg = function (n, d) { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] != null && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
  if (argv.includes('--v4worker')) {
    process.on('message', function (m) { if (m.cmd === 'run') process.send({ rec: v4game(m.g, m.o) }); else if (m.cmd === 'exit') process.exit(0); });
    return;
  }
  const base = { workers: Math.max(1, +arg('workers', Math.min(4, os.cpus().length))), seed: +arg('seed', 4), spa: 4000, quiet: argv.includes('--quiet') };
  if (argv.includes('--v4match')) {
    const bots = arg('v4match', 'warlord,veteran').split(','), games = +arg('games', 100);
    const recs = await v4many(Object.assign({}, base, { bots }), games), sm = v4summary(recs);
    console.log(JSON.stringify(sm, function (k, v) { return typeof v === 'number' ? +v.toFixed(4) : v; }));
    if (argv.includes('--hist')) {
      const h = {};
      recs.forEach(function (r) { const k = Math.max(-8, Math.min(8, r.matA)); h[k] = h[k] || [0, 0, 0]; h[k][0]++; h[k][1] += r.scoreA; if (r.duelA) h[k][2]++; });
      Object.keys(h).sort(function (x, y) { return x - y; }).forEach(function (k) { console.log('  material ' + String(k).padStart(3) + ': n ' + h[k][0] + ' score ' + (h[k][1] / h[k][0]).toFixed(2) + ' duel won ' + h[k][2]); });
    }
    return;
  }
  const quick = argv.includes('--quick'), Q = function (n) { return quick ? Math.max(20, Math.round(n / 4)) : n; };
  const t0 = Date.now(), rows = [];
  const row = function (gate, value, pass, band) { rows.push({ gate, value, band, ok: pass }); console.log((pass ? 'PASS ' : 'FAIL ') + gate.padEnd(46) + String(value).padEnd(44) + band); };
  const play = async function (bots, n, extra) { return v4summary(await v4many(Object.assign({}, base, { bots }, extra || {}), n)); };
  console.log('V4 gates (docs/V4-combat.md §8.4) · tier v4 · 5:00 clock · 4 s per action' + (quick ? ' · QUICK (¼ games)' : ''));
  let r = await play(['warlord', 'v3warlord'], Q(400));
  row('Hard beats v3-Hard', f1(r.scoreA) + ' (n=' + r.n + ')', r.scoreA >= 0.70, '≥ 70%');
  r = await play(['warlord', 'veteran'], Q(400));
  row('Hard beats Normal', f1(r.scoreA) + ' (n=' + r.n + ')', r.scoreA >= 0.60, '≥ 60%');
  r = await play(['veteran', 'rookie'], Q(400));
  row('Normal beats Easy', f1(r.scoreA) + ' (n=' + r.n + ')', r.scoreA >= 0.80, '≥ 80%');
  r = await play(['warlord', 'rookie'], Q(200));
  row('Hard beats Easy', f1(r.scoreA) + ' (n=' + r.n + ')', r.scoreA >= 0.90, '≥ 90%');
  r = await play(['rookie', 'rookie'], Q(200));
  const eAtk = (r.atkPerTurnA + r.atkPerTurnB) / 2;
  row('Easy mirror: captures / attacks per turn', r.captures.toFixed(1) + ' / ' + eAtk.toFixed(2), r.captures >= 12 && eAtk >= 0.25, '≥ 12 / ≥ 0.25');
  const nv = await play(['veteran', 'veteran'], Q(400));
  row('First move, Normal mirror (p1 score)', f1(nv.p1score), nv.p1score >= 0.42 && nv.p1score <= 0.58, '42–58%');
  const hw = await v4many(Object.assign({}, base, { bots: ['warlord', 'warlord'], sample: 9 }), Q(400)), hs = v4summary(hw);
  row('First move, Hard mirror (p1 score)', f1(hs.p1score), hs.p1score >= 0.42 && hs.p1score <= 0.58, '42–58%');
  row('Pace, Normal mirror: captures', nv.captures.toFixed(1), nv.captures >= 14 && nv.captures <= 22, '14–22');
  row('Pace, Normal mirror: wounded alive', nv.wounded.toFixed(2), nv.wounded <= 1.5, '≤ 1.5');
  row('Pace, Normal mirror: no-change attacks', f1(nv.nochange), nv.nochange <= 0.20, '≤ 20%');
  row('Pace, Normal mirror: real time P50 / P90 (min)', nv.realP50.toFixed(2) + ' / ' + nv.realP90.toFixed(2), nv.realP90 <= 9.6, 'P90 ≤ 9.6');
  // think time + determinism on positions sampled from the Hard games
  const pos = [].concat.apply([], hw.map(function (x) { return x.positions; })).slice(0, quick ? 60 : 200);
  const tt = { rookie: [], veteran: [], warlord: [] };
  let same = 0, det = 0;
  pos.forEach(function (p, k) {
    const s = JSON.parse(p.s);
    ['rookie', 'veteran', 'warlord'].forEach(function (lv) {
      const t1 = process.hrtime.bigint(), a = AI.plan(s, lv, null, { timeLeftMs: p.t }).action;
      tt[lv].push(Number(process.hrtime.bigint() - t1) / 1e6);
      if (k < 50 && lv !== 'rookie') { det++; if (JSON.stringify(AI.plan(s, lv, null, { timeLeftMs: p.t }).action) === JSON.stringify(a)) same++; }
      if (k < 50 && lv === 'rookie') { det++; if (JSON.stringify(AI.plan(s, lv, null, { timeLeftMs: p.t }).action) === JSON.stringify(a)) same++; }
    });
  });
  const p95 = function (lv) { return q(tt[lv], 0.95); }, p50 = function (lv) { return q(tt[lv], 0.5); };
  row('Think time Node p50/p95: Hard', p50('warlord').toFixed(1) + ' / ' + p95('warlord').toFixed(1) + ' ms (n=' + tt.warlord.length + ')', p95('warlord') <= 150, 'p95 ≤ 150 ms');
  row('Think time Node p50/p95: Normal', p50('veteran').toFixed(1) + ' / ' + p95('veteran').toFixed(1) + ' ms', p95('veteran') <= 60, 'p95 ≤ 60 ms');
  row('Think time Node p50/p95: Easy', p50('rookie').toFixed(1) + ' / ' + p95('rookie').toFixed(1) + ' ms', p95('rookie') <= 20, 'p95 ≤ 20 ms');
  row('Determinism (positions × levels, 2 runs)', same + ' / ' + det, same === det, 'all identical');
  // information (not gates): the P3 skill checks
  const gr = await play(['greedy', 'random'], Q(100)), vr = await play(['veteran', 'random'], Q(100));
  console.log('info greedy vs random ' + f1(gr.scoreA) + ' · Normal vs random ' + f1(vr.scoreA) + ' · Normal mirror specials/match ' + nv.specials.toFixed(1) +
    ' · backfire ' + f1(nv.backfire) + ' · regicide ' + f1(nv.regicide) + ' · Hard mirror captures ' + hs.captures.toFixed(1) + ' · ' + ((Date.now() - t0) / 60000).toFixed(1) + ' min');
  process.exitCode = rows.some(function (x) { return !x.ok; }) ? 1 : 0;
}
