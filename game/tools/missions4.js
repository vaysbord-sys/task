#!/usr/bin/env node
/* TIMURAJI · Battle Chess — tools/missions4.js (Node only, never loaded by index.html)
 * docs/V4-combat.md §2.3 round-limit check: every campaign mission is played N times (default 40) with the Hard AI
 * (warlord) as p1 and the mission's own enemy AI (campaign.missionAI, else BC.ai at the mission's level) as p2, once
 * under tier v3 (the single-die rules) and once under tier v4 (the two-dice rules), same seeds. A mission whose v4 clear
 * rate is more than 15 points below its v3 rate is flagged "+2 rounds" (attack-type goals only: for survive / hold the
 * round limit is the defender's burden, so more rounds would make them harder, and the tool says so instead).
 *
 *   node tools/missions4.js [--n 40] [--only 1-3,2-4] [--rounds '{"1-3":16}']   (--rounds tries a round limit override)
 */
'use strict';
const path = require('path');
const BC = {};
['util', 'i18n', 'rng', 'data', 'data-campaign', 'engine', 'cards', 'ai', 'campaign'].forEach(function (f) { Object.assign(BC, require(path.join(__dirname, '..', 'js', f + '.js'))); });
const E = BC.engine, C = BC.campaign, CD = BC.campData;

const argv = process.argv.slice(2), arg = function (k, d) { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const N = +arg('n', 40), ONLY = arg('only', null), OVER = JSON.parse(arg('rounds', '{}'));
const DEFENSIVE = { survive: true, hold: true };

function play(m, tier, seed) {
  const mm = OVER[m.id] ? Object.assign({}, m, { rounds: OVER[m.id] }) : m;
  const cfg = C.buildCfg(mm, null, { seed });
  cfg.tier = tier;
  let s = E.newMatch(cfg), n = 0;
  while (!s.over && n++ < 800) {
    let a;
    if (s.turn === 'p1') a = BC.ai.choose(s, 'warlord', null, { nodes: 4000 });
    else a = C.missionAI(s, m.ai) || BC.ai.choose(s, m.ai || 'veteran', null, { nodes: 1500 });
    if (a.promo) a = Object.assign({}, a, { promo: 'Q' });
    s = E.apply(s, a).state;
  }
  return { won: !!(s.over && s.over.winner === 'p1'), reason: s.over ? s.over.reason : 'unfinished', round: s.round, stars: C.resultOf(mm, s).stars.filter(Boolean).length };
}

const rows = [];
CD.MISSIONS.forEach(function (m) {
  if (ONLY && ONLY.split(',').indexOf(m.id) < 0) return;
  const r = { id: m.id, kind: m.kind, rounds: OVER[m.id] || m.rounds, v3: 0, v4: 0, st3: 0, st4: 0, rd3: 0, rd4: 0 };
  for (let k = 0; k < N; k++) {
    const seed = 9000 + k;
    const a = play(m, 'v3', seed), b = play(m, 'v4', seed);
    if (a.won) { r.v3++; r.st3 += a.stars; r.rd3 += a.round; }
    if (b.won) { r.v4++; r.st4 += b.stars; r.rd4 += b.round; }
  }
  r.v3p = Math.round(100 * r.v3 / N); r.v4p = Math.round(100 * r.v4 / N); r.delta = r.v4p - r.v3p;
  r.flag = r.delta < -15 ? (DEFENSIVE[m.kind] ? 'DROP (defensive goal: +2 rounds would make it harder; review)' : '+2 rounds') : 'ok';
  rows.push(r);
  process.stdout.write(m.id + ' ');
});
console.log('\n\nmission  kind      rounds   v3 clear   v4 clear   delta   avg stars v3/v4   avg end round v3/v4   verdict');
rows.forEach(function (r) {
  const st = (r.v3 ? (r.st3 / r.v3).toFixed(1) : '–') + ' / ' + (r.v4 ? (r.st4 / r.v4).toFixed(1) : '–');
  const rd = (r.v3 ? (r.rd3 / r.v3).toFixed(1) : '–') + ' / ' + (r.v4 ? (r.rd4 / r.v4).toFixed(1) : '–');
  console.log(r.id.padEnd(8) + ' ' + r.kind.padEnd(9) + ' ' + String(r.rounds).padStart(6) + ' ' + (r.v3p + '%').padStart(10) + ' ' + (r.v4p + '%').padStart(10) + ' ' +
    ((r.delta > 0 ? '+' : '') + r.delta).padStart(7) + '   ' + st.padEnd(15) + '   ' + rd.padEnd(19) + '   ' + r.flag);
});
const bad = rows.filter(function (r) { return r.flag !== 'ok'; });
console.log('\n' + (bad.length ? bad.length + ' mission(s) flagged: ' + bad.map(function (r) { return r.id; }).join(', ') : 'no mission flagged'));
