/* TIMURAJI · Battle Chess — campaign rules v2: "The Ivory Road" (REDESIGN.md §10, scratchpad campaign.md §12–13).
 * Pure: no DOM, no Date, no Math.random. Every mutator returns a NEW state (the input is never touched).
 * Dice: BC.rng.hash32(seed, nodeIndex, k). Data: BC.campData. Matches: BC.engine.newMatch(buildMatchCfg(...)).
 *
 * PUBLIC API (BC.campaign)
 *   newCampaign(seed) → State                     nodeAt(id) → {chapter, node, index, global}
 *   nodeStatus(s, id) → 'locked'|'current'|'cleared'   currentNode(s, n?) → id|null   chapterUnlocked(s, n) → bool
 *   hunterCount(s, id) → 0|1|2                    pendingFor(s, id) → [{scope, mod, ch?}]
 *   squadFormation(s, id) → [{id, cls, lvl, sq, art, mirror, skill, skillFrom, name}]
 *   buildMatchCfg(s, id, {replay}) → engine cfg    describePiece(s, id, piece) → card text for the match screen
 *   startFight(s, id, {replay}) → State (active set; cleared again by load(), J7)
 *   fightResult(s, id, match, kos?) → result       applyFightResult(s, id, result) → State
 *   choiceOdds(s, id) → {talent, by, bonus, need, p}   choose(s, id, 'a'|'b') → {state, roll, effects}
 *   recruit(s, id, charId) → State                camp(s, id) → State
 *   upgradeCost(s, charId) → {cost, ok, reason}    upgrade(s, charId) → State
 *   setSquad(s, ids) → State                      squadCap(s) · inSquad(s, charId) · bench(s)
 *   enterChapter(s, n) → State                    serialize(s, savedAt?) → {v:2, kind:'campaign', savedAt, state}
 *   load(raw) → State|null                        validateData(artExists?) → [errors]
 *   level(s, charId) · rankOf(kos) · effectChips(list) · nodeGold(s, id, replay) · progress(s, n?) → {done, total}
 */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js', './rng.js', './data.js', './data-campaign.js', './engine.js', './cards.js'].forEach(function (p) {
      try { Object.assign(bc, require(p)); } catch (e) { /* later files */ }
    });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  function CD() { return BC.campData; }
  function hash32(a, b, c) { return BC.rng.hash32(a >>> 0, b | 0, c | 0); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function fail(msg) { throw new Error('campaign: ' + msg); }
  function fill(str, vars) { return String(str).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; }); }
  /** {en,ru} template × vars of {en,ru} or plain values → {en,ru} */
  function form(tpl, vars) {
    var out = {};
    ['en', 'ru'].forEach(function (l) {
      var v = {};
      Object.keys(vars || {}).forEach(function (k) { var x = vars[k]; v[k] = x && typeof x === 'object' ? (x[l] || x.en) : x; });
      out[l] = fill(tpl[l] || tpl.en, v);
    });
    return out;
  }

  var HERO = 'musashi';
  var FIGHT_TYPES = { fight: true, heist: true, boss: true };
  var CLASS_ORDER = 'KQRNBP';
  var SLOTS = { K: ['d1'], Q: ['c1', 'e1', 'b1'], R: ['a1', 'f1', 'b1', 'e1'], N: ['b1', 'e1', 'a1', 'f1'], B: ['c1', 'e1', 'b1', 'f1', 'a1'],
    P: ['c2', 'd2', 'b2', 'e2', 'a2', 'f2'] };
  var HUNTER_SQ = ['a6', 'f6', 'a5', 'f5'];
  var RANKS = [{ id: 'recruit', at: 0 }, { id: 'veteran', at: 3 }, { id: 'hero', at: 10 }, { id: 'legend', at: 25 }];
  function rankOf(kos) { var r = RANKS[0]; RANKS.forEach(function (x) { if ((kos || 0) >= x.at) r = x; }); return r.id; }

  // ------------------------------------------------------------------ lookups
  var INDEX = null;
  function index() {
    if (INDEX && INDEX.src === CD()) return INDEX;
    INDEX = { src: CD(), byId: {}, order: [] };
    CD().CHAPTERS.forEach(function (ch) {
      ch.nodes.forEach(function (node, i) {
        INDEX.byId[node.id] = { chapter: ch, node: node, index: i, global: INDEX.order.length };
        INDEX.order.push(node.id);
      });
    });
    return INDEX;
  }
  function nodeAt(id) { var x = index().byId[id]; if (!x) fail('unknown node ' + id); return x; }
  function chapter(n) { var c = CD().CHAPTERS[n - 1]; if (!c) fail('unknown chapter ' + n); return c; }
  function char(id) { var c = CD().CHARS[id]; if (!c) fail('unknown character ' + id); return c; }
  function isFight(node) { return !!FIGHT_TYPES[node.type]; }

  // ------------------------------------------------------------------ state
  function newCampaign(seed) {
    var s = {
      seed: (seed == null ? 1600 : seed) >>> 0, unlocked: 1, chapter: 1, entered: {}, cleared: {}, gold: 0, heat: 0,
      roster: {}, squad: [], waiting: {}, pending: [], choices: {}, attempts: {}, active: null, complete: false, seen: {}
    };
    ['musashi', 'hachibei', 'denkichi', 'kotaro'].forEach(function (id) { joinInPlace(s, id); });
    return s;
  }
  function level(s, id) { return s.roster[id] ? s.roster[id].lvl : 0; }
  function squadCapFor(n) { return chapter(n).squadCap; }
  function squadCap(s) { return squadCapFor(s.unlocked); }
  function inSquad(s, id) { return id === HERO ? !!s.roster[HERO] : s.squad.indexOf(id) >= 0; }
  function bench(s) {
    return Object.keys(CD().CHARS).filter(function (id) { return s.roster[id] && id !== HERO && s.squad.indexOf(id) < 0; });
  }
  /** in place (used on fresh copies only): join at the character's join level; into the squad if there is room */
  function joinInPlace(s, id) {
    var c = char(id);
    if (s.roster[id]) return false;
    s.roster[id] = { lvl: c.joinLvl || 1, fights: 0, wins: 0, kos: 0 };
    if (id !== HERO && s.squad.length < squadCap(s)) s.squad.push(id);
    Object.keys(s.waiting).forEach(function (k) { s.waiting[k] = s.waiting[k].filter(function (x) { return x !== id; }); });
    return true;
  }

  // ------------------------------------------------------------------ road
  function chapterUnlocked(s, n) { return n >= 1 && n <= s.unlocked; }
  function currentNode(s, n) {
    n = n || s.chapter;
    if (!chapterUnlocked(s, n)) return null;
    var nodes = chapter(n).nodes;
    for (var i = 0; i < nodes.length; i++) if (!s.cleared[nodes[i].id]) return nodes[i].id;
    return null;
  }
  function nodeStatus(s, id) {
    var x = nodeAt(id);
    if (s.cleared[id]) return 'cleared';
    return currentNode(s, x.chapter.n) === id ? 'current' : 'locked';
  }
  function progress(s, n) {
    n = n || s.chapter;
    var nodes = chapter(n).nodes;
    return { done: nodes.filter(function (nd) { return !!s.cleared[nd.id]; }).length, total: nodes.length };
  }

  // ------------------------------------------------------------------ heat and hunters
  function hunterCount(s, id) {
    var node = nodeAt(id).node;
    if (!isFight(node) || node.twist === 'bountyStorm') return 0;
    var n = 0;
    CD().ECON.heat.hunters.forEach(function (h) { if (s.heat >= h[0]) n = h[1]; });
    return n;
  }
  function pendingFor(s, id) {
    var x = nodeAt(id);
    if (!isFight(x.node)) return [];
    return s.pending.filter(function (p) {
      if (p.scope === 'next') return true;
      return p.scope === 'boss' && x.node.type === 'boss' && p.ch === x.chapter.n;
    });
  }
  function hasPending(s, id, mod) { return pendingFor(s, id).some(function (p) { return p.mod === mod; }); }

  // ------------------------------------------------------------------ formation (campaign.md §4.2)
  function squadFormation(s, id) {
    var x = nodeAt(id), node = x.node, cap = squadCapFor(x.chapter.n);
    var ids = [HERO].concat(s.squad.slice(0, cap));
    var used = {};
    if (node.ally) used[node.ally.sq] = true;
    var all = [];
    [1, 2].forEach(function (r) { 'abcdef'.split('').forEach(function (f) { all.push(f + r); }); });
    var units = ids.map(function (cid, k) {
      var c = char(cid);
      return { id: cid, k: k, cls: c.cls, lvl: level(s, cid) || c.joinLvl || 1, art: c.art, mirror: !!c.mirror, skill: c.skill,
        skillFrom: c.skillFrom || 3, name: c.name, talent: c.talent };
    });
    units.sort(function (a, b) { return CLASS_ORDER.indexOf(a.cls) - CLASS_ORDER.indexOf(b.cls) || a.k - b.k; });
    units.forEach(function (u) {
      var sq = SLOTS[u.cls].filter(function (q) { return !used[q]; })[0] || all.filter(function (q) { return !used[q]; })[0];
      used[sq] = true; u.sq = sq; delete u.k;
    });
    return units;
  }

  // ------------------------------------------------------------------ match config (campaign.md §6.4)
  function poolNames(x, enemies) {
    var pool = CD().NAME_POOLS[x.chapter.namePool] || CD().NAME_POOLS.jp;
    var taken = enemies.filter(function (e) { return e.name; }).map(function (e) { return e.name.en; }).join(' | ');
    var out = [];
    pool.en.forEach(function (n, i) { if (taken.indexOf(n) < 0) out.push({ en: n, ru: pool.ru[i] }); });
    if (x.chapter.namePool === 'shade') out = out.map(function (n) { return form(CD().NAME_FORMS.shade, { name: n }); });
    return out;
  }
  function maxHpOf(cls, hpBonus, stars) {
    var C = BC.data && BC.data.CLASSES && BC.data.CLASSES[cls];
    var cap = (BC.data && BC.data.STAR_CAP) || 3;
    return (C ? C.hp : 1) + (hpBonus || 0) + ((stars || 0) >= cap ? 1 : 0);
  }
  /** the enemy lineup before pending modifiers: the node's list, or the mirror of your formation (3-5) */
  function enemyLineup(s, id) {
    var x = nodeAt(id), node = x.node;
    if (node.enemy === '@mirror') {
      return squadFormation(s, id).map(function (u) {
        var e = { cls: u.cls, lvl: Math.max(1, u.lvl - 1), sq: u.sq[0] + (7 - +u.sq[1]), art: u.art, mirror: u.mirror,
          name: form(CD().NAME_FORMS.mirror, { name: u.name }), skills: u.lvl >= u.skillFrom ? [u.skill] : [] };
        if (u.id === HERO) e.leader = true;
        return e;
      });
    }
    return (node.enemy || []).map(function (e) { return copy(e); });
  }
  function buildMatchCfg(s, id, opts) {
    opts = opts || {};
    var x = nodeAt(id), node = x.node, ch = x.chapter;
    if (!isFight(node)) fail(id + ' is not a fight');
    var star = hasPending(s, id, 'squadStar'), heroHurt = hasPending(s, id, 'heroHurt');
    var lvlMinus = hasPending(s, id, 'enemyLvl-1'), leaderHurt = hasPending(s, id, 'leaderHurt');
    var p1 = squadFormation(s, id).map(function (u) {
      var skilled = u.lvl >= u.skillFrom, hpB = u.lvl >= 4 ? 1 : 0, st = star ? 1 : 0;
      var e = { sq: u.sq, cls: u.cls, lvl: u.lvl, name: copy(u.name), skin: 'cut/' + u.art + '.webp', skills: skilled ? [u.skill] : [],
        hpBonus: hpB, stars: st, crewUid: u.id, id: 'p1-' + u.id };
      if (u.mirror) e.mirror = true;
      if (u.id === HERO && heroHurt) e.hp = maxHpOf(u.cls, hpB, st) - 1;
      return e;
    });
    if (node.ally) {
      p1.push({ sq: node.ally.sq, cls: node.ally.cls, lvl: node.ally.lvl, name: copy(node.ally.name), skin: 'cut/' + node.ally.art + '.webp',
        leader: true, skills: [], id: 'p1-ally', crewUid: 'ally' });
    }
    var shade = ch.enemyFaction === 'shade';
    var lineup = enemyLineup(s, id);
    var names = poolNames(x, lineup), ni = 0;
    var hunterPool = CD().NAME_POOLS.hunters['ch' + ch.n], hi = 0;
    function hunterName() { var k = hi++ % hunterPool.en.length; return { en: hunterPool.en[k], ru: hunterPool.ru[k] }; }
    var p2 = lineup.map(function (e, i) {
      var stars = (e.stars || 0) + (node.twist === 'veterans' ? 1 : 0), hpB = e.hpBonus || 0;
      var nm = e.name ? copy(e.name) : (e.hunter ? hunterName() : (names[ni++] || { en: 'Foe', ru: 'Враг' }));
      var o = { sq: e.sq, cls: e.cls, lvl: Math.max(1, (e.lvl || 1) - (lvlMinus ? 1 : 0)), name: nm, skin: 'cut/' + e.art + '.webp',
        leader: !!e.leader, skills: (e.skills || []).concat(e.courier ? ['courier'] : []), stars: stars, hpBonus: hpB,
        id: e.hunter ? 'p2-hunter-' + i : 'p2-' + e.sq };
      if (e.leader && leaderHurt) o.hp = maxHpOf(e.cls, hpB, stars) - 1;
      if (e.courier) o.courier = true;
      if (e.hunter) o.hunter = true;
      if (e.mirror) o.mirror = true;
      if ((shade && !e.noShade) || node.enemy === '@mirror') o.rim = 'shade';
      return o;
    });
    var taken = {};
    p2.forEach(function (e) { taken[e.sq] = true; });
    var nh = hunterCount(s, id), placed = 0;
    for (var k = 0; k < HUNTER_SQ.length && placed < nh; k++) {
      var q = HUNTER_SQ[k];
      if (taken[q]) continue;
      taken[q] = true;
      var h = { sq: q, cls: 'N', lvl: ch.base + 1, name: hunterName(), skin: 'cut/' + ch.hunterArt + '.webp', leader: false, skills: [], stars: 0,
        hpBonus: 0, id: 'p2-hunter-w' + placed, hunter: true };
      if (shade) h.rim = 'shade';
      p2.push(h);
      placed++;
    }
    var attempts = s.attempts[id] || 0;
    return {
      board: 'skirmish6', tier: 'basic', mode: 'skirmish',
      armies: { p1: 'squad', p2: ch.enemyFaction }, ai: { p1: null, p2: node.ai || 'veteran' }, human: ['p1'], decks: { p1: [], p2: [] },
      seed: hash32(s.seed, x.global, attempts) >>> 0, speed: 'standard',
      skirmish: { lineup: node.id, initiator: 'p1', cap: node.cap || CD().ECON.defaultCap, levels: true,
        terrain: { forest: [], palisade: [], water: [], ford: [] }, ambush: node.twist === 'ambush', stratagems: [], heroId: HERO, shots: 0,
        finale: node.type === 'boss', capWinner: node.type === 'heist' ? 'p2' : undefined, coach: node.coach ? copy(CD().COACH) : null,
        replay: !!opts.replay },
      setup: { p1: p1, p2: p2 }
    };
  }
  /** what the match screen shows on a campaign piece's character card ({en,ru} objects; null = the class default) */
  function describePiece(s, id, piece) {
    if (!piece) return null;
    var x = nodeAt(id), T = CD();
    var cid = piece.crewUid && T.CHARS[piece.crewUid] ? piece.crewUid : null;
    if (piece.side === 'p1' && cid) {
      var c = T.CHARS[cid], lvl = piece.lvl || level(s, cid);
      return { title: c.tag, bio: c.bio, trait: T.TALENTS[c.talent],
        extra: { level: lvl, skill: lvl >= (c.skillFrom || 3) ? T.SKILL_TEXT[c.skill] : null } };
    }
    if (piece.side === 'p1' && x.node.ally) return { title: char('asandhimitra').tag, bio: char('asandhimitra').bio, trait: null, extra: { level: piece.lvl, skill: null } };
    if (/^p2-hunter/.test(piece.id) || piece.hunter) {
      return { title: { en: 'Bounty hunter · +25 gold', ru: 'Охотник за головами · +25 золота' }, bio: null, trait: null, extra: { level: piece.lvl, skill: null } };
    }
    if (piece.leader && x.node.boss) {
      return { title: x.node.boss.tag, bio: x.node.boss.power, trait: null, extra: { level: piece.lvl, skill: null } };
    }
    if (piece.side === 'p2' && piece.leader) {      // a named gang leader: its own title, never the bare class name
      var ent = (Array.isArray(x.node.enemy) ? x.node.enemy : []).filter(function (e) { return e.leader && 'p2-' + e.sq === piece.id; })[0];
      var sk0 = (piece.skills || []).filter(function (k) { return T.SKILL_TEXT[k]; })[0];
      return { title: (ent && ent.title) || { en: 'Gang leader', ru: 'Главарь' }, bio: null, trait: null,
        extra: { level: piece.lvl, skill: sk0 ? T.SKILL_TEXT[sk0] : null } };
    }
    var sk = (piece.skills || []).filter(function (k) { return T.SKILL_TEXT[k]; })[0];
    return { title: null, bio: null, trait: null, extra: { level: piece.lvl, skill: sk ? T.SKILL_TEXT[sk] : null } };
  }

  // ------------------------------------------------------------------ fights
  function nodeGold(s, id, replay) {
    var x = nodeAt(id), node = x.node;
    if (!isFight(node)) return 0;
    return replay ? CD().ECON.replay[node.type][x.chapter.n - 1] : (node.gold || 0);
  }
  function startFight(s, id, opts) {
    if (!isFight(nodeAt(id).node)) fail(id + ' is not a fight');
    var st = nodeStatus(s, id);
    if (st === 'locked') fail(id + ' is locked');
    var t = copy(s);
    t.active = { node: id, replay: st === 'cleared' || !!(opts && opts.replay) };
    return t;
  }
  /** match = the final BC.engine state; kos = optional {pieceId: n} (the match screen's tally, which counts K.O.s by troops who later fell) */
  function fightResult(s, id, match, kos) {
    var x = nodeAt(id), node = x.node, E = CD().ECON;
    var won = !!(match && match.over && match.over.winner === 'p1');
    var replay = !!s.cleared[id];
    var alive = {};
    match.board.forEach(function (p) { if (p) alive[p.id] = p; });
    var setup = (match.cfg.setup && match.cfg.setup.p1) || [];
    var lost = setup.filter(function (e) { return e.id !== 'p1-' + HERO && !(alive[e.id] && alive[e.id].side === 'p1'); }).length;
    var medals = won ? (lost === 0 ? 3 : lost <= 1 ? 2 : 1) : 0;
    var before = replay && s.cleared[id].medals ? s.cleared[id].medals : 0;
    var newMedals = Math.max(0, medals - before);
    var hunters = ((match.cfg.setup && match.cfg.setup.p2) || []).filter(function (e) { return /^p2-hunter/.test(e.id) && !alive[e.id]; }).length;
    var tally = {};
    setup.forEach(function (e) {
      var cid = e.crewUid; if (!cid || !CD().CHARS[cid]) return;
      var n = kos && kos[e.id] != null ? kos[e.id] : (alive[e.id] ? alive[e.id].kos || 0 : 0);
      tally[cid] = n;
    });
    var joined = [];
    if (won && !replay) {
      if (node.join && !s.roster[node.join]) joined.push(node.join);
      if (node.type === 'boss') (s.waiting[x.chapter.n] || []).forEach(function (cid) { if (!s.roster[cid] && joined.indexOf(cid) < 0) joined.push(cid); });
    }
    var rankUps = [];
    Object.keys(tally).forEach(function (cid) {
      var r = s.roster[cid]; if (!r) return;
      if (rankOf(r.kos) !== rankOf(r.kos + tally[cid])) rankUps.push({ id: cid, rank: rankOf(r.kos + tally[cid]) });
    });
    var chapterCleared = won && !replay && node.type === 'boss';
    return {
      won: won, replay: replay, lost: lost, medals: medals, newMedals: newMedals,
      reason: (match.over && match.over.reason) || null, fallen: fallenLeader(match),
      gold: { node: won ? nodeGold(s, id, replay) : 0, medals: newMedals * E.medalGold, bounty: hunters * E.bounty },
      hunters: hunters, kos: tally, joined: joined,
      heatDelta: won ? (node.type === 'heist' ? E.heat.heistWin : E.heat.fightWin) : 0,
      rankUps: rankUps, chapterCleared: chapterCleared, campaignComplete: chapterCleared && x.chapter.n === CD().CHAPTERS.length
    };
  }
  /** the name ({en,ru}) of the first p1 leader missing at the end (the hero or an escorted ally), or null */
  function fallenLeader(match) {
    var ids = (match.leaders && match.leaders.p1) || [], setup = (match.cfg.setup && match.cfg.setup.p1) || [];
    for (var k = 0; k < ids.length; k++) {
      var alive = match.board.some(function (p) { return p && p.id === ids[k] && p.side === 'p1'; });
      if (!alive) { var e = setup.filter(function (q) { return q.id === ids[k]; })[0]; return e && e.name ? copy(e.name) : null; }
    }
    return null;
  }
  function applyFightResult(s, id, r) {
    var x = nodeAt(id), node = x.node, t = copy(s);
    t.gold += r.gold.node + r.gold.medals + r.gold.bounty;
    t.heat = clamp(t.heat + r.heatDelta, 0, CD().ECON.heat.max);
    if (r.won) t.cleared[id] = { medals: Math.max(r.medals, (t.cleared[id] && t.cleared[id].medals) || 0) };
    // career: everyone who stood in the fight
    Object.keys(r.kos).forEach(function (cid) {
      var c = t.roster[cid]; if (!c) return;
      c.fights++; if (r.won) c.wins++; c.kos += r.kos[cid] || 0;
    });
    r.joined.forEach(function (cid) { joinInPlace(t, cid); });
    if (node.type === 'boss' && r.won) delete t.waiting[x.chapter.n];
    // pending: every 'next' mod is spent by this fight; 'boss' mods only by their chapter's boss
    t.pending = t.pending.filter(function (p) { return !(p.scope === 'next' || (p.scope === 'boss' && node.type === 'boss' && p.ch === x.chapter.n)); });
    t.attempts[id] = (t.attempts[id] || 0) + 1;
    t.active = null;
    if (r.chapterCleared) {
      if (x.chapter.n < CD().CHAPTERS.length) t.unlocked = Math.max(t.unlocked, x.chapter.n + 1);
      else t.complete = true;
    }
    return t;
  }

  // ------------------------------------------------------------------ choices (campaign.md §7)
  function bestWithTalent(s, talent) {
    var best = null, bl = 0;
    Object.keys(CD().CHARS).forEach(function (cid) {
      var r = s.roster[cid];
      if (!r || CD().CHARS[cid].talent !== talent) return;
      if (r.lvl > bl) { bl = r.lvl; best = cid; }
    });
    return { id: best, lvl: bl };
  }
  function choiceOdds(s, id) {
    var node = nodeAt(id).node;
    if (node.type !== 'choice') fail(id + ' is not a choice');
    var b = bestWithTalent(s, node.b.talent);
    var need = clamp(node.b.dc - b.lvl, 2, 20);
    return { talent: node.b.talent, by: b.id, bonus: b.lvl, need: need, p: (21 - need) / 20, dc: node.b.dc };
  }
  function rollFace(s, id) { return 1 + (hash32(s.seed, nodeAt(id).global, 0xC401CE) % 20); }
  function applyEffects(t, list, ch) {
    (list || []).forEach(function (fx) {
      var m = /^(\w+):(.+)$/.exec(fx); if (!m) fail('bad effect ' + fx);
      var k = m[1], v = m[2];
      if (k === 'gold') t.gold = Math.max(0, t.gold + parseInt(v, 10));
      else if (k === 'heat') t.heat = clamp(t.heat + parseInt(v, 10), 0, CD().ECON.heat.max);
      else if (k === 'join') joinInPlace(t, v);
      else if (k === 'next') t.pending.push({ scope: 'next', mod: v });
      else if (k === 'boss') t.pending.push({ scope: 'boss', mod: v, ch: ch });
      else fail('bad effect ' + fx);
    });
  }
  function choose(s, id, opt) {
    var x = nodeAt(id), node = x.node;
    if (node.type !== 'choice') fail(id + ' is not a choice');
    if (s.choices[id] || s.cleared[id]) fail(id + ' was already chosen');
    if (nodeStatus(s, id) !== 'current') fail(id + ' is locked');
    var t = copy(s), roll = null, effects;
    if (opt === 'a') {
      if (node.a.cost && t.gold < node.a.cost) fail('need ' + node.a.cost + ' gold');
      effects = node.a.fx.slice();
    } else if (opt === 'b') {
      var o = choiceOdds(s, id), face = rollFace(s, id);
      var ok = face === 20 || (face !== 1 && face >= o.need);
      roll = { face: face, need: o.need, ok: ok, by: o.by, talent: o.talent };
      effects = (ok ? node.b.ok : node.b.fail).slice();
    } else fail('option must be a or b');
    applyEffects(t, effects, x.chapter.n);
    t.choices[id] = roll ? { opt: opt, face: roll.face, need: roll.need, ok: roll.ok } : { opt: opt };
    t.cleared[id] = {};
    return { state: t, roll: roll, effects: effects };
  }
  /** short chips for a list of effects or pending mods: [{k:'gold', v:50}, {k:'mod', mod:'squadStar'}, …] */
  function effectChips(list) {
    return (list || []).map(function (fx) {
      if (typeof fx === 'object') return { k: 'mod', mod: fx.mod };
      var m = /^(\w+):(.+)$/.exec(fx) || [];
      if (m[1] === 'gold' || m[1] === 'heat') return { k: m[1], v: parseInt(m[2], 10) };
      if (m[1] === 'join') return { k: 'join', id: m[2] };
      return { k: 'mod', mod: m[2] };
    });
  }

  // ------------------------------------------------------------------ recruit, camp
  function recruit(s, id, cid) {
    var x = nodeAt(id), node = x.node;
    if (node.type !== 'recruit') fail(id + ' is not a recruit node');
    if (s.cleared[id]) fail(id + ' was already picked');
    if (nodeStatus(s, id) !== 'current') fail(id + ' is locked');
    if (node.pick.indexOf(cid) < 0) fail(cid + ' is not on offer');
    var t = copy(s);
    joinInPlace(t, cid);
    var other = node.pick.filter(function (p) { return p !== cid; })[0];
    if (other && !t.roster[other]) { var w = t.waiting[x.chapter.n] || (t.waiting[x.chapter.n] = []); if (w.indexOf(other) < 0) w.push(other); }
    t.cleared[id] = { pick: cid };
    return t;
  }
  function camp(s, id) {
    var node = nodeAt(id).node;
    if (node.type !== 'camp') fail(id + ' is not a camp');
    if (nodeStatus(s, id) === 'locked') fail(id + ' is locked');
    var t = copy(s);
    if (!s.cleared[id]) {
      t.heat = clamp(t.heat + (node.heat != null ? node.heat : CD().ECON.heat.camp), 0, CD().ECON.heat.max);
      t.cleared[id] = {};
    }
    return t;
  }

  // ------------------------------------------------------------------ squad and levels
  function upgradeCost(s, cid) {
    var r = s.roster[cid];
    if (!r) return { cost: 0, ok: false, reason: 'unknown' };
    if (r.lvl >= 5) return { cost: 0, ok: false, reason: 'max' };
    var cost = CD().ECON.upgrade[r.lvl + 1], cap = CD().ECON.levelCap[s.unlocked] || 5;
    if (r.lvl + 1 > cap) return { cost: cost, ok: false, reason: 'cap', capLvl: cap, nextCh: s.unlocked + 1, nextLvl: cap + 1 };
    if (s.gold < cost) return { cost: cost, ok: false, reason: 'gold' };
    return { cost: cost, ok: true, reason: null };
  }
  function upgrade(s, cid) {
    var c = upgradeCost(s, cid);
    if (!c.ok) fail('cannot upgrade ' + cid + ': ' + c.reason);
    var t = copy(s);
    t.gold -= c.cost; t.roster[cid].lvl++;
    return t;
  }
  function setSquad(s, ids) {
    var list = [];
    (ids || []).forEach(function (cid) {
      if (cid === HERO) return;                                  // Musashi is always in; never counted
      if (!s.roster[cid]) fail(cid + ' has not joined');
      if (list.indexOf(cid) < 0) list.push(cid);
    });
    if (list.length > squadCap(s)) fail('squad cap is ' + squadCap(s));
    var t = copy(s);
    t.squad = list;
    return t;
  }
  function enterChapter(s, n) {
    if (!chapterUnlocked(s, n)) fail('chapter ' + n + ' is locked');
    var t = copy(s);
    t.chapter = n;
    if (!t.entered[n]) {
      t.entered[n] = true;
      t.heat = 0;
      var cap = squadCap(t);
      var order = Object.keys(CD().CHARS);
      bench(t).sort(function (a, b) { return t.roster[b].lvl - t.roster[a].lvl || order.indexOf(a) - order.indexOf(b); })
        .forEach(function (cid) { if (t.squad.length < cap) t.squad.push(cid); });
    }
    return t;
  }

  // ------------------------------------------------------------------ save (REDESIGN §10.8)
  function serialize(s, savedAt) { return { v: 2, kind: 'campaign', savedAt: savedAt || 0, state: copy(s) }; }
  function load(raw) {
    try {
      var o = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!o || o.v !== 2 || o.kind !== 'campaign' || !o.state) return null;
      var s = copy(o.state);
      if (!s.roster || !s.roster[HERO] || !Array.isArray(s.squad) || !s.cleared || typeof s.gold !== 'number') return null;
      s.waiting = s.waiting || {}; s.pending = s.pending || []; s.choices = s.choices || {}; s.attempts = s.attempts || {};
      s.entered = s.entered || {}; s.seen = s.seen || {};
      s.squad = s.squad.filter(function (cid) { return !!s.roster[cid] && cid !== HERO && CD().CHARS[cid]; });
      Object.keys(s.roster).forEach(function (cid) { if (!CD().CHARS[cid]) delete s.roster[cid]; });
      s.unlocked = clamp(s.unlocked | 0, 1, CD().CHAPTERS.length);
      s.chapter = clamp(s.chapter | 0, 1, s.unlocked);
      s.active = null;                                           // J7: a fight left mid-way never happened
      return s;
    } catch (e) { return null; }
  }

  // ------------------------------------------------------------------ validation (tests; the UI never needs it)
  function validateData(artExists) {
    var T = CD(), err = [];
    function strs(o, path) {
      if (o && typeof o === 'object' && (typeof o.en === 'string' || typeof o.ru === 'string')) {
        if (typeof o.en !== 'string' || !o.en || typeof o.ru !== 'string' || !o.ru) err.push('missing en/ru at ' + path);
        return;
      }
      if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { strs(o[k], path + '.' + k); });
    }
    strs(T.CHARS, 'CHARS'); strs(T.CHAPTERS, 'CHAPTERS'); strs(T.TWISTS, 'TWISTS'); strs(T.SKILL_TEXT, 'SKILL_TEXT'); strs(T.COACH, 'COACH');
    var skills = (BC.cards && BC.cards.SKILL_FX) || null;
    function art(a, where) {
      if (!a) { err.push('no art ' + where); return; }
      if (a === 'jp-musashi-hideyoshi') err.push('forbidden art ' + where);
      if (artExists && !artExists(a)) err.push('missing art ' + a + ' at ' + where);
    }
    Object.keys(T.CHARS).forEach(function (cid) {
      var c = T.CHARS[cid];
      if ('PNBRQK'.indexOf(c.cls) < 0) err.push('bad class ' + cid);
      art(c.art, cid);
      if (!T.TALENTS[c.talent]) err.push('bad talent ' + cid);
      if (skills && !skills[c.skill]) err.push('bad skill ' + cid);
      if (!T.SKILL_TEXT[c.skill]) err.push('no skill text ' + cid);
    });
    var seen = {};
    T.CHAPTERS.forEach(function (ch, ci) {
      if (ch.n !== ci + 1) err.push('chapter order ' + ch.id);
      art(ch.hunterArt, ch.id + ' hunters');
      ch.nodes.forEach(function (n, i) {
        if (seen[n.id]) err.push('duplicate node ' + n.id); seen[n.id] = true;
        if (n.id !== ch.n + '-' + (i + 1)) err.push('node order ' + n.id);
        ['title', 'beat'].forEach(function (k) { if (!n[k] || n[k].en.length > 90) err.push(k + ' missing or > 90 at ' + n.id); });
        if (n.type === 'choice') {
          [n.a.label, n.b.label, n.aText, n.b.okText, n.b.failText].forEach(function (x) { if (x && x.en.length > 90) err.push('choice text > 90 at ' + n.id); });
          if (!T.TALENTS[n.b.talent]) err.push('bad talent ' + n.id);
          n.a.fx.concat(n.b.ok, n.b.fail).forEach(function (fx) { if (!/^(gold:[+-]\d+|heat:[+-]\d+|join:\w+|next:(enemyLvl-1|squadStar|heroHurt)|boss:leaderHurt)$/.test(fx)) err.push('bad effect ' + fx + ' at ' + n.id); });
        }
        (n.pick || []).concat(n.join ? [n.join] : []).forEach(function (cid) { if (!T.CHARS[cid]) err.push('unknown character ' + cid + ' at ' + n.id); });
        if (n.ally) art(n.ally.art, n.id + ' ally');
        if (n.twist && !T.TWISTS[n.twist]) err.push('unknown twist ' + n.id);
        if (isFight(n)) {
          if (!n.ai) err.push('no ai ' + n.id);
          if (n.enemy === '@mirror') return;
          var sqs = {}, leaders = 0;
          (n.enemy || []).forEach(function (e) {
            if (!/^[a-f][4-6]$/.test(e.sq)) err.push('bad square ' + e.sq + ' at ' + n.id);
            if (sqs[e.sq]) err.push('square used twice ' + e.sq + ' at ' + n.id); sqs[e.sq] = true;
            if (e.leader) leaders++;
            art(e.art, n.id + ' ' + e.sq);
            (e.skills || []).forEach(function (k) { if (skills && !skills[k] && k !== 'courier') err.push('bad skill ' + k + ' at ' + n.id); });
          });
          if (leaders !== 1) err.push('needs exactly one leader at ' + n.id);
        }
      });
    });
    return err;
  }

  return { campaign: {
    newCampaign: newCampaign, nodeAt: nodeAt, chapter: chapter, char: char, nodeStatus: nodeStatus, currentNode: currentNode,
    chapterUnlocked: chapterUnlocked, progress: progress, hunterCount: hunterCount, pendingFor: pendingFor, squadFormation: squadFormation,
    enemyLineup: enemyLineup, buildMatchCfg: buildMatchCfg, describePiece: describePiece, nodeGold: nodeGold, startFight: startFight,
    fightResult: fightResult, applyFightResult: applyFightResult, choiceOdds: choiceOdds, choose: choose, effectChips: effectChips,
    recruit: recruit, camp: camp, upgradeCost: upgradeCost, upgrade: upgrade, setSquad: setSquad, squadCap: squadCap, squadCapFor: squadCapFor,
    inSquad: inSquad, bench: bench, level: level, enterChapter: enterChapter, serialize: serialize, load: load, validateData: validateData,
    rankOf: rankOf, isFight: isFight, HERO: HERO, coachFace: function (mod) { return clamp(6 - mod, 2, 19); }
  } };
});
