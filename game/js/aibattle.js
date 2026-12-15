/* TIMURAJI · Battle Chess — aibattle.js (BC.aibattle): the PURE brain/config layer of the «AI BATTLE» mode (the command-freeze
 * duel). The battlefield is the real-time Treasure engine (js/treasure.js) verbatim; this module only:
 *   - builds the match cfg (cfgFor): a real-time V9 match where p1 is a FLANK-COMMANDED, HAND-DEPLOY player army (the lane
 *     doctrines drive the figures through flankAction, a tap on a figure sticks, a ready card sends a wave; elixMul speeds it up)
 *     facing a named general's brain;
 *   - the three opening lane orders (openingFlanks) and the Commands purse maths (costOf / structHp / behind / regenMs);
 *   - toughen(): the pre-battle structure-HP scale so the castles do not fall in the first rush;
 *   - the named-general ladder (GENERALS). planMe (the flank-free brain) is kept for reference/tests but the player now drives p1.
 * No DOM, no Math.random, no Date.now (every helper reads rs / the AIB knobs), so the whole mode is deterministic and testable.
 * Knobs: BC.data.AIB (js/data.js). The UI surface lives behind S.meta.aib in js/ui-treasure.js + js/ui-aibattle.js. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './rng.js', './data.js', './treasure.js', './ai-treasure.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* optional */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function AIB() { return (BC.data && BC.data.AIB) || {}; }
  function TR() { return BC.treasure; }
  function AI() { return (BC.ai && BC.ai.treasure) || BC.aitreasure; }   // browser: BC.ai.treasure; node/tests: the ai-treasure module export
  var SIDES = ['p1', 'p2'], ME = 'p1', FOE = 'p2';
  var LANES = ['L', 'C', 'R'];

  /** the named general by id (or the first rung), from the AIB.generals ladder */
  function generals() { return AIB().generals || []; }
  function generalById(id) { var G = generals(); for (var i = 0; i < G.length; i++) if (G[i].id === id) return G[i]; return G[0] || { id: 'desatnik', tier: 'veteran', flank: null, gold: 'cannon' }; }
  /** the general's difficulty tier, clamped to the three the engine knows */
  function tierOf(general) { var t = general && general.tier; return ['rookie', 'veteran', 'warlord'].indexOf(t) >= 0 ? t : 'veteran'; }

  /** the match cfg for an AI BATTLE: a real-time V9 duel with NO held / hand-deploy side (both armies auto-fight), the enemy on
   *  the chosen general's tier, the lineup auto-placed (deployPhase false). The player commands only the lanes + the freeze. */
  /** owner: the COMMANDER modes — ver 1 (COMMANDER), 2 (II: the mass version), 3 (III: НАТИСК), 4 (IV: III + the full chess
   *  army + heroes). `ver` true = 2 (the old boolean). Returns { bal, elixMul, paceMul, toughen } for that mode. */
  function modeOf(ver) {
    var A = AIB(), v = ver === true ? 2 : (+ver || 1);
    var mergeCaps = function (b0, add) { return b0 && add ? { units: add.units != null ? add.units : b0.units, type: Object.assign({}, b0.type || {}, add.type || {}) } : (add || b0); };
    var bal = A.bal || null, elix = A.elixMul > 0 ? A.elixMul : 1, pace = A.paceMul, tough = A.toughen;
    if (v === 2 && A.v2 && bal) {                     // COMMANDER II: the mass block merged over bal (caps.type merged key by key)
      bal = Object.assign({}, bal, A.v2.bal);
      bal.caps = mergeCaps(A.bal.caps, A.v2.bal.caps);
      bal.mass = { scale: A.v2.scale || 1 };
      elix *= A.v2.elixMul > 0 ? A.v2.elixMul : 1;
    }
    if (v >= 3 && A.v3) {                            // COMMANDER III / IV: the НАТИСК block replaces bal
      bal = Object.assign({}, A.v3.bal); elix = A.v3.elixMul || elix; pace = A.v3.paceMul != null ? A.v3.paceMul : pace; tough = A.v3.toughen || tough;
      if (v === 4 && A.v4) {
        var c0 = bal.caps; bal = Object.assign(bal, A.v4.bal); bal.caps = mergeCaps(c0, A.v4.bal.caps); tough = A.v4.toughen || tough;
        if (A.v4.paceMul != null) pace = A.v4.paceMul;            // V89 «слишком быстро»: IV's own pace
        if (A.v4.elixMul > 0) elix = A.v4.elixMul;                // V89 «каша»: IV's own (leaner) trickle
      }
    }
    return { ver: v, bal: bal, elixMul: elix, paceMul: pace, toughen: tough };
  }
  function cfgFor(general, army, rival, seed, ver) {
    var MD = modeOf(ver), bal = MD.bal;
    // owner «3 минуты — жёсткий стоп»: the UI clock runs in REAL time while the engine runs paceMul slower, so the engine's
    // clock end (double elixir, the AI's late storm) is 3:00 × paceMul of engine time; its «last N s» windows scale the same.
    // The mode's pace / castle toughness ride on bal (bal.paceMul / bal.toughen) for the UI.
    if (bal) {
      var pm = MD.paceMul > 0 && MD.paceMul < 1 ? MD.paceMul : 1;
      bal = Object.assign({}, bal, { clockMs: Math.round((AIB().clockMs || 180000) * pm), lateK: pm, paceMul: pm, toughen: MD.toughen, ver: MD.ver });
      // V89 balance judge «лестница генералов»: in IV the foe's elixir runs ×general.aiElix (Рекрут 0.8 / Десятник 1 / Темник 1.2)
      if (MD.ver === 4 && general && general.aiElix > 0 && general.aiElix !== 1) bal.aiElix = { p2: general.aiElix };
    }
    return {
      seed: (seed >>> 0),
      armies: { p1: army, p2: rival },
      ai: { p1: null, p2: tierOf(general) },     // the engine drives only the foe's brain; the player commands p1 by hand
      human: [ME],                               // p1 is the human's side
      // NO `hold`: p1 is a flank-commanded side like the foe, so the lane doctrines (push / hold / retreat / attack / bombard)
      // actually drive its figures through flankAction — a held side ignores them. A tap on a figure (u.order) still overrides.
      handDeploy: true,                          // the deploy cards: the player taps a ready card to send a wave (no auto-spawn)
      deployPhase: true,                         // owner «я расставляю войско до боя»: a manual pre-battle placement phase — the player sets the starting army by hand, taps «В бой!», THEN the clash begins
      elixMul: MD.elixMul,  // «динамичнее»: faster elixir trickle → reinforcement cards come ready several times faster
      keepCentre: !!AIB().keepCentre && !(bal && bal.command),   // owner «замки разрушаемые» (command mode): the forts can be razed (else the central castle is a permanent landmark)
      enRoute: AIB().enRoute !== false,                // owner: a tower-bound unit first clears foes blocking its path, then reaches its point
      spells: false,                                   // owner V12: spells/special forces removed from COMMANDER — no bottom spell tray
      noForest: true, noAreas: true,                   // owner V12: no hiding forest; owner: no rice fields / villages either — plain ground
      cmdOrders: true,                                 // owner V12: manual-command model — a move walks straight; a lane command leaves individually-tasked fighters on their task
      bal: bal                                         // owner COMMANDER tactics: the combat-tuning block (spear vs cavalry, cavalry edge, heavy guard, bullet armor) — COMMANDER-only, sims unaffected
    };
  }

  /** make the siege last: scale every structure's HP (both Ставки, all four towers) and every island fort by `mul`. A UI-side,
   *  pre-battle, deterministic tweak (applied once at mount, before any tick) so AI BATTLE castles do not fall in the first rush. */
  function toughen(rs, mul) {
    mul = mul > 0 ? mul : 1;
    if (mul === 1 || !rs) return rs;
    if (rs.structs) SIDES.forEach(function (s) {
      var c = rs.structs[s]; if (!c) return;
      ['hq', 'L', 'R'].forEach(function (k) { var S = c[k]; if (S) { S.hpMax = Math.round((S.hpMax || S.hp) * mul); S.hp = Math.round(S.hp * mul); } });
    });
    (rs.islands || []).forEach(function (i) { if (i && i.hp > 0) { i.hpMax = Math.round((i.hpMax || i.hp) * mul); i.hp = Math.round(i.hp * mul); } });
    return rs;
  }

  /** the three opening lane orders (AIB.opening) as flank inputs for the player's side — applied once at mount */
  function openingFlanks(rs) {
    var CM = rs && rs.cfg && rs.cfg.bal && rs.cfg.bal.command;
    // owner «игра про командование»: after the deployment every lane STANDS where the player placed it; the first wave goes only
    // on his command (reinforcements still march to their lane's front)
    if (CM) return LANES.map(function (l) { return { kind: 'flank', side: ME, lane: l, cmd: 'hold' }; });   // they stand where you placed them
    var op = AIB().opening || { L: 'attack', C: 'hold', R: 'attack' };
    return LANES.map(function (l) { return { kind: 'flank', side: ME, lane: l, cmd: op[l] || 'hold' }; });
  }

  /** the player's army thinks like the strongest brain EXCEPT the flanks (the player owns those): returns the input list to apply.
   *  Any stray flank input is dropped defensively so a lane order can never be overwritten by the brain. */
  function planMe(rs) {
    var A = AI();
    if (!A || !A.plan || !rs || rs.over) return [];
    var inp = [];
    try { inp = A.plan(rs, ME, AIB().playerLevel || 'warlord', { noFlank: true }) || []; } catch (e) { inp = []; }
    return inp.filter(function (x) { return x && x.kind !== 'flank'; });
  }

  // ---- the Commands purse (pure UI economy; not engine state) ------------------------------------------------------------
  /** the Command cost of a verb (AIB.cost), default 1 */
  function costOf(verb) { var c = AIB().cost || {}; return c[verb] != null ? c[verb] : 1; }
  /** a side's total base-HP: its Ставка + both cannon towers (destroyed = 0). The read the comeback band and the HP bars use. */
  function structHp(rs, side) {
    var c = rs && rs.structs && rs.structs[side];
    if (!c) return 0;
    return ['hq', 'L', 'R'].reduce(function (n, k) { var s = c[k]; return n + (s && !s.down ? Math.max(0, s.hp) : 0); }, 0);
  }
  function structHpMax(rs, side) {
    var c = rs && rs.structs && rs.structs[side];
    if (!c) return 0;
    return ['hq', 'L', 'R'].reduce(function (n, k) { var s = c[k]; return n + (s ? Math.max(0, s.hpMax || s.hp || 0) : 0); }, 0);
  }
  /** is the player trailing in total base-HP by more than AIB.comeback.behindFrac? (the comeback band inverts the snowball) */
  function behind(rs) {
    var cb = AIB().comeback || {}, mine = structHp(rs, ME), foe = structHp(rs, FOE);
    if (foe <= 0) return false;
    return (foe - mine) / foe > (cb.behindFrac != null ? cb.behindFrac : 0.35);
  }
  /** how long one Command takes to regen right now (ms): the base rate, the trailing rate while behind, ×comeback.tokenMul when
   *  the player is behind by more than the band. Smaller = faster. */
  function regenMs(rs) {
    var tk = AIB().tokens || {}, cb = AIB().comeback || {};
    var ms = behind(rs) ? (tk.trailingRegenMs || tk.regenMs || 22000) : (tk.regenMs || 22000);
    if (behind(rs) && cb.tokenMul > 0) ms = ms / cb.tokenMul;
    return Math.max(2000, Math.round(ms));
  }
  function tokenCap() { var tk = AIB().tokens || {}; return tk.cap != null ? tk.cap : 6; }
  function tokenStart() { var tk = AIB().tokens || {}; return tk.start != null ? tk.start : 3; }

  /** the match's win reason passthrough: 'hq' = a Ставка was breached (a victory / defeat), else the engine's own reason */
  function winReason(rs) { return rs && rs.over && rs.over.reason ? rs.over.reason : null; }

  var API = {
    cfgFor: cfgFor, modeOf: modeOf, toughen: toughen, openingFlanks: openingFlanks, planMe: planMe,
    generals: generals, generalById: generalById, tierOf: tierOf,
    costOf: costOf, structHp: structHp, structHpMax: structHpMax, behind: behind, regenMs: regenMs,
    tokenCap: tokenCap, tokenStart: tokenStart, winReason: winReason, ME: ME, FOE: FOE, LANES: LANES
  };
  if (!BC.aibattle) BC.aibattle = API;
  return { aibattle: API };
});
