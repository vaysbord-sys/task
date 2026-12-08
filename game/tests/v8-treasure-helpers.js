'use strict';
/* Shared helpers for the V8 «Сокровища» / Treasure tests (not a test file: no `.test.js` suffix). */
const BC = require('./load.js');
const TR = require('../js/treasure.js').treasure;
const AIT = require('../js/ai-treasure.js').aitreasure;
const X = BC.data.TREASURE_V8;

function fresh(seed, extra) { return TR.create(Object.assign({ seed: seed == null ? 1 : seed, ai: { p1: null, p2: null }, human: ['p1', 'p2'] }, extra || {})); }
/** keep only the listed unit ids (everything else leaves the field) */
function only(rs, ids) { rs.units = rs.units.filter(u => ids.indexOf(u.id) >= 0); return rs; }
function put(rs, id, x, y) { const u = TR.unit(rs, id); u.x = x; u.y = y; return u; }
function ok(rs, input) { const r = TR.apply(rs, input); if (!r.ok) throw new Error('rejected ' + JSON.stringify(input) + ': ' + r.why); return r.events; }
function why(rs, input) { return TR.check(rs, input); }
/** end the current side's turn and the other side's too (back to the same side, next round) */
function pass(rs) { const a = ok(rs, { kind: 'endTurn' }); if (rs.over) return a; return a.concat(ok(rs, { kind: 'endTurn' })); }
/** play one AI-vs-AI match (the 5:00 clock as TURNS.clock rounds, then timeUp — as tools/treasure-sim.js); returns { rs, rejects, plans } */
function match(seed, p1, p2) {
  const rs = TR.create({ seed, ai: { p1, p2 }, human: [] });
  let rejects = 0, plans = 0;
  const lv = { p1, p2 }, clock = X.TURNS.clock || 0;
  for (let guard = 0; !rs.over && guard < 200; guard++) {
    const s = rs.side, ins = AIT.plan(rs, s, lv[s]);
    plans++;
    for (const i of ins) { if (rs.over) break; const r = TR.apply(rs, i); if (!r.ok) rejects++; }
    if (!rs.over && clock && rs.round > clock) TR.timeUp(rs);
  }
  return { rs, rejects, plans };
}
/** find the first seed in [from, from + n) where `fn(seed)` returns a truthy value; returns that value */
function firstSeed(from, n, fn) { for (let s = from; s < from + n; s++) { const v = fn(s); if (v) return v; } return null; }

module.exports = { BC, TR, AIT, X, fresh, only, put, ok, why, pass, match, firstSeed };
