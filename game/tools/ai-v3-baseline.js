/* TIMURAJI · Battle Chess — tools/ai-v3-baseline.js (Node only; never loaded by index.html)
 * Frozen copy of the V3 AI (js/ai.js at git a860d64/6605f70) plus BUILD-ENGINE's minimal V4 adapter (its chance
 * children are the exact E.outcomes() rows, each forced by its rep face pair), used by `tools/selfplay.js --v4gates` as
 * the "v3-Hard" baseline (docs/V4-combat.md §8.4). Exports { aiV3 } and never touches BC.ai.
 */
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
 * Warlord: own beam 16 by 1-ply EV (≤ 3 Strike/Fate variants per attack) + every playable card / Commander followed by its
 * best actions → chance → the opponent's best reply (beam 12, ordered by a quick EV) → chance → leaf + ½ × the mover's best
 * capture. (BUILD_SPEC §8.2 says 12 × 8; widened inside the 250 ms budget for the P9 ladder — see the dated note there.)
 */
(function (root, factory) {
  var api = factory(typeof require === 'function' ? requireAll() : (root.BC || {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['../js/util.js','../js/rng.js','../js/data.js','../js/data-campaign.js','../js/engine.js','../js/cards.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* missing file */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  const D = BC.data, RNG = BC.rng;
  function E() { return BC.engine; }
  function X() { return BC.engine._; }
  function C() {
    if (BC.cards) return BC.cards;
    if (typeof module === 'object' && typeof require === 'function') { const m = require('../js/cards.js'); if (m && m.cards) { BC.cards = m.cards; return m.cards; } }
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
      r = runnerPlan(state, opts, ctx) || CHOOSERS[level](state, opts, ctx);
      if (X().elixirOn(state)) r.action = v3Attack(state, r.action, level, opts, ctx);
    } finally { CW = saved; LATE = savedLate; }
    r.level = level; r.nodes = ctx.nodes; r.ms = ctx.ms(); r.timedOut = !!r.timedOut || ctx.timedOut;
    return r;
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
  /** the next action (a card first when the AI plays one; call again for the action) — never carries forced dice */
  function choose(state, level, clock, opts) { return plan(state, level, clock, opts).action; }

  return { aiV3: { choose, plan, evaluate, WEIGHTS, outcomes, special: function (state, action, level) { return special(state, action, level || 'veteran'); },
    PERFECT_RATE, SPV, ev1: function (s, a, side) { return ev1(s, a, side || s.turn, null, false); },
    quickAttack, kingDanger, LEVELS, levelName: function (level, army) { const L = LEVELS[level]; return L ? (L.names[army] || level) : level; } } };
});
