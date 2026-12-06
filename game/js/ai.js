/* TIMURAJI · Battle Chess — ai.js (BC.ai)
 * Rookie / Veteran / Warlord (BUILD_SPEC §8, GDD §3.15). Pure: no DOM, no Math.random, no Date.now — the only clock is
 * the one injected by the caller (Warlord's 250 ms budget). Every level reads the same odds() the strike sheet shows and
 * never the dice stream: attacks are expanded into their five bands (forced faces), dice cards into success / failure.
 * The opponent's hand is hidden information, so replies are searched without the opponent's cards or Strikes.
 *
 *   choose(state, level, clock?, opts?) → action          the next action for state.turn (a card first, then the action)
 *   plan(state, level, clock?, opts?)   → {action, value, ranked, ms, nodes, level, timedOut}
 *   evaluate(state, side) → number                         BUILD_SPEC §8.1, antisymmetric: evaluate(s,a) = −evaluate(s,b)
 *   outcomes(state, action) → [{p, state}]                 the chance children the AI uses (no hidden dice read)
 *   ev1(state, action, side) → number                      1-ply expected value
 * opts: { budgetMs (level default), nodes (leaf cap), trainingWheels, beam:{own, reply}, weights:{…WEIGHTS},
 *         timeLeftMs (V3: the match clock; null = no clock), onlyCls:['K'] (lessons: move only these classes) }
 * V3 (docs/V3.md §2.4, §2.7): in the elixir tier every attack the AI returns carries `special` and `power` booleans
 *   (special: C §1.5 pre-pass / post-pass; power: a seeded PERFECT rate per level); material uses Q 9; the late clock
 *   makes a leader careful and a trailer bold; a mission runner (p.runner) heads for rank 1 first.
 *   special(state, action, level) → bool   the post-pass rule, exposed for tests and the UI telegraph
 * V5 (docs/V5-supers.md §5): on tier v4 (two dice + elixir) plan() ends with superPick(): the chosen attack gets exactly
 *   one of plain / {super:true} (the hero's own super) / {special:true} («Натиск»), by exact odds minus an elixir price.
 *   superPick(state, action, level) → action is public (tests, UI telegraph); plan(…, {supers:false}) skips it.
 * V4 (docs/V4-combat.md §8): on tier v4 Quick / vs-AI positions plan() runs the expectimax search below (plan4): K4 board,
 *   chance rows from E.combat4, node-budgeted iterative deepening (Easy 1 ply 1.5k nodes / Normal 2 plies 15k / Hard 3–4
 *   plies 40k), wall cap 80 / 250 / 500 ms only when a clock is passed (opts.deterministic:true ignores it). In v4 the
 *   legacy opts.budget, opts.casual / slack / kingSafePly are ignored (the owner asked for a strong Normal); opts.budgetMs
 *   lowers the cap, opts.nodes overrides the node budget, opts.onlyCls and opts.timeLeftMs are honoured. plan() adds
 *   {v4:true, depth, nodes, ranked}. Missions (cfg.skirmish) and every other tier keep the search below.
 * V2 (docs/V2-mechanics.md §9, cfg.mech 'v2'): plan2 — expectimax on engine states (see the V2 search section); K4 is off.
 * V3 (docs/V3-mechanics.md §10, cfg.mech 'v3'): plan3 — plan2's search plus rob / recruit / drops / elixir supers; a spell
 *   comes back first as its own action ({type:'spell'}, the turn goes on: call choose() again), the rank-3 class promotion
 *   ({type:'promo3'}) by rule. See the V3 search section.
 * Warlord: own beam 16 by 1-ply EV (≤ 3 Strike/Fate variants per attack) + every playable card / Commander followed by its
 * best actions → chance → the opponent's best reply (beam 12, ordered by a quick EV) → chance → leaf + ½ × the mover's best
 * capture. (BUILD_SPEC §8.2 says 12 × 8; widened inside the 250 ms budget for the P9 ladder — see the dated note there.)
 */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js','./rng.js','./data.js','./data-campaign.js','./engine.js','./cards.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* missing file */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  const D = BC.data, RNG = BC.rng;
  function E() { return BC.engine; }
  function X() { return BC.engine._; }
  function C() {
    if (BC.cards) return BC.cards;
    if (typeof module === 'object' && typeof require === 'function') { const m = require('./cards.js'); if (m && m.cards) { BC.cards = m.cards; return m.cards; } }
    throw new Error('cards.js is not loaded');
  }

  const BANDS = ['riposte', 'repelled', 'clash', 'hit', 'cut'];
  const FAIL_FACES = [10, 10, 10, 10, 10, 10, 10, 10];       // extra d20s inside an attack (Iron Club): assume they miss
  const WIN = 1000;
  /** evaluation weights (BUILD_SPEC §8.1 shapes; tuned by self-play, see GDD §8 notes). plan(…, {weights}) overrides. */
  const WEIGHTS = { king: 4, armour: 1.5, danger: 1, shelter: 0.12, home: 0.25, wp: 1.2, wpScale: 0, near: 3, spirit: 0.15,
    fate: 0.4, fort: 0.5, dusk: 1.5, tactical: 0.5, press: 2, capSwing: 3, brawl: 0.8 };
  let CW = WEIGHTS;
  let LATE = 0;                     // V3 late-clock factor for the current decision: clamp(1 − timeLeftMs / 60000, 0, 1)
  const SPV = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 12 };     // C §1.5 special values (V3: MATERIAL with K = 12)
  const PERFECT_RATE = { rookie: 0.30, veteran: 0.55, warlord: 0.80 };
  const LEVELS = {
    rookie:  { id: 'rookie',  names: { tokugawa: 'Ashigaru', maurya: 'Padāti' },   budgetMs: 30 },
    veteran: { id: 'veteran', names: { tokugawa: 'Samurai',  maurya: 'Senāpati' }, budgetMs: 80 },
    warlord: { id: 'warlord', names: { tokugawa: 'Shogun',   maurya: 'Samrāṭ' },   budgetMs: 250 }
  };

  function other(side) { return side === 'p1' ? 'p2' : 'p1'; }
  /** a "typical hit" in hearts (move ordering / King danger). V4: the HIT band's damage (2 + POW) */
  function strIn(s, p) { return X().opposed(s) ? D.COMBAT4.BASE_DMG.hit + D.COMBAT4.CLS[p.cls].pow : D.CLASSES[p.cls].str; }

  // ------------------------------------------------------------------ evaluation (§8.1)
  /** material value of a non-King piece; skirmish leaders count as small Kings */
  function pieceVal(s, p) {
    let v = C().fullVal(p);
    if (p.leader && p.cls !== 'K') v += 6;
    return v;
  }
  /** can the piece on i attack square k next turn? (cheap geometry, confirmed by the engine's move generator) */
  function attacks(s, i, k) {
    const p = s.board[i], N = s.size;
    const dc = (k % N) - (i % N), dr = Math.floor(k / N) - Math.floor(i / N);
    const adc = dc < 0 ? -dc : dc, adr = dr < 0 ? -dr : dr;
    let geo = false;
    switch (p.cls) {
      case 'P': geo = adc === 1 && dr === (p.side === 'p1' ? 1 : -1); break;
      case 'N': geo = (adc === 1 && adr === 2) || (adc === 2 && adr === 1); break;
      case 'K': geo = adc <= 1 && adr <= 1; break;
      case 'B': geo = adc === adr || (p.skills.length > 0 && (dc === 0 || dr === 0)); break;
      case 'R': geo = dc === 0 || dr === 0; break;
      default: geo = adc === adr || dc === 0 || dr === 0;
    }
    if (!geo) return false;
    const ms = X().moveGen(s, i, false);
    for (let j = 0; j < ms.length; j++) if (ms[j].to === k && ms[j].type === 'attack') return true;
    return false;
  }
  /** expected King hearts at risk from every enemy piece that can attack side's King next turn */
  function kingDanger(s, side, k) {
    const K = s.board[k];
    let d = 0;
    for (let i = 0; i < s.board.length; i++) {
      const q = s.board[i];
      if (!q || q.side === side) continue;
      if (!attacks(s, i, k)) continue;
      const o = X().oddsIdx(s, i, k, {});
      d += o.hit * strIn(s, q) * (K.armour ? 1 : 3) + (K.armour ? 0 : o.kill * 4);
    }
    return d;
  }

  /** skirmish pressure for `side`: rank-and-file closing on the enemy leader (or King), so a 12-round fight is a fight, not a stand-off */
  function pressure(s, side) {
    const N = s.size, b = s.board, opp = other(side);
    let lead = -1;
    for (let i = 0; i < b.length; i++) { const q = b[i]; if (q && q.side === opp && (q.leader || q.cls === 'K')) { lead = i; if (q.leader) break; } }
    if (lead < 0) return 0;
    const lc = lead % N, lr = Math.floor(lead / N);
    let pr = 0;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p || p.side !== side || p.cls === 'K' || p.leader) continue;
      const d = Math.max(Math.abs(i % N - lc), Math.abs(Math.floor(i / N) - lr));
      pr += 0.07 * (N - d) + 0.04 * homeDist(s, i, side);
    }
    return pr;
  }
  function homeDist(s, i, side) { const r = Math.floor(i / s.size); return side === 'p1' ? r : s.size - 1 - r; }
  /** Eval from `side`'s point of view. Terminal ±1000; a King's Duel ending is a coin flip (0). */
  function evaluate(s, side, w, o) {
    const opp = other(side), W = w || CW;
    if (s.over) {
      if (s.over.reason === 'duel' || s.over.winner == null) return 0;     // a legacy duel is a coin flip; a V3 draw is 0
      return s.over.winner === side ? WIN : -WIN;
    }
    const late = o && o.timeLeftMs !== undefined ? lateOf(s, o.timeLeftMs) : LATE;
    const B = D.BOARDS[s.cfg.board], N = s.size, b = s.board, T = X().terrain(s), tier = X().tierOf(s);
    let mat = 0, kOwn = -1, kOpp = -1, fortsOwn = 0, fortsOpp = 0, adv = 0, shelterOwn = 0, shelterOpp = 0;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p) continue;
      const sg = p.side === side ? 1 : -1;
      if (p.cls === 'K') { if (sg > 0) kOwn = i; else kOpp = i; continue; }
      mat += sg * pieceVal(s, p);
      if (p.cls === 'N' || p.cls === 'B' || p.cls === 'Q') {   // development and centre (small)
        const r = Math.floor(i / N), c = i % N, home = p.side === 'p1' ? 0 : N - 1, m = (N - 1) / 2;
        adv += sg * ((r !== home && p.cls !== 'Q' ? 0.12 : 0) + 0.04 * (m - Math.max(Math.abs(c - m), Math.abs(r - m))));
      }
      if (tier.forts && T.fort[i]) { if (sg > 0) fortsOwn++; else fortsOpp++; }
      if (p.cls === 'P' && !p.turncoat) {          // pawn advance: small, sharp near promotion
        const r = Math.floor(i / N), steps = p.side === 'p1' ? r - 1 : N - 2 - r, toGo = N - 2 - steps;
        adv += sg * (0.05 * steps + (toGo <= 1 ? 0.5 : 0));
      }
    }
    let v = mat;
    // King: hearts, armour, shelter, danger (danger counts fully when the threatening side is to move)
    const KO = kOwn >= 0 ? b[kOwn] : null, KE = kOpp >= 0 ? b[kOpp] : null;
    if (KO) {
      v += -W.king * (KO.maxHp - KO.hp) + W.armour * (KO.armour ? 1 : 0);
      const nb = X().NB(s, kOwn);
      for (let j = 0; j < nb.length; j++) { const q = b[nb[j]]; if (q && q.side === side) shelterOwn++; }
      v -= W.danger * kingDanger(s, side, kOwn) * (s.turn === opp ? 1 : 0.35);
    }
    if (KE) {
      v += W.king * (KE.maxHp - KE.hp) - W.armour * (KE.armour ? 1 : 0);
      const nb = X().NB(s, kOpp);
      for (let j = 0; j < nb.length; j++) { const q = b[nb[j]]; if (q && q.side === opp) shelterOpp++; }
      v += W.danger * kingDanger(s, opp, kOpp) * (s.turn === side ? 1 : 0.35);
    }
    v += W.shelter * (Math.min(3, shelterOwn) - Math.min(3, shelterOpp));
    if (KO) v -= W.home * homeDist(s, kOwn, side);         // a King who wanders out is a King in danger
    if (KE) v += W.home * homeDist(s, kOpp, opp);
    v += adv;
    // WP race
    const P = s.players[side], Q = s.players[opp];
    // (wpScale: a War Point is worth more on a board with a smaller target)
    const tgt = E().wpTarget(s);
    v += W.wp * (W.wpScale && tgt ? Math.pow(10 / tgt, W.wpScale) : 1) * (P.wp - Q.wp);
    if (tgt) {
      if (P.wp >= tgt - 2) v += W.near;
      if (Q.wp >= tgt - 2) v -= W.near;
    }
    // V3 §2.7: the clock is running out — points (material), King hearts and King stars (the Duel) start to matter
    if (late > 0) v += late * (1.5 * (P.wp - Q.wp) + 1.0 * ((KO ? KO.hp : 0) - (KE ? KE.hp : 0)) + 0.5 * ((KO ? KO.stars : 0) - (KE ? KE.stars : 0)));
    if (X().isSkirmish(s)) {
      v += 0.6 * (P.captured.length - Q.captured.length);   // rout race
      v += W.press * (pressure(s, side) - pressure(s, opp));  // campaign fights are short brawls: close in on the enemy leader
      // the round cap looms: whoever would lose on the cap (WP, then the side that started the fight) must force the issue
      const capN = (s.cfg.skirmish && s.cfg.skirmish.cap) || B.roundCap || 12, left = capN - s.round;
      if (left <= 6) {
        const init = (s.cfg.skirmish && s.cfg.skirmish.initiator) || 'p1';
        const capWinner = P.wp !== Q.wp ? (P.wp > Q.wp ? side : opp) : other(init);
        v += (capWinner === side ? 1 : -1) * W.capSwing * (6 - Math.max(0, left)) / 6;
      }
    }
    // Spirit at the cap wastes the next Dawn, so the 6th point is worth nothing extra
    const cap = D.SPIRIT_CAP - 1;
    v += W.spirit * (Math.min(P.spirit, cap) - Math.min(Q.spirit, cap)) + W.fate * (P.fate - Q.fate);
    // forts, Dusk
    const dk = E().duskRound(s), nearDusk = dk && s.round > dk - 4;
    v += W.fort * (fortsOwn - fortsOpp) * (nearDusk ? 2 : 1);
    if (nearDusk) v += W.dusk * (E().duskScore(s, side) - E().duskScore(s, opp));
    return v;
  }

  // ------------------------------------------------------------------ chance children
  function attackOdds(s, a) {
    if (a.type === 'skill') return E().odds(s, a.from, a.to, { shot: true });
    return E().odds(s, a.from, a.to, { strike: a.strike, fate: a.fate, skill: a.skill, special: !!a.special, power: !!a.power });
  }
  function isAttack(a) { return a.type === 'attack' || (a.type === 'skill' && a.id === 'arquebus'); }
  function isCommand(a) { return a.type === 'card' || a.type === 'commander' || a.type === 'stratagem'; }

  /** p(success) of a card's d20 roll from its roll event ("11+", "+n") */
  function rollP(ev) { const need = ev.need - (ev.bonus || 0); return Math.max(0, Math.min(1, (21 - need) / 20)); }

  const SIM = { sim: true };
  /** [{p, state}] — the children the AI is allowed to see */
  function outcomes(s, a) {
    if (isAttack(a) && X().opposed(s)) {        // V4 (docs/V4-combat.md §2.2): exact result rows, each forced by its rep pair
      const rows = E().outcomes(s, a.from, a.to, a.type === 'skill' ? { shot: true } : { strike: a.strike, fate: a.fate, skill: a.skill, special: !!a.special, power: !!a.power });
      const out = [];
      for (let k = 0; k < rows.length; k++) {
        const r = rows[k];
        out.push({ p: r.p, state: E().apply(s, Object.assign({}, a, { faces: r.rep.concat(FAIL_FACES) }), SIM).state, band: r.kind, kind: r.kind });
      }
      return out;
    }
    if (isAttack(a)) {
      const o = attackOdds(s, a), out = [];
      for (let k = 0; k < BANDS.length; k++) {
        const bnd = BANDS[k], p = o.p[bnd];
        if (!(p > 0)) continue;
        const f = o.faces[bnd][0];
        const act = Object.assign({}, a, { face: f, face2: f, faces: FAIL_FACES });
        out.push({ p, state: E().apply(s, act, SIM).state, band: bnd });
      }
      return out;
    }
    if (isCommand(a)) {
      const hi = E().apply(s, Object.assign({}, a, { faces: [20, 20, 20, 20, 20, 20, 20, 20] }), SIM);
      const roll = hi.events.find(function (e) { return e.t === 'roll'; });
      if (!roll) return [{ p: 1, state: hi.state }];
      const p = rollP(roll);
      const lo = E().apply(s, Object.assign({}, a, { faces: [1, 1, 1, 1, 1, 1, 1, 1] }), SIM);
      const out = [];
      if (p > 0) out.push({ p, state: hi.state });
      if (p < 1) out.push({ p: 1 - p, state: lo.state });
      return out;
    }
    return [{ p: 1, state: E().apply(s, a, SIM).state }];
  }

  // ------------------------------------------------------------------ search context
  function Ctx(opts, clock, budgetMs) {
    this.clock = typeof clock === 'function' ? clock : null;
    this.t0 = this.clock ? this.clock() : 0;
    this.budget = budgetMs;
    this.nodes = 0;
    this.maxNodes = opts.nodes || Infinity;
    this.timedOut = false;
  }
  Ctx.prototype.out = function () {
    if (this.timedOut) return true;
    if (this.nodes > this.maxNodes) { this.timedOut = true; return true; }
    if (this.clock && this.clock() - this.t0 > this.budget) { this.timedOut = true; return true; }
    return false;
  };
  Ctx.prototype.ms = function () { return this.clock ? this.clock() - this.t0 : 0; };

  function mobility(s, side) {
    let n = 0;
    for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && p.side === side) n += X().moveGen(s, i, false).length; }
    return n;
  }
  /** value of a child for `side` (+ root-only mobility) */
  function leaf(s, side, ctx, mob) {
    if (ctx) ctx.nodes++;
    let v = evaluate(s, side);
    if (mob && !s.over) v += 0.03 * mobility(s, side);
    return v;
  }
  function ev1(s, a, side, ctx, mob) {
    const ch = outcomes(s, a);
    let v = 0;
    for (let k = 0; k < ch.length; k++) v += ch[k].p * leaf(ch[k].state, side, ctx, mob);
    return v;
  }

  /** cheap attack gain for move ordering (attacker's view; no apply) */
  function quickAttack(s, a, o) {
    o = o || attackOdds(s, a);
    const att = s.board[X().I(s, a.from)], def = s.board[X().I(s, a.to)];
    if (!att || !def) return 0;
    const CC = C();
    let g;
    if (def.cls === 'K') g = o.kill * 200 + (o.hit - o.kill) * CC.dmgValue(def, strIn(s, att));
    else g = o.kill * (pieceVal(s, def) + 1.2 * wpOf(s, def)) + Math.max(0, o.hit - o.kill) * CC.dmgValue(def, strIn(s, att)) * 0.8;
    const aV = att.cls === 'K' ? 12 : pieceVal(s, att) + 1.2 * wpOf(s, att);
    g -= o.attDeath * aV + Math.max(0, o.bleed - o.attDeath) * (att.cls === 'K' ? 4 : 0.5 * CC.val(att) / att.maxHp);
    if (a.fate) g -= 0.4;
    if (a.strike) g -= 0.3 * D.card(a.strike).cost;
    return g;
  }
  /** points the captor would score for piece p (V3 material tier: MATERIAL; legacy: WP + stars) */
  function wpOf(s, p) { return X().materialOn(s) ? (D.MATERIAL[p.cls] || 0) : (D.WP[p.cls] || 0) + p.stars; }
  /** V3 §2.7 late-clock nudge for a root candidate (deterministic) */
  function clockAdj(s, a) {
    if (!(LATE > 0) || !isAttack(a)) return 0;
    const side = s.turn, lead = s.players[side].wp - s.players[other(side)].wp;
    const att = s.board[X().I(s, a.from)], def = s.board[X().I(s, a.to)];
    if (!att || !def) return 0;
    if (lead > 0 && attackOdds(s, a).hit < 0.75) return -LATE * 0.5 * SPV[att.cls];
    if (lead <= -3) return LATE * 0.5 * SPV[def.cls];
    return 0;
  }
  function lateOf(s, ms) { return ms == null || !X().clockTier(s) ? 0 : Math.max(0, Math.min(1, 1 - ms / 60000)); }
  /** what `side` threatens: idx → best quick gain against that square (for reply ordering: escapes) */
  function threatMap(s, side) {
    const map = {};
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (!p || p.side !== side) continue;
      const ms = X().moveGen(s, i, false);
      for (let j = 0; j < ms.length; j++) {
        if (ms[j].type !== 'attack') continue;
        const t = ms[j].to;
        const g = quickAttack(s, { type: 'attack', from: X().S(s, i), to: X().S(s, t) }, X().oddsIdx(s, i, t, {}));
        if (!(map[t] >= g)) map[t] = g;
      }
    }
    return map;
  }
  /** opponent replies (no hidden cards / Strikes), ordered by a quick 1-ply gain, top n */
  function replies(s, n) {
    const acts = E().legalActions(s, { cards: false, strikes: false, fate: true, skills: true });
    if (acts.length <= n) return acts;
    const side = s.turn, thr = threatMap(s, other(side)), kI = X().kingIdx(s, side);
    const scored = acts.map(function (a, idx) {
      let g = 0;
      if (isAttack(a)) g = quickAttack(s, a);
      else if (a.type === 'move') {
        const from = X().I(s, a.from), to = X().I(s, a.to);
        if (thr[from] > 0) g += thr[from] * (thr[to] > 0 ? 0.3 : 0.9);
        else if (thr[to] > 0) g -= thr[to] * 0.5;
        if (from === kI) g += 0.05;
        if (a.promo === 'Q') g += 5;
        else if (a.promo) g -= 1;
      } else if (a.type === 'rest') {
        const p = s.board[X().I(s, a.sq)];
        g = p.cls === 'K' ? 2 : 0.2;
      }
      return { a, g, idx };
    });
    scored.sort(function (x, y) { return (y.g - x.g) || (x.idx - y.idx); });
    return scored.slice(0, n).map(function (x) { return x.a; });
  }
  /** Warlord's horizon patch: the side to move at a leaf also owns its best capture (quick EV, ×0.5) */
  function tacticalLeaf(s, side, ctx) {
    if (ctx) ctx.nodes++;
    let v = evaluate(s, side);
    if (s.over) return v;
    const mover = s.turn, thr = threatMap(s, mover);
    let best = 0;
    for (const k in thr) if (thr[k] > best) best = thr[k];
    best = Math.min(best, 30);
    return v + (mover === side ? CW.tactical : -CW.tactical) * best;
  }
  /** opponent's best reply (they maximise their own EV) → value for `side` */
  function replyValue(s, side, ctx, n) {
    if (s.over) return evaluate(s, side);
    if (s.turn === side) return leaf(s, side, ctx, false);      // pending second action etc.
    const rs = replies(s, n);
    if (!rs.length) return leaf(s, side, ctx, false);
    let worst = Infinity;
    for (let k = 0; k < rs.length; k++) {
      const ch = outcomes(s, rs[k]);
      let v = 0;
      for (let j = 0; j < ch.length; j++) v += ch[j].p * tacticalLeaf(ch[j].state, side, ctx);
      if (v < worst) worst = v;
      if (worst <= -WIN) break;
    }
    return worst;
  }

  // ------------------------------------------------------------------ candidates
  function seeded(s, salt) {
    return RNG.mulberry32(RNG.hash32((s.cfg.seed ^ 0xA1A1) >>> 0, (s.ply * 8 + (s.players[s.turn].cardPlayed ? 1 : 0)) >>> 0, salt >>> 0));
  }
  function key(a) { return a.type + ':' + (a.from || a.sq || a.id || '') + '>' + (a.to || ''); }

  /** non-strike card / Commander / stratagem candidates: one per id, aiScore's targets (or the first legal set) */
  function commandCands(s, acts) {
    const side = s.turn, byId = {}, CC = C();
    acts.forEach(function (a) {
      if (!isCommand(a)) return;
      const id = a.type === 'commander' ? 'commander' : a.type + ':' + a.id;
      (byId[id] = byId[id] || []).push(a);
    });
    const out = [];
    Object.keys(byId).forEach(function (id) {
      const list = byId[id], a0 = list[0];
      let fx;
      if (a0.type === 'card') fx = CC.CARD_FX[a0.id];
      else if (a0.type === 'commander') fx = CC.COMMANDER_FX[D.ARMIES[s.players[side].army].commander];
      else fx = CC.STRAT_FX[a0.id];
      let sc = fx && fx.aiScore ? fx.aiScore(s, side) : { value: 0, targets: null };
      let pick = null;
      if (sc.targets) pick = list.find(function (a) { return sameSet(a.targets, sc.targets); }) || null;
      if (!pick) pick = list[0];
      out.push({ a: pick, score: sc.value });
    });
    out.sort(function (x, y) { return y.score - x.score; });
    return out;
  }
  function sameSet(x, y) {
    if ((x || []).length !== (y || []).length) return false;
    return x.slice().sort().join(',') === y.slice().sort().join(',');
  }

  /** root ranking of main actions by 1-ply EV (with mobility) */
  function rankMains(s, acts, side, ctx) {
    const out = [], skirm = X().isSkirmish(s);
    for (let k = 0; k < acts.length; k++) {
      const a = acts[k];
      if (isCommand(a)) continue;
      // campaign skirmishes reward the brawl itself (GDD §4.15: short fights): an attack carries a small aggression bonus
      out.push({ a, v: ev1(s, a, side, ctx, true) + (skirm && isAttack(a) ? CW.brawl : 0) + clockAdj(s, a), k });
    }
    out.sort(function (x, y) { return (y.v - x.v) || (x.k - y.k); });
    return out;
  }
  /** a card followed by its best actions in each dice branch: {a, v, branches:[{p, state, mains:[{a, v}]}]} */
  function composite(s, cmd, side, ctx, k) {
    const ch = outcomes(s, cmd);
    const br = [];
    let v = 0;
    for (let j = 0; j < ch.length; j++) {
      const s2 = ch[j].state;
      if (s2.over || s2.turn !== side) { v += ch[j].p * leaf(s2, side, ctx, true); br.push({ p: ch[j].p, state: s2, mains: [] }); continue; }
      const r = rankMains(s2, E().legalActions(s2), side, ctx);
      if (!r.length) continue;
      v += ch[j].p * r[0].v;
      br.push({ p: ch[j].p, state: s2, mains: topVariants(r, k) });
    }
    return { a: cmd, v, branches: br, composite: true };
  }
  /** the first n entries of a ranking with at most 3 variants (Strike / Fate) of the same attack */
  function topVariants(ranked, n) {
    const per = {}, out = [];
    for (let k = 0; k < ranked.length && out.length < n; k++) {
      const kk = key(ranked[k].a);
      per[kk] = (per[kk] || 0) + 1;
      if (per[kk] <= 3) out.push(ranked[k]);
    }
    return out;
  }
  /** depth-2 value of a main action: chance → the opponent's best reply (beam) → chance → tactical leaf; null on timeout */
  function depth2(st, a, side, ctx, beamReply) {
    const ch = outcomes(st, a);
    let v = 0;
    for (let j = 0; j < ch.length; j++) {
      if (ctx.out()) return null;
      const cs = ch[j].state;
      v += ch[j].p * (cs.over ? evaluate(cs, side) : replyValue(cs, side, ctx, beamReply));
    }
    return v;
  }

  // ------------------------------------------------------------------ levels
  function onlyAction(acts) { return acts.length === 1 ? acts[0] : null; }
  function headline(o) { return o.kill > 0 ? o.kill : o.hit; }

  function rookie(s, opts, ctx) {
    const side = s.turn, rnd = seeded(s, 0x7001), P = s.players[side];
    const acts = rootActs(s, opts, { cards: true, strikes: true, fate: true, skills: true });
    const one = onlyAction(acts);
    if (one) return { action: one, value: 0 };
    // never attacks below 45% (the headline the strike sheet shows), except a King
    let mains = acts.filter(function (a) {
      if (isCommand(a) || a.strike || a.fate) return false;
      if (!isAttack(a)) return true;
      const def = s.board[X().I(s, a.to)];
      return def.cls === 'K' || headline(attackOdds(s, a)) >= 0.45;
    });
    if (!mains.length) mains = acts.filter(function (a) { return !isCommand(a) && !a.strike && !a.fate; });
    if (!mains.length) mains = acts.filter(function (a) { return a.type !== 'commander'; });
    const ranked = mains.map(function (a, k) { return { a, v: ev1(s, a, side, ctx, false) + clockAdj(s, a), k }; });
    const vmax = Math.max.apply(null, ranked.map(function (x) { return x.v; }));
    const T = 1.5;
    let tot = 0;
    ranked.forEach(function (x) { x.w = Math.exp((x.v - vmax) / T); tot += x.w; });
    let r = rnd() * tot, pick = ranked[ranked.length - 1];
    for (let k = 0; k < ranked.length; k++) { r -= ranked[k].w; if (r <= 0) { pick = ranked[k]; break; } }
    // a random affordable card on 35% of turns (Tier ≥ 2), never the Commander; training wheels honoured
    const wheels = opts.trainingWheels && (P.wp - s.players[other(side)].wp >= 4);
    const cardTurn = X().tierOf(s).cards && !P.cardPlayed && !s.pending && !wheels && rnd() < 0.35;
    if (cardTurn) {
      const hand = P.hand.filter(function (id) { return D.card(id).cost <= P.spirit; });
      if (hand.length) {
        const id = hand[Math.floor(rnd() * hand.length)], c = D.card(id);
        if (c.type === 'strike') {
          const withStrike = acts.find(function (a) { return a.type === 'attack' && a.from === pick.a.from && a.to === pick.a.to && a.strike === id && !a.fate; });
          if (withStrike) return { action: withStrike, value: pick.v, card: id };
        } else {
          const sets = acts.filter(function (a) { return a.type === 'card' && a.id === id; });
          if (sets.length) return { action: sets[Math.floor(rnd() * sets.length)], value: pick.v, card: id };
        }
      }
    }
    return { action: pick.a, value: pick.v, ranked };
  }

  function veteran(s, opts, ctx) {
    const side = s.turn, rnd = seeded(s, 0x7002), P = s.players[side];
    const acts = rootActs(s, opts, { cards: true, strikes: true, fate: true, skills: true });
    const one = onlyAction(acts);
    if (one) return { action: one, value: 0 };
    // Fate only when it lifts the kill chance on a target worth ≥ 3 or the King
    const mains = acts.filter(function (a) {
      if (isCommand(a)) return false;
      if (!a.fate) return true;
      const def = s.board[X().I(s, a.to)];
      if (def.cls !== 'K' && C().val(def) < 3) return false;
      const base = attackOdds(s, Object.assign({}, a, { fate: false })), up = attackOdds(s, a);
      return up.kill > base.kill || (def.cls === 'K' && up.hit > base.hit);
    });
    const ranked = rankMains(s, mains, side, ctx);
    if (!ranked.length) return { action: acts[0], value: 0 };
    // − 0.8 × the opponent's best single reply (their 1-ply EV gain) on the top 16
    const top = ranked.slice(0, 16);
    top.forEach(function (x) {
      const ch = outcomes(s, x.a);
      let pen = 0;
      for (let k = 0; k < ch.length; k++) {
        const c = ch[k].state;
        if (c.over || c.turn === side) continue;
        const base = evaluate(c, side);
        const rs = replies(c, 3);
        let worst = base;
        rs.forEach(function (r) { const v = ev1(c, r, side, ctx, false); if (v < worst) worst = v; });
        pen += ch[k].p * (base - worst);
      }
      x.s = x.v - 0.8 * pen;
    });
    top.sort(function (x, y) { return (y.s - x.s) || (x.k - y.k); });
    let best = top.length > 1 && rnd() < 0.15 ? top[1] : top[0];
    /* casual Normal (Quick Battle vs a person): no shots at the King in the opening, and 30% of the time one of the
       next three choices instead of the best — still a fight, never a sub-minute rout */
    if (opts.casual) {
      let pool = top;
      if (s.ply < (opts.kingSafePly || 8)) {
        const nk = top.filter(function (x) { return !(isAttack(x.a) && s.board[X().I(s, x.a.to)] && s.board[X().I(s, x.a.to)].cls === 'K'); });
        if (nk.length) pool = nk;
      }
      best = pool[0];
      if (pool.length > 1 && rnd() < (opts.slack != null ? opts.slack : 0.3)) best = pool[1 + Math.floor(rnd() * Math.min(3, pool.length - 1))];
    }
    // card heuristics before the action: Commander at aiScore ≥ 4, stratagems ≥ 1.5, cards ≥ 1
    if (!P.cardPlayed && !s.pending) {
      const cmds = commandCands(s, acts);
      for (let k = 0; k < cmds.length; k++) {
        const c = cmds[k], a = c.a;
        const need = a.type === 'commander' ? 4 : (a.type === 'stratagem' ? 1.5 : 1.0);
        if (c.score >= need) return { action: a, value: c.score, card: a.id || 'commander' };
      }
    }
    return { action: best.a, value: best.s, ranked: top };
  }

  function warlord(s, opts, ctx) {
    const side = s.turn, rnd = seeded(s, 0x7003);
    const beamOwn = (opts.beam && opts.beam.own) || 16, beamReply = (opts.beam && opts.beam.reply) || 12;
    const acts = rootActs(s, opts, { cards: true, strikes: true, fate: true, skills: true });
    const one = onlyAction(acts);
    if (one) return { action: one, value: 0 };
    const ranked = rankMains(s, acts, side, ctx);
    const beam = topVariants(ranked, beamOwn);
    const fallback = ranked.length ? ranked[0] : { a: acts[0], v: 0 };
    let best = null, done = 0, stop = false;
    const order = beam.slice();
    // 1) plain actions at depth 2
    for (let k = 0; k < order.length; k++) {
      const c = order[k], v = depth2(s, c.a, side, ctx, beamReply);
      if (v === null) { stop = true; break; }
      done++;
      c.d2 = v + rnd() * 0.05;                       // ε = 0.05 seeded tie-break
      if (!best || c.d2 > best.d2) best = c;
    }
    // 2) full card and Commander enumeration: every playable id, followed in each dice branch by its 2 best 1-ply
    //    actions and the 3 best plain actions found above (when still legal)
    const plainTop = order.filter(function (c) { return c.d2 != null; }).sort(function (x, y) { return y.d2 - x.d2; }).slice(0, 3);
    const cmds = stop ? [] : commandCands(s, acts);
    for (let k = 0; k < cmds.length && k < 5 && !stop; k++) {
      if (cmds[k].score === -Infinity) continue;
      if (ctx.out()) break;
      const c = composite(s, cmds[k].a, side, ctx, 2);
      order.push(c);
      c.branches.forEach(function (br) {
        if (!br.mains.length) return;
        const legal = {};
        E().legalActions(br.state).forEach(function (a) { legal[JSON.stringify(a)] = a; });
        const have = {};
        br.mains.forEach(function (m) { have[JSON.stringify(m.a)] = true; });
        plainTop.forEach(function (pc) { const kk = JSON.stringify(pc.a); if (legal[kk] && !have[kk]) { have[kk] = true; br.mains.push({ a: pc.a }); } });
      });
      let v = 0, ok = true;
      for (let b = 0; b < c.branches.length && ok; b++) {
        const br = c.branches[b];
        if (!br.mains.length) { v += br.p * evaluate(br.state, side); continue; }
        let bv = -Infinity;
        for (let m = 0; m < br.mains.length; m++) {
          const x = depth2(br.state, br.mains[m].a, side, ctx, beamReply);
          if (x === null) { ok = false; break; }
          if (x > bv) bv = x;
        }
        v += br.p * bv;
      }
      if (!ok) break;
      done++;
      c.d2 = v + rnd() * 0.05;
      if (!best || c.d2 > best.d2) best = c;
    }
    if (!best) return { action: fallback.a, value: fallback.v, timedOut: true, depth: 1 };
    return { action: best.a, value: best.d2, timedOut: ctx.timedOut, depth: 2, searched: done, of: order.length,
      ranked: order.filter(function (c) { return c.d2 != null; }).sort(function (x, y) { return y.d2 - x.d2; }) };
  }

  // ================================================================== V4 search (docs/V4-combat.md §8, owner point O6)
  /* Quick / vs-AI matches on tier v4 ("simple" positions: no mission rules, terrain, effects or campaign skills) are
   * searched on a compact copy of the board (K4 below) that mirrors the engine's v4 rules exactly: moves, castling, the
   * opposed-roll result rows of E.combat4 (≤ 6 per attack, each a set of resulting hearts/armour), K.O. move-in, promotion,
   * stars and Legend, elixir (+1 per own turn, +1 per loss, special −5) and regicide. tests/ai-v4.test.js replays random
   * games through both and compares every square.
   *   expectimax: max nodes = the side to move; chance nodes = the attack's result rows (p from 400 face pairs).
   *   iterative deepening bounded by a NODE budget (deterministic: same state + seed ⇒ same move on any machine); a wall
   *   clock (browser only, when plan() gets a clock) only trims a search that runs over on a slow phone.
   *   alpha-beta on max nodes, ordering (TT move, winning attacks, escapes, killers), a per-call transposition table,
   *   capture quiescence, beams below the root. Missions and other rich positions keep the V3 search (legacy path). */
  const L4 = {
    rookie:  { depth: 2, q: 1, nodes: 2500,  mxNodes: 2500,   cap: 150, beam: [99, 99, 10], qcaps: [2] },
    veteran: { depth: 5, q: 2, nodes: 24000, mxNodes: 16000,  cap: 350, beam: [99, 99, 16, 10, 8], qcaps: [3, 1], nm: true },
    warlord: { depth: 8, q: 3, nodes: 45000, mxNodes: 120000, cap: 600, beam: [99, 99, 24, 14, 10, 8, 6], qcaps: [3, 2, 1], nm: true }
  };
  /* A won match in V4 pawn units. Calibrated, not 1000: nearly every match ends at 0:00 where a lead of 6+ is already a
     win, so a sure regicide is worth about as much as a big material edge; with 1000 the search traded a Rook for a 6 %
     King hunt. (The legacy search keeps WIN = 1000; evaluate() too.) */
  const WIN4 = 50;
  let PRESS = 0.1;                    // tuning hook (tools/selfplay.js experiments): weight of the contact-pressure term
  const TUNE = { adv: 0.02, duel: 1, easyTac: 0.2, easyGap: 1.2 };          // evaluation knobs read at run time (tools/selfplay.js experiments: AI_TUNE='{"adv":0.1}')
  const K4 = (function () {
    const CL = ['', 'P', 'N', 'B', 'R', 'Q', 'K'], CODE = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6 };
    const MAT = [0, 1, 3, 3, 5, 9, 0];
    const VAL = [0, 1, 3.25, 3.25, 5, 9, 0];      // eval value: minors a touch above 3 (no forks in a dice game, but they fight like 3s)
    const D_PRIZE = D.DUEL_PRIZE || 5, TU_W = 25;
    // a wounded piece is worth a little less to its side (it dies sooner), but a K.O. still scores its full material,
    // so the discount stays small (the contract's 0.45 made a 1 ❤ Rook worth 3.5 and hid the finishing blow)
    const WOUND = 0.2, KHP = 0.6;
    const KOV = WIN4;                             // what a K.O. on the King is worth in threat terms (the match ends)
    const T_MOVE = 0, T_ATK = 1, T_CASTLE = 2, T_PASS = 3;
    const WINV = WIN4;

    // ---------------------------------------------------------------- geometry
    const GEOS = {};
    function geom(N) {
      let g = GEOS[N];
      if (g) return g;
      const NN = N * N, kn = [], kg = [], rays = [];
      const KD = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
      const DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let i = 0; i < NN; i++) {
        const c = i % N, r = (i - c) / N, a = [], b = [];
        KD.forEach(function (d) { const cc = c + d[0], rr = r + d[1]; if (cc >= 0 && rr >= 0 && cc < N && rr < N) a.push(rr * N + cc); });
        DIRS.forEach(function (d) { const cc = c + d[0], rr = r + d[1]; if (cc >= 0 && rr >= 0 && cc < N && rr < N) b.push(rr * N + cc); });
        kn.push(Int16Array.from(a)); kg.push(Int16Array.from(b));
        const rr8 = [];
        DIRS.forEach(function (d) {
          const l = [];
          for (let k = 1; k < N; k++) { const cc = c + d[0] * k, rq = r + d[1] * k; if (cc < 0 || rq < 0 || cc >= N || rq >= N) break; l.push(rq * N + cc); }
          rr8.push(Int16Array.from(l));
        });
        rays.push(rr8);
      }
      const ctr = new Float32Array(NN), m = (N - 1) / 2;
      for (let i = 0; i < NN; i++) { const c = i % N, r = (i - c) / N; ctr[i] = m - Math.max(Math.abs(c - m), Math.abs(r - m)); }
      g = GEOS[N] = { N, NN, kn, kg, rays, ctr };
      return g;
    }

    // ---------------------------------------------------------------- position (5 planes: piece, hp, max hp, stars, flags)
    // piece: 0 empty, +1..+6 p1 (P N B R Q K), −1..−6 p2 · flags: 1 armour, 2 moved
    function Pos() {}
    function zeros(n) { const z = []; for (let i = 0; i < n; i++) z.push(0); return z; }
    function copy(p) {
      const q = new Pos();
      q.g = p.g; q.a = p.a.slice(); q.t = p.t; q.e1 = p.e1; q.e2 = p.e2; q.w1 = p.w1; q.w2 = p.w2; q.over = p.over; q.ply = p.ply;
      q.k1 = p.k1; q.k2 = p.k2; q.pd = p.pd; q.cs = p.cs; q.mx = p.mx; q.rf = p.rf; q.rt = p.rt;
      return q;
    }
    /** is this engine state inside what K4 models exactly? */
    function simple(s) {
      if (X().v2(s) || X().m3(s)) return false;      // V2 (docs/V2-mechanics.md §9) plan2 / V3 plan3 below, on the engine's own states
      if (!X().opposed(s) || s.cfg.skirmish || s.pending || (s.effects && s.effects.length) || s.over) return false;
      const tier = X().tierOf(s);
      if (tier.support || tier.volley || tier.forts || tier.cards || !tier.autoQueen) return false;
      const b = s.board;
      for (let i = 0; i < b.length; i++) {
        const p = b[i];
        if (!p) continue;
        if (!CODE[p.cls] || (p.skills && p.skills.length) || p.guard || p.lastStand || p.hpBonus || p.turncoat || p.leader || p.exhausted ||
          (p.status && (p.status.stun || p.status.pacified)) || p.hp > 7 || p.maxHp > 7) return false;
        if (p.maxHp !== D.COMBAT4.CLS[p.cls].hp + ((p.stars || 0) >= D.STAR_CAP ? 1 : 0)) return false;
      }
      const T = X().terrain(s);
      for (let i = 0; i < b.length; i++) if (T.water[i] || T.forest[i] || T.palisade[i] || T.ford[i]) return false;
      return true;
    }
    function fromState(s) {
      const N = s.size, NN = N * N, g = geom(N), p = new Pos(), a = zeros(5 * NN);   // a packed SMI array: copies 7× faster than a typed one
      for (let i = 0; i < NN; i++) {
        const q = s.board[i];
        if (!q) continue;
        a[i] = (q.side === 'p1' ? 1 : -1) * CODE[q.cls];
        a[NN + i] = q.hp; a[2 * NN + i] = q.maxHp; a[3 * NN + i] = Math.min(q.stars || 0, D.STAR_CAP);
        a[4 * NN + i] = (q.armour ? 1 : 0) | (q.moved ? 2 : 0);
      }
      const B = D.BOARDS[s.cfg.board] || {};
      p.g = g; p.a = a; p.t = s.turn === 'p1' ? 1 : -1;
      p.e1 = s.players.p1.elixir || 0; p.e2 = s.players.p2.elixir || 0; p.w1 = s.players.p1.wp; p.w2 = s.players.p2.wp;
      p.over = 0; p.ply = 0; p.k1 = !!(s.kings && s.kings.p1); p.k2 = !!(s.kings && s.kings.p2);
      p.pd = !!B.pawnDouble; p.cs = !!B.castling; p.mx = null; p.rf = -1; p.rt = -1;
      return p;
    }

    // ---------------------------------------------------------------- combat tables (E.combat4, memoised by an integer key)
    const CM = new Map();
    /** {rows, ko, ad (attacker dies), ed (expected hearts lost by the defender, K.O. = all), hit} */
    function cstat(ac, ah, aa, as, dc, dh, da, sp, pw) {
      const k = ((((((((ac * 8 + ah) * 2 + aa) * 4 + as) * 8 + dc) * 8 + dh) * 2 + da) * 2 + sp) * 2 + pw);
      let m = CM.get(k);
      if (m) return m;
      const t = E().combat4({ cls: CL[ac], hp: ah, armour: !!aa, stars: as }, { cls: CL[dc], hp: dh, armour: !!da }, { special: !!sp, power: !!pw });
      let ko = 0, ad = 0, ed = 0, hit = 0;
      for (let j = 0; j < t.rows.length; j++) {
        const r = t.rows[j];
        if (r.defHp <= 0) ko += r.p;
        if (r.attHp <= 0) ad += r.p;
        if (r.defHp < dh) hit += r.p;
        ed += r.p * (dh - r.defHp);
      }
      m = { rows: t.rows, ko, ad, ed, hit };
      CM.set(k, m);
      return m;
    }
    // flat caches of the plain-attack numbers the evaluation reads on every control edge (NaN = not yet computed)
    const FK = new Float32Array(7 * 8 * 2 * 4 * 7 * 8 * 2).fill(NaN), FE = new Float32Array(FK.length), FA = new Float32Array(FK.length);
    function fidx(ac, ah, aa, as, dc, dh, da) {
      const k = (((((ac * 8 + ah) * 2 + aa) * 4 + as) * 7 + dc) * 8 + dh) * 2 + da;
      if (FK[k] !== FK[k]) { const m = cstat(ac, ah, aa, as, dc, dh, da, 0, 0); FK[k] = m.ko; FE[k] = m.ed; FA[k] = m.ad; }
      return k;
    }
    function statOf(p, from, to, sp, pw) {
      const a = p.a, NN = p.g.NN;
      return cstat(Math.abs(a[from]), a[NN + from], a[4 * NN + from] & 1, a[3 * NN + from], Math.abs(a[to]), a[NN + to], a[4 * NN + to] & 1, sp ? 1 : 0, pw ? 1 : 0);
    }

    // ---------------------------------------------------------------- moves: from | to << 7 | type << 14 | special << 16 | promo << 17
    function enc(from, to, type, sp, pr) { return from | (to << 7) | (type << 14) | (sp << 16) | (pr << 17); }
    function mFrom(m) { return m & 127; }
    function mTo(m) { return (m >> 7) & 127; }
    function mType(m) { return (m >> 14) & 3; }
    function mSp(m) { return (m >> 16) & 1; }
    function mPr(m) { return (m >> 17) & 1; }

    /** all legal actions of the side to move (special variants when the bar is full); capsOnly: attacks only */
    function gen(p, out, capsOnly) {
      const g = p.g, N = g.N, NN = g.NN, a = p.a, side = p.t, full = (side > 0 ? p.e1 : p.e2) >= D.ELIXIR.cost;
      let n = 0;
      const atk = function (f, t, pr) { out[n++] = enc(f, t, T_ATK, 0, pr); if (full) out[n++] = enc(f, t, T_ATK, 1, pr); };
      for (let i = 0; i < NN; i++) {
        const pc = a[i] * side;
        if (pc <= 0) continue;
        if (pc === 1) {
          const c = i % N, r = (i - c) / N, r1 = r + side, far = side > 0 ? N - 1 : 0;
          if (r1 < 0 || r1 >= N) continue;
          const pr = r1 === far ? 1 : 0, f = r1 * N + c;
          if (!capsOnly && a[f] === 0) {
            out[n++] = enc(i, f, T_MOVE, 0, pr);
            const startR = side > 0 ? 1 : N - 2, r2 = r + 2 * side;
            if (p.pd && !(a[4 * NN + i] & 2) && r === startR && r2 >= 0 && r2 < N && a[r2 * N + c] === 0) out[n++] = enc(i, r2 * N + c, T_MOVE, 0, r2 === far ? 1 : 0);
          }
          if (c > 0 && a[f - 1] * side < 0) atk(i, f - 1, pr);
          if (c < N - 1 && a[f + 1] * side < 0) atk(i, f + 1, pr);
        } else if (pc === 2 || pc === 6) {
          const L = pc === 2 ? g.kn[i] : g.kg[i];
          for (let k = 0; k < L.length; k++) {
            const t = L[k], q = a[t] * side;
            if (q === 0) { if (!capsOnly) out[n++] = enc(i, t, T_MOVE, 0, 0); }
            else if (q < 0) atk(i, t, 0);
          }
          if (pc === 6 && p.cs && !capsOnly && !(a[4 * NN + i] & 2)) {
            const c = i % N, r = (i - c) / N;
            for (let w = 0; w < 2; w++) {
              const rc = w === 0 ? N - 1 : 0, dir = w === 0 ? 1 : -1, ri = r * N + rc;
              if (a[ri] * side !== 4 || (a[4 * NN + ri] & 2)) continue;
              let clear = true;
              for (let x = Math.min(c, rc) + 1; x < Math.max(c, rc); x++) if (a[r * N + x]) { clear = false; break; }
              const kc = c + 2 * dir;
              if (clear && kc >= 0 && kc < N) out[n++] = enc(i, r * N + kc, T_CASTLE, 0, 0);
            }
          }
        } else {
          const R = g.rays[i], d0 = pc === 4 ? 4 : 0, d1 = pc === 3 ? 4 : 8;
          for (let d = d0; d < d1; d++) {
            const L = R[d];
            for (let k = 0; k < L.length; k++) {
              const t = L[k], q = a[t] * side;
              if (q === 0) { if (!capsOnly) out[n++] = enc(i, t, T_MOVE, 0, 0); continue; }
              if (q < 0) atk(i, t, 0);
              break;
            }
          }
        }
      }
      if (!n && !capsOnly) out[n++] = enc(0, 0, T_PASS, 0, 0);
      return n;
    }

    // ---------------------------------------------------------------- make (copy-on-make)
    function promoteAt(p, i) {
      const a = p.a, NN = p.g.NN, sg = a[i] > 0 ? 1 : -1;
      a[i] = 5 * sg;
      a[2 * NN + i] = D.COMBAT4.CLS.Q.hp + (a[3 * NN + i] >= D.STAR_CAP ? 1 : 0);
      a[NN + i] = a[2 * NN + i];
    }
    function star(p, i) {
      const a = p.a, NN = p.g.NN;
      if (a[3 * NN + i] >= D.STAR_CAP) return;
      a[3 * NN + i]++;
      if (a[3 * NN + i] >= D.STAR_CAP) { a[2 * NN + i]++; a[NN + i] = Math.min(a[2 * NN + i], a[NN + i] + 1); }
    }
    function killAt(p, i) {
      const a = p.a, NN = p.g.NN, pc = a[i], cls = pc > 0 ? pc : -pc, emax = D.ELIXIR.max;
      a[i] = 0; a[NN + i] = 0; a[2 * NN + i] = 0; a[3 * NN + i] = 0; a[4 * NN + i] = 0;
      if (pc > 0) { p.w2 += MAT[cls]; p.e1 = Math.min(emax, p.e1 + D.ELIXIR.onLoss); if (cls === 6 && p.k1) p.over = -1; }
      else { p.w1 += MAT[cls]; p.e2 = Math.min(emax, p.e2 + D.ELIXIR.onLoss); if (cls === 6 && p.k2) p.over = 1; }
    }
    function relocate(p, f, t) {
      const a = p.a, NN = p.g.NN;
      for (let k = 0; k < 5; k++) { a[k * NN + t] = a[k * NN + f]; a[k * NN + f] = 0; }
      a[4 * NN + t] |= 2;
    }
    function endTurn(p) {
      p.t = -p.t; p.ply++;                 // flipped even when the match is over, so every value reads from the side to move
      if (p.over) return;
      if (p.t > 0) p.e1 = Math.min(D.ELIXIR.max, p.e1 + D.ELIXIR.perTurn); else p.e2 = Math.min(D.ELIXIR.max, p.e2 + D.ELIXIR.perTurn);
    }
    /** child after move m (row = the chance row for an attack) */
    function make(p, m, row) {
      const q = copy(p), a = q.a, NN = q.g.NN, N = q.g.N, f = mFrom(m), t = mTo(m), ty = mType(m);
      if (ty === T_MOVE) { relocate(q, f, t); if (mPr(m)) promoteAt(q, t); }
      else if (ty === T_CASTLE) {
        const r = (f - f % N) / N, dir = (t % N) > (f % N) ? 1 : -1, rf = r * N + (dir > 0 ? N - 1 : 0);
        relocate(q, f, t); relocate(q, rf, t - dir);
      } else if (ty === T_ATK) {
        if (mSp(m)) { if (q.t > 0) q.e1 -= D.ELIXIR.cost; else q.e2 -= D.ELIXIR.cost; }
        a[NN + t] = row.defHp; a[4 * NN + t] = (a[4 * NN + t] & ~1) | (row.defArmour ? 1 : 0);
        a[NN + f] = row.attHp; a[4 * NN + f] = (a[4 * NN + f] & ~1) | (row.attArmour ? 1 : 0);
        const dd = row.defHp <= 0, ad = row.attHp <= 0;
        if (dd) killAt(q, t);
        if (ad) killAt(q, f);
        if (dd && !ad) {
          relocate(q, f, t);
          const far = q.t > 0 ? N - 1 : 0;
          if ((a[t] === 1 || a[t] === -1) && (t - t % N) / N === far) promoteAt(q, t);
          star(q, t);
        } else if (ad && !dd) star(q, t);
      }
      endTurn(q);
      return q;
    }
    /** chance rows of an attack move at p: [{p, row}] (power: the AI's declared PERFECT, root only) */
    function rowsOf(p, m, pw) { return statOf(p, mFrom(m), mTo(m), mSp(m), pw).rows; }

    // ---------------------------------------------------------------- zobrist
    const Z = (function () {
      const r = RNG.mulberry32(0x5EED4A11), n = 100 * 13 * 8 * 4 * 4, hi = new Int32Array(n), lo = new Int32Array(n);
      for (let i = 0; i < n; i++) { hi[i] = (r() * 4294967296) | 0; lo[i] = (r() * 4294967296) | 0; }
      return { hi, lo };
    })();
    function hash(p) {
      if (p.hk) return p.hk;                 // a position is never changed after it is first hashed (copy-on-make)
      const a = p.a, NN = p.g.NN;
      let h = p.t > 0 ? 0x2545F491 : 0x6C078965, l = (p.e1 * 7 + p.e2 * 53 + (p.w1 - p.w2) * 977 + (p.rf + 1) * 7919 + (p.rt + 1) * 104729) | 0;
      for (let i = 0; i < NN; i++) {
        const pc = a[i];
        if (!pc) continue;
        const k = ((((i * 13 + pc + 6) * 8 + a[NN + i]) * 4 + a[3 * NN + i]) * 4 + a[4 * NN + i]);
        h ^= Z.hi[k]; l ^= Z.lo[k];
      }
      p.hk = { h, l };
      return p.hk;
    }

    // ---------------------------------------------------------------- evaluation
    const EV = { edges: new Int16Array(4096), ne: 0 };
    const thr = new Float32Array(100), defS = new Int16Array(200), kz = new Int8Array(100);
    // V3 round 7 (owner: «чаще мат / цареубийство»): attack units of a piece that strikes into the enemy King zone (P N B R Q K)
    const AWU = [0, 0.5, 1, 1, 1.5, 2.5, 0];
    /** V3 King danger from n distinct attackers worth u units on a King with hp hearts: coordinated attacks only (n ≥ 2) */
    function kDanger(n, u, hp) { return n < 2 ? 0 : Math.min(TUNE3.kdCap, TUNE3.kdW * u * u) * (hp <= 1 ? 1.4 : 1); }
    /** piece value with hearts (early: wounds cost; late in the clock only captured material scores) */
    function pval(cls, hp, mx, st, late) {
      const V = VAL[cls];
      const hf = 1 - (1 - late) * WOUND * (1 - hp / mx);
      return V * hf + 0.15 * st * (V >= 3 ? 1 : 0.5);
    }
    /** contact edges (attacker square → occupied square it could strike, own or enemy) + mobility and King-zone
     *  pressure per side (kz must hold the King-zone flags: 1 next to p1's King, 2 next to p2's) */
    function control(p) {
      const g = p.g, N = g.N, NN = g.NN, a = p.a, E2 = EV.edges;
      let ne = 0, m1 = 0, m2 = 0, z1 = 0, z2 = 0, n1 = 0, n2 = 0, u1 = 0, u2 = 0;
      for (let i = 0; i < NN; i++) {
        const pc = a[i];
        if (!pc) continue;
        const side = pc > 0 ? 1 : -1, cls = pc * side, zf = side > 0 ? 2 : 1;
        let mob = 0, zc = 0;
        if (cls === 1) {
          const c = i % N, r1 = (i - c) / N + side;
          if (r1 >= 0 && r1 < N) {
            const f = r1 * N + c;
            if (a[f] === 0) mob++;
            if (c > 0) { const t = f - 1; if (a[t]) { E2[ne++] = i; E2[ne++] = t; } if (kz[t] & zf) zc++; }
            if (c < N - 1) { const t = f + 1; if (a[t]) { E2[ne++] = i; E2[ne++] = t; } if (kz[t] & zf) zc++; }
          }
        } else if (cls === 2 || cls === 6) {
          const L = cls === 2 ? g.kn[i] : g.kg[i];
          for (let k = 0; k < L.length; k++) {
            const t = L[k], q = a[t];
            if (q) { E2[ne++] = i; E2[ne++] = t; if (q * side < 0) mob++; } else mob++;
            if (kz[t] & zf) zc++;
          }
        } else {
          const R = g.rays[i], d0 = cls === 4 ? 4 : 0, d1 = cls === 3 ? 4 : 8;
          for (let d = d0; d < d1; d++) {
            const L = R[d];
            for (let k = 0; k < L.length; k++) {
              const t = L[k], q = a[t];
              if (kz[t] & zf) zc++;
              if (q) { E2[ne++] = i; E2[ne++] = t; if (q * side < 0) mob++; break; }
              mob++;
            }
          }
        }
        if (side > 0) { m1 += mob; z2 += zc; if (zc) { n2++; u2 += AWU[cls]; } } else { m2 += mob; z1 += zc; if (zc) { n1++; u1 += AWU[cls]; } }
      }
      EV.ne = ne; EV.m1 = m1; EV.m2 = m2; EV.z1 = z1; EV.z2 = z2; EV.n1 = n1; EV.n2 = n2; EV.u1 = u1; EV.u2 = u2;
    }

    /* V7 chess knowledge (owner 2026-12-04: «AI ходит рандомно, а не по шахматной стратегии — хочу, чтобы играл как сильный
       шахматный AI»). On the standard 8×8 set-up the evaluation reads like a chess engine's: piece-square tables (Michniewski's
       simplified tables, centipawns, rank 8 first, from each side's own view; the King's table tapers from middlegame to
       endgame by the material left), pawn structure (doubled, isolated, passed by rank), the bishop pair, rooks on open and
       half-open files, King safety (pawn shield, open files next to the King, enemy control of the King zone), development
       (minor pieces at home, an early Queen) and castling. The dice part stays: hearts, threats with recapture, contact. */
    const PST_P = [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0];
    const PST_N = [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50];
    const PST_B = [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20];
    const PST_R = [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0];
    const PST_Q = [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20];
    const PST_KM = [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
      20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20];
    const PST_KE = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30,
      -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30,
      -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
    const PST_BY = [null, PST_P, PST_N, PST_B, PST_R, PST_Q];
    const PASSED = [0, 0.05, 0.1, 0.2, 0.35, 0.6, 1.0, 0];         // by the pawn's own rank (0 = its home rank)
    /** the chess weights (pawn units; tools: _v4.set('chess', {...})) */
    const CHESSW = { pst: 0.7, pstK: 0.6, doubled: 0.12, isolated: 0.12, passed: 1, bishopPair: 0.3, rookOpen: 0.22, rookSemi: 0.1,
      shield: 0.12, kOpen: 0.15, undev: 0.12, earlyQ: 0.25, castled: 0.3, kMoved: 0.35, mob: 0.02, kzone: 0.12 };
    const PF = { f1: new Int8Array(16), f2: new Int8Array(16), hi2: new Int8Array(16), lo1: new Int8Array(16), pv: new Float64Array(100) };
    /** the King's chess terms for `side` (King on k): tapered table, pawn shield, open files, castling (mg = middlegame weight) */
    function kingChess(p, k, side, mg, eg, undev, qMoved) {
      if (k < 0) return 0;
      const a = p.a, N = p.g.N, NN = p.g.NN, c = k % N, r = (k - c) / N, rr = side > 0 ? r : N - 1 - r, pi = (7 - rr) * 8 + c, W = CHESSW;
      let x = W.pstK * (mg * PST_KM[pi] + eg * PST_KE[pi]) / 100;
      if (mg > 0.15) {
        const own = side > 0 ? PF.f1 : PF.f2;
        if (rr <= 1) {
          let sh = 0, open = 0;
          for (let f = Math.max(0, c - 1); f <= Math.min(N - 1, c + 1); f++) {
            const r1 = r + side, r2 = r + 2 * side;
            if (r1 >= 0 && r1 < N && a[r1 * N + f] === side) sh += 1;
            else if (r2 >= 0 && r2 < N && a[r2 * N + f] === side) sh += 0.5;
            if (own[f] === 0) open++;
          }
          x += mg * (W.shield * sh - W.kOpen * open);
        }
        const moved = a[4 * NN + k] & 2;
        if (rr === 0 && (c >= 6 || c <= 2)) x += mg * W.castled;            // castled (or tucked in the corner)
        else if (moved) x -= mg * W.kMoved;                                  // walked off without castling: the rights are gone
        x -= mg * (W.undev * undev + (qMoved && undev >= 2 ? W.earlyQ : 0));
      }
      return x;
    }
    /** a V2 / V3 piece's value: base × hearts + rank (+ V2 sword / pips by id) */
    function pvalX(cls, hp, mx, rank, M, id) {
      return VAL[cls] * (1 - WOUND_X * (1 - hp / mx)) + M.rkw * rank + M.xv[id];
    }
    const WOUND_X = 0.35, KHP_X = 1.2;
    const ED = { ko: 0, ed: 0, ad: 0 };
    /** plain-attack numbers for the evaluation / ordering: V1 flat tables, V2 / V3 rows (writes ED, returns it) */
    function quick(p, f, t) {
      if (p.mx) { const m = mxStat(p, f, t); ED.ko = m.ko; ED.ed = m.ed; ED.ad = m.ad; }
      else { const k = fq(p, f, t); ED.ko = FK[k]; ED.ed = FE[k]; ED.ad = FA[k]; }
      return ED;
    }

    /** static value for the side to move (pawns). o = {late, press, duel, tacW}; leafTac: add part of the mover's best threat */
    function evaluate4(p, o, leafTac) {
      if (p.over) return p.over === p.t ? WINV : -WINV;
      const g = p.g, N = g.N, NN = g.NN, a = p.a, me = p.t, late = o.late, M = p.mx, chess = N === 8, W = CHESSW;
      // pass 1: phase, pawn files, Kings, bishops
      const f1 = PF.f1, f2 = PF.f2, hi2 = PF.hi2, lo1 = PF.lo1;
      for (let c = 0; c < N; c++) { f1[c] = 0; f2[c] = 0; hi2[c] = -1; lo1[c] = N; }
      let ph = 0, k1 = -1, k2 = -1, bp1 = 0, bp2 = 0, mt1 = 0, mt2 = 0;
      for (let i = 0; i < NN; i++) {
        const pc = a[i];
        if (!pc) continue;
        const cls = pc > 0 ? pc : -pc;
        if (pc > 0) mt1 += MAT[cls]; else mt2 += MAT[cls];
        if (cls === 1) { const c = i % N, r = (i - c) / N; if (pc > 0) { f1[c]++; if (r < lo1[c]) lo1[c] = r; } else { f2[c]++; if (r > hi2[c]) hi2[c] = r; } }
        else if (cls === 2) ph += 1;
        else if (cls === 3) { ph += 1; if (pc > 0) bp1++; else bp2++; }
        else if (cls === 4) ph += 2;
        else if (cls === 5) ph += 4;
        else if (pc > 0) k1 = i; else k2 = i;
      }
      const mg = Math.min(24, ph) / 24, eg = 1 - mg, PV = PF.pv;
      let v = 0, und1 = 0, und2 = 0, qm1 = 0, qm2 = 0;
      for (let i = 0; i < NN; i++) {
        const pc = a[i];
        if (!pc) continue;
        const side = pc > 0 ? 1 : -1, cls = pc * side, sg = side === me ? 1 : -1;
        if (cls === 6) continue;
        const c = i % N, r = (i - c) / N, rr = side > 0 ? r : N - 1 - r;
        let x = M ? pvalX(cls, a[NN + i], a[2 * NN + i], a[3 * NN + i], M, a[5 * NN + i]) : pval(cls, a[NN + i], a[2 * NN + i], a[3 * NN + i], late);
        PV[i] = x;
        if (chess) {
          x += W.pst * PST_BY[cls][(7 - rr) * 8 + c] / 100;
          if (cls === 1) {
            const own = side > 0 ? f1 : f2;
            if (own[c] > 1) x -= W.doubled;
            if ((c === 0 || own[c - 1] === 0) && (c === N - 1 || own[c + 1] === 0)) x -= W.isolated;
            let passed = true;
            for (let f = c > 0 ? c - 1 : 0, f9 = c < N - 1 ? c + 1 : c; f <= f9; f++) if (side > 0 ? hi2[f] > r : lo1[f] < r) { passed = false; break; }
            if (passed) x += W.passed * PASSED[rr] * (0.5 + 0.5 * eg);
          } else if (cls === 4) {
            const own = side > 0 ? f1 : f2, opp = side > 0 ? f2 : f1;
            if (own[c] === 0) x += opp[c] === 0 ? W.rookOpen : W.rookSemi;
            if (M && M.m3 && rr === 6) x += TUNE3.r7;
          } else if (rr === 0 && (cls === 2 || cls === 3) && !(a[4 * NN + i] & 2)) { if (side > 0) und1++; else und2++; }
          else if (cls === 5 && (a[4 * NN + i] & 2)) { if (side > 0) qm1 = 1; else qm2 = 1; }
          if (M && M.m3 && (cls === 2 || cls === 3) && rr >= 3 && rr <= 5) {     // V3 round 7: an outpost (pawn-guarded, no enemy pawn can chase it)
            const rb = r - side;
            let guard = false, safe = true;
            for (let f = c > 0 ? c - 1 : 0, f9 = c < N - 1 ? c + 1 : c; f <= f9; f++) {
              if (f !== c && a[rb * N + f] === side) guard = true;
              if (f !== c && (side > 0 ? hi2[f] > r : lo1[f] < r)) safe = false;
            }
            if (guard && safe) x += cls === 2 ? TUNE3.outpost : 0.5 * TUNE3.outpost;
          }
        } else if (cls === 1) {
          const steps = side > 0 ? r - 1 : N - 2 - r, toGo = N - 1 - rr;
          x += 0.05 * Math.max(0, steps - 1) + (toGo === 1 ? 0.45 : (toGo === 2 ? 0.15 : 0));
        } else if (cls === 2 || cls === 3) x += 0.05 * g.ctr[i] + (rr !== 0 ? 0.12 : 0);
        else if (cls === 5) x += 0.02 * g.ctr[i];
        if (cls !== 1 && TUNE.adv) {         // space: pieces across the middle line press the enemy (fights start sooner)
          const fwd = rr - (N >> 1) + 1;
          if (fwd > 0) x += TUNE.adv * Math.min(fwd, 3);
        }
        if (M && M.zp[i] && cls !== 6) x -= M.zp[i] * VAL[cls];       // V3: standing in a Downpour / fog / flood zone
        v += sg * x;
      }
      const ms = me > 0 ? 1 : -1;
      if (chess) {
        if (bp1 >= 2) v += ms * W.bishopPair;
        if (bp2 >= 2) v -= ms * W.bishopPair;
        v += ms * (kingChess(p, k1, 1, mg, eg, und1, qm1) - kingChess(p, k2, -1, mg, eg, und2, qm2));
      }
      // Kings: hearts, armour, shelter, staying home (the Duel and regicide both read the King's hearts)
      const khp = M ? KHP_X : KHP;
      const kt = function (k, side) {
        if (k < 0) return 0;
        const hp = a[NN + k], arm = a[4 * NN + k] & 1, st = a[3 * NN + k];
        let x = khp * hp + 0.6 * arm - (arm ? 0 : (hp <= 1 ? 2 : (hp <= 2 ? 1 : 0)));
        if (M) x += M.rkw * st;
        const L = g.kg[k];
        let sh = 0;
        for (let j = 0; j < L.length; j++) if (a[L[j]] * side > 0) sh++;
        x += 0.1 * Math.min(3, sh);
        if (!chess) { const r = (k - k % N) / N; x -= 0.2 * (side > 0 ? r : N - 1 - r); }
        return x;
      };
      v += ms * (kt(k1, 1) - kt(k2, -1));
      const kb1 = k1 >= 0 ? a[NN + k1] + a[3 * NN + k1] : 0, kb2 = k2 >= 0 ? a[NN + k2] + a[3 * NN + k2] : 0;
      // control: mobility, threats (with recapture), King zone pressure
      kz.fill(0, 0, NN);
      if (k1 >= 0) { const L = g.kg[k1]; for (let j = 0; j < L.length; j++) kz[L[j]] |= 1; }
      if (k2 >= 0) { const L = g.kg[k2]; for (let j = 0; j < L.length; j++) kz[L[j]] |= 2; }
      control(p);
      v += (chess ? W.mob : 0.015) * (me > 0 ? EV.m1 - EV.m2 : EV.m2 - EV.m1);
      const E2 = EV.edges, ne = EV.ne;
      for (let i = 0; i < NN; i++) thr[i] = 0;
      // best defender per square for each side: lowest-value own piece controlling it (recaptures)
      defS.fill(-1, 0, 2 * NN);
      for (let e = 0; e < ne; e += 2) {
        const f = E2[e], t = E2[e + 1], side = a[f] > 0 ? 0 : 1, cur = defS[t * 2 + side];
        if (cur < 0 || VAL[Math.abs(a[f])] < VAL[Math.abs(a[cur])]) defS[t * 2 + side] = f;
      }
      const kz1 = EV.z1, kz2 = EV.z2;       // King-zone pressure: enemy control of squares next to each King
      const wnd = M ? WOUND_X : WOUND;
      for (let e = 0; e < ne; e += 2) {
        const f = E2[e], t = E2[e + 1], af = a[f], at = a[t];
        if ((af > 0) === (at > 0)) continue;
        if (M && !mxCan(p, f, t)) continue;
        const ac = af > 0 ? af : -af, dc = at > 0 ? at : -at;
        const dh = a[NN + t], q = quick(p, f, t), ko = q.ko, ed = q.ed, fa = q.ad;
        const vA = ac === 6 ? KOV : PV[f];
        let gn;
        if (dc === 6) gn = ko * KOV + (ed - ko * dh) * (M ? KHP_X : KHP);
        else gn = ko * PV[t] + (ed - ko * dh) * wnd * VAL[dc] / a[2 * NN + t] * (1 - late);
        gn -= fa * vA;
        if (ko > 0) {
          const dsq = defS[t * 2 + (at > 0 ? 0 : 1)];
          if (dsq >= 0) {        // the attacker moves in on a K.O. and stands where the defender's friend can strike
            const q2 = M ? mxStatRev(p, dsq, f, ac, a[NN + f], a[4 * NN + f] & 1) : null;
            const dko = q2 ? q2.ko : FK[fidx(a[dsq] > 0 ? a[dsq] : -a[dsq], a[NN + dsq], a[4 * NN + dsq] & 1, a[3 * NN + dsq], ac, a[NN + f], a[4 * NN + f] & 1)];
            gn -= ko * dko * vA * 0.9;
          }
        }
        if (gn > thr[t]) thr[t] = gn;
      }
      v -= (chess ? W.kzone * (0.5 + mg) : 0.12) * (M && M.m3 ? TUNE3.kz : 1) * (me > 0 ? kz1 - kz2 : kz2 - kz1);   // round 4: TUNE3.kz = the V3 king hunt
      if (M && M.m3) {
        // V3 round 7: coordinated King attacks (several pieces on the King zone, a 1-heart King worse), the AI's own hunt weighed
        // up (kAgg: the root side's attack counts more than the enemy's), the side behind on score hunts harder late in the clock
        const lt = M.lt || 0, sd = M.sd || 0;
        const a1 = kDanger(EV.n2, EV.u2, k2 >= 0 ? a[NN + k2] : 2) * (M.me === 1 ? TUNE3.kAgg : 1) * (1 + lt * (sd < 0 ? TUNE3.kLate : 0));
        const a2 = kDanger(EV.n1, EV.u1, k1 >= 0 ? a[NN + k1] : 2) * (M.me === -1 ? TUNE3.kAgg : 1) * (1 + lt * (sd > 0 ? TUNE3.kLate : 0));
        v += ms * (a1 - a2);
        // mating technique: with a clear material edge in the endgame drive the bare King to the edge and close in
        const md = mt1 - mt2;
        if (eg > 0.3 && k1 >= 0 && k2 >= 0 && (md >= 3 || md <= -3)) {
          const wk = md > 0 ? k2 : k1, sk = md > 0 ? k1 : k2, wc = wk % N, wr = (wk - wc) / N, sc2 = sk % N, sr = (sk - sc2) / N;
          const edge = Math.max(Math.abs(2 * wc - N + 1), Math.abs(2 * wr - N + 1)) / 2, dist = Math.max(Math.abs(wc - sc2), Math.abs(wr - sr));
          v += (md > 0 ? ms : -ms) * eg * TUNE3.mop * (edge + 0.5 * (N - 1 - dist));
        }
      }
      // threats per side: the side to move can save one piece (half of the second threat counts); the other side
      // faces the mover's best capture next (quiescence plays it; leafTac adds half of it at the horizon)
      let mx1 = [0, 0], mx2 = [0, 0], sm = [0, 0];
      for (let i = 0; i < NN; i++) {
        const x = thr[i];
        if (!(x > 0)) continue;
        const s = a[i] > 0 ? 0 : 1;
        sm[s] += x;
        if (x > mx1[s]) { mx2[s] = mx1[s]; mx1[s] = x; } else if (x > mx2[s]) mx2[s] = x;
      }
      const meI = me > 0 ? 0 : 1, opI = 1 - meI;
      v -= 0.5 * mx2[meI];
      v += 0.3 * mx2[opI];
      v += o.press * (sm[opI] - sm[meI]);                             // pressure: pieces in contact (keeps the board thinning)
      if (leafTac) v += o.tacW * mx1[opI];
      // elixir, score (captured material: what the clock reads), the Duel lean
      if (!M) {
        const eMe = me > 0 ? p.e1 : p.e2, eOp = me > 0 ? p.e2 : p.e1;
        v += 0.12 * (Math.min(4, eMe) - Math.min(4, eOp));            // a full bar stops filling: the 5th drop is spent, not saved
      }
      // the 0:00 ending (V3 §2.5–2.6): score = captured material ± the King's Duel prize (5). Inside ±4 the Duel alone
      // decides, so late in the clock the AI plays for the result: a lead of 6+, or the Duel odds (King ❤ + ★)
      if (late > 0) {
        const D0 = me > 0 ? p.w1 - p.w2 : p.w2 - p.w1;
        const bMe = me > 0 ? kb1 : kb2, bOp = me > 0 ? kb2 : kb1;
        if (o.duel) v += late * (0.5 * D0 + late * TU_W * timeUpEv(D0, duelP(bMe - bOp)));     // Hard: plays for the result
        else v += late * (0.8 * D0 + 0.4 * (bMe - bOp));                                      // Easy / Normal: score and King
      }
      return v;
    }

    // ---------------------------------------------------------------- V2 / V3 positions (mx): the same board, the rules' own rows
    /* p.mx = the plan's context (mxCtx): piece ids (plane 5), per-id statuses, the V3 zone cells, the combat modifiers of each
       attacker / defender pair (read once from the engine's own combatCtx) and E.table4's exact result rows for the current
       hearts. The root children the AI compares are exact engine states; inside the search statuses, zones and modifiers stay
       those of the root, no rank is gained, no gold / elixir / reserve moves, a promoted pawn is a Queen. */
    function mxCtx(s) {
      const N = s.size, NN = N * N, m3 = !!X().m3(s), M = {
        s, m3, N, ids: [], idOf: new Map(), base: [], mods: new Map(), stat: new Map(), sqs: new Map(), noMove: [], noAtk: [], xv: [],
        cell: new Uint8Array(NN), wat: new Uint8Array(NN), zp: new Float32Array(NN), lifted: m3 ? s.m3.lifted : null, rkw: m3 ? TUNE3.rank : 0.7, dflt: null };
      if (m3) {
        const T = s.m3, pd = T.pending;
        const tele = pd ? ({ storm: 0.6 * TUNE3.zone, fog: 0.5 * TUNE3.fog, tsunami: 0.1, gale: 0 })[pd.kind] || 0 : 0;
        for (let i = 0; i < NN; i++) {
          const f = T.cell[i] | 0;
          M.cell[i] = f;
          M.wat[i] = T.wat && T.wat[i] ? 1 : 0;
          M.zp[i] = ((f & 1) ? TUNE3.zone : ((f & 2) ? TUNE3.fog : 0)) + ((f & 4) ? 0.1 : 0) + ((f & 8) ? tele : 0);
        }
      }
      return M;
    }
    function mxId(M, s, i) {
      const q = s.board[i];
      let k = M.idOf.get(q.id);
      if (k !== undefined) return k;
      k = M.ids.length;
      if (k >= 64) return -1;
      M.idOf.set(q.id, k); M.ids.push(q.id); M.base.push(s);
      const st = q.m3 && q.m3.st;
      // round 4: a wounded piece sits out its side's next turn (the King never) — the compact board holds it still
      const dz = M.m3 && q.cls !== 'K' && q.m3 && q.m3.dz != null && q.m3.dz >= s.ply && D.COMBAT_M3.DAZE;
      M.noMove[k] = !!(st && st.bound) || !!dz; M.noAtk[k] = !!(st && (st.stun || st.bound)) || !!dz;
      M.xv[k] = M.m3 ? 0 : 0.7 * (q.sword || 0) + 0.5 * (q.pips || 0) + (q.grit ? 0.15 : 0);
      return k;
    }
    function mxRank(q) { return q.m3 ? (q.m3.rank || 0) : (q.rank || 0); }
    /** square of piece id k in engine state s (−1 when it is not on the board) */
    function mxSq(M, s, k) {
      let m = M.sqs.get(s);
      if (!m) { m = new Map(); for (let i = 0; i < s.board.length; i++) if (s.board[i]) m.set(s.board[i].id, i); M.sqs.set(s, m); }
      const i = m.get(M.ids[k]);
      return i === undefined ? -1 : i;
    }
    /** the engine's own modifiers for attacker id ia → defender id id (read where both stand: the root, else where one was seen) */
    function mxMods(M, ia, id) {
      const key = ia * 64 + id;
      let c = M.mods.get(key);
      if (c) return c;
      const tries = [M.s, M.base[ia], M.base[id]];
      let ctx = null;
      for (let k = 0; k < tries.length && !ctx; k++) {
        const st = tries[k], A = mxSq(M, st, ia), Dd = mxSq(M, st, id);
        if (A >= 0 && Dd >= 0 && A !== Dd) { try { ctx = X().combatCtx(st, A, Dd, {}); } catch (e) { ctx = null; } }
      }
      if (!ctx) {
        if (!M.dflt) {
          const b = M.s.board;
          for (let i = 0; i < b.length && !M.dflt; i++) for (let j = 0; j < b.length && b[i]; j++) if (b[j] && b[j].side !== b[i].side) { try { M.dflt = X().combatCtx(M.s, i, j, {}); } catch (e) { /* next */ } break; }
        }
        ctx = Object.assign({}, M.dflt || {}, { atkMod: 0, defMod: 0 });
      }
      c = { atkMod: ctx.atkMod || 0, defMod: ctx.defMod || 0, v2: !!ctx.v2, dmgAdd: ctx.dmgAdd || 0, dmgMul: ctx.dmgMul || 1,
        m3: ctx.m3 ? { ko: ctx.m3.ko, heavy: false, volley: false, sup: false, kind: 'attack', phase: ctx.m3.phase, kb: ctx.m3.kb } : null };
      M.mods.set(key, c);
      return c;
    }
    function mxTable(M, ia, id, ac, ah, aa, dc, dh, da) {
      const c = mxMods(M, ia, id);
      const t = X().table4({ att: { cls: CL[ac], hp: ah, armour: !!aa }, def: { cls: CL[dc], hp: dh, armour: !!da }, atkMod: c.atkMod, defMod: c.defMod,
        special: false, ranged: false, sup: null, v2: c.v2, dmgAdd: c.dmgAdd, dmgMul: c.dmgMul, m3: c.m3 });
      let ko = 0, ad = 0, ed = 0, hit = 0;
      for (let j = 0; j < t.rows.length; j++) {
        const r = t.rows[j];
        if (r.defHp <= 0) ko += r.p;
        if (r.attHp <= 0) ad += r.p;
        if (r.defHp < dh) hit += r.p;
        ed += r.p * (dh - r.defHp);
      }
      return { rows: t.rows, ko, ad, ed, hit };
    }
    /** {rows, ko, ad, ed, hit} of the plain attack f → t at an mx position (memoised per pair and hearts) */
    function mxStat(p, f, t) {
      const a = p.a, NN = p.g.NN, M = p.mx, ia = a[5 * NN + f], id = a[5 * NN + t];
      const ac = a[f] > 0 ? a[f] : -a[f], dc = a[t] > 0 ? a[t] : -a[t], ah = a[NN + f], dh = a[NN + t], aa = a[4 * NN + f] & 1, da = a[4 * NN + t] & 1;
      const k = ((((((ia * 64 + id) * 8 + ah) * 8 + dh) * 2 + aa) * 2 + da) * 8 + ac) * 8 + dc;
      let m = M.stat.get(k);
      if (!m) { m = mxTable(M, ia, id, ac, ah, aa, dc, dh, da); M.stat.set(k, m); }
      return m;
    }
    /** the recapture: the piece on dsq strikes the attacker (class ac, hearts ah, armour aa) that moved in from f */
    function mxStatRev(p, dsq, f, ac, ah, aa) {
      const a = p.a, NN = p.g.NN, M = p.mx, ia = a[5 * NN + dsq], id = a[5 * NN + f];
      const dc = a[dsq] > 0 ? a[dsq] : -a[dsq], dh = a[NN + dsq], da = a[4 * NN + dsq] & 1;
      const k = ((((((ia * 64 + id) * 8 + dh) * 8 + ah) * 2 + da) * 2 + aa) * 8 + dc) * 8 + ac;
      let m = M.stat.get(k);
      if (!m) { m = mxTable(M, ia, id, dc, dh, da, ac, ah, aa); M.stat.set(k, m); }
      return m;
    }
    /** may the piece on f strike t at an mx position (statuses, zones, the recovery rule)? Geometry is the caller's. */
    function mxCan(p, f, t) {
      const M = p.mx, a = p.a, NN = p.g.NN, side = a[f] > 0 ? 'p1' : 'p2';
      if (f === p.rf && t === p.rt) return false;
      if (M.wat[t] && (Math.abs(a[f]) === 2 || Math.abs(a[f]) === 6)) return false;
      if (M.lifted === side) return true;
      if (M.noAtk[a[5 * NN + f]]) return false;
      if (Math.abs(a[f]) !== 6) { const c = M.cell[f]; if (c & 4) return false; }
      return true;
    }
    function fromStateX(s, M) {
      const N = s.size, NN = N * N, g = geom(N), p = new Pos(), a = zeros(6 * NN);
      for (let i = 0; i < NN; i++) {
        const q = s.board[i];
        if (!q) continue;
        // round 5: a neutral NPC sits on the compact board as a pawn of the side NOT to move at the root — something to take
        // when it pays, and to keep away from (it only blocks and strikes; its purse and threat are priced by extra3)
        const c = q.npc ? CODE.P : CODE[q.cls];
        if (!c || !(q.hp >= 1) || q.hp > 7 || q.maxHp > 7) return null;
        const id = mxId(M, s, i);
        if (id < 0) return null;
        a[i] = (q.npc ? (M.s.turn === 'p1' ? -1 : 1) : (q.side === 'p1' ? 1 : -1)) * c;
        a[NN + i] = q.hp; a[2 * NN + i] = q.maxHp; a[3 * NN + i] = Math.min(3, mxRank(q));
        a[4 * NN + i] = (q.armour ? 1 : 0) | (q.moved ? 2 : 0);
        a[5 * NN + i] = id;
      }
      const B = D.BOARDS[s.cfg.board] || {};
      p.g = g; p.a = a; p.t = s.turn === 'p1' ? 1 : -1;
      p.e1 = 0; p.e2 = 0; p.w1 = 0; p.w2 = 0; p.over = 0; p.ply = 0; p.k1 = true; p.k2 = true;
      p.pd = !!B.pawnDouble; p.cs = !!B.castling; p.mx = M; p.rf = -1; p.rt = -1;
      // the recovery rule: the survivor of the last blow may not strike back at that actor on this ply
      for (let i = 0; i < NN && p.rf < 0; i++) {
        const q = s.board[i];
        if (!q || q.side !== s.turn) continue;
        const rid = q.m3 && q.m3.rec && q.m3.rec.ply === s.ply ? q.m3.rec.id : (q.recov != null ? q.recov : null);
        if (rid == null) continue;
        for (let j = 0; j < NN; j++) if (s.board[j] && s.board[j].id === rid) { p.rf = i; p.rt = j; break; }
      }
      return p;
    }
    /** the legal actions at an mx position (V2 / V3 move rules: water, bound / stunned, mired = adjacent strikes only) */
    function genX(p, out, capsOnly) {
      const g = p.g, N = g.N, NN = g.NN, a = p.a, side = p.t, M = p.mx, cell = M.cell, wat = M.wat, free = M.lifted === (side > 0 ? 'p1' : 'p2');
      let n = 0;
      for (let i = 0; i < NN; i++) {
        const pc = a[i] * side;
        if (pc <= 0) continue;
        const id = a[5 * NN + i];
        let canMove = true, canAtk = true, adj = false;
        if (!free) {
          if (M.noMove[id]) continue;
          if (M.noAtk[id]) canAtk = false;
          if (pc !== 6) { const f = cell[i]; if (f & 4) canAtk = false; }   // round 4: mired no longer pins (−2 only)
        }
        if (capsOnly && !canAtk) continue;
        const rec = i === p.rf ? p.rt : -1;
        if (pc === 1) {
          const c = i % N, r = (i - c) / N, r1 = r + side, far = side > 0 ? N - 1 : 0;
          if (r1 < 0 || r1 >= N) continue;
          const pr = r1 === far ? 1 : 0, f = r1 * N + c;
          if (!capsOnly && canMove && a[f] === 0 && !wat[f]) {
            out[n++] = enc(i, f, T_MOVE, 0, pr);
            const startR = side > 0 ? 1 : N - 2, r2 = r + 2 * side;
            if (p.pd && !(a[4 * NN + i] & 2) && r === startR && r2 >= 0 && r2 < N && a[r2 * N + c] === 0 && !wat[r2 * N + c]) out[n++] = enc(i, r2 * N + c, T_MOVE, 0, r2 === far ? 1 : 0);
          }
          if (canAtk) {
            if (c > 0 && a[f - 1] * side < 0 && f - 1 !== rec) out[n++] = enc(i, f - 1, T_ATK, 0, pr);
            if (c < N - 1 && a[f + 1] * side < 0 && f + 1 !== rec) out[n++] = enc(i, f + 1, T_ATK, 0, pr);
          }
        } else if (pc === 2 || pc === 6) {
          const L = pc === 2 ? g.kn[i] : g.kg[i];
          for (let k = 0; k < L.length; k++) {
            const t = L[k];
            if (wat[t]) continue;
            const q = a[t] * side;
            if (q === 0) { if (!capsOnly && canMove) out[n++] = enc(i, t, T_MOVE, 0, 0); }
            else if (q < 0 && canAtk && t !== rec && (!adj || pc === 6)) out[n++] = enc(i, t, T_ATK, 0, 0);
          }
          if (pc === 6 && p.cs && !capsOnly && canMove && !(a[4 * NN + i] & 2)) {
            const c = i % N, r = (i - c) / N;
            for (let w = 0; w < 2; w++) {
              const rc = w === 0 ? N - 1 : 0, dir = w === 0 ? 1 : -1, ri = r * N + rc;
              if (a[ri] * side !== 4 || (a[4 * NN + ri] & 2)) continue;
              let clear = true;
              for (let x = Math.min(c, rc) + 1; x < Math.max(c, rc); x++) if (a[r * N + x]) { clear = false; break; }
              const kc = c + 2 * dir;
              if (clear && kc >= 0 && kc < N) out[n++] = enc(i, r * N + kc, T_CASTLE, 0, 0);
            }
          }
        } else {
          const R = g.rays[i], d0 = pc === 4 ? 4 : 0, d1 = pc === 3 ? 4 : 8;
          for (let d = d0; d < d1; d++) {
            const L = R[d];
            for (let k = 0; k < L.length; k++) {
              const t = L[k];
              if (wat[t]) break;
              const q = a[t] * side;
              if (q === 0) { if (!capsOnly && canMove) out[n++] = enc(i, t, T_MOVE, 0, 0); continue; }
              if (q < 0 && canAtk && t !== rec && (!adj || k === 0)) out[n++] = enc(i, t, T_ATK, 0, 0);
              break;
            }
          }
        }
      }
      if (!n && !capsOnly) out[n++] = enc(0, 0, T_PASS, 0, 0);
      return n;
    }
    function relocateX(p, f, t) {
      const a = p.a, NN = p.g.NN;
      for (let k = 0; k < 6; k++) { a[k * NN + t] = a[k * NN + f]; a[k * NN + f] = 0; }
      a[4 * NN + t] |= 2;
    }
    function killX(p, i) {
      const a = p.a, NN = p.g.NN, pc = a[i], cls = pc > 0 ? pc : -pc;
      for (let k = 0; k < 6; k++) a[k * NN + i] = 0;
      if (pc > 0) { p.w2 += MAT[cls]; if (cls === 6) p.over = -1; } else { p.w1 += MAT[cls]; if (cls === 6) p.over = 1; }
    }
    /** child after move m at an mx position (row = the chance row for an attack) */
    function makeX(p, m, row) {
      const q = copy(p), a = q.a, NN = q.g.NN, N = q.g.N, f = mFrom(m), t = mTo(m), ty = mType(m);
      q.rf = -1; q.rt = -1;
      if (ty === T_MOVE) { relocateX(q, f, t); if (mPr(m)) a[t] = a[t] > 0 ? 5 : -5; }
      else if (ty === T_CASTLE) {
        const r = (f - f % N) / N, dir = (t % N) > (f % N) ? 1 : -1, rf = r * N + (dir > 0 ? N - 1 : 0);
        relocateX(q, f, t); relocateX(q, rf, t - dir);
      } else if (ty === T_ATK) {
        const M = q.mx, side = a[f] > 0 ? 'p1' : 'p2';
        a[NN + t] = row.defHp; a[4 * NN + t] = (a[4 * NN + t] & ~1) | (row.defArmour ? 1 : 0);
        a[NN + f] = row.attHp; a[4 * NN + f] = (a[4 * NN + f] & ~1) | (row.attArmour ? 1 : 0);
        const dd = row.defHp <= 0, ad = row.attHp <= 0;
        if (dd) killX(q, t);
        if (ad) killX(q, f);
        if (dd && !ad) {
          if (!(M.m3 && (M.cell[f] & 1) && Math.abs(a[f]) !== 6 && M.lifted !== side)) {     // a mired attacker stays put
            relocateX(q, f, t);
            const far = q.t > 0 ? N - 1 : 0;
            if ((a[t] === 1 || a[t] === -1) && (t - t % N) / N === far) a[t] = a[t] > 0 ? 5 : -5;
          }
        } else if (!dd && !ad) { q.rf = t; q.rt = f; }       // the recovery rule: no strike back at this attacker next ply
      }
      q.t = -q.t; q.ply++;
      return q;
    }
    /** the side to move passes (null-move pruning only; no elixir, no recovery flag) */
    function nullMove(p) { const q = copy(p); q.t = -q.t; q.ply++; q.rf = -1; q.rt = -1; return q; }
    function genAny(p, out, capsOnly) { return p.mx ? genX(p, out, capsOnly) : gen(p, out, capsOnly); }
    function makeAny(p, m, row) { return p.mx ? makeX(p, m, row) : make(p, m, row); }
    function rowsAny(p, m, pw) { return p.mx ? mxStat(p, mFrom(m), mTo(m)).rows : rowsOf(p, m, pw); }
    /** the rows of an attack folded into ≤ 4 outcomes (defender down · both down · attacker down · both stand), each the most
     *  likely row of its group carrying the group's whole probability: the quiescence and the last plies read these */
    function fold(st) {
      if (st.fold) return st.fold;
      const g = [null, null, null, null], gp = [0, 0, 0, 0];
      for (let j = 0; j < st.rows.length; j++) {
        const r = st.rows[j], k = r.defHp <= 0 ? (r.attHp <= 0 ? 1 : 0) : (r.attHp <= 0 ? 2 : 3);
        gp[k] += r.p;
        if (!g[k] || r.p > g[k].p) g[k] = r;
      }
      const out = [];
      for (let k = 0; k < 4; k++) if (g[k]) out.push({ p: gp[k], defHp: g[k].defHp, defArmour: g[k].defArmour, attHp: g[k].attHp, attArmour: g[k].attArmour, kind: g[k].kind });
      out.sort(function (x, y) { return y.p - x.p; });
      st.fold = out;
      return out;
    }
    function foldAny(p, m, pw) { return fold(p.mx ? mxStat(p, mFrom(m), mTo(m)) : statOf(p, mFrom(m), mTo(m), mSp(m), pw)); }
    function statAny(p, f, t, sp, pw) { return p.mx ? mxStat(p, f, t) : statOf(p, f, t, sp, pw); }

    // King's Duel: P(win) for a bonus edge b (d20 + b vs d20, ties re-thrown) and the expected result at 0:00
    const DUELP = (function () {
      const t = {};
      for (let b = -12; b <= 12; b++) { let w = 0, l = 0; for (let x = 1; x <= 20; x++) for (let y = 1; y <= 20; y++) { if (x + b > y) w++; else if (x + b < y) l++; } t[b] = w / (w + l); }
      return t;
    })();
    function duelP(b) { return DUELP[b < -12 ? -12 : (b > 12 ? 12 : b)]; }
    /** expected (win − loss) at 0:00 with material lead D and Duel win chance q (prize D_PRIZE) */
    function timeUpEv(D, q) {
      const P = D_PRIZE;
      if (D > P) return 1;
      if (D < -P) return -1;
      if (D === P) return q;
      if (D === -P) return -(1 - q);
      return 2 * q - 1;
    }
    function cheb1(g, x, y) { const N = g.N, dx = (x % N) - (y % N), dy = ((x - x % N) - (y - y % N)) / N; return dx <= 1 && dx >= -1 && dy <= 1 && dy >= -1 && x !== y; }

    function fq(p, f, t) { const a = p.a, NN = p.g.NN; return fidx(Math.abs(a[f]), a[NN + f], a[4 * NN + f] & 1, a[3 * NN + f], Math.abs(a[t]), a[NN + t], a[4 * NN + t] & 1); }
    return { simple, fromState, gen, make, rowsOf, statOf, cstat, hash, evaluate4, fq, FK, FE, FA, copy, enc, mFrom, mTo, mType, mSp, mPr,
      quick, genAny, makeAny, nullMove, foldAny, rowsAny, statAny, mxCtx, fromStateX, mxStat, genX, makeX, CHESSW,
      T_MOVE, T_ATK, T_CASTLE, T_PASS, CL, CODE, VAL, MAT, KOV, pval };
  })();

  // ------------------------------------------------------------------ V7 search driver (owner 2026-12-04: a strong chess AI)
  /* Negamax alpha-beta with expectation nodes for the dice battles: an attack is never a sure capture — its value is the
     probability-weighted value of its exact result rows (K.O. / wound / miss / backfire …, from E.combat4 in V1 and E.table4
     with the engine's own modifiers in V2 / V3), each searched on. Iterative deepening under a NODE budget (deterministic) and,
     with a clock, a wall cap; a transposition table (best move + bounds), move ordering (TT move, winning attacks by expected
     gain, promotions, escapes of struck pieces, castling, killers, history), principal-variation search with late-move
     reductions for quiet moves, and a capture quiescence that plays the attacks which gain on a quick look. */
  const GEN_PLY = 2, PV_EPS = 0.01;
  function Search4(level, o) {
    const L = L4[level];
    this.L = L; this.level = level;
    this.budget = o.nodes || L.nodes; this.nodes = 0; this.abort = false;
    this.clock = o.clock || null; this.t0 = this.clock ? this.clock() : 0; this.cap = o.cap;
    this.late = o.late || 0;
    this.ec = new Map(); this.evals = 0; this.hits = 0; this.bufs = [];
    this.use(this.ctx());
    this.eo = { late: this.late, press: o.press != null ? o.press : PRESS, duel: level === 'warlord' && !!TUNE.duel,
      tacW: level === 'rookie' ? TUNE.easyTac : 0.5 };   // Easy half-sees the reply that punishes a loose piece (a beginner's eye)
  }
  /** the per-subtree memory (transpositions, killers, history); V2 / V3 roots each keep their own (values independent of order) */
  Search4.prototype.ctx = function () { return { tt: new Map(), killers: [], hist: new Int32Array(2 * 128 * 128) }; };
  Search4.prototype.use = function (c) { this.tt = c.tt; this.killers = c.killers; this.hist = c.hist; };
  Search4.prototype.tick = function () {
    this.nodes++;
    if (this.nodes > this.budget) { this.abort = true; return; }
    if (this.clock && (this.nodes & 255) === 0 && this.clock() - this.t0 > this.cap) this.abort = true;
  };
  /** static evaluation through a per-search cache (transpositions are common below chance nodes) */
  Search4.prototype.evalc = function (p, tac) {
    const hk = K4.hash(p), key = ((hk.h >>> 0) * 2097152 + (hk.l & 0x1FFFFF)) * 2 + (tac ? 1 : 0);
    let v = this.ec.get(key);
    if (v === undefined) { v = K4.evaluate4(p, this.eo, tac); if (this.ec.size > 400000) this.ec.clear(); this.ec.set(key, v); this.evals++; } else this.hits++;
    return v;
  };
  Search4.prototype.buf = function (ply) { return this.bufs[ply] || (this.bufs[ply] = new Int32Array(512)); };
  /** ordering score of move m at p (higher first) */
  Search4.prototype.score = function (p, m, ttm, ply, thrSq) {
    if (m === ttm) return 1e7;
    const ty = K4.mType(m), f = K4.mFrom(m), t = K4.mTo(m);
    if (ty === K4.T_ATK) {
      const a = p.a, sp = K4.mSp(m);
      const dc = Math.abs(a[t]), ac = Math.abs(a[f]);
      const vT = dc === 6 ? K4.KOV : K4.VAL[dc], vA = ac === 6 ? K4.KOV : K4.VAL[ac];
      let g;
      if (sp) { const st = K4.statOf(p, f, t, 1, false); g = st.ko * vT + 0.3 * st.ed - st.ad * vA - 0.5; }
      else { const q = K4.quick(p, f, t); g = q.ko * vT + 0.3 * q.ed - q.ad * vA; }
      return g > 0 ? 1e5 + g * 100 : g * 10;
    }
    if (ty === K4.T_MOVE && K4.mPr(m)) return 9e4;
    let s = 0;
    const k = this.killers[ply];
    if (k && (k[0] === m || k[1] === m)) s += 5e4;
    if (ty === K4.T_CASTLE) s += 2.5e4;
    if (this.ek >= 0 && checks(p, f, t, this.ek)) s += 3e4;       // V3 round 7: a quiet move that strikes the King next turn
    if (thrSq && thrSq[f] > 0) s += 2e4 + thrSq[f] * 100 - (thrSq[t] > 0 ? 1e4 : 0);
    s += Math.min(15000, this.hist[(p.t > 0 ? 0 : 16384) + f * 128 + t]);
    s += p.g.ctr[t] - p.g.ctr[f];
    return s;
  };
  /** squares of the side to move that the enemy can strike, by the enemy's best quick gain (escapes first) */
  const TSQ = { buf: new Int32Array(512) };
  function threatSq(p) {
    const a = p.a, g = p.g, NN = g.NN, out = TSQ.out || (TSQ.out = new Float64Array(100)), me = p.t;
    out.fill(0, 0, NN);
    const q = K4.copy(p); q.t = -me; q.rf = -1;
    const buf = TSQ.buf, n = K4.genAny(q, buf, true);
    for (let k = 0; k < n; k++) {
      const m = buf[k];
      if (K4.mSp(m)) continue;
      const t = K4.mTo(m), x = K4.quick(q, K4.mFrom(m), t), dc = Math.abs(a[t]);
      const gn = x.ko * (dc === 6 ? K4.KOV : K4.VAL[dc]) + 0.3 * x.ed;
      if (gn > out[t]) out[t] = gn;
    }
    return out;
  }
  /** V3 round 7: does the piece on f, moved to t, strike the King on ek from there (a "check": the King may die next turn)? */
  function checks(p, f, t, ek) {
    const a = p.a, g = p.g, N = g.N, pc = a[f], side = pc > 0 ? 1 : -1, cls = pc * side;
    const tc = t % N, tr = (t - tc) / N, kc = ek % N, kr = (ek - kc) / N, dc = kc - tc, dr = kr - tr;
    if (cls === 1) return dr === side && (dc === 1 || dc === -1);
    if (cls === 2) return (dc * dc + dr * dr) === 5;
    if (cls === 6) return dc <= 1 && dc >= -1 && dr <= 1 && dr >= -1;
    const diag = dc !== 0 && (dc === dr || dc === -dr), orth = (dc === 0) !== (dr === 0);
    if (!(cls === 5 ? diag || orth : (cls === 3 ? diag : orth))) return false;
    const sc = Math.sign(dc), sr = Math.sign(dr), n = Math.max(Math.abs(dc), Math.abs(dr));
    for (let k = 1; k < n; k++) { const x = (tr + sr * k) * N + tc + sc * k; if (a[x] && x !== f) return false; }
    return true;
  }
  function kingOf(p, side) { const a = p.a, NN = p.g.NN, kc = 6 * side; for (let i = 0; i < NN; i++) if (a[i] === kc) return i; return -1; }
  Search4.prototype.ordered = function (p, ply, ttm, capsOnly) {
    const buf = this.buf(ply), n = K4.genAny(p, buf, capsOnly);
    this.ek = !capsOnly && p.mx && p.mx.m3 && TUNE3.chk ? kingOf(p, -p.t) : -1;
    const thrSq = capsOnly || ply > 3 ? null : threatSq(p);
    const list = new Array(n);
    for (let k = 0; k < n; k++) list[k] = { m: buf[k], s: this.score(p, buf[k], ttm, ply, thrSq), k };
    list.sort(function (x, y) { return (y.s - x.s) || (x.k - y.k); });
    return list;
  };
  Search4.prototype.good = function (p, m, ply, depth) {          // a quiet move that caused a cut-off: killer + history
    const kl = this.killers[ply] || (this.killers[ply] = [0, 0]);
    if (kl[0] !== m) { kl[1] = kl[0]; kl[0] = m; }
    const hi = (p.t > 0 ? 0 : 16384) + K4.mFrom(m) * 128 + K4.mTo(m);
    this.hist[hi] = Math.min(1 << 20, this.hist[hi] + depth * depth * 16);
  };
  /** value of making move m at p, for the side to move at p (an attack: the expectation over its result rows) */
  Search4.prototype.child = function (p, m, depth, alpha, beta, ply, pw) {
    if (K4.mType(m) !== K4.T_ATK) {
      this.tick();
      // V3 round 7: mate-threat extension — a check that would drop into quiescence gets one more ply (the King's answer is seen)
      const ext = depth === 1 && ply <= 6 && p.mx && p.mx.m3 && TUNE3.chk && K4.mType(m) === K4.T_MOVE && (function (ek) { return ek >= 0 && checks(p, K4.mFrom(m), K4.mTo(m), ek); })(kingOf(p, -p.t)) ? 1 : 0;
      return -this.node(K4.makeAny(p, m, null), depth - 1 + ext, -beta, -alpha, ply + 1);
    }
    const ch = this.chance(p, m, depth, pw);
    if (!ch) return 0;
    const n = ch.n, q = ch.q, kid = ch.kid, est = ch.est;
    let sum = 0, hiR = ch.hi, loR = ch.lo;
    for (let j = 0; j < n; j++) {
      hiR -= q[j] * (est[j] + STAR_M); loR -= q[j] * (est[j] - STAR_M);
      const lo = (alpha - sum - hiR) / q[j], hi = (beta - sum - loR) / q[j];
      // rare results (p < 12 %) are searched one ply shallower: they move the average little
      sum += q[j] * -this.node(kid[j], depth - (q[j] < 0.12 && depth >= 2 ? 2 : 1), -hi, -lo, ply + 1);
      if (this.abort) return 0;
      if (sum + hiR <= alpha) return sum + hiR;
      if (sum + loR >= beta) return sum + loR;
    }
    return sum;
  };
  /* the chance node of an attack: its result rows (p ≥ 1 %, renormalised), the children and their static values from the
     mover's side. Star1-style windows: each row is searched inside the window the parent's (alpha, beta) leaves it, taking the
     rows still to come at their static value ± STAR_M (a dice result rarely swings a row further than that before the search
     has seen it); the node stops as soon as the rest cannot bring the average back inside. */
  const STAR_M = 3;
  Search4.prototype.chance = function (p, m, depth, pw) {
    const rows = depth <= 2 ? K4.foldAny(p, m, pw) : K4.rowsAny(p, m, pw), q = [], kid = [], est = [];
    let mass = 0, hi = 0, lo = 0;
    for (let j = 0; j < rows.length; j++) {
      const r = rows[j];
      if (r.p < 0.01 && depth >= 2 && mass > 0) continue;
      this.tick();
      if (this.abort) return null;
      const c = K4.makeAny(p, m, r);
      kid.push(c); q.push(r.p); est.push(c.over ? (c.over === c.t ? -WIN4 : WIN4) : -this.evalc(c, false)); mass += r.p;
    }
    for (let j = 0; j < q.length; j++) { q[j] /= mass; hi += q[j] * (est[j] + STAR_M); lo += q[j] * (est[j] - STAR_M); }
    return { n: q.length, q, kid, est, hi, lo };
  };
  Search4.prototype.probe = function (p, depth, alpha, beta) {
    const hk = K4.hash(p), key = (hk.h >>> 0) * 2097152 + (hk.l & 0x1FFFFF), ent = this.tt.get(key);
    this.key = key; this.ttm = -1; this.ttv = null;
    if (!ent) return;
    this.ttm = ent.m;
    if (ent.d >= depth && (ent.f === 0 || (ent.f === 1 && ent.v >= beta) || (ent.f === -1 && ent.v <= alpha))) this.ttv = ent.v;
  };
  Search4.prototype.store = function (key, depth, best, a0, beta, bm) {
    if (this.tt.size > 300000) this.tt.clear();
    this.tt.set(key, { d: depth, v: best, f: best <= a0 ? -1 : (best >= beta ? 1 : 0), m: bm });
  };
  /** how much to reduce move k (a quiet, late, harmless move at depth ≥ 3) */
  function lmr(depth, k, isAtk, s) { return depth >= 3 && !isAtk && k >= 2 && s < 2e4 ? (depth >= 4 && k >= 6 ? 2 : 1) : 0; }
  const FUT = [0, 1.2, 2.4];
  Search4.prototype.node = function (p, depth, alpha, beta, ply) {
    if (p.over) return (p.over === p.t ? 1 : -1) * (WIN4 - 0.01 * ply);
    if (depth <= 0) return this.qs(p, this.L.q, alpha, beta, ply);
    if (this.abort) return 0;
    this.probe(p, depth, alpha, beta);
    if (this.ttv !== null) return this.ttv;
    const key = this.key, ttm = this.ttm, pv = beta - alpha > 2 * PV_EPS;
    const st = !pv && depth <= 3 ? this.evalc(p, false) : 0;
    if (!pv && depth >= 3 && ply >= 1 && this.L.nm && this.evalc(p, false) >= beta) {      // null move: passing still holds beta
      this.tick();
      const nv = -this.node(K4.nullMove(p), depth - 3, -beta, -beta + PV_EPS, ply + 1);
      if (this.abort) return 0;
      if (nv >= beta) return nv;
    }
    const list = this.ordered(p, ply, ttm, false);
    const W = this.L.beam[Math.min(ply, this.L.beam.length - 1)], a0 = alpha;
    let best = -Infinity, bm = -1;
    for (let k = 0; k < list.length; k++) {
      const m = list[k].m, isAtk = K4.mType(m) === K4.T_ATK;
      if (k >= W && !(isAtk && list[k].s > 1e5)) continue;
      if (!pv && k > 0 && !isAtk && list[k].s < 2e4 && depth <= 2 && st + FUT[depth] <= alpha) { if (st + FUT[depth] > best) best = st + FUT[depth]; continue; }   // futility        // beam (winning attacks always looked at)
      let v;
      if (k === 0 || isAtk) v = this.child(p, m, depth, alpha, beta, ply, false);
      else {
        const R = lmr(depth, k, isAtk, list[k].s);
        v = this.child(p, m, depth - R, alpha, alpha + PV_EPS, ply, false);
        if (!this.abort && v > alpha && (R > 0 || v < beta)) v = this.child(p, m, depth, alpha, beta, ply, false);
      }
      if (this.abort) return best > -Infinity ? best : 0;
      if (v > best) { best = v; bm = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) { if (!isAtk) this.good(p, m, ply, depth); break; }
    }
    this.store(key, depth, best, a0, beta, bm);
    return best;
  };
  /** capture quiescence: stand pat or play one of the best few attacks (expected over its rows) */
  Search4.prototype.qs = function (p, qd, alpha, beta, ply) {
    if (p.over) return (p.over === p.t ? 1 : -1) * (WIN4 - 0.01 * ply);
    const stand = this.evalc(p, qd <= 0);
    if (qd <= 0 || this.abort) return stand;
    if (stand >= beta) return stand;
    let best = stand;
    const list = this.ordered(p, ply, -1, true);
    const lvl = this.L.q - qd, caps = this.L.qcaps[Math.min(lvl, this.L.qcaps.length - 1)];
    const minS = lvl === 0 ? 1e5 : 1e5 + 100, minP = lvl === 0 ? 0.03 : 0.08;
    let tried = 0;
    for (let k = 0; k < list.length && tried < caps; k++) {
      if (list[k].s < minS) break;                                // only attacks that gain on a quick look
      tried++;
      const m = list[k].m, rows = K4.foldAny(p, m, false), q = [], kid = [], est = [];
      let mass = 0, hiR = 0, loR = 0;
      for (let j = 0; j < rows.length; j++) {
        if (rows[j].p < minP && mass > 0) continue;
        this.tick();
        if (this.abort) return best;
        const c = K4.makeAny(p, m, rows[j]);
        kid.push(c); q.push(rows[j].p); est.push(c.over ? (c.over === c.t ? -WIN4 : WIN4) : -this.evalc(c, qd - 1 <= 0)); mass += rows[j].p;
      }
      for (let j = 0; j < q.length; j++) { q[j] /= mass; hiR += q[j] * (est[j] + STAR_M); loR += q[j] * (est[j] - STAR_M); }
      const a1 = alpha > best ? alpha : best;
      let v = 0, cut = false;
      for (let j = 0; j < q.length; j++) {
        hiR -= q[j] * (est[j] + STAR_M); loR -= q[j] * (est[j] - STAR_M);
        const lo = (a1 - v - hiR) / q[j], hi = (beta - v - loR) / q[j];
        v += q[j] * (qd - 1 <= 0 ? est[j] : -this.qs(kid[j], qd - 1, -hi, -lo, ply + 1));
        if (v + hiR <= a1) { v += hiR; cut = true; break; }
        if (v + loR >= beta) { v += loR; cut = true; break; }
      }
      if (v > best) best = v;
      if (best >= beta) break;
    }
    return best;
  };

  /* V52:speed — the same search, sliceable: childG / nodeG are line-for-line copies of child / node for the top plies (the
     root's children and the opponent's replies) written as generators that yield after each reply subtree, so a driver can
     hand the main thread back between slices. plan() drives the very same generator to the end (same nodes, same move). */
  Search4.prototype.childG = function* (p, m, depth, alpha, beta, ply, pw) {
    if (K4.mType(m) !== K4.T_ATK) {
      this.tick();
      const c = K4.makeAny(p, m, null);
      return -(ply + 1 < GEN_PLY ? yield* this.nodeG(c, depth - 1, -beta, -alpha, ply + 1) : this.node(c, depth - 1, -beta, -alpha, ply + 1));
    }
    const ch = this.chance(p, m, depth, pw);
    if (!ch) return 0;
    const n = ch.n, q = ch.q, kid = ch.kid, est = ch.est;
    let sum = 0, hiR = ch.hi, loR = ch.lo;
    for (let j = 0; j < n; j++) {
      hiR -= q[j] * (est[j] + STAR_M); loR -= q[j] * (est[j] - STAR_M);
      const lo = (alpha - sum - hiR) / q[j], hi = (beta - sum - loR) / q[j], d2 = depth - (q[j] < 0.12 && depth >= 2 ? 2 : 1);
      sum += q[j] * -(ply + 1 < GEN_PLY ? yield* this.nodeG(kid[j], d2, -hi, -lo, ply + 1) : this.node(kid[j], d2, -hi, -lo, ply + 1));
      if (this.abort) return 0;
      if (sum + hiR <= alpha) return sum + hiR;
      if (sum + loR >= beta) return sum + loR;
    }
    return sum;
  };
  Search4.prototype.nodeG = function* (p, depth, alpha, beta, ply) {
    if (p.over) return (p.over === p.t ? 1 : -1) * (WIN4 - 0.01 * ply);
    if (depth <= 0) return this.qs(p, this.L.q, alpha, beta, ply);
    if (this.abort) return 0;
    this.probe(p, depth, alpha, beta);
    if (this.ttv !== null) return this.ttv;
    const key = this.key, ttm = this.ttm, pv = beta - alpha > 2 * PV_EPS;
    const st = !pv && depth <= 3 ? this.evalc(p, false) : 0;
    if (!pv && depth >= 3 && ply >= 1 && this.L.nm && this.evalc(p, false) >= beta) {      // null move: passing still holds beta
      this.tick();
      const nv = -this.node(K4.nullMove(p), depth - 3, -beta, -beta + PV_EPS, ply + 1);
      if (this.abort) return 0;
      if (nv >= beta) return nv;
    }
    const list = this.ordered(p, ply, ttm, false);
    const W = this.L.beam[Math.min(ply, this.L.beam.length - 1)], a0 = alpha;
    let best = -Infinity, bm = -1;
    for (let k = 0; k < list.length; k++) {
      const m = list[k].m, isAtk = K4.mType(m) === K4.T_ATK;
      if (k >= W && !(isAtk && list[k].s > 1e5)) continue;
      if (!pv && k > 0 && !isAtk && list[k].s < 2e4 && depth <= 2 && st + FUT[depth] <= alpha) { if (st + FUT[depth] > best) best = st + FUT[depth]; continue; }   // futility
      let v;
      if (k === 0 || isAtk) v = yield* this.childG(p, m, depth, alpha, beta, ply, false);
      else {
        const R = lmr(depth, k, isAtk, list[k].s);
        v = yield* this.childG(p, m, depth - R, alpha, alpha + PV_EPS, ply, false);
        if (!this.abort && v > alpha && (R > 0 || v < beta)) v = yield* this.childG(p, m, depth, alpha, beta, ply, false);
      }
      yield 0;
      if (this.abort) return best > -Infinity ? best : 0;
      if (v > best) { best = v; bm = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) { if (!isAtk) this.good(p, m, ply, depth); break; }
    }
    this.store(key, depth, best, a0, beta, bm);
    return best;
  };

  /** engine action for a K4 move at state s */
  function act4(s, m, pw) {
    const ty = K4.mType(m);
    if (ty === K4.T_PASS) return { type: 'pass' };
    const a = { type: ty === K4.T_ATK ? 'attack' : 'move', from: X().S(s, K4.mFrom(m)), to: X().S(s, K4.mTo(m)) };
    if (K4.mPr(m)) a.promo = 'Q';
    if (ty === K4.T_ATK) { a.special = !!K4.mSp(m); a.power = !!pw; }
    return a;
  }
  function akey(a) { return a.type + ':' + (a.from || '') + '>' + (a.to || '') + (a.promo ? '=' + a.promo : '') + (a.special ? '!' : ''); }

  // ------------------------------------------------------------------ opening book (veteran / warlord)
  /* Main lines without early captures (a capture is a dice battle here: the book only sets up the game). Squares from the
     first mover's side (it plays from the bottom, like White); weights pick the line (seeded: varied, deterministic). */
  const BOOK_LINES = [
    [6, 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3'],
    [3, 'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f8e7 f1e1 d7d6 c2c3 e8g8 d2d4'],
    [5, 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 f1e1 a7a6 a2a4'],
    [3, 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7 e1g1 e8g8 f1e1 d7d6 c2c3'],
    [2, 'e2e4 e7e5 g1f3 d7d6 d2d4 g8f6 b1c3 b8d7 f1c4 f8e7 e1g1 e8g8 f1e1 c7c6'],
    [2, 'e2e4 e7e5 b1c3 g8f6 f1c4 b8c6 d2d3 f8c5 g1f3 d7d6 e1g1 e8g8'],
    [4, 'e2e4 c7c5 g1f3 b8c6 f1b5 g7g6 e1g1 f8g7 f1e1 e7e5 c2c3 g8e7 d2d4'],
    [3, 'e2e4 c7c5 g1f3 d7d6 f1b5 c8d7 b5d7 b8d7 e1g1 g8f6 f1e1 e7e6'],
    [3, 'e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7 d2d3 d7d6 g1e2 e7e5 e1g1 g8e7'],
    [3, 'e2e4 c7c5 g1f3 e7e6 b1c3 b8c6 d2d4'],
    [3, 'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7 g5e7 d8e7 f2f4 e8g8 g1f3 c7c5'],
    [2, 'e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3 d8b6 a2a3'],
    [3, 'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6 f1e2 c6c5 e1g1 b8c6 c1e3'],
    [2, 'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 g1f3 f8g7 f1e2 e8g8 e1g1 c7c6 a2a4'],
    [5, 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 h7h6 g5h4 b7b6 f1d3 c8b7 e1g1'],
    [3, 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 e7e6 e2e3 b8d7 f1d3 f8d6 e1g1 e8g8'],
    [3, 'd2d4 d7d5 g1f3 g8f6 c1f4 e7e6 e2e3 c7c5 c2c3 b8c6 b1d2 f8d6 f4g3 e8g8 f1d3'],
    [4, 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5 g1f3 c7c5 e1g1 b8c6 a2a3'],
    [3, 'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7 f1g2 f8e7 e1g1 e8g8 b1c3 f6e4'],
    [4, 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5 e1g1 b8c6 d4d5 c6e7'],
    [2, 'd2d4 g8f6 g1f3 g7g6 c1f4 f8g7 e2e3 e8g8 f1e2 d7d6 h2h3 b8d7 e1g1'],
    [2, 'c2c4 e7e5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7 d2d3 d7d6 e2e4 g8e7 g1e2 e8g8 e1g1'],
    [2, 'c2c4 g8f6 b1c3 e7e6 g1f3 d7d5 d2d4 f8e7 c1g5 e8g8 e2e3'],
    [2, 'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d3 e8g8 b1d2 c7c5 e2e4 b8c6'],
    [2, 'g1f3 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2 f8e7 e1g1 e8g8 d2d4']
  ];
  let BOOK = null;
  function bookKey(b, stm) { return b.join('') + stm; }
  function bookBuild() {
    BOOK = new Map();
    const sq = function (t) { return (t.charCodeAt(1) - 49) * 8 + (t.charCodeAt(0) - 97); };
    BOOK_LINES.forEach(function (ln) {
      const w = ln[0], mv = ln[1].split(' '), b = 'RNBQKBNRPPPPPPPP'.split('').concat(new Array(32).fill('.'), 'pppppppprnbqkbnr'.split(''));
      for (let k = 0; k < mv.length; k++) {
        const f = sq(mv[k].slice(0, 2)), t = sq(mv[k].slice(2, 4)), key = bookKey(b, k % 2 ? 'b' : 'w');
        let e = BOOK.get(key);
        if (!e) BOOK.set(key, e = []);
        const hit = e.find(function (x) { return x.f === f && x.t === t; });
        if (hit) hit.w += w; else e.push({ f, t, w });
        const pc = b[f];
        b[t] = pc; b[f] = '.';
        if ((pc === 'K' || pc === 'k') && Math.abs(t - f) === 2) { const r = f - f % 8, rk = t > f ? r + 7 : r, rt = t > f ? t - 1 : t + 1; b[rt] = b[rk]; b[rk] = '.'; }
      }
    });
  }
  /** a book move for the side to move (engine action) or null: standard 8×8 set-up, every piece unhurt, the line on the board */
  function bookMove(s, legalActs) {
    const B = D.BOARDS[s.cfg.board] || {};
    if (s.size !== 8 || B.back !== 'RNBQKBNR' || !B.pawnDouble || !B.castling || s.ply > 24) return null;
    if (!BOOK) bookBuild();
    const first = s.ply % 2 === 0 ? s.turn : other(s.turn), flip = first === 'p2', b = new Array(64);
    for (let i = 0; i < 64; i++) {
      const p = s.board[i], r = (i - i % 8) / 8, j = flip ? (7 - r) * 8 + i % 8 : i;
      if (!p) { b[j] = '.'; continue; }
      if (p.hp !== p.maxHp || !CODE4[p.cls] || (p.m3 && p.m3.rank)) return null;
      const ch = p.cls === 'P' ? 'P' : p.cls;
      b[j] = p.side === first ? ch : ch.toLowerCase();
    }
    const e = BOOK.get(bookKey(b, s.turn === first ? 'w' : 'b'));
    if (!e || !e.length) return null;
    const map = function (j) { const r = (j - j % 8) / 8; return X().S(s, flip ? (7 - r) * 8 + j % 8 : j); };
    const ok = [];
    e.forEach(function (x) {
      const from = map(x.f), to = map(x.t);
      const a = legalActs.find(function (y) { return y.type === 'move' && y.from === from && y.to === to && !y.promo; });
      if (a) ok.push({ a, w: x.w });
    });
    if (!ok.length) return null;
    let tot = 0;
    ok.forEach(function (x) { tot += x.w; });
    let u = mul(s, 0xB00C)() * tot;
    for (let k = 0; k < ok.length; k++) { u -= ok[k].w; if (u <= 0) return ok[k].a; }
    return ok[ok.length - 1].a;
  }
  const CODE4 = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6 };

  /** the V1 decision (simple positions). Returns plan()'s shape or null when K4 disagrees with the engine (legacy path). */
  function plan4(s, level, opts, clock) {
    const g = plan4G(s, level, opts, clock, null);
    let r;
    do { r = g.next(); } while (!r.done);
    return r.value;
  }
  /** V52:speed — plan4 as a generator (yields between reply subtrees; plan4 drives the same one). ctl.s4 = its Search4. */
  function* plan4G(s, level, opts, clock, ctl) {
    const L = L4[level], side = s.turn, P = s.players[side];
    const pos = K4.fromState(s);
    const late = lateOf(s, opts.timeLeftMs);
    const wall = typeof clock === 'function' && !opts.deterministic;
    const cap = Math.min(L.cap, opts.budgetMs != null ? opts.budgetMs : Infinity);
    const S4 = new Search4(level, { nodes: opts.nodes, clock: wall ? clock : null, cap: cap, late });
    if (ctl) ctl.s4 = S4;
    const pw = mul(s, 0x9E37)() < (PERFECT_RATE[level] || 0.55);      // the AI's PERFECT (declared before the throw; never a face)
    // root moves, checked against the engine's own legal list
    const legal = {}, legalActs = E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false, specials: true });
    legalActs.forEach(function (a) { legal[akey(a)] = true; });
    const buf = new Int32Array(512), n = K4.gen(pos, buf, false);
    let roots = [];
    for (let k = 0; k < n; k++) {
      const a = act4(s, buf[k], pw);
      if (!legal[akey(a)]) return null;                               // K4 out of sync with the engine: let the legacy search decide
      roots.push({ m: buf[k], a, k });
    }
    if (opts.onlyCls && opts.onlyCls.length) {
      const keep = roots.filter(function (r) { const p = s.board[X().I(s, r.a.from)]; return p && opts.onlyCls.indexOf(p.cls) >= 0; });
      if (keep.length) roots = keep;
    }
    if (roots.length === 1) return { action: roots[0].a, value: 0, depth: 0, v4: true, nodes: 0 };
    if (level !== 'rookie' && !(opts.onlyCls && opts.onlyCls.length) && opts.book !== false) {
      const bk = bookMove(s, legalActs);
      if (bk) return { action: bk, value: 0, depth: 0, nodes: 0, v4: true, book: true, ranked: [{ a: bk, v: 0 }] };
    }
    // root adjustments: late clock (§8.3) and the Rookie's appetite for a fight
    const lead = P.wp - s.players[other(side)].wp;
    roots.forEach(function (r) {
      r.adj = 0;
      if (r.a.type !== 'attack') return;
      const f = K4.mFrom(r.m), t = K4.mTo(r.m), st = K4.statOf(pos, f, t, K4.mSp(r.m), pw);
      const ac = Math.abs(pos.a[f]), dc = Math.abs(pos.a[t]);
      r.ko = st.ko; r.gain = st.ko * (dc === 6 ? K4.KOV : K4.VAL[dc]) + 0.3 * st.ed - st.ad * (ac === 6 ? K4.KOV : K4.VAL[ac]);
      if (late > 0 && lead > 0 && st.ko < 0.5) r.adj -= late * 0.5 * K4.VAL[ac === 6 ? 4 : ac];
      if (late > 0 && lead <= -3) r.adj += late * 0.5 * K4.VAL[dc === 6 ? 5 : dc];
      if (level === 'rookie') r.adj += 0.35;
    });
    const R = yield* rootSearch(S4, pos, roots, level, pw);
    if (!R) {                                                            // not even depth 1 finished: best quick gain
      const r = roots.slice().sort(function (x, y) { return (S4.score(pos, y.m, -1, 0, null) - S4.score(pos, x.m, -1, 0, null)) || (x.k - y.k); })[0];
      return { action: r.a, value: 0, depth: 0, nodes: S4.nodes, timedOut: true, v4: true };
    }
    const ranked = R.ranked;
    let pick = ranked[0];
    if (level === 'rookie') pick = rookiePick4(s, ranked);
    // the special rule (§8.2): a plain attack whose special twin raises the K.O. on a target worth ≥ 5 or the King
    let a = pick.a;
    if (a.type === 'attack' && !a.special && level !== 'rookie' && (P.elixir || 0) >= D.ELIXIR.cost) {
      const twin = ranked.find(function (r) { return r.a.type === 'attack' && r.a.special && r.a.from === a.from && r.a.to === a.to; });
      const dc = Math.abs(pos.a[X().I(s, a.to)]);
      if (twin && (dc === 6 || K4.VAL[dc] >= 5) && twin.ko > (pick.ko || 0) + 0.05 && twin.v > pick.v - 1.5) { pick = twin; a = twin.a; }
    }
    return { action: a, value: pick.v, depth: R.depth, nodes: S4.nodes, evals: S4.evals, hits: S4.hits, timedOut: S4.abort, v4: true,
      ranked: ranked.slice(0, 12).map(function (r) { return { a: r.a, v: r.v }; }) };
  }
  /** iterative deepening over the root moves r = {m, a, k, adj}; the leaders (and every Rookie move) get exact values, the rest
   *  a null-window test against the best so far (re-searched when they beat it). → {ranked, depth} or null */
  function* rootSearch(S4, pos, roots, level, pw) {
    const L = S4.L;
    let done = null, depth = 0, itStart = 0, prevUsed = 0;
    const order = roots.slice().sort(function (x, y) { return (S4.score(pos, y.m, -1, 0, null) - S4.score(pos, x.m, -1, 0, null)) || (x.k - y.k); });
    for (let d = 1; d <= L.depth; d++) {
      let alpha = -Infinity;
      const vals = [];
      for (let k = 0; k < order.length; k++) {
        const r = order[k], isAtk = r.a.type === 'attack';
        const full = level === 'rookie' || k < 3 || isAtk;
        let v, exact = true;
        if (full) v = (yield* S4.childG(pos, r.m, d, -Infinity, Infinity, 0, pw)) + r.adj;
        else {
          const lo = alpha - r.adj, R = d >= 3 && k >= 8 ? 1 : 0;
          v = (yield* S4.childG(pos, r.m, d - R, lo, lo + PV_EPS, 0, pw)) + r.adj;
          if (!S4.abort && v > alpha) v = (yield* S4.childG(pos, r.m, d, lo, Infinity, 0, pw)) + r.adj;
          else if (v > alpha - 1e-6) v = alpha - 1e-6;          // failed low: only an upper bound, kept below the best
          if (v <= alpha) exact = false;
        }
        yield 0;
        if (S4.abort) break;
        r.v = v; r.exact = exact; vals.push(r);
        if (v > alpha) alpha = v;
      }
      if (S4.abort && d > 1) {
        // a partial iteration still counts when its first move (the previous best) finished: every move compared at
        // this depth beat or lost to it on equal terms; the unfinished ones keep their last values below
        if (vals.length && vals[0] === order[0]) {
          const seen = {};
          vals.forEach(function (r) { seen[r.k] = true; });
          let top = -Infinity;
          vals.forEach(function (r) { if (r.v > top) top = r.v; });
          // the unfinished moves keep their last exact values (a best move that collapsed at the new depth yields to a
          // stable one); a last value that was only a bound stays below this iteration's best
          done = { vals: vals.concat(done.vals.filter(function (r) { return !seen[r.k]; }).map(function (r) { return Object.assign({}, r, { v: r.exact ? r.v : Math.min(r.v, top - 1e-6) }); })), d };
          depth = d;
        }
        break;
      }
      if (S4.abort && !vals.length) break;
      done = { vals: vals.slice(), d };
      depth = d;
      if (S4.abort) break;
      order.sort(function (x, y) { return ((y.v != null ? y.v : -1e9) - (x.v != null ? x.v : -1e9)) || (x.k - y.k); });
      const used = S4.nodes - itStart, ratio = prevUsed > 0 ? Math.max(2.5, used / prevUsed) : 6;
      prevUsed = used; itStart = S4.nodes;
      if (d >= 3 && S4.nodes + used * ratio > S4.budget * 2.5) break;  // the next iteration would not get far: stop here
    }
    if (!done) return null;
    const ranked = done.vals.slice().sort(function (x, y) { return (y.v - x.v) || (x.k - y.k); });
    return { ranked, depth };
  }
  /** Easy (§8.1): a shallow search, then a seeded human pick — mostly the best, sometimes a near-best, never a big blunder;
   *  it likes a fight: when a capture with K.O. ≥ 40 % or a positive quick gain exists, it attacks on 65 % of those turns */
  function rookiePick4(s, ranked) {
    const rnd = seeded(s, 0x7004);
    const vtop = ranked[0].v;
    let pool = ranked.filter(function (r) { return r.v >= vtop - TUNE.easyGap; });
    const fights = ranked.filter(function (r) { return r.a.type === 'attack' && ((r.ko || 0) >= 0.4 || (r.gain || 0) > 0) && r.v >= vtop - 2.5; });
    if (fights.length && rnd() < 0.65) pool = fights;
    if (rnd() < 0.2) { const k = Math.floor(rnd() * Math.min(3, pool.length)); return pool[k]; }
    const vmax = pool[0].v, T = 0.45;
    let tot = 0;
    const w = pool.map(function (r) { const x = Math.exp(Math.max(-30, (r.v - vmax) / T)); tot += x; return x; });
    let u = rnd() * tot;
    for (let k = 0; k < pool.length; k++) { u -= w[k]; if (u <= 0) return pool[k]; }
    return pool[pool.length - 1];
  }

  /** V3: what the compact board does not hold, for `me` (the player terms of static3: gold, elixir, a banked spell, bounty) */
  function extra3(st, me) {
    let v = 0;
    ['p1', 'p2'].forEach(function (side) {
      const P = st.players[side], sg = side === me ? 1 : -1;
      v += sg * (goldTerm3(P) + TUNE3.el * (P.elixir || 0) + (P.m3.spell > 0 ? TUNE3.spell : 0) + TUNE3.bounty * (P.m3.bounty || 0));
    });
    // round 4: the king hunt — spells no longer touch the King, so pieces are nudged toward the enemy King (Brawl / Mayhem)
    if (TUNE3.kTrop && st.m3 && st.m3.phase !== 'chess') {
      const N = st.size, kI = { p1: X().kingIdx(st, 'p1'), p2: X().kingIdx(st, 'p2') };
      for (let i = 0; i < st.board.length; i++) {
        const p = st.board[i];
        if (!p || p.cls === 'K' || p.npc) continue;
        const ek = kI[p.side === 'p1' ? 'p2' : 'p1'];
        if (ek < 0) continue;
        const d = Math.max(Math.abs(ek % N - i % N), Math.abs(Math.floor(ek / N) - Math.floor(i / N)));
        v += (p.side === me ? 1 : -1) * TUNE3.kTrop * Math.max(0, 4 - d);
      }
    }
    return v + (st.m3 && st.m3.phase === 'mayhem' ? npcThreat3(st, me) : 0);   // round 5: the NPCs' next strikes
  }
  // ------------------------------------------------------------------ V2 / V3 on the same search (mx positions)
  /* plan2 / plan3 keep their own root actions (skills, supers, recruit, drops) and their exact engine children;
     each child is put on the compact board (K4.fromStateX) and searched by the V7 search above. roots = [{a, k, ch:[{p, state}],
     adj}]; extra(state, me) adds what the board does not hold (V3 gold, elixir, spell, bounty). Each root keeps its own
     transposition table / killers / history, so its value does not depend on the order (the root adjustments are additive).
     → {ranked:[{a, v, k}], depth, nodes, timedOut} or null when a child does not fit the compact board. */
  function searchMx(s, level, opts, clock, roots, extra) {
    const L = L4[level], me = s.turn;
    const wall = typeof clock === 'function' && !opts.deterministic;
    const cap = Math.min(L.cap, opts.budgetMs != null ? opts.budgetMs : Infinity);
    const S4 = new Search4(level, { nodes: opts.nodes || L.mxNodes || L.nodes, clock: wall ? clock : null, cap, late: 0 });
    const M = K4.mxCtx(s);
    if (M.m3) {          // round 7: the root side (its King hunt counts ×kAgg), the clock's last minute and the score gap (p1 − p2)
      M.me = me === 'p1' ? 1 : -1;
      const SC = E().m3.sched(s), lc = s.cfg.clock ? 1 - (SC.T - s.m3.t) / 60000 : 0, w = Math.max(4, Math.round(SC.ply.end / 4));
      M.lt = Math.max(0, Math.min(1, Math.max(lc, (s.ply - (SC.ply.end - w)) / w)));
      const sc = E().m3.score(s);
      M.sd = sc.p1.total - sc.p2.total;
    }
    for (let k = 0; k < roots.length; k++) {
      const r = roots[k];
      r.cx = S4.ctx();
      for (let j = 0; j < r.ch.length; j++) {
        const c = r.ch[j];
        let st = c.state, guard = 0;
        while (st.m3 && st.m3.promo && !st.over && st.m3.promo.side === st.turn && guard++ < 3) st = E().apply(st, promoPick3(st), SIM).state;
        c.sg = st.turn === me ? 1 : -1; c.ex = extra ? extra(st, me) : 0; c.term = null;
        if (st.over) c.term = st.over.winner == null ? 0 : (st.over.winner === me ? WIN4 : -WIN4);
        else { c.pos = K4.fromStateX(st, M); if (!c.pos) return null; }
      }
    }
    const value = function (r, c, d, lo) {        // c's value for `me`, searched d − 1 plies on (≥ lo, or exact when lo is null)
      if (c.term !== null) return c.term;
      if (lo === null) return c.sg > 0 ? S4.node(c.pos, d - 1, -Infinity, Infinity, 1) : -S4.node(c.pos, d - 1, -Infinity, Infinity, 1);
      let x = c.sg > 0 ? S4.node(c.pos, d - 1, lo, lo + PV_EPS, 1) : -S4.node(c.pos, d - 1, -lo - PV_EPS, -lo, 1);
      if (x > lo && !S4.abort) x = c.sg > 0 ? S4.node(c.pos, d - 1, lo, Infinity, 1) : -S4.node(c.pos, d - 1, -Infinity, -lo, 1);
      return x;
    };
    let done = null, depth = 0, itStart = 0, prevUsed = 0;
    const order = roots.slice();
    for (let d = 1; d <= L.depth; d++) {
      let alpha = -Infinity;
      const vals = [];
      for (let k = 0; k < order.length; k++) {
        // attacks and the first roots: exact; the rest first against alpha (a child that fails low is only an upper bound;
        // when the average still beats alpha those children are searched again in full)
        const r = order[k], full = level === 'rookie' || k < 3 || r.a.type === 'attack';
        S4.use(r.cx);
        let v = 0, mass = 0;
        const xs = [], lows = [];
        for (let j = 0; j < r.ch.length && !S4.abort; j++) {
          const c = r.ch[j], lo = full ? null : alpha - r.adj - c.ex, x = value(r, c, d, lo);
          if (S4.abort) break;
          xs[j] = x; if (lo !== null && c.term === null && x <= lo) lows.push(j);
          v += c.p * (x + c.ex); mass += c.p;
        }
        if (S4.abort) break;
        if (lows.length && v / mass + r.adj > alpha) {
          for (let q = 0; q < lows.length && !S4.abort; q++) {
            const j = lows[q], c = r.ch[j], x = value(r, c, d, null);
            v += c.p * (x - xs[j]);
          }
          if (S4.abort) break;
          lows.length = 0;
        }
        r.v = v / mass + r.adj; r.exact = true;
        if (lows.length) { r.v = Math.min(r.v, alpha - 1e-6); r.exact = false; }   // failed low: an upper bound
        vals.push(r);
        if (r.v > alpha) alpha = r.v;
      }
      // an unfinished iteration is dropped: each root keeps its own memory, so the values of the last full iteration do not
      // depend on the other roots (the root adjustments stay exactly additive)
      if (S4.abort && d > 1) break;
      if (S4.abort && !vals.length) break;
      done = { vals: vals.map(function (r) { return { a: r.a, v: r.v, k: r.k, ch: r.ch, exact: r.exact }; }), d };
      depth = d;
      if (S4.abort) break;
      order.sort(function (x, y) { return ((y.v != null ? y.v : -1e9) - (x.v != null ? x.v : -1e9)) || (x.k - y.k); });
      const used = S4.nodes - itStart, ratio = prevUsed > 0 ? Math.max(2.5, used / prevUsed) : 6;
      prevUsed = used; itStart = S4.nodes;
      if (d >= 3 && S4.nodes + used * ratio > S4.budget * 1.2) break;  // the next iteration would not finish: stop here
    }
    if (!done) return null;
    const ranked = done.vals.map(function (r) { return { a: r.a, v: r.v, k: r.k, ch: r.ch }; }).sort(function (x, y) { return (y.v - x.v) || (x.k - y.k); });
    return { ranked, depth, nodes: S4.nodes, timedOut: S4.abort };
  }

  // ------------------------------------------------------------------ V2 search (docs/V2-mechanics.md §9)
  /* Expectimax on real engine states (apply(…, {sim:true}) with each result row's representative faces), so every number —
     bands, wounds, fame, grit, armour pips, exposed, cornered, Spear wall, the class skills — is the engine's own.
     Value of a piece = base (P1 N3 B3 R5 Q9) × (0.4 + 0.6·hp/maxHp) + 0.7·(rank + sword) + 0.5·pips; King: hearts, armour,
     −1.5 per enemy piece that can strike him, −3 if cornered. Leaves add the side to move's best attack (its backfire and
     exposure priced in). Rookie: 1 ply + a seeded softmax; Veteran: 2 plies (reply beam 8); Warlord: 2 plies (beam 14)
     with every root attack's skill variant and a deeper look at the leading moves. Deterministic per seed and ply. */
  const L2 = {
    rookie:  { depth: 1, beam: 0,  nodes: 4000,  top: 0, cap: 80 },
    veteran: { depth: 2, beam: 8,  nodes: 12000, top: 0, cap: 250 },
    warlord: { depth: 2, beam: 14, nodes: 30000, top: 6, cap: 500 }
  };
  const BV2 = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  const WIN2 = 60, KHP2 = 1.4, SKILL_COST2 = 0.45;
  // tuning hooks: expo = the price of a turn exposed, per value point; qtax = V2 (docs/V2-mechanics.md §10) premium on a root
  // Queen attack — 0.2 brings the Queen's kill share from ~1.7× to ~1.2× the average N/B/R (200 warlord + veteran self-play)
  const TUNE2 = { expo: 0.08, qrisk: 1, qtax: 0.2 };
  const LO2 = { cards: false, strikes: false, fate: false, skills: false, skills2: true };
  function val2(p, hp) {
    if (hp == null) hp = p.hp;
    if (hp <= 0) return 0;
    return BV2[p.cls] * (0.4 + 0.6 * hp / p.maxHp) + 0.7 * ((p.rank || 0) + (p.sword || 0)) + 0.5 * (p.pips || 0);
  }
  /** every attack on the board: list of {a, d} plus, per side, how many enemy pieces strike its King */
  function contacts2(s) {
    const X_ = X(), b = s.board, out = [], onK = { p1: 0, p2: 0 }, kIdx = { p1: X_.kingIdx(s, 'p1'), p2: X_.kingIdx(s, 'p2') };
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p) continue;
      const ms = X_.moveGen(s, i, false);
      for (let k = 0; k < ms.length; k++) if (ms[k].type === 'attack') {
        out.push({ a: i, d: ms[k].to, side: p.side });
        if (ms[k].to === kIdx[other(p.side)]) onK[other(p.side)]++;
      }
    }
    return { list: out, onK, kIdx };
  }
  /** expected gain of the attack a → d for its attacker (exact rows; backfire, King K.O. and exposure priced in) */
  function gain2(s, a, d, opts) {
    const X_ = X(), att = s.board[a], def = s.board[d];
    const ctx = X_.combatCtx(s, a, d, opts || {}), t = X_.table4(ctx), rows = t.rows;
    let g = 0;
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k];
      let x = 0;
      if (def.cls === 'K') x += r.defHp <= 0 ? WIN2 : KHP2 * (def.hp - r.defHp) + (def.armour && !r.defArmour ? 1 : 0);
      else x += val2(def) - val2(def, r.defHp);
      if (att.cls === 'K') x -= r.attHp <= 0 ? WIN2 : KHP2 * (att.hp - r.attHp);
      else x -= (att.cls === 'Q' ? TUNE2.qrisk : 1) * (val2(att) - val2(att, r.attHp));
      g += r.p * x;
    }
    return g - TUNE2.expo * (att.cls === 'K' ? 3 : BV2[att.cls] * (att.cls === 'Q' ? TUNE2.qrisk : 1));      // exposed for a turn (−2 D)
  }
  /** static V2 value for `me` */
  function static2(s, me, cx) {
    if (s.over) return s.over.winner == null ? 0 : (s.over.winner === me ? WIN2 : -WIN2);
    const N = s.size, b = s.board, X_ = X();
    let v = 0;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p) continue;
      const sg = p.side === me ? 1 : -1, c = i % N, r = (i - c) / N, fwd = p.side === 'p1' ? r : N - 1 - r;
      let x;
      if (p.cls === 'K') {
        x = KHP2 * p.hp + (p.armour ? 1 : 0) - 1.5 * cx.onK[p.side] - (X_.cornered(s, i) ? 3 : 0) - 0.15 * fwd;
      } else {
        x = val2(p) + (p.grit ? 0.15 : 0) + (p.exposed ? -0.1 * BV2[p.cls] : 0) + (p.banner ? 0.1 : 0);
        if (p.cls === 'P') x += 0.06 * Math.max(0, fwd - 1) + (fwd === N - 2 ? 0.5 : 0);
        else if (p.cls !== 'R') x += 0.04 * (3.5 - Math.max(Math.abs(c - 3.5), Math.abs(r - 3.5)));
        if (fwd >= 1 && p.cls !== 'P' && p.moved) x += 0.05;
      }
      v += sg * x;
    }
    return v;
  }
  /** leaf: static + the side to move's best attack (0.6) and its second (0.1) */
  function leaf2(s, me, S) {
    S.nodes++;
    if (s.over) return static2(s, me, null);
    const cx = contacts2(s), mover = s.turn;
    let best = 0, second = 0;
    for (let k = 0; k < cx.list.length; k++) {
      const e = cx.list[k];
      if (e.side !== mover) continue;
      const g = gain2(s, e.a, e.d);
      if (g > best) { second = best; best = g; } else if (g > second) second = g;
    }
    return static2(s, me, cx) + (mover === me ? 1 : -1) * (0.6 * best + 0.1 * second);
  }
  /** chance children of an action: [{p, state}] (attacks: one per result row, forced to its representative faces) */
  function kids2(s, a, pw) {
    if (a.type !== 'attack') return [{ p: 1, state: E().apply(s, a, SIM).state }];
    const o = { power: !!pw };
    if (a.skill2) o.skill2 = a.skill2;
    const rows = E().outcomes(s, a.from, a.to, o), out = [];
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k];
      if (r.p < 0.004) continue;
      out.push({ p: r.p, state: E().apply(s, Object.assign({}, a, { power: !!pw, faces: r.rep.slice() }), SIM).state });
    }
    let m = 0;
    out.forEach(function (c) { m += c.p; });
    out.forEach(function (c) { c.p /= m; });
    return out;
  }
  /** cheap ordering of `s.turn`'s actions (no apply): attacks by exact gain; moves: escape a struck piece, step onto a
   *  square the enemy does not strike, pawn steps, centre */
  function order2(s, acts, S) {
    const me = s.turn, X_ = X(), opp = other(me), N = s.size, cx = contacts2(s), hit = {};
    for (let k = 0; k < cx.list.length; k++) { const e = cx.list[k]; if (e.side === opp) hit[e.d] = Math.max(hit[e.d] || 0, BV2[s.board[e.d].cls] || 4); }
    const ctr = function (i) { const c = i % N, r = (i - c) / N; return 3.5 - Math.max(Math.abs(c - 3.5), Math.abs(r - 3.5)); };
    S.nodes++;
    return acts.map(function (a, k) {
      let q;
      const f = X_.I(s, a.from), t = X_.I(s, a.to);
      if (a.type === 'attack') q = 2 + gain2(s, f, t, a.skill2 ? { skill2: a.skill2 } : {});
      else if (a.type === 'move' || a.type === 'castle') {
        const p = s.board[f], v = p.cls === 'K' ? 4 : BV2[p.cls];
        const safe = !X_.strikes(s, t, opp, f);
        q = (hit[f] ? 0.5 * v : 0) + (safe ? 0 : -0.35 * v) + 0.05 * (ctr(t) - ctr(f)) + (p.cls === 'P' ? 0.08 : 0) + (a.promo ? 3 : 0);
      } else q = -1;
      return { a, q, k };
    }).sort(function (x, y) { return (y.q - x.q) || (x.k - y.k); });
  }
  /** value of state c for `me` with `depth` plies left (c.turn moves next) */
  function node2(c, me, depth, S) {
    if (c.over || depth <= 0 || S.nodes > S.max || (S.clock && (S.nodes & 63) === 0 && S.clock() - S.t0 > S.cap)) return leaf2(c, me, S);
    const acts = E().legalActions(c, LO2).filter(function (a) { return !a.skill2; });     // replies: no skills (cheap)
    if (!acts.length) return leaf2(c, me, S);
    const ord = order2(c, acts, S).slice(0, S.beam);
    const maxi = c.turn === me;
    let best = maxi ? -Infinity : Infinity;
    for (let k = 0; k < ord.length; k++) {
      const ch = kids2(c, ord[k].a, false);
      let v = 0;
      for (let j = 0; j < ch.length; j++) v += ch[j].p * node2(ch[j].state, me, depth - 1, S);
      if (maxi ? v > best : v < best) best = v;
      if (S.nodes > S.max) break;
    }
    return best;
  }
  function plan2(s, level, opts, clock) {
    const L = L2[level] || L2.veteran, me = s.turn;
    const wall = typeof clock === 'function' && !opts.deterministic;
    const cap = Math.min(L.cap, opts.budgetMs != null ? opts.budgetMs : Infinity);
    const S = { nodes: 0, max: opts.nodes || L.nodes, beam: L.beam, clock: wall ? clock : null, t0: wall ? clock() : 0, cap };
    const out = function () { return S.nodes > S.max || (S.clock && S.clock() - S.t0 > S.cap); };
    const pw = mul(s, 0x9E37)() < (PERFECT_RATE[level] || 0.55);
    let acts = rootActs(s, opts, LO2);
    if (level === 'rookie') acts = acts.filter(function (a) { return !a.skill2; });
    if (acts.length === 1) return { action: fin2(acts[0], pw), value: 0, depth: 0, v2: true, nodes: 0 };
    // V7: the opening book, then the V7 search on the compact board below each root action's exact engine children (the old
    // shallow expectimax stays as the fallback for a position the compact board cannot hold)
    if (level !== 'rookie' && opts.book !== false) {
      const bk = bookMove(s, acts);
      if (bk) return { action: fin2(bk, pw), value: 0, depth: 0, v2: true, nodes: 0, book: true, ranked: [{ a: bk, v: 0 }] };
    }
    const byV = function (x, y) { return (y.v - x.v) || (x.k - y.k); };
    const R = searchMx(s, level, opts, clock, acts.map(function (a, k) { return { a, k, ch: kids2(s, a, pw), adj: -(a.skill2 ? SKILL_COST2 : 0) - tax2(s, a) }; }), null);
    let ranked, depth = 1, partial = false;
    if (R) { ranked = R.ranked; depth = R.depth; partial = R.timedOut; S.nodes = R.nodes; }
    else {
      // 1 ply for every root (cheap), then the deeper values in that order while the budget lasts
      ranked = acts.map(function (a, k) {
        const ch = kids2(s, a, pw);
        let v = 0;
        for (let j = 0; j < ch.length; j++) v += ch[j].p * leaf2(ch[j].state, me, S);
        return { a, v: v - (a.skill2 ? SKILL_COST2 : 0) - tax2(s, a), k, ch };
      });
      ranked.sort(byV);
      if (L.depth >= 2) {
        let done = 0;
        for (let k = 0; k < ranked.length; k++) {
          if (out()) { partial = true; break; }
          const r = ranked[k];
          let v = 0;
          for (let j = 0; j < r.ch.length; j++) v += r.ch[j].p * node2(r.ch[j].state, me, L.depth - 1, S);
          r.d2 = v - (r.a.skill2 ? SKILL_COST2 : 0) - tax2(s, r.a);
          done++;
        }
        if (done) {
          depth = 2;
          let worst = Infinity;
          ranked.forEach(function (r) { if (r.d2 != null && r.d2 < worst) worst = r.d2; });
          ranked.forEach(function (r) { r.v = r.d2 != null ? r.d2 : Math.min(r.v - 0.5, worst); });   // unsearched roots stay below
          ranked.sort(byV);
        }
      }
      if (L.top && depth === 2 && !partial && !out()) {   // Warlord: the leaders a ply deeper (wider reply beam), blended
        const S2 = { nodes: 0, max: S.max - S.nodes, beam: L.beam + 4, clock: S.clock, t0: S.t0, cap: S.cap };
        const top = ranked.slice(0, L.top);
        let ok = true;
        for (let k = 0; k < top.length && ok; k++) {
          const r = top[k];
          let v = 0;
          for (let j = 0; j < r.ch.length; j++) v += r.ch[j].p * node2(r.ch[j].state, me, 2, S2);
          r.d3 = v - (r.a.skill2 ? SKILL_COST2 : 0) - tax2(s, r.a);
          if (S2.nodes > S2.max || (S2.clock && S2.clock() - S2.t0 > S2.cap)) ok = false;
        }
        // reorder the leaders among themselves only (a 3-ply value reads the opponent's threat last: not comparable with
        // the 2-ply values of the rest)
        if (ok) { top.forEach(function (r) { r.v3 = 0.5 * r.v + 0.5 * r.d3; }); top.sort(function (x, y) { return (y.v3 - x.v3) || (x.k - y.k); }); ranked.splice.apply(ranked, [0, top.length].concat(top)); depth = 3; }
        S.nodes += S2.nodes;
      }
    }
    let pick = ranked[0];
    if (level === 'rookie') {
      const rnd = seeded(s, 0x7002), vmax = ranked[0].v, T = 0.7;
      let tot = 0;          // V7: a human pick among the near-best (never a move a pawn and a half worse)
      const w = ranked.map(function (r) { const x = r.v < vmax - 1.25 * TUNE.easyGap ? 0 : Math.exp(Math.max(-30, (r.v - vmax) / T)); tot += x; return x; });
      let u = rnd() * tot;
      for (let k = 0; k < ranked.length; k++) { u -= w[k]; if (u <= 0) { pick = ranked[k]; break; } }
    }
    return { action: fin2(pick.a, pw), value: pick.v, depth, v2: true, nodes: S.nodes, timedOut: partial,
      ranked: ranked.slice(0, 12).map(function (r) { return { a: r.a, v: r.v }; }) };
  }
  /** §10 tuning: a Queen attack at the root pays a small premium (the Queen should not do all the fighting) */
  function tax2(s, a) {
    if (a.type !== 'attack' || !TUNE2.qtax) return 0;
    const p = s.board[X().I(s, a.from)];
    return p && p.cls === 'Q' ? TUNE2.qtax : 0;
  }
  function fin2(a, pw) {
    if (!a || a.type !== 'attack') return a;
    const out = Object.assign({}, a, { power: !!pw, special: false, super: false });
    if (!out.skill2) delete out.skill2;
    delete out.face; delete out.face2; delete out.faces;
    return out;
  }

  // ------------------------------------------------------------------ V3 "Brawl" search (docs/V3-mechanics.md §10)
  /* plan3: plan2's expectimax on real engine states (apply(…, {sim:true}) with representative faces), extended with the V3
     actions. Roots: moves / attacks (+ the elixir super and class-skill variants), every legal rob, recruits above the
     p floor (pawn 0.20, others 0.07), and drops pre-filtered by the buy rules (rook ≥ 12 gold · minor ≥ 8 after 3:00 · pawn at
     ≥ 16 or after 4:30) on ≤ 6 squares per class. Replies are moves / attacks only (cheap). Gold is worth 0.4 material per
     gold up to 12, then 0.15. A spell is decided before the search by the §10 centre scores (cast at ≥ 1.5, or ≥ 0.5 when a
     banked charge would be wasted); the class promotion by rule. Rookie: 1 ply + a seeded softmax and a random rob / recruit
     30 % of the time when one exists. Deterministic per seed and ply; the search never stamps a.t (time never moves). */
  const L3 = {
    rookie:  { depth: 1, beam: 0,  nodes: 4000,  top: 0, cap: 80 },
    veteran: { depth: 2, beam: 8,  nodes: 12000, top: 0, cap: 250 },
    warlord: { depth: 2, beam: 12, nodes: 30000, top: 5, cap: 500 }
  };
  const BV3 = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 4 };
  const WIN3 = 60, KHP3 = 1.4;
  // el = elixir point · spell = a banked charge · skill = the price of spending a class skill · zone = standing on a mired /
  // fog tile per value point (telegraph: half) · rank = per rank · bounty = per time-up bounty point · tempo = a drop's tempo
  // (round 2: recruitT 0.8 → 1.6 with the easier recruit table — ≈ 2.5 attempts, ≈ 1 turncoat a veteran match)
  // robT / recruitT = the turn a rob / recruit attempt spends standing still (keeps them to the §14 shares: robs 10–25 % of
  // combat actions, 0.5–2 recruit attempts a match) · chessAtk = the chess-minute bonus for an even-or-better attack (no
  // volley) and chessJit = a seeded ± jitter on the chess-minute root ranking (opening variety: the minute is not one fixed line)
  // · rookieMinor = the rookie's random rob / recruit chance, rookieRecruit = the share of recruits it keeps in that pool
  const TUNE3 = { el: 0.1, spell: 0.6, skill: 0.45, zone: 0.6, fog: 0.3, rank: 0.5, bounty: 0.5, tempo: 0.5, qtax: 0.2, recruitT: 1.6, chessAtk: 2.0, chessJit: 0.2, rookieMinor: 0.15, rookieRecruit: 0.4, buyMinor: 0.35, buyPawn: 0.75, kHunt: 1.5, kingAtk: 0, kTrop: 0.1, kz: 3, npcRisk: 0.35, spellLate: 0.6,
    // round 7 (owner: chess-like plans, more regicide): King danger (kdW·units², cap, the root side's hunt ×kAgg, ×(1 + kLate) late
    // when behind on score), mop-up, rook on the 7th, outposts, check ordering / extension, the opening principles (open·), rookie
    kdW: 0.12, kdCap: 4, kAgg: 1.6, kLate: 1, mop: 0.08, r7: 0.15, outpost: 0.2, chk: 1, open: 1, rookieOpen: 1.5, rookieBook: 8 };   // round 4: kz × the V3 King-zone weight, kTrop = pull toward the enemy King
  const LO3 = { cards: false, strikes: false, fate: false, skills: false, skills2: true, supers: true, spells: false, robs: true, drops: true };
  const LO3R = { cards: false, strikes: false, fate: false, skills: false, skills2: false, supers: false, spells: false, robs: false, drops: false };
  function goldVal3(g) { return 0.4 * Math.min(g, 12) + 0.15 * Math.max(0, g - 12); }
  function goldTerm3(P) { return P.m3.slots > 0 ? goldVal3(P.m3.gold) : 0.02 * P.m3.gold; }
  function val3(p, hp) {
    if (hp == null) hp = p.hp;
    if (hp <= 0) return 0;
    if (p.npc) return 0.12 * (((D.COMBAT_M3.NPC || {})[p.npc.kind] || {}).gold || 2) * hp / p.maxHp;   // round 5: an NPC is worth its purse
    return BV3[p.cls] * (0.4 + 0.6 * hp / p.maxHp) + TUNE3.rank * ((p.m3 && p.m3.rank) || 0);
  }
  /** round 3: a share of the match is behind us (E.m3.sched scales the 3:00 table to this clock; clock or ply column) */
  function late3(s, frac) { const SC = E().m3.sched(s); return (!!s.cfg.clock && s.m3.t >= frac * SC.T) || s.ply >= frac * SC.ply.end; }
  /** expected gain of the attack a → d for its attacker (exact rows; backfire and King blows priced in) */
  function gain3(s, a, d, opts) {
    const X_ = X(), att = s.board[a], def = s.board[d];
    const ctx = X_.combatCtx(s, a, d, opts || {}), rows = X_.table4(ctx).rows;
    let g = 0;
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k];
      let x = 0;
      if (def.cls === 'K') x += r.defHp <= 0 ? WIN3 : KHP3 * (def.hp - r.defHp) + (def.armour && !r.defArmour ? 1 : 0);
      else x += val3(def) - val3(def, r.defHp) + (r.defHp <= 0 ? (def.m3.rank || 0) * (0.4 + TUNE3.bounty) : 0);
      if (att.cls === 'K') x -= r.attHp <= 0 ? WIN3 : KHP3 * (att.hp - r.attHp);
      else x -= val3(att) - val3(att, r.attHp);
      g += r.p * x;
    }
    return g;
  }
  function static3(s, me, cx) {
    if (s.over) return s.over.winner == null ? 0 : (s.over.winner === me ? WIN3 : -WIN3);
    const N = s.size, b = s.board, X_ = X(), M = s.m3, pd = M.pending;
    const tele = pd ? ({ storm: 0.6 * TUNE3.zone, fog: 0.5 * TUNE3.fog, tsunami: 0.1, gale: 0 })[pd.kind] || 0 : 0;
    let v = 0;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p || p.npc) continue;
      const sg = p.side === me ? 1 : -1, c = i % N, r = (i - c) / N, fwd = p.side === 'p1' ? r : N - 1 - r;
      let x;
      if (p.cls === 'K') {
        x = KHP3 * p.hp + (p.armour ? 1 : 0) - TUNE3.kHunt * cx.onK[p.side] - (X_.cornered(s, i) ? 3 : 0) - 0.15 * fwd + 0.3 * (p.m3.rank || 0);
      } else {
        const bv = BV3[p.cls], f = M.cell[i];
        x = val3(p);
        if (p.cls === 'P') x += 0.06 * Math.max(0, fwd - 1) + (fwd === N - 2 ? 0.5 : 0);
        else if (p.cls !== 'R') x += 0.04 * (3.5 - Math.max(Math.abs(c - 3.5), Math.abs(r - 3.5)));
        if (fwd >= 1 && p.cls !== 'P' && p.moved) x += 0.05;
        if (f & 1) x -= TUNE3.zone * bv; else if (f & 2) x -= TUNE3.fog * bv;
        if (f & 4) x -= 0.1 * bv;
        if ((f & 8) && tele) x -= tele * bv;
        if (p.m3.st.bound) x -= 0.3 * bv; else if (p.m3.st.stun) x -= 0.15 * bv;
        if (p.m3.st.curse) x -= 0.1 * bv;
      }
      v += sg * x;
    }
    ['p1', 'p2'].forEach(function (side) {
      const P = s.players[side], sg = side === me ? 1 : -1;
      v += sg * (goldTerm3(P) + TUNE3.el * (P.elixir || 0) + (P.m3.spell > 0 ? TUNE3.spell : 0) + TUNE3.bounty * P.m3.bounty);
    });
    return v + npcThreat3(s, me);
  }
  /** round 5: the neutral NPCs strike after every full round — a piece of ours an NPC could capture is at risk (theirs too) */
  function npcThreat3(s, me) {
    let v = 0;
    const X_ = X();
    for (let i = 0; i < s.board.length; i++) {
      const n = s.board[i];
      if (!n || !n.npc) continue;
      const hit = { p1: 0, p2: 0 }, cnt = { p1: 0, p2: 0 };
      X_.moveGen(s, i, true).forEach(function (m) {
        const q = s.board[m.to];
        if (m.type !== 'attack' || !q || q.npc || q.cls === 'K') return;
        hit[q.side] += val3(q); cnt[q.side]++;
      });
      ['p1', 'p2'].forEach(function (x) { if (cnt[x]) v += (x === me ? -1 : 1) * TUNE3.npcRisk * hit[x] / (cnt.p1 + cnt.p2); });
    }
    return v;
  }
  function leaf3(s, me, S) {
    S.nodes++;
    if (s.over) return static3(s, me, null);
    const cx = contacts2(s), mover = s.turn;
    let best = 0, second = 0;
    for (let k = 0; k < cx.list.length; k++) {
      const e = cx.list[k];
      if (e.side !== mover) continue;
      const g = gain3(s, e.a, e.d);
      if (g > best) { second = best; best = g; } else if (g > second) second = g;
    }
    return static3(s, me, cx) + (mover === me ? 1 : -1) * (0.6 * best + 0.1 * second);
  }
  /** chance children of an action: [{p, state}] */
  function kids3(s, a) {
    let rows = null;
    if (a.type === 'attack') {
      const o = {};
      if (a.skill2) o.skill2 = a.skill2;
      if (a.super) o.super = true;
      rows = E().outcomes(s, a.from, a.to, o);
    } else if (a.type === 'recruit') rows = E().m3.minorRows(s, a);
    if (!rows) return [{ p: 1, state: E().apply(s, a, SIM).state }];
    const out = [];
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k];
      if (r.p < 0.004) continue;
      out.push({ p: r.p, state: E().apply(s, Object.assign({}, a, { faces: r.rep.slice() }), SIM).state });
    }
    let m = 0;
    out.forEach(function (c) { m += c.p; });
    out.forEach(function (c) { c.p /= m; });
    return out;
  }
  function order3(s, acts, S) {
    const me = s.turn, X_ = X(), opp = other(me), N = s.size, cx = contacts2(s), hit = {};
    for (let k = 0; k < cx.list.length; k++) { const e = cx.list[k]; if (e.side === opp) hit[e.d] = Math.max(hit[e.d] || 0, BV3[s.board[e.d].cls] || 4); }
    const ctr = function (i) { const c = i % N, r = (i - c) / N; return 3.5 - Math.max(Math.abs(c - 3.5), Math.abs(r - 3.5)); };
    S.nodes++;
    return acts.map(function (a, k) {
      let q;
      const f = X_.I(s, a.from), t = X_.I(s, a.to);
      if (a.type === 'attack') {
        const d = s.board[t];
        q = 2 + gain3(s, f, t, a.skill2 ? { skill2: a.skill2 } : (a.super ? { super: true } : {}));
        if (d && d.m3 && (d.m3.st.bound || d.m3.st.stun || X_.m3Mired(s, t))) q += 1;      // §10: +1 priority on a statused enemy
      } else if (a.type === 'move') {
        const p = s.board[f], v = BV3[p.cls];
        const safe = !X_.strikes(s, t, opp, f), cell = s.m3.cell[t];
        q = (hit[f] ? 0.5 * v : 0) + (safe ? 0 : -0.35 * v) + 0.05 * (ctr(t) - ctr(f)) + (p.cls === 'P' ? 0.08 : 0) + (a.promo ? 3 : 0) -
          (p.cls !== 'K' && (cell & 3) ? TUNE3.zone * v : 0) - (p.cls !== 'K' && (cell & 8) ? 0.3 * v : 0);
      } else if (a.type === 'recruit') q = 1.2;
      else if (a.type === 'drop') q = 1.5 + BV3[a.cls] * 0.3;
      else q = -1;
      return { a, q, k };
    }).sort(function (x, y) { return (y.q - x.q) || (x.k - y.k); });
  }
  function node3(c, me, depth, S) {
    if (c.over || depth <= 0 || S.nodes > S.max || (S.clock && (S.nodes & 63) === 0 && S.clock() - S.t0 > S.cap)) return leaf3(c, me, S);
    if (c.m3.promo) return node3(E().apply(c, promoPick3(c), SIM).state, me, depth, S);
    const acts = E().legalActions(c, LO3R);
    if (!acts.length) return leaf3(c, me, S);
    const ord = order3(c, acts, S).slice(0, S.beam);
    const maxi = c.turn === me;
    let best = maxi ? -Infinity : Infinity;
    for (let k = 0; k < ord.length; k++) {
      const ch = kids3(c, ord[k].a);
      let v = 0;
      for (let j = 0; j < ch.length; j++) v += ch[j].p * node3(ch[j].state, me, depth - 1, S);
      if (maxi ? v > best : v < best) best = v;
      if (S.nodes > S.max) break;
    }
    return best;
  }
  /** §10 class promotion: a pawn becomes a Rook (a Knight if that gives check); B / N / R a Queen when the cap allows */
  function promoPick3(s) {
    const pr = s.m3.promo, E_ = E();
    let cls = pr.options[0];
    if (pr.options.indexOf('R') >= 0) {
      cls = 'R';
      const w = E_.apply(s, { type: 'promo3', id: pr.id, cls: 'N' }, SIM).state;
      if (X().m3InCheck(w, other(pr.side))) cls = 'N';
    } else cls = pr.options.indexOf('Q') >= 0 ? 'Q' : null;
    return { type: 'promo3', id: pr.id, cls };
  }
  /** §10 spells (round 4: one tap, a seeded random 3×3 over the enemy — the AI casts the same way, so it prices the
   *  AVERAGE centre): bound / stunned 0.4·v (+0.3·v if we can strike it this turn) · a wound (never lethal, dazes the piece
   *  for a turn) 0.6·v · War Curse 0.35·v. Cast when the mean ≥ 0.8, or ≥ 0.2 with a grant tick close (a banked charge
   *  would be lost) → {action:{type:'spell'}, score} or null */
  function spellPick3(s, level) {
    const E_ = E(), X_ = X(), me = s.turn, info = E_.m3.spell(s, me);
    if (!info.ready || s.m3.promo) return null;
    const centres = E_.m3.spellCenters(s);
    if (!centres.length) return null;
    const Z = D.COMBAT_M3.SPELL.zhuge, reach = {}, pW = (21 - Z.wound) / 20;
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (!p || p.side !== me) continue;
      X_.moveGen(s, i, false).forEach(function (m) { if (m.type === 'attack') reach[m.to] = true; });
    }
    const v3 = function (p) { return BV3[p.cls] + 0.5 * ((p.m3 && p.m3.rank) || 0); };
    let sum = 0;
    centres.forEach(function (sq) {
      const pv = E_.m3.spellPreview(s, sq, me), id = pv.id;
      let sc = 0;
      if (id === 'kamikaze') {
        const w = E_.apply(s, { type: 'spell', at: sq }, SIM), ev = w.events.filter(function (e) { return e.t === 'm3spell'; })[0];
        (ev ? ev.hits : []).forEach(function (h) {
          const j = X_.I(s, h.from || h.sq), p = s.board[j];
          if (!p) return;
          const v = v3(p);
          sc += 0.4 * v + (reach[j] ? 0.3 * v : 0);
          if (h.effect === 'slam' && h.dmg) sc += 0.6 * v;
        });
      } else pv.targets.forEach(function (tsq) {
        const j = X_.I(s, tsq), p = s.board[j], v = v3(p);
        if (id === 'nagapasha') sc += 0.4 * v + (reach[j] ? 0.3 * v : 0);
        else if (id === 'warCurse') sc += 0.35 * v;
        else sc += pW * 0.6 * v;
      });
      sum += sc;
    });
    const avg = sum / centres.length;
    // round 5: one spell per match — cast on a rich board (≥ 1.2), or past TUNE3.spellLate of the match on anything worthwhile
    if (avg >= 1.2 || (late3(s, TUNE3.spellLate) && avg >= 0.3)) return { action: { type: 'spell' }, score: avg };
    return null;
  }
  /** §10 pre-filters: recruits above the p floor; drops by the buy rules on ≤ 6 squares per class */
  function prefilter3(s, acts) {
    const E_ = E(), X_ = X(), me = s.turn, opp = other(me), P = s.players[me].m3, g = P.gold, N = s.size;
    const late30 = late3(s, TUNE3.buyMinor), late45 = late3(s, TUNE3.buyPawn);
    // V3 round 2: the buy rules follow the data prices (rook when affordable · a minor late (round 3: past TUNE3.buyMinor of the
    // match) or with rook money · a pawn when gold would otherwise be wasted near the cap, or past TUNE3.buyPawn)
    const PR = D.COMBAT_M3.PRICE, cap = D.COMBAT_M3.GOLD.cap;
    const allow = { R: g >= PR.R, N: g >= PR.N && (late30 || late45 || g >= PR.R), B: g >= PR.B && (late30 || late45 || g >= PR.R), P: g >= PR.P && (g >= cap - 4 || late45) };
    const drops = {}, out = [];
    acts.forEach(function (a) {
      if (a.type === 'recruit') {
        const o = E_.m3.recruitOdds(s, a.from, a.to), d = s.board[X_.I(s, a.to)];
        if (o.p >= (d.cls === 'P' ? 0.25 : 0.10)) out.push(a);
      } else if (a.type === 'drop') { if (allow[a.cls]) (drops[a.cls] = drops[a.cls] || []).push(a); }
      else out.push(a);
    });
    const attacked = {};
    for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && p.side === me && X_.strikes(s, i, opp, -1)) attacked[i] = true; }
    Object.keys(drops).forEach(function (cls) {
      const sc = drops[cls].map(function (a, k) {
        const t = X_.I(s, a.to), c = t % N, r = (t - c) / N;
        let q = 0, nb = 0;
        X_.NB(s, t).forEach(function (j) { const p = s.board[j]; if (p && p.side === me) { nb++; if (attacked[j]) q += 1.5; } });
        if (!nb && !q) return { a, q: -99, k };
        q += 0.4 * nb - (X_.strikes(s, t, opp, -1) ? 2 : 0) + 0.1 * (3.5 - Math.abs(c - 3.5));
        return { a, q, k };
      }).filter(function (x) { return x.q > -99; }).sort(function (x, y) { return (y.q - x.q) || (x.k - y.k); }).slice(0, 6);
      sc.forEach(function (x) { out.push(x.a); });
    });
    return out;
  }
  /** what the root ranking adds to an action's searched value: skill price, the drop's gold refund minus tempo, Queen tax */
  /* round 7 (owner: «развитие как в шахматах»): the opening principles on the standard board in the chess minute — develop the
     minors (knights first), castle early, the centre pawns, no early Queen, no King walk, no rook lift before castling, no rim
     pawns / rim knights, no piece moved twice, then connect the rooks. A piece that is attacked may run (no penalty). */
  function openAdj3(s, a) {
    const B = D.BOARDS[s.cfg.board] || {};
    if (s.size !== 8 || B.back !== 'RNBQKBNR' || s.m3.phase !== 'chess' || s.ply >= 24 || (a.type !== 'move' && a.type !== 'attack')) return 0;
    const X_ = X(), f = X_.I(s, a.from), t = X_.I(s, a.to), p = s.board[f];
    if (!p || p.npc) return 0;
    const me = p.side, opp = other(me), N = 8, fc = f % N, tc = t % N, rr = function (i) { const r = (i - i % N) / N; return me === 'p1' ? r : N - 1 - r; };
    if (a.type === 'attack') return p.cls === 'K' ? -0.4 : 0;
    let undev = 0, kHome = false, castled = false, nHome = 0;
    for (let i = 0; i < s.board.length; i++) {
      const q = s.board[i];
      if (!q || q.side !== me) continue;
      if ((q.cls === 'N' || q.cls === 'B') && rr(i) === 0 && !q.moved) { undev++; if (q.cls === 'N') nHome++; }
      if (q.cls === 'K') { kHome = !q.moved; castled = q.moved && rr(i) === 0 && (i % N >= 6 || i % N <= 2); }
    }
    const run = X_.strikes(s, f, opp, -1);
    let v = 0;
    switch (p.cls) {
      case 'K': if (Math.abs(tc - fc) === 2) v += 0.6; else if (!run) v -= 1.0; break;
      case 'Q':
        if (!run && undev >= 2) v -= 0.5;
        else if (castled && !undev && rr(f) === 0 && rr(t) <= 2) v += 0.15;     // the rooks connect
        break;
      case 'R': if (!run && kHome) v -= 0.5; break;
      case 'P':
        if (fc === 0 || fc === 7) v -= 0.4;
        else if (fc === 5 && (kHome || castled)) v -= 0.3;
        else if ((fc === 3 || fc === 4) && rr(f) === 1 && s.ply < 10) v += 0.15;
        break;
      default:          // N / B
        if (rr(f) === 0 && !p.moved) v += 0.25 - (p.cls === 'B' && nHome === 2 ? 0.1 : 0);
        else if (!run && undev >= 1) v -= 0.3;
        if (!run && rr(t) === 0) v -= 0.3;
        if (p.cls === 'N' && (tc === 0 || tc === 7)) v -= 0.3;
    }
    return v;
  }
  function rootAdj3(s, a, child, level) {
    let v = 0;
    if (TUNE3.open) v += TUNE3.open * (level === 'rookie' ? TUNE3.rookieOpen : 1) * openAdj3(s, a);
    if (a.skill2) v -= TUNE3.skill;
    if (a.type === 'recruit') v -= TUNE3.recruitT;
    if (a.type === 'drop' && child) { const me = s.turn; v += goldTerm3(s.players[me]) - goldTerm3(child.players[me]) - TUNE3.tempo; }
    if (a.type === 'attack' && TUNE3.qtax) { const p = s.board[X().I(s, a.from)]; if (p && p.cls === 'Q') v -= TUNE3.qtax; }
    if (a.type === 'attack' && TUNE3.kingAtk) { const q = s.board[X().I(s, a.to)]; if (q && q.cls === 'K') v += TUNE3.kingAtk; }   // round 4: the king hunt
    if (a.type === 'attack' && TUNE3.chessAtk && s.m3.phase === 'chess') {          // chess minute: take the even-or-better fights
      const X_ = X(), c = X_.combatCtx(s, X_.I(s, a.from), X_.I(s, a.to), a.skill2 ? { skill2: a.skill2 } : {});
      if (c.mod >= 0 && a.skill2 !== 'volley') v += TUNE3.chessAtk;
    }
    return v;
  }
  /* Hybrid Auto («Автобитва», D.AUTO_M3): orders steer plan3's root ranking — a stance (charge / steady / guard), a focus target (a
     piece id) or a rally square. orderBias3 adds pawn units to a root action AFTER the search ranked it, so the search itself never
     changes, a legal action is never removed and a suicidal focus attack can still lose to a better move. Neutral orders (steady,
     no focus, no rally, no keepSuper) touch nothing and re-sort nothing: the pick is identical to a plain plan3. keepSuper (the
     player's autopilot) makes Steady leave the supers to the player's own hand. */
  function AUTO3() { return D.AUTO_M3 || { BIAS: {}, AI: {} }; }
  function orderNeutral3(o) { return !o || ((o.stance || 'steady') === 'steady' && !o.focusId && !o.rally && !o.keepSuper && !o.kingCare); }
  /** how many enemy pieces could strike side's King next turn (0 without a King) */
  function kingHits3(s, side) {
    const k = X().kingIdx(s, side);
    if (k < 0) return 0;
    let n = 0;
    for (let i = 0; i < s.board.length; i++) { const q = s.board[i]; if (q && q.side !== side && !q.npc && attacks(s, i, k)) n++; }
    return n;
  }
  /** King care (Guard, and the player's autopilot via orders.kingCare): when the own King is struck at, or is down to 1 HP with
   *  an enemy two squares away, an action that leaves fewer enemy pieces able to strike it earns W.king per attacker removed
   *  (block, flee, take the attacker) and loses as much per attacker added. Cached per state: the danger test runs once. */
  let kc3 = { s: null, d: null };
  function kingCare3(s, a, o) {
    const W = AUTO3().BIAS.king, me = s.turn;
    if (!W) return 0;
    if (kc3.s !== s) {
      const X_ = X(), k = X_.kingIdx(s, me);
      let d = null;
      if (k >= 0) {
        const n = kingHits3(s, me), K = s.board[k];
        let near = false;
        if (!n && K.hp <= 1) for (let i = 0; i < s.board.length && !near; i++) { const q = s.board[i]; if (q && q.side !== me && !q.npc && X_.cheb(s, i, k) <= 2) near = true; }
        if (n || near) d = { n, hp: K.hp };
      }
      kc3 = { s, d };
    }
    const d = kc3.d;
    if (!d || a.type === 'spell' || a.type === 'promo3') return 0;
    let w;
    try { w = E().apply(s, a, SIM).state; } catch (e) { return 0; }
    if (w.over) return w.over.winner === me ? 0 : -3 * W.guard;
    const after = kingHits3(w, me), wt = (o.stance === 'guard' ? W.guard : W.care) * (d.hp <= 1 ? 1 : W.full);
    return wt * (d.n - after);
  }
  function orderBias3(s, a, o) {
    if (orderNeutral3(o) || !a) return 0;
    const X_ = X(), N = s.size, W = AUTO3().BIAS, me = s.turn;
    const fi = a.from ? X_.I(s, a.from) : -1, ti = a.to ? X_.I(s, a.to) : -1, p = fi >= 0 ? s.board[fi] : null;
    const cheb = function (x, y) { return X_.cheb(s, x, y); };
    const atk = a.type === 'attack', walks = (a.type === 'move' || atk) && p && p.cls !== 'K';
    let v = 0;
    if ((o.kingCare || o.stance === 'guard') && W.king) v += kingCare3(s, a, o);
    if (o.focusId && W.focus) {
      let fj = -1;
      for (let i = 0; i < s.board.length; i++) { const q = s.board[i]; if (q && q.id === o.focusId && q.side !== me) { fj = i; break; } }
      if (fj >= 0) {
        let c = null;
        if (atk && ti === fj) { try { c = X_.combatCtx(s, fi, ti, a.skill2 ? { skill2: a.skill2 } : (a.super ? { super: true } : {})); } catch (e) { c = null; } }
        if (atk && ti === fj) { if (!c || c.mod >= 0) v += o.focusAtk != null ? o.focusAtk : W.focus.atk; }   // no push into a losing roll
        else if (walks && ti >= 0) { const d = cheb(fi, fj) - cheb(ti, fj); if (d > 0) v += W.focus.step * d; }
      }
    }
    if (o.rally && W.rally) {
      const rj = X_.I(s, o.rally);
      if (rj >= 0 && ti >= 0) {
        if (walks) { const d = cheb(fi, rj) - cheb(ti, rj); if (d > 0) v += W.rally.step * d; }
        if (atk && cheb(ti, rj) <= 2) v += W.rally.atk;
      }
    }
    const st = o.stance || 'steady';
    if (st === 'charge' && W.charge) {
      if (atk) v += W.charge.atk;
      if (a.super) v += W.charge.sup;
      if (a.type === 'move' && p && ti >= 0) {
        const fr = (fi - fi % N) / N, tr = (ti - ti % N) / N, fwd = me === 'p1' ? tr - fr : fr - tr;
        if (fwd > 0) v += W.charge.fwd * fwd; else if (fwd < 0) v += W.charge.back;
      }
    } else if (st === 'guard' && W.guard) {
      if (a.super || a.skill2) v += W.guard.opt;
      if (atk && fi >= 0 && ti >= 0) {
        let c = null; try { c = X_.combatCtx(s, fi, ti, a.skill2 ? { skill2: a.skill2 } : (a.super ? { super: true } : {})); } catch (e) { c = null; }
        if (c && c.mod < 0) v += W.guard.risky;
      }
      if (p && ti >= 0 && a.type === 'move') {
        if (p.cls === 'K') { const tr = (ti - ti % N) / N, rel = me === 'p1' ? tr : N - 1 - tr; if (rel >= 2) v += W.guard.kWalk; }
        else { const k = X_.kingIdx(s, me); if (k >= 0 && cheb(ti, k) <= 1) v += W.guard.ring; }
      }
    } else if (st === 'steady' && W.steady) {
      if (a.super && o.keepSuper) v += W.steady.sup;      // the autopilot's steady: the elixir stays the player's for a manual strike
    }
    return v;
  }
  /** may the player's autopilot use its banked spell now (it still casts only when spellPick3 likes the board)? Yes once the charge
   *  has waited spellGraceMs for the player's own tap, when either King is down to 1 HP, or in the last lateSpellMs (the safety net). */
  function autoSpell3(s, side, bankedMs, leftMs) {
    const X_ = X(), A = AUTO3();
    if (!X_.m3(s)) return false;
    const sp = E().m3.spell(s, side);
    if (!(sp.charges > 0) || sp.used) return false;
    if (leftMs != null && leftMs <= (A.lateSpellMs || 20000)) return true;
    if ((bankedMs || 0) >= (A.spellGraceMs || 45000)) return true;
    for (let i = 0; i < s.board.length; i++) { const q = s.board[i]; if (q && q.cls === 'K' && !q.npc && q.hp <= 1) return true; }
    return false;
  }
  /** the opponent's own orders in a Hybrid Auto match (pure, from the state): stance by the score and the clock, a focus target by
   *  level (rookie never). side = whose orders (default the side to move); the UI calls it for display. */
  function autoOrders3(s, level, side) {
    side = side || s.turn;
    const out = { stance: 'steady', focusId: null, rally: null };
    if (!X().m3(s)) return out;
    const X_ = X(), AI = AUTO3().AI || {}, CM = D.COMBAT_M3, foe = other(side), N = s.size;
    let sc = null; try { sc = E().m3.score(s); } catch (e) { sc = null; }
    const mine = sc ? sc[side].total : 0, theirs = sc ? sc[foe].total : 0;
    const SC = E().m3.sched(s);
    const byPly = (SC.ply.end - s.ply) * CM.SCHED.plyMs * (SC.T / CM.SCHED.ms);
    const left = Math.max(0, Math.min(s.cfg.clock ? SC.T - (s.m3.t || 0) : Infinity, byPly));
    const kMe = X_.kingIdx(s, side), kFoe = X_.kingIdx(s, foe);
    const myK = kMe >= 0 ? s.board[kMe] : null, foeK = kFoe >= 0 ? s.board[kFoe] : null;
    const el = s.players[side].elixir || 0;
    if ((mine - theirs >= (AI.guardLead || 2) && left < (AI.guardLeftMs || 60000)) || (myK && myK.hp <= 1)) out.stance = 'guard';
    else if ((mine < theirs && left < (AI.chargeLeftMs || 90000)) || el >= CM.ELIXIR.max) out.stance = 'charge';
    if (level === 'rookie') return out;
    const tgt = function (id) { out.focusId = id; if (AI.focusAtk != null) out.focusAtk = AI.focusAtk; return out; };   // the AI's own focus pull (lighter than the player's)
    const attackers = function (t) {
      let n = 0;
      for (let i = 0; i < s.board.length; i++) {
        const q = s.board[i];
        if (!q || q.side !== side || q.npc) continue;
        const ms = X_.moveGen(s, i, false) || [];
        for (let k = 0; k < ms.length; k++) if (ms[k].type === 'attack' && ms[k].to === t) { n++; break; }
      }
      return n;
    };
    if (foeK && foeK.hp <= 1) {
      let near = false;
      for (let i = 0; i < s.board.length && !near; i++) { const q = s.board[i]; if (q && q.side === side && !q.npc && q.cls !== 'K' && X_.cheb(s, i, kFoe) <= (AI.kingReach || 2)) near = true; }
      if (near || attackers(kFoe) > 0) return tgt(foeK.id);
    }
    let vet = -1, vr = 0;
    for (let i = 0; i < s.board.length; i++) { const q = s.board[i]; if (q && q.side === foe && !q.npc && q.cls !== 'K' && q.m3 && q.m3.rank >= CM.BOUNTY.rank && q.m3.rank > vr) { vr = q.m3.rank; vet = i; } }
    if (vet >= 0) return tgt(s.board[vet].id);
    for (let i = 0; i < s.board.length; i++) {
      const q = s.board[i];
      if (q && q.side === foe && q.cls === 'Q' && !q.npc && attackers(i) >= (AI.queenAttackers || 2)) return tgt(q.id);
    }
    void N;
    return out;
  }
  function plan3(s, level, opts, clock) {
    const L = L3[level] || L3.veteran, me = s.turn;
    if (opts.foeOrders && !opts.orders && AUTO3().AI && AUTO3().AI.orders) opts = Object.assign({}, opts, { orders: autoOrders3(s, level, me) });   // Hybrid Auto: the AI's own orders
    const ord = opts.orders && !orderNeutral3(opts.orders) ? opts.orders : null;
    if (s.m3.promo) return { action: s.m3.promo.side === me ? promoPick3(s) : { type: 'pass' }, value: 0, depth: 0, m3: true, nodes: 0 };
    const sp = opts.spells === false ? null : spellPick3(s, level);
    if (sp) return { action: sp.action, value: sp.score, depth: 0, m3: true, spell: true, nodes: 0 };
    const wall = typeof clock === 'function' && !opts.deterministic;
    const cap = Math.min(L.cap, opts.budgetMs != null ? opts.budgetMs : Infinity);
    const S = { nodes: 0, max: opts.nodes || L.nodes, beam: L.beam, clock: wall ? clock : null, t0: wall ? clock() : 0, cap };
    const out = function () { return S.nodes > S.max || (S.clock && S.clock() - S.t0 > S.cap); };
    let acts = prefilter3(s, rootActs(s, opts, LO3));
    if (opts.orders && opts.orders.gold === false && (s.players[me].m3.gold || 0) < AUTO3().OVERFLOW) {   // the autopilot keeps the coins for the player
      const keep = acts.filter(function (a) { return a.type !== 'drop' && a.type !== 'hire'; });
      if (keep.length) acts = keep;
    }
    if (level === 'rookie') {
      const rnd = seeded(s, 0x7003);
      const minors = acts.filter(function (a) { return a.type === 'recruit' && (TUNE3.rookieRecruit >= 1 || rnd() < TUNE3.rookieRecruit); });
      if (minors.length && rnd() < TUNE3.rookieMinor) return { action: clean3(minors[Math.floor(rnd() * minors.length)]), value: 0, depth: 0, m3: true, nodes: 0, random: true };
    }
    if (!acts.length) return { action: { type: 'pass' }, value: 0, depth: 0, m3: true, nodes: 0 };
    if (acts.length === 1) return { action: clean3(acts[0]), value: 0, depth: 0, m3: true, nodes: 0 };
    // V7 (owner: «шахматная стратегия, как у сильного AI»): the opening book in the chess minute, then the V7 search on the compact
    // board below each root action's exact engine children; the old shallow expectimax stays as the fallback for a position the
    // compact board cannot hold
    if ((level !== 'rookie' || s.ply < TUNE3.rookieBook) && s.m3.phase === 'chess' && opts.book !== false && !(ord && (ord.focusId || ord.rally))) {   // round 7: the rookie opens by the book too (its first moves)
      const bk = bookMove(s, acts);
      if (bk) return { action: clean3(bk), value: 0, depth: 0, m3: true, nodes: 0, book: true, ranked: [{ a: bk, v: 0 }] };
    }
    const byV = function (x, y) { return (y.v - x.v) || (x.k - y.k); };
    const R = searchMx(s, level, opts, clock, acts.map(function (a, k) { const ch = kids3(s, a); return { a, k, ch, adj: rootAdj3(s, a, ch[0].state, level) }; }), extra3);
    let ranked, depth = 1, partial = false;
    if (R) { ranked = R.ranked; depth = R.depth; partial = R.timedOut; S.nodes = R.nodes; }
    else {
      ranked = acts.map(function (a, k) {
        const ch = kids3(s, a);
        let v = 0;
        for (let j = 0; j < ch.length; j++) v += ch[j].p * leaf3(ch[j].state, me, S);
        return { a, v: v + rootAdj3(s, a, ch[0].state, level), k, ch };
      });
      ranked.sort(byV);
      if (L.depth >= 2) {
        let done = 0;
        for (let k = 0; k < ranked.length; k++) {
          if (out()) { partial = true; break; }
          const r = ranked[k];
          let v = 0;
          for (let j = 0; j < r.ch.length; j++) v += r.ch[j].p * node3(r.ch[j].state, me, L.depth - 1, S);
          r.d2 = v + rootAdj3(s, r.a, r.ch[0].state, level);
          done++;
        }
        if (done) {
          depth = 2;
          let worst = Infinity;
          ranked.forEach(function (r) { if (r.d2 != null && r.d2 < worst) worst = r.d2; });
          ranked.forEach(function (r) { r.v = r.d2 != null ? r.d2 : Math.min(r.v - 0.5, worst); });
          ranked.sort(byV);
        }
      }
      if (L.top && depth === 2 && !partial && !out()) {
        const S2 = { nodes: 0, max: S.max - S.nodes, beam: L.beam + 2, clock: S.clock, t0: S.t0, cap: S.cap };
        const top = ranked.slice(0, L.top);
        let ok = true;
        for (let k = 0; k < top.length && ok; k++) {
          const r = top[k];
          let v = 0;
          for (let j = 0; j < r.ch.length; j++) v += r.ch[j].p * node3(r.ch[j].state, me, 2, S2);
          r.d3 = v + rootAdj3(s, r.a, r.ch[0].state, level);
          if (S2.nodes > S2.max || (S2.clock && S2.clock() - S2.t0 > S2.cap)) ok = false;
        }
        if (ok) { top.forEach(function (r) { r.v3 = 0.5 * r.v + 0.5 * r.d3; }); top.sort(function (x, y) { return (y.v3 - x.v3) || (x.k - y.k); }); ranked.splice.apply(ranked, [0, top.length].concat(top)); depth = 3; }
        S.nodes += S2.nodes;
      }
    }
    if (ord) { ranked.forEach(function (r) { r.v += orderBias3(s, r.a, ord); }); ranked.sort(byV); }   // Hybrid Auto orders (after the search)
    if (TUNE3.chessJit && s.m3.phase === 'chess' && level !== 'rookie') {          // a seeded tie-break in the chess minute (the book varies the openings)
      const jr = seeded(s, 0x7004);
      ranked.forEach(function (r) { r.v += 0.25 * TUNE3.chessJit * (2 * jr() - 1); });
      ranked.sort(byV);
    }
    let pick = ranked[0];
    if (level === 'rookie') {
      const op = s.m3.phase === 'chess', rnd = seeded(s, 0x7002), vmax = ranked[0].v, T = op ? 0.35 : 0.7;   // round 7: a calmer rookie opening
      let tot = 0;          // V7: a human pick among the near-best (never a move a pawn and a half worse: no thrown pieces)
      const w = ranked.map(function (r) { const x = r.v < vmax - (op ? 0.5 : 1.25) * TUNE.easyGap ? 0 : Math.exp(Math.max(-30, (r.v - vmax) / T)); tot += x; return x; });
      let u = rnd() * tot;
      for (let k = 0; k < ranked.length; k++) { u -= w[k]; if (u <= 0) { pick = ranked[k]; break; } }
    }
    return { action: clean3(pick.a), value: pick.v, depth, m3: true, nodes: S.nodes, timedOut: partial,
      ranked: ranked.slice(0, 24).map(function (r) { return { a: r.a, v: r.v }; }) };
  }
  function clean3(a) {
    if (!a) return a;
    const o = Object.assign({}, a);
    delete o.face; delete o.face2; delete o.faces; delete o.t;
    if (o.type === 'attack') { o.super = !!o.super; if (!o.skill2) delete o.skill2; delete o.rob; }
    return o;
  }

  const CHOOSERS = { rookie, veteran, warlord };

  /** full result of a decision */
  function plan(state, level, clock, opts) {
    if (level && typeof level === 'object') { opts = level; level = opts.level; clock = opts.clock; }
    opts = opts || {};
    level = CHOOSERS[level] ? level : 'veteran';
    if (state.over) throw new Error('ai.plan: the match is over');
    const budget = Math.min(LEVELS[level].budgetMs, opts.budgetMs != null ? opts.budgetMs : (opts.budget != null ? opts.budget : Infinity));
    // keep a safety margin so the decision (including the root ranking) lands inside the hard cap
    const ctx = new Ctx(opts, clock, Math.max(1, budget * 0.8));
    const saved = CW, savedLate = LATE;
    CW = opts.weights ? Object.assign({}, WEIGHTS, opts.weights) : WEIGHTS;
    LATE = lateOf(state, opts.timeLeftMs);
    let r;
    try {
      // V3 (docs/V3-mechanics.md §10): plan3 — plan2's search with rob / recruit / drops / supers, spells and promotion by rule
      if (X().m3(state)) { r = plan3(state, level, opts, clock); r.level = level; r.ms = ctx.ms(); return r; }
      // V2 (docs/V2-mechanics.md §9): its own expectimax on engine states (exact V2 odds, skills, growth)
      if (X().v2(state)) { r = plan2(state, level, opts, clock); r.level = level; r.ms = ctx.ms(); return r; }
      // V4 (docs/V4-combat.md §8): Quick / vs-AI positions go to the expectimax search; missions keep the V3 search
      if (X().opposed(state) && K4.simple(state)) {
        r = plan4(state, level, opts, clock);
        if (r) {
          if (opts.supers !== false && X().elixirOn(state)) r.action = superPick(state, r.action, level);
          r.level = level; r.ms = ctx.ms(); return r;
        }
      }
      r = runnerPlan(state, opts, ctx) || CHOOSERS[level](state, opts, ctx);
      if (X().elixirOn(state)) r.action = v3Attack(state, r.action, level, opts, ctx);
    } finally { CW = saved; LATE = savedLate; }
    if (opts.supers !== false && X().opposed(state) && X().elixirOn(state)) r.action = superPick(state, r.action, level);
    r.level = level; r.nodes = ctx.nodes; r.ms = ctx.ms(); r.timedOut = !!r.timedOut || ctx.timedOut;
    return r;
  }

  /* V52:speed — the AI's decision without a long task. planAsync(state, level, clock, opts, sched) → {promise, cancel()}:
     the V4 search runs as plan4G in slices of sched.slice() ms (default 12), handing the main thread back between them
     (sched.defer(fn), default setImmediate / MessageChannel / setTimeout 0), so frames keep coming while it thinks. The
     wall cap (L4.cap) counts compute time only (the gaps are given back), so a sliced search is never weaker than the
     synchronous one — with no clock it is the same search node for node (same move). Missions / legacy positions run
     plan() whole in one deferred task. The UI also starts it early (during the player's own move / battle). */
  let deferQ = null;
  function deferFn(f) {
    if (typeof setImmediate === 'function') { setImmediate(f); return; }
    if (typeof MessageChannel !== 'undefined') {
      if (!deferQ) { const ch = new MessageChannel(), q = []; ch.port1.onmessage = function () { const g = q.shift(); if (g) g(); }; deferQ = { q, post: function () { ch.port2.postMessage(0); } }; }
      deferQ.q.push(f); deferQ.post(); return;
    }
    setTimeout(f, 0);
  }
  function planAsync(state, level, clock, opts, sched) {
    if (level && typeof level === 'object') { sched = clock; opts = level; level = opts.level; clock = opts.clock; }
    opts = opts || {}; sched = sched || {};
    level = CHOOSERS[level] ? level : 'veteran';
    const defer = typeof sched.defer === 'function' ? sched.defer : deferFn;
    const now = typeof performance !== 'undefined' && performance.now ? function () { return performance.now(); } : function () { return Date.now(); };
    let cancelled = false, slices = 0, busyMs = 0;
    const job = { cancel: function () { cancelled = true; }, slices: 0 };
    job.promise = new Promise(function (resolve, reject) {
      if (state.over) { reject(new Error('ai.plan: the match is over')); return; }
      const whole = function () { if (cancelled) return; try { resolve(plan(state, level, clock, opts)); } catch (e) { reject(e); } };
      if (!(X().opposed(state) && K4.simple(state))) { defer(whole); return; }
      const ctl = {}, g = plan4G(state, level, opts, clock, ctl);
      let paused = null;
      function step() {
        if (cancelled) return;
        const ts = now(), sl = typeof sched.slice === 'function' ? sched.slice() : (sched.slice || 12);
        if (ctl.s4 && paused != null) ctl.s4.t0 += ts - paused;           // the wall cap counts compute time only
        let r;
        try { do { r = g.next(); } while (!r.done && now() - ts < sl); } catch (e) { reject(e); return; }
        busyMs += now() - ts; job.slices = ++slices;
        if (!r.done) { paused = now(); defer(step); return; }
        const out = r.value;
        if (!out) { defer(whole); return; }                            // K4 out of sync with the engine: the legacy search decides
        const saved = CW, savedLate = LATE;                          // the same weights / late-clock factor plan() runs superPick with
        try {
          CW = opts.weights ? Object.assign({}, WEIGHTS, opts.weights) : WEIGHTS;
          LATE = lateOf(state, opts.timeLeftMs);
          if (opts.supers !== false && X().elixirOn(state)) out.action = superPick(state, out.action, level);
        } catch (e) { reject(e); return; } finally { CW = saved; LATE = savedLate; }
        out.level = level; out.ms = Math.round(busyMs); out.slices = slices;
        resolve(out);
      }
      defer(step);
    });
    return job;
  }

  // ------------------------------------------------------------------ V3: root filters, runner, specials, PERFECT
  /** root actions; opts.onlyCls (lessons) keeps actions of those classes when any exist */
  function rootActs(s, opts, lo) {
    const acts = E().legalActions(s, lo);
    if (!opts.onlyCls || !opts.onlyCls.length) return acts;
    const keep = acts.filter(function (a) {
      const sq = a.from || a.sq;
      if (!sq) return false;
      const p = s.board[X().I(s, sq)];
      return p && opts.onlyCls.indexOf(p.cls) >= 0;
    });
    return keep.length ? keep : acts;
  }
  /** mission runner (V3 §2.8): advance toward rank 1 first (closest square, then 1-ply EV); attack only when it cannot advance */
  function runnerPlan(s, opts, ctx) {
    const side = s.turn, N = s.size;
    let ri = -1;
    for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && p.side === side && p.runner) { ri = i; break; } }
    if (ri < 0) return null;
    const goalRow = side === 'p2' ? 0 : N - 1, dist = function (i) { return Math.abs(Math.floor(i / N) - goalRow); };
    const from = X().S(s, ri), d0 = dist(ri);
    const acts = E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false }).filter(function (a) { return a.from === from; });
    const moves = acts.filter(function (a) { return a.type === 'move' && dist(X().I(s, a.to)) < d0; });
    let pool = moves;
    if (!pool.length) pool = acts.filter(function (a) { return a.type === 'attack'; });
    if (!pool.length) return null;
    const side0 = side;
    const scored = pool.map(function (a, k) { return { a, d: a.type === 'move' ? dist(X().I(s, a.to)) : d0, v: ev1(s, a, side0, ctx, false), k }; });
    scored.sort(function (x, y) { return (x.d - y.d) || (y.v - x.v) || (x.k - y.k); });
    return { action: scored[0].a, value: scored[0].v, runner: true };
  }
  function mul(s, salt) { return RNG.mulberry32((s.cfg.seed ^ s.ply ^ salt) >>> 0); }
  /** C §1.5 post-pass: should this (already chosen) attack spend the full bar? Deterministic per seed and ply. */
  function special(s, a, level) {
    if (!a || a.type !== 'attack' || !X().elixirOn(s)) return false;
    const P = s.players[s.turn];
    if ((P.elixir || 0) < D.ELIXIR.cost) return false;
    if (level === 'rookie') return mul(s, 0x5EC1)() < 0.5;
    const def = s.board[X().I(s, a.to)];
    if (!def) return false;
    const o0 = E().odds(s, a.from, a.to, {}), o1 = E().odds(s, a.from, a.to, { special: true }), V = SPV[def.cls];
    return (o1.kill - o0.kill) * V + (o1.hit - o0.hit) * 0.5 * V >= 0.25 || def.cls === 'K' || def.cls === 'Q' || def.cls === 'R' || (P.fullTurns || 0) >= 2;
  }
  /** C §1.5 pre-pass (Normal/Hard, bar full): the best special attack with kill ≥ 60% on a King or a piece worth ≥ 3 */
  function specialPrepass(s, opts) {
    const acts = rootActs(s, opts, { cards: false, strikes: false, fate: false, skills: false }).filter(function (a) { return a.type === 'attack'; });
    let best = null, bv = 0;
    for (let k = 0; k < acts.length; k++) {
      const a = acts[k], def = s.board[X().I(s, a.to)], att = s.board[X().I(s, a.from)];
      const o1 = E().odds(s, a.from, a.to, { special: true });
      const v = o1.kill * SPV[def.cls] - 0.15 * SPV[att.cls];
      if ((def.cls === 'K' || SPV[def.cls] >= 3) && o1.kill >= 0.6 && v > bv) { bv = v; best = a; }
    }
    return best;
  }
  /** every attack the V3 AI returns carries {special, power}; the face is never set (the engine rolls it) */
  function v3Attack(s, a, level, opts, ctx) {
    if (!a || a.type !== 'attack') return a;
    const P = s.players[s.turn];
    let out = a;
    if ((P.elixir || 0) >= D.ELIXIR.cost) {
      if (level !== 'rookie' && !opts.noPrepass) {
        const pre = specialPrepass(s, opts);
        if (pre) out = pre;
      }
      out = Object.assign({}, out, { special: out !== a ? true : special(s, out, level) });
    } else out = Object.assign({}, out, { special: false });
    out.power = mul(s, 0x9E37)() < (PERFECT_RATE[level] || 0.55);
    delete out.face; delete out.face2; delete out.faces;
    return out;
  }
  // ------------------------------------------------------------------ V5 supers (docs/V5-supers.md §5)
  const SUPER_LAMBDA = 0.30, SUPER_FULL = 0.4, EASY_SUPER = 0.35, EASY_GAIN = 0.10;
  /** value(o) of one battle option from its exact odds (§5): K.O. and wound on the target, minus backfire and the
   *  attacker's death, plus the deterministic after-effect of heal / ward / volley / stun (never a %) */
  function superValue(s, att, def, d, o, su) {
    const Vt = SPV[def.cls], Va = SPV[att.cls];
    let v = o.ko * Vt + o.wound * 0.3 * Vt - o.backfire * 0.3 * Va - o.attDeath * 0.7 * Va;
    if (!su) return v;
    const land = o.ko + o.wound;
    if (su.heal && att.hp < att.maxHp) v += land * 0.45 * Va / att.maxHp;
    if (su.ward) v += 0.15 * Va;
    if (su.volley) {
      const N = s.size, dc = d % N, dr = (d - dc) / N;
      let best = 0;
      for (let y = dr - 1; y <= dr + 1; y++) for (let x = dc - 1; x <= dc + 1; x++) {
        if (x < 0 || y < 0 || x >= N || y >= N || (x === dc && y === dr)) continue;
        const q = s.board[y * N + x];
        if (q && q.side !== att.side && q.hp >= 2) best = Math.max(best, 0.45 * SPV[q.cls] / q.maxHp);
      }
      v += land * best;
    }
    if (su.stun && def.cls !== 'K') v += o.wound * 0.35 * Vt;           // S9: no stun on a King
    return v;
  }
  /** §5 post-pass on an attack the search already chose: plain / the hero's super / «Натиск», by exact odds minus an
   *  elixir price (λ 0.30 per drop, ×0.4 with ≥ 4 drops). Easy: the first non-plain option on a seeded 35 % coin when it
   *  adds ≥ 10 K.O. points. Deterministic per seed and ply; ≤ 3 odds() calls; never sets a face. */
  function superPick(s, a, level) {
    if (!a || a.type !== 'attack' || !X().opposed(s) || !X().elixirOn(s)) return a;
    const I = X().I, ai = I(s, a.from), di = I(s, a.to), att = s.board[ai], def = s.board[di];
    const base = Object.assign({}, a, { special: false, super: false });
    if (!att || !def) return base;
    const el = s.players[s.turn].elixir || 0, pw = !!a.power, su = D.superFor(att);
    const opts = [{ act: base, o: E().odds(s, a.from, a.to, { power: pw }), cost: 0, su: null }];
    if (su.type !== 'charge' && el >= su.cost) opts.push({ act: Object.assign({}, base, { super: true }), o: E().odds(s, a.from, a.to, { super: true, power: pw }), cost: su.cost, su });
    if (el >= D.ELIXIR.cost) opts.push({ act: Object.assign({}, base, { special: true }), o: E().odds(s, a.from, a.to, { special: true, power: pw }), cost: D.ELIXIR.cost, su: null });
    if (opts.length === 1) return base;
    if (level === 'rookie') {
      const c = opts[1];
      return mul(s, 0x5C2E)() < EASY_SUPER && c.o.ko - opts[0].o.ko >= EASY_GAIN ? c.act : base;
    }
    const lam = SUPER_LAMBDA * (el >= 4 ? SUPER_FULL : 1);
    let best = opts[0], bv = superValue(s, att, def, di, opts[0].o, null);
    for (let k = 1; k < opts.length; k++) {
      const v = superValue(s, att, def, di, opts[k].o, opts[k].su) - lam * opts[k].cost;
      if (v > bv + 1e-9) { bv = v; best = opts[k]; }
    }
    return best.act;
  }

  /** the next action (a card first when the AI plays one; call again for the action) — never carries forced dice */
  function choose(state, level, clock, opts) { return plan(state, level, clock, opts).action; }

  return { ai: { choose, plan, planAsync, evaluate, WEIGHTS, outcomes, special: function (state, action, level) { return special(state, action, level || 'veteran'); },
    superPick: function (state, action, level) { return superPick(state, action, level || 'veteran'); }, superValue,
    PERFECT_RATE, SPV, ev1: function (s, a, side) { return ev1(s, a, side || s.turn, null, false); },
    quickAttack, kingDanger, LEVELS, L4, L2, _v2: { plan2, static2, leaf2, gain2, val2, TUNE2 }, L3, _m3: { plan3, static3, leaf3, gain3, val3, goldVal3, spellPick3, promoPick3, prefilter3, openAdj3, TUNE3, orderNeutral3, orderBias3, autoOrders3, autoSpell3, kingHits3 }, _v4: { K4, plan4, plan4G, akey, Search4, set: function (k, v) { if (k === 'press') PRESS = v; else TUNE[k] = v; }, TUNE }, levelName: function (level, army) { const L = LEVELS[level]; return L ? (L.names[army] || level) : level; } } };
});
