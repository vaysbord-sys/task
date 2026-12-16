/* TIMURAJI · Battle Chess — ai-treasure.js (BC.ai.treasure): the brains of the V8 «Сокровища» / Treasure mode (js/treasure.js).
 *   plan(rs, side, level) → input[]   the whole turn of `side` at `level` (rookie | veteran | warlord), in the order
 *                                     buys → cannon shots → orders and attacks → endTurn. Pure: reads rs, never rs.diceSeed (it
 *                                     validates its inputs on a clone where a shot only marks the cannon as fired), never mutates rs.
 *                                     Noise: mulberry32(hash32(rs.aiSeed, rs.ply, 7)). The same inputs as the human.
 *   threat(rs, side, point), risk(rs, side, point, ownF, terrain)   shared tools (enemy power that can join at a point next turn,
 *                                     the enemy's win chance there)
 *   evalAttack(rs, id, target, level) → { pv, ev, ok }   one attack scored with the exact odds (BC.treasure.preview)
 * Turn order: buys (elixir first when it is worth it, then gold) → re-crew a cannon that lost a gunner → cannon shots (the gun
 * and each gunner are targets: both gunners down silences a cannon, HP.cannon hits on the gun wreck it) → attacks → moves.
 * Cannon crew states (BC.treasure.cannonState): the AI never orders a cannon to move (an anchored or silenced one could not),
 * values a silenced gun low and a last gunner high.
 * Jobs per mobile unit, greedy by utility: STRIKE (an attack that passes the level's rule), HAUL (carriers keep their home order),
 * DEFEND (enemies near the own Camp), INTERCEPT (an enemy carrier / sack within 2 turns), RAID (stage beside an island gate, then
 * strike with everyone in join range), ASSAULT (stage at the enemy Camp), HOLD big (warlord, late), SCREEN (warlord: a horse squad
 * between our carrier and the nearest enemy). Level table: contract §15 (knobs D.TREASURE_V8.AI).
 * ADDENDUM 21/22 (REAL TIME): in real time (rs.rt) plan() may be called for either side at any moment; the caller calls it every
 *   thinkMs(level) ms of battle time (AI.think: rookie 1500, veteran 1000, warlord 800). It returns buys first (each with a cell
 *   x / y from buySpot(rs, side, type, level, rnd): rookie a random lane, otherwise the lane under the most pressure), cannon
 *   shots, then orders (`one: true`) and groups — never endTurn. Idle units are left to the engine's auto-march; the jobs are
 *   DEFEND, INTERCEPT, sacks, RECREW, SCREEN, LOAD, HOLD the castle, RALLY (veteran / warlord gather before pushing), WAIT (a bad
 *   fight → hold). The assault posture waits for AI.BRAIN.assaultMs of battle time unless desperate. Every input is validated on
 *   a clone (0 rejects). In the turn mode plan() still ends with endTurn.
 * REAL-TIME TUNING PASS: behind the own rally line (AUTO.wave) no AI strikes a fort / the Camp (its lane's wave does); with
 *   elixir-only buying (ADDENDUM 24) veteran / warlord save for the unit they want (danger → foot; grenadiers when out-muscled;
 *   archerKeep archers; warlord: grenadiers against ≥ counterHorse enemy riders, a cannon while under CAPS.cannons; else a
 *   rider); the rookie wishes for a random type (BRAIN.rookieBuy weights) each plan and buys it when it can, strikes only at a
 *   real win chance ≥ rookieWin and holds instead of an automatic charge below rookieWait.
 * design21 FLANK LAYER (§2.5): with the flank layer on (BC.treasure.flankOn(rs)) plan() first emits flankPlan(rs, side, level):
 *   per lane r = flankPower(...).ratio → retreat (enemies in our half and r < ai.ret, unless the flank already stands at home) /
 *   storm (lane fort ours and r ≥ ai.storm or the flank's power ≥ ai.stormArmy × the enemy army, ai.stormLate in the last minute;
 *   the rookie never before ai.rookieNoStormMs; a storm under way goes on while its lane power ≥ ai.stormKeep × the lane's
 *   defenders; ai.stormGate > 0 also storms an enemy-held lane fort's gate) / attack (r > ai.adv and ≥ ai.minMelee melee units) / bombard (ai.hold ≤ r ≤
 *   ai.adv and a lane weapon has a target; not the rookie) / hold. A flank keeps a command ≥ ai.minKeepMs (a retreat excepted);
 *   decisions come every ai.every[level] ms of battle time (rookie 12 s, veteran 4 s, warlord 2 s). Warlord combos: a lane that
 *   bombarded for minKeepMs storms at r ≥ 1 (Обстрел → Штурм); while one lane storms the others hold unless clearly stronger;
 *   it keeps elixir in the 15 s before the double-elixir minute. The rookie gives no personal orders (buys, shots and flank
 *   commands only); veteran / warlord keep DEFEND / INTERCEPT / sacks / RECREW / SCREEN / LOAD / strikes, and drop the jobs
 *   the flank layer now does (HOLD the castle, RALLY, WAIT, GROUP). Buy fix: veteran / warlord answer one-type buyers (a foot
 *   swarm → a cannon or grenadiers, shooter spam → riders, grenadier spam → archers) and drop cards into the lane whose
 *   command needs bodies. assist(rs, side) → the «Авто-подкрепления» input list (cfg.assist[side]: elixir at the cap for
 *   FLANK.assist.autoDeployCapMs → the card the veteran's buys would pick, onto the flank in most need). */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './rng.js', './data.js', './ai.js', './treasure.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* optional */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function TR() { return BC.treasure; }
  function K() { return BC.data.TREASURE_V8; }
  function AI() { return K().AI; }
  var LEVELS = ['rookie', 'veteran', 'warlord'];
  function lvl(level) { return LEVELS.indexOf(level) >= 0 ? level : 'veteran'; }
  function other(s) { return s === 'p1' ? 'p2' : 'p1'; }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function pt(x, y) { return { x: Math.round(x), y: Math.round(y) }; }
  function fwd(side) { return side === 'p1' ? 1 : -1; }
  function B(F) { return TR().bonus(F); }

  /** brain weights (tuned with tools/treasure-sim.js); BRAIN in the knobs overrides them */
  var W0 = {
    stage: 105, lateral: 40, vOwn: 1.15, vFoot: 1, vRider: 1.5, vCrew: 1.2, goldWin: 0.9, castle: 6, islandMin: 1,
    campHit: 3.5, campLow: 1, structHit: 2.5, structShot: 2.5, defendR: 110, assaultValue: 99, interceptTurns: 1, minEv: 0.5, holdBig: 1, screenR: 260,
    assaultRound: { rookie: 99, veteran: 15, warlord: 14 }, gateWin: { rookie: 0, veteran: 0.5, warlord: 0.48 },
    // ADDENDUM 20: goldDone 8 → −1 and assaultValue 1.3 → 99 — the early march on the Camp lost games (see AI.assaultRound)
    reserveDefend: 0, raidPower: 6, goldDone: -1, stageCamp: 75, rallyBack: 240, rallyR: 70, stormPower: 0, holdWin: 0.72,
    // ADDENDUM 19 retune: every kill now scores (2 points + its bounty) and a shot costs nothing, so veteran / warlord fire at
    // almost any target in range (shotMin 0.85 → 0.1; a foot kill is worth a full hit, a rider hit half a kill) and keep buying
    // archers (archerKeep 2 → 6) — before, the rookie (who always shoots) out-scored them on kills
    cannonUntil: 0, shotMin: 0.1, footShot: 1.1, cartShot: 1, horseShot: 0.8, gateShot: 1.5, gateKeep: 1, cartGold: 6, defendRW: 340, reserveDefendW: 1,
    gunnerShot: 1.2, silence: 2, elixirKeep: { veteran: 4 }, recrewTurns: 2, cannonHit: 3, cannonShot: 1.4, bold: { warlord: 0.12 }, boldCamp: { veteran: 0.05, warlord: 0.15 },
    // ADDENDUM 20: archerKeep 6 → 2 — an arrow now takes half a footman (DAMAGE.archer), six archers were six weak swords
    archerKeep: 2, archerShot: 0.8, strikeShot: 0.25,
    campWin: { rookie: 0, veteran: 0.5, warlord: 0.48 }, despWin: 0.25, despRounds: 4, castleLate: 4, castleLateV: 12,
    // ADDENDUM 20: vGren = value of one melee hit on a grenadier (2 hits fell it, like a rider); grenShot = value of a shot that
    // would fell a grenadier (scaled by the share of its HP a hit takes, like every shot); grenKeep = buy a grenadier (gold) while
    // fewer than this many stand and the foe's melee force is at least grenNeed × ours (checked before archers); fortShot = value of one cannon hit on an enemy-owned fort (0 = never
    // shoot forts on purpose, a blocked line is then never taken either); fortHeld = × when enemy troops shelter in it;
    // heavyBuy = with nothing else to buy, a grenadier instead of a rider while fewer than this many stand (0 = off). Play-tests:
    // with 0 a foot-only / grenadier-only buyer beat the veteran (50 / 61 %) — riders (power 1 at a gate) were the wrong buy
    vGren: 1.5, grenShot: 1.2, grenKeep: 2, grenNeed: 1.1, heavyBuy: 3, fortShot: 0.12, fortHeld: 2.5,
    // ADDENDUM 21 (auto-march): holdFort = units that garrison the own castle; waitWin = an idle unit whose automatic charge wins
    // less often than this (and loses on EV) holds its ground instead (0 = off); groupLane = group each lane's idle melee units
    holdFort: { rookie: 1, veteran: 1, warlord: 1 }, waitWin: 0.35, groupLane: { rookie: 0, veteran: 0, warlord: 1 },
    // ADDENDUM 22 (real time): rally = gather reinforcements at home while our army power < rally × the enemy's; rallyN = how many
    // gathered in one lane release the push; rallyY = the rally row (distance from the own edge)
    rally: { rookie: 0.7, veteran: 0.8, warlord: 0.9 }, rallyN: 3, rallyY: 220, assaultMs: 150000,
    // real-time ladder pass: rookieWin = the least real win chance (helpers counted) of a rookie strike; rookieWait = a rookie's idle
    // unit holds instead of an automatic charge below this win chance (the veteran's WAIT uses waitWin)
    rookieWin: 0.5, rookieWait: 0.3, rookieStop: 0.35, counterHorse: 4, grenMax: 4, warCannon: 1, rookieBuy: { foot: 1, horse: 2, archer: 1, grenadier: 2, cannon: 0.5 },
    // design21 flank layer: holding lines make shooters pay — under the flank layer veteran / warlord keep flankArchers archers
    // and buy cannons up to CAPS.cannons (flankCannon)
    flankArchers: { veteran: 4, warlord: 4 }, flankCannon: { veteran: 1, warlord: 1 },
    // tuning pass: swarmFoot = enemy foot figures that read as a foot swarm (the counter-buy); capFallback = the cards tried, in
    // order, when the wanted one is capped (null: horse, grenadier, foot, archer)
    swarmFoot: 6, capFallback: null, grenNeedRt: null, heavyBuyRt: null
  };
  /** a weight that may be given per level ({ rookie, veteran, warlord }) or as one number */
  function lv(v, level) { return v && typeof v === 'object' ? (v[level] || 0) : (v || 0); }
  function W() { var o = {}, b = AI().BRAIN || {}; for (var k in W0) o[k] = b[k] !== undefined ? b[k] : W0[k]; return o; }

  // ---------------------------------------------------------------- shared tools
  function threat(rs, side, point) { return TR().threat(rs, side, point); }
  /** the enemy's chance to win a fight on `side` at `point` next turn (enemy F that can come vs our F + terrain) */
  function risk(rs, side, point, ownF, terrain) {
    var t = threat(rs, side, point);
    if (t <= 0) return 0;
    return TR().odds(B(Math.min(16, t)), B(Math.min(16, ownF)) + (terrain || 0)).win;
  }
  function mapGold(rs, side) {
    var g = 0;
    rs.islands.forEach(function (isl) { if (isl.owner !== other(side)) g += isl.gold; });
    rs.sacks.forEach(function (s) { g += s.gold; });
    return g;
  }
  function vPerHit(u, w) { return u.type === 'horse' ? w.vRider : u.type === 'grenadier' ? w.vGren : u.type === 'cart' ? w.vCrew : w.vFoot; }
  /** melee hits the enemy General has taken (ADDENDUM 20: his HP in points / the melee damage per hit) */
  function campHitsTaken(cp) { return (TR().hpMax('general') - cp.hp) / TR().dmgPts('melee', 'general'); }
  /** is this gunner the last one of its cannon (its death silences the gun)? */
  function isStruct(t) { return typeof t === 'string' && (t.indexOf('hq:') === 0 || t.indexOf('tower:') === 0); }
  function lastGunner(rs, g) { return g && g.type === 'gunner' && TR().gunnersOf(rs, g.cannon).length <= 1; }
  function islandValue(isl, w) { return Math.max(w.islandMin, isl.gold + (isl.id === 'big' ? w.castle : 0)); }

  /** one attack scored with the exact odds; rookie counts only the target (ignores the defender's helpers) */
  function evalAttack(rs, id, target, level, bold) {
    level = lvl(level);
    var w = W(), pv = TR().preview(rs, id, target);
    if (!pv) return null;
    var u = TR().unit(rs, id), side = u.side;
    // ADDENDUM 27 STAGE B: a strike on the Ставka / a tower never fails (no dice): worth BRAIN.structHit × its damage share
    if (pv.struct) {
      var sv = w.structHit * (1 + (1 - pv.hp / Math.max(1, TR().structOf(rs, target) ? TR().structOf(rs, target).hpMax : pv.hp)));
      return { pv: pv, ev: sv, ok: pv.reachable };
    }
    var T = target.indexOf('gate:') === 0 ? { kind: 'gate', isl: TR().island(rs, target.slice(5)) } :
      target.indexOf('camp:') === 0 ? { kind: 'camp' } : { kind: 'unit', u: TR().unit(rs, target) };
    var vDef = 1, winB = 0;
    if (pv.walkIn) {
      // walking into an empty island: worth its gold; the castle counts more as the drums near; an empty small fort ~nothing
      // (ADDENDUM 19: the castle itself no longer decides the end — only its gold counts)
      var wv = T.kind !== 'gate' ? 1 : T.isl.gold > 0 ? T.isl.gold + 2 : T.isl.id === 'big' ? 0.6 : 0.1;
      return { pv: pv, ev: wv, ok: pv.reachable && wv > W().minEv };
    }
    if (T.kind === 'unit') {
      // a gun: every hit on its own HP counts (HP.cannon hits wreck it), more while it can still fire
      vDef = T.u.type === 'cannon' ? w.cannonHit * (TR().cannonState(rs, T.u) === 'silenced' ? 0.4 : 1) : vPerHit(T.u, w);
      if (T.u.gold > 0) winB += T.u.gold * w.goldWin;
      if (T.u.type === 'cart') winB += T.u.hp <= 2 ? 2 : 0.5;
      if (lastGunner(rs, T.u)) winB += w.silence;
    } else if (T.kind === 'gate') {
      var isl = T.isl, g = isl.owner === 'npc' ? isl.guards[side] : Math.max(1, pv.dF);
      vDef = islandValue(isl, w) / Math.max(1, g) * 0.6 + 0.4;
    } else {
      var cp = rs.camps[other(side)];
      vDef = w.campHit + w.campLow * campHitsTaken(cp);
    }
    var ev = pv.hitsDef * vDef + pv.win * winB - pv.hitsAtt * w.vOwn * vPerHit(u, w);
    var ok;
    if (level === 'rookie') {
      // rookie: attacks when its own force is at least the target's own force (helpers ignored) — and, in real time, only when the
      // real odds (helpers counted) reach rookieWin: a careless commander, not a suicidal one
      var tF = T.kind === 'unit' ? TR().power(T.u, false) : T.kind === 'gate' ? (T.isl.owner === 'npc' ? T.isl.guards[side] : pv.dF) : K().POWER.general;
      ok = pv.aF >= tF && (!rs.rt || pv.win >= w.rookieWin);
    } else {
      var p = AI().attackP[level];
      var gp = T.kind !== 'unit' ? w.gateWin[level] : p;
      if (T.kind === 'camp') gp = w.campWin[level];
      // assault posture: the clock runs, so fights on the way to the Camp (and the Camp itself) are taken at slimmer odds
      if (bold) gp -= lv(T.kind === 'camp' ? w.boldCamp : T.kind === 'unit' ? w.bold : 0, level);
      // desperate: late, and the limit tie-break would go to the enemy → gamble on the Camp and the castle
      if (T.kind !== 'unit' && desperate(rs, side)) gp = Math.min(gp, w.despWin);
      ok = pv.win >= gp || pv.hitsDef >= pv.hitsAtt + 0.3;
      if (T.kind !== 'unit' && pv.win < gp - 0.12) ok = false;
    }
    return { pv: pv, ev: ev, ok: ok && pv.reachable };
  }
  /** who wins if the match ended now (ADDENDUM 19: by points — banked gold + kills + the General; tie → kills): +1 side, −1 foe, 0 even */
  function limitLead(rs, side) {
    var a = TR().score(rs, side), b = TR().score(rs, other(side));
    if (a.total !== b.total) return a.total > b.total ? 1 : -1;
    return a.kills > b.kills ? 1 : a.kills < b.kills ? -1 : 0;
  }
  /** the round the AI expects the match to end: the 5:00 clock as rounds (TURNS.clock; the round cap if unset) */
  function endRound() { var T = K().TURNS; return T.clock || T.limit; }
  function desperate(rs, side) { return rs.round >= endRound() - W().despRounds && limitLead(rs, side) < 0; }

  /** the side's posture this turn: loot (islands still hold gold) or assault (go for the enemy Camp) */
  function posture(rs, side, level) {
    var w = W(), A = AI(), foe = other(side);
    var myVal = TR().value(rs, side), foeVal = TR().value(rs, foe);
    var loot = 0; rs.islands.forEach(function (isl) { loot += isl.gold; }); rs.sacks.forEach(function (sk) { loot += sk.gold; });
    var assaultR = (A.assaultRound && A.assaultRound[level]) || w.assaultRound[level];
    var desp = level !== 'rookie' && desperate(rs, side);
    var assault = level !== 'rookie' && (desp || rs.round >= assaultR || loot <= w.goldDone || (rs.round >= 6 && myVal >= w.assaultValue * foeVal));
    // ADDENDUM 22: in real time the assault posture opens only after assaultMs of battle time (rounds are 16 s of battle time)
    if (rs.rt && !desp) assault = level !== 'rookie' && rs.t >= w.assaultMs && myVal >= w.assaultValue * foeVal;
    return { assault: assault, desperate: desp, loot: loot, myVal: myVal, foeVal: foeVal };
  }

  // ---------------------------------------------------------------- the plan
  function plan(rs, side, level, opts) {
    level = lvl(level);
    var R = BC.rng, A = AI();
    var out = [];
    if (rs.over || (rs.side !== side && !rs.rt) || rs.phase === 'deploy') return out;
    // ADDENDUM 22: in real time both sides think at any step — the side joins the noise seed
    var rnd = R.mulberry32(R.hash32(rs.aiSeed >>> 0, rs.ply, rs.rt ? (side === 'p1' ? 71 : 72) : 7));
    var noise = A.noise[level] || 0;
    function jitter(v) { return noise ? v * (1 + noise * (2 * rnd() - 1)) : v; }
    var sim = TR().clone(rs), bsim = null;
    sim.diceSeed = 0; // never used: shots are only marked on the clone, the AI never sees a roll before it happens
    // ADDENDUM 29 V9 FOG: the AI plans on what it can see — enemy figures hidden in a forest are not on its clone
    var V9 = !!(TR().v9on && TR().v9on(rs));
    if (V9) sim.units = sim.units.filter(function (u) { return u.side === side || TR().visible(rs, side, u); });
    function push(inp) {
      inp = Object.assign({ side: side }, inp);
      // ADDENDUM 22: a card is dropped on a cell of the own deploy zone (the lane it will march up)
      if (inp.kind === 'buy' && sim.rt && inp.x == null) { var bc = buySpot(sim, side, inp.unit, level, rnd); inp.x = bc.x; inp.y = bc.y; }
      if (TR().check(sim, inp)) return false;
      // a buy must also hold on the untouched state: a retreat's parting strikes, rolled on the clone with a dummy seed, may
      // have felled own figures there that still stand in the real match (the caps would refuse the card)
      if (inp.kind === 'buy' && sim.rt) {
        if (!bsim) bsim = TR().clone(rs);
        if (TR().check(bsim, inp)) return false;
        TR().apply(bsim, inp);
      }
      if (inp.kind === 'fire') { var c = TR().unit(sim, inp.cannon); c.firedRound = sim.round; c.firedT = sim.t; }
      else TR().apply(sim, inp);
      out.push(inp);
      return true;
    }
    // 0. design21 §2.5: the flank commands (decided every FLANK.ai.every[level] ms). AI BATTLE passes { noFlank: true } for the
    //    player's own army — the lanes stay the player's standing orders and the AI brain never overwrites them (it still buys / aims / storms).
    var flk = TR().flankOn && TR().flankOn(sim) && !(opts && opts.noFlank);
    // a retreat rolls parting strikes on the clone (with a dummy dice seed): no personal order for the units of a retreating lane
    var retreatIds = {};
    if (flk) flankPlan(sim, side, level).forEach(function (f) {
      if (f.cmd === 'retreat') TR().flankUnits(sim, side, f.lane).forEach(function (id) { retreatIds[id] = 1; });
      push(f);
    });
    // 1. buys (V9: none — the reinforcements deploy themselves), then re-crew a cannon that lost a gunner
    if (!V9) buys(sim, side, level, push, rnd);
    if (level !== 'rookie' || rnd() < 0.5) recrew(sim, side, push);
    // 2. strikes are chosen first (the warlord's shots focus on them), emitted after the shots
    var pos = posture(sim, side, level);
    var strikes = chooseStrikes(sim, side, level, jitter, pos);
    // 3. shots (a target gets at most as many shots as it has hits left, so no later shot or attack finds it gone)
    var shotT = shots(sim, side, level, strikes, rnd);
    var risky = {};
    // ADDENDUM 20: each shot's power-meter release quality q is drawn from the level's AI.aim range
    var SP0 = K().CANNON.splash, balls = [], forts = {}, campBall = false;
    shotT.list = shotT.list.filter(function (s) {
      // round 2: a shot at a figure an earlier ball of this plan may splash is dropped (it could be gone when the shot is applied)
      // …and nothing after a ball at the enemy Camp (it may fell the General: the rout removes figures)
      if (campBall) return false;
      if (s.target.indexOf('camp:') === 0 || s.target.indexOf('hq:') === 0) campBall = true;
      var tu = TR().unit(sim, s.target);
      if (tu && SP0 && SP0.r && balls.some(function (b) { return b !== tu && dist(b, tu) <= SP0.r + 1; })) return false;
      // (owner pass: …the same for a held gate — an earlier ball's splash may fell its last holder, and the gate is no target then)
      if (!tu && SP0 && SP0.r && s.target.indexOf('gate:') === 0) {
        var g0 = TR().island(sim, s.target.slice(5));
        if (g0 && g0.owner !== 'npc' && TR()._.holders(sim, g0, g0.owner).some(function (h) { return balls.some(function (b) { return dist(b, h) <= SP0.r + 1; }); })) return false;
      }
      var c = TR().unit(sim, s.cannon);
      // …and a second ball at / through a fort an earlier ball of this plan already strikes (it may be rubble by then)
      if (c && c.type === 'cannon') {
        var so = TR().shotOdds(sim, c.id, s.target) || {}, fid = s.target.indexOf('fort:') === 0 ? s.target.slice(5) : so.blocked || null;
        if (fid && forts[fid]) return false;
        if (fid) forts[fid] = 1;
      }
      if (tu && c && c.type === 'cannon') balls.push(tu);
      // a ball at a held gate lands on one of its holders: each may be the splash centre
      if (!tu && c && c.type === 'cannon' && s.target.indexOf('gate:') === 0) {
        var gi = TR().island(sim, s.target.slice(5));
        if (gi && gi.owner !== 'npc') TR()._.holders(sim, gi, gi.owner).forEach(function (h) { balls.push(h); });
      }
      return true;
    });
    // round 2: in real time the shots go LAST (after the orders), so a ball that fells a figure never voids an order of this plan;
    // a weapon of a retreating lane (its parting strikes are rolled on the clone with a dummy seed) does not shoot
    shotT.list = shotT.list.filter(function (s) { return !retreatIds[s.cannon]; });
    var fireIns = shotT.list.map(function (s) { return { kind: 'fire', cannon: s.cannon, target: s.target, q: aimQ(level, rnd) }; });
    function flushFires() { fireIns.forEach(function (f) { push(f); }); fireIns = []; }
    if (!sim.rt) flushFires();
    // tuning round 2 (AI.aimHold[level], real time): the AI aims like a player at the power meter — a weapon that reloads before
    // the next plan is held ({ kind:'aim', on:true }) so it does not fire on its own at AIM.q; the next plan fires it with the
    // level's AI.aim release (above), or lets it go (on:false → the automatic shot) when no target is worth an aimed ball.
    // Before, ~99 % of the AI's shots were automatic: a weapon reloads between two plans and fires at once (the aim ladder was dead).
    if (sim.rt && lv(A.aimHold, level)) aimHolds(sim, side, level, shotT.list, push, retreatIds);
    Object.keys(shotT.rem).forEach(function (t) { if (shotT.rem[t] <= 0) risky[t] = 1; });
    shotT.holders.forEach(function (id) { risky[id] = 1; });
    // a cannonball's canister splash (CANNON.splash) may fell a wounded figure beside the target: no order may name one (round 2:
    // with AI.aimHold most AI balls are fired from the plan, so this matters — before, splash kills turned later orders into rejects)
    var SP = K().CANNON.splash;
    if (SP && SP.r) shotT.list.forEach(function (s) {
      var c = TR().unit(sim, s.cannon), tu = TR().unit(sim, s.target);
      if (!c || c.type !== 'cannon' || !tu) return;
      sim.units.forEach(function (e) { if (e.side !== side && e !== tu && dist(e, tu) <= SP.r + 1) risky[e.id] = 1; });
    });
    // 4. attacks (with the joiners the odds need held in place), then orders for everyone else
    // (design21 §2.5: under the flank layer the rookie gives no personal orders at all)
    var busy = {};
    // ADDENDUM 29 V9: reinforcement toggles, the village / rice field, merged groups (their units are busy: no other job); the
    // figures of a retreating lane are off limits (busy 2: their parting strikes were rolled on the clone with a dummy seed)
    if (V9) { Object.keys(retreatIds).forEach(function (id) { busy[id] = 2; }); v9Plan(sim, side, level, push, busy, rnd); }
    var DBG = (K().V9 && K().V9.ai && K().V9.ai.dbg) || {};
    if (flk && (level === 'rookie' || DBG.noMoves)) { flushFires(); return out; }
    Object.keys(retreatIds).forEach(function (id) { busy[id] = 1; });
    strikes.forEach(function (s) {
      if (risky[s.target] || busy[s.id]) return;
      var hold = holdSet(sim, side, level, s), su = TR().unit(sim, s.id);
      var same = su && su.order && su.order.kind === 'attack' && su.order.target === s.target && sim.rt;
      if (su && (same || push({ kind: 'attack', id: s.id, target: s.target }))) {
        busy[s.id] = 1;
        // ADDENDUM 21: the joiners the odds need go for the same target (they close in before the fights and join it)
        hold.forEach(function (j) {
          if (busy[j]) return;
          busy[j] = 1;
          var ju = TR().unit(sim, j);
          if (ju && !(ju.order && ju.order.kind === 'attack' && ju.order.target === s.target)) push({ kind: 'attack', id: j, target: s.target });
        });
      }
    });
    moves(sim, side, level, busy, push, jitter, pos, risky);
    flushFires();
    if (!rs.rt) out.push({ kind: 'endTurn', side: side });
    return out;
  }
  /** ADDENDUM 29 V9 (a V9 match; plan() calls it on its fog-filtered clone — the enemy figures hidden in a forest are not on it):
   *  no buys (the engine auto-spawns); the skill ladder lives in the V9 decisions (knobs V9.ai):
   *  ROOKIE — mostly passive: the reinforcements run on auto, no merges, no ambush; it walks back into its OWN village / rice
   *      field only once the area has been lost for V9.ai.rookieRetakeMs (one figure at a time).
   *  VETERAN — (1) COUNTER TOGGLES (V9.ai.counter): rice — archers paused while the visible enemy riders reach counter.riders and
   *      out-number its archers (the rice buys riders), riders paused while the enemy foot wall reaches counter.foot (archers
   *      instead); gold — cannons paused at counter.cannons guns while the enemy heavy melee (riders + grenadiers) reaches
   *      counter.heavy (grenadiers instead). Each toggle springs back when its reason is gone. (2) AREAS: its own lost area at
   *      once; the ENEMY's village / rice field when no more than steal.guards visible enemies stand within steal.r of it (a rider
   *      first: the fastest); a taken area releases its holders back to auto. (3) ONE MERGED GROUP WITH A PURPOSE (groupPlan):
   *      group.min+ free melee figures of a lane whose fort it holds merge, HOLD that fort (an indefinite stay order), take in
   *      lane-mates up to group.max, then STORM the lane's enemy structure (laneStruct: a tower; the Ставка once a tower is down)
   *      when the group out-weighs the visible defenders by group.storm[level] (group.stormLate in the last minute / overtime),
   *      and fall back to the fort when a storm is out-weighed by group.abort. (4) FOREST AMBUSH: one free spearman waits in its
   *      own forest (hidden from the enemy) while the enemy has no figure in it.
   *  WARLORD — the same with V9.ai.groupsMax groups and V9.ai.jobs.warlord area jobs, plus: it storms sooner when its whole
   *      army out-weighs the enemy's by group.edge (a push timed on the advantage), its groups go for the WEAKEST standing
   *      enemy tower across the lanes first (then the Ставка), and a holding group runs home to a threatened own structure.
   *  Ids it orders and merged-group members are marked busy (no strike / move: an order to one would drag its group). */
  function v9Plan(rs, side, level, push, busy, rnd) {
    void rnd;
    var V = K().V9 || {}, A = V.ai || {}, foe = other(side), t = rs.t || 0;
    var mine = rs.units.filter(function (u) { return u.side === side && TR().onField(u); });
    var theirs = rs.units.filter(function (u) { return u.side === foe && TR().onField(u); });
    var cnt = function (L, ty) { return L.filter(function (u) { return u.type === ty; }).length; };
    var DBG = A.dbg || {};
    // 1. counter toggles (veteran / warlord)
    if (level !== 'rookie' && rs.spawnAuto && !DBG.noToggle) {
      var CO = A.counter || {}, foeFoot = cnt(theirs, 'foot'), foeRiders = cnt(theirs, 'horse'), heavy = foeRiders + cnt(theirs, 'grenadier');
      // ADDENDUM 30 new-type counters: shields/foot = a slow melee blob (mortar / cannon punish it); enemy guns + tanks invite a
      // skirmisher flank; enemy skirmishers keep the archers up (archers kill skirmishers)
      var foeShield = cnt(theirs, 'shield'), foeSkirm = cnt(theirs, 'skirmisher'), foeGuns = cnt(theirs, 'cannon') + cnt(theirs, 'mortar');
      var foeBlob = foeFoot + foeShield;
      var want = {
        archer: !(CO.riders && foeRiders >= CO.riders && foeRiders > cnt(mine, 'archer')),
        horse: !(CO.foot && foeFoot >= CO.foot && foeRiders < 2),
        cannon: !(CO.heavy && heavy >= CO.heavy && cnt(mine, 'cannon') >= (CO.cannons || 2)),
        // shield = a cheap front wall, always worth keeping; skirmisher = a flanker, on when the foe fields guns / tanks to flank
        shield: true,
        skirmisher: foeGuns + foeShield >= (CO.guns || 1) || foeBlob >= (CO.blob || 6)
      };
      if (!want.archer && !want.horse) want.horse = true;          // never both mounted / ranged regulars off
      // НАТИСК (cfg.bal.autoOn): COMMANDER always fields horse, archers, heavies and light riders — the bal.mix ceilings balance them
      var AO = rs.cfg && rs.cfg.bal && rs.cfg.bal.autoOn;
      if (AO) { want.horse = true; want.archer = true; if (AO.shield) want.shield = true; if (AO.skirmisher) want.skirmisher = true; }
      if (CO.skirm && foeSkirm >= CO.skirm) want.archer = true;    // archers answer a skirmisher flood
      // the gold plan (hybrid economy): 'extra' = no specials, the gold pays extra regulars; 'cannon' / 'gren' = only that special
      var GM = DBG.gold || (A.gold || {})[level];
      // mortar (a gold special, the dedicated anti-blob gun): on against a melee blob unless the gold is reserved for extras
      want.mortar = GM !== 'extra' && foeBlob >= (CO.blob || 6);
      if (GM === 'extra') { want.grenadier = false; want.cannon = false; want.mortar = false; }
      else if (GM === 'cannon') want.grenadier = false;
      else if (GM === 'gren') want.cannon = false;
      Object.keys(want).forEach(function (ty) { if ((rs.spawnAuto[side][ty] !== false) !== want[ty]) push({ kind: 'auto', type: ty, on: want[ty] }); });
    }
    // 1b. spawn points: where the reinforcements of each melee type appear (live dropGroup = the spawn point only)
    var SPM = DBG.spawn || (A.spawn || {})[level];
    if (level !== 'rookie' && rs.spawn && SPM && SPM !== 'off') spawnPlan(rs, side, level, push, SPM);
    var free = function (u) { return TR().mobile(u) && TR().onField(u) && !busy[u.id] && u.type !== 'archer' && !TR().carrying(u) && !(u.order && u.order.kind === 'attack') && u.hp > 0 && !inMerge(rs, u); };
    // 2. village / rice field (at most V9.ai.jobs[level] capture jobs at a time)
    var jobs = 0, jmax = ((A.jobs || {})[level] != null ? A.jobs[level] : 1), ST = A.steal || {};
    (rs.areas || []).forEach(function (a) {
      if (a.kind === 'forest' || DBG.noArea) return;
      var aimed = mine.filter(function (u) { return u.order && u.order.kind === 'move' && u.order.to && dist(u.order.to, a) <= a.r && !inMerge(rs, u) && busy[u.id] !== 2; });
      if (a.owner === side) {
        // taken: the holders go straight back to the fight (the engine's auto)
        aimed.forEach(function (u) { busy[u.id] = 1; });
        if (aimed.length) push({ kind: 'release', ids: aimed.map(function (u) { return u.id; }) });
        return;
      }
      if (level === 'rookie' && (a.side !== side || t - (a.ownT || 0) < (A.rookieRetakeMs || 0))) return;
      if (aimed.length) { aimed.forEach(function (u) { busy[u.id] = 1; }); jobs++; return; }
      if (jobs >= jmax) return;
      var near = theirs.filter(function (e) { return TR().mobile(e) && dist(e, a) <= a.r + (ST.r || 140); }).length;
      // the enemy's own area: only a lightly guarded one is worth a raid
      if (a.side !== side && level !== 'rookie' && near > (ST.guards != null ? lv(ST.guards, level) : 1)) return;
      var cand = mine.filter(free).filter(function (u) { return dist(u, a) <= (lv(A.captureR, level) || 420) * (a.side === side ? 1.5 : 1); })
        .sort(function (p, q) { return (level !== 'rookie' && a.side !== side ? (q.type === 'horse') - (p.type === 'horse') : 0) || dist(p, a) - dist(q, a) || p.uid - q.uid; })
        .slice(0, level === 'rookie' ? 1 : near ? 2 : 1);
      if (!cand.length) return;
      var ids = cand.map(function (u) { return u.id; });
      if (push({ kind: 'order', ids: ids, to: pt(a.x, a.y), one: true, stay: true })) { ids.forEach(function (id) { busy[id] = 1; }); jobs++; }
    });
    if (level === 'rookie') return;
    // 3. merged groups with a purpose
    var gmax = DBG.noMerge ? 0 : level === 'warlord' ? (A.groupsMax || 2) : 1;
    groupPlan(rs, side, level, push, busy, mine, theirs, gmax, free);
    // 4. forest ambush: one spearman waits hidden in the own forest
    if ((A.ambush || {})[level] && !DBG.noAmbush) {
      var F = (rs.areas || []).filter(function (a) { return a.kind === 'forest' && a.side === side; })[0];
      if (F) {
        var waiting = mine.filter(function (u) { return u.order && u.order.kind === 'move' && u.order.to && dist(u.order.to, F) <= F.r && !inMerge(rs, u) && busy[u.id] !== 2; });
        var foeIn = theirs.some(function (u) { return dist(u, F) <= F.r; });
        waiting.forEach(function (u) { busy[u.id] = 1; });
        if (!waiting.length && !foeIn) {
          var amb = mine.filter(free).filter(function (u) { return u.type === 'foot' && dist(u, F) <= 260; }).sort(function (p, q) { return dist(p, F) - dist(q, F) || p.uid - q.uid; })[0];
          if (amb && push({ kind: 'order', ids: [amb.id], to: pt(F.x, F.y), one: true, stay: true })) busy[amb.id] = 1;
        }
      }
    }
  }
  /** V9 spawn points (veteran / warlord; V9.ai.spawn[level]): the reinforcements of the melee types (foot, horse, grenadier)
   *  appear in the lane where the side is WINNING (flankPower own − foe, the highest; a lane must beat the current best by 0.5)
   *  — the fresh figures pile onto the advantage instead of trickling into the centre. 'defend' (the warlord) does the same but
   *  an own structure under threat (visible enemy power ≥ V9.ai.defend.pw within defend.r) pulls them to its lane first. A live
   *  dropGroup only moves the type's spawn point (the engine refuses nothing: it is free). */
  function spawnPlan(rs, side, level, push, mode) {
    var LX = { L: 100, C: 300, R: 500 }, H = K().FIELD.h, y0 = (K().V9 || {}).spawnY || 175, y = side === 'p1' ? y0 : H - y0;
    var best = null, bv = null;
    ['L', 'C', 'R'].forEach(function (l) {
      var p = TR().flankPower(rs, side, l), v = p.own - p.foe;
      if (bv == null || v > bv + 0.5) { bv = v; best = l; }
    });
    if (mode === 'defend' && TR().structOn(rs)) {
      var DF = ((K().V9 || {}).ai || {}).defend || {}, worst = 0;
      TR().structList(rs, side).forEach(function (S) {
        var p0 = pw(rs.units.filter(function (e) { return e.side !== side && TR().onField(e) && dist(e, S) <= (DF.r || 240); }));
        if (p0 >= (DF.pw || 2) && p0 > worst) { worst = p0; best = TR().laneOf(S.x); }
      });
    }
    if (!best) return;
    ['foot', 'horse', 'grenadier'].forEach(function (ty) {
      var cur = rs.spawn[side][ty], cl = cur ? TR().laneOf(cur.x) : 'C';
      if (cl !== best) push({ kind: 'dropGroup', type: ty, x: LX[best], y: y });
    });
  }
  // owner COMMANDER «3 минуты»: the engine-time clock end / late windows (cfg.bal.clockMs / lateK), else TIME.clockMs
  function clockEnd(rs) { return TR()._.clockEnd ? TR()._.clockEnd(rs) : K().TIME.clockMs; }
  function lateOf(rs, ms) { return TR()._.lateMs ? TR()._.lateMs(rs, ms) : ms; }
  function inMerge(rs, u) { var G = u.group && rs.groups && rs.groups[u.side] && rs.groups[u.side][u.group]; return !!(G && G.kind === 'merge'); }
  /** the open-field power of a list of figures (hp-weighted) */
  function pw(L) { var s = 0; L.forEach(function (u) { if (TR().mobile(u)) s += (TR().power(u, true) || 0) * u.hp / TR().hpMax(u.type); }); return s; }
  /** V9 merged groups (veteran / warlord): form at an own lane fort, hold it, top up, storm the lane's enemy structure, fall back */
  function groupPlan(rs, side, level, push, busy, mine, theirs, gmax, free) {
    var G0 = (K().V9.ai || {}).group || {}, foe = other(side), H = K().FIELD.h, t = rs.t || 0;
    var late = !!rs.ot || t >= clockEnd(rs) - lateOf(rs, G0.lateMs || 60000);
    var myY = function (y) { return side === 'p1' ? y : H - y; };
    var gs = (TR().groupInfo ? TR().groupInfo(rs, side) : []).filter(function (g) { return g.kind === 'merge'; });
    var used = {};
    var edge = level === 'warlord' && pw(mine) >= (G0.edge || 1.25) * Math.max(0.1, pw(theirs));
    // the structure a group storms: its lane's (laneStruct: the lane tower, the Ставка once that tower is down; the centre goes
    // for the weaker tower while the Ставка is shielded); the warlord switches to an enemy tower already below half its HP when
    // one stands (finish what is cracked first)
    var aim = function (lane, c) {
      if (!TR().structOn(rs)) return null;
      var S = TR().laneStruct(rs, foe, lane, c);
      if (level === 'warlord') {
        var cr = TR().structList(rs, foe).filter(function (T) { return T.kind !== 'hq' && T.hp <= (T.hpMax || K().STRUCT.tower.hp) / 2; })
          .sort(function (a, b) { return a.hp - b.hp || dist(a, c) - dist(b, c); })[0];
        if (cr && (!S || S.kind !== 'hq' || TR().hqShielded(rs, foe))) return cr;
      }
      return S;
    };
    gs.forEach(function (g) {
      var us = g.ids.map(function (id) { return TR().unit(rs, id); }).filter(function (u) { return u && TR().mobile(u) && u.hp > 0; });
      if (g.ids.some(function (id) { return busy[id] === 2; })) { g.ids.forEach(function (id) { busy[id] = busy[id] || 1; }); return; }
      g.ids.forEach(function (id) { busy[id] = 1; });
      if (us.length < 2) { var lone = us.filter(function (u) { return u.order; }); if (lone.length) push({ kind: 'release', ids: lone.map(function (u) { return u.id; }) }); return; }
      var c = { x: 0, y: 0 }; us.forEach(function (u) { c.x += u.x; c.y += u.y; }); c.x /= us.length; c.y /= us.length;
      var lane = TR().laneOf(c.x); used[lane] = 1;
      var fort = TR()._.laneFort(rs, lane), hold = fort && !fort.rubble ? pt(fort.x, fort.y) : null;
      var lead = us.filter(function (u) { return u.star; })[0] || us[0];
      // the mode is read off the members' orders: STORM (an attack order on a structure), HOLD (a stay order at the fort), else AUTO
      var stormO = null, holdO = null;
      us.forEach(function (u) { var o = u.order; if (!o) return; if (o.kind === 'attack' && isStruct(o.target)) stormO = stormO || o; else if (o.kind === 'move' && o.to && hold && dist(o.to, hold) <= 80) holdO = holdO || o; });
      // top up: free melee lane-mates near the group join it (up to group.max)
      if (us.length < (G0.max || 6)) {
        var add = mine.filter(free).filter(function (u) { return TR().laneOf(u.x) === lane && dist(u, c) <= (G0.joinR || 180) && (!G0.types || G0.types.indexOf(u.type) >= 0); }).slice(0, (G0.max || 6) - us.length);
        if (add.length && push({ kind: 'merge', ids: [lead.id].concat(add.map(function (u) { return u.id; })) })) add.forEach(function (u) { busy[u.id] = 1; us.push(u); });
      }
      var ids = us.map(function (u) { return u.id; }), gp = pw(us);
      var S = aim(lane, c);
      // the defenders a storm meets: visible enemy figures within group.defR of the structure or between the group and it
      var defPw = S ? pw(theirs.filter(function (e) { return TR().mobile(e) && (dist(e, S) <= (G0.defR || 260) || (TR().laneOf(e.x) === TR().laneOf(S.x) && myY(e.y) > myY(c.y) - 60)); })) : 0;
      var nearPw = pw(theirs.filter(function (e) { return TR().mobile(e) && dist(e, c) <= (G0.nearR || 200); }));
      var k = late ? (G0.stormLate || 0.9) : ((G0.storm || {})[level] || 1.3) * (edge ? (G0.edgeK || 0.8) : 1);
      var canStorm = !!S && us.length >= (G0.min || 3) && gp >= k * Math.max(0.5, defPw);
      var all = function (fn) { return us.every(fn); };
      // warlord: a group that is not storming runs home to a threatened own structure
      if (level === 'warlord' && !stormO) {
        var home = (TR().laneHome || TR().laneStruct)(rs, side, lane), thr = home ? theirs.filter(function (e) { return TR().mobile(e) && dist(e, home) <= (G0.homeR || 220); }) : [];
        if (thr.length && pw(thr) >= (G0.homePw || 2)) {
          var tgt = thr.sort(function (a, b) { return dist(a, home) - dist(b, home) || a.uid - b.uid; })[0];
          if (!all(function (u) { return u.order && u.order.target === tgt.id; })) push({ kind: 'order', ids: ids, target: tgt.id });
          return;
        }
      }
      if (stormO) {
        var sd = TR().structOf(rs, stormO.target);
        if (!sd || sd.down) { if (S) push({ kind: 'order', ids: ids, target: S.id }); else push({ kind: 'release', ids: ids }); return; }
        // a storm out-weighed on the way lets go (the engine's auto takes the fight)
        if (!late && nearPw > 0 && gp < (G0.abort || 0.5) * nearPw) { push({ kind: 'release', ids: ids }); return; }
        // the members a flank command or a top-up left without the storm order get it again
        if (!all(function (u) { return u.order && u.order.target === stormO.target; })) push({ kind: 'order', ids: ids, target: stormO.target });
        return;
      }
      if (holdO) {
        // gathered at the fort (most members there): storm when it out-weighs the defenders, else let go back to the auto
        var there = us.filter(function (u) { return dist(u, hold) <= (G0.gatherR || 90); }).length;
        if (there >= Math.ceil(us.length * (G0.gather || 0.6))) { push(canStorm ? { kind: 'order', ids: ids, target: S.id } : { kind: 'release', ids: ids }); return; }
        if (!all(function (u) { return u.order && u.order.kind === 'move' && u.order.to && dist(u.order.to, hold) <= 80; })) push({ kind: 'order', ids: ids, to: hold, stay: true });
        return;
      }
      // AUTO (released, or a flank command cleared the orders): a compact group storms when it can
      var spread = 0; us.forEach(function (u) { spread = Math.max(spread, dist(u, c)); });
      if (canStorm && spread <= (G0.compact || 150)) push({ kind: 'order', ids: ids, target: S.id });
    });
    // form a new group at an own lane fort
    if (gs.length >= gmax) return;
    var best = null;
    ['L', 'C', 'R'].forEach(function (lane) {
      if (used[lane]) return;
      var fort = TR()._.laneFort(rs, lane);
      if (!fort || fort.rubble || fort.owner !== side) return;
      var pool = mine.filter(free).filter(function (u) { return TR().laneOf(u.x) === lane && dist(u, fort) <= (G0.formR || 260) && !u.order && (!G0.types || G0.types.indexOf(u.type) >= 0); });
      if (pool.length < (G0.min || 3)) return;
      pool = pool.sort(function (a, b) { return dist(a, fort) - dist(b, fort) || a.uid - b.uid; }).slice(0, G0.max || 6);
      // a group is gathered only for a storm it can win: the pool already out-weighs the target's visible defenders
      var c = { x: fort.x, y: fort.y }, S = aim(lane, c);
      if (!S) return;
      var defPw = pw(theirs.filter(function (e) { return TR().mobile(e) && (dist(e, S) <= (G0.defR || 260) || (TR().laneOf(e.x) === TR().laneOf(S.x) && myY(e.y) > myY(c.y) - 60)); }));
      var k = late ? (G0.stormLate || 0.9) : ((G0.storm || {})[level] || 1.3) * (edge ? (G0.edgeK || 0.8) : 1);
      if (pw(pool) < k * (G0.formK || 1) * Math.max(0.5, defPw)) return;
      if (!best || pool.length > best.pool.length) best = { lane: lane, pool: pool, fort: fort };
    });
    if (!best) return;
    var nids = best.pool.sort(function (a, b) { return dist(a, best.fort) - dist(b, best.fort) || a.uid - b.uid; }).slice(0, G0.max || 6).map(function (u) { return u.id; });
    if (push({ kind: 'merge', ids: nids })) {
      nids.forEach(function (id) { busy[id] = 1; });
      push({ kind: 'order', ids: nids, to: pt(best.fort.x, best.fort.y), stay: true });
    }
  }
  /** design21 §2.5: the flank commands of `side` at `level` (input list, only the changes). everyMs overrides the cadence (the
   *  sim's flankLazy); force = decide now regardless of the cadence window */
  function flankPlan(rs, side, level, everyMs, force, style) {
    level = lvl(level);
    var out = [];
    if (!TR().flankOn || !TR().flankOn(rs) || rs.over || rs.phase === 'deploy') return out;
    // style (tuning round 2): a named override block of FLANK.ai (e.g. 'player' = the sim's flank-only player: no personal jobs
    // back it up, so it leans on «Атаковать» / «Штурм» and retreats only when crushed)
    var F = K().FLANK, A0 = F.ai || {}, A = style && A0[style] ? Object.assign({}, A0, A0[style]) : A0, every = everyMs || lv(A.every, level) || 4000, step = Math.max(thinkMs(level), K().TIME.stepMs || 100);
    if (!force && (rs.t || 0) % every >= step) return out;      // the cadence window (the caller plans every thinkMs)
    var foe = other(side), H = K().FIELD.h, t = rs.t || 0, late = t >= clockEnd(rs) - lateOf(rs, (K().ELIXIR.late || {}).ms || 60000);
    var army = 0;
    rs.units.forEach(function (u) { if (u.side === foe && TR().onField(u) && TR().mobile(u)) army += (TR().power(u, true) || 0) * u.hp / TR().hpMax(u.type); });
    var myY = function (y) { return side === 'p1' ? y : H - y; };
    var plans = {}, storming = 0;
    ['L', 'C', 'R'].forEach(function (lane) {
      var f = rs.flank[side][lane], p = TR().flankPower(rs, side, lane), r = p.ratio;
      var mem = rs.units.filter(function (u) { return u.side === side && TR().onField(u) && TR().mobile(u) && TR().laneOf(u.x) === lane; });
      var melee = mem.filter(function (u) { return u.type !== 'archer'; }).length;
      var inHalf = rs.units.some(function (u) { return u.side === foe && TR().onField(u) && TR().mobile(u) && TR().laneOf(u.x) === lane && myY(u.y) < H / 2; });
      var isl = TR()._.laneFort(rs, lane), ours = !!isl && (isl.owner === side || isl.rubble);
      // a storm goes for the enemy Camp: weigh the flank against every enemy in the lane (the Camp's defenders too), not the front
      var laneFoe = 0;
      rs.units.forEach(function (u) { if (u.side === foe && TR().onField(u) && TR().mobile(u) && TR().laneOf(u.x) === lane) laneFoe += (TR().power(u, true) || 0) * u.hp / TR().hpMax(u.type); });
      var sr = laneFoe > 0 ? p.own / laneFoe : 9.99;
      var cmd;
      if (inHalf && r < A.ret && mem.length && p.front > (F.homeY || 150) + 60) cmd = 'retreat';
      else if (ours && melee >= 1 && (level !== 'rookie' || t >= (A.rookieNoStormMs || 0)) &&
               melee >= (A.minMelee || 1) && (sr >= A.storm || p.own >= (late ? A.stormLate : A.stormArmy) * army ||
                (level === 'warlord' && f.cmd === 'bombard' && t - f.since >= A.minKeepMs && sr >= 1.2))) cmd = 'storm';
      // a storm under way keeps going while the lane still out-weighs its defenders (ai.stormKeep) — no walk back mid-charge
      else if (f.cmd === 'storm' && melee >= 1 && sr >= (A.stormKeep || 1)) cmd = 'storm';
      // the enemy still holds the lane fort: a clearly stronger flank storms through its gate (ai.stormGate; 0 = never)
      else if (!ours && A.stormGate && level !== 'rookie' && melee >= (A.minMelee || 1) && sr >= A.stormGate) cmd = 'storm';
      // hysteresis (FLANK.ai.stick): an attacking flank keeps attacking until r falls below ai.hold
      else if (melee >= A.minMelee && (r > A.adv || (f.cmd === 'attack' && r >= A.hold + (A.stick || 0)))) cmd = 'attack';
      else if (level !== 'rookie' && r >= A.hold && r <= A.adv && TR()._.bombardTarget(rs, side, lane)) cmd = 'bombard';
      else cmd = 'hold';
      // tuning pass (ai.bombardHold): a standing flank — a hold, or an attack that already sits in its own fort — shoots with
      // «Обстрел» (focused, better-aimed fire) whenever the lane has a target for it
      // (ADDENDUM 27 B: with the structures in play an attack past its own fort marches on the enemy tower — it is not parked)
      // (merge pass, ai.bombardOurs: the flank-only player — no personal jobs aim its shots — still parks in its own fort and shoots
      // with «Обстрел» until the siege below sends it on)
      if (A.bombardHold && level !== 'rookie' && (cmd === 'hold' || (cmd === 'attack' && ours && (A.bombardOurs || !(TR().structOn && TR().structOn(rs))))) && TR()._.bombardTarget(rs, side, lane)) cmd = 'bombard';
      // tuning round 2 (ai.lateFortMs): forts score only when held at the whistle — in the last lateFortMs a standing flank that
      // does not own its standing lane fort goes for it («Атаковать») instead of holding the line behind it
      if (A.lateFortMs && cmd === 'hold' && !ours && melee >= 1 && t >= clockEnd(rs) - lateOf(rs, A.lateFortMs)) cmd = 'attack';
      // ADDENDUM 27 STAGE B — the siege (FLANK.ai.siege*): the towers decide the match. With the lane fort ours (or rubble) a flank
      // that out-weighs the lane's defenders by ai.siege storms the lane's enemy tower (the centre: the Ставка); late in the clock
      // (ai.siegeLateMs before 5:00, or in an overtime) even ai.siegeLate is enough; otherwise a flank's gun that can reach the
      // structure rolls up and pounds it on its own (the engine's attack posture, no «Обстрел» — that would park the
      // flank's melee at the guns). DEFEND: enemy power ≥ ai.defendPw within ai.defendR of the own lane structure pulls the
      // flank home («Отступить» from far, «Держать» at the home line) unless it is storming.
      var SG = TR().structOn && TR().structOn(rs) ? TR().laneStruct(rs, foe, lane) : null;
      if (SG && A.siege) {
        // V89 COMMANDER IV (cfg.bal.aiSiege { siege, late, lateMs }): the siege thresholds of the slower, gentler IV fights and a
        // late window on the match's own (paced) clock — TIME.clockMs is the 5:00 clock, so a 3:00 match never reached it
        var AS9 = rs.cfg && rs.cfg.bal && rs.cfg.bal.aiSiege;
        var lateS = !!rs.ot || (AS9 ? t >= clockEnd(rs) - lateOf(rs, AS9.lateMs || 60000) : t >= K().TIME.clockMs - (A.siegeLateMs || 0)), noStorm = level === 'rookie' && t < (A.rookieNoStormMs || 0);
        var behindT = TR().towersFelled(rs, side) < TR().towersFelled(rs, foe);
        // (owner pass, ai.siegeMin: a structure is stormed by at least this many melee figures of the lane — no 3-man charges
        // into the tower guns at 0:20)
        var smin = Math.max(1, A.siegeMin || 1);
        if (cmd !== 'retreat' && ours && melee >= smin && !noStorm && sr >= (lateS || behindT ? (AS9 ? AS9.late : A.siegeLate) : (AS9 ? AS9.siege : A.siege))) cmd = 'storm';
        // merge pass (ai.siegeAny): a flank that clearly out-weighs everything the enemy has in its lane storms on through the
        // lane fort to the tower even before the fort is ours (the flank-only player's way to turn a won lane into a tower)
        else if (A.siegeAny && cmd !== 'retreat' && !ours && melee >= Math.max(smin, A.minMelee || 1) && !noStorm && sr >= A.siegeAny) cmd = 'storm';
      }
      var mine = TR().structOn && TR().structOn(rs) ? (TR().laneHome || TR().laneStruct)(rs, side, lane) : null, defendL = false;
      if (mine && A.defendR && cmd !== 'storm') {
        var pw = 0;
        rs.units.forEach(function (u) { if (u.side === foe && TR().onField(u) && TR().mobile(u) && dist(u, mine) <= A.defendR) pw += (TR().power(u, true) || 0) * u.hp / TR().hpMax(u.type); });
        if (pw >= (A.defendPw || 1)) { cmd = p.front > (F.homeY || 150) + 120 ? 'retreat' : 'hold'; defendL = true; }
      }
      // V14 COMMANDER «враг не наступает»: a COMMANDER foe never parks a lane that has melee figures (no hold / bombard stall) —
      // it presses on («Атаковать») unless it is pulled home to defend or crushed (retreat)
      if (rs.cfg && rs.cfg.bal && melee >= 1 && (cmd === 'hold' || cmd === 'bombard')) cmd = 'attack';
      if (cmd === 'storm') storming++;
      plans[lane] = { cmd: cmd, r: r, front: p.front, defend: defendL };
    });
    // warlord: hold two flanks and storm the third (a lane that is not clearly stronger stops pushing while another storms)
    if (level === 'warlord' && storming === 1 && !(rs.cfg && rs.cfg.bal)) ['L', 'C', 'R'].forEach(function (lane) {
      var pl = plans[lane]; if (pl.cmd === 'attack' && pl.r < A.storm) pl.cmd = 'hold';
    });
    ['L', 'C', 'R'].forEach(function (lane) {
      var f = rs.flank[side][lane], cmd = plans[lane].cmd;
      if (f.cmd === cmd) return;
      // COMMANDER IV «стоят на месте» (cfg.bal.holdKeepMs): a lane parked on «Держать» (no melee in it / a storm that aborted / a
      // finished retreat) is free to attack again after holdKeepMs, not the full minKeepMs (20 s of a whole lane standing)
      var HK = rs.cfg && rs.cfg.bal && rs.cfg.bal.holdKeepMs, keep = HK != null && f.cmd === 'hold' && cmd !== 'hold' ? HK : (A.minKeepMs || 0);
      if (cmd !== 'retreat' && t - (f.since || 0) < keep && f.since) return;   // anti-twitch
      if (f.cmd === 'retreat' && cmd === 'hold') return;          // a retreat ends in a hold by itself
      var inp = { kind: 'flank', side: side, lane: lane, cmd: cmd };
      if (cmd === 'hold') inp.line = Math.round(Math.max(F.lineMin || 150, Math.min(F.lineMax || 480, plans[lane].defend ? (F.lineMin || 150) : A.holdHere ? plans[lane].front : F.lineY)));
      out.push(inp);
    });
    return out;
  }
  /** design21 §2.7 «Авто-подкрепления»: with cfg.assist[side] on and the elixir bar at the cap for FLANK.assist.autoDeployCapMs,
   *  one card the veteran's buys would pick (else the cheapest), dropped onto the flank in most need (buySpot) */
  function assist(rs, side) {
    var out = [], AS = (K().FLANK || {}).assist || {};
    if (TR().v9on && TR().v9on(rs)) return out;          // V9: the reinforcements deploy themselves
    if (!rs.rt || rs.over || rs.phase === 'deploy' || !rs.cfg.assist || !rs.cfg.assist[side] || !rs.fullT || rs.fullT[side] == null) return out;
    if ((rs.t || 0) - rs.fullT[side] < (AS.autoDeployCapMs || 2000)) return out;
    var sim = TR().clone(rs), R = BC.rng, rnd = R.mulberry32(R.hash32(rs.aiSeed >>> 0, rs.ply, side === 'p1' ? 73 : 74));
    function push(inp) {
      if (out.length) return false;
      inp = Object.assign({ side: side }, inp);
      if (inp.kind === 'buy' && inp.x == null) { var bc = buySpot(sim, side, inp.unit, 'veteran', rnd); inp.x = bc.x; inp.y = bc.y; }
      if (TR().check(sim, inp)) return false;
      TR().apply(sim, inp); out.push(inp); return true;
    }
    buys(sim, side, 'veteran', push, rnd);
    if (!out.length) ['foot', 'archer', 'horse', 'grenadier'].some(function (t) { return push({ kind: 'buy', unit: t, pay: 'elixir' }); });
    return out;
  }
  /** AI.aimHold: hold the weapons that reload before the next plan; release a held, ready weapon this plan did not fire */
  function aimHolds(rs, side, level, fired, push, skip) {
    var X = K(), t = rs.t || 0, horizon = thinkMs(level) + (X.TIME.stepMs || 100), shot = {};
    fired.forEach(function (s) { shot[s.cannon] = 1; });
    rs.units.forEach(function (w) {
      if (w.side !== side || (w.type !== 'cannon' && w.type !== 'archer') || !TR().onField(w) || shot[w.id] || w.order || (skip && skip[w.id])) return;
      if (w.type === 'cannon' && !TR().crewed(rs, w)) return;
      var R = w.type === 'archer' ? X.ARCHER : X.CANNON, left = w.firedT == null ? 0 : R.reloadMs - (t - w.firedT);
      var held = w.holdT != null && w.holdT > t;
      if (left > 0 && left <= horizon && !held) push({ kind: 'aim', cannon: w.id, on: true });
      else if (left <= 0 && held) push({ kind: 'aim', cannon: w.id, on: false });
    });
  }
  /** ADDENDUM 22: the battle-time interval (ms) between two plans of a level (the UI / sim call plan that often) */
  function thinkMs(level) { var T = AI().think || {}; return T[lvl(level)] || 1000; }
  /** ADDENDUM 22: where a bought card goes — the lane under the most pressure (enemy power in it, double in our half, minus our
   *  own power there; rookie: a random lane), on the front row of the own zone (archers / cannons one row back) */
  function buySpot(rs, side, type, level, rnd) {
    var LN = K().LANES || { L: 100, C: 300, R: 500 }, lanes = ['L', 'C', 'R'], H = K().FIELD.h, lane;
    if (level === 'rookie') lane = lanes[Math.floor(rnd() * 3) % 3];
    else {
      var pr = { L: 0, C: 0, R: 0 };
      rs.units.forEach(function (u) {
        if (!TR().onField(u) || !TR().mobile(u)) return;
        var l = TR().laneOf(u.x), pw = TR().power(u, true);
        if (u.side === side) pr[l] -= pw;
        else pr[l] += pw * (Math.abs(u.y - rs.camps[side].y) < H / 2 ? 2 : 1);
      });
      // design21 §2.5: the flank whose command needs bodies (storm most, then attack / a retreating lane under pressure)
      if (TR().flankOn && TR().flankOn(rs) && type !== 'cannon' && type !== 'archer') lanes.forEach(function (l) {
        var c = rs.flank[side][l].cmd; pr[l] += c === 'storm' ? 3 : c === 'attack' ? 1 : c === 'retreat' ? 1.5 : 0;
      });
      if (type === 'cannon') { pr.C = -Infinity; }
      lane = 'C';
      lanes.forEach(function (l) { if (pr[l] > pr[lane] + 1e-9) lane = l; });
      if (type === 'cannon' && lane === 'C') lane = 'L';
    }
    var row = type === 'archer' || type === 'cannon' ? 75 : 125;
    var x = type === 'cannon' ? (lane === 'L' ? 50 : 550) : LN[lane];
    return { x: x, y: side === 'p2' ? H - row : row };
  }

  /** a release quality q for one shot: uniform in AI.aim[level] = [lo, hi] (rounded to 0.01 so logs stay readable) */
  function aimQ(level, rnd) {
    var r = (AI().aim || {})[level] || [0.5, 0.5], v = r[0] + (r[1] - r[0]) * rnd();
    return Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
  }
  /** the fewest joiners (strongest first) that bring the attack to comfortable odds; the others may march on */
  function holdSet(rs, side, level, s) {
    var att = TR().unit(rs, s.id), T = TR()._.parseTarget(rs, s.target);
    if (!att || !T) return [];
    var g = TR()._.greedyMarks(rs, null);
    var P = TR()._.participants(rs, att, T, g.acted, g.helped);
    if (P.walkIn) return [];
    var all = P.joinA.slice().sort(function (a, b) { return TR().power(b, true) - TR().power(a, true) || a.uid - b.uid; });
    var want = Math.max(W().holdWin, (AI().attackP[level] || 0.5) + 0.12), keep = [];
    for (var i = 0; i <= all.length; i++) {
      P.joinA = all.slice(0, i);
      var f = TR()._.forces(rs, att, T, P), o = TR().odds(f.bA, f.bD + P.terrain);
      keep = P.joinA;
      if (o.win >= want) break;
    }
    return keep.map(function (u) { return u.id; });
  }

  /** a foot unit standing next to an own cannon that misses a gunner steps in */
  function recrew(rs, side, push) {
    rs.units.forEach(function (c) {
      if (c.side !== side || c.type !== 'cannon') return;
      var ids = TR().crewable(rs, c.id);
      if (ids.length) push({ kind: 'crew', cannon: c.id, id: ids[0] });
    });
  }

  // ---------------------------------------------------------------- buying
  function buys(rs, side, level, push, rnd) {
    var X = K(), P = X.PRICE, PE = X.PRICE_ELIXIR, foe = other(side), w = W();
    var purse = function () { return rs.purse[side]; };
    if (level === 'rookie') {
      var RW = rs.rt ? w.rookieBuy : null, guard = 0;
      if (RW) {
        // real time: each plan the rookie wishes for a random type (rookieBuy weights) per currency and buys it if it can — it
        // saves up without a plan, wastes no money on fixed habits, and picks its lane at random (buySpot)
        (TR().canBuy(rs, side, 'foot', 'gold') === 'pay' ? ['elixir'] : ['gold', 'elixir']).forEach(function (pay) {
          if (rnd() < w.rookieStop) return;
          var tot = 0; TR().TYPES.forEach(function (t) { tot += RW[t] || 0; });
          var r0 = rnd() * tot, wish = 'foot';
          for (var ti = 0; ti < TR().TYPES.length; ti++) { r0 -= RW[TR().TYPES[ti]] || 0; if (r0 < 0) { wish = TR().TYPES[ti]; break; } }
          if (!TR().canBuy(rs, side, wish, pay)) push({ kind: 'buy', unit: wish, pay: pay });
        });
        return;
      }
      // a random affordable unit, now and then (gold or elixir)
      while (guard++ < 6) {
        if (rnd() < 0.35) break;
        var aff = [];
        TR().TYPES.forEach(function (t) {
          if (!TR().canBuy(rs, side, t, 'gold')) aff.push({ unit: t, pay: 'gold' });
          if (!TR().canBuy(rs, side, t, 'elixir')) aff.push({ unit: t, pay: 'elixir' });
        });
        if (!aff.length) break;
        var pk = aff[Math.floor(rnd() * aff.length)];
        push({ kind: 'buy', unit: pk.unit, pay: pk.pay });
      }
      return;
    }
    var mine = TR().unitsOf(rs, side), theirs = TR().unitsOf(rs, foe);
    var riders = 0; theirs.forEach(function (u) { if (u.type === 'horse') riders += TR().men(u); });
    var foeCarry = theirs.some(function (u) { return u.gold > 0; });
    var cannons = mine.filter(function (u) { return u.type === 'cannon'; }).length;
    var archers = function () { return TR().unitsOf(rs, side).filter(function (u) { return u.type === 'archer'; }).length; };
    var grens = function () { return TR().unitsOf(rs, side).filter(function (u) { return u.type === 'grenadier'; }).length; };
    /** the side's melee force: the sum of its mobile units' open-ground power (ADDENDUM 20: grenadiers are bought when the foe's is
     *  at least grenNeed × ours) */
    var meleeF = function (s2) { var f = 0; TR().unitsOf(rs, s2).forEach(function (u) { if (TR().mobile(u)) f += TR().power(u, true); }); return f; };
    var danger = theirs.some(function (u) { return TR().mobile(u) && dist(u, rs.camps[side]) < (level === 'warlord' ? w.defendRW : w.defendR) + 50; });
    // OWNER-FIX-2 ADDENDUM 24: real-time battles buy with ELIXIR only (BC.treasure.canBuy(rs, side, t, 'gold') → 'pay') — the
    // same priorities on the elixir bar; with nothing urgent the AI saves for the unit it wants instead of spamming footmen
    if (TR().canBuy(rs, side, 'foot', 'gold') === 'pay') {
      var bar = function () { return rs.elixir[side]; }, ex = 0;
      var lanePw = function (s2, type) { var n = 0; TR().unitsOf(rs, s2).forEach(function (u) { if (u.type === type && TR().onField(u)) n++; }); return n; };
      // design21 §2.5 buy fix: answer a one-type buyer (its field figures by type)
      var fc = { foot: 0, horse: 0, archer: 0, grenadier: 0, cannon: 0 }, fn = 0;
      theirs.forEach(function (u) { if (TR().onField(u) && fc[u.type] != null) { fc[u.type]++; fn++; } });
      var counter = null;
      if (level !== 'rookie' && fn >= 5) {
        // (BRAIN.swarmFoot: the foot count that makes a swarm; the tuning pass raised it 6 → 8 so two foot-squad buyers do not
        // read each other as swarms and buy grenadiers in every mirror match)
        if (fc.foot >= (w.swarmFoot || 6) && fc.foot >= 0.6 * fn) counter = cannons < K().CAPS.cannons && !TR().canBuy(rs, side, 'cannon', 'elixir') ? 'cannon' : 'grenadier';
        else if (fc.archer + fc.cannon >= 5 && fc.archer + fc.cannon >= 0.5 * fn) counter = 'horse';
        else if (fc.grenadier >= 3 && fc.grenadier >= 0.5 * fn) counter = 'archer';
      }
      var CT = K().CAPS.type || {}, flkB = TR().flankOn && TR().flankOn(rs);
      // the squad card (TREASURE_V8.SQUAD, foot ×2) lands as many figures as CAPS.units / CAPS.type leave room for; a full army buys nothing
      var full = function () { return TR().unitsOf(rs, side).filter(function (u) { return TR().mobile(u); }).length >= K().CAPS.units; };
      var capped = function (t2) {
        if (t2 === 'cannon') return cannons >= K().CAPS.cannons;
        if (full()) return true;
        var n2 = 0; TR().unitsOf(rs, side).forEach(function (u) { if (u.type === t2 && TR().onField(u)) n2++; });
        return CT[t2] != null && n2 >= CT[t2];
      };
      var keepE = lv(w.elixirKeep, level), LT = K().ELIXIR.late, CK = K().TIME.clockMs;
      // warlord: saves elixir in the 15 s before the double-elixir minute (then spends the full bar into the fill)
      if (level === 'warlord' && LT && LT.ms > 0 && rs.t >= CK - LT.ms - 15000 && rs.t < CK - LT.ms) keepE = Math.max(keepE, K().ELIXIR.cap - 3);
      while (ex++ < 4) {
        var want;
        if (danger) want = 'foot';
        else if (counter && !TR().canBuy(rs, side, counter, 'elixir')) want = counter;
        else if (level === 'warlord' && lanePw(foe, 'horse') >= w.counterHorse && grens() < w.grenMax) want = 'grenadier';   // counter-buy: heavy foot v cavalry
        else if (P.grenadier && grens() < w.grenKeep && meleeF(foe) >= (w.grenNeedRt != null ? w.grenNeedRt : w.grenNeed) * meleeF(side)) want = 'grenadier';   // (grenNeedRt: the real-time elixir threshold)
        else if (archers() < (flkB ? Math.max(w.archerKeep, lv(w.flankArchers, level)) : w.archerKeep)) want = 'archer';
        else if ((level === 'warlord' || (flkB && lv(w.flankCannon, level))) && cannons < K().CAPS.cannons && w.warCannon) want = 'cannon';
        else if ((w.heavyBuyRt != null ? w.heavyBuyRt : w.heavyBuy) && grens() < (w.heavyBuyRt != null ? w.heavyBuyRt : w.heavyBuy)) want = 'grenadier';   // (heavyBuyRt: real time)
        else want = 'horse';
        // CAPS.type (design21): a capped type falls back to the next card instead of hoarding the bar
        // (BRAIN.capFallback: the order of the fallback cards; tuning pass: horse, archer, foot — grenadiers were bought in every
        // match only because the riders hit their cap)
        if (capped(want)) { want = (w.capFallback || ['horse', 'grenadier', 'foot', 'archer']).filter(function (t2) { return !capped(t2); })[0]; if (!want) break; }
        if (bar() - (danger ? 0 : keepE) < PE[want]) break;
        if (!push({ kind: 'buy', unit: want, pay: 'elixir' })) break;
        if (want === 'cannon') cannons++;
      }
      return;
    }
    // elixir first (it only trickles in, and the unit cap would waste it): a rider (a footman when the Camp is in danger) once it
    // can, keeping elixirKeep in reserve
    var e = 0;
    while (e++ < 3) {
      var keep = lv(w.elixirKeep, level);
      var ep = danger ? 'foot' : rs.elixir[side] - keep >= PE.horse ? 'horse' : null;
      if (!ep || rs.elixir[side] - keep < PE[ep]) break;
      if (!push({ kind: 'buy', unit: ep, pay: 'elixir' })) break;
    }
    var g2 = 0;
    while (purse() >= P.foot && g2++ < 12) {
      var pick;
      if (danger) pick = 'foot';
      else if (riders > 5 && mine.filter(function (u) { return u.type === 'foot'; }).length < 4) pick = 'foot';
      else if (P.grenadier && grens() < w.grenKeep && purse() >= P.grenadier && meleeF(foe) >= w.grenNeed * meleeF(side)) pick = 'grenadier'; // ADDENDUM 20: heavy melee when out-muscled
      else if (archers() < w.archerKeep && purse() >= P.archer) pick = 'archer'; // keep a couple of archers for ranged support
      else if (foeCarry && purse() >= P.horse) pick = 'horse';                   // a rider to chase an enemy carrier
      else if (purse() >= P.cannon && cannons < 3 && rs.round <= w.cannonUntil) pick = 'cannon';
      else if (w.heavyBuy && P.grenadier && purse() >= P.grenadier && grens() < w.heavyBuy) pick = 'grenadier'; // ADDENDUM 20
      else if (purse() >= P.horse) pick = 'horse';
      else pick = 'foot';
      if (!push({ kind: 'buy', unit: pick, pay: 'gold' })) {
        if (pick !== 'foot' && push({ kind: 'buy', unit: 'foot', pay: 'gold' })) continue;
        break;
      }
      if (pick === 'cannon') cannons++;
    }
  }

  // ---------------------------------------------------------------- strikes
  function attackers(rs, side) {
    return rs.units.filter(function (u) { return u.side === side && TR().mobile(u) && !TR().fresh(rs, u) && !TR().carrying(u) && !u.acted; });
  }
  function candTargets(rs, side, u) {
    var X = K(), R = X.MOVE[u.type] + X.CONTACT + 5, out = [];
    rs.units.forEach(function (e) { if (e.side !== side && dist(u, e) <= R) out.push(e.id); });
    rs.islands.forEach(function (isl) { if (isl.owner !== side && dist(u, isl.gates[side]) <= R) out.push('gate:' + isl.id); });
    if (TR().structOn && TR().structOn(rs)) {
      // ADDENDUM 27 STAGE B: the enemy Ставка / towers within reach
      TR().structList(rs, other(side)).forEach(function (S) { if (dist(u, TR().structFace(S)) <= R) out.push(S.id); });
      return out;
    }
    var cp = rs.camps[other(side)];
    if (dist(u, cp) <= R) out.push('camp:' + other(side));
    return out;
  }
  /** in the assault only fights that matter: the Camp, a carrier, a cannon, the castle late, a squad near home or in the way */
  function assaultTarget(rs, side, u, t) {
    if (t.indexOf('camp:') === 0 || isStruct(t)) return true;
    var foeCamp = rs.camps[other(side)];
    if (t.indexOf('gate:') === 0) { var gi = TR().island(rs, t.slice(5)); return !!gi && gi.gold > 0; }
    var e = TR().unit(rs, t);
    if (!e) return false;
    if (e.gold > 0 || e.type === 'cannon') return true;
    if (dist(e, rs.camps[side]) < W().defendR) return true;
    if (foeCamp.fallen) return true;     // ADDENDUM 19: the enemy General is down — every enemy troop is the objective now
    return dist(e, foeCamp) < dist(u, foeCamp) + 40;
  }
  function chooseStrikes(rs, side, level, jitter, pos) {
    var w = W(), list = [], WV = rs.rt ? (K().AUTO || {}).wave : null, H = K().FIELD.h;
    attackers(rs, side).forEach(function (u) {
      // AUTO.wave: behind the own rally line a unit leaves forts / the Camp to its lane's wave (no lone rider rushing a fort)
      var behind = WV && WV.y > 0 && (side === 'p2' ? H - u.y : u.y) < WV.y - WV.tol;
      candTargets(rs, side, u).forEach(function (t) {
        if (behind && (t.indexOf('gate:') === 0 || t.indexOf('camp:') === 0 || isStruct(t))) return;
        if (pos && pos.assault && !assaultTarget(rs, side, u, t)) return;
        var e = evalAttack(rs, u.id, t, level, pos && pos.assault);
        if (e && e.ok && e.ev > w.minEv) list.push({ id: u.id, target: t, ev: jitter(e.ev) });
      });
    });
    list.sort(function (a, b) { return b.ev - a.ev || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
    // greedy: one attack per attacker, re-scored on a scratch clone so later fights see the helpers already taken
    var scratch = TR().clone(rs), chosen = [], used = {};
    for (var i = 0; i < list.length && chosen.length < 6; i++) {
      var c = list[i];
      if (used[c.id]) continue;
      var e2 = evalAttack(scratch, c.id, c.target, level, pos && pos.assault);
      if (!e2 || !e2.ok || e2.ev <= w.minEv) continue;
      var r = TR().apply(scratch, { kind: 'attack', id: c.id, target: c.target, side: side });
      if (!r.ok) continue;
      used[c.id] = 1;
      e2.pv.joinA.forEach(function (j) { used[j] = 1; });
      chosen.push({ id: c.id, target: c.target, ev: e2.ev, joinA: e2.pv.joinA });
    }
    var top = AI().seqTop[level] || 0;
    if (top > 1 && chosen.length > 1) chosen = sequence(rs, side, level, chosen, Math.min(top, chosen.length));
    return chosen;
  }
  /** warlord sequencing: every order of the top attacks under the greedy helper rule; keeps the best Σ EV */
  function sequence(rs, side, level, chosen, top) {
    var head = chosen.slice(0, top), tail = chosen.slice(top);
    var best = null, bv = -Infinity;
    permute(head).forEach(function (p) {
      var sc = TR().clone(rs), sum = 0, okAll = true;
      p.forEach(function (c) {
        var e = evalAttack(sc, c.id, c.target, level);
        if (!e) { okAll = false; return; }
        sum += e.ev;
        TR().apply(sc, { kind: 'attack', id: c.id, target: c.target, side: side });
      });
      if (okAll && sum > bv + 1e-9) { bv = sum; best = p; }
    });
    return (best || head).concat(tail);
  }
  function permute(a) {
    if (a.length <= 1) return [a.slice()];
    var out = [];
    a.forEach(function (x, i) { permute(a.slice(0, i).concat(a.slice(i + 1))).forEach(function (r) { out.push([x].concat(r)); }); });
    return out;
  }

  // ---------------------------------------------------------------- cannon shots
  /** what is left of a fire target, in HP points (ADDENDUM 20; guards: their count, a held gate: its holders' HP, a fort: its
   *  structural hits) */
  function hitsLeft(rs, side, t) {
    var u = TR().unit(rs, t);
    if (u) return u.hp;
    if (isStruct(t)) { var S = TR().structOf(rs, t); return S && !S.down ? S.hp : 0; }
    if (t.indexOf('fort:') === 0) { var fi = TR().island(rs, t.slice(5)); return fi && !fi.rubble ? fi.hp : 0; }
    if (t.indexOf('gate:') === 0) {
      var isl = TR().island(rs, t.slice(5));
      if (isl.owner === 'npc') return isl.guards[side];
      var n = 0; TR()._.holders(rs, isl, isl.owner).forEach(function (h) { n += h.hp; }); return n;
    }
    return rs.camps[other(side)].hp;
  }
  /** HP points one hit of weapon c takes from target t (ADDENDUM 20; shelter in a standing fort halves a cannonball) */
  function shotPts(rs, side, c, t) {
    var by = c.type === 'archer' ? 'archer' : 'cannon', u = TR().unit(rs, t);
    if (t.indexOf('fort:') === 0) return 1;
    if (isStruct(t) || (t.indexOf('camp:') === 0 && TR().structOn && TR().structOn(rs))) return ((K().STRUCT || {}).dmg || {}).cannon || 20;
    if (t.indexOf('camp:') === 0) return TR().dmgPts(by, 'general');
    if (!u && t.indexOf('gate:') === 0) {
      // a held gate: the ball strikes its first holder (an NPC guard stack loses 1)
      var gi = TR().island(rs, t.slice(5)), hs = gi && gi.owner !== 'npc' ? TR()._.holders(rs, gi, gi.owner) : [];
      u = hs[0] || null;
    }
    if (!u) return 1;
    var pts = TR().dmgPts(by, u.type), isl = TR().islandAt(rs, u), F = K().FORTS || {};
    if (by === 'cannon' && isl && !isl.rubble && F.shelter != null) pts = Math.max(1, Math.round(pts * F.shelter / 100));
    return pts;
  }
  function shots(rs, side, level, strikes, rnd) {
    var A = AI(), w = W(), out = [], rem = {}, held = [], shotUnits = {};
    var cannons = rs.units.filter(function (u) { return u.side === side && (u.type === 'cannon' || u.type === 'archer') && !TR().canFire(rs, u.id); });
    var focus = {};
    if (level === 'warlord') strikes.forEach(function (s) { focus[s.target] = 1; });
    // a target this turn's melee already goes for: a shot that kills it would cancel that fight (its strike turns risky), so
    // veteran / warlord shoot elsewhere when they can (strikeShot multiplies such a shot's value)
    var struck = {}; strikes.forEach(function (s) { struck[s.target] = 1; });
    var raid = {};
    rs.islands.forEach(function (isl) { if (isl.owner !== side && (isl.gold > 0 || isl.id === 'big')) raid[isl.id] = 1; });
    /** value of one cannon hit on fort `isl` (ADDENDUM 20): only an ENEMY-owned fort (an own or neutral fort is never worth
     *  a ball on purpose — play-tests had veteran guns pounding neutral walls from round 1); more while enemy troops shelter in it */
    function fortV(isl) {
      if (!isl || isl.rubble || isl.owner === side || isl.owner === 'npc' || !isl.owner || !(w.fortShot > 0)) return 0;
      var held2 = TR()._.holders(rs, isl, isl.owner).length > 0;
      return w.fortShot * (held2 ? w.fortHeld : 1) * (1 + (isl.hpMax - isl.hp) / Math.max(1, isl.hpMax));
    }
    cannons.forEach(function (c) {
      if (level === 'rookie' && rnd() >= A.fireP.rookie) return;
      var ts = TR().fireTargets(rs, c.id).filter(function (t) {
        if (rem[t.target] == null) rem[t.target] = hitsLeft(rs, side, t.target);
        // a held gate and its holders are the same men: never shoot both in one turn (the first shot may leave the other gone)
        if (held.indexOf(t.target) >= 0) return false;
        if (t.target.indexOf('gate:') === 0) {
          var gi = TR().island(rs, t.target.slice(5));
          if (gi.owner !== 'npc' && TR()._.holders(rs, gi, gi.owner).some(function (h) { return shotUnits[h.id]; })) return false;
        }
        return rem[t.target] > (level !== 'rookie' && t.target.indexOf('gate:') === 0 ? w.gateKeep : 0);
      });
      if (!ts.length) return;
      var best = null, bv = -1;
      ts.forEach(function (t) {
        var v;
        if (t.blocked) {
          // ADDENDUM 15/20: the line is blocked — the ball will hit that fort for sure; only worth it when the fort is
          v = fortV(TR().island(rs, t.blocked));
          if (level === 'rookie' && v <= 0) return;
          if (v <= 0) return;
        } else if (t.target.indexOf('fort:') === 0) {
          v = fortV(TR().island(rs, t.target.slice(5))) * t.p / 100;
          if (level === 'rookie') return;
        } else if (level === 'rookie') v = 1000 - t.d;
        else {
          var u = TR().unit(rs, t.target);
          if (u) {
            v = u.type === 'cart' ? w.cartShot : u.type === 'horse' ? w.horseShot : u.type === 'grenadier' ? w.grenShot :
              u.type === 'cannon' ? (TR().cannonState(rs, u) === 'silenced' ? 0.3 : w.cannonShot * (u.hp <= shotPts(rs, side, c, t.target) ? 2 : 1)) :
              u.type === 'gunner' ? w.gunnerShot + (lastGunner(rs, u) ? w.silence : 0) : w.footShot;
            // ADDENDUM 20: a hit takes only a share of the HP — worth that share of a kill (a wounded target is a better shot)
            if (u.type !== 'cannon') v *= Math.min(1, shotPts(rs, side, c, t.target) / Math.max(1, rem[t.target]));
            if (u.gold > 0) v += u.gold * 0.5;
            if (focus[t.target] && rem[t.target] > shotPts(rs, side, c, t.target)) v += 2;
            if (struck[t.target] && rem[t.target] <= shotPts(rs, side, c, t.target)) v *= w.strikeShot;
            // ADDENDUM 20: a shot that could fell this turn's melee target would cancel that fight (the strike turns risky and
            // is dropped) — and with HP a shot rarely fells anything, so the fight is worth more: veteran / warlord hold fire
            if (struck[t.target] && rem[t.target] <= shotPts(rs, side, c, t.target) && !(w.strikeShot > 0.99)) v = -1;
          } else if (t.target.indexOf('gate:') === 0) v = raid[t.target.slice(5)] ? w.gateShot : 1;
          else if (isStruct(t.target)) v = w.structShot;           // ADDENDUM 27 STAGE B: a ball at the Ставка / a tower
          else v = 3;
          v *= t.p / 100;
        }
        if (v > bv + 1e-9) { bv = v; best = t; }
      });
      if (!best || (level !== 'rookie' && bv < W().shotMin && !best.blocked && best.target.indexOf('fort:') !== 0)) return;
      if (!best || (level !== 'rookie' && (best.blocked || best.target.indexOf('fort:') === 0) && bv < W().shotMin * 0.5)) return;
      out.push({ cannon: c.id, target: best.target });
      if (!best.blocked) rem[best.target] -= shotPts(rs, side, c, best.target);
      if (TR().unit(rs, best.target)) shotUnits[best.target] = 1;
      if (best.target.indexOf('gate:') === 0) {
        var isl = TR().island(rs, best.target.slice(5));
        if (isl.owner !== 'npc') TR()._.holders(rs, isl, isl.owner).forEach(function (h) { held.push(h.id); });
      }
    });
    return { list: out, rem: rem, holders: held };
  }

  // ---------------------------------------------------------------- movement jobs
  // arc of slots around a point, opening toward `side` (no trig: a fixed direction table)
  var ARC = [[0, 1], [0.6, 0.8], [-0.6, 0.8], [0.92, 0.39], [-0.92, 0.39], [1, 0], [-1, 0], [0.3, 0.95], [-0.3, 0.95], [0.8, 0.6], [-0.8, 0.6]];
  function arcSlots(rs, side, tp, n, radius) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = ARC[i % ARC.length], rr = radius + (i >= ARC.length ? 50 : 0);
      var p = pt(tp.x + a[0] * rr, tp.y - fwd(side) * a[1] * rr);
      out.push(TR()._.pushOut(rs, side, pt(Math.max(30, Math.min(570, p.x)), Math.max(20, Math.min(980, p.y)))));
    }
    return out.sort(function (p, q) { return p.x - q.x || p.y - q.y; });
  }
  /** a stable spot per unit (lateral by uid) short of a target point, so a group does not reshuffle every turn */
  function slotFor(rs, side, tp, u, back) {
    var w = W(), lat = ((u.uid % 5) - 2) * w.lateral;
    var p = pt(tp.x + lat, tp.y - fwd(side) * back);
    return TR()._.pushOut(rs, side, pt(Math.max(30, Math.min(570, p.x)), Math.max(20, Math.min(980, p.y))));
  }
  /* ADDENDUM 21: idle units march up their lanes by themselves (BC.treasure auto-march), so the AI only gives orders where they
   * beat the march: DEFEND the Camp (move + hold), INTERCEPT an enemy carrier (a persistent attack) or a sack, RECREW a gun,
   * SCREEN a carrier (warlord), LOAD an own fort's gold, HOLD the castle (holdFort units), WAIT (veteran / warlord: an idle unit
   * whose automatic charge would be a bad fight holds its ground instead), GROUP each lane's idle melee units (groupLane) so they
   * arrive together. Every other own order (a move / an attack no job asks for any more) is stopped → the unit marches on. */
  function moves(rs, side, level, busy, push, jitter, pos, risky) {
    var w = W(), X = K(), foe = other(side);
    risky = risky || {};
    void jitter; void pos;
    var free = rs.units.filter(function (u) { return u.side === side && TR().mobile(u) && !busy[u.id] && !TR().fresh(rs, u); });
    var carriers = free.filter(function (u) { return TR().carrying(u); });
    var idle = free.filter(function (u) { return !TR().carrying(u); });
    var assign = {};
    var camp = rs.camps[side];
    var foeCarriers = rs.units.filter(function (u) { return u.side === foe && u.gold > 0; });
    function take(u, to, tag) { if (assign[u.id]) return false; assign[u.id] = { to: to, tag: tag || 'hold' }; return true; }
    function chase(u, target, tag) { if (assign[u.id]) return false; assign[u.id] = { target: target, tag: tag || 'attack' }; return true; }
    function nearest(list, p, n, filter) {
      return list.filter(function (u) { return !assign[u.id] && (!filter || filter(u)); }).sort(function (a, b) { return dist(a, p) - dist(b, p) || a.uid - b.uid; }).slice(0, n);
    }

    // DEFEND: enemies near the own Camp → enough power between them and the Camp (Camp helpers)
    // (a fallen General's Camp can no longer be attacked: nothing to defend there)
    // ADDENDUM 27 STAGE B: in real time every standing own structure (the Ставка and both towers) is defended the same way
    var homes = TR().structOn && TR().structOn(rs) ? TR().structList(rs, side).map(function (S) { return TR().structFace(S); }) : camp.fallen ? [] : [camp];
    homes.forEach(function (hp0) {
      var invaders = rs.units.filter(function (u) { return u.side === foe && TR().mobile(u) && dist(u, hp0) < (level === 'warlord' ? w.defendRW : w.defendR); });
      if (!invaders.length) return;
      var invF = 0; invaders.forEach(function (u) { invF += TR().power(u, false); });
      var ds = nearest(idle, hp0, 8), got = 0, picked = [];
      for (var i = 0; i < ds.length && got < invF + (level === 'warlord' ? w.reserveDefendW : w.reserveDefend); i++) { picked.push(ds[i]); got += TR().power(ds[i], false); }
      var sl = arcSlots(rs, foe, hp0, picked.length, 70); // the arc opens toward the enemy
      picked.sort(function (a, b) { return a.x - b.x; }).forEach(function (u, j) { take(u, sl[j], 'defend'); });
    });
    // INTERCEPT enemy carriers (a persistent attack: the chase goes on until the carrier falls) and sacks within reach
    foeCarriers.forEach(function (c) {
      if (risky[c.id]) return;          // a shot may fell it first: no order on a target that can be gone
      nearest(idle, c, 2, function (u) { return dist(u, c) - X.CONTACT <= X.MOVE[u.type] * (w.interceptTurns + 1); })
        .forEach(function (h) { chase(h, c.id, 'intercept'); });
    });
    rs.sacks.forEach(function (s) {
      nearest(idle, s, 1, function (u) { return TR().capacity(u) > 0 && dist(u, s) - X.CONTACT <= X.MOVE[u.type] * w.interceptTurns; })
        .forEach(function (h) { take(h, pt(s.x, s.y), 'sack'); });
    });
    // RECREW: a cannon that lost a gunner calls the nearest foot unit to the free place beside the barrel
    rs.units.forEach(function (c) {
      if (c.side !== side || c.type !== 'cannon' || TR().gunnersOf(rs, c).length >= X.GUNNER.per) return;
      if (TR().crewable(rs, c.id).length) return;
      var gi = 0; while (gi < (c.gunners || []).length && c.gunners[gi] && TR().unit(rs, c.gunners[gi])) gi++;
      var spot = TR().gunnerSpot(c, Math.min(gi, X.GUNNER.per - 1));
      nearest(idle, c, 1, function (u) { return u.type === 'foot' && dist(u, c) - X.CONTACT <= X.MOVE.foot * w.recrewTurns; })
        .forEach(function (u) { take(u, pt(spot.x, c.y + (side === 'p1' ? 40 : -40)), 'recrew'); });
    });
    // SCREEN (warlord): a horse squad between our carrier and the nearest enemy
    if (level === 'warlord') {
      carriers.forEach(function (c) {
        var en = rs.units.filter(function (e) { return e.side === foe && TR().mobile(e); }).sort(function (a, b) { return dist(a, c) - dist(b, c); })[0];
        if (!en || dist(en, c) > w.screenR) return;
        var mid = pt((c.x + en.x) / 2, (c.y + en.y) / 2);
        nearest(idle, mid, 1, function (u) { return u.type === 'horse'; }).forEach(function (h) { take(h, mid, 'screen'); });
      });
    }
    // LOAD: own islands with gold get a carrier inside
    rs.islands.forEach(function (isl) {
      if (isl.owner !== side || isl.gold <= 0) return;
      if (rs.units.some(function (u) { return u.side === side && TR().mobile(u) && TR().islandAt(rs, u) === isl && !TR().carrying(u) && TR().capacity(u) > 0; })) return;
      nearest(idle, isl, 1, function (u) { return TR().capacity(u) > 0 && dist(u, isl) < 260; }).forEach(function (u) { take(u, pt(isl.yards[side].x, isl.yards[side].y), 'load'); });
    });
    // HOLD the castle: holdFort units (infantry / grenadiers first) garrison it while the side owns it standing
    var flk = TR().flankOn && TR().flankOn(rs);     // design21: the flank layer garrisons, rallies, waits and paces the waves
    var big = TR().island(rs, 'big'), nHold = flk ? 0 : lv(w.holdFort, level);
    if (nHold > 0 && big && big.owner === side && !big.rubble) {
      var inside = idle.filter(function (u) { return !assign[u.id] && TR().islandAt(rs, u) === big && u.type !== 'archer'; }).slice(0, nHold);
      inside.forEach(function (u) { take(u, pt(u.x, u.y), 'fort'); });
      nearest(idle, big, nHold - inside.length, function (u) { return (u.type === 'foot' || u.type === 'grenadier') && dist(u, big) < 300; })
        .forEach(function (u) { take(u, pt(big.yards[side].x, big.yards[side].y), 'fort'); });
    }
    // RALLY (ADDENDUM 22, veteran / warlord): while our field army is weaker than the enemy's (power < rally × theirs), fresh
    // reinforcements in our own third gather at a rally point of their lane instead of walking into the enemy one by one; they
    // are released (→ march, grouped) once rallyN stand there or the balance is restored
    var rallyK = flk ? 0 : lv(w.rally, level);
    if (rallyK > 0 && rs.rt) {
      var pw = function (s2) { var f = 0; rs.units.forEach(function (u) { if (u.side === s2 && TR().mobile(u) && TR().onField(u)) f += TR().power(u, true); }); return f; };
      var mine = pw(side), theirs = pw(foe), H = K().FIELD.h, LN = K().LANES || { L: 100, C: 300, R: 500 };
      if (mine < rallyK * theirs) {
        var home = idle.filter(function (u) { return !assign[u.id] && Math.abs(u.y - camp.y) < w.rallyY + 60 && u.type !== 'archer'; });
        ['L', 'C', 'R'].forEach(function (lane) {
          var us = home.filter(function (u) { return u.wing === lane; });
          if (!us.length || us.length >= w.rallyN) return;
          us.forEach(function (u) {
            if (TR()._.nearestFoe(rs, u, X.MOVE[u.type] + X.CONTACT)) return;   // an enemy at hand: fight it (auto)
            take(u, pt(LN[lane] + ((u.uid % 3) - 1) * 40, side === 'p1' ? w.rallyY : H - w.rallyY), 'rally');
          });
        });
      }
    }
    // WAIT (veteran / warlord): an idle unit whose automatic charge would be a bad fight holds its ground this turn
    var waitK = flk ? 0 : level === 'rookie' ? (rs.rt ? w.rookieWait : 0) : w.waitWin;
    if (waitK > 0) {
      idle.forEach(function (u) {
        if (assign[u.id] || u.order) return;
        var a = TR()._.autoAction(rs, u);
        if (!a || a.kind !== 'fight' || risky[a.target]) return;
        var e = evalAttack(rs, u.id, a.target, level);
        if (e && !e.ok && e.pv.win < waitK && e.ev < 0) take(u, pt(u.x, u.y), 'wait');
      });
    }
    // emit: orders (skip when the unit already has the same one), then stop every order no job asks for (→ auto-march)
    Object.keys(assign).sort(function (a, b) { return TR().unit(rs, a).uid - TR().unit(rs, b).uid; }).forEach(function (id) {
      var u = TR().unit(rs, id), a = assign[id];
      if (a.target) {
        if (u.order && u.order.kind === 'attack' && u.order.target === a.target) return;
        if (!push({ kind: 'attack', id: id, target: a.target }) && u.order && u.order.kind === 'attack') push({ kind: 'stop', ids: [id] });
        return;
      }
      if (u.order && u.order.kind === 'move' && dist(u.order.to, a.to) <= 12) return;
      push({ kind: 'order', ids: [id], to: a.to, one: true });
    });
    free.forEach(function (u) {
      if (assign[u.id] || !u.order || u.order.kind === 'home' || u.order.kind === 'loop') return;
      push({ kind: 'stop', ids: [u.id] });
    });
    // GROUP: each lane's idle melee units march as one group (they arrive together, at the slowest one's pace)
    if (!flk && lv(w.groupLane, level) > 0) {
      ['L', 'C', 'R'].forEach(function (lane) {
        var us = idle.filter(function (u) { return !assign[u.id] && u.type !== 'archer' && u.wing === lane; });
        if (us.length < 2 || !us.some(function (u) { return !u.group; })) return;
        push({ kind: 'group', ids: us.map(function (u) { return u.id; }) });
      });
    }
    // HAUL: carriers keep their home / loop order; a carrier whose order got lost goes home
    carriers.forEach(function (c) {
      if (!c.order || (c.order.kind !== 'home' && c.order.kind !== 'loop')) {
        var b = K().FIELD.band;
        push({ kind: 'order', ids: [c.id], to: pt(c.x, side === 'p1' ? b - 10 : K().FIELD.h - b + 10) });
      }
    });
  }
  function wingIsland(wing) { return wing === 'L' ? 'w' : wing === 'R' ? 'e' : 'big'; }
  /** where an enemy carrier will stand after its next walk */
  function predict(rs, c) {
    var o = c.order;
    if (!o || (o.kind !== 'home' && o.kind !== 'move')) return { x: c.x, y: c.y };
    var r = TR()._.simWalk(rs, c, o.to, {});
    return r.to;
  }

  // ---------------------------------------------------------------- deployment (OWNER-FIX-2 ADDENDUM 18)
  /* deploy(rs, side, opts) → { template, events }: places every starting unit of `side` through BC.treasure.place() on the cells
   * of one formation TEMPLATE (own frame: x, row 1..3 counted from the own edge; p2 mirrors y only, like the engine lineup), then
   * autoDeploy() for anything left (a gunner that found no room). opts = { level, template } — template forces one (sim / tests).
   * Templates (cells per unit type; units of a type are assigned left → right by their default x; each cannon brings its gunner
   * one row behind):
   *   classic       the default chess formation (horses on the King's row, archers, then infantry + flank cannons in front)
   *   leftHook      3 horses + 2 foot massed on the left front, the other 3 foot behind them, cannons on the right flank
   *   rightHook     the mirror of leftHook
   *   centrePunch   a cavalry wedge in the centre (one horse in the front gap, two right behind the infantry), archers on
   *                 the wings, cannons on the flanks
   *   archerScreen  archers in the front row, the infantry behind them, horses on the King's row
   *   refusedLeft   the left held back by both cannons (row 2) behind an archer screen; infantry and cavalry massed right
   *   refusedRight  the mirror of refusedLeft
   * ADDENDUM 20: every template also lists grenadier cells — a preference list of 5 (the first START.grenadier are used; the
   * classic / archer screen put them in the infantry row between the footmen, the hooks next to the massed wing, the refused
   * flanks with the massed wing). A taken or missing cell falls back to the nearest free cell like any other unit.
   * chooseTemplate(rs, side, level) → name, deterministic from rs.aiSeed + side + level (never the dice seed): rookie mostly
   * classic; veteran / warlord a weighted spread, and a little counter-aware when the opponent's placement is already known
   * (enemy mobile troops massed on one side → refuse that flank; massed in the centre → archer screen). The UI calls it
   * before the player is done, so the counter only fires when ≥ 6 enemy mobile units already stand on the field. */
  var TEMPLATE_NAMES = ['classic', 'leftHook', 'rightHook', 'centrePunch', 'archerScreen', 'refusedLeft', 'refusedRight'];
  var TPL = {
    // design21 V2 lineup: 3 horses, 3 archers, 5 foot, START.grenadier grenadier(s), 2 cannons — classic = the default formation
    classic:      { cannon: [[50, 3], [550, 3]], archer: [[150, 2], [250, 2], [300, 2], [450, 2]], shield: [[350, 2]], horse: [[100, 1], [200, 1], [500, 1]],
                    foot: [[150, 3], [200, 3], [250, 3], [400, 3], [450, 3]], grenadier: [[350, 3], [300, 3], [100, 3], [500, 3]] },   // owner V10 set6: classic = the default lineup (4 archers + warrior monk)
    leftHook:     { cannon: [[450, 3], [550, 3]], horse: [[50, 3], [100, 3], [150, 3]], foot: [[200, 3], [250, 3], [100, 2], [150, 2], [200, 2]],
                    archer: [[300, 3], [350, 3], [250, 2]], grenadier: [[50, 2], [300, 2], [200, 1], [100, 1], [400, 1]] },
    centrePunch:  { cannon: [[50, 3], [550, 3]], foot: [[150, 3], [200, 3], [250, 3], [350, 3], [400, 3]], horse: [[300, 3], [250, 2], [350, 2]],
                    archer: [[100, 2], [150, 2], [450, 2]], grenadier: [[450, 3], [200, 2], [400, 2], [100, 3], [500, 3]] },
    archerScreen: { cannon: [[50, 3], [550, 3]], archer: [[150, 3], [300, 3], [450, 3]], foot: [[150, 2], [250, 2], [300, 2], [350, 2], [450, 2]],
                    horse: [[100, 1], [200, 1], [500, 1]], grenadier: [[200, 3], [400, 3], [250, 3], [100, 3], [500, 3]] },
    refusedLeft:  { cannon: [[100, 2], [200, 2]], archer: [[50, 3], [100, 3], [150, 3]], foot: [[200, 3], [300, 3], [350, 3], [400, 3], [300, 2]],
                    horse: [[450, 3], [500, 3], [550, 3]], grenadier: [[250, 3], [400, 2], [350, 2], [450, 2], [550, 2]] }
  };
  function mirrorTpl(t) {
    var o = {};
    Object.keys(t).forEach(function (k) { o[k] = t[k].map(function (c) { return [K().FIELD.w - c[0], c[1]]; }); });
    return o;
  }
  TPL.rightHook = null; TPL.refusedRight = null;       // built lazily (they need the field width)
  function tpl(name) {
    if (name === 'rightHook') return TPL.rightHook || (TPL.rightHook = mirrorTpl(TPL.leftHook));
    if (name === 'refusedRight') return TPL.refusedRight || (TPL.refusedRight = mirrorTpl(TPL.refusedLeft));
    return TPL[name] || TPL.classic;
  }
  /** the template's target cells for the side's units in hand-or-field: [{ id, x, y }] (cannons first) */
  function templateCells(rs, side, name) {
    var T = tpl(name), D = (TR().deployDims && TR().deployDims(rs)) || K().DEPLOY || { cell: 50 }, H = K().FIELD.h, out = [], def = {};
    K().LINEUP.forEach(function (r) { def[side + ':' + r.key] = r.x; });
    ['cannon', 'horse', 'foot', 'archer', 'shield', 'grenadier'].forEach(function (type) {   // owner V10 set6: + shield (warrior monk)
      var us = rs.units.filter(function (u) { return u.side === side && u.type === type && !u.escort; })
        .sort(function (a, b) { return (def[a.id] != null ? def[a.id] : 300) - (def[b.id] != null ? def[b.id] : 300) || a.uid - b.uid; });
      // grenadier cells are listed in preference order (only START.grenadier of them are used): take the first n, then sort
      var cells = (T[type] || []).slice(0, type === 'grenadier' ? us.length : undefined).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      us.forEach(function (u, i) {
        var c = cells[i]; if (!c) return;
        var y = c[1] * D.cell - D.cell / 2;
        out.push({ id: u.id, x: c[0], y: side === 'p2' ? H - y : y });
      });
    });
    return out;
  }
  function chooseTemplate(rs, side, level) {
    level = lvl(level);
    var R = BC.rng, rnd = R.mulberry32(R.hash32(rs.aiSeed >>> 0, 0xDE9, side === 'p1' ? 1 : 2));
    var r0 = rnd(), r1 = rnd(), r2 = rnd();
    if (level === 'rookie') {
      if (r0 < 0.7) return 'classic';
      return TEMPLATE_NAMES[1 + Math.floor(r1 * (TEMPLATE_NAMES.length - 1))];
    }
    // a little counter-aware: only when the opponent's placement is already known
    var foes = rs.units.filter(function (u) { return u.side === other(side) && TR().mobile(u) && TR().onField(u); });
    if (foes.length >= 6 && r2 < (level === 'warlord' ? 0.6 : 0.35)) {
      var m = 0, hc = 0, h = 0;
      foes.forEach(function (u) { m += u.x - K().FIELD.w / 2; if (u.type === 'horse') { h++; if (Math.abs(u.x - K().FIELD.w / 2) <= 100) hc++; } });
      m /= foes.length;
      if (m < -60) return 'refusedLeft';
      if (m > 60) return 'refusedRight';
      if (h && hc * 2 >= h) return 'archerScreen';
    }
    var wts = { classic: 1.4, leftHook: 1, rightHook: 1, centrePunch: 1.2, archerScreen: 1.2, refusedLeft: 0.8, refusedRight: 0.8 }, sum = 0;
    TEMPLATE_NAMES.forEach(function (n) { sum += wts[n]; });
    var pick = r1 * sum;
    for (var i = 0; i < TEMPLATE_NAMES.length; i++) { pick -= wts[TEMPLATE_NAMES[i]]; if (pick < 0) return TEMPLATE_NAMES[i]; }
    return 'classic';
  }
  function deploy(rs, side, opts) {
    opts = opts || {};
    var name = opts.template && TEMPLATE_NAMES.indexOf(opts.template) >= 0 ? opts.template : chooseTemplate(rs, side, opts.level);
    var events = [];
    if (rs.phase !== 'deploy') return { template: name, events: events };
    // start from an empty zone (a re-deploy moves everything), then the template cell by cell
    rs.units.forEach(function (u) { if (u.side === side && TR().onField(u) && u.type !== 'gunner' && !u.escort) events = events.concat(TR().unplace(rs, side, u.id).events); });
    rs.units.forEach(function (u) { if (u.side === side && TR().onField(u) && !u.escort) events = events.concat(TR().unplace(rs, side, u.id).events); });
    templateCells(rs, side, name).forEach(function (c) {
      var r = TR().place(rs, side, c.id, c.x, c.y);
      if (!r.ok && r.why === 'taken') {
        // the cell is held (a gunner pushed beside its gun, or the player's / an earlier placement): the nearest free cell
        var best = null, bd = Infinity;
        TR().deployCells(rs, side).forEach(function (f) { if (!f.free) return; var d = dist(f, c); if (d < bd - 1e-9) { bd = d; best = f; } });
        if (best) r = TR().place(rs, side, c.id, best.x, best.y);
      }
      events = events.concat(r.events || []);
    });
    events = events.concat(TR().autoDeploy(rs, side));
    return { template: name, events: events };
  }


  var API = { plan: plan, deploy: deploy, thinkMs: thinkMs, flankPlan: flankPlan, assist: assist, buySpot: buySpot, chooseTemplate: chooseTemplate, TEMPLATES: TEMPLATE_NAMES, templateCells: templateCells, posture: posture, threat: threat, risk: risk, evalAttack: evalAttack, mapGold: mapGold, limitLead: limitLead, LEVELS: LEVELS, W0: W0, W: W,
    _: { chooseStrikes: chooseStrikes, sequence: sequence, shots: shots, buys: buys, permute: permute, predict: predict, holdSet: holdSet, moves: moves } };
  if (BC.ai) BC.ai.treasure = API;
  return { aitreasure: API };
});
