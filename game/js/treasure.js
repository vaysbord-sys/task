/* TIMURAJI · Battle Chess — treasure.js (BC.treasure): the V8 «Сокровища» / Treasure mode engine.
 * Pure: no DOM, no Math.random, no Date.now, no transcendental Math (only + − × ÷, sqrt, floor, round, min, max, abs), so every
 * replay and hash agrees across runs and machines. Knobs: BC.data.TREASURE_V8 (js/data.js). Contract: scratchpad v8/V8-contract.md.
 *
 * design21 PHASE 1 — the SHARED FLANK COMMAND LAYER (JUDGE §2.2, frozen contract) + the shared code (§3). Real time only.
 *   input  { kind: 'flank', side, lane: 'L'|'C'|'R'|'all', cmd: 'hold'|'attack'|'storm'|'bombard'|'retreat'|'capture'|'help', line? }
 *          (ADDENDUM 27: 'capture' = «Захватить форт / замок»: the lane fort as objective like 'attack', engaging only within
 *          FLANK.capture.aggro on the way, holding inside once taken; 'help' = «На помощь»: the free mobile figures join the lane
 *          TR.helpLane(rs, side, lane) picks (u.wing; event { t:'help', side, lane, to, ids }; state f.help = that lane), what
 *          stays behind holds; lane 'all' + help = attack. An order input may carry stay: true → its hold on arrival is HOLD.stayMs)
 *          (voice: { cmd: 'shift', lane: 'L'|'C'|'R', to: another lane } = 'help' to an explicit lane, not a lasting command — the
 *          flank keeps its cmd; event { t:'shift', side, lane, to, ids }; whys 'lane' (lane 'all'), 'to'; not in FLANK_CMDS)
 *          ('advance' = 'attack'; line only with hold, own y, clamped to [FLANK.lineMin, lineMax]; never 'turn', no cooldown)
 *          check whys: 'over' · 'phase' (deploy / no flank layer: turn mode or cfg.flank === false) · 'side' · 'lane' · 'cmd' ·
 *          (+ deviation) 'input' for a non-numeric line; side / lane / cmd are not listed in TR.WHYS (no player toast)
 *   state  rs.flank[side][lane] = { cmd, line, since, hornT, objective } (+ untilT: the retreat's end, idleT: bombard without a
 *          target since, arrived: the flankArrive flag); default cmd FLANK.default 'attack'; in create / beginBattle / clone /
 *          hash / replay. Per unit: u.ordered (the unit is on a personal order: when it ends, u.wing = laneOf(u.x)), u.clearT
 *          (a flank command waits for its running fight period).
 *   events { t:'flank', side, lane, cmd, line, by: 'input'|'auto', objective } · { t:'flankHorn', side, lane, ms } ·
 *          { t:'flankArrive', side, lane, cmd, objective? } · { t:'parting', id, by, side, hp, hpMax, dmg, faces, totals, killed }
 *          · { t:'stallBreak', side, lane } (tuning round 2 FLANK.stall: a lane stood still next to the enemy → that side charges;
 *          state f.actT / f.pushT; u.stuckP drops a personal attack order that made no progress) · FLANK.haul: one loader per held
 *          lane fort with gold · contact rule: a flank member in melee contact always fights (chargeOk only gates charges from range)
 *   helpers TR.FLANK_CMDS · TR.LANE_FORT · TR.flankOf(rs, side, lane) → { cmd, line, since, hornT, objective, untilT } ·
 *          TR.flankUnits(rs, side, lane|'all') → ids · TR.flankPower(rs, side, lane) → { own, foe, ratio, front } (+ front, the
 *          flank's most advanced own y) · TR.flankOn(rs) · TR.flankAction(rs, idOrUnit) · TR.captureOf(rs, islandId) ·
 *          TR.moraleOn(rs, side); internals TR._.flankPost / bombardTarget / setFlank / updateCaptures / laneFort / riderEdge
 *   shared code (names agreed with the UI agent; the judge left them open):
 *   - ELIXIR.late { ms 60000, mul 2 }: rs.elixirMul (1, then mul in the last ms of TIME.clockMs), event { t:'x2', ms, mul, endT }
 *   - MORALE.ms 30000: the General's fall breaks morale for ms (TR.moraleOn), then event { t:'moraleEnd', side } (camp.rallied)
 *   - TERRAIN.homeFallen 2: the home bonus a defender keeps near its fallen General (home 3 while he stands)
 *   - SPEAR.cancelsRiderEdge: a spear wall (≥ 2 foot) also cancels the rider's +edge
 *   - CAPS.type { foot 8, archer 5, horse 5, grenadier 3 }: own figures of a type on the field → buy why 'typeCap'
 *   - FORTS.captureMs 3000: an emptied fort is taken only after ms with one side inside and no living enemy: isl.capture =
 *     { side, since, p 0..1 } while it runs; events captureStart { island, side, ms } / capturing (every 500 ms) / captureStop,
 *     then capture; TR.captureOf → { side, ms, of, pct }
 *   - SCORE.fort { small 5, big 8 } (a number = every fort; 0 = off): points for standing forts held → score().points.fort and
 *     score().forts (count); real time only
 *   - cfg.assist { p1, p2 } («Помощник»): engine auto-retreat (FLANK.assist.autoRetreat); (+ deviation) the logged input
 *     { kind:'assist', side, on } toggles it mid-match (event assist) so a replay stays exact — do not mutate rs.cfg directly
 *
 * design21 PHASE 2 — V2 «Пика и картечь» (JUDGE §3 V2; knobs in TREASURE_V8, real time unless noted):
 *   - LINEUP 3 horses · 3 archers · 5 foot · START.grenadier 1 · 2 cannons with 1 gunner each; CAPS.units 15
 *   - SQUAD { foot: 2 } «Пехота ×2»: one buy for PRICE_ELIXIR.foot 2 lands n figures on the drop cell and the nearest free zone
 *     cells, same lane, cut by CAPS.type / CAPS.units (the first figure always comes); TR.shop rows carry n (TR.squadN(rs, type));
 *     the buy event adds n and ids [all figures]; a per-type limit refuses with why 'typeCap' (the unit limit stays 'cap')
 *   - CANNON.splash { r 40, pct 50 }: every other enemy within r of a unit hit takes pct % of that ball → one event { t:'splash',
 *     side, cannon, at, r, ids } then { t:'damage', splash: true } per figure; CANNON.dmgRt overrides DAMAGE.cannon % for units
 *   - RIDER_VS_SHOOTER 3: a rider leading a charge at a gun or a gunner adds this (riderEdge); SPEAR.holdBonus 2: a spear wall
 *     adds it to its total (preview / fight dB, spearHold); GRENADIER.ignoresFortTerrain: a grenadier attacking a fort (gate or
 *     a holder inside) ignores TERRAIN.big / small; JOIN_CAP 6
 *   - storm waves keep their id past the AUTO.wave span; a member past the banner charges instead of walking back; the horn's
 *     wave takes the figures within 2 × gatherR of the gathering (stragglers pair up later)
 */
/*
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
 *   GRENADIER — type 'grenadier': heavy infantry (MOVE / POWER / DAMAGE / PRICE rows), buyable, START.grenadier in the lineup.
 * OWNER-FIX-2 ADDENDUM 21 (knobs: TREASURE_V8.LANES / HOLD / AUTO / BUDGET.enabled; lineup wings F-CL F-CR GR-L GR-R = C):
 *   LANES — laneOf(x): x < 200 'L', x > 400 'R', else 'C'; LANE_FORT { L:'w', C:'big', R:'e' }. Every unit carries u.wing (its
 *   lane: from x at creation / place / buy, or its group's lane) and u.group (null | 'g<n>', unique per side).
 *   AUTO-MARCH (rs.auto, cfg.auto !== false) — an idle unit (no order) acts on its own every resolution: a weapon shoots the best
 *   target in range (autoShot: AUTO.shot values × hit chance × HP share), an idle melee unit fights the nearest foe within its
 *   charge reach, else it marches (marchTarget): its lane fort's gate until the side holds it / it is past it, then the enemy
 *   Camp; after the enemy General's fall the nearest enemy troop. autoPlan(rs, side) previews it; autoAction is in _.
 *   ORDERS — no action budget (BUDGET.enabled false; the old machinery still works when it is switched on). { order, ids, to }
 *   walks there, then HOLDS (order.hold = HOLD.turns own turns | order.holdMs = HOLD.ms in real time; event { t:'hold', id,
 *   left | leftMs, arrived? }), then the unit is idle (auto-march) again; a holding unit still fights what is in contact.
 *   { order, ids, target } / { attack, id, target } are PERSISTENT: melee chases and fights; archers / cannons close in to range
 *   and fire on reload; 'gate:X' = capture order (for a cannon 'gate:X' → 'fort:X'); the order clears when the target is gone.
 *   An order covers each listed unit's whole group unless input.one is true. stop clears orders.
 *   GROUPS — { group, ids } → event { t:'group', side, group, ids, lane } (lane of the centroid; all members take it);
 *   { ungroup, group } → { t:'ungroup', side, group, ids }. A group walks at its slowest member's pace (paceOf).
 *   reach(rs, id) → the tile-cell centres ({ x: 50k, y: 25 + 50j }) the unit can walk to now (real time: ~TIME.previewMs of
 *   travel); pathOf(rs, id, to) → the dotted path. holding(u), holdLeft(u | rs, id).
 *   beginBattle(rs, force) refuses with why 'hand' while p1 still has units in the hand, unless force (the rest auto-placed).
 * OWNER-FIX-2 ADDENDUM 22 — REAL TIME (knobs: TREASURE_V8.TIME / SPEED / FIGHT / ARCHER.reloadMs / CANNON.reloadMs / ELIXIR.perSec /
 *   TERRAIN.home / AI.think):
 *   CLOCK — rs.rt switches the engine to real time (cfg.rt, or beginBattle unless cfg.rt === false, or the first tick). apply(rs,
 *   { kind:'tick', ms }) (alias step(rs, ms)) runs whole TIME.stepMs (100 ms) steps and carries the remainder (rs.acc); rs.t =
 *   battle ms, rs.round = 1 + floor(t / TIME.roundMs) (display only). Each step: elixir += ELIXIR.perSec × step (both sides, to
 *   ELIXIR.cap); fight / help cooldowns that ran out are cleared; both sides resolve (which side first: a seeded coin per step; fire → moves →
 *   fights → hold countdown → loads / pickups / unloads) with a step's travel (SPEED[type] units per second); a wipe ends the
 *   match at once; t ≥ TIME.capMs ends it by points ('limit'). timeUp (the UI's 5:00 = TIME.clockMs) → points. endTurn /
 *   passTurn are harmless no-ops; the 'turn' why never applies (both sides input at any time); 'fresh' never applies.
 *   COMBAT — a melee engagement resolves at most every FIGHT.periodMs per unit (u.actT / u.helpT), at most FIGHT.hitsMax hits; a
 *   melee strike on a Camp takes FIGHT.general % of the General's HP. A defender within TERRAIN.homeR of its own standing
 *   General adds TERRAIN.home terrain. Archers fire every ARCHER.reloadMs, cannons every CANNON.reloadMs (u.firedT); automatic
 *   shots use q = AIM.q for a human side, the middle of AI.aim[level] for an AI side; { fire, cannon, target, q } is a manual
 *   shot. Accuracy, damage and forts are unchanged.
 *   BUY — { buy, unit, pay, x, y }: the unit appears at the snapped cell of the own deploy zone (rows 1–3; why 'zone' outside,
 *   a taken cell → the nearest free one, 'taken' when full), wing = laneOf(cell x); event buy gains x, y, lane. Without x / y
 *   the old buy cell is used. A bought unit acts at once.
 *   PREVIEWS — preview / targetsFor / walkPreview use ~TIME.previewMs of travel and add secs; secsFor(u, L) = seconds for L.
 *   hash() includes rs.t in real time. The turn mode stays intact for old saves and tests (cfg.rt false).
 * REAL-TIME TUNING PASS (+ the owner's ADDENDUM 23/23b/24 economy):
 *   WAVES (knob AUTO.wave { y, tol, frac, min, waitMs, span }; y 0 = off) — an idle melee unit (not an archer / cannon /
 *   carrier) behind its rally line (wave.y from the own edge, short of the fort line) walks straight up to it and waits; its
 *   lane is released as one wave (u.wave = 'w<n>'; event { t:'wave', side, lane, wave, ids }) once wave.frac of the lane's idle
 *   units stand on the line (≥ min(wave.min, all)) or wave.waitMs after the first one arrived; a wave walks at its slowest
 *   member's pace (paceOf) until wave.span past the line or an order. autoAction / autoPlan gain the kinds 'rally' (to = the
 *   rally point) and 'wait' (on the line). rs.wave = { p1: { L|C|R: { since } }, p2 } and rs.waveN are per-match state.
 *   ELIXIR ONLY (BUY.gold false, real time only) — buy { pay: 'gold' } is refused with why 'pay'; a buy without pay is an
 *   elixir buy; canBuy(rs, side, t, 'gold') → 'pay'. Gold is only scored (and taken home after the match). canBuy no longer
 *   answers 'turn' in real time (both sides buy at any moment; the p2 rookie could never buy before). */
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
  var TYPES = ['horse', 'foot', 'archer', 'grenadier', 'shield', 'skirmisher', 'cannon', 'mortar'];   // ADDENDUM 30: + shield / skirmisher / mortar
  // ADDENDUM 30: the three new troops are real-time units — they join the shop / the auto-reinforcement rotation only in a real-time
  // battle, and never auto-spawn by default (a tactical choice the player or the AI turns on), so the classic turn game is untouched.
  var RT_TYPES = ['shield', 'skirmisher', 'mortar'];
  function classicType(t) { return RT_TYPES.indexOf(t) < 0; }
  var KINDS = ['horse', 'foot', 'archer', 'grenadier', 'shield', 'skirmisher', 'cannon', 'mortar', 'gunner'];  // every unit type on the field
  var PAYS = ['gold', 'elixir'];
  var WHYS = ['turn', 'over', 'unit', 'fresh', 'fired', 'carrying', 'acted', 'target', 'reload', 'moved', 'range', 'gold', 'elixir',
    'cap', 'cannonCap', 'crew', 'anchored', 'budget', 'input', 'phase', 'zone', 'taken', 'unknown', 'hand', 'pay', 'typeCap',
    'auto'];   // V9: a manual buy is refused ('auto': reinforcements deploy themselves)   // (the flank whys side / lane / cmd stay out: a malformed program input, no player toast)
  // ADDENDUM 19: wipe (all enemy troops destroyed), time (the 5:00 clock ran out: points), limit (the round safety cap: points),
  // draw (equal points and kills), rout (no mobile troop and no money for one), surrender. The older reasons ('camp' and the
  // 'limit*' tie-break chain) no longer occur; they stay listed for old saves / texts.
  // ADDENDUM 27 STAGE B (real time with the Ставка and towers): hq (the enemy Ставка destroyed — at once), towers (more enemy
  // towers destroyed at 5:00), otTower (the first tower / Ставка destroyed in an overtime), points (both overtimes ended with
  // nothing destroyed: the points decide)
  var REASONS = ['wipe', 'time', 'limit', 'rout', 'draw', 'surrender', 'camp', 'limitCamp', 'limitCastle', 'limitGold', 'limitValue',
    'hq', 'towers', 'otTower', 'points'];
  var EVENTS = ['turnStart', 'turnEnd', 'order', 'move', 'zoc', 'buy', 'fire', 'damage', 'fight', 'casualty', 'retreat', 'enter',
    'capture', 'surrender', 'wreck', 'load', 'unload', 'drop', 'pickup', 'campHit', 'walls', 'drums', 'overtime',
    'routed', 'over', 'reject', 'bounty', 'elixir', 'crew', 'anchored', 'silenced', 'cannonWreck', 'generalFall', 'place', 'unplace',
    'deployed', 'timeUp', 'fortHit', 'splash', 'fortDestroyed', 'fortWear', 'hold', 'group', 'ungroup', 'wave', 'aim',
    // design21 flank layer + shared code
    'flank', 'flankHorn', 'flankArrive', 'parting', 'captureStart', 'capturing', 'captureStop', 'x2', 'moraleEnd', 'assist', 'stallBreak',
    // ADDENDUM 27 STAGE B: the Ставка and the cannon towers
    'towerHit', 'towerDown', 'hqDown', 'towerFire', 'overtimeEnd',
    // ADDENDUM 29 V9: resources, auto-reinforcements, deployment groups, merged groups and their General, village / rice field
    'income', 'spawn', 'dropGroup', 'auto', 'merge', 'general', 'release', 'areaStart', 'areaCapturing', 'areaStop', 'areaCapture',
    // owner COMMANDER: commander spells / special forces (cfg.spells) — an AoE / strike / reveal cast at a field point
    'spell', 'spy', 'knock'];
  var DEPLOY_KINDS = { place: 1, unplace: 1, autoDeploy: 1, begin: 1 };
  var CANNON_STATES = ['ready', 'silenced'];                    // one gunner per cannon: ready (gunner alive) or silenced
  var LETTER = { foot: 'F', horse: 'H', archer: 'A', grenadier: 'GR', cannon: 'CN', gunner: 'G', shield: 'SH', skirmisher: 'SK', mortar: 'MO' };

  function other(s) { return s === 'p1' ? 'p2' : 'p1'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function pt(x, y) { return { x: x, y: y }; }
  /** round half to even (mirror-symmetric about any even coordinate); the 1e-9 guard absorbs float noise around .5 */
  function roundEven(v) { var f = Math.floor(v), r = v - f; return r > 0.5 + 1e-9 ? f + 1 : r < 0.5 - 1e-9 ? f : (f % 2 === 0 ? f : f + 1); }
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
    if (u.type === 'cannon' || u.type === 'mortar') return 0;
    return u.hp > 0 ? 1 : 0;
  }
  /** mobile = can take move / attack orders, carry gold, join attacks (not cannons, not gunners) */
  function mobile(u) { return u.type !== 'cannon' && u.type !== 'gunner' && u.type !== 'mortar'; }
  function capacity(u) {
    var C = K().CARRY;
    if (!alive(u)) return 0;
    if (u.type === 'horse') return C.rider;
    if (u.type === 'foot' || u.type === 'archer' || u.type === 'grenadier' || u.type === 'cart') return C[u.type] || 0;
    return 0;
  }
  /** infantry figures (the spear wall counts them): foot, archer, gunner, grenadier — 1 each while alive */
  function footMen(u) { return (u.type === 'foot' || u.type === 'archer' || u.type === 'cart' || u.type === 'gunner' || u.type === 'grenadier' || u.type === 'shield') && u.hp > 0 ? 1 : 0; }
  /** fight power of a unit (not scaled by its HP): rider 2 in the open (open = true), else 1; grenadier POWER.grenadier
   *  everywhere; foot / archer / gunner 1; cannons 0 */
  function power(u, open) {
    var P = K().POWER;
    if (!alive(u)) return 0;
    if (u.type === 'foot') return P.foot;
    if (u.type === 'archer') return P.archer != null ? P.archer : 1;
    if (u.type === 'gunner') return P.gunner;
    if (u.type === 'grenadier') return P.grenadier != null ? P.grenadier : 2;
    if (u.type === 'shield') return P.shield != null ? P.shield : 1;          // ADDENDUM 30: a soft front-wall melee (foot-tier)
    if (u.type === 'skirmisher') return P.skirmisher != null ? P.skirmisher : 1.5;   // ADDENDUM 30: a rider-tier glass flanker
    if (u.type === 'cart') return P.cart != null ? P.cart : P.crew;
    if (u.type === 'horse') return open ? P.rider : P.riderBlocked;
    return 0;
  }
  /** is this a ranged weapon unit (cannon or archer)? */
  function weapon(u) { return u && (u.type === 'cannon' || u.type === 'archer' || u.type === 'mortar' || u.type === 'grenadier'); }
  function weaponKnob(u, rs) {
    var X = u.type === 'archer' ? K().ARCHER : u.type === 'mortar' ? K().MORTAR : u.type === 'grenadier' ? K().GRENADIER : K().CANNON;
    // owner COMMANDER «пушки стреляют чуть короче»: rs.cfg.bal.rangeMul shortens a weapon's reach (COMMANDER-only; plain V9 / sims
    // pass no bal, so the golden fixture is unchanged). A derived knob is cached per (type, mul) — no state on rs.
    var rm = rs && rs.cfg && rs.cfg.bal && rs.cfg.bal.rangeMul, m = rm && rm[u.type];
    if (!m || m === 1) return X;
    var key = u.type + ':' + m, c = WK_CUT[key];
    if (!c || c._base !== X) { c = {}; for (var k in X) c[k] = X[k]; c.range = Math.round(X.range * m); c._base = X; WK_CUT[key] = c; }
    return c;
  }
  var WK_CUT = {};
  /** owner COMMANDER «генерала можно бросать в бой»: the sortie-General knobs (rs.cfg.bal.general) — null for plain V9 / sims */
  function genCfg(rs) { return (rs && rs.cfg && rs.cfg.bal && rs.cfg.bal.general) || null; }
  /** owner COMMANDER «рядом с войском — подъём морали»: the d20 lift of a figure (or point p) of `side` near its own standing
   *  General: +aura within auraR (attack only), +denseBonus more when ≥ dense own figures crowd around him (attack and defence) */
  function genAura(rs, side, p, def) {
    var G = genCfg(rs), cp = rs.camps && rs.camps[side];
    if (!G || !cp || cp.fallen || !p) return 0;
    var R = G.auraR || 240;
    if (dist(p, cp) > R) return 0;
    var n = 0;
    rs.units.forEach(function (u) { if (u.side === side && onField(u) && mobile(u) && alive(u) && dist(u, cp) <= R) n++; });
    return (def ? 0 : (G.aura || 0)) + (n >= (G.dense || 5) ? (G.denseBonus || 0) : 0);
  }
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
  /** a cannon fires while at least one of its gunners lives; the mortar is self-crewed (always ready) */
  function crewed(rs, c) { return (c && c.type === 'mortar') || gunnersOf(rs, c).length > 0; }
  /** crew state (addendum B): 'ready' = full crew (moves + fires), 'anchored' = some crew lost (fires, cannot move),
   *  'silenced' = no crew (neither); null for a non-cannon */
  function cannonState(rs, c) {
    if (!c || c.type !== 'cannon') return null;
    var n = gunnersOf(rs, c).length;
    return n >= K().GUNNER.per ? 'ready' : n > 0 ? 'anchored' : 'silenced';
  }
  /** where gunner i of cannon c stands: GUNNER.dx across (i 0 left, 1 right; 0 = in line) and GUNNER.dy toward the own edge
   *  (ADDENDUM 17: dx 0, dy −50 — one tile row straight behind the gun) */
  function gunnerSpot(c, i, rs) {
    var G = K().GUNNER, H = K().FIELD.h, GB = rs && rs.cfg && rs.cfg.bal && rs.cfg.bal.gunner;
    if (GB) G = { dx: GB.dx != null ? GB.dx : G.dx, dy: GB.dy != null ? GB.dy : G.dy };   // V92 COMMANDER IV: the crewman hugs his gun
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
  function fresh(rs, u) { return !rs.rt && u.spawnRound === rs.round; }   // ADDENDUM 22: nothing is fresh in real time
  function carrying(u) { return u.gold > 0; }
  /** on the field = not waiting in the deployment hand (ADDENDUM 18: u.placed === false until placed) */
  function onField(u) { return !!u && u.placed !== false; }
  /** ADDENDUM 19: a side whose General has fallen fights on with broken morale */
  function broken(rs, side) { return !!(rs.camps[side] && rs.camps[side].fallen); }
  /** design21 §3 MORALE.ms: the broken morale lasts ms of battle time after the fall (real time), then the banner is raised */
  function moraleOn(rs, side) { var cp = rs.camps[side]; return broken(rs, side) && !cp.rallied; }
  function moraleFight(rs, side) { if (!moraleOn(rs, side)) return 0; var G = genCfg(rs); return G && G.fallFight != null ? G.fallFight : ((K().MORALE || {}).fight || 0); }
  function moraleShot(rs, side) { if (!moraleOn(rs, side)) return 0; var G = genCfg(rs); return G && G.fallShot != null ? G.fallShot : ((K().MORALE || {}).shot || 0); }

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
  /** FORTS.wear (real time): the wear a fort takes before it falls (small / big; 0 = no wear) */
  function wearK() { var W = (K().FORTS || {}).wear; return W && W.on !== false ? W : null; }
  function wearOf(big) { var W = wearK(); return W ? (big ? W.big : W.small) || 0 : 0; }
  /** GOLD.on false (owner, after Stage B): gold-taking is paused in the real-time battle — the forts hold no gold */
  function goldOn() { return (K().GOLD || {}).on !== false; }
  function pauseGold(rs) { if (!goldOn()) rs.islands.forEach(function (isl) { isl.gold = 0; }); }
  function mkIsland(row, side) {
    var X = K(), H = X.FIELD.h;
    var big = row.size === 'big';
    var FH = (X.FORTS && X.FORTS.hp) || { big: 15, small: 10 }, fhp = big ? FH.big : FH.small;
    return {
      id: row.id, x: row.x, y: row.y, r: row.r, gold: big ? X.GOLD.big : X.GOLD.small, owner: 'npc',
      // ADDENDUM 15/20: structural HP (cannon hits); at 0 the fort is rubble (passable, no shelter / cover / terrain)
      hp: fhp, hpMax: fhp, rubble: false,
      // owner, after Stage B (FORTS.wear, real time): the battles fought at the fort wear it down — at wearMax it is rubble
      wear: 0, wearMax: wearOf(big),
      guards: { p1: row.guards, p2: row.guards }, bonus: big ? X.TERRAIN.big : X.TERRAIN.small,
      gates: { p1: pt(row.gate[0], row.gate[1]), p2: pt(row.gate[0], H - row.gate[1]) },
      yards: { p1: pt(row.yard[0], row.yard[1]), p2: pt(row.yard[0], H - row.yard[1]) },
      flank: row.flank.map(function (f) { return pt(f[0], f[1]); })
    };
  }
  function blankStats() {
    return { fights: 0, won: 0, lost: 0, clashes: 0, kills: 0, losses: 0, shots: 0, hits: 0, cannonKills: 0, guardsKilled: 0,
      guardsByCannon: 0, goldBanked: 0, firstGoldRound: null, buys: { foot: 0, horse: 0, archer: 0, grenadier: 0, cannon: 0, shield: 0, skirmisher: 0, mortar: 0 }, firstBuyRound: null,
      captures: { island: 0 }, cannonsWrecked: 0, campHits: 0, heroes: {},
      // extras for the sim / results: damage dealt by cannon vs by melee (hp, guards, camp), gold spent, first loot-funded buy,
      // kill bounty earned, elixir buys, re-crews
      dmgCannon: 0, dmgArcher: 0, dmgFight: 0, spent: 0, firstLootBuyRound: null, bounty: 0, elixirSpent: 0, elixirBuys: 0, crews: 0,
      // ADDENDUM 19: felled the enemy General (0 / 1), own figures written off when the own General fell
      general: 0, routedByFall: 0,
      // ADDENDUM 20: HP points dealt by cannon / arrows / melee (all on the HP scale), fort hits / forts destroyed by this side,
      // shots that a fort blocked
      hpCannon: 0, hpArcher: 0, hpFight: 0, fortHits: 0, fortsDestroyed: 0, razePts: 0, blocked: 0,
      // ADDENDUM 29 V9: resources earned (by resource / by source) and spent, auto-spawns, merges, forest ambush kills, areas taken
      earn: { elixir: 0, gold: 0 }, earnBy: { base: 0, area: 0, fort: 0, kill: 0, capture: 0 }, resSpent: { elixir: 0, gold: 0 },
      spawns: 0, goldSpawns: 0, extraSpawns: 0, merges: 0, ambush: 0, areaCaptures: 0 };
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
    else if (u.type === 'shield') u.art = artPick(rs, u.side, A.shield ? 'shield' : 'foot');          // ADDENDUM 30
    else if (u.type === 'skirmisher' && rs.cfg.bal && rs.cfg.bal.lightMounted) { u.light = true; u.mount = A.mount; }   // COMMANDER IV: light riders
    else if (u.type === 'skirmisher') u.art = artPick(rs, u.side, A.skirmisher ? 'skirmisher' : 'foot'); // ADDENDUM 30
    else if (u.type === 'mortar') u.art = A.mortar || A.cannon;                                        // ADDENDUM 30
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
    // COMMANDER IV: the horses of an army listed in bal.elephant.armies are war elephants (HP × elephant.hpMul, slower, trample)
    // COMMANDER IV: the Rook tank. bal.rook.rowsOnly (judge V89): only the starting R1/R2 rows are Rooks — a reinforcement shield
    // wave is a plain heavy (6 spawned tanks a side took 28 % of all kills)
    var RK = rs.cfg.bal && rs.cfg.bal.rook;
    if (row.type === 'shield' && RK && !(RK.rowsOnly && row.spawned)) { u.rook = true; u.hp = hpMaxU(rs, u); }
    var EL = rs.cfg.bal && rs.cfg.bal.elephant;
    if (EL && row.type === 'horse' && (EL.armies || []).indexOf(u.army) >= 0) { u.eleph = true; u.hp = hpMaxU(rs, u); }
    return u;
  }
  function create(cfg) {
    var X = K();
    cfg = cfg || {};
    var seed = (cfg.seed == null ? 1 : cfg.seed) >>> 0;
    var c = { seed: seed, armies: { p1: (cfg.armies && cfg.armies.p1) || 'tokugawa', p2: (cfg.armies && cfg.armies.p2) || 'maurya' },
      ai: { p1: (cfg.ai && cfg.ai.p1) || null, p2: cfg.ai && cfg.ai.p2 !== undefined ? cfg.ai.p2 : 'veteran' },
      human: cfg.human ? cfg.human.slice() : ['p1'], deployPhase: !!cfg.deployPhase, rt: cfg.rt === undefined ? null : !!cfg.rt,
      // design21 §2.7: the «Помощник» newbie assist per side (engine: auto-retreat; js/ai-treasure.js assist(): auto-deploy)
      assist: { p1: !!(cfg.assist && cfg.assist.p1), p2: !!(cfg.assist && cfg.assist.p2) },
      // owner V10 (set 5) «ручная армия»: sides that never auto-advance (the UI passes ['p1']; sims / rule tests omit it so reach is unchanged)
      hold: cfg.hold ? cfg.hold.slice() : null,
      // owner V10 (set 5) «ручной деплой»: when true, the human sides (cfg.human) never auto-reinforce — elixir piles up and the
      // player taps a ready tray card to deploy a wave ({ kind: 'reinforce' }); the AI keeps auto-spawn. sims / tests omit it.
      handDeploy: !!cfg.handDeploy,
      // AI BATTLE «динамичнее»: a multiplier on the passive elixir trickle (both sides) so reinforcement cards come ready several
      // times faster and there are more clashes. Default 1 — sims / BASH BATTLE / the golden fixture omit it and are unchanged.
      elixMul: cfg.elixMul > 0 ? +cfg.elixMul : 1,
      // owner: the CENTRAL castle (island 'big') is a permanent landmark — it can be captured but never razed to rubble
      keepCentre: !!cfg.keepCentre,
      enRoute: !!cfg.enRoute,
      spells: !!cfg.spells,
      // owner COMMANDER: no forest patch (plain ground, no hiding); and the manual-command model — a deliberate move walks
      // straight to the point (no en-route freeze/peel) and a lane-rail command leaves individually-tasked fighters on their task.
      noForest: !!cfg.noForest, noAreas: !!cfg.noAreas,
      cmdOrders: !!cfg.cmdOrders,
      // owner COMMANDER tactics: a COMMANDER-only combat-tuning block (spear-vs-cavalry, cavalry edge, heavy guard, bullet armor).
      // Null for plain V9 / sims / the golden fixture — every read below is guarded, so veteran-vs-veteran stays byte-identical.
      bal: cfg.bal || null };
    var H = X.FIELD.h, campHp = hpMax('general');
    var rs = {
      v: 8, cfg: c, diceSeed: RNG().hash32(seed, 1, 0), aiSeed: RNG().hash32(seed, 2, 0), k: 0, round: 1, side: 'p1', ply: 0,
      // BASH BATTLE manual action budget: manual = true enforces TURNS move caps (BUDGET.move). acts/actIds track this turn's
      // distinct moved units by type (reset each startTurn). Set manual = false to bypass (isolated rule tests).
      manual: cfg.manual !== false, acts: blankActs(), actIds: {},
      // ADDENDUM 21: auto = idle units march / fight / shoot by themselves at endTurn (false: only orders act — isolated rule
      // tests); groupN = the per-side group counters (group ids 'g1', 'g2' … unique per side)
      auto: cfg.auto !== false, groupN: { p1: 0, p2: 0 },
      // ADDENDUM 22: real time — rt (on with cfg.rt, at beginBattle unless cfg.rt === false, or at the first tick), t = battle
      // time (ms), acc = the tick remainder (< TIME.stepMs), stepN = fixed steps run
      rt: !!cfg.rt, t: 0, acc: 0, stepN: 0,
      phase: 'plan', purse: { p1: X.GOLD.start, p2: X.GOLD.start + (X.GOLD.P2_BONUS || 0) }, banked: { p1: 0, p2: 0 },
      elixir: { p1: X.ELIXIR.start, p2: X.ELIXIR.start + (X.ELIXIR.P2_BONUS || 0) }, artN: { p1: {}, p2: {} },
      camps: { p1: { x: X.CAMP.x, y: X.CAMP.y, hp: campHp, general: 'p1:K', fallen: false }, p2: { x: X.CAMP.x, y: H - X.CAMP.y, hp: campHp, general: 'p2:K', fallen: false } },
      units: [], islands: X.ISLANDS.map(function (r) { return mkIsland(r); }), sacks: [], cmd: [], nextUid: 1, sackN: 0, fightN: 0,
      castleChangedAt: null, overtime: false, stats: { p1: blankStats(), p2: blankStats() }, over: null, log: [],
      // design21 §2.2: the flank commands (cfg.flank === false: none — the old idle auto-march, for isolated rule tests);
      // fullT = battle ms each side's elixir reached the cap (null below it; the assist auto-deploy reads it); elixirMul = the
      // double-elixir minute has started
      flank: cfg.flank === false ? null : blankFlank(), fullT: { p1: null, p2: null }, elixirMul: 1,
      // ADDENDUM 27 STAGE B: the Ставка + two cannon towers per side (real time only; see the structures section) and the
      // overtime state (null, then { n: 1 | 2, mul, startT, endT })
      structs: mkStructs(), ot: null,
      // ADDENDUM 30 anti-blob: a per-side warn flag the engine sets each tick when ≥6 own mobile figures bunch within CLUMP.r of
      // each other AND inside an enemy cannon / mortar's range (the UI shows a «свалка» bubble; the engine only sets it)
      clump: { p1: false, p2: false },
      // owner COMMANDER (cfg.spells): per-side spell cooldown stamps (rs.t a spell id is next castable) + the spy-reveal timer
      spellCd: { p1: {}, p2: {} }, spy: { p1: 0, p2: 0 }
    };
    // owner COMMANDER «форты на 20 % меньше»: bal.fortScale shrinks each fort's mound, pulling its gate / yard toward the centre
    var FSC = cfg.bal && cfg.bal.fortScale;
    if (FSC && FSC !== 1) rs.islands.forEach(function (isl) {
      isl.r = Math.round(isl.r * FSC); isl.sc = FSC;
      ['gates', 'yards'].forEach(function (k) { ['p1', 'p2'].forEach(function (sd) { var p = isl[k][sd]; p.y = Math.round(isl.y + (p.y - isl.y) * FSC); }); });
    });
    // ADDENDUM 29 V9 (cfg.v9, default TREASURE_V8.V9.on; the rules run in real time only — v9on(rs))
    rs.v9 = cfg.v9 !== undefined ? !!cfg.v9 : !!(X.V9 && X.V9.on);
    if (rs.v9 && X.V9) v9Init(rs, cfg);
    SIDES.forEach(function (s) {
      // V91 owner «фигур слишком много»: bal.cut lists lineup keys left out of the starting army (COMMANDER IV only)
      var CUT = (cfg.bal && cfg.bal.cut) || [];
      BC.data.treasureLineup(s).forEach(function (row) { if (CUT.indexOf(row.key) < 0) rs.units.push(dressUnit(rs, mkUnit(rs, row, s, rs.nextUid++))); });
      // COMMANDER II «фигур в 1,5 раза больше»: cfg.bal.extra adds this many figures per type to the starting army, each a copy of
      // that type's lineup row shifted half a cell (the deployment phase puts them in the hand anyway)
      var EX = cfg.bal && cfg.bal.extra;
      if (EX) Object.keys(EX).forEach(function (t) {
        var src = BC.data.treasureLineup(s).filter(function (r) { return r.type === t; });
        for (var i = 0; i < (EX[t] | 0) && src.length; i++) {
          var r0 = src[i % src.length], uid = rs.nextUid++;
          var row = { id: s + ':' + LETTER[t] + 'X' + uid, key: LETTER[t] + 'X' + uid, type: t, wing: r0.wing, slot: r0.slot + 'x' + i,
            x: Math.max(25, Math.min(X.FIELD.w - 25, r0.x + (i % 2 ? -25 : 25))), y: r0.y };
          rs.units.push(dressUnit(rs, mkUnit(rs, row, s, uid)));
        }
      });
      // COMMANDER IV «вся шахматная армия»: bal.rows adds whole lineup rows (the light riders); bal.heroes makes the centre horse
      // of each side its named hero (u.hero = the army id; HP × heroes.hpMul, never routs, a battle skill — heroCast)
      var RW = cfg.bal && cfg.bal.rows;
      if (RW) RW.forEach(function (r) {
        var uid = rs.nextUid++, row = { id: s + ':' + r.key, key: r.key, type: r.type, wing: laneOf(r.x), slot: r.key, x: r.x, y: s === 'p2' ? X.FIELD.h - r.y : r.y };
        rs.units.push(dressUnit(rs, mkUnit(rs, row, s, uid)));
      });
      if (cfg.bal && cfg.bal.heroes && cfg.bal.heroes.multi) nameArmy(rs, s);
      else if (cfg.bal && cfg.bal.heroes) {
        var hz = rs.units.filter(function (u) { return u.side === s && u.type === 'horse'; });
        var hh = hz.filter(function (u) { return /CL$/.test(u.id); })[0] || hz[0];
        if (hh) { hh.hero = rs.cfg.armies[s]; hh.hp = hpMaxU(rs, hh); }
      }
    });
    if (cfg.bal && cfg.bal.heroes) rs.heroes = { p1: { cdT: 0, deadT: null, casts: 0, auto: true }, p2: { cdT: 0, deadT: null, casts: 0, auto: true } };
    if (cfg.bal && cfg.bal.heroes && cfg.bal.heroes.multi) SIDES.forEach(function (s) { rs.units.forEach(function (u) { if (u.side === s) heroNote(rs, u); }); });
    // GOLD.on false: a real-time match (cfg.rt, or a deployment that begins one) starts with empty forts; doBegin / the first tick
    // empty them too (a match created without either turns real time there)
    if (rs.rt || (c.deployPhase && cfg.rt !== false)) pauseGold(rs);
    SIDES.forEach(function (s) { rs.units.forEach(function (u) { if (u.side === s) hero(rs, s, u.slot); }); });
    rs.units.forEach(function (u) { u.wing = laneOf(u.x); });          // ADDENDUM 21: the lane comes from the x
    rs.units.forEach(function (u) { u.group = null; });
    // ADDENDUM 18: the deployment phase — every starting unit is in the hand (placed false, no position) until placed
    if (c.deployPhase) {
      rs.phase = 'deploy';
      rs.units.forEach(function (u) { u.placed = false; u.x = null; u.y = null; });
    }
    // owner COMMANDER: the General stands among his guard (bal.general.guard men) and may ride out (out / to / home)
    var GC0 = genCfg(rs);
    // V14: the guard are REAL figures (bal.general.guard heavies) that ride out with him on his first sortie (escortSpawn) — the
    // old virtual guard count stays 0 so no blow is soaked by an invisible guardsman
    if (GC0) SIDES.forEach(function (s) { var cp = rs.camps[s]; cp.guard = 0; cp.guardMax = 0; cp.escortN = GC0.guard || 0; cp.escorted = false; cp.out = false; cp.to = null; cp.home = false; });
    // V92 owner «ставка убирается, там только командир со своей свитой»: with bal.hqBare the General's guard stands round him
    // from the start (real figures, already on the field during the deployment) instead of appearing on his first sortie
    if (GC0 && cfg.bal && cfg.bal.hqBare) SIDES.forEach(function (s) { if (rs.camps[s].escortN) escortSpawn(rs, s, []); });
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
    if (t.indexOf('camp:') === 0) {
      var s = t.slice(5);
      // ADDENDUM 27 STAGE B: in real time the General stands in his Ставка — 'camp:<side>' (old saves, voice) means the Ставка
      if (structOn(rs) && rs.structs[s] && !(rs.camps[s] && rs.camps[s].out && !rs.camps[s].fallen)) return { kind: 'struct', s: rs.structs[s].hq, id: rs.structs[s].hq.id };
      return rs.camps[s] ? { kind: 'camp', side: s, id: t } : null;
    }
    if (t.indexOf('hq:') === 0 || t.indexOf('tower:') === 0) { var so = structOf(rs, t); return so ? { kind: 'struct', s: so, id: so.id } : null; }
    if (t.indexOf('fort:') === 0) { var fi = island(rs, t.slice(5)); return fi ? { kind: 'fort', island: fi, id: t } : null; }
    var u = unit(rs, t); return u ? { kind: 'unit', unit: u, id: t } : null;
  }
  function targetPoint(rs, side, target) {
    var T = typeof target === 'string' ? parseTarget(rs, target) : target;
    if (!T) return null;
    if (T.kind === 'gate') return pt(T.island.gates[side].x, T.island.gates[side].y);
    if (T.kind === 'camp') return pt(rs.camps[T.side].x, rs.camps[T.side].y);
    if (T.kind === 'fort') return pt(T.island.x, T.island.y);
    if (T.kind === 'struct') return structFace(T.s);
    return pt(T.unit.x, T.unit.y);
  }
  /** is `target` a legal attack target for `side`? (own unit, a sack, an island the side owns, the own camp → no) */
  function attackTargetOk(rs, side, T) {
    if (!T) return false;
    if (T.kind === 'unit') return T.unit.side !== side && onField(T.unit);
    if (T.kind === 'gate') return T.island.owner !== side;
    if (T.kind === 'camp') return T.side !== side && !rs.camps[T.side].fallen;   // a fallen General's Camp is no target any more
    if (T.kind === 'struct') return structOn(rs) && T.s.side !== side && !T.s.down && !(T.s.kind === 'hq' && hqShielded(rs, T.s.side));
    return false;
  }
  /** 'shield' when T is a Ставка its towers still cover (the UI: «Сначала снеси башню»), else null */
  function shieldWhy(rs, T) { return T && T.kind === 'struct' && T.s.kind === 'hq' && !T.s.down && hqShielded(rs, T.s.side) ? 'shield' : null; }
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
  /* Going around a fort (owner bug "near the castle the fighters jump about, now behind it, now in front of it"): the old route
     went to the nearer of two fixed flank points, re-chosen from scratch every step, with a "wedged" rule that sent a unit
     standing on that point along the fort's side — a unit could flip sides, or step back and forth between the two rules every
     few steps. Now the route hugs a RING of radius r + RING around the fort: the tangent from the walker, the arc (waypoints
     every 30°) in ONE turning direction rho (+1 counter-clockwise, −1 clockwise), the tangent on to the destination — the
     shortest way around a round obstacle, so it stays the same route step after step; and a walking unit keeps its rho
     (u.detour, see walk) until it is past that fort, so it never ping-pongs at a tie. No trigonometry (determinism): the 30°
     rotation is a fixed cosine / sine pair. Ring points are rounded half-to-even (mirror-symmetric, like the real-time steps). */
  // owner V10: the central castle (id 'big') keeps the wider, proven berth (the long smooth sweep «вдоль границ», no ping-pong); the
  // side forts get a tighter, quicker one («боковые быстрее», обтекаемо) — so the central detour is the longer one, the flanks are fast.
  var RING = 20, RING_BIG = 20, RING_SMALL = 16, ARC_C = 0.8660254037844386, ARC_S = 0.5;
  function ringOf(isl) { return isl && isl.id === 'big' ? RING_BIG : RING_SMALL; }
  function ringPt(c, R, vx, vy) {
    var L = Math.sqrt(vx * vx + vy * vy);
    if (L < 1e-9) { vx = 0; vy = -1; L = 1; }
    return pt(c.x + vx * R / L, c.y + vy * R / L);
  }
  /** the tangent point of the ring (c, R) from q for turning direction rho (entry: the walk q → T turns on in rho at T; exit: the
   *  walk T → q leaves it turning rho); q on / inside the ring → its radial point */
  function tangentPt(c, R, q, rho, entry) {
    var vx = q.x - c.x, vy = q.y - c.y, L = Math.sqrt(vx * vx + vy * vy);
    if (L <= R + 1e-9) return ringPt(c, R, vx, vy);
    var ux = vx / L, uy = vy / L, ca = R / L, sa = Math.sqrt(Math.max(0, 1 - ca * ca));
    for (var s = -1; s <= 1; s += 2) {
      var tx = ux * ca - uy * sa * s, ty = uy * ca + ux * sa * s, T = pt(c.x + tx * R, c.y + ty * R);
      var mx = entry ? T.x - q.x : q.x - T.x, my = entry ? T.y - q.y : q.y - T.y;
      if ((-mx * ty + my * tx) * rho > 0) return T;          // along the ring's direction of travel rho·perp(t) at T
    }
    return ringPt(c, R, vx, vy);
  }
  /** the ring points strictly between ring points a and b, turning rho, every 30° (none when b is within 30° ahead or a hair behind) */
  function arcPts(c, R, a, b, rho) {
    var out = [], ax = (a.x - c.x) / R, ay = (a.y - c.y) / R, bx = (b.x - c.x) / R, by = (b.y - c.y) / R;
    for (var k = 0; k < 12; k++) {
      var cr = (ax * by - ay * bx) * rho, dt = ax * bx + ay * by;
      if (dt >= ARC_C && (cr >= 0 || dt >= 0.985)) break;
      var nx = ax * ARC_C - ay * ARC_S * rho, ny = ay * ARC_C + ax * ARC_S * rho;
      ax = nx; ay = ny;
      out.push(pt(c.x + ax * R, c.y + ay * R));
    }
    return out;
  }
  /** does the segment p → d pass the fort's buffer (r + 15) at a point strictly between its ends? → that point's t, else −1. A walker
   *  already in the buffer that walks away from the fort, or a walk that ends in the buffer straight ahead (a gate), is no detour. */
  function grazeT(p, d, isl) {
    var dx = d.x - p.x, dy = d.y - p.y, L2 = dx * dx + dy * dy;
    if (L2 < 1e-9) return -1;
    var t = ((isl.x - p.x) * dx + (isl.y - p.y) * dy) / L2;
    if (t <= 1e-6 || t >= 1 - 1e-6) return -1;
    var qx = p.x + dx * t - isl.x, qy = p.y + dy * t - isl.y;
    return qx * qx + qy * qy <= (isl.r + 15) * (isl.r + 15) ? t : -1;
  }
  /** waypoints [pos, (ring tangent, arc…, ring tangent), dest]: around the first fort the straight line grazes, at most one.
   *  pref = a walking unit's kept detour { isl, rho, x, y }: the same fort, a destination within 80 → the same turning direction.
   *  info (optional) ← { detour: { isl, rho } | null } */
  function pathFrom(rs, pos, dest, side, pref, info) {
    var df = destFort(rs, dest), here = islandAt(rs, pos);
    // tuning round 2 (anti-stall): a walk whose target stands at the far gate of a fort the walker may not enter goes AROUND that
    // fort (before: it walked into the wall and stood there, face to face with the enemy across the fort)
    if (df && side && df !== here && !df.rubble && !fortCanEnter(rs, side, df) && dist(dest, df.gates[side]) > 1 && dist(dest, df.yards[side]) > 1) df = null;
    var hit = null, ht = 2;
    for (var j = 0; j < rs.islands.length; j++) {
      var isl = rs.islands[j];
      if (isl === df || isl === here || isl.rubble) continue;   // rubble (ADDENDUM 20) is open ground
      var t = grazeT(pos, dest, isl);
      if (t >= 0 && t < ht) { ht = t; hit = isl; }
    }
    if (info) info.detour = null;
    if (!hit) return [pt(pos.x, pos.y), pt(dest.x, dest.y)];
    var c = pt(hit.x, hit.y), R = hit.r + ringOf(hit);
    function route(rho) {
      var a = tangentPt(c, R, pos, rho, true), b = tangentPt(c, R, dest, rho, false);
      var raw = [a].concat(arcPts(c, R, a, b, rho), [b]), w = [pt(pos.x, pos.y)];
      raw.forEach(function (q) {
        var r = pt(roundEven(q.x), roundEven(q.y)), l = w[w.length - 1];
        if (r.x !== l.x || r.y !== l.y) w.push(r);
      });
      var l2 = w[w.length - 1];
      if (l2.x !== dest.x || l2.y !== dest.y) w.push(pt(dest.x, dest.y));
      return w;
    }
    var rho = pref && pref.isl === hit.id && (pref.x == null || dist(pref, dest) <= 80) ? pref.rho : 0, best;
    if (rho) best = route(rho);
    else {
      var A = route(1), B = route(-1), la = pathLen(A), lb = pathLen(B);
      // a tie (a walk straight at the centre): the west side, as before
      if (la < lb - 1e-9 || (Math.abs(la - lb) <= 1e-9 && A[1].x <= B[1].x)) { best = A; rho = 1; } else { best = B; rho = -1; }
    }
    if (info) info.detour = { isl: hit.id, rho: rho };
    return best;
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
    var X = K(), step = X.FIELD.sample, Z = X.ZOC || X.CONTACT;
    opts = opts || {};
    var C = opts.reach != null ? opts.reach : X.CONTACT;   // ADDENDUM 21: a weapon closing in arrives at its firing range
    var budget = opts.budget != null ? opts.budget : moveBudget(rs, u);
    var start = pt(u.x, u.y), p = pt(u.x, u.y), samples = [pt(p.x, p.y)], walked = [pt(p.x, p.y)];
    var tp = opts.tp || null, tid = opts.targetId || null;
    if (tp && dist(p, tp) <= C) return { to: p, stop: 'arrive', path: walked, samples: samples, reached: true, unload: false };
    if (carrying(u) && inBand(u.side, p)) return { to: p, stop: 'unload', path: walked, samples: samples, reached: false, unload: true };
    // ZOC: enemy mobile units the walk enters; an attack walk ignores the enemies that will defend at its target point anyway
    // (within their join reach of it: they fight as helpers), so a defended target can still be charged
    var enemies = rs.units.filter(function (e) {
      if (e.side === u.side || e.id === tid || !mobile(e) || dist(start, e) <= Z) return false;
      return !(tp && dist(e, tp) - X.CONTACT <= (X.JOIN[e.type] || 0));
    });
    // a walk keeps its detour around a fort (u.detour: the turning direction) step after step; the fort it starts in is no wall
    // (a unit that walked into a fort whose capture still runs walks out of it, it is not thrown onto the rim)
    var pinfo = {}, wps = pathFrom(rs, p, dest, u.side, u.detour || null, pinfo), wi = 1, stop = 'budget', zocBy = null, unload = false;
    var home0 = islandAt(rs, start);
    if (dist(p, dest) < 0.5) return { to: p, stop: 'dest', path: walked, samples: samples, reached: true, unload: false };
    var guard = 0;
    while (budget > 1e-9 && wi < wps.length && guard++ < 2000) {
      var w = wps[wi], d = dist(p, w);
      if (d < 0.5) { walked.push(pt(w.x, w.y)); wi++; if (wi >= wps.length) { stop = 'dest'; break; } continue; }
      var sl = Math.min(step, d, budget);
      // design21 seat fix: real time rounds a step's end half-to-even — Math.round(.5) rounds up, so a p1 cannon (1.5 per step,
      // banked to 4.5) gained a unit per walk on a p2 one; half-to-even is mirror-symmetric (FIELD.h is even)
      var RD = rs.rt ? roundEven : Math.round;
      var np = sl >= d ? pt(w.x, w.y) : pt(RD(p.x + (w.x - p.x) * sl / d), RD(p.y + (w.y - p.y) * sl / d));
      // fort wall: slide along the rim of a fort it may not enter, stop when the slide makes no progress
      var f = forbiddenAt(rs, u.side, np);
      if (f && f === home0) f = null;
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
    return { to: p, stop: stop, path: walked, samples: samples, reached: stop === 'dest' || stop === 'arrive', unload: unload, zocBy: zocBy, left: budget, detour: pinfo.detour };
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
    var r = simWalk(rs, u, d, rs.rt ? { tp: tp, targetId: target || null, budget: previewBudget(rs, u) } : { tp: tp, targetId: target || null });
    var full = pathFrom(rs, u, d), L = pathLen(full) - (tp ? K().CONTACT : 0);
    return { to: r.to, stop: r.stop, path: r.path, full: full, turns: turnsFor(u, L), secs: secsFor(u, L) };
  }
  /** this turn's move budget: MOVE[type]; the side that moves first walks FIRST_MOVE × that in round 1 (tempo balance) */
  function moveBudget(rs, u) {
    var X = K(), m = X.MOVE[u.type] || 0;
    if (rs.rt) return spd(rs, u.type) * TM().stepMs / 1000 * (rs.cfg && rs.cfg.bal && rs.cfg.bal.speedMul || 1) * (u.eleph && rs.cfg.bal.elephant ? rs.cfg.bal.elephant.speedMul || 1 : 1) * (u.rook && rs.cfg.bal.rook ? rs.cfg.bal.rook.speedMul || 1 : 1);   // ADDENDUM 22: one fixed step of travel (V14 COMMANDER: ×bal.speedMul)
    if (rs.round === 1 && u.side === 'p1' && X.TURNS.firstMove != null) m = Math.round(m * X.TURNS.firstMove);
    return m;
  }
  var MOVE_MIN = 4;   // ADDENDUM 22: the least banked travel (field units) a real-time walk is taken with
  function TM() { return K().TIME || { stepMs: 100, clockMs: 300000, capMs: 360000, roundMs: 16000, previewMs: 3000 }; }
  /** owner COMMANDER «3 минуты»: the battle clock's end in ENGINE time (cfg.bal.clockMs = 3:00 × paceMul — the UI's real-time 3:00
   *  runs the engine slower), else TIME.clockMs. lateMs(rs, ms): a «last N seconds» window scaled the same way (bal.lateK). */
  /** НАТИСК climax (cfg.bal.late { ms, mul, finalMs, finalMul }): ×mul in the last ms, ×finalMul in the last finalMs */
  function lateMulOf(rs, BL) {
    var e = clockEnd(rs), t = rs.t || 0;
    // V89: the windows scale with the pace like the clock end (at IV's pace 0.7 the ×2 still comes at a real 2:00, not 1:34)
    if (BL.finalMs > 0 && t > e - lateMs(rs, BL.finalMs)) return BL.finalMul || BL.mul || 1;
    return BL.ms > 0 && t > e - lateMs(rs, BL.ms) ? BL.mul || 1 : 1;
  }
  /** a type's walk in field u/s: TREASURE_V8.SPEED, or the COMMANDER IV override (cfg.bal.speed — V89: light vs heavy riders) */
  function spd(rs, t) { var B = rs && rs.cfg && rs.cfg.bal; return B && B.speed && B.speed[t] != null ? B.speed[t] : (K().SPEED[t] || 0); }
  function clockEnd(rs) { var b = rs && rs.cfg && rs.cfg.bal; return (b && b.clockMs) || TM().clockMs; }
  function lateMs(rs, ms) { var b = rs && rs.cfg && rs.cfg.bal; return b && b.lateK ? ms * b.lateK : ms; }
  /** ADDENDUM 22: the travel a unit covers in the preview window (reach / preview / targetsFor "reachable") */
  function previewBudget(rs, u) { return spd(rs, u.type) * TM().previewMs / 1000; }
  /** seconds of travel for a path length L (real time) */
  function secsFor(u, L) { var v = K().SPEED[u.type] || 0; return L <= 0 ? 0 : v > 0 ? Math.round(L / v * 10) / 10 : Infinity; }
  /** has weapon w reloaded? (turns: rounds since its last shot; real time: ms since it) */
  function reloaded(rs, w) {
    var R = weaponKnob(w), BA = w.type === 'archer' && rs.cfg && rs.cfg.bal && rs.cfg.bal.archer;
    if (rs.rt) return rs.t - (w.firedT == null ? -1e12 : w.firedT) >= (BA && BA.reloadMs ? BA.reloadMs : R.reloadMs != null ? R.reloadMs : 2000);
    return rs.round - w.firedRound >= R.reload;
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
    if (target != null) {
      // ADDENDUM 21: a persistent attack order — every selected unit (cannons too) that may go for this target gets it
      for (var k = 0; k < us.length; k++) if (fresh(rs, us[k])) return 'fresh';
      var able = us.filter(function (u) { return orderTargetOk(rs, u, target); });
      if (!able.length) return allCannon && us.every(function (u) { return !crewed(rs, u); }) ? 'crew' : 'target';
      if (!able.some(function (u) { return !carrying(u); })) return 'carrying';
      return null;
    }
    var act = allCannon ? us : us.filter(mobile);
    for (var j = 0; j < act.length; j++) {
      if (fresh(rs, act[j])) return 'fresh';
      if (act[j].type === 'cannon' && !rs.rt && act[j].firedRound === rs.round) return 'fired';
      if (act[j].type === 'cannon' && !crewed(rs, act[j])) return 'crew';
      if (act[j].type === 'cannon' && cannonState(rs, act[j]) !== 'ready') return 'anchored';
    }
    return null;
  }
  /** ADDENDUM 21: the target string as unit u reads it — a melee / archer unit takes a fort ('fort:X' → 'gate:X'), a cannon
   *  shoots one ('gate:X' → 'fort:X') */
  function normTarget(u, t) {
    if (typeof t !== 'string' || !u) return t;
    if (u.type === 'cannon' && t.indexOf('gate:') === 0) return 'fort:' + t.slice(5);
    if (u.type !== 'cannon' && t.indexOf('fort:') === 0) return 'gate:' + t.slice(5);
    return t;
  }
  /** may unit u take a persistent attack order on `target`? (a cannon: a legal fire target and a crew; an archer: a legal
   *  attack / fire target; melee: a legal attack target; never a fresh unit) */
  function orderTargetOk(rs, u, target) {
    if (!u || !onField(u) || fresh(rs, u) || u.type === 'gunner') return false;
    var t = normTarget(u, target), T = parseTarget(rs, t);
    if (!T) return false;
    if (u.type === 'cannon' || u.type === 'mortar') return crewed(rs, u) && fireTargetOk(rs, u.side, T, u);
    if (T.kind === 'unit' && !visible(rs, u.side, T.unit)) return false;   // V9 fog: an unseen figure cannot be named
    return attackTargetOk(rs, u.side, T);
  }
  function fireWhy(rs, side, cid, target) {
    var c = unit(rs, cid);
    if (!c || c.side !== side || !weapon(c)) return 'unit';
    if (fresh(rs, c)) return 'fresh';
    if (c.type === 'cannon') {
      if (!crewed(rs, c)) return 'crew';
      if (!rs.rt && c.movedRound === rs.round) return 'moved'; // a cannon fires OR moves
    }
    if (!reloaded(rs, c)) return 'reload';
    var T = parseTarget(rs, target);
    if (!fireTargetOk(rs, side, T, c)) return shieldWhy(rs, T) || 'target';
    var so = shotOdds(rs, cid, target);
    if (!so.inRange) return 'range';
    return null;
  }
  function fireTargetOk(rs, side, T, weap) {
    // ADDENDUM 15/20: a standing fort the side does not own is a cannon target (chip its HP)
    if (T && T.kind === 'fort') return !!weap && weap.type === 'cannon' && !T.island.rubble && T.island.owner !== side;
    if (!attackTargetOk(rs, side, T)) return false;
    if (T.kind === 'unit' && !visible(rs, side, T.unit)) return false;   // V9 fog: no shot at a figure hidden in a forest
    if (T.kind === 'gate') {
      if (weap && (weap.type === 'archer' || weap.type === 'grenadier')) return false; // archers / arquebusiers strike units only, never gates / camp
      var isl = T.island;
      if (isl.owner === 'npc') return isl.guards[side] > 0;
      return holders(rs, isl, isl.owner).length > 0;
    }
    if (T.kind === 'camp' || T.kind === 'struct') return !(weap && (weap.type === 'archer' || weap.type === 'grenadier'));   // arrows / bullets never hurt the Ставка / towers
    return true;
  }
  /** the price of a unit in a currency (pay 'gold' — the default — or 'elixir') */
  /** OWNER-FIX-2 ADDENDUM 24: in a real-time battle troops are bought with ELIXIR only (BUY.gold false): gold only scores (points)
   *  and is taken home after the match. A buy without pay then means elixir; pay 'gold' is refused with why 'pay'. */
  function goldBuys(rs) { var B = K().BUY; return !(rs.rt && B && B.gold === false); }
  function payOf(rs, pay) { return pay === 'elixir' || pay === 'gold' ? pay : goldBuys(rs) ? 'gold' : 'elixir'; }
  function priceOf(type, pay) { var X = K(); return pay === 'elixir' ? X.PRICE_ELIXIR[type] : X.PRICE[type]; }
  function buyWhy(rs, side, type, pay, input) {
    var X = K();
    if (TYPES.indexOf(type) < 0 || !X.PRICE[type] || (pay != null && PAYS.indexOf(pay) < 0)) return 'input';
    // ADDENDUM 22: a card dropped at (x, y) — the cell must be in the side's deploy zone (own rows 1–3); a taken cell → the
    // nearest free zone cell ('taken' when the zone is full)
    if (input && (input.x != null || input.y != null)) {
      var c = snapCell(side, input.x, input.y, rs);
      if (!c) return 'zone';
      if (!buyCell(rs, side, c)) return 'taken';
    }
    pay = payOf(rs, pay);
    if (pay === 'gold' && !goldBuys(rs)) return 'pay';
    if (pay === 'elixir') { if (rs.elixir[side] < X.PRICE_ELIXIR[type]) return 'elixir'; }
    else if (rs.purse[side] < X.PRICE[type]) return 'gold';
    var mine = unitsOf(rs, side);
    if (type === 'cannon') return mine.filter(function (u) { return u.type === 'cannon'; }).length >= capsOf(rs).cannons ? 'cannonCap' : null;
    var CT = capsOf(rs).type;          // design21 §3: per-type limit of own mobile figures on the field
    if (CT && CT[type] != null && mine.filter(function (u) { return u.type === type && onField(u); }).length >= CT[type]) return 'typeCap';
    return mine.filter(mobile).length >= capsOf(rs).units ? 'cap' : null;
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
  function budgetOn(rs) { var B = K().BUDGET; return !!rs.manual && !!B && B.enabled !== false; }
  function budgetWhy(rs, units) {
    if (!budgetOn(rs)) return null;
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
    return { manual: budgetOn(rs), enabled: B.enabled !== false, side: side, move: mv, fire: { cannon: B.fire.cannon, archer: B.fire.archer } };
  }
  /** can this unit still be (re)ordered to move / attack this turn under the budget? */
  function canAct(rs, id) {
    var u = unit(rs, id); if (!u || u.side !== rs.side || rs.over || rs.phase === 'deploy') return false;
    if (!mobile(u)) return false;
    if (!budgetOn(rs) || (rs.actIds && rs.actIds[u.uid])) return true;
    return ((rs.acts && rs.acts[u.type]) || 0) < moveCap(u.type);
  }

  function check(rs, input) {
    if (!input || typeof input !== 'object') return 'input';
    var side = inputSide(rs, input);
    if (rs.over) return 'over';
    if (input.kind === 'dropGroup') return dropWhy(rs, input);      // V9: deployment (a whole type group) or a live spawn point
    if (input.kind === 'auto') return v9Why(rs, input);             // V9: a reinforcement type on / paused (deployment too)
    if (input.kind === 'reinforce') return reinforceWhy(rs, input);  // owner V10 set5: a live manual reinforcement deploy
    if (input.kind === 'spell') return spellWhy(rs, input);
    if (input.kind === 'hero') return heroWhy(rs, input);            // COMMANDER IV: the named hero's battle skill          // owner COMMANDER: a commander spell / special force cast at a point
    if (DEPLOY_KINDS[input.kind]) return deployWhy(rs, input);
    if (rs.phase === 'deploy') return 'phase';                     // nothing but deployment until beginBattle
    if (input.kind === 'timeUp') return null;
    if (input.kind === 'tick') return typeof input.ms === 'number' && isFinite(input.ms) && input.ms > 0 ? null : 'input';
    if (input.kind === 'general') return generalWhy(rs, input);    // owner COMMANDER: the General rides out / back
    if (input.kind === 'palisade') return palisadeWhy(rs, input);  // V14 COMMANDER: a stake fence dug in at a point
    if (input.kind === 'flank') return flankWhy(rs, input);          // design21 §2.2: never 'turn', no cooldown for anyone
    if (input.kind === 'assist') return (input.side === 'p1' || input.side === 'p2') && typeof input.on === 'boolean' ? null : 'input';   // §2.7 «Помощник» toggle (logged → replays)
    if (input.kind === 'auto' || input.kind === 'merge' || input.kind === 'release') return v9Why(rs, input);   // V9 control inputs
    if (side !== rs.side && !rs.rt) return 'turn';      // ADDENDUM 22: in real time both sides act at any time
    switch (input.kind) {
      case 'order': {
        if (input.target == null && !(input.to && isFinite(input.to.x) && isFinite(input.to.y))) return 'input';   // a move needs a point
        if (input.shape != null && ['auto', 'line', 'square', 'wedge'].indexOf(input.shape) < 0) return 'input';
        var ow = orderWhy(rs, side, input.ids, input.target);
        if (ow) return ow;
        return budgetWhy(rs, movedBy(rs, side, input.ids, input.target));
      }
      case 'attack': {
        var u = unit(rs, input.id);
        if (u && u.type === 'gunner') u = unit(rs, u.cannon);          // a gunner stands for its cannon
        if (!u || u.side !== side) return 'unit';
        if (!mobile(u) && u.type !== 'cannon') return 'target';
        if (fresh(rs, u)) return 'fresh';
        if (carrying(u)) return 'carrying';
        if (u.acted && mobile(u)) return 'acted';
        if (u.type === 'cannon' && !crewed(rs, u)) return 'crew';
        if (!orderTargetOk(rs, u, input.target)) return shieldWhy(rs, parseTarget(rs, input.target)) || 'target';
        return budgetWhy(rs, mobile(u) ? [u] : []);
      }
      case 'stop': {
        if (!Array.isArray(input.ids) || !input.ids.length) return 'unit';
        for (var i = 0; i < input.ids.length; i++) { var s = unit(rs, input.ids[i]); if (!s || s.side !== side) return 'unit'; }
        return null;
      }
      case 'group': {
        if (!Array.isArray(input.ids) || !input.ids.length) return 'unit';
        for (var gi = 0; gi < input.ids.length; gi++) { var gu = unit(rs, input.ids[gi]); if (!gu || gu.side !== side) return 'unit'; }
        return input.ids.some(function (id) { var x = unit(rs, id); return mobile(x) && onField(x); }) ? null : 'unit';
      }
      case 'ungroup':
        return typeof input.group === 'string' && rs.units.some(function (x) { return x.side === side && x.group === input.group; }) ? null : 'unit';
      case 'fire':
        // ADDENDUM 16/20: the power-meter release quality, optional, a number in [0, 1]
        if (input.q != null && !(typeof input.q === 'number' && input.q >= 0 && input.q <= 1)) return 'input';
        return fireWhy(rs, side, input.cannon, input.target);
      case 'buy': return v9on(rs) ? 'auto' : buyWhy(rs, side, input.unit, input.pay, input);   // V9: no manual card deploy
      case 'crew': return crewWhy(rs, side, input.cannon, input.id);
      case 'aim': {
        // HOLD FIRE while the player aims: { aim, cannon (or id), on } — an own cannon / archer
        var aw = unit(rs, input.cannon != null ? input.cannon : input.id);
        if (!aw || aw.side !== side || !weapon(aw)) return 'unit';
        return typeof input.on === 'boolean' ? null : 'input';
      }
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
    if (input.kind === 'dropGroup') { var dout = []; rs.log.push(clone(input)); doDropGroup(rs, input, dout); return { ok: true, events: dout, why: null }; }
    var side = inputSide(rs, input);
    var logged = Object.assign({}, input, { side: side });
    rs.log.push(clone(logged));
    switch (input.kind) {
      case 'order': doOrder(rs, side, input.ids, input.to, input.target, out, !!input.one, !!input.stay, input.shape); break;
      case 'palisade': doPalisade(rs, side, input, out); break;
      case 'attack': doOrder(rs, side, [input.id], null, input.target, out, true); break;
      case 'stop': input.ids.forEach(function (id) { var u = unit(rs, id); u.order = null; unmark(rs, u); ev(rs, out, { t: 'order', id: id, order: null }); }); break;
      case 'group': doGroup(rs, side, input.ids, out); break;
      case 'ungroup': doUngroup(rs, side, input.group, out); break;
      case 'fire': doFire(rs, side, input.cannon, input.target, out, input.q); break;
      case 'buy': doBuy(rs, side, input.unit, input.wing, payOf(rs, input.pay), out, input); break;
      case 'tick': doTick(rs, input.ms, out); break;
      case 'flank': doFlank(rs, side, input, out); break;
      case 'general': doGeneral(rs, side, input, out); break;
      case 'assist': rs.cfg.assist = Object.assign({}, rs.cfg.assist); rs.cfg.assist[input.side] = input.on; ev(rs, out, { t: 'assist', side: input.side, on: input.on }); break;
      case 'crew': doCrew(rs, side, input.cannon, input.id, out); break;
      case 'auto': rs.spawnAuto[input.side][input.type] = input.on; ev(rs, out, { t: 'auto', side: input.side, type: input.type, on: input.on }); break;
      case 'reinforce': doReinforce(rs, Object.assign({}, input, { side: side }), out); break;   // owner V10 set5: live manual deploy
      case 'spell': doSpell(rs, side, input, out); break;   // owner COMMANDER: a commander spell / special force
      case 'hero': heroCast(rs, side, input, out); break;   // COMMANDER IV: the hero's skill
      case 'merge': doMerge(rs, input.side, input.ids, out); break;
      case 'release': doRelease(rs, input.side, input.ids, out); break;
      case 'aim': doAim(rs, unit(rs, input.cannon != null ? input.cannon : input.id), input.on, out); break;
      case 'endTurn': endTurn(rs, out); break;   // a no-op in real time
      case 'surrender': finish(rs, other(side), 'surrender', out); break;
      case 'timeUp':
        if (rs.ot) break;                                    // STAGE B: an overtime runs — the engine ends it by itself
        ev(rs, out, { t: 'timeUp', round: rs.round, side: rs.side });
        if (structOn(rs)) decideTime(rs, out); else decidePoints(rs, 'time', out);
        break;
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
  /** V14 COMMANDER «строй»: formation slots { id: point } for a multi-figure move to `to`. Facing = toward the enemy edge.
   *   auto   — spearmen / heavies in a LINE at `to` (heavies in the middle), shooters a row behind, guns two rows behind, riders in a
   *            WEDGE (apex forward) on the open flank;
   *   line   — every melee figure (riders too) in one front line, shooters behind;
   *   square — the spearmen / heavies form a hollow square (каре) round `to`, shooters + riders inside it;
   *   wedge  — the whole force in one wedge, apex at `to`. Pure arithmetic, deterministic (figures ordered by uid). */
  function tacSlots(rs, side, act, to, shape) {
    var F = rs.cfg.bal.formation || {}, G = F.gap || 30, dir = side === 'p1' ? 1 : -1, out = {};
    var byUid = function (a, b) { return a.uid - b.uid; };
    var isMel = function (u) { return u.type === 'foot' || u.type === 'shield'; };
    var isShot = function (u) { return u.type === 'archer' || u.type === 'grenadier' || u.type === 'skirmisher'; };
    var isGun = function (u) { return u.type === 'cannon' || u.type === 'mortar'; };
    var mel = act.filter(isMel).sort(function (a, b) { return (a.type === 'shield' ? 0 : 1) - (b.type === 'shield' ? 0 : 1) || a.uid - b.uid; });
    var shot = act.filter(isShot).sort(byUid), guns = act.filter(isGun).sort(byUid), horse = act.filter(function (u) { return u.type === 'horse'; }).sort(byUid);
    // (a gun's crew is not formed: it keeps its default slot beside its gun)
    var other = act.filter(function (u) { return !isMel(u) && !isShot(u) && !isGun(u) && u.type !== 'horse' && u.type !== 'gunner'; }).sort(byUid);
    var raw = {}, put = function (u, x, y) { raw[u.id] = pt(x, y); };
    // a line of n centred on (cx, cy), rows of `per`, each next row one gap BEHIND
    var line = function (list, cx, cy, per) {
      per = per || 6;
      list.forEach(function (u, k) {
        var r = Math.floor(k / per), c = k % per, inRow = Math.min(per, list.length - r * per);
        // centre-out: the row's first figures (the heavies) take the middle places
        var offs = []; for (var j = 0; j < inRow; j++) offs.push(j - (inRow - 1) / 2);
        offs.sort(function (a, b) { return Math.abs(a) - Math.abs(b) || a - b; });
        put(u, cx + offs[c] * G, cy - dir * r * G);
      });
    };
    var wedge = function (list, ax, ay) {
      var k = 0;
      for (var r = 0; k < list.length; r++) for (var c = 0; c <= r && k < list.length; c++, k++) put(list[k], ax + (c - r / 2) * G, ay - dir * r * G * 0.85);
    };
    var square = function (list, cx, cy) {
      var n = list.length, half = Math.max(G, Math.ceil(n / 4) * G / 2), per = 8 * half, step = per / n;
      list.forEach(function (u, k) {
        var d = k * step, x, y;
        if (d < 2 * half) { x = -half + d; y = half; }                       // the front face
        else if (d < 4 * half) { x = half; y = half - (d - 2 * half); }      // the right face
        else if (d < 6 * half) { x = half - (d - 4 * half); y = -half; }     // the rear face
        else { x = -half; y = -half + (d - 6 * half); }                      // the left face
        put(u, cx + x, cy + dir * y);
      });
      return half;
    };
    var fin = function () {
      // a formation whose rear rows would fall off the own edge steps forward as a whole (never squashed against the edge)
      var low = Infinity;
      Object.keys(raw).forEach(function (id) { low = Math.min(low, my(side, raw[id].y)); });
      var sh = low < 40 ? 40 - low : 0;
      Object.keys(raw).forEach(function (id) { out[id] = pushOut(rs, side, clampDest(pt(raw[id].x, raw[id].y + dir * sh))); });
      return out;
    };
    if (shape === 'wedge') { wedge(horse.concat(mel, other, shot, guns), to.x, to.y); return fin(); }
    if (shape === 'square' && mel.length >= 4) {
      var hf = square(mel, to.x, to.y);
      line(shot.concat(horse, other), to.x, to.y + dir * Math.min(G * 0.5, hf - G * 0.5), 3);
      line(guns, to.x, to.y - dir * (hf + G), 4);
      return fin();
    }
    var front = shape === 'line' ? mel.concat(horse, other) : mel.concat(other), per = Math.max(4, Math.min(8, front.length));
    line(front, to.x, to.y, per);
    var behind = front.length ? G * (Math.ceil(front.length / per) + 0.2) : 0;
    line(shot, to.x, to.y - dir * behind, 6);
    line(guns, to.x, to.y - dir * (behind + (shot.length ? G * 1.4 : G * 0.4)), 4);
    if (shape !== 'line' && horse.length) {
      // the riders' wedge on the open flank (the side with more room), level with the front line
      var hw = front.length ? Math.min(per, front.length) * G / 2 + G * 1.6 : 0;
      var ax = to.x + (to.x <= 300 ? hw : -hw);
      if (!front.length) ax = to.x;
      wedge(horse, clamp(ax, 50, 550), to.y);
    }
    return fin();
  }
  /** V14 COMMANDER «натиск»: a melee figure closing on its attack target within bal.charge.r runs at bal.charge.mul × its pace */
  function chargeBudget(rs, u, tp, b) {
    var C = rs.cfg && rs.cfg.bal && rs.cfg.bal.charge;
    if (!C || !tp || weapon(u)) return b;
    return dist(u, tp) <= (C.r || 160) ? b * (C.mul || 1.3) : b;
  }
  /** V14 COMMANDER «пошли в атаку — бьются дальше»: a figure whose attack target fell takes the nearest foe within bal.chain
   *  instead of standing idle (true when re-tasked) */
  function chainOrder(rs, u, out) {
    var R = rs.cfg && rs.cfg.bal && rs.cfg.bal.chain;
    if (!R || !u || !mobile(u) || carrying(u) || u.type === 'cannon') return false;
    var e = nearestFoe(rs, u, R); if (!e) return false;
    u.order = { kind: 'attack', target: normTarget(u, e.id), std: false, chain: true };
    ev(rs, out, { t: 'order', id: u.id, order: clone(u.order) });
    return true;
  }
  /** V14 COMMANDER «частокол»: { kind:'palisade', side, x, y } — a stake fence dug in at (x, y) of the own half (+ a little), for
   *  bal.palisade.cost elixir, at most bal.palisade.max per side. Figures standing just behind it defend +def (+vsRider vs riders). */
  function palisadeWhy(rs, input) {
    var B = rs.cfg && rs.cfg.bal && rs.cfg.bal.palisade, side = input.side;
    if (!B || !rs.rt) return 'input';
    if (side !== 'p1' && side !== 'p2') return 'input';
    if (rs.phase === 'deploy') return 'phase';
    if (!(isFinite(input.x) && isFinite(input.y))) return 'input';
    if (my(side, input.y) > (B.reach || 620) || my(side, input.y) < 60) return 'palZone';
    var n = (rs.works || []).filter(function (w) { return w.side === side; }).length;
    if (n >= (B.max || 3)) return 'limit';
    if ((rs.elixir[side] || 0) < (B.cost || 3)) return 'elixir';
    return null;
  }
  function doPalisade(rs, side, input, out) {
    var B = rs.cfg.bal.palisade;
    rs.works = rs.works || [];
    rs.elixir[side] -= (B.cost || 3);
    var w = { id: 'pal:' + side + ':' + (rs.works.length + 1), side: side, x: clamp(Math.round(input.x), 40, 560), y: clamp(Math.round(input.y), 30, 970), w: B.w || 100 };
    rs.works.push(w);
    ev(rs, out, { t: 'palisade', side: side, id: w.id, x: w.x, y: w.y, w: w.w, elixir: rs.elixir[side] });
  }
  /** the defence a figure d of side S gets from an own palisade it stands just behind, vs an attacker coming from its front */
  function palisadeEdge(rs, att, d) {
    var B = rs.cfg && rs.cfg.bal && rs.cfg.bal.palisade;
    if (!B || !rs.works || !d || !att) return 0;
    var S = d.side, dir = S === 'p1' ? 1 : -1, best = 0;
    rs.works.forEach(function (w) {
      if (w.side !== S || Math.abs(d.x - w.x) > w.w / 2 + 14) return;
      var behind = (w.y - d.y) * dir, front = (att.y - w.y) * dir;
      if (behind >= -12 && behind <= (B.depth || 60) && front >= -6) best = Math.max(best, (B.def || 4) + (att.type === 'horse' ? (B.vsRider || 0) : 0));
    });
    return best;
  }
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
    // ADDENDUM 30: a dropped group (all members of one group) spreads WIDER (formation radius × V9.dropSpread) so a reinforcement
    // line fans out instead of stacking single-file; an ad-hoc selection keeps the tight 1:1 offsets.
    var g0 = act[0].group, spread = (act.length > 1 && g0 && act.every(function (u) { return u.group === g0; })) ? ((V9K() || {}).dropSpread || 1) : 1;
    return act.map(function (u) { return { id: u.id, to: pushOut(rs, side, clampDest(pt(to.x + (u.x - cx) * spread, to.y + (u.y - cy) * spread))) }; });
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
  /** ADDENDUM 21: own ids plus every living member of their groups (a group is commanded as one) */
  function expandGroups(rs, side, ids) {
    var out = ids.slice(), gs = {};
    ids.forEach(function (id) { var u = unit(rs, id); if (u && u.side === side && u.group) gs[u.group] = 1; });
    rs.units.forEach(function (u) { if (u.side === side && u.group && gs[u.group] && out.indexOf(u.id) < 0 && !fresh(rs, u)) out.push(u.id); });
    return out;
  }
  function doOrder(rs, side, ids, to, target, out, single, stay, shape) {
    if (!single) ids = expandGroups(rs, side, ids);
    var us = orderUnits(rs, side, ids);
    ids = us.map(function (u) { return u.id; });
    var allCannon = us.every(function (u) { return u.type === 'cannon'; });
    if (target == null) {
      var act = allCannon ? us : us.filter(mobile);
      markMoved(rs, act);
      var slots = v9on(rs) ? groupSlots(rs, side, act, to) : {};
      // owner V10 set5 «свалка»: a held player's multi-unit move fans into a spaced grid instead of all stacking on one point
      if (act.length > 1 && holdSide(rs, side)) slots = fanSlots(rs, side, act, to, slots);
      // V14 COMMANDER «строй»: a multi-figure move forms up — spearmen in a line (or a square), riders in a wedge, shooters behind
      if (act.length > 1 && rs.cfg.bal && rs.cfg.bal.formation) slots = tacSlots(rs, side, act, to, shape || 'auto');
      formation(rs, ids, to).forEach(function (f) {
        var u = unit(rs, f.id);
        if (slots[f.id]) f.to = slots[f.id];             // V9: a merged group's formation slot
        u.order = { kind: 'move', to: f.to }; u.ordered = true; u.clearT = null;
        if (rs.cfg.cmdOrders) { u.acted = false; u.actT = 0; delete u.hpost; }   // owner COMMANDER «медленно думают»: a fresh player order clears the fight cooldown so the figure obeys at once (COMMANDER-only; plain V9 keeps the periodMs gate)
        if (shape && rs.cfg.bal) u.order.form = true;   // НАТИСК: a frozen formation keeps its hold (bal.orderMs spares it)
        if (stay) u.order.stay = true;              // ADDENDUM 27 «займите …»: it holds HOLD.stayMs on arrival
        ev(rs, out, { t: 'order', id: u.id, order: clone(u.order) });
      });
      return;
    }
    // ADDENDUM 21: a PERSISTENT attack order for every unit that may go for the target (melee chases and fights, archers /
    // cannons close in until in range and then fire every turn); it clears when the target is gone
    var able = us.filter(function (u) { return orderTargetOk(rs, u, target) && !carrying(u); });
    markMoved(rs, able.filter(mobile));
    able.forEach(function (u) {
      var t = normTarget(u, target), T = parseTarget(rs, t);
      u.order = { kind: 'attack', target: t, std: T.kind !== 'unit' }; u.ordered = true; u.clearT = null;
      if (rs.cfg.cmdOrders) { u.acted = false; u.actT = 0; delete u.hpost; }   // owner COMMANDER: an attack order also clears the fight cooldown — the figure re-targets at once instead of waiting out periodMs
      if (mobile(u) && !(u.type === 'archer' && T.kind === 'unit')) rs.cmd.push({ id: u.id, target: t });
      ev(rs, out, { t: 'order', id: u.id, order: clone(u.order) });
    });
  }
  /** ADDENDUM 21 groups: the mobile units among `ids` become one group ('g<n>', unique per side); they march at the pace of the
   *  slowest member and on one lane (the lane of their centroid) */
  function doGroup(rs, side, ids, out) {
    var us = ids.map(function (id) { return unit(rs, id); }).filter(function (u) { return u && u.side === side && mobile(u) && onField(u); });
    var g = 'g' + (++rs.groupN[side]), cx = 0;
    if (rs.groups && rs.groups[side]) us.forEach(function (u) { if (u.group) leaveGroup(rs, u, out); });
    us.forEach(function (u) { cx += u.x; });
    var lane = laneOf(cx / us.length);
    us.forEach(function (u) { u.group = g; u.wing = lane; });
    ev(rs, out, { t: 'group', side: side, group: g, ids: us.map(function (u) { return u.id; }), lane: lane });
  }
  function doUngroup(rs, side, g, out) {
    var ids = [];
    rs.units.forEach(function (u) { if (u.side === side && u.group === g) { u.group = null; if (u.star) u.star = false; ids.push(u.id); } });
    if (rs.groups && rs.groups[side]) delete rs.groups[side][g];
    ev(rs, out, { t: 'ungroup', side: side, group: g, ids: ids });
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
    var X = weap === 'archer' ? K().ARCHER : weap === 'mortar' ? K().MORTAR : weap === 'grenadier' ? K().GRENADIER : K().CANNON, A = K().AIM || {};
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
    var X = weaponKnob(c, rs), isArcher = c.type === 'archer', isMortar = c.type === 'mortar', isGren = c.type === 'grenadier', plain = isArcher || isMortar || isGren, F = K().FORTS || {};
    var side = c.side, tp = targetPoint(rs, side, T), d = dist(c, tp);
    var acc = accuracy(isArcher ? 'archer' : isMortar ? 'mortar' : isGren ? 'grenadier' : 'cannon', d, q);
    var base = Math.round(acc.p0), mods = 0;
    var cover = false, sheltered = false;
    // archer / mortar (arc): a plain lobbed strike — no cover / cart / guard / fort line-of-sight maths (the shot flies over)
    if (!plain) {
      var tIsl = T.kind === 'unit' ? islandAt(rs, T.unit) : null;
      if (T.kind === 'gate' && !T.island.rubble) cover = true;
      else if (tIsl && !tIsl.rubble) { cover = true; sheltered = true; }
      if (cover) mods += X.cover;
      if (T.kind === 'unit' && T.unit.type === 'cart') mods += X.cart;
      if (T.kind === 'gate' && T.island.owner === 'npc') mods += X.guard || 0;
      if (T.kind === 'fort') mods += F.targetBonus || 0;
      if (T.kind === 'struct') mods += (SK() || {}).targetBonus || 0;
    }
    // ADDENDUM 19: a side whose General fell shoots worse (MORALE.shot percentage points, still floored at the weapon's min)
    var morale = moraleShot(rs, side);
    mods += morale;
    var blk = plain ? null : shotBlocker(rs, c, T, tp);
    return { d: d, curve: Math.round(acc.curve), q: acc.q, base: base, mods: mods, p: blk ? 0 : clampP(X, base + mods), inRange: d <= X.range && d >= (X.minRange || 0),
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
    if (structOn(rs)) structList(rs, other(side)).forEach(function (S) { add(S.id); });   // STAGE B: the Ставка / towers (cannons)
    else add('camp:' + other(side));
    rs.islands.forEach(function (isl) { add('fort:' + isl.id); });  // ADDENDUM 15/20: a standing fort not owned (cannons only)
    return out;
  }
  function canFire(rs, cid) {
    var c = unit(rs, cid);
    if (!c || !weapon(c)) return 'unit';
    if (rs.over) return 'over';
    if (rs.phase === 'deploy') return 'phase';
    if (c.side !== rs.side && !rs.rt) return 'turn';
    if (fresh(rs, c)) return 'fresh';
    if (c.type === 'cannon' && !crewed(rs, c)) return 'crew';
    if (!reloaded(rs, c)) return 'reload';
    return null;
  }
  /** owner «средние замки должны стоять всегда»: with cfg.keepCentre the three field forts — the central castle 'big' AND the two
   *  lane forts 'w' / 'e' — are permanent landmarks: captured, chipped, but never razed. (The HQ / towers that decide the match
   *  are a separate rs.structs system and stay destroyable — the win path is untouched.) */
  function keptFort(rs, isl) { return !!(rs.cfg && rs.cfg.keepCentre && isl && (isl.id === 'big' || isl.id === 'w' || isl.id === 'e')); }
  /** a cannonball strikes fort `isl` (blocked on the line, or the fort was the target): HP −1; at 0 it falls to rubble */
  function fortHit(rs, isl, side, cid, out, blockedShot) {
    if (isl.rubble) return;
    var keep = keptFort(rs, isl);                                 // owner: a permanent fort never falls — chip it, but never to 0
    isl.hp = Math.max(keep ? 1 : 0, isl.hp - 1);
    rs.stats[side].fortHits++;
    ev(rs, out, { t: 'fortHit', island: isl.id, side: side, by: cid, hp: isl.hp, hpMax: isl.hpMax, blocked: !!blockedShot });
    if (isl.hp <= 0) raze(rs, isl, side, cid, 'cannon', out);
  }
  /** a fort falls to RUBBLE (cannon hp 0 or FORTS.wear full): passable, no shelter / cover / terrain, no capture, no fort points,
   *  its guards gone; in real time with FORTS.wear the side that landed the last blow scores wear.pts (stats.razePts) */
  function raze(rs, isl, side, by, cause, out) {
    if (isl.rubble) return;
    if (keptFort(rs, isl)) return;                                 // owner: a permanent fort (big / w / e) is captured, never razed
    isl.rubble = true; isl.bonus = 0;
    var W = rs.rt ? wearK() : null, pts = W && W.pts && (side === 'p1' || side === 'p2') ? (isl.id === 'big' ? W.pts.big : W.pts.small) || 0 : 0;
    if (W) { isl.guards.p1 = 0; isl.guards.p2 = 0; }
    if (isl.capture) { ev(rs, out, { t: 'captureStop', island: isl.id, side: isl.capture.side }); isl.capture = null; }
    if (side === 'p1' || side === 'p2') { rs.stats[side].fortsDestroyed++; rs.stats[side].razePts = (rs.stats[side].razePts || 0) + pts; }
    var e = { t: 'fortDestroyed', island: isl.id, side: side, by: by, owner: isl.owner };
    if (W) { e.cause = cause; e.pts = pts; }
    ev(rs, out, e);
  }
  /** FORTS.wear (real time): a melee engagement starts near fort isl (w = 1; a storm on its gate: stormW) — at wearMax it falls */
  function wearFort(rs, isl, side, w, by, out) {
    if (!rs.rt || !isl || isl.rubble || !(isl.wearMax > 0) || !wearK()) return;
    if (keptFort(rs, isl)) return;                                 // owner: a permanent fort (big / w / e) takes no wear — a landmark
    isl.wear = Math.round(((isl.wear || 0) + w) * 10) / 10;
    ev(rs, out, { t: 'fortWear', island: isl.id, side: side, wear: isl.wear, of: isl.wearMax });
    if (isl.wear >= isl.wearMax - 1e-9) raze(rs, isl, side, by, 'wear', out);
  }
  /** the fight that just started (attacker att v defender id defId at point p, a gate storm when gate) wears the fort it is fought
   *  at — once per engagement: the same attacker on the same defender again within wear.gapMs is the same battle */
  function fightWear(rs, att, defId, p, gateIsl, out) {
    var W = rs.rt ? wearK() : null;
    if (!W) return;
    var same = att.engWith === defId && att.engT != null && rs.t - att.engT <= (W.gapMs || 0);
    att.engWith = defId; att.engT = rs.t;
    if (same) return;
    if (gateIsl) return wearFort(rs, gateIsl, att.side, W.stormW || 1, att.id, out);
    var best = null, bd = Infinity;
    rs.islands.forEach(function (isl) { var d = dist(p, isl); if (!isl.rubble && d <= isl.r + (W.r || 0) && d < bd - 1e-9) { bd = d; best = isl; } });
    if (best) wearFort(rs, best, att.side, 1, att.id, out);
  }
  /** HP points a hit of weapon `by` takes from unit u (cannon damage reduced to FORTS.shelter % inside a standing fort) */
  function shotDmg(rs, by, u, src) {
    var pts = dmgPts(by, u.type);
    if (by === 'cannon') {
      // real time: CANNON.dmgRt (or MORTAR.dmgRt for a mortar / lobbed blast) overrides DAMAGE.cannon % for the figures it lists
      var DR = rs.rt && ((src === 'mortar' ? (K().MORTAR || {}).dmgRt : null) || (K().CANNON || {}).dmgRt);
      if (DR && DR[u.type] != null) pts = Math.max(1, Math.round(hpMax(u.type) * DR[u.type] / 100));
      var isl = islandAt(rs, u), F = K().FORTS || {};
      if (isl && !isl.rubble && F.shelter != null) pts = Math.max(1, Math.round(pts * F.shelter / 100));
    }
    // owner COMMANDER «защита от пуль повышенная»: cavalry / heavy / arquebusier shrug off more of a ranged hit (archer, arquebusier
    // and cannon all land here). COMMANDER-only (rs.cfg.bal); plain V9 / sims never set it, so the golden fixture is unchanged.
    var bm = rs.cfg && rs.cfg.bal && rs.cfg.bal.bulletArmor;
    if (bm && bm[u.type] != null) pts = Math.max(1, Math.round(pts * bm[u.type]));
    var BA = by === 'archer' && rs.cfg && rs.cfg.bal && rs.cfg.bal.archer;      // НАТИСК: arrows hit harder
    if (BA && BA.dmgMul) pts = Math.max(1, Math.round(pts * BA.dmgMul));
    var HT = u.hero && !u.rook && rs.cfg && rs.cfg.bal && rs.cfg.bal.heroes && rs.cfg.bal.heroes.takenMul;   // COMMANDER IV: the hero's armour
    if (HT) pts = Math.max(1, Math.round(pts * HT));
    var RT9 = u.rook && rs.cfg && rs.cfg.bal && rs.cfg.bal.rook && rs.cfg.bal.rook.takenMul;            // COMMANDER IV: the Rook's armour
    if (RT9) pts = Math.max(1, Math.round(pts * RT9));
    return pts;
  }
  /* HOLD FIRE (the UI's aiming): { kind:'aim', cannon: id, on } — while on, that cannon / archer never fires on its own (auto fire
   * or an attack order), only by { kind:'fire' }; it lets go by itself TIME.aimHoldMs after the hold or the last manual shot
   * (so it can never stay stuck). u.holdT = the battle ms the hold ends (null = not held). Event { t:'aim', id, on, untilT }. */
  function aimHoldMs() { var T = K().TIME || {}; return T.aimHoldMs != null ? T.aimHoldMs : 4000; }
  function heldFire(rs, w) { return !!w && w.holdT != null && w.holdT > (rs.t || 0); }
  function doAim(rs, w, on, out) {
    w.holdT = on ? (rs.t || 0) + aimHoldMs() : null;
    ev(rs, out, { t: 'aim', id: w.id, on: !!on, untilT: w.holdT });
  }
  function holdFire(rs, id, on) { var w = unit(rs, id); return apply(rs, { kind: 'aim', cannon: id, on: on !== false, side: w ? w.side : rs.side }).events; }
  function doFire(rs, side, cid, target, out, q, auto) {
    var c = unit(rs, cid), T = parseTarget(rs, target), so = shotOdds(rs, cid, T, q);
    var by = c.type === 'archer' ? 'archer' : c.type === 'grenadier' ? 'grenadier' : 'cannon';
    var r = RNG().hash32((rs.diceSeed ^ 0xCA77) >>> 0, rs.ply, rs.k++) % 100, hit = !so.blocked && r < so.p;
    if (!auto && heldFire(rs, c)) c.holdT = (rs.t || 0) + aimHoldMs();   // a manual shot while aiming: the hold restarts
    c.firedRound = rs.round; c.firedT = rs.t || 0;   // ADDENDUM 21: a shot keeps the order (persistent); a weapon that fired does not walk this turn
    var st = rs.stats[side];
    st.shots++;
    ev(rs, out, { t: 'fire', cannon: cid, weapon: by, target: target, d: Math.round(so.d), p: so.p, roll: r, hit: hit, q: so.q, curve: so.curve,
      blocked: so.blocked || null, auto: !!auto });
    // ADDENDUM 15/20: a fort on the line takes the ball (always), nothing beyond it is hit
    if (so.blocked) { st.blocked++; fortHit(rs, island(rs, so.blocked), side, cid, out, true); return; }
    if (!hit) return;
    st.hits++;
    if (by === 'archer') st.dmgArcher++; else st.dmgCannon++;
    var hpKeyS = by === 'archer' ? 'hpArcher' : 'hpCannon';
    if (T.kind === 'fort') { fortHit(rs, T.island, side, cid, out, false); return; }
    if (T.kind === 'struct') { structHit(rs, T.s, side, cid, 'cannon', (SK().dmg || {}).cannon || 20, out); return; }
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
    var before2 = u.hp, dmg = shotDmg(rs, by, u, c.type);
    u.hp = Math.max(0, u.hp - dmg);
    st[hpKeyS] += before2 - u.hp;
    var lost = u.hp <= 0 ? 1 : 0;
    st.kills += lost; st.cannonKills += lost; rs.stats[u.side].losses += lost; hero(rs, side, c.slot).kills += lost;
    ev(rs, out, { t: 'damage', target: u.id, by: by, hits: 1, dmg: before2 - u.hp, hp: u.hp, hpMax: hpMax(u.type), killed: u.hp <= 0,
      sheltered: dmg < dmgPts(by, u.type) });
    var at = pt(u.x, u.y), uid0 = u.id;
    if (u.hp <= 0) killUnit(rs, u, side, cid, out);
    if (by === 'cannon') splash(rs, side, c, at, uid0, out, c.type === 'mortar' ? (K().MORTAR || {}).splash : (K().CANNON || {}).splash, c.type);
  }
  /** ADDENDUM 30 AoE splash (SP { r, pct, edge }): a blast that also hits every OTHER enemy figure within r of the point for
   *  pct % of the HP a hit would take from that figure, scaled by a LINEAR distance falloff (full at the centre → SP.edge × pct at
   *  the edge r; edge absent = no falloff). src = the blast's source type (cannon / mortar / grenadier) for its dmgRt. Events
   *  damage { splash: true }. Used by cannon canister, the mortar shell and the grenadier's lobbed melee burst. */
  function splash(rs, side, c, at, exceptId, out, SP, src) {
    SP = SP || (K().CANNON || {}).splash;
    if (!SP || !(SP.r > 0) || !(SP.pct > 0)) return;
    var st = rs.stats[side], hit = rs.units.filter(function (v) { return v.side !== side && v.id !== exceptId && onField(v) && dist(v, at) <= SP.r; });
    if (!hit.length) return;
    // one summary event for the UI's burst ring, then a damage event { splash: true } per figure hit
    ev(rs, out, { t: 'splash', side: side, cannon: c.id, at: { x: at.x, y: at.y }, r: SP.r, pct: SP.pct, edge: SP.edge != null ? SP.edge : 1, src: src || c.type, ids: hit.map(function (v) { return v.id; }) });
    hit.forEach(function (v) {
      if (!unit(rs, v.id)) return;
      // linear distance falloff: factor 1 at the centre, SP.edge at distance r (edge absent → flat)
      var fo = SP.edge != null ? SP.edge + (1 - SP.edge) * Math.max(0, 1 - dist(v, at) / SP.r) : 1;
      var b = v.hp, d = Math.max(1, Math.round(shotDmg(rs, 'cannon', v, src) * SP.pct / 100 * fo));
      v.hp = Math.max(0, v.hp - d);
      st.hpCannon += b - v.hp;
      var lost = v.hp <= 0 ? 1 : 0;
      st.kills += lost; st.cannonKills += lost; rs.stats[v.side].losses += lost; hero(rs, side, c.slot).kills += lost;
      ev(rs, out, { t: 'damage', target: v.id, by: 'cannon', hits: 1, dmg: b - v.hp, hp: v.hp, hpMax: hpMax(v.type), killed: v.hp <= 0, splash: true });
      if (v.hp <= 0) killUnit(rs, v, side, c.id, out);
    });
  }
  // ===================== owner COMMANDER: commander spells / special forces (cfg.spells) =====================
  /** the spell table is an engine knob so a cast replays deterministically (no Math.random): K().SPELLS[id] =
   *  { id, cost, cdMs, r, dmg, sdmg, struct, knock, stall, single, reveal }. A point-cast is an AoE (dmg% of a cannon hit to each
   *  enemy figure in r; optional structure damage / knockback / order-stall), a single strike (the nearest enemy to the point),
   *  or a reveal (spy — the foe's figures + doctrines show for `reveal` ms). Elixir + cooldown are engine state. */
  function spellDef(id) { var SP = K().SPELLS; if (!SP) return null; for (var i = 0; i < SP.length; i++) if (SP[i].id === id) return SP[i]; return null; }
  function spellWhy(rs, input) {
    if (!rs.cfg.spells) return 'phase';
    if (rs.phase === 'deploy') return 'phase';
    if (input.side !== 'p1' && input.side !== 'p2') return 'input';
    var d = spellDef(input.id); if (!d) return 'unknown';
    if (!(typeof input.x === 'number' && typeof input.y === 'number' && isFinite(input.x) && isFinite(input.y))) return 'input';
    if (input.x < 0 || input.x > K().FIELD.w || input.y < 0 || input.y > K().FIELD.h) return 'zone';
    if (rs.elixir[input.side] < (d.cost || 0) - 1e-9) return 'elixir';
    if ((rs.spellCd[input.side] && rs.spellCd[input.side][d.id] || 0) > rs.t + 1e-9) return 'cooldown';
    return null;
  }
  /** deal pct% of a cannon hit to one figure (emit the damage event; kill if it falls) */
  function spellHurt(rs, side, v, pct, out) {
    var st = rs.stats[side], b = v.hp, dmg = Math.max(1, Math.round(shotDmg(rs, 'cannon', v) * pct / 100));
    v.hp = Math.max(0, v.hp - dmg);
    st.hpCannon += b - v.hp;
    var lost = v.hp <= 0 ? 1 : 0; st.kills += lost; rs.stats[v.side].losses += lost;
    ev(rs, out, { t: 'damage', target: v.id, by: 'cannon', hits: 1, dmg: b - v.hp, hp: v.hp, hpMax: hpMax(v.type), killed: v.hp <= 0, spell: true });
    if (v.hp <= 0) killUnit(rs, v, side, null, out);
  }
  /** a struct spell (earthquake / mega-cannon): nearby enemy structures within r take sdmg (the Ставка stays shielded while its towers stand) */
  function structHitNear(rs, side, at, r, sdmg, out) {
    var foe = other(side), ss = rs.structs && rs.structs[foe]; if (!ss) return;
    ['hq', 'L', 'R'].forEach(function (k) { var S = ss[k]; if (S && !S.down && dist(S, at) <= r) structHit(rs, S, side, null, 'cannon', sdmg || 10, out); });
  }
  function doSpell(rs, side, input, out) {
    var why = spellWhy(rs, input); if (why) { ev(rs, out, { t: 'reject', why: why, input: 'spell' }); return; }
    var d = spellDef(input.id), at = pt(input.x, input.y), W = K().FIELD.w, H = K().FIELD.h;
    rs.elixir[side] = Math.max(0, Math.round((rs.elixir[side] - (d.cost || 0)) * 1000) / 1000);
    rs.spellCd[side][d.id] = rs.t + (d.cdMs || 0);
    var foes = rs.units.filter(function (v) { return v.side !== side && onField(v); });
    if (d.single) {
      // a strike (ninja): the single nearest enemy figure to the point
      var best = null, bd = Infinity;
      foes.forEach(function (v) { var dd = dist(v, at); if (dd < bd) { bd = dd; best = v; } });
      ev(rs, out, { t: 'spell', side: side, id: d.id, at: { x: at.x, y: at.y }, r: d.r || 40, single: true, ids: best ? [best.id] : [] });
      if (best) spellHurt(rs, side, best, d.dmg || 100, out);
    } else if (d.reveal) {
      // a reveal (spy): the enemy's doctrines + figures show for d.reveal ms (UI reads rs.spy)
      rs.spy[side] = rs.t + d.reveal;
      ev(rs, out, { t: 'spy', side: side, until: rs.spy[side], at: { x: at.x, y: at.y } });
    } else {
      var inR = foes.filter(function (v) { return dist(v, at) <= d.r; });
      ev(rs, out, { t: 'spell', side: side, id: d.id, at: { x: at.x, y: at.y }, r: d.r, ids: inR.map(function (v) { return v.id; }), struct: !!d.struct });
      inR.forEach(function (v) {
        if (!unit(rs, v.id)) return;
        if (d.knock) {
          var dx = v.x - at.x, dy = v.y - at.y, m = Math.sqrt(dx * dx + dy * dy) || 1;
          v.x = clamp(Math.round(v.x + dx / m * d.knock), 5, W - 5);
          v.y = clamp(Math.round(v.y + dy / m * d.knock), 5, H - 5);
          ev(rs, out, { t: 'knock', id: v.id, to: { x: v.x, y: v.y } });
        }
        if (d.stall && v.order) { v.order = null; ev(rs, out, { t: 'order', id: v.id, order: null, why: 'spell' }); }
        if (d.dmg) spellHurt(rs, side, v, d.dmg, out);
      });
      if (d.struct) structHitNear(rs, side, at, d.r, d.sdmg || 12, out);
    }
    if (!rs.over) wipeCheck(rs, out);
  }
  /** a unit at 0 hp leaves the field: the killer's bounty, then a cart offloads its passengers, a cannon is wrecked (its gunners
   *  walk on as infantry), anything else is removed (its gold drops as a sack) */
  function killUnit(rs, u, killer, by, out) {
    if (killer && v9on(rs) && (killer === 'p1' || killer === 'p2') && typeof by === 'string') {
      // V9: a kill from a forest the victim's side could not see into = an ambush (stats.ambush)
      var ku = unit(rs, by);
      if (ku && ku.side === killer && forestOf(rs, ku.x, ku.y) && !visible(rs, u.side, ku)) rs.stats[killer].ambush++;
    }
    if (killer) bounty(rs, killer, u.type, 1, u.id, out);
    if (rs.heroes && multiH(rs)) heroNote(rs, u);
    if (u.hero && rs.heroes) heroFell(rs, u, out);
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
    if (v9on(rs)) {                                    // V9: a kill pays gold into rs.res by victim type (V9.income.kill)
      var kg = (((V9K().income || {}).kill || {})[kind] || 0) * (n || 1);
      if (kg > 0) { var got = earn(rs, side, 'gold', kg, 'kill'); ev(rs, out, { t: 'bounty', side: side, gold: r3(got), kind: kind, n: n || 1, from: from, res: resOut(rs, side) }); }
      return;
    }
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
    var from = pt(u.x, u.y), sp = gunnerSpot(c, i, rs);
    u.type = 'gunner'; u.cannon = c.id; u.order = null; u.acted = true; u.x = sp.x; u.y = sp.y;
    c.gunners[i] = u.id;
    rs.stats[side].crews++;
    ev(rs, out, { t: 'crew', cannon: c.id, id: u.id, index: i, from: from, to: pt(u.x, u.y), side: side });
  }
  function freeSlot(rs, side, type) {
    var used = {};
    rs.units.forEach(function (u) { if (u.side === side) used[u.slot] = 1; });
    if (rs.heroes && multiH(rs)) { var HS = rs.stats[side].heroes; Object.keys(HS).forEach(function (k) { if (HS[k].named) used[k] = 1; }); }   // a fallen named figure keeps his slot (his name stays his)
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
  /** the cell a card dropped on zone cell c lands on: c when free, else the nearest free zone cell (null: the zone is full) */
  function buyCell(rs, side, c) { return occupant(rs, side, c) ? nearestFree(rs, side, c) : c; }
  function doBuy(rs, side, type, wing, pay, out, input) {
    var X = K(), cost = priceOf(type, pay), st = rs.stats[side];
    if (pay === 'elixir') { rs.elixir[side] -= cost; st.elixirSpent += cost; st.elixirBuys++; }
    else {
      rs.purse[side] -= cost; st.spent += cost;
      if (st.firstLootBuyRound == null && st.spent > X.GOLD.start + (side === 'p2' ? X.GOLD.P2_BONUS || 0 : 0)) st.firstLootBuyRound = rs.round;
    }
    st.buys[type]++;
    if (st.firstBuyRound == null) st.firstBuyRound = rs.round;
    var p = input && input.x != null ? buyCell(rs, side, snapCell(side, input.x, input.y, rs)) :
      type === 'cannon' ? spawnPoint(rs, side, X.EMPLACE.concat(X.SPAWN)) : spawnPoint(rs, side, X.SPAWN);
    // ADDENDUM 22: a card dropped at (x, y) takes the lane of its cell; otherwise the given wing or the spawn point's lane
    var w = input && input.x != null ? laneOf(p.x) : WINGS.indexOf(wing) >= 0 ? wing : laneOf(p.x);    // ADDENDUM 21: a bought unit marches up the lane it spawns on
    var uid = rs.nextUid++;
    var hp = hpMax(type);
    var u = dressUnit(rs, mkUnit(rs, { id: side + ':' + LETTER[type] + uid, type: type, wing: w, slot: freeSlot(rs, side, type), x: p.x, y: p.y,
      hp: hp, spawnRound: rs.round }, side, uid));
    rs.units.push(u);
    var h = hero(rs, side, u.slot); h.routed = false;
    // design21 V2 squad cards (SQUAD[type] = figures per buy, real time): the extra figures take the nearest free zone cells and
    // join the same lane; per-type / unit caps bound the squad (at least the first figure always comes)
    var squad = [], room = squadRoom(rs, side, type);   // (the first figure is already counted)
    for (var si = 1; si < squadN(rs, type) && room > 0; si++, room--) {
      var c2 = p && nearestFree(rs, side, p);
      if (!c2) break;
      var uid2 = rs.nextUid++;
      var u2 = dressUnit(rs, mkUnit(rs, { id: side + ':' + LETTER[type] + uid2, type: type, wing: w, slot: freeSlot(rs, side, type), x: c2.x, y: c2.y,
        hp: hp, spawnRound: rs.round }, side, uid2));
      rs.units.push(u2); hero(rs, side, u2.slot).routed = false; squad.push(u2.id);
    }
    var gunners = [];
    if (type === 'cannon') {
      for (var i = 0; i < X.GUNNER.per; i++) {
        var gid = rs.nextUid++, sp = gunnerSpot(u, i, rs);
        var g = dressUnit(rs, mkUnit(rs, { id: side + ':G' + gid, type: 'gunner', wing: w, slot: freeSlot(rs, side, 'gunner'), x: sp.x, y: sp.y,
          hp: hpMax('gunner'), spawnRound: rs.round, cannon: u.id }, side, gid));
        rs.units.push(g); u.gunners.push(g.id); gunners.push(g.id);
        hero(rs, side, g.slot).routed = false;
      }
    }
    ev(rs, out, { t: 'buy', side: side, unit: type, pay: pay, cost: cost, purse: rs.purse[side], elixir: rs.elixir[side], id: u.id,
      gunners: gunners, topUp: false, x: u.x, y: u.y, lane: u.wing, n: 1 + squad.length, ids: [u.id].concat(squad) });
  }
  /** figures per buy of a type (TREASURE_V8.SQUAD, real time only; 1 otherwise) */
  function squadN(rs, type) { var Q = K().SQUAD; return rs && rs.rt && Q && Q[type] > 1 ? Q[type] : 1; }
  /** figures a reinforcement WAVE of `type` lands: for a HELD side (the hand-deploy player) the full lineup count (TREASURE_V8.WAVE);
   *  for everyone else (the AI, and the AI-v-AI sims) it falls back to the squad size — so only the player's waves grow, sims hold */
  function waveN(rs, side, type) {
    // owner COMMANDER «тяжёлых по 2, конницы по 4»: rs.cfg.bal.wave sets the figures one deploy card lands (COMMANDER-only)
    var BW = rs && rs.rt && rs.cfg && rs.cfg.bal && rs.cfg.bal.wave;
    if (BW && BW[type] > 0) return BW[type] | 0;
    var W = K().WAVE; return (rs && rs.rt && holdSide(rs, side) && W && W[type] > squadN(rs, type)) ? (W[type] | 0) : squadN(rs, type);
  }
  /** the cost of one WAVE of `type` for `side`: the base COST scaled by waveN / squadN (figures-per-resource preserved — a bigger
   *  player wave costs proportionally more and charges proportionally slower), then CLAMPED to the resource cap so the card can
   *  always fill (e.g. 4 archers would be 12 elixir but the bar caps at 10 — the wave is reachable at a near-full bar). null if no COST. */
  function waveCost(rs, side, type) {
    var c = costOf(type); if (!c) return null;
    // НАТИСК: an explicit COMMANDER wave price (bal.waveCost[type]) — no clamp to the bar, so a horse wave really costs its price
    var BWC = rs && rs.rt && rs.cfg && rs.cfg.bal && rs.cfg.bal.waveCost;
    if (BWC && BWC[type] > 0) return { res: c.res, n: BWC[type] };
    var base = squadN(rs, type), wn = waveN(rs, side, type);
    if (wn <= base) return c;
    var n = Math.round(c.n * wn / base), cap = Math.floor(resCap(c.res));
    return { res: c.res, n: Math.min(n, Math.max(c.n, cap)) };
  }
  /** the figure caps: TREASURE_V8.CAPS, with the COMMANDER override (rs.cfg.bal.caps: more riders / heavies on the field) merged in */
  function capsOf(rs) {
    var C = K().CAPS, B = rs && rs.cfg && rs.cfg.bal && rs.cfg.bal.caps;
    if (!B) return C;
    if (rs._capsC) return rs._capsC;
    var m = { units: B.units != null ? B.units : C.units, cannons: B.cannons != null ? B.cannons : C.cannons, type: Object.assign({}, C.type || {}, B.type || {}) };
    Object.defineProperty(rs, '_capsC', { value: m, enumerable: false, configurable: true, writable: true });
    return m;
  }
  /** how many more own figures of `type` the caps allow (CAPS.type[type], CAPS.units over mobile figures) */
  function squadRoom(rs, side, type) {
    var X = K(), C = capsOf(rs), mine = unitsOf(rs, side), CT = C.type, r = C.units - mine.filter(mobile).length;
    if (CT && CT[type] != null) r = Math.min(r, CT[type] - mine.filter(function (u) { return u.type === type && onField(u); }).length);
    return r;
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
      if (isl && isl.owner === foe && !isl.rubble) { P.island = isl; P.terrain = isl.bonus; P.gate = true;
        var BT = rs.cfg.bal && rs.cfg.bal.terrain; if (BT && isl.id === 'big' && BT.big != null) P.terrain = BT.big; }   // НАТИСК: a softer castle
      else if (isl && isl.owner === foe) P.island = isl;            // rubble: open ground (no gate, no terrain), still the island
      // ADDENDUM 22: home ground — a defender near its own (standing) General fights with TERRAIN.home (the spawn zone is
      // where the reinforcements arrive; it keeps a beaten side in the match)
      if (rs.rt && !P.island && X.TERRAIN.home && dist(T.unit, rs.camps[foe]) <= (X.TERRAIN.homeR || 220)) {
        if (!rs.camps[foe].fallen) P.terrain += X.TERRAIN.home;
        else if (X.TERRAIN.homeFallen) P.terrain += X.TERRAIN.homeFallen;     // design21 §3: part of the home bonus survives the fall
      }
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
    // design21 V2 GRENADIER.ignoresFortTerrain: the fort-breaker ignores a fort's terrain (TERRAIN.big / small) when it attacks
    if (att.type === 'grenadier' && (X.GRENADIER || {}).ignoresFortTerrain && P.island && P.mainKind !== 'camp') P.terrain = 0;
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
    var X = K(), cap = P.gate ? (rs.cfg.bal && rs.cfg.bal.gateCap ? rs.cfg.bal.gateCap : X.CAP.gate) : X.CAP.open;
    var dUnits = (P.main && P.mainKind !== 'cannon' ? [P.main] : []).concat(P.joinD);
    var dFoot = 0;
    dUnits.forEach(function (u) { dFoot += footMen(u); });
    if (P.mainKind === 'guards') dFoot += P.island.guards[P.side];
    var open = !P.gate && T.kind === 'unit';
    var aUnits = [att].concat(P.joinA);
    var hasRiders = aUnits.some(function (u) { return u.type === 'horse'; });
    var spear = open && hasRiders && dFoot >= X.POWER.spearWall;
    // owner COMMANDER «копейщики контрят конницу»: even one squad of spearmen (the foot type) sets its spears against riders
    var SMO = rs.cfg && rs.cfg.bal && rs.cfg.bal.spearMainOnly;
    // НАТИСК: the wall forms only on the MAIN defender being a spearman struck from the FRONT (a flank / rear charge rides it down)
    if (SMO) spear = open && hasRiders && !!P.main && P.mainKind === 'unit' && P.main.type === 'foot' && flankEdge(rs, att, P) === 0;
    else if (!spear && open && hasRiders && rs.cfg && rs.cfg.bal && rs.cfg.bal.spearHold != null) spear = dUnits.some(function (u) { return u.type === 'foot'; });
    var riderOpen = open && !spear;
    var fa = 0; aUnits.forEach(function (u) { fa += power(u, riderOpen); });
    var fd = 0; dUnits.forEach(function (u) { fd += power(u, false); });
    if (P.mainKind === 'guards') fd += X.POWER.guard * P.island.guards[P.side];
    if (P.mainKind === 'camp') fd += X.POWER.general + (P.camp && P.camp.out && genCfg(rs) ? (P.camp.guard || 0) * (genCfg(rs).guardPow || 1) : 0);
    var rawA = fa, rawD = fd;
    fa = Math.min(cap, fa); fd = Math.min(cap, fd);
    // r2: joiners add at most JOIN_CAP of bonus over the side's own force (the leader; the defender's main unit / guards /
    // General) — a swarm helps, it cannot turn any fight into a sure thing
    if (X.JOIN_CAP != null) {
      var ownA = power(att, riderOpen), ownD = fd;
      P.joinD.forEach(function (u) { ownD -= power(u, false); });
      fa = joinCap(fa, ownA, X.JOIN_CAP); fd = joinCap(fd, ownD, X.JOIN_CAP);
    }
    // design21 V2 SPEAR.holdBonus: a defending spear wall (≥ POWER.spearWall foot) adds holdBonus to its total against riders
    var hb = spear ? ((X.SPEAR || {}).holdBonus || 0) : 0;
    // owner COMMANDER «копейщики против конницы»: a spear wall holds far harder (COMMANDER-only override; plain V9 keeps SPEAR.holdBonus)
    if (spear && rs.cfg && rs.cfg.bal && rs.cfg.bal.spearHold != null) hb = typeof rs.cfg.bal.spearHold === 'object' ? (braced(rs, P.main) ? rs.cfg.bal.spearHold.braced : rs.cfg.bal.spearHold.moving) : rs.cfg.bal.spearHold;
    return { Fa: fa, Fd: fd, bA: bonus(fa), bD: bonus(fd) + hb, spear: spear, spearHold: hb, open: open, riderOpen: riderOpen, rawA: rawA, rawD: rawD, cap: cap };
  }
  /** НАТИСК: is u a war elephant (bal.elephant: the horse of an army listed in elephant.armies)? */
  function u_eleph(rs, u) { var E = rs.cfg.bal && rs.cfg.bal.elephant; return !!(E && u && u.eleph); }
  // ---------------------------------------------------------------- COMMANDER IV heroes (bal.heroes; rs.heroes null otherwise)
  /** owner «герои — все, и реальные имена»: the starting army takes its roster names — the officers (Q the centre rider, N1/N2 the
   *  wing riders, B1/B2 the wing archers, R1/R2 the two Rooks) are heroes; the pawns P1–P8 go to the foot, then the arquebusiers */
  var NAME_ORDER = [['Q', 'H-CL'], ['N1', 'H-L'], ['N2', 'H-R'], ['B1', 'A-L'], ['B2', 'A-R'], ['R1', 'MK-C']];
  function nameArmy(rs, s) {
    var mine = rs.units.filter(function (u) { return u.side === s; }), by = {};
    mine.forEach(function (u) { by[u.id.slice(s.length + 1)] = u; });
    NAME_ORDER.forEach(function (p) { var u = by[p[1]]; if (u) { u.named = p[0]; u.hero = rs.cfg.armies[s]; u.heroRole = p[0].charAt(0); } });
    var r2 = mine.filter(function (u) { return u.type === 'shield' && !u.named; })[0];
    if (r2) { r2.named = 'R2'; r2.hero = rs.cfg.armies[s]; r2.heroRole = 'R'; }
    var pawns = mine.filter(function (u) { return u.type === 'foot' && !u.named; }).concat(mine.filter(function (u) { return u.type === 'grenadier' && !u.named; }));
    pawns.slice(0, 8).forEach(function (u, i) { u.named = 'P' + (i + 1); });
    mine.forEach(function (u) { if (u.hero) { u.hp = hpMaxU(rs, u); u.heroCd = 0; } });
  }
  /** multi heroes: the results' best-fighter card needs the REAL figure behind a stats slot, even after he fell */
  function heroNote(rs, u) {
    var h = hero(rs, u.side, u.slot);
    h.type = u.type; h.art = u.art || null; h.light = !!u.light; h.rook = !!u.rook; h.named = u.named || null;
  }
  function multiH(rs) { return !!(rs.cfg.bal && rs.cfg.bal.heroes && rs.cfg.bal.heroes.multi); }
  function heroOf(rs, side) { for (var i = 0; i < rs.units.length; i++) { var u = rs.units[i]; if (u.side === side && u.hero && onField(u) && alive(u)) return u; } return null; }
  /** a hero fights +heroes.power; own figures within aura.r of a living hero +aura.v */
  function heroPow(rs, u) {
    var H = rs.cfg.bal.heroes; if (!H || !u) return 0;
    if (u.hero) return H.power || 0;
    var A = H.aura; if (!A) return 0;
    if (H.multi) { for (var i = 0; i < rs.units.length; i++) { var o = rs.units[i]; if (o.hero && o.side === u.side && o !== u && onField(o) && alive(o) && dist(o, u) <= (A.r || 120)) return A.v || 0; } return 0; }
    var h = heroOf(rs, u.side);
    return h && dist(h, u) <= (A.r || 120) ? (A.v || 0) : 0;
  }
  function heroAbil(rs, side, h) {
    var H = rs.cfg.bal.heroes, R = H.multi && h && h.heroRole && H.role && H.role[h.heroRole];
    return R || (H.abil && H.abil[rs.cfg.armies[side]]) || { kind: 'cleave', r: 70, pct: 70 };
  }
  /** multi heroes: the ready hero of a side with the most foes in reach (the 'hero' input without an id) */
  function heroReady(rs, side) {
    var best = null, bn = 0;
    rs.units.forEach(function (u) {
      if (u.side !== side || !u.hero || !onField(u) || !alive(u) || (u.heroCd || 0) > rs.t + 1e-9) return;
      var n = heroTargets(rs, side, u, heroAbil(rs, side, u), null).length;
      if (!best || n > bn) { best = u; bn = n; }
    });
    return best;
  }
  function heroWhy(rs, input) {
    if (!rs.heroes) return 'phase';
    if (rs.phase === 'deploy') return 'phase';
    if (input.side !== 'p1' && input.side !== 'p2') return 'input';
    if (input.x != null && !(typeof input.x === 'number' && isFinite(input.x) && typeof input.y === 'number' && isFinite(input.y))) return 'input';
    if (!heroOf(rs, input.side)) return 'unknown';
    if (multiH(rs)) return heroReady(rs, input.side) ? null : 'cooldown';
    if (rs.heroes[input.side].cdT > rs.t + 1e-9) return 'cooldown';
    return null;
  }
  /** the foes a cast would strike (and the unit direction for a pierce) */
  function heroTargets(rs, side, h, A, aim) {
    var foes = rs.units.filter(function (o) { return o.side !== side && onField(o) && alive(o) && mobile(o); });
    if (A.kind === 'volley') return foes.filter(function (o) { return dist(o, h) <= (A.r || 260); }).sort(function (a, b) { return dist(a, h) - dist(b, h) || a.uid - b.uid; }).slice(0, A.n || 3);
    if (A.kind !== 'pierce') return foes.filter(function (o) { return dist(o, h) <= (A.r || 70); });
    var tx = aim ? aim.x : null, ty = aim ? aim.y : null;
    if (tx == null) {   // no aim: the nearest foe
      var best = null; foes.forEach(function (o) { if (!best || dist(o, h) < dist(best, h)) best = o; });
      if (!best) return []; tx = best.x; ty = best.y;
    }
    var dx = tx - h.x, dy = ty - h.y, L = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / L, uy = dy / L, len = A.len || 220;
    var hit = foes.map(function (o) { var px = o.x - h.x, py = o.y - h.y, t = px * ux + py * uy, off = Math.abs(px * uy - py * ux); return { o: o, t: t, off: off }; })
      .filter(function (e) { return e.t >= -10 && e.t <= len && e.off <= 34; }).sort(function (a, b) { return a.t - b.t || a.o.uid - b.o.uid; })
      .slice(0, A.n || 3).map(function (e) { return e.o; });
    hit.ux = ux; hit.uy = uy; hit.len = len;
    return hit;
  }
  function heroCast(rs, side, input, out, hh) {
    var H = rs.cfg.bal.heroes, h = hh || (H.multi ? heroReady(rs, side) : heroOf(rs, side)); if (!h) return;
    var A = heroAbil(rs, side, h), hits = heroTargets(rs, side, h, A, input && input.x != null ? input : null), from = { x: h.x, y: h.y };
    if (H.multi) h.heroCd = rs.t + (H.cdMs || 25000); else rs.heroes[side].cdT = rs.t + (H.cdMs || 25000);
    rs.heroes[side].casts++;
    if (A.kind === 'pierce' && hits.ux != null) {   // Тонбокири: the hero dashes along the line and knocks the struck back
      var dl = hits.length ? Math.min(hits.len, dist(hits[hits.length - 1], h) + 30) : hits.len / 2;
      // V89 (heroes.dashLeash): a hero whose lane holds / falls back dashes at most this far (no lone ride into three foes)
      var fl9 = H.dashLeash && rs.flank && rs.flank[side] && rs.flank[side][laneOfUnit(h)];
      if (fl9 && (fl9.cmd === 'hold' || fl9.cmd === 'retreat')) dl = Math.min(dl, H.dashLeash);
      var to = clampDest({ x: h.x + hits.ux * dl, y: h.y + hits.uy * dl });
      if (!forbiddenAt(rs, side, to)) { h.x = to.x; h.y = to.y; h.wing = laneOf(h.x); }
    }
    ev(rs, out, { t: 'heroCast', side: side, id: h.id, army: h.hero, named: h.named || null, kind: A.kind, x: from.x, y: from.y, tx: h.x, ty: h.y, r: A.r || A.len || 70, n: hits.length });
    hits.forEach(function (o) {
      var b = o.hp, d = Math.max(1, Math.round(hpMax(o.type) * (A.pct || 50) / 100));
      o.hp = Math.max(0, o.hp - d);
      ev(rs, out, { t: 'damage', target: o.id, by: h.id, hits: 1, dmg: b - o.hp, hp: o.hp, hpMax: hpMaxU(rs, o), killed: o.hp <= 0, hero: true });
      if (o.hp <= 0) { rs.stats[side].kills++; rs.stats[o.side].losses++; killUnit(rs, o, side, h.id, out); return; }
      if (A.knock && hits.ux != null) { var kp = clampDest({ x: o.x + hits.ux * A.knock, y: o.y + hits.uy * A.knock }); if (!forbiddenAt(rs, o.side, kp)) { o.x = kp.x; o.y = kp.y; } }
      if (A.stallMs) { o.actT = Math.max(o.actT || 0, rs.t + A.stallMs); o.acted = true; }
    });
  }
  function heroFell(rs, u, out) {
    var H = rs.cfg.bal.heroes, foe = other(u.side);
    if (H.multi) {   // no revive: the fallen officer is gone; his foe scores fallPts
      rs.stats[foe].heroPts = (rs.stats[foe].heroPts || 0) + (H.fallPts || 4);
      ev(rs, out, { t: 'heroFall', side: u.side, id: u.id, army: u.hero, named: u.named || null, pts: H.fallPts || 4, reviveT: null });
      return;
    }
    rs.heroes[u.side].deadT = rs.t;
    rs.stats[foe].heroPts = (rs.stats[foe].heroPts || 0) + (H.fallPts || 8);
    ev(rs, out, { t: 'heroFall', side: u.side, id: u.id, army: u.hero, pts: H.fallPts || 8, reviveT: rs.t + (H.reviveMs || 35000) });
  }
  function heroStep(rs, out) {
    var H = rs.cfg.bal.heroes;
    if (H.multi) {   // every living hero casts his role skill on his own cooldown once ≥ aiCastN foes are in reach (uid order)
      rs.units.slice().forEach(function (u) {
        if (!u.hero || !onField(u) || !alive(u) || rs.over) return;
        // V89 judge «герои доживают до развязки» (heroes.flee): a badly hurt officer falls back to his Ставка, heals, and returns
        // to his lane's front — no cast while he heals
        if (H.flee && heroFlee(rs, u, H.flee, out)) return;
        if ((u.heroCd || 0) > rs.t || !(rs.heroes[u.side] || {}).auto) return;
        var A = heroAbil(rs, u.side, u);
        if (heroTargets(rs, u.side, u, A, null).length >= (A.kind === 'volley' ? 2 : (H.aiCastN || 3))) heroCast(rs, u.side, null, out, u);
      });
      return;
    }
    SIDES.forEach(function (s) {
      var st = rs.heroes[s];
      if (st.deadT != null && rs.t - st.deadT >= (H.reviveMs || 35000)) {   // the hero rides back in at his Ставка
        st.deadT = null;
        var hq = rs.structs && rs.structs[s] && rs.structs[s].hq, p = hq ? { x: hq.x, y: hq.y + (s === 'p1' ? 50 : -50) } : { x: 300, y: s === 'p1' ? 60 : K().FIELD.h - 60 };
        var uid = rs.nextUid++, row = { id: s + ':HH' + uid, key: 'HH' + uid, type: 'horse', wing: laneOf(p.x), slot: freeSlot(rs, s, 'horse'), x: p.x, y: p.y };
        var u = dressUnit(rs, mkUnit(rs, row, s, uid)); u.hero = rs.cfg.armies[s]; u.hp = hpMaxU(rs, u); u.group = null;
        rs.units.push(u);
        if (rs.cfg.bal.rally) u.order = { kind: 'move', to: pushOut(rs, s, clampDest(pt(u.x, my(s, Math.round(laneFront(rs, s, u.wing) - 40))))), amove: true };
        ev(rs, out, { t: 'heroBack', side: s, id: u.id, army: u.hero, x: u.x, y: u.y });
        return;
      }
      if (st.deadT != null) return;
      var h = heroOf(rs, s); if (!h) return;
      // a badly hurt hero rides back to his Ставка (heroes.fleeFrac of his HP) and heals there (heroes.healPerS % a second) — he is
      // too precious to die in the first clash; healed to heroes.backFrac he rides to the front again
      var hq = rs.structs && rs.structs[s] && rs.structs[s].hq, mx = hpMaxU(rs, h);
      if (hq && H.fleeFrac) {
        var home = { x: hq.x, y: hq.y + (s === 'p1' ? 60 : -60) };
        if (!h.heal && h.hp < mx * H.fleeFrac) { h.heal = true; h.order = { kind: 'move', to: clampDest(home), recoil: true }; ev(rs, out, { t: 'heroHeal', side: s, id: h.id }); }
        if (h.heal) {
          if (dist(h, home) <= 90) h.hp = Math.min(mx, h.hp + mx * (H.healPerS || 4) / 100 * TM().stepMs / 1000);
          else if (!(h.order && h.order.recoil)) h.order = { kind: 'move', to: clampDest(home), recoil: true };
          if (h.hp >= mx * (H.backFrac || 0.8)) { h.heal = false; h.order = rs.cfg.bal.rally ? { kind: 'move', to: pushOut(rs, s, clampDest(pt(h.x, my(s, Math.round(laneFront(rs, s, laneOf(h.x)) - 40))))), amove: true } : null; }
          return;
        }
      }
      // the AI casts when ≥ aiCastN foes are in reach (the player's hero too while st.auto — the UI may switch it off)
      if (st.cdT > rs.t || !st.auto) return;
      if (heroTargets(rs, s, h, heroAbil(rs, s), null).length >= (H.aiCastN || 3)) heroCast(rs, s, null, out);
    });
  }
  /** V89 (heroes.flee { frac, healPerS, backFrac }): one multi-hero's fall-back-and-heal; true while he is healing */
  function heroFlee(rs, h, F, out) {
    var s = h.side, hq = rs.structs && rs.structs[s] && rs.structs[s].hq;
    if (!hq || hq.down) return false;
    var mx = hpMaxU(rs, h), home = clampDest({ x: hq.x + (((h.uid || 0) % 3) - 1) * 50, y: hq.y + (s === 'p1' ? 60 : -60) });
    if (!h.heal && h.hp < mx * (F.frac || 0.35)) {
      h.heal = true; delete h.hpost; h.order = { kind: 'move', to: home, recoil: true };
      ev(rs, out, { t: 'heroHeal', side: s, id: h.id, named: h.named || null });
    }
    if (!h.heal) return false;
    if (dist(h, home) <= 90) h.hp = Math.min(mx, h.hp + mx * (F.healPerS || 3) / 100 * TM().stepMs / 1000);
    else if (!(h.order && h.order.recoil)) h.order = { kind: 'move', to: home, recoil: true };
    if (h.hp >= mx * (F.backFrac || 0.8)) {
      h.heal = false; delete h.hpost;
      h.order = rs.cfg.bal.rally ? { kind: 'move', to: pushOut(rs, s, clampDest(pt(h.x, my(s, Math.round(laneFront(rs, s, laneOf(h.x)) - 40))))), amove: true } : null;
      return false;
    }
    return true;
  }
  /** НАТИСК: a spearman is BRACED when it has not moved for bal.bracedMs or stands in a frozen formation (its order.form) */
  function braced(rs, u) {
    if (!u) return false;
    if (u.order && u.order.form) return true;
    return u.movedT == null || (rs.t || 0) - u.movedT >= (rs.cfg.bal.bracedMs || 1000);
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
  function riderEdge(att, P, open, spear, rs) {
    if (!att || att.type !== 'horse' || !open || (P.mainKind !== 'unit' && P.mainKind !== 'cannon') || !P.main) return 0;
    if (spear && (K().SPEAR || {}).cancelsRiderEdge) return 0;     // design21 §3: a spear wall cancels the rider's edge too
    // owner COMMANDER «конница сильнее всех, кроме копий»: a COMMANDER-only bump to the cavalry edge (plain V9 keeps RIDER_VS_*).
    var B = rs && rs.cfg && rs.cfg.bal;
    // design21 V2 RIDER_VS_SHOOTER: riders ride down gunners and guns
    if (P.mainKind === 'cannon' || P.main.type === 'gunner') return (B && B.riderVsShooter != null) ? B.riderVsShooter : (K().RIDER_VS_SHOOTER || 0);
    if (B && B.spearMainOnly && ['grenadier', 'archer', 'mortar', 'skirmisher'].indexOf(P.main.type) >= 0) return B.riderVsShooter || 0;   // НАТИСК: riders ride down every shooter
    if (P.main.type === 'grenadier') return K().RIDER_VS_GRENADIER || 0;
    return (P.main.type === 'foot' || P.main.type === 'archer') ? ((B && B.riderVsFoot != null) ? B.riderVsFoot : (K().RIDER_VS_FOOT || 0)) : 0;
  }
  /** ADDENDUM 30: a skirmisher leading a melee adds SKIRMISHER.vsEdge to its d20 total when the main defender is a tank / gun
   *  (SKIRMISHER.vs = shield / cannon / mortar / gunner) — it flanks the slow heavies */
  function skirmEdge(att, P) {
    if (!att || att.type !== 'skirmisher') return 0;
    var S = K().SKIRMISHER || {}, vs = S.vs || [];
    var mt = P.mainKind === 'cannon' ? 'cannon' : (P.main && P.main.type);
    return mt && vs.indexOf(mt) >= 0 ? (S.vsEdge || 0) : 0;
  }
  /** owner COMMANDER «тяжёлый держит удар, вторым после конницы»: a heavy (warrior-monk / shield) main defender adds shieldGuard to
   *  its defence d20 (COMMANDER-only via rs.cfg.bal; plain V9 / sims return 0, so the golden fixture is unchanged) */
  function shieldGuard(rs, P) {
    var B = rs && rs.cfg && rs.cfg.bal;
    return (B && B.shieldGuard && P && P.main && P.main.type === 'shield') ? B.shieldGuard : 0;
  }
  /** owner COMMANDER «обходы флангов»: a blow into a figure's SIDE (+bal.flank.side) or REAR (+bal.flank.rear). A figure faces where
   *  it marches (its move point), else toward the enemy's edge (p1 up the board, p2 down). Pure dot products — no trig. */
  function flankEdge(rs, att, P) {
    var B = rs && rs.cfg && rs.cfg.bal && rs.cfg.bal.flank;
    if (!B || !att || P.mainKind !== 'unit' || !P.main) return 0;
    var d = P.main, fx = 0, fy = d.side === 'p1' ? 1 : -1;
    var o = d.order && d.order.kind === 'move' && d.order.to ? d.order.to : null;
    if (o) { var mx = o.x - d.x, my = o.y - d.y, ml = Math.sqrt(mx * mx + my * my); if (ml > 12) { fx = mx / ml; fy = my / ml; } }
    var ax = att.x - d.x, ay = att.y - d.y, al = Math.sqrt(ax * ax + ay * ay);
    if (!(al > 1)) return 0;
    var c = (ax * fx + ay * fy) / al;
    return c < (B.rearCos != null ? B.rearCos : -0.35) ? (B.rear || 0) : c < (B.sideCos != null ? B.sideCos : 0.45) ? (B.side || 0) : 0;
  }
  /** owner COMMANDER «заманивание в глубину»: an attacker fighting deep in the ENEMY half (past the middle by bal.depth.line) is
   *  far from its support — −bal.depth.deep on its d20. Lure them in: they fight at a loss, and near YOUR General's aura. */
  function depthEdge(rs, att) {
    var B = rs && rs.cfg && rs.cfg.bal && rs.cfg.bal.depth;
    if (!B || !att) return 0;
    var mid = ((K().FIELD || {}).h || 1000) / 2, L = B.line || 150;
    return (att.side === 'p1' ? att.y > mid + L : att.y < mid - L) ? -(B.deep || 0) : 0;
  }
  /** all the COMMANDER-only tactical d20 terms of a fight: { a: attacker add, d: defender add } (both 0 for plain V9) */
  function tacTerms(rs, att, P) {
    if (!(rs && rs.cfg && rs.cfg.bal)) return { a: 0, d: 0, flank: 0, depth: 0, auraA: 0, auraD: 0 };
    var fl = flankEdge(rs, att, P), dp = depthEdge(rs, att), aa = genAura(rs, att.side, att, false);
    var dpnt = P.mainKind === 'camp' ? P.camp : P.main, ad = dpnt ? genAura(rs, P.foe, dpnt, true) : 0;
    // owner COMMANDER: spearmen charging riders strike with the pike's reach (+bal.pikeVsRider)
    var pk = att.type === 'foot' && P.mainKind === 'unit' && P.main && P.main.type === 'horse' ? (rs.cfg.bal.pikeVsRider || 0) : 0;
    var pal = P.mainKind === 'unit' && P.main ? palisadeEdge(rs, att, P.main) : 0;
    // НАТИСК breakthrough: a side that broke the enemy in a lane strikes +atk there for a few seconds
    var BKs = rs.brk && rs.brk[att.side], BR = rs.cfg.bal.rout && rs.cfg.bal.rout.breakthrough;
    if (BKs && BR && BKs[laneOf(att.x)] > (rs.t || 0)) pk += BR.atk || 0;
    // НАТИСК: heavies (shield / arquebusier) attacking a foot / archer / skirmisher / gunner main get +bal.heavyVsFoot
    if (rs.cfg.bal.heavyVsFoot && (att.type === 'shield' || att.type === 'grenadier') && P.mainKind === 'unit' && P.main && ['foot', 'archer', 'skirmisher', 'gunner'].indexOf(P.main.type) >= 0) pk += rs.cfg.bal.heavyVsFoot;
    // COMMANDER II «баланс героя и строя»: a figure shoulder to shoulder with ≥ cohesion.n own figures fights +cohesion.bonus
    // (ranks hold); a lone veteran with nobody joining his fight adds his rank (≤ hero.max) — the heroic duel still pays
    var dm = P.mainKind === 'unit' ? P.main : null;
    var coA = cohesionEdge(rs, att), coD = dm ? cohesionEdge(rs, dm) : 0;
    var hA = heroEdge(rs, att, P.joinA), hD = dm ? heroEdge(rs, dm, P.joinD) : 0;
    if (rs.cfg.bal.heroes) { hA += heroPow(rs, att); if (dm) hD += heroPow(rs, dm); }   // COMMANDER IV: the hero's power + his aura
    var RKP = rs.cfg.bal.rook && rs.cfg.bal.rook.power;   // COMMANDER IV: the Rook tank's weight in the clash
    if (RKP) { if (att.rook) hA += RKP; if (dm && dm.rook) hD += RKP; }
    return { a: fl + dp + aa + pk + coA + hA, d: ad + pal + coD + hD, flank: fl, depth: dp, auraA: aa, auraD: ad, pike: pk, palisade: pal,
      cohA: coA, cohD: coD, heroA: hA, heroD: hD };
  }
  function cohesionEdge(rs, u) {
    var C = rs.cfg.bal.cohesion; if (!C || !u || !mobile(u)) return 0;
    var R = C.r || 60, n = 0;
    rs.units.forEach(function (o) { if (o !== u && o.side === u.side && onField(o) && alive(o) && mobile(o) && dist(o, u) <= R) n++; });
    return n >= (C.n || 2) ? (C.bonus || 1) : 0;
  }
  function heroEdge(rs, u, joiners) {
    var H = rs.cfg.bal.hero; if (!H || !u || (joiners && joiners.length)) return 0;
    return Math.min(H.max || 2, rankOf(u.wins));
  }
  function preview(rs, attackerId, target) {
    var att = unit(rs, attackerId), T = parseTarget(rs, target);
    if (!att || !T || !mobile(att) || !attackTargetOk(rs, att.side, T)) return null;
    if (T.kind === 'struct') {
      // STAGE B: a structure does not fight back (its tower gun shoots on its own): every strike lands
      var stp = structFace(T.s), sw = simWalk(rs, att, stp, { tp: stp, targetId: target, budget: previewBudget(rs, att) });
      var sL = pathLen(pathFrom(rs, att, stp)) - K().CONTACT;
      return { struct: true, walkIn: false, aF: power(att, false), dF: 0, aB: 0, dB: 0, terrain: 0, spear: false, riderBonus: 0, joinA: [], joinD: [],
        win: 1, clash: 0, lose: 0, hitsDef: 1, hitsAtt: 0, dmg: structDmg(att), hp: T.s.hp, reachable: sw.stop === 'arrive', turns: turnsFor(att, sL), secs: secsFor(att, sL), gate: false };
    }
    var g = greedyMarks(rs, attackerId);
    var P = participants(rs, att, T, g.acted, g.helped);
    var tp = P.tp, w = simWalk(rs, att, tp, rs.rt ? { tp: tp, targetId: target, budget: previewBudget(rs, att) } : { tp: tp, targetId: target });
    var L = pathLen(pathFrom(rs, att, tp)) - K().CONTACT;
    if (P.walkIn) return { walkIn: true, aF: 0, dF: 0, aB: 0, dB: 0, terrain: 0, spear: false, riderBonus: 0, joinA: [], joinD: [], win: 1, clash: 0, lose: 0, hitsDef: 0, hitsAtt: 0, reachable: w.stop === 'arrive', turns: turnsFor(att, L) };
    var f = forces(rs, att, T, P), rvf = riderEdge(att, P, f.open, f.spear, rs), mA = moraleFight(rs, att.side), mD = P.mainKind === 'guards' ? 0 : moraleFight(rs, P.foe);
    var tt = tacTerms(rs, att, P), aB = f.bA + rvf + tt.a;
    var o = odds(aB + mA, f.bD + P.terrain + mD + shieldGuard(rs, P) + tt.d);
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
        // owner COMMANDER «генерал окружён гвардией»: each hit fells a guardsman first; only then is the General himself hurt
        if (cp.out && cp.guard > 0 && hits > 0) {
          var gk = Math.min(cp.guard, hits); cp.guard -= gk; hits -= gk; foeSt.campHits += gk;
          ev(rs, out, { t: 'guardHit', side: side, n: gk, guard: cp.guard, by: att.id });
          if (hits <= 0) return res;
        }
        // ADDENDUM 22: in real time a melee hit takes FIGHT.general % of the General's HP (he is assaulted far more often)
        var FG2 = K().FIGHT || {};
        if (rs.rt && FG2.general) per = Math.max(1, Math.round(hpMax('general') * FG2.general / 100));
        var took = Math.min(hits, Math.max(0, Math.ceil(cp.hp / per - 1e-9)));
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
  /** НАТИСК: one melee hit's HP on a figure of `type` — bal.meleeDmg[type] % (else DAMAGE.melee), × the fight's counter
   *  multiplier HIT_MUL (bal.counterDmg; 1 outside a COMMANDER fight). Plain V9 = dmgPts('melee', type) unchanged. */
  var HIT_MUL = 1;
  function meleePer(rs, u) {
    var B = rs.cfg && rs.cfg.bal, type = u.type;
    if (!B) return dmgPts('melee', type);
    // COMMANDER IV: a hit takes a share of the PLAIN type HP from a hero / elephant (their bigger pool means more blows to fell)
    var hb = (u.hero || u.eleph || u.rook) ? hpMax(type) : hpMaxU(rs, u);
    var pc = B.meleeDmg && B.meleeDmg[type] != null ? hb * B.meleeDmg[type] / 100 : dmgPts('melee', type) * hb / hpMax(type);
    var sh = B.rout && u.shakenT > (rs.t || 0) ? (B.rout.takenMul || 1) : 1;
    if (u.hero && !u.rook && B.heroes && B.heroes.takenMul) sh *= B.heroes.takenMul;   // COMMANDER IV: the hero's armour
    if (u.rook && B.rook && B.rook.takenMul) sh *= B.rook.takenMul;          // COMMANDER IV: the Rook's armour
    return Math.max(1, Math.round(pc * HIT_MUL * sh));
  }
  /** НАТИСК: the counter multiplier on the HP the loser takes when `winType` beats `loseType` (bal.counterDmg) */
  function counterMul(rs, winType, loseType) {
    var C = rs.cfg && rs.cfg.bal && rs.cfg.bal.counterDmg, r = C && C[winType];
    return r && r[loseType] > 0 ? r[loseType] : 1;
  }
  /** НАТИСК: a figure's full HP — a hero / elephant scales it (bal.hero.hpMul, bal.elephant.hpMul); hpMax(type) otherwise */
  function hpMaxU(rs, u) {
    var h = hpMax(u.type), B = rs && rs.cfg && rs.cfg.bal;
    if (!B || !u) return h;
    if (u.hero && !u.rook && B.heroes) h = Math.round(h * (B.heroes.hpMul || 1));
    if (u.eleph && B.elephant) h = Math.round(h * (B.elephant.hpMul || 1));
    if (u.rook && B.rook) h = Math.round(h * (B.rook.hpMul || 1));
    return h;
  }
  function hitList(rs, list, hits, mainAt, res, killer, out) {
    for (var i = 0; i < list.length && hits > 0; i++) {
      var u = list[i];
      if (!unit(rs, u.id)) continue;
      // ADDENDUM 20: a hit takes DAMAGE.melee[type] % of the unit's full HP; the hits it needs to fall are spent on it first
      var per = rs.cfg.bal ? meleePer(rs, u) : dmgPts('melee', u.type);
      var h0 = u.hp, take2 = Math.min(hits, rs.cfg.bal ? Math.max(0, Math.ceil(u.hp / per - 1e-9)) : hitsToKill('melee', u.type, u.hp));
      u.hp = Math.max(0, u.hp - take2 * per); hits -= take2;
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
  function retreat(rs, u, out, far) {
    var X = K(), RD = far || X.RETREAT;
    if (!unit(rs, u.id) || !mobile(u) || islandAt(rs, u)) return;
    var from = pt(u.x, u.y), dy = u.side === 'p1' ? -RD : RD;
    var to = pt(u.x, clamp(u.y + dy, 0, X.FIELD.h));
    if (forbiddenAt(rs, u.side, to)) return;
    var samples = [from], n = Math.floor(RD / X.FIELD.sample);
    for (var i = 1; i <= n; i++) samples.push(pt(from.x, Math.round(from.y + (to.y - from.y) * i / n)));
    var fin = settle(rs, u, samples);
    u.x = fin.x; u.y = fin.y;
    if (fin.x !== from.x || fin.y !== from.y) ev(rs, out, { t: 'retreat', id: u.id, from: from, to: pt(u.x, u.y) });
  }
  /** НАТИСК morale (bal.rout): may this figure rout? (heroes, the General's guard, guns and a figure on its rout cooldown: no) */
  function routable(rs, u) {
    var R = rs.cfg.bal && rs.cfg.bal.rout;
    if (!R || !u || !unit(rs, u.id) || !mobile(u) || u.hero || u.rook || u.escort || islandAt(rs, u)) return false;
    return !(u.routT != null && (rs.t || 0) - u.routT < (R.cooldownMs || 6000));
  }
  /** a figure ROUTS: it falls back R.back toward home, shaken R.shakenMs (no strikes, takes ×takenMul), event 'rout'; the
   *  winner w follows up R.pursue. Three routs of one side within cascade.r in cascade.ms → every own hurt figure near breaks too
   *  and the other side gets a lane BREAKTHROUGH (+atk, event 'breakthrough'). Deterministic: no dice. */
  function routUnit(rs, u, w, out, chain) {
    var R = rs.cfg.bal.rout, t = rs.t || 0;
    u.routT = t; u.shakenT = t + (R.shakenMs || 2500); u.actT = Math.max(u.actT || 0, u.shakenT); u.acted = true;
    if (u.order && u.order.kind !== 'attack') u.order = null;
    retreat(rs, u, out, R.back || 160);
    ev(rs, out, { t: 'rout', id: u.id, side: u.side, by: w ? w.id : null, chain: !!chain });
    rs.stats[u.side].routs = (rs.stats[u.side].routs || 0) + 1;
    if (w && !chain && unit(rs, w.id) && mobile(w) && R.pursue && !nearestFoe(rs, w, K().CONTACT)) {
      var to = pt(w.x, clamp(w.y + (w.side === 'p1' ? R.pursue : -R.pursue), 0, K().FIELD.h));
      if (!forbiddenAt(rs, w.side, to) && !islandAt(rs, to)) { var f0 = pt(w.x, w.y); w.x = to.x; w.y = to.y; ev(rs, out, { t: 'move', id: w.id, from: f0, to: to, path: [f0, to], stop: 'pursue', auto: true }); }
    }
    if (chain) return;
    var C = R.cascade; if (!C) return;
    var L = rs.routLog || (rs.routLog = { p1: [], p2: [] }), mine = L[u.side];
    mine.push({ t: t, x: u.x, y: u.y });
    while (mine.length && t - mine[0].t > (C.ms || 5000)) mine.shift();
    var near = mine.filter(function (r) { return dist(r, u) <= (C.r || 150); });
    if (near.length < (C.n || 3)) return;
    L[u.side] = [];
    ev(rs, out, { t: 'cascade', side: u.side, x: u.x, y: u.y });
    rs.units.slice().forEach(function (o) {
      if (o.side === u.side && o !== u && dist(o, u) <= (C.r || 150) && o.hp < hpMaxU(rs, o) && routable(rs, o)) routUnit(rs, o, null, out, true);
    });
    var B = R.breakthrough, lane = laneOf(u.x), foe = other(u.side);
    if (B) {
      var BK = rs.brk || (rs.brk = { p1: {}, p2: {} });
      BK[foe][lane] = t + (B.ms || 5000);
      ev(rs, out, { t: 'breakthrough', side: foe, lane: lane, until: BK[foe][lane] });
    }
  }
  /** НАТИСК: the loser of a fight falls back — a ROUT (margin ≥ R.margin, HP < hpFrac, or struck in the flank) or the plain retreat */
  function loserBack(rs, u, w, m, flanked, out) {
    var R = rs.cfg.bal && rs.cfg.bal.rout;
    if (R && routable(rs, u) && (m >= (R.margin || 5) || u.hp < hpMaxU(rs, u) * (R.hpFrac || 0.45) || (R.flankAny && flanked))) return routUnit(rs, u, w, out);
    retreat(rs, u, out);
  }
  function capture(rs, isl, side, by, fought, out) {
    var foe = other(side), prev = isl.owner;
    isl.owner = side;
    if (prev === 'npc' && isl.guards[foe] > 0) {
      var g = isl.guards[foe]; isl.guards[foe] = 0;
      ev(rs, out, { t: 'surrender', island: isl.id, side: 'npc', guards: g });
    } else isl.guards[foe] = 0;
    if (isl.id === 'big') rs.castleChangedAt = rs.ply;
    isl.ownT = rs.t || 0;                              // FLANK.push: an attack pushes on once the fort has been held push.ms
    rs.stats[side].captures.island++;
    if (v9on(rs) && (side === 'p1' || side === 'p2') && prev !== side) {   // V9: taking a fort pays a gold bonus
      var CB = V9K().income.capture || {};
      earn(rs, side, 'gold', (isl.id === 'big' ? CB.big : CB.small) || 0, 'capture');
    }
    if (by) moment(rs, side, by.slot, 'island');
    ev(rs, out, { t: 'capture', island: isl.id, side: side, by: by ? by.id : null, fight: !!fought });
    isl.capture = null;
    flankCaptured(rs, isl, side, out);
  }
  var YARD6 = [[0, 0], [40, 0], [20, 35], [-20, 35], [-40, 0], [-20, -35], [20, -35]];
  function enter(rs, u, isl, out) {
    var y = isl.yards[u.side];
    u.x = y.x; u.y = y.y;
    // НАТИСК bal.yardSlots: entering figures spread over the yard ring instead of stacking on one point
    var YS = rs.cfg.bal && rs.cfg.bal.yardSlots;
    if (YS) {
      var n = rs.units.filter(function (o) { return o !== u && o.side === u.side && onField(o) && islandAt(rs, o) === isl; }).length % YARD6.length;
      var k = (YS.r || 40) / 40, px = Math.round(y.x + YARD6[n][0] * k), py = Math.round(y.y + YARD6[n][1] * k);
      if (dist(pt(px, py), isl) <= (isl.r || 60) - 10) { u.x = px; u.y = py; }
    }
    ev(rs, out, { t: 'enter', id: u.id, island: isl.id });
  }
  function resolveFight(rs, att, target, out) {
    var X = K(), side = att.side, T = parseTarget(rs, target);
    if (T && T.kind === 'struct') return strikeStruct(rs, att, T.s, out);
    var P = participants(rs, att, T, {}, {});
    att.acted = true;
    if (P.walkIn) {
      enter(rs, att, P.island, out);
      takeFort(rs, P.island, side, att, false, out);
      return;
    }
    var f = forces(rs, att, T, P);
    // ADDENDUM 19 morale: a side whose General fell adds MORALE.fight to its d20 total (in the totals below, attack or defence)
    var mA = moraleFight(rs, side), mD = P.mainKind === 'guards' ? 0 : moraleFight(rs, P.foe);
    var tt = tacTerms(rs, att, P);
    var rvf = riderEdge(att, P, f.open, f.spear, rs), ske = skirmEdge(att, P), aB = f.bA + rvf + ske + mA + tt.a;
    // НАТИСК charge impact (bal.charge.edge): a rider with a run-up (runD ≥ charge.r) and no fight in windowMs hits the FIRST
    // blow harder (0 into a braced frontal spear wall); a won charge lands extra hits; the rider then wheels back (recoil)
    var CE = 0, CHG = rs.cfg.bal && rs.cfg.bal.charge;
    if (CHG && CHG.edge && P.mainKind === 'unit' && P.main && (att.type === 'horse' || att.type === 'skirmisher' || att.hero)) {
      var fresh9 = (rs.t || 0) - (att.lastFT == null ? -1e9 : att.lastFT) > (CHG.windowMs || 4000);
      if (fresh9 && (att.runD || 0) >= (CHG.r || 160)) {
        CE = f.spear ? (CHG.edge.vsBraced || 0) : att.type === 'horse' ? (u_eleph(rs, att) ? (rs.cfg.bal.elephant.chargeEdge || CHG.edge.horse) : CHG.edge.horse || 0) : att.type === 'skirmisher' ? (CHG.edge.skirmisher || 0) : (CHG.edge.other || 0);
        if (CE && P.main.type === 'shield') CE += CHG.edge.vsHeavy || 0;
        if (CE && att.order && att.order.form) CE += CHG.wedge || 0;
      }
    }
    if (rs.cfg.bal) { att.lastFT = rs.t || 0; att.runD = 0; if (P.main && P.mainKind === 'unit') { P.main.lastFT = rs.t || 0; P.main.runD = 0; } }
    aB += CE;
    P.joinA.forEach(function (u) { u.acted = true; });
    P.joinD.forEach(function (u) { u.helped = true; });
    if (rs.rt) {
      // ADDENDUM 22: the attacker and its joiners fight again (the helpers help again) after FIGHT.periodMs
      var BF = rs.cfg.bal && rs.cfg.bal.fight;
      var until = rs.t + (BF && BF.periodMs ? BF.periodMs : ((K().FIGHT || {}).periodMs || 1200));
      att.actT = until; P.joinA.forEach(function (u) { u.actT = until; }); P.joinD.forEach(function (u) { u.helpT = until; });
    }
    var bDt = f.bD + P.terrain + mD + shieldGuard(rs, P) + tt.d, pw = odds(aB, bDt).win;
    var a = RNG().d20(rs.diceSeed, rs.ply, rs.k++), d = RNG().d20(rs.diceSeed, rs.ply, rs.k++);
    var res = resOf(a, d, aB, bDt);
    var winner = res > 0 ? 'att' : res < 0 ? 'def' : null, m = Math.abs(res);
    var hitsDef, hitsAtt;
    if (!winner) { hitsDef = 1; hitsAtt = 1; }
    else if (winner === 'att') { hitsDef = loserHits(m); hitsAtt = m <= X.HITS.narrow ? 1 : 0; }
    else { hitsAtt = loserHits(m); hitsDef = m <= X.HITS.narrow ? 1 : 0; }
    // ADDENDUM 22: in real time a fight deals at most FIGHT.hitsMax hits to a side (fights come every periodMs, not once a turn)
    var FG = X.FIGHT || {};
    if (rs.cfg.bal && rs.cfg.bal.fight && rs.cfg.bal.fight.hitsMax) FG = { hitsMax: rs.cfg.bal.fight.hitsMax };
    if (rs.rt && FG.hitsMax) { hitsDef = Math.min(hitsDef, FG.hitsMax + (CE > 0 && winner === 'att' ? (CHG.extraHits || 0) : 0)); hitsAtt = Math.min(hitsAtt, FG.hitsMax); }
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
      att: { side: side, main: att.id, units: aRows, raw: f.rawA, F: f.Fa, cap: f.cap, bonus: f.bA, riderBonus: rvf, skirmBonus: ske, morale: mA, terrain: 0, roll: a, total: a + aB },
      def: { side: defSide, main: defId, units: dRows, raw: f.rawD, F: f.Fd, cap: f.cap, bonus: f.bD, morale: mD, terrain: P.terrain, roll: d, total: d + bDt }
    };
    var fe = ev(rs, out, { t: 'fight', id: fid, att: att.id, def: defId, attSide: side, defSide: defSide, target: target,
      joinA: P.joinA.map(function (u) { return u.id; }), joinD: P.joinD.map(function (u) { return u.id; }), Fa: f.Fa, Fd: f.Fd, bA: f.bA,
      bD: f.bD, riderBonus: rvf, skirmBonus: ske, moraleA: mA, moraleD: mD, terrain: P.terrain, spear: f.spear, faces: [a, d], totals: { att: a + aB, def: d + bDt }, res: res, winner: winner, m: m,
      result: winner || 'clash', hitsAtt: hitsAtt, hitsDef: hitsDef, p: pw, men: totalMen, sides: sides,
      big: rs.fightN === 1 || (T.kind === 'gate' && T.island.id === 'big') || T.kind === 'camp' || totalMen >= 8,
      killedAtt: [], killedDef: [], defWiped: false, wrecked: false });
    stA.fights++; hero(rs, side, att.slot).fights++;
    if (defSide !== 'npc') rs.stats[P.foe].fights++;
    // owner, after Stage B (FORTS.wear): a new engagement at a fort wears it (a storm on its gate / its holders: stormW)
    if (P.mainKind !== 'camp') fightWear(rs, att, defId, P.main ? pt((att.x + P.main.x) / 2, (att.y + P.main.y) / 2) : pt(att.x, att.y),
      P.mainKind === 'guards' || (P.gate && P.island) ? P.island : null, out);
    if (winner === 'att') { stA.won++; hero(rs, side, att.slot).won++; att.wins = (att.wins || 0) + 1; if (defSide !== 'npc') rs.stats[P.foe].lost++; if (pw <= 0.3) moment(rs, side, att.slot, 'underdog'); }
    else if (winner === 'def') { stA.lost++; if (defSide !== 'npc') rs.stats[P.foe].won++; }
    else { stA.clashes++; if (defSide !== 'npc') rs.stats[P.foe].clashes++; }
    if (a === 20) moment(rs, side, att.slot, 'nat20');
    var mainUnit = P.main;
    var mT = P.mainKind === 'unit' && P.main ? P.main.type : P.mainKind === 'cannon' ? 'cannon' : null;
    if (rs.cfg.bal && winner === 'att' && mT) HIT_MUL = counterMul(rs, att.type, mT);
    // COMMANDER IV: a Rook (bal.rook) lands crushing blows — its hits × rook.dmgMul, attacking or defending
    var RKB = rs.cfg.bal && rs.cfg.bal.rook, rkA = RKB && att.rook ? RKB.dmgMul || 1 : 1, rkD = RKB && mainUnit && mainUnit.rook ? RKB.dmgMul || 1 : 1;
    HIT_MUL *= rkA;
    var rd = applyHits(rs, P.foe, P, false, att, hitsDef, att, out);
    HIT_MUL = (rs.cfg.bal && winner === 'def' && mT ? counterMul(rs, mT, att.type) : 1) * rkD;
    var ra = applyHits(rs, side, P, true, att, hitsAtt, att, out);
    HIT_MUL = 1;
    fe.killedDef = rd.killed; fe.killedAtt = ra.killed; fe.defWiped = rd.mainWiped; fe.wrecked = rd.wrecked;
    if (fe.big === false && (rd.killed.length || ra.killed.length)) fe.big = true;
    // ADDENDUM 30: the grenadier's lobbed anti-swarm burst — on a landed melee blow it splashes GRENADIER.splash around the
    // defender, felling the clustered figures beside it (falloff). The main defender is excluded (it took the direct hit).
    if (winner === 'att' && att.type === 'grenadier' && (K().GRENADIER || {}).splash && mainUnit && P.mainKind === 'unit')
      splash(rs, side, att, pt(mainUnit.x, mainUnit.y), mainUnit.id, out, (K().GRENADIER || {}).splash, 'grenadier');
    var attAlive = !!unit(rs, att.id);
    if (CE > 0) {
      ev(rs, out, { t: 'chargeImpact', id: att.id, side: side, target: defId, won: winner === 'att', edge: CE, x: att.x, y: att.y });
      rs.stats[side].charges = (rs.stats[side].charges || 0) + 1;
      // НАТИСК trample (bal.elephant.trample): a won elephant charge hurts the foes packed round its target
      var TRM = u_eleph(rs, att) && rs.cfg.bal.elephant.trample;
      if (TRM && winner === 'att' && mainUnit) rs.units.slice().forEach(function (o) {
        if (o.side === P.foe && o !== mainUnit && onField(o) && mobile(o) && dist(o, mainUnit) <= (TRM.r || 50)) {
          var d9 = Math.max(1, Math.round(hpMax(o.type) * (TRM.pct || 40) / 100)), h9 = o.hp; o.hp = Math.max(0, o.hp - d9);
          ev(rs, out, { t: 'damage', target: o.id, by: att.id, hits: 1, dmg: h9 - o.hp, hp: o.hp, hpMax: hpMaxU(rs, o), killed: o.hp <= 0, trample: true });
          if (o.hp <= 0) { rs.stats[side].kills++; rs.stats[o.side].losses++; killUnit(rs, o, side, att.id, out); }
        }
      });
    }
    // НАТИСК recoil: after a charge exchange the rider wheels back (charge.recoil.back) to run in again
    var RC = CHG && CHG.recoil;
    if (RC && CE > 0 && attAlive && mobile(att) && !islandAt(rs, att)) {
      var rb = pt(att.x, clamp(att.y + (side === 'p1' ? -(RC.back || 120) : (RC.back || 120)), 20, K().FIELD.h - 20));
      if (!forbiddenAt(rs, side, rb)) { att.order = { kind: 'move', to: rb, recoil: true }; att.actT = Math.max(att.actT || 0, (rs.t || 0) + (RC.waitMs || 1500)); ev(rs, out, { t: 'order', id: att.id, order: clone(att.order) }); }
    }
    // the losing main retreats (not guards, not the Camp, not inside an island)
    if (winner === 'def' && attAlive) { if (rs.cfg.bal) loserBack(rs, att, P.mainKind === 'unit' ? mainUnit : null, m, false, out); else retreat(rs, att, out); }
    if (winner === 'att' && mainUnit && P.mainKind === 'unit' && unit(rs, mainUnit.id)) { if (rs.cfg.bal) loserBack(rs, mainUnit, att, m, tt.flank > 0, out); else retreat(rs, mainUnit, out); }
    if (winner === 'att' && attAlive) {
      if (P.mainKind === 'unit' && rd.mainWiped && !rd.wrecked) {
        var from = pt(att.x, att.y);
        att.x = mainUnit.x; att.y = mainUnit.y;
        if (P.island && holders(rs, P.island, P.foe).length === 0) { enter(rs, att, P.island, out); takeFort(rs, P.island, side, att, true, out); }
        else if (forbiddenAt(rs, side, att)) { att.x = from.x; att.y = from.y; }
      } else if (P.mainKind === 'guards' && P.island.guards[side] <= 0) {
        enter(rs, att, P.island, out); takeFort(rs, P.island, side, att, true, out);
      } else if (P.mainKind === 'unit' && P.island && T.kind === 'gate' && holders(rs, P.island, P.foe).length === 0) {
        enter(rs, att, P.island, out); takeFort(rs, P.island, side, att, true, out);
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
  // ---------------------------------------------------------------- ADDENDUM 21: lanes, auto-march, persistent orders, groups
  /* At endTurn every own unit acts (BUDGET.enabled false: no per-turn move caps):
   *   1. FIRE — a weapon (archer / cannon) with an attack order on a target in range fires at it; an idle or holding weapon
   *      fires at its best target in range (autoShot; q = AIM.q). A weapon that fired does not walk this turn.
   *   2. MOVES (uid order) — an order is followed (move → hold HOLD.turns on arrival; attack → chase / close in to firing range;
   *      home → carry the gold home); a holding unit stands and fights an enemy in contact; an IDLE melee unit (or archer with
   *      nothing in range) charges the nearest enemy within its pace + CONTACT, else marches up its lane (marchTarget) with the
   *      existing attack walk (so it captures an empty fort / fights its holders / assaults the Camp when it arrives).
   *      A grouped unit walks at the pace of the slowest member of its group. Cannons without an order stay.
   *   3. FIGHTS — this turn's attack inputs, then the order / auto fights queued by the moves (unit order). Persistent attack
   *      orders survive the fight; they clear when the target is gone (→ auto-march).
   *   4. HOLD countdown — every holding unit that did not arrive this turn: hold − 1 (event hold); at 0 the order clears. */
  var LANE_FORT = { L: 'w', C: 'big', R: 'e' };
  /** the lane of an x: x < 200 → 'L', x > 400 → 'R', else 'C' (TREASURE_V8.LANES = { L: 100, C: 300, R: 500 }) */
  function laneOf(x) { return typeof x !== 'number' || !isFinite(x) ? 'C' : x < 200 ? 'L' : x > 400 ? 'R' : 'C'; }
  function laneOfUnit(u) { return WINGS.indexOf(u.wing) >= 0 ? u.wing : laneOf(u.x); }
  /** a move order that arrived and now holds its spot */
  function holding(u) { return !!(u && u.order && u.order.kind === 'move' && (u.order.hold != null || u.order.holdMs != null)); }
  /** holdLeft(u) (or holdLeft(rs, id)) → what is left of the hold: ms in real time (order.holdMs), own turns in the turn mode
   *  (order.hold); 0 when not holding */
  function holdLeft(a, b) {
    var u = b !== undefined ? (typeof b === 'string' ? unit(a, b) : b) : a;
    if (!holding(u)) return 0;
    if (u.order.forever) return Infinity;                            // V9: held until released
    return u.order.holdMs != null ? u.order.holdMs : u.order.hold;
  }
  function groupOf(rs, u) {
    if (!u.group) return [u];
    return rs.units.filter(function (o) { return o.side === u.side && o.group === u.group && onField(o) && mobile(o); });
  }
  /** this turn's walk budget: the unit's MOVE, or the slowest living member's of its group */
  function paceOf(rs, u) {
    var m = moveBudget(rs, u);
    var cmdr = !!(rs.cfg && rs.cfg.bal);
    // V14 COMMANDER «двигаются неправильно»: a gun (cannon / mortar) in a group no longer drags the whole group to its crawl
    if (u.group && mobile(u)) groupOf(rs, u).forEach(function (o) { if (!(cmdr && (o.type === 'cannon' || o.type === 'mortar'))) m = Math.min(m, moveBudget(rs, o)); });
    else if (u.wave && !u.order && mobile(u)) rs.units.forEach(function (o) {
      if (o.wave === u.wave && o.side === u.side && !o.order && onField(o)) m = Math.min(m, moveBudget(rs, o));
    });
    return m;
  }
  /** where an idle unit marches: its lane's fort ('gate:w' | 'gate:big' | 'gate:e') until the side holds it (or the unit is past
   *  it), then the enemy Camp; after the enemy General's fall the nearest enemy troop. null = nothing to march on */
  function marchTarget(rs, u) {
    if (flankOn(rs) && !u.order) { var fa = flankAction(rs, u); return fa && (fa.kind === 'march' || fa.kind === 'rally' || fa.kind === 'wait') ? fa.target || null : null; }
    var side = u.side, isl = island(rs, LANE_FORT[laneOfUnit(u)]);
    if (isl && isl.owner !== side && my(side, u.y) < isl.y + isl.r) return 'gate:' + isl.id;
    var foe = other(side), cp = rs.camps[foe];
    if (structOn(rs)) { var ls = laneStruct(rs, foe, laneOfUnit(u), u); if (ls) return ls.id; }   // STAGE B: the lane's tower / the Ставка
    else if (!cp.fallen) return 'camp:' + foe;
    var e = nearestFoe(rs, u, Infinity);
    return e ? e.id : null;
  }
  /* AUTO-MARCH WAVES (real time; knob AUTO.wave): an idle melee unit (not an archer / cannon / carrier) behind its side's rally
   * line (wave.y from the own edge, just short of the fort line) walks straight up to the line and WAITS there; a lane releases its
   * waiting units together (u.wave = 'w<n>', event { t:'wave', side, lane, ids }) once wave.frac of that lane's idle units behind
   * or at the line stand on it (at least min(wave.min, all of them)), or wave.waitMs after the first one arrived. A released wave
   * marches at its slowest member's pace (paceOf) until wave.span past the line or an order. Riders no longer outrun their lane. */
  function waveKnob(rs) { var W = (K().AUTO || {}).wave; return rs.rt && W && W.y > 0 ? W : null; }
  /** where an idle unit of a wave lane goes instead of its march: { wait: true } on the line, { x, y } behind it, null = march */
  function rallyPoint(rs, u) {
    if (rs.cfg.bal && rs.cfg.bal.noWaveWait) return null;      // НАТИСК: no waiting at the rally line — fresh troops go straight on
    var W = waveKnob(rs);
    if (!W || u.wave || !mobile(u) || u.type === 'archer' || carrying(u)) return null;
    var my0 = my(u.side, u.y);
    if (my0 > W.y + W.tol) return null;
    if (my0 >= W.y - W.tol) return { wait: true };
    return pt(u.x, my(u.side, W.y));
  }
  function waveMembers(rs, side, lane, W) {
    return rs.units.filter(function (u) {
      return u.side === side && onField(u) && mobile(u) && u.type !== 'archer' && !u.order && !carrying(u) && !u.wave &&
        laneOfUnit(u) === lane && my(side, u.y) <= W.y + W.tol;
    });
  }
  function updateWaves(rs, side, out) {
    var W = waveKnob(rs);
    if (!W || !rs.auto) return;
    rs.units.forEach(function (u) {
      // a storm's charge waves (flank layer) keep their id past the rally span: only an order or a new command clears them
      if (u.wave && u.side === side && (u.order || (my(side, u.y) > W.y + W.span && !(flankOn(rs) && rs.flank[side][laneOfUnit(u)] && rs.flank[side][laneOfUnit(u)].cmd === 'storm')))) u.wave = null;
    });
    var st = rs.wave || (rs.wave = { p1: {}, p2: {} });
    st = st[side] || (st[side] = {});
    WINGS.forEach(function (l) {
      var ws = st[l] || (st[l] = { since: null });
      // the flank layer: waves form only under «Атаковать» while the lane fort is still to take
      if (flankOn(rs) && (baseCmd(rs.flank[side][l].cmd) !== 'attack' || fortOurs(rs, side, laneFort(rs, l)))) { ws.since = null; return; }
      var mem = waveMembers(rs, side, l, W);
      var at = mem.filter(function (u) { return my(side, u.y) >= W.y - W.tol; });
      if (!at.length) { ws.since = null; return; }
      if (ws.since == null) ws.since = rs.t;
      var enough = at.length >= Math.min(W.min || 1, mem.length) && at.length >= Math.ceil((W.frac || 0) * mem.length - 1e-9);
      if (!enough && rs.t - ws.since < (W.waitMs || 0)) return;
      var id = 'w' + (rs.waveN = (rs.waveN || 0) + 1);
      at.forEach(function (u) { u.wave = id; });
      ws.since = null;
      ev(rs, out, { t: 'wave', side: side, lane: l, wave: id, ids: at.map(function (u) { return u.id; }) });
    });
  }
  function nearestFoe(rs, u, R) {
    var best = null, bd = Infinity, C = K().CONTACT;
    rs.units.forEach(function (e) {
      if (e.side === u.side || !onField(e)) return;
      var d = dist(u, e);
      if (d > C && !visible(rs, u.side, e)) return;                  // V9 fog: a hidden figure is fought only in contact
      if (d <= R && d < bd - 1e-9) { bd = d; best = e; }
    });
    return best;
  }
  /** the charge reach of an idle melee unit this turn */
  function aggroOf(rs, u) { var X = K(); return paceOf(rs, u) + X.CONTACT + ((X.AUTO || {}).aggro || 0); }
  /** owner V10 set6 «авто-атака в рамках близкого марша»: the auto-engage reach of a deployed PLAYER (held) unit — a whole close
   *  march (one planning window of travel) + contact, so a held unit peels off to strike any foe within a close march, not only
   *  one already at contact. Scaled by AUTO.engageK (≤ 1 keeps it short of the full preview radius). */
  function engageReach(rs, u) { var X = K(), A = X.AUTO || {}; return previewBudget(rs, u) * (A.engageK != null ? A.engageK : 1) + X.CONTACT + (A.aggro || 0); }
  /** can weapon w fire right now (fresh / crew / moved / reload)? */
  function canShootNow(rs, w) {
    if (!w || !weapon(w) || !onField(w) || fresh(rs, w)) return false;
    if (w.type === 'cannon' && (!crewed(rs, w) || (!rs.rt && w.movedRound === rs.round))) return false;
    return reloaded(rs, w);
  }
  function fortValue(rs, side, isl, A) {
    if (!isl || isl.rubble || isl.owner === side || isl.owner === 'npc') return 0;
    return (A.fort || 0) * (holders(rs, isl, isl.owner).length ? (A.fortHeld || 1) : 1);
  }
  /** autoShot(rs, w) → the best fire target of weapon w now ({ target, x, y, d, p, blocked, curve }) or null: value (AUTO.shot) ×
   *  hit chance × the share of the target's HP one hit takes; an enemy-held fort / a blocked line only when that fort is
   *  enemy-held; ties → the nearer target */
  /** the release quality of an automatic shot: AIM.q for a human side; for an AI side (cfg.ai[side] = level) the middle of
   *  that level's AI.aim range, so the level ladder holds when its weapons fire on their own between two AI plans */
  function autoQ(rs, side) {
    // design21 tuning pass: AIM.aiAuto false — an automatic (unaimed) shot is the engine's, not the brain's hand: every side's
    // auto fire uses AIM.q (the AI's own aimed shots keep its AI.aim range); before, the AI's auto shots used its level's mean
    if (rs.rt && (K().AIM || {}).aiAuto === false) return qOf(null);   // real time only (turn mode keeps the old rule)
    var lv = rs.cfg.ai && rs.cfg.ai[side], A = K().AI && K().AI.aim && K().AI.aim[lv];
    return A ? Math.round((A[0] + A[1]) * 50) / 100 : qOf(null);
  }
  function firedNow(rs, w) { return rs.rt ? w.firedT === rs.t : w.firedRound === rs.round; }
  function autoShot(rs, w, anyTime) {
    if (anyTime ? !(weapon(w) && onField(w) && (w.type !== 'cannon' || crewed(rs, w))) : !canShootNow(rs, w)) return null;
    var A = (K().AUTO || {}).shot || {}, side = w.side, by = w.type === 'archer' ? 'archer' : w.type === 'grenadier' ? 'grenadier' : 'cannon', best = null, bv = 0;
    fireTargets(rs, w.id).forEach(function (t) {
      var v = 0;
      if (t.blocked) v = fortValue(rs, side, island(rs, t.blocked), A) * (A.blocked != null ? A.blocked : 1);   // V2: AUTO.shot.blocked
      else if (t.target.indexOf('fort:') === 0) v = fortValue(rs, side, island(rs, t.target.slice(5)), A) * t.p / 100;
      else if (t.target.indexOf('camp:') === 0) v = (A.camp || 0) * t.p / 100;
      else if (isStructT(t.target)) { var S0 = structOf(rs, t.target); v = (S0 && S0.kind === 'hq' ? (A.hq || 0) : (A.tower || 0)) * t.p / 100; }
      else if (t.target.indexOf('gate:') === 0) v = 0;              // its holders are targets of their own
      else {
        var u = unit(rs, t.target);
        v = A[u.type] != null ? A[u.type] : 1;
        if (u.type === 'gunner') { var gc = unit(rs, u.cannon); if (gc && gunnersOf(rs, gc).length <= 1) v += A.lastGunner || 0; }
        if (u.type === 'cannon') { if (!crewed(rs, u)) v *= 0.2; }
        else v *= Math.min(1, shotDmg(rs, by, u) / Math.max(1, u.hp));
        v = v * t.p / 100;
      }
      if (v > bv + 1e-9 || (best && v > 0 && Math.abs(v - bv) <= 1e-9 && t.d < best.d - 1e-9)) { bv = v; best = t; }
    });
    return best && bv > 0 ? best : null;
  }
  /** an attack order's target still stands (and the unit can still go for it) */
  function orderLive(rs, u) {
    var T = parseTarget(rs, u.order.target);
    if (!T) return false;
    if (u.type === 'cannon' || u.type === 'mortar') return crewed(rs, u) && fireTargetOk(rs, u.side, T, u);
    return attackTargetOk(rs, u.side, T);
  }
  /** is an attack target a STRUCTURE (a fort / tower / HQ / camp) rather than an enemy figure? (owner enRoute: a unit ordered to
   *  attack a tower first fights every foe in its path, so we must tell a structure order from a figure order) */
  function structTarget(rs, t) { return typeof t === 'string' && (t.indexOf('fort:') === 0 || isStructT(t)); }
  /** does unit u's attack order mean shooting (an archer at a unit, a cannon at anything it may fire at)? */
  function shootsOrder(rs, u) {
    if (!weapon(u) || !u.order || u.order.kind !== 'attack') return false;
    var T = parseTarget(rs, u.order.target);
    return !!T && fireTargetOk(rs, u.side, T, u);
  }
  /** one turn's walk of u (simWalk + settle), applied: move events, a cannon's gunners follow; returns the walk */
  function walk(rs, u, dest, opts, out) {
    // ADDENDUM 22: positions are integers, so a step's travel (e.g. 1.7) would round off; each unit banks its travel (u.mvc) and
    // walks once it holds MOVE_MIN units (the leftover carries; a walk that stops short drops it). Arrival is checked every step.
    var bank = null;
    if (rs.rt) {
      var b0 = opts && opts.budget != null ? opts.budget : moveBudget(rs, u);
      bank = Math.round(((u.mvc || 0) + b0) * 1000) / 1000;
      opts = Object.assign({}, opts || {}, { budget: bank >= MOVE_MIN ? bank : 0 });
    }
    var from = pt(u.x, u.y), w = simWalk(rs, u, dest, opts), fin = w.to;
    if (bank != null) u.mvc = bank < MOVE_MIN ? bank : w.stop === 'budget' ? Math.round(Math.min(w.left, MOVE_MIN) * 1000) / 1000 : 0;
    // real time: the detour around a fort is kept (the same side) for this destination until the unit is clear of that fort
    if (rs.rt && bank >= MOVE_MIN) {
      if (w.detour) u.detour = { isl: w.detour.isl, rho: w.detour.rho, x: dest.x, y: dest.y };
      else if (u.detour) { var di = island(rs, u.detour.isl); if (!di || dist(w.to, di) > di.r + ringOf(di) + 40 || dist(u.detour, dest) > 80) delete u.detour; }
    }
    if (w.stop !== 'arrive' && w.stop !== 'unload') fin = settle(rs, u, w.samples);
    u.x = fin.x; u.y = fin.y;
    if (fin.x !== from.x || fin.y !== from.y) {
      if (u.type === 'cannon') u.movedRound = rs.round;
      if (rs.cfg.bal) { u.movedT = rs.t || 0; u.runD = (u.runD || 0) + Math.abs(fin.x - from.x) + Math.abs(fin.y - from.y); }   // НАТИСК: braced spears / charge run-up
      var path = w.path.slice(), lp = path[path.length - 1];
      if (lp.x !== fin.x || lp.y !== fin.y) path.push(pt(fin.x, fin.y));
      ev(rs, out, { t: 'move', id: u.id, from: from, to: pt(u.x, u.y), path: path, stop: w.stop, auto: !!(opts && opts.auto) });
      if (u.type === 'cannon') (u.gunners || []).forEach(function (gid, gi) {
        var g = gid ? unit(rs, gid) : null; if (!g) return;
        var gf = pt(g.x, g.y), gs = gunnerSpot(u, gi, rs);
        g.x = gs.x; g.y = gs.y;
        ev(rs, out, { t: 'move', id: g.id, from: gf, to: pt(g.x, g.y), path: [gf, pt(g.x, g.y)], stop: w.stop, with: u.id });
      });
    }
    if (w.zocBy) ev(rs, out, { t: 'zoc', id: u.id, by: w.zocBy });
    w.moved = fin.x !== from.x || fin.y !== from.y;
    return w;
  }
  /** follow u's order for this turn's walk (queues a melee fight when it arrives in contact) */
  function stepOrder(rs, u, queue, arrived, out) {
    var X = K(), o = u.order, side = u.side;
    if (o.kind === 'loop') { var li = island(rs, o.island); if (!li || li.owner !== side) { u.order = null; return; } }
    if (o.kind === 'home' && !carrying(u)) { u.order = null; return; }
    if (u.type === 'cannon' && cannonState(rs, u) !== 'ready') { if (o.kind !== 'attack') u.order = null; return; }
    if (o.kind === 'attack') {
      var T = parseTarget(rs, o.target), tp = targetPoint(rs, side, T);
      // owner enRoute: a unit ordered to attack a STRUCTURE (tower / HQ / fort) first clears any foe blocking its path
      var block = rs.cfg.enRoute && structTarget(rs, o.target) && !carrying(u) && mobile(u) ? nearestFoe(rs, u, shootsOrder(rs, u) ? weaponKnob(u, rs).range : aggroOf(rs, u)) : null;
      if (shootsOrder(rs, u)) {
        if (block) return;                                  // a foe is in weapon range — hold and shoot it (step 1), don't walk on to the tower
        // close in to firing range (in range: it fired in step 1, or waits for its reload)
        if (shotOdds(rs, u.id, T).inRange) return;
        walk(rs, u, tp, { tp: tp, targetId: o.target, reach: weaponKnob(u, rs).range - 10, budget: paceOf(rs, u) }, out);
        return;
      }
      if (carrying(u) || u.acted || !mobile(u)) return;
      if (block) {                                          // peel off to strike the blocker, then resume toward the tower next step
        var bp = targetPoint(rs, side, block.id);
        walk(rs, u, bp, { tp: bp, targetId: block.id, budget: paceOf(rs, u) }, out);
        if (dist(u, bp) <= X.CONTACT) queue.push({ id: u.id, target: block.id, src: 'order' });
        return;
      }
      walk(rs, u, tp, { tp: tp, targetId: o.target, budget: chargeBudget(rs, u, tp, rs.cfg.bal ? moveBudget(rs, u) : paceOf(rs, u)) }, out);
      if (dist(u, tp) <= X.CONTACT) queue.push({ id: u.id, target: o.target, src: 'order' });
      return;
    }
    var od = orderDest(rs, u); if (!od) { u.order = null; return; }
    // owner «лучники по пути должны стрелять, а не идти мимо»: a unit marching to a point first deals with a foe blocking its path —
    // a shooter HOLDS once a foe is in weapon range (step 1 fires it), a melee unit PEELS OFF to strike the nearest foe in charge reach.
    if (rs.cfg.enRoute && !rs.cfg.cmdOrders && o.kind === 'move' && !carrying(u) && mobile(u) && !u.acted) {   // owner COMMANDER: a deliberate move WALKS straight to the point — it never freezes/peels en route (it still auto-fires in range)
      if (weapon(u)) {
        if (nearestFoe(rs, u, weaponKnob(u, rs).range)) return;       // stand and shoot — do not walk past under fire
      } else {
        var ef = nearestFoe(rs, u, aggroOf(rs, u));
        if (ef) {
          var ep = targetPoint(rs, side, ef.id);
          walk(rs, u, ep, { tp: ep, targetId: ef.id, budget: paceOf(rs, u) }, out);
          if (dist(u, ep) <= X.CONTACT) queue.push({ id: u.id, target: ef.id, src: 'order' });
          return;
        }
      }
    }
    // НАТИСК attack-move (order.amove: a reinforcement marching to its lane's front): a foe in reach ends the march — the lane
    // doctrine takes the figure over and engages (a shooter: a foe in weapon range; melee: within bal.rally.engageR)
    if (o.amove && !o.recoil && !carrying(u) && mobile(u)) {
      var AR = (rs.cfg.bal && rs.cfg.bal.rally) || {};
      if (nearestFoe(rs, u, weapon(u) ? weaponKnob(u, rs).range : (AR.engageR || 160))) { u.order = null; ev(rs, out, { t: 'order', id: u.id, order: null }); return; }
    }
    var w = walk(rs, u, od.dest, { budget: paceOf(rs, u) }, out);
    var kind0 = o.kind;
    if (w.unload) unloadUnit(rs, u, out);
    if (!u.order || u.order.kind !== kind0) return;
    if (kind0 === 'loop' && dist(w.to, od.dest) <= 10) u.order = null;
    // a move order that got there (or can get no further: a wall / an enemy's zone of control) holds the spot HOLD.turns turns
    if (kind0 === 'move' && (dist(w.to, od.dest) <= 10 || (!w.moved && (w.stop === 'zoc' || w.stop === 'wall')))) {
      arrived[u.uid] = 1;
      if (u.order.amove || u.order.recoil) { u.order = null; ev(rs, out, { t: 'order', id: u.id, order: null }); return; }   // НАТИСК: at the front → the doctrine
      var OM = rs.cfg.bal && rs.cfg.bal.orderMs;
      if (rs.rt && u.order.stay && v9on(rs) && OM && !u.order.form) {
        // НАТИСК «не стоять вечно»: a reached point holds bal.orderMs, then the lane doctrine takes the figure on again
        u.order.holdMs = OM;
        ev(rs, out, { t: 'hold', id: u.id, leftMs: OM, arrived: true });
      } else if (rs.rt && u.order.stay && v9on(rs)) {
        // V9: a double-tapped field point holds INDEFINITELY (order.forever) until { kind:'release' } or a new order
        u.order.holdMs = 0; u.order.forever = true;
        ev(rs, out, { t: 'hold', id: u.id, leftMs: null, forever: true, arrived: true });
      } else if (rs.rt) {
        u.order.holdMs = u.order.stay && (K().HOLD || {}).stayMs ? K().HOLD.stayMs : (K().HOLD || {}).ms != null ? K().HOLD.ms : 8000;
        ev(rs, out, { t: 'hold', id: u.id, leftMs: u.order.holdMs, arrived: true });
      } else {
        u.order.hold = (K().HOLD || {}).turns != null ? K().HOLD.turns : 4;
        ev(rs, out, { t: 'hold', id: u.id, left: u.order.hold, arrived: true });
      }
    }
  }
  /** what an idle unit does this turn (pure): { kind: 'fire' | 'shoot' | 'fight' | 'march', target } or null */
  function autoAction(rs, u) {
    if (!onField(u) || fresh(rs, u) || u.type === 'gunner' || u.order) return null;
    // owner V10 set6: the arquebusier (grenadier) is a HYBRID — a foe already in melee contact is fought (bayonet / butt) even
    // mid-reload, taking priority over reloading / shooting; a foe farther off is shot at medium range (the weapon branch below).
    if (u.type === 'grenadier' && !carrying(u)) { var gm = nearestFoe(rs, u, aggroOf(rs, u)); if (gm) return { kind: 'fight', target: gm.id }; }
    // owner V10 (set 5) «ручная армия»: a held side (cfg.hold — the player in BASH BATTLE) never auto-advances. An idle held
    // unit defends only — it shoots / fights a foe already in range or in contact, otherwise it holds its ground. The enemy
    // (not held) keeps its strategic lane advance. Orders (u.order) are handled above, so a held unit still obeys taps/swipes.
    if (holdSide(rs, u.side)) {
      if (weapon(u)) {
        if (firedNow(rs, u) || heldFire(rs, u)) return null;
        var hs = autoShot(rs, u);
        if (hs) return { kind: u.type === 'cannon' ? 'fire' : 'shoot', target: hs.target };
        if (u.type === 'cannon') return null;
        if (rs.rt) { var hs2 = autoShot(rs, u, true); if (hs2) return { kind: 'aim', target: hs2.target }; }
      }
      if (carrying(u)) return null;
      // owner V10 set6: a deployed player unit AUTO-ENGAGES any foe within a close march (engageReach), then ALWAYS pushes forward
      // (marchTarget) instead of standing idle. A tap/swipe order (u.order, handled above) still overrides this.
      var he = nearestFoe(rs, u, engageReach(rs, u));
      if (he) return { kind: 'fight', target: he.id };
      var ht = marchTarget(rs, u);
      if (!ht) return null;
      var hrp = rallyPoint(rs, u);
      if (hrp) return hrp.wait ? { kind: 'wait', target: ht } : { kind: 'rally', target: ht, to: hrp };
      return { kind: 'march', target: ht };
    }
    if (flankOn(rs)) return flankAction(rs, u);              // design21 §2.4: the flank command replaces the idle auto-march
    if (weapon(u)) {
      if (firedNow(rs, u) || heldFire(rs, u)) return null;
      var s = autoShot(rs, u);
      if (s) return { kind: u.type === 'cannon' ? 'fire' : 'shoot', target: s.target };
      if (u.type === 'cannon') return null;
      // ADDENDUM 22: an archer with an enemy in range waits for its reload where it stands (no marching past the foe)
      if (rs.rt) { var s2 = autoShot(rs, u, true); if (s2) return { kind: 'aim', target: s2.target }; }
    }
    if (carrying(u)) return null;
    var e = nearestFoe(rs, u, aggroOf(rs, u));
    if (e) return { kind: 'fight', target: e.id };
    var t = marchTarget(rs, u);
    if (!t) return null;
    var rp = rallyPoint(rs, u);     // AUTO.wave: gather at the rally line first, then go as one wave
    if (rp) return rp.wait ? { kind: 'wait', target: t } : { kind: 'rally', target: t, to: rp };
    return { kind: 'march', target: t };
  }
  /** autoPlan(rs, side) → [{ id, kind: 'march' | 'shoot' | 'fire' | 'fight', target, to? }]: what the idle units of `side` would
   *  do at its next endTurn (a preview on the current positions; to = where this turn's walk ends) */
  function autoPlan(rs, side) {
    side = side || rs.side;
    var out = [];
    if (rs.over || rs.phase === 'deploy' || !rs.auto) return out;
    rs.units.forEach(function (u) {
      if (u.side !== side) return;
      var a = autoAction(rs, u);
      if (!a) return;
      var r = { id: u.id, kind: a.kind, target: a.target };
      if (a.kind === 'fight' || a.kind === 'march') {
        var tp = targetPoint(rs, side, a.target), w = simWalk(rs, u, tp, { tp: tp, targetId: a.target, budget: paceOf(rs, u) });
        r.to = pt(w.to.x, w.to.y);
      } else if (a.kind === 'rally' || a.kind === 'post' || a.kind === 'roll') r.to = pt(a.to.x, a.to.y);
      else if (a.kind === 'wait') r.to = pt(u.x, u.y);
      out.push(r);
    });
    return out;
  }
  /** reach(rs, id) → the tile-cell centres ({ x: 50k, y: 25 + 50j }) unit `id` can walk to THIS turn (forts / zones of control
   *  respected like walkPreview; a group's pace). [] for a gunner, a fresh unit or a cannon that cannot move. */
  function reach(rs, id) {
    var u = unit(rs, id);
    if (!u || !onField(u) || u.type === 'gunner' || fresh(rs, u) || rs.phase === 'deploy') return [];
    if (u.type === 'cannon' && cannonState(rs, u) !== 'ready') return [];
    var m = paceOf(rs, u), D = DP(rs), W = K().FIELD.w, H = K().FIELD.h, out = [];
    if (rs.rt) m = m / moveBudget(rs, u) * previewBudget(rs, u);   // ADDENDUM 22: ~previewMs of travel (a soft radius)
    for (var y = D.cell / 2; y < H; y += D.cell) {
      if (Math.abs(y - u.y) > m + 0.5) continue;
      for (var x = D.cell; x <= W - D.cell; x += D.cell) {
        var c = pt(x, y);
        if (dist(u, c) > m + 0.5) continue;
        var w = simWalk(rs, u, c, { budget: m });
        if (w.stop === 'dest') out.push(c);
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- design21 JUDGE §2: the SHARED FLANK COMMAND LAYER («Фланги»)
  /* Real time only (flankOn: rs.rt, rs.flank, FLANK.enabled). Every side has three flanks = the lanes (u.wing); each keeps ONE
   * command until changed: rs.flank[side][lane] = { cmd, line, since, hornT, objective, untilT, idleT, arrived }. A unit without a
   * personal / group order executes its flank's command (flankAction replaces the old idle auto-march; marchTarget / autoAction
   * answer from it). See the header for the contract. */
  // ADDENDUM 27 A3: + 'capture' («Захватить форт / замок») and 'help' («На помощь»), appended (the first five keep their order)
  var FLANK_CMDS = ['hold', 'attack', 'storm', 'bombard', 'retreat', 'capture', 'help'];
  function FK() { return K().FLANK || {}; }
  /** the command a flank's figures execute: 'capture' marches / fights like 'attack' (its own engage radius: capture.aggro);
   *  a 'help' flank's figures already joined the helped flank — what stays behind (guns, carriers, late cards) holds */
  function baseCmd(c) { return c === 'capture' ? 'attack' : c === 'help' ? 'hold' : c; }
  /** ADDENDUM 27 A3 «На помощь»: the flank `lane` of `side` goes to help → the lane it joins. Candidates: the other two lanes
   *  (the adjacent first: the centre for an edge, the left before the right for the centre); the one losing harder = the lowest
   *  flankPower ratio among the lanes in contact (foe > 0). No lane in contact: an edge helps the centre, the centre the flank
   *  with less own power (ties: the left). */
  function helpLane(rs, side, lane) {
    var cand = lane === 'C' ? ['L', 'R'] : ['C', lane === 'L' ? 'R' : 'L'], best = null, br = Infinity;
    cand.forEach(function (l) {
      var p = flankPower(rs, side, l);
      if (p.foe > 0 && p.ratio < br - 1e-9) { br = p.ratio; best = l; }
    });
    if (best) return best;
    if (lane !== 'C') return 'C';
    return flankPower(rs, side, 'R').own < flankPower(rs, side, 'L').own - 1e-9 ? 'R' : 'L';
  }
  function flankOn(rs) { var F = K().FLANK; return !!(F && F.enabled !== false && rs.rt && rs.flank); }
  // owner V10 (set 5): a side listed in cfg.hold does not auto-advance (the player army is manual; only the enemy marches).
  function holdSide(rs, side) { return !!(rs.rt && rs.cfg && rs.cfg.hold && rs.cfg.hold.indexOf(side) >= 0); }
  function normCmd(c) { var A = FK().alias || { advance: 'attack' }; return typeof c === 'string' && A[c] ? A[c] : c; }
  function blankFlank() {
    var F = FK(), o = {};
    SIDES.forEach(function (s) {
      o[s] = {};
      WINGS.forEach(function (l) {
        o[s][l] = { cmd: F.default || 'attack', line: F.lineY != null ? F.lineY : 360, since: 0, hornT: null, objective: null, untilT: null, idleT: null, arrived: false };
      });
    });
    return o;
  }
  function flankWhy(rs, input) {
    if (!rs.flank || rs.phase === 'deploy') return 'phase';
    if (input.side != null && SIDES.indexOf(input.side) < 0) return 'side';
    if (input.lane !== 'all' && WINGS.indexOf(input.lane) < 0) return 'lane';
    // voice «левый фланг, на правый»: { cmd: 'shift', lane, to } — one flank, to another lane (not a lasting flank command)
    if (input.cmd === 'shift') return input.lane === 'all' ? 'lane' : WINGS.indexOf(input.to) < 0 || input.to === input.lane ? 'to' : null;
    if (FLANK_CMDS.indexOf(normCmd(input.cmd)) < 0) return 'cmd';
    if (input.line != null && !(typeof input.line === 'number' && isFinite(input.line))) return 'input';
    return null;
  }
  function laneFort(rs, lane) { return island(rs, LANE_FORT[lane] || 'big'); }
  function fortOurs(rs, side, isl) { return !!isl && (isl.owner === side || isl.rubble); }
  /** the flank's objective when the command is given: attack → the lane fort; storm → the lane fort unless it is ours / rubble,
   *  then the enemy Camp; bombard → its target (bombardTarget); hold / retreat → null */
  function flankObjective(rs, side, lane, cmd) {
    var isl = laneFort(rs, lane), foe = other(side);
    if (cmd === 'attack' || cmd === 'capture') return isl ? 'gate:' + isl.id : null;
    if (cmd === 'storm') return isl && !fortOurs(rs, side, isl) ? 'gate:' + isl.id : stormStruct(rs, side, lane);
    if (cmd === 'bombard') return bombardTarget(rs, side, lane);
    return null;
  }
  /** STAGE B: what a storm goes for once the lane fort is ours: the lane's enemy tower (the centre: the Ставка; a fallen tower:
   *  the Ставка); turn mode / no structures: the enemy Camp while the General stands */
  function stormStruct(rs, side, lane, from) {
    var foe = other(side);
    if (structOn(rs)) { var S = laneStruct(rs, foe, lane, from || flankCentre(rs, side, lane)); return S ? S.id : null; }
    return rs.camps[foe].fallen ? null : 'camp:' + foe;
  }
  /** the centroid of a flank's members on the field (null: none) — which tower a centre storm picks while the Ставка is shielded */
  function flankCentre(rs, side, lane) {
    var n = 0, x = 0, y = 0;
    rs.units.forEach(function (u) { if (u.side === side && onField(u) && u.type !== 'gunner' && laneOfUnit(u) === lane) { n++; x += u.x; y += u.y; } });
    return n ? pt(x / n, y / n) : null;
  }
  function isStructT(t) { return typeof t === 'string' && (t.indexOf('hq:') === 0 || t.indexOf('tower:') === 0 || t.indexOf('camp:') === 0); }
  /** units of a flank (own, on the field, no gunner — a gunner follows its cannon), uid order */
  function flankMembers(rs, side, lane) {
    return rs.units.filter(function (u) { return u.side === side && onField(u) && u.type !== 'gunner' && (lane === 'all' || laneOfUnit(u) === lane); });
  }
  function flankUnits(rs, side, lane) { return flankMembers(rs, side, lane || 'all').map(function (u) { return u.id; }); }
  function flankOf(rs, side, lane) {
    var f = rs.flank && rs.flank[side] && rs.flank[side][lane];
    return f ? { cmd: f.cmd, line: f.line, since: f.since, hornT: f.hornT, objective: f.objective, untilT: f.untilT } : null;
  }
  /** flankPower(rs, side, lane) → { own, foe, ratio, front }: Σ power × hp share of the mobile figures within power.r of our front
   *  in that lane (own: our flank's members; foe: enemy figures standing in the lane); ratio = own / foe (9.99 with no foe; 1 when
   *  neither side has anyone there) */
  function flankPower(rs, side, lane) {
    var R = (FK().power || {}).r || 260, front = null, own = 0, foe = 0;
    rs.units.forEach(function (u) { if (u.side === side && onField(u) && mobile(u) && laneOfUnit(u) === lane) { var oy = my(side, u.y); if (front == null || oy > front) front = oy; } });
    if (front == null) front = FK().homeY || 150;
    rs.units.forEach(function (u) {
      if (!onField(u) || !mobile(u) || !alive(u)) return;
      var oy = my(side, u.y), pw = (power(u, true) || 0) * u.hp / hpMax(u.type);
      if (u.side === side && laneOfUnit(u) === lane && oy >= front - R) own += pw;
      else if (u.side !== side && laneOf(u.x) === lane && oy <= front + R) foe += pw;
    });
    own = Math.round(own * 100) / 100; foe = Math.round(foe * 100) / 100;
    var ratio = foe > 0 ? Math.min(9.99, Math.round(own / foe * 100) / 100) : own > 0 ? 9.99 : 1;
    return { own: own, foe: foe, ratio: ratio, front: front };
  }
  /** set a flank's command (input or automatic); a command given by input clears the personal / group orders of its units (last
   *  order wins) — a unit in a running fight finishes that fight period first (u.clearT), a gold carrier keeps hauling */
  function setFlank(rs, side, lane, cmd, line, by, out) {
    var F = FK(), f = rs.flank[side][lane], changed = f.cmd !== cmd, t = rs.t || 0;
    f.cmd = cmd; f.since = t; f.arrived = false; f.idleT = null;
    if (cmd === 'hold' && typeof line === 'number') f.line = clamp(Math.round(line), F.lineMin != null ? F.lineMin : 150, F.lineMax != null ? F.lineMax : 480);
    f.hornT = cmd === 'storm' ? t + ((F.storm || {}).hornMs || 0) : null;
    f.untilT = cmd === 'retreat' ? t + ((F.retreat || {}).ms || 4000) : null;
    f.objective = flankObjective(rs, side, lane, cmd);
    if (cmd === 'help') f.help = helpLane(rs, side, lane); else if (f.help != null) delete f.help;   // (no field unless helping: hashes stay)
    var mem = flankMembers(rs, side, lane);
    if (commanded(rs, side)) mem.forEach(function (u) { delete u.hpost; });   // a new lane order: «Окопаться» digs in where they stand now
    if (by === 'input') mem.forEach(function (u) {
      if (rs.cfg.cmdOrders && u.ordered) return;   // owner COMMANDER: a lane-rail command moves the lane's untasked troops but LEAVES an individually-dispatched fighter on his personal task
      if (carrying(u) && u.order && (u.order.kind === 'home' || u.order.kind === 'loop')) return;
      if (u.acted && u.actT > t) { if (u.order) u.clearT = u.actT; return; }
      if (u.order) { u.order = null; ev(rs, out, { t: 'order', id: u.id, order: null }); }
      u.clearT = null;
    });
    if (changed || cmd === 'storm') mem.forEach(function (u) { u.wave = null; });
    var fe = { t: 'flank', side: side, lane: lane, cmd: cmd, line: f.line, by: by === 'input' ? 'input' : 'auto', objective: f.objective };
    if (cmd === 'help') fe.help = f.help;
    ev(rs, out, fe);
    if (cmd === 'help') helpMove(rs, side, lane, f.help, out);
    if (cmd === 'storm' && f.hornT > t) ev(rs, out, { t: 'flankHorn', side: side, lane: lane, ms: f.hornT - t });
    if (cmd === 'retreat') mem.forEach(function (u) {
      if (!mobile(u) || !unit(rs, u.id) || carrying(u)) return;
      var e = nearestFoe(rs, u, K().CONTACT);
      if (e && mobile(e)) partingStrike(rs, e, u, out);
    });
  }
  /** «На помощь»: the flank's free mobile figures (no gun — it holds; no gold carrier on its way home; none in a running fight)
   *  join flank `to` (u.wing): from now on they execute that flank's command (its posts, its objective, its fights).
   *  Event { t: 'help', side, lane, to, ids } */
  function helpMove(rs, side, lane, to, out, tag) {
    if (!to || to === lane) return;
    var ids = [];
    flankMembers(rs, side, lane).forEach(function (u) {
      if (!mobile(u) || carrying(u) || u.order || (u.acted && u.actT > (rs.t || 0))) return;
      setWing(rs, u, to); u.wave = null; ids.push(u.id);
    });
    ev(rs, out, { t: tag || 'help', side: side, lane: lane, to: to, ids: ids });
  }
  function doFlank(rs, side, input, out) {
    var cmd = normCmd(input.cmd), lanes = input.lane === 'all' ? WINGS : [input.lane];
    // «Перейти»: the flank's free mobile figures join flank `to` by the «На помощь» rules (no gun, no carrier, none on a personal
    // order or in a running fight); the flank keeps its command for what stays. Event { t: 'shift', side, lane, to, ids }
    if (cmd === 'shift') { if (!rs.over) helpMove(rs, side, input.lane, input.to, out, 'shift'); return; }
    if (cmd === 'help' && input.lane === 'all') cmd = 'attack';   // every flank helping every other = everyone on: «Атаковать»
    lanes.forEach(function (l) { if (!rs.over) setFlank(rs, side, l, cmd, input.line, input.auto ? 'auto' : 'input', out); });
  }
  /** a retreating unit breaks off: the enemy in contact gets one parting strike roll (d20 + bonus + retreat.parting v the unit's
   *  d20 + bonus); a win takes one melee hit. Event { t:'parting', id (the retreating unit), by (the striker), hp, dmg, faces } */
  function partingStrike(rs, e, u, out) {
    var P = (FK().retreat || {}).parting || 0;
    var a = RNG().d20(rs.diceSeed, rs.ply, rs.k++), d = RNG().d20(rs.diceSeed, rs.ply, rs.k++);
    var ta = a + bonus(power(e, true)) + P, td = d + bonus(power(u, false)), h0 = u.hp, dmg = 0;
    if (ta > td) { dmg = Math.min(u.hp, dmgPts('melee', u.type)); u.hp -= dmg; }
    var st = rs.stats[e.side];
    st.hpFight += dmg;
    ev(rs, out, { t: 'parting', id: u.id, by: e.id, side: u.side, hp: u.hp, hpMax: hpMax(u.type), dmg: dmg, faces: [a, d], totals: [ta, td], killed: u.hp <= 0 });
    if (u.hp <= 0 && h0 > 0) { st.kills++; st.dmgFight++; rs.stats[u.side].losses++; killUnit(rs, u, e.side, e.id, out); }
  }
  /** the bombard target of a flank: the enemy-held lane fort when enemy troops shelter in it ('fort:<id>'), else the enemy figure
   *  in the lane (up to power.r + 200 past our front) with the most enemy figures within 80 of it (ties: the nearer) */
  function bombardTarget(rs, side, lane) {
    var isl = laneFort(rs, lane), foe = other(side);
    if (isl && !isl.rubble && isl.owner === foe && holders(rs, isl, foe).length) return 'fort:' + isl.id;
    var P = flankPower(rs, side, lane), R = (FK().power || {}).r || 260, best = null, bn = 0, bd = Infinity;
    // STAGE B: the lane's enemy tower (the centre: the Ставка) when a gun of the flank has it in range — the siege
    if (structOn(rs)) {
      var ls = laneStruct(rs, foe, lane, flankCentre(rs, side, lane));
      if (ls && fortOurs(rs, side, isl)) {
      // (in range now, or once it has rolled up to the own fort line — bombard rolls the guns there)
      var fl = siegeLine(rs, side, lane), lf = structFace(ls);
      if (rs.units.some(function (c) {
        return c.side === side && c.type === 'cannon' && onField(c) && crewed(rs, c) && laneOfUnit(c) === lane &&
          (dist(c, lf) <= K().CANNON.range || dist(pt(c.x, my(side, Math.max(my(side, c.y), fl))), lf) <= K().CANNON.range);
      })) return ls.id;
      }
    }
    var es = rs.units.filter(function (e) { return e.side === foe && onField(e) && e.type !== 'cannon' && laneOf(e.x) === lane && my(side, e.y) <= P.front + R + 200; });
    es.forEach(function (e) {
      var n = 0, d = my(side, e.y);
      es.forEach(function (o) { if (dist(o, e) <= 80) n++; });
      if (n > bn || (n === bn && d < bd)) { bn = n; bd = d; best = e; }
    });
    return best ? best.id : null;
  }
  function targetLive(rs, side, t) {
    if (!t) return false;
    var T = parseTarget(rs, t);
    if (!T) return false;
    if (T.kind === 'fort') return !T.island.rubble && T.island.owner === other(side) && holders(rs, T.island, other(side)).length > 0;
    if (T.kind === 'unit') return T.unit.side !== side && onField(T.unit);
    return attackTargetOk(rs, side, T);
  }
  /** the point a flank's units go for (null: none) */
  function flankPoint(rs, side, f) { return f.objective ? targetPoint(rs, side, f.objective) : null; }
  /** the own fort line of a lane (own coordinates, just short of the fort's gate): guns never roll past it */
  function fortLine(rs, side, lane) { var isl = laneFort(rs, lane); return isl ? my(side, isl.gates[side].y) - 15 : 400; }
  /** STAGE B: how far a gun may roll to bombard an enemy structure — just past the own lane fort when it is ours (a fort on the
   *  line would eat the ball), else the fort line */
  function siegeLine(rs, side, lane) {
    var isl = laneFort(rs, lane);
    return isl && fortOurs(rs, side, isl) ? my(side, isl.y) + isl.r + 25 : fortLine(rs, side, lane);
  }
  function spread(i) { return i === 0 ? 0 : (i % 2 ? -1 : 1) * 60 * Math.ceil(i / 2); }
  function roleOf(u) { return u.type === 'horse' ? 'horse' : u.type === 'archer' ? 'archer' : u.type === 'cannon' ? 'cannon' : 'row'; }
  /** the post of unit u under a standing command (hold; attack once the lane fort is ours — inside it; the bombard screen; retreat
   *  home): a row at the line (grenadiers front centre), riders reserveBack behind, archers shooterBack behind */
  function flankPost(rs, u, f, cmd) {
    var F = FK(), side = u.side, lane = laneOfUnit(u), LX = (K().LANES || {})[lane] || 300, isl = laneFort(rs, lane), role = roleOf(u);
    var mates = flankMembers(rs, side, lane).filter(function (o) { return roleOf(o) === role && !o.order && !carrying(o); })
      .sort(function (a, b) { return (a.type === 'grenadier' ? 0 : 1) - (b.type === 'grenadier' ? 0 : 1) || a.uid - b.uid; });
    var i = Math.max(0, mates.indexOf(u)), back = role === 'horse' ? (F.reserveBack || 50) : role === 'archer' ? (F.shooterBack || 75) : 0;
    var lineY = cmd === 'retreat' ? (F.homeY || 150) : f.line;
    // (tuning pass: a bombarding flank whose lane fort is ours and standing keeps its row inside the fort — the guns shoot over it)
    var atFort = cmd !== 'retreat' && isl && (cmd !== 'bombard' || (isl.owner === side && !isl.rubble)) && (isl.owner === side || (cmd === 'attack' && isl.rubble));
    if (atFort) {
      var fy = my(side, isl.y);
      if (role === 'row' && !isl.rubble) {
        var inner = isl.id === 'big' ? [[0, -25], [-40, 5], [40, 5], [0, 35]] : [[0, -18], [-28, 12], [28, 12]];
        if (i < inner.length) return pt(isl.x + inner[i][0], my(side, fy + inner[i][1]));
        i -= inner.length;
      }
      lineY = isl.rubble ? fy : my(side, isl.gates[side].y) - 10;
      return pt(clamp(isl.x + spread(i), 30, 570), my(side, clamp(lineY - back, 40, 960)));
    }
    if (cmd === 'bombard' && role !== 'archer') {
      var guns = rs.units.filter(function (c) { return c.side === side && c.type === 'cannon' && onField(c) && laneOfUnit(c) === lane; });
      if (guns.length) {
        var gx = 0, gy = 0; guns.forEach(function (c) { gx += c.x; gy += my(side, c.y); }); gx /= guns.length; gy /= guns.length;
        return pt(clamp(Math.round(gx + spread(i)), 30, 570), my(side, Math.round(gy + (role === 'horse' ? 0 : (F.screen || 50)))));
      }
    }
    return pt(clamp(LX + spread(i), 30, 570), my(side, clamp(lineY - back, 40, 960)));
  }
  function inFight(u) { return !!u.acted; }
  /** wave pacing: a flank member under attack / storm never walks more than FLANK.pace ahead of the rear of its wave */
  function paced(rs, u) {
    if (!u.wave) return false;
    var P = FK().pace || 75, oy = my(u.side, u.y), rear = Infinity;
    rs.units.forEach(function (o) { if (o !== u && o.side === u.side && o.wave === u.wave && !o.order && onField(o) && !inFight(o)) rear = Math.min(rear, my(o.side, o.y)); });
    return rear !== Infinity && oy > rear + P;
  }
  /** a holding unit's fight: an enemy within its engage zone (row: CONTACT + screen of its post; a rider: reach of itself) while it
   *  is within leash of its post (beyond: only an enemy in contact) */
  function holdFight(rs, u, post) {
    var F = FK(), X = K(), R = u.type === 'horse' ? (F.reach || 120) : X.CONTACT + (F.screen || 50);
    if (dist(u, post) > (F.leash || 100)) return nearestFoe(rs, u, X.CONTACT);
    var best = null, bd = Infinity;
    rs.units.forEach(function (e) {
      if (e.side === u.side || !onField(e)) return;
      if (dist(e, u) > X.CONTACT && !visible(rs, u.side, e)) return;   // V9 fog
      if (dist(e, u.type === 'horse' ? u : post) <= R && dist(e, u) < bd - 1e-9) { bd = dist(e, u); best = e; }
    });
    return best;
  }
  /** design21 tuning pass (FLANK.engage { r, k, storm }): the local balance of a charge — Σ power × hp share of the own mobile
   *  figures within r of u (u included) v the foe's within r of e; a foe holding a standing fort counts × (1 + its terrain / 10),
   *  one near its standing General × (1 + home / 10). A flank member under attack / storm / hold starts a fight only when
   *  own ≥ k × foe (storm: k × engage.storm), the target is already fighting or it is a gunner (or an archer a rider runs down);
   *  otherwise it waits for its mates (no piecemeal charges). No knob: always true. */
  function chargeOk(rs, u, e, mul) {
    var G = FK().engage, X = K();
    if (!G || !G.k || !e || !mobile(e) || inFight(e)) return true;
    if (e.type === 'gunner' || (u.type === 'horse' && e.type === 'archer')) return true;
    var R = G.r || 110, own = 0, foe = 0, pw = function (o) { return (power(o, true) || 0) * o.hp / hpMax(o.type); };
    rs.units.forEach(function (o) {
      if (!onField(o) || !mobile(o) || !alive(o) || carrying(o)) return;
      if (o.side === u.side && dist(o, u) <= R) own += pw(o);
      else if (o.side === e.side && dist(o, e) <= R) foe += pw(o);
    });
    var isl = islandAt(rs, e);
    if (isl && !isl.rubble && isl.owner === e.side) foe *= 1 + (isl.bonus || 0) / 10;
    else if (X.TERRAIN && X.TERRAIN.home && rs.camps[e.side] && !rs.camps[e.side].fallen && dist(e, rs.camps[e.side]) <= (X.TERRAIN.homeR || 220)) foe *= 1 + X.TERRAIN.home / 10;
    return own >= G.k * (mul || 1) * foe - 1e-9;
  }
  /** the nearest enemy figure at one of u's side's standing structures (threatOf) within R of u, or null */
  function defendFoe(rs, u, R) {
    var best = null, bd = Infinity;
    rs.units.forEach(function (e) {
      if (e.side === u.side || !onField(e) || !alive(e)) return;
      var d = dist(u, e);
      if (d <= R && d < bd - 1e-9 && threatOf(rs, u.side, e)) { bd = d; best = e; }
    });
    return best;
  }
  function standOrWalk(u, post, mul) { return dist(u, post) <= 6 ? { kind: 'stand' } : { kind: 'post', to: post, mul: mul || 1 }; }
  /** flankAction(rs, u) → what an idle unit (no order) does under its flank's command (pure): { kind: 'fight' | 'march' | 'rally' |
   *  'wait' | 'post' | 'roll' | 'stand' | 'aim', target?, to?, mul? } — shots are decided in the fire step (flankShot) */
  function flankAction(rs, u) {
    var F = FK(), side = u.side, lane = laneOfUnit(u), f = rs.flank[side][lane], cmd = baseCmd(f.cmd), foe = other(side);
    var isl = laneFort(rs, lane), tp, capt = f.cmd === 'capture';
    if (u.type === 'cannon') {
      if (cannonState(rs, u) !== 'ready') return null;
      var oy = my(side, u.y), cap = fortLine(rs, side, lane), want = null;
      if (cmd === 'retreat') { if (oy > 130) want = Math.max(125, oy - 150); }
      else if (cmd === 'attack') {
        var nd = Infinity;
        rs.units.forEach(function (e) { if (e.side !== side && onField(e) && mobile(e)) nd = Math.min(nd, dist(u, e)); });
        if (nd !== Infinity && nd > 480) want = Math.min(cap, oy + (nd - 440));
        // STAGE B: with the lane fort ours and no enemy close, the gun rolls up (past the fort) until the lane's enemy tower /
        // the Ставка is at its sweet spot — its automatic fire then pounds it (AUTO.shot.tower / hq)
        var lsg = structOn(rs) && fortOurs(rs, side, isl) ? laneStruct(rs, foe, lane, u) : null;
        if (lsg && nd > 300) {
          var lfg = structFace(lsg), sdg = (F.bombard || {}).sweetD || 440;
          if (dist(u, lfg) > sdg + 20) want = Math.max(want == null ? oy : want, Math.min(siegeLine(rs, side, lane), oy + (dist(u, lfg) - sdg)));
        }
      } else if (cmd === 'storm' || cmd === 'bombard') {
        tp = flankPoint(rs, side, f);
        if (f.objective && isStructT(f.objective)) cap = siegeLine(rs, side, lane);
        var sd = (F.bombard || {}).sweetD || 440;
        if (tp && dist(u, tp) > sd + 20) want = Math.min(cap, oy + (dist(u, tp) - sd));
      }
      if (want != null && want - oy >= 5 || (want != null && cmd === 'retreat' && oy - want >= 5)) return { kind: 'roll', to: pt(u.x, my(side, Math.round(want))) };
      return null;
    }
    if (carrying(u)) return null;
    // HQ FIX (STRUCT.defend): a melee figure holding / falling back / bombarding — or any still at home (own y ≤ FLANK.homeY +
    // defend.home) — goes for an enemy figure at its side's structures (threatOf) within defend.reach of it
    var DF = structOn(rs) ? SK().defend : null;
    if (DF && u.type !== 'archer' && (cmd === 'hold' || cmd === 'retreat' || cmd === 'bombard' || my(side, u.y) <= (F.homeY || 150) + (DF.home || 0))) {
      var dfe = defendFoe(rs, u, DF.reach || 300);
      if (dfe) return { kind: 'fight', target: dfe.id };
    }
    if (cmd === 'retreat') return standOrWalk(u, flankPost(rs, u, f, cmd), (F.retreat || {}).speedMul || 1.25);
    if (u.type === 'archer') {
      var s2 = autoShot(rs, u, true);
      if (cmd === 'storm' || cmd === 'bombard') {
        tp = flankPoint(rs, side, f);
        var ad = cmd === 'storm' ? 250 : ((F.bombard || {}).archerD || 300);
        if (tp && (cmd === 'bombard' || !(f.hornT > rs.t))) {
          var dt = dist(u, tp);
          if (dt > ad + 10) return { kind: 'post', to: pt(Math.round(u.x + (tp.x - u.x) * (dt - ad) / dt), Math.round(u.y + (tp.y - u.y) * (dt - ad) / dt)) };
          return { kind: 'aim', target: s2 ? s2.target : null };
        }
      }
      if (s2) {
        // COMMANDER IV «много стоят на месте» (cfg.bal.archerAim { r }): on «Атаковать» a shooter whose best target is farther than
        // r (the long, ~25 % shots at the edge of the 360 reach) and with no foe within r closes in to r between its shots, instead
        // of plinking from where it stands for the whole match (it still fires the moment it is reloaded — step 1)
        var AA = rs.cfg.bal && rs.cfg.bal.archerAim, tu9 = AA && cmd === 'attack' ? unit(rs, s2.target) : null, td9 = tu9 ? dist(u, tu9) : 0;
        if (tu9 && td9 > AA.r + 10 && !nearestFoe(rs, u, AA.r)) {
          // ...but never past the front-most own melee figure of the lane less AA.gap (the shooters stay behind their line)
          var fr9 = -Infinity;
          flankMembers(rs, side, lane).forEach(function (o) { if (o !== u && mobile(o) && o.type !== 'archer' && !carrying(o)) fr9 = Math.max(fr9, my(side, o.y)); });
          var k9 = (td9 - AA.r) / td9, to9 = pt(Math.round(u.x + (tu9.x - u.x) * k9), Math.round(u.y + (tu9.y - u.y) * k9));
          var cap9 = fr9 - (AA.gap != null ? AA.gap : 60);
          if (my(side, to9.y) > cap9) to9 = pt(to9.x, my(side, Math.round(cap9)));
          if (my(side, to9.y) > my(side, u.y) + 8) return { kind: 'post', to: to9 };
        }
        return { kind: 'aim', target: s2.target };
      }
      if (cmd === 'attack') {
        // one tile behind the rearmost melee figure of the flank (at the shooter line with none); never past the fort line unless ours
        // owner COMMANDER «застой» (cfg.bal.archerFront = gap): the shooters follow the FRONT-most melee figure at that gap, so the
        // line advances as a whole (the rearmost anchor dragged them home with every fresh landing)
        var AF = rs.cfg.bal && rs.cfg.bal.archerFront, rear = AF ? -Infinity : Infinity;
        flankMembers(rs, side, lane).forEach(function (o) { if (o !== u && mobile(o) && o.type !== 'archer' && !carrying(o)) rear = AF ? Math.max(rear, my(side, o.y)) : Math.min(rear, my(side, o.y)); });
        if (rear === Infinity || rear === -Infinity) return standOrWalk(u, flankPost(rs, u, f, 'hold'));
        var ty = clamp(rear - (AF || 50), 40, fortOurs(rs, side, isl) ? 960 : fortLine(rs, side, lane));
        return Math.abs(my(side, u.y) - ty) <= 8 ? { kind: 'stand' } : { kind: 'post', to: pt(u.x, my(side, Math.round(ty))) };
      }
      return standOrWalk(u, flankPost(rs, u, f, cmd));
    }
    // melee: foot / grenadier / horse
    var post, e;
    // tuning round 2 ANTI-STALL: a lane that stood still next to the enemy (stallStep) — this side's members charge
    if (f.pushT != null && F.stall) { var pe = nearestFoe(rs, u, (F.stall.r || 150) + 100); if (pe) return { kind: 'fight', target: pe.id }; }
    // design21 tuning pass (FLANK.loot { r, chase }): a flank member picks up a gold sack lying within loot.r of it and runs down
    // an enemy gold carrier within loot.chase (on even terms) — the haul the veteran's personal jobs did by hand
    // (GOLD.on false — owner, after Stage B: no looting / hauling in the real-time battle)
    var gl = goldOn() || !rs.rt, LT = gl && F.loot;
    if (LT && !capt && (cmd === 'attack' || cmd === 'hold' || cmd === 'storm') && !(f.hornT > rs.t)) {   // «Захватить форт» does not stop to loot
      var near = null, nd2 = Infinity;
      if (capacity(u) > 0) rs.sacks.forEach(function (sk) { var d2 = dist(u, sk); if (d2 <= (LT.r || 0) && d2 < nd2 - 1e-9) { nd2 = d2; near = sk; } });
      if (near && !nearestFoe(rs, u, K().CONTACT)) return { kind: 'post', to: pt(near.x, near.y) };
      var cr = null, cd = Infinity;
      rs.units.forEach(function (c) { if (c.side === foe && onField(c) && c.gold > 0 && dist(u, c) <= (LT.chase || 0) && dist(u, c) < cd - 1e-9) { cd = dist(u, c); cr = c; } });
      if (cr && chargeOk(rs, u, cr)) return { kind: 'fight', target: cr.id };
    }
    // tuning round 2 (FLANK.haul { r }): under a standing / advancing command a held own fort with gold left gets ONE loader — the
    // flank's nearest free carrier within haul.r walks into the yard (loads() fills it and sends it home), as the veteran's LOAD job
    var HL = gl && F.haul;
    if (HL && HL.r && (cmd === 'attack' || cmd === 'hold' || cmd === 'bombard') && capacity(u) > 0) {
      var hi = haulFort(rs, u, HL.r);
      if (hi) return { kind: 'post', to: pt(hi.yards[side].x, hi.yards[side].y) };
    }
    // owner, after Stage B (FLANK.push): an attack / a capture that holds its lane fort (push.ms; rubble at once) pushes on to the
    // lane's enemy tower / the Ставка — only its garrison (push.keep melee figures) stays in the fort. Only «Держать» and
    // «Отступить» stay put (the owner: after a fort is taken the troops always go on for the towers, the Ставка, the General)
    var pushT = cmd === 'attack' ? pushTarget(rs, u, isl) : null;
    if (cmd === 'hold' || cmd === 'bombard' || (cmd === 'attack' && fortOurs(rs, side, isl) && !pushT)) {
      post = flankPost(rs, u, f, cmd);
      // owner «после расстановки войска стоят — первую волну я веду сам»: a commanded side's held figure keeps the spot where it
      // stands (its deploy cell, the end of its own move, the line a reinforcement reached) instead of re-forming on the lane line
      if (cmd === 'hold' && commanded(rs, side)) { if (!u.hpost) u.hpost = pt(u.x, u.y); post = u.hpost; }
      if (cmd === 'bombard' && u.type === 'horse') {
        var gun = null;
        rs.units.forEach(function (c) { if (c.side === side && c.type === 'cannon' && onField(c) && laneOfUnit(c) === lane && (!gun || dist(c, u) < dist(gun, u))) gun = c; });
        if (gun) { var ge = nearestFoe(rs, gun, (F.storm || {}).diveR || 100); if (ge) return { kind: 'fight', target: ge.id }; }
      }
      e = holdFight(rs, u, post);
      // a held line lets a stronger enemy come on (it stays the defender): it charges out only on even terms
      if (e && (dist(u, e) <= K().CONTACT || chargeOk(rs, u, e))) return { kind: 'fight', target: e.id };
      return standOrWalk(u, post);
    }
    // ADDENDUM 27 «Захватить форт»: only the enemies that bar the way (capture.aggro) are fought on the march to the lane fort
    e = nearestFoe(rs, u, capt ? Math.min(aggroOf(rs, u), (F.capture || {}).aggro || 90) : aggroOf(rs, u));
    var cmdr = !!(rs.cfg && rs.cfg.bal);                          // V14 COMMANDER «атака = натиск»: no waiting for even odds / laggards
    if (cmd === 'attack') {
      // COMMANDER IV «молот и наковальня» (bal.hammer): the lane's horse / light riders do not run into the front — while the enemy
      // is near and the lane's foot line is not yet locked in melee they wait on the lane's wing behind the line; once ≥ pinN of
      // the line are in contact they charge the nearest pinned enemy (never a Rook head on) from the side
      var HM = rs.cfg.bal && rs.cfg.bal.hammer;
      if (HM && !(u.hero && !multiH(rs)) && !u.rook && (u.type === 'horse' || (u.type === 'skirmisher' && u.light)) && !(e && dist(u, e) <= K().CONTACT)) {
        var pinned = null, pd = Infinity, front = -Infinity, nLine = 0, inC = 0, pinN = HM.pinN || 2;
        flankMembers(rs, side, lane).forEach(function (o) {
          if (o === u || !mobile(o) || o.type === 'horse' || o.type === 'archer' || o.type === 'cannon' || o.light || carrying(o)) return;
          nLine++; front = Math.max(front, my(side, o.y));
          var oe = nearestFoe(rs, o, K().CONTACT);
          if (oe) { inC++; var d3 = dist(u, oe); if (!oe.rook && d3 < pd - 1e-9) { pd = d3; pinned = oe; } }
        });
        if (inC >= pinN && pinned && pd <= (HM.strikeR || 320)) return { kind: 'fight', target: pinned.id };
        if (e && nLine >= pinN && inC < pinN) {
          var LX = (K().LANES || {})[lane] || 300, dx = lane === 'L' ? -1 : lane === 'R' ? 1 : (u.uid % 2 ? 1 : -1);
          var wp = pt(clamp(LX + dx * (HM.wingX || 80), 30, K().FIELD.w - 30), my(side, Math.round(Math.max(40, front - (HM.back || 90)))));
          return dist(u, wp) <= 12 ? { kind: 'stand' } : { kind: 'post', to: wp };
        }
      }
      // COMMANDER IV «Ладья ведёт строй» (bal.rook.lead): the lane's foot do not run ahead of their Rook tank — out of contact, a
      // foot figure more than lead px in front of the lane's leading Rook (and not far ahead of it: it is no straggler) stands
      // at its shoulder, so the line arrives together behind the tank instead of trickling in one by one
      var RKL = rs.cfg.bal && rs.cfg.bal.rook && rs.cfg.bal.rook.lead;
      if (RKL != null && u.type === 'foot' && !u.hero && !(e && dist(u, e) <= K().CONTACT)) {
        var rk = null;
        flankMembers(rs, side, lane).forEach(function (o) { if (o.rook && mobile(o) && !carrying(o) && (!rk || my(side, o.y) > my(side, rk.y))) rk = o; });
        var ahead = rk ? my(side, u.y) - my(side, rk.y) : 0;
        if (rk && ahead > RKL && ahead < (rs.cfg.bal.rook.leash || 260)) return { kind: 'stand' };
      }
      // (tuning round 2: an enemy in melee contact is always fought — chargeOk only stops a walk INTO a fight from range)
      if (e && (cmdr || dist(u, e) <= K().CONTACT || chargeOk(rs, u, e))) return { kind: 'fight', target: e.id };
      if (e && !capt) return { kind: 'wait', target: e.id };      // the wave closes up before it charges (no one-by-one arrival);
      // a capture does not stop for an enemy it cannot charge: it marches on to the fort (and fights only on contact)
      var t = pushT || f.objective || (isl ? 'gate:' + isl.id : null);
      if (!t) return null;
      var rp = rallyPoint(rs, u);
      if (rp && !(cmdr && rp.wait)) return rp.wait ? { kind: 'wait', target: t } : { kind: 'rally', target: t, to: rp };
      if (!cmdr && paced(rs, u)) return { kind: 'wait', target: t };
      return { kind: 'march', target: t };
    }
    // storm: the horn (gather), then one charge at the objective; late cards hurry to the banner and charge in pairs
    var banner = pt((K().LANES || {})[lane] || 300, my(side, f.line)), gR = (F.storm || {}).gatherR || 100;
    if (f.hornT && f.hornT > rs.t) {
      var g = stormGather(rs, side, lane), ec = nearestFoe(rs, u, K().CONTACT);
      if (ec) return { kind: 'fight', target: ec.id };
      return dist(u, g) <= gR ? { kind: 'stand' } : { kind: 'post', to: g };
    }
    if (!u.wave && my(side, u.y) < my(side, banner.y) - gR) {
      var el = nearestFoe(rs, u, K().CONTACT);
      if (el) return { kind: 'fight', target: el.id };
      return dist(u, banner) <= gR ? { kind: 'stand' } : { kind: 'post', to: banner, mul: (F.join || {}).catchUpMul || 1.2 };
    }
    var obj = f.objective;
    if (!obj || !targetLive(rs, side, obj)) { var nf = nearestFoe(rs, u, Infinity); obj = nf ? nf.id : null; }
    if (!obj) return null;
    if (u.type === 'horse') {
      var op = targetPoint(rs, side, obj), contact = flankMembers(rs, side, lane).some(function (o) {
        return o !== u && mobile(o) && o.type !== 'horse' && o.type !== 'archer' && (inFight(o) || !!nearestFoe(rs, o, K().CONTACT));
      });
      if (contact && op) {
        var dv = null, dd = Infinity;
        rs.units.forEach(function (x) {
          if (x.side !== foe || !onField(x) || (x.type !== 'archer' && x.type !== 'cannon' && x.type !== 'gunner')) return;
          if (dist(x, op) <= ((F.storm || {}).diveR || 100) && dist(x, u) < dd - 1e-9) { dd = dist(x, u); dv = x; }
        });
        if (dv) return { kind: 'march', target: dv.id };
      } else if (!cmdr && paced(rs, u)) return { kind: 'wait', target: obj };
    } else if (!cmdr && paced(rs, u)) return { kind: 'wait', target: obj };
    if (e && (cmdr || dist(u, e) <= K().CONTACT || chargeOk(rs, u, e, (F.engage || {}).storm || 1))) return { kind: 'fight', target: e.id };
    if (e) return { kind: 'wait', target: e.id };
    return { kind: 'march', target: obj };
  }
  /** FLANK.push: the structure an attacking melee figure u pushes on to (null: it stays) — structures in play, its lane fort ours
   *  (held push.ms) or rubble, the lane not out-weighed (flankPower ratio ≥ push.ratio), at least push.min melee figures besides
   *  the garrison, and u is not one of that garrison (the push.keep own melee figures nearest the fort) */
  /** owner «игра про командование» (bal.command, COMMANDER III/IV): a human side's lanes never progress on their own */
  function commanded(rs, side) { return !!(rs.cfg.bal && rs.cfg.bal.command && rs.cfg.human && rs.cfg.human.indexOf(side) >= 0); }
  function pushTarget(rs, u, isl) {
    var PS = FK().push, side = u.side;
    if (PS && rs.cfg.bal && rs.cfg.bal.push) PS = Object.assign({}, PS, rs.cfg.bal.push);   // НАТИСК: a lane pushes with fewer figures
    if (!PS || PS.on === false || !structOn(rs) || !isl || !fortOurs(rs, side, isl)) return null;
    if (commanded(rs, side)) return null;                               // owner «командование»: the player's lane stops at its fort until told to storm
    if (!isl.rubble && rs.t - (isl.ownT || 0) < (PS.ms || 0)) return null;
    var tg = stormStruct(rs, side, laneOfUnit(u));
    if (!tg || !targetLive(rs, side, tg)) return null;
    if (PS.ratio && flankPower(rs, side, laneOfUnit(u)).ratio < PS.ratio) return null;   // a losing lane holds its fort
    var mel = flankMembers(rs, side, laneOfUnit(u)).filter(function (o) { return mobile(o) && o.type !== 'archer' && !carrying(o) && !o.order; });
    var kp = isl.rubble ? 0 : PS.keep || 0;
    if (PS.min && mel.length < PS.min + kp) return null;                 // too few to push: the lane waits for its cards
    if (kp > 0) {
      var ds = function (o) { return dist(o, isl); };
      var keep = mel.filter(function (o) { return o.type !== 'horse'; }).sort(function (a, b) { return ds(a) - ds(b) || a.uid - b.uid; }).slice(0, kp);
      if (keep.indexOf(u) >= 0) return null;
    }
    return tg;
  }
  /** FLANK.haul: the lane fort u should walk into to load its gold (null: none) — the fort is ours, holds gold, and no own free
   *  carrier stands inside; u is the flank's nearest free carrier (no order, not fighting, room to carry) within r of the yard */
  function haulFort(rs, u, R) {
    var side = u.side, lane = laneOfUnit(u), isl = laneFort(rs, lane);
    if (!isl || isl.owner !== side || isl.gold <= 0) return null;
    var y = isl.yards[side], best = null, bd = Infinity;
    for (var i = 0; i < rs.units.length; i++) {
      var o = rs.units[i];
      if (o.side !== side || !onField(o) || !mobile(o) || carrying(o) || capacity(o) <= 0) continue;
      if (islandAt(rs, o) === isl) return null;                      // a loader already stands inside
      if (o.order || inFight(o) || laneOfUnit(o) !== lane) continue;
      var d = dist(o, y);
      if (d <= R && d < bd - 1e-9) { bd = d; best = o; }
    }
    return best === u ? isl : null;
  }
  /** the storm horn's gathering point: the centroid of the flank's mobile figures (its banner with none) */
  function stormGather(rs, side, lane) {
    var n = 0, x = 0, y = 0;
    flankMembers(rs, side, lane).forEach(function (u) { if (mobile(u) && !carrying(u)) { n++; x += u.x; y += u.y; } });
    var f = rs.flank[side][lane];
    return n ? pt(Math.round(x / n), Math.round(y / n)) : pt((K().LANES || {})[lane] || 300, my(side, f.line));
  }
  /** the automatic shot of an idle weapon under its flank: bombard → the flank target when it can be fired at, at q + bombard.q;
   *  otherwise autoShot → { target, q } | null */
  function flankShot(rs, w) {
    var f = rs.flank[w.side][laneOfUnit(w)], q0 = autoQ(rs, w.side), qb = Math.min(1, Math.round((q0 + ((FK().bombard || {}).q || 0)) * 100) / 100);
    if (f.cmd === 'bombard' && f.objective && canShootNow(rs, w)) {
      var t = normTarget(w, f.objective), T = parseTarget(rs, t);
      if (T && (T.kind === 'fort' || T.kind === 'struct') && w.type === 'archer') T = null;
      var so0 = T && fireTargetOk(rs, w.side, T, w) ? shotOdds(rs, w.id, T) : null;
      // never into a line blocked by a fort that is not the enemy's (own / neutral forts would eat the ball)
      var bi = so0 && so0.blocked ? island(rs, so0.blocked) : null;
      if (so0 && so0.inRange && (!bi || (bi.owner !== w.side && bi.owner !== 'npc'))) return { target: t, q: qb };
    }
    var b = autoShot(rs, w);
    if (!b) return null;
    return { target: b.target, q: f.cmd === 'bombard' ? qb : q0 };
  }
  /** per step (before both sides resolve): pending order clears, horn ends, storm pairs, bombard retargets, retreat → hold,
   *  arrivals, the «Помощник» auto-retreat */
  function flankStep(rs, out) {
    var F = FK(), A = F.assist || {};
    rs.units.forEach(function (u) {
      if (u.clearT == null || u.actT > rs.t) return;
      u.clearT = null;
      if (u.order && !(carrying(u) && (u.order.kind === 'home' || u.order.kind === 'loop'))) { u.order = null; ev(rs, out, { t: 'order', id: u.id, order: null }); }
    });
    if (F.stall && F.stall.ms) stallStep(rs, out);
    SIDES.forEach(function (side) {
      WINGS.forEach(function (lane) {
        if (rs.over) return;
        var f = rs.flank[side][lane], mem = flankMembers(rs, side, lane), idle = mem.filter(function (u) { return !u.order && !carrying(u); });
        var foe = other(side);
        if (f.cmd === 'storm') {
          if (f.objective && f.objective.indexOf('gate:') === 0) {
            var si = island(rs, f.objective.slice(5));
            if (si && si.rubble) f.objective = stormStruct(rs, side, lane);
          }
          // STAGE B: a destroyed tower → the storm goes on to the Ставка (a fallen General's Camp: turn mode)
          // (HQ FIX: a centre storm on a tower while the Ставка was shielded turns on the Ставка once it is open)
          if (f.objective && isStructT(f.objective) && (!targetLive(rs, side, f.objective) ||
              (lane === 'C' && f.objective.indexOf('tower:') === 0 && structOn(rs) && !hqShielded(rs, foe) && !rs.structs[foe].hq.down))) f.objective = stormStruct(rs, side, lane);
          if (f.hornT != null && rs.t >= f.hornT) {
            f.hornT = null;
            var wid = 'w' + (rs.waveN = (rs.waveN || 0) + 1), ids = [];
            // the charge wave: the figures at the gathering (a straggler far behind joins later as a «late» pair)
            var hg = stormGather(rs, side, lane), hR = 2 * ((F.storm || {}).gatherR || 100);
            idle.forEach(function (u) { if (mobile(u) && dist(u, hg) <= hR) { u.wave = wid; ids.push(u.id); } });
            ev(rs, out, { t: 'wave', side: side, lane: lane, wave: wid, ids: ids, storm: true });
          } else if (f.hornT == null) {
            var banner = pt((K().LANES || {})[lane] || 300, my(side, f.line)), R = (F.storm || {}).gatherR || 100;
            var late = idle.filter(function (u) { return mobile(u) && !u.wave && dist(u, banner) <= R; });
            if (late.length >= ((F.join || {}).pair || 2)) {
              var w2 = 'w' + (rs.waveN = (rs.waveN || 0) + 1);
              late.forEach(function (u) { u.wave = w2; });
              ev(rs, out, { t: 'wave', side: side, lane: lane, wave: w2, ids: late.map(function (u) { return u.id; }), storm: true });
            }
          }
          if (!f.arrived && f.objective && isStructT(f.objective) && idle.some(function (u) { var op0 = targetPoint(rs, side, f.objective); return mobile(u) && op0 && dist(u, op0) <= K().CONTACT; })) {
            f.arrived = true; ev(rs, out, { t: 'flankArrive', side: side, lane: lane, cmd: 'storm', objective: f.objective });
          }
          // design21 tuning pass (FLANK.storm.abort): once the charge is under way (checked once a second), a storm whose flank
          // falls under abort × the defenders within abortR of its objective (fort / home terrain counted) turns to «Держать»
          // instead of dying piecemeal at the gate
          var ST = F.storm || {};
          if (ST.abort && f.hornT == null && f.objective && rs.t % 1000 === 0 && !rs.over && !commanded(rs, side)) {   // owner «командование»: the player's storm stands until he changes it
            var op = targetPoint(rs, side, f.objective), own = 0, def = 0, R2 = ST.abortR || 200;
            var pw2 = function (o) { return (power(o, true) || 0) * o.hp / hpMax(o.type); };
            if (op) {
              idle.forEach(function (u) { if (mobile(u)) own += pw2(u); });
              rs.units.forEach(function (e) { if (e.side === foe && onField(e) && mobile(e) && alive(e) && dist(e, op) <= R2) def += pw2(e); });
              var oi = f.objective.indexOf('gate:') === 0 ? island(rs, f.objective.slice(5)) : null;
              if (oi && !oi.rubble && oi.owner === foe) def *= 1 + (oi.bonus || 0) / 10;
              else if (isStructT(f.objective) && K().TERRAIN.home) def *= 1 + K().TERRAIN.home / 10;
              if (def > 0 && own < ST.abort * def) setFlank(rs, side, lane, 'hold', null, 'auto', out);
            }
          }
        } else if (f.cmd === 'bombard') {
          if (!targetLive(rs, side, f.objective)) f.objective = bombardTarget(rs, side, lane);
          if (!f.objective) {
            if (f.idleT == null) f.idleT = rs.t;
            else if (rs.t - f.idleT >= ((F.bombard || {}).idleMs || 3000)) setFlank(rs, side, lane, 'hold', null, 'auto', out);
          } else f.idleT = null;
        } else if (f.cmd === 'retreat') {
          var home = idle.every(function (u) { return !mobile(u) || dist(u, flankPost(rs, u, f, 'retreat')) <= 12; });
          if (home && !f.arrived) { f.arrived = true; ev(rs, out, { t: 'flankArrive', side: side, lane: lane, cmd: 'retreat' }); }
          if (home || rs.t >= f.untilT) setFlank(rs, side, lane, (F.retreat || {}).then || 'hold', F.homeY || 150, 'auto', out);
        } else if (f.cmd === 'hold' && !f.arrived && idle.some(mobile) && idle.every(function (u) { return !mobile(u) || dist(u, flankPost(rs, u, f, 'hold')) <= 12; })) {
          f.arrived = true; ev(rs, out, { t: 'flankArrive', side: side, lane: lane, cmd: 'hold' });
        }
        // «Помощник» auto-retreat (cfg.assist[side]): an advancing flank out-powered (ratio < assist.autoRetreat) with enemies in our
        // half falls back by itself (checked once a second)
        if (rs.cfg.assist && rs.cfg.assist[side] && rs.t % 1000 === 0 && (f.cmd === 'attack' || f.cmd === 'capture' || f.cmd === 'storm' || f.cmd === 'bombard')) {
          var fp = flankPower(rs, side, lane), H = K().FIELD.h;
          var press = rs.units.some(function (e) { return e.side !== side && onField(e) && mobile(e) && laneOf(e.x) === lane && my(side, e.y) < H / 2; });
          if (press && fp.foe > 0 && fp.ratio < (A.autoRetreat || 0.55) && !commanded(rs, side)) setFlank(rs, side, lane, 'retreat', null, 'auto', out);   // (command mode: only the player retreats his lanes)
        }
      });
    });
  }
  /** tuning round 2 ANTI-STALL (FLANK.stall { r, ms, quietMs }; the owner: "армии стоят рядом и не бьются"). Per lane: a lane is
   *  active while a figure in it fights (stall.shots: or one of its weapons fired within quietMs — off: arrows and balls flying
   *  over two armies that stand still is still a stall) (f.actT = the last active ms, on both sides'
   *  flank state). When opposing mobile figures stand within r of each other in a lane that has been quiet for ms, the side with
   *  more lane power (Σ power × hp share; a tie: fewer forts held, then fewer points, then both) gets f.pushT: its flank members
   *  there charge the nearest enemy within r + 100 whatever the command or the local odds (chargeOk), until the lane fights again.
   *  Events { t:'stallBreak', side, lane }. */
  function stallStep(rs, out) {
    var ST = FK().stall, t = rs.t || 0, R = ST.r || 150, Q = ST.quietMs || 4000;
    // a melee unit's personal attack order that made no progress for stall.stuckMs (no fight, moved < 10: e.g. wedged between a
    // fort and the field edge) is dropped — the unit goes back to its flank's command
    if (ST.stuckMs) rs.units.forEach(function (u) {
      if (!mobile(u) || weapon(u) || !u.order || u.order.kind !== 'attack' || inFight(u)) { u.stuckP = null; return; }
      if (!u.stuckP || dist(u, u.stuckP) > 10) { u.stuckP = { x: u.x, y: u.y, t: t }; return; }
      if (t - u.stuckP.t >= ST.stuckMs) { u.stuckP = null; u.order = null; ev(rs, out, { t: 'order', id: u.id, order: null, why: 'stuck' }); }
    });
    WINGS.forEach(function (lane) {
      var f1 = rs.flank.p1[lane], f2 = rs.flank.p2[lane], inLane = [], act = false;
      rs.units.forEach(function (u) {
        if (!onField(u) || laneOf(u.x) !== lane) return;
        if ((mobile(u) && u.actT > t) || (ST.shots && weapon(u) && u.firedT != null && t - u.firedT < Q)) act = true;
        if (mobile(u) && alive(u)) inLane.push(u);
      });
      if (f1.actT == null) f1.actT = f2.actT = t;
      if (act) { f1.actT = f2.actT = t; f1.pushT = f2.pushT = null; return; }
      // a push that found no fight in another ms (its side's figures there are busy elsewhere): both sides push
      if ((f1.pushT != null) !== (f2.pushT != null) && t - (f1.pushT != null ? f1.pushT : f2.pushT) >= ST.ms) {
        [f1, f2].forEach(function (f, i) { if (f.pushT == null) { f.pushT = t; ev(rs, out, { t: 'stallBreak', side: SIDES[i], lane: lane }); } });
        return;
      }
      if (f1.pushT != null || f2.pushT != null || t - f1.actT < ST.ms) return;
      var near = inLane.some(function (u) { return u.side === 'p1' && inLane.some(function (v) { return v.side === 'p2' && dist(u, v) <= R; }); });
      if (!near) return;
      var pw = { p1: 0, p2: 0 };
      inLane.forEach(function (u) { pw[u.side] += (power(u, true) || 0) * u.hp / hpMax(u.type); });
      var who = pw.p1 > pw.p2 + 1e-9 ? ['p1'] : pw.p2 > pw.p1 + 1e-9 ? ['p2'] : null;
      if (!who) {
        var nf = function (s2) { return rs.islands.filter(function (i) { return i.owner === s2 && !i.rubble; }).length; };
        var a = nf('p1'), b = nf('p2'), sa = score(rs, 'p1').total, sb = score(rs, 'p2').total;
        who = a !== b ? [a < b ? 'p1' : 'p2'] : sa !== sb ? [sa < sb ? 'p1' : 'p2'] : ['p1', 'p2'];
      }
      who.forEach(function (s2) { rs.flank[s2][lane].pushT = t; ev(rs, out, { t: 'stallBreak', side: s2, lane: lane }); });
    });
  }
  /** a fort changed hands: a storm on it turns into hold (FLANK.storm.afterFort); an attack on it has arrived */
  function flankCaptured(rs, isl, side, out) {
    if (!flankOn(rs)) return;
    WINGS.forEach(function (lane) {
      var f = rs.flank[side][lane];
      if (f.objective !== 'gate:' + isl.id) return;
      if (f.cmd === 'storm') {
        ev(rs, out, { t: 'flankArrive', side: side, lane: lane, cmd: 'storm', objective: f.objective });
        var af = (FK().storm || {}).afterFort || 'hold', nx = af === 'push' && structOn(rs) ? stormStruct(rs, side, lane) : null;
        // owner, after Stage B (afterFort 'push'): the storm goes straight on to the lane's enemy tower / the Ставка
        if (nx) { f.objective = nx; ev(rs, out, { t: 'flank', side: side, lane: lane, cmd: 'storm', line: f.line, objective: nx, by: 'auto' }); }
        else setFlank(rs, side, lane, af === 'push' ? 'hold' : af, null, 'auto', out);
      } else if ((f.cmd === 'attack' || f.cmd === 'capture') && !f.arrived) { f.arrived = true; ev(rs, out, { t: 'flankArrive', side: side, lane: lane, cmd: f.cmd, objective: f.objective }); }
    });
  }
  /** FORTS.captureMs (real time): a fort with one side's units inside, no living enemy inside and not already that side's is
   *  captured after captureMs (isl.capture = { side, since, p 0..1 }; events captureStart, capturing every 500 ms, captureStop, then capture) */
  function captureMs(rs) { var F = K().FORTS || {}; return rs.rt && F.captureMs > 0 ? F.captureMs : 0; }
  function updateCaptures(rs, out) {
    var ms = captureMs(rs);
    if (!ms) return;
    rs.islands.forEach(function (isl) {
      if (rs.over || isl.rubble) return;            // rubble (owner, after Stage B): nothing left to capture
      var n = { p1: 0, p2: 0 }, first = { p1: null, p2: null };
      rs.units.forEach(function (u) { if (onField(u) && mobile(u) && alive(u) && inside(u, isl)) { n[u.side]++; if (!first[u.side]) first[u.side] = u; } });
      var s = n.p1 && !n.p2 ? 'p1' : n.p2 && !n.p1 ? 'p2' : null;
      if (!s || s === isl.owner) { if (isl.capture) { ev(rs, out, { t: 'captureStop', island: isl.id, side: isl.capture.side }); isl.capture = null; } return; }
      if (!isl.capture || isl.capture.side !== s) { isl.capture = { side: s, since: rs.t, p: 0 }; ev(rs, out, { t: 'captureStart', island: isl.id, side: s, ms: ms }); return; }
      var el = rs.t - isl.capture.since;
      isl.capture.p = Math.min(1, Math.round(el / ms * 1000) / 1000);
      if (el >= ms) { isl.capture = null; capture(rs, isl, s, first[s], false, out); }
      else if (el % 500 === 0) ev(rs, out, { t: 'capturing', island: isl.id, side: s, ms: el, of: ms });
    });
  }
  /** a fort whose defenders are gone: taken at once (turn mode / captureMs 0), else the capture timer starts (updateCaptures) */
  function takeFort(rs, isl, side, by, fought, out) {
    var ms = captureMs(rs);
    if (isl.rubble && rs.rt && wearK()) return;      // owner, after Stage B: rubble is never captured
    if (!ms) return capture(rs, isl, side, by, fought, out);
    if (isl.owner === side || (isl.capture && isl.capture.side === side)) return;
    isl.capture = { side: side, since: rs.t, p: 0 };
    ev(rs, out, { t: 'captureStart', island: isl.id, side: side, ms: ms, by: by ? by.id : null });
  }
  /** captureOf(rs, islandId) → { side, ms, of, pct } while a capture runs, else null */
  function captureOf(rs, id) {
    var isl = island(rs, id), ms = captureMs(rs);
    if (!isl || !isl.capture || !ms) return null;
    var el = Math.max(0, rs.t - isl.capture.since);
    return { side: isl.capture.side, ms: el, of: ms, pct: Math.min(100, Math.round(el / ms * 100)) };
  }

  /** a unit (and a cannon's gunners) joins another flank */
  function setWing(rs, u, lane) {
    u.wing = lane;
    if (u.type === 'cannon') gunnersOf(rs, u).forEach(function (g) { g.wing = lane; });
  }
  // ---------------------------------------------------------------- ADDENDUM 22: real time
  /* tick(rs, ms): the battle advances by ms in fixed TIME.stepMs steps (the remainder carries in rs.acc). Each step: t += step,
   * round = 1 + floor(t / roundMs) (for the round-based stats / knobs), elixir += ELIXIR.perSec × step (capped, both sides),
   * the fight cooldowns that ran out end (acted / helped), then each side resolves (resolveSide: fire → moves → fights → hold
   * → loads; the order of the two sides alternates step by step), then the wipe check and the battle-time safety cap. */
  function doTick(rs, ms, out) {
    if (!rs.rt) { rs.rt = true; rs.t = rs.t || 0; rs.acc = 0; rs.stepN = rs.stepN || 0; pauseGold(rs); }
    var step = TM().stepMs;
    rs.acc = (rs.acc || 0) + ms;
    while (rs.acc >= step - 1e-9 && !rs.over) { rs.acc -= step; stepOnce(rs, out); }
    if (rs.acc < 1e-9) rs.acc = 0;
  }
  function stepOnce(rs, out) {
    var X = K(), T = TM(), step = T.stepMs;
    rs.t += step; rs.stepN++; rs.ply = rs.stepN;
    rs.round = 1 + Math.floor(rs.t / T.roundMs);
    var E = X.ELIXIR, add = (E.perSec || 0) * step / 1000, LT = E.late;
    // ADDENDUM 27 STAGE B: an overtime fills at its own multiplier (×2, then ×3)
    if (rs.ot) add *= rs.ot.mul || 1;
    else if (rs.cfg.bal && rs.cfg.bal.late) finaleStep(rs, out);
    // design21 §3 «Двойной эликсир»: the fill × late.mul in the last late.ms of the 5:00 clock (rs.elixirMul = late.mul; event x2 once)
    else if (LT && LT.ms > 0 && rs.t > clockEnd(rs) - lateMs(rs, LT.ms) && !(rs.cfg.bal && rs.cfg.bal.late)) {
      add *= LT.mul || 1;
      if (rs.elixirMul === 1 && (LT.mul || 1) !== 1) { rs.elixirMul = LT.mul; ev(rs, out, { t: 'x2', ms: LT.ms, mul: LT.mul, endT: clockEnd(rs) }); }
    }
    var V9 = v9on(rs);
    if (!V9) SIDES.forEach(function (s) {                 // V9: the same fill runs in v9Step (earn 'elixir')
      rs.elixir[s] = Math.min(E.cap, Math.round((rs.elixir[s] + add) * 1000) / 1000);
      if (rs.fullT) rs.fullT[s] = rs.elixir[s] >= E.cap - 1e-9 ? (rs.fullT[s] == null ? rs.t : rs.fullT[s]) : null;
    });
    if (V9) v9Step(rs, out);                              // income, the merged groups' Generals, auto-reinforcements
    // MORALE.ms: the banner is raised ms after the General's fall (event moraleEnd)
    var MS = (X.MORALE || {}).ms;
    if (MS > 0) SIDES.forEach(function (s) {
      var cp = rs.camps[s];
      if (cp.fallen && !cp.rallied && rs.t - (cp.fallenT || 0) >= MS) { cp.rallied = true; ev(rs, out, { t: 'moraleEnd', side: s }); }
    });
    if (flankOn(rs)) flankStep(rs, out);
    if (genCfg(rs)) generalStep(rs, out);                 // owner COMMANDER: an out General marches, and foes in contact fight him
    if (structOn(rs)) structFire(rs, out);
    rs.units.forEach(function (u) {
      if (u.acted && !(u.actT > rs.t)) u.acted = false;
      if (u.helped && !(u.helpT > rs.t)) u.helped = false;
    });
    // which side resolves first this step: a seeded coin per step (a plain alternation would beat in time with the units' walk
    // periods and hand one seat the first strike)
    var order = RNG().hash32((rs.diceSeed ^ 0x51DE) >>> 0, rs.stepN, 7) & 1 ? ['p1', 'p2'] : ['p2', 'p1'];
    for (var i = 0; i < 2 && !rs.over; i++) resolveSide(rs, order[i], out);
    if (!rs.over) updateCaptures(rs, out);
    if (!rs.over) clumpStep(rs);                          // ADDENDUM 30: set the per-side anti-blob warn flag for this tick
    if (!rs.over && V9) updateAreas(rs, out);            // V9: the village / rice field capture timers
    if (!rs.over && rs.heroes) heroStep(rs, out);         // COMMANDER IV: hero revive + the AI's skill casts
    rs.cmd = [];
    if (!rs.over) wipeCheck(rs, out);
    if (!rs.over && structOn(rs)) overtimeStep(rs, out);
    // owner COMMANDER «3 минуты — жёсткий стоп»: the engine ends the match itself at bal.clockMs (headless sims stop at 3:00 too)
    if (!rs.over && rs.cfg.bal && rs.cfg.bal.hardStop && rs.cfg.bal.clockMs && rs.t >= rs.cfg.bal.clockMs) {
      ev(rs, out, { t: 'timeUp', round: rs.round, side: rs.side });
      if (structOn(rs)) decideTime(rs, out); else decidePoints(rs, 'time', out);
    }
    if (!rs.over && rs.t >= T.capMs) decidePoints(rs, 'limit', out);
  }
  /** ADDENDUM 30: set rs.clump[side] — true when ≥ CLUMP.n own mobile figures bunch within CLUMP.r of one of them AND that figure
   *  is inside an enemy cannon / mortar's range (an AoE deathtrap). A per-tick warn flag the UI reads; no effect on the sim logic. */
  function clumpStep(rs) {
    if (!rs.clump) rs.clump = { p1: false, p2: false };
    var CL = K().CLUMP || { r: 70, n: 6 }, r = CL.r || 70, n = CL.n || 6;
    var guns = rs.units.filter(function (u) { return (u.type === 'cannon' || u.type === 'mortar') && onField(u) && crewed(rs, u); });
    SIDES.forEach(function (side) {
      var foeGuns = guns.filter(function (g) { return g.side !== side; });
      var mob = rs.units.filter(function (u) { return u.side === side && onField(u) && mobile(u) && u.hp > 0; });
      var flag = false;
      for (var i = 0; i < mob.length && !flag; i++) {
        var p = mob[i], c = 0;
        for (var j = 0; j < mob.length; j++) if (dist(mob[j], p) <= r) c++;
        if (c < n) continue;
        for (var g = 0; g < foeGuns.length; g++) if (dist(p, foeGuns[g]) <= (weaponKnob(foeGuns[g], rs).range || 0)) { flag = true; break; }
      }
      rs.clump[side] = flag;
    });
  }
  /** step(rs, ms) → events: apply(rs, { kind: 'tick', ms }) */
  function stepApi(rs, ms) { return apply(rs, { kind: 'tick', ms: ms == null ? TM().stepMs : ms }).events; }

  // ---------------------------------------------------------------- end of turn
  function endTurn(rs, out) {
    if (rs.rt) return;                                   // ADDENDUM 22: no turns in real time (harmless for old callers)
    var side = rs.side, X = K();
    resolveSide(rs, side, out);
    if (rs.over) return;
    switchSide(rs, side, out);
  }
  /** one side's resolution (a turn's endTurn, or one real-time step of that side): fire → moves → fights → hold → loads */
  function resolveSide(rs, side, out) {
    var X = K(), queue = [], arrived = {};
    // 0. attack orders whose target is gone clear (→ auto-march)
    rs.units.forEach(function (u) {
      if (u.side !== side || !u.order || u.order.kind !== 'attack' || orderLive(rs, u)) return;
      u.order = null; ev(rs, out, { t: 'order', id: u.id, order: null });
    });
    // 1. ranged fire (uid order): ordered weapons at their target in range; idle / holding weapons at their best target
    rs.units.slice().forEach(function (w) {
      if (rs.over || w.side !== side || !unit(rs, w.id) || !weapon(w) || heldFire(rs, w)) return;   // held: only manual fire
      var tgt = null, qq = autoQ(rs, side);
      if (w.order && w.order.kind === 'attack') {
        if (shootsOrder(rs, w) && canShootNow(rs, w) && shotOdds(rs, w.id, w.order.target).inRange) tgt = w.order.target;
        else if (rs.auto && rs.cfg.enRoute && structTarget(rs, w.order.target) && canShootNow(rs, w)) {
          var bt = autoShot(rs, w); if (bt && !structTarget(rs, bt.target)) { tgt = bt.target; if (bt.q != null) qq = bt.q; }  // en-route: shoot a foe barring the way to the tower
        }
      } else if (rs.auto && (!w.order || holding(w))) {
        var b = !w.order && flankOn(rs) ? flankShot(rs, w) : autoShot(rs, w);
        if (b) { tgt = b.target; if (b.q != null) qq = b.q; }
      } else if (rs.auto && rs.cfg.enRoute && w.order && w.order.kind === 'move' && canShootNow(rs, w)) {
        var bm = autoShot(rs, w); if (bm && !structTarget(rs, bm.target)) { tgt = bm.target; if (bm.q != null) qq = bm.q; }  // en-route: shoot a foe blocking the march
      }
      if (tgt && !fireWhy(rs, side, w.id, tgt)) doFire(rs, side, w.id, tgt, out, qq, true);
    });
    if (!rs.over) wipeCheck(rs, out);
    if (rs.over) return;
    // 2. moves, uid order (AUTO.wave: lanes whose idle units gathered at the rally line are released first)
    updateWaves(rs, side, out);
    rs.units.slice().forEach(function (u) {
      if (u.side !== side || !unit(rs, u.id) || !onField(u) || u.type === 'gunner' || u.type === 'mortar') return;   // ADDENDUM 30: a mortar never moves
      if (weapon(u) && firedNow(rs, u)) return;                      // it fired: no walk this turn / step
      // a target felled by this turn's fire: the order clears and the unit marches on
      if (u.order && u.order.kind === 'attack' && !orderLive(rs, u)) { u.order = null; if (!chainOrder(rs, u, out)) ev(rs, out, { t: 'order', id: u.id, order: null }); }
      if (u.order && holding(u)) {
        // holding: stands its ground and fights an enemy in contact
        if (rs.auto && mobile(u) && !carrying(u)) {
          // owner COMMANDER «стоят на месте»: a held COMMANDER figure gets the same HOLD.engage leash (cfg.bal.holdLeash)
          if (holdSide(rs, u.side) || (rs.cfg.bal && rs.cfg.bal.holdLeash)) {
            // owner V10 set5 «после марша — бей ближайшего»: a held unit that reached its hold point ENGAGES the nearest foe
            // within HOLD.engage of the POST (u.order.to) and steps out to it — it does not just stand. The leash is anchored to
            // the post (not the drifting unit), so it never advances up the lane: a foe must come within HOLD.engage of the post.
            var post = u.order.to || u, R = (X.HOLD || {}).engage || X.CONTACT;
            var he = nearestFoe(rs, u, R);
            if (he && dist(he, post) <= R) {
              var tp = targetPoint(rs, side, he.id);
              walk(rs, u, tp, { tp: tp, targetId: he.id, budget: paceOf(rs, u), auto: true }, out);
              if (dist(u, tp) <= X.CONTACT) queue.push({ id: u.id, target: he.id, src: 'auto' });
              return;
            }
          }
          var e = nearestFoe(rs, u, X.CONTACT); if (e) queue.push({ id: u.id, target: e.id, src: 'auto' });
        }
        return;
      }
      if (u.order) { stepOrder(rs, u, queue, arrived, out); return; }
      var fl = flankOn(rs);
      // design21 §2.1: a unit whose personal order ended changes flank to the lane it stands in (a group keeps its lane)
      if (fl && u.ordered) { u.ordered = false; if (!u.group) setWing(rs, u, laneOf(u.x)); }
      if (!rs.auto || fresh(rs, u) || !(mobile(u) || (fl && u.type === 'cannon'))) return;
      if (carrying(u)) { u.order = homeOrder(u, null); stepOrder(rs, u, queue, arrived, out); return; }
      if (u.escort) {                                        // V14 COMMANDER: a guardsman keeps his place round the General
        var es = escortAct(rs, u);
        if (es) {
          if (es.fight) {
            var etp = targetPoint(rs, side, es.fight);
            walk(rs, u, etp, { tp: etp, targetId: es.fight, budget: chargeBudget(rs, u, etp, moveBudget(rs, u)), auto: true }, out);
            if (dist(u, etp) <= X.CONTACT) queue.push({ id: u.id, target: es.fight, src: 'auto' });
          } else if (es.to) {
            // the guard rides WITH him (no pathing round the Ставка palisade — he does not path either): a straight step to the ring
            var gdx = es.to.x - u.x, gdy = es.to.y - u.y, gd = Math.sqrt(gdx * gdx + gdy * gdy);
            if (gd <= es.budget) { u.x = es.to.x; u.y = es.to.y; } else { u.x += gdx * es.budget / gd; u.y += gdy * es.budget / gd; }
            u.x = Math.round(u.x * 100) / 100; u.y = Math.round(u.y * 100) / 100;
            ev(rs, out, { t: 'move', id: u.id, to: pt(u.x, u.y), escort: true });
          }
          return;
        }
      }
      if (u.group && rs.groups && v9on(rs)) {               // V9: a merged group keeps its formation round its General
        var gm = groupMove(rs, u);
        if (gm) { if (gm.to) walk(rs, u, gm.to, { budget: paceOf(rs, u), auto: true }, out); return; }
      }
      var a = autoAction(rs, u);
      if (a && (a.kind === 'rally' || a.kind === 'post' || a.kind === 'roll')) { walk(rs, u, a.to, { budget: paceOf(rs, u) * (a.mul || 1), auto: true }, out); return; }
      if (!a || (a.kind !== 'fight' && a.kind !== 'march')) return;
      var tp = targetPoint(rs, side, a.target);
      walk(rs, u, tp, { tp: tp, targetId: a.target, budget: a.kind === 'fight' ? chargeBudget(rs, u, tp, paceOf(rs, u)) : paceOf(rs, u), auto: true }, out);
      if (dist(u, tp) <= X.CONTACT) queue.push({ id: u.id, target: a.target, src: 'auto' });
    });
    pickups(rs, side, out);
    // 3. fights: this turn's attack commands in input order, then the order / auto fights the moves queued (uid order)
    var done = {}, list = [];
    rs.cmd.forEach(function (c) { list.push({ id: c.id, target: c.target, src: 'order' }); });
    queue.forEach(function (c) { list.push(c); });
    for (var i = 0; i < list.length && !rs.over; i++) {
      var c = list[i], a = unit(rs, c.id);
      if (!a || done[a.uid] || a.side !== side) continue;
      if (c.src === 'order' && (!a.order || a.order.kind !== 'attack' || a.order.target !== c.target)) continue;
      if (c.src === 'auto' && a.order && !holding(a)) continue;
      var T = parseTarget(rs, c.target), tOk = T && attackTargetOk(rs, side, T);
      if (!tOk) { if (c.src === 'order') { a.order = null; ev(rs, out, { t: 'order', id: a.id, order: null }); } continue; }
      if (a.acted || carrying(a) || !mobile(a) || dist(a, targetPoint(rs, side, T)) > X.CONTACT) continue;
      done[a.uid] = 1;
      resolveFight(rs, a, c.target, out);
      var a2 = unit(rs, c.id);
      if (a2 && a2.side === side && a2.order && a2.order.kind === 'attack' && !orderLive(rs, a2)) { a2.order = null; if (!chainOrder(rs, a2, out)) ev(rs, out, { t: 'order', id: a2.id, order: null }); }
    }
    if (!rs.over) wipeCheck(rs, out);
    if (rs.over) return;
    // 4. hold countdown (not the units that arrived this turn / step): at 0 the order clears and the march resumes
    rs.units.forEach(function (u) {
      if (u.side !== side || !holding(u) || arrived[u.uid] || u.order.forever) return;   // V9: an indefinite hold never runs out
      if (u.order.holdMs != null) {
        // real time: −stepMs each step; a hold event at every whole second left and at 0
        var h0 = u.order.holdMs, h1 = Math.max(0, h0 - TM().stepMs);
        u.order.holdMs = h1;
        if (h1 <= 0 || Math.floor((h1 - 1) / 1000) !== Math.floor((h0 - 1) / 1000)) ev(rs, out, { t: 'hold', id: u.id, leftMs: h1 });
        if (h1 <= 0) { u.order = null; ev(rs, out, { t: 'order', id: u.id, order: null }); }
        return;
      }
      u.order.hold = Math.max(0, u.order.hold - 1);
      ev(rs, out, { t: 'hold', id: u.id, left: u.order.hold });
      if (u.order.hold <= 0) { u.order = null; ev(rs, out, { t: 'order', id: u.id, order: null }); }
    });
    // 5. loads and pickups; carriers standing in the own band unload
    loads(rs, side, out);
    pickups(rs, side, out);
    rs.units.forEach(function (u) { if (u.side === side && carrying(u) && inBand(side, u)) unloadUnit(rs, u, out); });
  }
  function switchSide(rs, side, out) {
    var X = K();
    // side switch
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

  // ---------------------------------------------------------------- ADDENDUM 27 STAGE B: the Ставка, the towers, overtime
  /* STRUCTURES (knobs TREASURE_V8.STRUCT; real time only — structOn(rs)). rs.structs[side] = { hq, L, R }: the Ставка (kind 'hq',
   * lane 'C', id 'hq:<side>') at the back centre and two cannon towers (kind 'tower', ids 'tower:<side>:L' / 'tower:<side>:R') at
   * the back corners; each { id, kind, side, lane, x, y, r, hp, hpMax, down, downT, by, firedT }. The General stands in the
   * Ставка (rs.camps[side] keeps his own record: hp, fallen, rallied — the HUD's General widget).
   *   TARGETS 'hq:<side>' / 'tower:<side>:<lane>' ('camp:<side>' = the Ставка in real time): melee units strike them (no dice —
   *   a structure does not fight back) once every FIGHT.periodMs for STRUCT.dmg.melee[type]; cannons fire at them like at any
   *   target (+ STRUCT.targetBonus, forts on the line still block) for STRUCT.dmg.cannon; arrows never hurt them. The target
   *   point is the face of the structure toward the field (structFace).
   *   TOWER GUNS: every standing tower fires at the nearest enemy figure within STRUCT.gun.range every gun.reloadMs: a flat
   *   gun.hit % roll, damage = the cannon damage of that figure × gun.pct %, canister splash gun.splash. Events
   *   { t:'towerFire', id, side, target, at, hit, roll, p } then { t:'damage', by:'tower', … } (+ { t:'splash', cannon: tower id }).
   *   HITS { t:'towerHit', id, side (owner), kind, lane, hp, hpMax, dmg, by (unit id), bySide, weapon 'melee' | 'cannon' };
   *   at 0 { t:'towerDown', id, side, lane, by, bySide } or { t:'hqDown', id, side, by, bySide }. A hit on the Ставка also moves
   *   the General's HP (100 % at a full Ставка → 0 at STRUCT.hq.generalAt of it; event campHit) and at 0 he falls (generalFall:
   *   rout + broken morale — NOT defeat).
   * WIN RULES (B2): the Ставка destroyed → its enemy wins at once (reason 'hq'). timeUp at 5:00: more enemy towers destroyed wins
   *   ('towers'); equal (0–0 too) → overtime 1: { t:'overtime', n: 1, mul: 2, ms } — STRUCT.ot.ms more battle time at elixir ×
   *   ot.mul[0]; the first tower (or Ставка) destroyed ends the match ('otTower'). Nothing destroyed → overtime 2 (× ot.mul[1],
   *   same sudden death; event overtimeEnd { n: 1 } then overtime { n: 2 }); nothing again → the points decide ('points'; a
   *   tie → kills, then 'draw'). rs.ot = { n, mul, startT, endT } while an overtime runs. A wiped army no longer loses by itself
   *   (its Ставка stands and the elixir refills): only the B2 rules end a match (plus surrender and the TIME.capMs cap). */
  function SK() { return K().STRUCT || null; }
  function structOn(rs) { return !!(rs && rs.rt && rs.structs && SK()); }
  function mkStruct(side, kind, lane, row, r, hp) {
    return { id: kind === 'hq' ? 'hq:' + side : 'tower:' + side + ':' + lane, kind: kind, side: side, lane: lane, x: row.x, y: my(side, row.y),
      r: r, hp: hp, hpMax: hp, down: false, downT: null, by: null, firedT: null };
  }
  function mkStructs() {
    var S = SK();
    if (!S) return null;
    var o = {};
    SIDES.forEach(function (s) {
      o[s] = { hq: mkStruct(s, 'hq', 'C', S.hq, S.hq.r || 40, S.hq.hp),
        L: mkStruct(s, 'tower', 'L', S.tower.L, S.tower.r || 30, S.tower.hp), R: mkStruct(s, 'tower', 'R', S.tower.R, S.tower.r || 30, S.tower.hp) };
    });
    return o;
  }
  /** the structure of an id ('hq:p2' | 'tower:p2:L'), or null */
  function structOf(rs, id) {
    if (!rs.structs || typeof id !== 'string') return null;
    var m = /^hq:(p[12])$/.exec(id);
    if (m) return rs.structs[m[1]] ? rs.structs[m[1]].hq : null;
    m = /^tower:(p[12]):([LR])$/.exec(id);
    return m && rs.structs[m[1]] ? rs.structs[m[1]][m[2]] : null;
  }
  /** a side's structures [hq, L, R] (all = the destroyed ones too) */
  function structList(rs, side, all) {
    if (!rs.structs || !rs.structs[side]) return [];
    var c = rs.structs[side];
    return [c.hq, c.L, c.R].filter(function (S) { return all || !S.down; });
  }
  /** HQ FIX (owner, after a match lost at 2:59 to one rider): «башни прикрывают Ставку» — a side's Ставка cannot be damaged
   *  while BOTH of its towers stand (STRUCT.hq.shield; false = the old open Ставка). Once either tower falls it is open. */
  function hqShielded(rs, side) {
    if (!structOn(rs) || !rs.structs[side]) return false;
    if (rs.cfg && rs.cfg.bal && rs.cfg.bal.hqOpen) return false;          // owner «Ставку можно атаковать в любой момент» (как в Clash Royale)
    var c = rs.structs[side], H = SK().hq || {};
    // COMMANDER IV (cfg.bal.hqShieldMs): the Ставка stays shielded for this long after its FIRST tower falls (a breach no longer
    // opens it at once — a tower at 0:37 put the Ставка down at 0:54 once the troops stopped standing about)
    var HS = rs.cfg && rs.cfg.bal && rs.cfg.bal.hqShieldMs;
    if (HS && H.shield !== false && !c.hq.down && c.L && c.R && (c.L.down !== c.R.down)) {
      var dt = c.L.down ? c.L.downT : c.R.downT;
      if (dt == null || (rs.t || 0) - dt < HS) return true;
    }
    return H.shield !== false && !c.hq.down && !!c.L && !!c.R && !c.L.down && !c.R.down;
  }
  /** COMMANDER (judge V89, bal.hqArmor [none, one, both towers up]): the always-open Ставка is an armoured king — it takes
   *  ×0.35 damage while both of its towers stand, ×0.6 with one, ×1 with none («снеси башню — Ставка слабеет») */
  function hqArmorMul(rs, S) {
    var HA = rs.cfg && rs.cfg.bal && rs.cfg.bal.hqArmor;
    if (!HA || !S || S.kind !== 'hq' || !rs.structs || !rs.structs[S.side]) return 1;
    var c = rs.structs[S.side], up = (c.L && !c.L.down ? 1 : 0) + (c.R && !c.R.down ? 1 : 0);
    return HA[up] != null ? HA[up] : 1;
  }
  /** the structure a lane storms on the enemy side: its tower (the centre: the Ставка; a fallen tower: the Ставка). While the
   *  Ставка is shielded (both towers up) the centre goes for a tower instead: the weaker one (lower HP), ties the one nearer
   *  `from` (a unit / the flank's centroid; none: the left one) */
  function laneStruct(rs, foe, lane, from) {
    if (!rs.structs || !rs.structs[foe]) return null;
    var c = rs.structs[foe], S = lane === 'L' || lane === 'R' ? c[lane] : c.hq;
    if (S === c.hq && hqShielded(rs, foe)) {
      var a = c.L, b = c.R;
      if (a.hp !== b.hp) return a.hp < b.hp ? a : b;
      return from && dist(from, b) < dist(from, a) - 1e-9 ? b : a;
    }
    return S && !S.down ? S : c.hq.down ? null : c.hq;
  }
  /** a side's own structure of a lane (the centre: the Ставка; a fallen tower: the Ставка) — what that lane defends */
  function laneHome(rs, side, lane) {
    if (!rs.structs || !rs.structs[side]) return null;
    var c = rs.structs[side], S = lane === 'L' || lane === 'R' ? c[lane] : c.hq;
    return S && !S.down ? S : c.hq.down ? null : c.hq;
  }
  /** is enemy figure e at one of `side`'s standing structures (within its r + STRUCT.threat of its centre)? → that structure */
  function threatOf(rs, side, e) {
    var R = (SK() || {}).threat != null ? SK().threat : 90, hit = null;
    structList(rs, side).forEach(function (S) { if (!hit && dist(e, S) <= S.r + R) hit = S; });
    return hit;
  }
  /** the point attackers go for: the structure's face toward the field */
  function structFace(S) { return pt(S.x, my(S.side, my(S.side, S.y) + Math.round(S.r * 0.8))); }
  /** HP one melee strike of u takes from a structure */
  function structDmg(u) { var D = ((SK() || {}).dmg || {}).melee || {}; return D[u.type] != null ? D[u.type] : 8; }
  /** enemy towers `side` has destroyed */
  function towersFelled(rs, side) { return structList(rs, other(side), true).filter(function (S) { return S.kind === 'tower' && S.down; }).length; }
  /** a melee strike on a structure (resolveFight of a 'struct' target): no dice, the attacker strikes again after FIGHT.periodMs */
  function strikeStruct(rs, att, S, out) {
    att.acted = true;
    att.actT = rs.t + ((K().FIGHT || {}).periodMs || 1200);
    if (S.down || S.side === att.side) return;
    if (S.kind === 'hq' && hqShielded(rs, S.side)) { shieldSeen(rs, S, att, out); return; }
    var SB = rs.cfg.bal, sm = 1;
    if (SB && SB.structMul) sm *= SB.structMul;
    if (SB && SB.finale && SB.finale.structMul && (rs.t || 0) > clockEnd(rs) - lateMs(rs, SB.finale.lastMs || 30000)) sm *= SB.finale.structMul;
    if (SB && SB.fight && SB.fight.periodMs) att.actT = rs.t + SB.fight.periodMs;
    structHit(rs, S, att.side, att.id, 'melee', structDmg(att) * sm, out);
  }
  /** the first enemy figure that reaches a shielded Ставка: event { t:'hqShield', id, side (owner), by, bySide } once per side
   *  (the UI: «Сначала снеси башню») */
  function shieldSeen(rs, S, by, out) {
    if (S.shieldT != null) return;
    S.shieldT = rs.t || 0;
    ev(rs, out, { t: 'hqShield', id: S.id, side: S.side, by: by ? by.id : null, bySide: other(S.side) });
  }
  /** a structure takes `dmg` HP from `bySide` (unit / tower `byId`, weapon 'melee' | 'cannon'); at 0 it is destroyed */
  function structHit(rs, S, bySide, byId, weapon, dmg, out) {
    if (S.down || rs.over) return;
    if (S.kind === 'hq' && hqShielded(rs, S.side)) return;            // «башни прикрывают Ставку»: no damage while both stand
    dmg *= hqArmorMul(rs, S);                                          // COMMANDER: the armoured Ставка (bal.hqArmor)
    var b = S.hp, st = rs.stats[bySide];
    S.hp = Math.max(0, S.hp - Math.max(1, Math.round(dmg)));
    var took = b - S.hp;
    st.structHits = (st.structHits || 0) + 1; st.structDmg = (st.structDmg || 0) + took;
    if (weapon === 'cannon') st.hpCannonStruct = (st.hpCannonStruct || 0) + took; else st.hpFightStruct = (st.hpFightStruct || 0) + took;
    ev(rs, out, { t: 'towerHit', id: S.id, side: S.side, kind: S.kind, lane: S.lane, hp: S.hp, hpMax: S.hpMax, dmg: took, by: byId || null, bySide: bySide, weapon: weapon });
    if (S.kind === 'hq') hqGeneral(rs, S, bySide, byId, out);
    if (S.hp > 0) return;
    S.down = true; S.downT = rs.t || 0; S.by = bySide;
    if (S.kind === 'tower') {
      st.towers = (st.towers || 0) + 1;
      ev(rs, out, { t: 'towerDown', id: S.id, side: S.side, lane: S.lane, by: byId || null, bySide: bySide });
      if (rs.ot) finish(rs, bySide, 'otTower', out);                  // overtime: sudden death on the first structure
      // the first tower of a side down: its Ставка loses the cover (event { t:'hqOpen', id, side, lane, bySide }; «Ставка открыта!»)
      var hq0 = rs.structs[S.side].hq, mate = rs.structs[S.side][S.lane === 'L' ? 'R' : 'L'];
      if (!rs.over && !hq0.down && rs.cfg.bal && rs.cfg.bal.hqArmor) ev(rs, out, { t: 'hqArmor', id: hq0.id, side: S.side, lane: S.lane, bySide: bySide, mul: hqArmorMul(rs, hq0) });
      else if (!rs.over && !hq0.down && mate && !mate.down && (SK().hq || {}).shield !== false) ev(rs, out, { t: 'hqOpen', id: hq0.id, side: S.side, lane: S.lane, bySide: bySide });
    } else {
      st.hq = 1;
      ev(rs, out, { t: 'hqDown', id: S.id, side: S.side, by: byId || null, bySide: bySide });
      finish(rs, bySide, 'hq', out);                                  // the Ставка destroyed wins at once
    }
  }
  /** the General in his Ставка: his HP follows the Ставка's (full → 100 %, STRUCT.hq.generalAt of it → 0); at 0 he falls */
  function hqGeneral(rs, S, bySide, byId, out) {
    var cp = rs.camps[S.side];
    if (!cp || cp.fallen || cp.out) return;
    var at = (SK().hq || {}).generalAt != null ? SK().hq.generalAt : 0.5, full = hpMax('general');
    var lo = S.hpMax * at, h = S.hp <= lo ? 0 : Math.round(full * (S.hp - lo) / Math.max(1, S.hpMax - lo));
    if (h >= cp.hp) return;
    cp.hp = h; rs.stats[bySide].campHits++;
    ev(rs, out, { t: 'campHit', side: S.side, hp: cp.hp, by: byId || null, hq: true });
    if (cp.hp <= 0) generalFall(rs, S.side, bySide, byId, out);
  }
  /** the tower guns (per step, before the sides resolve): each standing tower fires at the nearest enemy figure in range */
  function structFire(rs, out) {
    var G0 = SK().gun || {}, HG = v9on(rs) && SK().hq && SK().hq.gun && !(rs.cfg.bal && rs.cfg.bal.hqGun === false) ? Object.assign({}, G0, SK().hq.gun) : null;   // V9: the Ставка's cannon
    SIDES.forEach(function (side) {
      // the first enemy figure at a shielded Ставка (the caption «Сначала снеси башню»)
      var hq0 = rs.structs[side].hq;
      if (hq0.shieldT == null && hqShielded(rs, side)) {
        var at0 = null;
        rs.units.forEach(function (e) { if (!at0 && e.side !== side && onField(e) && mobile(e) && alive(e) && dist(e, hq0) <= hq0.r + K().CONTACT) at0 = e; });
        if (at0) shieldSeen(rs, hq0, at0, out);
      }
      if (!rs.over) generalStrike(rs, side, out);
      structList(rs, side).forEach(function (S) {
        var G = S.kind === 'hq' ? HG : S.kind === 'tower' ? G0 : null;
        if (!G) return;
        var R = G.range || 0, rel = G.reloadMs || 4000, CR = Math.max(R, G.cover || 0);
        if (rs.over || !(R > 0) || (S.firedT != null && rs.t - S.firedT < rel)) return;
        // TARGET: an enemy figure AT one of the own structures (threatOf) first — up to gun.cover away, so both towers cover the
        // Ставка between them — then the nearest enemy figure within gun.range; ties the lower uid (V9: never one hidden in a forest)
        var best = null, bd = Infinity, bt = false;
        rs.units.forEach(function (e) {
          if (e.side === side || !onField(e) || !alive(e) || !visible(rs, side, e)) return;
          var d = dist(S, e), th = d <= CR && !!threatOf(rs, side, e);
          if (!th && d > R) return;
          if ((th && !bt) || (th === bt && (d < bd - 1e-9 || (best && Math.abs(d - bd) <= 1e-9 && e.uid < best.uid)))) { bd = d; best = e; bt = th; }
        });
        if (!best) return;
        S.firedT = rs.t;
        var roll = RNG().hash32((rs.diceSeed ^ 0x70E4) >>> 0, rs.ply, rs.k++) % 100, p = G.hit != null ? G.hit : 65, hit = roll < p;
        var at = pt(best.x, best.y), tid = best.id, pc = G.pct != null ? G.pct : 100;
        ev(rs, out, { t: 'towerFire', id: S.id, side: side, target: tid, at: at, hit: hit, roll: roll, p: p, d: Math.round(bd) });
        if (!hit) return;
        towerDamage(rs, S, best, pc, false, out);
        var SP = G.splash;
        if (SP && SP.r > 0 && SP.pct > 0) {
          var sp = rs.units.filter(function (v) { return v.side !== side && v.id !== tid && onField(v) && dist(v, at) <= SP.r; });
          if (sp.length) {
            ev(rs, out, { t: 'splash', side: side, cannon: S.id, at: at, r: SP.r, ids: sp.map(function (v) { return v.id; }), tower: true });
            sp.forEach(function (v) { if (unit(rs, v.id)) towerDamage(rs, S, v, pc * SP.pct / 100, true, out); });
          }
        }
      });
    });
  }
  /* owner COMMANDER «генерал не сидит в форте, его можно бросать в бой»: { kind:'general', side, to:{x,y} } sends the General
   * (with his guard, bal.general.guard men) out to a point; { kind:'general', side, home:true } brings him back to the Ставка.
   * Out of it he walks at bal.general.speed, strikes around himself (generalStrike), and any enemy melee figure in contact fights
   * him — each blow fells a guardsman first. His fall costs the side bal.general.fallPts and breaks its morale (fallFight). */
  function generalWhy(rs, input) {
    if (!genCfg(rs) || !rs.rt) return 'input';
    var side = input.side; if (side !== 'p1' && side !== 'p2') return 'input';
    if (rs.phase === 'deploy') return 'phase';
    var cp = rs.camps[side]; if (!cp || cp.fallen) return 'unit';
    if (input.home) return null;
    return input.to && isFinite(input.to.x) && isFinite(input.to.y) ? null : 'input';
  }
  function doGeneral(rs, side, input, out) {
    var cp = rs.camps[side], H = rs.structs && rs.structs[side] ? rs.structs[side].hq : null;
    if (input.home) { cp.to = H ? pt(H.x, H.y) : pt(cp.x, cp.y); cp.home = true; }
    else { cp.to = clampDest(input.to); cp.home = false; cp.out = true; if (!cp.escorted) escortSpawn(rs, side, out); }
    ev(rs, out, { t: 'generalOrder', side: side, to: { x: cp.to.x, y: cp.to.y }, home: !!cp.home });
  }
  /** V14 COMMANDER «генерал окружён гвардией — их можно отправить»: on his first sortie bal.general.guard heavies (escortType)
   *  step out of the Ставка round him as REAL figures (u.escort). Idle, they keep their ring place (escortAct); a personal order
   *  dispatches one; when that order ends he returns to the ring. */
  function escortSpawn(rs, side, out) {
    var G = genCfg(rs), cp = rs.camps[side], type = G.escortType || 'shield', n = cp.escortN || 0, ids = [];
    cp.escorted = true;
    for (var i = 0; i < n; i++) {
      var sp = escortSlot(rs, side, i, n), uid = rs.nextUid++;
      var u = dressUnit(rs, mkUnit(rs, { id: side + ':' + LETTER[type] + uid, type: type, wing: laneOf(sp.x), slot: freeSlot(rs, side, type), x: sp.x, y: sp.y,
        hp: hpMax(type), spawnRound: rs.round, spawned: !!(rs.cfg.bal && rs.cfg.bal.hqBare) }, side, uid));   // V92: a guardsman is never a Rook
      u.escort = true;
      rs.units.push(u); hero(rs, side, u.slot).routed = false; ids.push(u.id);
    }
    ev(rs, out, { t: 'escort', side: side, ids: ids });
  }
  /** the i-th guardsman's place round his General: a ring of radius bal.general.escortR, the first two at his front corners */
  function escortSlot(rs, side, i, n) {
    var G = genCfg(rs), cp = rs.camps[side], R = G.escortR || 56, dir = side === 'p1' ? 1 : -1;
    var ring = [[-0.8, 0.6], [0.8, 0.6], [-0.8, -0.6], [0.8, -0.6], [0, 1], [0, -1], [-1, 0], [1, 0]], q = ring[i % ring.length], k = 1 + Math.floor(i / ring.length) * 0.5;
    return clampDest(pt(cp.x + q[0] * R * k, cp.y + dir * q[1] * R * k));
  }
  /** an idle guardsman: fight a foe that comes near him / his General, else keep his ring place (null: not a guardsman any more) */
  function escortAct(rs, u) {
    var G = genCfg(rs), cp = G ? rs.camps[u.side] : null;
    if (!G || !cp || cp.fallen) { u.escort = false; return null; }
    var R = G.escortR || 56, e = nearestFoe(rs, u, R + 20);
    if (!e) { var ge = nearestFoe(rs, { side: u.side, x: cp.x, y: cp.y, type: u.type }, R + 30); if (ge && dist(u, ge) <= R * 2.2) e = ge; }
    if (e) return { fight: e.id };
    var list = rs.units.filter(function (o) { return o.side === u.side && o.escort && alive(o) && onField(o); }).sort(function (a, b) { return a.uid - b.uid; });
    var slot = escortSlot(rs, u.side, list.indexOf(u), list.length);
    if (dist(u, slot) <= 4) return { stand: true };
    // far behind (a dispatched guardsman coming back): his own pace ×1.3; on the ring: the General's pace ×1.25 (never falls behind)
    var gv = (G.speed || 30) * TM().stepMs / 1000;
    return { to: slot, budget: dist(u, slot) > R * 1.5 ? Math.max(moveBudget(rs, u) * 1.3, gv * 1.25) : Math.max(moveBudget(rs, u), gv * 1.25) };
  }
  function generalStep(rs, out) {
    var G = genCfg(rs), v = (G.speed || 34) * TM().stepMs / 1000;
    SIDES.forEach(function (side) {
      var cp = rs.camps[side]; if (!cp || cp.fallen || !cp.to) return;
      var dx = cp.to.x - cp.x, dy = cp.to.y - cp.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d <= v) {
        cp.x = cp.to.x; cp.y = cp.to.y; cp.to = null;
        if (cp.home) { cp.out = false; cp.home = false; ev(rs, out, { t: 'generalHome', side: side }); }
      } else { cp.x += dx * v / d; cp.y += dy * v / d; }
    });
    var R = K().CONTACT + (G.contact || 20);
    SIDES.forEach(function (side) {
      var cp = rs.camps[side]; if (!cp || cp.fallen || !cp.out) return;
      rs.units.slice().forEach(function (e) {
        if (rs.over || cp.fallen || e.side === side || !unit(rs, e.id) || !onField(e) || !alive(e) || !mobile(e)) return;
        if (e.acted || e.type === 'archer' || carrying(e) || dist(e, cp) > R) return;
        resolveFight(rs, e, 'camp:' + side, out);
      });
    });
  }
  /** HQ FIX: the General fights from his Ставка — every STRUCT.general.periodMs he strikes the nearest enemy figure within the
   *  palisade (hq.r + general.r of its centre): a flat general.hit % roll, damage = general.pct % of a melee hit on that figure.
   *  Not while fallen (or the Ставка is down). Events { t:'generalStrike', side, target, hit, roll, p } then on a hit
   *  { t:'damage', by:'general', … } */
  function generalStrike(rs, side, out) {
    var GS = SK().general, S = rs.structs[side].hq, cp = rs.camps[side], GO = cp && cp.out ? genCfg(rs) : null;
    if (!GS || !(GS.periodMs > 0) || (S.down && !GO) || !cp || cp.fallen) return;
    if (cp.strikeT != null && rs.t - cp.strikeT < (GO && GO.strikeMs ? GO.strikeMs : GS.periodMs)) return;
    // owner COMMANDER: out in the field he (and his guard) strike around HIMSELF, harder and more often
    var C0 = GO ? cp : S, best = null, bd = Infinity, R = GO ? (GO.strikeR || 60) : S.r + (GS.r || 0);
    rs.units.forEach(function (e) {
      if (e.side === side || !onField(e) || !alive(e)) return;
      var d = dist(C0, e);
      if (d <= R && (d < bd - 1e-9 || (best && Math.abs(d - bd) <= 1e-9 && e.uid < best.uid))) { bd = d; best = e; }
    });
    if (!best) return;
    cp.strikeT = rs.t;
    var roll = RNG().hash32((rs.diceSeed ^ 0x6E4E) >>> 0, rs.ply, rs.k++) % 100, p = GO && GO.strikeHit != null ? GO.strikeHit : GS.hit != null ? GS.hit : 60, hit = roll < p;
    ev(rs, out, { t: 'generalStrike', side: side, target: best.id, at: pt(best.x, best.y), hit: hit, roll: roll, p: p });
    if (!hit) return;
    var gp = GO && GO.strikePct != null ? GO.strikePct : GS.pct != null ? GS.pct : 50;
    var st = rs.stats[side], b = best.hp, d = Math.max(1, Math.round(dmgPts('melee', best.type) * gp / 100));
    best.hp = Math.max(0, best.hp - d);
    st.hpGeneral = (st.hpGeneral || 0) + (b - best.hp);
    var lost = best.hp <= 0 ? 1 : 0;
    st.kills += lost; rs.stats[best.side].losses += lost;
    ev(rs, out, { t: 'damage', target: best.id, by: 'general', side: side, hits: 1, dmg: b - best.hp, hp: best.hp, hpMax: hpMax(best.type), killed: best.hp <= 0 });
    if (best.hp <= 0) killUnit(rs, best, side, cp.general || null, out);
  }
  function towerDamage(rs, S, u, pct, isSplash, out) {
    var st = rs.stats[S.side], b = u.hp, d = Math.max(1, Math.round(shotDmg(rs, 'cannon', u) * pct / 100));
    u.hp = Math.max(0, u.hp - d);
    st.hpTower = (st.hpTower || 0) + (b - u.hp);
    var lost = u.hp <= 0 ? 1 : 0;
    st.kills += lost; rs.stats[u.side].losses += lost; st.towerKills = (st.towerKills || 0) + lost;
    ev(rs, out, { t: 'damage', target: u.id, by: 'tower', tower: S.id, hits: 1, dmg: b - u.hp, hp: u.hp, hpMax: hpMax(u.type), killed: u.hp <= 0, splash: !!isSplash });
    if (u.hp <= 0) killUnit(rs, u, S.side, S.id, out);
  }
  /** B2 at 5:00 (timeUp in real time with structures): more enemy towers destroyed wins; equal → overtime 1 */
  function decideTime(rs, out) {
    if (rs.ot) return;                                                // an overtime runs: the engine ends it by itself
    var a = towersFelled(rs, 'p1'), b = towersFelled(rs, 'p2');
    // owner COMMANDER: with bal.siegePts the towers are already in the points — the points alone decide (no «towers» override)
    if (a !== b && !(rs.cfg.bal && rs.cfg.bal.siegePts)) return finish(rs, a > b ? 'p1' : 'p2', 'towers', out);
    // owner COMMANDER «3 минуты — жёсткий стоп»: no overtime, the points decide at once (COMMANDER-only via cfg.bal.hardStop)
    if (rs.cfg.bal && rs.cfg.bal.hardStop) return decidePoints(rs, 'points', out);
    startOvertime(rs, 1, out);
  }
  function startOvertime(rs, n, out) {
    var O = SK().ot || {}, ms = O.ms || 60000, mul = (O.mul || [2, 3])[n - 1] || 1;
    rs.ot = { n: n, mul: mul, startT: rs.t || 0, endT: (rs.t || 0) + ms };
    rs.elixirMul = mul;
    ev(rs, out, { t: 'overtime', n: n, mul: mul, ms: ms, endT: rs.ot.endT });
  }
  /** per step: an overtime that ran out with nothing destroyed → the next one, after the second the points */
  function overtimeStep(rs, out) {
    if (!rs.ot || rs.over || rs.t < rs.ot.endT) return;
    var n = rs.ot.n;
    ev(rs, out, { t: 'overtimeEnd', n: n });
    if (n < 2) startOvertime(rs, n + 1, out);
    else decidePoints(rs, 'points', out);
  }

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
    cp.fallen = true; cp.hp = 0; cp.fallenT = rs.t || 0; cp.rallied = false;
    if (killer === 'p1' || killer === 'p2') rs.stats[killer].general = 1;
    var GF = genCfg(rs), rear = GF && rs.structs && rs.structs[side] ? rs.structs[side].hq : cp;
    if (GF) { rs.stats[side].genLost = 1; cp.guard = 0; cp.to = null; }   // owner COMMANDER: −fallPts to the side that lost him
    var mine = rs.units.filter(function (u) { return u.side === side && onField(u); });
    var n = mine.length, want = Math.ceil(n / ((K().MORALE || {}).rout || 3)), gone = [];
    mine.sort(function (a, b) { return dist(a, rear) - dist(b, rear) || a.uid - b.uid; });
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
    var KS = rs.cfg && rs.cfg.bal && rs.cfg.bal.score;                  // V89 COMMANDER IV: a kill counts KS.kill (½)
    var pts = { gold: rs.banked[side] * S.gold, kills: KS && KS.kill != null ? Math.round(st.kills * S.kill * KS.kill) : st.kills * S.kill, general: st.general ? S.general : 0, fort: 0 }, nf = 0;
    if (st.holdPts) pts.hold = Math.round(st.holdPts);                  // V89: the forts held over the match (fortTick)
    // design21 §3 SCORE.fort (real time): points for every standing fort the side holds (at the whistle = when time is up)
    var SF = S.fort;
    if (rs.rt && SF) rs.islands.forEach(function (isl) {
      if (isl.owner !== side || isl.rubble) return;
      var v = typeof SF === 'number' ? SF : (isl.id === 'big' ? SF.big : SF.small) || 0;
      if (v) { pts.fort += v; nf++; }
    });
    // owner, after Stage B (FORTS.wear.pts): the forts this side razed (it landed the last blow)
    if (st.razePts) pts.razed = st.razePts;
    // owner COMMANDER «генерал погиб — минус 15–20 очков»
    if (st.genLost) { var GL = genCfg(rs); pts.genLost = -((GL && GL.fallPts) || 17); }
    if (st.heroPts) pts.hero = st.heroPts;   // COMMANDER IV: enemy heroes felled (heroes.fallPts each)
    // owner COMMANDER «очки и победа — одно и то же»: the siege counts in the points (bal.siegePts: per enemy tower felled +
    // the share of the enemy structures' HP destroyed), so the side that wins at the gong is the side the score shows ahead
    var SP = rs.cfg && rs.cfg.bal && rs.cfg.bal.siegePts;
    if (SP && structOn(rs)) pts.siege = towersFelled(rs, side) * (SP.tower || 0) + Math.round(structDmgFrac(rs, side) * (SP.dmg || 0));
    var res = { gold: rs.banked[side], kills: st.kills, general: st.general ? 1 : 0, forts: nf, total: pts.gold + pts.kills + pts.general + pts.fort + (pts.razed || 0) + (pts.genLost || 0) + (pts.hero || 0) + (pts.siege || 0) + (pts.hold || 0), points: pts };
    // ADDENDUM 27 STAGE B (real time): towers = enemy towers this side destroyed, hq = it destroyed the enemy Ставка (they decide
    // before the points; the total stays gold + kills + General + forts)
    if (structOn(rs)) { res.towers = towersFelled(rs, side); res.hq = !!rs.structs[other(side)].hq.down; }
    return res;
  }
  /** end by points: higher total wins; tie → more kills; then a draw (reason 'draw') */
  /** НАТИСК «ПОСЛЕДНИЙ НАТИСК»: at clockEnd − late.ms income ×mul (event x2 + finale), at − finalMs ×finalMul (event x2 final);
   *  with bal.finale.autoStorm every flank not on an explicit «hold» switches to «storm» once (the player can override it) */
  function finaleStep(rs, out) {
    var BL = rs.cfg.bal.late, m = lateMulOf(rs, BL);
    if (m === (rs.elixirMul || 1)) return;
    var fin = BL.finalMs > 0 && m === (BL.finalMul || 0) && m !== BL.mul;
    rs.elixirMul = m;
    ev(rs, out, { t: 'x2', ms: fin ? BL.finalMs : BL.ms, mul: m, endT: clockEnd(rs), final: fin });
    if (fin) return;
    ev(rs, out, { t: 'finale', endT: clockEnd(rs) });
    var FN = rs.cfg.bal.finale;
    if (FN && FN.autoStorm && flankOn(rs)) SIDES.forEach(function (sd) {
      if (commanded(rs, sd)) return;                                     // owner «командование»: the player's lanes storm only on his command
      WINGS.forEach(function (l) { var f = rs.flank[sd][l]; if (f && baseCmd(f.cmd) !== 'hold' && !rs.over) setFlank(rs, sd, l, 'storm', null, 'auto', out); });
    });
  }
  /** НАТИСК tiebreak (bal.tie 'structHp'): the share of the ENEMY's towers + Ставка HP this side removed (0..1) */
  function structDmgFrac(rs, side) {
    var L = structList(rs, other(side), true), m = 0, h = 0;
    L.forEach(function (S) { m += S.hpMax || 0; h += Math.max(0, S.hp); });
    return m > 0 ? (m - h) / m : 0;
  }
  function decidePoints(rs, reason, out) {
    var a = score(rs, 'p1'), b = score(rs, 'p2'), w = null;
    var B = rs.cfg && rs.cfg.bal;
    if (B && B.tie === 'structHp' && structOn(rs) && !(B.siegePts && a.total !== b.total)) {   // with siegePts: only a tie-break
      var fa = structDmgFrac(rs, 'p1'), fb = structDmgFrac(rs, 'p2');
      if (Math.abs(fa - fb) >= 0.005) return finish(rs, fa > fb ? 'p1' : 'p2', 'structHp', out);
    }
    if (a.total !== b.total) w = a.total > b.total ? 'p1' : 'p2';
    else if (a.kills !== b.kills) w = a.kills > b.kills ? 'p1' : 'p2';
    return finish(rs, w, w ? reason : 'draw', out);
  }
  /** all troops of a side destroyed (no unit of it left on the field) → the other side wins at once ('wipe') */
  function wipeCheck(rs, out) {
    if (rs.over || rs.phase === 'deploy') return;
    if (structOn(rs)) return;           // STAGE B: a wiped army still has its Ставка, towers and elixir — only B2 ends the match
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
    // ADDENDUM 27 STAGE B: enemy towers each side destroyed, the overtime reached (0 / 1 / 2), the Ставка HP left
    if (structOn(rs)) {
      rs.over.towers = { p1: towersFelled(rs, 'p1'), p2: towersFelled(rs, 'p2') };
      rs.over.ot = rs.ot ? rs.ot.n : 0;
      rs.over.hq = { p1: rs.structs.p1.hq.hp, p2: rs.structs.p2.hq.hp };
    }
    rs.phase = 'over';
    ev(rs, out, Object.assign({ t: 'over' }, clone(rs.over)));
  }

  // ---------------------------------------------------------------- OWNER-FIX-2 ADDENDUM 29: V9 «Экономика и командование»
  /* V9 (knobs TREASURE_V8.V9 / COST / STRUCT.hq.gun). A match is V9 when cfg.v9 (default V9.on) — rs.v9; the rules run in real
   * time (v9on(rs) = rs.v9 && rs.rt). With rs.v9 false the V8 rules (elixir, manual buys) play unchanged.
   *   RESOURCES (owner feedback after ADDENDUM 29: the HYBRID economy). ELIXIR is the main currency again, exactly as before V9:
   *   rs.elixir[side] fills at ELIXIR.perSec (start ELIXIR.start, cap ELIXIR.cap, × ELIXIR.late.mul in the last minute, × the
   *   overtime's STRUCT.ot.mul) and auto-spawns the REGULAR troops (foot — a SQUAD.foot squad —, archer, horse) at their
   *   PRICE_ELIXIR. GOLD rs.res[side].gold (V9.res.start, capped at V9.res.cap) comes from locations held per second (the
   *   village V9.income.village, the rice field V9.income.rice, each standing central fort V9.income.fort.small / the castle
   *   .big; × the same multiplier), kills (V9.income.kill[victim type] to the killer: event bounty { gold, res }) and capture
   *   bonuses (a fort V9.income.capture.small / .big, a village / rice field V9.income.area: event areaCapture { gold }). Gold
   *   buys the SPECIAL troops (grenadier, cannon: COST[type] = { res: 'gold', n }, a high price) and EXTRA regular troops: when
   *   the elixir cannot pay the next regular type and there is no special to save for (all paused / capped) or gold reached
   *   V9.gold.extraAt, gold pays it at V9.gold.pay[type] (event spawn { res: 'gold', extra: true }). Event { t:'income', side,
   *   elixir, gold (gained in the last second, kills and bonuses included), res, rate } once a second per side. TR.income(rs,
   *   side) → { elixir, gold } per second. TR.RES = ['elixir', 'gold']; TR.bal(rs, side, res) → the balance.
   *   COST[type] = { res, n }: foot / archer / horse elixir (PRICE_ELIXIR; foot = the squad), grenadier / cannon gold.
   *   AUTO-REINFORCEMENTS: every step, per side, at most ONE purchase: the elixir's NEXT regular type (round-robin among its
   *   enabled, uncapped types in cost order, after the type it bought last: rs.autoLast[side].elixir) when affordable, else the
   *   gold's next special when affordable, else the extra regular above. It spawns at that type's spawn point rs.spawn[side][type]
   *   (the free zone cell nearest it, TR.nearestDrop; no point: the centre of the zone's front row, V9.spawnY; a squad's other
   *   figures on the nearest free cells); a full zone waits. A spawned figure joins its type's deployment group while that group
   *   stands. Event { t:'spawn', side, type, id, ids, cost, res, extra, x, y, lane, gunners, group, have }.
   *   rs.spawnAuto[side][type] (default true; all false in a match made with cfg.auto false — the scripted tests) = that
   *   type is enabled: input { kind:'auto', side, type, on } (event auto). rs.auto stays the auto-march boolean.
   *   TR.nextSpawn(rs, side) → { type: { cost, res, have, pct, eta (s; null = never at this rate / off / capped), on, why
   *   (null | 'off' | 'cap' | 'typeCap' | 'cannonCap'), next (its resource buys it next), gold (a regular type: its extra gold
   *   price) } }. A manual buy → why 'auto'.
   *   AREAS rs.areas = [{ id: 'forest:p1' | 'village:p1' | 'rice:p1' | … p2, kind: 'forest' | 'village' | 'rice', side (whose
   *   half), x, y, r (a circle), owner (village / rice: a side; forest: null), capture: null | { side, since, p } }]. The village
   *   lies to its side's RIGHT, the rice field to its LEFT (p2 mirrored in x and y). Village / rice field are capture points:
   *   V9.areas.captureMs with one side's mobile figures inside and none of the other's → the owner flips (events areaStart
   *   { area, kind, side, ms } / areaCapturing { ms, of } every 500 ms / areaStop / areaCapture { area, kind, side, from }).
   *   FOG: TR.visible(rs, viewer, unit|id) = false iff the unit (not the viewer's) stands inside a forest and no figure of the
   *   viewer stands in that same forest. Hidden figures cannot be shot (cannons, archers, tower / Ставка guns), named in an
   *   order, nor charged from range by the automatic melee (in contact they still fight). TR.forestOf(rs, x, y) → the forest
   *   area or null; TR.forestCount(rs, side) → { forestId: own figures inside }.
   *   DEPLOYMENT { kind:'dropGroup', side, type, x, y }: in the deployment every hand figure of that type (a cannon with its
   *   gunner) lands on the free zone cells nearest (x, y) (TR.nearestDrop per figure); two or more mobile figures form a TYPE
   *   group (rs.groups[side][gid] = { id, kind: 'type', type, leader: null }; u.group). It also sets rs.spawn[side][type] = the
   *   zone cell nearest (x, y) — live, that is all it does (a V9 match). Event { t:'dropGroup', side, type, x, y, ids, group }.
   *   CONTROL: { order, ids, to, stay: true } = run there and hold INDEFINITELY (order.forever; event hold { forever: true }; holdLeft
   *   → Infinity) · { attack, id, target } · { kind:'release', side, ids } clears the orders / holds of the ids (their groups
   *   included) → auto (events order { order: null, why: 'release' }, release { side, ids }).
   *   { kind:'merge', side, ids } → the own mobile figures join one MERGE group (the first merge group among them, else a new
   *   'g<n>'; they leave other groups): rs.groups[side][gid] = { id, kind: 'merge', type: null, leader }; its GENERAL (u.star =
   *   true) = the most expensive member (COST n; tie: more HP, then the lower uid). Events merge { side, gid (= group), ids, leader (= general) },
   *   general { side, id, gid, inherit }. The General falls → the next most expensive inherits the star (general { inherit:
   *   true }). Orders cover the whole group (no `one`); a move order puts the members in rows round the point and the General
   *   V9.group.back behind them; on auto the members act as before (flank layer) but one farther than V9.group.cohesion from
   *   the group's centre walks back to it, and the General keeps his slot behind the members' centre (he fights in contact).
   *   TR.groupInfo(rs, side) → [{ id, kind, type, leader, ids }].
   *   THE Ставка's CANNON: in a V9 match the Ставка fires like a tower with STRUCT.gun overridden by STRUCT.hq.gun (towerFire
   *   { id: 'hq:<side>' }). */
  function V9K() { return K().V9 || null; }
  function v9on(rs) { return !!(rs && rs.v9 && rs.rt && V9K()); }
  var RES = ['elixir', 'gold'];
  function mkRes(o) { o = o || {}; return { elixir: o.elixir || 0, gold: o.gold || 0 }; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  /** a side's balance of a resource: elixir lives in rs.elixir (the pre-V9 field), gold in rs.res */
  function bal(rs, side, res) { return res === 'elixir' ? +((rs.elixir || {})[side]) || 0 : +((rs.res && rs.res[side] || {})[res]) || 0; }
  function setBal(rs, side, res, v) { if (res === 'elixir') rs.elixir[side] = v; else rs.res[side][res] = v; }
  function resCap(res) { return res === 'elixir' ? (K().ELIXIR || {}).cap || 1e9 : ((V9K() || {}).res || {}).cap || 1e9; }
  /** a side's resources rounded to 3 decimals (what the events carry) */
  function resOut(rs, side) { var o = mkRes(); RES.forEach(function (r) { o[r] = r3(bal(rs, side, r)); }); return o; }
  /** COST[type] → { res, n } | null */
  function costOf(type) { var C = (K().COST || {})[type]; return C && RES.indexOf(C.res) >= 0 ? { res: C.res, n: C.n } : null; }
  /** the extra gold price of a regular (elixir) type, or null */
  function goldPay(type) { var c = costOf(type), P = ((V9K() || {}).gold || {}).pay || {}; return c && c.res === 'elixir' && P[type] > 0 ? P[type] : null; }
  function costN(u) { var c = costOf(u.type); return c ? c.n : 0; }
  function v9Init(rs) {
    var V = V9K(), st = (V.res || {}).start || {};
    rs.res = { p1: { gold: st.gold || 0 }, p2: { gold: st.gold || 0 } };
    rs.inc = { p1: mkRes(), p2: mkRes() };
    // ADDENDUM 30: the classic troops reinforce automatically; the three new real-time troops start paused (a tactical opt-in).
    rs.spawnAuto = {}; SIDES.forEach(function (s) { rs.spawnAuto[s] = {}; TYPES.forEach(function (t) { rs.spawnAuto[s][t] = !!rs.auto && classicType(t); }); });
    // owner V10 set5 «ручной деплой»: a hand-deploy human side does NOT auto-reinforce — its elixir piles up and the player taps a
    // ready tray card to deploy a wave. The AI (not in cfg.human) keeps auto-spawn so it still reinforces on its own.
    // НАТИСК bal.autoOn: the AI also reinforces with the newer types (shield, skirmisher; mortar is toggled by the AI vs clumps)
    var AO = rs.cfg.bal && rs.cfg.bal.autoOn;
    if (AO && rs.auto) SIDES.forEach(function (s) { Object.keys(AO).forEach(function (t) { if (AO[t] === true && TYPES.indexOf(t) >= 0) rs.spawnAuto[s][t] = true; }); });
    if (rs.cfg.handDeploy) (rs.cfg.human || []).forEach(function (s) { if (rs.spawnAuto[s]) TYPES.forEach(function (t) { rs.spawnAuto[s][t] = false; }); });
    rs.spawn = { p1: {}, p2: {} };
    rs.groups = { p1: {}, p2: {} };
    rs.autoLast = { p1: {}, p2: {} };
    rs.areas = mkAreas(rs);
  }
  function mkAreas(rs0) {
    var A = (V9K() || {}).areas, W = K().FIELD.w;
    if (!A) return [];
    var out = [];
    SIDES.forEach(function (s) {
      var y = my(s, A.y), fx = function (x) { return s === 'p2' ? W - x : x; };
      if (!(rs0 && rs0.cfg && rs0.cfg.noForest)) out.push({ id: 'forest:' + s, kind: 'forest', side: s, x: fx(A.forest.x), y: y, r: A.forest.r, owner: null, capture: null });   // owner COMMANDER: no hiding forest — plain ground
      if (rs0 && rs0.cfg && rs0.cfg.noAreas) return;   // owner COMMANDER: no village / rice field
      out.push({ id: 'village:' + s, kind: 'village', side: s, x: fx(300 + A.village.dx), y: y, r: A.village.r, owner: s, capture: null });
      out.push({ id: 'rice:' + s, kind: 'rice', side: s, x: fx(300 - A.rice.dx), y: y, r: A.rice.r, owner: s, capture: null });
    });
    return out;
  }
  function areaOf(rs, id) { var L = rs.areas || []; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }
  /** the area (any kind) the point (x, y) lies in, or null */
  function areaAt(rs, x, y, kind) {
    if (!rs || !rs.areas || typeof x !== 'number' || typeof y !== 'number') return null;
    for (var i = 0; i < rs.areas.length; i++) {
      var a = rs.areas[i], dx = x - a.x, dy = y - a.y;
      if ((!kind || a.kind === kind) && dx * dx + dy * dy <= a.r * a.r) return a;
    }
    return null;
  }
  function forestOf(rs, x, y) { return areaAt(rs, x, y, 'forest'); }
  /** V9 fog: may `viewer` see unit u? (false iff u stands in a forest with no figure of viewer inside it) */
  function visible(rs, viewer, u) {
    if (typeof u === 'string') u = unit(rs, u);
    if (!u || u.side === viewer || !rs.areas || !v9on(rs) || !onField(u)) return true;
    var f = forestOf(rs, u.x, u.y);
    if (!f) return true;
    for (var i = 0; i < rs.units.length; i++) {
      var o = rs.units[i];
      if (o.side === viewer && onField(o) && o.hp > 0 && forestOf(rs, o.x, o.y) === f) return true;
    }
    return false;
  }
  /** own figures inside each forest: { 'forest:p1': n, 'forest:p2': n } (the UI's count badge) */
  function forestCount(rs, side) {
    var out = {};
    (rs.areas || []).forEach(function (a) { if (a.kind === 'forest') out[a.id] = 0; });
    rs.units.forEach(function (u) { if (u.side !== side || !onField(u) || !(u.hp > 0)) return; var f = forestOf(rs, u.x, u.y); if (f) out[f.id]++; });
    return out;
  }
  /** the income multiplier: the overtime's ×2 / ×3, else ELIXIR.late.mul in the last minute of the 5:00 clock */
  function incomeMul(rs) {
    if (rs.ot) return rs.ot.mul || 1;
    var BL = rs.cfg && rs.cfg.bal && rs.cfg.bal.late;
    if (BL) return lateMulOf(rs, BL);
    var LT = (K().ELIXIR || {}).late;
    return LT && LT.ms > 0 && rs.t > clockEnd(rs) - lateMs(rs, LT.ms) ? LT.mul || 1 : 1;
  }
  /** the continuous income of `side` per second by source: { base, area, fort } of { elixir, gold } (base elixir = the
      ELIXIR.perSec fill) */
  function incomeParts(rs, side) {
    var I = (V9K() || {}).income || {}, B = I.base || {}, m = incomeMul(rs), P = { base: mkRes(), area: mkRes(), fort: mkRes() };
    P.base.elixir = ((K().ELIXIR || {}).perSec || 0) * m * ((rs.cfg && rs.cfg.elixMul) || 1);   // AI BATTLE scales the trickle (cfg.elixMul) for faster deploys
    var AE = rs.cfg && rs.cfg.bal && rs.cfg.bal.aiElix;                // V89 COMMANDER IV: the general's rung scales the foe's trickle
    if (AE && AE[side] > 0) P.base.elixir *= AE[side];
    P.base.gold = (B.gold || 0) * m;
    (rs.areas || []).forEach(function (a) {
      if (a.owner !== side) return;
      if (a.kind === 'village') P.area.gold += (I.village || 0) * m;
      else if (a.kind === 'rice') P.area.gold += (I.rice || 0) * m;
    });
    var F = I.fort || {};
    rs.islands.forEach(function (isl) { if (isl.owner === side && !isl.rubble) P.fort.gold += ((isl.id === 'big' ? F.big : F.small) || 0) * m; });
    return P;
  }
  /** TR.income(rs, side) → { elixir, gold } per second (the continuous sources) */
  function incomeRate(rs, side) {
    var P = incomeParts(rs, side), o = mkRes();
    RES.forEach(function (r) { o[r] = r3(P.base[r] + P.area[r] + P.fort[r]); });
    return o;
  }
  /** add n of resource `res` to `side` (capped: elixir ELIXIR.cap, gold V9.res.cap; src: base | area | fort | kill | capture)
      → what was added */
  function earn(rs, side, res, n, src) {
    if (!rs.res || !(n > 0)) return 0;
    // (stored unrounded — a per-step rounding would bias the trickle; the events round to 3 decimals)
    var cap = resCap(res), b = bal(rs, side, res);
    setBal(rs, side, res, Math.min(cap, b + n));
    var got = bal(rs, side, res) - b;
    if (!(got > 1e-12)) return 0;
    rs.inc[side][res] += got;
    var st = rs.stats[side];
    if (st.earn) { st.earn[res] += got; st.earnBy[src] = (st.earnBy[src] || 0) + got; }
    return got;
  }
  /** per real-time step (before the sides resolve): income, the merged groups' Generals, the auto-reinforcements; the income
   *  event once a second */
  function v9Step(rs, out) {
    var dt = TM().stepMs / 1000;
    SIDES.forEach(function (s) {
      var P = incomeParts(rs, s);
      ['base', 'area', 'fort'].forEach(function (src) { RES.forEach(function (r) { if (P[src][r] > 0) earn(rs, s, r, P[src][r] * dt, src); }); });
      if (rs.fullT) { var ec = resCap('elixir'); rs.fullT[s] = rs.elixir[s] >= ec - 1e-9 ? (rs.fullT[s] == null ? rs.t : rs.fullT[s]) : null; }
    });
    groupStep(rs, out);
    autoSpawns(rs, out);
    // V89 balance judge «очки за удержание» (cfg.bal.score.fortTick): every everyMs a held, standing fort pays its holder
    var FT = rs.cfg.bal && rs.cfg.bal.score && rs.cfg.bal.score.fortTick;
    if (FT && FT.everyMs > 0 && rs.t > 0 && rs.t % FT.everyMs === 0 && !rs.over) rs.islands.forEach(function (i) {
      if ((i.owner !== 'p1' && i.owner !== 'p2') || i.rubble) return;
      var n = i.id === 'big' ? FT.big || 0 : FT.small || 0, st = rs.stats[i.owner];
      if (!n) return;
      st.holdPts = (st.holdPts || 0) + n;
      ev(rs, out, { t: 'fortTick', id: i.id, side: i.owner, n: n, x: i.x, y: i.y });
    });
    if (rs.t % 1000 === 0) SIDES.forEach(function (s) {
      var g = rs.inc[s];
      ev(rs, out, { t: 'income', side: s, elixir: r3(g.elixir), gold: r3(g.gold), res: resOut(rs, s), rate: incomeRate(rs, s) });
      rs.inc[s] = mkRes();
    });
  }
  /** village / rice field capture timers (after the sides resolve) */
  function updateAreas(rs, out) {
    var ms = ((V9K() || {}).areas || {}).captureMs || 3000;
    (rs.areas || []).forEach(function (a) {
      if (a.kind === 'forest' || rs.over) return;
      var n = { p1: 0, p2: 0 };
      rs.units.forEach(function (u) { if (onField(u) && mobile(u) && alive(u) && dist(u, a) <= a.r) n[u.side]++; });
      var s = n.p1 && !n.p2 ? 'p1' : n.p2 && !n.p1 ? 'p2' : null;
      if (!s || s === a.owner) {
        if (a.capture) { ev(rs, out, { t: 'areaStop', area: a.id, kind: a.kind, side: a.capture.side }); a.capture = null; }
        return;
      }
      if (!a.capture || a.capture.side !== s) { a.capture = { side: s, since: rs.t, p: 0 }; ev(rs, out, { t: 'areaStart', area: a.id, kind: a.kind, side: s, ms: ms }); return; }
      var el = rs.t - a.capture.since;
      a.capture.p = Math.min(1, Math.round(el / ms * 1000) / 1000);
      if (el >= ms) {
        var prev = a.owner;
        a.owner = s; a.capture = null; a.ownT = rs.t;
        rs.stats[s].areaCaptures = (rs.stats[s].areaCaptures || 0) + 1;
        var ag = earn(rs, s, 'gold', ((V9K() || {}).income || {}).area || 0, 'capture');
        ev(rs, out, { t: 'areaCapture', area: a.id, kind: a.kind, side: s, from: prev, gold: r3(ag) });
      } else if (el % 500 === 0) ev(rs, out, { t: 'areaCapturing', area: a.id, kind: a.kind, side: s, ms: el, of: ms });
    });
  }
  // ---- auto-reinforcements
  function autoOn(rs, side, type) { return !!(rs.spawnAuto && rs.spawnAuto[side] && rs.spawnAuto[side][type] !== false); }
  /** the caps a new figure of `type` would break: 'cannonCap' | 'typeCap' | 'cap' | null (the buy rules) */
  function capWhy(rs, side, type) {
    var X = K(), mine = unitsOf(rs, side);
    if (rs.cfg.bal && rs.cfg.bal.hqBare) mine = mine.filter(function (u) { return !u.escort; });   // V92: the General's retinue is not part of the army's caps
    if (type === 'cannon') return mine.filter(function (u) { return u.type === 'cannon'; }).length >= capsOf(rs).cannons ? 'cannonCap' : null;
    var CT = capsOf(rs).type;
    if (CT && CT[type] != null && mine.filter(function (u) { return u.type === type && onField(u); }).length >= CT[type]) return 'typeCap';
    return mine.filter(mobile).length >= capsOf(rs).units ? 'cap' : null;
  }
  /** where a type's reinforcements appear: rs.spawn[side][type], else the centre of the zone's front row */
  /** НАТИСК bal.laneRR: reinforcements with no remembered spawn lane round-robin L → C → R (a lane already holding ≥ 1.5× the
   *  others' own figures is skipped) instead of all landing at the centre */
  function rrLaneX(rs, side) {
    var LN = K().LANES || { L: 100, C: 300, R: 500 }, rr = rs.rr || (rs.rr = { p1: 0, p2: 0 });
    var cnt = {}; WINGS.forEach(function (l) { cnt[l] = 0; });
    rs.units.forEach(function (u) { if (u.side === side && onField(u) && mobile(u)) cnt[laneOf(u.x)] = (cnt[laneOf(u.x)] || 0) + 1; });
    for (var k = 0; k < 3; k++) {
      var l = WINGS[(rr[side]++) % 3], others = WINGS.filter(function (o) { return o !== l; });
      var avg = (cnt[others[0]] + cnt[others[1]]) / 2;
      if (!(cnt[l] >= 1.5 * avg && cnt[l] >= 3)) return LN[l];
    }
    return LN.C;
  }
  /** НАТИСК: the own-y of the lane's most advanced own mobile figure (not routing), else the own lane fort line; capped at
   *  bal.rally.maxOwnY unless the side holds the castle */
  function laneFront(rs, side, lane) {
    var R = rs.cfg.bal.rally || {}, best = -Infinity;
    rs.units.forEach(function (u) { if (u.side === side && onField(u) && mobile(u) && !carrying(u) && !(u.order && u.order.rout) && laneOfUnit(u) === lane) best = Math.max(best, my(side, u.y)); });
    if (best === -Infinity) best = fortLine(rs, side, lane);
    var big = island(rs, 'big');
    if (!(big && big.owner === side)) best = Math.min(best, R.maxOwnY || 560);
    return best;
  }
  function spawnBase(rs, side, type) {
    var sp = rs.spawn && rs.spawn[side] && rs.spawn[side][type];
    if (!sp && rs.cfg.bal && rs.cfg.bal.laneRR) return pt(rrLaneX(rs, side), my(side, (V9K() || {}).spawnY || 175));
    if (!sp) return pt((K().LANES || {}).C || 300, my(side, (V9K() || {}).spawnY || 175));
    // ADDENDUM 30: a type may hold up to V9.lanesMax spawn lanes; reinforcements round-robin them (rr advances per spawn). The
    // single {x,y} is kept for the UI (the latest / primary lane); lanes[] carries the extra lanes.
    if (sp.lanes && sp.lanes.length > 1) {
      var i = (sp.rr || 0) % sp.lanes.length; sp.rr = (sp.rr || 0) + 1;
      return pt(sp.lanes[i][0], sp.lanes[i][1]);
    }
    return pt(sp.x, sp.y);
  }
  /** the type resource `res` buys next for `side`: round-robin among its enabled, uncapped types (cost order) after the last one */
  function queueOf(rs, side, res) {
    var ts = TYPES.filter(function (t) { var c = costOf(t); return c && c.res === res && autoOn(rs, side, t) && !capWhy(rs, side, t); });
    // V14 «армии пропорциональны»: in COMMANDER a type's wave is skipped while it would push that type past bal.mix of the side's
    // mobile field force (the AI no longer floods the field with riders; the rotation moves on to foot / archers / heavies)
    var MX = rs.cfg && rs.cfg.bal && rs.cfg.bal.mix;
    if (MX && ts.length > 1) {
      var mob = rs.units.filter(function (u) { return u.side === side && onField(u) && alive(u) && mobile(u); });
      var ok = ts.filter(function (t) {
        if (!(MX[t] > 0)) return true;
        var n = mob.filter(function (u) { return u.type === t; }).length, w = waveN(rs, side, t);
        return n + w <= MX[t] * (mob.length + w) + 1e-9;
      });
      if (ok.length) ts = ok;
      // НАТИСК bal.mixMin: a type below its floor share of the field force goes next (archers keep up the fire support)
      var MN = rs.cfg.bal.mixMin;
      if (MN) { var low = ts.filter(function (t) { return MN[t] > 0 && mob.filter(function (u) { return u.type === t; }).length < MN[t] * mob.length; }); if (low.length) return low[0]; }
    }
    if (!ts.length) return null;
    ts.sort(function (a, b) { return costOf(a).n - costOf(b).n || TYPES.indexOf(a) - TYPES.indexOf(b); });
    var last = rs.autoLast && rs.autoLast[side] ? rs.autoLast[side][res] : null, i = last ? ts.indexOf(last) : -1;
    return i < 0 ? ts[0] : ts[(i + 1) % ts.length];
  }
  /** at most one purchase per side per step: the elixir's next regular type when affordable, else the gold's next special when
   *  affordable, else (elixir short) the gold pays the next regular at V9.gold.pay — only with no special to save for (all
   *  paused / capped) or gold at V9.gold.extraAt */
  /** one auto-purchase for a side (ADDENDUM 30: factored out so the cadence can fire several a step): the elixir's next regular
   *  when affordable, else the gold's next special, else (elixir short) the gold pays an extra regular. Returns true if it spawned. */
  function oneSpawn(rs, side, out) {
    var GK = (V9K() || {}).gold || {};
    var t = queueOf(rs, side, 'elixir'), c = t && costOf(t);
    // V14 fix «у ИИ намного больше коней»: a wave that lands more than the base squad (COMMANDER bal.wave) waits for the FULL wave
    // cost — spawnUnit deducts waveCost, so the base-cost gate let the AI land 6 riders for 3 elixir (the player's card pays 10)
    var need = c ? c.n : 0;
    if (c && (waveN(rs, side, t) > squadN(rs, t) || (rs.cfg.bal && rs.cfg.bal.waveCost && rs.cfg.bal.waveCost[t] > 0))) { var wc0 = waveCost(rs, side, t); if (wc0 && wc0.res === c.res) need = wc0.n; }
    if (c && bal(rs, side, 'elixir') + 1e-9 >= need) return !!spawnUnit(rs, side, t, out, c);
    var sp = queueOf(rs, side, 'gold'), cs = sp && costOf(sp), g = bal(rs, side, 'gold');
    if (cs && rs.cfg.bal && rs.cfg.bal.waveCost) { var wcs = waveCost(rs, side, sp); if (wcs && wcs.res === cs.res) cs = wcs; }
    if (cs && g + 1e-9 >= cs.n) return !!spawnUnit(rs, side, sp, out, cs);
    var gp = t && goldPay(t);
    if (gp && g + 1e-9 >= gp && (!sp || (GK.extraAt > 0 && g + 1e-9 >= GK.extraAt))) return !!spawnUnit(rs, side, t, out, { res: 'gold', n: gp, extra: true });
    return false;
  }
  function autoSpawns(rs, out) {
    if (!rs.spawnAuto || rs.over) return;
    // ADDENDUM 30: a faster reinforcement cadence — up to V9.spawnPerStep purchases per side per step (default 2), so a wave
    // feels ~1.6× faster (each still at its own resource cost; the zone / caps still bound it, a full zone waits)
    var per = ((V9K() || {}).spawnPerStep != null) ? V9K().spawnPerStep : 2;
    SIDES.forEach(function (side) { for (var i = 0; i < per && !rs.over; i++) if (!oneSpawn(rs, side, out)) break; });
  }
  /** buy `type` for `side` at `pay` ({ res, n }; default its COST) and set it on its spawn cell — a squad type (SQUAD) brings
   *  its other figures on the nearest free cells, a cannon its gunner; null when the zone is full (nothing paid) */
  function spawnUnit(rs, side, type, out, pay) {
    // owner V10 set5: a HELD side's wave lands waveN figures (the lineup count) and pays the clamped wave cost (waveCost — the same
    // value the card gate uses, so the deduction never disagrees with it); the AI / sims keep squadN at the base cost (waveN ===
    // squadN → c unchanged). The gold-extra path (c0.extra) is an AI-only mechanic and is never rescaled.
    var wn = waveN(rs, side, type), base = squadN(rs, type);
    var c0 = pay || costOf(type);
    if (c0 && c0.extra) wn = base;                       // V14 fix: the AI's gold-paid extra regular is ONE squad, never a cheap full wave
    var c = c0;
    var hasWC = !!(rs.cfg.bal && rs.cfg.bal.waveCost && rs.cfg.bal.waveCost[type] > 0);
    if (c0 && !c0.extra && (wn > base || hasWC)) { var wc = waveCost(rs, side, type); if (wc && wc.res === c0.res) c = wc; }
    var p = c ? nearestDrop(rs, side, null, spawnBase(rs, side, type)) : null;
    if (!p) return null;
    var X = K(), st = rs.stats[side];
    setBal(rs, side, c.res, Math.max(0, bal(rs, side, c.res) - c.n));
    st.resSpent[c.res] = (st.resSpent[c.res] || 0) + c.n; st.spawns = (st.spawns || 0) + 1;
    if (c.res === 'gold') st.goldSpawns = (st.goldSpawns || 0) + 1;
    if (c.extra) st.extraSpawns = (st.extraSpawns || 0) + 1;
    if (st.firstBuyRound == null) st.firstBuyRound = rs.round;
    if (!c.extra) rs.autoLast[side][c.res] = type;
    else rs.autoLast[side].elixir = type;
    var SQ = rs.autoLast[side].seq = rs.autoLast[side].seq || {};
    SQ[type] = st.spawns;
    var gid = null, lane = laneOf(p.x);
    Object.keys(rs.groups[side]).forEach(function (g) {
      var G = rs.groups[side][g];
      if (gid || G.kind !== 'type' || G.type !== type) return;
      var m0 = rs.units.filter(function (o) { return o.side === side && o.group === g && onField(o); })[0];
      if (m0) { gid = g; lane = m0.wing || lane; }
    });
    var mk = function (at) {
      var uid = rs.nextUid++;
      var u = dressUnit(rs, mkUnit(rs, { id: side + ':' + LETTER[type] + uid, type: type, wing: lane, slot: freeSlot(rs, side, type), x: at.x, y: at.y,
        hp: hpMax(type), spawnRound: rs.round, spawned: true }, side, uid));
      u.group = gid;
      rs.units.push(u);
      hero(rs, side, u.slot).routed = false;
      st.buys[type]++;
      return u;
    };
    var u = mk(p), ids = [u.id];
    for (var si = 1, room = squadRoom(rs, side, type); si < wn && room > 0; si++, room--) {
      var c2 = nearestFree(rs, side, p);
      if (!c2) break;
      ids.push(mk(c2).id);
    }
    // НАТИСК «подкрепления идут на передовую» (bal.rally): every new figure gets an attack-move order to its lane's front
    // (bal.rally.back behind the foremost own figure); a group in an attack hands its target down instead
    var RL = rs.cfg.bal && rs.cfg.bal.rally;
    if (RL && type !== 'cannon' && type !== 'mortar') {
      var gl = gid ? rs.units.filter(function (o) { return o.side === side && o.group === gid && o.order && o.order.kind === 'attack' && ids.indexOf(o.id) < 0; })[0] : null;
      var fy = laneFront(rs, side, lane) - (RL.back || 70);
      ids.forEach(function (id, k) {
        var f = unit(rs, id); if (!f) return;
        if (gl) { f.order = { kind: 'attack', target: gl.order.target, std: gl.order.std }; return; }
        if (fy <= my(side, f.y) + 40) return;          // already at the front — the doctrine handles it
        var ox = ((k % 3) - 1) * 44;
        f.order = { kind: 'move', to: pushOut(rs, side, clampDest(pt(((K().LANES || {})[lane] || f.x) + ox, my(side, Math.round(fy))))), amove: true };
      });
    }
    var gunners = [];
    if (type === 'cannon') for (var i = 0; i < X.GUNNER.per; i++) {
      var gu = rs.nextUid++, sp = gunnerSpot(u, i, rs);
      var g = dressUnit(rs, mkUnit(rs, { id: side + ':G' + gu, type: 'gunner', wing: lane, slot: freeSlot(rs, side, 'gunner'), x: sp.x, y: sp.y,
        hp: hpMax('gunner'), spawnRound: rs.round, cannon: u.id }, side, gu));
      g.group = null;
      rs.units.push(g); u.gunners.push(g.id); gunners.push(g.id);
      hero(rs, side, g.slot).routed = false;
    }
    ev(rs, out, { t: 'spawn', side: side, type: type, id: u.id, ids: ids, cost: c.n, res: c.res, extra: !!c.extra, x: u.x, y: u.y, lane: u.wing, gunners: gunners, group: gid,
      have: r3(bal(rs, side, c.res)) });
    return u;
  }
  /** TR.nextSpawn(rs, side) → per type { cost, res, have, pct, eta, on, why, next } (the cards' progress rings) */
  function nextSpawn(rs, side) {
    var out = {};
    if (!rs.res || !rs.res[side]) return out;
    var rate = incomeRate(rs, side), nexts = {};
    RES.forEach(function (r) { nexts[r] = queueOf(rs, side, r); });
    TYPES.forEach(function (t) {
      var c = waveCost(rs, side, t);                               // held player: the scaled wave cost, so the ring targets a full wave
      if (!c) return;
      var have = bal(rs, side, c.res), on = autoOn(rs, side, t), why = !on ? 'off' : capWhy(rs, side, t), nx = nexts[c.res];
      // a type waiting behind another of its resource counts that one's price first
      var ahead = nx && nx !== t ? costOf(nx).n : 0, got = Math.max(0, have - ahead), need = c.n - got;
      var eta = why ? null : need <= 1e-9 ? 0 : rate[c.res] > 0 ? Math.round((ahead + c.n - have) / rate[c.res] * 10) / 10 : null;
      out[t] = { cost: c.n, res: c.res, have: r3(have), pct: Math.min(100, Math.round(got / c.n * 100)), eta: eta, on: on, why: why || null, next: nx === t };
      if (goldPay(t)) out[t].gold = goldPay(t);
    });
    return out;
  }
  // ---- deployment groups / spawn points
  function dropWhy(rs, input) {
    if (SIDES.indexOf(input.side) < 0) return 'unknown';
    if (TYPES.indexOf(input.type) < 0) return 'input';
    if (typeof input.x !== 'number' || typeof input.y !== 'number' || !isFinite(input.x) || !isFinite(input.y)) return 'input';
    if (rs.phase === 'deploy') return null;
    return v9on(rs) ? null : 'phase';
  }
  function doDropGroup(rs, input, out) {
    var side = input.side, type = input.type, to = pt(input.x, input.y), ids = [], mob = [], gid = null;
    if (rs.phase === 'deploy') {
      rs.units.filter(function (u) { return u.side === side && u.placed === false && u.type === type; })
        .sort(function (a, b) { return a.uid - b.uid; }).forEach(function (u) {
          var c = nearestDrop(rs, side, null, to, { id: u.id });
          if (!c) return;
          setAt(rs, u, c, out); ids.push(u.id);
          if (mobile(u)) mob.push(u);
          if (u.type === 'cannon') { bringGunners(rs, u, out); (u.gunners || []).forEach(function (g) { var gu = g && unit(rs, g); if (gu && onField(gu)) ids.push(gu.id); }); }
        });
      if (mob.length >= 2 && rs.groups) {
        gid = 'g' + (++rs.groupN[side]);
        rs.groups[side][gid] = { id: gid, kind: 'type', type: type, leader: null };
        var cx = 0; mob.forEach(function (u) { cx += u.x; });
        var lane = laneOf(cx / mob.length);
        mob.forEach(function (u) { u.group = gid; u.wing = lane; });
      }
    }
    // the spawn point: the zone cell nearest the drop (clamped onto the zone)
    var D = DP(rs), zh = D.rows * D.cell, W = K().FIELD.w;
    var c0 = snapCell(side, clamp(to.x, 0, W), my(side, clamp(my(side, to.y), 0, zh)), rs);
    if (!rs.spawn) rs.spawn = { p1: {}, p2: {} };
    if (c0) {
      // ADDENDUM 30: up to V9.lanesMax spawn lanes per type — a second drop of a type ADDS a lane (round-robin), a later one past
      // the cap replaces the oldest. The {x,y} stays the latest (primary) lane so the UI keeps reading rs.spawn[side][type].x/y.
      var max = (V9K() || {}).lanesMax || 1, prev = rs.spawn[side][type], lanes = (prev && prev.lanes) ? prev.lanes.slice() : [];
      if (!lanes.some(function (l) { return l[0] === c0.x && l[1] === c0.y; })) lanes.push([c0.x, c0.y]);
      if (lanes.length > max) lanes = lanes.slice(lanes.length - max);
      rs.spawn[side][type] = { x: c0.x, y: c0.y, lanes: lanes, rr: prev && prev.rr ? prev.rr : 0 };
    }
    var sp = rs.spawn[side][type] || to;
    ev(rs, out, { t: 'dropGroup', side: side, type: type, x: sp.x, y: sp.y, lanes: sp.lanes || [[sp.x, sp.y]], ids: ids, group: gid });
  }
  // ---- owner V10 set5 «ручной деплой»: a live, player-triggered reinforcement. The card fills (nextSpawn pct) while elixir
  //      drips; when affordable the player taps it to deploy ONE wave of that type (optionally at a tapped spawn point). Reuses
  //      spawnUnit (pay / squad / gunners / group / 'spawn' event), so it behaves exactly like an auto reinforcement, just manual.
  function reinforceWhy(rs, input) {
    if (SIDES.indexOf(input.side) < 0) return 'unknown';
    if (TYPES.indexOf(input.type) < 0) return 'input';
    if (!v9on(rs) || rs.phase === 'deploy') return 'phase';
    var c = waveCost(rs, input.side, input.type);                  // the FULL wave cost (held player: scaled; else base)
    if (!c) return 'input';
    var cap = capWhy(rs, input.side, input.type);
    if (cap) return cap;                                            // 'cap' / 'zone' — the field / zone is full
    if (bal(rs, input.side, c.res) + 1e-9 < c.n) return c.res;      // 'elixir' / 'gold' — not enough yet (the card is not full)
    return null;
  }
  function doReinforce(rs, input, out) {
    var side = input.side, type = input.type;
    if (typeof input.x === 'number' && typeof input.y === 'number' && isFinite(input.x) && isFinite(input.y)) doDropGroup(rs, { side: side, type: type, x: input.x, y: input.y }, out);
    spawnUnit(rs, side, type, out, costOf(type));
  }
  // ---- control: auto toggle, merge, release
  function v9Why(rs, input) {
    if (!rs.v9 || !rs.groups) return 'phase';
    if (SIDES.indexOf(input.side) < 0) return 'input';
    if (input.kind === 'auto') return TYPES.indexOf(input.type) >= 0 && typeof input.on === 'boolean' && rs.spawnAuto ? null : 'input';
    if (rs.phase === 'deploy') return 'phase';
    if (!Array.isArray(input.ids) || !input.ids.length) return 'unit';
    for (var i = 0; i < input.ids.length; i++) { var u = unit(rs, input.ids[i]); if (!u || u.side !== input.side) return 'unit'; }
    if (input.kind === 'merge') {
      var us = input.ids.map(function (id) { return unit(rs, id); }).filter(function (x) { return mobile(x) && onField(x) && alive(x); });
      if (!us.length) return 'unit';
      var G = us[0].group && rs.groups[input.side][us[0].group];
      if (us.length < 2 && !(G && G.kind === 'merge')) return 'unit';      // a merge needs two figures (or one joining a group)
    }
    return null;
  }
  /** the merge group's General: the most expensive member (tie: more HP, then the lower uid); stars follow; event general */
  function electLeader(rs, side, gid, out, inherit) {
    var G = rs.groups[side][gid];
    if (!G) return null;
    var mem = rs.units.filter(function (o) { return o.side === side && o.group === gid && onField(o) && mobile(o) && alive(o); });
    if (!mem.length) return null;
    mem.sort(function (a, b) { return costN(b) - costN(a) || b.hp - a.hp || a.uid - b.uid; });
    var L = mem[0];
    rs.units.forEach(function (o) { if (o.side === side && o.group === gid) o.star = o === L; });
    var changed = G.leader !== L.id;
    G.leader = L.id;
    if (changed && out) ev(rs, out, { t: 'general', side: side, id: L.id, gid: gid, group: gid, inherit: !!inherit });
    return L;
  }
  /** u leaves its group (a V9 group record is dropped when empty; a merge group whose General left elects another) */
  function leaveGroup(rs, u, out) {
    var g = u.group;
    if (!g) return;
    u.group = null;
    if (u.star) u.star = false;
    var G = rs.groups && rs.groups[u.side] && rs.groups[u.side][g];
    if (!G) return;
    if (!rs.units.some(function (o) { return o.side === u.side && o.group === g; })) { delete rs.groups[u.side][g]; return; }
    if (G.kind === 'merge' && G.leader === u.id) { G.leader = null; electLeader(rs, u.side, g, out, true); }
  }
  // owner V10 (set 5): a merge group carries a stable name — by its lane (Запад | Центр | Восток), and once those three are
  // taken the elemental overflow (Ветер | Вода | Огонь | Небо). nameKey is a plain key; the screen / i18n render the word.
  var GRP_NAMES = ['west', 'east', 'center', 'wind', 'water', 'fire', 'sky'];
  function laneNameKey(lane) { return lane === 'L' ? 'west' : lane === 'R' ? 'east' : 'center'; }
  function pickGroupName(rs, side, lane) {
    var used = {}, g = rs.groups && rs.groups[side];
    if (g) Object.keys(g).forEach(function (k) { if (g[k].nameKey) used[g[k].nameKey] = 1; });
    var pref = laneNameKey(lane);
    if (!used[pref]) return pref;
    for (var i = 0; i < GRP_NAMES.length; i++) if (!used[GRP_NAMES[i]]) return GRP_NAMES[i];
    return GRP_NAMES[(rs.groupN[side] || 0) % GRP_NAMES.length];
  }
  // V14 COMMANDER «названия — только стороны света»: a group is named by the compass point of where it formed, seen from its own
  // side (north = toward the enemy): the plain point first (Север / Восток …), then the half-wind (Северо-Восток …), then the
  // quarter-wind (Юго-Юго-Запад …), then the nearest free one. Pure ratios (no trig).
  var COMPASS = ['n', 'nne', 'ne', 'ene', 'e', 'ese', 'se', 'sse', 's', 'ssw', 'sw', 'wsw', 'w', 'wnw', 'nw', 'nnw'];
  function compassIdx(dx, dy) {
    // dx: east (+), dy: north (+) → the 16-point sector 0..15 (0 = north, clockwise)
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return 0;
    var ax = Math.abs(dx), ay = Math.abs(dy), q;
    // the angle off the north/south axis, bucketed by tan 11.25° / 33.75° / 56.25° / 78.75°
    var t = ay > 1e-9 ? ax / ay : Infinity, k = t < 0.19891 ? 0 : t < 0.66818 ? 1 : t < 1.49661 ? 2 : t < 5.02734 ? 3 : 4;
    if (dy >= 0) q = dx >= 0 ? k : (16 - k) % 16;
    else q = dx >= 0 ? 8 - k : 8 + k;
    return q;
  }
  function compassName(rs, side, cx, cy) {
    var used = {}, g = rs.groups && rs.groups[side], H = (K().FIELD || {}).h || 1000, W = (K().FIELD || {}).w || 600;
    if (g) Object.keys(g).forEach(function (k) { if (g[k].nameKey) used[g[k].nameKey] = 1; });
    var dir = side === 'p1' ? 1 : -1, dx = (cx - W / 2) * dir, dy = (cy - H / 2) * dir;
    // the screen is mirrored for p2 (its east is the p1's west): dir flips both axes
    var i16 = compassIdx(dx, dy), cand;
    if (i16 % 2 === 0) cand = [i16];
    else { var a1 = (i16 + 15) % 16, a2 = (i16 + 1) % 16; cand = a1 % 4 === 2 ? [a1, a2] : [a2, a1]; }   // ССЗ → ЮЗ… the half-wind first
    cand.push(i16);
    for (var d = 1; d <= 8; d++) { cand.push((i16 + d) % 16); cand.push((i16 + 16 - d) % 16); }
    for (var c = 0; c < cand.length; c++) if (!used[COMPASS[cand[c]]]) return COMPASS[cand[c]];
    return COMPASS[i16];
  }
  function doMerge(rs, side, ids, out) {
    var us = [];
    ids.forEach(function (id) { var u = unit(rs, id); if (u && u.side === side && mobile(u) && onField(u) && alive(u) && us.indexOf(u) < 0) us.push(u); });
    var gid = null;
    us.forEach(function (u) { var G = u.group && rs.groups[side][u.group]; if (!gid && G && G.kind === 'merge') gid = u.group; });
    if (!gid) { gid = 'g' + (++rs.groupN[side]); rs.groups[side][gid] = { id: gid, kind: 'merge', type: null, leader: null, nameKey: null }; }
    us.forEach(function (u) { if (u.group !== gid) { leaveGroup(rs, u, out); u.group = gid; } });
    var mem = rs.units.filter(function (o) { return o.side === side && o.group === gid && onField(o); }), cx = 0;
    mem.forEach(function (o) { cx += o.x; });
    var lane = laneOf(cx / Math.max(1, mem.length));
    mem.forEach(function (o) { if (mobile(o)) setWing(rs, o, lane); });
    if (!rs.groups[side][gid].nameKey) {
      var cy0 = 0; mem.forEach(function (o) { cy0 += o.y; });
      rs.groups[side][gid].nameKey = rs.cfg.bal ? compassName(rs, side, cx / Math.max(1, mem.length), cy0 / Math.max(1, mem.length)) : pickGroupName(rs, side, lane);
    }
    var nameKey = rs.groups[side][gid].nameKey;
    rs.stats[side].merges = (rs.stats[side].merges || 0) + 1;
    var before = rs.groups[side][gid].leader;
    rs.groups[side][gid].leader = null;
    var L = electLeader(rs, side, gid, null);
    // (group / general = aliases of gid / leader for the screen)
    ev(rs, out, { t: 'merge', side: side, gid: gid, group: gid, ids: mem.map(function (o) { return o.id; }), leader: L ? L.id : null, general: L ? L.id : null, lane: lane, name: nameKey });
    if (L) ev(rs, out, { t: 'general', side: side, id: L.id, gid: gid, group: gid, inherit: false, was: before || null });
  }
  /** per step: empty V9 groups are dropped; a merge group whose General fell elects the next (event general { inherit: true }) */
  function groupStep(rs, out) {
    if (!rs.groups) return;
    SIDES.forEach(function (side) {
      Object.keys(rs.groups[side]).forEach(function (g) {
        var G = rs.groups[side][g];
        var mem = rs.units.filter(function (o) { return o.side === side && o.group === g && onField(o); });
        if (!mem.length) { delete rs.groups[side][g]; return; }
        if (G.kind !== 'merge') return;
        var L = G.leader ? unit(rs, G.leader) : null;
        if (!L || L.group !== g || !alive(L)) electLeader(rs, side, g, out, true);
      });
    });
  }
  function doRelease(rs, side, ids, out) {
    var rel = [];
    expandGroups(rs, side, ids).forEach(function (id) {
      var u = unit(rs, id);
      if (!u || u.side !== side || rel.indexOf(u.id) >= 0) return;
      if (u.type === 'gunner') { u = unit(rs, u.cannon); if (!u) return; }
      if (u.order && !(carrying(u) && (u.order.kind === 'home' || u.order.kind === 'loop'))) {
        u.order = null; u.clearT = null;
        ev(rs, out, { t: 'order', id: u.id, order: null, why: 'release' });
      }
      rel.push(u.id);
    });
    ev(rs, out, { t: 'release', side: side, ids: rel });
  }
  /** a merged group's member on auto: the General keeps his slot behind the members' centre, a straggler walks back to it;
   *  null = act as usual (in contact everyone fights) */
  function groupMove(rs, u) {
    var G = rs.groups[u.side] && rs.groups[u.side][u.group];
    if (!G || G.kind !== 'merge' || !G.leader) return null;
    var mem = groupOf(rs, u);
    if (mem.length < 2 || nearestFoe(rs, u, K().CONTACT)) return null;
    var GK = (V9K() || {}).group || {}, f = u.side === 'p1' ? 1 : -1;
    var others = mem.filter(function (o) { return o.id !== G.leader; });
    if (!others.length) return null;
    var cx = 0, cy = 0;
    others.forEach(function (o) { cx += o.x; cy += o.y; });
    cx /= others.length; cy /= others.length;
    if (u.id === G.leader) {
      var slot = pushOut(rs, u.side, clampDest(pt(cx, cy - f * (GK.back || 45))));
      return dist(u, slot) <= 8 ? { stand: true } : { to: slot };
    }
    if (dist(u, pt(cx, cy)) > (GK.cohesion || 140)) return { to: pushOut(rs, u.side, clampDest(pt(cx, cy))) };
    return null;
  }
  /** formation slots of the merged groups among `act` for a move order to `to`: members in rows of up to 3 round the point,
   *  the General V9.group.back behind them → { id: { x, y } } */
  function groupSlots(rs, side, act, to) {
    var out = {}, byG = {};
    if (!rs.groups || !rs.groups[side]) return out;
    act.forEach(function (u) { var G = u.group && rs.groups[side][u.group]; if (G && G.kind === 'merge') (byG[u.group] = byG[u.group] || []).push(u); });
    Object.keys(byG).forEach(function (g) {
      var us = byG[g];
      if (us.length < 2) return;
      var G = rs.groups[side][g], GK = (V9K() || {}).group || {}, gap = GK.gap || 55, f = side === 'p1' ? 1 : -1;
      var lead = us.filter(function (u) { return u.id === G.leader; })[0] || null;
      var mem = us.filter(function (u) { return u !== lead; }).sort(function (a, b) { return a.uid - b.uid; });
      var n = mem.length, cols = Math.max(1, Math.min(3, n)), rows = Math.ceil(n / cols);
      mem.forEach(function (u, i) {
        var r = Math.floor(i / cols), c = i % cols, rn = r === rows - 1 ? n - r * cols : cols;
        out[u.id] = pushOut(rs, side, clampDest(pt(to.x + (c - (rn - 1) / 2) * gap, to.y + f * ((rows - 1) / 2 - r) * gap)));
      });
      if (lead) out[lead.id] = pushOut(rs, side, clampDest(pt(to.x, to.y - f * ((rows - 1) / 2 * gap + (GK.back || 45)))));
    });
    return out;
  }
  /** owner V10 set5 «свалка»: spread the still-unslotted mobile members of a move order into a centred grid round `to`, at
   *  least SPACING apart (rows stacked toward the own edge), so a held multi-selection stands as a compact GROUP, not a single
   *  pile. deterministic (sorted by uid). fills only members groupSlots did not already place (merged groups keep their slot). */
  function fanSlots(rs, side, act, to, slots) {
    var S = Math.max((K().SPACING || 60), (((V9K() || {}).group || {}).gap || 55));
    var f = side === 'p1' ? 1 : -1;
    var rest = act.filter(function (u) { return mobile(u) && !slots[u.id]; }).sort(function (a, b) { return a.uid - b.uid; });
    var n = rest.length;
    if (n < 2) return slots;
    var cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n)))), rows = Math.ceil(n / cols);
    rest.forEach(function (u, i) {
      var r = Math.floor(i / cols), c = i % cols, rn = r === rows - 1 ? n - r * cols : cols;
      slots[u.id] = pushOut(rs, side, clampDest(pt(to.x + (c - (rn - 1) / 2) * S, to.y + f * ((rows - 1) / 2 - r) * S)));
    });
    return slots;
  }
  /** TR.groupInfo(rs, side) → [{ id, kind, type, leader, ids }] (the V9 groups of a side) */
  function groupInfo(rs, side) {
    if (!rs.groups || !rs.groups[side]) return [];
    return Object.keys(rs.groups[side]).map(function (g) {
      var G = rs.groups[side][g];
      return { id: g, kind: G.kind, type: G.type || null, leader: G.leader || null, name: G.nameKey || null,
        ids: rs.units.filter(function (o) { return o.side === side && o.group === g && onField(o); }).map(function (o) { return o.id; }) };
    });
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
  function DP(rs) {
    var D = K().DEPLOY || { cell: 50, rows: 3, seconds: 30 }, B = rs && rs.cfg && rs.cfg.bal && rs.cfg.bal.deploy;
    // V90 COMMANDER IV (cfg.bal.deploy { cell, rows }): a deeper, wider-spaced zone — the 50-unit grid packed the ×1.15 figures
    // (45–52 px) into a 31 × 29 px lattice, a heap at the edge
    return B ? { cell: B.cell || D.cell, rows: B.rows || D.rows, seconds: D.seconds } : D;
  }
  /** the zone cell centre nearest (x, y) for `side`, or null when outside the side's zone / the field */
  function snapCell(side, x, y, rs) {
    var D = DP(rs), W = K().FIELD.w, H = K().FIELD.h;
    if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y) || x < 0 || x > W || y < 0 || y > H) return null;
    var oy = my(side, y);
    if (oy > D.rows * D.cell) return null;
    var cx = clamp(Math.round(x / D.cell) * D.cell, D.cell, W - D.cell);
    var r = clamp(Math.floor(oy / D.cell), 0, D.rows - 1);
    return pt(cx, my(side, r * D.cell + D.cell / 2));
  }
  function deployCellsRaw(side, rs) {
    var D = DP(rs), W = K().FIELD.w, out = [];
    for (var r = 0; r < D.rows; r++) for (var x = D.cell; x <= W - D.cell; x += D.cell) out.push(pt(x, my(side, r * D.cell + D.cell / 2)));
    return out;
  }
  function campCell(rs, side) { var c = rs.camps[side]; return snapCell(side, c.x, c.y, rs); }
  /* ADDENDUM 27 A1 — FORGIVING PLACEMENT. nearestDrop(rs, side, from, to, o?) → { x, y } (a free legal zone cell centre) | null
   * (the zone is full). to = where the finger was released (field coordinates, may lie outside the zone or the field); from =
   * where the drag started (the card under the field, a placed figure; optional). Released on a free legal cell → that cell.
   * Outside the zone → the point where the ray from → to last runs through the zone (the clipped segment's end nearest to; no
   * crossing / no from: to clamped onto the zone); on a taken / illegal cell → that point. Then the free cell nearest that
   * point; ties go to the cell nearest the release point, then the earlier cell (rows from the own edge, x ascending).
   * o.id = the unit being placed (deployment: its own cell and, for a cannon, its gunners' cells count as free); o.ignore = more
   * ids treated as absent. The General's cell is never free. Pure: it changes nothing (place / buy validate the cell as before). */
  function nearestDrop(rs, side, from, to, o) {
    o = o || {};
    var D = DP(rs), W = K().FIELD.w, H = K().FIELD.h, zh = D.rows * D.cell;
    var ok = function (p) { return p && typeof p.x === 'number' && typeof p.y === 'number' && isFinite(p.x) && isFinite(p.y); };
    if (!ok(to)) return null;
    var y0 = side === 'p2' ? H - zh : 0, y1 = side === 'p2' ? H : zh;
    var inZ = function (p) { return p.x >= 0 && p.x <= W && p.y >= y0 && p.y <= y1; };
    var P = null;
    if (inZ(to)) P = to;
    else if (ok(from)) {
      // Liang–Barsky: the part of the segment from → to inside the zone rectangle; its end nearest `to`
      var dx = to.x - from.x, dy = to.y - from.y, t0 = 0, t1 = 1, cut = true;
      [[-dx, from.x], [dx, W - from.x], [-dy, from.y - y0], [dy, y1 - from.y]].forEach(function (pq) {
        if (!cut) return;
        var pp = pq[0], q = pq[1];
        if (pp === 0) { if (q < 0) cut = false; return; }
        var r = q / pp;
        if (pp < 0) { if (r > t1) cut = false; else if (r > t0) t0 = r; }
        else { if (r < t0) cut = false; else if (r < t1) t1 = r; }
      });
      if (cut && t1 >= t0) P = { x: from.x + dx * t1, y: from.y + dy * t1 };
    }
    if (!P) P = { x: clamp(to.x, 0, W), y: clamp(to.y, y0, y1) };
    var ign = (o.ignore || []).slice(), u = o.id ? unit(rs, resolveId(side, o.id)) : null;
    if (u && u.side === side) { ign.push(u.id); if (u.type === 'cannon') (u.gunners || []).forEach(function (g) { if (g) ign.push(g); }); }
    var best = null, bd = Infinity, bt = Infinity;
    deployCellsRaw(side, rs).forEach(function (c) {
      if (occupant(rs, side, c, ign)) return;
      var d = dist(c, P), dt = dist(c, to);
      if (d < bd - 1e-6 || (d < bd + 1e-6 && dt < bt - 1e-6)) { bd = d; bt = dt; best = c; }
    });
    return best ? pt(best.x, best.y) : null;
  }
  /** STAGE B: the zone cells the Ставка and the towers stand on (taken like the General's): (300, 25), (50, 25), (550, 25) */
  function structCell(rs, side, c) {
    if (!rs.structs || !rs.structs[side]) return false;
    return structList(rs, side, true).some(function (S) { var k = snapCell(side, S.x, S.y, rs); return k && k.x === c.x && k.y === c.y; });
  }
  /** who stands on a cell of `side`'s zone: 'K' (the General), a unit, or null; `ignore` = ids treated as absent */
  function occupant(rs, side, c, ignore) {
    var k = campCell(rs, side);
    if (k && k.x === c.x && k.y === c.y) return 'K';
    if (structCell(rs, side, c)) return 'S';
    for (var i = 0; i < rs.units.length; i++) {
      var u = rs.units[i];
      if (u.side !== side || !onField(u) || (ignore && ignore.indexOf(u.id) >= 0)) continue;
      var uc = snapCell(side, u.x, u.y, rs);
      if (uc && uc.x === c.x && uc.y === c.y) return u;
    }
    return null;
  }
  function deployCells(rs, side) {
    var k = campCell(rs, side);
    return deployCellsRaw(side, rs).filter(function (c) { return !(k && c.x === k.x && c.y === k.y) && !structCell(rs, side, c); })
      .map(function (c) { return { x: c.x, y: c.y, free: !occupant(rs, side, c) }; });
  }
  function resolveId(side, key) { return typeof key !== 'string' ? null : key.indexOf(':') >= 0 ? key : side + ':' + key; }
  /** a unit of `side` the deployment may move (the General is not a unit: never placed) */
  function deployUnit(rs, side, key) {
    var u = unit(rs, resolveId(side, key));
    return u && u.side === side && !u.escort ? u : null;   // V92: the General's retinue is not deployed by hand
  }
  function setAt(rs, u, c, out) {
    u.placed = true; u.x = c.x; u.y = c.y; u.wing = laneOf(c.x);   // ADDENDUM 21: where it is placed decides its lane
    ev(rs, out, { t: 'place', side: u.side, id: u.id, x: c.x, y: c.y, lane: u.wing });
  }
  function toHand(rs, u, out) {
    if (u.placed === false) return;
    u.placed = false; u.x = null; u.y = null;
    ev(rs, out, { t: 'unplace', side: u.side, id: u.id });
  }
  /** the cell for cannon c's gunner g: behind, else the first free in-zone neighbour (see the contract above); null = none */
  function gunnerCell(rs, side, c, g) {
    var D = DP(rs), b = side === 'p1' ? -D.cell : D.cell, s = D.cell;   // b = one row toward the own edge
    var order = [[0, b], [-s, 0], [s, 0], [-s, b], [s, b], [0, -b], [-s, -b], [s, -b]];
    for (var i = 0; i < order.length; i++) {
      var x = c.x + order[i][0], y = c.y + order[i][1], cc = snapCell(side, x, y, rs);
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
    var c = snapCell(side, input.x, input.y, rs);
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
    // ADDENDUM 21: no deploy clock — the battle starts only once the player's whole starting army is on the field (force: the
    // sims / AI-only games, which auto-place what is left)
    if (input.kind === 'begin' && !input.force && handLeft(rs, 'p1') > 0) return 'hand';
    return null;
  }
  function doPlace(rs, input, out) {
    var u = deployUnit(rs, input.side, input.id), c = snapCell(input.side, input.x, input.y, rs);
    if (u.type === 'cannon') (u.gunners || []).forEach(function (gid) {
      // the cannon may take its own gunner's cell: lift the gunner first, it is re-placed behind / beside the gun below
      var g = gid ? unit(rs, gid) : null, gc = g && onField(g) ? snapCell(g.side, g.x, g.y, rs) : null;
      if (gc && gc.x === c.x && gc.y === c.y) toHand(rs, g, out);
    });
    setAt(rs, u, c, out);
    if (u.type === 'cannon') bringGunners(rs, u, out);
    return c;
  }
  function nearestFree(rs, side, want) {
    var best = null, bd = Infinity;
    deployCellsRaw(side, rs).forEach(function (c) {      // rows from the own edge, x ascending: ties keep the earlier cell
      if (occupant(rs, side, c)) return;
      var d = dist(c, want);
      if (d < bd - 1e-9) { bd = d; best = c; }
    });
    return best;
  }
  /** V90 COMMANDER IV (bal.deploy.form { type: row from the own edge }): the auto-placement draws a real battle order — every type
   *  on its own row, its figures spread evenly across the width (pikes in front, heavies and light riders behind, archers, riders
   *  on the back line, guns by the towers) instead of the base lineup slots (IV's extra figures all went for the Ставка cell) */
  function formWant(rs, side) {
    var B = rs.cfg && rs.cfg.bal && rs.cfg.bal.deploy, F = B && B.form;
    if (!F) return null;
    var D = DP(rs), W = K().FIELD.w, want = {}, by = {};
    rs.units.forEach(function (u) { if (u.side === side && u.placed === false && F[u.type] != null) (by[u.type] = by[u.type] || []).push(u); });
    Object.keys(by).forEach(function (t) {
      var us = by[t].sort(function (a, b) { return a.uid - b.uid; }), n = us.length, row = Math.min(D.rows - 1, F[t]);
      var span = W - 2 * D.cell, step = n > 1 ? Math.max(D.cell, Math.min(D.cell * 2, span / (n - 1))) : 0;
      if (t === 'cannon') step = Math.max(step, W - 4 * D.cell);   // the guns stand apart, by the towers
      us.forEach(function (u, i) { want[u.id] = snapCell(side, W / 2 + (i - (n - 1) / 2) * step, my(side, row * D.cell + D.cell / 2), rs); });
    });
    return want;
  }
  function doAutoDeploy(rs, side, out) {
    var rows = {}, fw = formWant(rs, side);
    BC.data.treasureLineup('p1').forEach(function (r) { rows[side + ':' + r.key] = r; });   // p1 frame rows (grenadiers included)
    var todo = rs.units.filter(function (u) { return u.side === side && u.placed === false; });
    if (fw) todo.sort(function (a, b) { return (a.type === 'gunner') - (b.type === 'gunner'); });   // the guns before their gunners
    todo.forEach(function (u) {
      if (u.placed !== false) return;
      if (fw && fw[u.id]) { var cf = occupant(rs, side, fw[u.id]) ? nearestFree(rs, side, fw[u.id]) : fw[u.id]; if (cf) { setAt(rs, u, cf, out); return; } }
      var want = null;
      if (u.type === 'gunner') { var c = unit(rs, u.cannon); if (c && onField(c)) want = gunnerCell(rs, side, c, u); }
      if (!want) { var r = rows[u.id]; want = r ? snapCell(side, r.x, my(side, r.y), rs) : null; }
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
    if (rs.flank) rs.flank = blankFlank();           // design21 §2.2: every flank starts on the default command
    if (rs.cfg.rt !== false) { rs.rt = true; rs.t = 0; rs.acc = 0; rs.stepN = 0; pauseGold(rs); }   // ADDENDUM 22: the battle runs in real time
    // V92 owner «пушки стреляют не сразу»: bal.gunWarm — every gun and tower starts unloaded (its first shot after a full reload)
    // V92 owner «пушкари должны стоять ближе к пушкам»: bal.gunner — at the battle start every crewman steps to his gun
    if (rs.cfg.bal && rs.cfg.bal.gunner) rs.units.forEach(function (g) {
      if (g.type !== 'gunner' || !onField(g)) return;
      var c = unit(rs, g.cannon); if (!c || !onField(c)) return;
      var sp = gunnerSpot(c, Math.max(0, (c.gunners || []).indexOf(g.id)), rs); g.x = sp.x; g.y = sp.y;
    });
    if (rs.rt && rs.cfg.bal && rs.cfg.bal.gunWarm) {
      rs.units.forEach(function (u) { if (u.type === 'cannon' || u.type === 'mortar') u.firedT = rs.t; });
      if (rs.structs) SIDES.forEach(function (sd) { structList(rs, sd).forEach(function (S) { S.firedT = rs.t; }); });
    }
    ev(rs, out, { t: 'deployed', units: units, rt: !!rs.rt });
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
  function beginBattle(rs, force) { return apply(rs, force ? { kind: 'begin', side: 'p1', force: true } : { kind: 'begin', side: 'p1' }).events; }
  function handLeft(rs, side) { var n = 0; rs.units.forEach(function (u) { if (u.side === side && u.placed === false) n++; }); return n; }
  function hand(rs, side) {
    var h = { horse: 0, archer: 0, foot: 0, grenadier: 0, cannon: 0, shield: 0 };   // owner V10 set6: + shield (the warrior monk) so the monk is a deployable hand unit
    if (rs.cfg.bal && rs.cfg.bal.rows) rs.cfg.bal.rows.forEach(function (r) { if (h[r.type] == null) h[r.type] = 0; });   // COMMANDER IV: the light riders are hand units too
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
  function canBuy(rs, side, type, pay) { if (rs.over) return 'over'; if (rs.phase === 'deploy') return 'phase'; if (side !== rs.side && !rs.rt) return 'turn';   // real time: both sides buy at any moment
    if (v9on(rs)) return 'auto';                     // V9: reinforcements deploy themselves
    return buyWhy(rs, side, type, payOf(rs, pay)); }
  /** shop rows: { unit, price (gold), priceElixir, why (gold buy), whyElixir } — why null = buyable now */
  function shop(rs, side) {
    return TYPES.filter(function (t) { return rs.rt || classicType(t); }).map(function (t) {   // ADDENDUM 30: new troops only in a real-time shop
      return { unit: t, price: K().PRICE[t], priceElixir: K().PRICE_ELIXIR[t], why: canBuy(rs, side, t, 'gold'), whyElixir: canBuy(rs, side, t, 'elixir'),
        n: squadN(rs, t) };    // design21 V2: figures per buy (the «Пехота ×2» squad card)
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
      var p = targetPoint(rs, side, T), w = simWalk(rs, u, p, rs.rt ? { tp: p, targetId: t, budget: previewBudget(rs, u) } : { tp: p, targetId: t });
      var L2 = pathLen(pathFrom(rs, u, p)) - K().CONTACT;
      out.push({ target: t, x: p.x, y: p.y, kind: T.kind, reachable: w.stop === 'arrive', turns: turnsFor(u, L2), secs: secsFor(u, L2) });
    }
    rs.units.forEach(function (e) { if (e.side !== side && onField(e)) add(e.id); });
    rs.islands.forEach(function (isl) { add('gate:' + isl.id); });
    if (structOn(rs)) structList(rs, other(side)).forEach(function (S) { add(S.id); });
    else add('camp:' + other(side));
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
        u.gunners ? u.gunners.join('|') : '', u.cannon || '', u.art || '', u.group || '', u.wave || '', u.ordered ? 1 : 0, u.clearT == null ? '' : u.clearT].join(',');
    });
    var str = JSON.stringify([rs.round, rs.side, rs.k, rs.rt ? rs.t : 0, rs.purse, rs.banked, rs.elixir, [rs.camps.p1.hp, rs.camps.p2.hp],
      rs.islands.map(function (i) { return [i.id, i.gold, i.owner, i.guards.p1, i.guards.p2, i.hp, i.rubble ? 1 : 0, i.capture ? i.capture.side + i.capture.since : '', i.wear || 0]; }), rs.sacks, units, rs.over ? [rs.over.winner, rs.over.reason] : null,
      rs.flank || null, [rs.camps.p1.rallied ? 1 : 0, rs.camps.p2.rallied ? 1 : 0],
      rs.structs ? SIDES.map(function (sd) { return structList(rs, sd, true).map(function (S) { return S.hp + (S.down ? 'x' : '') + (S.firedT == null ? '' : '@' + S.firedT); }).join(','); }) : null,
      rs.ot ? [rs.ot.n, rs.ot.endT] : null,
      rs.v9 ? [rs.res, rs.spawnAuto, rs.spawn, rs.groups, rs.autoLast, (rs.areas || []).map(function (a) { return [a.id, a.owner, a.capture ? a.capture.side + a.capture.since : '']; }),
        rs.units.filter(function (u) { return u.star; }).map(function (u) { return u.id; })] : null]);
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
    score: score, timeUp: timeUp, passTurn: passTurn, onField: onField, broken: broken, snapCell: snapCell, nearestDrop: nearestDrop, deployDims: DP,
    // ADDENDUM 20: HP model, accuracy, forts
    hpMax: hpMax, dmgPts: dmgPts, hitsToKill: hitsToKill, accuracy: accuracy, curveAt: curveAt, blocker: blocker,
    // ADDENDUM 21: lanes, auto-march, persistent orders, groups
    step: stepApi, secsFor: secsFor, TIME: TM,
    laneOf: laneOf, reach: reach, holdLeft: holdLeft, holdFire: holdFire, heldFire: heldFire, autoPlan: autoPlan, autoShot: function (rs, id) { return autoShot(rs, typeof id === 'string' ? unit(rs, id) : id); },
    marchTarget: function (rs, id) { var u = typeof id === 'string' ? unit(rs, id) : id; return u ? marchTarget(rs, u) : null; },
    paceOf: function (rs, id) { var u = typeof id === 'string' ? unit(rs, id) : id; return u ? paceOf(rs, u) : 0; },
    holding: function (u) { return holding(u); }, LANE_FORT: LANE_FORT,
    // design21 §2.2 flank layer + §3 shared code
    squadN: squadN, waveN: waveN, waveCost: waveCost, FLANK_CMDS: FLANK_CMDS, helpLane: helpLane, flankOf: flankOf, flankUnits: flankUnits, flankPower: flankPower, captureOf: captureOf, flankOn: flankOn,
    flankAction: function (rs, id) { var u = typeof id === 'string' ? unit(rs, id) : id; return u && rs.flank ? flankAction(rs, u) : null; },
    moraleOn: moraleOn,
    // ADDENDUM 27 STAGE B: the Ставка, the towers, overtime
    structOn: structOn, structOf: function (rs, id) { return structOf(rs, id); }, structList: structList, laneStruct: laneStruct, laneHome: laneHome, hqShielded: hqShielded, threatOf: threatOf, structFace: structFace,
    structDmg: structDmg, towersFelled: towersFelled, STRUCT_IDS: function (side) { return ['hq:' + side, 'tower:' + side + ':L', 'tower:' + side + ':R']; },
    shotBlocker: function (rs, cid, target) { var c = unit(rs, cid), T = typeof target === 'string' ? parseTarget(rs, target) : target; return c && T ? shotBlocker(rs, c, T, targetPoint(rs, c.side, T)) : null; },
    _: { chargeOk: chargeOk, stallStep: stallStep, resOf: resOf, loserHits: loserHits, simWalk: simWalk, settle: settle, participants: participants, forces: forces, parseTarget: parseTarget,
      holders: holders, musterPoints: musterPoints, leadOf: leadOf, pushOut: pushOut, homeOrder: homeOrder, greedyMarks: greedyMarks,
      orderUnits: orderUnits, wreck: wreck, wreckCannon: wreckCannon, kin: kin, generalFall: generalFall, wipeCheck: wipeCheck,
      decidePoints: decidePoints, moraleFight: moraleFight, moraleShot: moraleShot, occupant: occupant, gunnerCell: gunnerCell,
      autoAction: autoAction, orderTargetOk: orderTargetOk, normTarget: normTarget, nearestFoe: nearestFoe, canShootNow: canShootNow,
      flankPost: flankPost, bombardTarget: bombardTarget, setFlank: setFlank, updateCaptures: updateCaptures, laneFort: laneFort, riderEdge: riderEdge, shotDmg: shotDmg, splash: splash,
      structHit: structHit, structFire: structFire, generalStrike: generalStrike, defendFoe: defendFoe, flankCentre: flankCentre, decideTime: decideTime, capWhy: capWhy, laneFront: laneFront, hpMaxU: hpMaxU, clockEnd: clockEnd, lateMs: lateMs, startOvertime: startOvertime, overtimeStep: overtimeStep, stormStruct: stormStruct,
      resolveFight: resolveFight, fightWear: fightWear, wearFort: wearFort, raze: raze, pushTarget: pushTarget, flankAction: flankAction, takeFort: takeFort,
      v9Step: v9Step, autoSpawns: autoSpawns, spawnUnit: spawnUnit, groupMove: groupMove, groupSlots: groupSlots, electLeader: electLeader, updateAreas: updateAreas,
      incomeParts: incomeParts, queueOf: queueOf, killUnit: killUnit, capture: capture, bounty: bounty },
    // ADDENDUM 29 V9 «Экономика и командование»
    v9on: v9on, visible: function (rs, viewer, u) { return visible(rs, viewer, u); }, forestOf: forestOf, area: areaOf, areaAt: areaAt,
    income: incomeRate, nextSpawn: nextSpawn, costOf: costOf, RES: RES, bal: bal, goldPay: goldPay, groupInfo: groupInfo, forestCount: forestCount, spawnPoint: spawnBase
  };
  return { treasure: API };
});
