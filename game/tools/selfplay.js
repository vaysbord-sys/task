#!/usr/bin/env node
/* TIMURAJI · Battle Chess — self-play contract runner (BUILD_SPEC §12.2, GDD §8.3).
 *
 *   node tools/selfplay.js [--games 2000] [--board sekigahara8|dhauli6] [--tier 2|3] [--level warlord]
 *                          [--workers 4] [--seed 1] [--decks starter|random] [--ladder] [--json] [--quiet]
 *
 * Plays AI-vs-AI matches through the real engine with cards, alternating which army moves first (game g: P1 is
 * Tokugawa when g is even), and prints the P-table. Exit code 1 if a measured band fails.
 *   P1 first-player win rate 48–52% · P2 each army 47–53% · P3 median length (8×8 11–20 rounds, 6×6 6–13)
 *   P4 ending mix (Tier 3: WP 60–92%, regicide 5–35%, Dusk ≤ 15%) · P5 snowball · P6 upsets · P7 card flow (8×8)
 *   P8 card health (win rate when played ≤ 58% with ≥ 2,000 plays) · P10 King-initiated attacks ≤ 15%
 *   --ladder adds P9: Veteran vs Rookie (≥ 65%) and Warlord vs Veteran (≥ 60%), each over --games games.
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
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 && argv[i + 1] != null && !argv[i + 1].startsWith('--') ? argv[i + 1] : def; }
const flag = function (n) { return argv.includes('--' + n); };
const OPT = {
  games: +arg('games', 2000), board: arg('board', 'sekigahara8'), tier: +arg('tier', 3), level: arg('level', 'warlord'),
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
  const B = D.BOARDS[o.board], snapRound = o.board === 'dhauli6' ? 5 : 8;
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
  const lb = o.board === 'dhauli6' ? [6, 13] : [11, 20];
  rows.push({ id: 'P3', metric: 'median match length (rounds)', value: String(med), band: lb[0] + '–' + lb[1], ok: band(med, lb[0], lb[1]) });
  const by = function (k) { return recs.filter(function (r) { return k.indexOf(r.reason) >= 0; }).length / n; };
  const wp = by(['wp']), reg = by(['regicide']), dusk = by(['dusk', 'duel']);
  rows.push({ id: 'P4', metric: 'endings WP / regicide / Dusk', value: pct(wp) + ' / ' + pct(reg) + ' / ' + pct(dusk),
    band: o.tier >= 3 ? 'WP 60–92 · reg 5–35 · Dusk ≤15' : '(Tier 3 contract)',
    ok: o.tier >= 3 ? (band(wp, 0.60, 0.92) && band(reg, 0.05, 0.35) && dusk <= 0.15) : null });
  const fk = decided.filter(function (r) { return r.firstKill; });
  const fkw = fk.filter(function (r) { return r.firstKill === r.winner; }).length / Math.max(1, fk.length);
  const lead = o.board === 'dhauli6' ? 3 : 4;
  const ahead = recs.filter(function (r) { return r.wpAtSnap && Math.abs(r.wpAtSnap.p1 - r.wpAtSnap.p2) >= lead && r.winner; });
  const aw = ahead.filter(function (r) { return (r.wpAtSnap.p1 > r.wpAtSnap.p2 ? 'p1' : 'p2') === r.winner; }).length / Math.max(1, ahead.length);
  rows.push({ id: 'P5', metric: 'snowball: first-kill side wins · ≥' + lead + ' WP ahead at R' + (o.board === 'dhauli6' ? 5 : 8) + ' wins',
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
