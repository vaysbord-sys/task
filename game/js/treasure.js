/* TIMURAJI · Battle Chess — treasure.js (BC.treasure): the V8 «Сокровища» / Treasure mode engine.
 * Pure: no DOM, no Math.random, no Date.now, no transcendental Math (only + − × ÷, sqrt, floor, round, min, max, abs), so every
 * replay and hash agrees across runs and machines. Knobs: BC.data.TREASURE_V8 (js/data.js). Contract: scratchpad v8/V8-contract.md.
 *
 * Field: 60 × 100 steps stored as integer tenths (x 0..600, y 0..1000); p1 at y = 0 (bottom of the screen), p2 mirrored in y.
 * One figure = one unit (owner fix #1 + addenda A, B). Each side: a Camp (HP.camp lives, the General); back line cannon L, cart,
 * cart, cannon R; each cannon has TWO gunner units beside the barrel (left / right; 1 hit each). Crew states (cannonState):
 * 2 gunners 'ready' (moves and fires), 1 gunner 'anchored' (can no longer move, still fires), 0 gunners 'silenced' (no fire, no
 * move; a foot unit next to it may re-crew it with the `crew` input). The cannon itself is a separate target with HP.cannon
 * hits (cannon shots and melee both count; a melee on the gun hits the gun first, its gunners defend it and take the overflow);
 * at 0 it is wrecked (removed, event cannonWreck) and its surviving gunners walk on as infantry (no captures). Front 3 riders
 * (2 hits; JP horse / IN elephant riders) + 5 infantry (1 hit). A cart takes 4 hits and carries 4 infantry that are offloaded
 * as 4 foot units when it is destroyed. Every kill pays the killer BOUNTY[kind] gold (event bounty). Every unit exposes `art` (the cutout key for the UI); a cart also lists its 4
 * `passengers` art keys, a rider its `mount`. Three islands with gold and NPC guards at the two gates. Two currencies: gold
 * (looting + a bounty for every kill) and elixir (a slow passive trickle each own turn): buy { unit, pay: 'gold' | 'elixir' }.
 * Sides alternate turns; a turn = any number of buy / fire / crew / order / attack / stop inputs, then endTurn runs the
 * resolution: moves (uid order) → fights (this turn's attack commands in input order, then standing attack orders in uid order)
 * → loads / pickups → over checks → side switch. Every fight event carries `sides` (both sides' units with their power, the
 * force, bonus, terrain, d20 roll and total) so the UI can play the dice.
 *
 * API (all pure on plain-data state; apply mutates rs in place and returns the events):
 *   create(cfg) → rs        apply(rs, input) → { ok, events, why }       check(rs, input) → why | null (no mutation)
 *   preview(rs, attackerId, target) → odds of an attack with joiners   shotOdds(rs, cannonId, target) → { d, base, mods, p, inRange }
 *   pathOf(rs, id, dest) → waypoints   walkPreview(rs, id, dest, target?) → this turn's walk { to, stop, path, turns }
 *   engaged(rs, id)   targetsFor(rs, id)   fireTargets(rs, cannonId)   canFire(rs, id)   canOrder(rs, ids)   canBuy(rs, side, unit)
 *   shop(rs, side)   wingUnits(rs, side, wing, type)   formation(rs, ids, to)   unit(rs, id)   unitsOf(rs, side)   men(u)
 *   crewed(rs, c)   cannonState(rs, c) → 'ready'|'anchored'|'silenced'   gunnersOf(rs, c)   gunnerSpot(c, i)
 *   crewable(rs, cannonId) → own foot ids that may re-crew it now
 *   capacity(u)   value(rs, side)   threat(rs, side, point)   targetPoint(rs, side, target)   pseudo(rs, id)   shim(rs)
 *   result(rs)   hash(rs)   replay(cfg, log)   bonus(F)   odds(bA, bD)   clone(rs)   SIDES other WHYS REASONS EVENTS
 * OWNER-FIX-2 ADDENDUM 18 (deployment; the full contract is the comment block of the deployment section below):
 *   create({ deployPhase: true }) → phase 'deploy'   deployCells(rs, side)   place(rs, side, key, x, y)   unplace(rs, side, key)
 *   autoDeploy(rs, side)   beginBattle(rs)   hand(rs, side)
 * OWNER-FIX-2 ADDENDUM 19 (end of match): the General's fall (Camp HP 0) is not defeat — a third of that army is written off
 *   and the rest fight with broken morale (MORALE); a side with no troop left loses at once (reason 'wipe'); the 5:00 clock is
 *   the UI's: timeUp(rs) ends the match by points (score(rs, side) → { gold, kills, general, total, points }); passTurn(rs)
 *   ends a turn whose timer ran out; TURNS.limit is only a safety cap (scored by points, reason 'limit'). rs.over carries
 *   score: { p1, p2 } and fallen: { p1, p2 }.
 * OWNER-FIX-2 ADDENDUM 20 (knobs: TREASURE_V8.HP / DAMAGE / CANNON.CURVE / ARCHER.CURVE / AIM / FORTS / START / grenadier rows):
 *   HP MODEL — u.hp is in points (full = hpMax(type), 100 by default; the General's Camp too). A hit takes DAMAGE[weapon][type] % of
 *   the target's full HP (dmgPts); melee fights still produce 1–4 "hits" (loserHits) spread down the defender list; a unit at 0 is
 *   a casualty. Events carry hp (points left) and dmg (points taken). stats: hpCannon / hpArcher / hpFight = HP points dealt.
 *   ACCURACY — accuracy(weapon, d, q): the weapon's CURVE at distance d, times / plus the release-quality factor of q (AIM), capped
 *   < 100. fire inputs may carry q ∈ [0, 1] (the power meter; AIM.q when absent). shotOdds(rs, id, target, q) → { d, curve, base,
 *   mods, p, inRange, blocked, cover, sheltered }.
 *   FORTS — a cannonball whose line crosses a standing fort (not the target's own, not the gun's) hits it instead (fortHit; at 0
 *   → fortDestroyed, rubble: passable, no cover / shelter / terrain). 'fort:<id>' is a cannon target. Units inside a standing fort
 *   take FORTS.shelter % of the cannon damage. blocker(rs, from, to, ignore) → the first fort on a line.
 *   GRENADIER — type 'grenadier': heavy infantry (MOVE / POWER / DAMAGE / PRICE rows), buyable, START.grenadier in the lineup. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './rng.js', './data.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* optional */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function K() { return BC.data.TREASURE_V8; }
  function RNG() { return BC.rng; }

  var SIDES = ['p1', 'p2'];
  var WINGS = ['L', 'C', 'R'];
  var TYPES = ['horse', 'foot', 'archer', 'grenadier', 'cannon'];            // buyable (a bought cannon comes with its single gunner)
  var KINDS = ['horse', 'foot', 'archer', 'grenadier', 'cannon', 'gunner'];  // every unit type on the field (BASH BATTLE: no carts)
  var PAYS = ['gold', 'elixir'];
  var WHYS = ['turn', 'over', 'unit', 'fresh', 'fired', 'carrying', 'acted', 'target', 'reload', 'moved', 'range', 'gold', 'elixir',
    'cap', 'cannonCap', 'crew', 'anchored', 'budget', 'input', 'phase', 'zone', 'taken', 'unknown'];
  // ADDENDUM 19: wipe (all enemy troops destroyed), time (the 5:00 clock ran out: points), limit (the round safety cap: points),
  // draw (equal points and kills), rout (no mobile troop and no money for one), surrender. The older reasons ('camp' and the
  // 'limit*' tie-break chain) no longer occur; they stay listed for old saves / texts.
  var REASONS = ['wipe', 'time', 'limit', 'rout', 'draw', 'surrender', 'camp', 'limitCamp', 'limitCastle', 'limitGold', 'limitValue'];
  var EVENTS = ['turnStart', 'turnEnd', 'order', 'move', 'zoc', 'buy', 'fire', 'damage', 'fight', 'casualty', 'retreat', 'enter',
    'capture', 'surrender', 'wreck', 'load', 'unload', 'drop', 'pickup', 'campHit', 'walls', 'drums', 'overtime',
    'routed', 'over', 'reject', 'bounty', 'elixir', 'crew', 'anchored', 'silenced', 'cannonWreck', 'generalFall', 'place', 'unplace',
    'deployed', 'timeUp', 'fortHit', 'fortDestroyed'];
  var DEPLOY_KINDS = { place: 1, unplace: 1, autoDeploy: 1, begin: 1 };
  var CANNON_STATES = ['ready', 'silenced'];                    // one gunner per cannon: ready (gunner alive) or silenced
  var LETTER = { foot: 'F', horse: 'H', archer: 'A', grenadier: 'GR', cannon: 'CN', gunner: 'G' };

  function other(s) { return s === 'p1' ? 'p2' : 'p1'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function pt(x, y) { return { x: x, y: y }; }
  function my(side, y) { return side === 'p2' ? K().FIELD.h - y : y; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ---------------------------------------------------------------- derived unit facts
  // ---------------------------------------------------------------- ADDENDUM 20: HP points and damage
  /** the HP key of a type in TREASURE_V8.HP (horse → rider, the General → camp) */
  function hpKey(type) { return type === 'horse' ? 'rider' : type === 'general' || type === 'K' ? 'camp' : type; }
  /** the full HP of a unit type ('general' = the General / his Camp) */
  function hpMax(type) { var H = K().HP || {}, v = H[hpKey(type)]; return v != null ? v : 100; }
  /** HP points one hit of `weapon` ('melee' | 'cannon' | 'archer') takes from a target of `type`: round(full × % / 100), ≥ 1 */
  function dmgPts(weapon, type) {
    var D = (K().DAMAGE || {})[weapon] || {}, t = type === 'K' ? 'general' : type;
    var pc = D[t] != null ? D[t] : 100;
    return Math.max(1, Math.round(hpMax(t) * pc / 100));
  }
  /** hits of `weapon` that fell a unit at `hp` points */
  function hitsToKill(weapon, type, hp) { if (hp == null) hp = hpMax(type); return Math.max(0, Math.ceil(hp / dmgPts(weapon, type) - 1e-9)); }
  function alive(u) { return !!u && u.hp > 0; }
  /** figures a unit stands for: 1 while it has HP (every type but the cannon, which is a gun: 0) */
  function men(u) {
    if (!u) return 0;
    if (u.type === 'cannon') return 0;
    return u.hp > 0 ? 1 : 0;
  }
  /** mobile = can take move / attack orders, carry gold, join attacks (not cannons, not gunners) */
  function mobile(u) { return u.type !== 'cannon' && u.type !== 'gunner'; }
  function capacity(u) {
    var C = K().CARRY;
    if (!alive(u)) return 0;
    if (u.type === 'horse') return C.rider;
    if (u.type === 'foot' || u.type === 'archer' || u.type === 'grenadier' || u.type === 'cart') return C[u.type] || 0;
    return 0;
  }
  /** infantry figures (the spear wall counts them): foot, archer, gunner, grenadier — 1 each while alive */
  function footMen(u) { return (u.type === 'foot' || u.type === 'archer' || u.type === 'cart' || u.type === 'gunner' || u.type === 'grenadier') && u.hp > 0 ? 1 : 0; }
  /** fight power of a unit (not scaled by its HP): rider 2 in the open (open = true), else 1; grenadier POWER.grenadier
   *  everywhere; foot / archer / gunner 1; cannons 0 */
  function power(u, open) {
    var P = K().POWER;
    if (!alive(u)) return 0;
    if (u.type === 'foot') return P.foot;
    if (u.type === 'archer') return P.archer != null ? P.archer : 1;
    if (u.type === 'gunner') return P.gunner;
    if (u.type === 'grenadier') return P.grenadier != null ? P.grenadier : 2;
    if (u.type === 'cart') return P.cart != null ? P.cart : P.crew;
    if (u.type === 'horse') return open ? P.rider : P.riderBlocked;
    return 0;
  }
  /** is this a ranged weapon unit (cannon or archer)? */
  function weapon(u) { return u && (u.type === 'cannon' || u.type === 'archer'); }
  function weaponKnob(u) { return u.type === 'archer' ? K().ARCHER : K().CANNON; }
  /** the hp a fresh unit of this type starts with (for the wounded flag) */
  function startHp(type) { return hpMax(type); }
  /** rank from wins, reusing the earlier modes' chevron thresholds (COMBAT_V2.rankXp: total wins for rank r = floor((r+1)²/4)):
   *  0 wins → 0, 1 → 1, 2 → 2, 4 → 3, 6 → 4, 9 → 5 …  (chevrons = the returned rank, capped at 5) */
  function rankXp(r) { var C = BC.data && BC.data.COMBAT_V2; return C && C.rankXp ? C.rankXp(r) : Math.floor((r + 1) * (r + 1) / 4); }
  function rankOf(wins) { var r = 0; wins = wins | 0; while (r < 5 && rankXp(r + 1) <= wins) r++; return r; }
  /** wounded = below full hp (a hit taken but still standing) */
  function wounded(u) { return u.hp > 0 && u.hp < startHp(u.type); }
  /** defending (shield): garrisoning an owned castle, or holding near the own Camp with no attack order */
  function defending(rs, u) {
    if (!mobile(u) || carrying(u)) return false;
    var isl = islandAt(rs, u);
    if (isl && isl.owner === u.side && !isl.rubble) return true;
    var atk = u.order && u.order.kind === 'attack';
    return !atk && dist(u, rs.camps[u.side]) <= (K().DEFEND_R || 150);
  }
  /** the living gunners of a cannon (left first) */
  function gunnersOf(rs, c) {
    if (!c || c.type !== 'cannon' || !c.gunners) return [];
    var out = [];
    c.gunners.forEach(function (g) { var u = g ? unit(rs, g) : null; if (u) out.push(u); });
    return out;
  }
  /** a cannon fires while at least one of its gunners lives */
  function crewed(rs, c) { return gunnersOf(rs, c).length > 0; }
  /** crew state (addendum B): 'ready' = full crew (moves + fires), 'anchored' = some crew lost (fires, cannot move),
   *  'silenced' = no crew (neither); null for a non-cannon */
  function cannonState(rs, c) {
    if (!c || c.type !== 'cannon') return null;
    var n = gunnersOf(rs, c).length;
    return n >= K().GUNNER.per ? 'ready' : n > 0 ? 'anchored' : 'silenced';
  }
  /** where gunner i of cannon c stands: GUNNER.dx across (i 0 left, 1 right; 0 = in line) and GUNNER.dy toward the own edge
   *  (ADDENDUM 17: dx 0, dy −50 — one tile row straight behind the gun) */
  function gunnerSpot(c, i) {
    var G = K().GUNNER, H = K().FIELD.h;
    var dy = c.side === 'p2' ? -G.dy : G.dy;
    return pt(clamp(c.x + (i === 0 ? -G.dx : G.dx), 5, K().FIELD.w - 5), clamp(c.y + dy, 5, H - 5));
  }
  /** a cannon and its gunners (and gunners of one cannon) stand together: settle never pushes them apart */
  function kin(a, b) {
    if (a.type === 'cannon' && a.gunners && a.gunners.indexOf(b.id) >= 0) return true;
    if (b.type === 'cannon' && b.gunners && b.gunners.indexOf(a.id) >= 0) return true;
    return !!(a.cannon && a.cannon === b.cannon);
  }
  function unit(rs, id) { for (var i = 0; i < rs.units.length; i++) if (rs.units[i].id === id) return rs.units[i]; return null; }
  function unitsOf(rs, side) { return rs.units.filter(function (u) { return u.side === side; }); }
  function island(rs, id) { for (var i = 0; i < rs.islands.length; i++) if (rs.islands[i].id === id) return rs.islands[i]; return null; }
  function inside(p, isl) { return dist(p, isl) < isl.r; }
  function islandAt(rs, p) { for (var i = 0; i < rs.islands.length; i++) if (inside(p, rs.islands[i])) return rs.islands[i]; return null; }
  function inBand(side, p) { var b = K().FIELD.band; return side === 'p1' ? p.y <= b : p.y >= K().FIELD.h - b; }
  function fresh(rs, u) { return u.spawnRound === rs.round; }
  function carrying(u) { return u.gold > 0; }
  /** on the field = not waiting in the deployment hand (ADDENDUM 18: u.placed === false until placed) */
  function onField(u) { return !!u && u.placed !== false; }
  /** ADDENDUM 19: a side whose General has fallen fights on with broken morale */
  function broken(rs, side) { return !!(rs.camps[side] && rs.camps[side].fallen); }
  function moraleFight(rs, side) { return broken(rs, side) ? ((K().MORALE || {}).fight || 0) : 0; }
  function moraleShot(rs, side) { return broken(rs, side) ? ((K().MORALE || {}).shot || 0) : 0; }

  // ---------------------------------------------------------------- dice tables
  function bonus(F) { var B = K().BONUS; F = F | 0; return F <= 0 ? 0 : F >= B.length ? B[B.length - 1] : B[F]; }
  /** joinCap(F, own, cap) → the largest force ≤ F whose bonus is at most cap above the bonus of the side's own force */
  function joinCap(F, own, cap) {
    var lim = bonus(Math.max(0, own)) + cap;
    while (F > own && bonus(F) > lim) F--;
    return F;
  }
  function resOf(a, d, bA, bD) {
    var A = a + bA, D = d + bD;
    if (a === 20 && d === 20) return 0;
    if (a === 20) return Math.max(1, A - D);
    if (d === 20) return -Math.max(1, D - A);
    if (a === 1 && d !== 1) return -Math.max(1, D - A);
    if (d === 1 && a !== 1) return Math.max(1, A - D);
    return A - D;
  }
  function loserHits(m) { var H = K().HITS; return Math.min(H.max, 1 + Math.floor(m / H.div)); }
  /** exact 400-cell enumeration: probabilities as fractions of 1, expected hits on each side */
  function odds(bA, bD) {
    var w = 0, c = 0, l = 0, hd = 0, ha = 0, narrow = K().HITS.narrow;
    for (var a = 1; a <= 20; a++) for (var d = 1; d <= 20; d++) {
      var r = resOf(a, d, bA, bD);
      if (r === 0) { c++; ha++; hd++; }
      else if (r > 0) { w++; hd += loserHits(r); if (r <= narrow) ha++; }
      else { l++; ha += loserHits(-r); if (-r <= narrow) hd++; }
    }
    return { win: w / 400, clash: c / 400, lose: l / 400, hitsDef: hd / 400, hitsAtt: ha / 400 };
  }

  // ---------------------------------------------------------------- create
  function mkIsland(row, side) {
    var X = K(), H = X.FIELD.h;
    var big = row.size === 'big';
    var FH = (X.FORTS && X.FORTS.hp) || { big: 15, small: 10 }, fhp = big ? FH.big : FH.small;
    return {
      id: row.id, x: row.x, y: row.y, r: row.r, gold: big ? X.GOLD.big : X.GOLD.small, owner: 'npc',
      // ADDENDUM 15/20: structural HP (cannon hits); at 0 the fort is rubble (passable, no shelter / cover / terrain)
      hp: fhp, hpMax: fhp, rubble: false,
      guards: { p1: row.guards, p2: row.guards }, bonus: big ? X.TERRAIN.big : X.TERRAIN.small,
      gates: { p1: pt(row.gate[0], row.gate[1]), p2: pt(row.gate[0], H - row.gate[1]) },
      yards: { p1: pt(row.yard[0], row.yard[1]), p2: pt(row.yard[0], H - row.yard[1]) },
      flank: row.flank.map(function (f) { return pt(f[0], f[1]); })
    };
  }
  function blankStats() {
    return { fights: 0, won: 0, lost: 0, clashes: 0, kills: 0, losses: 0, shots: 0, hits: 0, cannonKills: 0, guardsKilled: 0,
      guardsByCannon: 0, goldBanked: 0, firstGoldRound: null, buys: { foot: 0, horse: 0, archer: 0, grenadier: 0, cannon: 0 }, firstBuyRound: null,
      captures: { island: 0 }, cannonsWrecked: 0, campHits: 0, heroes: {},
      // extras for the sim / results: damage dealt by cannon vs by melee (hp, guards, camp), gold spent, first loot-funded buy,
      // kill bounty earned, elixir buys, re-crews
      dmgCannon: 0, dmgArcher: 0, dmgFight: 0, spent: 0, firstLootBuyRound: null, bounty: 0, elixirSpent: 0, elixirBuys: 0, crews: 0,
      // ADDENDUM 19: felled the enemy General (0 / 1), own figures written off when the own General fell
      general: 0, routedByFall: 0,
      // ADDENDUM 20: HP points dealt by cannon / arrows / melee (all on the HP scale), fort hits / forts destroyed by this side,
      // shots that a fort blocked
      hpCannon: 0, hpArcher: 0, hpFight: 0, fortHits: 0, fortsDestroyed: 0, blocked: 0 };
  }
  // ---------------------------------------------------------------- art keys (the UI draws one cutout per unit)
  function culture(army) { var X = K(); return (X.CULTURE && X.CULTURE[army]) || 'jp'; }
  function artSet(rs, side) { return K().ART[culture(rs.cfg.armies[side])] || K().ART.jp; }
  /** the next art key of a role for a side (deterministic per-side counters, so bought units vary their faces) */
  function artPick(rs, side, role) {
    var A = artSet(rs, side), L = A[role] || [];
    var n = rs.artN[side][role] || 0;
    rs.artN[side][role] = n + 1;
    return L.length ? L[n % L.length] : null;
  }
  function dressUnit(rs, u) {
    var A = artSet(rs, u.side);
    if (u.type === 'foot') u.art = artPick(rs, u.side, 'foot');
    else if (u.type === 'archer') u.art = artPick(rs, u.side, 'archer');
    else if (u.type === 'grenadier') u.art = artPick(rs, u.side, A.grenadier ? 'grenadier' : 'foot');
    else if (u.type === 'gunner') u.art = artPick(rs, u.side, 'gunner');
    else if (u.type === 'horse') { u.art = artPick(rs, u.side, 'rider'); u.mount = A.mount; }
    else if (u.type === 'cannon') u.art = A.cannon;
    else if (u.type === 'cart') {
      // 4 different infantry faces ride in each cart (the next cart starts 2 faces further along the list)
      var L = A.foot, n = rs.artN[u.side].cart || 0, o = n * 2;
      rs.artN[u.side].cart = n + 1;
      u.art = A.cart;
      u.passengers = [];
      for (var j = 0; j < K().PASSENGERS; j++) u.passengers.push(L[(o + j) % L.length]);
    }
    return u;
  }
  function mkUnit(rs, row, side, uid) {
    var u = { id: row.id || (side + ':' + row.key), uid: uid, side: side, type: row.type, wing: row.wing, army: rs.cfg.armies[side],
      slot: row.slot, x: row.x, y: row.y, hp: hpMax(row.type), gold: 0, art: row.art || null, wins: row.wins || 0,
      order: null, acted: false, helped: false, firedRound: -9, movedRound: -9, spawnRound: row.spawnRound || 0 };
    if (row.type === 'cannon') u.gunners = (row.gunners || []).slice();
    if (row.type === 'gunner') u.cannon = row.cannon || null;
    if (row.type === 'cart') u.passengers = row.passengers ? row.passengers.slice() : null;
    if (row.type === 'horse') u.mount = row.mount || null;
    return u;
  }
  function create(cfg) {
    var X = K();
    cfg = cfg || {};
    var seed = (cfg.seed == null ? 1 : cfg.seed) >>> 0;
    var c = { seed: seed, armies: { p1: (cfg.armies && cfg.armies.p1) || 'tokugawa', p2: (cfg.armies && cfg.armies.p2) || 'maurya' },
      ai: { p1: (cfg.ai && cfg.ai.p1) || null, p2: cfg.ai && cfg.ai.p2 !== undefined ? cfg.ai.p2 : 'veteran' },
      human: cfg.human ? cfg.human.slice() : ['p1'], deployPhase: !!cfg.deployPhase };
    var H = X.FIELD.h, campHp = hpMax('general');
    var rs = {
      v: 8, cfg: c, diceSeed: RNG().hash32(seed, 1, 0), aiSeed: RNG().hash32(seed, 2, 0), k: 0, round: 1, side: 'p1', ply: 0,
      // BASH BATTLE manual action budget: manual = true enforces TURNS move caps (BUDGET.move). acts/actIds track this turn's
      // distinct moved units by type (reset each startTurn). Set manual = false to bypass (isolated rule tests).
      manual: cfg.manual !== false, acts: blankActs(), actIds: {},
      phase: 'plan', purse: { p1: X.GOLD.start, p2: X.GOLD.start + (X.GOLD.P2_BONUS || 0) }, banked: { p1: 0, p2: 0 },
      elixir: { p1: X.ELIXIR.start, p2: X.ELIXIR.start + (X.ELIXIR.P2_BONUS || 0) }, artN: { p1: {}, p2: {} },
      camps: { p1: { x: X.CAMP.x, y: X.CAMP.y, hp: campHp, general: 'p1:K', fallen: false }, p2: { x: X.CAMP.x, y: H - X.CAMP.y, hp: campHp, general: 'p2:K', fallen: false } },
      units: [], islands: X.ISLANDS.map(function (r) { return mkIsland(r); }), sacks: [], cmd: [], nextUid: 1, sackN: 0, fightN: 0,
      castleChangedAt: null, overtime: false, stats: { p1: blankStats(), p2: blankStats() }, over: null, log: []
    };
    SIDES.forEach(function (s) {
      BC.data.treasureLineup(s).forEach(function (row) { rs.units.push(dressUnit(rs, mkUnit(rs, row, s, rs.nextUid++))); });
    });
    SIDES.forEach(function (s) { rs.units.forEach(function (u) { if (u.side === s) hero(rs, s, u.slot); }); });
    // ADDENDUM 18: the deployment phase — every starting unit is in the hand (placed false, no position) until placed
    if (c.deployPhase) {
      rs.phase = 'deploy';
      rs.units.forEach(function (u) { u.placed = false; u.x = null; u.y = null; });
    }
    return rs;
  }
  /** this turn's moved-unit counters, one per BUDGET.move type */
  function blankActs() { var a = {}; Object.keys((K().BUDGET || {}).move || { horse: 1, foot: 1, archer: 1 }).forEach(function (t) { a[t] = 0; }); return a; }
  function hero(rs, side, slot) {
    var h = rs.stats[side].heroes;
    if (!h[slot]) h[slot] = { fights: 0, won: 0, kills: 0, gold: 0, routed: false, moment: null };
    return h[slot];
  }
  var MOMENT = { island: 4, cannon: 3, underdog: 2, nat20: 1 };
  function moment(rs, side, slot, m) { var h = hero(rs, side, slot); if (!h.moment || MOMENT[m] > MOMENT[h.moment]) h.moment = m; }

  // ---------------------------------------------------------------- targets
  /** parse a target string: unit id, 'gate:<island>', 'camp:<side>' */
  function parseTarget(rs, t) {
    if (typeof t !== 'string') return null;
    if (t.indexOf('gate:') === 0) { var isl = island(rs, t.slice(5)); return isl ? { kind: 'gate', island: isl, id: t } : null; }
    if (t.indexOf('camp:') === 0) { var s = t.slice(5); return rs.camps[s] ? { kind: 'camp', side: s, id: t } : null; }
    if (t.indexOf('fort:') === 0) { var fi = island(rs, t.slice(5)); return fi ? { kind: 'fort', island: fi, id: t } : null; }
    var u = unit(rs, t); return u ? { kind: 'unit', unit: u, id: t } : null;
  }
  function targetPoint(rs, side, target) {
    var T = typeof target === 'string' ? parseTarget(rs, target) : target;
    if (!T) return null;
    if (T.kind === 'gate') return pt(T.island.gates[side].x, T.island.gates[side].y);
    if (T.kind === 'camp') return pt(rs.camps[T.side].x, rs.camps[T.side].y);
    if (T.kind === 'fort') return pt(T.island.x, T.island.y);
    return pt(T.unit.x, T.unit.y);
  }
  /** is `target` a legal attack target for `side`? (own unit, a sack, an island the side owns, the own camp → no) */
  function attackTargetOk(rs, side, T) {
    if (!T) return false;
    if (T.kind === 'unit') return T.unit.side !== side && onField(T.unit);
    if (T.kind === 'gate') return T.island.owner !== side;
    if (T.kind === 'camp') return T.side !== side && !rs.camps[T.side].fallen;   // a fallen General's Camp is no target any more
    return false;
  }
  /** inside defenders of an island held by `owner`: highest hp first, ties lower uid */
  function holders(rs, isl, owner) {
    return rs.units.filter(function (u) { return u.side === owner && mobile(u) && inside(u, isl); })
      .sort(function (a, b) { return b.hp - a.hp || a.uid - b.uid; });
  }

  // ---------------------------------------------------------------- paths and walking
  function fortCanEnter(rs, side, isl) { return isl.owner === side || !!isl.rubble; }
  function destFort(rs, dest) {
    for (var i = 0; i < rs.islands.length; i++) {
      var isl = rs.islands[i];
      if (inside(dest, isl)) return isl;
      for (var s = 0; s < 2; s++) {
        var g = isl.gates[SIDES[s]], y = isl.yards[SIDES[s]];
        if ((g.x === dest.x && g.y === dest.y) || (y.x === dest.x && y.y === dest.y)) return isl;
      }
    }
    return null;
  }
  /** waypoints [pos, (flank waypoint), dest]: one detour at most around the first fort the straight line grazes */
  function pathFrom(rs, pos, dest) {
    var step = K().FIELD.sample, df = destFort(rs, dest), here = islandAt(rs, pos);
    var dx = dest.x - pos.x, dy = dest.y - pos.y, L = Math.sqrt(dx * dx + dy * dy);
    var n = Math.floor(L / step), hit = null;
    for (var i = 1; i <= n && !hit; i++) {
      var s = pt(pos.x + dx * i * step / L, pos.y + dy * i * step / L);
      for (var j = 0; j < rs.islands.length; j++) {
        var isl = rs.islands[j];
        if (isl === df || isl === here || isl.rubble) continue;   // rubble (ADDENDUM 20) is open ground
        if (dist(s, isl) <= isl.r + 15) { hit = isl; break; }
      }
    }
    if (!hit) return [pt(pos.x, pos.y), pt(dest.x, dest.y)];
    var best = null, bv = Infinity;
    hit.flank.forEach(function (w) {
      var v = dist(pos, w) + dist(w, dest);
      if (v < bv - 1e-9 || (Math.abs(v - bv) <= 1e-9 && best && w.x < best.x)) { bv = v; best = w; }
    });
    return [pt(pos.x, pos.y), pt(best.x, best.y), pt(dest.x, dest.y)];
  }
  function pathOf(rs, id, dest) { var u = unit(rs, id); return u ? pathFrom(rs, u, dest) : []; }
  function pathLen(p) { var L = 0; for (var i = 1; i < p.length; i++) L += dist(p[i - 1], p[i]); return L; }

  /** where a unit's order sends it: { dest, tp (attack target point or null), targetId } */
  function orderDest(rs, u) {
    var o = u.order;
    if (!o) return null;
    if (o.kind === 'move' || o.kind === 'home') return { dest: pt(o.to.x, o.to.y), tp: null, targetId: null };
    if (o.kind === 'loop') { var isl = island(rs, o.island); return isl ? { dest: pt(isl.yards[u.side].x, isl.yards[u.side].y), tp: null, targetId: null } : null; }
    if (o.kind === 'attack') {
      var tp = targetPoint(rs, u.side, o.target);
      if (!tp) return null;
      return { dest: tp, tp: tp, targetId: o.target };
    }
    return null;
  }
  /** one turn's walk of unit u toward dest (pure: returns the result, mutates nothing)
   *  opts: { tp: attack target point, targetId, budget } → { to, stop, path: [waypoints walked], samples: [{x,y}], reached, unload, zocBy } */
  function simWalk(rs, u, dest, opts) {
    var X = K(), step = X.FIELD.sample, C = X.CONTACT, Z = X.ZOC || X.CONTACT;
    opts = opts || {};
    var budget = opts.budget != null ? opts.budget : moveBudget(rs, u);
    var start = pt(u.x, u.y), p = pt(u.x, u.y), samples = [pt(p.x, p.y)], walked = [pt(p.x, p.y)];
    var tp = opts.tp || null, tid = opts.targetId || null;
    if (tp && dist(p, tp) <= C) return { to: p, stop: 'arrive', path: walked, samples: samples, reached: true, unload: false };
    if (carrying(u) && inBand(u.side, p)) return { to: p, stop: 'unload', path: walked, samples: samples, reached: false, unload: true };
    // ZOC: enemy mobile units the walk enters; an attack walk ignores the enemies that will defend at its target point anyway
    // (within their join reach of it: they fight as helpers), so a defended target can still be charged
    var enemies = rs.units.filter(function (e) {
      if (e.side === u.side || e.id === tid || !mobile(e) || dist(start, e) <= Z) return false;
      return !(tp && dist(e, tp) - C <= (X.JOIN[e.type] || 0));
    });
    var wps = pathFrom(rs, p, dest), wi = 1, stop = 'budget', zocBy = null, unload = false;
    if (dist(p, dest) < 0.5) return { to: p, stop: 'dest', path: walked, samples: samples, reached: true, unload: false };
    var guard = 0;
    while (budget > 1e-9 && wi < wps.length && guard++ < 2000) {
      var w = wps[wi], d = dist(p, w);
      if (d < 0.5) { walked.push(pt(w.x, w.y)); wi++; if (wi >= wps.length) { stop = 'dest'; break; } continue; }
      var sl = Math.min(step, d, budget);
      var np = sl >= d ? pt(w.x, w.y) : pt(Math.round(p.x + (w.x - p.x) * sl / d), Math.round(p.y + (w.y - p.y) * sl / d));
      // fort wall: slide along the rim of a fort it may not enter, stop when the slide makes no progress
      var f = forbiddenAt(rs, u.side, np);
      if (f) {
        var vx = np.x - f.x, vy = np.y - f.y, vl = Math.sqrt(vx * vx + vy * vy);
        var q = vl > 0 ? pt(Math.round(f.x + vx * (f.r + 2) / vl), Math.round(f.y + vy * (f.r + 2) / vl)) : null;
        if (!q || forbiddenAt(rs, u.side, q) || dist(q, w) >= d - 0.5 || (q.x === p.x && q.y === p.y)) { stop = 'wall'; break; }
        np = q;
      }
      var used = dist(p, np);
      if (used < 1e-9) { stop = f ? 'wall' : 'budget'; break; }
      budget -= used; p = np; samples.push(pt(p.x, p.y));
      if (p.x === w.x && p.y === w.y) { walked.push(pt(w.x, w.y)); wi++; }
      // ZOC: entering contact of an enemy unit (start-of-turn positions; not the own attack target)
      for (var e = 0; e < enemies.length; e++) if (dist(p, enemies[e]) <= Z) { zocBy = enemies[e].id; break; }
      if (zocBy) { stop = 'zoc'; break; }
      if (tp && dist(p, tp) <= C) { stop = 'arrive'; break; }
      if (carrying(u) && inBand(u.side, p)) { stop = 'unload'; unload = true; break; }
      if (wi >= wps.length) { stop = 'dest'; break; }
    }
    var last = walked[walked.length - 1];
    if (last.x !== p.x || last.y !== p.y) walked.push(pt(p.x, p.y));
    return { to: p, stop: stop, path: walked, samples: samples, reached: stop === 'dest' || stop === 'arrive', unload: unload, zocBy: zocBy };
  }
  function forbiddenAt(rs, side, p) {
    for (var i = 0; i < rs.islands.length; i++) { var isl = rs.islands[i]; if (inside(p, isl) && !fortCanEnter(rs, side, isl)) return isl; }
    return null;
  }
  /** settle: step back along the samples while within SPACING of another own unit (down to the start) */
  function settle(rs, u, samples) {
    var S = K().SPACING, i = samples.length - 1;
    function near(o) { return o !== u && o.side === u.side && !kin(u, o); }
    function crowded(p) { return rs.units.some(function (o) { return near(o) && dist(o, p) < S; }); }
    var last = samples.length - 1, back = Math.ceil(S / K().FIELD.sample);
    while (i > 0 && last - i < back && crowded(samples[i])) i--;
    // no free sample within one SPACING back (or only the start): keep the walk's end (squads may share ground), so a crowd
    // in the way never freezes a unit or a whole column forever
    if ((i === 0 || crowded(samples[i])) && last > 0) {
      // ...but never stack on one point: the latest sample (past the start) at least SPACING / 2 from the own crowd, else the
      // one farthest from it
      var best = last, bd = -1;
      for (var j = last; j >= Math.max(1, last - back); j--) {
        var m = Infinity;
        for (var q = 0; q < rs.units.length; q++) { var o = rs.units[q]; if (near(o)) m = Math.min(m, dist(o, samples[j])); }
        if (m >= S * K().SETTLE_MIN) return samples[j];
        if (m > bd + 1e-9) { bd = m; best = j; }
      }
      return samples[best];
    }
    return samples[i];
  }
  /** this turn's walk for the UI ghost: { to, stop, path, turns } (no mutation) */
  function walkPreview(rs, id, dest, target) {
    var u = unit(rs, id); if (!u) return null;
    var tp = target ? targetPoint(rs, u.side, target) : null;
    var d = tp || dest;
    var r = simWalk(rs, u, d, { tp: tp, targetId: target || null });
    var full = pathFrom(rs, u, d), L = pathLen(full) - (tp ? K().CONTACT : 0);
    return { to: r.to, stop: r.stop, path: r.path, full: full, turns: turnsFor(u, L) };
  }
  /** this turn's move budget: MOVE[type]; the side that moves first walks FIRST_MOVE × that in round 1 (tempo balance) */
  function moveBudget(rs, u) {
    var X = K(), m = X.MOVE[u.type] || 0;
    if (rs.round === 1 && u.side === 'p1' && X.TURNS.firstMove != null) m = Math.round(m * X.TURNS.firstMove);
    return m;
  }
  function turnsFor(u, L) { var m = K().MOVE[u.type]; return L <= 0 ? 0 : Math.max(1, Math.ceil(L / m - 1e-9)); }

  // ---------------------------------------------------------------- engagement, threat, value
  /** engaged: any enemy unit or non-owned gate within MOVE + CONTACT */
  function engaged(rs, id) {
    var u = unit(rs, id); if (!u || !mobile(u)) return false;
    var R = K().MOVE[u.type] + K().CONTACT;
    if (rs.units.some(function (e) { return e.side !== u.side && onField(e) && dist(u, e) <= R; })) return true;
    return rs.islands.some(function (isl) { return isl.owner !== u.side && dist(u, isl.gates[u.side]) <= R && (isl.owner !== 'npc' || isl.guards[u.side] > 0); });
  }
  /** enemy power that could join a fight at `point` in its next turn (MOVE + JOIN reach) */
  function threat(rs, side, point) {
    var X = K(), F = 0;
    rs.units.forEach(function (e) {
      if (e.side === side || !mobile(e) || !onField(e)) return;
      if (dist(e, point) - X.CONTACT <= X.MOVE[e.type] + X.JOIN[e.type]) F += power(e, true);
    });
    return F;
  }
  /** army value (limit tie-break): price of every unit; a cannon counts half, each gunner a quarter of the cannon price */
  function unitValue(u) {
    var P = K().PRICE;
    if (u.type === 'cart') return P.cart;
    if (u.type === 'cannon') return Math.floor(P.cannon / 2);
    if (u.type === 'gunner') return Math.floor(P.cannon / 4);
    return (P[u.type] != null ? P[u.type] : P.foot) * men(u);
  }
  function value(rs, side) { var v = 0; rs.units.forEach(function (u) { if (u.side === side && onField(u)) v += unitValue(u); }); return v; }

  // ---------------------------------------------------------------- validation
  function inputSide(rs, input) { return input.side || rs.side; }
  /** order ids → units: a gunner stands for its cannon (deduplicated); null when an id is unknown or not own */
  function orderUnits(rs, side, ids) {
    var us = [];
    for (var i = 0; i < ids.length; i++) {
      var u = unit(rs, ids[i]);
      if (!u || u.side !== side) return null;
      if (u.type === 'gunner') { u = unit(rs, u.cannon); if (!u || u.side !== side) continue; }
      if (us.indexOf(u) < 0) us.push(u);
    }
    return us;
  }
  function orderWhy(rs, side, ids, target) {
    if (!Array.isArray(ids) || !ids.length) return 'unit';
    var us = orderUnits(rs, side, ids);
    if (!us) return 'unit';
    if (!us.length) return 'crew';
    var allCannon = us.every(function (u) { return u.type === 'cannon'; });
    var act = allCannon ? us : us.filter(mobile);
    for (var j = 0; j < act.length; j++) {
      if (fresh(rs, act[j])) return 'fresh';
      if (act[j].type === 'cannon' && act[j].firedRound === rs.round) return 'fired';
      if (act[j].type === 'cannon' && !crewed(rs, act[j])) return 'crew';
      if (act[j].type === 'cannon' && cannonState(rs, act[j]) !== 'ready') return 'anchored';
    }
    if (target != null) {
      var T = parseTarget(rs, target);
      if (!attackTargetOk(rs, side, T)) return 'target';
      if (allCannon) return 'target';
      if (!act.some(function (u) { return !carrying(u); })) return 'carrying';
    }
    return null;
  }
  function fireWhy(rs, side, cid, target) {
    var c = unit(rs, cid);
    if (!c || c.side !== side || !weapon(c)) return 'unit';
    if (fresh(rs, c)) return 'fresh';
    if (c.type === 'cannon') {
      if (!crewed(rs, c)) return 'crew';
      if (c.movedRound === rs.round) return 'moved'; // a cannon fires OR moves (an archer may do both)
    }
    if (rs.round - c.firedRound < weaponKnob(c).reload) return 'reload';
    var T = parseTarget(rs, target);
    if (!fireTargetOk(rs, side, T, c)) return 'target';
    var so = shotOdds(rs, cid, target);
    if (!so.inRange) return 'range';
    return null;
  }
  function fireTargetOk(rs, side, T, weap) {
    // ADDENDUM 15/20: a standing fort the side does not own is a cannon target (chip its HP)
    if (T && T.kind === 'fort') return !!weap && weap.type === 'cannon' && !T.island.rubble && T.island.owner !== side;
    if (!attackTargetOk(rs, side, T)) return false;
    if (T.kind === 'gate') {
      if (weap && weap.type === 'archer') return false; // archers strike units only, never gates / camp
      var isl = T.island;
      if (isl.owner === 'npc') return isl.guards[side] > 0;
      return holders(rs, isl, isl.owner).length > 0;
    }
    if (T.kind === 'camp') return !(weap && weap.type === 'archer');
    return true;
  }
  /** the price of a unit in a currency (pay 'gold' — the default — or 'elixir') */
  function priceOf(type, pay) { var X = K(); return pay === 'elixir' ? X.PRICE_ELIXIR[type] : X.PRICE[type]; }
  function buyWhy(rs, side, type, pay) {
    var X = K();
    if (TYPES.indexOf(type) < 0 || !X.PRICE[type] || (pay != null && PAYS.indexOf(pay) < 0)) return 'input';
    if (pay === 'elixir') { if (rs.elixir[side] < X.PRICE_ELIXIR[type]) return 'elixir'; }
    else if (rs.purse[side] < X.PRICE[type]) return 'gold';
    var mine = unitsOf(rs, side);
    if (type === 'cannon') return mine.filter(function (u) { return u.type === 'cannon'; }).length >= X.CAPS.cannons ? 'cannonCap' : null;
    return mine.filter(mobile).length >= X.CAPS.units ? 'cap' : null;
  }
  /** own foot units that may re-crew cannon `cid` now (it misses a gunner; not fresh / acted / carrying; within CONTACT) */
  function crewable(rs, cid) {
    var c = unit(rs, cid);
    if (!c || c.type !== 'cannon' || gunnersOf(rs, c).length >= K().GUNNER.per) return [];
    return rs.units.filter(function (u) {
      return u.side === c.side && u.type === 'foot' && !fresh(rs, u) && !u.acted && !carrying(u) && dist(u, c) <= K().CONTACT;
    }).map(function (u) { return u.id; });
  }
  function crewWhy(rs, side, cid, id) {
    var c = unit(rs, cid), u = unit(rs, id);
    if (!c || c.side !== side || c.type !== 'cannon' || !u || u.side !== side || u.type !== 'foot') return 'unit';
    if (gunnersOf(rs, c).length >= K().GUNNER.per) return 'crew';
    if (fresh(rs, u)) return 'fresh';
    if (u.acted) return 'acted';
    if (carrying(u)) return 'carrying';
    if (dist(u, c) > K().CONTACT) return 'range';
    return null;
  }
  // ---------------------------------------------------------------- BASH BATTLE manual action budget
  function moveCap(type) { var B = K().BUDGET; return B && B.move && B.move[type] != null ? B.move[type] : 0; }
  /** the units a move / attack order would (re)locate this turn (the mobile ones, or the cannons of an all-cannon order) */
  function movedBy(rs, side, ids, target) {
    var us = orderUnits(rs, side, ids) || [];
    var allCannon = us.length && us.every(function (u) { return u.type === 'cannon'; });
    return allCannon ? us : us.filter(mobile);
  }
  /** would relocating `units` now exceed the per-turn move budget (manual mode only)? → 'budget' | null */
  function budgetWhy(rs, units) {
    if (!rs.manual) return null;
    var need = {};
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (rs.actIds && rs.actIds[u.uid]) continue;           // already moved this turn → re-ordering is free
      need[u.type] = (need[u.type] || 0) + 1;
      if (((rs.acts && rs.acts[u.type]) || 0) + need[u.type] > moveCap(u.type)) return 'budget';
    }
    return null;
  }
  /** spend the move budget for each of `units` not yet counted this turn */
  function markMoved(rs, units) {
    if (!rs.acts) { rs.acts = blankActs(); rs.actIds = {}; }
    units.forEach(function (u) {
      if (rs.actIds[u.uid]) return;
      rs.actIds[u.uid] = u.type;
      rs.acts[u.type] = (rs.acts[u.type] || 0) + 1;
    });
  }
  /** free the move budget a unit held (on 'stop') */
  function unmark(rs, u) {
    if (!rs.actIds || !rs.actIds[u.uid]) return;
    var t = rs.actIds[u.uid]; delete rs.actIds[u.uid];
    if (rs.acts && rs.acts[t] > 0) rs.acts[t]--;
  }
  /** the turn's budget for the UI: { move: { horse:{cap,used,left}, … }, fire: { cannon, archer } } */
  function budget(rs, side) {
    side = side || rs.side;
    var B = K().BUDGET, mv = {}, you = side === rs.side;
    Object.keys(B.move).forEach(function (t) {
      var used = you ? ((rs.acts && rs.acts[t]) || 0) : 0;
      mv[t] = { cap: B.move[t], used: used, left: Math.max(0, B.move[t] - used) };
    });
    return { manual: !!rs.manual, side: side, move: mv, fire: { cannon: B.fire.cannon, archer: B.fire.archer } };
  }
  /** can this unit still be (re)ordered to move / attack this turn under the budget? */
  function canAct(rs, id) {
    var u = unit(rs, id); if (!u || u.side !== rs.side || rs.over || rs.phase === 'deploy') return false;
    if (!mobile(u)) return false;
    if (!rs.manual || (rs.actIds && rs.actIds[u.uid])) return true;
    return ((rs.acts && rs.acts[u.type]) || 0) < moveCap(u.type);
  }

  function check(rs, input) {
    if (!input || typeof input !== 'object') return 'input';
    var side = inputSide(rs, input);
    if (rs.over) return 'over';
    if (DEPLOY_KINDS[input.kind]) return deployWhy(rs, input);
    if (rs.phase === 'deploy') return 'phase';                     // nothing but deployment until beginBattle
    if (input.kind === 'timeUp') return null;
    if (side !== rs.side) return 'turn';
    switch (input.kind) {
      case 'order': {
        var ow = orderWhy(rs, side, input.ids, input.target);
        if (ow) return ow;
        return budgetWhy(rs, movedBy(rs, side, input.ids, input.target));
      }
      case 'attack': {
        var u = unit(rs, input.id);
        if (!u || u.side !== side) return 'unit';
        if (!mobile(u)) return 'target';
        if (fresh(rs, u)) return 'fresh';
        if (carrying(u)) return 'carrying';
        if (u.acted) return 'acted';
        if (!attackTargetOk(rs, side, parseTarget(rs, input.target))) return 'target';
        return budgetWhy(rs, [u]);
      }
      case 'stop': {
        if (!Array.isArray(input.ids) || !input.ids.length) return 'unit';
        for (var i = 0; i < input.ids.length; i++) { var s = unit(rs, input.ids[i]); if (!s || s.side !== side) return 'unit'; }
        return null;
      }
      case 'fire':
        // ADDENDUM 16/20: the power-meter release quality, optional, a number in [0, 1]
        if (input.q != null && !(typeof input.q === 'number' && input.q >= 0 && input.q <= 1)) return 'input';
        return fireWhy(rs, side, input.cannon, input.target);
      case 'buy': return buyWhy(rs, side, input.unit, input.pay);
      case 'crew': return crewWhy(rs, side, input.cannon, input.id);
      case 'endTurn': case 'surrender': return null;
    }
    return 'input';
  }

  // ---------------------------------------------------------------- apply
  function ev(rs, out, e) { e.ply = rs.ply; out.push(e); return e; }
  function apply(rs, input) {
    var why = check(rs, input), out = [];
    if (why) return { ok: false, why: why, events: [{ t: 'reject', why: why, input: input, ply: rs.ply }] };
    if (DEPLOY_KINDS[input.kind]) return deployApply(rs, input);
    var side = inputSide(rs, input);
    var logged = Object.assign({}, input, { side: side });
    rs.log.push(clone(logged));
    switch (input.kind) {
      case 'order': doOrder(rs, side, input.ids, input.to, input.target, out); break;
      case 'attack': doOrder(rs, side, [input.id], null, input.target, out); break;
      case 'stop': input.ids.forEach(function (id) { var u = unit(rs, id); u.order = null; unmark(rs, u); ev(rs, out, { t: 'order', id: id, order: null }); }); break;
      case 'fire': doFire(rs, side, input.cannon, input.target, out, input.q); break;
      case 'buy': doBuy(rs, side, input.unit, input.wing, input.pay === 'elixir' ? 'elixir' : 'gold', out); break;
      case 'crew': doCrew(rs, side, input.cannon, input.id, out); break;
      case 'endTurn': endTurn(rs, out); break;
      case 'surrender': finish(rs, other(side), 'surrender', out); break;
      case 'timeUp': ev(rs, out, { t: 'timeUp', round: rs.round, side: rs.side }); decidePoints(rs, 'time', out); break;
    }
    if (!rs.over) wipeCheck(rs, out);
    return { ok: true, events: out, why: null };
  }

  function clampDest(p) { return pt(clamp(Math.round(p.x), 30, 570), clamp(Math.round(p.y), 20, 980)); }
  function pushOut(rs, side, p) {
    for (var i = 0; i < rs.islands.length; i++) {
      var isl = rs.islands[i];
      if (!inside(p, isl) || isl.owner === side || isl.rubble) continue;
      var vx = p.x - isl.x, vy = p.y - isl.y, L = Math.sqrt(vx * vx + vy * vy);
      if (L < 1) { vx = 0; vy = side === 'p1' ? -1 : 1; L = 1; }
      p = clampDest(pt(isl.x + vx * (isl.r + 15) / L, isl.y + vy * (isl.r + 15) / L));
    }
    return p;
  }
  /** formation destinations of an order without target: dest = to + (pos − centroid), clamped, pushed out of forts */
  function formation(rs, ids, to) {
    var first = unit(rs, ids[0]);
    var us = first ? orderUnits(rs, first.side, ids) || [] : [];
    var allCannon = us.every(function (u) { return u.type === 'cannon'; });
    var act = allCannon ? us : us.filter(mobile);
    if (!act.length) return [];
    var cx = 0, cy = 0;
    act.forEach(function (u) { cx += u.x; cy += u.y; });
    cx /= act.length; cy /= act.length;
    var side = act[0].side;
    return act.map(function (u) { return { id: u.id, to: pushOut(rs, side, clampDest(pt(to.x + u.x - cx, to.y + u.y - cy))) }; });
  }
  /** the lead of an attack order: mobile, not carrying, highest open power, ties lower uid */
  function leadOf(us) {
    var c = us.filter(function (u) { return mobile(u) && !carrying(u); });
    c.sort(function (a, b) { return power(b, true) - power(a, true) || a.uid - b.uid; });
    return c[0] || null;
  }
  function musterPoints(rs, side, tp, n) {
    var back = side === 'p1' ? -120 : 120, out = [];
    for (var i = 0; i < n; i++) {
      var k = Math.floor(i / 2) + 1, sgn = i % 2 === 0 ? 1 : -1;
      out.push(pushOut(rs, side, clampDest(pt(tp.x + sgn * 70 * k, tp.y + back))));
    }
    return out;
  }
  function doOrder(rs, side, ids, to, target, out) {
    var us = orderUnits(rs, side, ids);
    ids = us.map(function (u) { return u.id; });
    var allCannon = us.every(function (u) { return u.type === 'cannon'; });
    var act = allCannon ? us : us.filter(mobile);
    markMoved(rs, act);
    if (target == null) {
      formation(rs, ids, to).forEach(function (f) {
        var u = unit(rs, f.id);
        u.order = { kind: 'move', to: f.to };
        ev(rs, out, { t: 'order', id: u.id, order: clone(u.order) });
      });
      return;
    }
    var T = parseTarget(rs, target), tp = targetPoint(rs, side, T), lead = leadOf(act);
    var std = T.kind !== 'unit';
    lead.order = { kind: 'attack', target: target, std: std };
    rs.cmd.push({ id: lead.id, target: target });
    ev(rs, out, { t: 'order', id: lead.id, order: clone(lead.order) });
    var rest = act.filter(function (u) { return u !== lead; });
    var mp = musterPoints(rs, side, tp, rest.length);
    rest.forEach(function (u, i) {
      u.order = { kind: 'move', to: mp[i] };
      ev(rs, out, { t: 'order', id: u.id, order: clone(u.order) });
    });
  }

  // ---------------------------------------------------------------- cannon
  // ---------------------------------------------------------------- ADDENDUM 20: accuracy curve, release quality, forts on the line
  /** the curve value (hit %) at distance d: piecewise-linear over [[d, %], …] (flat before the first / after the last point) */
  function curveAt(C, d) {
    if (!C || !C.length) return 0;
    if (d <= C[0][0]) return C[0][1];
    for (var i = 1; i < C.length; i++) {
      if (d <= C[i][0]) { var a = C[i - 1], b = C[i], span = b[0] - a[0]; return span > 0 ? a[1] + (b[1] - a[1]) * (d - a[0]) / span : b[1]; }
    }
    return C[C.length - 1][1];
  }
  function lerp(r, q, dflt) { return r && r.length === 2 ? r[0] + (r[1] - r[0]) * q : dflt; }
  /** the release quality to use: q ∈ [0, 1], else AIM.q (0.5) */
  function qOf(q) { var A = K().AIM || {}; return typeof q === 'number' && q >= 0 && q <= 1 ? q : (A.q != null ? A.q : 0.5); }
  /** accuracy(weapon 'cannon' | 'archer', d, q) → { curve, p0 }: the curve % at d and the % after the release factor (unclamped,
   *  no mods): p0 = curve × lerp(AIM.mul, q) + lerp(AIM.add, q) */
  function accuracy(weap, d, q) {
    var X = weap === 'archer' ? K().ARCHER : K().CANNON, A = K().AIM || {};
    q = qOf(q);
    var c = curveAt(X.CURVE, d);
    return { curve: c, q: q, p0: c * lerp(A.mul, q, 1) + lerp(A.add, q, 0) };
  }
  function clampP(X, v) { return clamp(Math.round(v), X.min != null ? X.min : 0, Math.min(X.cap != null ? X.cap : 95, 99)); }
  /** the first STANDING fort a straight shot from `a` to `b` crosses (nearest to `a` along the line), skipping the islands in
   *  `ignore` (ids) — or null. A fort is crossed when the segment passes within its radius. */
  function blocker(rs, a, b, ignore) {
    var dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy, best = null, bt = Infinity;
    rs.islands.forEach(function (isl) {
      if (isl.rubble || (ignore && ignore.indexOf(isl.id) >= 0)) return;
      var t = L2 > 0 ? ((isl.x - a.x) * dx + (isl.y - a.y) * dy) / L2 : 0;
      var tc = clamp(t, 0, 1), cx = a.x + dx * tc, cy = a.y + dy * tc, ex = isl.x - cx, ey = isl.y - cy;
      if (ex * ex + ey * ey >= isl.r * isl.r) return;
      if (t < bt) { bt = t; best = isl; }
    });
    return best;
  }
  /** the fort that stops a shot of weapon c at target T (cannons only; ADDENDUM 15/20), or null */
  function shotBlocker(rs, c, T, tp) {
    if (!c || c.type !== 'cannon' || (K().FORTS || {}).block === false) return null;
    var ign = [], here = islandAt(rs, c);
    if (here) ign.push(here.id);
    if (T.kind === 'gate' || T.kind === 'fort') ign.push(T.island.id);
    else if (T.kind === 'unit') { var ti = islandAt(rs, T.unit); if (ti) ign.push(ti.id); }
    var F = K().FORTS || {}, b = blocker(rs, c, tp, ign);
    if (b && F.blockOwn === false && b.owner === c.side) {
      ign.push(b.id); b = blocker(rs, c, tp, ign);
      while (b && b.owner === c.side) { ign.push(b.id); b = blocker(rs, c, tp, ign); }
    }
    return b;
  }
  /** shotOdds(rs, weaponId, target, q?) → { d, curve, base, q, mods, p, inRange, blocked (fort id | null), cover, sheltered, morale }
   *  base = the curve after the release factor (rounded); p = clamp(base + mods, min, cap < 100) — the chance to hit the TARGET
   *  (0 when a fort blocks the line: the ball then always hits that fort). */
  function shotOdds(rs, cid, target, q) {
    var c = unit(rs, cid);
    var T = typeof target === 'string' ? parseTarget(rs, target) : target;
    if (!c || !T) return { d: 0, base: 0, mods: 0, p: 0, inRange: false, blocked: null };
    var X = weaponKnob(c), isArcher = c.type === 'archer', F = K().FORTS || {};
    var side = c.side, tp = targetPoint(rs, side, T), d = dist(c, tp);
    var acc = accuracy(isArcher ? 'archer' : 'cannon', d, q);
    var base = Math.round(acc.p0), mods = 0;
    var cover = false, sheltered = false;
    // archer: a plain ranged strike — no cover / cart / guard / fort maths
    if (!isArcher) {
      var tIsl = T.kind === 'unit' ? islandAt(rs, T.unit) : null;
      if (T.kind === 'gate' && !T.island.rubble) cover = true;
      else if (tIsl && !tIsl.rubble) { cover = true; sheltered = true; }
      if (cover) mods += X.cover;
      if (T.kind === 'unit' && T.unit.type === 'cart') mods += X.cart;
      if (T.kind === 'gate' && T.island.owner === 'npc') mods += X.guard || 0;
      if (T.kind === 'fort') mods += F.targetBonus || 0;
    }
    // ADDENDUM 19: a side whose General fell shoots worse (MORALE.shot percentage points, still floored at the weapon's min)
    var morale = moraleShot(rs, side);
    mods += morale;
    var blk = isArcher ? null : shotBlocker(rs, c, T, tp);
    return { d: d, curve: Math.round(acc.curve), q: acc.q, base: base, mods: mods, p: blk ? 0 : clampP(X, base + mods), inRange: d <= X.range,
      blocked: blk ? blk.id : null, cover: cover, sheltered: sheltered, morale: morale,
      cart: !isArcher && T.kind === 'unit' && T.unit.type === 'cart' };
  }
  function fireTargets(rs, cid) {
    var c = unit(rs, cid); if (!c) return [];
    var side = c.side, out = [];
    function add(t) {
      var T = parseTarget(rs, t);
      if (!fireTargetOk(rs, side, T, c)) return;
      var so = shotOdds(rs, cid, T);
      if (!so.inRange) return;
      var p = targetPoint(rs, side, T);
      out.push({ target: t, x: p.x, y: p.y, d: so.d, p: so.p, blocked: so.blocked, curve: so.curve });
    }
    // every enemy figure: the gun itself (its own HP) and each gunner are separate targets
    rs.units.forEach(function (u) { if (u.side !== side && onField(u)) add(u.id); });
    rs.islands.forEach(function (isl) { add('gate:' + isl.id); });  // skipped for archers by fireTargetOk
    add('camp:' + other(side));
    rs.islands.forEach(function (isl) { add('fort:' + isl.id); });  // ADDENDUM 15/20: a standing fort not owned (cannons only)
    return out;
  }
  function canFire(rs, cid) {
    var c = unit(rs, cid);
    if (!c || !weapon(c)) return 'unit';
    if (rs.over) return 'over';
    if (rs.phase === 'deploy') return 'phase';
    if (c.side !== rs.side) return 'turn';
    if (fresh(rs, c)) return 'fresh';
    if (c.type === 'cannon' && !crewed(rs, c)) return 'crew';
    if (rs.round - c.firedRound < weaponKnob(c).reload) return 'reload';
    return null;
  }
  /** a cannonball strikes fort `isl` (blocked on the line, or the fort was the target): HP −1; at 0 it falls to rubble */
  function fortHit(rs, isl, side, cid, out, blockedShot) {
    if (isl.rubble) return;
    isl.hp = Math.max(0, isl.hp - 1);
    rs.stats[side].fortHits++;
    ev(rs, out, { t: 'fortHit', island: isl.id, side: side, by: cid, hp: isl.hp, hpMax: isl.hpMax, blocked: !!blockedShot });
    if (isl.hp <= 0) {
      isl.rubble = true; isl.bonus = 0;
      rs.stats[side].fortsDestroyed++;
      ev(rs, out, { t: 'fortDestroyed', island: isl.id, side: side, by: cid, owner: isl.owner });
    }
  }
  /** HP points a hit of weapon `by` takes from unit u (cannon damage reduced to FORTS.shelter % inside a standing fort) */
  function shotDmg(rs, by, u) {
    var pts = dmgPts(by, u.type);
    if (by === 'cannon') {
      var isl = islandAt(rs, u), F = K().FORTS || {};
      if (isl && !isl.rubble && F.shelter != null) pts = Math.max(1, Math.round(pts * F.shelter / 100));
    }
    return pts;
  }
  function doFire(rs, side, cid, target, out, q) {
    var c = unit(rs, cid), T = parseTarget(rs, target), so = shotOdds(rs, cid, T, q);
    var by = c.type === 'archer' ? 'archer' : 'cannon';
    var r = RNG().hash32((rs.diceSeed ^ 0xCA77) >>> 0, rs.ply, rs.k++) % 100, hit = !so.blocked && r < so.p;
    c.firedRound = rs.round; c.order = null;
    var st = rs.stats[side];
    st.shots++;
    ev(rs, out, { t: 'fire', cannon: cid, weapon: by, target: target, d: Math.round(so.d), p: so.p, roll: r, hit: hit, q: so.q, curve: so.curve,
      blocked: so.blocked || null });
    // ADDENDUM 15/20: a fort on the line takes the ball (always), nothing beyond it is hit
    if (so.blocked) { st.blocked++; fortHit(rs, island(rs, so.blocked), side, cid, out, true); return; }
    if (!hit) return;
    st.hits++;
    if (by === 'archer') st.dmgArcher++; else st.dmgCannon++;
    var hpKeyS = by === 'archer' ? 'hpArcher' : 'hpCannon';
    if (T.kind === 'fort') { fortHit(rs, T.island, side, cid, out, false); return; }
    if (T.kind === 'camp') {
      var cp = rs.camps[T.side], before = cp.hp, dp = dmgPts(by, 'general');
      cp.hp = Math.max(0, cp.hp - dp); st.campHits++; st[hpKeyS] += before - cp.hp;
      ev(rs, out, { t: 'damage', target: target, by: by, hits: 1, dmg: before - cp.hp, hp: cp.hp, hpMax: hpMax('general'), killed: cp.hp <= 0 });
      ev(rs, out, { t: 'campHit', side: T.side, hp: cp.hp, by: cid });
      if (cp.hp <= 0) generalFall(rs, T.side, side, cid, out);
      return;
    }
    if (T.kind === 'gate') {
      var isl = T.island;
      if (isl.owner === 'npc') {
        isl.guards[side] = Math.max(0, isl.guards[side] - 1); st.guardsKilled++; st.guardsByCannon++; st.kills++; st.cannonKills++;
        hero(rs, side, c.slot).kills++;
        ev(rs, out, { t: 'damage', target: target, by: by, hits: 1, hp: isl.guards[side], killed: isl.guards[side] <= 0 });
        bounty(rs, side, 'guard', 1, target, out);
        return;
      }
      T = { kind: 'unit', unit: holders(rs, isl, isl.owner)[0] };
    }
    var u = T.unit;
    var before2 = u.hp, dmg = shotDmg(rs, by, u);
    u.hp = Math.max(0, u.hp - dmg);
    st[hpKeyS] += before2 - u.hp;
    var lost = u.hp <= 0 ? 1 : 0;
    st.kills += lost; st.cannonKills += lost; rs.stats[u.side].losses += lost; hero(rs, side, c.slot).kills += lost;
    ev(rs, out, { t: 'damage', target: u.id, by: by, hits: 1, dmg: before2 - u.hp, hp: u.hp, hpMax: hpMax(u.type), killed: u.hp <= 0,
      sheltered: dmg < dmgPts(by, u.type) });
    if (u.hp <= 0) killUnit(rs, u, side, cid, out);
  }
  /** a unit at 0 hp leaves the field: the killer's bounty, then a cart offloads its passengers, a cannon is wrecked (its gunners
   *  walk on as infantry), anything else is removed (its gold drops as a sack) */
  function killUnit(rs, u, killer, by, out) {
    if (killer) bounty(rs, killer, u.type, 1, u.id, out);
    if (killer && u.type === 'cannon') rs.stats[killer].cannonsWrecked++;
    if (u.type === 'cart') return wreck(rs, u, out);
    if (u.type === 'cannon') return wreckCannon(rs, u, by, out);
    return removeUnit(rs, u, out);
  }
  /** a destroyed cannon: removed from the field; its surviving gunners become foot units on the spot (same ids, art, slots) */
  function wreckCannon(rs, c, by, out) {
    var freed = [];
    gunnersOf(rs, c).forEach(function (g) {
      g.type = 'foot'; g.cannon = null; g.order = null;
      if (rs.side === g.side) g.acted = true;
      freed.push(g.id);
    });
    var i = rs.units.indexOf(c);
    if (i >= 0) rs.units.splice(i, 1);
    hero(rs, c.side, c.slot).routed = true;
    ev(rs, out, { t: 'cannonWreck', cannon: c.id, side: c.side, by: by || null, at: pt(c.x, c.y), freed: freed });
    ev(rs, out, { t: 'routed', id: c.id, slot: c.slot, side: c.side });
    return freed;
  }
  /** gold for a kill: BOUNTY[kind] × n into the killer's purse (not banked) */
  function bounty(rs, side, kind, n, from, out) {
    if (side !== 'p1' && side !== 'p2') return;
    var g = ((K().BOUNTY || {})[kind] || 0) * (n || 1);
    if (g <= 0) return;
    rs.purse[side] += g; rs.stats[side].bounty += g;
    ev(rs, out, { t: 'bounty', side: side, gold: g, kind: kind, n: n || 1, from: from, purse: rs.purse[side] });
  }
  /** spots for offloaded passengers around a point (p1 frame: beside and behind the cart) */
  var OFFLOAD = [[-45, 0], [45, 0], [-22, -48], [22, -48], [0, 48], [-70, -30], [70, -30]];
  /** a destroyed cart: its gold drops as a sack and its 4 infantry are offloaded as foot units (passenger art keys) */
  function wreck(rs, cart, out) {
    var sack = null;
    if (cart.gold > 0) sack = dropSack(rs, cart, cart.gold, out);
    rs.units.splice(rs.units.indexOf(cart), 1);
    hero(rs, cart.side, cart.slot).routed = true;
    var crew = [], arts = cart.passengers || [], n = K().PASSENGERS, f = cart.side === 'p2' ? -1 : 1;
    for (var j = 0; j < n; j++) {
      var o = OFFLOAD[j % OFFLOAD.length];
      var p = pushOut(rs, cart.side, clampDest(pt(cart.x + o[0], cart.y + f * o[1])));
      var uid = rs.nextUid++;
      var u = mkUnit(rs, { id: cart.side + ':F' + uid, type: 'foot', wing: cart.wing, slot: freeSlot(rs, cart.side, 'foot'), x: p.x, y: p.y,
        hp: hpMax('foot'), spawnRound: cart.spawnRound, art: arts[j] || null }, cart.side, uid);
      if (!u.art) dressUnit(rs, u);
      u.army = cart.army;
      // offloaded in its own turn → it has used its action; in the enemy's turn it defends normally
      if (rs.side === cart.side) u.acted = true;
      rs.units.push(u);
      hero(rs, u.side, u.slot).routed = false;
      crew.push(u.id);
    }
    rs.units.sort(function (a, b) { return a.uid - b.uid; });
    ev(rs, out, { t: 'wreck', cart: cart.id, side: cart.side, crew: crew, crewId: crew[0] || null, sack: sack ? sack.id : null,
      at: pt(cart.x, cart.y) });
    return crew;
  }
  function dropSack(rs, u, gold, out) {
    var s = { id: 's' + (++rs.sackN), x: u.x, y: u.y, gold: gold };
    rs.sacks.push(s);
    u.gold = 0;
    ev(rs, out, { t: 'drop', sack: clone(s), from: u.id });
    return s;
  }
  function removeUnit(rs, u, out) {
    if (u.gold > 0) dropSack(rs, u, u.gold, out);
    var i = rs.units.indexOf(u);
    if (i >= 0) rs.units.splice(i, 1);
    hero(rs, u.side, u.slot).routed = true;
    ev(rs, out, { t: 'routed', id: u.id, slot: u.slot, side: u.side });
    if (u.type === 'gunner') {
      var c = unit(rs, u.cannon);
      if (c && c.gunners) {
        c.gunners = c.gunners.map(function (g) { return g === u.id ? null : g; });
        // crew lost: the gun can no longer move (anchored); with no crew left it is silenced
        c.order = null;
        var st = cannonState(rs, c);
        ev(rs, out, { t: st === 'silenced' ? 'silenced' : 'anchored', cannon: c.id, side: c.side, gunners: gunnersOf(rs, c).length });
      }
    }
  }

  // ---------------------------------------------------------------- buy
  /** a foot unit next to a cannon that misses a gunner takes the free place beside the barrel (it becomes a gunner) */
  function doCrew(rs, side, cid, id, out) {
    var c = unit(rs, cid), u = unit(rs, id);
    var i = c.gunners.length < K().GUNNER.per ? c.gunners.length : -1;
    for (var j = 0; j < c.gunners.length && i < 0; j++) if (!c.gunners[j] || !unit(rs, c.gunners[j])) i = j;
    if (i < 0) i = 0;
    var from = pt(u.x, u.y), sp = gunnerSpot(c, i);
    u.type = 'gunner'; u.cannon = c.id; u.order = null; u.acted = true; u.x = sp.x; u.y = sp.y;
    c.gunners[i] = u.id;
    rs.stats[side].crews++;
    ev(rs, out, { t: 'crew', cannon: c.id, id: u.id, index: i, from: from, to: pt(u.x, u.y), side: side });
  }
  function freeSlot(rs, side, type) {
    var used = {};
    rs.units.forEach(function (u) { if (u.side === side) used[u.slot] = 1; });
    var L = K().SLOTS[type];
    for (var i = 0; i < L.length; i++) if (!used[L[i]]) return L[i];
    var all = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'N1', 'N2', 'B1', 'B2', 'R1', 'R2', 'R3', 'R4', 'Q'];
    for (var j = 0; j < all.length; j++) if (!used[all[j]]) return all[j];
    return L[0];
  }
  function spawnPoint(rs, side, list) {
    var S = K().SPACING;
    for (var i = 0; i < list.length; i++) {
      var p = pt(list[i][0], my(side, list[i][1]));
      if (!rs.units.some(function (u) { return u.side === side && dist(u, p) < S; })) return p;
    }
    return pt(list[0][0], my(side, list[0][1]));
  }
  function fewestWing(rs, side) {
    var n = { L: 0, C: 0, R: 0 };
    rs.units.forEach(function (u) { if (u.side === side) n[u.wing]++; });
    var best = 'L';
    WINGS.forEach(function (w) { if (n[w] < n[best]) best = w; });
    return best;
  }
  function doBuy(rs, side, type, wing, pay, out) {
    var X = K(), cost = priceOf(type, pay), st = rs.stats[side];
    if (pay === 'elixir') { rs.elixir[side] -= cost; st.elixirSpent += cost; st.elixirBuys++; }
    else {
      rs.purse[side] -= cost; st.spent += cost;
      if (st.firstLootBuyRound == null && st.spent > X.GOLD.start + (side === 'p2' ? X.GOLD.P2_BONUS || 0 : 0)) st.firstLootBuyRound = rs.round;
    }
    st.buys[type]++;
    if (st.firstBuyRound == null) st.firstBuyRound = rs.round;
    var p = type === 'cannon' ? spawnPoint(rs, side, X.EMPLACE.concat(X.SPAWN)) : spawnPoint(rs, side, X.SPAWN);
    var w = WINGS.indexOf(wing) >= 0 ? wing : fewestWing(rs, side);
    var uid = rs.nextUid++;
    var hp = hpMax(type);
    var u = dressUnit(rs, mkUnit(rs, { id: side + ':' + LETTER[type] + uid, type: type, wing: w, slot: freeSlot(rs, side, type), x: p.x, y: p.y,
      hp: hp, spawnRound: rs.round }, side, uid));
    rs.units.push(u);
    var h = hero(rs, side, u.slot); h.routed = false;
    var gunners = [];
    if (type === 'cannon') {
      for (var i = 0; i < X.GUNNER.per; i++) {
        var gid = rs.nextUid++, sp = gunnerSpot(u, i);
        var g = dressUnit(rs, mkUnit(rs, { id: side + ':G' + gid, type: 'gunner', wing: w, slot: freeSlot(rs, side, 'gunner'), x: sp.x, y: sp.y,
          hp: hpMax('gunner'), spawnRound: rs.round, cannon: u.id }, side, gid));
        rs.units.push(g); u.gunners.push(g.id); gunners.push(g.id);
        hero(rs, side, g.slot).routed = false;
      }
    }
    ev(rs, out, { t: 'buy', side: side, unit: type, pay: pay, cost: cost, purse: rs.purse[side], elixir: rs.elixir[side], id: u.id,
      gunners: gunners, topUp: false });
  }

  // ---------------------------------------------------------------- fights
  function joinOk(u, tp) { var X = K(); return dist(u, tp) - X.CONTACT <= (X.JOIN[u.type] || 0); }
  /** the participants of an attack: pure (marks = sets of uids already acted / helped this turn) */
  function participants(rs, att, T, acted, helped) {
    var side = att.side, foe = other(side), X = K();
    var tp = targetPoint(rs, side, T);
    var P = { tp: tp, side: side, foe: foe, main: null, mainKind: null, island: null, terrain: 0, gate: false, joinA: [], joinD: [], walkIn: false, camp: null };
    if (T.kind === 'unit') {
      P.main = T.unit; P.mainKind = T.unit.type === 'cannon' ? 'cannon' : 'unit';
      var isl = islandAt(rs, T.unit);
      if (isl && isl.owner === foe && !isl.rubble) { P.island = isl; P.terrain = isl.bonus; P.gate = true; }
      else if (isl && isl.owner === foe) P.island = isl;            // rubble: open ground (no gate, no terrain), still the island
    } else if (T.kind === 'gate') {
      P.island = T.island; P.gate = !T.island.rubble;
      if (T.island.owner === 'npc') {
        if (T.island.guards[side] <= 0) { P.walkIn = true; return P; }
        P.mainKind = 'guards'; P.terrain = T.island.bonus;
      } else {
        var hs = holders(rs, T.island, foe);
        if (!hs.length) { P.walkIn = true; return P; }
        P.main = hs[0]; P.mainKind = 'unit'; P.terrain = T.island.bonus;
      }
    } else {
      P.mainKind = 'camp'; P.camp = rs.camps[T.side]; P.gate = true;
      P.terrain = rs.round >= X.TURNS.sudden ? X.TERRAIN.campLate : X.TERRAIN.camp;
    }
    rs.units.forEach(function (u) {
      if (u.side !== side || u === att || !mobile(u) || !onField(u) || u.acted || acted[u.uid] || carrying(u) || fresh(rs, u)) return;
      if (joinOk(u, tp)) P.joinA.push(u);
    });
    var autoIn = P.island && (T.kind === 'gate' || T.kind === 'unit') && P.island.owner === foe ? holders(rs, P.island, foe) : [];
    // the gunners of an attacked cannon always defend it
    if (P.mainKind === 'cannon') autoIn = autoIn.concat(gunnersOf(rs, P.main));
    rs.units.forEach(function (u) {
      if (u.side !== foe || u === P.main || u.type === 'cannon' || !onField(u)) return;
      if (autoIn.indexOf(u) >= 0) { P.joinD.push(u); return; }
      if (u.helped || helped[u.uid]) return;
      // gunners help only right at their post (JOIN.gunner = 0: within CONTACT of the target point)
      if (joinOk(u, tp)) P.joinD.push(u);
    });
    return P;
  }
  function forces(rs, att, T, P) {
    var X = K(), cap = P.gate ? X.CAP.gate : X.CAP.open;
    var dUnits = (P.main && P.mainKind !== 'cannon' ? [P.main] : []).concat(P.joinD);
    var dFoot = 0;
    dUnits.forEach(function (u) { dFoot += footMen(u); });
    if (P.mainKind === 'guards') dFoot += P.island.guards[P.side];
    var open = !P.gate && T.kind === 'unit';
    var aUnits = [att].concat(P.joinA);
    var hasRiders = aUnits.some(function (u) { return u.type === 'horse'; });
    var spear = open && hasRiders && dFoot >= X.POWER.spearWall;
    var riderOpen = open && !spear;
    var fa = 0; aUnits.forEach(function (u) { fa += power(u, riderOpen); });
    var fd = 0; dUnits.forEach(function (u) { fd += power(u, false); });
    if (P.mainKind === 'guards') fd += X.POWER.guard * P.island.guards[P.side];
    if (P.mainKind === 'camp') fd += X.POWER.general;
    var rawA = fa, rawD = fd;
    fa = Math.min(cap, fa); fd = Math.min(cap, fd);
    // r2: joiners add at most JOIN_CAP of bonus over the side's own force (the leader; the defender's main unit / guards /
    // General) — a swarm helps, it cannot turn any fight into a sure thing
    if (X.JOIN_CAP != null) {
      var ownA = power(att, riderOpen), ownD = fd;
      P.joinD.forEach(function (u) { ownD -= power(u, false); });
      fa = joinCap(fa, ownA, X.JOIN_CAP); fd = joinCap(fd, ownD, X.JOIN_CAP);
    }
    return { Fa: fa, Fd: fd, bA: bonus(fa), bD: bonus(fd), spear: spear, open: open, riderOpen: riderOpen, rawA: rawA, rawD: rawD, cap: cap };
  }
  /** greedy helper state of the queued commands before this one (who would have acted / helped) */
  function greedyMarks(rs, uptoId) {
    var acted = {}, helped = {};
    for (var i = 0; i < rs.cmd.length; i++) {
      var c = rs.cmd[i];
      if (c.id === uptoId) break;
      var a = unit(rs, c.id); if (!a || !a.order || a.order.kind !== 'attack' || a.order.target !== c.target) continue;
      var T = parseTarget(rs, c.target); if (!T || !attackTargetOk(rs, a.side, T)) continue;
      if (dist(a, targetPoint(rs, a.side, T)) - K().CONTACT > K().MOVE[a.type]) continue;
      var P = participants(rs, a, T, acted, helped);
      acted[a.uid] = 1;
      P.joinA.forEach(function (u) { acted[u.uid] = 1; });
      P.joinD.forEach(function (u) { helped[u.uid] = 1; });
    }
    return { acted: acted, helped: helped };
  }
  /** cavalry > infantry: a rider leading a charge in the open whose main defender is foot / archer adds RIDER_VS_FOOT to its d20 */
  function riderEdge(att, P, open) {
    if (!att || att.type !== 'horse' || !open || P.mainKind !== 'unit' || !P.main) return 0;
    if (P.main.type === 'grenadier') return K().RIDER_VS_GRENADIER || 0;
    return (P.main.type === 'foot' || P.main.type === 'archer') ? (K().RIDER_VS_FOOT || 0) : 0;
  }
  function preview(rs, attackerId, target) {
    var att = unit(rs, attackerId), T = parseTarget(rs, target);
    if (!att || !T || !mobile(att) || !attackTargetOk(rs, att.side, T)) return null;
    var g = greedyMarks(rs, attackerId);
    var P = participants(rs, att, T, g.acted, g.helped);
    var tp = P.tp, w = simWalk(rs, att, tp, { tp: tp, targetId: target });
    var L = pathLen(pathFrom(rs, att, tp)) - K().CONTACT;
    if (P.walkIn) return { walkIn: true, aF: 0, dF: 0, aB: 0, dB: 0, terrain: 0, spear: false, riderBonus: 0, joinA: [], joinD: [], win: 1, clash: 0, lose: 0, hitsDef: 0, hitsAtt: 0, reachable: w.stop === 'arrive', turns: turnsFor(att, L) };
    var f = forces(rs, att, T, P), rvf = riderEdge(att, P, f.open), mA = moraleFight(rs, att.side), mD = P.mainKind === 'guards' ? 0 : moraleFight(rs, P.foe);
    var aB = f.bA + rvf;
    var o = odds(aB + mA, f.bD + P.terrain + mD);
    return { aF: f.Fa, dF: f.Fd, aB: aB, dB: f.bD, terrain: P.terrain, spear: f.spear, riderBonus: rvf, moraleA: mA, moraleD: mD, joinA: P.joinA.map(function (u) { return u.id; }),
      joinD: P.joinD.map(function (u) { return u.id; }), win: o.win, clash: o.clash, lose: o.lose, hitsDef: o.hitsDef, hitsAtt: o.hitsAtt,
      reachable: w.stop === 'arrive', turns: turnsFor(att, L), gate: P.gate, walkIn: false };
  }

  /** distribute `hits` over [main, ...joiners by distance]; returns { killed: [ids], lost: men lost, mainWiped, wrecked } */
  function applyHits(rs, side, P, isAtt, att, hits, by, out) {
    var res = { killed: [], lost: 0, mainWiped: false, wrecked: false };
    if (hits <= 0) return res;
    var st = rs.stats[side], foeSt = rs.stats[other(side)];
    // who killed `side`'s units: the other player, or nobody when NPC guards defended
    var killer = isAtt ? (P.mainKind === 'guards' ? null : P.foe) : P.side;
    var list, tp = P.tp;
    var joiners = (isAtt ? P.joinA : P.joinD).slice().sort(function (a, b) { return dist(a, tp) - dist(b, tp) || a.uid - b.uid; });
    if (isAtt) list = [att].concat(joiners);
    else {
      if (P.mainKind === 'guards') {
        var isl = P.island, g = isl.guards[P.side], take = Math.min(hits, g);
        isl.guards[P.side] = g - take;
        var gSt = rs.stats[P.side];
        gSt.guardsKilled += take; gSt.kills += take; gSt.dmgFight += take;
        hero(rs, P.side, att.slot).kills += take;
        res.lost = take;
        ev(rs, out, { t: 'casualty', id: 'gate:' + isl.id + ':' + P.side, side: 'npc', hits: take, hp: isl.guards[P.side], men: isl.guards[P.side], killed: isl.guards[P.side] <= 0, slot: null });
        if (take > 0) bounty(rs, P.side, 'guard', take, 'gate:' + isl.id + ':' + P.side, out);
        if (isl.guards[P.side] <= 0) res.mainWiped = true;
        return res;
      }
      if (P.mainKind === 'camp') {
        // ADDENDUM 20: each hit takes DAMAGE.melee.general % of the General's full HP
        var cp = P.camp, before = cp.hp, per = dmgPts('melee', 'general');
        var took = Math.min(hits, hitsToKill('melee', 'general', cp.hp));
        cp.hp = Math.max(0, cp.hp - took * per);
        foeSt.campHits += took; foeSt.dmgFight += took; foeSt.hpFight += before - cp.hp;
        ev(rs, out, { t: 'casualty', id: P.camp.general, side: side, type: 'general', hits: took, dmg: before - cp.hp, hp: cp.hp,
          hpMax: hpMax('general'), men: cp.hp > 0 ? 1 : 0, killed: cp.hp <= 0, slot: 'K' });
        ev(rs, out, { t: 'campHit', side: side, hp: cp.hp, by: att.id });
        if (cp.hp <= 0) res.mainWiped = true;
        return res;
      }
      // the attacked unit (a gun takes the hits on its own HP first) then its helpers / gunners by distance
      list = [P.main].concat(joiners);
    }
    hitList(rs, list, hits, 0, res, killer, out);
    if (!isAtt && P.mainKind === 'cannon' && !unit(rs, P.main.id)) moment(rs, P.side, att.slot, 'cannon');
    return res;
  }
  /** hits down a list of units in order; mainAt = index whose death wipes the main (−1: none); returns the hits left */
  function hitList(rs, list, hits, mainAt, res, killer, out) {
    for (var i = 0; i < list.length && hits > 0; i++) {
      var u = list[i];
      if (!unit(rs, u.id)) continue;
      // ADDENDUM 20: a hit takes DAMAGE.melee[type] % of the unit's full HP; the hits it needs to fall are spent on it first
      var h0 = u.hp, take2 = Math.min(hits, hitsToKill('melee', u.type, u.hp));
      u.hp = Math.max(0, u.hp - take2 * dmgPts('melee', u.type)); hits -= take2;
      var lost = u.hp <= 0 ? 1 : 0;
      rs.stats[u.side].losses += lost; res.lost += lost;
      if (killer) { rs.stats[killer].kills += lost; rs.stats[killer].dmgFight += take2; rs.stats[killer].hpFight += h0 - u.hp; }
      ev(rs, out, { t: 'casualty', id: u.id, side: u.side, type: u.type, hits: take2, dmg: h0 - u.hp, hp: u.hp, hpMax: hpMax(u.type), men: men(u), killed: u.hp <= 0, slot: u.slot });
      if (u.hp <= 0) {
        res.killed.push(u.id);
        if (i === mainAt) res.mainWiped = true;
        if (i === mainAt && (u.type === 'cart' || u.type === 'cannon')) res.wrecked = true;
        killUnit(rs, u, killer, null, out);
      }
    }
    return hits;
  }
  function retreat(rs, u, out) {
    var X = K();
    if (!unit(rs, u.id) || !mobile(u) || islandAt(rs, u)) return;
    var from = pt(u.x, u.y), dy = u.side === 'p1' ? -X.RETREAT : X.RETREAT;
    var to = pt(u.x, clamp(u.y + dy, 0, X.FIELD.h));
    if (forbiddenAt(rs, u.side, to)) return;
    var samples = [from], n = Math.floor(X.RETREAT / X.FIELD.sample);
    for (var i = 1; i <= n; i++) samples.push(pt(from.x, Math.round(from.y + (to.y - from.y) * i / n)));
    var fin = settle(rs, u, samples);
    u.x = fin.x; u.y = fin.y;
    if (fin.x !== from.x || fin.y !== from.y) ev(rs, out, { t: 'retreat', id: u.id, from: from, to: pt(u.x, u.y) });
  }
  function capture(rs, isl, side, by, fought, out) {
    var foe = other(side), prev = isl.owner;
    isl.owner = side;
    if (prev === 'npc' && isl.guards[foe] > 0) {
      var g = isl.guards[foe]; isl.guards[foe] = 0;
      ev(rs, out, { t: 'surrender', island: isl.id, side: 'npc', guards: g });
    } else isl.guards[foe] = 0;
    if (isl.id === 'big') rs.castleChangedAt = rs.ply;
    rs.stats[side].captures.island++;
    if (by) moment(rs, side, by.slot, 'island');
    ev(rs, out, { t: 'capture', island: isl.id, side: side, by: by ? by.id : null, fight: !!fought });
  }
  function enter(rs, u, isl, out) {
    var y = isl.yards[u.side];
    u.x = y.x; u.y = y.y;
    ev(rs, out, { t: 'enter', id: u.id, island: isl.id });
  }
  function resolveFight(rs, att, target, out) {
    var X = K(), side = att.side, T = parseTarget(rs, target);
    var P = participants(rs, att, T, {}, {});
    att.acted = true;
    if (P.walkIn) {
      enter(rs, att, P.island, out);
      capture(rs, P.island, side, att, false, out);
      return;
    }
    var f = forces(rs, att, T, P);
    // ADDENDUM 19 morale: a side whose General fell adds MORALE.fight to its d20 total (in the totals below, attack or defence)
    var mA = moraleFight(rs, side), mD = P.mainKind === 'guards' ? 0 : moraleFight(rs, P.foe);
    var rvf = riderEdge(att, P, f.open), aB = f.bA + rvf + mA;
    P.joinA.forEach(function (u) { u.acted = true; });
    P.joinD.forEach(function (u) { u.helped = true; });
    var bDt = f.bD + P.terrain + mD, pw = odds(aB, bDt).win;
    var a = RNG().d20(rs.diceSeed, rs.ply, rs.k++), d = RNG().d20(rs.diceSeed, rs.ply, rs.k++);
    var res = resOf(a, d, aB, bDt);
    var winner = res > 0 ? 'att' : res < 0 ? 'def' : null, m = Math.abs(res);
    var hitsDef, hitsAtt;
    if (!winner) { hitsDef = 1; hitsAtt = 1; }
    else if (winner === 'att') { hitsDef = loserHits(m); hitsAtt = m <= X.HITS.narrow ? 1 : 0; }
    else { hitsAtt = loserHits(m); hitsDef = m <= X.HITS.narrow ? 1 : 0; }
    var defId = P.mainKind === 'guards' ? 'gate:' + P.island.id + ':' + side : P.mainKind === 'camp' ? P.camp.general : P.main.id;
    var stA = rs.stats[side], defSide = P.mainKind === 'guards' ? 'npc' : P.foe;
    var fid = 'f' + (++rs.fightN);
    var totalMen = men(att) + P.joinA.reduce(function (s, u) { return s + men(u); }, 0) + P.joinD.reduce(function (s, u) { return s + men(u); }, 0) +
      (P.mainKind === 'guards' ? P.island.guards[side] : P.mainKind === 'camp' ? 1 : men(P.main));
    // both sides in full for the dice animation: every unit with its art and power, force (capped), bonus, terrain, roll, total
    function row(u, pw2) { return { id: u.id, type: u.type, art: u.art || null, power: pw2, hp: u.hp, hpMax: hpMax(u.type) }; }
    var aRows = [att].concat(P.joinA).map(function (u) { return row(u, power(u, f.riderOpen)); });
    var dRows = [];
    if (P.mainKind === 'guards') {
      var gn = P.island.guards[side];
      dRows.push({ id: defId, type: 'guard', art: NPC_SKIN[P.island.id] || 'npc-thug', power: K().POWER.guard * gn, hp: gn, count: gn });
    } else if (P.mainKind === 'camp') dRows.push({ id: defId, type: 'general', art: null, power: K().POWER.general, hp: P.camp.hp });
    else dRows.push(row(P.main, power(P.main, false)));
    P.joinD.forEach(function (u) { dRows.push(row(u, power(u, false))); });
    var sides = {
      att: { side: side, main: att.id, units: aRows, raw: f.rawA, F: f.Fa, cap: f.cap, bonus: f.bA, riderBonus: rvf, morale: mA, terrain: 0, roll: a, total: a + aB },
      def: { side: defSide, main: defId, units: dRows, raw: f.rawD, F: f.Fd, cap: f.cap, bonus: f.bD, morale: mD, terrain: P.terrain, roll: d, total: d + bDt }
    };
    var fe = ev(rs, out, { t: 'fight', id: fid, att: att.id, def: defId, attSide: side, defSide: defSide, target: target,
      joinA: P.joinA.map(function (u) { return u.id; }), joinD: P.joinD.map(function (u) { return u.id; }), Fa: f.Fa, Fd: f.Fd, bA: f.bA,
      bD: f.bD, riderBonus: rvf, moraleA: mA, moraleD: mD, terrain: P.terrain, spear: f.spear, faces: [a, d], totals: { att: a + aB, def: d + bDt }, res: res, winner: winner, m: m,
      result: winner || 'clash', hitsAtt: hitsAtt, hitsDef: hitsDef, p: pw, men: totalMen, sides: sides,
      big: rs.fightN === 1 || (T.kind === 'gate' && T.island.id === 'big') || T.kind === 'camp' || totalMen >= 8,
      killedAtt: [], killedDef: [], defWiped: false, wrecked: false });
    stA.fights++; hero(rs, side, att.slot).fights++;
    if (defSide !== 'npc') rs.stats[P.foe].fights++;
    if (winner === 'att') { stA.won++; hero(rs, side, att.slot).won++; att.wins = (att.wins || 0) + 1; if (defSide !== 'npc') rs.stats[P.foe].lost++; if (pw <= 0.3) moment(rs, side, att.slot, 'underdog'); }
    else if (winner === 'def') { stA.lost++; if (defSide !== 'npc') rs.stats[P.foe].won++; }
    else { stA.clashes++; if (defSide !== 'npc') rs.stats[P.foe].clashes++; }
    if (a === 20) moment(rs, side, att.slot, 'nat20');
    var mainUnit = P.main;
    var rd = applyHits(rs, P.foe, P, false, att, hitsDef, att, out);
    var ra = applyHits(rs, side, P, true, att, hitsAtt, att, out);
    fe.killedDef = rd.killed; fe.killedAtt = ra.killed; fe.defWiped = rd.mainWiped; fe.wrecked = rd.wrecked;
    if (fe.big === false && (rd.killed.length || ra.killed.length)) fe.big = true;
    var attAlive = !!unit(rs, att.id);
    // the losing main retreats (not guards, not the Camp, not inside an island)
    if (winner === 'def' && attAlive) retreat(rs, att, out);
    if (winner === 'att' && mainUnit && P.mainKind === 'unit' && unit(rs, mainUnit.id)) retreat(rs, mainUnit, out);
    if (winner === 'att' && attAlive) {
      if (P.mainKind === 'unit' && rd.mainWiped && !rd.wrecked) {
        var from = pt(att.x, att.y);
        att.x = mainUnit.x; att.y = mainUnit.y;
        if (P.island && holders(rs, P.island, P.foe).length === 0) { enter(rs, att, P.island, out); capture(rs, P.island, side, att, true, out); }
        else if (forbiddenAt(rs, side, att)) { att.x = from.x; att.y = from.y; }
      } else if (P.mainKind === 'guards' && P.island.guards[side] <= 0) {
        enter(rs, att, P.island, out); capture(rs, P.island, side, att, true, out);
      } else if (P.mainKind === 'unit' && P.island && T.kind === 'gate' && holders(rs, P.island, P.foe).length === 0) {
        enter(rs, att, P.island, out); capture(rs, P.island, side, att, true, out);
      }
    }
    if (P.mainKind === 'camp' && P.camp.hp <= 0) generalFall(rs, P.foe, side, att.id, out);
  }

  // ---------------------------------------------------------------- loads, pickups, unload
  function unloadUnit(rs, u, out) {
    var g = u.gold, st = rs.stats[u.side];
    rs.purse[u.side] += g; rs.banked[u.side] += g; st.goldBanked += g; u.gold = 0;
    hero(rs, u.side, u.slot).gold += g;
    if (st.firstGoldRound == null) st.firstGoldRound = rs.round;
    ev(rs, out, { t: 'unload', id: u.id, gold: g, purse: rs.purse[u.side], banked: rs.banked[u.side] });
    var o = u.order;
    if (u.type === 'cart' && o && o.kind === 'home' && o.from) {
      var isl = island(rs, o.from);
      if (isl && isl.owner === u.side && isl.gold > 0) { u.order = { kind: 'loop', island: isl.id }; return; }
    }
    u.order = null;
  }
  function homeOrder(u, from) { var b = K().FIELD.band; return { kind: 'home', from: from || null, to: pt(u.x, u.side === 'p1' ? b - 10 : K().FIELD.h - b + 10) }; }
  function pickups(rs, side, out) {
    var R = K().PICKUP;
    rs.units.forEach(function (u) {
      if (u.side !== side || !mobile(u)) return;
      for (var i = 0; i < rs.sacks.length; i++) {
        var s = rs.sacks[i], room = capacity(u) - u.gold;
        if (room <= 0) break;
        if (dist(u, s) > R) continue;
        var take = Math.min(room, s.gold);
        s.gold -= take; u.gold += take;
        ev(rs, out, { t: 'pickup', id: u.id, sack: s.id, gold: take });
        if (!u.order || u.order.kind !== 'home') u.order = homeOrder(u, null);
      }
      rs.sacks = rs.sacks.filter(function (s2) { return s2.gold > 0; });
    });
  }
  function loads(rs, side, out) {
    rs.units.forEach(function (u) {
      if (u.side !== side || !mobile(u)) return;
      var isl = islandAt(rs, u);
      if (!isl || isl.owner !== side || isl.gold <= 0) return;
      var take = Math.min(capacity(u) - u.gold, isl.gold);
      if (take <= 0) return;
      u.gold += take; isl.gold -= take;
      ev(rs, out, { t: 'load', id: u.id, island: isl.id, gold: take, left: isl.gold });
      if (u.gold > 0) u.order = homeOrder(u, isl.id);
    });
  }

  // ---------------------------------------------------------------- end of turn
  function endTurn(rs, out) {
    var side = rs.side, X = K();
    // 1. moves, uid order
    rs.units.slice().forEach(function (u) {
      if (u.side !== side || !u.order || !unit(rs, u.id)) return;
      if (u.order.kind === 'loop') { var li = island(rs, u.order.island); if (!li || li.owner !== side) { u.order = null; return; } }
      if (u.order.kind === 'attack' && !attackTargetOk(rs, side, parseTarget(rs, u.order.target))) { u.order = null; return; }
      if (u.order.kind === 'attack' && (carrying(u) || u.acted)) return;
      if (u.type === 'cannon' && cannonState(rs, u) !== 'ready') { u.order = null; return; }
      var od = orderDest(rs, u); if (!od) { u.order = null; return; }
      var from = pt(u.x, u.y);
      var w = simWalk(rs, u, od.dest, { tp: od.tp, targetId: od.targetId });
      var fin = w.to;
      if (w.stop !== 'arrive' && w.stop !== 'unload') fin = settle(rs, u, w.samples);
      u.x = fin.x; u.y = fin.y;
      if (fin.x !== from.x || fin.y !== from.y) {
        if (u.type === 'cannon') u.movedRound = rs.round;
        var path = w.path.slice();
        var lp = path[path.length - 1];
        if (lp.x !== fin.x || lp.y !== fin.y) path.push(pt(fin.x, fin.y));
        ev(rs, out, { t: 'move', id: u.id, from: from, to: pt(u.x, u.y), path: path, stop: w.stop });
        // the gunners walk with their cannon, beside the barrel
        if (u.type === 'cannon') (u.gunners || []).forEach(function (gid, gi) {
          var g = gid ? unit(rs, gid) : null; if (!g) return;
          var gf = pt(g.x, g.y), gs = gunnerSpot(u, gi);
          g.x = gs.x; g.y = gs.y;
          ev(rs, out, { t: 'move', id: g.id, from: gf, to: pt(g.x, g.y), path: [gf, pt(g.x, g.y)], stop: w.stop, with: u.id });
        });
      }
      if (w.zocBy) ev(rs, out, { t: 'zoc', id: u.id, by: w.zocBy });
      var kind0 = u.order ? u.order.kind : null;
      if (w.unload) unloadUnit(rs, u, out);
      // a move / loop order that got there clears (not the loop a home order just turned into at the unload)
      if (u.order && u.order.kind === kind0 && (kind0 === 'move' || kind0 === 'loop') && dist(w.to, od.dest) <= 10) u.order = null;
    });
    pickups(rs, side, out);
    // 2. fights: this turn's commands in input order, then standing attack orders in uid order
    var done = {};
    var queue = [];
    rs.cmd.forEach(function (c) { queue.push(c); });
    rs.units.forEach(function (u) { if (u.side === side && u.order && u.order.kind === 'attack') queue.push({ id: u.id, target: u.order.target, standing: true }); });
    for (var i = 0; i < queue.length && !rs.over; i++) {
      var c = queue[i], a = unit(rs, c.id);
      if (!a || done[a.uid] || a.side !== side) continue;
      if (!a.order || a.order.kind !== 'attack' || a.order.target !== c.target) continue;
      done[a.uid] = 1;
      var T = parseTarget(rs, c.target);
      var legal = T && attackTargetOk(rs, side, T) && !a.acted && !carrying(a) && mobile(a);
      var tp = T ? targetPoint(rs, side, T) : null;
      if (!legal || dist(a, tp) > X.CONTACT) {
        if (!legal || T.kind === 'unit') a.order = null;
        continue;
      }
      resolveFight(rs, a, c.target, out);
      var a2 = unit(rs, c.id); if (a2 && a2.side === side) a2.order = null;
    }
    if (!rs.over) wipeCheck(rs, out);
    if (rs.over) return;
    // 3. loads and pickups; carriers standing in the own band unload
    loads(rs, side, out);
    pickups(rs, side, out);
    rs.units.forEach(function (u) { if (u.side === side && carrying(u) && inBand(side, u)) unloadUnit(rs, u, out); });
    // 4. over checks (the Camp is checked in fights and shots)
    // 5. side switch
    ev(rs, out, { t: 'turnEnd', side: side, round: rs.round });
    var next = other(side), lastPly = rs.ply;
    if (next === 'p1') {
      var limitRound = X.TURNS.limit + (rs.overtime ? X.TURNS.overtime : 0);
      if (rs.round >= limitRound) {
        if (!rs.overtime && rs.castleChangedAt === lastPly && X.TURNS.overtime > 0) {
          rs.overtime = true;
          rs.round++; rs.side = next; rs.ply = (rs.round - 1) * 2; rs.cmd = [];
          startTurn(rs, side, out);
          ev(rs, out, { t: 'overtime', round: rs.round });
          return;
        }
        decideLimit(rs, out);
        return;
      }
      rs.round++;
    }
    rs.side = next; rs.ply = (rs.round - 1) * 2 + (next === 'p2' ? 1 : 0); rs.cmd = [];
    startTurn(rs, side, out);
  }
  function startTurn(rs, prev, out) {
    var X = K(), s = rs.side;
    rs.acts = blankActs(); rs.actIds = {};   // reset the manual action budget for the new side's turn
    rs.units.forEach(function (u) { if (u.side === s) u.acted = false; if (u.side === prev) u.helped = false; });
    // elixir: a slow passive trickle at the start of every own turn, capped
    var E = X.ELIXIR, e0 = rs.elixir[s];
    rs.elixir[s] = Math.min(E.cap, e0 + E.per);
    ev(rs, out, { t: 'turnStart', side: s, round: rs.round, gold: rs.purse[s], elixir: rs.elixir[s] });
    if (rs.elixir[s] > e0) ev(rs, out, { t: 'elixir', side: s, gain: rs.elixir[s] - e0, elixir: rs.elixir[s] });
    if (s === 'p1' && rs.round === X.TURNS.sudden) ev(rs, out, { t: 'walls', round: rs.round });
    if (s === 'p1' && rs.round === X.TURNS.limit - 2) ev(rs, out, { t: 'drums', round: rs.round });
    // rout: no mobile unit and neither gold nor elixir for a footman
    if (!rs.units.some(function (u) { return u.side === s && mobile(u); }) && rs.purse[s] < X.PRICE.foot && rs.elixir[s] < X.PRICE_ELIXIR.foot) finish(rs, other(s), 'rout', out);
  }
  /** the round safety cap (TURNS.limit) is scored like a time-out, by points (ADDENDUM 19) */
  function decideLimit(rs, out) { decidePoints(rs, 'limit', out); }

  // ---------------------------------------------------------------- ADDENDUM 19: the General's fall, points, wipe-out, time-up
  /* The General's fall (Camp HP 0) is NOT defeat. generalFall(rs, side, killer, by):
   *   - the Camp is marked fallen (it can no longer be attacked or shot; its HP stays 0);
   *   - ceil(n / MORALE.rout) of the side's n remaining units are written off at once — the rearmost first (nearest the own
   *     Camp, ties lower uid); a cannon goes together with its gunner(s) (they count as units); never the whole army (a group
   *     that would take the last units is skipped). Carried gold drops as sacks. No bounty / kills for them (routed, not slain);
   *   - every survivor of that side fights on with broken morale: MORALE.fight on its d20 totals, MORALE.shot on its shots;
   *   - the killer scores SCORE.general (stats.general = 1).
   * Events: { t: 'generalFall', side, by: killerSide, from: unit id that struck, ids: [written off] } then { t: 'routed', side,
   * ids, cause: 'general' } (one summary event; no per-unit routed events for these). */
  function generalFall(rs, side, killer, by, out) {
    var cp = rs.camps[side];
    if (cp.fallen) return [];
    cp.fallen = true; cp.hp = 0;
    if (killer === 'p1' || killer === 'p2') rs.stats[killer].general = 1;
    var mine = rs.units.filter(function (u) { return u.side === side && onField(u); });
    var n = mine.length, want = Math.ceil(n / ((K().MORALE || {}).rout || 3)), gone = [];
    mine.sort(function (a, b) { return dist(a, cp) - dist(b, cp) || a.uid - b.uid; });
    for (var i = 0; i < mine.length && gone.length < want; i++) {
      var u = mine[i];
      if (gone.indexOf(u.id) >= 0) continue;
      var c = u.type === 'cannon' ? u : u.type === 'gunner' ? unit(rs, u.cannon) : null;
      var grp = c ? [c].concat(gunnersOf(rs, c)) : [u];
      if (gone.length + grp.length >= n) continue;              // never the whole army
      grp.forEach(function (g) { if (gone.indexOf(g.id) < 0) gone.push(g.id); });
    }
    gone.forEach(function (id) {
      var g = unit(rs, id); if (!g) return;
      if (g.gold > 0) dropSack(rs, g, g.gold, out);
      rs.units.splice(rs.units.indexOf(g), 1);
      hero(rs, side, g.slot).routed = true;
    });
    rs.stats[side].routedByFall += gone.length;
    ev(rs, out, { t: 'generalFall', side: side, by: killer || null, from: by || null, ids: gone.slice(),
      morale: { fight: moraleFight(rs, side), shot: moraleShot(rs, side) } });
    ev(rs, out, { t: 'routed', side: side, ids: gone.slice(), cause: 'general' });
    return gone;
  }
  /** score(rs, side) → { gold, kills, general, total, points: { gold, kills, general } }: banked gold, enemy figures this side
   *  killed (stats.kills), 1 if it felled the enemy General; total = the points of ADDENDUM 19 (SCORE weights) */
  function score(rs, side) {
    var S = K().SCORE || { gold: 1, kill: 2, general: 10 }, st = rs.stats[side];
    var pts = { gold: rs.banked[side] * S.gold, kills: st.kills * S.kill, general: st.general ? S.general : 0 };
    return { gold: rs.banked[side], kills: st.kills, general: st.general ? 1 : 0, total: pts.gold + pts.kills + pts.general, points: pts };
  }
  /** end by points: higher total wins; tie → more kills; then a draw (reason 'draw') */
  function decidePoints(rs, reason, out) {
    var a = score(rs, 'p1'), b = score(rs, 'p2'), w = null;
    if (a.total !== b.total) w = a.total > b.total ? 'p1' : 'p2';
    else if (a.kills !== b.kills) w = a.kills > b.kills ? 'p1' : 'p2';
    return finish(rs, w, w ? reason : 'draw', out);
  }
  /** all troops of a side destroyed (no unit of it left on the field) → the other side wins at once ('wipe') */
  function wipeCheck(rs, out) {
    if (rs.over || rs.phase === 'deploy') return;
    for (var i = 0; i < SIDES.length; i++) {
      var s = SIDES[i];
      if (!rs.units.some(function (u) { return u.side === s && onField(u); })) return finish(rs, other(s), 'wipe', out);
    }
  }
  function finish(rs, winner, reason, out) {
    if (rs.over) return;
    var big = island(rs, 'big');
    rs.over = { winner: winner, reason: reason, round: rs.round, campHp: { p1: rs.camps.p1.hp, p2: rs.camps.p2.hp },
      castle: big ? big.owner : 'npc', banked: { p1: rs.banked.p1, p2: rs.banked.p2 }, value: { p1: value(rs, 'p1'), p2: value(rs, 'p2') },
      score: { p1: score(rs, 'p1'), p2: score(rs, 'p2') }, fallen: { p1: !!rs.camps.p1.fallen, p2: !!rs.camps.p2.fallen } };
    rs.phase = 'over';
    ev(rs, out, Object.assign({ t: 'over' }, clone(rs.over)));
  }

  // ---------------------------------------------------------------- deployment (OWNER-FIX-2 ADDENDUM 18)
  /* DEPLOY API — the contract the UI builds on.
   * Knobs: TREASURE_V8.DEPLOY = { cell: 50, rows: 3, seconds: 30 }. The zone of a side = its own tile rows 1..rows
   *   (p1: y ≤ rows × cell = 150; p2: y ≥ 1000 − 150 = 850). Cell centres: x = 50k (k 1..11; the art's tile pattern is shifted so
   *   its tiles are centred there) × y = 25 / 75 / 125 (p1; p2 mirrored: 975 / 925 / 875). One unit per cell; the General's cell
   *   (the Camp, x 300 on row 1) is always taken (the General is fixed, never placed). 32 free cells for the 16 starting figures.
   * create({ …, deployPhase: true }) → rs.phase === 'deploy', round not started; every starting unit has placed === false and
   *   x = y = null (in the hand). Unplaced units are not on the field: no movement / combat / vision / AI / scoring. Every other
   *   input (order, fire, buy, endTurn, timeUp …) is refused with why 'phase'. Without deployPhase the game starts exactly as
   *   before: the default formation (LINEUP) placed, phase 'plan', no `placed` field on the units.
   * deployCells(rs, side) → [{ x, y, free }] every zone cell centre (rows from the own edge, x ascending), the General's excluded.
   * place(rs, side, key, x, y) → { ok, x, y, why, events }. key = 'H-L' (LINEUP key) or the full id 'p1:H-L'. (x, y) snaps to the
   *   nearest zone cell centre; why ∈ 'zone' (outside the own zone / the field) | 'taken' (another own unit or the General
   *   there) | 'phase' (not in deployment) | 'unknown' (no such unit of that side). Moving an already placed unit = the same
   *   call (its own cell counts as free). A cannon brings its gunner: one cell BEHIND it (toward the own edge) if free and in the
   *   zone, else the first free in-zone neighbour (left, right, behind-left, behind-right, front, front-left, front-right); if none
   *   is free the call still succeeds and the gunner stays in the hand (autoDeploy / beginBattle place it later). A cannon may
   *   take the cell of its own gunner (the gunner then moves behind / beside it). The gunner may also be placed on its own.
   *   events: [{ t: 'place', side, id, x, y }] for the unit (and its gunner; { t: 'unplace' } if the gunner had to go to the hand).
   * unplace(rs, side, key) → { ok, why, events }: back to the hand (a cannon takes its gunner along); events [{ t: 'unplace', side, id }].
   * autoDeploy(rs, side) → events: every still-unplaced unit of that side on its default formation cell (LINEUP; a gunner behind
   *   its placed cannon), or the nearest free zone cell to it (ties: the row nearer the own edge, then lower x).
   * beginBattle(rs) → events: autoDeploys both sides (p1 then p2), drops the `placed` flags, sets phase 'plan' / round 1 / p1 to
   *   move — exactly the state shape a non-deploy game starts with — and emits { t: 'deployed', units: { p1: [{ id, x, y }], p2 } }.
   *   Not in deployment → [{ t: 'reject', why: 'phase' }].
   * hand(rs, side) → { horse, archer, foot, grenadier, cannon }: unplaced starting units by type (a gunner is part of its cannon's card).
   * All of these are deterministic and logged in rs.log as inputs { kind: 'place' | 'unplace' | 'autoDeploy' | 'begin', side, … }
   * (apply() takes the same inputs), so replay(cfg, rs.log) reproduces a deployed match. */
  function DP() { return K().DEPLOY || { cell: 50, rows: 3, seconds: 30 }; }
  /** the zone cell centre nearest (x, y) for `side`, or null when outside the side's zone / the field */
  function snapCell(side, x, y) {
    var D = DP(), W = K().FIELD.w, H = K().FIELD.h;
    if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y) || x < 0 || x > W || y < 0 || y > H) return null;
    var oy = my(side, y);
    if (oy > D.rows * D.cell) return null;
    var cx = clamp(Math.round(x / D.cell) * D.cell, D.cell, W - D.cell);
    var r = clamp(Math.floor(oy / D.cell), 0, D.rows - 1);
    return pt(cx, my(side, r * D.cell + D.cell / 2));
  }
  function deployCellsRaw(side) {
    var D = DP(), W = K().FIELD.w, out = [];
    for (var r = 0; r < D.rows; r++) for (var x = D.cell; x <= W - D.cell; x += D.cell) out.push(pt(x, my(side, r * D.cell + D.cell / 2)));
    return out;
  }
  function campCell(rs, side) { var c = rs.camps[side]; return snapCell(side, c.x, c.y); }
  /** who stands on a cell of `side`'s zone: 'K' (the General), a unit, or null; `ignore` = ids treated as absent */
  function occupant(rs, side, c, ignore) {
    var k = campCell(rs, side);
    if (k && k.x === c.x && k.y === c.y) return 'K';
    for (var i = 0; i < rs.units.length; i++) {
      var u = rs.units[i];
      if (u.side !== side || !onField(u) || (ignore && ignore.indexOf(u.id) >= 0)) continue;
      var uc = snapCell(side, u.x, u.y);
      if (uc && uc.x === c.x && uc.y === c.y) return u;
    }
    return null;
  }
  function deployCells(rs, side) {
    var k = campCell(rs, side);
    return deployCellsRaw(side).filter(function (c) { return !(k && c.x === k.x && c.y === k.y); })
      .map(function (c) { return { x: c.x, y: c.y, free: !occupant(rs, side, c) }; });
  }
  function resolveId(side, key) { return typeof key !== 'string' ? null : key.indexOf(':') >= 0 ? key : side + ':' + key; }
  /** a unit of `side` the deployment may move (the General is not a unit: never placed) */
  function deployUnit(rs, side, key) {
    var u = unit(rs, resolveId(side, key));
    return u && u.side === side ? u : null;
  }
  function setAt(rs, u, c, out) {
    u.placed = true; u.x = c.x; u.y = c.y;
    ev(rs, out, { t: 'place', side: u.side, id: u.id, x: c.x, y: c.y });
  }
  function toHand(rs, u, out) {
    if (u.placed === false) return;
    u.placed = false; u.x = null; u.y = null;
    ev(rs, out, { t: 'unplace', side: u.side, id: u.id });
  }
  /** the cell for cannon c's gunner g: behind, else the first free in-zone neighbour (see the contract above); null = none */
  function gunnerCell(rs, side, c, g) {
    var D = DP(), b = side === 'p1' ? -D.cell : D.cell, s = D.cell;   // b = one row toward the own edge
    var order = [[0, b], [-s, 0], [s, 0], [-s, b], [s, b], [0, -b], [-s, -b], [s, -b]];
    for (var i = 0; i < order.length; i++) {
      var x = c.x + order[i][0], y = c.y + order[i][1], cc = snapCell(side, x, y);
      if (!cc || cc.x !== x || cc.y !== y) continue;              // off the zone / the field (no snapping for neighbours)
      if (!occupant(rs, side, cc, [g.id])) return cc;
    }
    return null;
  }
  function bringGunners(rs, c, out) {
    (c.gunners || []).forEach(function (gid) {
      var g = gid ? unit(rs, gid) : null; if (!g) return;
      var gc = gunnerCell(rs, c.side, c, g);
      if (gc) setAt(rs, g, gc, out); else toHand(rs, g, out);
    });
  }
  function placeWhy(rs, input) {
    var side = input.side, u = deployUnit(rs, side, input.id);
    if (!u) return 'unknown';
    var c = snapCell(side, input.x, input.y);
    if (!c) return 'zone';
    var ign = [u.id];
    if (u.type === 'cannon') (u.gunners || []).forEach(function (g) { if (g) ign.push(g); });
    if (occupant(rs, side, c, ign)) return 'taken';
    return null;
  }
  function deployWhy(rs, input) {
    if (rs.phase !== 'deploy') return 'phase';
    if (input.kind !== 'begin' && SIDES.indexOf(input.side) < 0) return 'unknown';
    if (input.kind === 'place') return placeWhy(rs, input);
    if (input.kind === 'unplace') return deployUnit(rs, input.side, input.id) ? null : 'unknown';
    return null;
  }
  function doPlace(rs, input, out) {
    var u = deployUnit(rs, input.side, input.id), c = snapCell(input.side, input.x, input.y);
    if (u.type === 'cannon') (u.gunners || []).forEach(function (gid) {
      // the cannon may take its own gunner's cell: lift the gunner first, it is re-placed behind / beside the gun below
      var g = gid ? unit(rs, gid) : null, gc = g && onField(g) ? snapCell(g.side, g.x, g.y) : null;
      if (gc && gc.x === c.x && gc.y === c.y) toHand(rs, g, out);
    });
    setAt(rs, u, c, out);
    if (u.type === 'cannon') bringGunners(rs, u, out);
    return c;
  }
  function nearestFree(rs, side, want) {
    var best = null, bd = Infinity;
    deployCellsRaw(side).forEach(function (c) {      // rows from the own edge, x ascending: ties keep the earlier cell
      if (occupant(rs, side, c)) return;
      var d = dist(c, want);
      if (d < bd - 1e-9) { bd = d; best = c; }
    });
    return best;
  }
  function doAutoDeploy(rs, side, out) {
    var rows = {};
    BC.data.treasureLineup('p1').forEach(function (r) { rows[side + ':' + r.key] = r; });   // p1 frame rows (grenadiers included)
    rs.units.forEach(function (u) {
      if (u.side !== side || u.placed !== false) return;
      var want = null;
      if (u.type === 'gunner') { var c = unit(rs, u.cannon); if (c && onField(c)) want = gunnerCell(rs, side, c, u); }
      if (!want) { var r = rows[u.id]; want = r ? snapCell(side, r.x, my(side, r.y)) : null; }
      if (!want) want = pt(K().CAMP.x, my(side, K().CAMP.y));
      var c2 = occupant(rs, side, want) ? nearestFree(rs, side, want) : want;
      if (c2) setAt(rs, u, c2, out);
    });
  }
  function doBegin(rs, out) {
    SIDES.forEach(function (s) { doAutoDeploy(rs, s, out); });
    var units = { p1: [], p2: [] };
    rs.units.forEach(function (u) { delete u.placed; units[u.side].push({ id: u.id, x: u.x, y: u.y }); });
    rs.phase = 'plan'; rs.round = 1; rs.side = 'p1'; rs.ply = 0;
    ev(rs, out, { t: 'deployed', units: units });
  }
  function deployApply(rs, input) {
    var out = [], res = { ok: true, why: null, events: out };
    rs.log.push(clone(input));
    if (input.kind === 'place') { var c = doPlace(rs, input, out); res.x = c.x; res.y = c.y; }
    else if (input.kind === 'unplace') {
      var u = deployUnit(rs, input.side, input.id);
      toHand(rs, u, out);
      if (u.type === 'cannon') (u.gunners || []).forEach(function (g) { var gu = g ? unit(rs, g) : null; if (gu) toHand(rs, gu, out); });
    } else if (input.kind === 'autoDeploy') doAutoDeploy(rs, input.side, out);
    else if (input.kind === 'begin') doBegin(rs, out);
    return res;
  }
  function place(rs, side, key, x, y) {
    var r = apply(rs, { kind: 'place', side: side, id: resolveId(side, key), x: x, y: y });
    return { ok: r.ok, x: r.ok ? r.x : null, y: r.ok ? r.y : null, why: r.why || null, events: r.events };
  }
  function unplace(rs, side, key) { var r = apply(rs, { kind: 'unplace', side: side, id: resolveId(side, key) }); return { ok: r.ok, why: r.why || null, events: r.events }; }
  function autoDeploy(rs, side) { return apply(rs, { kind: 'autoDeploy', side: side }).events; }
  function beginBattle(rs) { return apply(rs, { kind: 'begin', side: 'p1' }).events; }
  function hand(rs, side) {
    var h = { horse: 0, archer: 0, foot: 0, grenadier: 0, cannon: 0 };
    rs.units.forEach(function (u) { if (u.side === side && u.placed === false && h[u.type] != null) h[u.type]++; });
    return h;
  }
  /** ADDENDUM 19: the 5:00 match clock ran out (the UI's wall clock) → the match ends by points; returns the events */
  function timeUp(rs) { return apply(rs, { kind: 'timeUp', side: rs.side }).events; }
  /** ADDENDUM 19: the ~15 s turn timer ran out → the turn passes (the normal endTurn: standing orders still resolve) */
  function passTurn(rs) { return apply(rs, { kind: 'endTurn', side: rs.side }).events; }

  // ---------------------------------------------------------------- queries for the UI / AI
  function result(rs) { return rs.over ? clone(rs.over) : null; }
  function canOrder(rs, ids) { if (rs.over) return 'over'; if (rs.phase === 'deploy') return 'phase'; return orderWhy(rs, rs.side, ids, null); }
  function canBuy(rs, side, type, pay) { if (rs.over) return 'over'; if (rs.phase === 'deploy') return 'phase'; if (side !== rs.side) return 'turn'; return buyWhy(rs, side, type, pay || 'gold'); }
  /** shop rows: { unit, price (gold), priceElixir, why (gold buy), whyElixir } — why null = buyable now */
  function shop(rs, side) {
    return TYPES.map(function (t) {
      return { unit: t, price: K().PRICE[t], priceElixir: K().PRICE_ELIXIR[t], why: canBuy(rs, side, t, 'gold'), whyElixir: canBuy(rs, side, t, 'elixir') };
    });
  }
  function wingUnits(rs, side, wing, type) {
    return rs.units.filter(function (u) { return u.side === side && (!wing || u.wing === wing) && (!type || type === 'all' || u.type === type); }).map(function (u) { return u.id; });
  }
  /** legal attack targets of a mobile unit: enemy units, non-owned gates, the enemy camp (with reach) */
  function targetsFor(rs, id) {
    var u = unit(rs, id); if (!u || !mobile(u)) return [];
    var out = [], side = u.side;
    function add(t) {
      var T = parseTarget(rs, t); if (!attackTargetOk(rs, side, T)) return;
      var p = targetPoint(rs, side, T), w = simWalk(rs, u, p, { tp: p, targetId: t });
      out.push({ target: t, x: p.x, y: p.y, kind: T.kind, reachable: w.stop === 'arrive', turns: turnsFor(u, pathLen(pathFrom(rs, u, p)) - K().CONTACT) });
    }
    rs.units.forEach(function (e) { if (e.side !== side && onField(e)) add(e.id); });
    rs.islands.forEach(function (isl) { add('gate:' + isl.id); });
    add('camp:' + other(side));
    return out;
  }
  /** the UI pseudo-piece for the character card / bubbles: unit, gate guards ('gate:<isl>:<side>') or the General ('pX:K') */
  var NPC_SKIN = { big: 'npc-thug', w: 'npc-robber', e: 'npc-monk' };
  function pseudo(rs, id) {
    if (/^p[12]:K$/.test(id)) { var s = id.slice(0, 2); return { id: id, side: s, army: rs.cfg.armies[s], cls: 'K', rid: rs.cfg.armies[s] + '.K', slot: 'K', general: true, hp: rs.camps[s].hp, fallen: !!rs.camps[s].fallen }; }
    if (id.indexOf('gate:') === 0) {
      var parts = id.split(':'), isl = island(rs, parts[1]);
      return { id: id, side: 'npc', cls: 'P', skin: NPC_SKIN[parts[1]] || 'npc-thug', island: parts[1], guards: isl ? isl.guards[parts[2] || 'p1'] : 0 };
    }
    var u = unit(rs, id); if (!u) return null;
    return { id: u.id, side: u.side, army: u.army, cls: u.slot[0], rid: u.army + '.' + u.slot, slot: u.slot, type: u.type, wing: u.wing,
      men: men(u), hp: u.hp, maxHp: startHp(u.type), gold: u.gold, art: u.art || null, mount: u.mount || null, passengers: u.passengers ? u.passengers.slice() : null,
      gunners: u.gunners ? u.gunners.slice() : null, cannon: u.cannon || null, state: cannonState(rs, u),
      wins: u.wins || 0, rank: rankOf(u.wins), wounded: wounded(u), defending: onField(u) && defending(rs, u), placed: onField(u) };
  }
  function shim(rs) {
    var board = rs.units.map(function (u) { return pseudo(rs, u.id); });
    board.push(pseudo(rs, 'p1:K'), pseudo(rs, 'p2:K'));
    return { cfg: { armies: rs.cfg.armies, human: rs.cfg.human }, board: board };
  }
  function hash(rs) {
    var units = rs.units.slice().sort(function (a, b) { return a.uid - b.uid; }).map(function (u) {
      return [u.uid, u.id, u.side, u.type, u.wing, u.slot, u.x, u.y, u.hp, u.gold, u.order ? JSON.stringify(u.order) : '', u.firedRound, u.spawnRound,
        u.gunners ? u.gunners.join('|') : '', u.cannon || '', u.art || ''].join(',');
    });
    var str = JSON.stringify([rs.round, rs.side, rs.k, rs.purse, rs.banked, rs.elixir, [rs.camps.p1.hp, rs.camps.p2.hp],
      rs.islands.map(function (i) { return [i.id, i.gold, i.owner, i.guards.p1, i.guards.p2, i.hp, i.rubble ? 1 : 0]; }), rs.sacks, units, rs.over ? [rs.over.winner, rs.over.reason] : null]);
    var h = 0x811C9DC5 >>> 0;
    for (var i = 0; i < str.length; i++) h = RNG().hash32(h, str.charCodeAt(i), i & 0xFFFF);
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function replay(cfg, log) {
    var rs = create(cfg);
    (log || []).forEach(function (inp) { if (!rs.over) apply(rs, inp); });
    return rs;
  }

  var API = {
    create: create, apply: apply, check: check, preview: preview, shotOdds: shotOdds, pathOf: pathOf, walkPreview: walkPreview,
    engaged: engaged, targetsFor: targetsFor, fireTargets: fireTargets, canFire: canFire, canOrder: canOrder, canBuy: canBuy, shop: shop,
    wingUnits: wingUnits, formation: formation, unit: unit, unitsOf: unitsOf, island: island, men: men, capacity: capacity, power: power,
    crewed: function (rs, c) { return crewed(rs, typeof c === 'string' ? unit(rs, c) : c); },
    gunnersOf: function (rs, c) { return gunnersOf(rs, typeof c === 'string' ? unit(rs, c) : c); },
    gunnerSpot: gunnerSpot, crewable: crewable, cannonState: function (rs, c) { return cannonState(rs, typeof c === 'string' ? unit(rs, c) : c); },
    CANNON_STATES: CANNON_STATES, priceOf: priceOf, culture: culture, KINDS: KINDS, PAYS: PAYS,
    budget: budget, canAct: canAct, weapon: function (u) { return weapon(typeof u === 'string' ? null : u); },
    rankOf: rankOf, wounded: function (rs, u) { return wounded(typeof u === 'string' ? unit(rs, u) : u); },
    defending: function (rs, u) { return defending(rs, typeof u === 'string' ? unit(rs, u) : u); },
    value: value, unitValue: unitValue, threat: threat, targetPoint: targetPoint, pseudo: pseudo, shim: shim, result: result, hash: hash,
    replay: replay, bonus: bonus, odds: odds, clone: clone, dist: dist, inBand: inBand, islandAt: islandAt, mobile: mobile, carrying: carrying,
    fresh: function (rs, u) { return fresh(rs, typeof u === 'string' ? unit(rs, u) : u); }, turnsFor: turnsFor, pathLen: pathLen,
    SIDES: SIDES, WINGS: WINGS, TYPES: TYPES, WHYS: WHYS, REASONS: REASONS, EVENTS: EVENTS, other: other,
    // ADDENDUM 18 deployment + ADDENDUM 19 end of match
    deployCells: deployCells, place: place, unplace: unplace, autoDeploy: autoDeploy, beginBattle: beginBattle, hand: hand,
    score: score, timeUp: timeUp, passTurn: passTurn, onField: onField, broken: broken, snapCell: snapCell,
    // ADDENDUM 20: HP model, accuracy, forts
    hpMax: hpMax, dmgPts: dmgPts, hitsToKill: hitsToKill, accuracy: accuracy, curveAt: curveAt, blocker: blocker,
    shotBlocker: function (rs, cid, target) { var c = unit(rs, cid), T = typeof target === 'string' ? parseTarget(rs, target) : target; return c && T ? shotBlocker(rs, c, T, targetPoint(rs, c.side, T)) : null; },
    _: { resOf: resOf, loserHits: loserHits, simWalk: simWalk, settle: settle, participants: participants, forces: forces, parseTarget: parseTarget,
      holders: holders, musterPoints: musterPoints, leadOf: leadOf, pushOut: pushOut, homeOrder: homeOrder, greedyMarks: greedyMarks,
      orderUnits: orderUnits, wreck: wreck, wreckCannon: wreckCannon, kin: kin, generalFall: generalFall, wipeCheck: wipeCheck,
      decidePoints: decidePoints, moraleFight: moraleFight, moraleShot: moraleShot, occupant: occupant, gunnerCell: gunnerCell }
  };
  return { treasure: API };
});
