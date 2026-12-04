/* Shared helpers for the V3 "Brawl" tests (docs/V3-mechanics.md). Not a test file (no .test.js suffix). */
'use strict';
const BC = require('./load.js');
const E = BC.engine, U = BC.util, CM = BC.data.COMBAT_M3;

/** a V3 match: setup = {p1:[{sq, cls, …}], p2:[…]} (optional: the standard army when omitted) */
function mk(setup, extra) {
  const cfg = Object.assign({ tier: 'v4', mech: 'v3', seed: 11, mode: 'hotseat', clock: { ms: CM.SCHED.ms } }, extra || {});   // round 3: the 3:00 V3 clock
  if (setup) cfg.setup = setup;
  return E.newMatch(cfg);
}
function idx(sq) { return U.sqToIdx(sq, 8); }
function at(s, sq) { return s.board[idx(sq)]; }
/** jump the clock in place (tests only): phase 'brawl' (Rob, drops, supers), 'recruit' (+ Recruit), 'mayhem' */
function phase(s, ph) {
  s.m3.phase = ph === 'recruit' ? 'brawl' : ph;
  s.m3.recruitOn = ph === 'recruit' || ph === 'mayhem';
  s.m3.minute = ph === 'chess' ? 0 : (ph === 'mayhem' ? 2 : 1);
  return s;
}
/** add an active zone in place and rebuild the cell flags */
function zone(s, kind, sqs, left) {
  s.m3.zones.push({ id: 'zt' + s.m3.zones.length, kind, tiles: sqs.map(idx).sort(function (a, b) { return a - b; }), left: left || CM.ZONE_PLIES, dir: null });
  E._.m3Cells(s);
  return s;
}
/** faces giving exactly `margin` with the context's modifiers: attacker 10 + x, defender 10 */
function facesFor(margin, mod) { const d = margin - (mod || 0); return d >= 0 ? [Math.min(20, 1 + d), 1] : [1, Math.min(20, 1 - d)]; }
/** the first legal plain move (no attack) of the side to move — used to burn plies */
function quietMove(s) {
  const acts = E.legalActions(s, { spells: false, robs: false, drops: false });
  return acts.find(function (a) { return a.type === 'move'; }) || acts.find(function (a) { return a.type === 'pass'; }) || acts[0];
}
/** round 4: clear every piece's daze (a wounded piece sits out its next turn) so a test can look at another rule in isolation */
function undaze(s) { s.board.forEach(function (p) { if (p && p.m3) p.m3.dz = null; }); return s; }
const K1 = { sq: 'a1', cls: 'K' }, K2 = { sq: 'h8', cls: 'K' };
module.exports = { BC, E, U, CM, mk, idx, at, phase, zone, facesFor, quietMove, undaze, K1, K2 };
