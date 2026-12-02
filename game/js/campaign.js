/* TIMURAJI · Battle Chess — campaign rules v3: "Quick Missions" (docs/V3.md §7, Appendix B §2.4–§2.6).
 * Pure: no DOM, no Date, no Math.random. Every mutator returns a NEW save (the input is never touched).
 * Data: BC.campData. Matches: BC.engine.newMatch(buildCfg(id)). Goals are evaluated by the engine (V3 §2.8).
 *
 * PUBLIC API (BC.campaign)
 *   KEY ('bc3.campaign') · OLD_KEYS
 *   newSave() → Save                         load(raw) → Save|null          serialize(save, savedAt?) → raw
 *   mission(id) · chapter(n|'ch1') · missionsOf(n) → [Mission]
 *   status(save, id) → 'locked'|'open'|'cleared'          chapterUnlocked(save, n) → bool
 *   chapterStars(save, n) → {have, max}      totalStars(save) → {have, max}   nextMission(save, n?) → id|null
 *   persona(who) → {persona, cls, art, army}  (roster 'tokugawa.K', named enemy 'west.ishida', or unit spec)
 *   goalOf(mission) → engine goal            buildCfg(id, army?, {seed}) → engine cfg (tier v3, no clock)
 *   starsFor(mission, state) → [bool,bool,bool]           starLine(spec) → {key, vars}
 *   resultOf(mission, state) → {won, reason, stars, fallen, lost, kos, rounds}
 *   applyResult(save, id, result) → {save, newStars, best, cards:[ids], chapterCleared, unlockedChapter}
 *   missionAI(state, level?) → action|null   (goal-aware AI moves for p2; null = use the normal AI)
 *   pin(mission) → {name, lat, lon}          validateData(artExists?) → [errors]
 */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js', './rng.js', './data.js', './data-campaign.js', './engine.js', './cards.js', './ai.js'].forEach(function (p) {
      try { Object.assign(bc, require(p)); } catch (e) { /* later files */ }
    });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function CD() { return BC.campData; }
  function D() { return BC.data; }
  function E() { return BC.engine; }
  var KEY = 'bc3.campaign', OLD_KEYS = ['bc2.campaign', 'bc1.campaign'];
  var KINDS = ['reach', 'survive', 'capture', 'hold', 'stop', 'king', 'mercy'];
  var STAR_KINDS = ['win', 'roundsMax', 'lostMax', 'alive', 'unhurt', 'ko', 'kosMax', 'kosMin'];

  // ------------------------------------------------------------------ lookups
  function mission(id) { return CD().MISSIONS.filter(function (m) { return m.id === id; })[0] || null; }
  function chapter(n) {
    var key = typeof n === 'string' ? n : 'ch' + n;
    return CD().CHAPTERS.filter(function (c) { return c.id === key || c.n === n; })[0] || null;
  }
  function missionsOf(n) { var ch = chapter(n); return ch ? CD().MISSIONS.filter(function (m) { return m.ch === ch.n; }) : []; }
  function pin(m) { var p = m && CD().PLACES[m.place]; return p || null; }

  /** ENEMIES get id, bio (= note), cry and voice once (from BC.data.CRIES, Appendix C) */
  var enemiesReady = false;
  function readyEnemies() {
    if (enemiesReady || !CD()) return;
    var cries = (D() && D().CRIES) || {};
    Object.keys(CD().ENEMIES).forEach(function (id) {
      var e = CD().ENEMIES[id], c = cries[id];
      e.id = id; e.army = id.split('.')[0];
      if (!e.bio) e.bio = e.note;
      if (c) { if (!e.cry) e.cry = c.cry; if (!e.voice) e.voice = c.voice; }
      var p = CD().PLACES[e.place];
      if (!e.region && p) e.region = p.lon > 120 ? 'japan' : 'india';          // the history board's map
      var met = CD().MISSIONS.filter(function (m) { return m.p2.some(function (x) { return x[0] === id; }); })[0];
      if (!e.fact && met) e.fact = met.history;                                // "Did you know?" on the history board
      if (!e.places && p) {
        e.places = [[p.name.en, p.name.ru, p.lat, p.lon, met ? met.title.en : '', met ? met.title.ru : '']];
      }
    });
    enemiesReady = !!(D() && D().CRIES);
  }

  /** who → {persona, cls, art, army, id, unit} : roster person, named enemy, or an unnamed unit spec ['@unit', cls] */
  var unitPersonas = {};
  function persona(who, cls) {
    readyEnemies();
    if (typeof who === 'string' && who.charAt(0) === '@') {
      var uid = who.slice(1), u = CD().UNITS[uid];
      if (!u || !u[cls]) return null;
      var k = uid + '.' + cls;
      if (!unitPersonas[k]) {
        unitPersonas[k] = { unit: uid, name: u.name, title: CD().UNIT_TEXT.title, note: CD().UNIT_TEXT.note, bio: CD().UNIT_TEXT.note,
          art: u[cls], src: 'unit' };
      }
      return { persona: unitPersonas[k], cls: cls, art: u[cls], unit: uid, id: null };
    }
    var parts = String(who).split('.'), R = D() && D().ROSTER;
    var r = R && R[parts[0]] && R[parts[0]][parts[1]];
    if (r) return { persona: who, cls: r.cls, art: r.art, army: parts[0], id: who, roster: true };
    var en = CD().ENEMIES[who];
    if (en) return { persona: en, cls: en.cls, art: en.art, id: who, enemy: true };
    return null;
  }
  /** display name of a who id ({en,ru}) for star lines and result text */
  function nameOf(who) {
    var p = persona(who);
    if (!p) return { en: String(who), ru: String(who) };
    return p.roster ? D().ROSTER[who.split('.')[0]][who.split('.')[1]].name : p.persona.name;
  }

  // ------------------------------------------------------------------ the save (bc3.campaign)
  function newSave() { return { v: 3, kind: 'missions', savedAt: 0, stars: {}, cards: [], seenIntro: {}, hints: {}, played: {} }; }
  function load(raw) {
    if (!raw || raw.v !== 3 || raw.kind !== 'missions') return null;
    var s = newSave();
    s.savedAt = +raw.savedAt || 0;
    if (raw.stars && typeof raw.stars === 'object') Object.keys(raw.stars).forEach(function (id) {
      var n = raw.stars[id] | 0; if (mission(id) && n > 0) s.stars[id] = Math.min(3, n);
    });
    if (Array.isArray(raw.cards)) raw.cards.forEach(function (c) { if (typeof c === 'string' && s.cards.indexOf(c) < 0 && persona(c)) s.cards.push(c); });
    ['seenIntro', 'hints', 'played'].forEach(function (k) {
      if (raw[k] && typeof raw[k] === 'object') Object.keys(raw[k]).forEach(function (x) { if (raw[k][x]) s[k][x] = true; });
    });
    return s;
  }
  function serialize(s, savedAt) {
    return { v: 3, kind: 'missions', savedAt: savedAt || 0, stars: Object.assign({}, s.stars), cards: s.cards.slice(),
      seenIntro: Object.assign({}, s.seenIntro), hints: Object.assign({}, s.hints), played: Object.assign({}, s.played) };
  }
  function copy(s) { return load(serialize(s, s.savedAt)) || newSave(); }

  // ------------------------------------------------------------------ progress
  function cleared(s, id) { return (s.stars[id] || 0) > 0; }
  function chapterUnlocked(s, n) {
    if (n <= 1) return true;
    var prev = missionsOf(n - 1);
    return prev.length > 0 && cleared(s, prev[prev.length - 1].id);
  }
  function status(s, id) {
    var m = mission(id); if (!m) return 'locked';
    if (cleared(s, id)) return 'cleared';
    if (!chapterUnlocked(s, m.ch)) return 'locked';
    var list = missionsOf(m.ch), i = list.indexOf(m);
    return i === 0 || cleared(s, list[i - 1].id) ? 'open' : 'locked';
  }
  function chapterStars(s, n) {
    var list = missionsOf(n);
    return { have: list.reduce(function (a, m) { return a + (s.stars[m.id] || 0); }, 0), max: list.length * 3,
      cleared: list.filter(function (m) { return cleared(s, m.id); }).length, total: list.length };
  }
  function totalStars(s) {
    return CD().CHAPTERS.reduce(function (a, c) { var x = chapterStars(s, c.n); return { have: a.have + x.have, max: a.max + x.max }; }, { have: 0, max: 0 });
  }
  /** the mission to play next in chapter n (first open, else the last one); without n: the furthest open chapter */
  function nextMission(s, n) {
    if (n == null) {
      var chs = CD().CHAPTERS.filter(function (c) { return chapterUnlocked(s, c.n); });
      for (var k = 0; k < chs.length; k++) { var x = nextOpen(s, chs[k].n); if (x) return x; }
      return null;
    }
    return nextOpen(s, n);
  }
  function nextOpen(s, n) { var o = missionsOf(n).filter(function (m) { return status(s, m.id) === 'open'; })[0]; return o ? o.id : null; }

  // ------------------------------------------------------------------ the match (V3 §2.8, Appendix B §2.5)
  function goalOf(m) {
    var g = { kind: m.kind, rounds: m.rounds };
    if (m.target && m.target.who) g.who = m.target.who;
    if (m.target && m.target.sq) g.sq = m.target.sq.slice();
    if (m.squares) g.sq = m.squares.slice();
    if (m.protect) g.protect = m.protect.slice();
    if (m.altWin) g.altWin = { ko: m.altWin.ko };
    return g;
  }
  function armyFor(m) { var ch = chapter(m.ch); return ch ? ch.army : 'tokugawa'; }
  function setupEntry(e, side, sideArmy) {
    var isUnit = typeof e[0] === 'string' && e[0].charAt(0) === '@';
    var who = e[0], cls = isUnit ? e[1] : null, sq = isUnit ? e[2] : e[1], opts = (isUnit ? e[3] : e[2]) || {};
    var p = persona(who, cls);
    if (!p) throw new Error('campaign: unknown piece ' + who + (cls ? ' ' + cls : ''));
    var x = { sq: sq, cls: p.cls, army: p.army || sideArmy, persona: p.persona, art: p.art, char: null };
    if (p.id) x.id = p.id;
    if (opts.leader) x.leader = true;
    if (opts.hpBonus) x.hpBonus = opts.hpBonus;
    if (opts.runner) x.runner = true;
    return x;
  }
  /** engine cfg for a mission: tier v4 (V4 §2.3: two-dice combat, elixir, specials, HOLD), skirmish8, no clock, rout off, no levels */
  function buildCfg(id, army, opts) {
    opts = opts || {};
    var m = typeof id === 'object' ? id : mission(id);
    if (!m) throw new Error('campaign: unknown mission ' + id);
    readyEnemies();
    var a1 = armyFor(m), a2 = m.enemy || 'west';
    var seed = opts.seed != null ? opts.seed >>> 0 : (hash(m.id) >>> 0);
    return {
      board: 'skirmish8', tier: 'v4', mode: 'mission', armies: { p1: a1, p2: a2 },
      ai: { p1: null, p2: m.ai || 'veteran' }, human: ['p1'], seed: seed, speed: opts.speed || 'standard', clock: null,
      setup: { p1: m.p1.map(function (e) { return setupEntry(e, 'p1', a1); }), p2: m.p2.map(function (e) { return setupEntry(e, 'p2', a2); }) },
      skirmish: { goal: goalOf(m), rout: false, levels: false, initiator: 'p1', cap: m.rounds, mission: m.id }
    };
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ------------------------------------------------------------------ stars and results (pure, from the final state)
  function idx(s, id) { for (var i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].id === id) return i; return -1; }
  function alive(s, id) { return idx(s, id) >= 0; }
  function count(s, side) { return s.board.filter(function (p) { return p && p.side === side; }).length; }
  function roundsUsed(s, m) { return Math.max(1, Math.min(s.round, m.rounds)); }
  function lost(s) { return Math.max(0, s.start.p1 - count(s, 'p1')); }
  function kos(s) { return Math.max(0, s.start.p2 - count(s, 'p2')); }
  function starOk(spec, m, s, won) {
    if (!won) return false;
    switch (spec[0]) {
      case 'win': return true;
      case 'roundsMax': return roundsUsed(s, m) <= spec[1];
      case 'lostMax': return lost(s) <= spec[1];
      case 'alive': return spec.slice(1).every(function (id) { return alive(s, id); });
      case 'unhurt': { var i = idx(s, spec[1]); return i >= 0 && s.board[i].hp >= s.board[i].maxHp; }
      case 'ko': return !!(s.started && s.started[spec[1]]) && !alive(s, spec[1]);
      case 'kosMax': return kos(s) <= spec[1];
      case 'kosMin': return kos(s) >= spec[1];
    }
    return false;
  }
  function starsFor(m, s) {
    m = typeof m === 'string' ? mission(m) : m;
    var won = !!(s && s.over && s.over.winner === 'p1');
    return m.stars.map(function (spec) { return starOk(spec, m, s, won); });
  }
  /** i18n key + vars for a star line (Appendix B §2.5 table); names are {en,ru} objects for BC.tx */
  function starLine(spec) {
    var k = spec[0], n = spec[1];
    if (k === 'win') return { key: 'camp.star.win', vars: {} };
    if (k === 'roundsMax') return { key: 'camp.star.roundsMax', vars: { n: n } };
    if (k === 'lostMax') return { key: n === 0 ? 'camp.star.lostNone' : 'camp.star.lostMax', vars: { n: n } };
    if (k === 'alive') return { key: 'camp.star.alive', vars: { n: spec.length - 1 }, names: spec.slice(1).map(nameOf) };
    if (k === 'unhurt') return { key: 'camp.star.unhurt', vars: {}, names: [nameOf(spec[1])] };
    if (k === 'ko') return { key: 'camp.star.ko', vars: {}, names: [nameOf(spec[1])] };
    if (k === 'kosMax') return { key: n === 0 ? 'camp.star.kosNone' : 'camp.star.kosMax', vars: { n: n } };
    if (k === 'kosMin') return { key: 'camp.star.kosMin', vars: { n: n } };
    return { key: 'camp.star.win', vars: {} };
  }
  function resultOf(m, s) {
    m = typeof m === 'string' ? mission(m) : m;
    var ov = s.over || {};
    var won = ov.winner === 'p1';
    var st = starsFor(m, s);
    return { id: m.id, won: won, reason: ov.reason || null, fallen: ov.fallen || null, stars: st, n: st.filter(Boolean).length,
      lost: lost(s), kos: kos(s), rounds: roundsUsed(s, m) };
  }
  /** named people met in a mission (roster cards in reward.cards + every named enemy on the p2 side) */
  function cardsOf(m) {
    var out = (m.reward && m.reward.cards ? m.reward.cards : []).slice();
    m.p2.forEach(function (e) { if (CD().ENEMIES[e[0]] && out.indexOf(e[0]) < 0) out.push(e[0]); });
    return out;
  }
  function applyResult(s, id, r) {
    var m = mission(id), out = copy(s);
    out.played[id] = true;
    var res = { save: out, newStars: 0, best: out.stars[id] || 0, cards: [], chapterCleared: false, unlockedChapter: null, first: false };
    if (!m || !r || !r.won) return res;
    var before = out.stars[id] || 0, n = Math.max(1, r.n != null ? r.n : r.stars.filter(Boolean).length);
    res.first = before === 0;
    if (n > before) { out.stars[id] = n; res.newStars = n - before; }
    res.best = out.stars[id];
    if (res.first) {
      cardsOf(m).forEach(function (c) { if (out.cards.indexOf(c) < 0) { out.cards.push(c); res.cards.push(c); } });
      if (m.reward && m.reward.chapter) {
        res.chapterCleared = true;
        var nx = chapter(m.ch + 1);
        if (nx) res.unlockedChapter = nx.n;
      }
    }
    return res;
  }

  // ------------------------------------------------------------------ goal-aware AI for the mission side (p2)
  /* The core AI (BC.ai) plays the fight; this layer adds the mission's intent so goals feel alive:
     hold → step onto a gate when it can; survive / reach / mercy → strike the piece the player must keep alive.
     Deterministic per seed and ply. Returns null when the normal AI should decide. */
  function mul(s, salt) { return BC.rng.mulberry32((s.cfg.seed ^ (s.ply * 2654435761) ^ salt) >>> 0); }
  function v3(s, a, level) {
    if (a.type !== 'attack') return a;
    var o = Object.assign({}, a);
    try { o.special = !!(BC.ai && BC.ai.special && BC.ai.special(s, o, level)); } catch (e) { o.special = false; }
    var rate = (BC.ai && BC.ai.PERFECT_RATE && BC.ai.PERFECT_RATE[level]) || 0.5;
    o.power = mul(s, 0x9E37)() < rate;
    return o;
  }
  function plainActs(s) {
    return E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false }).filter(function (a) { return a.type === 'move' || a.type === 'attack'; });
  }
  function missionAI(s, level) {
    if (!s || s.over || s.turn !== 'p2') return null;
    var g = s.cfg.skirmish && s.cfg.skirmish.goal; if (!g) return null;
    level = level || (s.cfg.ai && s.cfg.ai.p2) || 'veteran';
    var acts = plainActs(s); if (!acts.length) return null;
    var r = mul(s, 0x6A11)();
    var sqs = g.sq || [], N = s.size, U = BC.util;
    if (g.kind === 'hold') {
      var onGate = acts.filter(function (a) { return a.type === 'move' && sqs.indexOf(a.to) >= 0; })[0];
      if (onGate) return onGate;
      // march: most turns one piece takes the step that closes on the gate best (rookie less often)
      if (r < (level === 'rookie' ? 0.35 : 0.6)) {
        var best = null, bd = Infinity;
        acts.forEach(function (a) {
          if (a.type !== 'move') return;
          var p = s.board[U.sqToIdx(a.from, N)]; if (!p || p.leader) return;
          var d0 = gateDist(U, a.from, sqs), d1 = gateDist(U, a.to, sqs);
          if (d1 >= d0) return;
          var safe = !attackedBy(s, a, 'p1');
          var v = d1 - (safe ? 1.5 : 0);
          if (v < bd) { bd = v; best = a; }
        });
        if (best) return best;
      }
      return null;
    }
    /* capture / king: the target holds his ground (a castle lord, a king on his hill): he strikes what comes close
       but never walks away, so the hunt is a fight, not a chase round the board */
    if ((g.kind === 'capture' || g.kind === 'king') && g.who) {
      var ti = idxOf(s, g.who);
      if (ti >= 0) {
        var tsq = U.idxToSq(ti, N);
        var pick = aiPlan(s, level);
        if (pick && !(pick.type === 'move' && pick.from === tsq)) return pick;
        var rest = acts.filter(function (a) { return !(a.type === 'move' && a.from === tsq); });
        if (!rest.length) return null;
        var bestA = null, bv = -Infinity;
        rest.forEach(function (a, k) {
          var v = 0; try { v = BC.ai.ev1(s, a, 'p2'); } catch (e) { v = 0; }
          v += k * 1e-6;
          if (v > bv) { bv = v; bestA = a; }
        });
        return bestA ? v3(s, bestA, level) : null;
      }
    }
    var hunted = [];
    if (g.protect) hunted = hunted.concat(g.protect);
    if ((g.kind === 'reach' || g.kind === 'mercy') && g.who) hunted.push(g.who);
    if (hunted.length && r < (level === 'rookie' ? 0.5 : 0.85)) {
      var hits = acts.filter(function (a) {
        if (a.type !== 'attack') return false;
        var d = s.board[U.sqToIdx(a.to, N)];
        return d && hunted.indexOf(d.id) >= 0;
      });
      if (hits.length) {
        hits.sort(function (a, b) { return E().odds(s, b.from, b.to, {}).hit - E().odds(s, a.from, a.to, {}).hit; });
        return v3(s, hits[0], level);
      }
    }
    return null;
  }
  function idxOf(s, id) { for (var i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].id === id) return i; return -1; }
  /** the core AI's pick for p2 (deterministic: node-capped, no wall clock) */
  function aiPlan(s, level) {
    try { return BC.ai.choose(s, level, null, { seed: s.cfg.seed, nodes: 1500, humanSide: 'p1' }); } catch (e) { return null; }
  }
  function gateDist(U, sq, sqs) {
    var a = U.sqToCR(sq), d = Infinity;
    sqs.forEach(function (q) { var b = U.sqToCR(q); d = Math.min(d, Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r))); });
    return d;
  }
  /** would the moved piece stand on a square the other side can attack next turn? (1-ply look) */
  function attackedBy(s, a, side) {
    try {
      var nx = E().apply(s, a).state;
      if (nx.over || nx.turn !== side) return false;
      return plainActs(nx).some(function (b) { return b.type === 'attack' && b.to === a.to; });
    } catch (e) { return false; }
  }

  // ------------------------------------------------------------------ validation (tests + dev)
  function validateData(artExists) {
    var errs = [], ids = {}, U = BC.util;
    function str(o, where) { if (!o || typeof o.en !== 'string' || typeof o.ru !== 'string' || !o.en || !o.ru) errs.push(where + ': needs {en, ru}'); }
    CD().CHAPTERS.forEach(function (c) { ['title', 'intro', 'outro'].forEach(function (f) { str(c[f], c.id + '.' + f); }); });
    CD().MISSIONS.forEach(function (m) {
      if (ids[m.id]) errs.push('duplicate mission ' + m.id); ids[m.id] = true;
      if (KINDS.indexOf(m.kind) < 0) errs.push(m.id + ': unknown kind ' + m.kind);
      if (!chapter(m.ch)) errs.push(m.id + ': unknown chapter');
      ['title', 'goal', 'intro', 'history', 'chip'].forEach(function (f) { str(m[f], m.id + '.' + f); });
      if (m.hint) str(m.hint, m.id + '.hint');
      if (!(m.rounds > 0)) errs.push(m.id + ': rounds');
      if (!m.stars || m.stars.length !== 3 || m.stars[0][0] !== 'win') errs.push(m.id + ': exactly 3 stars, the first is the goal');
      (m.stars || []).forEach(function (st) {
        if (STAR_KINDS.indexOf(st[0]) < 0) errs.push(m.id + ': star ' + st[0]);
        if (['alive', 'unhurt', 'ko'].indexOf(st[0]) >= 0) st.slice(1).forEach(function (w) { if (!persona(w)) errs.push(m.id + ': star names unknown ' + w); });
      });
      if (!pin(m)) errs.push(m.id + ': no map pin');
      var used = {};
      ['p1', 'p2'].forEach(function (side) {
        if (!m[side] || !m[side].length || m[side].length > 13) errs.push(m.id + '.' + side + ': 1–13 pieces');
        (m[side] || []).forEach(function (e) {
          var isUnit = e[0].charAt(0) === '@', sq = isUnit ? e[2] : e[1];
          var p = persona(e[0], isUnit ? e[1] : null);
          if (!p) errs.push(m.id + ': unknown ' + e.join(' '));
          if (!/^[a-h][1-8]$/.test(sq)) errs.push(m.id + ': square off the 8×8 board ' + sq);
          if (used[sq]) errs.push(m.id + ': square used twice ' + sq); used[sq] = true;
          if (p && artExists && !artExists(p.art)) errs.push(m.id + ': missing art ' + p.art);
          if (p && p.art === 'jp-musashi-hideyoshi') errs.push(m.id + ': jp-musashi-hideyoshi is not used');
        });
      });
      var g = goalOf(m), all = m.p1.concat(m.p2).map(function (e) { return e[0]; });
      if (g.who && all.indexOf(g.who) < 0) errs.push(m.id + ': goal piece not on the board ' + g.who);
      (g.protect || []).forEach(function (id) { if (m.p1.map(function (e) { return e[0]; }).indexOf(id) < 0) errs.push(m.id + ': protect not on p1 ' + id); });
      if (g.altWin && m.p2.map(function (e) { return e[0]; }).indexOf(g.altWin.ko) < 0) errs.push(m.id + ': altWin not on p2');
      (g.sq || []).forEach(function (q) { if (!/^[a-h][1-8]$/.test(q)) errs.push(m.id + ': goal square ' + q); });
      if ((m.kind === 'reach' || m.kind === 'mercy' || m.kind === 'hold') && !(g.sq && g.sq.length)) errs.push(m.id + ': needs goal squares');
      (m.reward && m.reward.cards || []).forEach(function (c) { if (!persona(c)) errs.push(m.id + ': reward card ' + c); });
      void U;
    });
    Object.keys(CD().ENEMIES).forEach(function (id) {
      var e = CD().ENEMIES[id];
      ['name', 'title', 'dates', 'note'].forEach(function (f) { str(e[f], id + '.' + f); });
      if (artExists && !artExists(e.art)) errs.push(id + ': missing art ' + e.art);
    });
    Object.keys(CD().UNITS).forEach(function (id) {
      var u = CD().UNITS[id]; str(u.name, 'unit ' + id);
      ['P', 'N', 'B', 'R', 'Q', 'K'].forEach(function (c) { if (u[c] && artExists && !artExists(u[c])) errs.push('unit ' + id + ': missing art ' + u[c]); });
    });
    return errs;
  }

  readyEnemies();
  return { campaign: {
    KEY: KEY, OLD_KEYS: OLD_KEYS, KINDS: KINDS,
    newSave: newSave, load: load, serialize: serialize,
    mission: mission, chapter: chapter, missionsOf: missionsOf, pin: pin, persona: persona, nameOf: nameOf, cardsOf: cardsOf,
    status: status, chapterUnlocked: chapterUnlocked, chapterStars: chapterStars, totalStars: totalStars, nextMission: nextMission,
    goalOf: goalOf, buildCfg: buildCfg, starsFor: starsFor, starLine: starLine, resultOf: resultOf, applyResult: applyResult,
    missionAI: missionAI, validateData: validateData, readyEnemies: readyEnemies
  } };
});
