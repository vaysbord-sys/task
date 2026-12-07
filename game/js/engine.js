/* TIMURAJI · Battle Chess — engine.js (BC.engine)
 * The rules of a match (BUILD_SPEC §5.1–§5.5, GDD §3). Pure: no DOM, no clock, no Math.random.
 *
 * PUBLIC API (all pure; `state` is never mutated — apply() returns a new state):
 *   newMatch(cfg) → state
 *   legalMoves(state, sq) → [{to, type:'move'|'attack'|'castle', promo?:true}]
 *   legalActions(state, opts?) → [Action]       opts = {cards, strikes, fate, skills} (all default true)
 *   support(state, attackerSq, targetSq) → int   odds(state, from, to, opts?) → Odds
 *   resolveAttack(state, action, face, face2?) → {state, events}
 *   apply(state, action, io?) → {state, events}  io.sim = true: identical rules, but no log/chronicle lines and
 *                                                 no peril scan (≈3× cheaper; use inside AI search)
 *   isOver(state)  duskScore(state, side)  canUndo(stack, current)  perilFor(state, side)
 *   extras: clone(state) (fast structural copy, same as apply's), coinFlip(seed), setHand(state, side, hand, spirit),
 *           canPlay(state, cardId), strikeChoices(state, from, to, cardId), kingSq(state, side), pieceName(piece),
 *           bandFace(odds, band) (a face that produces `band`, for AI chance nodes),
 *           pieceInfo(state, piece|sq|id, lang?) (v2 display info: roster name/title/trait/bio, hearts, stats), rosterFor
 * v2 (REDESIGN §2.1): tiers 'basic'/'quick' switch off forts, Riposte (face 1 = repelled) and Rest, and always promote to
 *   a Queen; standard-board pieces carry p.rid/p.persona (named characters) and every piece counts p.kos (combat K.O.s).
 * PERFORMANCE NOTES for search: apply() makes ONE fast copy (board pieces + players + effects; cfg is shared and
 *   read-only), so there is no need for make/unmake. legalActions(state, {strikes:false, fate:false, cards:false})
 *   gives the plain move/attack/rest list; odds() is a 20-face loop with no allocation-heavy work.
 * Internal helpers for cards.js are exposed as BC.engine._ (not for UI use).
 * V3 (docs/V3.md §2, tier 'v3'): elixir (+1 own turn, +1 per loss, max 5) and one SPECIAL per class (apply attack
 *   {special, power}); material points (MATERIAL); {type:'timeUp'} at the UI clock's 0:00 → material + seeded King's Duel
 *   (+5), draws allowed (winner null); objective missions (cfg.skirmish.goal); 8×8 boards only. New public helpers:
 *   material(s, side), duelOdds(s), goalState(s), lessonState(s, lesson), canSpecial, elixir, special, wpTarget, duskRound.
 *   The face of every roll stays RNG.d20(seed, ply, dieK): special / power change only MOD and perks.
 * V4 (docs/V4-combat.md §1–§2, tier 'v4' = v3 + opposed): BOTH fighters throw a d20 — the attacker first
 *   (RNG.d20(seed, ply, dieK)), then the defender (dieK + 1); dieK += 2. margin = (fA + ATK + ★ + PERFECT + special)
 *   − (fD + DEF) → BACKFIRE ≤ −14 · MISS ≤ −6 · GRAZE ≤ +1 · HIT ≤ +4 · HEAVY ≤ +7 · CRITICAL. Small HP (P2 N3 B3 R3 Q3
 *   K4), Royal Armour = the first blow that would K.O. the King leaves him on 1 ❤. odds() returns the v4 shape (exact
 *   counts over the 400 face pairs: p, kinds, eDmg, bandGrid/kindGrid, atk/def breakdowns); new outcomes(s, from, to,
 *   opts) → ≤ 6 result rows with a representative face pair `rep` (every tier), for the AI's expectimax; new
 *   combat4(att, def, mo) → the same exact table for two piece objects (no board). Action {…attack, faces:[fA, fD]}
 *   forces both faces (tests / AI simulation only; no UI flow may set it). Legacy tiers are unchanged.
 * V2 (docs/V2-mechanics.md, cfg.mech 'v2' on tier v4; default 'v1', lessons always V1): equal pieces (HP 3, King too),
 *   bands ≤−14 backfire · ≤−9 miss · ≤−6 wound 1 · KILL ≥−5 (King: Royal Armour once); recovery rule (p.recov); growth p.xp / p.rank / p.pips / p.grit /
 *   p.exposed / p.fame / p.lsReady / p.lsUsed / p.banner / p.sword / p.shield; class skills {…attack, skill2:id} (or {super:true})
 *   once per side per class (P.sk2); no elixir. cfg.first 'p1'|'p2' (any tier), cfg.gifts {p1, p2}. New public helpers:
 *   mech, giftsValid, applyGifts, autoGifts, randomGifts, giftTargets, firstRoll, skillsFor (= supersFor in V2), rankOf,
 *   rankXp, cornered, skillReady2; odds(…, {skill2}) and combat4(…, {v2:true}).
 */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js','./rng.js','./data.js','./data-campaign.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* missing file */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  const U = BC.util, RNG = BC.rng, D = BC.data;

  // ---------------------------------------------------------------- cards.js (loaded after us)
  function FX() {
    if (BC.cards) return BC.cards;
    if (typeof module === 'object' && typeof require === 'function') {
      const m = require('./cards.js');
      if (m && m.cards) { BC.cards = m.cards; return BC.cards; }
    }
    throw new Error('cards.js is not loaded');
  }

  // ---------------------------------------------------------------- geometry caches
  const GEO = {};
  function geo(N) {
    let g = GEO[N];
    if (g) return g;
    const names = [], map = {}, nb = [];
    for (let i = 0; i < N * N; i++) { names.push(U.idxToSq(i, N)); map[names[i]] = i; nb.push(U.neighbours(i, N)); }
    g = GEO[N] = { names, map, nb };
    return g;
  }
  function I(s, sq) { if (typeof sq === 'number') return sq; const i = geo(s.size).map[sq]; return i === undefined ? -1 : i; }
  function S(s, i) { return geo(s.size).names[i]; }
  function NB(s, i) { return geo(s.size).nb[i]; }
  function cheb(s, a, b) { return U.cheb(a, b, s.size); }
  function other(side) { return side === 'p1' ? 'p2' : 'p1'; }
  const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const ALL8 = DIAG.concat(ORTHO);

  // terrain / forts per cfg (cfg is immutable after newMatch, so cache by identity)
  const TERR = typeof WeakMap === 'function' ? new WeakMap() : null;
  function terrain(s) {
    let t = TERR && TERR.get(s.cfg);
    if (t) return t;
    const N = s.size, mk = function () { return new Array(N * N).fill(false); };
    t = { water: mk(), forest: mk(), palisade: mk(), ford: mk(), fort: mk() };
    const B = D.BOARDS[s.cfg.board];
    (B.forts || []).forEach(function (q) { const i = I(s, q); if (i >= 0) t.fort[i] = true; });
    const tr = s.cfg.skirmish && s.cfg.skirmish.terrain;
    if (tr) ['water', 'forest', 'palisade', 'ford'].forEach(function (k) {
      (tr[k] || []).forEach(function (q) { const i = I(s, q); if (i >= 0) t[k][i] = true; });
    });
    if (TERR) TERR.set(s.cfg, t);
    return t;
  }

  // ---------------------------------------------------------------- rules switches
  function tierOf(s) { return D.TIERS[s.cfg.tier] || D.TIERS[2]; }
  function cardsOn(s) { const t = tierOf(s); return t.cards || (s.cfg.mode === 'tutorial' && t.tutorialCards !== false); }
  function riposteOn(s) { return tierOf(s).riposte !== false; }      // v2 tiers: face 1 is a plain MISS (REDESIGN E2)
  function restOn(s) { return tierOf(s).rest !== false; }            // v2 tiers: no Rest action (E3)
  function promoClass(s, want) { return tierOf(s).autoQueen ? 'Q' : (want === 'N' ? 'N' : 'Q'); }   // E8
  function spiritOn(s) { return tierOf(s).cards; }
  // ---- V3 (docs/V3.md §2): elixir + specials, material points, the clock-ended match (the UI owns wall time)
  function elixirOn(s) { return !!tierOf(s).elixir && !v2(s); }      // V2 (docs/V2-mechanics.md §7): no elixir
  function materialOn(s) { return !!tierOf(s).material; }
  function clockTier(s) { return !!tierOf(s).clock; }
  // ---- V4 (docs/V4-combat.md §1): the opposed two-dice roll
  function opposed(s) { return !!tierOf(s).opposed; }
  function tierOpposed(tier) { const t = tier != null ? D.TIERS[tier] : null; return !!(t && t.opposed); }
  // ---- V2 (docs/V2-mechanics.md): cfg.mech 'v2' on the two-dice tier (default 'v1': every old caller keeps V1)
  function v2(s) { return s.cfg.mech === 'v2' && opposed(s); }
  // ---- V3 "Brawl" (docs/V3-mechanics.md): cfg.mech 'v3' on the two-dice tier; identifiers use m3 ("v3" also names a tier)
  function m3(s) { return (s.cfg.mech === 'v3' || s.cfg.mech === 'v4') && opposed(s); }
  // ---- V4 "Wheels" (docs/V3-mechanics.md §14): V3 rules, the battle is two wheels of fortune (no dice); identifiers use m4
  function m4(s) { return s.cfg.mech === 'v4' && opposed(s); }
  function elixirAdd(s, side, n, reason, env) {
    if (!elixirOn(s) || !n) return;
    const P = s.players[side], v = U.clamp((P.elixir || 0) + n, 0, D.ELIXIR.max), dlt = v - (P.elixir || 0);
    P.elixir = v;
    if (dlt) env.ev.push({ t: 'elixir', side, delta: dlt, value: v, reason });
  }
  /** the crowns target and the Dusk round: legacy tiers only (V3 §2.1). Every reader goes through these. */
  function wpTarget(s) { return clockTier(s) ? null : (boardDef(s).wpTarget || null); }
  function duskRound(s) { return clockTier(s) ? null : (boardDef(s).dusk || null); }
  function goalOf(s) { return (s.cfg.skirmish && s.cfg.skirmish.goal) || null; }
  function isSkirmish(s) { return !!s.cfg.skirmish; }
  function traitOfArmy(army) { const a = D.ARMIES[army]; return a ? a.trait : null; }
  function boardDef(s) { return D.BOARDS[s.cfg.board]; }
  function baseHp(cls, army, tier, mech) {
    if ((mech === 'v3' || mech === 'v4') && tierOpposed(tier)) return cls === 'K' ? D.COMBAT_M3.KING.hp : D.COMBAT_M3.HP;   // V3 §2: 2 HP, the King too
    if (mech === 'v2' && tierOpposed(tier)) return D.COMBAT_V2.CLS[cls].hp;     // V2 (docs/V2-mechanics.md §1): HP 3, King 4
    if (tierOpposed(tier)) return D.COMBAT4.CLS[cls].hp;          // V4 §1.2: same for every army
    if (cls === 'N' && typeof tier === 'number' && tier >= 3 && D.TIERS[tier].traits && traitOfArmy(army) === 'gajasena') return 3;
    return D.CLASSES[cls].hp;
  }
  /** Royal Armour on the King: V1 always · V2 / V3 only when their data turns it back on (owner round 2: the King is like everyone) */
  function royalArmour(s) {
    if (m3(s)) return !!D.COMBAT_M3.KING.armour;
    if (s.cfg.mech === 'v2' && opposed(s)) return D.COMBAT_V2.KING_ARMOUR !== false;
    return true;
  }
  function hasSkill(p, id) { return !!(p && p.skills && p.skills.indexOf(id) >= 0); }
  function skillLimit(s, p, id) {
    if (id === 'arquebus') { const sk = s.cfg.skirmish; return sk && sk.shots != null ? sk.shots : 1; }
    const f = FX().SKILL_FX[id];
    if (!f || f.uses == null) return Infinity;
    return f.uses * (f.l5 === 'uses2' && p.lvl >= 5 ? 2 : 1);
  }
  function skillUsed(s, p, id) { return s.players[p.side].skillUses[p.id + ':' + id] || 0; }
  function skillReady(s, p, id) { return hasSkill(p, id) && skillUsed(s, p, id) < skillLimit(s, p, id); }
  function useSkill(s, p, id) { const k = p.id + ':' + id, u = s.players[p.side].skillUses; u[k] = (u[k] || 0) + 1; }

  function pieceName(p) {
    if (!p) return '';
    if (p.fieldName) return p.fieldName;
    if (p.name) return typeof p.name === 'string' ? p.name : (p.name.en || '');
    if (p.persona) return p.persona.name.en;
    const c = p.char && D.CHARACTERS[p.char];
    return c ? c.name : D.CLASSES[p.cls].name;
  }
  function className(p) {     // "ashigaru", "padāti", "knight" … for Chronicle {class}
    const c = p.char && D.CHARACTERS[p.char];
    if (c && c.kind === 'class') return c.name.toLowerCase();
    return D.CLASSES[p.promoted ? 'P' : p.cls].name.toLowerCase();
  }
  /** English army name for engine log lines (REDESIGN R3): campaign faction → standard army → the id */
  function armyName(army) {
    const f = BC.campData && BC.campData.FACTIONS && BC.campData.FACTIONS[army];
    if (f && f.name) return typeof f.name === 'string' ? f.name : (f.name.en || String(army));
    const a = D.ARMIES[army];
    return a ? a.short : String(army);
  }

  // ---------------------------------------------------------------- setup
  /** the legacy CHARACTERS id for a class in an army (from its 8×8 start files: K e, Q d, N b/g, B c/f, R a/h) */
  const CLASS_FILES = { K: ['e'], Q: ['d'], N: ['b', 'g'], B: ['c', 'f'], R: ['a', 'h'] };
  function classChar(army, cls, k) {
    const a = D.ARMIES[army];
    if (!a || !a.pieces8) return null;
    const m = a.pieces8;
    if (cls === 'P') return m.pawn || null;
    const files = CLASS_FILES[cls];
    if (!files) return null;
    const f = files[(k || 0) % files.length];
    const key = Object.keys(m).filter(function (q) { return q[0] === f; })[0];
    return key ? m[key] : null;
  }
  function makePiece(s, side, army, cls, sq, x) {
    x = x || {};
    const tier = s.cfg.tier, hpB = x.hpBonus || 0;
    const maxHp = baseHp(cls, army, tier, s.cfg.mech) + hpB + ((x.stars || 0) >= D.STAR_CAP && !v2(s) ? 1 : 0);
    const p = {
      id: x.id || (side + '-' + sq), side, army, cls, char: x.char !== undefined ? x.char : null,
      hp: x.hp != null ? x.hp : maxHp, maxHp, stars: x.stars || 0, moved: !!x.moved,
      armour: cls === 'K' ? (x.armour !== false && royalArmour(s)) : false, fieldName: x.fieldName || null, promoted: null, turncoat: false,
      status: { stun: false, pacified: false }, lastStand: false, guard: 0, lvl: x.lvl || 1, skills: x.skills ? x.skills.slice() : [],
      leader: !!x.leader, crewUid: x.crewUid || null, exhausted: false, hpBonus: hpB, kos: x.kos || 0,
      blocks: x.blocks || 0, wounds: x.wounds || 0
    };
    if (x.name) p.name = x.name;
    if (x.art) p.art = x.art;                // V3 setup: render art id (assets/cut/<art>.webp)
    if (x.runner) p.runner = true;           // V3 missions: the runner AI heads for rank 1
    if (x.persona) {                         // 'tokugawa.K' (ROSTER) or a persona object (campaign ENEMIES / UNITS)
      const pe = typeof x.persona === 'string' ? personaById(x.persona) : x.persona;
      if (pe) { p.persona = pe; p.rid = pe.id || (typeof x.persona === 'string' ? x.persona : null); }
    }
    if (x.skin) p.skin = x.skin;
    if (x.rim) p.rim = x.rim;
    if (x.hunter) p.hunter = true;          // display flags (campaign): kept through every clone
    if (x.courier) p.courier = true;
    if (x.mirror) p.mirror = true;
    if (v2(s)) initV2(p, x);
    if (m3(s)) initM3Piece(p, x);
    if (x.tower) { p.tower = true; const th = (D.SIEGE_V6 && D.SIEGE_V6.TOWER && D.SIEGE_V6.TOWER.hp) || 4; p.maxHp = th; p.hp = x.hp != null ? x.hp : th; }   // V6 Siege: a rook-tower
    return p;
  }
  /** V2 piece state (docs/V2-mechanics.md §3–§5): xp (float), rank (earned), sword/shield gifts, armour pips, grit,
   *  exposed, fame (named veteran), banner (+1 D), last stand ready / used. Serialised with the match. */
  function initV2(p, x) {
    p.xp = x.xp || 0; p.rank = rankOf(p.xp); p.sword = x.sword ? 1 : 0; p.shield = x.shield ? 1 : 0;
    p.pips = Math.min(D.COMBAT_V2.PIP_MAX, (x.pips || 0) + p.shield); p.grit = 0; p.exposed = false;
    p.fame = p.rank >= D.COMBAT_V2.FAME_RANK; p.banner = false; p.lsReady = false; p.lsUsed = false;
  }
  /** V2 §3: rank for a total XP — thresholds from data COMBAT_V2.rankXp (V2 (docs/V2-mechanics.md §10) tuning), no cap */
  function rankXp2(r) { return D.COMBAT_V2.rankXp(r); }
  function rankOf(xp) { let r = 0; while (xp >= rankXp2(r + 1) - 1e-9) r++; return r; }
  function personaById(id) {
    const k = String(id).split('.'), e = D.ROSTER && D.ROSTER[k[0]] && D.ROSTER[k[0]][k[1]];
    if (e) return e;
    const en = BC.campData && BC.campData.ENEMIES && BC.campData.ENEMIES[id];
    return en || null;
  }
  function normalizeCfg(cfg) {
    cfg = cfg || {};
    const out = Object.assign({}, cfg);
    out.board = cfg.board || 'sekigahara8';
    out.tier = cfg.tier || 2;
    out.mode = cfg.mode || 'ai';
    out.armies = Object.assign({ p1: 'tokugawa', p2: 'maurya' }, cfg.armies || {});
    out.ai = Object.assign({ p1: null, p2: out.mode === 'hotseat' ? null : 'veteran' }, cfg.ai || {});
    out.human = (cfg.human || ['p1']).slice();
    out.decks = Object.assign({}, cfg.decks || {});
    out.dice = cfg.dice || 'app';
    out.seed = (cfg.seed == null ? 1 : cfg.seed) >>> 0;
    out.speed = cfg.speed || 'standard';
    out.skirmish = cfg.skirmish || null;
    out.clock = cfg.clock || null;          // V3: { ms } for Quick / vs Friend; stored only (the engine never reads wall time)
    // V2 (docs/V2-mechanics.md): the rules version ('v1' default; lessons always V1) and who moves first (§6)
    out.mech = (cfg.mech === 'v2' || cfg.mech === 'v3' || cfg.mech === 'v4') && out.mode !== 'lesson' && out.mode !== 'tutorial' ? cfg.mech : 'v1';
    out.first = cfg.first === 'p2' ? 'p2' : 'p1';
    if (cfg.rt) {                           // V5 real time (js/rt.js): V3 rules on tier v4, the arena lineup, the 3:00 clock
      const R5 = D.RT_V5 || {};
      out.rt = Object.assign({ v: 5 }, cfg.rt);
      out.tier = 'v4'; out.mech = 'v3'; out.first = 'p1';
      if (!cfg.setup && D.rtLineup) out.setup = D.rtLineup(out.rt.lineup || R5.LINEUP || 'arena');
      if (!out.clock) out.clock = { ms: (R5.CLOCK && R5.CLOCK.ms) || 180000 };
    }
    if (!D.BOARDS[out.board]) throw new Error('unknown board ' + out.board);
    if (D.BOARDS[out.board].size !== 8) throw new Error('boards are 8×8 only: ' + out.board);
    return out;
  }
  function placeStandard(s, side, army) {
    const B = boardDef(s), N = s.size, a = D.ARMIES[army];
    if (N !== 8 || !B.back) throw new Error('a standard board must be 8×8 with a back rank');
    const back = B.back;
    const r = side === 'p1' ? 0 : N - 1, pr = side === 'p1' ? 1 : N - 2;
    const byFile = {};
    if (a && a.pieces8) Object.keys(a.pieces8).forEach(function (k) { if (k !== 'pawn') byFile[k[0]] = a.pieces8[k]; });
    for (let c = 0; c < N; c++) {
      const cls = back[c], sq = U.crToSq(c, r);
      s.board[r * N + c] = makePiece(s, side, army, cls, sq, { char: byFile[U.FILES[c]] || null });
      const psq = U.crToSq(c, pr);
      s.board[pr * N + c] = makePiece(s, side, army, 'P', psq, { char: a && a.pieces8 ? a.pieces8.pawn : null });
    }
  }
  function placeSetup(s, side, army, spec) {
    let list = spec;
    if (!Array.isArray(spec)) {     // tutorial form { K:'d1', N:'e2', P:['b2', …] }
      list = [];
      Object.keys(spec).forEach(function (cls) {
        const v = spec[cls];
        (Array.isArray(v) ? v : [v]).forEach(function (sq) { list.push({ sq, cls }); });
      });
    }
    let rk = 0;
    list.forEach(function (e) {
      const i = I(s, e.sq);
      if (i < 0) throw new Error('bad setup square ' + e.sq);
      if (s.board[i]) throw new Error('setup square used twice ' + e.sq);
      const ar = e.army || army;
      const x = Object.assign({}, e);
      if (x.char === undefined) x.char = classChar(ar, e.cls, e.cls === 'R' ? (rk++ % 2) : 0);
      s.board[i] = makePiece(s, side, ar, e.cls, e.sq, x);
    });
  }
  function newPlayer(s, side, army) {
    const B = boardDef(s), sideIdx = side === 'p1' ? 0 : 1;
    const ss = B.spiritStart || D.SPIRIT_START_DEFAULT;
    const P = { army, spirit: spiritOn(s) ? ss[side] : 0, fate: 0, deck: [], hand: [], cpUsed: false, cardPlayed: false,
      captured: [], wp: 0, fieldNameIdx: 0, skillUses: {}, stratagems: [],
      elixir: 0, attacks: 0, specials: 0 };
    if (elixirOn(s)) {      // set before p1's first turnStart: p1 reads 3 on turn 1, p2 reads 1 on its turn 1 (V3 §2.2)
      const es = s.cfg.elixirStart && s.cfg.elixirStart[side] != null ? s.cfg.elixirStart[side] : D.ELIXIR.start[side];
      P.elixir = U.clamp(es | 0, 0, D.ELIXIR.max);
    }
    if (tierOf(s).cards) {
      const a = D.ARMIES[army];
      const list = s.cfg.decks[side] || (a ? (tierOf(s).fixedDeck && a.deck ? a.deck : a.starter) : []);
      P.deck = RNG.shuffled(list, (s.cfg.seed ^ 0x5EED ^ sideIdx) >>> 0);
      P.hand = P.deck.splice(0, D.HAND_SIZE);
    }
    if (s.cfg.skirmish && side === 'p1' && s.cfg.skirmish.stratagems) P.stratagems = s.cfg.skirmish.stratagems.slice();
    if (v2(s)) P.sk2 = {};                 // V2 §7: class → true once that class's skill is spent
    if (m3(s)) {                           // V3 §4, §6: gold, reserves, spell, skills; elixir: first mover 0, second 1
      P.m3 = newM3Player();
      P.elixir = side === (s.cfg.first === 'p2' ? 'p2' : 'p1') ? D.COMBAT_M3.ELIXIR.start.first : D.COMBAT_M3.ELIXIR.start.second;
    }
    return P;
  }

  function newMatch(cfg0) {
    const cfg = normalizeCfg(cfg0);
    const B = D.BOARDS[cfg.board], N = B.size;
    const s = {
      v: 1, kind: 'match', cfg, size: N, board: new Array(N * N).fill(null),
      turn: 'p1', round: 1, ply: 0, dieK: 0, lastRollPly: -1,
      players: null, effects: [], log: [], chronicle: [], over: null,
      pending: null, turnFlags: {}, effSeq: 0,
      start: { p1: 0, p2: 0 }, kings: { p1: false, p2: false }, leaders: { p1: [], p2: [] }, trail: { p1: 0, p2: 0 }, started: {}
    };
    if (opposed(s)) s.rulesV = 4;                                   // V4 §2.4: the save version of the rules
    if (v2(s)) { s.mech = 'v2'; s.gifts = { p1: null, p2: null }; }
    if (m3(s)) s.m3 = newM3State(s);                              // V3 (docs/V3-mechanics.md §13)
    if (s.m3 && cfg.rt) s.m3.phase = 'brawl';                       // V5 real time: no chess opening, no recruit, no events
    if (cfg.first === 'p2') { s.first = 'p2'; s.turn = 'p2'; }      // V2 §6: cfg.first (the Kings' roll) — any tier
    s.players = { p1: newPlayer(s, 'p1', cfg.armies.p1), p2: newPlayer(s, 'p2', cfg.armies.p2) };
    ['p1', 'p2'].forEach(function (side) {
      const spec = cfg.setup && cfg.setup[side];
      if (spec) placeSetup(s, side, cfg.armies[side], spec);
      else if (!B.custom) placeStandard(s, side, cfg.armies[side]);
    });
    stampRoster(s);
    s.board.forEach(function (p) {
      if (!p) return;
      s.start[p.side]++;
      s.started[p.id] = true;
      if (p.cls === 'K') s.kings[p.side] = true;
      if (p.leader) s.leaders[p.side].push(p.id);
    });
    if (v2(s) && cfg.gifts) ['p1', 'p2'].forEach(function (side) {      // V2 §5: gifts in the cfg (replays / saves rebuild them)
      if (!cfg.gifts[side]) return;
      const v = giftsValid(s, side, cfg.gifts[side]);
      if (!v.ok) throw new Error('bad cfg.gifts.' + side + ' (' + v.errors.map(function (e) { return (e.key || '') + ':' + e.code; }).join(', ') + ')');
      placeGifts(s, side, cfg.gifts[side]);
    });
    const ev = [];
    turnStart(s, s.turn, ev, { sim: false });
    return s;
  }

  /** v2 named characters (REDESIGN §7): on standard (non-custom) boards every piece of a roster army gets a stable
   *  character id p.rid ('<army>.<slot>') and p.persona (the shared ROSTER entry: name, title, trait, bio in EN + RU).
   *  Slots come from this match's start position, so a promoted pawn keeps its own character. Display-only. */
  function stampRoster(s) {
    if (!D.ROSTER || (boardDef(s).custom && !s.cfg.stampRoster)) return;     // lessons stamp custom setups too (V3 §4.3)
    const start = [];
    s.board.forEach(function (p, i) { if (p && !p.name && !p.persona && D.ROSTER[p.army]) start.push({ sq: S(s, i), cls: p.cls, army: p.army, side: p.side, i }); });
    ['p1', 'p2'].forEach(function (side) {
      const mine = start.filter(function (x) { return x.side === side; });
      const slots = D.slotsFor(mine, s.size);
      mine.forEach(function (x) {
        const slot = slots[x.sq + '|' + x.army], e = slot && D.ROSTER[x.army][slot];
        if (e) { s.board[x.i].rid = e.id; s.board[x.i].persona = e; }
      });
    });
  }

  // ---------------------------------------------------------------- fast copy
  function clonePiece(p) {      // explicit literal: ~20× faster than Object.assign on this shape
    const q = { id: p.id, side: p.side, army: p.army, cls: p.cls, char: p.char, hp: p.hp, maxHp: p.maxHp, stars: p.stars, moved: p.moved,
      armour: p.armour, fieldName: p.fieldName, promoted: p.promoted, turncoat: p.turncoat,
      status: { stun: p.status.stun, pacified: p.status.pacified }, lastStand: p.lastStand, guard: p.guard, lvl: p.lvl, skills: p.skills,
      leader: p.leader, crewUid: p.crewUid, exhausted: p.exhausted, hpBonus: p.hpBonus, kos: p.kos || 0,
      blocks: p.blocks || 0, wounds: p.wounds || 0 };
    if (p.art !== undefined) q.art = p.art;
    if (p.runner) q.runner = true;
    if (p.name !== undefined) q.name = p.name;
    if (p.skin !== undefined) q.skin = p.skin;
    if (p.rim !== undefined) q.rim = p.rim;
    if (p.hunter) q.hunter = true;
    if (p.courier) q.courier = true;
    if (p.mirror) q.mirror = true;
    if (p.tower) q.tower = true;                   // V6 Siege
    if (p.rid !== undefined) q.rid = p.rid;
    if (p.persona !== undefined) q.persona = p.persona;
    if (p.xp !== undefined) {         // V2 (docs/V2-mechanics.md §3–§5)
      q.xp = p.xp; q.rank = p.rank; q.sword = p.sword; q.shield = p.shield; q.pips = p.pips; q.grit = p.grit; q.exposed = p.exposed;
      q.fame = p.fame; q.banner = p.banner; q.lsReady = p.lsReady; q.lsUsed = p.lsUsed;
    }
    if (p.recov != null) q.recov = p.recov;        // V2 recovery rule: the id of the enemy that just attacked it
    if (p.m3) q.m3 = cloneM3p(p.m3);               // V3
    if (p.npc) q.npc = p.npc;
    if (p.hired) q.hired = p.hired;                      // V3 round 5: a neutral NPC (shared, never mutated)
    if (p.m3 && p.fame) q.fame = true;             // V3 round 5: a named veteran with a bounty on its head
    return q;
  }
  function clonePlayer(P) {
    const Q = Object.assign({}, P);
    Q.deck = P.deck.slice(); Q.hand = P.hand.slice(); Q.captured = P.captured.slice();
    Q.skillUses = Object.assign({}, P.skillUses); Q.stratagems = P.stratagems.slice();
    if (P.sk2) Q.sk2 = Object.assign({}, P.sk2);          // V2 §7: class skills used
    if (P.m3) { Q.m3 = Object.assign({}, P.m3); Q.m3.skills = Object.assign({}, P.m3.skills); }   // V3
    return Q;
  }
  function cloneState(st, sim) {
    const b = st.board, nb = new Array(b.length);
    for (let i = 0; i < b.length; i++) nb[i] = b[i] ? clonePiece(b[i]) : null;
    const out = {
      v: st.v, kind: st.kind, cfg: st.cfg, size: st.size, board: nb,
      turn: st.turn, round: st.round, ply: st.ply, dieK: st.dieK, lastRollPly: st.lastRollPly,
      players: { p1: clonePlayer(st.players.p1), p2: clonePlayer(st.players.p2) },
      effects: st.effects.map(function (e) { const f = Object.assign({}, e); if (e.data) f.data = Object.assign({}, e.data); return f; }),
      log: sim ? st.log : st.log.slice(), chronicle: sim ? st.chronicle : st.chronicle.slice(),
      over: st.over ? Object.assign({}, st.over) : null,
      pending: st.pending ? Object.assign({}, st.pending) : null, turnFlags: Object.assign({}, st.turnFlags), effSeq: st.effSeq,
      start: st.start, kings: st.kings, leaders: st.leaders, trail: { p1: st.trail.p1, p2: st.trail.p2 }, started: st.started
    };
    if (st.rulesV !== undefined) out.rulesV = st.rulesV;
    if (st.first !== undefined) out.first = st.first;
    if (st.mech !== undefined) { out.mech = st.mech; out.gifts = { p1: st.gifts.p1, p2: st.gifts.p2 }; }
    if (st.m3) out.m3 = cloneM3s(st.m3);
    return out;
  }
  function clone(st) { return cloneState(st, false); }

  // ---------------------------------------------------------------- effects
  function activeEffect(s, kind, pred) {
    const e = s.effects;
    for (let k = 0; k < e.length; k++) if (e[k].kind === kind && (!pred || pred(e[k]))) return e[k];
    return null;
  }
  function addEffect(s, eff, env) {
    const pid = eff.data && eff.data.pieceId;
    for (let k = s.effects.length - 1; k >= 0; k--) {
      const e = s.effects[k];
      if (e.card && e.card === eff.card && e.owner === eff.owner && ((e.data && e.data.pieceId) === pid)) removeEffectAt(s, k, env, true);
    }
    const e = Object.assign({ id: 'e' + (++s.effSeq), data: {} }, eff);
    s.effects.push(e);
    if (e.kind === 'guard') { const i = findId(s, e.data.pieceId); if (i >= 0) s.board[i].guard += e.data.v; }
    if (e.kind === 'lastStand') { const i = findId(s, e.data.pieceId); if (i >= 0) s.board[i].lastStand = true; }
    env.ev.push({ t: 'effect', effect: Object.assign({}, e, { data: Object.assign({}, e.data) }) });
    return e;
  }
  function removeEffectAt(s, k, env, refresh) {
    const e = s.effects[k];
    s.effects.splice(k, 1);
    const i = e.data && e.data.pieceId ? findId(s, e.data.pieceId) : -1;
    if (i >= 0) {
      if (e.kind === 'guard') s.board[i].guard = Math.max(0, s.board[i].guard - e.data.v);
      if (e.kind === 'lastStand') s.board[i].lastStand = false;
    }
    env.ev.push({ t: 'effectEnd', effect: Object.assign({}, e, { data: Object.assign({}, e.data) }), refreshed: !!refresh });
  }
  function removeEffects(s, pred, env) {
    let n = 0;
    for (let k = s.effects.length - 1; k >= 0; k--) if (pred(s.effects[k])) { removeEffectAt(s, k, env); n++; }
    return n;
  }
  function findId(s, id) {
    const b = s.board;
    for (let i = 0; i < b.length; i++) if (b[i] && b[i].id === id) return i;
    return -1;
  }
  function kingIdx(s, side) {
    const b = s.board;
    for (let i = 0; i < b.length; i++) if (b[i] && b[i].cls === 'K' && b[i].side === side) return i;
    return -1;
  }
  function kingSq(state, side) { const i = kingIdx(state, side); return i < 0 ? null : S(state, i); }

  // ---------------------------------------------------------------- move generation
  /** internal: moves of the piece on index i → [{to:int, type, promo?, ranged?}] */
  function moveGen(s, i, ignoreStatus) {
    const p = s.board[i], res = [];
    if (!p) return res;
    const N = s.size, c = i % N, r = (i - c) / N, side = p.side, b = s.board, T = terrain(s), B = boardDef(s);
    const TW = s.m3 && s.m3.wat ? s.m3.wat : T.water;              // V3 Tsunami water joins the terrain water
    let canMove = true, canAttack = true;
    if (!ignoreStatus) {
      if (p.status.stun || p.exhausted) return res;
      if (p.status.pacified) canAttack = false;
    }
    let adjOnly3 = false;
    if (!ignoreStatus && s.m3 && p.m3 && s.m3.lifted !== side) {   // V3 statuses (§7, §8): bound / stunned / mired / in the water
      if (p.m3.st.bound || m3Dazed(s, p)) return res;           // round 4: a wounded piece sits out its side's next turn
      if (p.m3.st.stun) canAttack = false;
      if (p.cls !== 'K') { const f = s.m3.cell[i]; if (f & 4) canAttack = false; }   // round 4: mired no longer pins a piece
    }
    if (hasSkill(p, 'palanquin')) canMove = false;
    if (hasSkill(p, 'courier')) canAttack = false;                // campaign heist courier: runs, never fights (REDESIGN R1)
    const opp = other(side);
    const adjOnly = !!activeEffect(s, 'adjacentOnly', function (e) { return e.owner === opp; });
    let limit = 99;
    if (p.npc && p.npc.range) limit = p.npc.range;
    else if (p.hired && p.hired.range) limit = p.hired.range;   // a hired NPC keeps its simple pattern              // V3 round 5: an NPC's short reach (thug: a Rook up to 2, …)
    if (p.cls === 'B' || p.cls === 'R' || p.cls === 'Q') {
      const m = activeEffect(s, 'slideLimit', function (e) { return e.owner === opp && (!e.data.cls || e.data.cls.indexOf(p.cls) >= 0); });
      if (m) limit = m.data.v;
    }
    if (p.tower) { canMove = false; limit = Math.min(limit, (D.SIEGE_V6 && D.SIEGE_V6.TOWER && D.SIEGE_V6.TOWER.range) || 3); }   // V6 Siege: a tower never moves, strikes ≤ 3 on its lines
    function tgt(t, k, ranged) {
      const q = b[t];
      if (!q) { if (canMove && !TW[t]) res.push({ to: t, type: 'move' }); return false; }
      if (q.side !== side && canAttack && (!adjOnly || k === 1)) res.push(ranged ? { to: t, type: 'attack', ranged: true } : { to: t, type: 'attack' });
      return true;
    }
    if (p.cls === 'P') {
      const dir = side === 'p1' ? 1 : -1, far = side === 'p1' ? N - 1 : 0, r1 = r + dir;
      if (r1 >= 0 && r1 < N) {
        const promo = r1 === far && !p.turncoat;
        const f = r1 * N + c;
        if (canMove && !b[f] && !TW[f]) {
          res.push(promo ? { to: f, type: 'move', promo: true } : { to: f, type: 'move' });
          const startR = side === 'p1' ? 1 : N - 2, r2 = r + 2 * dir;
          if (B.pawnDouble && !p.moved && r === startR && r2 >= 0 && r2 < N) {
            const f2 = r2 * N + c;
            if (!b[f2] && !TW[f2]) res.push(r2 === far && !p.turncoat ? { to: f2, type: 'move', promo: true } : { to: f2, type: 'move' });
          }
        }
        if (canAttack) for (let dc = -1; dc <= 1; dc += 2) {
          const cc = c + dc;
          if (cc < 0 || cc >= N) continue;
          const t = r1 * N + cc, q = b[t];
          if (q && q.side !== side) res.push(promo ? { to: t, type: 'attack', promo: true } : { to: t, type: 'attack' });
        }
      }
    } else if (p.cls === 'N') {
      for (let k = 0; k < 8; k++) {
        const cc = c + KNIGHT[k][0], rr = r + KNIGHT[k][1];
        if (cc < 0 || rr < 0 || cc >= N || rr >= N) continue;
        const t = rr * N + cc;
        if (TW[t]) continue;
        tgt(t, 2, false);
      }
    } else if (p.cls === 'K') {
      for (let k = 0; k < 8; k++) {
        const cc = c + ALL8[k][0], rr = r + ALL8[k][1];
        if (cc < 0 || rr < 0 || cc >= N || rr >= N) continue;
        const t = rr * N + cc;
        if (TW[t]) continue;
        tgt(t, 1, false);
      }
      if (B.castling && canMove && !p.moved) {
        [[N - 1, 1], [0, -1]].forEach(function (rc) {
          const rook = b[r * N + rc[0]];
          if (!rook || rook.side !== side || rook.cls !== 'R' || rook.moved) return;
          for (let x = Math.min(c, rc[0]) + 1; x < Math.max(c, rc[0]); x++) if (b[r * N + x]) return;
          const kc = c + 2 * rc[1];
          if (kc < 0 || kc >= N) return;
          res.push({ to: r * N + kc, type: 'castle' });
        });
      }
    } else {
      const dirs = p.cls === 'B' ? DIAG : (p.cls === 'R' ? ORTHO : ALL8);
      for (let d = 0; d < dirs.length; d++) {
        for (let k = 1; k <= limit; k++) {
          const cc = c + dirs[d][0] * k, rr = r + dirs[d][1] * k;
          if (cc < 0 || rr < 0 || cc >= N || rr >= N) break;
          const t = rr * N + cc;
          if (TW[t]) break;
          if (tgt(t, k, false)) break;
        }
      }
      if (p.tower) {                                              // V6 Siege: wall defence — a tower also strikes every off-line square within TOWER.ring (no line of sight: archers on the walls)
        const R = (D.SIEGE_V6 && D.SIEGE_V6.TOWER && D.SIEGE_V6.TOWER.ring) || 1;
        for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
          if (!dc || !dr) continue;                               // the rook lines above cover the orthogonals
          const cc = c + dc, rr = r + dr;
          if (cc < 0 || rr < 0 || cc >= N || rr >= N) continue;
          const t = rr * N + cc;
          if (!TW[t]) tgt(t, 1, false);
        }
      }
      if (p.cls === 'B' && hasSkill(p, 'longShaft') && canAttack && !adjOnly) {
        const maxD = p.lvl >= 5 ? 3 : 2;
        for (let d = 0; d < 4; d++) {
          for (let k = 1; k <= maxD; k++) {
            const cc = c + ORTHO[d][0] * k, rr = r + ORTHO[d][1] * k;
            if (cc < 0 || rr < 0 || cc >= N || rr >= N) break;
            const t = rr * N + cc, q = b[t];
            if (TW[t] && k < 2) break;
            if (k === 1) { if (q) break; continue; }
            if (q) { if (q.side !== side) res.push({ to: t, type: 'attack', ranged: true }); break; }
            if (TW[t]) break;
          }
        }
      }
    }
    if (adjOnly3) return res.filter(function (m) { return m.type === 'attack' && cheb(s, i, m.to) === 1; });   // mired: adjacent only
    return res;
  }
  /** moves restricted by a pending second action (Niten / Signal Smoke) */
  function pendingFilter(s, i, list) {
    const pd = s.pending, p = s.board[i];
    // V2 recovery rule (docs/V2-mechanics.md §4): a piece that was attacked and survived may not strike back at that attacker
    // on its side's very next turn (it may move, or attack anything else)
    if (p && p.recov != null) list = list.filter(function (m) { return m.type !== 'attack' || !s.board[m.to] || s.board[m.to].id !== p.recov; });
    // V3 recovery rule (docs/V3-mechanics.md §9): the same, keyed by ply
    if (!pd || !p || pd.side !== p.side) return list;
    if (pd.id !== p.id) return [];
    if (pd.kind === 'niten') return list.filter(function (m) { return m.type === 'attack'; });
    if (pd.kind === 'smoke') return list.filter(function (m) { return m.type === 'move' || (m.type === 'attack' && !pd.attacked); });
    return list;
  }
  function legalMoves(state, sq) {
    const i = I(state, sq);
    if (i < 0 || !state.board[i] || state.over) return [];
    const list = pendingFilter(state, i, moveGen(state, i, false));
    return list.map(function (m) { const o = { to: S(state, m.to), type: m.type }; if (m.promo) o.promo = true; return o; });
  }
  function arquebusTargets(s, i) {
    const p = s.board[i], N = s.size, c = i % N, r = (i - c) / N, out = [];
    if (!p || p.status.stun || p.status.pacified || p.exhausted) return out;
    const T = terrain(s);
    for (let d = 0; d < 8; d++) {
      for (let k = 1; k <= 3; k++) {
        const cc = c + ALL8[d][0] * k, rr = r + ALL8[d][1] * k;
        if (cc < 0 || rr < 0 || cc >= N || rr >= N) break;
        const t = rr * N + cc, q = s.board[t];
        if (q) { if (q.side !== p.side) out.push(t); break; }
        if (T.water[t]) continue;      // a shot flies over water
      }
    }
    return out;
  }
  function kabukiTargets(s, i) {
    const p = s.board[i], out = [];
    if (!p || p.status.stun || p.exhausted) return out;
    for (let t = 0; t < s.board.length; t++) {
      const q = s.board[t];
      if (t !== i && q && q.side === p.side && cheb(s, i, t) <= 2) out.push(t);
    }
    return out;
  }

  // ---------------------------------------------------------------- combat maths (single source: odds)
  function supportIdx(s, a, d) {
    if (!tierOf(s).support) return 0;
    const att = s.board[a], def = s.board[d];
    if (!att || !def) return 0;
    let v = 0;
    const nb = NB(s, d);
    for (let k = 0; k < nb.length; k++) {
      const n = nb[k];
      if (n === a) continue;
      const q = s.board[n];
      if (!q) continue;
      if (q.side === att.side) v++; else if (q.side === def.side) v--;
    }
    return U.clamp(v, -D.SUPPORT_CLAMP, D.SUPPORT_CLAMP);
  }
  function support(state, attackerSq, targetSq) { return supportIdx(state, I(state, attackerSq), I(state, targetSq)); }

  /** builds the combat context shared by odds() and the resolver */
  function combatCtx(s, a, d, opts) {
    if (m3(s)) return combatCtx3(s, a, d, opts);
    if (v2(s)) return combatCtx2(s, a, d, opts);
    if (opposed(s)) return combatCtx4(s, a, d, opts);
    const att = s.board[a], def = s.board[d], T = terrain(s), tier = tierOf(s);
    const strike = opts.strike ? D.card(opts.strike) : null;
    const sfx = strike ? FX().CARD_FX[strike.id] : null;
    const ctx = {
      state: s, att, def, a, d, from: S(s, a), to: S(s, d), side: att.side, strike, sfx, skill: opts.skill || null,
      shot: !!opts.shot, flags: {}, breakdown: [],
      add: function (label, v, kind) { if (v) ctx.breakdown.push({ label, value: v, kind: kind || 'card' }); }
    };
    const dist = cheb(s, a, d);
    const orth = (a % s.size) === (d % s.size) || Math.floor(a / s.size) === Math.floor(d / s.size);
    ctx.ranged = ctx.shot || (att.cls === 'B' && dist >= 2 && (tier.volley || (hasSkill(att, 'longShaft') && orth)));
    ctx.ichigeki = !!(tier.traits && traitOfArmy(att.army) === 'ichigeki');
    ctx.noRiposte = tier.riposte === false;
    ctx.add('ATK', D.CLASSES[att.cls].atk, 'atk');
    ctx.add('★', att.stars, 'stars');
    ctx.add('Support', supportIdx(s, a, d), 'support');
    if (isSkirmish(s) && s.cfg.skirmish.levels !== false) ctx.add('Level edge', U.clamp((att.lvl || 1) - (def.lvl || 1), -D.LEVEL_EDGE_CLAMP, D.LEVEL_EDGE_CLAMP), 'level');
    if (sfx && sfx.modify) sfx.modify(ctx);
    if (ctx.skill === 'sutemi') FX().SKILL_FX.sutemi.modify(ctx);
    // V3 §2.3–2.4: the special (+3 and its perk) and PERFECT (+1) are MOD lines inside the clamp; the face never changes
    ctx.critFrom = 20;
    if (opts.special) {
      const sp = D.specialFor(att.army, att.cls);
      ctx.special = sp;
      if (sp.aim) ctx.breakdown.push({ label: sp.name.en, value: sp.aim, kind: 'special', id: sp.id });
      if (sp.critFrom) ctx.critFrom = sp.critFrom;
      if (sp.safeClash) ctx.flags.safeClash = true;
      if (sp.dmg) ctx.flags.spDmg = sp.dmg;
    }
    if (opts.power) ctx.add('Perfect', D.POWER_MOD, 'power');
    if (ctx.shot) ctx.add('Arquebus', 2, 'skill');
    if (opts.fate) ctx.add('Fate', D.FATE_BONUS, 'fate');
    ctx.add('GRD', -D.CLASSES[def.cls].grd, 'grd');
    ctx.add('Guard', -(def.guard || 0), 'grd');
    if (tier.forts && T.fort[d]) ctx.add('Fort', -1, 'fort');
    if (T.forest[d]) ctx.add('Forest', -1, 'grd');
    if (T.palisade[d]) ctx.add('Palisade', -2, 'grd');
    if (T.ford[a]) ctx.add('Ford', -1, 'terrain');
    for (let k = 0; k < s.effects.length; k++) {
      const e = s.effects[k], c = e.card ? D.card(e.card) : null, lbl = c ? c.name : e.kind;
      if (e.kind === 'modVsOwner' && e.owner === def.side && e.owner !== att.side && (!e.data.attackerCls || e.data.attackerCls.indexOf(att.cls) >= 0)) ctx.add(lbl, e.data.v, 'spell');
      else if (e.kind === 'modVsPiece' && e.data.pieceId === def.id && e.owner !== att.side) ctx.add(lbl, e.data.v, 'spell');
      else if (e.kind === 'advantageNext' && e.owner === att.side) ctx.flags.advantage = ctx.flags.peach = true;
    }
    if (ctx.flags.ignoreGrd) ctx.breakdown = ctx.breakdown.filter(function (x) { return !(x.kind === 'grd' || x.kind === 'fort' || (x.kind === 'support' && x.value < 0)); });
    let raw = 0;
    for (let k = 0; k < ctx.breakdown.length; k++) raw += ctx.breakdown[k].value;
    ctx.rawMod = raw;
    ctx.mod = U.clamp(raw, -D.MOD_CLAMP, D.MOD_CLAMP);
    ctx.nwReady = skillReady(s, def, 'ninetyWinters');
    return ctx;
  }
  function bandOf(face, mod, ichigeki, noRiposte, critFrom) {
    if (face === 1) return noRiposte ? 'repelled' : 'riposte';
    if (face === 20 || (ichigeki && face === 19) || (critFrom && face >= critFrom)) return 'cut';
    const t = face + mod;
    return t <= 4 ? 'repelled' : (t <= 6 ? 'clash' : 'hit');
  }
  /** outcome of a raw band: conversions (Volley, Ninety Winters) and card outcome hooks; no state change */
  function outcomeOf(ctx, raw) {
    const o = { raw, band: raw, dmgDef: 0, dmgAtt: 0, destroy: false, bonus: 0, nw: false };
    if (ctx.ranged && (raw === 'riposte' || raw === 'clash')) o.band = 'repelled';
    if (ctx.nwReady && (o.band === 'hit' || o.band === 'clash')) { o.band = 'repelled'; o.nw = true; }
    const str = D.CLASSES[ctx.att.cls].str, defK = ctx.def.cls === 'K';
    if (o.band === 'riposte') o.dmgAtt = 1;
    else if (o.band === 'clash') { o.dmgAtt = ctx.flags.safeClash ? 0 : 1; o.dmgDef = 1; }
    else if (o.band === 'hit') o.dmgDef = str;
    else if (o.band === 'cut') { if (defK) o.dmgDef = 2 * str; else o.destroy = true; }
    if (ctx.sfx && ctx.sfx.outcome) ctx.sfx.outcome(o, ctx);
    if (ctx.flags.spDmg) o.bonus += ctx.flags.spDmg;
    if (o.bonus && (o.band === 'hit' || (o.band === 'cut' && defK))) o.dmgDef += o.bonus;
    return o;
  }
  /** what damage would do to piece p (armour, Last Stand) → resulting hp */
  function simHp(p, dmg, destroy) {
    if (!destroy && dmg <= 0) return p.hp;
    let hp = destroy ? 0 : p.hp - dmg;
    if (p.armour) hp = Math.max(1, hp);
    if (hp <= 0 && p.lastStand) hp = 1;
    return hp;
  }
  function faceWeights(adv) {
    // P(kept face = f): single die 1/20; two dice keep higher (2f−1)/400
    const w = [];
    for (let f = 1; f <= 20; f++) w.push(adv ? 2 * f - 1 : 1);
    return w;
  }
  const W1 = faceWeights(false), W2 = faceWeights(true);

  // ---------------------------------------------------------------- V4 combat core (docs/V4-combat.md §1–§2)
  const C4 = D.COMBAT4;
  /** the V4 context: two breakdowns. Attack lines (ATK, ★, special +3, Perfect +1, Ford, cards…) keep their sign; defence
   *  lines (DEF, Guard, Fort, Forest, Palisade: kinds def/grd/fort) are stored as magnitudes on the defender's side. */
  function combatCtx4(s, a, d, opts) {
    opts = opts || {};
    const att = s.board[a], def = s.board[d], T = terrain(s), tier = tierOf(s);
    const strike = opts.strike ? D.card(opts.strike) : null;
    const sfx = strike ? FX().CARD_FX[strike.id] : null;
    const ctx = {
      state: s, att, def, a, d, from: S(s, a), to: S(s, d), side: att.side, strike, sfx, skill: opts.skill || null,
      shot: !!opts.shot, flags: {}, breakdown: [], v4: true, special: null, power: !!opts.power,
      add: function (label, v, kind) { if (v) ctx.breakdown.push({ label, value: v, kind: kind || 'card' }); }
    };
    const dist = cheb(s, a, d);
    const orth = (a % s.size) === (d % s.size) || Math.floor(a / s.size) === Math.floor(d / s.size);
    ctx.ranged = ctx.shot || (att.cls === 'B' && dist >= 2 && (tier.volley || (hasSkill(att, 'longShaft') && orth)));
    ctx.ichigeki = false; ctx.noRiposte = true; ctx.critFrom = 20; ctx.nwReady = false;
    const ca = C4.CLS[att.cls] || C4.CLS.P, cd = C4.CLS[def.cls] || C4.CLS.P;
    ctx.add('ATK', ca.atk, 'atk');
    ctx.add('★', Math.min(att.stars || 0, D.STAR_CAP), 'stars');
    ctx.add('Support', supportIdx(s, a, d), 'support');
    if (isSkirmish(s) && s.cfg.skirmish.levels !== false) ctx.add('Level edge', U.clamp((att.lvl || 1) - (def.lvl || 1), -D.LEVEL_EDGE_CLAMP, D.LEVEL_EDGE_CLAMP), 'level');
    if (sfx && sfx.modify) sfx.modify(ctx);
    if (ctx.skill === 'sutemi') FX().SKILL_FX.sutemi.modify(ctx);
    if (opts.special) {           // R7: one effect for every army and class: +3 to the die, +1 ❤, no backfire
      const sp = D.specialFor(att.army, att.cls);
      ctx.special = sp;
      ctx.breakdown.push({ label: sp.name.en, value: C4.SPECIAL_AIM, kind: 'special', id: sp.id });
    }
    if (opts.super && !opts.special) {     // V5 (docs/V5-supers.md §1): the hero's own super — totals / damage / bands only
      const su = D.superFor(att);
      ctx.sup = su;
      const aim = (su.aim || 0) + (su.exec && def.hp < def.maxHp ? su.exec : 0);
      if (aim) ctx.breakdown.push({ label: su.name.en, value: aim, kind: 'special', id: su.id });
      if (su.pierce) ctx.flags.ignoreGrd = true;      // DEF / Guard / Fort / Forest / Palisade lines; Royal Armour still works
    }
    if (opts.power) ctx.add('Perfect', C4.POWER_AIM, 'power');
    if (ctx.shot) ctx.add('Arquebus', 2, 'skill');
    if (opts.fate) ctx.add('Fate', D.FATE_BONUS, 'fate');
    ctx.add('DEF', -cd.def, 'def');
    ctx.add('Guard', -(def.guard || 0), 'grd');
    if (tier.forts && T.fort[d]) ctx.add('Fort', -1, 'fort');
    if (T.forest[d]) ctx.add('Forest', -1, 'grd');
    if (T.palisade[d]) ctx.add('Palisade', -2, 'grd');
    if (T.ford[a]) ctx.add('Ford', -1, 'terrain');
    for (let k = 0; k < s.effects.length; k++) {
      const e = s.effects[k], c = e.card ? D.card(e.card) : null, lbl = c ? c.name : e.kind;
      if (e.kind === 'modVsOwner' && e.owner === def.side && e.owner !== att.side && (!e.data.attackerCls || e.data.attackerCls.indexOf(att.cls) >= 0)) ctx.add(lbl, e.data.v, 'spell');
      else if (e.kind === 'modVsPiece' && e.data.pieceId === def.id && e.owner !== att.side) ctx.add(lbl, e.data.v, 'spell');
    }
    if (ctx.flags.ignoreGrd) ctx.breakdown = ctx.breakdown.filter(function (x) { return !(x.kind === 'grd' || x.kind === 'fort' || x.kind === 'def' || (x.kind === 'support' && x.value < 0)); });
    const atkLines = [], defLines = [];
    let am = 0, dm = 0;
    for (let k = 0; k < ctx.breakdown.length; k++) {
      const x = ctx.breakdown[k], dfn = x.kind === 'def' || x.kind === 'grd' || x.kind === 'fort';
      const l = { label: x.label, value: dfn ? -x.value : x.value, kind: x.kind };
      if (x.id) l.id = x.id;
      if (dfn) { defLines.push(l); dm += l.value; } else { atkLines.push(l); am += l.value; }
    }
    ctx.atkLines = atkLines; ctx.defLines = defLines; ctx.atkMod = am; ctx.defMod = dm;
    ctx.breakdown = atkLines.concat(defLines.map(function (l) { const b = { label: l.label, value: -l.value, kind: l.kind }; if (l.id) b.id = l.id; return b; }));
    ctx.mod = ctx.rawMod = am - dm;
    return ctx;
  }
  // ---------------------------------------------------------------- V2 combat (docs/V2-mechanics.md §1–§4, §7)
  const C2 = D.COMBAT_V2;
  /** can a piece of `side` strike square t (as if something stood there)? `skip` = a square treated as empty */
  function strikes(s, t, side, skip) {
    const N = s.size, b = s.board, tc = t % N, tr = (t - tc) / N;
    const at = function (c, r) { if (c < 0 || r < 0 || c >= N || r >= N) return null; const i = r * N + c; return i === skip ? null : b[i]; };
    const pr = side === 'p1' ? tr - 1 : tr + 1;
    for (let dc = -1; dc <= 1; dc += 2) { const q = at(tc + dc, pr); if (q && q.side === side && q.cls === 'P') return true; }
    for (let k = 0; k < KNIGHT.length; k++) { const q = at(tc + KNIGHT[k][0], tr + KNIGHT[k][1]); if (q && q.side === side && q.cls === 'N') return true; }
    for (let k = 0; k < ALL8.length; k++) {
      const dx = ALL8[k][0], dy = ALL8[k][1], diag = dx !== 0 && dy !== 0;
      for (let st = 1; st < N; st++) {
        const c = tc + dx * st, r = tr + dy * st;
        if (c < 0 || r < 0 || c >= N || r >= N) break;
        const i = r * N + c, q = i === skip ? null : b[i];
        if (!q) continue;
        if (q.side === side && (q.cls === 'Q' || (diag ? q.cls === 'B' : q.cls === 'R') || (st === 1 && q.cls === 'K'))) return true;
        break;
      }
    }
    return false;
  }
  /** V2 §1 Cornered King: no safe square to step to (every neighbour occupied, or struck by the enemy) */
  function cornered(s, k) {
    const K = s.board[k];
    if (!K) return false;
    const nb = NB(s, k), opp = other(K.side);
    for (let j = 0; j < nb.length; j++) {
      const n = nb[j];
      if (s.board[n]) continue;
      if (!strikes(s, n, opp, k)) return false;
    }
    return true;
  }
  /** V2 §7 Charge: did the knight on a leap over a piece to d? (the 4 other squares of the 2×3 box) */
  function jumpedOver(s, a, d) {
    const N = s.size, ac = a % N, ar = (a - ac) / N, dc = d % N, dr = (d - dc) / N;
    if (Math.abs(ac - dc) + Math.abs(ar - dr) !== 3 || ac === dc || ar === dr) return false;
    for (let c = Math.min(ac, dc); c <= Math.max(ac, dc); c++) for (let r = Math.min(ar, dr); r <= Math.max(ar, dr); r++) {
      const i = r * N + c;
      if (i !== a && i !== d && s.board[i]) return true;
    }
    return false;
  }
  /** V2 §7: the attack skill (id) the piece on a may use against d now, or null (passive Spear wall is never chosen) */
  function skill2Ready(s, a, d) {
    const att = s.board[a], def = s.board[d];
    if (!att || !def || !v2(s)) return null;
    const sk = D.SKILLS_V2[att.cls], P = s.players[att.side];
    if (!sk || sk.passive || (P.sk2 && P.sk2[att.cls])) return null;
    if (sk.id === 'charge' && !jumpedOver(s, a, d)) return null;
    if (sk.id === 'volley' && cheb(s, a, d) < 2) return null;
    return sk.id;
  }
  function skill2Why(s, a, d) {
    const att = s.board[a], sk = att && D.SKILLS_V2[att.cls], P = att && s.players[att.side];
    if (!sk) return 'none';
    if (sk.passive) return 'passive';
    if (P.sk2 && P.sk2[att.cls]) return 'used';
    if (sk.id === 'charge' && !jumpedOver(s, a, d)) return 'noJump';
    if (sk.id === 'volley' && cheb(s, a, d) < 2) return 'adjacent';
    return null;
  }
  /** the V2 context. Attack lines: Rank, Sword, Grit, Wounds, Bounty (fame), Cornered (+ Perfect, Level edge, Ford, spells).
   *  Defence lines (magnitudes): DEF (King +2), Armour (pips), Last stand, Banner, Spear wall (+ Guard / terrain), then Cap
   *  (the bonus total is held to +3) and Exposed (−2). opts.skill2 = 'charge' | 'volley' | 'ram' | 'banner' (or true). */
  function combatCtx2(s, a, d, opts) {
    opts = opts || {};
    const att = s.board[a], def = s.board[d], T = terrain(s), tier = tierOf(s);
    const ctx = {
      state: s, att, def, a, d, from: S(s, a), to: S(s, d), side: att.side, strike: null, sfx: null, skill: null,
      shot: !!opts.shot, flags: {}, breakdown: [], v4: true, v2: true, special: null, power: !!opts.power, sup: null,
      ichigeki: false, noRiposte: true, critFrom: 20, nwReady: false, ranged: !!opts.shot, dmgAdd: 0, dmgMul: 1, sk2: null, spear: false, stand: false
    };
    const atkL = [], defL = [];
    const A = function (label, v, kind) { if (v) atkL.push({ label, value: v, kind }); };
    const Dn = function (label, v, kind) { if (v) defL.push({ label, value: v, kind }); };
    // the chosen skill (validated by the resolver; odds() just reads it when it is ready)
    const want = opts.skill2 === true ? D.SKILLS_V2[att.cls] && D.SKILLS_V2[att.cls].id : opts.skill2;
    const ready = want ? skill2Ready(s, a, d) : null;
    if (want && ready === want) {
      ctx.sk2 = ready;
      if (ready === 'volley') ctx.ranged = true;
      if (ready === 'ram') ctx.dmgMul = C2.RAM_MUL;
      if (ready === 'charge') ctx.dmgAdd = C2.CHARGE_DMG;
    }
    const ca = C2.CLS[att.cls] || C2.CLS.P, cd = C2.CLS[def.cls] || C2.CLS.P;
    A('ATK', ca.atk, 'atk');
    A('Rank', att.rank || 0, 'rank');
    A('Sword', att.sword || 0, 'gift');
    A('Grit', att.grit || 0, 'grit');
    A('Wounds', Math.max(0, def.maxHp - def.hp), 'wounds');
    if (def.fame) A('Bounty', C2.FAME, 'fame');
    if (def.cls === 'K' && cornered(s, d)) A('Cornered', C2.CORNERED, 'cornered');
    A('Support', supportIdx(s, a, d), 'support');
    if (isSkirmish(s) && s.cfg.skirmish.levels !== false) A('Level edge', U.clamp((att.lvl || 1) - (def.lvl || 1), -D.LEVEL_EDGE_CLAMP, D.LEVEL_EDGE_CLAMP), 'level');
    if (opts.power) A('Perfect', C4.POWER_AIM, 'power');
    if (ctx.shot) A('Arquebus', 2, 'skill');
    if (T.ford[a]) A('Ford', -1, 'terrain');
    for (let k = 0; k < s.effects.length; k++) {
      const e = s.effects[k], c = e.card ? D.card(e.card) : null, lbl = c ? c.name : e.kind;
      if (e.kind === 'modVsOwner' && e.owner === def.side && e.owner !== att.side && (!e.data.attackerCls || e.data.attackerCls.indexOf(att.cls) >= 0)) A(lbl, e.data.v, 'spell');
      else if (e.kind === 'modVsPiece' && e.data.pieceId === def.id && e.owner !== att.side) A(lbl, e.data.v, 'spell');
    }
    Dn('DEF', cd.def, 'def');
    Dn('Armour', def.pips || 0, 'pips');
    if (def.lsReady) { Dn('Last stand', C2.STAND, 'stand'); ctx.stand = true; }
    if (def.banner) Dn('Banner', C2.BANNER, 'banner');
    Dn('Guard', def.guard || 0, 'grd');
    if (tier.forts && T.fort[d]) Dn('Fort', 1, 'fort');
    if (T.forest[d]) Dn('Forest', 1, 'grd');
    if (T.palisade[d]) Dn('Palisade', 2, 'grd');
    let bonus = 0;
    for (let k = 0; k < defL.length; k++) bonus += defL[k].value;
    // Spear wall (§7, passive): a defending pawn with a friendly pawn next to it, once per side, only when it adds something
    if (def.cls === 'P' && bonus < C2.DEF_CAP && !(s.players[def.side].sk2 || {}).P) {
      const nb = NB(s, d);
      for (let j = 0; j < nb.length; j++) { const q = s.board[nb[j]]; if (q && q !== def && q.side === def.side && q.cls === 'P') { ctx.spear = true; break; } }
      if (ctx.spear) { Dn('Spear wall', C2.SPEAR, 'spear'); bonus += C2.SPEAR; }
    }
    if (bonus > C2.DEF_CAP) { Dn('Cap', C2.DEF_CAP - bonus, 'cap'); bonus = C2.DEF_CAP; }
    if (def.exposed) Dn('Exposed', -C2.EXPOSED, 'exposed');
    let am = 0, dm = 0;
    for (let k = 0; k < atkL.length; k++) am += atkL[k].value;
    for (let k = 0; k < defL.length; k++) dm += defL[k].value;
    ctx.atkLines = atkL; ctx.defLines = defL; ctx.atkMod = am; ctx.defMod = dm;
    ctx.breakdown = atkL.concat(defL.map(function (l) { return { label: l.label, value: -l.value, kind: l.kind }; }));
    ctx.mod = ctx.rawMod = am - dm;
    ctx.add = function () {};
    return ctx;
  }
  /** V2 margin → band (§2, 2026-12-04 «mayhem»): ≤ −14 backfire · −13…−9 miss · −8…−6 graze (wound, 1) · ≥ −5 crit (KILL).
   *  The 'hit' band is empty (BANDS.hit = BANDS.graze). */
  function bandOf2(margin) {
    const B = C2.BANDS;
    return margin <= B.backfire ? 'backfire' : (margin <= B.miss ? 'miss' : (margin <= B.graze ? 'graze' : (margin <= B.hit ? 'hit' : 'crit')));
  }
  /** V2 band effect: graze (wound) 1 · crit = KILL (all remaining HP; the King's Royal Armour leaves him on 1 once);
   *  Charge +1, Ram ×2 on a wound; backfire 1 to the attacker */
  function outcome2(ctx, raw) {
    const o = { raw, band: raw, dmgDef: 0, dmgAtt: 0, destroy: false };
    if (o.band === 'backfire' && ctx.ranged) o.band = 'miss';
    if (o.band === 'miss') return o;
    if (o.band === 'backfire') { o.dmgAtt = C2.BACKFIRE_DMG; return o; }
    if (o.band === 'crit' && C2.CRIT_KILLS) { o.destroy = true; return o; }
    const base = o.band === 'crit' && ctx.def.cls === 'K' ? C2.KING_CRIT : C2.BASE_DMG[o.band];
    o.dmgDef = (base + (ctx.dmgAdd || 0)) * (ctx.dmgMul || 1);
    return o;
  }

  /** V1 / V2 dispatch for the shared two-dice table and resolver */
  function bandX(ctx, m) { return ctx.m3 ? bandOf3(ctx.m3, m) : (ctx.v2 ? bandOf2(m) : bandOf4(m)); }
  function outcomeX(ctx, raw) { return ctx.m3 ? outcome3(ctx, raw) : (ctx.v2 ? outcome2(ctx, raw) : outcome4(ctx, raw)); }
  /** margin → band name (§1.3) */
  function bandOf4(margin) {
    const B = C4.BANDS;
    if (margin <= B.backfire) return 'backfire';
    if (margin <= B.miss) return 'miss';
    if (margin <= B.graze) return 'graze';
    if (margin <= B.hit) return 'hit';
    if (margin <= B.heavy) return 'heavy';
    return 'crit';
  }
  /** what a band does (no state change): ctx needs {att, def, ranged, special} → {band, raw, dmgDef, dmgAtt, destroy} */
  function outcome4(ctx, raw) {
    const o = { raw, band: raw, dmgDef: 0, dmgAtt: 0, destroy: false }, su = ctx.sup || null;
    if (su && su.sure) { if (raw === 'miss') o.band = 'graze'; else if (raw === 'backfire') o.band = 'miss'; }   // V5 sure
    if (o.band === 'backfire' && (ctx.ranged || ctx.special || (su && su.noBf))) o.band = 'miss';       // R4 / R9 / V5 no backfire
    if (o.band === 'miss') return o;
    if (o.band === 'backfire') { o.dmgAtt = C4.BACKFIRE_DMG; return o; }
    const bonus = ctx.special ? C4.SPECIAL_DMG : ((su && su.dmg) || 0);
    if (o.band === 'crit') { if (ctx.def.cls === 'K') o.dmgDef = C4.KING_CRIT + bonus; else o.destroy = true; }
    else o.dmgDef = C4.BASE_DMG[o.band] + (C4.CLS[ctx.att.cls] || C4.CLS.P).pow + bonus;
    return o;
  }
  /** V4 Royal Armour (§1.4): a blow that would leave an armoured piece at ≤ 0 leaves it on 1 and spends the armour */
  function simHp4(p, dmg, destroy) {
    if (!destroy && dmg <= 0) return { hp: p.hp, armour: !!p.armour, crack: false };
    let hp = destroy ? 0 : p.hp - dmg, armour = !!p.armour, crack = false;
    if (armour && hp <= 0) { hp = 1; armour = false; crack = true; }
    if (hp <= 0 && p.lastStand) hp = 1;
    return { hp: Math.max(0, hp), armour, crack };
  }
  const T4 = typeof Map === 'function' ? new Map() : null;
  const T4_DIFF = [];
  for (let k = -19; k <= 19; k++) T4_DIFF.push(20 - Math.abs(k));
  /** the exact V4 table for a context (memoised by classes, HP, armour, Last Stand, both modifiers, special, ranged):
   *  counts over the 400 face pairs, kinds, expected damage, the two 400-char grids and the ≤ 6 merged result rows */
  function table4(ctx) {
    if (ctx.m4) return m4Table(ctx);
    const att = ctx.att, def = ctx.def, sp = !!ctx.special, rg = !!ctx.ranged, su = (!sp && ctx.sup) || null;
    const key = att.cls + att.hp + (att.armour ? 'a' : '') + (att.lastStand ? 'l' : '') + (att.tower ? 't' : '') + '|' + def.cls + def.hp + (def.armour ? 'a' : '') +
      (def.lastStand ? 'l' : '') + (def.tower ? 't' : '') + '|' + ctx.atkMod + '|' + ctx.defMod + (sp ? 's' : '') + (rg ? 'r' : '') + (su ? '|' + su.type : '') +
      (ctx.v2 ? '|v2:' + (ctx.dmgAdd || 0) + 'x' + (ctx.dmgMul || 1) : '') +
      (ctx.m3 ? '|m3:' + ctx.m3.ko + (ctx.m3.heavy ? 'h' : '') + (ctx.m3.volley ? 'v' : '') + (ctx.m3.sup ? 's' : '') + (ctx.m3.kb > 1 ? 'k' + ctx.m3.kb : '') : '');
    let t = T4 && T4.get(key);
    if (t) return t;
    const off = ctx.atkMod - ctx.defMod, oc = { att, def, special: sp, ranged: rg, sup: su, v2: !!ctx.v2, dmgAdd: ctx.dmgAdd || 0, dmgMul: ctx.dmgMul || 1, m3: ctx.m3 || null };
    const byDiff = new Array(39);
    for (let k = -19; k <= 19; k++) {
      const o = outcomeX(oc, bandX(oc, k + off));
      const hd = simHp4(def, o.dmgDef, o.destroy), ha = simHp4(att, o.dmgAtt, false);
      let kind;
      if (hd.hp <= 0) kind = 'ko';
      else if (o.band === 'backfire') kind = 'backfire';
      else if (hd.hp < def.hp || hd.crack) kind = 'wound';
      else kind = 'none';
      byDiff[k + 19] = { band: o.band, kind, dmgDef: def.hp - hd.hp, dmgAtt: att.hp - ha.hp, defHp: hd.hp, defArmour: hd.armour,
        attHp: ha.hp, attArmour: ha.armour, crack: hd.crack ? 'def' : (ha.crack ? 'att' : null) };
    }
    const counts = { backfire: 0, miss: 0, graze: 0, hit: 0, heavy: 0, crit: 0 }, kc = { ko: 0, wound: 0, none: 0, backfire: 0 };
    let eD = 0, eA = 0, bleed = 0, ad = 0;
    // V5 reroll: the same sums over the "landed" first exchanges only (ko / wound stand; none / backfire are thrown again)
    const good = { counts: { backfire: 0, miss: 0, graze: 0, hit: 0, heavy: 0, crit: 0 }, eD: 0, eA: 0, bleed: 0, ad: 0 };
    for (let k = 0; k < 39; k++) {
      const r = byDiff[k], n = T4_DIFF[k];
      counts[r.band] += n; kc[r.kind] += n; eD += n * r.dmgDef; eA += n * r.dmgAtt;
      if (r.attHp < att.hp) bleed += n;
      if (r.attHp <= 0) ad += n;
      if (r.kind === 'ko' || r.kind === 'wound') {
        good.counts[r.band] += n; good.eD += n * r.dmgDef; good.eA += n * r.dmgAtt;
        if (r.attHp < att.hp) good.bleed += n;
        if (r.attHp <= 0) good.ad += n;
      }
    }
    const bg = new Array(400), kg = new Array(400), rows = [], byKey = {};
    for (let fa = 1; fa <= 20; fa++) for (let fd = 1; fd <= 20; fd++) {
      const r = byDiff[fa - fd + 19], i = (fa - 1) * 20 + fd - 1;
      bg[i] = C4.CHAR[r.band]; kg[i] = C4.KCHAR[r.kind];
      const rk = r.defHp + '|' + (r.defArmour ? 1 : 0) + '|' + r.attHp + '|' + (r.attArmour ? 1 : 0);
      let row = byKey[rk];
      if (!row) {
        row = byKey[rk] = { n: 0, p: 0, kind: r.kind, bands: {}, defHp: r.defHp, defArmour: r.defArmour, attHp: r.attHp, attArmour: r.attArmour, rep: [fa, fd] };
        rows.push(row);
      }
      row.n++; row.bands[r.band] = (row.bands[r.band] || 0) + 1;
    }
    rows.sort(function (x, y) { return y.n - x.n; });     // stable: ties keep index order
    rows.forEach(function (r) { r.p = r.n / 400; Object.freeze(r.bands); Object.freeze(r.rep); Object.freeze(r); });
    t = { key, off, counts, kc, eDmg: eD / 400, eDmgAtt: eA / 400, bleed: bleed / 400, attDeath: ad / 400,
      bandGrid: bg.join(''), kindGrid: kg.join(''), rows: Object.freeze(rows), byDiff, reroll: !!(su && su.reroll), rr: null };
    if (t.reroll) rerollMerge(t, good);
    if (T4) { if (T4.size > 20000) T4.clear(); T4.set(key, t); }
    return t;
  }
  /** V5 reroll (docs/V5-supers.md §1.1): a none / backfire first exchange is cancelled and both dice are thrown again
   *  (two new seeded faces); the second result stands. Exact over the 160 000 four-face sequences:
   *  X = (Σ_landed n·X · 400 + bad · Σ_all n·X) / 160000. Result rows carry den 160000 and rep [fA, fD] (a landed first
   *  pair) or [fA, fD, fA2, fD2] (first pair bad, then the second pair). bandGrid / kindGrid stay the first-throw grids. */
  function rerollMerge(t, good) {
    const k = t.kc, c = t.counts, bad = k.none + k.backfire, D2 = 160000;
    const kc = { ko: k.ko * 400 + bad * k.ko, wound: k.wound * 400 + bad * k.wound, none: bad * k.none, backfire: bad * k.backfire };
    const counts = {};
    Object.keys(c).forEach(function (b) { counts[b] = good.counts[b] * 400 + bad * c[b]; });
    let badRep = null;
    for (let fa = 1; fa <= 20 && !badRep; fa++) for (let fd = 1; fd <= 20; fd++) {
      const kd = t.byDiff[fa - fd + 19].kind;
      if (kd === 'none' || kd === 'backfire') { badRep = [fa, fd]; break; }
    }
    const rows = [];
    t.rows.forEach(function (r) {
      const landed = r.kind === 'ko' || r.kind === 'wound', w = (landed ? 400 : 0) + bad;
      const n = r.n * w;
      if (!n) return;
      const bands = {};
      Object.keys(r.bands).forEach(function (b) { bands[b] = r.bands[b] * w; });
      rows.push(Object.freeze({ n, p: n / D2, den: D2, kind: r.kind, bands: Object.freeze(bands), defHp: r.defHp, defArmour: r.defArmour,
        attHp: r.attHp, attArmour: r.attArmour, rep: Object.freeze(landed ? r.rep.slice() : badRep.concat(r.rep)) }));
    });
    rows.sort(function (x, y) { return y.n - x.n; });
    t.rr = { bad, kc, counts, rows: Object.freeze(rows),
      eDmg: (good.eD * 400 + bad * t.eDmg * 400) / D2, eDmgAtt: (good.eA * 400 + bad * t.eDmgAtt * 400) / D2,
      bleed: (good.bleed * 400 + bad * t.bleed * 400) / D2, attDeath: (good.ad * 400 + bad * t.attDeath * 400) / D2 };
  }
  /** public v4 odds (§2.2) from a context — the only source of every % the UI shows */
  function odds4(ctx, t) {
    t = t || table4(ctx);
    const rr = t.rr, su = (!ctx.special && ctx.sup) || null, den = rr ? 160000 : (t.den || 400);
    const c = rr ? rr.counts : t.counts, k = rr ? rr.kc : t.kc;
    const oc = { att: ctx.att, def: ctx.def, special: !!ctx.special, ranged: !!ctx.ranged, sup: su, v2: !!ctx.v2, dmgAdd: ctx.dmgAdd || 0, dmgMul: ctx.dmgMul || 1, m3: ctx.m3 || null };
    const p = { backfire: c.backfire / den, miss: c.miss / den, graze: c.graze / den, hit: c.hit / den, heavy: c.heavy / den, crit: c.crit / den };
    const kinds = { ko: k.ko / den, wound: k.wound / den, none: k.none / den, backfire: k.backfire / den };
    const ex = rr || t;
    const dmg = {};
    (ctx.v2 || ctx.m3 ? ['graze', 'crit'] : ['graze', 'hit', 'heavy', 'crit']).forEach(function (b) { const o = outcomeX(oc, b); dmg[b] = o.destroy ? 'ko' : o.dmgDef; });
    const cp = function (l) { const b = { label: l.label, value: l.value, kind: l.kind }; if (l.id) b.id = l.id; return b; };
    const out = {
      v: 4, opposed: true, p, kinds,
      ko: kinds.ko, kill: kinds.ko, wound: kinds.wound, none: kinds.none, backfire: kinds.backfire,
      hit: kinds.ko + kinds.wound, bleed: ex.bleed, attDeath: ex.attDeath, eDmg: ex.eDmg, eDmgAtt: ex.eDmgAtt, dmg,
      atk: { mod: ctx.atkMod, lines: ctx.atkLines.map(cp) }, def: { mod: ctx.defMod, lines: ctx.defLines.map(cp) },
      mod: ctx.mod, rawMod: ctx.mod, capped: false, breakdown: ctx.breakdown.map(cp),
      bandGrid: t.bandGrid, kindGrid: t.kindGrid,
      headline: kinds.ko > 0 ? { kind: 'ko', value: Math.round(kinds.ko * 100) } : { kind: 'wound', value: Math.round(kinds.wound * 100) },
      special: ctx.special ? ctx.special.id : null, power: !!ctx.power, ranged: !!ctx.ranged, advantage: false, ichigeki: false,
      // V5: the chosen super (null = plain or «Натиск» via special); reroll = the chance of seeing the second throw
      super: su ? su.id : null, superType: su ? su.type : null, reroll: rr ? rr.bad / 400 : null, den
    };
    // V2 (docs/V2-mechanics.md): the rules version, the class skill in this attack, Spear wall / Last stand on defence
    if (ctx.v2) Object.assign(out, { mech: 'v2', skill2: ctx.sk2 || null, spear: !!ctx.spear, stand: !!ctx.stand, dmgMul: ctx.dmgMul || 1, dmgAdd: ctx.dmgAdd || 0 });
    // V3: the rules version, the phase's K.O. margin, the class skill / elixir super in this attack, Spear wall on defence
    if (ctx.m3) Object.assign(out, { mech: 'v3', rawMod: ctx.rawMod, capped: ctx.rawMod !== ctx.mod, skill2: ctx.sk2 || null, spear: !!ctx.spear, m3: { phase: ctx.m3.phase, ko: ctx.m3.ko, heavy: ctx.m3.heavy, volley: ctx.m3.volley, super: ctx.m3.sup } });
    return out;
  }
  /** public, pure: the exact V4 table for two piece objects (no board), e.g. for AI evaluation tables.
   *  att/def = {cls, hp, armour?, stars?, lastStand?}; mo = {special, power, ranged, atkExtra, defExtra} →
   *  {counts, kinds, ko, eDmg, eDmgAtt, bleed, attDeath, rows, bandGrid, kindGrid} */
  function combat4(att, def, mo) {
    mo = mo || {};
    if (mo.v2 || mo.mech === 'v2') return combat2(att, def, mo);
    const ca = C4.CLS[att.cls] || C4.CLS.P, cd = C4.CLS[def.cls] || C4.CLS.P;
    // V5: mo.super = a type id ('pierce') or a super record (D.superFor(piece)); ignored together with mo.special
    const su = mo.super && !mo.special ? (typeof mo.super === 'string' ? D.superFor(mo.super) : mo.super) : null;
    const dhp = def.hp != null ? def.hp : cd.hp, dmax = def.maxHp != null ? def.maxHp : cd.hp;
    const ctx = { att: { cls: att.cls, hp: att.hp != null ? att.hp : ca.hp, armour: !!att.armour, lastStand: !!att.lastStand },
      def: { cls: def.cls, hp: dhp, armour: def.armour != null ? !!def.armour : def.cls === 'K', lastStand: !!def.lastStand },
      special: !!mo.special, ranged: !!mo.ranged, sup: su,
      atkMod: ca.atk + Math.min(att.stars || 0, D.STAR_CAP) + (mo.power ? C4.POWER_AIM : 0) + (mo.special ? C4.SPECIAL_AIM : 0) + (mo.atkExtra || 0) +
        (su ? (su.aim || 0) + (su.exec && dhp < dmax ? su.exec : 0) : 0),
      defMod: su && su.pierce ? 0 : cd.def + (mo.defExtra || 0) };
    const t = table4(ctx), rr = t.rr, den = rr ? 160000 : 400, k = rr ? rr.kc : t.kc, ex = rr || t;
    const kinds = { ko: k.ko / den, wound: k.wound / den, none: k.none / den, backfire: k.backfire / den };
    return { counts: rr ? rr.counts : t.counts, kinds, ko: kinds.ko, eDmg: ex.eDmg, eDmgAtt: ex.eDmgAtt, bleed: ex.bleed, attDeath: ex.attDeath,
      rows: ex.rows, bandGrid: t.bandGrid, kindGrid: t.kindGrid, atkMod: ctx.atkMod, defMod: ctx.defMod, den, reroll: rr ? rr.bad / 400 : null };
  }
  /** V2 (docs/V2-mechanics.md): combat4 for two piece objects under V2. att = {cls, hp, rank?, sword?, grit?, fame?},
   *  def = {cls, hp, maxHp?, armour?, pips?, exposed?, fame?, lsReady?, banner?}; mo = {power, skill2:'ram'|'charge'|'volley',
   *  ranged, atkExtra, defExtra, cornered} — the margin lines of combatCtx2 without the board (no Spear wall). */
  function combat2(att, def, mo) {
    const ca = C2.CLS[att.cls] || C2.CLS.P, cd = C2.CLS[def.cls] || C2.CLS.P;
    const dhp = def.hp != null ? def.hp : cd.hp, dmax = def.maxHp != null ? def.maxHp : cd.hp;
    let bonus = cd.def + (def.pips || 0) + (def.lsReady ? C2.STAND : 0) + (def.banner ? C2.BANNER : 0) + (mo.defExtra || 0);
    bonus = Math.min(C2.DEF_CAP, bonus) - (def.exposed ? C2.EXPOSED : 0);
    const ctx = { v2: true, att: { cls: att.cls, hp: att.hp != null ? att.hp : ca.hp, armour: !!att.armour, lastStand: false },
      def: { cls: def.cls, hp: dhp, armour: def.armour != null ? !!def.armour : def.cls === 'K', lastStand: false },
      special: false, ranged: !!mo.ranged || mo.skill2 === 'volley', sup: null,
      dmgMul: mo.skill2 === 'ram' ? C2.RAM_MUL : 1, dmgAdd: mo.skill2 === 'charge' ? C2.CHARGE_DMG : 0,
      atkMod: ca.atk + (att.rank || 0) + (att.sword || 0) + (att.grit || 0) + Math.max(0, dmax - dhp) + (def.fame ? C2.FAME : 0) +
        (mo.cornered && def.cls === 'K' ? C2.CORNERED : 0) + (mo.power ? C4.POWER_AIM : 0) + (mo.atkExtra || 0),
      defMod: bonus };
    const t = table4(ctx), k = t.kc;
    const kinds = { ko: k.ko / 400, wound: k.wound / 400, none: k.none / 400, backfire: k.backfire / 400 };
    return { counts: t.counts, kinds, ko: kinds.ko, eDmg: t.eDmg, eDmgAtt: t.eDmgAtt, bleed: t.bleed, attDeath: t.attDeath,
      rows: t.rows, bandGrid: t.bandGrid, kindGrid: t.kindGrid, atkMod: ctx.atkMod, defMod: ctx.defMod, den: 400, reroll: null, mech: 'v2' };
  }
  /** legacy tiers: the same merged rows from the single die (20 faces, or 400 advantage pairs); rep = [face] */
  function outcomesLegacy(ctx) {
    const att = ctx.att, def = ctx.def, adv = !!ctx.flags.advantage, w = adv ? W2 : W1, den = adv ? 400 : 20;
    const rows = [], byKey = {};
    for (let f = 1; f <= 20; f++) {
      const o = outcomeOf(ctx, bandOf(f, ctx.mod, ctx.ichigeki, ctx.noRiposte, ctx.critFrom));
      const dh = simHp(def, o.dmgDef, o.destroy), ah = simHp(att, o.dmgAtt, false);
      const da = !!def.armour && dh >= def.hp, aa = !!att.armour && ah >= att.hp;
      const kind = dh <= 0 ? 'ko' : (dh < def.hp ? 'wound' : (ah < att.hp ? 'backfire' : 'none'));
      const rk = dh + '|' + (da ? 1 : 0) + '|' + ah + '|' + (aa ? 1 : 0);
      let row = byKey[rk];
      if (!row) { row = byKey[rk] = { n: 0, p: 0, kind, bands: {}, defHp: Math.max(0, dh), defArmour: da, attHp: Math.max(0, ah), attArmour: aa, rep: adv ? [f, f] : [f] }; rows.push(row); }
      row.n += w[f - 1]; row.bands[o.band] = (row.bands[o.band] || 0) + w[f - 1];
    }
    rows.sort(function (x, y) { return y.n - x.n; });
    rows.forEach(function (r) { r.p = r.n / den; });
    return rows;
  }
  /** public: the result rows of an attack (§2.2), sorted by n desc, ≤ 6 on v4; apply(s, {…attack, faces: row.rep})
   *  reproduces each row. opts = {special, power, strike, fate, skill, shot}. null if a square is empty. */
  function outcomes(state, from, to, opts) {
    const a = I(state, from), d = I(state, to);
    if (a < 0 || d < 0 || !state.board[a] || !state.board[d]) return null;
    const ctx = combatCtx(state, a, d, opts || {});
    if (!ctx.v4) return outcomesLegacy(ctx);
    const t = table4(ctx);
    return t.rr ? t.rr.rows : t.rows;
  }

  function oddsIdx(s, a, d, opts) {
    const att = s.board[a], def = s.board[d];
    if (!att || !def) return null;
    const ctx = combatCtx(s, a, d, opts || {});
    return oddsFromCtx(ctx);
  }
  function oddsFromCtx(ctx) {
    if (ctx.v4) return odds4(ctx);
    const adv = !!ctx.flags.advantage, w = adv ? W2 : W1, den = adv ? 400 : 20;
    const cnt = { riposte: 0, repelled: 0, clash: 0, hit: 0, cut: 0 };
    const faces = { riposte: [], repelled: [], clash: [], hit: [], cut: [] };
    let kill = 0, killCut = 0, bleed = 0, attDeath = 0;
    const att = ctx.att, def = ctx.def, selfWound = ctx.sfx && ctx.sfx.selfWound, sutemi = ctx.skill === 'sutemi';
    const memo = {};
    for (let f = 1; f <= 20; f++) {
      const raw = bandOf(f, ctx.mod, ctx.ichigeki, ctx.noRiposte, ctx.critFrom);
      let m = memo[raw];
      if (!m) {
        const o = outcomeOf(ctx, raw);
        const dh = simHp(def, o.dmgDef, o.destroy);
        let ah = simHp(att, o.dmgAtt, false);
        const kd = dh <= 0;
        let ad = ah <= 0;
        if (!kd && !ad && selfWound) { ah = simHp(Object.assign({}, att, { hp: ah, armour: att.armour && ah === att.hp }), 1, false); ad = ah <= 0; }
        if (!kd && sutemi) ad = true;
        m = memo[raw] = { band: o.band, kd, bleed: ad || ah < att.hp, ad };
      }
      cnt[m.band] += w[f - 1];
      faces[m.band].push(f);
      if (m.kd) { kill += w[f - 1]; if (m.band === 'cut') killCut += w[f - 1]; }
      if (m.bleed) bleed += w[f - 1];
      if (m.ad) attDeath += w[f - 1];
    }
    const p = { riposte: cnt.riposte / den, repelled: cnt.repelled / den, clash: cnt.clash / den, hit: cnt.hit / den, cut: cnt.cut / den };
    p.miss = (cnt.riposte + cnt.repelled) / den;   // V3 §9.2 contract: p.miss / p.clash / p.hit / p.cut
    const hit = (cnt.hit + cnt.cut) / den, k = kill / den;
    const oh = outcomeOf(ctx, 'hit'), oc = outcomeOf(ctx, 'clash');
    return {
      // V3: damage a HIT deals (special dmg perk included) and what the attacker takes in a CLASH (0 with safe)
      dmgDef: oh.band === 'hit' ? oh.dmgDef : 0, dmgAtt: oc.band === 'clash' ? oc.dmgAtt : 0, critFrom: ctx.critFrom || 20,
      special: ctx.special ? ctx.special.id : null,
      mod: ctx.mod, rawMod: ctx.rawMod, capped: ctx.rawMod !== ctx.mod,
      breakdown: ctx.breakdown.map(function (x) { const b = { label: x.label, value: x.value, kind: x.kind }; if (x.id) b.id = x.id; return b; }),
      faces, p, hit, kill: k, bleed: bleed / den, attDeath: attDeath / den,
      need: U.clamp(7 - ctx.mod, 2, 20),
      // ☠ only when a kill is possible without a natural Cut; a kill that needs Heaven's Cut alone headlines ♥hit (GDD §6.3)
      headline: kill - killCut > 0 ? { kind: 'kill', value: Math.round(k * 100) } : { kind: 'hit', value: Math.round(hit * 100) },
      ranged: ctx.ranged, advantage: adv, ichigeki: ctx.ichigeki
    };
  }
  /** Public odds — the ONLY source for every % the UI shows. opts = {special, power, strike, fate, skill:'sutemi', shot:true}.
   *  Returns null if either square is empty. With MOD m: P(hit incl. crit) = 5·(14 + m) % (cap 95, floor 45). */
  function odds(state, from, to, opts) { return oddsIdx(state, I(state, from), I(state, to), opts || {}); }
  function bandFace(o, band) { const f = o && o.faces && o.faces[band]; return f && f.length ? f[0] : null; }

  // ---------------------------------------------------------------- state changes (in place on a working copy)
  function logLine(s, env, text, kind) {
    if (env.sim) return;
    s.log.push({ ply: s.ply, round: s.round, side: s.turn, kind: kind || 'info', text });
  }
  function beat(s, env, key, vars) {
    if (env.sim) return;
    const v = Object.assign({ round: s.round }, vars);
    s.chronicle.push(Object.assign({ key, ply: s.ply, text: U.fill(D.CHRONICLE[key], v) }, v));
  }
  function spiritAdd(s, side, n, reason, env) {
    if (!spiritOn(s)) return;
    const P = s.players[side], v = U.clamp(P.spirit + n, 0, D.SPIRIT_CAP), dlt = v - P.spirit;
    P.spirit = v;
    env.ev.push({ t: 'spirit', side, delta: dlt, value: v, reason });
  }
  /** paying for a card always deducts (also in the Tier-1 tutorial, where Dawn/Vengeance Spirit is off) */
  function pay(s, side, cost, env) {
    if (!cost) return;
    const P = s.players[side];
    P.spirit = Math.max(0, P.spirit - cost);
    env.ev.push({ t: 'spirit', side, delta: -cost, value: P.spirit, reason: 'spent' });
  }
  function wound(s, i, amount, destroy, source, env, by) {
    const p = s.board[i];
    if (!p || (!destroy && amount <= 0)) return 0;
    const hp0 = p.hp;
    let hp = destroy ? 0 : hp0 - amount;
    let cracked = false;
    if (opposed(s)) { if (p.armour && hp <= 0) { hp = 1; p.armour = false; cracked = true; } }    // V4 §1.4
    else if (p.armour) { hp = Math.max(1, hp); if (hp < hp0) { p.armour = false; cracked = true; } }
    else if (env.shield && env.shield[p.id]) hp = Math.max(1, hp);   // Royal Armour covers the whole attack it cracked in
    let saved = false;
    if (hp <= 0 && p.lastStand) {
      hp = 1; saved = true;
      removeEffects(s, function (e) { return e.kind === 'lastStand' && e.data.pieceId === p.id; }, env);
      p.lastStand = false;
    }
    p.hp = Math.max(0, hp);
    env.ev.push({ t: 'damage', sq: S(s, i), id: p.id, side: p.side, amount: hp0 - p.hp, hp: p.hp, source });
    if (p.m3 && s.m3 && p.hp > 0 && p.hp < hp0) m3Daze(s, p, source);   // V3 round 4: wounded → dazed next turn
    if (cracked) {
      env.ev.push({ t: 'armourCrack', sq: S(s, i), id: p.id, side: p.side });
      beat(s, env, 'armour', { name: by || 'A blow', target: pieceName(p), sq: S(s, i), army: armyName(p.army) });
    }
    if (saved) {
      env.ev.push({ t: 'status', sq: S(s, i), id: p.id, status: 'lastStand', on: false, saved: true });
      beat(s, env, 'lastStand', { target: pieceName(p), sq: S(s, i) });
    }
    return hp0 - p.hp;
  }
  function kill(s, i, source, env) {
    const p = s.board[i];
    if (!p) return;
    s.board[i] = null;
    const captor = other(p.side), C = s.players[captor];
    // V3 §2.5: material points (P 1 · N 3 · B 3 · R 5 · Q 9 · K 0; a promoted pawn is cls 'Q' → 9; no star bonus)
    const mat = materialOn(s);
    const wp = mat ? (D.MATERIAL[p.cls] || 0) : (D.WP[p.cls] || 0) + p.stars;
    const rec = { cls: p.cls, stars: p.stars, wp };
    if (mat) { rec.pts = wp; rec.id = p.id; rec.name = pieceName(p); rec.promoted = !!p.promoted; rec.rid = p.rid || null; }
    const byNpc = source === 'npc';                 // V3 round 5: a neutral NPC's kill scores for nobody
    if (!byNpc) { C.captured.push(rec); C.wp += wp; }
    env.ev.push({ t: 'death', sq: S(s, i), id: p.id, side: p.side, cls: p.cls, by: byNpc ? 'npc' : captor, wp: byNpc ? 0 : wp, pts: mat && !byNpc ? wp : undefined, source, name: pieceName(p) });
    // V3/V4: the score is the number of enemy pieces taken — the log says «+1 taken», not the piece's material points
    const tail = m3(s) ? (!byNpc && p.cls !== 'K' ? ' (+1 taken)' : '') : (wp ? ' (+' + wp + (mat ? ' pts' : ' WP') + ')' : '');
    logLine(s, env, pieceName(p) + ' falls at ' + S(s, i) + tail + '.', 'death');
    spiritAdd(s, p.side, 1, 'vengeance', env);
    if (!m3(s)) elixirAdd(s, p.side, D.ELIXIR.onLoss, 'loss', env);
    else if (p.cls !== 'P') elixirAdd(s, p.side, D.COMBAT_M3.ELIXIR.onLossNonPawn, 'loss', env);   // V3 §6: non-pawn losses only
    if (s.effects.length) removeEffects(s, function (e) { return e.data && e.data.pieceId === p.id; }, env);
  }
  /** non-blow damage (cards, pushes, effects): WP to the other side, no star */
  function hurt(s, i, amount, source, env, by) {
    const p = s.board[i];
    if (!p) return { dealt: 0, killed: false };
    const dealt = wound(s, i, amount, false, source, env, by);
    if (p.hp <= 0) { kill(s, i, source, env); return { dealt, killed: true }; }
    return { dealt, killed: false };
  }
  function heal(s, i, n, source, env) {
    const p = s.board[i];
    if (!p) return 0;
    const v = Math.min(p.maxHp, p.hp + n), dlt = v - p.hp;
    if (dlt <= 0) return 0;
    p.hp = v;
    env.ev.push({ t: 'heal', sq: S(s, i), id: p.id, amount: dlt, hp: v, source });
    return dlt;
  }
  function relocate(s, from, to) { const p = s.board[from]; s.board[from] = null; s.board[to] = p; }
  /** Push rule (§5.4): steps in direction (dc, dr); off-board / any piece / water → stop and take 1 damage */
  function push(s, i, dc, dr, steps, source, env, by) {
    const p = s.board[i];
    if (!p) return null;
    const N = s.size, T = terrain(s), start = i;
    let cur = i, blocked = false;
    for (let k = 0; k < steps; k++) {
      const c = cur % N + dc, r = Math.floor(cur / N) + dr;
      if (c < 0 || r < 0 || c >= N || r >= N) { blocked = true; break; }
      const t = r * N + c;
      if (s.board[t] || T.water[t]) { blocked = true; break; }
      relocate(s, cur, t); cur = t;
    }
    if (cur !== start && p.cls === 'P') p.moved = true;
    env.ev.push({ t: 'push', from: S(s, start), to: S(s, cur), id: p.id, blocked });
    let res = { from: start, to: cur, blocked, killed: false };
    if (blocked) res.killed = hurt(s, cur, 1, source, env, by).killed;
    return res;
  }
  function roll(s, env, info) {
    let f;
    if (env.faces && env.faces.length) f = env.faces.shift();
    else f = RNG.d20(s.cfg.seed, s.ply, s.dieK);
    s.dieK++;
    s.lastRollPly = s.ply;
    if (info) env.ev.push(Object.assign({ t: 'roll', face: f }, info));
    return f;
  }
  function promote(s, i, cls, env) {
    const p = s.board[i];
    p.promoted = cls; p.cls = cls;
    p.maxHp = baseHp(cls, p.army, s.cfg.tier, s.cfg.mech) + (p.stars >= D.STAR_CAP && !v2(s) ? 1 : 0) + (p.hpBonus || 0);
    if (p.m3) p.maxHp = m3MaxHp(p);              // V3: 2 HP, a Legend (rank 4) 3
    p.hp = p.maxHp;
    env.ev.push({ t: 'promote', sq: S(s, i), id: p.id, cls });
    logLine(s, env, pieceName(p) + ' is promoted to ' + D.CLASSES[cls].name + ' at ' + S(s, i) + '.', 'promote');
  }
  function addStars(s, i, n, wasPawn, env) {
    const p = s.board[i];
    if (!p) return;
    if (p.stars < D.STAR_CAP) {
      const before = p.stars;
      p.stars = Math.min(D.STAR_CAP, p.stars + n);
      env.ev.push({ t: 'star', sq: S(s, i), id: p.id, stars: p.stars, delta: p.stars - before });
      if (before < D.STAR_CAP && p.stars >= D.STAR_CAP) {
        p.maxHp += 1; p.hp = Math.min(p.maxHp, p.hp + 1);
        env.ev.push({ t: 'legend', sq: S(s, i), id: p.id, name: pieceName(p), hp: p.hp, maxHp: p.maxHp });
        beat(s, env, 'legend', { name: pieceName(p), army: armyName(p.army), sq: S(s, i) });
      }
    }
    if (wasPawn && !p.fieldName && !(p.rid && tierOf(s).autoQueen)) {     // v2 roster troops already have a name
      const names = D.FIELD_NAMES[p.army];
      if (names) {
        const P = s.players[p.side];
        p.fieldName = names[P.fieldNameIdx % names.length];
        P.fieldNameIdx++;
        env.ev.push({ t: 'fieldName', sq: S(s, i), id: p.id, name: p.fieldName });
        beat(s, env, 'fieldName', { sq: S(s, i), name: p.fieldName, 'class': className(p), army: armyName(p.army) });
      }
    }
  }
  function flipSide(s, i, toSide, env) {
    const p = s.board[i];
    removeEffects(s, function (e) { return e.data && e.data.pieceId === p.id; }, env);
    p.side = toSide; p.army = s.players[toSide].army; p.turncoat = true; p.exhausted = true; p.moved = true;
    p.status.stun = false; p.status.pacified = false;
    env.ev.push({ t: 'turncoat', sq: S(s, i), id: p.id, side: toSide });
    beat(s, env, 'turncoat', { sq: S(s, i), 'class': className(p), name: pieceName(p), army: armyName(p.army) });
    logLine(s, env, pieceName(p) + ' turns his coat at ' + S(s, i) + '.', 'turncoat');
  }

  // ---------------------------------------------------------------- turn flow
  function turnStart(s, side, ev, env) {
    env = env.ev ? env : { ev, sim: env.sim };
    s.turn = side;
    const P = s.players[side];
    if (spiritOn(s)) spiritAdd(s, side, 1, 'dawn', env);
    if (!m3(s)) elixirAdd(s, side, D.ELIXIR.perTurn, 'turn', env);
    if (elixirOn(s)) P.fullTurns = P.elixir >= D.ELIXIR.max ? (P.fullTurns || 0) + 1 : 0;   // AI: "full for ≥ 2 of its turns"
    removeEffects(s, function (e) { return e.owner === side && e.expires === 'ownerNextTurn'; }, env);
    if (v2(s)) {          // V2 §4 Exposed and §7 Banner last until their side's next turn
      const b = s.board;
      for (let i = 0; i < b.length; i++) { const p = b[i]; if (p && p.side === side) { p.exposed = false; p.banner = false; } }
    }
    P.cardPlayed = false;
    if (m3(s)) m3TurnStart(s, side, env);            // V3: elixir every 2nd turn, banner ends, a free promotion, no dead ends
    env.ev.push({ t: 'turn', side, round: s.round, ply: s.ply });
    if (!env.sim) {
      const threats = perilFor(s, side);
      if (threats.length) {
        const a = D.ARMIES[P.army], top = threats[0], cls = D.CLASSES[s.board[I(s, top.from)].cls].name;
        env.ev.push({ t: 'peril', side, threats, text: (a ? a.perilText : 'King in peril') + ' · ' + cls + ' ' + Math.round(top.hit * 100) + '%' });
      }
    }
  }
  function endTurn(s, env, action) {
    const side = s.turn, opp = other(side);
    const b = s.board;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p || p.side !== side) continue;
      if (p.status.stun) { p.status.stun = false; env.ev.push({ t: 'status', sq: S(s, i), id: p.id, status: 'stun', on: false }); }
      if (p.status.pacified) { p.status.pacified = false; env.ev.push({ t: 'status', sq: S(s, i), id: p.id, status: 'pacified', on: false }); }
      p.exhausted = false;
      if (p.recov != null) delete p.recov;           // V2 recovery lasts the defender's side's next turn only
    }
    for (let k = s.effects.length - 1; k >= 0; k--) {
      const e = s.effects[k];
      if (e.expires === 'twoOpponentTurns' && e.owner === opp) {
        e.data.left = (e.data.left == null ? 2 : e.data.left) - 1;
        if (e.data.left <= 0) removeEffectAt(s, k, env);
      }
    }
    if (m3(s)) m3EndTurn(s, side, env);              // V3: statuses end with their side's turn; stale recovery flags go
    const P = s.players[side];
    if (cardsOn(s)) while (P.hand.length < D.HAND_SIZE && P.deck.length) P.hand.push(P.deck.shift());
    s.pending = null; s.turnFlags = {};
    ['p1', 'p2'].forEach(function (x) { s.trail[x] = Math.max(s.trail[x], s.players[other(x)].wp - s.players[x].wp); });
    if (side === (s.first === 'p2' ? 'p1' : 'p2')) {       // the second mover closes the round (V2 §6: cfg.first)
      s.round++;
      const B = boardDef(s), dusk = duskRound(s), goal = goalOf(s);
      if (isSkirmish(s)) {
        if (goal && goal.rounds && s.round > goal.rounds) { goalTimeEnd(s, env, goal); return; }
        const cap = s.cfg.skirmish.cap || (goal && goal.rounds) || B.roundCap || 12;
        if (s.round > cap) { if (goal) goalTimeEnd(s, env, goal); else capEnd(s, env); return; }
      } else if (dusk && s.round > dusk) { s.round = dusk; duskEnd(s, env, action); return; }   // Dusk ends round 16/24: the counter stays there
      else if (clockTier(s) && s.round > (m3(s) ? (s.m3.stamped ? D.ROUND_CAP_V3 * 5 : Math.max(D.ROUND_CAP_V3, Math.ceil(m3Sched(s).ply.end / 2))) : D.ROUND_CAP_V3)) { endByTime(s, env, null); return; }   // headless safety (V3 §2.5); QA #7: a live, clock-stamped V3 match ends by its clock; round 3: a longer clock's ply column
    }
    s.ply++; s.dieK = 0;
    if (m3(s)) { m3Boundary(s, env); if (s.over) return; }     // V3 §1: zones, landings, phases, minute grants, event slots
    turnStart(s, opp, env.ev, env);
  }
  function duskScore(state, side) {
    const P = state.players[side];
    let v = P.wp;
    if (!tierOf(state).duskExtras) return v;
    const T = terrain(state), opp = other(side);
    for (let i = 0; i < state.board.length; i++) {
      const p = state.board[i];
      if (!p) continue;
      if (p.side === side && T.fort[i] && tierOf(state).forts) v++;
      if (p.side === opp && p.cls === 'K') v += p.maxHp - p.hp;
    }
    return v;
  }
  /** what a side's Dusk score is made of (GDD §3.13): War Points, forts held (squares), wounds on the enemy King */
  function duskParts(state, side) {
    const P = state.players[side], out = { wp: P.wp, forts: [], kingWounds: 0, total: P.wp };
    if (!tierOf(state).duskExtras) return out;
    const T = terrain(state), opp = other(side);
    for (let i = 0; i < state.board.length; i++) {
      const p = state.board[i];
      if (!p) continue;
      if (p.side === side && T.fort[i] && tierOf(state).forts) out.forts.push(U.idxToSq(i, state.size));
      if (p.side === opp && p.cls === 'K') out.kingWounds += p.maxHp - p.hp;
    }
    out.total = out.wp + out.forts.length + out.kingWounds;
    return out;
  }
  /** "1–0 · forts 1–0 (b3)": the winner's score first, then each part that is not 0–0 */
  function duskSummary(state, winner) {
    const w = duskParts(state, winner), l = duskParts(state, other(winner)), bits = [];
    bits.push('War Points ' + w.wp + '–' + l.wp);
    if (w.forts.length || l.forts.length) bits.push('forts ' + w.forts.length + '–' + l.forts.length + (w.forts.length ? ' (' + w.forts.join(', ') + ')' : ''));
    if (w.kingWounds || l.kingWounds) bits.push('King wounds ' + w.kingWounds + '–' + l.kingWounds);
    return w.total + '–' + l.total + ' · ' + bits.join(' · ');
  }
  /** winner may be null (V3: an exact tie after the King's Duel is a draw); every consumer must accept null */
  function finish(s, winner, reason, env, extra) {
    s.over = Object.assign({ winner, reason }, extra || {});
    if (winner == null) s.over.draw = true;
    if (winner == null) {
      env.ev.push({ t: 'win', winner: null, reason, draw: true });
      logLine(s, env, 'A draw (' + reason + ').', 'win');
      return;
    }
    const army = armyName(s.players[winner].army);
    if (reason === 'wp') beat(s, env, 'wpWin', { army });
    if (reason === 'dusk') beat(s, env, 'dusk', { army, name: duskSummary(s, winner) });
    if (reason === 'duel') beat(s, env, 'duel', { army });
    if (s.trail[winner] >= 4) beat(s, env, 'comeback', { army });
    env.ev.push({ t: 'win', winner, reason });
    logLine(s, env, 'The ' + army + ' win (' + reason + ').', 'win');
  }

  // ---------------------------------------------------------------- V3: material, the 5-minute end and the King's Duel (§2.5–2.6)
  /** public: what `side` has captured → { pts, list:[{cls, pts, id, name, promoted}] } (material tier: MATERIAL values) */
  function material(state, side) {
    const C = state.players[side], list = [];
    let pts = 0;
    for (let k = 0; k < C.captured.length; k++) {
      const c = C.captured[k], v = c.pts != null ? c.pts : (D.MATERIAL[c.cls] || 0);
      list.push({ cls: c.cls, pts: v, id: c.id || null, name: c.name || '', promoted: !!c.promoted });
      pts += v;
    }
    return { pts, list };
  }
  function scoreOf(s, duel) {
    const m1 = material(s, 'p1'), m2 = material(s, 'p2');
    const d1 = duel && duel.winner === 'p1' ? duel.prize : 0, d2 = duel && duel.winner === 'p2' ? duel.prize : 0;
    return {
      score: { p1: { material: m1.pts, duel: d1, total: m1.pts + d1 }, p2: { material: m2.pts, duel: d2, total: m2.pts + d2 } },
      captured: { p1: m1.list, p2: m2.list }
    };
  }
  function duelBonus(s, side) {
    const k = kingIdx(s, side);
    if (k < 0) return 0;
    const K = s.board[k];
    return K.hp + Math.min(K.stars || 0, D.STAR_CAP);
  }
  /** public: exact King's Duel odds over the 400 face pairs (ties re-roll, so p1 + p2 = 1) */
  function duelOdds(state) {
    const b1 = duelBonus(state, 'p1'), b2 = duelBonus(state, 'p2');
    let W1 = 0, W2 = 0;
    for (let f1 = 1; f1 <= 20; f1++) for (let f2 = 1; f2 <= 20; f2++) {
      const a = f1 + b1, b = f2 + b2;
      if (a > b) W1++; else if (a < b) W2++;
    }
    return { p1: W1 / (W1 + W2), p2: W2 / (W1 + W2), bonus: { p1: b1, p2: b2 } };
  }
  /** 0:00 (or the headless round cap): score material, then the King's Duel; faces = optional scripted duel faces */
  function endByTime(s, env, faces) {
    if (m3(s)) { m3EndByTime(s, env, faces); return; }          // V3 §4: enemy pieces taken, then their value; the Duel breaks a tie
    const mat = { p1: material(s, 'p1').pts, p2: material(s, 'p2').pts };
    const cap = scoreOf(s, null).captured;
    env.ev.push({ t: 'timeUp', material: mat, captured: cap });
    const b1 = duelBonus(s, 'p1'), b2 = duelBonus(s, 'p2'), od = duelOdds(s);
    const q = faces ? faces.slice() : [];
    const rolls = [];
    let winner = null;
    for (let n = 0; n < 50 && !winner; n++) {
      const f1 = q.length ? q.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK); s.dieK++;
      const f2 = q.length ? q.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK); s.dieK++;
      rolls.push({ p1: f1, p2: f2 });
      if (f1 + b1 !== f2 + b2) winner = f1 + b1 > f2 + b2 ? 'p1' : 'p2';
    }
    if (!winner) winner = mat.p1 > mat.p2 ? 'p1' : (mat.p2 > mat.p1 ? 'p2' : 'p1');
    s.lastRollPly = s.ply;
    const duel = { t: 'duel', v3: true, rolls, bonus: { p1: b1, p2: b2 }, odds: { p1: od.p1, p2: od.p2 }, winner, prize: D.DUEL_PRIZE };
    env.ev.push(duel);
    const sc = scoreOf(s, duel), t1 = sc.score.p1.total, t2 = sc.score.p2.total;
    const res = t1 === t2 ? null : (t1 > t2 ? 'p1' : 'p2');
    finish(s, res, 'time', env, { draw: res == null, score: sc.score, captured: sc.captured,
      duel: { rolls, bonus: { p1: b1, p2: b2 }, odds: { p1: od.p1, p2: od.p2 }, winner, prize: D.DUEL_PRIZE } });
  }

  // ---------------------------------------------------------------- V3: objective missions (§2.8), pure
  function goalWho(goal) { return goal.who || (goal.target && goal.target.who) || null; }
  function goalSquares(goal) { return goal.sq || goal.squares || (goal.target && goal.target.sq) || []; }
  /** a goal id that stood on the board at the start and is no longer there (K.O.'d) */
  function gone(s, id) { return !!id && !!(s.started && s.started[id]) && findId(s, id) < 0; }
  function kingsDown(s, side) { return s.kings[side] && kingIdx(s, side) < 0; }
  /** checked after every action (actor = the side that just acted); returns true when the match ended */
  function checkGoal(s, actor, env) {
    const g = goalOf(s);
    if (!g || s.over) return false;
    const who = goalWho(g), sqs = goalSquares(g), N = s.size;
    const protect = g.protect || [];
    // p1 losses first: King, protected ids, the walker of reach/mercy
    if (kingsDown(s, 'p1')) { finish(s, 'p2', 'lost', env, { goal: g.kind }); return true; }
    for (let k = 0; k < protect.length; k++) if (gone(s, protect[k])) { finish(s, 'p2', 'lost', env, { goal: g.kind, fallen: protect[k] }); return true; }
    if ((g.kind === 'reach' || g.kind === 'mercy') && gone(s, who)) { finish(s, 'p2', 'lost', env, { goal: g.kind, fallen: who }); return true; }
    // p1 wins
    if (g.altWin && g.altWin.ko && gone(s, g.altWin.ko)) { finish(s, 'p1', 'goal', env, { goal: g.kind, alt: true }); return true; }
    if ((g.kind === 'capture' || g.kind === 'king' || g.kind === 'stop') && gone(s, who)) { finish(s, 'p1', 'goal', env, { goal: g.kind }); return true; }
    if (kingsDown(s, 'p2')) { finish(s, 'p1', 'goal', env, { goal: g.kind }); return true; }
    if ((g.kind === 'reach' || g.kind === 'mercy') && actor === 'p1' && who) {
      const i = findId(s, who);
      if (i >= 0 && sqs.indexOf(S(s, i)) >= 0) { finish(s, 'p1', 'goal', env, { goal: g.kind }); return true; }
    }
    // p2 wins after its own action
    if (actor === 'p2') {
      if (g.kind === 'stop' && who) {
        const i = findId(s, who);
        if (i >= 0 && Math.floor(i / N) === 0) { finish(s, 'p2', 'escaped', env, { goal: g.kind }); return true; }
      }
      if (g.kind === 'hold') {
        for (let k = 0; k < sqs.length; k++) {
          const q = s.board[I(s, sqs[k])];
          if (q && q.side === 'p2') { finish(s, 'p2', 'gate', env, { goal: g.kind, sq: sqs[k] }); return true; }
        }
      }
    }
    return false;
  }
  /** the round limit passed with no goal fired: survive (all protected alive) and hold → p1; anything else → p2 'time' */
  function goalTimeEnd(s, env, g) {
    s.round = Math.min(s.round, (g.rounds || s.round - 1) + 1);
    if (g.kind === 'survive' || g.kind === 'hold') {
      const ok = (g.protect || []).every(function (id) { return !gone(s, id); });
      finish(s, ok ? 'p1' : 'p2', ok ? 'goal' : 'lost', env, { goal: g.kind });
    } else finish(s, 'p2', 'time', env, { goal: g.kind });
  }
  /** public, pure: { kind, roundsLeft, done, failed, who, sq } for the campaign UI */
  function goalState(state) {
    const g = goalOf(state);
    if (!g) return null;
    const ov = state.over;
    const rounds = g.rounds || (state.cfg.skirmish.cap) || boardDef(state).roundCap || 0;
    return { kind: g.kind, rounds, round: state.round, roundsLeft: Math.max(0, rounds - state.round + 1),
      done: !!(ov && ov.winner === 'p1'), failed: !!(ov && ov.winner !== 'p1'), reason: ov ? ov.reason : null,
      who: goalWho(g), sq: goalSquares(g).slice(), protect: (g.protect || []).slice(), altWin: g.altWin || null };
  }
  /** public, pure: lesson progress (V3 §4.3; goals count actions, not outcomes) → { done, failed, have, need } */
  function lessonState(state, lesson) {
    const L = typeof lesson === 'string' ? (D.LESSONS || []).filter(function (x) { return x.id === lesson; })[0] : lesson;
    const g = L && L.goal, P = state.players.p1, ov = state.over;
    const failed = !!(ov && ov.winner !== 'p1') || kingsDown(state, 'p1');
    if (!g) return { done: false, failed, have: 0, need: 1 };
    let have = 0, need = g.n || 1;
    if (g.kind === 'reach') {
      need = 1;
      for (let i = 0; i < state.board.length; i++) {
        const p = state.board[i];
        if (p && p.side === 'p1' && (!g.cls || p.cls === g.cls) && g.sq.indexOf(S(state, i)) >= 0) { have = 1; break; }
      }
    } else if (g.kind === 'attacks') have = P.attacks || 0;
    else if (g.kind === 'special') have = P.specials || 0;
    else if (g.kind === 'win') { need = 1; have = ov && ov.winner === 'p1' ? 1 : 0; }
    return { done: !failed && have >= need, failed, have: Math.min(have, need), need };
  }
  function duskEnd(s, env, action) {
    const a = duskScore(s, 'p1'), b = duskScore(s, 'p2');
    const parts = { p1: duskParts(s, 'p1'), p2: duskParts(s, 'p2') };
    if (a !== b) { finish(s, a > b ? 'p1' : 'p2', 'dusk', env, { score: { p1: a, p2: b }, parts }); return; }
    const faces = action && action.duel ? action.duel.slice() : [];
    const k1 = kingIdx(s, 'p1'), k2 = kingIdx(s, 'p2');
    const st1 = k1 >= 0 ? s.board[k1].stars : 0, st2 = k2 >= 0 ? s.board[k2].stars : 0;
    const rolls = [];
    let winner = null;
    for (let n = 0; n < 100 && !winner; n++) {
      const f1 = faces.length ? faces.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK); s.dieK++;
      const f2 = faces.length ? faces.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK); s.dieK++;
      rolls.push({ p1: f1, p2: f2 });
      if (f1 + st1 !== f2 + st2) winner = f1 + st1 > f2 + st2 ? 'p1' : 'p2';
    }
    s.lastRollPly = s.ply;
    env.ev.push({ t: 'duel', rolls, stars: { p1: st1, p2: st2 }, winner: winner || 'p2' });
    finish(s, winner || 'p2', 'duel', env, { score: { p1: a, p2: b }, parts, duel: rolls });
  }
  function capEnd(s, env) {
    const a = s.players.p1.wp, b = s.players.p2.wp;
    const sk = s.cfg.skirmish, init = sk.initiator || 'p1';
    if (sk.capWinner === 'p1' || sk.capWinner === 'p2') { finish(s, sk.capWinner, 'cap', env, { score: { p1: a, p2: b } }); return; }   // R2
    finish(s, a !== b ? (a > b ? 'p1' : 'p2') : other(init), 'cap', env, { score: { p1: a, p2: b } });
  }
  function leaderLost(s, side) {
    const ids = s.leaders[side];
    for (let k = 0; k < ids.length; k++) {
      const i = findId(s, ids[k]);
      if (i < 0 || s.board[i].side !== side) return true;
    }
    return false;
  }
  function checkWin(s, actor, env) {
    if (s.over) return;
    const def = other(actor), sk = isSkirmish(s);
    if (sk && goalOf(s)) { checkGoal(s, actor, env); return; }     // V3 missions: the goal decides (no rout, no leader rule)
    const kd1 = s.kings.p1 && kingIdx(s, 'p1') < 0, kd2 = s.kings.p2 && kingIdx(s, 'p2') < 0;
    if (kd1 || kd2) {
      const w = kd1 && kd2 ? def : (kd1 ? 'p2' : 'p1');
      if (!sk) beat(s, env, 'regicide', { name: env.lastAttacker || armyName(s.players[w].army), target: env.lastTarget || 'the King', sq: env.lastSq || '' });
      let extra = materialOn(s) ? scoreOf(s, null) : undefined;     // V3: the results card shows material only
      if (extra && s.m3) extra = { score: m3Score(s), captured: extra.captured };   // owner (score round): V3 / V4 score = pieces eaten
      finish(s, w, sk ? 'leader' : 'regicide', env, extra);
      return;
    }
    const tgt = wpTarget(s);
    if (tgt) {
      const r1 = s.players.p1.wp >= tgt, r2 = s.players.p2.wp >= tgt;
      if (r1 || r2) {
        let w;
        if (r1 && r2) { const a = s.players.p1.wp, b = s.players.p2.wp; w = a === b ? def : (a > b ? 'p1' : 'p2'); }
        else w = r1 ? 'p1' : 'p2';
        finish(s, w, 'wp', env);
        return;
      }
    }
    if (sk) {
      const l1 = leaderLost(s, 'p1'), l2 = leaderLost(s, 'p2');
      if (l1 || l2) { finish(s, l1 && l2 ? def : (l1 ? 'p2' : 'p1'), 'leader', env); return; }
      if (s.cfg.skirmish.rout === false) return;
      const rt1 = s.players.p2.captured.length >= Math.ceil(s.start.p1 / 2);   // p1 routed
      const rt2 = s.players.p1.captured.length >= Math.ceil(s.start.p2 / 2);
      if (rt1 || rt2) finish(s, rt1 && rt2 ? def : (rt1 ? 'p2' : 'p1'), 'rout', env);
    }
  }

  // ---------------------------------------------------------------- validation helpers
  function sameTargets(a, b) {
    if ((a || []).length !== (b || []).length) return false;
    const x = (a || []).slice().sort().join(','), y = (b || []).slice().sort().join(',');
    return x === y;
  }
  function targetsLegal(sets, targets) {
    for (let k = 0; k < sets.length; k++) if (sameTargets(sets[k], targets)) return true;
    return false;
  }
  function anyMoveOrAttack(s, side) {
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (p && p.side === side && pendingFilter(s, i, moveGen(s, i, false)).length) return true;
    }
    return false;
  }
  function fail(msg) { throw new Error('Illegal action: ' + msg); }

  // ---------------------------------------------------------------- actions
  function doCommand(s, act, env) {
    const side = s.turn, P = s.players[side];
    if (s.pending) fail('finish the current action first');
    if (P.cardPlayed) fail('one card per turn');
    const F = FX();
    let fx, cost = 0, id = act.id, name;
    if (act.type === 'card') {
      if (!cardsOn(s)) fail('cards are off at this tier');
      const c = D.card(id);
      if (!c || P.hand.indexOf(id) < 0) fail('card not in hand');
      if (c.type === 'strike') fail('a Strike is declared with its attack');
      if (c.cost > P.spirit) fail('not enough Spirit');
      fx = F.CARD_FX[id]; cost = c.cost; name = c.name;
    } else if (act.type === 'commander') {
      if (!tierOf(s).commander) fail('Commander Powers are Tier 3');
      if (P.cpUsed) fail('Commander Power already used');
      id = D.ARMIES[P.army] && D.ARMIES[P.army].commander;
      if (!id) fail('no Commander Power');
      cost = D.COMMANDERS[id].cost;
      if (cost > P.spirit) fail('not enough Spirit');
      fx = F.COMMANDER_FX[id]; name = D.COMMANDERS[id].name;
    } else {
      if (P.stratagems.indexOf(id) < 0) fail('stratagem not held');
      fx = F.STRAT_FX[id];
      name = (BC.region1 && BC.region1.STRATAGEMS && BC.region1.STRATAGEMS[id] && BC.region1.STRATAGEMS[id].name) || id;
    }
    const targets = act.targets || [];
    if (!targetsLegal(fx.targets(s, side), targets)) fail('bad targets for ' + id);
    if (act.type === 'card') {
      P.hand.splice(P.hand.indexOf(id), 1);
      P.deck.push(id);
    } else if (act.type === 'commander') P.cpUsed = true;
    else P.stratagems.splice(P.stratagems.indexOf(id), 1);
    P.cardPlayed = true;
    env.ev.push({ t: 'card', side, id, kind: act.type, targets: targets.slice(), cost });
    pay(s, side, cost, env);
    logLine(s, env, armyName(P.army) + ' play ' + name + (targets.length ? ' (' + targets.join(', ') + ')' : '') + '.', 'card');
    fx.play(s, side, targets, env);
  }

  function doMove(s, act, env) {
    const side = s.turn, a = I(s, act.from), b = I(s, act.to);
    const p = a >= 0 ? s.board[a] : null;
    if (!p || p.side !== side) fail('no piece of yours on ' + act.from);
    const m = pendingFilter(s, a, moveGen(s, a, false)).find(function (x) { return x.to === b && x.type !== 'attack'; });
    if (!m) fail(act.from + '→' + act.to + ' is not a legal move');
    const N = s.size;
    if (m.type === 'castle') {
      const r = Math.floor(a / N), kc = b % N, dir = kc > a % N ? 1 : -1;
      const rf = r * N + (dir > 0 ? N - 1 : 0), rt = b - dir;
      relocate(s, a, b); relocate(s, rf, rt);
      p.moved = true; s.board[rt].moved = true;
      env.ev.push({ t: 'castle', side, king: { from: act.from, to: act.to }, rook: { from: S(s, rf), to: S(s, rt) } });
      logLine(s, env, pieceName(p) + ' castles (' + act.from + '→' + act.to + ').', 'move');
      return b;
    }
    relocate(s, a, b);
    p.moved = true;
    env.ev.push({ t: 'move', from: act.from, to: act.to, id: p.id, side });
    logLine(s, env, pieceName(p) + ' ' + act.from + '→' + act.to + '.', 'move');
    if (m.promo) promote(s, b, m3(s) ? m3PromoCls(s, side) : promoClass(s, act.promo), env);   // V3 §5: the Queen cap → Rook
    return b;
  }

  /** the attack resolver (§5.4). Returns {to: attacker index after, killed} */
  function doAttack(s, act, env, shot) {
    const side = s.turn, a = I(s, act.from), d = I(s, act.to);
    const att = a >= 0 ? s.board[a] : null, def = d >= 0 ? s.board[d] : null;
    if (!att || att.side !== side) fail('no piece of yours on ' + act.from);
    if (!def || def.side === side) fail('no enemy on ' + act.to);
    const P = s.players[side], tier = tierOf(s), F = FX();
    // 1 validate
    if (shot) {
      if (s.pending) fail('finish the current action first');
      if (!skillReady(s, att, 'arquebus')) fail('no arquebus shot');
      if (arquebusTargets(s, a).indexOf(d) < 0) fail('target not in the line of fire');
    } else {
      const ok = pendingFilter(s, a, moveGen(s, a, false)).some(function (x) { return x.to === d && x.type === 'attack'; });
      if (!ok) fail(act.from + '→' + act.to + ' is not a legal attack');
    }
    // 2 strike / fate / skill checks
    let strike = null;
    if (act.strike) {
      strike = D.card(act.strike);
      if (!cardsOn(s) || !strike || strike.type !== 'strike') fail('not a Strike card');
      if (P.hand.indexOf(strike.id) < 0) fail('Strike card not in hand');
      if (P.cardPlayed || s.pending) fail('one card per turn');
      if (strike.cost > P.spirit) fail('not enough Spirit');
      if (strike.target.attackerCls && strike.target.attackerCls.indexOf(att.cls) < 0) fail(strike.name + ' cannot be used by this piece');
    }
    if (act.fate && (!tier.fate || P.fate < 1)) fail('no Fate to spend');
    if (act.skill && (act.skill !== 'sutemi' || !skillReady(s, att, 'sutemi') || att.cls !== 'P')) fail('skill not available');
    if (act.special && (!elixirOn(s) || (P.elixir || 0) < D.ELIXIR.cost)) fail('not enough elixir');
    // V2 (docs/V2-mechanics.md §7): {skill2: id | true} — or {super: true}, the same super-row plumbing — = the class skill
    const sk2 = act.skill2 || (act.super && v2(s) ? true : null);
    if (sk2) {
      if (!v2(s)) fail('class skills are V2 only');
      const want = sk2 === true ? (D.SKILLS_V2[att.cls] || {}).id : sk2;
      if (!want || skill2Ready(s, a, d) !== want) fail('class skill not available (' + skill2Why(s, a, d) + ')');
    }
    if (act.super && !v2(s)) {          // V5 (docs/V5-supers.md §1.2): one super per attack, paid first; never with «Натиск»
      if (act.special) fail('a super and the special cannot be combined');
      if (!opposed(s) || !elixirOn(s)) fail('supers need the two-dice tier');
      if ((P.elixir || 0) < D.superFor(att).cost) fail('not enough elixir');
    }
    const ctx = combatCtx(s, a, d, { strike: act.strike, fate: act.fate, skill: act.skill, shot, special: !!act.special, power: !!act.power, super: !!act.super, skill2: sk2 });
    if (ctx.sup) {
      P.elixir -= ctx.sup.cost;
      P.supers = (P.supers || 0) + 1; P.fullTurns = 0;
      env.ev.push({ t: 'elixir', side, delta: -ctx.sup.cost, value: P.elixir, reason: 'super', id: ctx.sup.id });
    }
    if (act.special) {
      P.elixir -= D.ELIXIR.cost;
      P.specials = (P.specials || 0) + 1; P.fullTurns = 0;
      env.ev.push({ t: 'elixir', side, delta: -D.ELIXIR.cost, value: P.elixir, reason: 'special', id: ctx.special.id });
    }
    P.attacks = (P.attacks || 0) + 1;
    const od = oddsFromCtx(ctx);
    env.shield = {};
    if (att.armour) env.shield[att.id] = true;
    if (def.armour) env.shield[def.id] = true;
    if (strike) {
      P.hand.splice(P.hand.indexOf(strike.id), 1);
      P.deck.push(strike.id);
      P.cardPlayed = true;
      env.ev.push({ t: 'card', side, id: strike.id, kind: 'strike', targets: [act.from, act.to], cost: strike.cost });
      pay(s, side, strike.cost, env);
    }
    if (act.fate) { P.fate -= 1; env.ev.push({ t: 'fate', side, delta: -1, value: P.fate, reason: 'spent' }); }
    if (act.skill) useSkill(s, att, act.skill);
    if (shot) useSkill(s, att, 'arquebus');
    if (s.pending && s.pending.kind === 'niten') useSkill(s, att, 'niten');
    if (ctx.v4) { env.shield = null; return attack4(s, act, env, shot, ctx, att, def, a, d, side); }
    // 4 roll
    const table = act.face != null && !act.scripted;      // scripted (tutorial) faces are not "table dice"
    const fq = act.face == null && env.faces && env.faces.length ? env.faces : null;     // outcomes() rep: {faces:[face]}
    const f1 = act.face != null ? act.face : (fq ? fq.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK)); s.dieK++;
    let f2 = null;
    if (ctx.flags.advantage) { f2 = act.face2 != null ? act.face2 : (fq && fq.length ? fq.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK)); s.dieK++; }
    const face = f2 == null ? f1 : Math.max(f1, f2);
    s.lastRollPly = s.ply;
    if (ctx.flags.peach) removeEffects(s, function (e) { return e.kind === 'advantageNext' && e.owner === side; }, env);
    // 5–7 band + outcome hooks
    const raw = bandOf(face, ctx.mod, ctx.ichigeki, ctx.noRiposte, ctx.critFrom);
    const o = outcomeOf(ctx, raw);
    if (o.nw) useSkill(s, def, 'ninetyWinters');
    const band = o.band;
    const cev = { t: 'combat', side, from: act.from, to: act.to, attId: att.id, defId: def.id,
      faces: f2 == null ? [f1] : [f1, f2], face, mod: ctx.mod, breakdown: od.breakdown, band, rawBand: raw, ranged: ctx.ranged,
      dmgAtt: 0, dmgDef: 0, dmgRolled: o.destroy ? 'destroy' : o.dmgDef, killedAtt: false, killedDef: false, movedIn: false, table,
      need: od.need, kill: od.kill, hit: od.hit,
      strike: strike ? strike.id : null, fate: !!act.fate, ninetyWinters: o.nw,
      special: ctx.special ? ctx.special.id : null, perk: ctx.special ? ctx.special.perk : null, power: !!act.power,
      critFrom: ctx.critFrom || 20, p: od.p, dmgHit: od.dmgDef, dmgClash: od.dmgAtt };
    env.ev.push(cev);
    env.lastAttacker = pieceName(att); env.lastTarget = pieceName(def); env.lastSq = act.to;
    // 8–9 damage + protections
    const attName = pieceName(att), defName = pieceName(def), defWasPawn = def.cls === 'P', attWasPawn = att.cls === 'P';
    // the blow is written before its consequences (wounds, deaths, stars) so the Chronicle reads cause → effect
    logLine(s, env, attName + ' (' + act.from + ') attacks ' + defName + ' (' + act.to + '): ' + face + (ctx.mod >= 0 ? '+' : '') + ctx.mod +
      ' → ' + band.toUpperCase() + (table ? ' (table die)' : '') + '.', 'combat');
    cev.dmgDef = wound(s, d, o.dmgDef, o.destroy, 'combat', env, attName);
    cev.dmgAtt = wound(s, a, o.dmgAtt, false, 'combat', env, defName);
    const defDead = def.hp <= 0, attDead = att.hp <= 0;
    cev.killedDef = defDead; cev.killedAtt = attDead;
    // V3 §2.10 per-troop counters (badges): blocks = took 0 and survived (MISS, or a safe CLASH on the attacker), wounds = lost ≥ 1 ❤
    if (cev.dmgDef >= 1) def.wounds = (def.wounds || 0) + 1;
    else if (!defDead) def.blocks = (def.blocks || 0) + 1;
    if (cev.dmgAtt >= 1) att.wounds = (att.wounds || 0) + 1;
    else if (band === 'clash' && ctx.flags.safeClash && !attDead) att.blocks = (att.blocks || 0) + 1;
    cev.blocked = cev.dmgDef === 0 && !defDead;
    if (band === 'cut') beat(s, env, 'cut', { name: attName, target: defName, sq: act.to });
    // 10 deaths
    if (defDead) kill(s, d, 'combat', env);
    if (attDead) kill(s, a, 'combat', env);
    // 11 move-in
    let at = attDead ? -1 : a;
    if (defDead && !attDead && (band === 'hit' || band === 'cut' || band === 'clash') && !hasSkill(att, 'palanquin') && !shot) {
      relocate(s, a, d); at = d; att.moved = true; cev.movedIn = true;
      env.ev.push({ t: 'move', from: act.from, to: act.to, id: att.id, side, capture: true });
      const far = side === 'p1' ? s.size - 1 : 0;
      if (att.cls === 'P' && Math.floor(d / s.size) === far && !att.turncoat) promote(s, d, promoClass(s, act.promo), env);
    }
    // 12 stars
    if (defDead && !attDead) { att.kos = (att.kos || 0) + 1; addStars(s, at, 1 + (ctx.flags.starBonus || 0), attWasPawn, env); }
    if (attDead && !defDead && (band === 'riposte' || band === 'clash')) { def.kos = (def.kos || 0) + 1; addStars(s, d, 1, defWasPawn, env); }
    // 13 fate (the attacking side earns it even if the attacker fell to a Riposte)
    if (tier.fate && cev.dmgDef === 0 && (band === 'repelled' || band === 'riposte') && !ctx.ranged && P.fate < D.FATE_CAP) {
      P.fate++; env.ev.push({ t: 'fate', side, delta: 1, value: P.fate, reason: 'repelled' });
    }
    // 14 after hooks
    const actx = { state: s, side, att, def, a, d, at, from: act.from, to: act.to, band, raw, defDead, attDead, movedIn: cev.movedIn,
      ctx, act, env, strikeTargets: act.strikeTargets || null, skillTarget: act.skillTarget || null };
    if (ctx.sfx && ctx.sfx.after) ctx.sfx.after(actx);
    if (act.skill === 'sutemi') F.SKILL_FX.sutemi.after(actx);
    const atNow = findId(s, att.id);
    actx.at = atNow;
    if (atNow >= 0) {
      if (hasSkill(att, 'yabusame')) F.SKILL_FX.yabusame.after(actx);
      actx.at = findId(s, att.id);
      if (hasSkill(att, 'ironClub')) F.SKILL_FX.ironClub.after(actx);
    }
    s.pending = null;
    if (findId(s, att.id) >= 0 && hasSkill(att, 'niten')) F.SKILL_FX.niten.after(actx);
    env.shield = null;
    return { at: findId(s, att.id), killed: defDead };
  }

  /** V4 resolver (§1, §2.2): attacker die first, defender die second; events combat → damage/armourCrack → death →
   *  move (move-in) → promote → star/legend. Returns {at, killed} like doAttack. */
  function attack4(s, act, env, shot, ctx, att, def, a, d, side) {
    const t = table4(ctx), od = odds4(ctx, t);
    const fq = env.faces && env.faces.length ? env.faces : null;      // tests / AI simulation only
    let fA = fq ? fq.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK);
    let fD = fq && fq.length ? fq.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK + 1);
    s.dieK += 2;
    const su = ctx.sup || null;
    let rerolled = null;
    if (su && su.reroll) {           // V5 reroll: a none / backfire first exchange is cancelled; two NEW seeded dice (dieK+2, +3)
      const k0 = t.byDiff[fA - fD + 19].kind;
      if (k0 === 'none' || k0 === 'backfire') {
        rerolled = [fA, fD];
        fA = fq && fq.length ? fq.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK);
        fD = fq && fq.length ? fq.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK + 1);
        s.dieK += 2;
      }
    }
    s.lastRollPly = s.ply;
    const TA = fA + ctx.atkMod, TD = fD + ctx.defMod, margin = TA - TD;
    const raw = bandX(ctx, margin), o = outcomeX(ctx, raw), band = o.band;
    const attCls0 = att.cls, defCls0 = def.cls;
    const defHpBefore = def.hp, attHpBefore = att.hp, defMax = def.maxHp, attMax = att.maxHp, defArm0 = !!def.armour, attArm0 = !!att.armour;
    const attName = pieceName(att), defName = pieceName(def), defWasPawn = def.cls === 'P', attWasPawn = att.cls === 'P';
    const cp = function (l) { const b = { label: l.label, value: l.value, kind: l.kind }; if (l.id) b.id = l.id; return b; };
    const cev = { t: 'combat', v: 4, side, from: act.from, to: act.to, attId: att.id, defId: def.id, attCls: att.cls, defCls: def.cls,
      faces: [fA, fD], face: fA, totals: { att: TA, def: TD }, margin, mods: { att: ctx.atkMod, def: ctx.defMod },
      lines: { att: ctx.atkLines.map(cp), def: ctx.defLines.map(cp) }, band, rawBand: raw, kind: 'none',
      dmgDef: 0, dmgAtt: 0, killedDef: false, killedAtt: false, armourCrack: null, movedIn: false, ranged: !!ctx.ranged, table: false,
      special: ctx.special ? ctx.special.id : null, power: !!act.power,
      super: su ? su.id : null, superType: su ? su.type : null, rerolled, volley: null,
      defHpBefore, defMax, attHpBefore, attMax, p: od.p, kinds: od.kinds, ko: od.ko,
      // legacy readers (v3 battle screen, stats): same meaning as before
      mod: ctx.mod, breakdown: od.breakdown, kill: od.ko, hit: od.hit, dmgRolled: o.destroy ? 'destroy' : o.dmgDef, blocked: false,
      strike: null, fate: false, ninetyWinters: false, perk: null };
    env.ev.push(cev);
    env.lastAttacker = attName; env.lastTarget = defName; env.lastSq = act.to;
    const sg = function (m) { return (m >= 0 ? '+' : '') + m; };
    logLine(s, env, attName + ' (' + act.from + ') attacks ' + defName + ' (' + act.to + '): ' + fA + sg(ctx.atkMod) + ' vs ' + fD + sg(ctx.defMod) +
      ' → ' + sg(margin) + ' ' + band.toUpperCase() + '.', 'combat');
    cev.dmgDef = wound(s, d, o.dmgDef, o.destroy, 'combat', env, attName);
    cev.dmgAtt = wound(s, a, o.dmgAtt, false, 'combat', env, defName);
    const defDead = def.hp <= 0, attDead = att.hp <= 0;
    cev.killedDef = defDead; cev.killedAtt = attDead;
    cev.armourCrack = defArm0 && !def.armour ? 'def' : (attArm0 && !att.armour ? 'att' : null);
    cev.kind = defDead ? 'ko' : (band === 'backfire' ? 'backfire' : (cev.dmgDef > 0 || cev.armourCrack === 'def' ? 'wound' : 'none'));
    // §1.5 counters (badges): wounds = lost ≥ 1 ❤; blocks = the defender lost 0 and survived
    if (cev.dmgDef >= 1) def.wounds = (def.wounds || 0) + 1;
    else if (!defDead) def.blocks = (def.blocks || 0) + 1;
    if (cev.dmgAtt >= 1) att.wounds = (att.wounds || 0) + 1;
    cev.blocked = cev.dmgDef === 0 && !defDead;
    if (band === 'crit') beat(s, env, 'cut', { name: attName, target: defName, sq: act.to });
    if (defDead) kill(s, d, 'combat', env);
    if (attDead) kill(s, a, 'combat', env);
    // move-in on a melee K.O. (any band); ranged / Arquebus / palanquin stay
    let at = attDead ? -1 : a;
    if (defDead && !attDead && !ctx.ranged && !shot && !hasSkill(att, 'palanquin')) {
      relocate(s, a, d); at = d; att.moved = true; cev.movedIn = true;
      env.ev.push({ t: 'move', from: act.from, to: act.to, id: att.id, side, capture: true });
      const far = side === 'p1' ? s.size - 1 : 0;
      if (att.cls === 'P' && Math.floor(d / s.size) === far && !att.turncoat) promote(s, d, promoClass(s, act.promo), env);
    }
    if (ctx.v2) after2(s, ctx, cev, att, def, side, env, attCls0, defCls0);
    else {
      if (defDead && !attDead) { att.kos = (att.kos || 0) + 1; addStars(s, at, 1 + (ctx.flags.starBonus || 0), attWasPawn, env); }
      if (attDead && !defDead) { def.kos = (def.kos || 0) + 1; addStars(s, d, 1, defWasPawn, env); }
    }
    if (su) superAfter(s, su, cev, att, def, side, env);
    s.pending = null;
    env.shield = null;
    return { at: findId(s, att.id), killed: defDead };
  }

  /** V2 growth after a blow (docs/V2-mechanics.md §3–§4, §7), in place of ★ stars. Writes cev.v2 = {xp:{att, def},
   *  rank:{att, def}, pips:{def}, grit, exposed, fame:[ids], slayer, stand, skill2, spear, banner:[squares]}. */
  function after2(s, ctx, cev, att, def, side, env, attCls0, defCls0) {
    const V = C2.VALUE, landed = cev.kind === 'ko' || cev.kind === 'wound', missed = cev.band === 'miss' || cev.band === 'backfire';
    const ai = findId(s, att.id), di = findId(s, def.id), Pa = s.players[side], Pd = s.players[def.side];
    const x = { xp: { att: 0, def: 0 }, rank: { att: att.rank || 0, def: def.rank || 0 }, pips: { def: def.pips || 0 }, grit: 0,
      exposed: false, fame: [], slayer: null, stand: null, skill2: ctx.sk2 || null, spear: !!ctx.spear, banner: [] };
    cev.v2 = x;
    if (!Pa.sk2) Pa.sk2 = {};
    if (!Pd.sk2) Pd.sk2 = {};
    if (ctx.sk2) { Pa.sk2[attCls0] = true; env.ev.push({ t: 'skill2', side, id: ctx.sk2, cls: attCls0, pieceId: att.id }); }
    if (ctx.spear) { Pd.sk2.P = true; env.ev.push({ t: 'skill2', side: def.side, id: 'spear', cls: 'P', pieceId: def.id, passive: true }); }
    if (ctx.stand) def.lsReady = false;                  // Last stand covers one attack
    if (ai >= 0) {                                       // the attacker lives: XP, grit, exposed
      if (cev.killedDef) {
        att.kos = (att.kos || 0) + 1;
        let gain = V[defCls0] / V[attCls0];
        // V2 bounty (2026-12-04): killing a ranked piece gives extra XP = the victim's rank
        if (def.rank > 0) { gain += def.rank; x.slayer = { id: att.id, of: def.id, xp: def.rank, rank: def.rank, legend: def.rank >= C2.QUEEN_RANK }; }
        x.xp.att = gain;
      } else if (landed && cev.dmgDef > 0) x.xp.att = V[defCls0] / V[attCls0] / 3;
      att.grit = missed ? C2.GRIT : 0;
      att.exposed = true;
      if (att.fame && att.hp === 1 && !att.lsUsed && cev.dmgAtt > 0) {      // §4 Last stand: a backfire can bring it too
        att.lsReady = true; att.lsUsed = true; x.stand = att.id;
        env.ev.push({ t: 'lastStand2', sq: S(s, ai), id: att.id, name: pieceName(att) });
      }
      x.grit = att.grit; x.exposed = true;
      if (x.xp.att) addXp(s, ai, x.xp.att, env, x);
      x.rank.att = att.rank;
      if (x.slayer) {
        env.ev.push({ t: 'slayer', sq: S(s, ai), id: att.id, of: def.id, name: pieceName(att), victim: pieceName(def), xp: x.slayer.xp, rank: x.slayer.rank });
        logLine(s, env, pieceName(att) + ' slays ' + pieceName(def) + ' (bounty +' + x.slayer.xp + ' XP).', 'combat');
        if (x.slayer.legend) beat(s, env, 'legendSlain', { name: pieceName(att), target: pieceName(def), sq: S(s, ai) });
      }
      if (ctx.sk2 === 'banner') {                        // §7 Banner: adjacent friends +1 D until our next turn
        const nb = NB(s, ai);
        for (let j = 0; j < nb.length; j++) { const q = s.board[nb[j]]; if (q && q.side === side) { q.banner = true; x.banner.push(S(s, nb[j])); } }
        if (x.banner.length) env.ev.push({ t: 'banner', side, squares: x.banner.slice(), id: att.id });
      }
    }
    if (di >= 0) {                                       // the defender lives: pips, last stand, a kill by backfire
      // V2 recovery rule: it may not strike back at this attacker on its side's very next turn
      if (ai >= 0) { def.recov = att.id; x.recover = { id: def.id, from: att.id }; env.ev.push({ t: 'recover', sq: S(s, di), id: def.id, from: att.id, name: pieceName(def) }); }
      const p0 = def.pips || 0;
      if (landed) def.pips = Math.max(0, p0 - 1);
      else if (missed) def.pips = Math.min(C2.PIP_MAX, p0 + 1);
      x.pips.def = def.pips;
      if (def.pips !== p0) env.ev.push({ t: 'pips', sq: S(s, di), id: def.id, pips: def.pips, delta: def.pips - p0 });
      if (def.fame && def.hp === 1 && !def.lsUsed && landed) {
        def.lsReady = true; def.lsUsed = true; x.stand = def.id;
        env.ev.push({ t: 'lastStand2', sq: S(s, di), id: def.id, name: pieceName(def) });
        beat(s, env, 'lastStand', { target: pieceName(def), sq: S(s, di) });
      }
      if (cev.killedAtt) {
        def.kos = (def.kos || 0) + 1;
        let gain = V[attCls0] / V[defCls0];
        if (att.rank > 0) { gain += att.rank; x.slayer = { id: def.id, of: att.id, xp: att.rank, rank: att.rank, legend: att.rank >= C2.QUEEN_RANK }; }
        x.xp.def = gain;
        addXp(s, di, gain, env, x);
        x.rank.def = def.rank;
        // V2 (docs/V2-mechanics.md §4): a named attacker felled by the defender's backfire makes the defender a Slayer too
        if (x.slayer && x.slayer.id === def.id) env.ev.push({ t: 'slayer', sq: S(s, di), id: def.id, of: att.id, name: pieceName(def), victim: pieceName(att), xp: x.slayer.xp, rank: x.slayer.rank });
      }
    }
  }
  /** V2 §3 XP → rank (+1 A each); rank 3 earned = fame (a name, +2 to attackers, Last stand once) */
  function addXp(s, i, n, env, x) {
    const p = s.board[i];
    if (!p || !n) return;
    p.xp = Math.round(((p.xp || 0) + n) * 1e6) / 1e6;
    const r0 = p.rank || 0, r = rankOf(p.xp);
    if (r <= r0) return;
    p.rank = r;
    env.ev.push({ t: 'rank', sq: S(s, i), id: p.id, rank: r, delta: r - r0, xp: p.xp, title: C2.rankTitle(r) });
    beat(s, env, 'rankUp', { name: pieceName(p), rank: r, sq: S(s, i) });
    if (!p.fame && r >= C2.FAME_RANK) {
      p.fame = true;
      if (!p.fieldName && !p.persona && !p.name) {
        const names = D.FIELD_NAMES[p.army];
        if (names) { const P = s.players[p.side]; p.fieldName = names[P.fieldNameIdx % names.length]; P.fieldNameIdx++; }
      }
      if (x) x.fame.push(p.id);
      env.ev.push({ t: 'fame', sq: S(s, i), id: p.id, name: pieceName(p), rank: r });
      beat(s, env, 'legend', { name: pieceName(p), army: armyName(p.army), sq: S(s, i) });
    }
    // V2 (2026-12-04): a Legend (rank 4) that is not a Queen or King is crowned a Queen on the spot (keeps XP, rank, name)
    if (r >= C2.QUEEN_RANK && p.cls !== 'Q' && p.cls !== 'K') {
      const from = p.cls;
      promote(s, i, 'Q', env);
      env.ev.push({ t: 'legendQueen', sq: S(s, i), id: p.id, from, name: pieceName(p), rank: r });
      if (x) x.queen = p.id;
      beat(s, env, 'legendQueen', { name: pieceName(p), sq: S(s, i) });
    }
  }

  /** V5 after-effects (docs/V5-supers.md §1), after star / legend: heal · ward · volley · stun. Deterministic (no dice). */
  const SUPER_VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 10 };
  function superAfter(s, su, cev, att, def, side, env) {
    const landed = cev.kind === 'ko' || cev.kind === 'wound', ai = findId(s, att.id);
    if (su.heal && landed && ai >= 0) heal(s, ai, su.heal, 'super', env);
    if (su.ward && ai >= 0) addEffect(s, { kind: 'guard', owner: side, expires: 'ownerNextTurn', card: 'super:' + su.id, data: { pieceId: att.id, v: su.ward } }, env);
    if (su.volley && landed) {
      const j = volleyTarget(s, I(s, cev.to), side);
      if (j >= 0) {
        const q = s.board[j], amt = Math.min(su.volley, q.hp - 1);     // never K.O.s, never touches armour
        if (amt > 0) {
          q.hp -= amt; q.wounds = (q.wounds || 0) + 1;
          env.ev.push({ t: 'damage', sq: S(s, j), id: q.id, side: q.side, amount: amt, hp: q.hp, source: 'super' });
          cev.volley = S(s, j);
        }
      }
    }
    if (su.stun && !cev.killedDef && cev.dmgDef > 0) {
      const di = findId(s, def.id);
      if (def.cls === 'K') cev.stunImmune = true;                      // S9: Kings cannot be stunned
      else if (di >= 0) { def.status.stun = true; cev.stunned = S(s, di); env.ev.push({ t: 'status', sq: S(s, di), id: def.id, status: 'stun', on: true, source: 'super' }); }
    }
  }
  /** the volley splash square: the most valuable OTHER enemy (of `side`) on the 8 squares around `d` with ≥ 2 ❤
   *  (P1 N3 B3 R5 Q9 K10; tie → lowest board index), or −1 */
  function volleyTarget(s, d, side) {
    const N = s.size, dc = d % N, dr = (d - dc) / N;
    let best = -1, bv = -1;
    for (let y = dr - 1; y <= dr + 1; y++) for (let x = dc - 1; x <= dc + 1; x++) {
      if (x < 0 || y < 0 || x >= N || y >= N || (x === dc && y === dr)) continue;
      const j = y * N + x, q = s.board[j];
      if (!q || q.side === side || q.hp < 2) continue;
      const v = SUPER_VAL[q.cls] || 1;
      if (v > bv) { bv = v; best = j; }
    }
    return best;
  }

  function doRest(s, act, env) {
    const i = I(s, act.sq), p = i >= 0 ? s.board[i] : null;
    if (!restOn(s)) fail('Rest is off at this tier');
    if (s.pending) fail('finish the current action first');
    if (!p || p.side !== s.turn || p.hp >= p.maxHp) fail('Rest needs one of your wounded pieces');
    heal(s, i, 1, 'rest', env);
    logLine(s, env, pieceName(p) + ' rests at ' + act.sq + ' (+1♥).', 'rest');
  }
  function doSkill(s, act, env) {
    const a = I(s, act.from), p = a >= 0 ? s.board[a] : null;
    if (!p || p.side !== s.turn) fail('no piece of yours on ' + act.from);
    if (act.id === 'arquebus') { doAttack(s, act, env, true); return; }
    if (act.id !== 'kabukiSwap') fail('unknown skill ' + act.id);
    if (s.pending) fail('finish the current action first');
    if (!skillReady(s, p, 'kabukiSwap')) fail('Kabuki Swap already used');
    const b = I(s, act.to);
    if (kabukiTargets(s, a).indexOf(b) < 0) fail('swap target must be a friendly piece within 2 squares');
    const q = s.board[b];
    s.board[a] = q; s.board[b] = p;
    useSkill(s, p, 'kabukiSwap');
    env.ev.push({ t: 'swap', a: act.from, b: act.to, ids: [p.id, q.id], source: 'kabukiSwap' });
    logLine(s, env, pieceName(p) + ' swaps places with ' + pieceName(q) + '.', 'move');
  }

  function apply(state, action, io) {
    io = io || {};
    if (!action || !action.type) fail('missing action');
    if (state.over) fail('the match is over');
    const s = cloneState(state, !!io.sim);
    const rt = !!(io.rt && s.cfg.rt);                // V5 real time: any side acts at any moment; no turn ever ends
    if (rt) { s.turn = io.side === 'p2' ? 'p2' : 'p1'; s.pending = null; }
    else if (action.type === 'rtCast') fail('rtCast is a real-time action');
    const env = { ev: [], sim: !!io.sim, faces: action.faces ? action.faces.slice() : null };
    const side = s.turn, P = s.players[side];
    let ends = true;
    if (m3(s)) {      // V3 §1: the UI stamps a.t (elapsed play time); AI search / hypothetical applies carry none
      if (action.t != null) {
        if (+action.t > s.m3.t) s.m3.t = +action.t;
        /* QA #6: a live timed match stamps every action, and then the clock alone drives the schedule. The ply fallback
           (14 plies a minute) ran twice as fast as the real pace (the clock pauses during battle screens, the AI answers in
           about 1 s), so phases and events came about twice as early as the chip and the progress bar said. */
        if (s.cfg.clock) s.m3.stamped = true;
      }
      if (s.m3.promo && action.type !== 'promo3' && action.type !== 'surrender' && action.type !== 'timeUp') fail('choose the class promotion first');
      if (action.type === 'rob') fail('Theft was removed (round 5): coins come only from kills');
      if (action.type === 'recruit') { m3Minor(s, action, env, action.type); if (s.m3.promo) ends = false; action = { type: '_m3' }; }
      else if (action.type === 'drop') { doDrop(s, action, env); action = { type: '_m3' }; }
      else if (action.type === 'rtCast' && rt) { doRtCast(s, action, env); action = { type: '_m3' }; }
      else if (action.type === 'hire') { doHire3(s, action, env); action = { type: '_m3' }; }
      else if (action.type === 'spell') { doSpell(s, action, env); ends = false; action = { type: '_m3' }; }
      else if (action.type === 'promo3') { ends = !doPromo3(s, action, env); action = { type: '_m3' }; }
      else if (action.type === 'attack') { doAttack3(s, action, env); if (s.m3.promo) ends = false; action = { type: '_m3' }; }
    }
    switch (action.type) {
      case '_m3': break;
      case 'card': case 'commander': case 'stratagem':
        doCommand(s, action, env); ends = false; break;
      case 'move': {
        const smoke = s.turnFlags.smoke && !s.pending;
        const at = doMove(s, action, env);
        if (smoke && setSmoke(s, at, false)) ends = false;
        break;
      }
      case 'attack': {
        const smoke = s.turnFlags.smoke && !s.pending;
        const r = doAttack(s, action, env, false);
        if (s.pending) ends = false;
        else if (smoke && r.at >= 0 && setSmoke(s, r.at, true)) ends = false;
        break;
      }
      case 'skill': doSkill(s, action, env); if (s.pending && s.pending.kind === 'niten') ends = false; break;
      case 'rest': doRest(s, action, env); break;
      case 'pass':
        if (!s.pending && anyMoveOrAttack(s, side)) fail('Pass only when no move or attack exists');
        logLine(s, env, armyName(P.army) + ' pass.', 'pass');
        break;
      case 'surrender':
        finish(s, other(side), 'surrender', env); ends = false; break;
      case 'timeUp':        // V3 §2.5: the UI's clock reached 0:00 (deterministic: material, then the seeded King's Duel)
        if (!s.cfg.clock) fail('timeUp needs a clock match');
        endByTime(s, env, action.duel || null); ends = false; break;
      case 'retreat': {
        if (!isSkirmish(s) || s.pending || P.cardPlayed) fail('Retreat only at the start of a skirmish turn');
        const h = s.board.findIndex(function (p) { return p && p.side === side && (p.crewUid === 'hero' || p.cls === 'K'); });
        const home = side === 'p1' ? 0 : s.size - 1;
        if (h < 0 || Math.floor(h / s.size) !== home) fail('the hero must stand on your first row');
        finish(s, other(side), 'surrender', env, { retreat: true }); ends = false; break;
      }
      default: fail('unknown action type ' + action.type);
    }
    if (rt) {                                        // V5: promotions resolve on the spot, the dice key moves on, no endTurn
      rtPromos(s, env);
      s.turn = side;
      if (!s.over) checkWin(s, side, env);
      for (let i = 0; i < s.board.length; i++) { const q = s.board[i]; if (q && q.m3) q.m3.rec = null; }
      s.ply++; s.dieK = 0;
      return { state: s, events: env.ev };
    }
    if (!s.over) checkWin(s, side, env);
    if (!s.over && ends) endTurn(s, env, action);
    return { state: s, events: env.ev };
  }
  /** V5 real time: an open class promotion (rank 3 / 4) or a due one is chosen at once by the AI rule (ai.js promoPick3:
   *  a Rook if offered, else a Queen while under QUEEN_CAP, else stay) — a real-time match never waits on a picker */
  function rtPromos(s, env) {
    for (let n = 0; n < 8; n++) {
      if (!s.m3.promo) {
        let due = -1;
        for (let i = 0; i < s.board.length && due < 0; i++) { const q = s.board[i]; if (q && q.m3 && q.m3.promoDue) due = i; }
        if (due < 0) return;
        s.turn = s.board[due].side;
        if (!m3Offer(s, due, env, true)) { s.board[due].m3.promoDue = false; continue; }
      }
      const pr = s.m3.promo;
      s.turn = pr.side;
      const cls = pr.options.indexOf('R') >= 0 ? 'R' : (pr.options.indexOf('Q') >= 0 ? 'Q' : null);
      doPromo3(s, { type: 'promo3', id: pr.id, cls: pr.options.indexOf(cls) >= 0 ? cls : pr.options[0] }, env);
    }
  }
  function setSmoke(s, at, attacked) {
    const p = s.board[at];
    if (!p) return false;
    s.pending = { kind: 'smoke', side: p.side, sq: S(s, at), id: p.id, attacked };
    s.turnFlags.smoke = false;
    if (!pendingFilter(s, at, moveGen(s, at, false)).length) { s.pending = null; return false; }
    return true;
  }
  function resolveAttack(state, action, face, face2) {
    const a = Object.assign({}, action, { type: action.type === 'skill' ? 'skill' : 'attack' });
    if (face != null && opposed(state)) { a.faces = face2 != null ? [face, face2] : [face]; return apply(state, a); }
    if (face != null) a.face = face;
    if (face2 != null) a.face2 = face2;
    return apply(state, a);
  }

  // ---------------------------------------------------------------- enumeration for AI / tests
  function legalActions(state, opts) {
    opts = Object.assign({ cards: true, strikes: true, fate: true, skills: true, specials: false, supers: false, skills2: false }, opts || {});
    const s = state, out = [];
    if (s.over) return out;
    if (m3(s)) return legalActions3(s, opts);       // V3: moves / attacks (+ super / skill2 variants), rob, recruit, drop, spell, promo3
    const side = s.turn, P = s.players[side], tier = tierOf(s), F = FX();
    let moveCount = 0;
    const rest = restOn(s), autoQ = !!tier.autoQueen;
    const fateOk = opts.fate && tier.fate && P.fate > 0;
    const spOk = opts.specials && elixirOn(s) && (P.elixir || 0) >= D.ELIXIR.cost;     // V3: {…attack, special:true} variants
    const suOk = opts.supers && elixirOn(s) && opposed(s);                              // V5: {…attack, super:true} when affordable
    const sk2On = opts.skills2 && v2(s);                                                 // V2 §7: {…attack, skill2:id} when ready
    // Command step
    if (!s.pending && !P.cardPlayed && opts.cards) {
      if (cardsOn(s)) {
        const seen = {};
        P.hand.forEach(function (id) {
          const c = D.card(id);
          if (seen[id] || !c || c.type === 'strike' || c.cost > P.spirit) return;
          seen[id] = true;
          const fx = F.CARD_FX[id];
          let sets = fx.targets(s, side);
          if (fx.aiTargets) sets = fx.aiTargets(s, side, sets);
          sets.forEach(function (t) { out.push({ type: 'card', id, targets: t }); });
        });
      }
      const cid = D.ARMIES[P.army] && D.ARMIES[P.army].commander;
      if (tier.commander && cid && !P.cpUsed && P.spirit >= D.COMMANDERS[cid].cost) {
        const fx = F.COMMANDER_FX[cid];
        let sets = fx.targets(s, side);
        if (fx.aiTargets) sets = fx.aiTargets(s, side, sets);
        sets.forEach(function (t) { out.push({ type: 'commander', targets: t }); });
      }
      const sSeen = {};
      P.stratagems.forEach(function (id) {
        if (sSeen[id]) return;
        sSeen[id] = true;
        const fx = F.STRAT_FX[id];
        let sets = fx.targets(s, side);
        if (fx.aiTargets) sets = fx.aiTargets(s, side, sets);
        sets.forEach(function (t) { out.push({ type: 'stratagem', id, targets: t }); });
      });
    }
    const strikes = [];
    if (opts.strikes && cardsOn(s) && !P.cardPlayed && !s.pending) {
      const seen = {};
      P.hand.forEach(function (id) { const c = D.card(id); if (c && c.type === 'strike' && c.cost <= P.spirit && !seen[id]) { seen[id] = true; strikes.push(c); } });
    }
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (!p || p.side !== side) continue;
      const from = S(s, i);
      const ms = pendingFilter(s, i, moveGen(s, i, false));
      for (let k = 0; k < ms.length; k++) {
        const m = ms[k], to = S(s, m.to);
        moveCount++;
        if (m.type !== 'attack') {
          if (m.promo) { out.push({ type: 'move', from, to, promo: 'Q' }); if (!autoQ) out.push({ type: 'move', from, to, promo: 'N' }); }
          else out.push({ type: 'move', from, to });
          continue;
        }
        const base = m.promo ? { type: 'attack', from, to, promo: 'Q' } : { type: 'attack', from, to };
        const variants = [base];
        strikes.forEach(function (c) {
          if (c.target.attackerCls && c.target.attackerCls.indexOf(p.cls) < 0) return;
          variants.push(Object.assign({}, base, { strike: c.id }));
        });
        if (opts.skills && p.cls === 'P' && skillReady(s, p, 'sutemi')) variants.push(Object.assign({}, base, { skill: 'sutemi' }));
        if (spOk) variants.push(Object.assign({}, base, { special: true }));
        if (suOk) { const su = D.superFor(p); if (su.type !== 'charge' && (P.elixir || 0) >= su.cost) variants.push(Object.assign({}, base, { super: true })); }
        if (sk2On) { const k2 = skill2Ready(s, i, m.to); if (k2) variants.push(Object.assign({}, base, { skill2: k2 })); }
        const n = variants.length;
        for (let v = 0; v < n; v++) {
          out.push(variants[v]);
          if (fateOk) out.push(Object.assign({}, variants[v], { fate: true }));
        }
      }
      if (!s.pending && opts.skills) {
        if (skillReady(s, p, 'kabukiSwap')) kabukiTargets(s, i).forEach(function (t) { out.push({ type: 'skill', id: 'kabukiSwap', from, to: S(s, t) }); });
        if (skillReady(s, p, 'arquebus')) arquebusTargets(s, i).forEach(function (t) { out.push({ type: 'skill', id: 'arquebus', from, to: S(s, t) }); });
      }
      if (!s.pending && rest && p.hp < p.maxHp) out.push({ type: 'rest', sq: from });
    }
    if (s.pending || !moveCount) out.push({ type: 'pass' });
    return out;
  }

  /** V5 (docs/V5-supers.md §1.2, §3): the battle window's options for from → to, in display order:
   *  plain (⚔), the hero's own super (only for roster heroes, i.e. type ≠ charge) and «Натиск» (action {special:true}).
   *  Each: {slot:'plain'|'hero'|'charge', id, type, cost, affordable, missing, name {en,ru}, line {en,ru}, vfx, fx (i18n key),
   *  action (the fields to merge into the attack), odds (exact, the same opts.power as the STOP ghost), ko, wound, backfire,
   *  delta {ko, wound, backfire} vs plain}. Returns null when a square is empty or the tier has no two-dice elixir. */
  function supersFor(state, from, to, opts) {
    if (m3(state)) return superRows3(state, from, to);           // V3: plain · the elixir super · the class skill
    if (v2(state)) return skillsFor(state, from, to, opts);      // V2 §7: the class skill takes the super row
    const a = I(state, from), d = I(state, to);
    if (a < 0 || d < 0 || !state.board[a] || !state.board[d] || !opposed(state) || !elixirOn(state)) return null;
    opts = opts || {};
    const att = state.board[a], el = state.players[att.side].elixir || 0, pw = !!opts.power;
    const base = oddsIdx(state, a, d, { power: pw });
    const mk = function (slot, su, action, o) {
      const cost = su ? su.cost : 0;
      return { slot, id: su ? su.id : null, type: su ? su.type : null, cost, affordable: el >= cost, missing: Math.max(0, cost - el),
        name: su ? su.name : null, line: su ? su.line : null, vfx: su ? su.vfx : null, fx: su ? 'sup.fx.' + su.type : null,
        action, odds: o, ko: o.ko, wound: o.wound, backfire: o.backfire,
        delta: { ko: o.ko - base.ko, wound: o.wound - base.wound, backfire: o.backfire - base.backfire } };
    };
    const out = [mk('plain', null, { super: false, special: false }, base)];
    const su = D.superFor(att);
    if (su.type !== 'charge') out.push(mk('hero', su, { super: true, special: false }, oddsIdx(state, a, d, { power: pw, super: true })));
    out.push(mk('charge', D.superFor(null), { super: false, special: true }, oddsIdx(state, a, d, { power: pw, special: true })));
    return out;
  }

  /** V2 (docs/V2-mechanics.md §7): the super row for from → to: [plain, the class skill (if the class has an attack skill)].
   *  Rows carry the supersFor shape (slot 'plain' | 'skill', id, type, cost 0, affordable = available, missing 0, name {en,ru},
   *  line = desc {en,ru}, fx (i18n key sk2.<id>.desc), action to merge into the attack, odds, ko, wound, backfire, delta)
   *  plus available, why ('used' | 'noJump' | 'adjacent' | null) and passive (the defender's Spear wall shows in odds). */
  function skillsFor(state, from, to, opts) {
    const a = I(state, from), d = I(state, to);
    if (a < 0 || d < 0 || !state.board[a] || !state.board[d] || !v2(state)) return null;
    opts = opts || {};
    const att = state.board[a], pw = !!opts.power, base = oddsIdx(state, a, d, { power: pw });
    const mk = function (slot, sk, action, o, avail, why) {
      return { slot, id: sk ? sk.id : null, type: sk ? sk.id : null, cls: att.cls, cost: 0, affordable: avail, available: avail, missing: 0, why: why || null,
        passive: !!(sk && sk.passive), name: sk ? sk.name : null, line: sk ? sk.desc : null, desc: sk ? sk.desc : null, vfx: null,
        fx: sk ? 'sk2.' + sk.id + '.desc' : null, action, odds: o, ko: o.ko, wound: o.wound, backfire: o.backfire,
        delta: { ko: o.ko - base.ko, wound: o.wound - base.wound, backfire: o.backfire - base.backfire } };
    };
    const out = [mk('plain', null, { skill2: null, super: false, special: false }, base, true, null)];
    const sk = D.SKILLS_V2[att.cls];
    if (sk && !sk.passive) {
      const why = skill2Why(state, a, d), ok = !why;
      out.push(mk('skill', sk, { skill2: sk.id, super: false, special: false }, ok ? oddsIdx(state, a, d, { power: pw, skill2: sk.id }) : base, ok, why));
    }
    return out;
  }

  // ---------------------------------------------------------------- V2 gifts (§5) and the Kings' roll (§6)
  const GIFT_KEYS = ['sword1', 'shield1', 'sword2', 'shield2'];
  function giftCat(p) { return !p ? 0 : (p.cls === 'P' ? 1 : (p.cls === 'R' || p.cls === 'B' || p.cls === 'N' ? 2 : 0)); }
  function giftIdx(s, ref) {
    if (ref == null) return -1;
    if (typeof ref === 'number') return ref;
    const i = String(ref).indexOf('-') > 0 ? findId(s, ref) : I(s, ref);
    return i;
  }
  /** squares of `side`'s pieces that may take gift `key` ('sword1' | 'shield1' → pawns, 'sword2' | 'shield2' → R / B / N) */
  function giftTargets(state, side, key) {
    const want = key === 'sword1' || key === 'shield1' ? 1 : (key === 'sword2' || key === 'shield2' ? 2 : 0), out = [];
    if (!want) return out;
    state.board.forEach(function (p, i) { if (p && p.side === side && giftCat(p) === want) out.push(S(state, i)); });
    return out;
  }
  /** {ok, errors:[{key, code}]} — each of the four keys names one of the side's pieces (piece id or square) of the right
   *  category; never Q / K; codes: 'missing' | 'noPiece' | 'enemy' | 'category' | 'v1' | 'given' */
  function giftsValid(state, side, gifts) {
    const errors = [];
    if (!v2(state)) errors.push({ key: null, code: 'v1' });
    else if (state.gifts && state.gifts[side]) errors.push({ key: null, code: 'given' });
    gifts = gifts || {};
    GIFT_KEYS.forEach(function (k) {
      const ref = gifts[k];
      if (ref == null || ref === '') { errors.push({ key: k, code: 'missing' }); return; }
      const i = giftIdx(state, ref), p = i >= 0 ? state.board[i] : null;
      if (!p) { errors.push({ key: k, code: 'noPiece' }); return; }
      if (p.side !== side) { errors.push({ key: k, code: 'enemy' }); return; }
      if (giftCat(p) !== (k === 'sword1' || k === 'shield1' ? 1 : 2)) errors.push({ key: k, code: 'category' });
    });
    return { ok: !errors.length, errors };
  }
  /** pure: the state with `side`'s gifts placed (sword = +1 rank without fame, shield = +1 armour pip); throws if invalid.
   *  state.gifts[side] = {sword1, shield1, sword2, shield2} as piece ids. Emits nothing (the UI shows its own screen). */
  function applyGifts(state, side, gifts) {
    const v = giftsValid(state, side, gifts);
    if (!v.ok) fail('bad gifts (' + v.errors.map(function (e) { return (e.key || '') + ':' + e.code; }).join(', ') + ')');
    const s = clone(state);
    const rec = placeGifts(s, side, gifts);
    if (s.log) s.log = s.log.concat([{ ply: s.ply, round: s.round, side, kind: 'info', text: armyName(s.players[side].army) + ' gifts: sword ' + rec.sword1 + ', ' + rec.sword2 + ' · shield ' + rec.shield1 + ', ' + rec.shield2 + '.' }]);
    return s;
  }
  function placeGifts(s, side, gifts) {
    const rec = {};
    GIFT_KEYS.forEach(function (k) {
      const i = giftIdx(s, gifts[k]), p = s.board[i];
      rec[k] = p.id;
      if (k[1] === 'w') p.sword = 1;
      else { p.shield = 1; p.pips = Math.min(C2.PIP_MAX, (p.pips || 0) + 1); }
    });
    s.gifts = { p1: s.gifts.p1, p2: s.gifts.p2 };
    s.gifts[side] = rec;
    return rec;
  }
  /** a sensible placement (the AI side, §5): sword on a central pawn and a knight, shield on another central pawn and a
   *  rook (bishop / knight if no rook). Seeded: the same seed → the same gifts. Returns piece ids. */
  function autoGifts(state, side, seed) {
    const rnd = RNG.mulberry32(((seed == null ? state.cfg.seed : seed) ^ (side === 'p1' ? 0x61F7 : 0x62F7)) >>> 0), N = state.size;
    const mine = [];
    state.board.forEach(function (p, i) { if (p && p.side === side) mine.push({ p, i, c: i % N, r: Math.floor(i / N) }); });
    const fwd = function (x) { return side === 'p1' ? x.r : N - 1 - x.r; };
    const centre = function (x) { return -Math.abs(x.c - (N - 1) / 2); };
    const pick = function (list, score) {
      if (!list.length) return null;
      const sc = list.map(function (x) { return score(x) + rnd() * 0.9; });
      let b = 0;
      for (let k = 1; k < list.length; k++) if (sc[k] > sc[b]) b = k;
      return list[b];
    };
    const pawns = mine.filter(function (x) { return x.p.cls === 'P'; });
    const s1 = pick(pawns, function (x) { return 2 * fwd(x) + centre(x); });
    const sh1 = pick(pawns.filter(function (x) { return x !== s1; }), function (x) { return centre(x) * 1.5; }) || s1;
    const kn = mine.filter(function (x) { return x.p.cls === 'N'; }), cat2 = mine.filter(function (x) { return giftCat(x.p) === 2; });
    const s2 = pick(kn.length ? kn : cat2, function (x) { return fwd(x) + 0.3 * centre(x); });
    const rooks = mine.filter(function (x) { return x.p.cls === 'R' && x !== s2; });
    const sh2 = pick(rooks.length ? rooks : cat2.filter(function (x) { return x !== s2; }), function (x) { return 0.2 * centre(x); }) || s2;
    return { sword1: s1 ? s1.p.id : null, shield1: sh1 ? sh1.p.id : null, sword2: s2 ? s2.p.id : null, shield2: sh2 ? sh2.p.id : null };
  }
  /** the «Random» button (§5): every gift on a uniformly random piece of its category (seeded). Returns piece ids. */
  function randomGifts(state, side, seed) {
    const rnd = RNG.mulberry32(((seed == null ? state.cfg.seed : seed) ^ 0x7A11D) >>> 0), out = {};
    GIFT_KEYS.forEach(function (k) {
      const sq = giftTargets(state, side, k);
      out[k] = sq.length ? state.board[I(state, sq[Math.floor(rnd() * sq.length)])].id : null;
    });
    return out;
  }
  /** §6: both Kings throw a d20 (seeded); higher moves first, a tie is thrown again.
   *  → {p1, p2 (the deciding faces), first, rolls:[[p1, p2], …]} */
  function firstRoll(seed) {
    const sd = (seed == null ? 1 : seed) >>> 0, rolls = [];
    for (let k = 0; k < 64; k++) {
      const a = RNG.d20(sd ^ 0x4B1A6, k, 0), b = RNG.d20(sd ^ 0x4B1A6, k, 1);
      rolls.push([a, b]);
      if (a !== b) return { p1: a, p2: b, first: a > b ? 'p1' : 'p2', rolls };
    }
    return { p1: 20, p2: 1, first: 'p1', rolls };       // unreachable in practice (64 ties in a row)
  }

  // ================================================================ V3 "Brawl" (docs/V3-mechanics.md); identifiers use m3
  /* cfg.mech 'v3' on the two-dice tier. State: s.m3 (phase clock, events, zones, promo), P.m3 (gold, reserves, spell, skills),
     p.m3 (wins, rank, statuses, recovery). Every random choice is seeded: dice through RNG.d20(seed, ply, dieK) and the
     world (event deck, tiles, bolts, historic order) through m3rnd (seed, s.m3.rk). Board squares in s.m3 are indices; the
     public helpers (E.m3.*) and events speak in square names. */
  const CM = D.COMBAT_M3;
  const M3_CLS_SKILL = { P: 'spear', N: 'charge', B: 'volley', R: 'ram', K: 'banner' };
  const M3_ZONE = { storm: 1, fog: 2, tsunami: 4 };   // round 4: no Downpour (rain) and no Earthquake          // cell flags: 1 mired · 2 fog · 4 water · 8 telegraph · 16 crack
  function m3Val(p) { return (CM.VALUE[p.cls] || 0) + CM.RANK_VAL * ((p.m3 && p.m3.rank) || 0); }
  function m3MaxHp(p) {
    if (p.tower) return (D.SIEGE_V6 && D.SIEGE_V6.TOWER && D.SIEGE_V6.TOWER.hp) || 4;     // V6 Siege: a tower keeps its own HP, never a Legend's
    return p.cls === 'K' ? CM.KING.hp : ((p.m3 && p.m3.rank >= 4) ? CM.LEGEND_HP : CM.HP);
  }
  /** round 4 (owner): a piece wounded by a blow or a spell sits out its side's next turn (💫 dazed); the King never does.
   *  p.m3.dz = the ply of that turn (wounded on its own turn: two plies on, else the next ply). Events never daze. */
  const M3_NODAZE = { storm: 1, quake: 1, gale: 1, wx: 1 };
  function m3Daze(s, p, source) {
    if (!CM.DAZE || !p || !p.m3 || p.npc || p.cls === 'K' || p.hp <= 0 || M3_NODAZE[source]) return;
    p.m3.dz = s.ply + (p.side === s.turn ? 2 : 1);
  }
  function m3Dazed(s, p) { if (s.cfg.rt) return false; return !!CM.DAZE && !!p && !!p.m3 && p.cls !== 'K' && p.m3.dz === s.ply && s.m3.lifted !== p.side; }
  function initM3Piece(p, x) {
    const w = x.wins || 0;
    p.m3 = { wins: w, rank: Math.min(CM.RANK_MAX, w), promoted: !!x.promoted3, rec: null,
      st: { stun: false, bound: false, curse: false }, noRecruit: { p1: false, p2: false }, hist: null, reserve: !!x.reserve,
      promoDue: false, banner: false, dz: null };
    if (p.cls !== 'K' && p.m3.rank >= 4) { p.maxHp = CM.LEGEND_HP; if (x.hp == null) p.hp = p.maxHp; }
    if (p.cls !== 'K' && p.m3.rank >= CM.BOUNTY.rank) p.fame = true;     // round 5: a set-up veteran already wears the bounty
  }
  function cloneM3p(m) {
    const o = { wins: m.wins, rank: m.rank, promoted: m.promoted, rec: m.rec,
      st: { stun: m.st.stun, bound: m.st.bound, curse: m.st.curse }, noRecruit: { p1: m.noRecruit.p1, p2: m.noRecruit.p2 }, hist: m.hist,
      reserve: m.reserve, promoDue: m.promoDue, banner: m.banner, dz: m.dz == null ? null : m.dz };
    if (m.rtSuper) o.rtSuper = true;               // V5 real time: a Super card armed on this piece
    return o;
  }
  function newM3Player() {
    return { gold: 0, slots: CM.SLOTS, recruits: 0, spell: 0, castPly: -1, skills: { P: true, N: true, B: true, R: true, K: true },
      turns: 0, bounty: 0, drops: 0, casts: 0, supers: 0 };
  }
  function newM3State(s) {
    return { t: 0, phase: 'chess', recruitOn: false, minute: 0, slot: 0, deck: [], deckN: 0, lastKind: null, wx: 0, zones: [], pending: null,
      promo: null, rk: 0, zseq: 0, hist: {}, lifted: null, crack: null, cell: new Array(s.size * s.size).fill(0), wat: null, fired: [], stamped: false,
      npcK: 0, npcN: 0 };
  }
  function cloneM3s(m) {
    const o = Object.assign({}, m);
    o.deck = m.deck.slice(); o.zones = m.zones.map(function (z) { return Object.assign({}, z); });
    o.pending = m.pending ? Object.assign({}, m.pending) : null; o.promo = m.promo ? Object.assign({}, m.promo) : null;
    o.hist = Object.assign({}, m.hist); o.fired = m.fired.slice();
    return o;                             // cell / wat / crack / tile arrays are never mutated in place (rebuilt instead)
  }
  /** seeded [0, 1) for the world (deck, tiles, bolts): independent of the dice stream */
  function m3rnd(s) { s.m3.rk++; return RNG.hash32((s.cfg.seed ^ 0x3B3B3B) >>> 0, s.m3.rk, 0x6D33) / 4294967296; }
  function m3Shuffle(s, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(m3rnd(s) * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function m3Cells(s) {
    const M = s.m3, n = s.size * s.size, cell = new Array(n).fill(0);
    let water = false;
    M.zones.forEach(function (z) { const f = M3_ZONE[z.kind] || 0; if (f === 4) water = true; z.tiles.forEach(function (t) { cell[t] |= f; }); });
    if (M.pending) M.pending.tiles.forEach(function (t) { cell[t] |= 8; });
    if (M.crack) M.crack.tiles.forEach(function (t) { cell[t] |= 16; });
    M.cell = cell;
    if (water) { const T = terrain(s), w = new Array(n); for (let i = 0; i < n; i++) w[i] = T.water[i] || !!(cell[i] & 4); M.wat = w; }
    else M.wat = null;
  }
  function m3Mired(s, i) { const p = s.board[i]; return !!p && p.cls !== 'K' && !!(s.m3.cell[i] & 1) && s.m3.lifted !== p.side; }
  function m3Fog(s, i) { return !!(s.m3.cell[i] & 2); }
  function m3InWater(s, i) { const p = s.board[i]; return !!p && p.cls !== 'K' && !!(s.m3.cell[i] & 4) && s.m3.lifted !== p.side; }
  function m3Queens(s, side) { let n = 0; for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && p.side === side && p.cls === 'Q') n++; } return n; }
  function m3PromoCls(s, side) { return m3Queens(s, side) >= CM.QUEEN_CAP ? 'R' : 'Q'; }
  /** "in check" for V3 (drops, spells, the Hurricane): an enemy piece has a legal attack on the King now (statuses honoured) */
  function m3InCheck(s, side) {
    const k = kingIdx(s, side);
    if (k < 0 || !strikes(s, k, other(side), -1)) return false;
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (!p || p.side === side) continue;
      const ms = moveGen(s, i, false);
      for (let j = 0; j < ms.length; j++) if (ms[j].type === 'attack' && ms[j].to === k) return true;
    }
    return false;
  }
  function m3Gold(s, side, n, reason, env) {
    const P = s.players[side].m3, g0 = P.gold, v = Math.min(CM.GOLD.cap, Math.max(0, g0 + n));
    P.gold = v;
    env.ev.push({ t: 'm3gold', side, delta: v - g0, value: v, reason, lost: Math.max(0, g0 + n - v) });
    return v - g0;
  }
  /** V3 round 3: the match schedule for a clock of T ms (CM.SCHED is the 3:00 table; longer clocks keep the 0:30 opening and
   *  stretch the rest). ms / ply columns: brawl, recruit, mayhem, end; slotMs(k) = event slot k; tickMs(k) = grant k (1 Brawl,
   *  2 Mayhem, then every `tick`); plyOf(ms) = the ply column of any mark (CM.SCHED.plyMs per ply) */
  const M3SC = {};
  function m3SchedT(T) {
    const C = CM.SCHED;
    T = Math.max(C.open * 2, Math.round(+T) || C.ms);
    if (M3SC[T]) return M3SC[T];
    const f = (T - C.open) / ((C.base || C.ms) - C.open), R = Math.round;
    const ms = { total: T, brawl: C.open, recruit: R(C.open + C.recruit * f), mayhem: R(C.open + C.mayhem * f), slot: R(C.slot * f), tick: R(C.tick * f) };
    const plyOf = function (x) { return Math.max(1, Math.round(x / C.plyMs)); };
    const o = { T, f, ms, plyOf,
      ply: { brawl: plyOf(ms.brawl), recruit: plyOf(ms.recruit), mayhem: plyOf(ms.mayhem), end: plyOf(T), slot: plyOf(ms.slot), tick: plyOf(ms.tick) },
      slotMs: function (k) { return ms.mayhem + ms.slot * k; },
      tickMs: function (k) { return k <= 1 ? ms.brawl : ms.mayhem + ms.tick * (k - 2); },
      // panel round: NPC marks NPC.at / NPC.leave are written for the 4:00 table and scale with the clock
      npcAt: function (k) { const A = CM.NPC.at; return A ? (k < A.length ? R(A[k] * T / C.ms) : Infinity) : ms.mayhem + (k + 1) * CM.NPC.every; },
      npcLeave: CM.NPC.leave ? R(CM.NPC.leave * T / C.ms) : Infinity };
    M3SC[T] = o;
    return o;
  }
  function m3Sched(s) { return m3SchedT(s.cfg.clock && s.cfg.clock.ms); }
  /** a schedule mark (ms) is due: the clock column (live, stamped matches: only it), else the ply column */
  function m3Due(s, ms) { if (s.m3.stamped) return s.m3.t >= ms; return (!!s.cfg.clock && s.m3.t >= ms) || s.ply >= m3Sched(s).plyOf(ms); }

  // ---- phases, minute marks, the event schedule (§1)
  function m3Boundary(s, env) {
    const M = s.m3;
    let dirty = false;
    for (let k = M.zones.length - 1; k >= 0; k--) {
      const z = M.zones[k];
      z.left--;
      if (z.left <= 0) { M.zones.splice(k, 1); dirty = true; env.ev.push({ t: 'm3wxEnd', id: z.id, kind: z.kind, tiles: z.tiles.map(function (i) { return S(s, i); }) }); }
    }
    if (M.crack && s.ply >= M.crack.until) { M.crack = null; dirty = true; }
    if (dirty) m3Cells(s);
    if (M.pending && s.ply >= M.pending.landsAt) m3Land(s, env);
    const SC = m3Sched(s);
    if (CM.NPC.on && M.phase === 'mayhem' && s.ply % 2 === 0 && m3NpcCount(s)) m3NpcAct(s, env);    // round 5: NPCs act after each full round
    for (;;) {                                    // grant ticks are never skipped (several can be due after a long think)
      const k = M.minute + 1;                     // M.minute counts the grant ticks (1 Brawl, 2 Mayhem, then every SC.ms.tick)
      if (k === 2 && !M.recruitOn && m3Due(s, SC.ms.recruit)) { M.recruitOn = true; env.ev.push({ t: 'm3phase', phase: 'recruit' }); }
      if (!m3Due(s, SC.tickMs(k))) break;
      M.minute = k;
      m3Minute(s, k, env);
    }
    if (!M.recruitOn && m3Due(s, SC.ms.recruit)) { M.recruitOn = true; env.ev.push({ t: 'm3phase', phase: 'recruit' }); }
    if (M.phase === 'mayhem' && !M.pending && !CM.WX.off) {      // round 5 (owner): natural events are switched off by WX.off
      let k = M.slot - 1;
      while (m3Due(s, SC.slotMs(k + 1))) k++;
      if (k >= M.slot) {
        for (let j = M.slot; j < k; j++) { M.fired.push({ slot: j, kind: null, ply: s.ply, skipped: 'late' }); env.ev.push({ t: 'm3wxSkip', slot: j, reason: 'late' }); }
        M.slot = k + 1;
        m3Fire(s, k, env);
      }
    }
    if (M.phase === 'mayhem' && CM.NPC && CM.NPC.on && !M.npcLeft) {      // panel round: NPCs drop at NPC.at, all leave at NPC.leave
      if (m3Due(s, SC.npcLeave)) m3NpcLeave(s, env);
      else {
        let k = M.npcK;
        while (SC.npcAt(k) < Infinity && m3Due(s, SC.npcAt(k))) k++;
        if (k > M.npcK) { M.npcK = k; m3NpcSpawn(s, env); }       // late marks collapse into one drop
      }
    }
  }
  function m3Minute(s, k, env) {
    const M = s.m3;
    if (k === 1 || k === 2) {
      M.phase = k === 1 ? 'brawl' : 'mayhem';
      env.ev.push({ t: 'm3phase', phase: M.phase });
      ['p1', 'p2'].forEach(function (x) { s.players[x].m3.skills = { P: true, N: true, B: true, R: true, K: true }; });
      env.ev.push({ t: 'm3skills', phase: M.phase });
      if (CM.KING.armour === (k === 1 ? 'chess' : 'brawl')) m3Unarmour(s, env);     // Royal Armour lasts through that phase only
      logLine(s, env, (k === 1 ? 'BRAWL!' : 'MAYHEM!'), 'info');
    }
    ['p1', 'p2'].forEach(function (x) {
      const P = s.players[x].m3;
      if (CM.SPELL.off || (CM.SPELL.once && P.casts > 0)) return;   // round 5 (owner): spells off by SPELL.off; else one per match        // round 5: one spell per side per match — spent, never granted again
      const lost = P.spell >= CM.SPELL.bank;
      if (!lost) P.spell++;
      env.ev.push({ t: 'm3charge', side: x, lost, value: P.spell });
    });
  }
  /** KING.armour 'chess' / 'brawl': Royal Armour guards the King only until that phase ends (true: all match) */
  function m3Unarmour(s, env) {
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (p && p.cls === 'K' && p.armour) { p.armour = false; env.ev.push({ t: 'm3unarmour', side: p.side, sq: S(s, i) }); }
    }
  }
  function m3Weather(s) {
    const M = s.m3;
    let kind;
    if (!M.wx && CM.WX.first) kind = CM.WX.first;
    else {
      if (!M.deck.length) {
        let d = m3Shuffle(s, CM.WX.deck);
        if (d[0] === M.lastKind && d.length > 1) { const t = d[0]; d[0] = d[1]; d[1] = t; }
        M.deck = d; M.deckN++;
      }
      kind = M.deck.shift();
      if (kind === M.lastKind && M.deck.length) { const nx = M.deck.shift(); M.deck.unshift(kind); kind = nx; }
    }
    M.wx++; M.lastKind = kind;
    return kind;
  }
  function m3Fire(s, k, env) {
    const M = s.m3, kind = m3Weather(s);          // round 4: every slot is weather (the Earthquake is gone)
    const pick = m3Pick(s, kind);
    if (!pick) { M.fired.push({ slot: k, kind, ply: s.ply, skipped: 'noTiles' }); env.ev.push({ t: 'm3wxSkip', slot: k, kind, reason: 'noTiles' }); return; }
    M.pending = { kind, tiles: pick.tiles, dir: pick.dir || null, landsAt: s.ply + CM.TELEGRAPH_PLIES, slot: k };
    M.fired.push({ slot: k, kind, ply: s.ply, a: pick.a, b: pick.b, imb: pick.imb, best: pick.best, fallback: !!pick.fallback });
    m3Cells(s);
    env.ev.push({ t: 'm3wxWarn', kind, slot: k, tiles: pick.tiles.map(function (i) { return S(s, i); }), dir: pick.dir || null, landsAt: M.pending.landsAt });
  }
  // ---- candidate footprints (§8.2, §8.3), 8×8; cached
  const M3C = {};
  function m3Cands(kind) {
    if (M3C[kind]) return M3C[kind];
    const N = 8, out = [], ix = function (c, r) { return r * N + c; }, srt = function (t) { return t.sort(function (x, y) { return x - y; }); };
    if (kind === 'storm' || kind === 'fog') {
      for (let r = 2; r <= 5; r++) for (let c = 1; c <= 6; c++) {
        const t = [];
        for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) t.push(ix(x, y));
        out.push({ tiles: srt(t), centre: ix(c, r) });
      }
    } else if (kind === 'gale') {
      for (let r = 2; r <= 5; r++) ['e', 'w'].forEach(function (dir) { const t = []; for (let c = 0; c < N; c++) t.push(ix(c, r)); out.push({ tiles: t, dir, rank: r }); });
    } else if (kind === 'tsunami') {
      [0, 6].forEach(function (c0) { [1, 2, 3].forEach(function (r0) { const t = []; for (let r = r0; r < r0 + 4; r++) for (let c = c0; c < c0 + 2; c++) t.push(ix(c, r)); out.push({ tiles: srt(t) }); }); });
    }
    out.forEach(function (F, k) {
      F.index = k;
      const set = {};
      F.tiles.forEach(function (t) { set[t] = true; });
      F.sym = F.tiles.every(function (t) { return set[N * N - 1 - t]; });
    });
    M3C[kind] = out;
    return out;
  }
  /** pieces a footprint would change → {a, b, na, nb, imb} (§8.2) */
  function m3Count(s, kind, F) {
    const out = { a: 0, b: 0, na: 0, nb: 0 };
    const add = function (p) { if (p.npc) return; const v = p.cls === 'K' ? CM.VALUE.K + CM.RANK_VAL * (p.m3.rank || 0) : m3Val(p); if (p.side === 'p1') { out.a += v; out.na++; } else { out.b += v; out.nb++; } };
    if (kind === 'gale') m3GalePlan(s, F).forEach(function (mv) { add(s.board[mv[0]]); });
    else F.tiles.forEach(function (t) {
      const p = s.board[t];
      if (!p) return;
      if (p.cls !== 'K') add(p);
    });
    out.imb = Math.abs(out.a - out.b) + 0.5 * Math.abs(out.na - out.nb);
    return out;
  }
  /** the balanced picker (§8.2) → {tiles, dir, a, b, imb, best, index, fallback} or null (the slot is skipped) */
  function m3Pick(s, kind, noRnd) {
    const M = s.m3, cands = m3Cands(kind);
    if (M3_ZONE[kind] && M.zones.length >= CM.MAX_ZONES) return null;
    const ok = [], free = [];
    for (let k = 0; k < cands.length; k++) {
      const F = cands[k];
      if (F.tiles.some(function (t) { return M.cell[t] & 15; })) continue;         // touches an active or telegraphed zone
      const c = m3Count(s, kind, F);
      c.F = F;
      free.push(c);
      if (c.na && c.nb) ok.push(c);
    }
    if (!ok.length) {
      let fb = null;
      free.forEach(function (c) { if (c.F.sym && c.na + c.nb > 0 && (!fb || c.imb < fb.imb)) fb = c; });
      return fb ? { tiles: fb.F.tiles, dir: fb.F.dir || null, a: fb.a, b: fb.b, imb: fb.imb, best: fb.imb, index: fb.F.index, fallback: true } : null;
    }
    let best = Infinity;
    ok.forEach(function (c) { if (c.imb < best) best = c.imb; });
    const pool = ok.filter(function (c) { return c.imb <= best + 1 + 1e-9; })
      .sort(function (x, y) { return (y.a + y.b - x.a - x.b) || (x.F.index - y.F.index); }).slice(0, 5);
    const c = pool[noRnd ? 0 : Math.floor(m3rnd(s) * pool.length)];
    return { tiles: c.F.tiles, dir: c.F.dir || null, a: c.a, b: c.b, imb: c.imb, best, index: c.F.index, fallback: false, pool: pool.length };
  }
  // ---- pushes (Kamikaze, Hurricane): one helper
  function m3Blocked(s, from, to, opt) {
    const N = s.size, p = s.board[from];
    if (to < 0) return true;
    if (s.board[to]) return true;
    if (terrain(s).water[to] || (s.m3.cell[to] & 4)) return true;
    if (opt.pawnBack && p.cls === 'P' && Math.floor(to / N) === (p.side === 'p1' ? 0 : N - 1)) return true;
    return false;
  }
  function m3Step(s, i, dc, dr) {
    const N = s.size, c = i % N + dc, r = Math.floor(i / N) + dr;
    return c < 0 || r < 0 || c >= N || r >= N ? -1 : r * N + c;
  }
  /** Hurricane moves for footprint F on the current board: [[from, to]] in resolution order (skips: occupied, edge, water,
   *  or a push that would put either King in check). Works on a scratch copy; s is untouched. */
  function m3GalePlan(s, F) {
    const dc = F.dir === 'e' ? 1 : -1, N = s.size, r = F.rank;
    const w = cloneState(s, true), out = [];
    const chk0 = { p1: m3InCheck(w, 'p1'), p2: m3InCheck(w, 'p2') };
    for (let k = 0; k < N; k++) {
      const c = dc > 0 ? N - 1 - k : k, i = r * N + c, p = w.board[i];
      if (!p || p.cls === 'K') continue;
      const t = m3Step(w, i, dc, 0);
      if (m3Blocked(w, i, t, {})) continue;
      relocate(w, i, t);
      if ((!chk0.p1 && m3InCheck(w, 'p1')) || (!chk0.p2 && m3InCheck(w, 'p2'))) { relocate(w, t, i); continue; }
      out.push([i, t]);
    }
    return out;
  }
  // ---- landing (§8.3): events never kill, never daze, never pin a piece; Kings are immune
  function m3Chip(s, i, source, env) {
    const p = s.board[i];
    if (!p || p.hp < 2) return 0;
    p.hp -= 1;
    env.ev.push({ t: 'damage', sq: S(s, i), id: p.id, side: p.side, amount: 1, hp: p.hp, source });
    return 1;
  }
  function m3Land(s, env) {
    const M = s.m3, pd = M.pending, hits = [];
    M.pending = null;
    const kind = pd.kind, tiles = pd.tiles;
    if (M3_ZONE[kind]) {
      const z = { id: 'z' + (++M.zseq), kind, tiles, left: CM.ZONE_PLIES, dir: null };
      M.zones.push(z);
      tiles.forEach(function (t) { const p = s.board[t]; if (p && p.cls !== 'K') hits.push({ id: p.id, sq: S(s, t), effect: kind === 'fog' ? 'fog' : (kind === 'tsunami' ? 'water' : 'mired') }); });
      if (kind === 'storm') ['p1', 'p2'].forEach(function (side) {     // one bolt per side: its most valuable non-King piece inside
        let best = [], bv = -1;
        tiles.forEach(function (t) { const p = s.board[t]; if (!p || p.side !== side || p.cls === 'K') return; const v = m3Val(p); if (v > bv + 1e-9) { bv = v; best = [t]; } else if (Math.abs(v - bv) < 1e-9) best.push(t); });
        if (!best.length) return;
        const t = best.length > 1 ? best[Math.floor(m3rnd(s) * best.length)] : best[0], p = s.board[t];
        const dmg = m3Chip(s, t, 'storm', env);
        hits.push({ id: p.id, sq: S(s, t), effect: 'bolt', dmg });
      });
    } else if (kind === 'gale') {
      const F = m3Cands('gale').filter(function (c) { return c.dir === pd.dir && c.tiles[0] === tiles[0]; })[0];
      m3GalePlan(s, F).forEach(function (mv) {
        const p = s.board[mv[0]];
        relocate(s, mv[0], mv[1]);
        if (p.cls === 'P') p.moved = true;
        env.ev.push({ t: 'push', from: S(s, mv[0]), to: S(s, mv[1]), id: p.id, blocked: false, source: 'gale' });
        hits.push({ id: p.id, sq: S(s, mv[1]), from: S(s, mv[0]), effect: 'push' });
      });
    }
    m3Cells(s);
    env.ev.push({ t: 'm3wx', kind, slot: pd.slot, tiles: tiles.map(function (i) { return S(s, i); }), dir: pd.dir || null, hits });
    logLine(s, env, 'The world strikes: ' + kind + '.', 'info');
  }

  // ---- combat (§2): bands per phase, the ±6 cap, the King's blows
  function m3SkillReady(s, a, d) {
    const att = s.board[a], def = s.board[d];
    if (!att || !def || !m3(s)) return null;
    const id = M3_CLS_SKILL[att.cls], P = s.players[att.side].m3;
    if (!id || id === 'spear' || !P.skills[att.cls]) return null;
    if (id === 'charge' && !jumpedOver(s, a, d)) return null;
    if (id === 'volley' && (cheb(s, a, d) < 2 || m3Fog(s, a) || m3Fog(s, d))) return null;
    return id;
  }
  function m3SkillWhy(s, a, d) {
    const att = s.board[a], id = att && M3_CLS_SKILL[att.cls], P = att && s.players[att.side].m3;
    if (!id) return 'none';
    if (id === 'spear') return 'passive';
    if (!P.skills[att.cls]) return 'used';
    if (id === 'charge' && !jumpedOver(s, a, d)) return 'noJump';
    if (id === 'volley' && cheb(s, a, d) < 2) return 'adjacent';
    if (id === 'volley') return 'fog';
    return null;
  }
  /** the V3 context (attack, rob or recruit). opts = {kind, super, skill2} */
  /** V6 Siege: the towers of `side` still standing */
  function towersUp(s, side) { let n = 0; for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && p.tower && p.side === side) n++; } return n; }
  function combatCtx3(s, a, d, opts) {
    opts = opts || {};
    const att = s.board[a], def = s.board[d], kind = opts.kind || 'attack';
    const ctx = {
      state: s, att, def, a, d, from: S(s, a), to: S(s, d), side: att.side, strike: null, sfx: null, skill: null, shot: false, flags: {},
      breakdown: [], v4: true, m3: null, special: null, power: false, sup: null, ichigeki: false, noRiposte: true, critFrom: 20,
      nwReady: false, ranged: false, sk2: null, spear: false, kind
    };
    const atkL = [], defL = [];
    const A = function (label, v, k) { if (v) atkL.push({ label, value: v, kind: k }); };
    const Dn = function (label, v, k) { if (v) defL.push({ label, value: v, kind: k }); };
    let heavy = false, volley = false, sup = false;
    if (kind === 'attack') {
      const want = opts.skill2 === true ? M3_CLS_SKILL[att.cls] : opts.skill2;
      const ready = want && s.cfg.rt ? (want === 'volley' && att.cls === 'B' && cheb(s, a, d) >= 2 ? 'volley' : null) : (want ? m3SkillReady(s, a, d) : null);
      if (want && ready === want) {
        ctx.sk2 = ready;
        if (ready === 'volley') volley = true;
        if (ready === 'ram') heavy = true;
      }
      if (opts.super) { sup = true; heavy = true; }
    }
    if (!att.tower) A('Rank', Math.min(CM.RANK_ATK_MAX, (att.m3 && att.m3.rank) || 0), 'rank');   // V6 Siege: a tower never ranks
    if (def.cls === 'K' && cornered(s, d)) A('Cornered', CM.CORNERED, 'cornered');
    if (ctx.sk2 === 'charge') A('Charge', CM.SKILL.charge, 'charge');
    if (sup) A('Super', CM.ELIXIR.superAtk, 'super');
    if (def.fame && def.cls !== 'K') A('Bounty', CM.BOUNTY.atk, 'fame');       // round 5: V2's bounty hunt — +2 on a named veteran
    if (att.npc && CM.NPC.atk) A('Wild', CM.NPC.atk, 'npc');                  // round 5: a neutral NPC strikes wild
    if (m3Mired(s, a)) A('Mired', CM.WX.mired, 'mired');
    if (m3Fog(s, a) || m3Fog(s, d)) A('Fog', CM.WX.fog, 'fog');
    if (def.m3 && def.m3.rank >= 5 && !def.tower) Dn('Hero', CM.HISTORIC_DEF, 'rank');
    if (def.cls === 'P' && s.players[def.side].m3.skills.P) {
      const nb = NB(s, d);
      for (let j = 0; j < nb.length; j++) { const q = s.board[nb[j]]; if (q && q !== def && q.side === def.side && q.cls === 'P') { ctx.spear = true; break; } }
      if (ctx.spear) Dn('Spear wall', CM.SKILL.spear, 'spear');
    }
    if (def.m3 && def.m3.banner) Dn('Banner', CM.SKILL.banner, 'banner');
    if (m3Mired(s, d)) Dn('Mired', CM.WX.mired, 'mired');
    if (def.m3 && def.m3.st.bound && s.m3.lifted !== def.side) Dn('Bound', CM.SPELL.bindDef, 'bound');
    if (def.m3 && def.m3.st.curse && s.m3.lifted !== def.side) Dn('Cursed', CM.SPELL.curseDef, 'curse');
    if (s.cfg.rt && s.m3.rtBuff && kind === 'attack') {     // V5 real time: the order cards (rt.js writes s.m3.rtBuff before each apply)
      const R5 = D.RT_V5.BUFF, ba = s.m3.rtBuff[att.side], bd = s.m3.rtBuff[def.side];
      if (ba && ba.charge && att.cls === 'P') A('Charge', R5.chargeAtk, 'rtCharge');
      if (ba && ba.hunt && ba.hunt === def.id) A('Hunt', R5.huntAtk, 'rtHunt');
      if (bd && bd.wall) {
        const k = kingIdx(s, def.side);
        if (k >= 0 && (k === d || cheb(s, k, d) === 1)) Dn('Wall', R5.wallDef, 'rtWall');
      }
      const KG = D.RT_V5.KING;
      if (def.cls === 'K' && KG && KG.guardDef && !(s.cfg.rt.siege && D.SIEGE_V6 && D.SIEGE_V6.KING.guard === false)) {   // the royal guard: +guardDef per own piece next to the King
        const nb = NB(s, d); let n = 0;
        for (let j = 0; j < nb.length; j++) { const q = s.board[nb[j]]; if (q && q !== def && q.side === def.side && !q.npc) n++; }
        if (n) Dn('Guard', Math.min(KG.guardMax || 3, n) * KG.guardDef, 'rtGuard');
      }
    }
    if (s.cfg.rt && s.cfg.rt.siege && kind === 'attack') {   // V6 Siege: the tower's +2, its defence (0 at start), the keep
      const TW = (D.SIEGE_V6 && D.SIEGE_V6.TOWER) || { atk: 2, def: 0 };
      if (att.tower) A('Tower', TW.atk, 'sgTower');
      if (def.tower && TW.def) Dn('Tower', TW.def, 'sgTowerDef');
      if (def.cls === 'K' && towersUp(s, def.side) > 0) Dn('Keep', (D.SIEGE_V6 && D.SIEGE_V6.KING.keepDef) || 2, 'sgKeep');
    }
    let am = 0, dm = 0;
    for (let k = 0; k < atkL.length; k++) am += atkL[k].value;
    for (let k = 0; k < defL.length; k++) dm += defL[k].value;
    const raw = am - dm, mod = U.clamp(raw, -CM.CAP, CM.CAP);
    if (mod !== raw) { atkL.push({ label: 'Cap', value: mod - raw, kind: 'cap' }); am += mod - raw; }
    ctx.atkLines = atkL; ctx.defLines = defL; ctx.atkMod = am; ctx.defMod = dm;
    ctx.breakdown = atkL.concat(defL.map(function (l) { return { label: l.label, value: -l.value, kind: l.kind }; }));
    ctx.mod = mod; ctx.rawMod = raw;
    ctx.ranged = volley || !!(att.tower && s.cfg.rt && s.cfg.rt.siege);   // V6: a tower shot is ranged (it stays on its square)
    ctx.m3 = { ko: (att.npc && CM.NPC.ko != null ? CM.NPC.ko : (s.m3.phase === 'chess' ? CM.KO.chess : CM.KO.brawl)) + (volley ? CM.VOLLEY_KO : 0), heavy, volley, sup, kind, phase: s.m3.phase,
      kb: s.m3.phase === 'mayhem' && CM.KING.mayhemBlow ? CM.KING.mayhemBlow : CM.KING.blow };
    if (m4(s) && kind === 'attack') { ctx.m4 = m4Wheels(s, att, def); ctx.spear = false; ctx.sk2 = null; }
    ctx.add = function () {};
    return ctx;
  }
  // ---- V4 "Wheels": sectors, the matrix, the exact table (rows over sector pairs, rep = the sectors' mid stops)
  const CM4 = D.COMBAT_M4;
  const M4_RES_BAND = { ko: 'crit', wound: 'graze', counter: 'backfire', miss: 'miss', blocked: 'miss' };
  function m4Lay(w) {
    let tot = 0;
    const out = Object.keys(w).filter(function (k) { return w[k] > 0; }).map(function (k) { const o = { id: k, w: w[k], from: tot }; tot += w[k]; return o; });
    out.forEach(function (o) { o.to = o.from + o.w; o.f0 = o.from / tot; o.f1 = o.to / tot; o.mid = (o.f0 + o.f1) / 2; });
    return { list: out, total: tot };
  }
  /** the two wheels of a V4 attack: attack types (rank grows Crush / Feint; Special with a full elixir after the chess
   *  minute) and defence types (a wounded defender stands more Open) */
  function m4Wheels(s, att, def) {
    const r = att.tower ? 0 : Math.min(CM4.RANK_MAX, (att.m3 && att.m3.rank) || 0) * CM4.RANK, P = s.players[att.side];
    const aw = { crush: CM4.ATK.crush + r, slash: CM4.ATK.slash, feint: CM4.ATK.feint + r };
    if (P && !att.npc && s.m3 && s.m3.phase !== 'chess' && (P.elixir || 0) >= CM.ELIXIR.cost) aw.special = CM4.SPECIAL;
    const dw = Object.assign({}, CM4.DEF);
    if (def.hp < def.maxHp) dw.open += CM4.WOUNDED_OPEN;
    return { att: m4Lay(aw), def: m4Lay(dw) };
  }
  function m4At(wheel, f) {
    f = ((+f || 0) % 1 + 1) % 1;
    const L = wheel.list;
    for (let i = 0; i < L.length; i++) if (f < L[i].f1) return L[i];
    return L[L.length - 1];
  }
  function m4Table(ctx) {
    const att = ctx.att, def = ctx.def, W = ctx.m4, key = 'm4|' + att.cls + att.hp + (att.armour ? 'a' : '') + (att.tower ? 't' : '') + '|' + def.cls + def.hp + (def.armour ? 'a' : '') + (def.tower ? 't' : '') +
      '|' + W.att.list.map(function (x) { return x.id[0] + x.w; }).join('') + '|' + W.def.list.map(function (x) { return x.id[0] + x.w; }).join('');
    let t = T4 && T4.get(key);
    if (t) return t;
    const den = W.att.total * W.def.total, counts = { backfire: 0, miss: 0, graze: 0, hit: 0, heavy: 0, crit: 0 }, kc = { ko: 0, wound: 0, none: 0, backfire: 0 };
    const rows = [], byKey = {}, m3c = { ko: ctx.m3.ko, heavy: false, volley: false, sup: false, kb: ctx.m3.kb };
    let eD = 0, eA = 0, bleed = 0, ad = 0;
    W.att.list.forEach(function (A) {
      W.def.list.forEach(function (Dd) {
        const res = CM4.MATRIX[A.id][Dd.id], band = M4_RES_BAND[res], n = A.w * Dd.w;
        const o = outcome3({ att, def, m3: m3c }, band), hd = simHp4(def, o.dmgDef, o.destroy), ha = simHp4(att, o.dmgAtt, false);
        const kind = hd.hp <= 0 ? 'ko' : (o.band === 'backfire' ? 'backfire' : (hd.hp < def.hp || hd.crack ? 'wound' : 'none'));
        counts[o.band] += n; kc[kind] += n; eD += n * (def.hp - hd.hp); eA += n * (att.hp - ha.hp);
        if (ha.hp < att.hp) bleed += n;
        if (ha.hp <= 0) ad += n;
        const rk = hd.hp + '|' + (hd.armour ? 1 : 0) + '|' + ha.hp + '|' + (ha.armour ? 1 : 0);
        let row = byKey[rk];
        if (!row) { row = byKey[rk] = { n: 0, p: 0, den, kind, bands: {}, defHp: hd.hp, defArmour: hd.armour, attHp: ha.hp, attArmour: ha.armour, rep: [A.mid, Dd.mid] }; rows.push(row); }
        row.n += n; row.bands[o.band] = (row.bands[o.band] || 0) + n;
      });
    });
    rows.sort(function (x, y) { return y.n - x.n; });
    rows.forEach(function (r) { r.p = r.n / den; Object.freeze(r.bands); Object.freeze(r.rep); Object.freeze(r); });
    const kmax = Object.keys(kc).sort(function (x, y) { return kc[y] - kc[x]; })[0];
    t = { key, off: 0, den, counts, kc, eDmg: eD / den, eDmgAtt: eA / den, bleed: bleed / den, attDeath: ad / den,
      bandGrid: new Array(401).join(C4.CHAR.miss || 'm'), kindGrid: new Array(401).join(C4.KCHAR[kmax] || 'n'), rows: Object.freeze(rows), byDiff: null, reroll: false, rr: null, m4: true };
    if (T4) { if (T4.size > 20000) T4.clear(); T4.set(key, t); }
    return t;
  }
  /** a V4 battle's two stops: act.wheel {a, d} (the UI's taps, kept in the action for replays), else outcomes() reps via
   *  env.faces, else seeded — always deterministic */
  function m4Spin(s, ctx, act, env) {
    const W = ctx.m4, fq = env.faces && env.faces.length >= 2 ? env.faces : null;
    let a, d;
    if (act.wheel && act.wheel.a != null && act.wheel.d != null) { a = +act.wheel.a; d = +act.wheel.d; }
    else if (fq) { a = fq.shift(); d = fq.shift(); }
    else { a = RNG.hash32((s.cfg.seed ^ 0x4D4D4D) >>> 0, s.ply, s.dieK) / 4294967296; d = RNG.hash32((s.cfg.seed ^ 0x4D4D4D) >>> 0, s.ply, s.dieK + 1) / 4294967296; }
    a = ((a % 1) + 1) % 1; d = ((d % 1) + 1) % 1;
    s.dieK += 2; s.lastRollPly = s.ply;
    const A = m4At(W.att, a), Dd = m4At(W.def, d), res = CM4.MATRIX[A.id][Dd.id];
    return { a, d, atk: A.id, dfn: Dd.id, res, band: M4_RES_BAND[res],
      wheels: { att: W.att.list.map(function (x) { return { id: x.id, w: x.w }; }), def: W.def.list.map(function (x) { return { id: x.id, w: x.w }; }) } };
  }
  function bandOf3(m, margin) {
    return margin <= CM.BF ? 'backfire' : (margin <= CM.MISS ? 'miss' : (margin < m.ko ? 'graze' : 'crit'));
  }
  /** graze = 1 · crit = K.O. · heavy (Ram / super): a landed blow K.Os · no backfire for Volley / super · the King is like
   *  everyone (KING.like; the old cap — every landed blow 1, Ram / super 2 — when like is off) */
  function outcome3(oc, raw) {
    const m = oc.m3, o = { raw, band: raw, dmgDef: 0, dmgAtt: 0, destroy: false };
    if (o.band === 'backfire' && (m.volley || m.sup || (oc.att && oc.att.tower))) o.band = 'miss';
    if (o.band === 'miss') return o;
    if (o.band === 'backfire') { o.dmgAtt = 1; return o; }
    if (oc.def.tower) o.dmgDef = (D.SIEGE_V6 && D.SIEGE_V6.TOWER && D.SIEGE_V6.TOWER.blow) || 1;     // V6 Siege: a tower loses 1 per landed blow
    else if (oc.def.cls === 'K' && !CM.KING.like) o.dmgDef = m.heavy ? Math.max(CM.KING.heavyBlow, m.kb || 0) : (m.kb || CM.KING.blow);
    else if (o.band === 'crit' || m.heavy) o.destroy = true;
    else o.dmgDef = 1;
    return o;
  }
  /** exact counts of the 400 face pairs for a rob / recruit roll at modifier `mod` → {ok, backfire, fail} */
  function m3MinorCounts(mod, need, bfLine) {
    let ok = 0, bf = 0;
    const B = bfLine == null ? CM.BF : bfLine;
    for (let k = -19; k <= 19; k++) { const n = 20 - Math.abs(k), m = k + mod; if (m >= need) ok += n; else if (m <= B) bf += n; }
    return { ok, backfire: bf, fail: 400 - ok - bf };
  }
  function m3RecruitNeed(s, a, d) {
    const att = s.board[a], def = s.board[d], R = CM.RECRUIT;
    let need = R[def.cls] + R.rank * (def.m3.rank || 0);
    const lines = [{ label: D.CLASSES[def.cls].name, value: R[def.cls], kind: 'base' }];
    if (def.m3.rank) lines.push({ label: 'Rank', value: R.rank * def.m3.rank, kind: 'rank' });
    if (def.hp < def.maxHp) { need += R.wounded; lines.push({ label: 'Wounded', value: R.wounded, kind: 'wounded' }); }
    const k = kingIdx(s, att.side);
    if (k >= 0 && cheb(s, k, a) === 1) { need += R.king; lines.push({ label: 'Royal promise', value: R.king, kind: 'king' }); }
    return { need, lines };
  }
  /** the backfire line of a recruit (RECRUIT.bf: "caught bribing") */
  function m3MinorBf() { return CM.RECRUIT.bf != null ? CM.RECRUIT.bf : CM.BF; }
  /** round 5: coins come only from kills — the purse of killing `v` (a copy of the victim): KILL[cls] + rank, a named veteran's
   *  bounty (rank × BOUNTY.mult) on top; a neutral NPC pays its own purse (NPC[kind].gold) */
  function m3BountyGold(v) { return v && v.fame && v.cls !== 'K' ? ((v.m3 && v.m3.rank) || 0) * CM.BOUNTY.mult : 0; }
  function m3KillGold(v) {
    if (v.npc) return (CM.NPC[v.npc.kind] || {}).gold || 0;
    return (CM.KILL[v.cls] || 0) + CM.KILL.rank * ((v.m3 && v.m3.rank) || 0) + m3BountyGold(v);
  }
  /** public odds of a recruit (exact): {kind, p, backfire, fail, need, mod, atk, def} */
  function m3MinorOdds(s, a, d, kind) {
    kind = 'recruit';
    const ctx = combatCtx3(s, a, d, { kind });
    const need = m3RecruitNeed(s, a, d);
    const c = m3MinorCounts(ctx.mod, need.need, m3MinorBf());
    const cp = function (l) { return { label: l.label, value: l.value, kind: l.kind }; };
    const out = { v: 4, m3: true, kind, p: c.ok / 400, ok: c.ok / 400, backfire: c.backfire / 400, fail: c.fail / 400, counts: c,
      need: need.need, bfLine: m3MinorBf(), needLines: need.lines.map(cp), mod: ctx.mod, rawMod: ctx.rawMod,
      atk: { mod: ctx.atkMod, lines: ctx.atkLines.map(cp) }, def: { mod: ctx.defMod, lines: ctx.defLines.map(cp) }, spear: ctx.spear, den: 400 };
    return out;
  }

  // ---- legality of the V3 actions
  function m3ActorOk(s, i) {
    const p = s.board[i];
    if (!p || p.cls === 'K') return false;
    if (s.m3.lifted === p.side) return true;
    if (p.m3.st.bound || p.m3.st.stun || p.status.stun || m3Dazed(s, p)) return false;
    return !(s.m3.cell[i] & 4);
  }
  /** round 5 (owner): every action that targets a piece follows the actor's real chess capture pattern — a legal attack now */
  function m3Attackable(s, a, d) { return pendingFilter(s, a, moveGen(s, a, false)).some(function (m) { return m.to === d && m.type === 'attack'; }); }
  function m3RecruitWhy(s, a, d) {
    const att = s.board[a], def = s.board[d], side = s.turn;
    if (m4(s)) return 'v4';                              // V4 "Wheels": no dice, so no Recruit roll either
    if (!att || att.side !== side) return 'actor';
    if (!def || def.side === side) return 'target';
    if (s.m3.promo) return 'promo';
    if (att.cls === 'K') return 'king';
    if (CM.RECRUIT.off) return 'off';                   // panel round: Recruit switched off by flag (code kept)
    if (!s.m3.recruitOn) return 'locked';
    if (def.cls === 'K') return 'targetKing';
    if (def.npc) return 'npc';
    if (s.players[side].m3.recruits >= CM.RECRUIT.max) return 'max';
    if (def.m3.noRecruit[side]) return 'tried';
    if (def.cls === 'Q' && m3Queens(s, side) >= CM.QUEEN_CAP) return 'queenCap';
    if (!m3ActorOk(s, a)) return 'status';
    if (!m3Attackable(s, a, d)) return 'range';
    return null;
  }
  function m3OwnHalf(s, side, i) { const r = Math.floor(i / s.size); return side === 'p1' ? r < s.size / 2 : r >= s.size / 2; }
  /** null when a drop of cls on t is legal for side (the side to move), else a reason code */
  function m3DropWhy(s, side, cls, t, inCheck) {
    const P = s.players[side].m3, N = s.size;
    if (s.m3.promo) return 'promo';
    if (s.m3.phase === 'chess') return 'locked';
    if (!CM.PRICE[cls]) return 'cls';
    if (P.slots < 1) return 'slots';
    if (P.gold < CM.PRICE[cls]) return 'gold';
    if (t < 0 || t >= s.board.length) return 'square';
    if (!m3OwnHalf(s, side, t)) return 'half';
    if (s.board[t]) return 'occupied';
    if (terrain(s).water[t] || (s.m3.cell[t] & 15)) return 'event';
    const ek = kingIdx(s, other(side));
    if (ek >= 0 && cheb(s, ek, t) <= 1) return 'king';
    const r = Math.floor(t / N);
    if (cls === 'P' && (r === 0 || r === N - 1)) return 'pawnRank';
    if (inCheck == null) inCheck = m3InCheck(s, side);
    if (inCheck) {
      s.board[t] = { side, cls, id: '_drop', hp: 1, status: { stun: false, pacified: false }, skills: [], m3: { st: {}, rank: 0 } };
      const still = m3InCheck(s, side);
      s.board[t] = null;
      if (still) return 'check';
    }
    return null;
  }
  function m3DropSquares(s, side, cls) {
    const out = [], chk = m3InCheck(s, side);
    for (let t = 0; t < s.board.length; t++) if (!m3DropWhy(s, side, cls, t, chk)) out.push(t);
    return out;
  }
  // ---- spells (§7)
  function m3SpellId(s, side) { const a = s.players[side].army; return CM.SPELL_BY_ARMY[a] || CM.SPELL_BY_ARMY._default; }
  function m3Foot(s, at) {
    const N = s.size, c = at % N, r = (at - c) / N;
    if (at < 0 || c < 1 || r < 1 || c > N - 2 || r > N - 2) return null;
    const t = [];
    for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) t.push(y * N + x);
    return t;
  }
  /** enemies of `side` in the footprint that the spell can change (index list, board order) */
  function m3SpellTargets(s, side, tiles, id) {
    const out = [];
    tiles.forEach(function (t) {
      const p = s.board[t];
      if (!p || p.side === side || p.npc) return;   // round 5: spells never touch the neutral NPCs
      if (p.cls === 'K') return;                     // round 4: a spell never touches the King
      if (CM.SPELL.woundOnly) { if (p.cls !== 'Q' && p.hp >= 2) out.push(t); return; }   // round 7 (owner): wound only, never K / Q
      if (id === 'kamikaze' || id === 'nagapasha') out.push(t);
      else if (id === 'zhugeVolley') { if (p.cls !== 'Q' && p.hp >= 2) out.push(t); }   // wound only, never the Queen
      else if (!p.m3.st.curse) out.push(t);
    });
    return out;
  }
  function m3SetSt(s, i, st, on, env, source) {
    const p = s.board[i];
    if (!p || p.m3.st[st] === on) return;
    p.m3.st[st] = on;
    env.ev.push({ t: 'm3status', sq: S(s, i), id: p.id, side: p.side, st, on, source: source || null });
  }
  /** round 4: a spell wound — 1 damage, never below 1 HP, never the King or the Queen; the piece is dazed (sits out a turn) */
  function m3SpellWound(s, i, env) {
    const p = s.board[i];
    if (!p || p.cls === 'K' || p.cls === 'Q' || p.hp < 2) return 0;
    return wound(s, i, 1, false, 'spell', env);
  }
  /** resolves a spell in place → hits [{id, sq, effect, from?, to?, dmg?, face?}] (round 4: never kills) */
  function m3Cast(s, side, at, env) {
    const id = m3SpellId(s, side), tiles = m3Foot(s, at), N = s.size, hits = [];
    const tg = m3SpellTargets(s, side, tiles, id);
    if (CM.SPELL.woundOnly) {                         // round 7 (owner): every army's spell wounds (1 ❤, never the last), no K / Q
      tg.forEach(function (i) { const p = s.board[i], dmg = m3SpellWound(s, i, env); hits.push({ id: p.id, sq: S(s, i), effect: dmg ? 'wound' : 'none', dmg, killed: false }); });
    } else if (id === 'kamikaze') {
      const opp = other(side), dr = opp === 'p2' ? 1 : -1;
      const order = tg.map(function (i) { return s.board[i].id; });
      /* QA #5: a packed back-rank corner blocked every push, so all six enemies took a slam and the next cast killed them all.
         Only the first CM.SPELL.slams blocked pieces (in resolution order: edge-nearest first) take the 1 damage; the rest are
         jammed in place (stunned, no damage), which keeps the §7 value of "3 stuns + about 1 slam". */
      let slams = CM.SPELL.slams == null ? 99 : CM.SPELL.slams;
      tg.slice().sort(function (x, y) { const rx = Math.floor(x / N), ry = Math.floor(y / N); return (dr > 0 ? ry - rx : rx - ry) || (x - y); })
        .forEach(function (i) {
          const p = s.board[i], to = m3Step(s, i, 0, dr);
          if (m3Blocked(s, i, to, { pawnBack: true })) {
            if (slams <= 0 || p.cls === 'Q' || p.hp < 2) {     // round 4: a slam only wounds (no Queen, no 1-HP piece)
              hits.push({ id: p.id, sq: S(s, i), effect: 'jam' });
              env.ev.push({ t: 'push', from: S(s, i), to: S(s, i), id: p.id, blocked: true, source: 'spell' });
              return;
            }
            slams--;
            const dmg = m3SpellWound(s, i, env);
            hits.push({ id: p.id, sq: S(s, i), effect: 'slam', dmg, killed: false });
            env.ev.push({ t: 'push', from: S(s, i), to: S(s, i), id: p.id, blocked: true, source: 'spell' });
          } else {
            relocate(s, i, to);
            if (p.cls === 'P') p.moved = true;
            hits.push({ id: p.id, sq: S(s, to), from: S(s, i), effect: 'push' });
            env.ev.push({ t: 'push', from: S(s, i), to: S(s, to), id: p.id, blocked: false, source: 'spell' });
          }
        });
      order.forEach(function (pid) { const j = findId(s, pid); if (j >= 0) m3SetSt(s, j, 'stun', true, env, id); });
    } else if (id === 'nagapasha') {
      tg.forEach(function (i) { m3SetSt(s, i, 'bound', true, env, id); hits.push({ id: s.board[i].id, sq: S(s, i), effect: 'bind' }); });
    } else if (id === 'zhugeVolley') {
      const Z = CM.SPELL.zhuge;
      tg.forEach(function (i) {
        const p = s.board[i], f = roll(s, env, { kind: 'zhuge', sq: S(s, i), id: p.id });
        const h = { id: p.id, sq: S(s, i), effect: 'none', face: f };
        if (f >= Z.wound) { h.dmg = m3SpellWound(s, i, env); h.effect = h.dmg ? 'wound' : 'none'; }   // round 4: no K.O. face
        hits.push(h);
      });
    } else {
      tg.forEach(function (i) { m3SetSt(s, i, 'curse', true, env, id); hits.push({ id: s.board[i].id, sq: S(s, i), effect: 'curse' }); });
    }
    return { id, tiles, hits };
  }
  /** round 4: the King Bind is gone (spells never touch the King); kept as a stub for the UI preview */
  function m3SpellKings() { return []; }
  function m3SpellLegal(s, side, at) {
    const tiles = m3Foot(s, at);
    if (!tiles || !m3SpellTargets(s, side, tiles, m3SpellId(s, side)).length) return false;
    const w = cloneState(s, true);
    m3Cast(w, side, at, { ev: [], sim: true });
    return !m3InCheck(w, side);
  }
  function m3SpellCenters(s, side) {
    const out = [];
    for (let i = 0; i < s.board.length; i++) if (m3SpellLegal(s, side, i)) out.push(i);
    return out;
  }

  // ---- growth: wins → rank, bounty, the rank-3 class promotion (§5)
  function m3HistOrder(s, army) {
    const n = CM.HISTORIC_N[army] || 0, a = [];
    for (let k = 0; k < n; k++) a.push(k);
    let h = 0;
    for (let k = 0; k < army.length; k++) h = (Math.imul(h, 31) + army.charCodeAt(k)) >>> 0;
    const rnd = RNG.mulberry32((s.cfg.seed ^ h ^ 0x415) >>> 0);
    return U.shuffle(a, rnd);
  }
  function m3Options(s, p) {
    if (p.tower) return [];                                       // V6 Siege: a tower is never promoted
    if (p.cls === 'P') return ['B', 'N', 'R'];
    if (p.cls === 'B' || p.cls === 'N' || p.cls === 'R') return m3Queens(s, p.side) < CM.QUEEN_CAP ? ['Q', null] : [];
    return [];
  }
  function m3Offer(s, i, env, free) {
    const p = s.board[i], opts = m3Options(s, p);
    if (!opts.length) return false;
    if (p.side !== s.turn) { p.m3.promoDue = true; return false; }
    p.m3.promoDue = false;
    s.m3.promo = { side: p.side, id: p.id, options: opts, free: !!free };
    env.ev.push({ t: 'm3promoOffer', side: p.side, id: p.id, sq: S(s, i), options: opts.slice(), free: !!free });
    return true;
  }
  function m3AddWin(s, i, env) {
    const p = s.board[i];
    if (!p || !p.m3 || p.tower) return;                          // V6 Siege: a tower never ranks up, never promotes, never turns hero
    p.m3.wins++;
    const r0 = p.m3.rank, r = Math.min(CM.RANK_MAX, p.m3.wins);
    if (r <= r0) return;
    p.m3.rank = r;
    env.ev.push({ t: 'm3rank', sq: S(s, i), id: p.id, side: p.side, rank: r, delta: r - r0, wins: p.m3.wins });
    beat(s, env, 'rankUp', { name: pieceName(p), rank: r, sq: S(s, i) });
    if (r >= CM.BOUNTY.rank && !p.fame && p.cls !== 'K' && !p.npc) {      // round 5: V2's bounty hunt — a named veteran
      p.fame = true;
      if (!p.fieldName && !p.persona && !p.name) {
        const names = D.FIELD_NAMES[p.army], P = s.players[p.side];
        if (names) { p.fieldName = names[(P.fieldNameIdx || 0) % names.length]; P.fieldNameIdx = (P.fieldNameIdx || 0) + 1; }
      }
      env.ev.push({ t: 'm3bounty', sq: S(s, i), id: p.id, side: p.side, name: pieceName(p), rank: r, gold: r * CM.BOUNTY.mult });
      beat(s, env, 'legend', { name: pieceName(p), army: armyName(p.army), sq: S(s, i) });
    }
    if (r >= 4 && r0 < 4 && p.cls !== 'K') {
      p.maxHp = CM.LEGEND_HP; heal(s, i, 1, 'legend', env);
      env.ev.push({ t: 'm3legend', sq: S(s, i), id: p.id, name: pieceName(p), hp: p.hp, maxHp: p.maxHp });
    }
    if (r >= 5 && r0 < 5 && CM.HISTORIC_N[p.army]) {
      const used = s.m3.hist[p.army] || 0, ord = m3HistOrder(s, p.army);
      if (used < ord.length) {
        p.m3.hist = ord[used]; s.m3.hist[p.army] = used + 1;
        env.ev.push({ t: 'm3hist', sq: S(s, i), id: p.id, side: p.side, army: p.army, idx: p.m3.hist });
      }
    }
    const pr = p.cls === 'P' ? CM.PROMO_RANK : (CM.QUEEN_RANK || CM.PROMO_RANK);     // pawn → B/N/R at rank 3 · B/N/R → Queen later
    if (r >= pr && r0 < pr && !p.m3.promoted) m3Offer(s, i, env, false);
  }
  /** a kill by the piece `killer` (alive, at index ki) of `victim` (a copy of its state before death): wins + bounty score.
   *  An NPC killer earns nothing; an NPC victim gives a win (its purse is paid by m3KillPay) */
  function m3Killed(s, ki, victim, env) {
    const killer = s.board[ki];
    if (!killer || killer.npc) return;
    const rk = (victim.m3 && victim.m3.rank) || 0;
    if (rk && !victim.npc) s.players[killer.side].m3.bounty += rk;
    m3AddWin(s, ki, env);
  }
  /** round 5: the purse of a kill goes to `side` (never an NPC) — cev.loot drives the battle window's coin flyer; a named
   *  veteran's bounty adds the «Bounty hunter!» ribbon (cev.hunt + an m3hunt event) */
  function m3KillPay(s, side, victim, env, cev, by) {
    if (side !== 'p1' && side !== 'p2') return 0;
    const vx = m4(s) && victim.fame && victim.cls !== 'K' && !victim.npc ? CM4.VET_BOUNTY : 0;   // V4: ⭐ veteran +1 bounty
    const nominal = m3KillGold(victim) + vx, got = nominal > 0 ? m3Gold(s, side, nominal, victim.npc ? 'npc' : 'kill', env) : 0;
    const ev = { t: 'm3loot', side, gold: got, nominal, kill: true, npc: victim.npc ? victim.npc.kind : null, id: victim.id, sq: victim.sq, cls: victim.cls, by: by || null };
    env.ev.push(ev);
    if (cev) cev.loot = { side, gold: got, nominal, kill: true, npc: ev.npc };
    const bg = m3BountyGold(victim) + (m3BountyGold(victim) ? vx : 0);
    if (bg) {
      const h = { t: 'm3hunt', side, id: by || null, victimId: victim.id, name: victim.name || '', rank: victim.m3.rank, gold: bg, sq: victim.sq };
      env.ev.push(h);
      if (cev) cev.hunt = { side, id: by || null, victimId: victim.id, name: h.name, gold: bg };
    }
    return got;
  }
  // ---- neutral NPCs (round 5, owner): Mayhem drops one every NPC.every ms; they act after each full round
  /** an NPC leaves the board (killed by `side`): no capture record, no score */
  function m3NpcGone(s, i, side, env) {
    const p = s.board[i];
    if (!p) return;
    s.board[i] = null;
    env.ev.push({ t: 'death', sq: S(s, i), id: p.id, side: 'npc', cls: p.cls, by: side, wp: 0, source: 'combat', name: pieceName(p), npc: p.npc.kind });
    env.ev.push({ t: 'm3npcGone', sq: S(s, i), id: p.id, kind: p.npc.kind, by: side, name: pieceName(p), say: m3Say(p.npc.kind, 'die') });
    logLine(s, env, pieceName(p) + ' (' + p.npc.kind + ') falls at ' + S(s, i) + '.', 'death');
  }
  /** panel round: at NPC.leave every NPC still on the board walks off (no purse, no score) */
  function m3NpcLeave(s, env) {
    s.m3.npcLeft = true;
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (!p || !p.npc) continue;
      s.board[i] = null;
      env.ev.push({ t: 'm3npcLeave', sq: S(s, i), id: p.id, kind: p.npc.kind, name: pieceName(p) });
      logLine(s, env, pieceName(p) + ' (' + p.npc.kind + ') leaves the field.', 'info');
    }
  }
  function m3NpcCount(s) { let n = 0; for (let i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].npc) n++; return n; }
  /** the drop square: empty, dry, no event cell, not next to a King. V3 round 7 (owner): EQUIDISTANT from both armies — the
   *  empty square minimising |distance to the nearest p1 piece − distance to the nearest p2 piece| (Chebyshev), ties to the
   *  one nearest the board centre, then a seeded pick */
  function m3NpcSquare(s) {
    const N = s.size, k1 = kingIdx(s, 'p1'), k2 = kingIdx(s, 'p2'), A1 = [], A2 = [];
    for (let t = 0; t < s.board.length; t++) { const q = s.board[t]; if (q && !q.npc) (q.side === 'p1' ? A1 : q.side === 'p2' ? A2 : []).push(t); }
    const near = function (arr, t) { let d = Infinity; for (let i = 0; i < arr.length; i++) { const x = cheb(s, arr[i], t); if (x < d) d = x; } return d; };
    let best = [], bk = null;
    for (let t = 0; t < s.board.length; t++) {
      if (s.board[t] || terrain(s).water[t] || (s.m3.cell[t] & 15)) continue;
      if ((k1 >= 0 && cheb(s, k1, t) <= 1) || (k2 >= 0 && cheb(s, k2, t) <= 1)) continue;
      const r = Math.floor(t / N), c = t % N, d1 = near(A1, t), d2 = near(A2, t);
      const gap = d1 === Infinity || d2 === Infinity ? N : Math.abs(d1 - d2), cen = (2 * r - (N - 1)) * (2 * r - (N - 1)) + (2 * c - (N - 1)) * (2 * c - (N - 1));
      const cmp = bk == null ? -1 : (gap - bk[0]) || (cen - bk[1]);
      if (cmp < 0) { best = [t]; bk = [gap, cen]; } else if (cmp === 0) best.push(t);
    }
    return best.length ? best[Math.floor(m3rnd(s) * best.length)] : -1;
  }
  /** round 5 (owner): hiring an NPC — any own piece whose capture pattern reaches it, for NPC[kind].hire coins; guaranteed */
  function m3HireWhy(s, a, d) {
    const att = s.board[a], def = s.board[d], side = s.turn;
    if (!att || att.side !== side) return 'actor';
    if (!def || !def.npc) return 'target';
    if (s.m3.promo) return 'promo';
    if ((s.players[side].m3.gold || 0) < m3HirePrice(def)) return 'gold';
    if (att.cls !== 'K' && !m3ActorOk(s, a)) return 'status';
    if (!m3Attackable(s, a, d)) return 'range';
    return null;
  }
  function m3HirePrice(p) { return p && p.npc ? ((CM.NPC[p.npc.kind] || {}).hire || 6) : 0; }
  function doHire3(s, act, env) {
    const side = s.turn, a = I(s, act.from), d = I(s, act.to);
    const why = a < 0 || d < 0 ? 'square' : m3HireWhy(s, a, d);
    if (why) fail('hire ' + act.from + '→' + act.to + ' is not legal (' + why + ')');
    const p = s.board[d], kind = p.npc.kind, price = m3HirePrice(p), P = s.players[side];
    P.m3.gold -= price;
    p.side = side; p.army = P.army || p.army; p.hired = { kind, range: p.npc.range }; delete p.npc;
    initM3Piece(p, {});
    p.m3.dz = null;
    env.ev.push({ t: 'm3hire', side, from: act.from, to: act.to, id: p.id, kind, gold: price, name: p.name, say: m3Say(kind, 'hire') });
    logLine(s, env, side.toUpperCase() + ' hires ' + pieceName(p) + ' (' + kind + ') for ' + price + ' gold.', 'info');
  }
  function m3Say(kind, what) { const S5 = CM.NPC.SAY && CM.NPC.SAY[kind]; return S5 && S5[what] ? { en: S5[what][0], ru: S5[what][1] } : null; }
  function m3NpcSpawn(s, env) {
    const M = s.m3, NP = CM.NPC;
    if (NP.total && M.npcN >= NP.total) { env.ev.push({ t: 'm3npcSkip', reason: 'total' }); return null; }   // round 5: at most `total` a whole match
    if (m3NpcCount(s) >= NP.max) { env.ev.push({ t: 'm3npcSkip', reason: 'max' }); return null; }
    const t = m3NpcSquare(s);
    if (t < 0) { env.ev.push({ t: 'm3npcSkip', reason: 'noSquare' }); return null; }
    const kind = NP.kinds[Math.floor(m3rnd(s) * NP.kinds.length)], K = NP[kind], names = (NP.NAMES && NP.NAMES[kind]) || [[kind, kind]];
    const nm = names[Math.floor(m3rnd(s) * names.length)];
    M.npcN++;
    const p = makePiece(s, 'npc', 'npc', K.move, S(s, t), { id: 'npc-' + M.npcN, skin: 'npc-' + kind, name: { en: nm[0], ru: nm[1] }, moved: true });
    p.maxHp = K.hp; p.hp = K.hp; p.npc = { kind, range: K.range || 8 };
    s.board[t] = p;
    env.ev.push({ t: 'm3npc', sq: S(s, t), id: p.id, kind, name: { en: nm[0], ru: nm[1] }, hp: p.hp, cls: p.cls, say: m3Say(kind, 'appear') });
    logLine(s, env, 'A neutral ' + kind + ' (' + nm[0] + ') appears at ' + S(s, t) + '.', 'info');
    return p;
  }
  /** an NPC's strike on the piece at d: the normal dice battle (the defender rolls as usual); it never takes a King's last
   *  heart; a kill moves it in; a backfire that kills it pays the defender's side its purse */
  function m3NpcAttack(s, a, d, env) {
    const att = s.board[a], def = s.board[d], from = S(s, a), to = S(s, d);
    const ctx = combatCtx3(s, a, d, {}), t = table4(ctx), od = odds4(ctx, t);
    const fc = m3Faces(s, env), fA = fc[0], fD = fc[1], TA = fA + ctx.atkMod, TD = fD + ctx.defMod, margin = TA - TD;
    const raw = bandOf3(ctx.m3, margin), o = outcome3({ att, def, m3: ctx.m3 }, raw), band = o.band;
    let dmg = o.dmgDef, destroy = o.destroy;
    if (def.cls === 'K' && (destroy || dmg >= def.hp)) { destroy = false; dmg = Math.max(0, def.hp - 1); }   // never the final blow
    const cp = function (l) { return { label: l.label, value: l.value, kind: l.kind }; };
    const attName = pieceName(att), defName = pieceName(def), defHpBefore = def.hp, attHpBefore = att.hp;
    const cev = { t: 'combat', v: 4, npc: att.npc.kind, m3: { phase: s.m3.phase, ko: ctx.m3.ko, super: false, heavy: false, volley: false, mired: false },
      side: 'npc', defSide: def.side, from, to, attId: att.id, defId: def.id, attCls: att.cls, defCls: def.cls,
      faces: [fA, fD], face: fA, totals: { att: TA, def: TD }, margin, mods: { att: ctx.atkMod, def: ctx.defMod },
      lines: { att: ctx.atkLines.map(cp), def: ctx.defLines.map(cp) }, band, rawBand: raw, kind: 'none',
      dmgDef: 0, dmgAtt: 0, killedDef: false, killedAtt: false, armourCrack: null, movedIn: false, ranged: false, table: false,
      special: null, power: false, super: null, superType: null, rerolled: null, volley: null,
      defHpBefore, defMax: def.maxHp, attHpBefore, attMax: att.maxHp, p: od.p, kinds: od.kinds, ko: od.ko,
      mod: ctx.mod, breakdown: od.breakdown, kill: od.ko, hit: od.hit, dmgRolled: destroy ? 'destroy' : dmg, blocked: false,
      strike: null, fate: false, ninetyWinters: false, perk: null, skill2: null, spear: !!ctx.spear, kingSpared: def.cls === 'K' && (o.destroy || o.dmgDef >= def.hp) };
    if (ctx.spear) { s.players[def.side].m3.skills.P = false; env.ev.push({ t: 'skill2', side: def.side, id: 'spear', cls: 'P', pieceId: def.id, passive: true, m3: true }); }
    env.ev.push({ t: 'm3npcAct', kind: att.npc.kind, id: att.id, act: 'attack', from, to, defId: def.id, defSide: def.side, name: attName, say: m3Say(att.npc.kind, 'attack') });
    env.ev.push(cev);
    logLine(s, env, attName + ' (NPC, ' + from + ') attacks ' + defName + ' (' + to + '): ' + fA + ' vs ' + fD + ' → ' + margin + ' ' + band.toUpperCase() + '.', 'combat');
    const victim = { cls: def.cls, m3: { rank: def.m3.rank }, id: def.id, sq: to, fame: !!def.fame, npc: null, name: defName };
    const attV = { cls: att.cls, m3: { rank: 0 }, id: att.id, sq: from, fame: false, npc: att.npc, name: attName };
    cev.dmgDef = wound(s, d, dmg, destroy, 'npc', env, attName);
    cev.dmgAtt = wound(s, a, o.dmgAtt, false, 'combat', env, defName);
    const defDead = def.hp <= 0, attDead = att.hp <= 0;
    cev.killedDef = defDead; cev.killedAtt = attDead;
    cev.kind = defDead ? 'ko' : (band === 'backfire' ? 'backfire' : (cev.dmgDef > 0 ? 'wound' : 'none'));
    if (cev.dmgDef >= 1) def.wounds = (def.wounds || 0) + 1; else if (!defDead) def.blocks = (def.blocks || 0) + 1;
    cev.blocked = cev.dmgDef === 0 && !defDead;
    if (attDead) m3KillPay(s, def.side, attV, env, cev, def.id);
    if (defDead) kill(s, d, 'npc', env);
    if (attDead) m3NpcGone(s, a, def.side, env);
    if (defDead && !attDead) {
      relocate(s, a, d); cev.movedIn = true;
      env.ev.push({ t: 'move', from, to, id: att.id, side: 'npc', capture: true });
    }
    if (attDead && !defDead) { def.kos = (def.kos || 0) + 1; const di = findId(s, def.id); if (di >= 0) m3Killed(s, di, attV, env); }
    return cev;
  }
  /** after a full round: each NPC (board order) strikes a random piece it can capture, else steps toward the nearest piece */
  function m3NpcAct(s, env) {
    const ids = [];
    for (let i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].npc) ids.push(s.board[i].id);   // panel round: none is aggro
    ids.forEach(function (id) {
      if (s.over) return;
      const i = findId(s, id);
      if (i < 0) return;
      const p = s.board[i], ms = moveGen(s, i, true);
      const aggro = !!(CM.NPC[p.npc.kind] || {}).aggro;      // round 5 (owner): only the thug and the robber strike on their own
      const tg = aggro ? ms.filter(function (m) { const q = s.board[m.to]; return m.type === 'attack' && q && !q.npc && (q.side === 'p1' || q.side === 'p2'); }) : [];
      if (tg.length) { m3NpcAttack(s, i, tg[Math.floor(m3rnd(s) * tg.length)].to, env); return; }
      const mv = ms.filter(function (m) { return m.type === 'move'; });
      if (!aggro && mv.length && m3rnd(s) < 0.5) {             // the peaceful ones wander at random half the time, else stand
        const w = mv[Math.floor(m3rnd(s) * mv.length)], wf = S(s, i), wt = S(s, w.to);
        relocate(s, i, w.to);
        env.ev.push({ t: 'm3npcAct', kind: p.npc.kind, id, act: 'move', from: wf, to: wt });
        env.ev.push({ t: 'move', from: wf, to: wt, id, side: 'npc', npc: true });
        return;
      }
      if (!aggro || !mv.length) { env.ev.push({ t: 'm3npcAct', kind: p.npc.kind, id, act: 'wait', from: S(s, i) }); return; }
      const near = function (t) { let best = 99; for (let j = 0; j < s.board.length; j++) { const q = s.board[j]; if (q && !q.npc && j !== i) { const d = cheb(s, t, j); if (d < best) best = d; } } return best; };
      const d0 = near(i);
      let bestD = 99, pool = [];
      mv.forEach(function (m) { const d = near(m.to); if (d < bestD) { bestD = d; pool = [m]; } else if (d === bestD) pool.push(m); });
      if (bestD >= d0) pool = mv;                      // nowhere closer: a random step
      const m = pool[Math.floor(m3rnd(s) * pool.length)], from = S(s, i), to = S(s, m.to);
      relocate(s, i, m.to);
      env.ev.push({ t: 'm3npcAct', kind: p.npc.kind, id, act: 'move', from, to });
      env.ev.push({ t: 'move', from, to, id, side: 'npc', npc: true });
    });
  }
  function m3Faces(s, env) {
    const fq = env.faces && env.faces.length ? env.faces : null;
    const fA = fq ? fq.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK);
    const fD = fq && fq.length ? fq.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK + 1);
    s.dieK += 2; s.lastRollPly = s.ply;
    return [fA, fD];
  }

  // ---- actions
  function doAttack3(s, act, env) {
    if (m4(s)) act = Object.assign({}, act, { super: false, skill2: null });   // V4: the Special is a sector of the attack wheel
    const side = s.turn, a = I(s, act.from), d = I(s, act.to);
    const att = a >= 0 ? s.board[a] : null, def = d >= 0 ? s.board[d] : null;
    if (!att || att.side !== side) fail('no piece of yours on ' + act.from);
    if (!def || def.side === side) fail('no enemy on ' + act.to);
    if (!pendingFilter(s, a, moveGen(s, a, false)).some(function (x) { return x.to === d && x.type === 'attack'; })) fail(act.from + '→' + act.to + ' is not a legal attack');
    const P = s.players[side], rt = !!s.cfg.rt;
    if (act.special) fail('V3 has no «Натиск»: use {super:true}');
    let sk = act.skill2 || null;
    if (rt) {                         // V5 real time: a bishop strikes at range 2..3 as a Volley (always ready), never further
      sk = null;
      if (att.cls === 'B') { const dd = cheb(s, a, d); if (dd > rtBishopRange()) fail('a bishop strikes at most ' + rtBishopRange() + ' squares away'); if (dd >= 2) sk = 'volley'; }
      if (act.super && !att.m3.rtSuper) fail('no Super card on this piece');
    } else if (sk) {
      const want = sk === true ? M3_CLS_SKILL[att.cls] : sk;
      if (!want || m3SkillReady(s, a, d) !== want) fail('class skill not available (' + m3SkillWhy(s, a, d) + ')');
    }
    if (act.rob) fail('Strike + Theft was removed (round 5): coins come only from kills');
    if (act.super && !rt) {
      if (sk) fail('a super and a class skill cannot be combined');
      if (s.m3.phase === 'chess') fail('the elixir is locked until the Brawl');
      if ((P.elixir || 0) < CM.ELIXIR.cost) fail('not enough elixir');
    }
    const ctx = combatCtx3(s, a, d, { super: !!act.super, skill2: sk, rt: rt });
    if (act.super && rt) { att.m3.rtSuper = false; P.m3.supers++; env.ev.push({ t: 'rtSuperUsed', side, id: att.id, super: D.superFor(att).id }); }
    else if (act.super) {
      P.elixir -= CM.ELIXIR.cost; P.m3.supers++;
      env.ev.push({ t: 'elixir', side, delta: -CM.ELIXIR.cost, value: P.elixir, reason: 'super', id: D.superFor(att).id });
    }
    if (ctx.sk2 && !rt) { P.m3.skills[att.cls] = false; env.ev.push({ t: 'skill2', side, id: ctx.sk2, cls: att.cls, pieceId: att.id, m3: true }); }
    if (ctx.spear) { s.players[def.side].m3.skills.P = false; env.ev.push({ t: 'skill2', side: def.side, id: 'spear', cls: 'P', pieceId: def.id, passive: true, m3: true }); }
    P.attacks = (P.attacks || 0) + 1;
    const t = table4(ctx), od = odds4(ctx, t);
    const w4 = ctx.m4 ? m4Spin(s, ctx, act, env) : null;
    if (w4 && w4.atk === 'special') {
      P.elixir -= CM.ELIXIR.cost; P.m3.supers++;
      env.ev.push({ t: 'elixir', side, delta: -CM.ELIXIR.cost, value: P.elixir, reason: 'super', id: D.superFor(att).id });
    }
    const fc = w4 ? [0, 0] : m3Faces(s, env), fA = fc[0], fD = fc[1];
    const TA = fA + ctx.atkMod, TD = fD + ctx.defMod, margin = w4 ? 0 : TA - TD;
    const raw = w4 ? w4.band : bandOf3(ctx.m3, margin), o = outcome3({ att, def, m3: w4 ? { ko: ctx.m3.ko, heavy: false, volley: false, sup: false, kb: ctx.m3.kb } : ctx.m3 }, raw), band = o.band;
    const victim = { cls: def.cls, m3: { rank: def.m3.rank }, id: def.id, sq: act.to, fame: !!def.fame, npc: def.npc || null, name: pieceName(def) },
      attV = { cls: att.cls, m3: { rank: att.m3.rank }, id: att.id, sq: act.from, fame: !!att.fame, npc: null, name: pieceName(att) };
    const defHpBefore = def.hp, attHpBefore = att.hp, defArm0 = !!def.armour, mired = m3Mired(s, a);
    const attName = pieceName(att), defName = pieceName(def);
    const cp = function (l) { return { label: l.label, value: l.value, kind: l.kind }; };
    const cev = { t: 'combat', v: 4, m3: { phase: s.m3.phase, ko: ctx.m3.ko, super: !!ctx.m3.sup, heavy: ctx.m3.heavy, volley: ctx.m3.volley, mired },
      side, from: act.from, to: act.to, attId: att.id, defId: def.id, attCls: att.cls, defCls: def.cls,
      faces: [fA, fD], face: fA, totals: { att: TA, def: TD }, margin, mods: { att: ctx.atkMod, def: ctx.defMod },
      lines: { att: ctx.atkLines.map(cp), def: ctx.defLines.map(cp) }, band, rawBand: raw, kind: 'none',
      dmgDef: 0, dmgAtt: 0, killedDef: false, killedAtt: false, armourCrack: null, movedIn: false, ranged: !!ctx.ranged, table: false,
      special: null, power: false, super: act.super ? D.superFor(att).id : null, superType: act.super ? 'm3' : null, rerolled: null, volley: null,
      defHpBefore, defMax: def.maxHp, attHpBefore, attMax: att.maxHp, p: od.p, kinds: od.kinds, ko: od.ko,
      mod: ctx.mod, breakdown: od.breakdown, kill: od.ko, hit: od.hit, dmgRolled: o.destroy ? 'destroy' : o.dmgDef, blocked: false,
      strike: null, fate: false, ninetyWinters: false, perk: null, skill2: ctx.sk2 || null, spear: !!ctx.spear };
    if (w4) {
      cev.m4 = w4; cev.faces = null; cev.face = null; cev.mods = { att: 0, def: 0 }; cev.lines = { att: [], def: [] };
      if (w4.atk === 'special') { cev.super = D.superFor(att).id; cev.superType = 'm3'; }
    }
    env.ev.push(cev);
    env.lastAttacker = attName; env.lastTarget = defName; env.lastSq = act.to;
    logLine(s, env, attName + ' (' + act.from + ') attacks ' + defName + ' (' + act.to + '): ' + (w4 ? w4.atk + ' vs ' + w4.dfn + ' → ' + w4.res.toUpperCase() : fA + ' vs ' + fD + ' → ' + margin + ' ' + band.toUpperCase()) + '.', 'combat');
    cev.dmgDef = wound(s, d, o.dmgDef, o.destroy, 'combat', env, attName);
    cev.dmgAtt = wound(s, a, o.dmgAtt, false, 'combat', env, defName);
    const defDead = def.hp <= 0, attDead = att.hp <= 0;
    cev.killedDef = defDead; cev.killedAtt = attDead;
    cev.armourCrack = defArm0 && !def.armour ? 'def' : null;
    cev.kind = defDead ? 'ko' : (band === 'backfire' ? 'backfire' : (cev.dmgDef > 0 || cev.armourCrack === 'def' ? 'wound' : 'none'));
    if (cev.dmgDef >= 1) def.wounds = (def.wounds || 0) + 1; else if (!defDead) def.blocks = (def.blocks || 0) + 1;
    if (cev.dmgAtt >= 1) att.wounds = (att.wounds || 0) + 1;
    cev.blocked = cev.dmgDef === 0 && !defDead;
    if (band === 'crit') beat(s, env, 'cut', { name: attName, target: defName, sq: act.to });
    // round 5 (owner): coins only from kills — the killer's side takes the victim's purse (a backfire that kills the attacker
    // pays the defender; an NPC defender earns nothing)
    if (defDead) m3KillPay(s, side, victim, env, cev, att.id);
    else if (attDead && !def.npc) m3KillPay(s, def.side, attV, env, cev, def.id);
    if (defDead) { if (def.npc) m3NpcGone(s, d, side, env); else kill(s, d, 'combat', env); }
    if (attDead) kill(s, a, 'combat', env);
    let at = attDead ? -1 : a;
    if (defDead && !attDead && !ctx.ranged) {          // a volleying attacker stays on its square (round 4: mired no longer pins)
      relocate(s, a, d); at = d; att.moved = true; cev.movedIn = true;
      env.ev.push({ t: 'move', from: act.from, to: act.to, id: att.id, side, capture: true });
      const far = side === 'p1' ? s.size - 1 : 0;
      if (att.cls === 'P' && Math.floor(d / s.size) === far) promote(s, d, m3PromoCls(s, side), env);
    }
    if (defDead && !attDead) { att.kos = (att.kos || 0) + 1; m3Killed(s, at, victim, env); }
    if (attDead && !defDead) { def.kos = (def.kos || 0) + 1; const di = findId(s, def.id); if (di >= 0) m3Killed(s, di, attV, env); }
    if (ctx.sk2 === 'banner' && at >= 0) {
      const nb = NB(s, at), sq = [];
      for (let j = 0; j < nb.length; j++) { const q = s.board[nb[j]]; if (q && q.side === side) { q.m3.banner = true; sq.push(S(s, nb[j])); } }
      if (sq.length) env.ev.push({ t: 'banner', side, squares: sq, id: att.id });
    }
    return { at: findId(s, att.id), killed: defDead };
  }
  function m3Minor(s, act, env, kind) {
    const side = s.turn, a = I(s, act.from), d = I(s, act.to);
    if (kind !== 'recruit') fail('Theft was removed (round 5): coins come only from kills');
    const why = a < 0 || d < 0 ? 'square' : m3RecruitWhy(s, a, d);
    if (why) fail(kind + ' ' + act.from + '→' + act.to + ' is not legal (' + why + ')');
    const att = s.board[a], def = s.board[d], P = s.players[side];
    const od = m3MinorOdds(s, a, d, kind), ctx = combatCtx3(s, a, d, { kind });
    if (ctx.spear) { s.players[def.side].m3.skills.P = false; env.ev.push({ t: 'skill2', side: def.side, id: 'spear', cls: 'P', pieceId: def.id, passive: true, m3: true }); }
    const fc = m3Faces(s, env), margin = fc[0] + ctx.atkMod - (fc[1] + ctx.defMod);
    const ok = margin >= od.need, bf = !ok && margin <= od.bfLine;
    const cp = function (l) { return { label: l.label, value: l.value, kind: l.kind }; };
    const ev = { t: 'm3recruit', side, from: act.from, to: act.to, attId: att.id, defId: def.id, attCls: att.cls, defCls: def.cls,
      faces: fc, totals: { att: fc[0] + ctx.atkMod, def: fc[1] + ctx.defMod }, margin, need: od.need, mods: { att: ctx.atkMod, def: ctx.defMod },
      lines: { att: ctx.atkLines.map(cp), def: ctx.defLines.map(cp) }, needLines: od.needLines, p: od.p, pBackfire: od.backfire,
      ok, band: ok ? 'ok' : (bf ? 'backfire' : 'fail'), dmgAtt: 0, killedAtt: false, spear: !!ctx.spear, gold: 0 };
    env.ev.push(ev);
    if (ok) {
      P.m3.recruits++;
      const from = def.side;
      def.side = side; def.moved = true; def.m3.st = { stun: false, bound: false, curse: false }; def.m3.rec = null; def.m3.banner = false; def.m3.promoDue = false;
      def.status.stun = false; def.status.pacified = false;
      env.ev.push({ t: 'turncoat', sq: act.to, id: def.id, side, from, m3: true });
      logLine(s, env, pieceName(def) + ' is recruited at ' + act.to + '.', 'turncoat');
      const far = side === 'p1' ? s.size - 1 : 0;
      if (def.cls === 'P' && Math.floor(d / s.size) === far) promote(s, d, m3PromoCls(s, side), env);
      m3AddWin(s, a, env);
    } else {
      def.m3.noRecruit[side] = true;
      logLine(s, env, pieceName(att) + ' fails to recruit ' + pieceName(def) + '.', 'combat');
    }
    if (bf) { const r = hurt(s, a, 1, 'backfire', env); ev.dmgAtt = r.dealt; ev.killedAtt = r.killed; }
  }
  /** V5 real time: m3DropWhy without the gold, the slots and the phase (and no check rule): own half, empty, no water, not next
   *  to the enemy King, no pawn on rank 1 / 8, the Queen cap. The army cap and the reserved squares are rt.js's (it owns them). */
  function rtDropWhy(s, side, cls, t) {
    const N = s.size;
    if (['P', 'N', 'B', 'R', 'Q'].indexOf(cls) < 0) return 'cls';
    if (t < 0 || t >= s.board.length) return 'square';
    if (!m3OwnHalf(s, side, t)) return 'half';
    if (s.board[t]) return 'occupied';
    if (terrain(s).water[t] || (s.m3.cell[t] & 15)) return 'event';
    const ek = kingIdx(s, other(side));
    if (ek >= 0 && cheb(s, ek, t) <= 1) return 'king';
    const r = Math.floor(t / N);
    if (cls === 'P' && (r === 0 || r === N - 1) && !(s.cfg.rt && s.cfg.rt.siege && D.SIEGE_V6 && D.SIEGE_V6.DEPLOY.pawnRank1 && r === (side === 'p1' ? 0 : N - 1))) return 'pawnRank';
    if (cls === 'Q' && m3Queens(s, side) >= CM.QUEEN_CAP) return 'queenCap';
    return null;
  }
  function doDrop(s, act, env) {
    const side = s.turn, P = s.players[side], t = I(s, act.to), cls = act.cls, rt = !!s.cfg.rt;
    const why = rt ? rtDropWhy(s, side, cls, t) : m3DropWhy(s, side, cls, t);
    if (why) fail('drop ' + cls + '@' + act.to + ' is not legal (' + why + ')');
    const opp = s.players[other(side)].captured, army = P.army;
    let rid = null;
    for (let k = 0; k < opp.length && !rid; k++) if (opp[k].cls === cls && opp[k].rid) rid = opp[k].rid;
    if (!rid && D.ROSTER && D.ROSTER[army] && D.ROSTER[army][cls + '1']) rid = army + '.' + cls + '1';
    P.m3.drops++;
    if (!rt) {
      P.m3.slots--;
      P.m3.gold -= CM.PRICE[cls];
      env.ev.push({ t: 'm3gold', side, delta: -CM.PRICE[cls], value: P.m3.gold, reason: 'drop', lost: 0 });
    }
    const x = { id: side + '-r' + P.m3.drops, reserve: true, char: classChar(army, cls, 0) };
    if (rid) x.persona = rid;
    const p = makePiece(s, side, army, cls, act.to, x);
    s.board[t] = p;
    env.ev.push({ t: 'm3drop', side, cls, to: act.to, id: p.id, rid: p.rid || null, price: rt ? 0 : CM.PRICE[cls], slots: P.m3.slots });
    logLine(s, env, armyName(army) + ' call a reserve ' + D.CLASSES[cls].name + ' to ' + act.to + '.', 'move');
  }
  function doSpell(s, act, env) {
    const side = s.turn, P = s.players[side], at = I(s, act.at);
    if (s.m3.promo) fail('choose the promotion first');
    if (P.m3.spell < 1) fail('no spell charge');
    if (P.m3.castPly === s.ply) fail('one spell per turn');
    /* round 4 (owner): no aiming — one tap casts on a seeded random 3×3 over the enemy army (m3rnd: the match seed, so a
       replay lands on the same zone). `at` is only a test hook. */
    let c = at;
    if (act.at == null) {
      const cs = m3SpellCenters(s, side);
      if (!cs.length) fail('no enemy in reach of the spell');
      c = cs[Math.floor(m3rnd(s) * cs.length)];
    } else if (!m3SpellLegal(s, side, at)) fail('no legal spell at ' + act.at);
    P.m3.spell--; P.m3.castPly = s.ply; P.m3.casts++;
    const r = m3Cast(s, side, c, env);
    const sq = S(s, c);
    env.ev.push({ t: 'm3spell', side, army: P.army, spell: r.id, at: sq, tiles: r.tiles.map(function (i) { return S(s, i); }), hits: r.hits });
    logLine(s, env, armyName(P.army) + ' cast ' + r.id + ' on ' + sq + '.', 'card');
  }
  // ---- V5 real time (js/rt.js): card spells, the bishop range, the rt view of the rules
  function rtBishopRange() { return (D.RT_V5 && D.RT_V5.BISHOP && D.RT_V5.BISHOP.range) || 3; }
  /** the tiles of a real-time spell: '3x3' = m3Foot (centre b2–g7, else null) · 'plus' = the centre + its 4 orthogonal
   *  neighbours (clipped at the edge; any centre) */
  function rtTiles(s, card, at) {
    const C = D.RT_CARDS && D.RT_CARDS[card];
    if (!C || at < 0 || at >= s.board.length) return null;
    if (C.shape === 'plus') {
      const N = s.size, c = at % N, r = (at - c) / N, out = [at];
      [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(function (d) { const cc = c + d[0], rr = r + d[1]; if (cc >= 0 && rr >= 0 && cc < N && rr < N) out.push(rr * N + cc); });
      return out.sort(function (x, y) { return x - y; });
    }
    return m3Foot(s, at);
  }
  /** who a real-time spell changes on `tiles` (index list): volley = enemies (no King, no Queen, ≥ 2 ❤) · fireball = enemies
   *  but the King · bind = enemies but the King, not yet bound · heal = friends but the King, wounded or bound */
  function rtSpellTargets(s, side, card, tiles) {
    const out = [];
    (tiles || []).forEach(function (t) {
      const p = s.board[t];
      if (!p || p.npc || p.cls === 'K') return;
      if (card === 'heal') { if (p.side === side && (p.hp < p.maxHp || (p.m3 && p.m3.st.bound))) out.push(t); return; }
      if (p.side === side) return;
      if (card === 'volley') { if (p.cls !== 'Q' && p.hp >= 2) out.push(t); }
      else if (card === 'bind') { if (!(p.m3 && p.m3.st.bound)) out.push(t); }
      else out.push(t);
    });
    return out;
  }
  /** {type:'rtCast', card, at}: Volley (a d20 per enemy, face ≥ VOLLEY.face → −1 ❤, never the last), Fireball (1 damage to
   *  each enemy in the plus, may finish a 1-❤ piece: +1 eaten), Heal (+1 ❤, bind off), Bind (bound; rt.js lifts it). Spells
   *  never touch a King. Dice through roll() (seed, ply, dieK), so a replay throws the same faces. */
  function doRtCast(s, act, env) {
    const side = s.turn, card = act.card, at = I(s, act.at), C = D.RT_CARDS && D.RT_CARDS[card];
    if (!C || C.type !== 'spell') fail('not a spell card: ' + card);
    const tiles = rtTiles(s, card, at);
    if (!tiles) fail('no ' + card + ' centre at ' + act.at);
    const tg = rtSpellTargets(s, side, card, tiles), hits = [];
    tg.forEach(function (i) {
      const p = s.board[i], h = { id: p.id, sq: S(s, i), side: p.side, cls: p.cls, effect: 'none', dmg: 0, killed: false, face: null };
      if (card === 'volley') {
        h.face = roll(s, env, { kind: 'rtVolley', sq: S(s, i), id: p.id });
        if (h.face >= ((D.RT_V5 && D.RT_V5.VOLLEY.face) || CM.SPELL.zhuge.wound)) { h.dmg = m3SpellWound(s, i, env); h.effect = h.dmg ? 'dmg' : 'none'; }
      } else if (card === 'fireball') {
        const r = hurt(s, i, 1, 'spell', env);
        h.dmg = r.dealt; h.killed = r.killed; h.effect = 'dmg';
      } else if (card === 'heal') {
        h.dmg = -heal(s, i, 1, 'spell', env); h.effect = 'heal';
        if (p.m3 && p.m3.st.bound) m3SetSt(s, i, 'bound', false, env, 'heal');
      } else if (card === 'bind') {
        m3SetSt(s, i, 'bound', true, env, 'bind'); h.effect = 'bind';
      }
      hits.push(h);
    });
    s.players[side].m3.casts++;
    env.ev.push({ t: 'rtCast', side, card, at: S(s, at), tiles: tiles.map(function (i) { return S(s, i); }), hits });
    logLine(s, env, armyName(s.players[side].army) + ' cast ' + card + ' on ' + S(s, at) + '.', 'card');
  }
  /** the rt view of moveGen for the piece `id`: legal {type:'move'|'attack', to, ranged?} now — no castling, a bishop strikes
   *  at most BISHOP.range away (2..range = a ranged Volley) */
  function rtTargets(s, id) {
    const i = typeof id === 'number' ? id : findId(s, id), out = [];
    if (i < 0) return out;
    const p = s.board[i], br = rtBishopRange();
    pendingFilter(s, i, moveGen(s, i, false)).forEach(function (m) {
      if (m.type === 'castle') return;
      if (m.type === 'attack' && p.cls === 'B') { const dd = cheb(s, i, m.to); if (dd > br) return; if (dd >= 2) { out.push({ type: 'attack', to: S(s, m.to), ranged: true }); return; } }
      out.push({ type: m.type, to: S(s, m.to) });
    });
    return out;
  }
  const RTAPI = {
    targets: rtTargets,
    dropWhy: function (s, side, cls, sq) { return rtDropWhy(s, side, cls, I(s, sq)); },
    tiles: function (s, card, sq) { const t = rtTiles(s, card, I(s, sq)); return t ? t.map(function (i) { return S(s, i); }) : null; },
    spellTargets: function (s, side, card, sq) { const t = rtTiles(s, card, I(s, sq)); return t ? rtSpellTargets(s, side, card, t).map(function (i) { return S(s, i); }) : []; },
    /** in place on rt's working copy: a status on / off (bound) → the m3status events */
    setStatus: function (s, id, st, on) { const i = findId(s, id), env = { ev: [], sim: true }; if (i >= 0) m3SetSt(s, i, st, !!on, env, 'rt'); return env.ev; },
    /** in place: the order buffs combatCtx3 reads ({p1:{charge, hunt:id, wall}, p2:…}) */
    setBuffs: function (s, buffs) { s.m3.rtBuff = buffs; },
    /** in place: arm / disarm a Super card on a piece */
    setSuper: function (s, id, on) { const i = findId(s, id); if (i >= 0 && s.board[i].m3) { if (on) s.board[i].m3.rtSuper = true; else delete s.board[i].m3.rtSuper; return true; } return false; },
    score: function (s) { return m3Score(s); },
    bishopRange: rtBishopRange
  };
  /** → true when the choice is free (offered at the start of the turn): the side still has its turn */
  function doPromo3(s, act, env) {
    const pr = s.m3.promo;
    if (!pr || pr.side !== s.turn) fail('no class promotion to choose');
    if (act.id && act.id !== pr.id) fail('promotion is for ' + pr.id);
    const cls = act.cls == null ? null : act.cls;
    if (pr.options.indexOf(cls) < 0) fail('not an option: ' + cls);
    const i = findId(s, pr.id), p = s.board[i], from = p.cls;
    if (cls) { p.cls = cls; p.promoted = cls; }
    p.m3.promoted = true; p.m3.promoDue = false;
    p.maxHp = m3MaxHp(p); p.hp = p.maxHp;
    s.m3.promo = null;
    env.ev.push({ t: 'm3promo', sq: S(s, i), id: p.id, side: p.side, from, cls, hp: p.hp });
    logLine(s, env, pieceName(p) + (cls ? ' is promoted to ' + D.CLASSES[cls].name : ' stays as is') + ' (rank 3).', 'promote');
    return !!pr.free;
  }
  // ---- turn hooks
  function m3TurnStart(s, side, env) {
    const P = s.players[side];
    P.m3.turns++;
    if (P.m3.turns % (s.m3.phase === 'mayhem' ? CM.ELIXIR.everyMayhem : CM.ELIXIR.everyTurns) === 0) elixirAdd(s, side, 1, 'turn', env);   // round 3: faster in Mayhem
    let due = -1;
    const b = s.board;
    for (let i = 0; i < b.length; i++) { const p = b[i]; if (p && p.side === side) { p.m3.banner = false; if (p.m3.promoDue && due < 0) due = i; } }
    if (due >= 0 && !s.m3.promo) m3Offer(s, due, env, true);
    if (!s.m3.promo) m3LiftCheck(s, side, env);
  }
  function m3HasAction(s, side) {
    const b = s.board, P = s.players[side].m3;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p || p.side !== side) continue;
      if (pendingFilter(s, i, moveGen(s, i, false)).length) return true;
    }
    if (s.m3.phase !== 'chess' && P.slots > 0) for (const c of ['P', 'N', 'B', 'R']) if (P.gold >= CM.PRICE[c] && m3DropSquares(s, side, c).length) return true;
    return false;
  }
  /** §8.1 rule 5: a side left without any legal action by event or spell statuses has them lifted for this turn */
  function m3LiftCheck(s, side, env) {
    const b = s.board;
    let any = false;
    for (let i = 0; i < b.length && !any; i++) { const p = b[i]; if (p && p.side === side && p.cls !== 'K' && (p.m3.st.stun || p.m3.st.bound || m3Dazed(s, p) || (s.m3.cell[i] & 4))) any = true; }
    if (!any || m3HasAction(s, side)) return;
    s.m3.lifted = side;
    if (!m3HasAction(s, side)) { s.m3.lifted = null; return; }
    for (let i = 0; i < b.length; i++) { const p = b[i]; if (p && p.side === side) ['stun', 'bound', 'curse'].forEach(function (st) { if (p.m3.st[st]) m3SetSt(s, i, st, false, env, 'lift'); }); }
    env.ev.push({ t: 'm3lift', side });
  }
  function m3EndTurn(s, side, env) {
    const b = s.board;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p || p.side !== side) continue;
      ['stun', 'bound', 'curse'].forEach(function (st) { if (p.m3.st[st]) m3SetSt(s, i, st, false, env, 'expire'); });
      if (p.m3.rec && p.m3.rec.ply <= s.ply) p.m3.rec = null;
      if (p.m3.dz != null && p.m3.dz <= s.ply) p.m3.dz = null;
    }
    s.m3.lifted = null;
  }
  /** owner (score round): the score is the number of enemy pieces this side has EATEN (killed) — nothing else. NPC kills,
   *  recruits, promotions and pieces still standing never count. value = their material (P1 N3 B3 R5 Q9) = the time-up
   *  tiebreak; then the King's Duel. `material` mirrors `kills` for older callers; bounty is reported but never scored. */
  function m3Score(s) {
    const out = {};
    ['p1', 'p2'].forEach(function (side) {
      const cap = (s.players[side].captured || []).filter(function (c) { return c && c.cls !== 'K'; });
      let val = 0;
      cap.forEach(function (c) { val += c.pts != null ? c.pts : (D.MATERIAL[c.cls] || 0); });
      out[side] = { kills: cap.length, value: val, material: cap.length, bounty: s.players[side].m3.bounty, duel: 0, total: cap.length };
    });
    return out;
  }
  function m3EndByTime(s, env, faces) {
    const sc = m3Score(s), cap = scoreOf(s, null).captured, onBoard = { p1: [], p2: [] };
    s.board.forEach(function (p) { if (p && p.cls !== 'K' && onBoard[p.side]) onBoard[p.side].push({ cls: p.cls, pts: D.MATERIAL[p.cls] || 0, id: p.id }); });   // QA #8: the tally shows what scores
    ['p1', 'p2'].forEach(function (x) { onBoard[x].sort(function (a, b) { return b.pts - a.pts; }); });
    env.ev.push({ t: 'timeUp', m3: true, material: { p1: sc.p1.material, p2: sc.p2.material }, score: sc, captured: cap, board: onBoard });
    let res = sc.p1.kills !== sc.p2.kills ? (sc.p1.kills > sc.p2.kills ? 'p1' : 'p2') : (sc.p1.value !== sc.p2.value ? (sc.p1.value > sc.p2.value ? 'p1' : 'p2') : null), duel = null;
    if (!res) {
      const b1 = duelBonus(s, 'p1'), b2 = duelBonus(s, 'p2'), od = duelOdds(s), q = faces ? faces.slice() : [], rolls = [];
      for (let n = 0; n < 50 && !res; n++) {
        const f1 = q.length ? q.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK); s.dieK++;
        const f2 = q.length ? q.shift() : RNG.d20(s.cfg.seed, s.ply, s.dieK); s.dieK++;
        rolls.push({ p1: f1, p2: f2 });
        if (f1 + b1 !== f2 + b2) res = f1 + b1 > f2 + b2 ? 'p1' : 'p2';
      }
      if (!res) res = 'p1';
      s.lastRollPly = s.ply;
      duel = { rolls, bonus: { p1: b1, p2: b2 }, odds: { p1: od.p1, p2: od.p2 }, winner: res, prize: 0 };
      env.ev.push(Object.assign({ t: 'duel', v3: true, m3: true }, duel));
    }
    finish(s, res, 'time', env, { score: sc, captured: cap, duel, m3: true, board: onBoard });
  }
  /** the super row for from → to in V3: plain, the elixir super, the class skill (when the class has an attack skill) */
  function superRows3(state, from, to) {
    const a = I(state, from), d = I(state, to);
    if (a < 0 || d < 0 || !state.board[a] || !state.board[d]) return null;
    const att = state.board[a], P = state.players[att.side], base = oddsIdx(state, a, d, {});
    const reach = att.side === state.turn ? m3Attackable(state, a, d) : true;     // a Theft / Recruit-only target: no strike rows
    const mk = function (slot, action, o, avail, why, extra) {
      return Object.assign({ slot, section: 'strike', cost: slot === 'super' ? CM.ELIXIR.cost : 0, affordable: avail, available: avail, why: why || null, action, odds: o,
        ko: o.ko, wound: o.wound, backfire: o.backfire, delta: { ko: o.ko - base.ko, wound: o.wound - base.wound, backfire: o.backfire - base.backfire } }, extra || {});
    };
    const out = [mk('plain', { super: false, skill2: null }, base, reach, reach ? null : 'reach')];
    const su = D.superFor(att), el = P.elixir || 0, locked = state.m3.phase === 'chess';
    const sOk = reach && !locked && el >= CM.ELIXIR.cost;
    out.push(mk('super', { super: true, skill2: null }, oddsIdx(state, a, d, { super: true }), sOk, !reach ? 'reach' : (locked ? 'locked' : (sOk ? null : 'elixir')),
      { id: su.id, type: su.type, vfx: su.vfx, line: su.line, fx: 'sup.fx.' + su.type, missing: Math.max(0, CM.ELIXIR.cost - el),
        name: su.id === 'charge' ? { en: 'Super', ru: 'Суперудар' } : su.name }));          // §6: the hero's super, else the generic "Super"
    const id = M3_CLS_SKILL[att.cls];
    if (id && id !== 'spear') {
      const why = !reach ? 'reach' : (m3SkillReady(state, a, d) ? null : m3SkillWhy(state, a, d)), ok = !why, sk = D.SKILLS_V2[att.cls];
      out.push(mk('skill', { super: false, skill2: id }, ok ? oddsIdx(state, a, d, { skill2: id }) : base, ok, why, { id, name: sk ? sk.name : null }));
    }
    return out;
  }
  /** the DECEPTION section of the battle window for from → to: Recruit only (round 5: Theft and Strike + Theft are gone).
   *  Row: {slot:'recruit', section:'deceit', action, available, why, p, backfire, odds, left} */
  function deceitRows3(state, from, to) {
    const a = I(state, from), d = I(state, to);
    if (a < 0 || d < 0 || !state.board[a] || !state.board[d]) return null;
    const att = state.board[a], def = state.board[d], out = [];
    if (att.npc) return out;
    if (def.npc) {                                   // round 5: an NPC is hired for coins — guaranteed, the turn's action
      const hw = att.side === state.turn ? m3HireWhy(state, a, d) : null, price = m3HirePrice(def);
      out.push({ slot: 'hire', section: 'deceit', action: { type: 'hire', from, to }, available: !hw, affordable: !hw, why: hw, p: 1, backfire: 0, odds: null, cost: price, gold: price });
      return out;
    }
    if (CM.RECRUIT.off) return out;                  // panel round: Recruit off → no DECEPTION section against a piece
    const mine = att.side === state.turn;
    const cw = mine ? m3RecruitWhy(state, a, d) : (!state.m3.recruitOn ? 'locked' : null);
    const co = def.cls === 'K' ? null : m3MinorOdds(state, a, d, 'recruit');
    out.push({ slot: 'recruit', section: 'deceit', action: { type: 'recruit', from, to }, available: !cw, affordable: !cw, why: cw, p: co ? co.p : 0, backfire: co ? co.backfire : 0, odds: co, cost: 0,
      left: Math.max(0, CM.RECRUIT.max - state.players[att.side].m3.recruits) });
    return out;
  }
  function legalActions3(s, opts) {
    const side = s.turn, P = s.players[side], out = [], M = s.m3;
    if (M.promo) { if (M.promo.side === side) M.promo.options.forEach(function (c) { out.push({ type: 'promo3', id: M.promo.id, cls: c }); }); return out; }
    if (opts.spells !== false && P.m3.spell > 0 && P.m3.castPly !== s.ply && m3SpellCenters(s, side).length) out.push({ type: 'spell' });   // round 4: one random cast
    const canSup = !!opts.supers && M.phase !== 'chess' && (P.elixir || 0) >= CM.ELIXIR.cost;
    let moveCount = 0;
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (!p || p.side !== side) continue;
      const from = S(s, i), ms = pendingFilter(s, i, moveGen(s, i, false)), deceit = opts.robs !== false && opts.recruits !== false && M.recruitOn && !CM.RECRUIT.off, tg = [];
      for (let k = 0; k < ms.length; k++) {
        const m = ms[k], to = S(s, m.to);
        moveCount++;
        if (m.type !== 'attack') { out.push(m.promo ? { type: 'move', from, to, promo: m3PromoCls(s, side) } : { type: m.type === 'castle' ? 'move' : 'move', from, to }); continue; }
        const base = m.promo ? { type: 'attack', from, to, promo: 'Q' } : { type: 'attack', from, to };
        out.push(base);
        if (canSup) out.push(Object.assign({}, base, { super: true }));
        if (opts.skills2) { const k2 = m3SkillReady(s, i, m.to); if (k2) out.push(Object.assign({}, base, { skill2: k2 })); }
        tg.push(m.to);
      }
      if (deceit && p.cls !== 'K') {                     // round 5: Recruit only on a square the piece could capture (chess geometry)
        for (let j = 0; j < tg.length; j++) if (!m3RecruitWhy(s, i, tg[j])) out.push({ type: 'recruit', from, to: S(s, tg[j]) });
      }
      if (opts.hires !== false) for (let j = 0; j < tg.length; j++) if (!m3HireWhy(s, i, tg[j])) out.push({ type: 'hire', from, to: S(s, tg[j]) });   // round 5: hire an NPC in reach
    }
    if (opts.drops !== false && M.phase !== 'chess' && P.m3.slots > 0) {
      ['P', 'N', 'B', 'R'].forEach(function (c) { if (P.m3.gold >= CM.PRICE[c]) m3DropSquares(s, side, c).forEach(function (t) { out.push({ type: 'drop', cls: c, to: S(s, t) }); }); });
    }
    if (!moveCount) out.push({ type: 'pass' });
    return out;
  }
  /** public V3 helpers (E.m3) */
  const M3API = {
    on: function (state) { return m3(state); },
    // V4 "Wheels": is it on; the two wheels of from → to ({att:{list,total}, def:{list,total}}); the sector at a stop
    m4: function (state) { return m4(state); },
    wheels: function (state, from, to) { const a = I(state, from), d = I(state, to); return a >= 0 && d >= 0 && state.board[a] && state.board[d] ? m4Wheels(state, state.board[a], state.board[d]) : null; },
    sectorAt: function (wheel, f) { return m4At(wheel, f); },
    matrix: function () { return CM4.MATRIX; },
    phase: function (state) {
      const M = state.m3, k = M.minute + 1, sl = M.slot, SC = m3Sched(state);
      const nt = { k, ms: SC.tickMs(k), ply: SC.plyOf(SC.tickMs(k)), per: { ms: SC.tickMs(k) - (k > 1 ? SC.tickMs(k - 1) : 0), ply: SC.plyOf(SC.tickMs(k)) - (k > 1 ? SC.plyOf(SC.tickMs(k - 1)) : 0) } };
      return { phase: M.phase, recruitOn: M.recruitOn, t: M.t, ply: state.ply, minute: M.minute,
        nextMinute: nt, nextTick: nt,               // the next spell charge + war chest (nextMinute: the pre-round-3 name)
        nextSlot: { k: sl, ms: SC.slotMs(sl), ply: SC.plyOf(SC.slotMs(sl)), kind: 'weather' },
        fired: M.fired.slice() };
    },
    /** round 3: the schedule of this match ({T, ms, ply, slotMs(k), tickMs(k), plyOf(ms)}) and whether a mark is due now */
    sched: function (state) { return m3Sched(state); },
    /** round 5: the match time (ms) of the k-th NPC drop (k ≥ 1) and the count so far */
    npcMs: function (state, k) { return m3Sched(state).npcAt(k - 1); },
    npcCount: function (state) { return m3NpcCount(state); },
    schedFor: function (ms) { return m3SchedT(ms); },
    due: function (state, ms) { return m3Due(state, ms); },
    player: function (state, side) { const P = state.players[side]; return Object.assign({ elixir: P.elixir || 0, army: P.army, spellId: m3SpellId(state, side) }, P.m3, { skills: Object.assign({}, P.m3.skills) }); },
    gold: function (state, side) { return state.players[side].m3.gold; },
    reserves: function (state, side) {
      const P = state.players[side].m3, locked = state.m3.phase === 'chess';
      return { slots: P.slots, gold: P.gold, locked, options: ['P', 'N', 'B', 'R'].map(function (c) { return { cls: c, price: CM.PRICE[c], affordable: !locked && P.slots > 0 && P.gold >= CM.PRICE[c] }; }) };
    },
    dropSquares: function (state, cls, side) { side = side || state.turn; return m3DropSquares(state, side, cls).map(function (i) { return S(state, i); }); },
    canDrop: function (state, cls, sq) { const why = m3DropWhy(state, state.turn, cls, I(state, sq)); return { ok: !why, why }; },
    canHire: function (state, from, to) { const why = m3HireWhy(state, I(state, from), I(state, to)); return { ok: !why, why }; },
    hirePrice: function (state, sq) { return m3HirePrice(state.board[I(state, sq)]); },
    canRecruit: function (state, from, to) { const why = m3RecruitWhy(state, I(state, from), I(state, to)); return { ok: !why, why }; },
    recruitOdds: function (state, from, to) { const a = I(state, from), d = I(state, to); return a < 0 || d < 0 || !state.board[a] || !state.board[d] ? null : m3MinorOdds(state, a, d, 'recruit'); },
    /** recruit targets of the piece on sq (legal now: only squares it could capture) */
    minorTargets: function (state, sq) {
      const i = I(state, sq), out = { recruit: [] };
      if (i < 0 || !state.board[i]) return out;
      pendingFilter(state, i, moveGen(state, i, false)).forEach(function (m) { if (m.type === 'attack' && !m3RecruitWhy(state, i, m.to)) out.recruit.push(S(state, m.to)); });
      return out;
    },
    /** every option of the piece on `from` against the enemy on `to`: [{type:'attack'|'rob'|'recruit', action, p, ...}] */
    optionsAt: function (state, from, to) {
      const a = I(state, from), d = I(state, to), out = [];
      if (a < 0 || d < 0 || !state.board[a] || !state.board[d]) return out;
      if (pendingFilter(state, a, moveGen(state, a, false)).some(function (m) { return m.to === d && m.type === 'attack'; })) { const o = oddsIdx(state, a, d, {}); out.push({ type: 'attack', action: { type: 'attack', from, to }, p: o.ko, odds: o }); }
      if (!m3RecruitWhy(state, a, d)) { const o = m3MinorOdds(state, a, d, 'recruit'); out.push({ type: 'recruit', action: { type: 'recruit', from, to }, p: o.p, odds: o }); }
      return out;
    },
    spell: function (state, side) {
      side = side || state.turn;
      const P = state.players[side].m3;
      return { id: m3SpellId(state, side), army: state.players[side].army, charges: P.spell, used: !!CM.SPELL.once && P.casts > 0, ready: P.spell > 0 && P.castPly !== state.ply && state.turn === side && !state.m3.promo, castThisTurn: P.castPly === state.ply, casts: P.casts };
    },
    spellCenters: function (state) { return m3SpellCenters(state, state.turn).map(function (i) { return S(state, i); }); },
    /** the footprint of a cast at `at` and the enemies it would change (no dice): {tiles, targets, legal} */
    spellPreview: function (state, at, side) {
      side = side || state.turn;
      const i = I(state, at), tiles = m3Foot(state, i);
      if (!tiles) return { tiles: [], targets: [], legal: false };
      const tg = m3SpellTargets(state, side, tiles, m3SpellId(state, side)), kg = m3SpellKings(state, side, tiles);
      kg.forEach(function (t) { if (tg.indexOf(t) < 0) tg.push(t); });
      return { tiles: tiles.map(function (t) { return S(state, t); }), targets: tg.map(function (t) { return S(state, t); }), kings: kg.map(function (t) { return S(state, t); }), legal: m3SpellLegal(state, side, i), id: m3SpellId(state, side) };
    },
    zones: function (state) { return state.m3.zones.map(function (z) { return { id: z.id, kind: z.kind, tiles: z.tiles.map(function (i) { return S(state, i); }), left: z.left, turns: Math.ceil(z.left / 2), dir: z.dir }; }); },
    pending: function (state) { const p = state.m3.pending; return p ? { kind: p.kind, tiles: p.tiles.map(function (i) { return S(state, i); }), dir: p.dir, landsAt: p.landsAt, plies: p.landsAt - state.ply, slot: p.slot } : null; },
    crack: function (state) { const c = state.m3.crack; return c ? c.tiles.map(function (i) { return S(state, i); }) : []; },
    /** badges / rules of the square: {mired, fog, water, telegraph, stun, bound, curse, bounty, npc, recover, reserve, rank, hist} */
    statusOf: function (state, sq) {
      const i = I(state, sq), p = i >= 0 ? state.board[i] : null, c = i >= 0 ? state.m3.cell[i] : 0;
      const o = { mired: !!(c & 1), fog: !!(c & 2), water: !!(c & 4), telegraph: !!(c & 8), crack: !!(c & 16) };
      if (p && p.m3) Object.assign(o, { daze: !!CM.DAZE && p.cls !== 'K' && p.m3.dz != null && p.m3.dz >= state.ply, dazeNow: m3Dazed(state, p), stun: p.m3.st.stun, bound: p.m3.st.bound, curse: p.m3.st.curse, bounty: !!p.fame, npc: p.npc ? p.npc.kind : null,
        recover: p.m3.rec && p.m3.rec.ply === state.ply ? p.m3.rec.id : null, reserve: p.m3.reserve, rank: p.m3.rank, wins: p.m3.wins, hist: p.m3.hist, promoted: p.m3.promoted });
      return o;
    },
    promo: function (state) { const p = state.m3.promo; return p ? { side: p.side, id: p.id, sq: S(state, findId(state, p.id)), options: p.options.slice(), free: p.free } : null; },
    pickTiles: function (state, kind, noRnd) { const w = cloneState(state, true); const r = m3Pick(w, kind, noRnd !== false); return r ? Object.assign({}, r, { squares: r.tiles.map(function (i) { return S(state, i); }) }) : null; },
    candidates: function (kind) { return m3Cands(kind).map(function (F) { return { index: F.index, tiles: F.tiles.slice(), dir: F.dir || null, sym: F.sym }; }); },
    countFootprint: function (state, kind, index) { return m3Count(state, kind, m3Cands(kind)[index]); },
    score: function (state) { return m3Score(state); },
    inCheck: function (state, side) { return m3InCheck(state, side); },
    historic: function (state, sq) { const i = I(state, sq), p = i >= 0 ? state.board[i] : null; return p && p.m3 && p.m3.hist != null ? { army: p.army, idx: p.m3.hist } : null; },
    superRows: superRows3,
    deceitRows: deceitRows3,
    /** round 5: the purse of killing the piece on sq (class + rank, a named veteran's bounty, an NPC's own purse) */
    killGold: function (state, sq) { const p = state.board[I(state, sq)]; return p ? m3KillGold(p) : 0; },
    bountyGold: function (state, sq) { const p = state.board[I(state, sq)]; return p ? m3BountyGold(p) : 0; },
    npcs: function (state) { const out = []; state.board.forEach(function (p, i) { if (p && p.npc) out.push({ id: p.id, sq: S(state, i), kind: p.npc.kind, hp: p.hp, name: pieceName(p) }); }); return out; },
    skillReady: function (state, from, to) { return m3SkillReady(state, I(state, from), I(state, to)); },
    /** chance rows of a rob / recruit (AI): [{p, kind:'ok'|'fail'|'backfire', rep:[fA, fD]}] */
    minorRows: function (state, action) {
      const a = I(state, action.from), d = I(state, action.to);
      const od = m3MinorOdds(state, a, d, action.type), rows = [];
      const by = { ok: null, fail: null, backfire: null };
      for (let fa = 1; fa <= 20; fa++) for (let fd = 1; fd <= 20; fd++) {
        const m = fa - fd + od.mod, k = m >= od.need ? 'ok' : (m <= od.bfLine ? 'backfire' : 'fail');
        if (!by[k]) by[k] = { p: 0, kind: k, rep: [fa, fd] };
        by[k].p += 1 / 400;
      }
      ['ok', 'fail', 'backfire'].forEach(function (k) { if (by[k]) rows.push(by[k]); });
      return rows;
    },
    value: m3Val,
    CM
  };

  // ---------------------------------------------------------------- misc public helpers
  function isOver(state) {
    if (!state.over) return null;
    const o = { winner: state.over.winner, reason: state.over.reason };
    if (state.over.draw) o.draw = true;
    return o;
  }
  /** stack = [{state, events}] snapshots taken at the start of each human turn (top = last); current = live state */
  function canUndo(stack, current) {
    if (!stack || !stack.length) return false;
    const snap = stack[stack.length - 1];
    const cur = current || snap.current;
    if (!cur) return false;
    return cur.lastRollPly < snap.state.ply;
  }
  function perilFor(state, side) {
    const k = kingIdx(state, side), out = [];
    if (k < 0) return out;
    for (let i = 0; i < state.board.length; i++) {
      const p = state.board[i];
      if (!p || p.side === side) continue;
      const ms = moveGen(state, i, false);
      for (let j = 0; j < ms.length; j++) {
        if (ms[j].to === k && ms[j].type === 'attack') {
          const o = oddsIdx(state, i, k, {});
          out.push({ from: S(state, i), to: S(state, k), kill: o.kill, hit: o.hit, cls: p.cls, name: pieceName(p) });
          break;
        }
      }
    }
    out.sort(function (x, y) { return (y.kill - x.kill) || (y.hit - x.hit); });
    return out;
  }
  function coinFlip(seed) { return RNG.hash32(seed >>> 0, 0xC0FF, 1) & 1; }
  function setHand(state, side, hand, spirit) {
    const s = clone(state);
    s.players[side].hand = hand.slice();
    if (spirit != null) s.players[side].spirit = spirit;
    return s;
  }
  function canPlay(state, id) {
    const side = state.turn, P = state.players[side], c = D.card(id);
    // `code` lets the UI say it in the player's language (e.g. code 'spirit' → t('match.needSpirit', {n: need}))
    if (!c) return { ok: false, code: 'unknown', reason: 'Unknown card' };
    if (state.over) return { ok: false, code: 'over', reason: 'The match is over' };
    if (!cardsOn(state)) return { ok: false, code: 'off', reason: 'Cards are off' };
    if (P.hand.indexOf(id) < 0) return { ok: false, code: 'hand', reason: 'Not in your hand' };
    if (P.cardPlayed || state.pending) return { ok: false, code: 'once', reason: 'One card per turn' };
    if (c.cost > P.spirit) return { ok: false, code: 'spirit', need: c.cost, reason: 'Needs ' + c.cost + ' ' + ((D.ARMIES[P.army] || {}).spiritName || 'Spirit') };
    if (c.type === 'strike') {
      const any = state.board.some(function (p, i) {
        return p && p.side === side && (!c.target.attackerCls || c.target.attackerCls.indexOf(p.cls) >= 0) &&
          moveGen(state, i, false).some(function (m) { return m.type === 'attack'; });
      });
      return any ? { ok: true, strike: true, targets: [] } : { ok: false, code: 'noAttack', reason: 'No attack for this Strike' };
    }
    const t = FX().CARD_FX[id].targets(state, side);
    return t.length ? { ok: true, strike: false, targets: t } : { ok: false, code: 'noTarget', reason: 'No legal target' };
  }
  function strikeChoices(state, from, to, id) {
    const fx = FX().CARD_FX[id];
    if (!fx || !fx.choices) return { max: 0, squares: [] };
    return fx.choices(state, I(state, from), I(state, to));
  }

  // internal helpers for cards.js
  const _ = {
    I, S, NB, cheb, other, geo, terrain, tierOf, cardsOn, spiritOn, riposteOn, restOn, isSkirmish, hasSkill, skillReady, useSkill, skillUsed, skillLimit,
    pieceName, className, armyName, findId, kingIdx, activeEffect, addEffect, removeEffects, wound, hurt, kill, heal, push, roll,
    relocate, spiritAdd, flipSide, logLine, beat, moveGen, oddsIdx, combatCtx, baseHp, DIAG, ORTHO, ALL8,
    elixirOn, materialOn, clockTier, elixirAdd, goalOf, endByTime,
    // V4 (§2.2): the AI's helpers
    opposed, bandOf4, outcome4, simHp4, table4, odds4, combatCtx4, oddsFromCtx,
    // V5
    volleyTarget,
    // V2 (docs/V2-mechanics.md)
    v2, combatCtx2, bandOf2, outcome2, cornered, strikes, jumpedOver, skill2Ready, rankOf,
    // V3 (docs/V3-mechanics.md)
    m3, combatCtx3, bandOf3, outcome3, m3InCheck, m3Val, m3MinorOdds, m3SpellTargets, m3Foot, m3SpellId, m3DropSquares, m3PromoCls, m3Queens, m3Mired, m3Fog, m3InWater, m3SkillReady,
    m3Cells, m3Pick, m3Cands, m3Count, m3Boundary, m3Land, m3LiftCheck, m3NpcSpawn, m3NpcAct, m3NpcAttack, m3NpcSquare,
    // V5 real time
    m3SetSt, m3DropWhy, m3OwnHalf, rtDropWhy, rtTiles, rtSpellTargets, m3Score, odds4, table4
  };

  return { engine: {
    newMatch, legalMoves, legalActions, support, odds, resolveAttack, apply, isOver, duskScore, duskParts, canUndo, perilFor,
    clone, coinFlip, setHand, canPlay, strikeChoices, kingSq, pieceName, bandFace,
    // V4 (docs/V4-combat.md §2.2)
    outcomes, combat4,
    // V3 (docs/V3.md §9.2)
    material, duelOdds, goalState, lessonState, wpTarget, duskRound,
    elixir: function (state, side) { return state.players[side].elixir || 0; },
    canSpecial: function (state, side) { return elixirOn(state) && !state.over && (state.players[side || state.turn].elixir || 0) >= D.ELIXIR.cost; },
    special: function (state, sq) { const i = I(state, sq), p = i >= 0 ? state.board[i] : null; return p ? D.specialFor(p.army, p.cls) : null; },
    // V5 (docs/V5-supers.md §1.2): the super of the piece on sq (roster hero's own, else «Натиск»), and the battle options
    superOf: function (state, sq) { const i = I(state, sq), p = i >= 0 ? state.board[i] : null; return p ? D.superFor(p) : null; },
    supersFor,
    // V2 (docs/V2-mechanics.md): rules version, gifts (§5), the Kings' roll (§6), class skills (§7), growth helpers (§3)
    mech: function (state) { return m4(state) ? 'v4' : m3(state) ? 'v3' : (v2(state) ? 'v2' : 'v1'); },
    m3: M3API,                           // V3 "Brawl" helpers (docs/V3-mechanics.md); see the M3API block
    rt: RTAPI,                           // V5 real time (js/rt.js): targets, dropWhy, tiles, setStatus, setBuffs, setSuper, score
    giftsValid, applyGifts, autoGifts, randomGifts, giftTargets, firstRoll, skillsFor, rankOf,
    rankXp: rankXp2,
    cornered: function (state, sq) { const i = I(state, sq); return i >= 0 && !!state.board[i] && state.board[i].cls === 'K' && cornered(state, i); },
    skillReady2: function (state, from, to) { return skill2Ready(state, I(state, from), I(state, to)); },
    /** display info for a piece object, a square ('e4') or a piece id ('p1-e2'); see data.pieceInfo */
    pieceInfo: function (state, piece, lang) {
      if (typeof piece === 'string') { const i = piece.indexOf('-') > 0 ? findId(state, piece) : I(state, piece); piece = i >= 0 ? state.board[i] : null; }
      return D.pieceInfo(state, piece, lang);
    },
    rosterFor: function (state, piece) { return D.rosterFor(state, piece); },
    _
  } };
});
