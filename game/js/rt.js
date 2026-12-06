/* TIMURAJI · Battle Chess — rt.js (BC.rt): the real-time «Автобитва» layer (V5) on top of the ply engine.
 * Pure: no DOM, no Math.random, no Date.now. One step() = one 100 ms tick of SIM time; the UI driver (ui-rt.js) calls it from
 * requestAnimationFrame, the tests call run() headless. Both armies act in the same tick: every piece has its own readiness
 * bar (D.RT_V5.READY by class), one command-token bucket per side says how often the army acts, locks and reservations keep a
 * live fight's two pieces and squares untouched for FIGHT.ms, and at most FIGHT.max fights run at once.
 *
 * API
 *   create(cfg) → rs           cfg = {seed, armies:{p1,p2}, ai:{p1:null|level, p2:level}, human:['p1'], decks:{p1:[8],p2:[8]},
 *                              autoCards:'guard'|'off', lineup:'arena'|'full', pilot:{p1?:bool, p2?:bool}}
 *   step(rs, inputs) → {rs, events}     exactly one tick; inputs = [{tick?, seq?, side, kind:'card'|'order'|'cancel'|'hold'|
 *                              'emote'|'pilot', …}]
 *   run(cfg, policies, ms, o) → {rs, events}   headless; policies[side](rs, side) → inputs for this tick
 *   hash(rs)  validate(rs, input) → reason|null  cardTargets(rs, side, cardId)  brain(rs, id, level)
 *   elixir(rs, side)  hand(rs, side) → {cards:[4], next}  orderFor(rs, id)  ready(rs, id) → 0..1  pilot(rs, side) → bool
 * The pilot (play auto / manual): rs.pilot = {p1:true, p2:true} (cfg.pilot may start a human side at false). Input
 *   {kind:'pilot', side, on} flips it (logged like any human input, so a replay agrees; also taken in the countdown); an AI
 *   side is always on. With the pilot off a side's pieces take NO autonomous action — a piece acts only on a player order
 *   (move / attack / chase / goto) once ready; the full-bar auto-cards and the King's emergency Wall are off; cards are played
 *   by hand. Event rtPilot {side, on}.
 * Events (each {t, at}): rtMove rtFight rtDrop rtCast rtCard rtOrder rtBuff rtStatus rtThreat rtKingHit rtPhase rtStreak
 *   rtScore rtEmote rtPilot rtEnd (the V5 contract, §12.1). rtCast carries its centre as `sq` (`at` is the time stamp of every event).
 * A replay is the seed + the HUMAN input log (rs.log); the AI is recomputed deterministically. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './i18n.js', './rng.js', './data.js', './engine.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* optional */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function E() { return BC.engine; }
  function D() { return BC.data; }
  function R() { return BC.data.RT_V5; }
  function beat(k, dflt) { var B = R().BEATS; return B && B[k] != null ? B[k] : dflt; }
  function U() { return BC.util; }
  var AIRT_ = null;
  function AIRT() {
    if (BC.ai && BC.ai.rt) return BC.ai.rt;
    if (AIRT_) return AIRT_;
    if (typeof require === 'function') { try { AIRT_ = require('./ai-rt.js').airt; } catch (e) { AIRT_ = null; } }
    return AIRT_;
  }
  var SIDES = ['p1', 'p2'];
  function other(x) { return x === 'p1' ? 'p2' : 'p1'; }
  function idx(s, sq) { return U().sqToIdx(sq, s.size); }
  function sqOf(s, i) { return U().idxToSq(i, s.size); }
  function findI(s, id) { for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.id === id) return i; } return -1; }
  function pieceOf(s, id) { var i = findI(s, id); return i < 0 ? null : s.board[i]; }
  function hash32(a, b, c) { return BC.rng.hash32(a >>> 0, b >>> 0, c >>> 0); }

  // ---------------------------------------------------------------- creation
  function seededShuffle(list, seed) {
    var a = list.slice();
    for (var k = a.length - 1; k > 0; k--) { var j = hash32(seed, k, 0x51) % (k + 1); var t = a[k]; a[k] = a[j]; a[j] = t; }
    return a;
  }
  /** the seeded queue of a deck: rerolled until the opening hand (first 4) holds a card costing ≤ 3 that is not a drop (the
   *  armies start full at 16, so a drop card waits for the first losses) */
  function openQueue(deck, seed) {
    var C = D().RT_CARDS, q = deck;
    for (var n = 0; n < 24; n++) {
      q = seededShuffle(deck, (seed + n * 0x9E37) >>> 0);
      if (q.slice(0, R().HAND).some(function (id) { return C[id].cost <= 3 && C[id].type !== 'drop'; })) return q;
    }
    return q;
  }
  function create(cfg0) {
    var cfg = Object.assign({ seed: 1, armies: { p1: 'tokugawa', p2: 'maurya' }, ai: { p1: null, p2: 'veteran' }, human: ['p1'], autoCards: 'guard' }, cfg0 || {});
    cfg.seed = cfg.seed >>> 0;
    cfg.ai = Object.assign({ p1: null, p2: null }, cfg.ai || {});
    var X = R();
    var ecfg = { board: 'sekigahara8', tier: 'v4', mech: 'v3', mode: 'ai', armies: Object.assign({ p1: 'tokugawa', p2: 'maurya' }, cfg.armies),
      ai: cfg.ai, human: (cfg.human || ['p1']).slice(), seed: cfg.seed, clock: { ms: X.CLOCK.ms }, rt: { v: 5, lineup: cfg.lineup || X.LINEUP } };
    var s = E().newMatch(ecfg);
    var decks = cfg.decks || {};
    var rs = {
      v: 5, cfg: cfg, s: s, t: -X.CLOCK.countMs, tick: 0, phase: 'count', seq: 0, fightSeq: 0, over: null,
      bars: {}, lock: {}, resv: {}, fights: [], st: {}, grace: { p1: 0, p2: 0 }, orders: {}, hold: {},
      buffs: { p1: buff0(), p2: buff0() },
      elix: { p1: X.ELIXIR.start * X.ELIXIR.regenMs, p2: X.ELIXIR.start * X.ELIXIR.regenMs }, wasted: { p1: 0, p2: 0 },
      tokens: { p1: X.TOKENS.start, p2: X.TOKENS.start },
      hand: {}, ai: { p1: null, p2: null }, auto: { p1: { fullSince: null }, p2: { fullSince: null } },
      streak: { p1: [], p2: [] }, score: { p1: 0, p2: 0 }, last: { p1: null, p2: null },
      stats: { p1: stats0(), p2: stats0() }, log: [], errors: 0, pol: { p1: {}, p2: {} },
      lastClash: 0, emo: { p1: -1e9, p2: -1e9 }, pilot: { p1: true, p2: true }
    };
    SIDES.forEach(function (side, k) {
      var lvl = cfg.ai[side];
      if (!lvl && cfg.pilot && cfg.pilot[side] === false) rs.pilot[side] = false;   // an AI side is always on
      var deck = D().rtDeck(decks[side] || (lvl && D().RT_DECKS[lvl]) || D().RT_DECKS.default);
      rs.hand[side] = openQueue(deck, (cfg.seed ^ 0x48A4D ^ (k + 1)) >>> 0);
      if (lvl) rs.ai[side] = { level: lvl, nextThinkAt: 0, pending: null };
    });
    s.board.forEach(function (p) {
      if (!p) return;
      var dur = X.READY[p.cls] || 2000, f = X.START_FILL[0] + (X.START_FILL[1] - X.START_FILL[0]) * (hash32(cfg.seed ^ 0x5F11, findI(s, p.id), 7) / 4294967296);
      rs.bars[p.id] = { readyAt: Math.round(dur * (1 - f) / X.TICK) * X.TICK, dur: dur, hold: 0, stag: 0, pre: null };
    });
    pushBuffs(rs);
    return rs;
  }
  function buff0() { return { charge: 0, chargeFree: [], hunt: null, wall: 0, wallPull: [] }; }
  function stats0() { return { cards: 0, orders: 0, best: 0, kills: 0, kingHits: 0, mvp: {}, plays: {}, autoCards: 0 }; }

  // ---------------------------------------------------------------- small reads
  function elixir(rs, side) { var X = R().ELIXIR; return Math.min(X.max, Math.floor(rs.elix[side] / X.regenMs)); }
  function handOf(rs, side) { var q = rs.hand[side]; return { cards: q.slice(0, R().HAND), next: q[R().HAND] || null }; }
  function fast(rs) { return rs.phase === 'double' || rs.phase === 'ot'; }
  /** is the side on autopilot (its pieces act on their own)? true unless a human turned it off */
  function pilot(rs, side) { return !(rs.pilot && rs.pilot[side] === false); }
  function durFor(rs, p) {
    var X = R(), d = X.READY[p.cls] || 2000;
    if (fast(rs)) d *= X.TEMPO_K;
    if (p.cls === 'P' && rs.buffs[p.side].charge > rs.t) d *= X.BUFF.chargeK;
    return Math.round(d);
  }
  function ready(rs, id) {
    var b = rs.bars[id]; if (!b) return 0;
    if (b.readyAt <= rs.t) return 1;
    return Math.max(0, Math.min(1, 1 - (b.readyAt - rs.t) / Math.max(1, b.dur)));
  }
  function locked(rs, id) { return rs.lock[id] != null && rs.lock[id] > rs.t; }
  function landing(rs, id) { var st = rs.st[id]; return !!(st && st.land > rs.t); }
  function bound(rs, id) { var st = rs.st[id]; return !!(st && st.bound > rs.t); }
  function reserved(rs, sq) { return rs.resv[sq] != null && rs.resv[sq] > rs.t; }
  function inGrace(rs, p) { return !!p && p.cls === 'K' && rs.grace[p.side] > rs.t; }
  function liveFights(rs, side) { var n = 0; rs.fights.forEach(function (f) { if (f.until > rs.t && (!side || f.side === side)) n++; }); return n; }
  function armySize(s, side) { var n = 0; s.board.forEach(function (p) { if (p && p.side === side) n++; }); return n; }
  function pushBuffs(rs) {
    var v = {};
    SIDES.forEach(function (side) {
      var b = rs.buffs[side];
      v[side] = { charge: b.charge > rs.t, hunt: b.hunt && b.hunt.until > rs.t ? b.hunt.id : null, wall: b.wall > rs.t };
    });
    E().rt.setBuffs(rs.s, v);
  }
  function ev(rs, out, e) { e.at = rs.t; out.push(e); return e; }

  // ---------------------------------------------------------------- availability (re-validated against the CURRENT state)
  /** why the action `a` of the piece on `from` cannot go now (null = ok): locks, reservations, grace, the fight caps */
  function actWhy(rs, side, a) {
    var s = rs.s, X = R();
    if (a.type === 'move') return reserved(rs, a.to) ? 'reserved' : null;
    var d = s.board[idx(s, a.to)];
    if (!d || d.side === side) return 'target';
    if (locked(rs, d.id)) return 'locked';
    if (landing(rs, d.id)) return 'landing';
    if (inGrace(rs, d)) return 'grace';
    if (reserved(rs, a.to)) return 'reserved';
    if (liveFights(rs, side) >= X.FIGHT.perSide) return 'fightsSide';
    if (liveFights(rs, null) >= X.FIGHT.max) return 'fights';
    return null;
  }
  /** the legal and available actions of piece `id` now: [{type, from, to, ranged?, id}] */
  function candidates(rs, id) {
    var s = rs.s, i = findI(s, id);
    if (i < 0) return [];
    var p = s.board[i], from = sqOf(s, i), out = [];
    E().rt.targets(s, i).forEach(function (m) {
      var a = { type: m.type, from: from, to: m.to, id: id };
      if (m.ranged) a.ranged = true;
      if (!actWhy(rs, p.side, a)) out.push(a);
    });
    return out;
  }

  // ---------------------------------------------------------------- cards
  function cardTargets(rs, side, cardId) {
    var s = rs.s, C = D().RT_CARDS[cardId], X = R(), out = { kind: 'none', list: [], reason: null };
    if (!C) { out.reason = 'card'; return out; }
    if (C.type === 'drop') {
      out.kind = 'squares';
      if (armySize(s, side) >= X.ARMY_CAP) { out.reason = 'armyFull'; return out; }
      if (C.cls === 'Q' && E()._.m3Queens(s, side) >= D().COMBAT_M3.QUEEN_CAP) { out.reason = 'queenCap'; return out; }
      for (var t = 0; t < s.board.length; t++) { var sq = sqOf(s, t); if (!reserved(rs, sq) && !E().rt.dropWhy(s, side, C.cls, sq)) out.list.push(sq); }
      if (!out.list.length) out.reason = 'noSquare';
      return out;
    }
    if (C.type === 'spell') {
      out.kind = 'squares';
      for (var c = 0; c < s.board.length; c++) {
        var csq = sqOf(s, c);
        if (reserved(rs, csq)) continue;
        if (E().rt.spellTargets(s, side, cardId, csq).length) out.list.push(csq);
      }
      if (!out.list.length) out.reason = 'noTarget';
      return out;
    }
    if (cardId === 'hunt') {
      out.kind = 'pieces';
      s.board.forEach(function (p) { if (p && p.side !== side && !p.npc && !inGrace(rs, p) && !landing(rs, p.id)) out.list.push(p.id); });
      if (!out.list.length) out.reason = 'noTarget';
      return out;
    }
    if (cardId === 'super') {
      out.kind = 'pieces';
      s.board.forEach(function (p) { if (p && p.side === side && p.cls !== 'K' && !(p.m3 && p.m3.rtSuper)) out.list.push(p.id); });
      if (!out.list.length) out.reason = 'noTarget';
      return out;
    }
    if (cardId === 'wall' && rs.buffs[side].wall > rs.t) out.reason = 'wallActive';
    if (cardId === 'charge' && !s.board.some(function (p) { return p && p.side === side && p.cls === 'P'; })) out.reason = 'noPawn';
    return out;
  }
  /** why a card play is not legal now (null = legal). input = {side, card, sq?, targetId?} */
  function cardWhy(rs, inp) {
    var side = inp.side, C = D().RT_CARDS[inp.card];
    if (!C) return 'card';
    if (rs.over) return 'over';
    if (rs.phase === 'count') return 'count';
    if (rs.hand[side].slice(0, R().HAND).indexOf(inp.card) < 0) return 'hand';
    if (elixir(rs, side) < C.cost) return 'elixir';
    var tg = cardTargets(rs, side, inp.card);
    if (tg.reason) return tg.reason;
    if (tg.kind === 'squares' && tg.list.indexOf(inp.sq) < 0) return 'target';
    if (tg.kind === 'pieces' && tg.list.indexOf(inp.targetId) < 0) return 'target';
    return null;
  }
  function spend(rs, side, card) {
    var X = R(), C = D().RT_CARDS[card], q = rs.hand[side], k = q.indexOf(card);
    rs.elix[side] -= C.cost * X.ELIXIR.regenMs;
    if (k >= 0) { q.splice(k, 1); q.push(card); }
    rs.stats[side].cards++;
    rs.stats[side].plays[card] = (rs.stats[side].plays[card] || 0) + 1;
  }
  /** a piece lands on `sq` (a drop card, or a free reinforcement wave: o.wave) → its bar, the landing status, rtDrop */
  function placeDrop(rs, side, cls, sq, out, o) {
    var X = R(), r = applyE(rs, { type: 'drop', cls: cls, to: sq }, side, out);
    if (!r) return false;
    r.events.forEach(function (e) {
      if (e.t !== 'm3drop') return;
      var p = pieceOf(rs.s, e.id);
      rs.bars[e.id] = { readyAt: rs.t + X.DROP.landMs + X.DROP.firstReadyMs, dur: durFor(rs, p), hold: 0, stag: 0, pre: null };
      rs.st[e.id] = Object.assign(rs.st[e.id] || {}, { land: rs.t + X.DROP.landMs });
      ev(rs, out, { t: 'rtDrop', side: side, cls: cls, to: e.to, id: e.id, landMs: X.DROP.landMs, wave: !!(o && o.wave) });
      ev(rs, out, { t: 'rtStatus', id: e.id, st: 'land', on: true, until: rs.t + X.DROP.landMs });
    });
    return true;
  }
  /** reinforcements at double tempo and at overtime: WAVE.n free pawns per side on the brain's best drop squares */
  function wave(rs, out) {
    var X = R(), W = X.WAVE, A = AIRT();
    if (!W || !W.n || !A || !A.dropSquare) return;
    SIDES.forEach(function (side) {
      for (var k = 0; k < W.n; k++) {
        if (armySize(rs.s, side) >= X.ARMY_CAP) break;
        var sq = A.dropSquare(rs, side, W.cls || 'P');
        if (!sq || !placeDrop(rs, side, W.cls || 'P', sq, out, { wave: true })) break;
      }
    });
  }
  /** the AI's own emote (never the human's side): rate-limited, seeded, so a replay sends the same ones */
  function aiEmote(rs, side, key, out, always) {
    var X = R().EMOTE;
    if (!X || !rs.ai[side]) return;
    if (!always && (rs.t - rs.emo[side] < X.gapMs || hash32(rs.cfg.seed ^ 0xE307, rs.tick, side === 'p1' ? 1 : 2) % 100 >= X.pct)) return;
    rs.emo[side] = rs.t;
    ev(rs, out, { t: 'rtEmote', side: side, key: key, ai: true });
  }
  /** plays a validated card → events */
  function playCard(rs, inp, out) {
    var side = inp.side, card = inp.card, C = D().RT_CARDS[card], X = R(), s = rs.s, B = X.BUFF;
    spend(rs, side, card);
    rs.last[side] = { card: card, at: rs.t };
    ev(rs, out, { t: 'rtCard', side: side, card: card, cost: C.cost, sq: inp.sq || null, targetId: inp.targetId || null, auto: !!inp.auto });
    if (C.type === 'drop') { placeDrop(rs, side, C.cls, inp.sq, out, null); return; }
    if (C.type === 'spell') {
      var r2 = applyE(rs, { type: 'rtCast', card: card, at: inp.sq }, side, out);
      if (!r2) return;
      r2.events.forEach(function (e) {
        if (e.t !== 'rtCast') return;
        e.hits.forEach(function (h) {
          if (h.effect === 'dmg' && h.dmg > 0 && !h.killed) stagger(rs, h.id);
          if (h.effect === 'bind') {
            rs.st[h.id] = Object.assign(rs.st[h.id] || {}, { bound: rs.t + B.bindMs });
            ev(rs, out, { t: 'rtStatus', id: h.id, st: 'bound', on: true, until: rs.t + B.bindMs });
          }
          if (h.effect === 'heal') {
            var b = rs.bars[h.id];
            if (b && b.stag) { b.readyAt = Math.max(rs.t, b.readyAt - b.stag); b.stag = 0; }
            if (rs.st[h.id] && rs.st[h.id].bound > rs.t) { rs.st[h.id].bound = 0; ev(rs, out, { t: 'rtStatus', id: h.id, st: 'bound', on: false, until: rs.t }); }
          }
        });
        ev(rs, out, { t: 'rtCast', side: side, card: card, sq: e.at, tiles: e.tiles, hits: e.hits });
      });
      return;
    }
    var bf = rs.buffs[side];
    if (card === 'charge') {
      bf.charge = rs.t + B.chargeMs;
      var pawns = [];
      s.board.forEach(function (p, i) { if (p && p.side === side && p.cls === 'P') pawns.push({ id: p.id, r: side === 'p1' ? Math.floor(i / s.size) : s.size - 1 - Math.floor(i / s.size), i: i }); });
      pawns.sort(function (a, b) { return (b.r - a.r) || (a.i - b.i); });
      bf.chargeFree = pawns.slice(0, B.chargeFree).map(function (x) { return x.id; });
      bf.chargeFree.forEach(function (id) { var b = rs.bars[id]; if (b) { b.readyAt = Math.min(b.readyAt, rs.t); b.hold = 0; } });
      ev(rs, out, { t: 'rtBuff', side: side, kind: 'charge', until: bf.charge, targetId: null });
    } else if (card === 'hunt') {
      bf.hunt = { id: inp.targetId, until: rs.t + B.huntMs, free: B.huntFree };
      s.board.forEach(function (p) {
        if (!p || p.side !== side) return;
        var b = rs.bars[p.id]; if (!b || b.readyAt <= rs.t) return;
        b.readyAt = Math.max(rs.t, Math.round(b.readyAt - B.huntBoost * b.dur));
      });
      ev(rs, out, { t: 'rtBuff', side: side, kind: 'hunt', until: bf.hunt.until, targetId: inp.targetId });
    } else if (card === 'wall') {
      bf.wall = rs.t + B.wallMs;
      var ki = E()._.kingIdx(s, side), pull = [];
      if (ki >= 0) s.board.forEach(function (p, i) {
        if (!p || p.side !== side || p.cls === 'K') return;
        var d = E()._.cheb(s, i, ki);
        if (d === 2) pull.push({ id: p.id, i: i });
      });
      bf.wallPull = pull.slice(0, B.wallPull).map(function (x) { return x.id; });
      bf.wallPull.forEach(function (id) { var b = rs.bars[id]; if (b) b.readyAt = Math.min(b.readyAt, rs.t + (B.wallPullMs || 400)); });
      ev(rs, out, { t: 'rtBuff', side: side, kind: 'wall', until: bf.wall, targetId: null });
    } else if (card === 'super') {
      E().rt.setSuper(rs.s, inp.targetId, true);
      rs.st[inp.targetId] = Object.assign(rs.st[inp.targetId] || {}, { super: rs.t + B.superMs });
      ev(rs, out, { t: 'rtBuff', side: side, kind: 'super', until: rs.t + B.superMs, targetId: inp.targetId });
    }
    pushBuffs(rs);
  }

  // ---------------------------------------------------------------- orders
  function orderFor(rs, id) { return rs.orders[id] || null; }
  /** the kind of order a tap on `sq` gives piece `id` now: move / attack (legal now), goto (an empty square out of reach), chase
   *  (an enemy out of reach), or null (an own piece / the same square) */
  function orderKind(rs, id, sq) {
    var s = rs.s, i = findI(s, id);
    if (i < 0 || !sq || sqOf(s, i) === sq) return null;
    var q = s.board[idx(s, sq)], p = s.board[i];
    if (q && q.side === p.side) return null;
    var legal = E().rt.targets(s, i).filter(function (m) { return m.to === sq; })[0];
    if (legal) return legal.type === 'attack' ? 'attack' : 'move';
    return q ? 'chase' : 'goto';
  }
  function kingDanger(rs, side, sq) { var A = AIRT(); return A && A.attackersOf ? A.attackersOf(rs.s, other(side), idx(rs.s, sq)) >= 2 : false; }
  function orderWhy(rs, inp) {
    var s = rs.s, p = pieceOf(s, inp.id);
    if (rs.over) return 'over';
    if (!p || p.side !== inp.side) return 'piece';
    if (inp.kind === 'hold' || inp.kind === 'cancel') return null;
    if (U().sqToIdx(inp.to || '', s.size) < 0) return 'square';
    var k = orderKind(rs, inp.id, inp.to);
    if (!k) return 'square';
    if (p.cls === 'K' && (k === 'move' || k === 'goto') && !inp.confirm && kingDanger(rs, inp.side, inp.to)) return 'kingDanger';
    return null;
  }
  function addOrder(rs, inp, out) {
    var X = R().ORDERS, s = rs.s, p = pieceOf(s, inp.id), k = orderKind(rs, inp.id, inp.to);
    var q = s.board[idx(s, inp.to)];
    var o = { id: inp.id, side: inp.side, kind: k, to: inp.to, targetId: q && q.side !== p.side ? q.id : null, until: rs.t + X.ttl, seq: ++rs.seq, blockedAt: null };
    rs.orders[inp.id] = o;
    var mine = Object.keys(rs.orders).map(function (id) { return rs.orders[id]; }).filter(function (x) { return x.side === inp.side; })
      .sort(function (a, b) { return a.seq - b.seq; });
    while (mine.length > X.max) { var old = mine.shift(); delete rs.orders[old.id]; ev(rs, out, { t: 'rtOrder', side: old.side, id: old.id, kind: old.kind, to: old.to, targetId: old.targetId, state: 'cancel' }); }
    rs.stats[inp.side].orders++;
    var b = rs.bars[inp.id]; if (b) b.hold = 0;
    ev(rs, out, { t: 'rtOrder', side: inp.side, id: inp.id, kind: k, to: inp.to, targetId: o.targetId, state: 'queued' });
  }
  function endOrder(rs, o, state, out) {
    if (rs.orders[o.id] === o) delete rs.orders[o.id];
    ev(rs, out, { t: 'rtOrder', side: o.side, id: o.id, kind: o.kind, to: o.to, targetId: o.targetId, state: state });
  }
  /** the step a goto / chase takes: the available move that shortens the distance to `goal` most (knight: BFS depth 3) */
  function stepToward(rs, id, cands, goal) {
    var s = rs.s, p = pieceOf(s, id), gi = idx(s, goal), best = null, bd = 1e9;
    var dist = function (fromI) {
      if (p.cls !== 'N') return E()._.cheb(s, fromI, gi);
      var N = s.size, seen = {}, fr = [fromI]; seen[fromI] = 1;
      for (var dep = 0; dep <= 3; dep++) {
        if (fr.indexOf(gi) >= 0) return dep;
        var nx = [];
        fr.forEach(function (x) {
          var c = x % N, r = (x - c) / N;
          [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].forEach(function (d) {
            var cc = c + d[0], rr = r + d[1];
            if (cc < 0 || rr < 0 || cc >= N || rr >= N) return;
            var t = rr * N + cc; if (!seen[t]) { seen[t] = 1; nx.push(t); }
          });
        });
        fr = nx;
      }
      return 4 + E()._.cheb(s, fromI, gi);
    };
    var d0 = dist(findI(s, id));
    cands.forEach(function (a) { if (a.type !== 'move') return; var d = dist(idx(s, a.to)); if (d < bd || (d === bd && best && a.to < best.to)) { bd = d; best = a; } });
    return best && bd < d0 ? best : null;
  }
  /** a manual order at the piece's readiness → {act} | {blocked} | {fail} | null (no order) */
  function orderAction(rs, id, cands) {
    var o = rs.orders[id];
    if (!o) return null;
    var s = rs.s;
    if (o.until <= rs.t) return { fail: 'ttl', o: o };
    var tgt = o.targetId ? pieceOf(s, o.targetId) : null;
    if (o.targetId && !tgt) return { fail: 'dead', o: o };
    if (o.kind === 'attack' || o.kind === 'chase') {
      var ti = findI(s, o.targetId), tsq = sqOf(s, ti);
      var a = cands.filter(function (x) { return x.type === 'attack' && x.to === tsq; })[0];
      if (a) return { act: a, o: o };
      var legal = E().rt.targets(s, findI(s, id)).some(function (m) { return m.type === 'attack' && m.to === tsq; });
      if (legal) return { blocked: true, o: o };
      var st = stepToward(rs, id, cands, tsq);
      if (st) return { act: st, o: o, keep: true };
      return o.kind === 'attack' ? { blocked: true, o: o } : { blocked: true, o: o };
    }
    if (o.kind === 'move' || o.kind === 'goto') {
      var q = s.board[idx(s, o.to)];
      var direct = cands.filter(function (x) { return x.to === o.to; })[0];
      if (direct) return { act: direct, o: o };
      if (q && q.side === pieceOf(s, id).side) return { blocked: true, o: o };
      var st2 = stepToward(rs, id, cands, o.to);
      if (st2) return { act: st2, o: o, keep: true };
      return { blocked: true, o: o };
    }
    return null;
  }

  // ---------------------------------------------------------------- engine calls + post-processing
  function applyE(rs, act, side, out) {
    if (rs.s.over) return null;                                      // regicide this tick: the end check closes the match
    var a = Object.assign({}, act, { t: Math.max(0, rs.t) });
    var r;
    try { r = E().apply(rs.s, a, { rt: true, side: side }); }
    catch (e) { rs.errors++; rs.lastError = { t: rs.t, type: act.type, msg: String(e && e.message || e) }; if (act.id || act.from) { var p = act.from ? rs.s.board[idx(rs.s, act.from)] : null; var b = p && rs.bars[p.id]; if (b) b.hold = rs.t + beat('errorHoldMs', 1000); } return null; }
    rs.s = r.state;
    pushBuffs(rs);
    post(rs, r.events, side, out);
    return r;
  }
  function stagger(rs, id) {
    var p = pieceOf(rs.s, id), b = rs.bars[id], X = R();
    if (!p || !b || p.cls === 'K') return;
    b.readyAt = Math.max(b.readyAt, rs.t) + X.STAGGER_MS; b.stag = X.STAGGER_MS;
  }
  function killNote(rs, side, killerId, out) {
    if (side !== 'p1' && side !== 'p2') return;
    var X = R(), st = rs.stats[side];
    st.kills++;
    if (killerId) st.mvp[killerId] = (st.mvp[killerId] || 0) + 1;
    var arr = rs.streak[side].filter(function (t0) { return rs.t - t0 < X.STREAK_MS; });
    arr.push(rs.t); rs.streak[side] = arr;
    if (arr.length > st.best) st.best = arr.length;
    if (arr.length >= 2) { ev(rs, out, { t: 'rtStreak', side: side, n: arr.length }); aiEmote(rs, side, 'haha', out); }
  }
  function post(rs, events, side, out) {
    var X = R(), s = rs.s;
    var cev = null;
    events.forEach(function (e) { if (e.t === 'combat') cev = e; });
    if (cev) {
      var until = rs.t + X.FIGHT.ms, fid = ++rs.fightSeq, gms = rs.phase === 'ot' && X.KING.otGraceMs != null ? X.KING.otGraceMs : X.KING.graceMs;
      rs.lastClash = rs.t;
      var att = pieceOf(s, cev.attId), def = pieceOf(s, cev.defId);
      [cev.attId, cev.defId].forEach(function (id) { rs.lock[id] = until; });
      [cev.from, cev.to].forEach(function (sq) { rs.resv[sq] = until; });
      rs.fights.push({ id: fid, side: cev.side, attId: cev.attId, defId: cev.defId, until: until });
      var ab = rs.bars[cev.attId];
      if (att && ab) { ab.dur = durFor(rs, att); ab.readyAt = until + Math.round(ab.dur * X.ATTACK_RECOVER); ab.hold = 0; ab.stag = 0; }
      if (def && cev.dmgDef > 0 && !cev.killedDef) stagger(rs, cev.defId);
      if (att && cev.dmgAtt > 0 && !cev.killedAtt) stagger(rs, cev.attId);
      var king = cev.defCls === 'K' || cev.attCls === 'K';
      if (cev.defCls === 'K' && def && cev.dmgDef > 0) {
        rs.grace[def.side] = rs.t + gms; rs.stats[def.side].kingHits++;
        ev(rs, out, { t: 'rtKingHit', side: def.side, hp: def.hp, graceUntil: rs.grace[def.side] });
        ev(rs, out, { t: 'rtStatus', id: def.id, st: 'grace', on: true, until: rs.grace[def.side] });
      }
      if (cev.attCls === 'K' && att && cev.dmgAtt > 0) {
        rs.grace[att.side] = rs.t + gms; rs.stats[att.side].kingHits++;
        ev(rs, out, { t: 'rtKingHit', side: att.side, hp: att.hp, graceUntil: rs.grace[att.side] });
      }
      var kind = cev.kind === 'none' ? 'miss' : cev.kind;
      var kp = king ? (cev.defCls === 'K' ? (def ? def.hp : 0) : (att ? att.hp : 0)) : null;
      ev(rs, out, { t: 'rtFight', fightId: fid, side: cev.side, attId: cev.attId, defId: cev.defId, from: cev.from, to: cev.to,
        attCls: cev.attCls, defCls: cev.defCls, faces: cev.faces, totals: cev.totals, mods: cev.mods, lines: cev.lines, band: cev.band,
        kind: kind, dmgDef: cev.dmgDef, dmgAtt: cev.dmgAtt, killedDef: cev.killedDef, killedAtt: cev.killedAtt, movedIn: cev.movedIn,
        ranged: !!cev.ranged, super: cev.super || null, king: king, kingHp: kp, lockMs: X.FIGHT.ms, ev: cev });
      if (cev.killedDef) killNote(rs, cev.side, cev.attId, out);
      if (cev.killedAtt) killNote(rs, other(cev.side), cev.defId, out);
      if (cev.defCls === 'K' && cev.dmgDef > 0 && !cev.killedDef) { aiEmote(rs, cev.side, 'bring', out); aiEmote(rs, other(cev.side), 'whoa', out); }
      if (cev.movedIn) rs.resv[cev.to] = until;
    }
    events.forEach(function (e) {
      if (e.t === 'move' && !e.capture) ev(rs, out, { t: 'rtMove', id: e.id, side: e.side, from: e.from, to: e.to });
      else if (e.t === 'death' && e.source === 'spell') killNote(rs, e.by, null, out);
      else if (e.t === 'promote' || e.t === 'm3promo') ev(rs, out, { t: 'rtPromo', id: e.id, cls: e.cls, sq: e.sq });
    });
    var sc = E().rt.score(rs.s);
    if (sc.p1.kills !== rs.score.p1 || sc.p2.kills !== rs.score.p2) {
      rs.score = { p1: sc.p1.kills, p2: sc.p2.kills };
      ev(rs, out, { t: 'rtScore', p1: rs.score.p1, p2: rs.score.p2 });
    }
  }

  // ---------------------------------------------------------------- the tick
  function priSide(rs) { return rs.tick % 2 === 0 ? 'p1' : 'p2'; }
  function step(rs, inputs) {
    var out = [], X = R();
    if (rs.over) return { rs: rs, events: out };
    // 1. clock
    rs.tick++; rs.t += X.TICK;
    if (rs.phase === 'count') {
      if (rs.t >= 0) { rs.t = 0; rs.phase = 'normal'; ev(rs, out, { t: 'rtPhase', phase: 'normal' }); }
      else {
        // the countdown takes only the pilot switch (the play auto / manual toggle may be flipped before the start)
        (inputs || []).forEach(function (inp) { if (inp && inp.kind === 'pilot') input(rs, inp, out, true); });
        return { rs: rs, events: out };
      }
    }
    var pri = priSide(rs);
    // 2. human inputs, (tick, seq) order, same-tick conflicts by pri
    (inputs || []).slice().sort(function (a, b) {
      return ((a.tick || 0) - (b.tick || 0)) || ((a.side === pri ? 0 : 1) - (b.side === pri ? 0 : 1)) || ((a.seq || 0) - (b.seq || 0));
    }).forEach(function (inp) { input(rs, inp, out, true); });
    // 3. AI card brains, then the human leak guard
    SIDES.forEach(function (side) { if (rs.ai[side] && !rs.over) aiCards(rs, side, out); });
    SIDES.forEach(function (side) { if (!rs.ai[side] && !rs.over) leakGuard(rs, side, out); });
    if (rs.over) return { rs: rs, events: out };
    // 4. expiries
    expire(rs, out);
    // 5. elixir and tokens
    var mult = fast(rs) ? 2 : 1, cap = X.ELIXIR.max * X.ELIXIR.regenMs, tms = fast(rs) ? X.TOKENS.msFast : X.TOKENS.ms;
    SIDES.forEach(function (side) {
      var a = rs.elix[side] + X.TICK * mult;
      if (a > cap) { rs.wasted[side] += a - cap; a = cap; }
      rs.elix[side] = a;
      rs.tokens[side] = Math.min(X.TOKENS.cap, Math.round((rs.tokens[side] + X.TICK / tms) * 1e6) / 1e6);
    });
    // 6–8. ready set → piece actions → post-processing
    actions(rs, out, pri);
    telegraph(rs, out);
    // 9. end checks
    endChecks(rs, out);
    return { rs: rs, events: out };
  }
  function input(rs, inp, out, logIt) {
    var X = R();
    if (!inp || rs.over) return false;
    var why = validate(rs, inp);
    if (why) { if (inp.kind === 'order' || inp.kind === 'card' || inp.kind === 'pilot') ev(rs, out, { t: 'rtReject', side: inp.side, kind: inp.kind, why: why, card: inp.card || null, id: inp.id || null }); return false; }
    if (logIt && !inp.ai && !inp.auto) rs.log.push(Object.assign({ tick: rs.tick }, inp));
    if (inp.kind === 'pilot') setPilot(rs, inp.side, inp.on, out);
    else if (inp.kind === 'card') playCard(rs, inp, out);
    else if (inp.kind === 'order') addOrder(rs, inp, out);
    else if (inp.kind === 'cancel') { var o = rs.orders[inp.id]; if (o) endOrder(rs, o, 'cancel', out); }
    else if (inp.kind === 'hold') {
      if (rs.hold[inp.id]) delete rs.hold[inp.id]; else rs.hold[inp.id] = true;
      ev(rs, out, { t: 'rtOrder', side: inp.side, id: inp.id, kind: 'hold', to: null, targetId: null, state: rs.hold[inp.id] ? 'queued' : 'cancel' });
    } else if (inp.kind === 'emote') ev(rs, out, { t: 'rtEmote', side: inp.side, key: inp.key });
    void X;
    return true;
  }
  function validate(rs, inp) {
    if (!inp || (inp.side !== 'p1' && inp.side !== 'p2')) return 'side';
    if (inp.kind === 'card') return cardWhy(rs, inp);
    if (inp.kind === 'order' || inp.kind === 'hold' || inp.kind === 'cancel') return orderWhy(rs, inp);
    if (inp.kind === 'emote') return ['wp', 'haha', 'whoa', 'bring'].indexOf(inp.key) >= 0 ? null : 'emote';
    if (inp.kind === 'pilot') {
      if (rs.over) return 'over';
      if (typeof inp.on !== 'boolean') return 'pilot';
      if (rs.ai[inp.side] && !inp.on) return 'aiPilot';                 // the AI side is always on autopilot
      return null;
    }
    return 'kind';
  }
  /** the pilot switch: on = the pieces act on their own (the default); off = manual, orders only. Clears the side's
   *  full-bar timer, threat telegraphs and idle holds so the new mode starts clean. */
  function setPilot(rs, side, on, out) {
    if (!rs.pilot) rs.pilot = { p1: true, p2: true };
    rs.pilot[side] = !!on;
    rs.auto[side].fullSince = null;
    rs.s.board.forEach(function (p) {
      if (!p || p.side !== side) return;
      var b = rs.bars[p.id]; if (!b) return;
      if (b.pre) ev(rs, out, { t: 'rtThreat', targetId: b.pre.targetId, attId: p.id, on: false });
      b.pre = null; if (b.hold > rs.t) b.hold = 0;
    });
    ev(rs, out, { t: 'rtPilot', side: side, on: !!on });
  }
  function aiCards(rs, side, out) {
    var A = AIRT(), st = rs.ai[side], L = R().AI[st.level] || R().AI.veteran;
    if (!A || rs.phase === 'count') return;
    if (st.pending && rs.t >= st.pending.readyAt) {
      var pd = st.pending; st.pending = null;
      var inp = { side: side, kind: 'card', card: pd.card, sq: pd.sq || null, targetId: pd.targetId || null, ai: true };
      if (!cardWhy(rs, inp)) playCard(rs, inp, out);
    }
    if (!st.pending && rs.t >= st.nextThinkAt) {
      st.nextThinkAt = rs.t + L.thinkMs + Math.round((hash32(rs.cfg.seed ^ 0xA1C4, rs.tick, side === 'p1' ? 1 : 2) % 5) * beat('thinkJitter', 200));
      var pick = A.cards(rs, side, st.level);
      if (pick) st.pending = { card: pick.card, sq: pick.sq || null, targetId: pick.targetId || null, readyAt: rs.t + (pick.urgent ? Math.round(L.reactMs / 2) : L.reactMs) };
    }
  }
  function leakGuard(rs, side, out) {
    var X = R(), au = rs.auto[side];
    if (rs.cfg.autoCards === 'off' || rs.phase === 'count' || !pilot(rs, side)) { au.fullSince = null; return; }
    var A = AIRT();
    // King at 1 ❤ and threatened, Wall in hand → Wall at once
    var s = rs.s, ki = E()._.kingIdx(s, side);
    if (A && ki >= 0 && s.board[ki].hp <= 1 && A.attackersOf(s, other(side), ki) >= 1) {
      var w = { side: side, kind: 'card', card: 'wall', auto: true };
      if (!cardWhy(rs, w)) { playCard(rs, w, out); rs.stats[side].autoCards++; return; }
    }
    if (elixir(rs, side) < X.ELIXIR.max) { au.fullSince = null; return; }
    if (au.fullSince == null) au.fullSince = rs.t;
    if (rs.t - au.fullSince < X.AUTOCARDS.fullMs || !A) return;
    /* full for fullMs: the autopilot plays the card brain's pick, else cycles whatever card has any legal target (so a hand of
       spells / orders never clogs at 10 elixir) */
    var pk = (A.cards && A.cards(rs, side, X.AUTOCARDS.level || 'veteran')) || (A.cycle && A.cycle(rs, side));
    if (!pk) return;
    var inp = { side: side, kind: 'card', card: pk.card, sq: pk.sq || null, targetId: pk.targetId || null, auto: true };
    if (!cardWhy(rs, inp)) { playCard(rs, inp, out); rs.stats[side].autoCards++; au.fullSince = null; }
  }
  function expire(rs, out) {
    var s = rs.s, t = rs.t, alive = {};
    s.board.forEach(function (p) { if (p) alive[p.id] = p; });
    Object.keys(rs.lock).forEach(function (id) { if (rs.lock[id] <= t || !alive[id]) delete rs.lock[id]; });
    Object.keys(rs.resv).forEach(function (sq) { if (rs.resv[sq] <= t) delete rs.resv[sq]; });
    rs.fights = rs.fights.filter(function (f) { return f.until > t; });
    Object.keys(rs.bars).forEach(function (id) { if (!alive[id]) { delete rs.bars[id]; delete rs.hold[id]; } });
    Object.keys(rs.st).forEach(function (id) {
      var st = rs.st[id];
      if (!alive[id]) { delete rs.st[id]; return; }
      if (st.bound && st.bound <= t) {
        st.bound = 0;
        if (alive[id].m3 && alive[id].m3.st.bound) { E().rt.setStatus(rs.s, id, 'bound', false); }
        ev(rs, out, { t: 'rtStatus', id: id, st: 'bound', on: false, until: t });
      }
      if (st.land && st.land <= t) { st.land = 0; ev(rs, out, { t: 'rtStatus', id: id, st: 'land', on: false, until: t }); }
      if (st.super && st.super <= t) { st.super = 0; if (alive[id].m3 && alive[id].m3.rtSuper) E().rt.setSuper(rs.s, id, false); }
    });
    SIDES.forEach(function (side) {
      if (rs.grace[side] && rs.grace[side] <= t) {
        var ki = E()._.kingIdx(s, side);
        if (ki >= 0) ev(rs, out, { t: 'rtStatus', id: s.board[ki].id, st: 'grace', on: false, until: t });
        rs.grace[side] = 0;
      }
      var b = rs.buffs[side];
      if (b.charge && b.charge <= t) { b.charge = 0; b.chargeFree = []; }
      if (b.hunt && (b.hunt.until <= t || !alive[b.hunt.id])) b.hunt = null;
      if (b.wall && b.wall <= t) { b.wall = 0; b.wallPull = []; }
    });
    Object.keys(rs.orders).forEach(function (id) {
      var o = rs.orders[id];
      if (!alive[id]) { delete rs.orders[id]; return; }
      if (o.until <= t) endOrder(rs, o, 'fail', out);
      else if (o.targetId && !alive[o.targetId]) endOrder(rs, o, 'fail', out);
    });
    pushBuffs(rs);
  }
  function isHuman(rs, side) { return !rs.ai[side]; }
  function levelOf(rs, side) { return rs.ai[side] ? rs.ai[side].level : 'auto'; }
  /** one piece's pick: (a) a manual order, (b) a free Hunt attack, (c) a free Charge pawn, (d) the brain → {act, free, manual, o} */
  function pickFor(rs, id, side, out, A0) {
    var X = R(), A = A0 || AIRT(), cands = candidates(rs, id), bf = rs.buffs[side];
    var oa = orderAction(rs, id, cands);
    if (oa) {
      if (oa.fail) { endOrder(rs, oa.o, 'fail', out); }
      else if (oa.blocked) {
        if (oa.o.blockedAt == null) oa.o.blockedAt = rs.t;
        if (rs.t - oa.o.blockedAt >= X.ORDERS.blockedMs) endOrder(rs, oa.o, 'fail', out);
        else return { wait: true };
      } else { oa.o.blockedAt = null; return { act: oa.act, manual: true, o: oa.o, keep: !!oa.keep }; }
    }
    if (!pilot(rs, side)) return null;                                 // manual play: no free swings, no brain
    var meI = findI(rs.s, id), me = meI >= 0 ? rs.s.board[meI] : null;
    var hurtKing = !!(me && me.cls === 'K' && me.hp < Math.max(2, me.maxHp || 2));   // a wounded King never takes a free swing
    if (!hurtKing && bf.hunt && bf.hunt.until > rs.t && bf.hunt.free > 0) {
      var hi = findI(rs.s, bf.hunt.id);
      if (hi >= 0) { var hsq = sqOf(rs.s, hi), ha = cands.filter(function (a) { return a.type === 'attack' && a.to === hsq; })[0]; if (ha) return { act: ha, free: 'hunt' }; }
    }
    var lvl = levelOf(rs, side);
    var chargeFree = bf.charge > rs.t && bf.chargeFree.indexOf(id) >= 0;
    if (!A) return null;
    var pick = A.piece(rs, id, lvl, cands, { hold: !!rs.hold[id] });
    if (chargeFree) { bf.chargeFree = bf.chargeFree.filter(function (x) { return x !== id; }); if (pick) return { act: pick.act, free: 'charge' }; }
    return pick ? { act: pick.act, brain: true } : null;
  }
  function actions(rs, out, pri, A0) {
    var X = R(), s = rs.s, t = rs.t;
    var lists = { p1: [], p2: [] };
    s.board.forEach(function (p) {
      if (!p || p.npc) return;
      var b = rs.bars[p.id];
      if (!b || b.readyAt > t || b.hold > t) return;
      if (locked(rs, p.id) || bound(rs, p.id) || landing(rs, p.id)) return;
      if (!pilot(rs, p.side) && !rs.orders[p.id]) return;               // manual play: only pieces with an order act
      lists[p.side].push({ id: p.id, at: b.readyAt });
    });
    SIDES.forEach(function (side) { lists[side].sort(function (a, b) { return (a.at - b.at) || (a.id < b.id ? -1 : 1); }); });
    var done = { p1: 0, p2: 0 }, pos = { p1: 0, p2: 0 }, evals = { p1: 0, p2: 0 }, order = [pri, other(pri)];
    var progress = true;
    while (progress && !rs.over && !rs.s.over) {
      progress = false;
      for (var k = 0; k < 2 && !rs.over && !rs.s.over; k++) {
        var side = order[k];
        if (done[side] >= X.PER_TICK) continue;
        while (pos[side] < lists[side].length && evals[side] < 8) {
          var it = lists[side][pos[side]++], p = pieceOf(rs.s, it.id);
          if (!p || locked(rs, it.id)) continue;
          var hasOrder = !!rs.orders[it.id];
          var need = hasOrder ? 1 : (isHuman(rs, side) ? 1 + X.TOKENS.humanReserve : 1 + (X.TOKENS.aiReserve[levelOf(rs, side)] || 0));
          var freeLikely = (rs.buffs[side].charge > t && rs.buffs[side].chargeFree.indexOf(it.id) >= 0) ||
            (rs.buffs[side].hunt && rs.buffs[side].hunt.free > 0 && rs.buffs[side].hunt.until > t);
          if (rs.tokens[side] < (hasOrder ? 1 : Math.min(need, X.TOKENS.cap)) && !freeLikely) continue;
          evals[side]++;
          var pk = pickFor(rs, it.id, side, out, A0);
          if (!pk || pk.wait) { var bb = rs.bars[it.id]; if (bb) bb.hold = t + X.IDLE.retryMs; continue; }
          var free = !!pk.free;
          if (!free && rs.tokens[side] < (pk.manual ? 1 : Math.min(need, X.TOKENS.cap))) continue;
          if (!doAct(rs, side, it.id, pk, out)) { var b2 = rs.bars[it.id]; if (b2) b2.hold = t + X.IDLE.retryMs; continue; }
          if (!free) rs.tokens[side] = Math.round((rs.tokens[side] - 1) * 1e6) / 1e6;
          done[side]++; progress = true;
          break;
        }
      }
    }
  }
  function doAct(rs, side, id, pk, out) {
    var X = R(), a = pk.act, p = pieceOf(rs.s, id);
    if (!p || actWhy(rs, side, a)) return false;
    var act = { type: a.type, from: a.from, to: a.to };
    if (a.type === 'attack' && p.m3 && p.m3.rtSuper) act.super = true;
    var b = rs.bars[id], pre = b && b.pre;
    var r = applyE(rs, act, side, out);
    if (!r) return false;
    if (pre) { ev(rs, out, { t: 'rtThreat', targetId: pre.targetId, attId: id, on: false }); b.pre = null; }
    var np = pieceOf(rs.s, id);
    if (a.type === 'move' && np && b) { b.dur = durFor(rs, np); b.readyAt = rs.t + b.dur; b.hold = 0; b.stag = 0; }
    if (a.type === 'attack' && act.super) { if (rs.st[id]) rs.st[id].super = 0; }
    if (pk.free === 'hunt') { var h = rs.buffs[side].hunt; if (h) h.free--; }
    if (pk.manual && pk.o) {
      if (pk.keep && np && rs.orders[id] === pk.o) { pk.o.until = Math.max(pk.o.until, rs.t + beat('orderKeepMs', 2000)); }
      else endOrder(rs, pk.o, 'done', out);
    }
    return true;
  }
  /** the threat telegraph: an enemy piece whose bar passes 85 % with a pre-pick on a King, a Queen or a piece worth ≥ 5 */
  function telegraph(rs, out, A0) {
    var A = A0 || AIRT(); if (!A || rs.over) return;
    var s = rs.s;
    s.board.forEach(function (p) {
      if (!p || p.npc || !pilot(rs, p.side)) return;                   // a manual side never picks on its own
      var b = rs.bars[p.id]; if (!b) return;
      var r = ready(rs, p.id);
      if (r < 0.85 || b.pre !== null || locked(rs, p.id) || bound(rs, p.id)) return;
      b.pre = false;
      var pick = A.piece(rs, p.id, 'warlord', candidates(rs, p.id), { quiet: true });
      if (!pick || pick.act.type !== 'attack') return;
      var d = s.board[idx(s, pick.act.to)];
      if (!d) return;
      var V = D().COMBAT_M3.VALUE[d.cls] || 0;
      if (d.cls === 'K' || d.cls === 'Q' || V >= 5) { b.pre = { targetId: d.id }; ev(rs, out, { t: 'rtThreat', targetId: d.id, attId: p.id, on: true }); }
    });
  }
  function finishBy(rs, out, reason, act) {
    var r = null;
    if (act) { try { r = E().apply(rs.s, act, { rt: true, side: 'p1' }); rs.s = r.state; } catch (e) { rs.errors++; } }
    var o = rs.s.over;
    var winner = o ? o.winner : null;
    if (!winner) winner = rs.score.p1 >= rs.score.p2 ? 'p1' : 'p2';
    if (reason === 'duel' && !(o && o.duel)) reason = 'value';       // level on eaten pieces, decided by their value (no dice thrown)
    rs.phase = 'over';
    var sc = E().rt.score(rs.s);
    rs.score = { p1: sc.p1.kills, p2: sc.p2.kills };
    rs.over = { winner: winner, reason: reason, score: { p1: rs.score.p1, p2: rs.score.p2 }, t: rs.t, duel: o && o.duel ? o.duel : null };
    SIDES.forEach(function (side) { rs.stats[side].wasted = Math.round(rs.wasted[side] / R().ELIXIR.regenMs * 10) / 10; });
    if (reason !== 'surrender') SIDES.forEach(function (side) { if (rs.ai[side]) aiEmote(rs, side, winner === side ? 'haha' : 'wp', out, true); });
    ev(rs, out, { t: 'rtEnd', winner: winner, reason: reason, score: rs.over.score, stats: rs.stats, duel: rs.over.duel });
  }
  function endChecks(rs, out) {
    var X = R(), C = X.CLOCK;
    if (rs.s.over) { finishBy(rs, out, rs.s.over.reason === 'surrender' ? 'surrender' : 'regicide'); return; }
    if (rs.phase === 'normal' && rs.t >= C.doubleAt) { rs.phase = 'double'; ev(rs, out, { t: 'rtPhase', phase: 'double' }); wave(rs, out); }
    if (rs.phase === 'double' && rs.t >= C.ms) {
      if (rs.score.p1 !== rs.score.p2) { finishBy(rs, out, 'time', { type: 'timeUp' }); return; }
      rs.phase = 'ot'; rs.otKills = { p1: rs.score.p1, p2: rs.score.p2 };
      SIDES.forEach(function (side) { rs.grace[side] = Math.min(rs.grace[side] || 0, rs.t); });   // sudden death: no King shield carries over
      ev(rs, out, { t: 'rtPhase', phase: 'ot' });
      wave(rs, out);
      return;
    }
    if (rs.phase === 'ot') {
      if (rs.score.p1 !== rs.score.p2) { finishBy(rs, out, 'ot', { type: 'timeUp' }); return; }
      if (rs.t >= C.ms + C.otMs) finishBy(rs, out, 'duel', { type: 'timeUp' });
    }
  }
  /** the human gives up (rt never asks; the UI confirms first) */
  function surrender(rs, side) {
    var out = [];
    if (rs.over) return out;
    try { var r = E().apply(rs.s, { type: 'surrender' }, { rt: true, side: side }); rs.s = r.state; } catch (e) { rs.errors++; }
    finishBy(rs, out, 'surrender');
    return out;
  }

  // ---------------------------------------------------------------- headless run, hash, brain
  function run(cfg, policies, ms, o) {
    o = o || {};
    var rs = create(cfg), all = [], limit = ms == null ? R().CLOCK.ms + R().CLOCK.otMs + 1000 : ms;
    policies = policies || {};
    while (!rs.over && rs.t < limit) {
      var inputs = [];
      SIDES.forEach(function (side) {
        var f = policies[side];
        if (typeof f === 'string') f = AIRT() && AIRT().policies[f];
        if (typeof f === 'function') (f(rs, side) || []).forEach(function (x) { x.side = side; if (x.tick == null) x.tick = rs.tick + 1; if (x.seq == null) x.seq = ++rs.seq; inputs.push(x); });
      });
      var r = step(rs, inputs);
      if (!o.noEvents) for (var k = 0; k < r.events.length; k++) all.push(r.events[k]);
      if (o.onStep) o.onStep(rs, r.events);
    }
    return { rs: rs, events: all };
  }
  function canon(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }
  function hash(rs) {
    var s = rs.s, board = [];
    s.board.forEach(function (p, i) { if (p) board.push([i, p.id, p.cls, p.side, p.hp, p.m3 ? p.m3.st.bound : 0, p.m3 && p.m3.rtSuper ? 1 : 0]); });
    var str = canon({ t: rs.t, ph: rs.phase, b: board, bars: rs.bars, lock: rs.lock, resv: rs.resv, st: rs.st, gr: rs.grace, or: rs.orders, ho: rs.hold,
      bu: rs.buffs, el: rs.elix, tk: rs.tokens, hd: rs.hand, sc: rs.score, ai: rs.ai, pi: rs.pilot, ply: s.ply, over: rs.over ? [rs.over.winner, rs.over.reason] : null });
    var h = 0x811C9DC5;
    for (var k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function brain(rs, id, level) { var A = AIRT(); return A ? A.piece(rs, id, level || 'veteran', candidates(rs, id), {}) : null; }

  return { rt: {
    create: create, step: step, run: run, hash: hash, validate: validate, cardTargets: cardTargets, brain: brain, surrender: surrender,
    elixir: elixir, hand: handOf, orderFor: orderFor, orderKind: orderKind, ready: ready, candidates: candidates, durFor: durFor,
    locked: locked, landing: landing, bound: bound, reserved: reserved, inGrace: inGrace, liveFights: liveFights, armySize: armySize,
    other: other, canon: canon, pilot: pilot,
    /** internal helpers for BC.siege (V6) only — V5 never reads this key */
    _: { applyE: applyE, post: post, actions: actions, telegraph: telegraph, expire: expire, actWhy: actWhy, placeDrop: placeDrop, input: input,
      stagger: stagger, killNote: killNote, setPilot: setPilot, pushBuffs: pushBuffs, buff0: buff0, stats0: stats0, priSide: priSide, ev: ev, fast: fast,
      pickFor: pickFor, candidates: candidates, doAct: doAct, orderAction: orderAction, endOrder: endOrder }
  } };
});
