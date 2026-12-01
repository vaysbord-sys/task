/* TIMURAJI · Battle Chess — campaign rules (BUILD_SPEC §4, §5.6–5.10; GDD §4).
 * Pure: no DOM, no Date, no Math.random. All dice through BC.rng: d20(seed, tick, k) and 1 + hash32(...) % n.
 * Public mutators take a CampaignState and return { state, events } on a deep copy; BC.campaign.mut holds the
 * same functions working in place (used by tools/econ.js, which runs tens of thousands of campaigns).
 *
 * PUBLIC API (BC.campaign)
 *   newCampaign(heroId, seed, { progressMatches?, noIntro? }) → state   (O-Tsuru's M1 card is open on the first screen)
 *   reads:  sheet(s) → the open card (encounter) or the location/tile sheet, with options(s) views:
 *             { key, verb, label, kind:'roll'|'sure'|'fight'|'leave'|'bet'|'contest'|'opposed'|'open'|'special', text ("Talk · DC 12 ·
 *               TONGUE +3 · need 9+ · 60%"), need, p, dc, bonuses:[{label,v}], price, cost, disabled, reason, insp (✦), half,
 *               free (no action used), sakeAvailable, skillAdvantage (Okuni), lineup (fight) }
 *           reachable(s) → { tile:{cost, path} } · planPath(s, tile) → { legs, turns, path } · patrolPositions(s) · hunterPlans(s)
 *           (red arrows) · npcsAt(s, tile) (portraits + voice lines; HQ closed = []) · ownerOf · hqClosed · decisions(s) (choices
 *           the UI must ask for: releaseCrew / dropItem / discardStrat / stat / xp) · inventoryOptions(s) · tentTerms(s, side, verb)
 *           · levelUpBlocked(s, uid) · lineupPieces / skirmishUnits / buildSkirmish / skirmishResult
 *   turn:   move(s, tile) · stay(s) · act(s, key, { face?, face2?, stake?, sake?, skill?, autoAccept? }) · resolvePending(s,
 *           'accept'|'reroll'|'skill', { face? }) (a failed roll waits here while Inspiration or Musashi's skill can change it)
 *           · endTurn(s) (WORLD → maybe NIGHT / MARCH / TENT) · travel(s, tile) + travelStep(s) (auto-travel, one turn per call)
 *   crew:   levelUp(s, uid) · assignXp(s, uid) · releaseCrew(s, uid) · spendStat(s, stat) · useItem(s, 'moxa'|'hat') · dropItem
 *           · discardStratagem · inventoryAct(s, key) (M2 "read the letter") · leaveBoard(s, exitTile)
 *   fights: a fight option sets phase 'skirmish' and s.skirmish = { lineup, initiator, match (BC.engine MatchState), violet, … };
 *           deploy(s, crewUids, layout?) rebuilds the match from the deploy tray; play it with BC.engine.apply; then
 *           finishSkirmish(s, { kills? }) (or applySkirmishResult(s, { won, capturedCrewUids, xpGains, retreat })).
 *   finale: phase 'tent' with s.tent.mode 'check' → tentCheck(s, 'east'|'west', 'talk'|'intimidate'); win → s.ending, phase 'ended'.
 *   events: every mutator returns UI events: move, stay, encounter, close, roll, result, pending, effect, log, event, skirmish,
 *           skirmishEnd, hunterMove, turn, night (ledger), fallen, ending, refused. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js','./rng.js','./data.js','./data-campaign.js','./engine.js','./cards.js','./ai.js']
      .forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* later files */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  const D = BC.region1;
  const MAP = D.REGION1;
  const COLS = 'ABCDEFGH';
  const ARMIES = ['east', 'west', 'matsuo'];
  const STATS = ['steel', 'shadow', 'tongue', 'eye'];
  const STAT_LABEL = { steel:'STEEL', shadow:'SHADOW', tongue:'TONGUE', eye:'EYE' };
  const VERB_LABEL = { talk:'Talk', intimidate:'Intimidate', bribe:'Bribe', buy:'Buy', recruit:'Recruit', steal:'Steal', sneak:'Sneak',
    investigate:'Investigate', flee:'Flee', check:'Check', contest:'Contest', opposed:'Opposed', roll:'Roll', bet:'Bet', use:'Use',
    show:'Show', rest:'Rest', fight:'Fight', leave:'Leave', auto:'—' };
  const FREE_VERBS = { buy:1, recruit:1, use:1, flee:1, show:1, leave:1 };
  const SURE_VERBS = { buy:1, recruit:1, use:1, show:1, auto:1, leave:1 };
  const CLOSING = { pass:1, stepAway:1, endTurn:1, fightNow:1, endMarch:1, enterB8:1, hunterLeaves:1 };
  const JOB_ORDER = ['J1', 'J2', 'J3', 'J4', 'J7', 'J11'];
  const SKIN = { P:'units/jp-ashigaru.webp', N:'units/jp-cavalry-shingen.webp', B:'units/jp-archer.webp', R:'units/jp-fortress-general.webp' };
  const HUNTER_SLOTS = { h1:{ spawnHeat:3, mounted:false }, h2:{ spawnHeat:4, mounted:true } };

  // ------------------------------------------------------------------ geometry
  const TERR = MAP.terrain.map(function (row) { return row.split(' '); });
  function tc(t) { return { c: t.charCodeAt(0) - 65, r: parseInt(t.slice(1), 10) - 1 }; }
  function tn(c, r) { return COLS[c] + (r + 1); }
  function isTile(t) { return typeof t === 'string' && /^[A-H]([1-9]|10)$/.test(t); }
  function terrainAt(t) { const p = tc(t); return TERR[p.r][p.c]; }
  function cheb(a, b) { const p = tc(a), q = tc(b); return Math.max(Math.abs(p.c - q.c), Math.abs(p.r - q.r)); }
  const TILES = [];
  for (let r = 0; r < MAP.rows; r++) for (let c = 0; c < MAP.cols; c++) TILES.push(tn(c, r));
  const NB = {};
  TILES.forEach(function (t) {
    const p = tc(t), out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const c = p.c + dc, r = p.r + dr;
      if (c >= 0 && c < MAP.cols && r >= 0 && r < MAP.rows) out.push(tn(c, r));
    }
    NB[t] = out;
  });
  function passable(t) { return MAP.stepCost[terrainAt(t)] !== Infinity; }
  function roadLike(t) { return MAP.roadLike.indexOf(terrainAt(t)) >= 0; }
  function rough(t) { const k = terrainAt(t); return k === 'F' || k === 'M'; }
  function stepCost(t, guide) { const k = terrainAt(t); if (guide && (k === 'F' || k === 'M')) return 1; return MAP.stepCost[k]; }
  function neighbours(t) { return NB[t].slice(); }
  function isSanctuary(t) { return MAP.sanctuaries.indexOf(t) >= 0; }
  function isHideout(t) { return MAP.hideouts.indexOf(t) >= 0; }
  function tileName(t) { return D.LOCATIONS[t] ? D.LOCATIONS[t].name : t; }

  // ------------------------------------------------------------------ small helpers
  function clone(o) { return typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function rng() { if (!BC.rng || !BC.rng.hash32) throw new Error('campaign: BC.rng is not loaded'); return BC.rng; }
  function roll(s, n) { return 1 + (rng().hash32(s.seed, s.tick, s.dieK++) % n); }
  function d20(s) { return roll(s, 20); }
  function log(s, ev, text, extra) { s.log.push(text); if (s.log.length > 300) s.log.shift(); ev.push(Object.assign({ t:'log', text:text }, extra || {})); }
  function hasItem(s, id) { return s.hero.items.indexOf(id) >= 0; }
  function itemCount(s, id) { let n = 0; s.hero.items.forEach(function (i) { if (i === id) n++; }); return n; }
  function hasIntel(s, id) { return s.intel.indexOf(id) >= 0; }
  function owned(s, t) { return s.districts[t] === 'player'; }
  function crewCount(s) { return s.crew.length; }
  function inSkirmishPhase(s) { return s.phase === 'skirmish'; }

  function ownerOf(s, t) {
    if (s.districts[t] === 'player') return 'player';
    if (s.districts[t] === 'bandit') return 'bandit';
    if (s.owners[t]) return s.owners[t];
    const L = D.LOCATIONS[t];
    if (!L) return null;
    if (L.ownerFromDay5 && s.day >= 5) return L.ownerFromDay5;
    if (L.ownerFromDay3 && s.day >= 3) return L.ownerFromDay3;
    return L.owner;
  }
  function hqTile(s, f) {
    if (f === 'east') return MAP.hq.east;
    if (f === 'west') return MAP.hq.west[Math.min(5, s.day)];
    if (f === 'matsuo') return MAP.hq.matsuo;
    if (f === 'bandit') return MAP.hq.bandit;
    return null;
  }
  function hqClosed(s, t) {
    for (let i = 0; i < ARMIES.length; i++) { const f = ARMIES[i]; if (hqTile(s, f) === t && s.standing[f] <= -2) return f; }
    return null;
  }
  function lowerArmy(s) { return s.standing.east < s.standing.west ? 'east' : 'west'; }
  function otherArmy(f) { return f === 'east' ? 'west' : 'east'; }
  function fogNow(s) { const w = MAP.weather[5]; return s.day === 5 && s.phase === 'day' && w.fogHours.indexOf(s.hour) >= 0; }
  function rainNow(s) { return s.day === 4 && (s.phase === 'day' || s.phase === 'march'); }

  // ------------------------------------------------------------------ DSL: conditions
  const condCache = {};
  function cmp(a, op, b) { return op === '>=' ? a >= b : op === '<=' ? a <= b : op === '<' ? a < b : op === '>' ? a > b : a === b; }
  function needItem(id) { if (!D.ITEMS[id]) throw new Error('DSL: unknown item "' + id + '"'); }
  function needIntel(id) { if (!D.INTEL[id]) throw new Error('DSL: unknown intel "' + id + '"'); }
  function needTile(t) { if (!isTile(t)) throw new Error('DSL: bad tile "' + t + '"'); }
  function parseCond(str) {
    if (condCache[str]) return condCache[str];
    let m, f;
    if ((m = /^day(>=|<=|=)(\d+)$/.exec(str))) { const op = m[1], n = +m[2]; f = function (s) { return cmp(s.day, op, n); }; }
    else if ((m = /^hour(<|>=|<=|>|=)(\d+)$/.exec(str))) { const op = m[1], n = +m[2]; f = function (s) { return cmp(s.hour, op, n); }; }
    else if ((m = /^phase=(day|night|march|tent|skirmish|ended)$/.exec(str))) { const p = m[1]; f = function (s) { return (s.phase === 'skirmish' ? s.skirmish && s.skirmish.phaseBefore : s.phase) === p; }; }
    else if ((m = /^(!?)flag:(\w+)$/.exec(str))) { const neg = !!m[1], k = m[2]; f = function (s) { return !!s.flags[k] !== neg; }; }
    else if ((m = /^(east|west|matsuo)(>=|<=)(-?\d+)$/.exec(str))) { const a = m[1], op = m[2], n = +m[3]; f = function (s) { return cmp(s.standing[a], op, n); }; }
    else if ((m = /^heat(>=|<=)(\d+)$/.exec(str))) { const op = m[1], n = +m[2]; f = function (s) { return cmp(s.heat, op, n); }; }
    else if ((m = /^(!?)has:(\w+)$/.exec(str))) { const neg = !!m[1], id = m[2]; needItem(id); f = function (s) { return hasItem(s, id) !== neg; }; }
    else if ((m = /^itemCount:(\w+)>=(\d+)$/.exec(str))) { const id = m[1], n = +m[2]; needItem(id); f = function (s) { return itemCount(s, id) >= n; }; }
    else if ((m = /^(!?)intel:(\w+)$/.exec(str))) { const neg = !!m[1], id = m[2]; needIntel(id); f = function (s) { return hasIntel(s, id) !== neg; }; }
    else if ((m = /^hero:(musashi|okuni)$/.exec(str))) { const h = m[1]; f = function (s) { return s.hero.id === h; }; }
    else if ((m = /^silver>=(\d+)$/.exec(str))) { const n = +m[1]; f = function (s) { return s.silver >= n; }; }
    else if ((m = /^(!?)owned:([A-H]\d+)$/.exec(str))) { const neg = !!m[1], t = m[2]; needTile(t); f = function (s) { return owned(s, t) !== neg; }; }
    else if ((m = /^mission:(M[1-6])=(none|active|done|failed)$/.exec(str))) { const id = m[1], st = m[2]; f = function (s) { return s.missions[id] === st; }; }
    else if ((m = /^job:(J\d+)=(none|active|done|failed)$/.exec(str))) { const id = m[1], st = m[2]; if (!D.JOBS[id]) throw new Error('DSL: unknown job ' + id); f = function (s) { return s.jobs[id] === st; }; }
    else if ((m = /^crewCount<(\d+)$/.exec(str))) { const n = +m[1]; f = function (s) { return crewCount(s) < n; }; }
    else if (str === 'fog') { f = function (s) { return fogNow(s); }; }
    else if ((m = /^beforeDayHour:(\d+),(\d+)$/.exec(str))) { const dd = +m[1], hh = +m[2]; f = function (s) { return s.day < dd || (s.day === dd && s.hour < hh && s.phase !== 'march'); }; }
    else if ((m = /^any:(.+)$/.exec(str))) { const parts = m[1].split('|').map(parseCond); f = function (s, x) { return parts.some(function (p) { return p(s, x); }); }; }
    else if (str === '!movedThisTurn') { f = function (s) { return !s.turn.moved; }; }
    else throw new Error('DSL: unknown condition "' + str + '"');
    condCache[str] = f;
    return f;
  }
  function holds(s, list, x) { if (!list) return true; for (let i = 0; i < list.length; i++) if (!parseCond(list[i])(s, x)) return false; return true; }

  // ------------------------------------------------------------------ DSL: effects (parsed to records, applied by applyEffect)
  const effCache = {};
  function parseEffect(str) {
    if (effCache[str]) return effCache[str];
    let m, e;
    if ((m = /^silver([+-])(\d+)$/.exec(str))) e = { op:'silver', v: (m[1] === '-' ? -1 : 1) * +m[2] };
    else if ((m = /^heat([+-=])(\d+)$/.exec(str))) e = { op:'heat', mode:m[1], v:+m[2] };
    else if ((m = /^(east|west|matsuo)([+-])(\d+)$/.exec(str))) e = { op:'standing', f:m[1], v:(m[2] === '-' ? -1 : 1) * +m[3] };
    else if ((m = /^scale([+-])(\d+)$/.exec(str))) e = { op:'scale', v:(m[1] === '-' ? -1 : 1) * +m[2] };
    else if ((m = /^insp([+-])(\d+)$/.exec(str))) e = { op:'insp', v:(m[1] === '-' ? -1 : 1) * +m[2] };
    else if ((m = /^wound([+-])(\d+)$/.exec(str))) e = { op:'wound', v:(m[1] === '-' ? -1 : 1) * +m[2] };
    else if (str === 'wound=max') e = { op:'woundMax' };
    else if ((m = /^item(-?):(\w+)$/.exec(str))) { needItem(m[2]); e = { op: m[1] ? 'itemDel' : 'item', id:m[2] }; }
    else if ((m = /^intel(-?):(\w+)$/.exec(str))) { needIntel(m[2]); e = { op: m[1] ? 'intelDel' : 'intel', id:m[2] }; }
    else if ((m = /^crew:(\w+)@([1-5])$/.exec(str))) { if (!D.CREW[m[1]]) throw new Error('DSL: unknown crew ' + m[1]); e = { op:'crew', id:m[1], lvl:+m[2] }; }
    else if ((m = /^strat:(\w+)$/.exec(str))) { if (!D.STRATAGEMS[m[1]]) throw new Error('DSL: unknown stratagem ' + m[1]); e = { op:'strat', id:m[1] }; }
    else if ((m = /^(un)?flag:(\w+)$/.exec(str))) e = { op: m[1] ? 'unflag' : 'flag', k:m[2] };
    else if ((m = /^district:([A-H]\d+)$/.exec(str))) { if (!D.DISTRICTS.some(function (d) { return d.tile === m[1]; })) throw new Error('DSL: not a district ' + m[1]); e = { op:'district', t:m[1] }; }
    else if ((m = /^owner:([A-H]\d+)=(east|west|matsuo|bandit|neutral)$/.exec(str))) e = { op:'owner', t:m[1], f:m[2] };
    else if ((m = /^mission:(M[1-6])=(none|active|done|failed)$/.exec(str))) e = { op:'mission', id:m[1], st:m[2] };
    else if ((m = /^job:(J\d+)=(none|active|done|failed)$/.exec(str))) { if (!D.JOBS[m[1]]) throw new Error('DSL: unknown job ' + m[1]); e = { op:'job', id:m[1], st:m[2] }; }
    else if (str === 'stat+1') e = { op:'stat' };
    else if ((m = /^move:([A-H]\d+)$/.exec(str))) { needTile(m[1]); e = { op:'move', t:m[1] }; }
    else if ((m = /^hunterEncounter:(east|west)$/.exec(str))) e = { op:'hunterEncounter', f:m[1] };
    else if ((m = /^roadblock(-?):([A-H]\d+)$/.exec(str))) e = { op: m[1] ? 'roadblockDel' : 'roadblock', t:m[2] };
    else if ((m = /^@(\w+)$/.exec(str))) e = { op:'macro', name:m[1] };
    else if (str === 'xp+2') e = { op:'xp', v:2 };
    else if (['enterB8','chest','chestOn6','itemRollBandit','itemRollChest','stratRoll','relic','relicOrChest','rumour','rumoursUnlocked',
      'secondLetter','pass','stepAway','fightNow','hunterLeaves','hunterRemoved','nextMove1','fogbank','guide','betWin','betLose',
      'endTurn','endMarch'].indexOf(str) >= 0) e = { op:str };
    else throw new Error('DSL: unknown effect "' + str + '"');
    e.src = str;
    effCache[str] = e;
    return e;
  }

  // ------------------------------------------------------------------ state
  function newCampaign(heroId, seed, opts) {
    const H = D.HEROES[heroId];
    if (!H) throw new Error('campaign: unknown hero ' + heroId);
    opts = opts || {};
    const st = { east:0, west:0, matsuo:0 }, seen = { east:false, west:false, matsuo:false };
    Object.keys(H.standing).forEach(function (f) { st[f] = H.standing[f]; seen[f] = true; });
    const s = {
      v:1, kind:'campaign', region:MAP.id, seed:(seed >>> 0), tick:0, dieK:0,
      day:MAP.start.day, hour:MAP.start.hour, phase:'day', marchLeft:0,
      hero:{ id:heroId, pos:MAP.start.pos, stats:Object.assign({}, H.stats), wounds:H.wounds, maxWounds:H.wounds, insp:H.insp,
             items:[], shots:0, skillUsedToday:false, statPoints:0, nextMove1:0, fogbank:0, guide:0 },
      silver:H.silver, heat:0, heat5Streak:0, standing:st, standingSeen:seen, scale:0,
      crew:[], crewSeq:0, stratagems:[], intel:[], districts:{}, takenToday:[], owners:{},
      patrols:{}, patrolsBeaten:{}, hunters:[], hunterSlots:{ h1:{ beaten:false, left:false }, h2:{ beaten:false, left:false } },
      markers:MAP.markersDay1.slice(), revealed:{}, investigatedToday:{}, usedToday:{}, usedRegion:{},
      missions:{ M1:'none', M2:'none', M3:'none', M4:'none', M5:'none', M6:'none' }, jobs:{}, knownJobs:{}, flags:{}, rumoursToday:0,
      encounter:null, queue:[], pending:null, pendingXp:0, skirmish:null, travel:null, tent:null, log:[], ending:null,
      turn:{ moved:false, acted:false, from:MAP.start.pos, path:[], closed:{} },
      roadblocks:[], offBoard:false,
      ledger:{ earned:H.silver, spent:0, deserted:0, nights:[], fallen:0, skirmishes:0, won:0 }
    };
    Object.keys(D.JOBS).forEach(function (j) { s.jobs[j] = 'none'; });
    Object.keys(MAP.patrols).forEach(function (p) { s.patrols[p] = 0; });
    MAP.revealedAtStart.forEach(function (t) { s.revealed[t] = true; });
    if (opts.progressMatches != null) s.progressMatches = opts.progressMatches;
    const ev = [];
    log(s, ev, D.LINES[heroId + '.hero'], { speaker:heroId });
    if (!opts.noIntro) { s.queue = arrivalQueue(s, s.hero.pos, {}); openNext(s, ev); }   // O-Tsuru's M1 card opens on the first screen
    return s;
  }

  // ------------------------------------------------------------------ movement
  function moveFlags(s, later) {
    const h = s.hero;
    return {
      horse: hasItem(s, 'horse'), ford: owned(s, 'G8'),
      guide: !later && h.guide === 1, fog: !later && h.fogbank === 1, cap1: !later && h.nextMove1 === 1,
      b8open: hasIntel(s, 'audience'), passed: s.usedToday
    };
  }
  function terminal(s, t, flags) {   // a tile the hero may end on but never walk through
    if (t === 'B8' && !flags.b8open) return true;
    if (MAP.checkpoints.indexOf(t) >= 0 && !flags.passed['passed:' + t]) return true;
    return false;
  }
  function budgetFor(flags, roadOnly, viaG8) {
    if (flags.cap1) return 1;
    const ford = viaG8 && flags.ford;
    const b = (roadOnly ? MAP.heroSteps + MAP.roadBonus : MAP.heroSteps) + (flags.horse ? MAP.horseBonus : 0) + (flags.fog ? 1 : 0) + (ford ? 1 : 0);
    return Math.min(b, ford ? MAP.maxStepsFord : MAP.maxSteps);
  }
  const reachCache = new Map();
  function reachableFrom(s, from, flags) {
    const key = from + '|' + (flags.horse ? 1 : 0) + (flags.ford ? 1 : 0) + (flags.guide ? 1 : 0) + (flags.fog ? 1 : 0) + (flags.cap1 ? 1 : 0) +
      (flags.b8open ? 1 : 0) + (flags.passed['passed:B5'] ? 1 : 0) + (flags.passed['passed:D1'] ? 1 : 0);
    const hit = reachCache.get(key);
    if (hit) return hit;
    // Dijkstra over (tile, every-step-on-road, path-touched-G8)
    const best = {}, out = {};
    const startK = from + '|1|0';
    best[startK] = { t:from, cost:0, road:true, g8:false, prev:null };
    const open = [best[startK]];
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i].cost < open[bi].cost) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur.t !== from && terminal(s, cur.t, flags)) continue;
      const nbs = NB[cur.t];
      for (let i = 0; i < nbs.length; i++) {
        const n = nbs[i];
        if (!passable(n)) continue;
        const road = cur.road && roadLike(n), g8 = cur.g8 || n === 'G8';
        const cost = cur.cost + stepCost(n, flags.guide);
        if (cost > budgetFor(flags, road, g8)) continue;
        const k = n + '|' + (road ? 1 : 0) + '|' + (g8 ? 1 : 0);
        if (best[k] && best[k].cost <= cost) continue;
        best[k] = { t:n, cost:cost, road:road, g8:g8, prev:cur };
        open.push(best[k]);
      }
    }
    Object.keys(best).forEach(function (k) {
      const node = best[k];
      if (node.t === from) return;
      const o = out[node.t];
      if (!o || node.cost < o.cost) {
        const path = [];
        for (let p = node; p; p = p.prev) path.unshift(p.t);
        out[node.t] = { cost:node.cost, path:path, road:node.road };
      }
    });
    Object.defineProperty(out, '_sorted', { value:Object.keys(out).sort(), enumerable:false });
    reachCache.set(key, out);
    return out;
  }
  function reachable(s) {
    if (s.phase !== 'day' && s.phase !== 'march') return {};
    if (s.turn.moved || s.encounter || s.pending) return {};
    return reachableFrom(s, s.hero.pos, moveFlags(s, false));
  }
  // Turn-level BFS: fewest turns to stand on target; legs[i] = the tiles walked on turn i+1.
  function planPath(s, target) {
    if (!isTile(target) || !passable(target)) return null;
    const from = s.hero.pos;
    if (from === target) return { legs:[], turns:0, path:[from] };
    const first = moveFlags(s, false), later = moveFlags(s, true);
    const prev = {}; prev[from] = null;
    let frontier = [from], turn = 0;
    while (frontier.length && turn < 40) {
      const next = [];
      for (let i = 0; i < frontier.length; i++) {
        const t = frontier[i];
        if (t !== from && t !== target && terminal(s, t, later)) continue;
        const R = reachableFrom(s, t, turn === 0 ? first : later);
        const keys = R._sorted;
        for (let j = 0; j < keys.length; j++) {
          const n = keys[j];
          if (n in prev) continue;
          prev[n] = { from:t, leg:R[n].path.slice(1) };
          if (n === target) {
            const legs = [];
            for (let p = n; prev[p]; p = prev[p].from) legs.unshift(prev[p].leg);
            const path = [from];
            legs.forEach(function (l) { path.push.apply(path, l); });
            return { legs:legs, turns:legs.length, path:path };
          }
          next.push(n);
        }
      }
      frontier = next; turn++;
    }
    return null;
  }

  // ------------------------------------------------------------------ patrols and hunters
  function patrolActive(s, id) { return s.day >= MAP.patrols[id].fromDay && !(s.patrolsBeaten && s.patrolsBeaten[id]); }
  function patrolTile(s, id) { const P = MAP.patrols[id]; return P.loop[s.patrols[id] % P.loop.length]; }
  function patrolPositions(s) {
    return Object.keys(MAP.patrols).filter(function (id) { return patrolActive(s, id); }).map(function (id) {
      const P = MAP.patrols[id];
      return { id:id, faction:P.faction, tile:patrolTile(s, id), next:P.loop[(s.patrols[id] + 1) % P.loop.length] };
    });
  }
  function heroVisible(s) { return !(s.hero.fogbank > 0) && !s.offBoard; }
  function hunterStepPlan(s, h) {   // the tiles the hunter will walk this WORLD phase (deterministic)
    const target = s.hero.pos, tcol = tc(target).c;
    let pos = h.pos, spent = 0, allRoad = true;
    const base = MAP.heroSteps + (h.mounted ? 1 : 0), path = [], seen = {}; seen[pos] = true;
    for (let guard = 0; guard < 6; guard++) {
      if (pos === target) break;
      const d0 = cheb(pos, target);
      const cands = NB[pos].filter(function (n) {
        if (!passable(n) || isSanctuary(n)) return false;
        const eff = base + ((allRoad && roadLike(n)) ? MAP.roadBonus : 0);
        return spent + stepCost(n, false) <= eff;
      });
      let pool = cands.filter(function (n) { return cheb(n, target) < d0; });
      if (!pool.length) pool = cands.filter(function (n) { return cheb(n, target) === d0 && !seen[n]; });
      if (!pool.length) break;
      pool.sort(function (a, b) {
        return (cheb(a, target) - cheb(b, target)) || ((roadLike(a) ? 0 : 1) - (roadLike(b) ? 0 : 1)) ||
          (((tc(a).c === tcol) ? 0 : 1) - ((tc(b).c === tcol) ? 0 : 1)) || (tc(a).r - tc(b).r) || (tc(a).c - tc(b).c);
      });
      const n = pool[0];
      spent += stepCost(n, false); allRoad = allRoad && roadLike(n); pos = n; seen[n] = true; path.push(n);
    }
    return path;
  }
  function hunterPlans(s) { return s.hunters.map(function (h) { return { id:h.id, faction:h.faction, pos:h.pos, mounted:h.mounted, path: heroVisible(s) ? hunterStepPlan(s, h) : [] }; }); }
  function hunterSees(s, h) { return heroVisible(s) && !isSanctuary(s.hero.pos) && cheb(h.pos, s.hero.pos) <= 1; }
  function hunterInSight(s, h) { return heroVisible(s) && cheb(h.pos, s.hero.pos) <= (rough(s.hero.pos) ? 1 : 2); }

  function heatResponses(s, ev) {
    Object.keys(HUNTER_SLOTS).forEach(function (id) {
      const slot = s.hunterSlots[id], sh = HUNTER_SLOTS[id].spawnHeat;
      if (s.heat < sh) {
        slot.beaten = false;
        const i = s.hunters.findIndex(function (h) { return h.id === id; });
        if (i >= 0) { s.hunters.splice(i, 1); log(s, ev, 'A hunter gives up the trail.', { kind:'hunterDespawn', id:id }); }
      }
    });
    ['h1', 'h2'].forEach(function (id) {
      const slot = s.hunterSlots[id], cfg = HUNTER_SLOTS[id];
      if (s.heat < cfg.spawnHeat || slot.beaten || slot.left) return;
      if (s.hunters.some(function (h) { return h.id === id; })) return;
      let faction;
      if (id === 'h1') faction = lowerArmy(s);
      else { const h1 = s.hunters.find(function (h) { return h.id === 'h1'; }); faction = otherArmy(h1 ? h1.faction : lowerArmy(s)); }
      const pos = hqTile(s, faction);
      s.hunters.push({ id:id, faction:faction, pos:pos, mounted:cfg.mounted, spawnHeat:cfg.spawnHeat });
      log(s, ev, (cfg.mounted ? 'A mounted hunter' : 'A hunter') + ' rides out of ' + tileName(pos) + ' with your likeness.', { kind:'hunterSpawn', id:id, faction:faction, tile:pos });
    });
  }
  function setHeat(s, v, ev) {
    const before = s.heat;
    s.heat = clamp(v, 0, 5);
    if ((s.standing.east <= -3 || s.standing.west <= -3) && s.heat < 2 && before >= 2) s.heat = 2;
    if (s.heat > before) { s.hunterSlots.h1.left = false; s.hunterSlots.h2.left = false; }
    if (s.heat !== before) heatResponses(s, ev);
  }

  // ------------------------------------------------------------------ effects
  function addSilver(s, v) { if (v > 0) s.ledger.earned += v; s.silver = Math.max(0, s.silver + v); }
  function addCrew(s, id, lvl, ev) {
    s.crewSeq++;
    const c = { uid:'c' + s.crewSeq, card:id, lvl:lvl, xp:D.LEVELS[lvl] ? D.LEVELS[lvl].xp : 0 };
    s.crew.push(c);
    log(s, ev, D.CREW[id].name + ' joins your crew (L' + lvl + ').', { kind:'crew', uid:c.uid, card:id });
  }
  function giveItem(s, id, ev) {
    const I = D.ITEMS[id];
    if (I.addsShot) { s.hero.shots += I.addsShot; log(s, ev, 'You gain ' + I.name + '.', { kind:'item', id:id }); return; }
    s.hero.items.push(id);
    if (I.shots) s.hero.shots += I.shots;
    log(s, ev, 'You gain ' + I.name + '.', { kind:'item', id:id });
  }
  function takeItem(s, id) { const i = s.hero.items.lastIndexOf(id); if (i >= 0) s.hero.items.splice(i, 1); }
  function chest(s, ev) {
    const r = roll(s, 6);
    log(s, ev, 'Mission Chest: ' + r + '.', { kind:'chest', face:r });
    applyEffects(s, D.CHEST[r], {}, ev);
  }
  function revealAround(s, t) { s.revealed[t] = true; NB[t].forEach(function (n) { s.revealed[n] = true; }); }
  function stepAway(s, ev) {
    const from = s.hero.pos;
    const threat = s.hunters.map(function (h) { return h.pos; });
    const flags = moveFlags(s, true);
    const cands = NB[from].filter(function (n) { return passable(n) && !terminal(s, n, flags); });
    if (!cands.length) return;
    cands.sort(function (a, b) {
      const pa = patrolPositions(s).some(function (p) { return p.tile === a; }) ? 1 : 0, pb = patrolPositions(s).some(function (p) { return p.tile === b; }) ? 1 : 0;
      const da = threat.length ? Math.min.apply(null, threat.map(function (h) { return cheb(h, a); })) : 0;
      const db = threat.length ? Math.min.apply(null, threat.map(function (h) { return cheb(h, b); })) : 0;
      return (pa - pb) || (db - da) || ((roadLike(a) ? 0 : 1) - (roadLike(b) ? 0 : 1)) || (a < b ? -1 : 1);
    });
    s.hero.pos = cands[0];
    revealAround(s, cands[0]);
    log(s, ev, 'You slip away to ' + tileName(cands[0]) + '.', { kind:'stepAway', tile:cands[0] });
  }
  function revealRumour(s, ev) {
    const pool = JOB_ORDER.filter(function (j) { return !s.knownJobs[j] && s.jobs[j] === 'none'; });
    if (!pool.length) { log(s, ev, '"' + D.LINES['otsuru.rumour'] + '"', { kind:'rumour', speaker:'otsuru' }); return; }
    const j = pool[roll(s, pool.length) - 1], J = D.JOBS[j];
    s.knownJobs[j] = true;
    const tile = J.at || J.giverByHero[s.hero.id];
    const line = J.rumour || J.rumourByHero[s.hero.id];
    s.revealed[tile] = true;
    log(s, ev, 'Rumour: "' + line + '" (' + tileName(tile) + ')', { kind:'rumour', job:j, tile:tile });
  }
  function applyEffects(s, list, ctx, ev) { if (list) for (let i = 0; i < list.length; i++) applyEffect(s, list[i], ctx, ev); }
  function applyEffect(s, str, ctx, ev) {
    const e = parseEffect(str), h = s.hero;
    ev.push({ t:'effect', eff:str });
    switch (e.op) {
      case 'silver': addSilver(s, e.v); break;
      case 'heat': setHeat(s, e.mode === '=' ? e.v : s.heat + (e.mode === '-' ? -e.v : e.v), ev); break;
      case 'standing': {
        s.standing[e.f] = clamp(s.standing[e.f] + e.v, -3, 3); s.standingSeen[e.f] = true;
        if ((s.standing.east <= -3 || s.standing.west <= -3) && s.heat < 2) setHeat(s, 2, ev);
        break;
      }
      case 'scale': s.scale = clamp(s.scale + e.v, -5, 5); break;
      case 'insp': h.insp = clamp(h.insp + e.v, 0, D.INSP_MAX); break;
      case 'wound': h.wounds = clamp(h.wounds + e.v, 0, h.maxWounds); if (h.wounds === 0) ctx.fallen = true; break;
      case 'woundMax': h.wounds = h.maxWounds; break;
      case 'item': giveItem(s, e.id, ev); break;
      case 'itemDel': takeItem(s, e.id); break;
      case 'intel': if (!hasIntel(s, e.id)) s.intel.push(e.id); break;
      case 'intelDel': { const i = s.intel.indexOf(e.id); if (i >= 0) s.intel.splice(i, 1); break; }
      case 'crew': addCrew(s, e.id, e.lvl, ev); break;
      case 'strat': s.stratagems.push(e.id); log(s, ev, 'Stratagem: ' + D.STRATAGEMS[e.id].name + '.', { kind:'strat', id:e.id }); break;
      case 'flag': s.flags[e.k] = true; break;
      case 'unflag': delete s.flags[e.k]; break;
      case 'district':
        s.districts[e.t] = 'player';
        if (s.takenToday.indexOf(e.t) < 0) s.takenToday.push(e.t);
        log(s, ev, 'You hold ' + districtName(e.t) + '.', { kind:'district', tile:e.t });
        break;
      case 'owner': s.owners[e.t] = e.f; break;
      case 'mission': s.missions[e.id] = e.st; break;
      case 'job': s.jobs[e.id] = e.st; s.knownJobs[e.id] = true; break;
      case 'stat': h.statPoints++; break;
      case 'move':
        h.pos = e.t; revealAround(s, e.t); ctx.close = true; ctx.moved = e.t;
        log(s, ev, 'You are taken to ' + tileName(e.t) + '.', { kind:'moveFree', tile:e.t });
        break;
      case 'enterB8': h.pos = 'B8'; s.turn.b8in = true; ctx.close = true; ctx.moved = 'B8'; break;
      case 'chest': chest(s, ev); break;
      case 'chestOn6': { const r = roll(s, 6); ev.push({ t:'roll', kind:'chestOn6', face:r }); if (r === 6) chest(s, ev); break; }
      case 'itemRollBandit': giveItem(s, D.ITEM_ROLLS.bandit[roll(s, 6)], ev); break;
      case 'itemRollChest': giveItem(s, D.ITEM_ROLLS.chest[roll(s, 6)], ev); break;
      case 'stratRoll': applyEffect(s, 'strat:' + D.STRAT_ROLL[roll(s, 6)], ctx, ev); break;
      case 'xp': if (s.crew.length) s.pendingXp += e.v; break;
      case 'relic':
        if (!s.flags.timuraji) { s.flags.timuraji = true; h.insp = clamp(h.insp + 1, 0, D.INSP_MAX); log(s, ev, 'The Timuraji: an ivory elephant, warm as a hand. (+1 Inspiration)', { kind:'relic' }); }
        break;
      case 'relicOrChest': if (s.flags.timuraji) chest(s, ev); else applyEffect(s, 'relic', ctx, ev); break;
      case 'rumour': revealRumour(s, ev); break;
      case 'rumoursUnlocked': s.flags.rumoursUnlocked = true; break;
      case 'secondLetter':
        if (!hasIntel(s, 'letterKuroda')) s.intel.push('letterKuroda'); else if (!hasIntel(s, 'letterSakon')) s.intel.push('letterSakon');
        break;
      case 'pass':
        ctx.close = true;
        if (MAP.checkpoints.indexOf(h.pos) >= 0) s.usedToday['passed:' + h.pos] = true;
        break;
      case 'stepAway': stepAway(s, ev); ctx.close = true; ctx.moved = h.pos; break;
      case 'fightNow': ctx.fightNow = true; ctx.close = true; break;
      case 'hunterLeaves': {
        const hid = ctx.enc && ctx.enc.hunterId;
        const i = s.hunters.findIndex(function (x) { return x.id === hid; });
        if (i >= 0) s.hunters.splice(i, 1);
        if (hid && s.hunterSlots[hid]) s.hunterSlots[hid].left = true;
        ctx.close = true;
        break;
      }
      case 'hunterRemoved': {
        const hid = (ctx.enc && ctx.enc.hunterId) || (ctx.source && ctx.source.hunterId);
        const i = s.hunters.findIndex(function (x) { return x.id === hid; });
        if (i >= 0) s.hunters.splice(i, 1);
        if (hid && s.hunterSlots[hid]) s.hunterSlots[hid].beaten = true;
        break;
      }
      case 'hunterEncounter': ctx.close = true; ctx.openNext = { kind:'enc', id:'hunter', faction:e.f, hunterId:null }; break;
      case 'nextMove1': h.nextMove1 = 2; break;
      case 'fogbank': h.fogbank = 2; break;
      case 'guide': h.guide = 2; break;
      case 'betWin': addSilver(s, ctx.stake || 1); break;
      case 'betLose': addSilver(s, -(ctx.stake || 1)); s.ledger.spent += (ctx.stake || 1); break;
      case 'roadblock': if (s.roadblocks.indexOf(e.t) < 0) s.roadblocks.push(e.t); break;
      case 'roadblockDel': s.roadblocks = s.roadblocks.filter(function (t) { return t !== e.t; }); break;
      case 'endTurn': ctx.endTurn = true; ctx.close = true; break;
      case 'endMarch': ctx.endMarch = true; ctx.close = true; break;
      case 'macro': {
        const list = ctx.macros && ctx.macros[e.name];
        if (!list) throw new Error('DSL: unknown macro @' + e.name);
        applyEffects(s, list, ctx, ev);
        break;
      }
      default: throw new Error('DSL: unhandled effect ' + str);
    }
  }
  function districtName(t) { const d = D.DISTRICTS.find(function (x) { return x.tile === t; }); return d ? d.name : tileName(t); }

  // ------------------------------------------------------------------ checks
  // check(stat, dc, mods, face): stat = modifier; mods = number | [number | {v}] roll bonuses; face = n | [f1, f2] (advantage).
  function check(stat, dc, mods, face, opts) {
    let bonus = 0;
    if (typeof mods === 'number') bonus = mods;
    else if (Array.isArray(mods)) mods.forEach(function (m) { bonus += typeof m === 'number' ? m : (m.v || 0); });
    const need = clamp(dc - (stat || 0) - bonus, 2, 20);
    let faces = Array.isArray(face) ? face.slice() : [face], f = faces[0];
    if (faces.length > 1) f = (opts && opts.disadvantage) ? Math.min.apply(null, faces) : Math.max.apply(null, faces);
    const nat = f === 20 ? 20 : f === 1 ? 1 : null;
    const ok = f === 20 || (f !== 1 && f >= need);
    return { face:f, faces:faces, total:f + (stat || 0) + bonus, need:need, ok:ok, nat:nat, p:pOf(need) };
  }
  function pOf(need) { return Math.round(clamp((21 - need) / 20, 0.05, 0.95) * 100) / 100; }

  // ------------------------------------------------------------------ sheets: encounters, locations, generated options
  function speakerOf(def) {
    const sp = def.speaker;
    if (sp && D.NPCS[sp]) return { id:sp, name:D.NPCS[sp].name, char:D.NPCS[sp].char || null, faction:D.NPCS[sp].faction || null };
    return { id:null, name:sp || null, char:def.char || null, faction:def.faction || null };
  }
  function stepDef(id, stepId) { const Q = D.MISSIONS[id] || D.JOBS[id]; return Q && Q.steps ? Q.steps.find(function (x) { return x.id === stepId; }) : null; }
  function questOf(id) { return D.MISSIONS[id] || D.JOBS[id]; }
  function battleLineArmy(s, t) { return cheb(t, hqTile(s, 'east')) < cheb(t, hqTile(s, 'west')) ? 'east' : 'west'; }

  function encounterDef(s, enc) {
    if (enc.kind === 'enc') {
      const E = D.ENCOUNTERS[enc.id];
      return { title:null, speaker:E.speaker, char:E.char || null, faction:enc.faction || E.faction || null, line:E.line, options:E.options,
               charByFaction:!!E.charByFaction, noTalk:!!E.noTalk };
    }
    if (enc.kind === 'event') {
      const V = D.EVENTS[enc.id];
      return { title:V.title, speaker:null, line:V.line, options:V.options, event:+enc.id };
    }
    if (enc.kind === 'step') {
      const st = stepDef(enc.id, enc.stepId), sp = speakerOf(st);
      return { title:questOf(enc.id).title, speaker:sp.name, speakerId:sp.id, char:sp.char || st.char || null, faction:sp.faction,
               line: st.line || (st.lineKey ? D.LINES[st.lineKey] : null), options:st.options, quest:enc.id, step:enc.stepId };
    }
    if (enc.kind === 'battleLine') {
      const f = enc.faction, P = f === 'east' ? D.ENCOUNTERS.patrolEast : D.ENCOUNTERS.patrolWest;
      return { title:'The Battle Line', speaker:P.speaker, char:P.char, faction:f,
               line: f === 'east' ? 'Hollyhock line. No passes today, no names. Today you are either behind us or in front of us.'
                                  : 'The Daiichi line holds here. Lord Jibu says anyone walking between the armies is a spy, and Lord Jibu is very rarely wrong about spies.',
               options:[ { verb:'fight', label:'Fight through the line', fight:{ lineup: f === 'east' ? 'battleLineEast' : 'battleLineWest', initiator:'enemy' } } ] };
    }
    throw new Error('campaign: unknown encounter kind ' + enc.kind);
  }

  // Raw options (data + generated) for the open sheet, each with a stable key.
  function rawOptions(s) {
    const out = [];
    if (s.encounter) {
      const enc = s.encounter, def = encounterDef(s, enc);
      const hostile = (enc.id === 'patrolEast' || enc.id === 'patrolWest') && s.standing[def.faction] <= -2;
      def.options.forEach(function (o, i) {
        if (hostile && o.verb !== 'fight') return;
        if (def.noTalk && o.verb === 'talk') return;
        out.push({ key:'o' + i, o:o, faction:o.faction || null, encFaction:def.faction });
      });
      if (hostile || enc.kind === 'battleLine') out.push({ key:'g:flee', o:{ verb:'flee', label:'Run for it', stat:'shadow', dc:'10+heat', terrain:true, ok:['stepAway'] }, gen:true });
      if (enc.kind === 'enc' && enc.id === 'checkpoint') out.push({ key:'g:back', o:{ verb:'leave', label:'Turn back', ok:['stepAway'] }, gen:true });
      if (enc.kind === 'step' && !def.options.some(function (o) { return o.verb === 'leave'; }) && !(enc.id === 'M5' && enc.stepId === 'choose'))
        out.push({ key:'g:leave', o:{ verb:'leave', label:'Not now' }, gen:true });
      generatedTwins(s, out, def.faction);
      return out;
    }
    const t = s.hero.pos, L = D.LOCATIONS[t];
    if (L && !hqClosed(s, t)) {
      (L.services || []).forEach(function (o, i) {
        if (L.disabledVerbs && L.disabledVerbs.indexOf(o.verb) >= 0) return;
        out.push({ key:'s' + i, o:o, faction:o.faction || null, service:true, sKey:t + ':s' + i });
      });
      if (s.districts[t] === 'bandit') {
        out.push({ key:'g:retakeBribe', o:{ verb:'bribe', label:'Bribe O-Kiku to call Genba\'s men off', price:D.RAID.retakeBribe, ok:['district:' + t] }, service:true, gen:true, sKey:t + ':retake' });
        out.push({ key:'g:retakeFight', o:{ verb:'fight', label:'Throw Genba\'s gang out', fight:{ lineup:D.RAID.retakeLineup, initiator:'hero', win:['district:' + t] } }, service:true, gen:true, sKey:t + ':retakeF' });
      }
      if (MAP.exits.indexOf(t) >= 0) out.push({ key:'g:exit', o:{ verb:'leave', label:'Leave the board (2 turns, Heat 0)' }, special:'leaveBoard', service:true, gen:true, sKey:t + ':exit' });
      generatedTwins(s, out, armyOwner(s, t));
    } else if (!L && rough(t)) {
      out.push({ key:'g:lielow', o:{ verb:'sneak', label:'Lie low', stat:'shadow', dc:'10+heat', terrain:true, when:['!movedThisTurn'], ok:['heat-2','endTurn'], fail:['endTurn'] }, service:true, gen:true, sKey:t + ':lielow' });
    }
    if (!hqClosed(s, t)) stepsHere(s, t).forEach(function (q) {
      const st = stepDef(q.id, q.stepId), sp = speakerOf(st);
      out.push({ key:'open:' + q.id + '.' + q.stepId, o:{ verb:'talk', label: (sp.name ? sp.name + ' — ' : '') + questOf(q.id).title }, special:'openStep', step:q, gen:true });
    });
    return out;
  }
  function armyOwner(s, t) { const o = ownerOf(s, t); return ARMIES.indexOf(o) >= 0 ? o : null; }
  function generatedTwins(s, out, faction) {
    const add = [];
    out.forEach(function (r) {
      const o = r.o;
      if (o.verb === 'bribe' && o.price != null && !o.sure && !r.gen) {
        add.push({ key:'half:' + r.key, o:{ verb:'bribe', half:true, label:'Half: ' + o.label, price:o.price, stat:'tongue', dc:12, faction:faction || null, ok:o.ok, fail:[] , when:o.when },
                   twinOf:r, faction:faction || null, service:r.service, sKey:r.sKey ? r.sKey + ':half' : null });
      }
      if (o.verb === 'flee' && hasItem(s, 'smoke')) {
        add.push({ key:'smoke:' + r.key, o:{ verb:'flee', label:'Smoke ball: ' + o.label, sure:true, ok:(o.ok || []).concat(['item-:smoke']), when:o.when }, twinOf:r, gen:true });
      }
    });
    add.forEach(function (a) { out.push(a); });
  }

  // Price after every printed modifier.
  function parsePrice(p, heat) {
    if (typeof p === 'number') return p;
    let m;
    if ((m = /^(.+)\|(\d+)@(\d+)$/.exec(p))) return heat >= +m[3] ? +m[2] : parsePrice(/^\d+$/.test(m[1]) ? +m[1] : m[1], heat);
    if ((m = /^(\d+)\+heat$/.exec(p))) return +m[1] + heat;
    if ((m = /^(\d+)\*heat$/.exec(p))) return +m[1] * heat;
    if (/^\d+$/.test(p)) return +p;
    throw new Error('DSL: bad price "' + p + '"');
  }
  function priceOf(s, r) {
    const o = r.o;
    if (o.price == null) return 0;
    const t = s.hero.pos;
    let p = parsePrice(o.price, s.heat);
    if (r.service) {
      if (o.priceOwned != null && owned(s, t)) p = o.priceOwned;
      if (o.freeIfOwned && owned(s, t)) p = 0;
      if (o.freeOncePerRegion && !s.usedRegion[r.sKey]) p = 0;
      if ((o.ok || []).indexOf('guide') >= 0 && owned(s, 'F2')) p = 0;
      const army = armyOwner(s, t);
      if (army && (o.verb === 'buy' || o.verb === 'recruit')) {
        if (s.heat >= 2) p += 1;
        if (s.standing[army] >= 2) p = Math.max(0, p - 1);
      }
      if (o.verb === 'rest' && t === 'D5' && s.heat >= 4) p *= 2;
    }
    if (o.half) p = Math.ceil(p / 2);
    return Math.max(0, p);
  }
  function npcKind(s) {
    const enc = s.encounter;
    if (enc) {
      if (enc.kind === 'enc' && ['patrolEast','patrolWest','sentry','checkpoint'].indexOf(enc.id) >= 0) return 'ashigaru';
      if (enc.kind === 'battleLine') return 'ashigaru';
      if (enc.kind === 'step') { const st = stepDef(enc.id, enc.stepId); if (st.char === 'ashigaru') return 'ashigaru'; }
    }
    const t = s.hero.pos;
    if (t === 'C6' || t === 'A7' || t === 'F5') return 'villager';
    if (t === 'G8') return 'ferryman';
    return null;
  }

  // Roll modifiers for an option, as printed bonuses [{label, v}] plus the final DC.
  function rollTerms(s, r, opts) {
    const o = r.o, h = s.hero, t = h.pos, enc = s.encounter;
    const bonuses = [];
    let dc = typeof o.dc === 'number' ? o.dc : (typeof o.dc === 'string' ? parsePrice(o.dc, s.heat) : null);
    if (o.verb === 'opposed') dc = null;
    if (dc != null) {
      if (o.army) dc += s.heat;
      (o.mods || []).forEach(function (m) { if (holds(s, m.when)) dc += m.v; });
      if (enc && enc.dcPlus) dc += enc.dcPlus;
    }
    const stat = o.stat || null;
    if (stat && !o.flat) bonuses.push({ label:STAT_LABEL[stat], v:h.stats[stat] });
    const fac = o.faction || (r.faction);
    if ((o.verb === 'talk' || o.verb === 'bribe') && fac && ARMIES.indexOf(fac) >= 0 && s.standing[fac]) bonuses.push({ label:'Standing', v:s.standing[fac] });
    if ((o.verb === 'flee' || o.verb === 'sneak') && o.terrain) {
      const k = terrainAt(t);
      if (k === 'F') bonuses.push({ label:'Forest', v:2 });
      if (k === 'M') bonuses.push({ label:'Mountain', v:3 });
    }
    if (o.verb === 'flee' && hasItem(s, 'horse')) bonuses.push({ label:'Horse', v:2 });
    if (!o.flat && stat) {
      if (o.verb === 'sneak' && (rainNow(s) || s.phase === 'march')) bonuses.push({ label: s.phase === 'march' ? 'Night march' : 'Rain', v:MAP.weather[4].sneak });
      else if (rainNow(s) && !rough(t)) bonuses.push({ label:'Rain', v:MAP.weather[4].openCheck });
      if (fogNow(s) && o.verb === 'sneak') bonuses.push({ label:'Fog', v:MAP.weather[5].sneak });
      if (fogNow(s) && o.verb === 'investigate') bonuses.push({ label:'Fog', v:MAP.weather[5].investigate });
    }
    if (o.verb === 'intimidate' && hasItem(s, 'arquebus')) bonuses.push({ label:'Arquebus', v:D.ITEMS.arquebus.checkBonus.v });
    if (o.verb === 'talk' && hasIntel(s, 'shimazu') && (fac === 'west' || r.encFaction === 'west')) bonuses.push({ label:'Shimazu intel', v:1 });
    const sakeOk = o.verb === 'talk' && hasItem(s, 'sake') && D.ITEMS.sake.checkBonus.npcs.indexOf(npcKind(s)) >= 0;
    if (sakeOk && opts && opts.sake) bonuses.push({ label:'Sake', v:D.ITEMS.sake.checkBonus.v });
    return { dc:dc, bonuses:bonuses, stat:stat, sakeOk:sakeOk };
  }
  function sumB(b) { let v = 0; b.forEach(function (x) { v += x.v; }); return v; }

  function usageBlocked(s, r) {
    const o = r.o;
    if (!r.service) return null;
    const k = r.sKey;
    if (o.oncePerDay) { const key = typeof o.oncePerDay === 'string' ? s.hero.pos + ':' + o.oncePerDay : k; if (s.usedToday[key]) return 'Once per Day'; }
    if (o.perDay && (s.usedToday[k] || 0) >= o.perDay) return o.perDay + ' per Day';
    if (o.verb === 'investigate' && s.investigatedToday[k]) return 'Nothing more to find here today';
    return null;
  }
  function closedReason(s, r) {
    if (!r.service) return null;
    const o = r.o;
    if (s.phase === 'march' && (o.verb === 'buy' || o.verb === 'recruit')) return 'hidden';
    if ((o.ok || []).indexOf('rumour') >= 0 && !s.flags.rumoursUnlocked) return 'hidden';
    if (s.heat >= 4 && armyOwner(s, s.hero.pos) && !r.special) return 'Placarded: army-owned services are closed';
    if (s.turn.acted && !isFree(r) && !r.special) return 'You have already acted this turn';
    if (r.special === 'leaveBoard' && (s.phase !== 'day' || s.turn.acted)) return s.phase !== 'day' ? 'hidden' : 'You have already acted this turn';
    return null;
  }
  function isFree(r) { const o = r.o; if (r.special === 'openStep') return true; if (FREE_VERBS[o.verb]) return true; if (o.verb === 'rest' && !o.price) return true; return false; }

  function viewOption(s, r, opts) {
    const o = r.o;
    const v = { key:r.key, verb:o.verb, label:o.label, insp:!!o.insp, half:!!o.half, generated:!!r.gen, special:r.special || null,
                free: r.service ? isFree(r) : true, disabled:false, reason:null };
    if (r.special === 'openStep') { v.kind = 'open'; v.text = o.label; return v; }
    const cr = closedReason(s, r);
    if (cr === 'hidden') return null;
    if (cr) { v.disabled = true; v.reason = cr; }
    const ub = usageBlocked(s, r);
    if (ub && !v.disabled) { v.disabled = true; v.reason = ub; }
    if (s.encounter && s.encounter.triedOptions.indexOf(r.key) >= 0 && !v.disabled) { v.disabled = true; v.reason = 'Already tried'; }
    if (s.encounter && r.twinOf && s.encounter.triedOptions.indexOf(r.twinOf.key) >= 0 && !v.disabled) { v.disabled = true; v.reason = 'Already tried'; }
    v.price = priceOf(s, r);
    if (o.cost) v.cost = o.cost;
    if (v.price > s.silver && !v.disabled) { v.disabled = true; v.reason = 'Not enough silver'; }
    if (o.cost && o.cost + v.price > s.silver && !v.disabled) { v.disabled = true; v.reason = 'Not enough silver'; }
    if (isSanctuary(s.hero.pos) && o.verb === 'fight' && !s.encounter && !v.disabled) { v.disabled = true; v.reason = 'No fighting in a sanctuary'; }
    if ((o.ok || []).some(function (e) { return /^crew:ashigaru@/.test(e); }) && s.crew.filter(function (c) { return c.card === 'ashigaru'; }).length >= D.CREW.ashigaru.max && !v.disabled) {
      v.disabled = true; v.reason = 'Five ashigaru already';
    }
    const auto = o.autoIf && holds(s, o.autoIf);
    if (o.fight) { v.kind = 'fight'; v.lineup = o.fight.lineup; }
    else if (r.special) v.kind = 'special';
    else if (o.verb === 'leave') v.kind = 'leave';
    else if (o.verb === 'bet') { v.kind = 'bet'; v.betMax = Math.min(o.betMax, s.silver); if (v.betMax < 1 && !v.disabled) { v.disabled = true; v.reason = 'Not enough silver'; } v.p = 0.5; }
    else if (o.sure || auto || SURE_VERBS[o.verb] || (o.verb === 'bribe' && !o.half) || (o.verb === 'rest' && !o.stat)) v.kind = 'sure';
    else if (o.verb === 'contest') {
      v.kind = 'contest';
      const tr = rollTerms(s, r, opts), b = sumB(tr.bonuses);
      v.dcs = o.dcs.slice(); v.needs = o.dcs.map(function (dc) { return clamp(dc - b, 2, 20); });
      const ps = v.needs.map(pOf);
      v.p = Math.round((ps[0]*ps[1] + ps[0]*ps[2] + ps[1]*ps[2] - 2*ps[0]*ps[1]*ps[2]) * 100) / 100;
      v.bonuses = tr.bonuses;
      v.text = VERB_LABEL.contest + ' · DC ' + o.dcs.join('/') + ' · ' + termsText(tr.bonuses, STAT_LABEL[o.stat]) + ' · best ' + o.need + ' of 3 · ' + Math.round(v.p * 100) + '%';
    } else if (o.verb === 'opposed') {
      v.kind = 'opposed';
      const tr = rollTerms(s, r, opts), b = sumB(tr.bonuses);
      v.p = opposedP(b, o.npcBonus); v.bonuses = tr.bonuses;
      v.text = 'Opposed · ' + termsText(tr.bonuses, STAT_LABEL[o.stat]) + ' vs d20 ' + sign(o.npcBonus) + ' · ' + Math.round(v.p * 100) + '%';
    } else {
      v.kind = 'roll';
      const tr = rollTerms(s, r, opts), b = sumB(tr.bonuses);
      v.dc = tr.dc; v.bonuses = tr.bonuses; v.stat = tr.stat; v.need = clamp(tr.dc - b, 2, 20); v.p = pOf(v.need);
      v.sakeAvailable = tr.sakeOk;
      if (o.verb === 'roll' && o.flat) v.text = 'Roll · ' + tr.dc + '+ · ' + Math.round(v.p * 100) + '%';
      else v.text = (VERB_LABEL[o.verb] || o.verb) + ' · DC ' + tr.dc + ' · ' + termsText(tr.bonuses, tr.stat ? STAT_LABEL[tr.stat] : null) + ' · need ' + v.need + '+ · ' + Math.round(v.p * 100) + '%';
      if (s.hero.id === 'okuni' && o.verb === 'talk' && !s.hero.skillUsedToday) v.skillAdvantage = true;
    }
    if (v.kind === 'sure' || v.kind === 'leave') v.p = 1;
    if (!v.text) v.text = (VERB_LABEL[o.verb] || o.verb) + (v.price ? ' · ' + v.price + ' silver' : '') + (v.kind === 'fight' ? ' · skirmish' : '');
    else if (v.price) v.text += ' · ' + v.price + ' silver';
    return v;
  }
  function sign(n) { return (n >= 0 ? '+' : '−') + Math.abs(n); }
  function opposedP(b, npc) {   // P(d20 + b > d20 + npc), ties re-rolled
    let win = 0, tie = 0;
    for (let a = 1; a <= 20; a++) for (let c = 1; c <= 20; c++) { const x = a + b, y = c + npc; if (x > y) win++; else if (x === y) tie++; }
    return Math.round(win / (400 - tie) * 100) / 100;
  }
  function visibleRaw(s) {
    return rawOptions(s).filter(function (r) { return holds(s, r.o.when); });
  }
  function options(s, opts) {
    if (s.phase === 'night' || s.phase === 'ended' || s.phase === 'skirmish' || s.phase === 'tent') return [];
    const out = [];
    visibleRaw(s).forEach(function (r) { const v = viewOption(s, r, opts); if (v) out.push(v); });
    return out;
  }
  function selectable(s) { return options(s).filter(function (v) { return !v.disabled; }); }

  // Current sheet header for the UI.
  function sheet(s) {
    if (s.encounter) {
      const def = encounterDef(s, s.encounter);
      return { type:'encounter', kind:s.encounter.kind, id:s.encounter.id, step:s.encounter.stepId || null, title:def.title, speaker:def.speaker,
               speakerId:def.speakerId || null, char:def.char || null, faction:def.faction || null, line:def.line, tile:s.encounter.tile,
               options:options(s), pending:s.pending };
    }
    const t = s.hero.pos, L = D.LOCATIONS[t];
    return { type: L ? 'location' : 'tile', tile:t, name:L ? L.name : null, sentence:L && s.revealed[t] ? L.sentence : null, owner:ownerOf(s, t),
             closed:hqClosed(s, t), npcs:npcsAt(s, t), options:options(s), pending:s.pending };
  }

  // ------------------------------------------------------------------ NPC presence
  function npcAt(s, n) {
    if (n.fromDay && (s.day < n.fromDay || (s.day === n.fromDay && n.fromHour != null && s.hour < n.fromHour))) return null;
    if (n.untilDay && s.day >= n.untilDay) return null;
    return typeof n.at === 'string' ? n.at : (n.at[s.day] || null);
  }
  function npcsAt(s, t) {
    if (hqClosed(s, t)) return [];
    return Object.keys(D.NPCS).filter(function (id) { return npcAt(s, D.NPCS[id]) === t; }).map(function (id) {
      const n = D.NPCS[id];
      let key = D.GREETINGS[id] || null;
      if (id === 'ieyasu' && t === 'H4' && s.day === 4 && s.hour >= 3 && s.scale <= -3) key = 'ieyasu.westLean';
      if (id === 'kuroda' && hasIntel(s, 'letterSakon')) key = 'kuroda.afterSakon';
      if (id === 'sakon' && s.day >= 4) key = 'sakon.kuise';
      if (id === 'hideaki' && s.day >= 5) key = 'hideaki.tent';
      const keys = key ? [key] : [];
      if (id === 'otani') keys.push('otani.why');
      return { id:id, name:n.name, role:n.role || null, char:n.char || null, faction:n.faction || null, tic:n.tic || null, lineKey:key,
               line:key ? D.LINES[key] : null, lines:keys.map(function (k) { return D.LINES[k]; }) };
    });
  }

  // ------------------------------------------------------------------ queue
  function stepsHere(s, t) {
    const out = [];
    const ids = Object.keys(D.MISSIONS).concat(Object.keys(D.JOBS));
    ids.forEach(function (id) {
      const Q = questOf(id);
      if (!Q.steps) return;
      if (Q.phase && Q.phase !== s.phase) return;   // M5 lives only in the Night-4 march
      Q.steps.forEach(function (st) {
        if (st.menu) return;
        const at = st.at;
        const here = at === '*' ? false : Array.isArray(at) ? at.indexOf(t) >= 0 : at === t;
        if (!here) return;
        if (!holds(s, st.when)) return;
        if (!st.options.some(function (o) { return holds(s, o.when); })) return;
        out.push({ kind:'step', id:id, stepId:st.id });
      });
    });
    return out;
  }
  function arrivalQueue(s, t, opts) {
    opts = opts || {};
    const q = [];
    const flags = moveFlags(s, true);
    if (t === 'B8' && !opts.noSentry && !hasIntel(s, 'audience') && !(opts.cameFrom === 'A7' && owned(s, 'A7')) && !s.turn.b8in)
      q.push({ kind:'enc', id:'sentry', tile:t });
    if (MAP.checkpoints.indexOf(t) >= 0 && !flags.passed['passed:' + t] && !opts.noSentry) q.push({ kind:'enc', id:'checkpoint', tile:t, faction:'west' });
    if (s.phase === 'day' && s.day === 5 && MAP.battleLine.indexOf(t) >= 0) q.push({ kind:'battleLine', id:'battleLine', tile:t, faction:battleLineArmy(s, t) });
    if (s.phase === 'day' && heroVisible(s)) patrolPositions(s).forEach(function (p) {
      if (p.tile === t && (s.heat >= 1 || s.standing[p.faction] <= -2)) q.push({ kind:'enc', id: p.faction === 'east' ? 'patrolEast' : 'patrolWest', tile:t, patrol:p.id });
    });
    const L = D.LOCATIONS[t];
    if (L && L.onEnter) L.onEnter.forEach(function (oe) {
      if (!holds(s, oe.when)) return;
      if (oe.encounter) q.push({ kind:'enc', id:oe.encounter, tile:t });
      if (oe.effects) q.push({ kind:'effects', effects:oe.effects, tile:t });
    });
    if (s.phase === 'day' && !opts.noMarker && s.markers.indexOf(t) >= 0) q.push({ kind:'event', tile:t });
    if (!hqClosed(s, t)) stepsHere(s, t).forEach(function (x) { x.tile = t; q.push(x); });
    return q;
  }
  function openNext(s, ev) {
    while (!s.encounter && s.queue.length && s.phase !== 'skirmish' && s.phase !== 'ended') {
      const item = s.queue.shift();
      if (item.kind === 'effects') { const ctx = {}; applyEffects(s, item.effects, ctx, ev); continue; }
      if (item.kind === 'event') {
        const i = s.markers.indexOf(item.tile);
        if (i < 0) continue;
        s.markers.splice(i, 1);
        let n = s.day === 5 ? 19 : null, guard = 0;
        while (n == null || !D.EVENTS[n].built) { n = d20(s); if (++guard > 50) n = 19; }
        const V = D.EVENTS[n];
        ev.push({ t:'event', n:n, title:V.title });
        if (V.skipIf === 'crewPerk:banditTrails' && s.crew.some(function (c) { return D.CREW[c.card].mapPerk === 'banditTrails'; })) {
          log(s, ev, V.title + ': Kanbei knows these boys. Nothing happens.', { kind:'eventSkip', n:n });
          continue;
        }
        s.encounter = { kind:'event', id:String(n), tile:item.tile, triedOptions:[], dcPlus:0 };
        autoResolve(s, ev);
        continue;
      }
      if (item.kind === 'step') {
        const st = stepDef(item.id, item.stepId);
        if (!holds(s, st.when) || s.turn.closed[item.id + '.' + item.stepId] || s.hero.pos !== item.tile) continue;
        if (D.JOBS[item.id]) s.knownJobs[item.id] = true;
      }
      if (item.kind === 'enc' && item.id === 'hunter' && item.hunterId && !s.hunters.some(function (h) { return h.id === item.hunterId; })) continue;
      if (item.kind === 'enc' && (item.id === 'patrolEast' || item.id === 'patrolWest') && item.tile !== s.hero.pos) continue;
      if (item.kind === 'enc' && item.id === 'denBoss' && s.flags.denBeaten) continue;
      s.encounter = { kind:item.kind, id:item.id, stepId:item.stepId || null, tile:item.tile || s.hero.pos, triedOptions:[], dcPlus:0,
                      hunterId:item.hunterId || null, faction:item.faction || null, patrol:item.patrol || null };
      ev.push({ t:'encounter', kind:item.kind, id:item.id, step:item.stepId || null });
      if (s.encounter && !selectable(s).length) closeEncounter(s, ev);
    }
  }
  function autoResolve(s, ev) {   // 'auto' options fire at once (events 19, 20)
    const def = encounterDef(s, s.encounter);
    if (def.options.length === 1 && def.options[0].verb === 'auto') {
      const ctx = { enc:s.encounter };
      log(s, ev, def.title + ': ' + def.line, { kind:'event', n:def.event });
      applyEffects(s, def.options[0].ok, ctx, ev);
      s.encounter = null;
    }
  }
  function closeEncounter(s, ev) {
    const enc = s.encounter;
    if (!enc) return;
    if (enc.kind === 'step') s.turn.closed[enc.id + '.' + enc.stepId] = true;
    s.encounter = null;
    ev.push({ t:'close', kind:enc.kind, id:enc.id });
    if (enc.kind === 'step' && s.hero.pos === enc.tile) {   // a finished step may unlock the next one here (J3 find → decide)
      stepsHere(s, enc.tile).forEach(function (x) {
        if (s.turn.closed[x.id + '.' + x.stepId]) return;
        if (s.queue.some(function (q) { return q.kind === 'step' && q.id === x.id && q.stepId === x.stepId; })) return;
        x.tile = enc.tile; s.queue.unshift(x);
      });
    }
  }

  // ------------------------------------------------------------------ MOVE
  function doMove(s, tile, ev, opts) {
    opts = opts || {};
    if (s.phase !== 'day' && s.phase !== 'march') throw new Error('campaign: cannot move during ' + s.phase);
    if (s.encounter || s.pending) throw new Error('campaign: resolve the open encounter first');
    if (s.turn.moved) throw new Error('campaign: already moved this turn');
    const R = reachable(s);
    if (!R[tile]) throw new Error('campaign: ' + tile + ' is not reachable this turn');
    const path = R[tile].path;
    s.hero.pos = tile;
    s.turn.moved = true; s.turn.path = path;
    path.forEach(function (p) { revealAround(s, p); });
    ev.push({ t:'move', path:path });
    s.queue = arrivalQueue(s, tile, { cameFrom: path[path.length - 2] });
    openNext(s, ev);
    s.tick++; s.dieK = 0;
  }
  function stay(s, ev) {
    if (s.turn.moved) throw new Error('campaign: already moved this turn');
    s.turn.moved = true; s.turn.stayed = true; s.turn.path = [s.hero.pos];
    ev.push({ t:'stay' });
  }

  // ------------------------------------------------------------------ ACT
  function findRaw(s, key) { const r = visibleRaw(s).find(function (x) { return x.key === key; }); if (!r) throw new Error('campaign: no option ' + key); return r; }
  function doAct(s, key, opts, ev) {
    opts = opts || {};
    if (s.pending) throw new Error('campaign: resolve the pending roll first');
    const r = findRaw(s, key), v = viewOption(s, r, opts);
    if (!v) throw new Error('campaign: option hidden ' + key);
    if (v.disabled) { ev.push({ t:'refused', key:key, reason:v.reason }); return; }
    const o = r.o;
    if (r.special === 'openStep') {
      s.encounter = { kind:'step', id:r.step.id, stepId:r.step.stepId, tile:s.hero.pos, triedOptions:[], dcPlus:0 };
      delete s.turn.closed[r.step.id + '.' + r.step.stepId];
      ev.push({ t:'encounter', kind:'step', id:r.step.id, step:r.step.stepId });
      return;
    }
    if (r.special === 'leaveBoard') { leaveBoard(s, opts.reenter || s.hero.pos, ev); return; }
    // usage, action and price, all paid up front
    if (r.service) {
      if (!isFree(r)) s.turn.acted = true;
      if (o.oncePerDay) s.usedToday[typeof o.oncePerDay === 'string' ? s.hero.pos + ':' + o.oncePerDay : r.sKey] = true;
      if (o.perDay) s.usedToday[r.sKey] = (s.usedToday[r.sKey] || 0) + 1;
      if (o.freeOncePerRegion) s.usedRegion[r.sKey] = true;
    }
    if (v.price) { s.silver -= v.price; s.ledger.spent += v.price; }
    const ctx = { enc:s.encounter, opt:o, raw:r, key:key, macros:macrosFor(s), stake:opts.stake };
    if (v.kind === 'fight') { finishOption(s, r, true, ctx, ev, { fight:true }); return; }
    if (v.kind === 'sure' || v.kind === 'leave') { finishOption(s, r, true, ctx, ev, {}); return; }
    if (v.kind === 'bet') {
      const stake = clamp(opts.stake || 1, 1, v.betMax);
      ctx.stake = stake;
      const f = d20(s);
      ev.push({ t:'roll', key:key, verb:'bet', face:f, ok:f % 2 === 0, stake:stake });
      finishOption(s, r, f % 2 === 0, ctx, ev, {});
      return;
    }
    if (v.kind === 'contest') {
      const tr = rollTerms(s, r, opts), b = sumB(tr.bonuses);
      let wins = 0;
      const results = o.dcs.map(function (dc, i) { const f = opts.faces ? opts.faces[i] : d20(s); const c = check(0, dc, b, f); if (c.ok) wins++; return c; });
      const ok = wins >= o.need;
      ev.push({ t:'roll', key:key, verb:'contest', results:results, ok:ok });
      finishOption(s, r, ok, ctx, ev, {});
      return;
    }
    if (v.kind === 'opposed') {
      const tr = rollTerms(s, r, opts), b = sumB(tr.bonuses);
      let a, c, guard = 0;
      do { a = d20(s); c = d20(s); } while (a + b === c + o.npcBonus && ++guard < 50);
      const ok = a + b > c + o.npcBonus;
      ev.push({ t:'roll', key:key, verb:'opposed', face:a, npcFace:c, bonus:b, npcBonus:o.npcBonus, ok:ok });
      finishRoll(s, r, { ok:ok, nat:null, face:a }, ctx, ev, opts);
      return;
    }
    // a single d20 check
    const adv = !!(opts.skill && s.hero.id === 'okuni' && o.verb === 'talk' && !s.hero.skillUsedToday);
    if (adv) s.hero.skillUsedToday = true;
    if (opts.sake && v.sakeAvailable) takeItem(s, 'sake');
    const dis = !!(s.encounter && s.encounter.kind === 'event' && D.EVENTS[s.encounter.id].rollTwiceOnDay === s.day);
    const res = rollCheck(s, r, opts, adv, dis);
    ev.push({ t:'roll', key:key, verb:o.verb, stat:res.stat, faces:res.faces, face:res.face, need:res.need, dc:res.dc, ok:res.ok, nat:res.nat, p:pOf(res.need) });
    finishRoll(s, r, res, ctx, ev, opts);
  }
  function rollCheck(s, r, opts, adv, dis) {
    const tr = rollTerms(s, r, opts), b = sumB(tr.bonuses);
    let faces;
    if (opts.face != null) faces = opts.face2 != null ? [opts.face, opts.face2] : [opts.face];
    else faces = (adv || dis) ? [d20(s), d20(s)] : [d20(s)];
    const c = check(0, tr.dc, b, faces.length > 1 ? faces : faces[0], { disadvantage:dis });
    c.stat = tr.stat; c.dc = tr.dc; c.adv = adv; c.dis = dis;
    return c;
  }
  function finishRoll(s, r, res, ctx, ev, opts) {
    const canReroll = !res.ok && s.hero.insp > 0;
    const canSkill = !res.ok && r.o.verb === 'intimidate' && s.hero.id === 'musashi' && !s.hero.skillUsedToday;
    if ((canReroll || canSkill) && !opts.autoAccept) {
      s.pending = { key:r.key, res:res, canReroll:canReroll, canSkill:canSkill, stake:ctx.stake || null, sake:!!opts.sake,
                    where: s.encounter ? 'encounter' : 'location' };
      ev.push({ t:'pending', canReroll:canReroll, canSkill:canSkill });
      return;
    }
    finishOption(s, r, res.ok, ctx, ev, { nat:res.nat });
  }
  function doResolvePending(s, choice, opts, ev) {
    const P = s.pending;
    if (!P) throw new Error('campaign: nothing pending');
    opts = opts || {};
    if (P.where === 'tent') { resolveTentPending(s, choice, opts, ev); return; }
    const r = findRaw(s, P.key);
    const ctx = { enc:s.encounter, opt:r.o, raw:r, key:P.key, macros:macrosFor(s), stake:P.stake };
    if (choice === 'reroll') {
      if (!P.canReroll) throw new Error('campaign: no Inspiration to reroll');
      s.hero.insp--;
      s.pending = null;
      const res = rollCheck(s, r, { face:opts.face, face2:opts.face2, sake:P.sake }, P.res.adv, P.res.dis);
      ev.push({ t:'roll', key:P.key, verb:r.o.verb, reroll:true, faces:res.faces, face:res.face, need:res.need, dc:res.dc, ok:res.ok, nat:res.nat, p:pOf(res.need) });
      finishRoll(s, r, res, ctx, ev, opts);
    } else if (choice === 'skill') {
      if (!P.canSkill) throw new Error('campaign: skill unavailable');
      s.hero.skillUsedToday = true;
      s.pending = null;
      log(s, ev, 'I Do Not Bargain: the threat lands anyway. (Heat +1)', { kind:'skill', id:'iDoNotBargain' });
      setHeat(s, s.heat + 1, ev);
      finishOption(s, r, true, ctx, ev, {});
    } else {
      s.pending = null;
      finishOption(s, r, false, ctx, ev, { nat:P.res.nat });
    }
    s.tick++; s.dieK = 0;
  }
  function macrosFor(s) {
    const enc = s.encounter;
    if (enc && enc.kind === 'step') return questOf(enc.id).macros || {};
    return {};
  }
  function finishOption(s, r, ok, ctx, ev, how) {
    const o = r.o, enc = s.encounter;
    let effects;
    if (how.fight) effects = [];
    else if (ok) {
      effects = (o.ok || []).slice();
      if (how.nat === 20) effects = o.crit ? o.crit.slice() : effects.concat(['insp+1']);
      if (o.cost) { s.silver -= o.cost; s.ledger.spent += o.cost; }
    } else {
      effects = (o.fail || []).slice();
      if (how.nat === 1) effects = o.fumble ? o.fumble.slice() : effects.concat(['heat+1'], (o.verb === 'intimidate' || o.verb === 'steal') ? ['wound-1'] : []);
      if (enc && o.verb === 'sneak' && !o.fail) { enc.dcPlus += 2; log(s, ev, 'Spotted. (+2 DC)', { kind:'spotted' }); }
      if (r.service && o.verb === 'investigate' && !o.retryOnFail) s.investigatedToday[r.sKey] = true;
    }
    ev.push({ t:'result', key:r.key, ok:ok, nat:how.nat || null });
    applyEffects(s, effects, ctx, ev);
    if (enc && s.encounter === enc) { enc.triedOptions.push(r.key); if (r.twinOf) enc.triedOptions.push(r.twinOf.key); }
    // fights
    let fight = null;
    if (how.fight) fight = o.fight;
    else if (ctx.fightNow) {
      fight = o.fight || null;
      if (!fight && enc) { const def = encounterDef(s, enc); const f = def.options.find(function (x) { return x.fight; }); fight = f ? f.fight : null; }
    }
    if (ctx.fallen) { fallen(s, ev); return; }
    const isEnc = !!enc && s.encounter === enc;
    if (isEnc) {
      const stepGone = enc.kind === 'step' && !holds(s, stepDef(enc.id, enc.stepId).when);
      if (ctx.close || ok || fight || o.verb === 'leave' || stepGone || !selectable(s).length) closeEncounter(s, ev);
    }
    if (ctx.moved && !fight) {   // free moves re-enter the arrival queue at the new tile
      s.queue = s.queue.filter(function (q) { return q.tile === ctx.moved && q.kind !== 'step'; });
      if (ctx.moved !== (enc && enc.tile)) arrivalQueue(s, ctx.moved, { noSentry: ctx.moved === 'B8', noMarker:true }).forEach(function (q) { s.queue.push(q); });
      else stepsHere(s, ctx.moved).forEach(function (x) { x.tile = ctx.moved; s.queue.push(x); });
    }
    if (ctx.openNext) s.queue.unshift(Object.assign({ tile:s.hero.pos }, ctx.openNext));
    if (fight) { startFight(s, fight, { kind: enc ? enc.kind : 'location', id: enc ? enc.id : s.hero.pos, stepId: enc ? enc.stepId : null,
                                       tile:s.hero.pos, hunterId: enc ? enc.hunterId : null, faction: enc ? enc.faction : null, patrol: enc ? enc.patrol : null }, ev); return; }
    if (ctx.endMarch && s.phase === 'march') { endMarch(s, ev); return; }
    if (ctx.endTurn) { s.queue = []; s.encounter = null; doEndTurn(s, ev); return; }
    openNext(s, ev);
    s.tick++; s.dieK = 0;
  }

  // ------------------------------------------------------------------ fights → skirmish
  function startFight(s, fight, source, ev) {
    const L = D.LINEUPS[fight.lineup];
    if (!L) throw new Error('campaign: unknown lineup ' + fight.lineup);
    applyEffects(s, fight.start, {}, ev);
    const faction = L.faction === 'byHunter' ? (source.faction || (source.hunterId && (s.hunters.find(function (h) { return h.id === source.hunterId; }) || {}).faction) || lowerArmy(s)) : L.faction;
    s.skirmish = { lineup:fight.lineup, initiator: fight.initiator === 'enemy' ? 'p2' : 'p1', faction:faction, phaseBefore:s.phase,
                   context:{ source:source, win:(fight.win || []).slice(), lose:(fight.lose || []).slice(), spoils:(L.spoils || []).slice() },
                   violet:0, match:null, crewUids:null };
    s.phase = 'skirmish';
    s.encounter = null;
    s.ledger.skirmishes++;
    ev.push({ t:'skirmish', lineup:fight.lineup, initiator:s.skirmish.initiator, faction:faction });
    if (BC.engine && BC.engine.newMatch) s.skirmish.match = buildSkirmish(s, fight.lineup, { initiator:s.skirmish.initiator, faction:faction });
    s.tick++; s.dieK = 0;
  }
  // Re-deploy before the first move (deploy tray): chosen crew and optional explicit squares.
  function doDeploy(s, crewUids, layout, ev, extra) {
    if (!s.skirmish) throw new Error('campaign: no skirmish');
    s.skirmish.crewUids = crewUids ? crewUids.slice(0, D.CREW_MAX) : null;
    s.skirmish.layout = layout || null;
    s.skirmish.match = buildSkirmish(s, s.skirmish.lineup, Object.assign({ initiator:s.skirmish.initiator, faction:s.skirmish.faction, crewUids:s.skirmish.crewUids,
      layout:layout, violet:s.skirmish.violet }, extra || {}));
    ev.push({ t:'deploy', crew:s.skirmish.crewUids });
  }

  // Enemy pieces for a lineup after every campaign rule (Day scaling, Heat level, battle-line plus, finale flags).
  function lineupPieces(s, lineupId) {
    const L = D.LINEUPS[lineupId];
    if (!L) throw new Error('campaign: unknown lineup ' + lineupId);
    let enemy = L.enemy;
    if (typeof enemy === 'string') enemy = D.LINEUPS[enemy.slice(1)].enemy;
    const out = [];
    enemy.forEach(function (e0) {
      let e = Object.assign({}, e0);
      if (e.removeIf && s.flags[e.removeIf]) return;
      if (e.replaceUnless && !s.flags[e.replaceUnless]) e = Object.assign({ sq:e.sq }, e.with);
      delete e.replaceUnless; delete e.with; delete e.removeIf;
      let lvl = e.lvl === 'H' ? Math.max(1, s.heat - 1) : e.lvl;
      if (L.scale && s.day >= 4) lvl += 1;
      if (L.plus) lvl += L.plus;
      e.lvl = clamp(lvl, 1, 5);
      e.skin = e.skin || (e.char && BC.data && BC.data.CHARACTERS && BC.data.CHARACTERS[e.char] ? BC.data.CHARACTERS[e.char].token : SKIN[e.cls]);
      e.skills = (e.skills || []).slice();
      out.push(e);
    });
    return out;
  }
  function crewLevelSkills(c) {
    const C = D.CREW[c.card];
    return (C.skill && c.lvl >= 3) ? [C.skill] : [];
  }
  // P1 deployment: hero c1, pawns row 2 left→right by level, others row 1, allies/violet after the crew on row 2.
  function autoDeploy(units) {
    const row1 = ['d1', 'b1', 'e1', 'a1', 'f1'], row2 = ['a2', 'b2', 'c2', 'd2', 'e2', 'f2'];
    const pref = { Q:0, R:1, N:2, B:3 };
    const placed = {}, taken = { c1:true };
    units.forEach(function (u) { if (u.crewUid === 'hero') placed[u.id] = 'c1'; });
    const pawns = units.filter(function (u) { return u.cls === 'P' && !u.extra; }).sort(function (a, b) { return b.lvl - a.lvl; });
    const extras = units.filter(function (u) { return u.extra; });
    const others = units.filter(function (u) { return u.cls !== 'P' && !u.extra && u.crewUid !== 'hero'; }).sort(function (a, b) { return (pref[a.cls] - pref[b.cls]) || (b.lvl - a.lvl); });
    function put(u, rows) { for (let i = 0; i < rows.length; i++) if (!taken[rows[i]]) { taken[rows[i]] = true; placed[u.id] = rows[i]; return; } }
    pawns.forEach(function (u) { put(u, row2.concat(row1)); });
    others.forEach(function (u) { put(u, row1.concat(row2)); });
    extras.forEach(function (u) { put(u, row2.concat(row1)); });
    return placed;
  }
  function skirmishUnits(s, lineupId, opts) {
    opts = opts || {};
    const L = D.LINEUPS[lineupId];
    const h = s.hero, H = D.HEROES[h.id];
    const units = [{ id:'hero', crewUid:'hero', cls:'K', lvl:D.HERO_LEVEL(h.stats.steel), char:H.char, name:H.name, skills:[H.skirmishSkill],
                     arquebus: hasItem(s, 'arquebus') && h.shots > 0 }];
    const pick = opts.crewUids ? s.crew.filter(function (c) { return opts.crewUids.indexOf(c.uid) >= 0; }) : s.crew.slice(0, D.CREW_MAX);
    pick.forEach(function (c) {
      const C = D.CREW[c.card];
      units.push({ id:c.uid, crewUid:c.uid, cls:C.cls, lvl:c.lvl, char:C.char || null, skin:C.skin || null, name:C.fieldName || C.name,
                   skills:crewLevelSkills(c), l5:c.lvl >= 5, hpBonus: c.lvl >= 4 ? 1 : 0, rim:c.lvl >= 5 ? 'gold' : null });
    });
    (L.allies || []).forEach(function (a, i) { units.push({ id:'ally' + i, crewUid:null, cls:a.cls, lvl:a.lvl, skin:SKIN[a.cls], name:'Loaned pawn', skills:[], extra:true, rim:'#2F6FD6' }); });
    for (let i = 0; i < (opts.violet || 0); i++) units.push({ id:'violet' + i, crewUid:null, cls:'P', lvl:2, skin:D.CREW.violetPawn.skin, name:D.CREW.violetPawn.name, skills:[], extra:true, rim:D.CREW.violetPawn.rim });
    const auto = autoDeploy(units);
    units.forEach(function (u) { u.sq = (opts.layout && opts.layout[u.id]) || auto[u.id]; });
    return units;
  }
  // BUILD_SPEC §5.10: campaign → MatchState through BC.engine.newMatch.
  function buildSkirmish(s, lineupId, opts) {
    opts = opts || {};
    if (!BC.engine || !BC.engine.newMatch) throw new Error('campaign: BC.engine is not loaded');
    const L = D.LINEUPS[lineupId];
    const faction = opts.faction || (L.faction === 'byHunter' ? lowerArmy(s) : L.faction);
    const terrain = { forest:[], palisade:[], water:[], ford:[] };
    Object.keys(L.terrain || {}).forEach(function (k) { terrain[k] = L.terrain[k].slice(); });
    const p1 = skirmishUnits(s, lineupId, opts);
    const p2 = lineupPieces(s, lineupId);
    const leader = p2.find(function (e) { return e.leader; });
    const heroUnit = p1[0];
    const cfg = {
      board:'skirmish6', tier:1, mode:'skirmish', armies:{ p1:'crew', p2:faction }, ai:{ p1:null, p2:'veteran' }, human:['p1'],
      decks:{ p1:[], p2:[] }, dice:opts.dice || 'app', seed:(rng().hash32(s.seed, s.tick, 0x5c1) >>> 0), speed:opts.speed || 'standard',
      skirmish:{ lineup:lineupId, initiator:opts.initiator || 'p1', cap:L.cap, levels:true, terrain:terrain, ambush:!!L.ambush,
                 leaderId: leader ? 'p2-' + leader.sq : null, stratagems:s.stratagems.slice(0, D.STRAT_MAX), heroId:s.hero.id,
                 tongue:s.hero.stats.tongue, shots: heroUnit.arquebus ? 1 : 0, trainingWheels:!!opts.trainingWheels,
                 coach: (L.coachIfNoMatch && (opts.coach != null ? opts.coach : s.progressMatches === 0)) ? D.COACH_M1 : null, finale:!!L.finale },
      setup:{
        p1: p1.map(function (u) {
          const x = { sq:u.sq, cls:u.cls, lvl:u.lvl, char:u.char || null, name:u.name, skills:u.skills.concat(u.arquebus ? ['arquebus'] : []),
                      hpBonus:u.hpBonus || 0, crewUid:u.crewUid, id:'p1-' + u.id };
          if (u.skin) x.skin = u.skin;
          if (u.rim) x.rim = u.rim;
          return x;
        }),
        p2: p2.map(function (e) {
          const x = { sq:e.sq, cls:e.cls, lvl:e.lvl, char:e.char || null, skills:e.skills, leader:!!e.leader, skin:e.skin };
          if (e.name) x.name = e.name;
          if (e.rim) x.rim = e.rim;
          return x;
        })
      }
    };
    if (opts.engineCfg) Object.assign(cfg, opts.engineCfg);
    return BC.engine.newMatch(cfg);
  }
  // Read a finished (or abandoned) match into the §5.10 result record.
  function skirmishResult(s, match, opts) {
    opts = opts || {};
    const retreat = !!(opts.retreat || (match && match.over && match.over.retreat));
    const won = retreat ? false : !!(match && match.over && match.over.winner === 'p1');
    const alive = {}, kills = {};
    (match ? match.board : []).forEach(function (pc) { if (pc && pc.side === 'p1' && pc.crewUid) { alive[pc.crewUid] = true; kills[pc.crewUid] = pc.stars || 0; } });
    const deployed = (s.skirmish && s.skirmish.crewUids) || s.crew.slice(0, D.CREW_MAX).map(function (c) { return c.uid; });
    const captured = deployed.filter(function (u) { return !alive[u]; });
    const xp = {};
    deployed.forEach(function (u) { xp[u] = ((opts.kills && opts.kills[u]) || kills[u] || 0) + (won ? 1 : 0); });
    const P1 = match && match.players && match.players.p1;
    const used = [];
    if (P1 && match.cfg && match.cfg.skirmish) {
      const left = P1.stratagems.slice();
      match.cfg.skirmish.stratagems.forEach(function (id) { const i = left.indexOf(id); if (i >= 0) left.splice(i, 1); else used.push(id); });
    }
    return { won:won, capturedCrewUids:captured, xpGains:xp, retreat:retreat, heroCaptured: match ? !alive.hero : false,
             arquebusUsed: !!(P1 && Object.keys(P1.skillUses || {}).some(function (k) { return /:arquebus$/.test(k) && P1.skillUses[k] > 0; })),
             stratagemsUsed: used };
  }
  function doFinishSkirmish(s, opts, ev) {
    if (!s.skirmish) throw new Error('campaign: no skirmish');
    opts = opts || {};
    const m = s.skirmish.match;
    if (!opts.retreat && !(m && m.over)) throw new Error('campaign: the skirmish is not over');
    doApplySkirmishResult(s, skirmishResult(s, m, opts), ev);
  }
  function doApplySkirmishResult(s, res, ev) {
    const sk = s.skirmish;
    if (!sk) throw new Error('campaign: no skirmish');
    const L = D.LINEUPS[sk.lineup];
    const ctx = { source:sk.context.source, macros: sk.context.source.kind === 'step' ? (questOf(sk.context.source.id).macros || {}) : {} };
    // XP and losses
    Object.keys(res.xpGains || {}).forEach(function (u) { const c = s.crew.find(function (x) { return x.uid === u; }); if (c) c.xp += res.xpGains[u]; });
    (res.stratagemsUsed || []).forEach(function (id) { const i = s.stratagems.indexOf(id); if (i >= 0) s.stratagems.splice(i, 1); });
    if (res.arquebusUsed) s.hero.shots = Math.max(0, s.hero.shots - 1);
    s.phase = sk.phaseBefore;
    s.skirmish = null;
    ev.push({ t:'skirmishEnd', won:res.won, lineup:sk.lineup });
    if (res.won) {
      s.ledger.won++;
      log(s, ev, 'Victory over ' + (L.name || 'the enemy') + '.', { kind:'skirmishWon', lineup:sk.lineup });
      applyEffects(s, sk.context.win, ctx, ev);
      applyEffects(s, sk.context.spoils, ctx, ev);
      if (sk.context.source.patrol) { s.patrolsBeaten[sk.context.source.patrol] = true; log(s, ev, 'The patrol limps back to camp. It will not walk its loop again today.', { kind:'patrolBeaten', id:sk.context.source.patrol }); }
      if (ctx.moved) s.queue = s.queue.filter(function (q) { return q.tile === ctx.moved; });
      if (L.finale) { ending(s, sk.lineup === 'finaleA' ? 'A' : 'B', ev); return; }
    } else {
      if (L.finale) {   // the hero Falls and the finale replays at once with full Wounds
        s.hero.wounds = s.hero.maxWounds;
        log(s, ev, 'You fall on the slope of Matsuo — and rise again. The Hour of the Horse has not ended.', { kind:'finaleRetry' });
        s.crew = s.crew.filter(function (c) { return res.capturedCrewUids.indexOf(c.uid) < 0; });
        startFight(s, { lineup:sk.lineup, initiator:'hero' }, sk.context.source, ev);
        s.skirmish.violet = sk.violet;
        if (BC.engine && BC.engine.newMatch) s.skirmish.match = buildSkirmish(s, sk.lineup, { initiator:'p1', violet:sk.violet });
        return;
      }
      s.crew = s.crew.filter(function (c) { return res.capturedCrewUids.indexOf(c.uid) < 0; });
      log(s, ev, (res.retreat ? 'You fell back from ' : 'Defeat at the hands of ') + (L.name || 'the enemy') + '.', { kind:'skirmishLost', lineup:sk.lineup });
      if (sk.context.source && sk.context.source.kind === 'step' && D.MISSIONS[sk.context.source.id]) s.flags['lost_' + sk.context.source.id] = true;
      if (res.capturedCrewUids.length) log(s, ev, res.capturedCrewUids.length + ' of your crew were taken.', { kind:'crewLost', uids:res.capturedCrewUids });
      applyEffects(s, sk.context.lose, ctx, ev);
      s.queue = s.queue.filter(function (q) { return q.kind === 'enc' && q.id === 'hunter'; });   // what was waiting on this tile is gone
      if (sk.context.source.id === 'sentry' && s.hero.pos === 'B8') stepAway(s, ev);
      if (!res.retreat) { s.hero.wounds = Math.max(0, s.hero.wounds - 1); if (s.hero.wounds === 0) ctx.fallen = true; }
    }
    if (ctx.fallen) { fallen(s, ev); return; }
    openNext(s, ev);
    s.tick++; s.dieK = 0;
  }

  // ------------------------------------------------------------------ WORLD / NIGHT / MARCH / TENT
  function doEndTurn(s, ev) {
    if (s.phase !== 'day' && s.phase !== 'march') throw new Error('campaign: cannot end turn during ' + s.phase);
    if (s.pending) throw new Error('campaign: resolve the pending roll first');
    s.encounter = null; s.queue = [];
    world(s, ev);
  }
  function world(s, ev) {
    const h = s.hero, start = [];
    if (s.phase === 'day') Object.keys(MAP.patrols).forEach(function (id) {
      if (!patrolActive(s, id)) return;
      s.patrols[id] = (s.patrols[id] + 1) % MAP.patrols[id].loop.length;
      const P = MAP.patrols[id], t = patrolTile(s, id);
      if (t === h.pos && heroVisible(s) && (s.heat >= 1 || s.standing[P.faction] <= -2)) start.push({ kind:'enc', id: P.faction === 'east' ? 'patrolEast' : 'patrolWest', tile:t, patrol:id });
    });
    if (heroVisible(s)) s.hunters.forEach(function (hu) { const path = hunterStepPlan(s, hu); if (path.length) { hu.pos = path[path.length - 1]; ev.push({ t:'hunterMove', id:hu.id, path:path }); } });
    const open = !isHideout(h.pos) && !isSanctuary(h.pos) && !rough(h.pos);
    s.heat5Streak = (s.heat === 5 && open) ? s.heat5Streak + 1 : 0;
    if (isHideout(h.pos) && s.heat > 0) { setHeat(s, s.heat - 1, ev); log(s, ev, 'Nobody looks for you in ' + tileName(h.pos) + '. (Heat −1)', { kind:'hideout' }); }
    ['nextMove1', 'fogbank', 'guide'].forEach(function (k) { if (h[k] > 0) h[k]--; });
    s.turn = { moved:false, acted:false, from:h.pos, path:[], closed:{} };
    s.tick++; s.dieK = 0;
    if (s.phase === 'march') {
      s.marchLeft--;
      if (s.marchLeft <= 0) { endMarch(s, ev); return; }
      turnStart(s, start, ev);
      return;
    }
    s.hour++;
    if (s.day === 4 && s.hour === D.MISSIONS.M4.deadlineHour && s.missions.M4 === 'none') {
      applyEffects(s, D.MISSIONS.M4.onDeadline, {}, ev);
      log(s, ev, 'Sakon springs his trap at the Kuise without you. History happens.', { kind:'deadline', mission:'M4' });
    }
    if (s.day <= 4 && s.hour >= MAP.turnsPerDay[s.day]) { night(s, ev); return; }
    if (s.day === 5 && s.hour >= MAP.turnsPerDay[5]) { tent(s, ev); return; }
    turnStart(s, start, ev);
  }
  function turnStart(s, start, ev) {
    const q = [];
    s.hunters.forEach(function (hu) { if (hunterSees(s, hu)) q.push({ kind:'enc', id:'hunter', tile:s.hero.pos, hunterId:hu.id, faction:hu.faction }); });
    if (s.heat === 5 && s.heat5Streak >= 3) { q.push({ kind:'enc', id:'eliteSquad', tile:s.hero.pos, faction:lowerArmy(s) }); s.heat5Streak = 0; }
    start.forEach(function (x) { q.push(x); });
    if (s.phase === 'march' && s.missions.M5 === 'none') q.push({ kind:'step', id:'M5', stepId:'choose', tile:s.hero.pos });
    s.queue = q;
    ev.push({ t:'turn', day:s.day, hour:s.hour, phase:s.phase, marchLeft:s.marchLeft });
    openNext(s, ev);
  }
  function night(s, ev) {
    s.phase = 'night';
    const led = { day:s.day, raid:null, income:0, upkeep:0, deserted:[], healed:false, heat:s.heat, drift:0, failed:[], markers:[], freeMoxa:false };
    // 1. raid (before income)
    if (!s.flags.denBeaten) {
      const r = roll(s, 8), d = D.DISTRICTS[r - 1];
      led.raid = { face:r, tile:d.tile };
      if (s.districts[d.tile] === 'player') {
        if (s.takenToday.indexOf(d.tile) >= 0) { led.raid.result = 'wait'; log(s, ev, D.NIGHT_LINES.raidWait, { kind:'raid' }); }
        else { s.districts[d.tile] = 'bandit'; led.raid.result = 'raided'; log(s, ev, D.NIGHT_LINES.raided.replace('{name}', d.name), { kind:'raid', tile:d.tile }); }
      } else { led.raid.result = 'miss'; }
    } else led.raid = { result:'none' };
    // 2. income
    D.DISTRICTS.forEach(function (d) { if (s.districts[d.tile] === 'player') led.income += d.income; });
    addSilver(s, led.income);
    // 3. upkeep (Kozeki −1); desertion when broke
    function upkeepNow() { return Math.max(0, Math.floor(s.crew.length / 2) * D.UPKEEP_PER_2_CREW - (owned(s, 'C6') ? 1 : 0)); }
    if (s.crew.length && s.silver < upkeepNow()) {   // can't pay: the lowest-level card leaves; the rest take what there is
      let lo = 0;
      for (let i = 1; i < s.crew.length; i++) { const a = s.crew[i], b = s.crew[lo]; if (a.lvl < b.lvl || (a.lvl === b.lvl && a.xp <= b.xp)) lo = i; }
      const gone = s.crew.splice(lo, 1)[0];
      led.deserted.push(gone.uid); s.ledger.deserted++;
      log(s, ev, D.NIGHT_LINES.desert.replace('{name}', D.CREW[gone.card].fieldName || D.CREW[gone.card].name), { kind:'desert', uid:gone.uid });
    }
    led.upkeep = Math.min(s.silver, upkeepNow());
    s.silver -= led.upkeep; s.ledger.spent += led.upkeep;
    // 4. heal on an owned district or sanctuary
    if ((owned(s, s.hero.pos) || isSanctuary(s.hero.pos)) && s.hero.wounds < s.hero.maxWounds) { s.hero.wounds++; led.healed = true; }
    if (owned(s, 'C2') && itemCount(s, 'moxa') < 2) { s.hero.items.push('moxa'); led.freeMoxa = true; }
    // 5. heat −1 (floor 2 under a bounty)
    const floor = (s.standing.east <= -3 || s.standing.west <= -3) ? 2 : 0;
    setHeat(s, Math.max(floor, s.heat - 1), ev);
    led.heat = s.heat;
    // 6. Matsuo drift
    if (s.scale > 0 && s.standing.east < 2) { s.scale--; led.drift = -1; }
    else if (s.scale < 0 && s.standing.west < 2) { s.scale++; led.drift = 1; }
    if (led.drift) log(s, ev, D.NIGHT_LINES.drift, { kind:'drift' });
    // 7. today's missions not started
    Object.keys(D.MISSIONS).forEach(function (id) {
      const M = D.MISSIONS[id];
      if (M.deadline === 'night' && M.day === s.day && s.missions[id] === 'none') { applyEffects(s, M.onDeadline, {}, ev); led.failed.push(id); }
    });
    // 8. two new markers (d8 column, d10 row; re-roll onto a location, river or an existing marker)
    for (let k = 0; k < 2; k++) {
      let t, guard = 0;
      do { t = tn(roll(s, 8) - 1, roll(s, 10) - 1); } while ((terrainAt(t) === 'L' || terrainAt(t) === 'W' || s.markers.indexOf(t) >= 0 || t === s.hero.pos) && ++guard < 60);
      s.markers.push(t); led.markers.push(t);
    }
    // 9. resets
    s.takenToday = []; s.usedToday = {}; s.patrolsBeaten = {}; s.investigatedToday = {}; s.rumoursToday = 0; s.hero.skillUsedToday = false;
    const si = s.intel.indexOf('shimazu'); if (si >= 0) s.intel.splice(si, 1);
    led.silver = s.silver;
    s.ledger.nights.push(s.silver);
    ev.push({ t:'night', ledger:led });
    s.tick++; s.dieK = 0;
    if (s.day === 4) {
      s.phase = 'march'; s.marchLeft = MAP.marchTurns;
      log(s, ev, D.MISSIONS.M5.steps[0].line, { kind:'march' });
      turnStart(s, [], ev);
    } else {
      s.day++; s.hour = 0; s.phase = 'day';
      turnStart(s, [], ev);
    }
  }
  function endMarch(s, ev) {
    if (s.phase !== 'march') return;
    applyEffects(s, D.MISSIONS.M5.onMarchEnd, {}, ev);
    s.marchLeft = 0; s.day = 5; s.hour = 0; s.phase = 'day';
    s.encounter = null; s.queue = [];
    s.turn = { moved:false, acted:false, from:s.hero.pos, path:[], closed:{} };
    heatResponses(s, ev);   // West HQ is now B3
    log(s, ev, 'Dawn, 21 October. Fog fills the valley to the height of a man.', { kind:'dawn5' });
    s.tick++; s.dieK = 0;
    turnStart(s, [], ev);
  }
  function tent(s, ev) {
    s.encounter = null; s.queue = [];
    const t = s.hero.pos;
    if (t !== 'B8' && t !== 'C9') { ending(s, 'bystander', ev); return; }
    s.phase = 'tent';
    log(s, ev, D.TENT.intro, { kind:'tent' });
    if (s.scale >= 4) { s.tent = { mode:'A' }; log(s, ev, D.TENT.east, { kind:'tent' }); startFinale(s, 'finaleA', 2, ev); return; }
    if (s.scale <= -4) { s.tent = { mode:'B' }; log(s, ev, D.TENT.west, { kind:'tent' }); startFinale(s, 'finaleB', 2, ev); return; }
    s.tent = { mode:'check' };
    log(s, ev, '"' + D.LINES['hideaki.tent'] + '"', { kind:'tent', speaker:'hideaki' });
    ev.push({ t:'tentCheck' });
  }
  function tentTerms(s, side, verb) {
    const stat = verb === 'intimidate' ? 'steel' : 'tongue';
    const b = [{ label:STAT_LABEL[stat], v:s.hero.stats[stat] }];
    if (s.standing.matsuo) b.push({ label:'Matsuo Standing', v:s.standing.matsuo });
    if (hasIntel(s, 'terms')) b.push({ label:'Terms on the table', v:2 });
    if (side === 'east' && s.flags.m3ito) b.push({ label:'You held the fort for Itō', v:2 });
    if (side === 'east' && hasIntel(s, 'kikkawa')) b.push({ label:'Kikkawa\'s pact', v:1 });
    const need = clamp(D.TENT.dc - sumB(b), 2, 20);
    return { dc:D.TENT.dc, stat:stat, bonuses:b, need:need, p:pOf(need), text:(verb === 'intimidate' ? 'Intimidate' : 'Talk') + ' · DC ' + D.TENT.dc + ' · ' + termsText(b, STAT_LABEL[stat]) + ' · need ' + need + '+ · ' + Math.round(pOf(need) * 100) + '%' };
  }
  function doTentCheck(s, side, verb, opts, ev) {
    opts = opts || {};
    if (s.phase !== 'tent' || !s.tent || s.tent.mode !== 'check') throw new Error('campaign: no Tent Check now');
    if (side !== 'east' && side !== 'west') throw new Error('campaign: tent side must be east or west');
    const T = tentTerms(s, side, verb);
    const f = opts.face != null ? opts.face : d20(s);
    const c = check(0, T.dc, sumB(T.bonuses), f);
    ev.push({ t:'roll', kind:'tent', side:side, verb:verb, face:c.face, need:c.need, ok:c.ok, nat:c.nat });
    if (!c.ok && s.hero.insp > 0 && !opts.autoAccept) { s.pending = { where:'tent', side:side, verb:verb, res:c, canReroll:true, canSkill:false }; ev.push({ t:'pending', canReroll:true }); return; }
    tentOutcome(s, side, c.ok, ev);
  }
  function resolveTentPending(s, choice, opts, ev) {
    const P = s.pending; s.pending = null;
    if (choice === 'reroll') { s.hero.insp--; doTentCheck(s, P.side, P.verb, opts, ev); return; }
    tentOutcome(s, P.side, false, ev);
  }
  function tentOutcome(s, side, ok, ev) {
    if (ok) { log(s, ev, side === 'east' ? D.TENT.east : D.TENT.west, { kind:'tent' }); startFinale(s, side === 'east' ? 'finaleA' : 'finaleB', 2, ev); }
    else { log(s, ev, D.TENT.freeze, { kind:'tent' }); startFinale(s, 'finaleA', 0, ev); }
  }
  function startFinale(s, lineup, violet, ev) {
    s.tent.finale = lineup; s.tent.violet = violet;
    s.missions.M6 = 'active';
    s.phase = 'day';   // phaseBefore for the skirmish record; the finale never returns to the map
    startFight(s, { lineup:lineup, initiator:'hero' }, { kind:'finale', id:'M6', tile:s.hero.pos }, ev);
    s.skirmish.phaseBefore = 'tent';
    s.skirmish.violet = violet;
    if (BC.engine && BC.engine.newMatch) s.skirmish.match = buildSkirmish(s, lineup, { initiator:'p1', violet:violet });
  }
  function ending(s, id, ev) {
    const E = D.ENDINGS[id];
    const R = (BC.data && BC.data.RENOWN && BC.data.RENOWN.campaign) || null;
    if (!R) throw new Error('campaign: BC.data.RENOWN is not loaded');
    const renown = { ending:R[D.ENDING_RENOWN_KEY[id]], timuraji: s.flags.timuraji ? R.timuraji : 0, silver: Math.min(R.perSilverMax, R.perSilver * s.silver) };
    renown.total = renown.ending + renown.timuraji + renown.silver;
    const text = E.text || D.ENDINGS[E.baseText].text;
    const epilogues = [D.EPILOGUES[s.hero.id]];
    const other = s.hero.id === 'musashi' ? 'okuni' : 'musashi';
    if (s.crew.some(function (c) { return c.card === other + 'Crew'; })) epilogues.push(D.EPILOGUES[other]);
    epilogues.push(s.flags.denBeaten ? D.EPILOGUES.genbaBeaten : D.EPILOGUES.genbaFree);
    s.missions.M6 = id === 'bystander' ? 'failed' : 'done';
    s.ending = { id:id, title:E.title, text:text, coda:E.coda || null, banner:E.banner || null, codex:E.codex, renown:renown, epilogues:epilogues,
                 timuraji:!!s.flags.timuraji, silver:s.silver };
    s.phase = 'ended'; s.encounter = null; s.queue = []; s.skirmish = null;
    ev.push({ t:'ending', id:id });
  }

  // ------------------------------------------------------------------ Fallen, exits, crew, items, stats
  function fallen(s, ev) {
    const h = s.hero, from = h.pos;
    const spots = ['F6', 'D7'].concat(owned(s, 'D5') ? ['D5'] : []);
    let best = spots[0];
    spots.forEach(function (t) { if (cheb(from, t) < cheb(from, best)) best = t; });
    h.pos = best; h.wounds = h.maxWounds;
    s.silver = Math.floor(s.silver / 2);
    const hi = h.items.indexOf('horse'); if (hi >= 0) h.items.splice(hi, 1);
    s.encounter = null; s.queue = []; s.pending = null; s.travel = null;
    if (s.skirmish) { s.phase = s.skirmish.phaseBefore; s.skirmish = null; }
    s.ledger.fallen++;
    revealAround(s, best);
    setHeat(s, 0, ev);
    log(s, ev, 'You fall — and wake at ' + tileName(best) + ' with half your silver and none of your pride.', { kind:'fallen', tile:best });
    ev.push({ t:'fallen', tile:best });
    if (s.phase === 'march') { world(s, ev); return; }
    if (s.phase !== 'day') return;
    s.turn = { moved:false, acted:false, from:best, path:[], closed:{} };
    s.hour++;
    s.tick++; s.dieK = 0;
    if (s.day <= 4 && s.hour >= MAP.turnsPerDay[s.day]) { night(s, ev); return; }
    if (s.day === 5 && s.hour >= MAP.turnsPerDay[5]) { tent(s, ev); return; }
    turnStart(s, [], ev);
  }
  function leaveBoard(s, reenter, ev) {
    if (MAP.exits.indexOf(s.hero.pos) < 0) throw new Error('campaign: not on an exit');
    if (MAP.exits.indexOf(reenter) < 0) throw new Error('campaign: re-enter at an exit');
    log(s, ev, 'You walk off the board. Two turns pass on the far side of the hills.', { kind:'exit' });
    setHeat(s, 0, ev);
    s.offBoard = true;
    const day0 = s.day;
    world(s, ev);
    if (s.phase === 'day' && s.day === day0) { s.encounter = null; s.queue = []; world(s, ev); }
    s.offBoard = false;
    if (s.phase === 'day' || s.phase === 'march') {
      s.hero.pos = reenter; revealAround(s, reenter);
      s.encounter = null; s.queue = [];
      turnStart(s, [], ev);
    }
  }
  function doLevelUp(s, uid, ev) {
    const c = s.crew.find(function (x) { return x.uid === uid; });
    if (!c) throw new Error('campaign: no crew ' + uid);
    const why = levelUpBlocked(s, c);
    if (why) { ev.push({ t:'refused', reason:why }); return; }
    const L = D.LEVELS[c.lvl + 1];
    s.silver -= L.silver; s.ledger.spent += L.silver;
    c.lvl++;
    log(s, ev, (D.CREW[c.card].fieldName || D.CREW[c.card].name) + ' trains overnight: L' + c.lvl + '.', { kind:'levelUp', uid:uid, lvl:c.lvl });
  }
  function levelUpBlocked(s, c) {
    if (c.lvl >= 5) return 'Already L5';
    if (!(owned(s, s.hero.pos) || s.hero.pos === 'D5')) return 'Train at an owned district or the Fuwa-ya';
    const L = D.LEVELS[c.lvl + 1];
    if (c.xp < L.xp) return 'Needs ' + L.xp + ' XP';
    if (s.silver < L.silver) return 'Needs ' + L.silver + ' silver';
    return null;
  }
  function doAssignXp(s, uid, ev) {
    const c = s.crew.find(function (x) { return x.uid === uid; });
    if (!c || !s.pendingXp) throw new Error('campaign: no XP to assign');
    c.xp += s.pendingXp; s.pendingXp = 0;
    ev.push({ t:'xp', uid:uid });
  }
  function doSpendStat(s, stat, ev) {
    if (!s.hero.statPoints) throw new Error('campaign: no stat point');
    if (STATS.indexOf(stat) < 0) throw new Error('campaign: bad stat ' + stat);
    if (s.hero.stats[stat] >= D.STAT_MAX) { ev.push({ t:'refused', reason:'Stat is at +' + D.STAT_MAX }); return; }
    s.hero.stats[stat]++; s.hero.statPoints--;
    ev.push({ t:'stat', stat:stat });
  }
  function doUseItem(s, id, ev) {
    const I = D.ITEMS[id];
    if (!I || !I.use || !hasItem(s, id)) throw new Error('campaign: cannot use ' + id);
    if (s.phase === 'skirmish') throw new Error('campaign: not during a skirmish');
    if (id === 'moxa' && s.hero.wounds >= s.hero.maxWounds) { ev.push({ t:'refused', reason:'No wounds to heal' }); return; }
    if (I.consumed) takeItem(s, id);
    applyEffects(s, I.use, {}, ev);
    log(s, ev, 'You use ' + I.name + '.', { kind:'use', id:id });
  }
  function doRelease(s, uid, ev) { const i = s.crew.findIndex(function (c) { return c.uid === uid; }); if (i < 0) throw new Error('campaign: no crew ' + uid); s.crew.splice(i, 1); ev.push({ t:'release', uid:uid }); }
  function doDrop(s, id, ev) { if (!hasItem(s, id)) throw new Error('campaign: no item ' + id); takeItem(s, id); if (id === 'arquebus') s.hero.shots = 0; ev.push({ t:'drop', id:id }); }
  function doDiscardStrat(s, id, ev) { const i = s.stratagems.indexOf(id); if (i < 0) throw new Error('campaign: no stratagem ' + id); s.stratagems.splice(i, 1); ev.push({ t:'discardStrat', id:id }); }
  // Decisions the UI must ask for before play continues (over-full crew/slots/stratagems, stat points, chest XP).
  function decisions(s) {
    const out = [];
    if (s.crew.length > D.CREW_MAX) out.push({ kind:'releaseCrew', over:s.crew.length - D.CREW_MAX });
    const slots = s.hero.items.filter(function (i) { return D.ITEMS[i].slot; }).length;
    if (slots > D.INVENTORY_SLOTS) out.push({ kind:'dropItem', over:slots - D.INVENTORY_SLOTS });
    if (s.stratagems.length > D.STRAT_MAX) out.push({ kind:'discardStrat', over:s.stratagems.length - D.STRAT_MAX });
    if (s.hero.statPoints) out.push({ kind:'stat', points:s.hero.statPoints });
    if (s.pendingXp && s.crew.length) out.push({ kind:'xp', amount:s.pendingXp });
    return out;
  }
  /** every modifier printed separately (GDD §4.8): "TONGUE +1 · Rain −1"; the stat always shows, other zero terms are omitted */
  function termsText(bonuses, statLabel) {
    const parts = (bonuses || []).filter(function (x) { return x.v || x.label === statLabel; }).map(function (x) { return x.label + ' ' + sign(x.v); });
    if (!parts.length) return statLabel ? statLabel + ' +0' : '+0';
    return parts.join(' · ');
  }
  function inventoryOptions(s) {   // M2 "read the letter by lamplight" lives in the inventory menu
    const out = [];
    Object.keys(D.MISSIONS).forEach(function (id) {
      (D.MISSIONS[id].steps || []).forEach(function (st) {
        if (st.menu !== 'inventory' || !holds(s, st.when)) return;
        st.options.forEach(function (o, i) {
          const key = id + '.' + st.id + '.o' + i;
          const tr = rollTerms(s, { o:o }, {}), b = sumB(tr.bonuses), need = clamp(tr.dc - b, 2, 20);
          out.push({ key:key, verb:o.verb, label:o.label, need:need, p:pOf(need), disabled: !!s.usedToday['inv:' + key], reason: s.usedToday['inv:' + key] ? 'Once per Day' : null,
                     text:(VERB_LABEL[o.verb]) + ' · DC ' + tr.dc + ' · ' + termsText(tr.bonuses, STAT_LABEL[o.stat]) + ' · need ' + need + '+ · ' + Math.round(pOf(need) * 100) + '%' });
        });
      });
    });
    return out;
  }
  function doInventoryAct(s, key, opts, ev) {
    opts = opts || {};
    const parts = key.split('.'), st = stepDef(parts[0], parts[1]), o = st && st.options[+parts[2].slice(1)];
    if (!o || !holds(s, st.when)) throw new Error('campaign: no inventory option ' + key);
    if (s.usedToday['inv:' + key]) { ev.push({ t:'refused', reason:'Once per Day' }); return; }
    s.usedToday['inv:' + key] = true;
    const r = { key:key, o:o };
    const c = rollCheck(s, r, opts, false, false);
    ev.push({ t:'roll', key:key, verb:o.verb, face:c.face, faces:c.faces, need:c.need, ok:c.ok, nat:c.nat });
    const eff = c.ok ? (c.nat === 20 ? o.ok.concat(['insp+1']) : o.ok) : (c.nat === 1 ? ['heat+1'] : []);
    applyEffects(s, eff, { macros:D.MISSIONS[parts[0]].macros || {} }, ev);
    s.tick++; s.dieK = 0;
  }

  // ------------------------------------------------------------------ auto-travel
  function setTravel(s, target) { const p = planPath(s, target); s.travel = p ? { target:target, legs:p.legs } : null; return p; }
  function doTravelStep(s, ev) {
    if (!s.travel) return false;
    if (s.encounter || s.pending || s.phase === 'skirmish') { s.travel = null; return false; }
    if (s.hero.pos === s.travel.target) { s.travel = null; return false; }
    let leg = s.travel.legs[0];
    const R = reachable(s);
    if (!leg || !R[leg[leg.length - 1]]) { const p = planPath(s, s.travel.target); if (!p || !p.legs.length) { s.travel = null; return false; } s.travel.legs = p.legs; leg = p.legs[0]; }
    s.travel.legs.shift();
    doMove(s, leg[leg.length - 1], ev);
    const arrived = s.hero.pos === s.travel.target;
    const seen = s.hunters.some(function (h) { return hunterInSight(s, h); });
    if (s.encounter || s.queue.length || seen || arrived || s.phase !== 'day') { s.travel = null; return false; }
    doEndTurn(s, ev);
    if (s.encounter || s.phase !== 'day') { s.travel = null; return false; }
    return true;
  }

  // ------------------------------------------------------------------ data validation (tests 21, 26)
  function eachDslString(fn) {
    function opt(o, where) {
      (o.when || []).forEach(function (c) { fn('cond', c, where); });
      (o.autoIf || []).forEach(function (c) { fn('cond', c, where); });
      (o.mods || []).forEach(function (m) { (m.when || []).forEach(function (c) { fn('cond', c, where); }); });
      ['ok', 'fail', 'crit', 'fumble'].forEach(function (k) { (o[k] || []).forEach(function (e) { fn('eff', e, where); }); });
      if (o.fight) { if (!D.LINEUPS[o.fight.lineup]) throw new Error('DSL: unknown lineup ' + o.fight.lineup + ' at ' + where);
        ['win', 'lose', 'start'].forEach(function (k) { (o.fight[k] || []).forEach(function (e) { fn('eff', e, where); }); }); }
    }
    Object.keys(D.LOCATIONS).forEach(function (t) {
      const L = D.LOCATIONS[t];
      (L.services || []).forEach(function (o, i) { opt(o, t + '.s' + i); });
      (L.onEnter || []).forEach(function (oe) { (oe.when || []).forEach(function (c) { fn('cond', c, t + '.onEnter'); }); (oe.effects || []).forEach(function (e) { fn('eff', e, t + '.onEnter'); }); });
    });
    Object.keys(D.ENCOUNTERS).forEach(function (k) { D.ENCOUNTERS[k].options.forEach(function (o, i) { opt(o, k + '.o' + i); }); });
    function quest(Q, id) {
      Object.keys(Q.macros || {}).forEach(function (m) { Q.macros[m].forEach(function (e) { fn('eff', e, id + '@' + m, Q.macros); }); });
      (Q.onDeadline || []).forEach(function (e) { fn('eff', e, id + '.onDeadline'); });
      (Q.onMarchEnd || []).forEach(function (e) { fn('eff', e, id + '.onMarchEnd'); });
      (Q.steps || []).forEach(function (st) {
        (st.when || []).forEach(function (c) { fn('cond', c, id + '.' + st.id); });
        st.options.forEach(function (o, i) { opt(o, id + '.' + st.id + '.o' + i); });
      });
    }
    Object.keys(D.MISSIONS).forEach(function (k) { quest(D.MISSIONS[k], k); });
    Object.keys(D.JOBS).forEach(function (k) { quest(D.JOBS[k], k); });
    Object.keys(D.EVENTS).forEach(function (k) { (D.EVENTS[k].options || []).forEach(function (o, i) { opt(o, 'event' + k + '.o' + i); }); });
    Object.keys(D.LINEUPS).forEach(function (k) { (D.LINEUPS[k].spoils || []).forEach(function (e) { fn('eff', e, k + '.spoils'); }); });
    Object.keys(D.CHEST).forEach(function (k) { D.CHEST[k].forEach(function (e) { fn('eff', e, 'chest' + k); }); });
    Object.keys(D.ITEMS).forEach(function (k) { (D.ITEMS[k].use || []).forEach(function (e) { fn('eff', e, 'item.' + k); }); });
  }
  function validateData() {
    const errors = [];
    let count = 0;
    eachDslString(function (kind, str, where, macros) {
      count++;
      try {
        if (kind === 'cond') parseCond(str); else {
          const e = parseEffect(str);
          if (e.op === 'macro') {
            const q = /^(M\d|J\d+)/.exec(where);
            const Q = q && questOf(q[1]);
            if (!Q || !Q.macros || !Q.macros[e.name]) throw new Error('DSL: unknown macro @' + e.name);
          }
        }
      } catch (err) { errors.push(where + ': ' + err.message); }
    });
    return { count:count, errors:errors };
  }

  // ------------------------------------------------------------------ public API (pure wrappers + in-place versions)
  function pure(fn) {
    return function () {
      const args = Array.prototype.slice.call(arguments);
      const s = clone(args[0]); const ev = [];
      args[0] = s; args.push(ev);
      fn.apply(null, args);
      return { state:s, events:ev };
    };
  }
  function m_move(s, tile, ev) { doMove(s, tile, ev); }
  function m_act(s, key, opts, ev) { if (Array.isArray(opts)) { ev = opts; opts = {}; } doAct(s, key, opts, ev); }
  function m_resolve(s, choice, opts, ev) { if (Array.isArray(opts)) { ev = opts; opts = {}; } doResolvePending(s, choice, opts, ev); }
  function m_endTurn(s, ev) { doEndTurn(s, ev); }
  function m_stay(s, ev) { stay(s, ev); }
  function m_travel(s, target, ev) { setTravel(s, target); ev.push({ t:'travel', target:target, legs:s.travel ? s.travel.legs.length : 0 }); }
  function m_travelStep(s, ev) { doTravelStep(s, ev); }
  function m_finish(s, opts, ev) { if (Array.isArray(opts)) { ev = opts; opts = {}; } doFinishSkirmish(s, opts, ev); }
  function m_applyResult(s, res, ev) { doApplySkirmishResult(s, res, ev); }
  function m_deploy(s, crewUids, layout, ev) { if (Array.isArray(layout) && !ev) { ev = layout; layout = null; } doDeploy(s, crewUids, layout, ev); }
  function m_tent(s, side, verb, opts, ev) { if (Array.isArray(opts)) { ev = opts; opts = {}; } doTentCheck(s, side, verb, opts, ev); }
  function m_levelUp(s, uid, ev) { doLevelUp(s, uid, ev); }
  function m_assignXp(s, uid, ev) { doAssignXp(s, uid, ev); }
  function m_spendStat(s, stat, ev) { doSpendStat(s, stat, ev); }
  function m_useItem(s, id, ev) { doUseItem(s, id, ev); }
  function m_release(s, uid, ev) { doRelease(s, uid, ev); }
  function m_drop(s, id, ev) { doDrop(s, id, ev); }
  function m_discard(s, id, ev) { doDiscardStrat(s, id, ev); }
  function m_inv(s, key, opts, ev) { if (Array.isArray(opts)) { ev = opts; opts = {}; } doInventoryAct(s, key, opts, ev); }
  function m_leaveBoard(s, reenter, ev) { leaveBoard(s, reenter, ev); }
  function m_effects(s, list, ev) { const ctx = { enc:s.encounter }; applyEffects(s, list, ctx, ev); if (ctx.fallen) fallen(s, ev); }
  function m_world(s, ev) { world(s, ev); }
  function m_night(s, ev) { night(s, ev); }
  function m_fallen(s, ev) { fallen(s, ev); }
  function m_fight(s, lineup, opts, ev) { if (Array.isArray(opts)) { ev = opts; opts = {}; } startFight(s, { lineup:lineup, initiator:opts.initiator || 'hero', win:opts.win, lose:opts.lose, start:opts.start }, opts.source || { kind:'debug', id:lineup, tile:s.hero.pos, hunterId:opts.hunterId || null, faction:opts.faction || null }, ev); }

  const mut = { move:m_move, act:m_act, resolvePending:m_resolve, endTurn:m_endTurn, stay:m_stay, travel:m_travel, travelStep:m_travelStep,
    finishSkirmish:m_finish, applySkirmishResult:m_applyResult, deploy:m_deploy, tentCheck:m_tent, levelUp:m_levelUp, assignXp:m_assignXp,
    spendStat:m_spendStat, useItem:m_useItem, releaseCrew:m_release, dropItem:m_drop, discardStratagem:m_discard, inventoryAct:m_inv,
    leaveBoard:m_leaveBoard, applyEffects:m_effects, world:m_world, night:m_night, fallen:m_fallen, startFight:m_fight };
  const api = { newCampaign:newCampaign, mut:mut };
  Object.keys(mut).forEach(function (k) { api[k] = pure(mut[k]); });
  Object.assign(api, {
    // reads
    reachable:reachable, reachableFrom:reachableFrom, planPath:planPath, options:options, sheet:sheet, npcsAt:npcsAt, ownerOf:ownerOf, hqTile:hqTile,
    hqClosed:hqClosed, patrolPositions:patrolPositions, hunterPlans:hunterPlans, decisions:decisions, inventoryOptions:inventoryOptions,
    tentTerms:tentTerms, levelUpBlocked:function (s, uid) { const c = s.crew.find(function (x) { return x.uid === uid; }); return c ? levelUpBlocked(s, c) : 'No such crew'; },
    lineupPieces:lineupPieces, skirmishUnits:skirmishUnits, buildSkirmish:buildSkirmish, skirmishResult:skirmishResult, autoDeploy:autoDeploy,
    // DSL
    check:check, parseCond:parseCond, parseEffect:parseEffect, holds:holds, validateData:validateData, eachDslString:eachDslString, parsePrice:parsePrice,
    opposedP:opposedP,
    // geometry
    terrainAt:terrainAt, neighbours:neighbours, cheb:cheb, passable:passable, roadLike:roadLike, tiles:function () { return TILES.slice(); }, tileName:tileName,
    isSanctuary:isSanctuary, fogNow:fogNow, rainNow:rainNow, coachFace:function (mod) { return clamp(6 - mod, 2, 19); }
  });
  return { campaign:api };
});
