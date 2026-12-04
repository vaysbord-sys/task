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
    rookie:  { depth: 1, q: 0, nodes: 1500,  cap: 80,  beam: [99, 10, 6, 5, 4], qcaps: 2 },
    veteran: { depth: 2, q: 1, nodes: 15000, cap: 250, beam: [99, 12, 8, 6, 5], qcaps: 2 },
    warlord: { depth: 4, q: 2, nodes: 30000, cap: 500, beam: [99, 16, 8, 6, 5], qcaps: 2 }
  };
  /* A won match in V4 pawn units. Calibrated, not 1000: nearly every match ends at 0:00 where a lead of 6+ is already a
     win, so a sure regicide is worth about as much as a big material edge; with 1000 the search traded a Rook for a 6 %
     King hunt. (The legacy search keeps WIN = 1000; evaluate() too.) */
  const WIN4 = 50;
  let PRESS = 0.1;                    // tuning hook (tools/selfplay.js experiments): weight of the contact-pressure term
  const TUNE = { adv: 0.06, duel: 1, easyTac: 0.2 };          // evaluation knobs read at run time (tools/selfplay.js experiments: AI_TUNE='{"adv":0.1}')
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
      q.k1 = p.k1; q.k2 = p.k2; q.pd = p.pd; q.cs = p.cs;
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
      p.pd = !!B.pawnDouble; p.cs = !!B.castling;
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
      const a = p.a, NN = p.g.NN;
      let h = p.t > 0 ? 0x2545F491 : 0x6C078965, l = (p.e1 * 7 + p.e2 * 53 + (p.w1 - p.w2) * 977) | 0;
      for (let i = 0; i < NN; i++) {
        const pc = a[i];
        if (!pc) continue;
        const k = ((((i * 13 + pc + 6) * 8 + a[NN + i]) * 4 + a[3 * NN + i]) * 4 + a[4 * NN + i]);
        h ^= Z.hi[k]; l ^= Z.lo[k];
      }
      return { h, l };
    }

    // ---------------------------------------------------------------- evaluation
    const EV = { edges: new Int16Array(4096), ne: 0 };
    const thr = new Float32Array(100), defS = new Int16Array(200), kz = new Int8Array(100);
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
      let ne = 0, m1 = 0, m2 = 0, z1 = 0, z2 = 0;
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
        if (side > 0) { m1 += mob; z2 += zc; } else { m2 += mob; z1 += zc; }
      }
      EV.ne = ne; EV.m1 = m1; EV.m2 = m2; EV.z1 = z1; EV.z2 = z2;
    }

    /** static value for the side to move (pawns). o = {late, w:{…}}; leafTac: add half the mover's best threat */
    function evaluate4(p, o, leafTac) {
      if (p.over) return p.over === p.t ? WINV : -WINV;
      const g = p.g, N = g.N, NN = g.NN, a = p.a, me = p.t, late = o.late;
      let v = 0, k1 = -1, k2 = -1;
      for (let i = 0; i < NN; i++) {
        const pc = a[i];
        if (!pc) continue;
        const side = pc > 0 ? 1 : -1, cls = pc * side, sg = side === me ? 1 : -1;
        if (cls === 6) { if (side > 0) k1 = i; else k2 = i; continue; }
        let x = pval(cls, a[NN + i], a[2 * NN + i], a[3 * NN + i], late);
        const c = i % N, r = (i - c) / N;
        if (cls === 1) {
          const steps = side > 0 ? r - 1 : N - 2 - r, toGo = N - 1 - (side > 0 ? r : N - 1 - r);
          x += 0.05 * Math.max(0, steps - 1) + (toGo === 1 ? 0.45 : (toGo === 2 ? 0.15 : 0));
        } else {
          if (cls === 2 || cls === 3) x += 0.05 * g.ctr[i] + ((side > 0 ? r !== 0 : r !== N - 1) ? 0.12 : 0);
          else if (cls === 5) x += 0.02 * g.ctr[i];
          // space: pieces across the middle line press the enemy (fights start sooner, the board thins out)
          const fwd = side > 0 ? r - (N >> 1) + 1 : (N >> 1) - r;
          if (fwd > 0) x += TUNE.adv * Math.min(fwd, 3);
        }
        v += sg * x;
      }
      // Kings: hearts, armour, shelter, staying home (the Duel and regicide both read the King's hearts)
      const kt = function (k, side) {
        if (k < 0) return 0;
        const hp = a[NN + k], arm = a[4 * NN + k] & 1, st = a[3 * NN + k];
        // hearts: the Duel bonus and the distance to regicide (the last ones, without armour, cost the most)
        let x = KHP * hp + 0.6 * arm - (arm ? 0 : (hp <= 1 ? 2 : (hp <= 2 ? 1 : 0)));
        const L = g.kg[k];
        let sh = 0;
        for (let j = 0; j < L.length; j++) if (a[L[j]] * side > 0) sh++;
        x += 0.1 * Math.min(3, sh);
        const r = (k - k % N) / N, home = side > 0 ? r : N - 1 - r;
        x -= 0.2 * home;
        return x;
      };
      v += (me > 0 ? 1 : -1) * (kt(k1, 1) - kt(k2, -1));
      const kb1 = k1 >= 0 ? a[NN + k1] + a[3 * NN + k1] : 0, kb2 = k2 >= 0 ? a[NN + k2] + a[3 * NN + k2] : 0;
      // control: mobility, threats (with recapture), King zone pressure
      kz.fill(0, 0, NN);
      if (k1 >= 0) { const L = g.kg[k1]; for (let j = 0; j < L.length; j++) kz[L[j]] |= 1; }
      if (k2 >= 0) { const L = g.kg[k2]; for (let j = 0; j < L.length; j++) kz[L[j]] |= 2; }
      control(p);
      v += 0.015 * (me > 0 ? EV.m1 - EV.m2 : EV.m2 - EV.m1);
      const E2 = EV.edges, ne = EV.ne;
      for (let i = 0; i < NN; i++) thr[i] = 0;
      // best defender per square for each side: lowest-value own piece controlling it (recaptures)
      defS.fill(-1, 0, 2 * NN);
      for (let e = 0; e < ne; e += 2) {
        const f = E2[e], t = E2[e + 1], side = a[f] > 0 ? 0 : 1, cur = defS[t * 2 + side];
        if (cur < 0 || VAL[Math.abs(a[f])] < VAL[Math.abs(a[cur])]) defS[t * 2 + side] = f;
      }
      const kz1 = EV.z1, kz2 = EV.z2;       // King-zone pressure: enemy control of squares next to each King
      for (let e = 0; e < ne; e += 2) {
        const f = E2[e], t = E2[e + 1], af = a[f], at = a[t];
        if ((af > 0) === (at > 0)) continue;
        const ac = af > 0 ? af : -af, dc = at > 0 ? at : -at;
        const ah = a[NN + f], dh = a[NN + t];
        const k = fidx(ac, ah, a[4 * NN + f] & 1, a[3 * NN + f], dc, dh, a[4 * NN + t] & 1);
        const ko = FK[k], ed = FE[k];
        const vA = ac === 6 ? KOV : pval(ac, ah, a[2 * NN + f], a[3 * NN + f], late);
        let gn;
        if (dc === 6) gn = ko * KOV + (ed - ko * dh) * KHP;
        else gn = ko * pval(dc, dh, a[2 * NN + t], a[3 * NN + t], late) + (ed - ko * dh) * WOUND * VAL[dc] / a[2 * NN + t] * (1 - late);
        gn -= FA[k] * vA;
        if (ko > 0) {
          const dsq = defS[t * 2 + (at > 0 ? 0 : 1)];
          if (dsq >= 0) {        // the attacker moves in on a K.O. and stands where the defender's friend can strike
            const dcl = a[dsq] > 0 ? a[dsq] : -a[dsq];
            gn -= ko * FK[fidx(dcl, a[NN + dsq], a[4 * NN + dsq] & 1, a[3 * NN + dsq], ac, ah, a[4 * NN + f] & 1)] * vA * 0.9;
          }
        }
        if (gn > thr[t]) thr[t] = gn;
      }
      v -= 0.12 * (me > 0 ? kz1 - kz2 : kz2 - kz1);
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
      const eMe = me > 0 ? p.e1 : p.e2, eOp = me > 0 ? p.e2 : p.e1;
      v += 0.12 * (Math.min(4, eMe) - Math.min(4, eOp));            // a full bar stops filling: the 5th drop is spent, not saved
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
      T_MOVE, T_ATK, T_CASTLE, T_PASS, CL, CODE, VAL, MAT, KOV, pval };
  })();

  // ------------------------------------------------------------------ V4 search driver
  function Search4(level, o) {
    const L = L4[level];
    this.L = L; this.level = level;
    this.budget = o.nodes || L.nodes; this.nodes = 0; this.abort = false;
    this.clock = o.clock || null; this.t0 = this.clock ? this.clock() : 0; this.cap = o.cap;
    this.late = o.late || 0;
    this.tt = new Map(); this.ec = new Map(); this.evals = 0; this.hits = 0; this.killers = []; this.bufs = [];
    this.eo = { late: this.late, press: o.press != null ? o.press : PRESS, duel: level === 'warlord' && !!TUNE.duel,
      tacW: level === 'rookie' ? TUNE.easyTac : 0.5 };   // Easy half-sees the reply that punishes a loose piece (a beginner's eye)
  }
  Search4.prototype.tick = function () {
    this.nodes++;
    if (this.nodes > this.budget) { this.abort = true; return; }
    if (this.clock && (this.nodes & 255) === 0 && this.clock() - this.t0 > this.cap) this.abort = true;
  };
  /** static evaluation through a per-search cache (transpositions are common below chance nodes) */
  Search4.prototype.evalc = function (p, tac) {
    const hk = K4.hash(p), key = ((hk.h >>> 0) * 2097152 + (hk.l & 0x1FFFFF)) * 2 + (tac ? 1 : 0);
    let v = this.ec.get(key);
    if (v === undefined) { v = K4.evaluate4(p, this.eo, tac); this.ec.set(key, v); this.evals++; } else this.hits++;
    return v;
  };
  Search4.prototype.buf = function (ply) { return this.bufs[ply] || (this.bufs[ply] = new Int32Array(512)); };
  /** ordering score of move m at p (higher first) */
  Search4.prototype.score = function (p, m, ttm, ply, thrSq) {
    if (m === ttm) return 1e7;
    const ty = K4.mType(m);
    if (ty === K4.T_ATK) {
      const f = K4.mFrom(m), t = K4.mTo(m), a = p.a, sp = K4.mSp(m);
      const dc = Math.abs(a[t]), ac = Math.abs(a[f]);
      const vT = dc === 6 ? K4.KOV : K4.VAL[dc], vA = ac === 6 ? K4.KOV : K4.VAL[ac];
      let g;
      if (sp) { const st = K4.statOf(p, f, t, 1, false); g = st.ko * vT + 0.3 * st.ed - st.ad * vA - 0.5; }
      else { const k = K4.fq(p, f, t); g = K4.FK[k] * vT + 0.3 * K4.FE[k] - K4.FA[k] * vA; }
      return g > 0 ? 1e5 + g * 100 : g * 10;
    }
    let s = 0;
    if (ty === K4.T_MOVE) {
      if (K4.mPr(m)) return 9e4;
      const k = this.killers[ply];
      if (k && (k[0] === m || k[1] === m)) s += 5e4;
      const f = K4.mFrom(m), t = K4.mTo(m);
      if (thrSq && thrSq[f] > 0) s += 2e4 + thrSq[f] * 100 - (thrSq[t] > 0 ? 1e4 : 0);
      s += p.g.ctr[t] - p.g.ctr[f];
    }
    return s;
  };
  /** squares of the side to move that the enemy can strike, by the enemy's best quick gain (escapes first) */
  const TSQ = { buf: new Int32Array(512) };
  function threatSq(p) {
    const a = p.a, g = p.g, NN = g.NN, out = TSQ.out || (TSQ.out = new Float64Array(100)), me = p.t;
    out.fill(0, 0, NN);
    const q = K4.copy(p); q.t = -me;
    const buf = TSQ.buf, n = K4.gen(q, buf, true);
    for (let k = 0; k < n; k++) {
      const m = buf[k];
      if (K4.mSp(m)) continue;
      const t = K4.mTo(m), fk = K4.fq(q, K4.mFrom(m), t), dc = Math.abs(a[t]);
      const gn = K4.FK[fk] * (dc === 6 ? K4.KOV : K4.VAL[dc]) + 0.3 * K4.FE[fk];
      if (gn > out[t]) out[t] = gn;
    }
    return out;
  }
  Search4.prototype.ordered = function (p, ply, ttm, capsOnly) {
    const buf = this.buf(ply), n = K4.gen(p, buf, capsOnly);
    const thrSq = capsOnly ? null : threatSq(p);
    const list = new Array(n);
    for (let k = 0; k < n; k++) list[k] = { m: buf[k], s: this.score(p, buf[k], ttm, ply, thrSq), k };
    list.sort(function (x, y) { return (y.s - x.s) || (x.k - y.k); });
    return list;
  };
  /** value of making move m at p, for the side to move at p (chance node for attacks) */
  Search4.prototype.child = function (p, m, depth, alpha, beta, ply, pw) {
    const ty = K4.mType(m);
    if (ty !== K4.T_ATK) {
      this.tick();
      const c = K4.make(p, m, null);
      return -this.node(c, depth - 1, -beta, -alpha, ply + 1);
    }
    const rows = K4.rowsOf(p, m, pw);
    let v = 0, mass = 0;
    for (let j = 0; j < rows.length; j++) {
      const r = rows[j];
      if (r.p < 0.01 && depth >= 2 && mass > 0) continue;
      this.tick();
      if (this.abort) return 0;
      const c = K4.make(p, m, r);
      // rare results (p < 12 %) are searched one ply shallower: they move the average little
      v += r.p * -this.node(c, depth - (r.p < 0.12 && depth >= 2 ? 2 : 1), -Infinity, Infinity, ply + 1);
      mass += r.p;
    }
    return mass > 0 ? v / mass : 0;
  };
  Search4.prototype.node = function (p, depth, alpha, beta, ply) {
    if (p.over) return (p.over === p.t ? 1 : -1) * (WIN4 - 0.01 * ply);
    if (depth <= 0) return this.qs(p, this.L.q, alpha, beta, ply);
    if (this.abort) return 0;
    const hk = K4.hash(p), key = (hk.h >>> 0) * 2097152 + (hk.l & 0x1FFFFF), ent = this.tt.get(key);
    let ttm = -1;
    if (ent) {
      ttm = ent.m;
      if (ent.d >= depth) {
        if (ent.f === 0) return ent.v;
        if (ent.f === 1 && ent.v >= beta) return ent.v;
        if (ent.f === -1 && ent.v <= alpha) return ent.v;
      }
    }
    const list = this.ordered(p, ply, ttm, false);
    const W = this.L.beam[Math.min(ply, this.L.beam.length - 1)];
    const a0 = alpha;
    let best = -Infinity, bm = -1, quiet = 0;
    for (let k = 0; k < list.length; k++) {
      const m = list[k].m, isAtk = K4.mType(m) === K4.T_ATK;
      if (k >= W && !(isAtk && list[k].s > 1e5)) continue;        // beam (winning attacks always looked at)
      if (!isAtk) quiet++;
      let v;
      if (depth >= 2 && !isAtk && quiet > 4 && list[k].s < 2e4) {         // late quiet moves: reduced first, re-searched if they look good
        v = this.child(p, m, depth - 1, alpha, beta, ply, false);
        if (!this.abort && v > alpha) v = this.child(p, m, depth, alpha, beta, ply, false);
      } else v = this.child(p, m, depth, alpha, beta, ply, false);
      if (this.abort) return best > -Infinity ? best : 0;
      if (v > best) { best = v; bm = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!isAtk) { const kl = this.killers[ply] || (this.killers[ply] = [0, 0]); if (kl[0] !== m) { kl[1] = kl[0]; kl[0] = m; } }
        break;
      }
    }
    this.tt.set(key, { d: depth, v: best, f: best <= a0 ? -1 : (best >= beta ? 1 : 0), m: bm });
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
    const top = qd >= this.L.q, caps = top ? this.L.qcaps : 1;   // deeper quiescence levels: the single best attack, if it clearly gains
    const minS = top ? 1e5 : 1e5 + 100, minP = top ? 0.03 : 0.08;
    let tried = 0;
    for (let k = 0; k < list.length && tried < caps; k++) {
      if (list[k].s < minS) break;                                // only attacks that gain on a quick look
      tried++;
      const m = list[k].m, rows = K4.rowsOf(p, m, false);
      let v = 0, mass = 0;
      for (let j = 0; j < rows.length; j++) {
        if (rows[j].p < minP && mass > 0) continue;
        this.tick();
        if (this.abort) return best;
        v += rows[j].p * -this.qs(K4.make(p, m, rows[j]), qd - 1, -Infinity, Infinity, ply + 1);
        mass += rows[j].p;
      }
      v /= mass;
      if (v > best) best = v;
    }
    return best;
  };

  /* V52:speed — the same search, sliceable. childG / nodeG are line-for-line copies of child / node for the top two plies
     (the root's children and the opponent's replies) written as generators: after each reply subtree they yield, so a driver
     can hand the main thread back between slices (no long task, no frozen frame) — the nodes, their order, the TT, the killers
     and the node budget are exactly those of the synchronous search, so the move is the same (tests/v52-speed.test.js). */
  const GEN_PLY = 3;
  Search4.prototype.childG = function* (p, m, depth, alpha, beta, ply, pw) {
    const ty = K4.mType(m);
    if (ty !== K4.T_ATK) {
      this.tick();
      const c = K4.make(p, m, null);
      return -(ply + 1 < GEN_PLY ? yield* this.nodeG(c, depth - 1, -beta, -alpha, ply + 1) : this.node(c, depth - 1, -beta, -alpha, ply + 1));
    }
    const rows = K4.rowsOf(p, m, pw);
    let v = 0, mass = 0;
    for (let j = 0; j < rows.length; j++) {
      const r = rows[j];
      if (r.p < 0.01 && depth >= 2 && mass > 0) continue;
      this.tick();
      if (this.abort) return 0;
      const c = K4.make(p, m, r);
      const d2 = depth - (r.p < 0.12 && depth >= 2 ? 2 : 1);
      v += r.p * -(ply + 1 < GEN_PLY ? yield* this.nodeG(c, d2, -Infinity, Infinity, ply + 1) : this.node(c, d2, -Infinity, Infinity, ply + 1));
      mass += r.p;
    }
    return mass > 0 ? v / mass : 0;
  };
  Search4.prototype.nodeG = function* (p, depth, alpha, beta, ply) {
    if (p.over) return (p.over === p.t ? 1 : -1) * (WIN4 - 0.01 * ply);
    if (depth <= 0) return this.qs(p, this.L.q, alpha, beta, ply);
    if (this.abort) return 0;
    const hk = K4.hash(p), key = (hk.h >>> 0) * 2097152 + (hk.l & 0x1FFFFF), ent = this.tt.get(key);
    let ttm = -1;
    if (ent) {
      ttm = ent.m;
      if (ent.d >= depth) {
        if (ent.f === 0) return ent.v;
        if (ent.f === 1 && ent.v >= beta) return ent.v;
        if (ent.f === -1 && ent.v <= alpha) return ent.v;
      }
    }
    const list = this.ordered(p, ply, ttm, false);
    const W = this.L.beam[Math.min(ply, this.L.beam.length - 1)];
    const a0 = alpha;
    let best = -Infinity, bm = -1, quiet = 0;
    for (let k = 0; k < list.length; k++) {
      const m = list[k].m, isAtk = K4.mType(m) === K4.T_ATK;
      if (k >= W && !(isAtk && list[k].s > 1e5)) continue;
      if (!isAtk) quiet++;
      let v;
      if (depth >= 2 && !isAtk && quiet > 4 && list[k].s < 2e4) {
        v = yield* this.childG(p, m, depth - 1, alpha, beta, ply, false);
        yield 0;
        if (!this.abort && v > alpha) { v = yield* this.childG(p, m, depth, alpha, beta, ply, false); yield 0; }
      } else { v = yield* this.childG(p, m, depth, alpha, beta, ply, false); yield 0; }
      if (this.abort) return best > -Infinity ? best : 0;
      if (v > best) { best = v; bm = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!isAtk) { const kl = this.killers[ply] || (this.killers[ply] = [0, 0]); if (kl[0] !== m) { kl[1] = kl[0]; kl[0] = m; } }
        break;
      }
    }
    this.tt.set(key, { d: depth, v: best, f: best <= a0 ? -1 : (best >= beta ? 1 : 0), m: bm });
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

  /** the V4 decision (simple positions). Returns plan()'s shape or null when K4 disagrees with the engine (legacy path). */
  function plan4(s, level, opts, clock) {
    const L = L4[level], side = s.turn, P = s.players[side];
    const pos = K4.fromState(s);
    const late = lateOf(s, opts.timeLeftMs);
    const wall = typeof clock === 'function' && !opts.deterministic;
    const cap = Math.min(L.cap, opts.budgetMs != null ? opts.budgetMs : Infinity);
    const S4 = new Search4(level, { nodes: opts.nodes, clock: wall ? clock : null, cap: cap, late });
    const pw = mul(s, 0x9E37)() < (PERFECT_RATE[level] || 0.55);      // the AI's PERFECT (declared before the throw; never a face)
    // root moves, checked against the engine's own legal list
    const legal = {};
    E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false, specials: true }).forEach(function (a) { legal[akey(a)] = true; });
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
    if (roots.length === 1) return { action: roots[0].a, value: 0, depth: 0, v4: true };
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
    // iterative deepening
    let done = null, depth = 0;
    const order = roots.slice().sort(function (x, y) { return (S4.score(pos, y.m, -1, 0, null) - S4.score(pos, x.m, -1, 0, null)) || (x.k - y.k); });
    let itStart = 0, prevUsed = 0;
    for (let d = 1; d <= L.depth; d++) {
      let alpha = -Infinity, best = null;
      const vals = [];
      for (let k = 0; k < order.length; k++) {
        const r = order[k];
        const full = level === 'rookie' || k < 4;                       // exact values for the leaders (and every Rookie move)
        const lo = full ? -Infinity : alpha - r.adj;
        let v;
        if (d >= 3 && k >= 10 && r.a.type !== 'attack') {               // late quiet root moves: a ply shallower first (LMR)
          v = S4.child(pos, r.m, d - 1, lo, Infinity, 0, pw) + r.adj;
          if (!S4.abort && v > alpha) v = S4.child(pos, r.m, d, lo, Infinity, 0, pw) + r.adj;
        } else v = S4.child(pos, r.m, d, lo, Infinity, 0, pw) + r.adj;
        if (S4.abort) break;
        r.v = v; vals.push(r);
        if (!best || v > best.v) best = r;
        if (v > alpha) alpha = v;
      }
      if (S4.abort && d > 1) {
        // a partial iteration still counts when its first move (the previous best) finished: every move compared at
        // this depth beat or lost to it on equal terms; the unfinished ones were ordered below it
        if (vals.length && vals[0] === order[0]) {
          const seen = {};
          vals.forEach(function (r) { seen[r.k] = true; });
          done = { best, vals: vals.concat(done.vals.filter(function (r) { return !seen[r.k]; }).map(function (r) { return r; })), d, partial: true };
          depth = d;
        }
        break;
      }
      if (S4.abort && !vals.length) break;
      done = { best, vals: vals.slice(), d };
      depth = d;
      if (S4.abort) break;
      order.sort(function (x, y) { return ((y.v != null ? y.v : -1e9) - (x.v != null ? x.v : -1e9)) || (x.k - y.k); });
      const used = S4.nodes - itStart, ratio = prevUsed > 0 ? Math.max(3, used / prevUsed) : 8;
      prevUsed = used; itStart = S4.nodes;
      if (d >= 3 && S4.nodes + used * ratio > S4.budget) break;        // the next iteration would not finish: stop here
    }
    if (!done) {                                                         // not even depth 1 finished: best quick gain
      const r = order[0];
      return { action: r.a, value: 0, depth: 0, nodes: S4.nodes, timedOut: true, v4: true };
    }
    const ranked = done.vals.slice().sort(function (x, y) { return (y.v - x.v) || (x.k - y.k); });
    let pick = ranked[0];
    if (level === 'rookie') pick = rookiePick4(s, ranked);
    // the special rule (§8.2): a plain attack whose special twin raises the K.O. on a target worth ≥ 5 or the King
    let a = pick.a;
    if (a.type === 'attack' && !a.special && level !== 'rookie' && (P.elixir || 0) >= D.ELIXIR.cost) {
      const twin = ranked.find(function (r) { return r.a.type === 'attack' && r.a.special && r.a.from === a.from && r.a.to === a.to; });
      const dc = Math.abs(pos.a[X().I(s, a.to)]);
      if (twin && (dc === 6 || K4.VAL[dc] >= 5) && twin.ko > (pick.ko || 0) + 0.05 && twin.v > pick.v - 1.5) { pick = twin; a = twin.a; }
    }
    return { action: a, value: pick.v, depth, nodes: S4.nodes, evals: S4.evals, hits: S4.hits, timedOut: S4.abort, v4: true,
      ranked: ranked.slice(0, 12).map(function (r) { return { a: r.a, v: r.v }; }) };
  }
  /** V52:speed — plan4 as a generator (yields between reply subtrees; same nodes, same move). ctl.s4 = its Search4. */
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
    const legal = {};
    E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false, specials: true }).forEach(function (a) { legal[akey(a)] = true; });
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
    if (roots.length === 1) return { action: roots[0].a, value: 0, depth: 0, v4: true };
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
    // iterative deepening
    let done = null, depth = 0;
    const order = roots.slice().sort(function (x, y) { return (S4.score(pos, y.m, -1, 0, null) - S4.score(pos, x.m, -1, 0, null)) || (x.k - y.k); });
    let itStart = 0, prevUsed = 0;
    for (let d = 1; d <= L.depth; d++) {
      let alpha = -Infinity, best = null;
      const vals = [];
      for (let k = 0; k < order.length; k++) {
        const r = order[k];
        const full = level === 'rookie' || k < 4;                       // exact values for the leaders (and every Rookie move)
        const lo = full ? -Infinity : alpha - r.adj;
        let v;
        if (d >= 3 && k >= 10 && r.a.type !== 'attack') {               // late quiet root moves: a ply shallower first (LMR)
          v = (yield* S4.childG(pos, r.m, d - 1, lo, Infinity, 0, pw)) + r.adj;
          if (!S4.abort && v > alpha) v = (yield* S4.childG(pos, r.m, d, lo, Infinity, 0, pw)) + r.adj;
        } else v = (yield* S4.childG(pos, r.m, d, lo, Infinity, 0, pw)) + r.adj;
        if (S4.abort) break;
        r.v = v; vals.push(r);
        if (!best || v > best.v) best = r;
        if (v > alpha) alpha = v;
      }
      if (S4.abort && d > 1) {
        // a partial iteration still counts when its first move (the previous best) finished: every move compared at
        // this depth beat or lost to it on equal terms; the unfinished ones were ordered below it
        if (vals.length && vals[0] === order[0]) {
          const seen = {};
          vals.forEach(function (r) { seen[r.k] = true; });
          done = { best, vals: vals.concat(done.vals.filter(function (r) { return !seen[r.k]; }).map(function (r) { return r; })), d, partial: true };
          depth = d;
        }
        break;
      }
      if (S4.abort && !vals.length) break;
      done = { best, vals: vals.slice(), d };
      depth = d;
      if (S4.abort) break;
      order.sort(function (x, y) { return ((y.v != null ? y.v : -1e9) - (x.v != null ? x.v : -1e9)) || (x.k - y.k); });
      const used = S4.nodes - itStart, ratio = prevUsed > 0 ? Math.max(3, used / prevUsed) : 8;
      prevUsed = used; itStart = S4.nodes;
      if (d >= 3 && S4.nodes + used * ratio > S4.budget) break;        // the next iteration would not finish: stop here
    }
    if (!done) {                                                         // not even depth 1 finished: best quick gain
      const r = order[0];
      return { action: r.a, value: 0, depth: 0, nodes: S4.nodes, timedOut: true, v4: true };
    }
    const ranked = done.vals.slice().sort(function (x, y) { return (y.v - x.v) || (x.k - y.k); });
    let pick = ranked[0];
    if (level === 'rookie') pick = rookiePick4(s, ranked);
    // the special rule (§8.2): a plain attack whose special twin raises the K.O. on a target worth ≥ 5 or the King
    let a = pick.a;
    if (a.type === 'attack' && !a.special && level !== 'rookie' && (P.elixir || 0) >= D.ELIXIR.cost) {
      const twin = ranked.find(function (r) { return r.a.type === 'attack' && r.a.special && r.a.from === a.from && r.a.to === a.to; });
      const dc = Math.abs(pos.a[X().I(s, a.to)]);
      if (twin && (dc === 6 || K4.VAL[dc] >= 5) && twin.ko > (pick.ko || 0) + 0.05 && twin.v > pick.v - 1.5) { pick = twin; a = twin.a; }
    }
    return { action: a, value: pick.v, depth, nodes: S4.nodes, evals: S4.evals, hits: S4.hits, timedOut: S4.abort, v4: true,
      ranked: ranked.slice(0, 12).map(function (r) { return { a: r.a, v: r.v }; }) };
  }
  /** Easy (§8.1): softmax (T 0.6) over the 1-ply values; 20 % a pick among the top 3; it fights: when a capture with
   *  K.O. ≥ 40 % or a positive quick gain exists, it attacks on 65 % of those turns */
  function rookiePick4(s, ranked) {
    const rnd = seeded(s, 0x7004);
    let pool = ranked;
    const vtop = ranked[0].v;            // …but not a fight that throws the match away (a hanging King, a lost Queen)
    const fights = ranked.filter(function (r) { return r.a.type === 'attack' && ((r.ko || 0) >= 0.4 || (r.gain || 0) > 0) && r.v >= vtop - 2.5; });
    if (fights.length && rnd() < 0.65) pool = fights;
    if (rnd() < 0.2) { const k = Math.floor(rnd() * Math.min(3, pool.length)); return pool[k]; }
    const vmax = pool[0].v, T = 0.6;
    let tot = 0;
    const w = pool.map(function (r) { const x = Math.exp(Math.max(-30, (r.v - vmax) / T)); tot += x; return x; });
    let u = rnd() * tot;
    for (let k = 0; k < pool.length; k++) { u -= w[k]; if (u <= 0) return pool[k]; }
    return pool[pool.length - 1];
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
    // 1 ply for every root (cheap), then the deeper values in that order while the budget lasts
    const ranked = acts.map(function (a, k) {
      const ch = kids2(s, a, pw);
      let v = 0;
      for (let j = 0; j < ch.length; j++) v += ch[j].p * leaf2(ch[j].state, me, S);
      return { a, v: v - (a.skill2 ? SKILL_COST2 : 0) - tax2(s, a), k, ch };
    });
    const byV = function (x, y) { return (y.v - x.v) || (x.k - y.k); };
    ranked.sort(byV);
    let depth = 1, partial = false;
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
    let pick = ranked[0];
    if (level === 'rookie') {
      const rnd = seeded(s, 0x7002), vmax = ranked[0].v, T = 0.7;
      let tot = 0;
      const w = ranked.map(function (r) { const x = Math.exp(Math.max(-30, (r.v - vmax) / T)); tot += x; return x; });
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
  // robT / recruitT = the turn a rob / recruit attempt spends standing still (keeps them to the §14 shares: robs 10–25 % of
  // combat actions, 0.5–2 recruit attempts a match) · chessAtk = the chess-minute bonus for an even-or-better attack (no
  // volley) and chessJit = a seeded ± jitter on the chess-minute root ranking (opening variety: the minute is not one fixed line)
  // · rookieMinor = the rookie's random rob / recruit chance, rookieRecruit = the share of recruits it keeps in that pool
  const TUNE3 = { el: 0.1, spell: 0.6, skill: 0.2, zone: 0.6, fog: 0.3, rank: 0.5, bounty: 0.5, tempo: 0.5, qtax: 0.2, robT: 0.6, recruitT: 0.8, chessAtk: 2.0, chessJit: 0.2, rookieMinor: 0.15, rookieRecruit: 0.4 };
  const LO3 = { cards: false, strikes: false, fate: false, skills: false, skills2: true, supers: true, spells: false, robs: true, drops: true };
  const LO3R = { cards: false, strikes: false, fate: false, skills: false, skills2: false, supers: false, spells: false, robs: false, drops: false };
  function goldVal3(g) { return 0.4 * Math.min(g, 12) + 0.15 * Math.max(0, g - 12); }
  function goldTerm3(P) { return P.m3.slots > 0 ? goldVal3(P.m3.gold) : 0.02 * P.m3.gold; }
  function val3(p, hp) {
    if (hp == null) hp = p.hp;
    if (hp <= 0) return 0;
    return BV3[p.cls] * (0.4 + 0.6 * hp / p.maxHp) + TUNE3.rank * ((p.m3 && p.m3.rank) || 0);
  }
  function due3(s, ms, ply) { return (!!s.cfg.clock && s.m3.t >= ms) || s.ply >= ply; }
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
    const tele = pd ? ({ rain: 0.5 * TUNE3.zone, storm: 0.6 * TUNE3.zone, fog: 0.5 * TUNE3.fog, tsunami: 0.1, quake: 0.12, gale: 0 })[pd.kind] || 0 : 0;
    let v = 0;
    for (let i = 0; i < b.length; i++) {
      const p = b[i];
      if (!p) continue;
      const sg = p.side === me ? 1 : -1, c = i % N, r = (i - c) / N, fwd = p.side === 'p1' ? r : N - 1 - r;
      let x;
      if (p.cls === 'K') {
        x = KHP3 * p.hp + (p.armour ? 1 : 0) - 1.5 * cx.onK[p.side] - (X_.cornered(s, i) ? 3 : 0) - 0.15 * fwd + 0.3 * (p.m3.rank || 0);
      } else {
        const bv = BV3[p.cls], f = M.cell[i];
        x = val3(p);
        if (p.cls === 'P') x += 0.06 * Math.max(0, fwd - 1) + (fwd === N - 2 ? 0.5 : 0);
        else if (p.cls !== 'R') x += 0.04 * (3.5 - Math.max(Math.abs(c - 3.5), Math.abs(r - 3.5)));
        if (fwd >= 1 && p.cls !== 'P' && p.moved) x += 0.05;
        if (f & 1) x -= TUNE3.zone * bv; else if (f & 2) x -= TUNE3.fog * bv;
        if (f & 4) x -= 0.1 * bv;
        if ((f & 8) && tele) x -= tele * (pd.kind === 'quake' ? (p.hp >= 2 ? bv / p.maxHp : 0) : bv);
        if (p.m3.st.bound) x -= 0.3 * bv; else if (p.m3.st.stun) x -= 0.15 * bv;
        if (p.m3.st.curse) x -= 0.1 * bv;
      }
      v += sg * x;
    }
    ['p1', 'p2'].forEach(function (side) {
      const P = s.players[side], sg = side === me ? 1 : -1;
      v += sg * (goldTerm3(P) + TUNE3.el * (P.elixir || 0) + (P.m3.spell > 0 ? TUNE3.spell : 0) + TUNE3.bounty * P.m3.bounty);
    });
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
    } else if (a.type === 'rob' || a.type === 'recruit') rows = E().m3.minorRows(s, a);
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
      } else if (a.type === 'rob') q = 1 + 0.3 * (E().m3.robOdds(s, a.from, a.to).gold || 0);
      else if (a.type === 'recruit') q = 1.2;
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
  /** §10 spell centres: bound / stunned 0.4·v (+0.3·v if we can strike it this turn) · damage P(K.O.)·v + 0.3·v per wound ·
   *  War Curse 0.35·v → {action, score} or null */
  function spellPick3(s, level) {
    const E_ = E(), X_ = X(), me = s.turn, info = E_.m3.spell(s, me);
    if (!info.ready || s.m3.promo) return null;
    const centres = E_.m3.spellCenters(s);
    if (!centres.length) return null;
    const N = s.size, Z = D.COMBAT_M3.SPELL.zhuge, reach = {};
    for (let i = 0; i < s.board.length; i++) {
      const p = s.board[i];
      if (!p || p.side !== me) continue;
      X_.moveGen(s, i, false).forEach(function (m) { if (m.type === 'attack') reach[m.to] = true; });
    }
    const v3 = function (p) { return (p.cls === 'K' ? 4 : BV3[p.cls]) + 0.5 * ((p.m3 && p.m3.rank) || 0); };
    let best = null;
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
          if (h.effect === 'slam') sc += h.killed ? v : 0.3 * v;
        });
      } else pv.targets.forEach(function (tsq) {
        const j = X_.I(s, tsq), p = s.board[j], v = v3(p);
        if (id === 'nagapasha') sc += 0.4 * v + (reach[j] ? 0.3 * v : 0);
        else if (id === 'warCurse') sc += 0.35 * v;
        else {
          const pWound = (Z.ko - Z.wound) / 20, pKo = (21 - Z.ko) / 20;
          if (p.cls === 'K') sc += (pWound + pKo) * KHP3;
          else if (p.hp <= 1) sc += (pWound + pKo) * v;
          else sc += pKo * v + pWound * 0.3 * v;
        }
      });
      if (!best || sc > best.score + 1e-9) best = { at: sq, score: sc };
    });
    if (!best) return null;
    const ph = E_.m3.phase(s), soon = ph.nextMinute.ply - s.ply <= 7 || (!!s.cfg.clock && ph.nextMinute.ms - s.m3.t <= 20000);
    if (best.score >= 1.5 || (soon && best.score >= 0.5)) return { action: { type: 'spell', at: best.at }, score: best.score };
    return null;
  }
  /** §10 pre-filters: recruits above the p floor; drops by the buy rules on ≤ 6 squares per class */
  function prefilter3(s, acts) {
    const E_ = E(), X_ = X(), me = s.turn, opp = other(me), P = s.players[me].m3, g = P.gold, N = s.size;
    const late30 = due3(s, 180000, 42), late45 = due3(s, 270000, 63);
    const allow = { R: g >= 12, N: g >= 8 && (late30 || late45), B: g >= 8 && (late30 || late45), P: g >= 4 && (g >= 16 || late45) };
    const drops = {}, out = [];
    acts.forEach(function (a) {
      if (a.type === 'recruit') {
        const o = E_.m3.recruitOdds(s, a.from, a.to), d = s.board[X_.I(s, a.to)];
        if (o.p >= (d.cls === 'P' ? 0.20 : 0.07)) out.push(a);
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
  function rootAdj3(s, a, child) {
    let v = 0;
    if (a.skill2) v -= TUNE3.skill;
    if (a.type === 'rob') v -= TUNE3.robT;
    if (a.type === 'recruit') v -= TUNE3.recruitT;
    if (a.type === 'drop' && child) { const me = s.turn; v += goldTerm3(s.players[me]) - goldTerm3(child.players[me]) - TUNE3.tempo; }
    if (a.type === 'attack' && TUNE3.qtax) { const p = s.board[X().I(s, a.from)]; if (p && p.cls === 'Q') v -= TUNE3.qtax; }
    if (a.type === 'attack' && TUNE3.chessAtk && s.m3.phase === 'chess') {          // chess minute: take the even-or-better fights
      const X_ = X(), c = X_.combatCtx(s, X_.I(s, a.from), X_.I(s, a.to), a.skill2 ? { skill2: a.skill2 } : {});
      if (c.mod >= 0 && a.skill2 !== 'volley') v += TUNE3.chessAtk;
    }
    return v;
  }
  function plan3(s, level, opts, clock) {
    const L = L3[level] || L3.veteran, me = s.turn;
    if (s.m3.promo) return { action: s.m3.promo.side === me ? promoPick3(s) : { type: 'pass' }, value: 0, depth: 0, m3: true, nodes: 0 };
    const sp = opts.spells === false ? null : spellPick3(s, level);
    if (sp) return { action: sp.action, value: sp.score, depth: 0, m3: true, spell: true, nodes: 0 };
    const wall = typeof clock === 'function' && !opts.deterministic;
    const cap = Math.min(L.cap, opts.budgetMs != null ? opts.budgetMs : Infinity);
    const S = { nodes: 0, max: opts.nodes || L.nodes, beam: L.beam, clock: wall ? clock : null, t0: wall ? clock() : 0, cap };
    const out = function () { return S.nodes > S.max || (S.clock && S.clock() - S.t0 > S.cap); };
    let acts = prefilter3(s, rootActs(s, opts, LO3));
    if (level === 'rookie') {
      const rnd = seeded(s, 0x7003);
      const minors = acts.filter(function (a) { return a.type === 'rob' || (a.type === 'recruit' && (TUNE3.rookieRecruit >= 1 || rnd() < TUNE3.rookieRecruit)); });
      if (minors.length && rnd() < TUNE3.rookieMinor) return { action: clean3(minors[Math.floor(rnd() * minors.length)]), value: 0, depth: 0, m3: true, nodes: 0, random: true };
    }
    if (!acts.length) return { action: { type: 'pass' }, value: 0, depth: 0, m3: true, nodes: 0 };
    if (acts.length === 1) return { action: clean3(acts[0]), value: 0, depth: 0, m3: true, nodes: 0 };
    const ranked = acts.map(function (a, k) {
      const ch = kids3(s, a);
      let v = 0;
      for (let j = 0; j < ch.length; j++) v += ch[j].p * leaf3(ch[j].state, me, S);
      return { a, v: v + rootAdj3(s, a, ch[0].state), k, ch };
    });
    const byV = function (x, y) { return (y.v - x.v) || (x.k - y.k); };
    ranked.sort(byV);
    let depth = 1, partial = false;
    if (L.depth >= 2) {
      let done = 0;
      for (let k = 0; k < ranked.length; k++) {
        if (out()) { partial = true; break; }
        const r = ranked[k];
        let v = 0;
        for (let j = 0; j < r.ch.length; j++) v += r.ch[j].p * node3(r.ch[j].state, me, L.depth - 1, S);
        r.d2 = v + rootAdj3(s, r.a, r.ch[0].state);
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
    if (TUNE3.chessJit && s.m3.phase === 'chess' && level !== 'rookie') {          // a seeded opening variety (chess minute only)
      const jr = seeded(s, 0x7004);
      ranked.forEach(function (r) { r.v += TUNE3.chessJit * (2 * jr() - 1); });
      ranked.sort(byV);
    }
    if (L.top && depth === 2 && !partial && !out()) {
      const S2 = { nodes: 0, max: S.max - S.nodes, beam: L.beam + 2, clock: S.clock, t0: S.t0, cap: S.cap };
      const top = ranked.slice(0, L.top);
      let ok = true;
      for (let k = 0; k < top.length && ok; k++) {
        const r = top[k];
        let v = 0;
        for (let j = 0; j < r.ch.length; j++) v += r.ch[j].p * node3(r.ch[j].state, me, 2, S2);
        r.d3 = v + rootAdj3(s, r.a, r.ch[0].state);
        if (S2.nodes > S2.max || (S2.clock && S2.clock() - S2.t0 > S2.cap)) ok = false;
      }
      if (ok) { top.forEach(function (r) { r.v3 = 0.5 * r.v + 0.5 * r.d3; }); top.sort(function (x, y) { return (y.v3 - x.v3) || (x.k - y.k); }); ranked.splice.apply(ranked, [0, top.length].concat(top)); depth = 3; }
      S.nodes += S2.nodes;
    }
    let pick = ranked[0];
    if (level === 'rookie') {
      const rnd = seeded(s, 0x7002), vmax = ranked[0].v, T = 0.7;
      let tot = 0;
      const w = ranked.map(function (r) { const x = Math.exp(Math.max(-30, (r.v - vmax) / T)); tot += x; return x; });
      let u = rnd() * tot;
      for (let k = 0; k < ranked.length; k++) { u -= w[k]; if (u <= 0) { pick = ranked[k]; break; } }
    }
    return { action: clean3(pick.a), value: pick.v, depth, m3: true, nodes: S.nodes, timedOut: partial,
      ranked: ranked.slice(0, 12).map(function (r) { return { a: r.a, v: r.v }; }) };
  }
  function clean3(a) {
    if (!a) return a;
    const o = Object.assign({}, a);
    delete o.face; delete o.face2; delete o.faces; delete o.t;
    if (o.type === 'attack') { o.super = !!o.super; if (!o.skill2) delete o.skill2; }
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
    quickAttack, kingDanger, LEVELS, L4, L2, _v2: { plan2, static2, leaf2, gain2, val2, TUNE2 }, L3, _m3: { plan3, static3, leaf3, gain3, val3, goldVal3, spellPick3, promoPick3, prefilter3, TUNE3 }, _v4: { K4, plan4, plan4G, akey, Search4, set: function (k, v) { if (k === 'press') PRESS = v; else TUNE[k] = v; }, TUNE }, levelName: function (level, army) { const L = LEVELS[level]; return L ? (L.names[army] || level) : level; } } };
});
