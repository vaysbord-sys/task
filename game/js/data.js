/* TIMURAJI · Battle Chess — data.js (BC.data)
 * Battle Chess data. Every literal in the first part is BUILD_SPEC §2.1–§2.5 verbatim (restating GDD §3);
 * the tail adds derived tables used by the engine (WP, AI base values, CODEX battle pages, helpers).
 * Asset paths are relative to game/assets/. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js','./i18n.js','./rng.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* missing file */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  // ===================== BUILD_SPEC §2.1–§2.5 (verbatim) =====================
  const CLASSES = {
    P: { name:'Pawn',   hp:1, str:1, atk:0, grd:0, wp:1, glyph:'♟' },
    N: { name:'Knight', hp:2, str:2, atk:1, grd:0, wp:2, glyph:'♞' },
    B: { name:'Bishop', hp:2, str:1, atk:1, grd:0, wp:2, glyph:'♝', volley:true },
    R: { name:'Rook',   hp:3, str:2, atk:1, grd:1, wp:2, glyph:'♜' },
    Q: { name:'Queen',  hp:2, str:2, atk:2, grd:0, wp:3, glyph:'♛' },
    K: { name:'King',   hp:3, str:2, atk:1, grd:2, wp:0, glyph:'♚', royalArmour:true }
  };
  const MOD_CLAMP = 5;                 // MOD ∈ [-5, +5]
  const BANDS = { riposteFace:1, cutFace:20, ichigekiFace:19, repelledMax:4, clashMin:5, clashMax:6, hitMin:7 };
  const STAR_CAP = 3, FATE_CAP = 2, FATE_BONUS = 3, SPIRIT_CAP = 6, HAND_SIZE = 4, DECK_SIZE = 8;
  const SUPPORT_CLAMP = 2, LEVEL_EDGE_CLAMP = 2;

  const TIERS = {
    1: { support:false, forts:false, cards:false, fate:false, volley:false, duskExtras:false, traits:false, commander:false, deckbuilder:false, statuses:false },
    2: { support:true,  forts:true,  cards:true,  fate:true,  volley:true,  duskExtras:true,  traits:false, commander:false, deckbuilder:false, statuses:false },
    3: { support:true,  forts:true,  cards:true,  fate:true,  volley:true,  duskExtras:true,  traits:true,  commander:true,  deckbuilder:true,  statuses:true },
    // ---- v2 (REDESIGN §2.1 E1): the only tiers the v2 UI creates. No forts, no Riposte, no Rest; promotion is always a Queen.
    //      An undefined riposte/rest flag means true, so tiers 1–3 above keep their legacy rules.
    basic: { support:false, forts:false, cards:false, fate:false, volley:false, duskExtras:false, traits:false, commander:false, deckbuilder:false, statuses:false,
             riposte:false, rest:false, autoQueen:true, fixedDeck:false, tutorialCards:false },
    quick: { support:false, forts:false, cards:true,  fate:false, volley:false, duskExtras:false, traits:false, commander:false, deckbuilder:false, statuses:false,
             riposte:false, rest:false, autoQueen:true, fixedDeck:true,  tutorialCards:false }
  };
  // ---- V3 (docs/V3.md §2.1): every V3 match (Quick, vs Friend, lessons, missions) uses tier 'v3'. No cards / Spirit;
  //      elixir + one special per class; material points; a 5-minute game clock owned by the UI (cfg.clock).
  TIERS.v3 = Object.assign({}, TIERS.basic, { elixir:true, clock:true, material:true, cards:false });
  // ---- V4 (docs/V4-combat.md §1, §2.1): every V4 match uses tier 'v4' = v3 + the opposed two-dice roll (both fighters
  //      throw a d20; margin bands BACKFIRE / MISS / GRAZE / HIT / HEAVY / CRITICAL). v3 and older keep the single die.
  TIERS.v4 = Object.assign({}, TIERS.v3, { opposed:true, rulesV:4 });
  /** V4 combat table (§1.2–1.3). BANDS = inclusive upper bound of the margin (attacker total − defender total) per band;
   *  everything above `heavy` is a CRITICAL. Same for every army (no army variations in V4). */
  const COMBAT4 = {
    CLS: {
      P: { hp:2, atk:0, def:0, pow:0 },
      N: { hp:3, atk:1, def:1, pow:1 },
      B: { hp:3, atk:1, def:1, pow:1 },
      R: { hp:3, atk:2, def:2, pow:1 },
      Q: { hp:3, atk:3, def:3, pow:1 },
      K: { hp:4, atk:1, def:3, pow:1 }
    },
    BANDS: { backfire:-14, miss:-6, graze:1, hit:4, heavy:7 },
    ORDER: ['backfire', 'miss', 'graze', 'hit', 'heavy', 'crit'],
    BASE_DMG: { graze:1, hit:2, heavy:3 }, KING_CRIT:4, BACKFIRE_DMG:1, SPECIAL_AIM:3, SPECIAL_DMG:1, POWER_AIM:1,
    KINDS: ['ko', 'wound', 'none', 'backfire'],
    CHAR: { backfire:'B', miss:'M', graze:'G', hit:'H', heavy:'V', crit:'C' },          // odds().bandGrid letters
    KCHAR: { ko:'K', wound:'W', none:'N', backfire:'F' }                                 // odds().kindGrid letters
  };
  /** V2 (docs/V2-mechanics.md §1–§4): equal pieces (HP 3; King HP 4 DEF +2), five bands, growth by XP. Read when
   *  cfg.mech === 'v2' on the two-dice tier; V1 keeps COMBAT4. BANDS = inclusive upper bound of the margin per band. */
  const COMBAT_V2 = {
    CLS: {
      P: { hp:3, atk:0, def:0, pow:0 }, N: { hp:3, atk:0, def:0, pow:0 }, B: { hp:3, atk:0, def:0, pow:0 },
      R: { hp:3, atk:0, def:0, pow:0 }, Q: { hp:3, atk:0, def:0, pow:0 }, K: { hp:3, atk:0, def:0, pow:0 }   // King = everyone
    },
    KING_ARMOUR: false,                                // owner 2026-12-04 round 2: no Royal Armour in V2 either (the King is like everyone)
    // 2026-12-04 «mayhem»: ≤ −14 backfire 5.25 % · −13…−9 miss 11.25 % · −8…−6 wound 9.75 % · ≥ −5 KILL 73.75 % (equal fresh pieces)
    BANDS: { backfire:-14, miss:-9, graze:-6, hit:-6 }, CRIT_KILLS: true,
    ORDER: ['backfire', 'miss', 'graze', 'hit', 'crit'],
    BASE_DMG: { graze:1, hit:2, crit:3 }, KING_CRIT:2, BACKFIRE_DMG:1,
    VALUE: { P:1, N:3, B:3, R:5, Q:9, K:4 },          // §3 XP values
    CORNERED:2, EXPOSED:2, FAME:2, FAME_RANK:3, GRIT:2, STAND:2, DEF_CAP:3, PIP_MAX:3,
    SPEAR:2, BANNER:1, CHARGE_DMG:1, RAM_MUL:2,
    // §3 total XP for rank r: 1, 2, 4, 6, 9, 12, 16 … (floor((r+1)²/4), no cap). V2 (docs/V2-mechanics.md §10) tuning: the spec's
    // n(n+1)/2 (1, 3, 6 …) gave a rank-3 veteran in only ~28 % of AI games; this gives ~70 % and cuts King-kill length 1.53× → 1.40× V1
    rankXp: function (r) { return Math.floor((r + 1) * (r + 1) / 4); },
    QUEEN_RANK: 4,                                     // a Legend (rank 4) is crowned a Queen on the spot
    // rank titles (1 Battle-tested · 2 Seasoned · 3 Veteran · 4 Legend · 5+ Immortal); i18n rank.t1 … rank.t5
    RANK_TITLES: {
      en: ['', 'Battle-tested', 'Seasoned', 'Veteran', 'Legend', 'Immortal of History'],
      ru: ['', 'Обстрелянный', 'Бывалый', 'Ветеран', 'Легенда', 'Бессмертный']
    },
    rankTitle: function (r, lang) { const t = COMBAT_V2.RANK_TITLES[lang === 'ru' ? 'ru' : 'en']; return r > 0 ? t[Math.min(5, r)] : ''; }
  };
  /** V4 "Wheels" (docs/V3-mechanics.md §14): V3 rules, but a battle has no dice — the attacker stops a wheel of attack types,
   *  the defender a wheel of defence types, the pair is read off MATRIX. Weights = sector sizes (∝ chance). Tuned for an even
   *  fight: ≈ 71 % lands (K.O. or wound), ≈ 50 % K.O. (tests/m4-wheels.test.js). */
  const COMBAT_M4 = {
    ATK: { crush: 4, slash: 4, feint: 4 }, SPECIAL: 4,          // Special: only with a full elixir (after the chess minute)
    DEF: { block: 3, dodge: 3, parry: 3, open: 5 },
    RANK: 1, RANK_MAX: 5,                                       // each rank: +1 to the Crush and Feint sectors
    WOUNDED_OPEN: 3,                                            // a wounded defender's Open sector grows
    VET_BOUNTY: 1,                                              // ⭐ veteran (rank ≥ 3): +1 bounty coin
    MATRIX: {
      crush: { block: 'ko', dodge: 'miss', parry: 'wound', open: 'ko' },
      slash: { block: 'blocked', dodge: 'wound', parry: 'counter', open: 'ko' },
      feint: { block: 'wound', dodge: 'ko', parry: 'miss', open: 'ko' },
      special: { block: 'ko', dodge: 'ko', parry: 'ko', open: 'ko' }
    }
  };
  /** V3 "Brawl" (docs/V3-mechanics.md §13): read when cfg.mech === 'v3' on the two-dice tier (identifiers use m3: "V3" also
   *  names a tier). Phases by elapsed play time (a.t) or ply, whichever comes first; bands per phase; rob / recruit / reserves;
   *  ranks = wins; class promotion at rank 3; elixir supers; commander spells; mayhem events. */
  const COMBAT_M3 = {
    // KING (owner 2026-12-04 round 2: «у короля слишком много жизни — как у остальных»): like:true = 2 HP, no Royal Armour, a
    // wound takes 1 and a K.O. kills him like anyone (like:false restores the old per-blow cap: blow / heavyBlow / mayhemBlow;
    // armour 'chess' | 'brawl' | true restores Royal Armour) · QUEEN_RANK: B/N/R → Queen offered at this rank (pawns: PROMO_RANK)
    // owner 2026-12-05: «make kings unkillable from 1 hit, like before» — like:false, every landed blow (supers too) takes 1 ❤
    HP:2, KING:{ hp:2, like:false, blow:1, heavyBlow:1, armour:false, mayhemBlow:0 }, CORNERED:2, CAP:6,
    // owner 2026-12-06 «у кого больше, тот и победил»: total ≥ defender's → K.O. · lose by 1–4 → wound · 5–12 → miss · 13+ → backfire
    // (one table in every phase now; Volley K.O.s on +3 = KO + VOLLEY_KO, no backfire. The AI reads exact engine odds, so no retune.)
    KO:{ chess:0, brawl:0 }, BF:-13, MISS:-5, VOLLEY_KO:3,
    // V3 round 3 (owner 2026-12-04: «V3 по умолчанию, 3 минуты, интенсивнее»): SCHED is the 3:00 table — chess opening
    // 0:00–0:30, BRAWL at `open` (Theft, loot, elixir), Recruit `recruit` later, MAYHEM `mayhem` after Brawl; from Mayhem a
    // natural event every `slot` ms (odd slots: the Earthquake → one every 2 slots) and a spell charge + war chest every `tick`.
    // A longer clock keeps the opening and stretches the rest by (T − open) / (ms − open) (5:00: ×1.8). plyMs = the measured
    // real pace in clock ms per ply (battle screens hold the clock) → the ply column of untimed / headless play (E.m3.sched).
    // round 4 (owner 2026-12-04: «матч 4 минуты»): ms = the match clock 4:00; `base` = the length the table is written for
    // (3:00), so 4:00 stretches everything after the opening by f = 1.4 (recruit 0:44, Mayhem 0:58, grants every 42 s).
    // slot 13 s (was 15 s with every other slot an Earthquake): quake and rain are gone, so every slot is weather → ≈ 18 s.
    SCHED:{ ms:240000, base:180000, open:30000, recruit:10000, mayhem:20000, slot:13000, tick:30000, plyMs:1500 },
    TELEGRAPH_PLIES:2, ZONE_PLIES:4, MAX_ZONES:2,
    // owner round 5: Theft, Strike + Theft, the automatic loot and the war chest are gone — coins come ONLY from kills.
    // KILL = the purse of a kill by the victim's class (+ rank per victim rank); a named veteran (BOUNTY.rank, V2's bounty hunt)
    // is hit at +BOUNTY.atk and pays its rank × BOUNTY.mult more to whoever kills it. RECRUIT = need per class (+rank, wounded /
    // royal promise make it easier), bf = the "caught bribing" band (the recruiter takes 1), max per side per match
    KILL:{ P:2, N:4, B:4, R:6, Q:9, K:0, rank:1 }, BOUNTY:{ rank:3, atk:2, mult:2 },
    // panel round: off:true hides Recruit (strictly worse than Strike; Hire covers changing sides); the code stays, false restores it
    // bf stays its own line (−12, 9 % in an even fight): with BF −13 a Recruit is still a touch riskier than a Strike (7 %)
    RECRUIT:{ off:false, P:4, N:7, B:7, R:9, Q:12, rank:1, wounded:-3, king:-2, max:2, bf:-12 },
    UI:{ phaseText:false, badges1:true, fastBattle:false, wheel:false },   // owner: «bring back dice fight» — wheel:false = V3 keeps the classic dice battle (STOP dial); V4 still uses its wheels
      // panel round: badges1 = one board mark per piece (💫 > 🎯 ring > ⭐N)   // round 5 (owner): no phase banners / chip names — the phase shows through play; the clock stays
    GOLD:{ cap:24 }, PRICE:{ P:6, N:10, B:10, R:15 }, SLOTS:3,
    // owner round 5: neutral NPCs in Mayhem — one drops every `every` ms of match time (ply column through the schedule) on an
    // empty square (middle ranks first, never next to a King), at most `max` on the board. They act once after every full
    // round: strike a random piece they can capture (either side; never the King's last heart), else step toward the nearest
    // piece. move = the chess pattern (Q with range 1 = a King's step), gold = the purse of whoever kills one; an NPC strikes
    // at atk (wild, −3) and never K.Os outright (ko 99): a landed NPC blow takes 1 heart.
    // round 5 (owner): at most `total` NPCs a WHOLE match, one every `every` ms of Mayhem; only `aggro` kinds strike on their own;
    // any NPC in a piece's capture reach can be hired for `hire` coins (guaranteed, the turn's action) and joins that side
    // panel round: NPCs are all passive (no aggro), 3 a match at `at` ms of the 4:00 table (scaled with the clock), at most `max`
    // on the board; any NPC still standing leaves at `leave`
    NPC:{ on:false, every:36000, at:[60000, 95000, 130000], leave:180000, total:3, max:2, atk:-3, ko:99, kinds:['robber','thief','thug','monk','speller'],
      robber:{ move:'N', range:1, hp:2, gold:6, hire:8, aggro:true, icon:'🗡️' }, thief:{ move:'Q', range:1, hp:1, gold:5, hire:5, icon:'🦝' },
      thug:{ move:'R', range:2, hp:2, gold:3, hire:7, aggro:true, icon:'👊' }, monk:{ move:'B', range:8, hp:1, gold:2, hire:4, icon:'📿' },
      speller:{ move:'Q', range:2, hp:1, gold:3, hire:6, icon:'🔮' },
      SAY:{ robber:{ appear:['Your purse or your pawn!','Кошелёк или пешка!'], hire:['Gold talks. I listen.','Золото говорит — я слушаю.'],
          attack:['Nothing personal, mate!','Ничего личного, дружок!'], die:['Tell my horse… I owe him.','Передайте коню: я должен ему.'] },
        thief:{ appear:['Just passing… with your stuff.','Я мимо… с вашими вещами.'], hire:['Paid up front? Rare!','Аванс? Какая редкость!'],
          die:['I only borrowed it!','Я же только одолжил!'] },
        thug:{ appear:['Who wants a hug? Hard one.','Кому обнимашки? Крепкие.'], hire:['Point me at someone.','Покажи, кого бить.'],
          attack:['Bonk!','Бац!'], die:['Ow. Mum was right.','Ой. Мама была права.'] },
        monk:{ appear:['Peace be with… oh, a war.','Мир вам… о, тут война.'], hire:['Even monks eat rice.','Монахи тоже едят рис.'],
          die:['I saw this in a dream.','Я видел это во сне.'] },
        speller:{ appear:['I foresee… a big mess.','Предвижу… большой бардак.'], hire:['Your fate is now paid.','Ваша судьба оплачена.'],
          die:['Did not see that coming.','Этого я не предвидела.'] } },
      NAMES:{ robber:[['One-Eyed Gao','Одноглазый Гао'],['Red Scarf','Красный Платок'],['Old Wolf','Старый Волк']],
        thief:[['Quick Fingers','Ловкие Пальцы'],['Magpie','Сорока'],['Shadow Lin','Тень Линь']],
        thug:[['Iron Fist','Железный Кулак'],['Big Bao','Громила Бао'],['Ox','Бык']],
        monk:[['Wandering Monk','Странствующий монах'],['Brother Ash','Брат Пепел'],['Silent Ko','Молчун Ко']],
        speller:[['Hedge Witch','Ведьма с болот'],['Fortune Teller','Гадалка'],['Mad Seer','Безумный провидец']] } },
    RANK_MAX:5, RANK_ATK_MAX:5, PROMO_RANK:3, QUEEN_RANK:4, LEGEND_HP:3, HISTORIC_DEF:1, QUEEN_CAP:2,
    ELIXIR:{ max:5, cost:5, start:{ first:0, second:1 }, everyTurns:2, everyMayhem:1, onLossNonPawn:1, superAtk:3 },
    SKILL:{ spear:2, banner:1, charge:2 },
    // round 5 (owner): once:true = one spell per side per MATCH (the first grant only).
    // round 4 (owner): spells only wound (1 damage, never below 1 HP), never touch the King, never wound the Queen; one tap
    // casts on a seeded random 3×3 over the enemy (no aiming) · slams: QA #5 — at most 2 Kamikaze slams per cast
    SPELL:{ off:false, woundOnly:true, bank:1, once:true, shape:'3x3', zhuge:{ wound:8 }, bindDef:-2, curseDef:-3, slams:2, kingBind:false },
    // round 4 (owner): no Earthquake, no Downpour; events never kill and never stop a piece from moving (mired = −2 only)
    WX:{ off:true, mired:-2, fog:-3, deck:['storm','gale','tsunami','fog'], first:null, fxMs:1400, bannerMs:1800 },
    // round 4 (owner): a piece wounded by a blow or a spell cannot act on its side's next turn (💫); the King is exempt
    DAZE:true,
    VALUE:{ P:1, N:3, B:3, R:5, Q:9, K:4 }, RANK_VAL:0.5,
    // spell per army (§7; docs/V3-quips.js V3_SPELLS ids) and the rank-5 historic names per army (V3_HISTORIC: 6 each)
    SPELL_BY_ARMY:{ tokugawa:'kamikaze', maurya:'nagapasha', china:'zhugeVolley', _default:'warCurse' },
    HISTORIC_N:{ tokugawa:6, maurya:6, china:6 },
    MATCH_PLY:160                         // the ply column of 4:00 (headless runs end there; the UI clock owns real matches)
  };
  // the match table (4:00) in the older flat names (docs and tests; the engine reads SCHED through E.m3.sched, which scales it)
  (function () {
    const C = COMBAT_M3, S = C.SCHED, P = function (ms) { return Math.round(ms / S.plyMs); }, R = Math.round;
    const f = (S.ms - S.open) / ((S.base || S.ms) - S.open);
    C.PHASE_MS = { brawl: S.open, recruit: R(S.open + S.recruit * f), mayhem: R(S.open + S.mayhem * f) };
    C.PHASE_PLY = { brawl: P(C.PHASE_MS.brawl), recruit: P(C.PHASE_MS.recruit), mayhem: P(C.PHASE_MS.mayhem) };
    C.SLOT_MS = R(S.slot * f); C.SLOT_PLY = P(C.SLOT_MS); C.TICK_MS = R(S.tick * f); C.TICK_PLY = P(C.TICK_MS);
  })();
  // ===================== V5 real-time «Автобитва» (the merged V5 spec §1–§2) =====================
  /** RT_V5: every number of the real-time Auto Battle (js/rt.js). Times are SIM ms (100 ms ticks), never wall time; the UI speed
   *  and reduced-motion settings never change them. Not frozen: tests mutate a knob and restore it. Tuning order (§11): TOKENS.ms
   *  (pace), KING.graceMs / guardMin (King kills), AI threshold / reactMs / noise and the leak-guard delay (win rates), READY,
   *  FIGHT.max, card costs. The dice bands, the King's 2 ❤ and the eaten-count score are never tuned here. */
  /* PACE ×2 SLOWER (the owner, 2026-12-06: "make it slower twice"): every tempo knob below — readiness, stagger, drops, the
     fight lock, command tokens, elixir regen, AI think / react, order TTL, King grace, buff lengths, auto-cards, stall urgency,
     the streak window, idle retry, emote gap, the fight-lock FX part — is double its V5 launch value. */
  const RT_V5 = {
    TICK: 100,
    CLOCK: { countMs: 1500, ms: 180000, doubleAt: 120000, otMs: 60000 },
    READY: { P: 2400, N: 3200, B: 4000, R: 5200, Q: 4000, K: 6000 },
    TEMPO_K: 0.75,
    ATTACK_RECOVER: 1.25,
    STAGGER_MS: 1600,
    START_FILL: [0, 0.6],
    DROP: { landMs: 1200, firstReadyMs: 2000 },
    FIGHT: { ms: 2400, max: 3, perSide: 2 },
    TOKENS: { ms: 2000, msFast: 1600, cap: 3, start: 2, humanReserve: 1, aiReserve: { rookie: 1, veteran: 0, warlord: 0 } },
    PER_TICK: 2,
    IDLE: { min: 0.15, retryMs: 600 },
    ORDERS: { ttl: 12000, max: 3, blockedMs: 3000 },
    ELIXIR: { start: 5, max: 10, regenMs: 5600, regenFastMs: 2800 },
    ARMY_CAP: 16,
    // full chess armies (the owner, 2026-12-06): the standard 16 v 16; drop cards wait for the first losses (army cap 16)
    LINEUP: 'full',
    // graceMs: after a landed blow the King cannot be struck for this long (otGraceMs in overtime); guardDef: real time only,
    // the King's defence +guardDef per own piece next to him (≤ guardMax) — guard your King and he holds; attackMin: a King
    // strikes only at full ❤ and with at least this chance to land (no royal suicides)
    KING: { graceMs: 10000, otGraceMs: 3000, guardMin: 2, guardDef: 1, guardMax: 3, attackMin: 0.85 },
    // late-game pressure (ai-rt.js urgency): the last leftMs of normal time while level or behind, and all of overtime, the
    // brains drop most of their risk weight and go for kills; stallMs without any fight anywhere ramps the same push in
    URGENCY: { leftMs: 60000, stallMs: 24000, stallRampMs: 30000 },
    // reinforcements: n free pawns per side at double tempo and again at overtime (army cap permitting)
    WAVE: { n: 2, cls: 'P' },
    // the AI's own emotes: at most one per gapMs, pct % of the time a trigger fires (its kill streak, a King blow, the end)
    EMOTE: { gapMs: 28000, pct: 45 },
    BISHOP: { range: 3 },
    BUFF: { chargeMs: 12000, chargeAtk: 1, chargeK: 0.5, chargeFree: 4,
      huntMs: 16000, huntAtk: 1, huntFree: 3, huntBoost: 0.3,
      wallMs: 16000, wallDef: 2, wallPull: 3, wallPullMs: 400, bindMs: 6000, superMs: 20000 },
    VOLLEY: { face: 8 },
    // the autopilot's cards: after fullMs at a full bar it plays the `level` card brain's pick (else cycles any card)
    AUTOCARDS: { fullMs: 5800, level: 'veteran' },        // ×2 = 5000, then +800 ms for the hands-off gate (35–42 %)
    AI: { rookie: { thinkMs: 3600, reactMs: 3600, threshold: 1.0, noise: 0.35, top: 3 },
      veteran: { thinkMs: 2000, reactMs: 2600, threshold: 2.2, noise: 0.12, top: 1 },
      warlord: { thinkMs: 1200, reactMs: 1200, threshold: 1.6, noise: 0, top: 1 } },
    STREAK_MS: 8000,
    FX: { fightLockPart: 2400 },
    // small scheduler beats (rt.js): the AI's think jitter step (×0..4), a blocked engine call's retry, how long a step of
    // a goto / chase order keeps it alive
    BEATS: { thinkJitter: 200, errorHoldMs: 1000, orderKeepMs: 2000 },
    HAND: 4, DECK: 8
  };
  /** the 12 cards of the real-time pool (§2). type drop | spell | order | super; target: 'drop' (an empty own-half square),
   *  'area' (a 3×3 centre, b2–g7), 'plus' (a 5-tile plus, any centre), 'enemy' (an enemy piece), 'own' (an own non-King piece),
   *  'none' (no target: drop it anywhere / tap twice). icon = the card glyph; names are i18n card.<id>. */
  const RT_CARDS = {
    pawn:     { id: 'pawn',     type: 'drop',  cost: 2, cls: 'P', target: 'drop',  icon: '♟' },
    knight:   { id: 'knight',   type: 'drop',  cost: 4, cls: 'N', target: 'drop',  icon: '♞' },
    rook:     { id: 'rook',     type: 'drop',  cost: 5, cls: 'R', target: 'drop',  icon: '♜' },
    queen:    { id: 'queen',    type: 'drop',  cost: 7, cls: 'Q', target: 'drop',  icon: '♛' },
    volley:   { id: 'volley',   type: 'spell', cost: 3, target: 'area', shape: '3x3', icon: '🏹' },
    fireball: { id: 'fireball', type: 'spell', cost: 4, target: 'plus', shape: 'plus', finish: true, icon: '🔥' },
    heal:     { id: 'heal',     type: 'spell', cost: 3, target: 'area', shape: '3x3', friendly: true, icon: '✚' },
    bind:     { id: 'bind',     type: 'spell', cost: 3, target: 'area', shape: '3x3', icon: '⛓' },
    charge:   { id: 'charge',   type: 'order', cost: 2, target: 'none', icon: '⚔' },
    hunt:     { id: 'hunt',     type: 'order', cost: 3, target: 'enemy', icon: '🎯' },
    wall:     { id: 'wall',     type: 'order', cost: 2, target: 'none', icon: '🛡' },
    super:    { id: 'super',    type: 'super', cost: 4, target: 'own', icon: '⚡' }
  };
  const RT_CARD_IDS = ['pawn', 'knight', 'rook', 'queen', 'volley', 'fireball', 'heal', 'bind', 'charge', 'hunt', 'wall', 'super'];
  const RT_DECKS = {
    default: ['pawn', 'knight', 'rook', 'volley', 'fireball', 'charge', 'hunt', 'wall'],
    rookie: ['pawn', 'knight', 'rook', 'volley', 'fireball', 'charge', 'hunt', 'wall'],
    veteran: ['pawn', 'knight', 'rook', 'volley', 'fireball', 'bind', 'hunt', 'wall'],
    warlord: ['queen', 'knight', 'rook', 'volley', 'fireball', 'bind', 'hunt', 'wall']
  };
  /** a deck of exactly 8 distinct pool cards, else the default deck */
  function rtDeck(list) {
    const ok = Array.isArray(list) && list.length === RT_V5.DECK && list.every(function (id, k) { return RT_CARDS[id] && list.indexOf(id) === k; });
    return (ok ? list : RT_DECKS.default).slice();
  }
  /** the real-time lineups as cfg.setup: 'full' = the standard 16 v 16 (RT_V5.LINEUP since 2026-12-06); 'arena' = the full
   *  back rank + pawns on c d e f (12 v 12, the V5 launch lineup; kept for tests and experiments) */
  function rtLineup(kind) {
    const back = 'RNBQKBNR', files = 'abcdefgh', pawns = kind === 'full' ? 'abcdefgh' : 'cdef', out = { p1: [], p2: [] };
    for (let c = 0; c < 8; c++) { out.p1.push({ sq: files[c] + '1', cls: back[c] }); out.p2.push({ sq: files[c] + '8', cls: back[c] }); }
    for (let k = 0; k < pawns.length; k++) { out.p1.push({ sq: pawns[k] + '2', cls: 'P' }); out.p2.push({ sq: pawns[k] + '7', cls: 'P' }); }
    return out;
  }
  // ===================== V6 «Осада» / Siege (js/siege.js, js/ai-siege.js; contract scratchpad v7/ENGINE-CONTRACT.md) =====================
  /** SIEGE_V6: the Siege knobs. Tempo is NOT duplicated here: the fight lock, drops, stagger, King grace, orders and the bishop
   *  range come from RT_V5 (the calm V5b pace). T = tuned by tools/siege-sim.js; the rest is fixed by the design.
   *  V7 (owner, 2026-12-07): the towers are plain rooks on a1 / h1 (a8 / h8); a TURN = an optional deploy of one reserve unit +
   *  ONE move / attack (BEAT: cue → action → gap), sides alternate; every automatic move follows chess logic (CHESS: values,
   *  the static exchange evaluation). Win: the enemy King killed; at the clock more King HP, then more material eaten (by
   *  value), then overtime (the first side ahead on King HP / material wins), then a draw. Not frozen: tests mutate a knob. */
  const SIEGE_V6 = {
    CLOCK:   { countMs: 1500, ms: 240000 /*T 180000–240000*/, rushAt: 195000 /* = ms − 45000 */, otMs: 60000 },
    LINEUP:  { K: 'e', R: ['a', 'h'] },
    BEAT:    { first: 'p1', cueMs: 300 /*T 200–400*/, moveMs: 1200 /*T 1000–1400*/, moveStepMs: 0 /*T 0–200*/, moveMaxMs: 1800,
               settleMs: 600 /*T 400–800*/, gapMs: 400 /*T 300–600*/, firstMs: 0 },
    // a turn: Manual waits for the human (turnIdle after idleHintMs, again every idleEveryMs; passed after maxMs); Auto pilot and the
    // AI think `deploy` ms before the optional deploy and `move` ms before the move (× rushK in the rush; + jitterMs × 0..4, seeded);
    // a human on Auto gets humanDeployMs to deploy by hand before the pilot deploys for them
    // truce: the first `truce` turns of the match (both sides counted) allow no attack — the rooks face each other on open files at
    // the start, so without it the side that moves first simply takes a rook; in the truce each side can cover or move its rooks
    TURN:    { idleHintMs: 5000, idleEveryMs: 7000, maxMs: 20000, humanDeployMs: 1200, jitterMs: 100, truce: 2 /*T*/,
               think: { rookie: { deploy: 900, move: 900 }, auto: { deploy: 700, move: 600 }, veteran: { deploy: 700, move: 700 }, warlord: { deploy: 600, move: 600 } } },
    // guard: the V5 royal guard (+1 defence per own piece next to the King, ≤ 3) in Siege; graceMs: the King's shield after a landed
    // blow (RT_V5.KING.graceMs elsewhere; overtime keeps the short V5 one)
    KING:    { guard: true /*T: on since V7 — the King is the target now*/, graceMs: 18000 /*T 10000–20000*/ },
    RESERVE: { P: 8, N: 2, B: 2, R: 0 /* the two rooks start on the board and return here when they fall */, Q: 1 },
    COST:    { P: 1, N: 3, B: 3, R: 5, Q: 6 },
    RETURN:  { ms: 10000, up: 1, maxUp: 2 },
    DEPLOY:  { ranks: 3, pawnRank1: true },
    ELIXIR:  { start: 5, max: 10, regenMs: 4300 /*T 4000–5000*/, fastK: 2 },
    CATCHUP: { gap: 5, k: 1.25 },
    MATERIAL:{ P: 1, N: 3, B: 3, R: 5, Q: 9 },
    // chess logic of every automatic move (ai-siege.js): piece values (the King never trades), how often a level notices a hanging
    // piece of its own (seeded per turn), the weight of the exchange balance on a capture, the bonus of a free capture, the bonus
    // of a safe square that keeps pressure, how much a capture of a King's attacker may lose
    CHESS:   { value: { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 }, notice: { rookie: 0.55 /*T*/, auto: 1, veteran: 1, warlord: 1 },
               seeW: 1.2 /*T*/, freeW: 0.8 /*T*/, pressW: 0.25 /*T*/, kingCapMin: -2 /*T*/ },
    AI: {
      rookie:  { keep: 0, noise: 0.6 /*T*/, top: 4 /*T*/, rushK: 0.6 /*T*/, pawnLine: 3 /*T: Rookie walls up more*/, skipDeploy: 0.45 /*T: share of turns it does not deploy*/ },
      veteran: { keep: 2 /*T*/, noise: 0.3 /*T*/, top: 3 /*T*/, rushK: 0.6 /*T*/, skipDeploy: 0.3 /*T*/ },
      warlord: { keep: 0 /*T*/, noise: 0, top: 1, rushK: 0.5 /*T*/, skipDeploy: 0 }
    },
    BRAIN: { kingW: 6, pawnLine: 1 /*T: own pawns up before a non-urgent pawn deploy is skipped below 8 elixir*/, flankW: 0.4 /*T*/, keepDistB: 0.4 /*T*/, huntQ: 0.6 /*T*/,
      min: 0.15, appr: 0.5 /*T*/, defNow: 6, defNext: 3.2 /*T*/, guardMin: 2 /*T*/, guardW: 3.5 /*T*/, kingStrikeW: 0.6 /*T: a quiet move from which the piece strikes the enemy King*/,
      atkW: 1 /*T: weight of a blow on a piece*/, strikeW: 1.2 /*T*/, rescueW: 2 /*T*/, skill: { rookie: 0, auto: 0.5, veteran: 0.5, warlord: 1 } /*T*/,
      press: { rookie: 0, auto: 0, veteran: 0.7, warlord: 1 } /*T: share of turns a level strikes the enemy King first when it can*/ },
    HOOKS: { formations: false, generals: false, triangle: false, techLevels: false }
  };
  /** the Siege start as cfg.setup: King on LINEUP.K and two plain rooks on LINEUP.R, rank 1 / rank 8, nothing else */
  function siegeLineup() {
    const L = SIEGE_V6.LINEUP, out = { p1: [], p2: [] };
    out.p1.push({ sq: L.K + '1', cls: 'K' }); out.p2.push({ sq: L.K + '8', cls: 'K' });
    L.R.forEach(function (f) { out.p1.push({ sq: f + '1', cls: 'R' }); out.p2.push({ sq: f + '8', cls: 'R' }); });
    return out;
  }
  // ===================== V8 «Сокровища» / Treasure (js/treasure.js, js/ai-treasure.js; contract scratchpad v8/V8-contract.md) =====================
  /** TREASURE_V8: the Treasure knobs. Coordinates are integer tenths of a step on a 60 × 100 field (x 0..600, y 0..1000), p1 at
   *  y = 0 (the bottom of the screen); p2 is the mirror in y only. T = tuned by tools/treasure-sim.js within the contract ranges;
   *  the rest is fixed by the judge (never the d20 mapping or the bonus table). OWNER-FIX-2 ADDENDUM 20 replaced the 80 / 60 / 40
   *  cannon line by the CANNON.CURVE distance table and hits-to-kill by the HP / DAMAGE model. Not frozen: tests mutate a knob and
   *  restore it; tools/treasure-sim.js deep-merges a --params <file.json> (or TREASURE='{…}' from the environment) over it. */
  const TREASURE_V8 = {
    FIELD:   { w: 600, h: 1000, band: 160, sample: 5 },
    CONTACT: 80, SPACING: 60, RETREAT: 40, PICKUP: 40,
    ZOC:     80, // entering this distance of an enemy mobile unit stops a walk (zone of control; cannons and gunners exert none)
    SETTLE_MIN: 0.25, // a settle never ends closer than SPACING × this to an own unit when it can help it (no stacked figures)
    // BASH BATTLE (owner fix #2 ADDENDUM 4 + 5): ONE manual action-budget mode. One figure = one unit. Unit types are ONLY
    // cannon (+ its single gunner), archer (ranged), cavalry (rider), infantry, grenadier (ADDENDUM 20) — NO carts, NO NPC guards
    // (castles / gold are unguarded: a unit walks in, grabs gold, carries it home). HP / DAMAGE below decide how many hits each
    // takes. Each cannon has exactly ONE gunner: it fires while the gunner lives; gunner killed OR the gun
    // destroyed ⇒ silenced (no anchored middle state). cart / guard knobs kept as harmless leftovers (unreachable; no cart /
    // guard units ever spawn). Tuning (tools/treasure-sim.js gates 500): see the gate report in the round notes.
    // OWNER-FIX-2 ADDENDUM 20: GRENADIER ('grenadier') — heavy infantry: slower than foot (MOVE), fights like a rider (POWER 2 in
    // the open AND at a gate — no riderBlocked drop, no RIDER_VS_FOOT edge against it), tougher (DAMAGE % per hit below), a bit
    // pricier than foot (PRICE). Counts as infantry for the spear wall; carries CARRY.grenadier gold.
    MOVE:    { horse: 190, foot: 140, archer: 140, grenadier: 110, cannon: 23, gunner: 0, cart: 220, shield: 120, mortar: 20, skirmisher: 200 },
    JOIN:    { foot: 70, horse: 90, archer: 70, grenadier: 70, gunner: 0, cannon: 0, cart: 90, shield: 70, mortar: 0, skirmisher: 90 },
    // design21 V2 «Пика и картечь» (ADDENDUM 26, owner chose V2): spear wall from 2 foot (was 3), grenadier power 1.5 (was 2), rider edge 4 (was 3)
    POWER:   { foot: 1, archer: 1, crew: 1, guard: 1, gunner: 1, rider: 2, riderBlocked: 1.5, grenadier: 1.5, general: 1, cannon: 0, spearWall: 2, shield: 1, skirmisher: 1.5, mortar: 0 },
    RIDER_VS_FOOT: 4,   // cavalry > infantry: a rider leading an attack whose defenders are all foot adds this to its d20 total
    RIDER_VS_GRENADIER: 0, // ...and this against a grenadier main defender (heavy infantry stands up to cavalry)
    // ADDENDUM 30 SKIRMISHER: a skirmisher leading a melee adds vsEdge to its d20 when the main defender is a tank / gun (the vs list)
    SKIRMISHER: { vsEdge: 4, vs: ["shield", "cannon", "mortar", "gunner"] },
    CAP:     { open: 16, gate: 10 },
    JOIN_CAP: 6,          // V2: joiners add at most 6 of power over the own force
    // V2 RIDER_VS_SHOOTER: a rider leading a charge in the open at a gunner or a gun adds this (archers get RIDER_VS_FOOT)
    RIDER_VS_SHOOTER: 3,
    // V2 grenadier gate rule: a grenadier attacking a fort (gate / a holder inside) ignores TERRAIN.big / small.
    // owner V10 set6 «аркебузир стреляет И бьётся в рукопашке»: the grenadier is now a HYBRID firearm — the same knob also carries
    // its weapon (a MEDIUM range ~2/3 of the archer's reach + a slower reload; a bullet hits harder, see DAMAGE.grenadier). It fires
    // at units only (fireTargetOk), as a plain shot (no fort line-of-sight / cover maths), and still MELEES a foe in contact.
    GRENADIER: { ignoresFortTerrain: true, splash: { r: 60, pct: 45, edge: 0.4 },   // ADDENDUM 30: a lobbed anti-swarm splash on the grenadier's melee hit
                 range: 240, CURVE: [[0, 72], [90, 62], [160, 46], [240, 30]], min: 4, cap: 72, reload: 1, reloadMs: 5500 },
    // V2 squad cards: figures per buy (real time). «Пехота ×2» = 2 foot for PRICE_ELIXIR.foot 2 (the per-figure ladder, half the
    // taps); BC.treasure.shop rows carry it as .n; the caps bound a squad (at least one figure)
    SQUAD: { foot: 2 },
    // owner V10 set5 «деплой таким же количеством как первичный»: a player's (hand-deploy, held) reinforcement wave lands the SAME
    // count per type as the initial lineup — foot ×5, archer ×4, horse ×3, arquebusier ×2 (the troops the player maneuvers; the
    // cannon stays single, its gunners attach to one piece). The wave's cost scales with its size (per-figure rate preserved —
    // bigger, less-frequent clumps, balance-neutral). The AI (not held) keeps the squad-sized economy (SQUAD), so sims are unchanged.
    WAVE: { foot: 5, archer: 4, horse: 3, grenadier: 2 },
    BONUS:   [0, 0, 5, 8, 10, 12, 13, 14, 15, 16, 17, 17, 18, 19, 19, 20, 20],
    // ADDENDUM 22: home = d20 bonus of a defender within homeR of its own standing General (real time only: the spawn zone holds)
    // homeFallen (design21 §3): the home bonus that survives the own General's fall (about half of home; 0 = none)
    TERRAIN: { big: 4, small: 2, camp: 2, campLate: 0, home: 3, homeR: 220, homeFallen: 2 },
    // SPEAR (design21 §3): cancelsRiderEdge — a spear wall (≥ POWER.spearWall infantry defending in the open) also cancels RIDER_VS_FOOT
    SPEAR:   { cancelsRiderEdge: true, holdBonus: 2 },   // V2 holdBonus: a defending spear wall adds this against riders
    HITS:    { div: 5, max: 4, narrow: 2 },
    // OWNER-FIX-2 ADDENDUM 20 HP MODEL: every unit has HP points; HP = the FULL HP per type (keys: horse → rider, the General →
    // camp). Damage is a % of the target's full HP per hit (DAMAGE): points = round(full × % / 100), at least 1. A unit at 0 HP is
    // a casualty (kills / bounty / score count it). The UI shows hp / full.
    HP:      { foot: 100, archer: 100, rider: 100, grenadier: 100, gunner: 100, cannon: 100, camp: 100, cart: 100, shield: 220, mortar: 70, skirmisher: 60 },
    // % of the target's full HP one hit takes, per weapon and target type. melee: one fight "hit" (HITS: loserHits 1–4) — a footman
    // / archer / gunner falls to 1, a rider / grenadier / gun to 2, the General to 2 (ADDENDUM 20 judge: general 34 → 50, so a raid
    // that reaches him can fell him; the owner's cannon ¼ is unchanged). cannon: the owner's
    // fractions — a ball never kills a full-HP unit (foot −1/2, horse −1/3, archer −1/2, General −1/4, grenadier −1/4).
    // archer: an arrow, weaker than a ball (arrows target units only).
    // REAL-TIME PASS (ADDENDUM 22–24, tools/treasure-sim.js tune): fights now come every FIGHT.periodMs (2.5 s) and arrows every
    // 3 s, so a hit takes less: melee foot / archer / gunner 2 hits, rider / grenadier / gun 3 (a rider ≈ 3 footmen of value at
    // 3 elixir v 1); arrows foot 20 / heavy 10. The owner's cannon fractions are unchanged.
    // design21 V2 + V1's lethal melee row (the judge's rule: V2 wipes < 25 % → DAMAGE.melee foot / archer / gunner 50 → 100);
    DAMAGE:  { melee:  { foot: 100, archer: 100, gunner: 100, horse: 34, grenadier: 34, cannon: 34, general: 50, cart: 25, shield: 20, mortar: 100, skirmisher: 100 },
               cannon: { foot: 50, archer: 50, gunner: 50, horse: 34, grenadier: 25, cannon: 50, general: 25, cart: 25, shield: 34, mortar: 50, skirmisher: 70 },
               // ADDENDUM 27 B (owner): archers shoot ~3× as often as a gun, a little truer, but each arrow hurts less: 20 / 10 → 16 / 8
               archer: { foot: 16, archer: 16, gunner: 16, horse: 8, grenadier: 8, cannon: 8, general: 8, cart: 8, shield: 6, mortar: 16, skirmisher: 24 },
               // owner V10 set6: the arquebusier's bullet — harder than an arrow per hit (it reloads slower, DAMAGE.grenadier > archer), weak vs the heavy shield/monk
               grenadier: { foot: 34, archer: 34, gunner: 34, horse: 20, grenadier: 16, cannon: 16, general: 16, cart: 16, shield: 12, mortar: 34, skirmisher: 44 } },
    // OWNER-FIX-2 ADDENDUM 20 ACCURACY: CURVE = piecewise-linear [distance from the gun (tenths), hit %] (owner's anchors; the guns
    // stand at y 125, the forts on the centre line y 500 ± r, so the fort line is d ≈ 300–420 from a gun):
    //   short of the fort line ≈ 50 % · just BEYOND the forts (d ≈ 440, y ≈ 565) the sweet spot ≈ 80 % · d 560 (y ≈ 685) ≈ 30 %
    //   · the middle of the enemy half (y 750, d 625) ≈ 18 % · the enemy's own rows (d ≈ 700–760) ≈ 8–12 %. Beyond range: no shot.
    // p = clamp(round(curve(d) × lerp(AIM.mul, q) + lerp(AIM.add, q)) + mods, min, min(cap, 99)); q = the power-meter release
    // quality (ADDENDUM 16, 0..1; AIM.q when a fire input carries none). mods: cover (target inside a STANDING fort), morale, cart.
    CANNON:  { range: 760, CURVE: [[0, 50], [300, 50], [380, 66], [440, 80], [500, 62], [560, 30], [625, 18], [700, 12], [760, 8]],
               cover: -15, cart: 10, min: 3, cap: 90, reload: 2, reloadMs: 10000, guard: 0,   // real-time pass: reloadMs 10000 → 7000; V2 6000 → 10000 (rolling guns: cannon share 49 %)
               splash: { r: 90, pct: 70, edge: 0.4 },     // ADDENDUM 30 anti-blob: r 40->90, pct 50->70, with linear distance falloff (full at centre -> edge*pct at r)
               // V2 tuning round 2 (real time only; the owner's DAMAGE.cannon fractions stay for turn play): a ball takes a third of a
               // light figure, a quarter of a rider — with splash the guns did 39 % of the damage and shredded every storm short of the Camp
               dmgRt: { foot: 40, archer: 40, gunner: 34, horse: 25, grenadier: 25, shield: 20, skirmisher: 50, mortar: 50 } },
    // ARCHER ranged strike: its own curve (no sweet spot: a plain fall-off), shorter range, lower cap, reloads every own turn.
    // Fires at enemy units only (not gates / camp / forts — see fireTargetOk); arrows fly OVER forts (never blocked).
    // ADDENDUM 27 B (owner): reloadMs 5000 → 3500 (the gun's 10000 / 2.9), CURVE +5 (60/55/38/20 → 65/60/43/25), damage down (above)
    ARCHER:  { range: 360, CURVE: [[0, 65], [120, 60], [240, 43], [360, 25]], min: 5, cap: 75, reload: 1, reloadMs: 3500 },   // reloadMs 6000 → 3000; V2 5000
    // (the arquebusier / grenadier weapon knob lives on X.GRENADIER above, merged with its fort-storm + splash rule)
    // ADDENDUM 30 MORTAR («Мортира»): a stationary long-range arc weapon (self-crewed, no gunner). minRange 180 (useless up close),
    // range 500, a big AoE splash r 110 pct 70 with falloff, reloadMs 9000, an arc shot (flies over forts, never blocked). Its own
    // accuracy CURVE (a mid-far sweet spot); cap 85. dmgRt = the real-time direct-hit fractions per victim type. Anti-blob / anti-camp.
    MORTAR:  { range: 500, minRange: 180, arc: true, CURVE: [[0, 40], [180, 44], [300, 66], [420, 70], [500, 42]], min: 3, cap: 85, reloadMs: 9000,
               splash: { r: 110, pct: 70, edge: 0.4 },
               dmgRt: { foot: 40, archer: 40, gunner: 40, horse: 34, grenadier: 34, shield: 30, skirmisher: 55, mortar: 50, cannon: 50 } },
    // the power-meter release quality q ∈ [0, 1] (ADDENDUM 16): AIM.q when a fire input carries none (UI default / tests);
    // factor at q = lerp(mul[0], mul[1], q) on the curve plus lerp(add[0], add[1], q) points. q = 0.5 → ×1 + 0 (the bare curve).
    // Play-test retune: [0.7, 1.3] / ±5 left too little room for skill once a ball no longer kills outright (veteran lost to the
    // rookie); [0.5, 1.5] / ±8 makes a clean release worth ~+50 % — at the sweet spot a perfect release still stops at CANNON.cap.
    // ADDENDUM 20 judge: [0.4, 1.6] / ±10 — release quality carries the skill ladder; q = 0.5 is still the bare curve, cap 90.
    AIM:     { q: 0.5, mul: [0.4, 1.6], add: [-10, 10], aiAuto: false },   // tuning pass aiAuto false: every side's AUTOMATIC shots use AIM.q (the AI's aimed shots keep AI.aim)
    // OWNER-FIX-2 ADDENDUM 15/20 FORTS: a cannon shot whose line (gun → target point) crosses a STANDING fort / castle footprint
    // (not the fort the target stands in / is, not the one the gun stands in) hits that fort instead (always; the nearest along the
    // line): fort HP −1 (hp: small 10, castle 15 hits). At 0 the fort is RUBBLE: passable for everyone, no shelter / cover, no
    // terrain bonus; its gold and owner stay. shelter = % of the cannon damage a unit inside a standing fort takes. targetBonus =
    // hit % added when a fort itself is the target (a big target). blockOwn: own forts block too (false: only the others').
    // block: false switches line-of-sight blocking off altogether (for comparison runs). ADDENDUM 20 judge: shelter 50 → 75 — at
    // 50 most balls hit sheltered gate holders for little (cannon share 18 %); 75 still cuts a ball by a quarter (share ≈ 21 %).
    // captureMs (design21 §3, real time): a fort changes owner only after this long with the capturer's units inside and no living
    // enemy unit inside (events captureStart / capturing / captureStop, state isl.cap = { side, t0 }); 0 = instant (the old rule)
    // wear (owner, after Stage B; real time only): forts are only captured and WORN DOWN — every melee engagement that starts
    // within the fort's r + wear.r adds 1 (a gate storm on the fort: stormW); at small / big the fort falls to RUBBLE (passable, no
    // capture, no shelter, no fort points) and the side that landed the last one scores pts (small / big). Cannon fort hits keep
    // their own hp above. gapMs = an attacker fighting the same foe again within it is the same engagement (no new wear).
    // on: false = no wear (the forts stand unless cannons break them)
    FORTS:   { hp: { big: 11, small: 5 }, shelter: 75, targetBonus: 10, blockOwn: true, block: true, captureMs: 3000,   // owner V10: forts fall faster (15/10 → 8/5); castle nudged back up (8 → 11) — it fell too fast
               wear: { on: true, small: 8, big: 15, stormW: 1.5, r: 40, gapMs: 3000, pts: { small: 5, big: 10 } } },   // owner V10: wear halved too (15/30 → 8/15)
    GUNNER:  { dx: 0, dy: -50, per: 1 }, // one gunner per cannon, standing one tile row BEHIND the gun (toward the own edge; ADDENDUM 13/17)
    CARRY:   { foot: 1, rider: 2, archer: 0, grenadier: 1, cart: 6 }, // archers are ranged support: they carry no gold
    // BASH BATTLE manual per-turn ACTION BUDGET (the only control scheme). fire: at most one shot per cannon and per archer
    // (already enforced by reload / firedRound). move: at most this many DISTINCT units of each type may be (re)ordered to a new
    // spot / attack this turn. Cannons never move in this mode. Buying, firing, re-crewing and 'stop' do not spend the move budget.
    // ADDENDUM 20 judge: horse 1 → 2 — with one rider order a turn cavalry arrived one at a time and simple only-buyers beat the
    // veteran; two make raids and carrier interceptions work (only-buyers ≈ 35 %, the General can now be reached).
    // OWNER-FIX-2 ADDENDUM 21: every unit acts every turn (auto-march or its order) — enabled: false switches the budget off (the
    // knob is kept; enabled: true restores the per-turn move caps for isolated rule tests / comparison runs).
    BUDGET:  { enabled: false, move: { horse: 2, foot: 2, archer: 1, grenadier: 1 }, fire: { cannon: 1, archer: 1 } },
    // OWNER-FIX-2 ADDENDUM 21 LANES: the x of each lane (Clash-Royale style). A unit's lane (u.wing) comes from the x it is placed
    // at: x < 200 → 'L', x > 400 → 'R', else 'C' (laneOf). Idle units march up their lane: L / R → the small fort on that side, C →
    // the castle, then the enemy Camp (after the General's fall: the nearest enemy troop).
    LANES:   { L: 100, C: 300, R: 500 },
    // ADDENDUM 30 anti-blob warn: rs.clump[side] = true for a tick when ≥ n own mobile figures sit within r of one of them AND
    // that cluster is inside an enemy cannon / mortar's range (the UI reads it to warn «свалка!»; the engine only sets the flag)
    CLUMP:   { r: 70, n: 6 },
    // ADDENDUM 21 HOLD: a move order to empty ground holds the spot this many own turns after arrival, then the unit marches on
    HOLD:    { turns: 4, ms: 8000, stayMs: 60000, engage: 160 },   // ADDENDUM 27 A4: stayMs = the hold of a «займите …» move order ({ stay: true }). owner V10 set5: engage = radius a HELD unit that reached its hold point acquires & steps to a foe (leashed to the post → never a lane-march)
    // OWNER-FIX-2 ADDENDUM 22 — REAL TIME (Supercell-style): apply(rs, { kind: 'tick', ms }) advances the battle in fixed
    // TIME.stepMs sub-steps (both sides act every step; which side resolves first is a seeded coin per step). SPEED = field units per SECOND
    // (field 600 × 1000, tile 50): the cavalry fastest, foot = archers, grenadiers slower, cannons slowest — first mid-field contact
    // ≈ 9–11 s after the start. TIME: clockMs = the 5:00 match clock the sims play (the UI calls timeUp itself), capMs = the
    // battle-time safety cap (scored by points, reason 'limit'), roundMs = battle time per "round" for the round-based stats /
    // knobs (TURNS.sudden …), previewMs = the travel time reach() / preview() count as "reachable".
    // Real-time pass (owner: "foot slower, cavalry faster, grenadiers a bit slower than foot, archers like foot"): foot 36 u/s
    // (0.72 tile/s), horse 58 (1.6× foot), grenadier 29 (0.8×), archer = foot, cannon 15 (0.4×); first contact ≈ 6–7 s.
    SPEED:   { horse: 58, foot: 36, archer: 36, grenadier: 26, cannon: 15, gunner: 0, cart: 58, shield: 30, mortar: 12, skirmisher: 66 },   // V2 grenadier 29 → 26
    // aimHoldMs: a held cannon / archer ({ kind:'aim', on:true } while the player aims) lets go by itself after this long
    TIME:    { stepMs: 100, clockMs: 240000, capMs: 390000, roundMs: 16000, previewMs: 3000, aimHoldMs: 4000 },   // owner V10: a 4:00 match (was 5:00) — snappier, room for manoeuvre/economy; cap = clock + 2 overtimes + a little
    // ADDENDUM 22: a melee engagement resolves every periodMs per attacker (the d20 fight; its joiners / helpers wait as long);
    // hitsMax caps the hits one fight deals to a side (HITS.max is the turn-mode cap); general = % of the General's HP one melee
    // hit takes in real time (DAMAGE.melee.general is the turn-mode value). Real-time tuning (tools/treasure-sim.js): with a
    // 1.2 s period and 4-hit fights a match was decided in ~50 s; 5 s / 2 hits / 10 % gives ~2-minute battles and comebacks.
    // Real-time pass: periodMs 5000 → 2500 / hitsMax 2 → 1 (a fight resolves in a couple of seconds, the UI rolls on-field dice each
    // period) with the smaller DAMAGE.melee above; general 10 → 25 (elixir-only armies refill evenly: a push that reaches the
    // General must be able to fell him, or every match ends on the clock)
    FIGHT:   { periodMs: 3000, hitsMax: 2, general: 50 },   // V2: 2500 / 1 / 25 → 3000 / 2 / 34; tuning round 2: 34 → 50 (two melee hits fell him: falls 15 → 21 %)
    // ADDENDUM 21 AUTO: idle-unit behaviour. aggro = extra reach (tenths) beyond MOVE + CONTACT within which an idle melee unit
    // charges the nearest enemy; shot = target values of the automatic ranged fire (cannons / archers; q = AIM.q) — value × hit
    // chance × the share of the target's HP one hit takes; fort = value of a cannon hit on an enemy-held fort (× fortHeld when
    // enemy troops shelter in it); camp = a hit on the enemy General.
    // wave (real time, the owner's live-match finding): idle melee units gather at the rally line y (from the own edge, short of the
    // fort line) and their lane advances as ONE wave once frac of its idle units stand there (≥ min(min, all)) or waitMs after the
    // first arrived; the wave walks at its slowest member's pace until span past the line. y 0 = off.
    AUTO:    { aggro: 0, engageK: 0.6, wave: { y: 360, tol: 25, frac: 0.7, min: 3, waitMs: 6000, span: 260 }, shot: { foot: 1.1, archer: 1.1, horse: 0.8, grenadier: 1.2, gunner: 1.2, cannon: 1.4, camp: 3, tower: 1.5, hq: 1.5, fort: 0.04, fortHeld: 2.5, lastGunner: 2, blocked: 0, shield: 0.9, mortar: 1.6, skirmisher: 1.3 } },   // V2 pass: fort 0.2 → 0.04 and blocked 0 (× the
    // value of an automatic shot into a line a fort blocks; was 1): a fort fell in 100 % of the matches
    // design21 JUDGE §2 — the SHARED FLANK COMMAND LAYER («Фланги»; js/treasure.js flank section, real time only). Every side has
    // three flanks = the lanes (L / C / R); each holds one command (cmds) until changed; default «Атаковать» (wave to the lane fort,
    // take it and hold). lineY / lineMin / lineMax / homeY = hold-line y (own coordinates, from the own edge); leash = how far a
    // holding unit chases from its post; reserveBack / shooterBack = horse / archer posts behind the row; screen = the 1-tile
    // engage zone of a holding row; pace = wave pacing (a flank member never walks more than this ahead of its wave's rear);
    // reach = a reserve rider's counter-charge reach. storm: horn gathering (hornMs within gatherR of the flank), riders dive
    // shooters within diveR of the objective, fort taken → afterFort. bombard: q bonus of the flank's automatic shots, guns roll
    // to sweetD of the target, archers to archerD; idleMs without a target → hold. retreat: ×speedMul home for ms, one parting
    // strike at parting per engaged unit, then hold at homeY. join: late storm cards charge in pairs at ×catchUpMul. power.r =
    // flankPower counts the units within r of the own front. ai = js/ai-treasure.js flankPlan thresholds; assist = the «Помощник»
    // (cfg.assist[side]) auto-retreat ratio and the elixir-full ms before an auto-deploy. Identical to design21 V1/V2/V3.json.
    // ADDENDUM 27 A3: + capture («Захватить форт / замок»: attack the lane fort, fight only what bars the way, (owner: then push on
    // like «Атаковать», FLANK.push — it no longer parks) once
    // taken; capture.aggro = its engage radius) and help («На помощь»: the flank's mobile figures join the neighbouring flank that
    // is losing harder; see TR.helpLane)
    FLANK:   { enabled: true, cmds: ['hold', 'attack', 'storm', 'bombard', 'retreat', 'capture', 'help'], alias: { advance: 'attack' }, default: 'attack',
               capture: { aggro: 90 },
               // push (owner, after Stage B; real time with the structures): «Атаковать» takes the lane fort and, once it has held it
               // ms (a rubble fort at once), pushes on to the lane's enemy tower / the Ставка instead of parking in the fort
               // (keep = melee figures that stay in the fort as its garrison; min = the lane needs this many more melee figures to
               // push — fewer wait for the cards; ratio = an optional flankPower ratio the lane needs, 0 / absent = none);
               // on: false = the old park-in-the-fort attack. «Штурм» that took its fort goes on to the structure too
               // (storm.afterFort 'push'); «Захватить» pushes on the same way (only «Держать» / «Отступить» stay put). Sim (n = 60 flank-only v veteran): min 3 → 26.7 % (no min:
               // 8 %, the lanes trickled into the tower guns one by one), min 4 → 17 %, + ratio 1 → 22 %
               push: { on: true, ms: 4000, keep: 1, min: 3 },
               lineY: 360, lineMin: 150, lineMax: 480, homeY: 150, leash: 100, reserveBack: 50, shooterBack: 75, screen: 50, pace: 75, reach: 120,
               storm: { hornMs: 3000, gatherR: 100, diveR: 100, afterFort: 'push', abort: 0.6, abortR: 200 }, bombard: { q: 0.4, sweetD: 440, archerD: 300, idleMs: 3000 },   // round 2: q 0.3 → 0.4 (an «Обстрел» lane fires at q 0.9, above the veteran's aimed 0.7)
               retreat: { speedMul: 1.25, ms: 4000, parting: -3, then: 'hold' }, join: { pair: 2, catchUpMul: 1.2 }, power: { r: 260 },
               // tuning pass: engage = no piecemeal charge (a flank member charges when its local power ≥ k × the target's, storm k × storm);
               // storm.abort = a charge that falls under abort × the defenders within abortR of the objective turns to hold; bombard.q 0.1 → 0.3;
               // loot = a flank member picks up a sack within r and runs down an enemy carrier within chase
               engage: { r: 110, k: 1, storm: 0.8 }, loot: { r: 150, chase: 200 },
               // tuning round 2: haul = under «Атаковать» / «Держать» / «Обстрел» a held lane fort with gold gets one loader (the flank's nearest
               // free carrier within r walks into the yard); stall = ANTI-STALL (owner: "армии стоят рядом и не бьются"): a lane with opposing
               // figures within r and no melee for ms → the stronger side charges (both after another ms); a personal attack order with no
               // progress for stuckMs is dropped; shots false = arrows / balls do not count as activity
               haul: { r: 260 }, stall: { r: 150, ms: 6000, quietMs: 4000, stuckMs: 3000, shots: false },
               // tuning pass: ret 0.55 → 0.35, hold 0.8 → 0.7, adv 1.25 → 0.9, minMelee 3 → 1, stick 0.15 → 0 (the AI's flanks attack unless clearly
               // out-powered: the side lanes, with 2 melee figures, never attacked); bombardHold 0 = a standing flank does not switch to «Обстрел»
               ai: { ret: 0.35, hold: 0.7, adv: 0.9, storm: 1.8, stormArmy: 0.8, stormLate: 0.6, minMelee: 1, bombardHold: 0,
                     every: { rookie: 7000, veteran: 4000, warlord: 2000 }, minKeepMs: 20000, rookieNoStormMs: 60000,   // owner V12 «лёгкий труднее»: rookie re-plans lanes ~1.7× more often and starts storming at ~1:00, not 2:00 (still slower than veteran)
                     // stormKeep = a storm under way goes on while the flank out-weighs the lane's defenders by this; stormGate = a
                     // flank this much stronger storms an enemy-held lane fort's gate (0 = off: sim no gain)
                     // stick = hysteresis: an attacking flank keeps attacking down to r ≥ hold + stick; holdHere = an AI hold
                     // stops at the flank's front instead of walking back to lineY (sim: both 0 / off measured best)
                     stick: 0, stormKeep: 1, stormGate: 0, holdHere: false,
                     // ADDENDUM 27 STAGE B siege / defence (js/ai-treasure.js flankPlan): siege = the lane-power ratio at which a flank that
                     // holds its lane fort storms the lane's enemy tower / the Ставка; siegeLate = the same in the last siegeLateMs of the
                     // clock, in an overtime or while behind on towers; defendR / defendPw = enemy power that close to an own structure
                     // pulls the flank home
                     siege: 1.3, siegeLate: 1, siegeLateMs: 90000, defendR: 200, defendPw: 2,
                     // round 2: player = the sim's flank-only player (flankPlan style 'player'; no personal jobs back it up): «Атаковать» everywhere,
                     // «Обстрел» whenever it stands in its own fort with a target, never «Держать» / «Отступить» / «Штурм» (measured best, n = 120)
                     // merge pass: siegeAny = the flank-only player storms on through an enemy-held lane fort to the tower when its
                     // lane out-weighs every enemy there by this ratio (FLANK.ai.player only; 0 / absent = off)
                     // owner pass: siegeMin = at least this many melee figures of the lane storm a structure (the player stormed its towers
                     // with 3 figures at 0:20 and lost them to the tower guns: flank-only 8 → 27 % with FLANK.push.min 3)
                     player: { hold: 0, adv: 0, ret: 0, bombardHold: 1, storm: 99, stormArmy: 99, stormLate: 99, siegeAny: 1.5, siegeMin: 4 } },
               assist: { autoRetreat: 0.55, autoDeployCapMs: 2000 } },
    PASSENGERS: 4,
    // two currencies: gold (looting + kill bounty) and elixir (a slow passive trickle). Order cannon > archer > rider > infantry.
    // OWNER-FIX-2 ADDENDUM 23/23b/24: the owner's ladder foot 1 · grenadier 2 · horse 3 · archer 3 · cannon 4, the same number in
    // either currency; in a REAL-TIME battle troops are bought with ELIXIR only (BUY.gold false → a gold buy is refused, why 'pay'):
    // gold only scores (points) and is taken home after the match. The turn mode (old saves / rule tests) still buys with gold.
    PRICE:   { foot: 1, grenadier: 2, horse: 3, archer: 3, cannon: 4, cart: 6, shield: 4, skirmisher: 3, mortar: 7 },
    PRICE_ELIXIR: { foot: 2, grenadier: 2, horse: 3, archer: 3, cannon: 4, cart: 6, shield: 4, skirmisher: 3, mortar: 7 },   // V2: foot 2 = the «Пехота ×2» squad (SQUAD.foot)
    BUY:     { gold: false },
    // perSec = the continuous fill in real time: 0.3 → a horse every 10 s, a cannon every 13 s; cap 8 (a full bar in ~27 s)
    // late = «Двойной эликсир» (design21 §3): the fill × mul in the last ms of the 5:00 clock (TIME.clockMs); event elixirLate once
    ELIXIR:  { start: 3, per: 1, cap: 10, P2_BONUS: 0, perSec: 0.5, late: { ms: 60000, mul: 2 } },   // owner V10: perSec 0.3 → 0.5 — units arrive noticeably more often; last 60 s of the 4:00 clock still doubles (ramp) // start 3, cap 10

    // owner V11 COMMANDER: the bottom tray is spells + special forces, not a «who is deployed» list. Each is a point-cast the engine
    // replays deterministically (no Math.random): spend elixir, set a cooldown, hit figures in r for dmg% of a cannon hit (+ optional
    // structure damage / knockback / order-stall), or a single strike (ninja — nearest foe) or a reveal (spy — the foe shows for `reveal` ms).
    // order here = tray order. dmg is % of a cannon hit; r in field units (x 0..600, y 0..1000); cdMs in real ms; names live in i18n (spell.<id>).
    SPELLS: [
      { id: 'firearrows', cost: 3, cdMs:  9000, r:  95, dmg:  65 },                        // Огненные стрелы — a volley on a cluster
      { id: 'tsunami',    cost: 5, cdMs: 14000, r: 120, dmg:  55, knock: 70 },              // Цунами — a wave that shoves figures outward
      { id: 'quake',      cost: 5, cdMs: 16000, r: 130, dmg:  45, struct: true, sdmg: 12 }, // Землетрясение — cracks the ground + nearby forts/towers
      { id: 'rain',       cost: 2, cdMs: 10000, r: 140, dmg:  12, stall: true },            // Дождь — soaks a wide area, breaks orders (stall)
      { id: 'gradostrel', cost: 4, cdMs: 11000, r:  70, dmg:  90 },                         // Градострел — a tight, heavy barrage
      { id: 'megacannon', cost: 7, cdMs: 20000, r:  90, dmg: 120, struct: true, sdmg: 30 }, // Мегапушка — the big gun: figures + structures
      { id: 'ninja',      cost: 4, cdMs: 13000, r:  44, dmg: 150, single: true },           // Ниндзя — one assassination on the nearest foe
      { id: 'spy',        cost: 2, cdMs: 15000, r:  60, reveal: 9000 },                     // Шпион — reveals the enemy's figures + doctrines
    ],

    BOUNTY:  { foot: 1, horse: 1, archer: 1, grenadier: 1, gunner: 1, guard: 1, cannon: 2, cart: 2, shield: 2, mortar: 2, skirmisher: 1 }, // gold per kill (into the purse, not banked)
    // on (owner, after Stage B): false PAUSES gold-taking in the real-time battle — the forts start empty (no load / carry / haul,
    // no FLANK.loot / FLANK.haul, no AI LOAD job, no gold-in-forts goal); the score runs on kills, forts held, razed forts, the
    // General and the towers. true = the old looting game. The turn mode (no real time) keeps its gold.
    GOLD:    { on: false, start: 3, big: 12, small: 6, P2_BONUS: 0 }, // ADDENDUM 20 judge: P2_BONUS 1 → 0 (deploy-phase P1 share 42 → 48 %)
    // type (design21 §3): per-type limit of own mobile figures on the field (a buy over it → why 'cap'); judge V1 values
    CAPS:    { units: 18, cannons: 3, type: { foot: 8, archer: 6, horse: 5, grenadier: 3, shield: 4, skirmisher: 5, mortar: 2 } },   // owner V10 set6: units 15→18 — start lineup now fields 15 mobile (4 archers + monk), keep room for 3 reinforcements; archer 5→6 so 4-archer start still leaves 2 buyable
    // ADDENDUM 20: START.grenadier = grenadiers in the starting lineup / deployment hand (0..5): the first n grenadier rows of LINEUP
    START:   { grenadier: 2 },   // owner V10 set5: TWO arquebusiers (GR-C + GR-second) in the start lineup — «деплой 2 аркебузиров»
    // OWNER-FIX-2 ADDENDUM 19: the match runs on a 5:00 wall CLOCK (the UI's; deployment not counted) — the engine ends it with
    // timeUp(rs). limit is now only a SAFETY CAP on rounds (scored by points like a time-out); overtime is gone (the castle no
    // longer decides the end). clock = the round budget tools/treasure-sim.js plays as "5 minutes": ~10 s per human turn + a
    // fast AI turn with its march / dice animations (~6–7 s) ≈ 16–17 s a round → 300 / 16.7 ≈ 18 rounds.
    TURNS:   { limit: 40, sudden: 11, overtime: 0, firstMove: 1, clock: 18 }, // firstMove: p1's round-1 walk factor (first-move tempo)
    // ADDENDUM 19: the General's fall (Camp HP 0) is NOT defeat. rout: that side writes off ceil(remaining units / rout) of its
    // units at once — the rearmost first (nearest its own Camp; a cannon goes with its gunner), never all; the rest fight on with
    // MORALE broken for the rest of the match: fight = added to that side's d20 total in every fight (attacking or defending),
    // shot = added to the hit chance (percentage points) of its cannons and archers. Its Camp can no longer be attacked or shot.
    // ms (design21 §3): the broken morale lasts ms of battle time after the fall, then «Знамя поднято!» (event banner); 0 = for good
    MORALE:  { rout: 8, fight: -1, shot: -8, ms: 30000 },   // V2: rout 8, fight −1, shot −8
    // ADDENDUM 19: the winner at time-out (or at the round cap) by POINTS = banked gold × gold + enemy figures killed × kill +
    // general if this side felled the enemy General. Tie → more kills, then a draw. All enemy troops destroyed → immediate win.
    // fort (design21 §3, the owner must confirm): points per standing fort a side holds at the whistle (real time; small / castle);
    // fort: 0 (or null) switches it off
    SCORE:   { gold: 1, kill: 1, general: 10, fort: { small: 5, big: 8 } },   // owner V10: не умножай смерти на 2 — одна смерть = одно очко
    // ADDENDUM 18: the DEPLOYMENT phase (cfg.deployPhase). The zone = the own tile rows 1..rows (p1 y ≤ rows × cell, p2 mirrored);
    // cells are cell × cell with centres x = 50k (k 1..11; the art's tile pattern is shifted to match) and y = 25 / 75 / 125.
    // seconds = the UI countdown. One unit per cell; the General's cell (CAMP) is taken.
    // ADDENDUM 27 A2: rows 3 → 4 (the zone's top edge one row up: y ≤ 200; live card drops use the same zone)
    DEPLOY:  { cell: 50, rows: 4, seconds: 30 },
    // p1 rows; p2 = the same rows with y mirrored (treasureLineup). OWNER-FIX-2 ADDENDUM 17/18: a CHESS formation on the faint
    // 50 × 50 tile grid (tile centres x = 50k, y = 25 / 75 / 125 counted from the own edge):
    //   row 1 (y = 25, the edge row): horses 100 · 200 | the General (the Camp, x 300) | 400 · 500 (symmetric);
    //   row 2 (y = 75): gunner 50 · archers 150 · 250 · 350 · 450 · gunner 550 (each gunner straight behind its gun, GUNNER.dy);
    //   row 3 (y = 125): cannon 50 · infantry 150 · 250 · 350 · 450 · cannon 550 (archers and infantry share columns, the
    //          horses stand in the gaps: a checkered look).
    // design21 V2 LINEUP (ADDENDUM 26): row 1 horses 100 · 200 | General 300 | 500; row 2 gunner 50 · archers 150 · 300 · 450 ·
    // gunner 550; row 3 cannon 50 · foot 150 · 200 · 250 · grenadier 350 · foot 400 · 450 · cannon 550. NET per side: 2 cannons
    // (1 gunner each) + 3 archers + 3 riders + 5 foot (the pike line) + START.grenadier 1 = 16 figures (+ the General); 12 mobile.
    LINEUP:  [
      { key: 'CN-L', type: 'cannon', wing: 'L', slot: 'B1', x: 50,  y: 125, hp: 2, gunners: ['G-L'] },
      { key: 'G-L',  type: 'gunner', wing: 'L', slot: 'P6', x: 50,  y: 75,  hp: 1, cannon: 'CN-L' },
      { key: 'CN-R', type: 'cannon', wing: 'R', slot: 'B2', x: 550, y: 125, hp: 2, gunners: ['G-R'] },
      { key: 'G-R',  type: 'gunner', wing: 'R', slot: 'P7', x: 550, y: 75,  hp: 1, cannon: 'CN-R' },
      { key: 'A-L',  type: 'archer', wing: 'L', slot: 'R1', x: 150, y: 75,  hp: 1 },
      { key: 'A-CL', type: 'archer', wing: 'C', slot: 'R3', x: 300, y: 75,  hp: 1 },
      { key: 'A-R',  type: 'archer', wing: 'R', slot: 'R2', x: 450, y: 75,  hp: 1 },
      { key: 'A-C2', type: 'archer', wing: 'C', slot: 'R4', x: 250, y: 75,  hp: 1 },   // owner V10 set6: 4th archer («4 лучника»)
      // owner V10 set6: the WARRIOR MONK («боевой монах») — a reskin of the shield tank (HP 220, staff/beads art), one per side, front line
      { key: 'MK-C', type: 'shield',  wing: 'C', slot: 'MK1', x: 350, y: 75, hp: 1, monk: true },
      { key: 'H-L',  type: 'horse',  wing: 'L', slot: 'N1', x: 100, y: 25,  hp: 2 },
      { key: 'H-CL', type: 'horse',  wing: 'C', slot: 'Q',  x: 200, y: 25,  hp: 2 },
      { key: 'H-R',  type: 'horse',  wing: 'R', slot: 'N2', x: 500, y: 25,  hp: 2 },
      { key: 'F-L',  type: 'foot',   wing: 'L', slot: 'P1', x: 150, y: 125, hp: 1 },
      { key: 'F-CL', type: 'foot',   wing: 'C', slot: 'P2', x: 200, y: 125, hp: 1 },
      { key: 'F-C',  type: 'foot',   wing: 'C', slot: 'P3', x: 250, y: 125, hp: 1 },
      { key: 'F-CR', type: 'foot',   wing: 'C', slot: 'P4', x: 400, y: 125, hp: 1 },
      { key: 'F-R',  type: 'foot',   wing: 'R', slot: 'P5', x: 450, y: 125, hp: 1 },
      // grenadiers: the first START.grenadier of these rows, in this order (hp in LINEUP is ignored since the HP model)
      { key: 'GR-C',  type: 'grenadier', wing: 'C', slot: 'E3', x: 350, y: 125, hp: 1 },
      { key: 'GR-L',  type: 'grenadier', wing: 'C', slot: 'P8', x: 300, y: 125, hp: 1 },
      { key: 'GR-LL', type: 'grenadier', wing: 'L', slot: 'E4', x: 100, y: 125, hp: 1 },
      { key: 'GR-RR', type: 'grenadier', wing: 'R', slot: 'E5', x: 500, y: 125, hp: 1 }
    ],
    // art keys (assets/cut/<key>.webp) per culture; armies map to a culture. Riders: JP horse riders, IN elephant riders.
    // ADDENDUM 20 grenadier: the heaviest-looking existing cutout per army (re-used art, taken OUT of the foot list so a grenadier
    // reads differently from a footman): jp the dark armoured samurai, in the brute, cn the rook (tower) figure.
    CULTURE: { tokugawa: 'jp', maurya: 'in', china: 'cn' },
    // ADDENDUM 30: placeholder sprite keys for the three new types per army — the ART agent draws these (shield / mortar / skirmisher ×3)
    ART: {
      jp: { foot: ['jp-ashigaru', 'jp-young-samurai', 'jp-ronin-kenshin'], rider: ['jp-rider', 'jp-cavalry-shingen'],
            archer: ['jp-archer'], gunner: ['jp-ashigaru'], grenadier: ['jp-dark-samurai'], cannon: 'cannon', mount: 'horse',
            shield: ['jp-shield'], mortar: 'jp-mortar', skirmisher: ['jp-skirmisher'] },
      in: { foot: ['in-warrior', 'in-spear-maiden', 'in-mace-warrior'], rider: ['in-elephant-rider'],
            archer: ['in-archer'], gunner: ['in-warrior'], grenadier: ['in-brute'], cannon: 'cannon', mount: 'elephant',
            shield: ['in-shield'], mortar: 'in-mortar', skirmisher: ['in-skirmisher'] },
      cn: { foot: ['china-pawn', 'china-bishop', 'china-queen'], rider: ['china-knight'],
            archer: ['china-bishop'], gunner: ['china-pawn'], grenadier: ['china-rook'], cannon: 'cannon', mount: 'horse',
            shield: ['china-shield'], mortar: 'china-mortar', skirmisher: ['china-skirmisher'] }
    },
    // shared castles / gold piles, p1-facing values; gates / yards keyed by the side they face. UNGUARDED (guards 0 everywhere):
    // a unit walks into an unowned castle and takes it; gold loads from GOLD.big / GOLD.small; TERRAIN.big / small applies only
    // when an enemy unit stands and defends inside.
    ISLANDS: [
      { id: 'big', x: 300, y: 500, r: 80, size: 'big',   guards: 0, gate: [300, 410], yard: [300, 460], flank: [[180, 500], [420, 500]] },
      { id: 'w',   x: 90,  y: 500, r: 55, size: 'small', guards: 0, gate: [90, 435],  yard: [90, 455],  flank: [[15, 500], [180, 500]] },
      { id: 'e',   x: 510, y: 500, r: 55, size: 'small', guards: 0, gate: [510, 435], yard: [510, 455], flank: [[420, 500], [585, 500]] }
    ],
    CAMP:    { x: 300, y: 25 },   // the General's spot (he stands in the Ставка, STRUCT.hq; real time) — turn mode: the old Camp
    // ADDENDUM 27 STAGE B — the Ставка and the cannon towers (real time only; the turn mode keeps the old Camp). Own coordinates
    // (p2 mirrored in y). hq = the General's headquarters at the back centre (a palisade ring), towers L / R = the back corners,
    // each with a gun. They take the back-row cells (300, 25), (50, 25), (550, 25) out of the deploy zone (the General's cell
    // was already taken), so a 4-row zone keeps 41 of 44 cells. hp = structural HP; generalAt = the share of the Ставка's HP
    // at which the General inside falls (his HP bar runs from 100 % at a full Ставка to 0 at that share; the fall is NOT
    // defeat). dmg = HP a strike takes: melee per attacker type every FIGHT.periodMs (the grenadier is the wall-breaker),
    // cannon per ball (archers never hurt structures). gun = the tower's cannon: range from the tower centre, reloadMs, a flat
    // hit %, damage = CANNON.dmgRt / DAMAGE.cannon × pct %, splash like CANNON.splash. ot = the overtimes after an even 5:00
    // (B2): ms each, elixir mul per overtime. targetBonus = hit % a cannon adds against a structure (a big target).
    // HQ FIX (owner, after a browser match lost at 2:59 to ONE elephant rider with both towers standing): hq.shield = the Ставка
    // takes no damage while BOTH of its towers stand («башни прикрывают Ставку»; the AI / flank storms go for a tower first);
    // threat = an enemy figure within a structure's r + threat of its centre is "at" it: the towers shoot such a figure first,
    // up to gun.cover away (both corner towers cover the whole palisade), the defenders answer it (defend: melee figures on
    // «Держать» / «Отступить» / «Обстрел» or at home — own y ≤ FLANK.homeY + home — within reach); general = the General fights
    // from inside his palisade: every periodMs a hit % roll on the nearest enemy within hq.r + r, pct % of a melee hit
    // V9 (ADDENDUM 29 §3): hq.gun = the Ставка's own cannon (V9 only) — the tower gun (STRUCT.gun) with these keys overriding it
    // ADDENDUM 30 (QA): the tower→Ставка kill path was too fast (HQ fell ~75 %, OT almost never) — hq.hp 300 → 380 so a breach takes
    // longer and more good games reach 5:00 / the overtimes (no stalemate: the forts still wear, the clock still decides)
    STRUCT:  { hq: { x: 300, y: 25, r: 40, hp: 460, generalAt: 0.5, shield: true, gun: { range: 200, cover: 0, reloadMs: 5000, hit: 60 } }, threat: 90,
               general: { r: 60, periodMs: 2500, hit: 60, pct: 50 }, defend: { reach: 300, home: 60 },
               // merge pass (sim): tower hp 140 → 110 (a tower fell in 59 % of 5:00s, the overtime came in 43–50 %), gun range
               // 230 → 270 (the corner towers now also cover the Ставка at the back centre, 250 away — it fell to raids in 16 %)
               tower: { L: { x: 50, y: 25 }, R: { x: 550, y: 25 }, r: 30, hp: 185 },   // ADDENDUM 30 (QA): 110 → 185 (slower tower→HQ path)
               gun: { range: 270, cover: 400, reloadMs: 4000, hit: 65, pct: 100, splash: { r: 35, pct: 50 } },
               // ADDENDUM 30 (QA): the grenadier wall-breaker 24 → 18 and the cannon 20 → 16 — the breach is slower, so OT is reachable
               dmg: { melee: { foot: 8, archer: 4, horse: 8, grenadier: 14, gunner: 4, shield: 7, skirmisher: 7 }, cannon: 12 },
               targetBonus: 10, ot: { ms: 60000, mul: [2, 3] } },
    // OWNER-FIX-2 ADDENDUM 29 — V9 «Экономика и командование» (real time only; js/treasure.js V9 section). on = the default of
    // cfg.v9 (a match created with cfg.v9 false plays the V8 rules: elixir buys, no areas / fog). The owner's HYBRID economy
    // (after ADDENDUM 29): ELIXIR fills exactly as before V9 (rs.elixir) and auto-spawns the regular troops at PRICE_ELIXIR;
    // GOLD rs.res[side].gold (res.start, capped at res.cap) per SECOND from the village / rice field held (income.village /
    // .rice) and each standing central fort / the castle (income.fort), plus kill = gold to the killer by victim type and the
    // capture bonuses (capture = a fort, area = a village / rice field). Gold buys the specials (COST gold) and — no special to
    // save for, or at gold.extraAt — EXTRA regulars at gold.pay. The ×2 last minute (ELIXIR.late) and the overtimes
    // (STRUCT.ot.mul) multiply the continuous income. COST (below) = the price of one purchase in ONE resource.
    // areas (own coordinates, p2 mirrored in y AND x: the village is on each side's RIGHT): y = the band mid-way between the
    // back structures and the fort line (clear of the deploy zone y ≤ 200 and of the fort detour rings y ≥ 400); forest at x,
    // village at 300 + dx, rice field at 300 − dx; r = radius. spawnY = the fallback spawn row (own y) of a type with no
    // spawn point; group = merged-group formation (back = the General's slot behind the centre, gap = the slot spacing,
    // cohesion = a member farther than this from its group's centre walks back to it). ai = js/ai-treasure.js V9 thresholds.
    // Tuning (tools/treasure-sim.js, the "v9" rows, hybrid): ~1 reinforcement per 6 s per side, about a quarter of them paid
    // in gold (~60 gold a side a match: locations ~35 %, kills ~20 %, captures ~25 %). Gold pay = twice the elixir price: at
    // foot 3 the «extras only» plan beat every special (warlord v veteran 83 %); grenadiers stay the weak special (a warlord
    // on grenadiers only: 38 %), cannons the strong one (gold.warlord 'cannon': 66 %). Early kill gold at 0.25–0.8 snowballed
    // (the Ставка fell in 100 % at ~3:30). hq.gun (STRUCT) is
    // 200 / cover 0 so the Ставка guards its centre but not the towers (at 250 it shot every tower attacker).
    // ai (js/ai-treasure.js v9Plan — the skill ladder now lives in the V9 decisions; tools/treasure-sim.js, 20+ seeds per seat,
    // deploy start): captureR / jobs = area jobs (warlord 2 jobs lost ground: 1); rookieRetakeMs = the rookie walks back into its (hybrid: 25 s → 45 s, veteran v rookie 62 → 68 %)
    // lost village / rice field only this late; steal = the veteran+ raids the enemy's village / rice field when ≤ guards visible
    // enemies stand within r of it (no raids: veteran v rookie 70 → 56 %); spawn = where the veteran+ moves its melee spawn points
    // ('strong' = the lane it is winning: +10 points v the rookie; 'defend' = the same, but a threatened own structure first —
    // defend.r / pw); counter = the counter toggles (a blanket «only riders» / «no cannons» lost 10–25 points: they only fire on
    // a clear enemy mix); group = the merged group (min / max figures of types; formR / joinR; storm[level] = power over the
    // visible defenders to storm, stormLate in the last lateMs; abort; defR / nearR; gather / gatherR; compact; edge / edgeK = the
    // warlord storms sooner with its army edge× the enemy's; homeR / homePw = a warlord group runs home) — a merge on auto, or a
    // group parked at a fort, cost the veteran ~20 points (a group walks at its slowest member's pace: no grenadiers in it);
    // ambush = one spearman hidden in the own forest; gold[level] = the gold plan ('cannon' = grenadiers paused, the gold goes
    // to cannons; 'extra' / 'gren' for the sim). dbg = sim ablations only (noMerge / noToggle / noArea / noAmbush / gold /
    // noMoves / spawn).
    V9:      { on: true,
               // ADDENDUM 30: up to this many auto-reinforcement purchases per side per step (a ~1.6× faster wave); lanesMax = the
               // spawn lanes a type may hold (a 2nd dropGroup of a type adds a lane; spawns round-robin them), dropSpread = the
               // group-drop formation-radius multiplier (a line spreads wider, not single-file)
               spawnPerStep: 2, lanesMax: 3, dropSpread: 1.5,
               // owner feedback (after ADDENDUM 29): the HYBRID economy — elixir (ELIXIR, as before V9) auto-spawns the regular
               // troops at PRICE_ELIXIR; GOLD (start / cap) from the locations held per second (village, rice field, forts, the
               // castle), kills (by victim) and capture bonuses (fort small / big, area = a village / rice field) buys the special
               // troops (COST gold) and, with no special to save for or at gold.extraAt, EXTRA regulars at gold.pay
               res: { start: { gold: 2 }, cap: 40 },
               // ADDENDUM 30 (QA): the gold curve was too flat (specials barely appeared) — a small start purse + income bump (village /
               // rice 0.05 → 0.07, forts up) so a player reliably fields the gold specials (grenadier / cannon / mortar) by mid-game
               income: { base: { gold: 0 }, village: 0.07, rice: 0.07, fort: { small: 0.04, big: 0.06 },
                         kill: { foot: 0.2, archer: 0.2, gunner: 0.2, horse: 0.35, grenadier: 0.35, cannon: 0.5, shield: 0.35, skirmisher: 0.35, mortar: 0.5 }, capture: { small: 1, big: 2 }, area: 1 },
               gold: { pay: { foot: 4, archer: 6, horse: 6, shield: 6, skirmisher: 5 }, extraAt: 16 },   // ADDENDUM 30 (QA): extraAt 30 → 16 (leftover gold funds extra troops)
               areas: { y: 280, forest: { x: 300, r: 60 }, village: { dx: 180, r: 50 }, rice: { dx: 180, r: 50 }, captureMs: 3000 },
               spawnY: 175,
               group: { back: 45, gap: 55, cohesion: 140 },
               ai: { captureR: 260, jobs: { rookie: 1, veteran: 1, warlord: 1 }, groupsMax: 2,
                     rookieRetakeMs: 30000, steal: { r: 140, guards: 1 }, ambush: { veteran: 1, warlord: 1 }, spawn: { veteran: 'strong', warlord: 'defend' }, defend: { r: 240, pw: 2 },
                     counter: { riders: 4, foot: 7, heavy: 5, cannons: 2, blob: 4, skirm: 3, guns: 1 }, gold: { warlord: 'cannon' },
                     group: { min: 4, max: 6, types: ['foot', 'horse'], formR: 260, joinR: 180, storm: { veteran: 1.3, warlord: 1.2 }, stormLate: 0.9, lateMs: 60000,
                              abort: 0.5, defR: 260, nearR: 200, edge: 1.25, edgeK: 0.8, homeR: 220, homePw: 2 } } },
    // V9 hybrid: the regular troops at their pre-V9 elixir price (foot = the SQUAD.foot squad), the specials for gold only
    // ADDENDUM 30: shield (tank) + skirmisher (fast flanker) are regulars bought with elixir; mortar is a gold special like the cannon
    COST:    { foot: { res: 'elixir', n: 2 }, archer: { res: 'elixir', n: 3 }, horse: { res: 'elixir', n: 3 },
               shield: { res: 'elixir', n: 4 }, skirmisher: { res: 'elixir', n: 3 },
               grenadier: { res: 'gold', n: 6 }, cannon: { res: 'gold', n: 8 }, mortar: { res: 'gold', n: 7 } },
    // a bought figure stands at home (inside FIELD.band) on the first spot clear of the own figures by SPACING: at the start the
    // three tile rows at the own edge are full, so first the two back corners, then the gaps just ahead of row 3, then the
    // front flanks; a bought cannon takes a flank emplacement of row 3 first
    SPAWN:   [[20, 20], [580, 20], [100, 160], [500, 160], [200, 160], [400, 160], [300, 160], [20, 160], [580, 160]],
    EMPLACE: [[50, 125], [550, 125], [300, 160]],
    // ADDENDUM 30: shield front rows, mortar back emplacements (E6, E7), skirmisher flanks (unique slot ids so hero tracking never collides)
    SLOTS:   { grenadier: ['P3', 'P8', 'E3', 'E4', 'E5'], foot: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'], horse: ['N1', 'N2', 'Q', 'N3', 'N4'], archer: ['R1', 'R2', 'R3', 'R4'], cannon: ['B1', 'B2'], gunner: ['P6', 'P7', 'P8'], shield: ['SH1', 'SH2', 'SH3', 'SH4'], mortar: ['E6', 'E7'], skirmisher: ['SK1', 'SK2', 'SK3', 'SK4', 'SK5'] },
    // the AI (js/ai-treasure.js): the level table; BRAIN = the weights tools/treasure-sim.js tuned
    // ADDENDUM 19 retune (tools/treasure-sim.js): warlord noise 0 → 0.1 — with no jitter every warlord unit picks the very same
    // objective and the army clumps; a little spread wins more (warlord v rookie 67 → 82 %, v veteran 37 → 51 % at 60 seeds)
    AI:      { noise: { rookie: 0.22, veteran: 0.2, warlord: 0.15 }, attackP: { rookie: 0, veteran: 0.55, warlord: 0.45 },
               fireP: { rookie: 0.85, veteran: 1, warlord: 1 }, carrierRisk: { rookie: 0.7, veteran: 0.4, warlord: 0.3 },   // owner V12 «лёгкий труднее»: tighter objective pick, fires more of its shots, guards gold carriers better (all still below veteran)
               // ADDENDUM 20 play-tests: the march on the enemy Camp (assault posture from round 8 / 11) lost games — with the action
               // budget (2 foot + 1 rider + 1 archer + 1 grenadier move a turn) the army arrives piecemeal and feeds kills; the AIs now
               // hold the fort line (99 = never by the clock) and only gamble on the Camp when desperate (BRAIN.despRounds)
               seqTop: { rookie: 0, veteran: 0, warlord: 3 }, assaultRound: { rookie: 99, veteran: 99, warlord: 99 },
               // ADDENDUM 20: the power-meter release quality q each level draws per shot: uniform in [lo, hi] (0..1)
               aim: { rookie: [0.5, 0.85], veteran: [0.5, 0.9], warlord: [0.85, 1] },
               // ADDENDUM 22: the AI thinks every think[level] ms of battle time (reaction speed is part of the ladder)
               // real-time ladder pass: rookie 1500 → 2000 (slower reactions), aim rookie [0, 0.3] → [0.45, 0.8] (its weakness is in decisions, not in a broken aim)
               think: { rookie: 1500, veteran: 1000, warlord: 800 },   // owner V12 «лёгкий труднее»: faster rookie reactions (still slower than veteran 1000)
               // round 2: aimHold = the AI holds a weapon that reloads before its next plan and fires it aimed (AI.aim) — before, ~99 % of AI
               // shots were automatic at AIM.q (the aim ladder was dead); the rookie fires on automatic like a newcomer
               aimHold: { rookie: 0, veteran: 1, warlord: 1 },
               // ADDENDUM 20 judge (the "race" set, tools/treasure-sim.js fun / gates 400–800): overrides of the js/ai-treasure.js
               // brain weights. heavyBuy 3 → 1 + grenadier price 4: grenadiers a real buy choice; elixirKeep.veteran 4 → 0: no idle
               // elixir; assaultValue 99 → 1.3: a side whose army is worth 1.3× the foe's pushes for the Camp (anti-snowball, closer
               // scores, comebacks); fortShot 0.12 → 0.2: forts get chipped (≥ 0.22 exposes a same-turn fort double-target reject).
               // real-time pass: assaultValue 1.3 → 1.15 and assaultMs 150 → 90 s (pushes for the Camp happen); fortShot 0.2 → 0.08 (guns pounded walls instead of men: cannon share 8 % → ~20 %); rookieStop = the
               // chance a rookie skips its buy wish in a plan
               // tuning pass: heavyBuyRt 0 (real time; turn mode keeps heavyBuy 1), grenKeep 2 → 1, grenNeedRt 4 (real time: a grenadier only when out-muscled 4:1; it was bought in every match),
               // swarmFoot 8, capFallback without the grenadier
               BRAIN: { heavyBuy: 1, heavyBuyRt: 0, grenKeep: 1, grenNeedRt: 4, swarmFoot: 8, capFallback: ['horse', 'archer', 'foot'], elixirKeep: { veteran: 0 }, assaultValue: 1.05, assaultMs: 90000, fortShot: 0.08, rookieStop: 0.1, rookieWin: 0.42,
                       rookieBuy: { foot: 1, horse: 3, archer: 0.5, grenadier: 2, cannon: 0.5 } } },   // owner V12 «лёгкий труднее»: rookie strikes at a lower win-chance (0.42 vs the 0.5 default) and fields the cannon more often
    UI:      { tokenPx: { foot: 44, horse: 52, archer: 44, grenadier: 48, cannon: 40, gunner: 40, camp: 64, gate: 36, shield: 48, mortar: 42, skirmisher: 44 }, hitPx: 48, dragPx: 8, dblMs: 300,
               holdMs: 200, pull: [20, 110], aimRange: [100, 666], aimDeg: 70, snap: 50, marchMs: 1200, aiMaxMs: 2500,
               idleHintMs: 5000, idleEveryMs: 7000, ghostTurns: 1, bubblesPerSideTurn: 1 }
  };
  /** the Treasure lineup of one side: LINEUP rows with ids side + ':' + key, y mirrored for p2 (fresh objects) */
  function treasureLineup(side) {
    var ng = TREASURE_V8.START && TREASURE_V8.START.grenadier != null ? TREASURE_V8.START.grenadier : 2, gi = 0;
    return TREASURE_V8.LINEUP.filter(function (r) { return r.type !== 'grenadier' || gi++ < ng; }).map(function (r) {
      const o = Object.assign({}, r);
      o.id = side + ':' + r.key; o.side = side;
      if (r.gunners) o.gunners = r.gunners.map(function (g) { return side + ':' + g; });
      if (r.cannon) o.cannon = side + ':' + r.cannon;
      if (side === 'p2') o.y = TREASURE_V8.FIELD.h - r.y;
      return o;
    });
  }
  /** V2 class skills (§7): once per match per side per class. passive = applied by the engine on defence. */
  const SKILLS_V2 = {
    P: { id:'spear', passive:true, name:{ en:'Spear wall', ru:'Стена копий' }, desc:{ en:'Defence +2 when a friendly pawn stands next to it (once, automatic)', ru:'Защита +2, если рядом своя пешка (один раз, сама)' } },
    N: { id:'charge', name:{ en:'Charge', ru:'Наскок' }, desc:{ en:'+1 damage on a landed blow after leaping over a piece', ru:'+1 урона при попадании, если прыгнул через фигуру' } },
    B: { id:'volley', name:{ en:'Volley', ru:'Залп' }, desc:{ en:'Strike from range without moving in · no backfire', ru:'Удар издали, не входя на клетку · без отпора' } },
    R: { id:'ram', name:{ en:'Ram', ru:'Таран' }, desc:{ en:'Damage ×2', ru:'Урон ×2' } },
    K: { id:'banner', name:{ en:'Banner', ru:'Знамя' }, desc:{ en:'Friends next to the King: defence +1 until your next turn', ru:'Свои рядом с королём: защита +1 до вашего хода' } }
  };
  /** V2 breakdown line labels by kind (odds().atk.lines / def.lines): EN in the engine, both languages here (i18n v2.line.*) */
  const LINES_V2 = {
    rank: { en:'Rank', ru:'Ранг' }, gift: { en:'Sword', ru:'Меч' }, grit: { en:'Grit', ru:'Злость' }, wounds: { en:'Wounds', ru:'Раны' },
    fame: { en:'Bounty', ru:'Награда' }, cornered: { en:'Cornered', ru:'Король в западне' }, def: { en:'DEF', ru:'Защита' },
    pips: { en:'Armour', ru:'Броня' }, stand: { en:'Last stand', ru:'Последний рубеж' }, banner: { en:'Banner', ru:'Знамя' },
    spear: { en:'Spear wall', ru:'Стена копий' }, cap: { en:'Cap', ru:'Предел' }, exposed: { en:'Exposed', ru:'Открыт' },
    npc: { en:'Wild', ru:'Дикий удар' }
  };

  // ===================== V3 rules data (docs/V3.md §2) =====================
  /** grandmaster-standard piece values; a promoted pawn counts as what it became (its cls is 'Q') */
  const MATERIAL = { P:1, N:3, B:3, R:5, Q:9, K:0 };
  const DUEL_PRIZE = 5, MATCH_MS = 300000, ROUND_CAP_V3 = 60;
  const ELIXIR = { max:5, cost:5, start:{ p1:2, p2:0 }, perTurn:1, onLoss:1, power:1 };
  const POWER_MOD = 1, SPECIAL_MOD = 3;
  /** perk vocabulary (C §1.2): dmg = +1 ❤ on HIT (and King CRIT) · crit = natural 17–20 is a CRIT · safe = a CLASH hurts only them */
  const PERKS = {
    dmg:  { dmg:1,       fx:{ en:'+15% to hit · +1 ❤ damage', ru:'+15% к удару · +1 ❤ урона' } },
    crit: { critFrom:17, fx:{ en:'+15% to hit · K.O. on 17–20', ru:'+15% к удару · сражает на 17–20' } },
    safe: { safeClash:true, fx:{ en:'+15% to hit · Clash only hurts them', ru:'+15% к удару · в размене ранен только враг' } }
  };
  /** V4 (§0.2 R7): one special effect for every army and class (V3 perks are ignored under tier v4) */
  const SP_FX4 = { en:'+3 to your die · +1 ❤ · no backfire', ru:'+3 к броску · +1 ❤ · без отпора' };
  function sp(id, perk, en, ru, fen, fru) { return { id, perk, name:{ en, ru }, flavour:{ en:fen || '', ru:fru || '' } }; }
  /** SPECIALS[army][cls]: one per class per army (V3 Appendix C.1). Perks by class: K safe · Q dmg · N crit · B dmg · R dmg · P dmg.
   *  finalize() adds aim (= SPECIAL_MOD) and the perk fields (dmg / critFrom / safeClash) to every entry, new armies included. */
  const SPECIALS = {
    tokugawa: {
      K: sp('kachidoki', 'safe', 'Kachidoki', 'Катидоки', 'The victory shout: "Ei! Ei! Ō!"', 'Победный клич: «Эй! Эй! О!»'),
      Q: sp('katanaStrike', 'dmg', 'Katana Strike', 'Удар катаны', 'One clean cut, no second chance.', 'Один чистый удар — второго не будет.'),
      N: sp('minamotoStrike', 'crit', 'Minamoto Strike', 'Удар Минамото', 'Down the cliff at Ichi-no-Tani, 1184.', 'Вниз по скалам у Ити-но-Тани, 1184.'),
      B: sp('divineWind', 'dmg', 'Divine Wind', 'Божественный ветер', 'The typhoon that saved Japan in 1281.', 'Тайфун, спасший Японию в 1281 году.'),
      R: sp('tsunamiBlow', 'dmg', 'Tsunami Blow', 'Удар цунами', 'Hits like the sea hits the shore.', 'Бьёт, как море бьёт о берег.'),
      P: sp('samuraiHit', 'dmg', 'Samurai Hit', 'Удар самурая', 'The ashigaru\'s day to be a samurai.', 'День, когда асигару стал самураем.')
    },
    maurya: {
      K: sp('ashokaRage', 'safe', 'Ashoka\'s Rage', 'Ярость Ашоки', 'Chaṇḍāśoka, before the dhamma.', 'Чандашока — ещё до дхаммы.'),
      Q: sp('kaliKill', 'dmg', 'Kali Kill', 'Удар Кали', 'The goddess who ends demons.', 'Богиня, сокрушающая демонов.'),
      N: sp('garudaKick', 'crit', 'Garuda Kick', 'Удар Гаруды', 'The eagle-king of Vishnu strikes.', 'Бьёт царь-орёл Вишну.'),
      B: sp('arjunaSpirit', 'dmg', 'Arjuna Spirit', 'Дух Арджуны', 'The archer of the Mahābhārata.', 'Лучник «Махабхараты».'),
      R: sp('lotusBash', 'dmg', 'Lotus Bash', 'Удар лотоса', 'Soft petals, hard club.', 'Нежный лепесток, тяжёлая палица.'),
      P: sp('tigerRage', 'dmg', 'Tiger Rage', 'Ярость тигра', 'Bengal tiger, cornered.', 'Бенгальский тигр в углу.')
    },
    _class: {          // generic fallback for new armies (and unknown army ids)
      K: sp('royalStrike', 'safe', 'Royal Strike', 'Королевский удар'),
      Q: sp('deadlyStrike', 'dmg', 'Deadly Strike', 'Смертельный удар'),
      N: sp('charge', 'crit', 'Charge', 'Натиск'),
      B: sp('aimedShot', 'dmg', 'Aimed Shot', 'Меткий выстрел'),
      R: sp('crushingBlow', 'dmg', 'Crushing Blow', 'Сокрушительный удар'),
      P: sp('powerStrike', 'dmg', 'Power Strike', 'Мощный удар')
    }
  };
  /** the special a troop of `cls` in `army` uses (falls back to the generic class special) */
  function specialFor(army, cls) {
    const t = SPECIALS[army], e = (t && t[cls]) || SPECIALS._class[cls] || SPECIALS._class.P;
    if (e.aim == null) normSpecial(e);
    return e;
  }
  function normSpecial(e) {
    const pk = PERKS[e.perk] || PERKS.dmg;
    e.aim = SPECIAL_MOD;
    if (pk.dmg) e.dmg = pk.dmg;
    if (pk.critFrom) e.critFrom = pk.critFrom;
    if (pk.safeClash) e.safeClash = true;
    e.fx = pk.fx;
    return e;
  }

  const BOARDS = {
    sekigahara8: { id:'sekigahara8', name:'Field of Sekigahara', size:8, date:'21 Oct 1600',
      back:'RNBQKBNR',              // P1 rank 1 a→h; P2 rank 8 uses the same string a→h
      pawnDouble:true, castling:true, forts:['c4','f4','c5','f5'], wpTarget:10, dusk:24,   // wpTarget/dusk: legacy tiers only (V3 §2.1)
      spiritStart:{ p1:1, p2:2 }, minutes:'≈ 8 min' },
    // V3 (8×8 only): lessons and Quick Missions place their pieces through cfg.setup
    skirmish8: { id:'skirmish8', name:'Skirmish', size:8, custom:true, pawnDouble:true, castling:false,
      forts:[], wpTarget:null, dusk:null, roundCap:16 }
  };

  const ARMIES = {
    tokugawa: {
      id:'tokugawa', name:'Tokugawa Shogunate', short:'Tokugawa', tag:'Lethal',
      dateLine:'Sekigahara · 21 Oct 1600', label:'The Eastern Army of the 1600 campaign',
      spiritName:'Ki', fateName:'omamori', kingTitle:'Shogun',
      colors:{ base:'#141014', base2:'#3A1A22', rim:'#B3122E', rimHi:'#E0384F', pin:'#D4AF37', ui:'#9E1027', uiText:'#FFF3E6' },
      rimShape:'tsuba8', team:'tk', mapRegion:'japan', glyphGrad:['#C4B5FD','#7C3AED','#4C1D95'],
      pieces8:{ e1:'ieyasu', d1:'onnaMusha', b1:'iiNaomasa', g1:'hondaTadakatsu', c1:'yumiGumi', f1:'yumiGumi',
                a1:'castellanFushimi', h1:'castellanEdo', pawn:'ashigaru' },
      starter:['katanaStrike','kachidoki','samuraiHit','teppoVolley','sekigaharaFog','fushimiLastStand','minamotoStrike','arrowStorm'],
      deck:['katanaStrike','kachidoki','samuraiHit','minamotoStrike','sekigaharaFog','nagashinoStakes','hatamotoGuard','fushimiLastStand'],   // v2 fixed deck (REDESIGN §2.3)
      unlock:{ 1:['naginataSlice','hatamotoGuard'], 2:['nagashinoStakes','teaCeremony'], 3:['tsunamiBlow','koanGale'], 4:['igaShinobi'] },
      commander:'kobayakawaDefects', trait:'ichigeki', coach:'hondaMasanobu',
      battleCry:'Ei! Ei! Ō!', perilText:'Shogun in peril'
    },
    maurya: {
      id:'maurya', name:'Maurya Empire', short:'Maurya', tag:'Durable',
      dateLine:'Kalinga · c. 261 BCE', label:'The Host of Magadha',
      spiritName:'Prāṇa', fateName:'karma bead', kingTitle:'Samrāṭ',
      colors:{ base:'#F4EBD8', base2:'#FFF6E2', rim:'#F29F05', rimHi:'#FFC247', pin:'#0E7C86', pinHi:'#21A7B3', ui:'#D98A00', uiText:'#1F1408' },
      rimShape:'lotus12', team:'mr', mapRegion:'india', glyphGrad:['#FFD08A','#FF9F1C','#C26A00'],
      pieces8:{ e8:'ashoka', d8:'asandhimitra', b8:'chandragupta', g8:'bindusara', c8:'dhanvin', f8:'dhanvin',
                a8:'wardenPataliputra', h8:'wardenUjjayini', pawn:'padati' },
      starter:['chandashokaRage','royalRoad','arjunaSpirit','garudaKick','striBodyguard','dhammaShield','elephantStampede','kaliKill'],
      deck:['chandashokaRage','lionCapital','garudaKick','kaliKill','striBodyguard','kautilyaSpies','dhammaShield','gurusBlessing'],   // v2 fixed deck (REDESIGN §2.3)
      unlock:{ 1:['kautilyaSpies','tigerRage'], 2:['lotusBash','lionCapital'], 3:['samsaraSpin','gurusBlessing'], 4:['monsoonKalinga'] },
      commander:'dhammaVijaya', trait:'gajasena', coach:'radhagupta',
      battleCry:'Victory by dhamma, or by the sword.', perilText:'Samrāṭ in peril',
      cosmetics:{ 4:{ pawnSkin:'units/in-mace-warrior.webp' } }
    }
  };
  // Board orientation: in Battle Chess v1 the human's army is P1 (bottom) in vs-AI; P1/P2 order (who moves first)
  // is a seeded coin flip, so "P1" in the engine means "moves first". The UI keeps the local human at the bottom.
  const FIELD_NAMES = {
    tokugawa:['Yoshida Hikozaemon','Tanaka Kyūzō','Satō Gonroku','Suzuki Heihachi','Watanabe Sōemon','Itō Kanbei','Yamamoto Genta','Nakamura Tōzō'],
    maurya:['Siha','Bhadra','Nāgadatta','Vīrasena','Mitra','Kumbha','Dhanañjaya','Gopāla']
  };

  const CHARACTERS = {
    // ---- Tokugawa ----
    ieyasu:          { name:'Tokugawa Ieyasu', dates:'1543–1616', kind:'named', army:'tokugawa', cls:'K',
                       token:'units/jp-shogun-ieyasu.webp', portrait:'units/jp-ieyasu-alt.webp', flat:'flat/jp-king.webp',
                       hook:'Won Sekigahara on 21 Oct 1600; shogun in 1603; died at Sunpu, 1616.',
                       facts:['Waited as a hostage and an ally for forty years before 1600.','His Eastern Army met the Western Army in the fog of 21 Oct 1600.','The Tokugawa peace lasted until 1868.'], source:'Standard histories of Sekigahara' },
    onnaMusha:       { name:'Onna-musha of the East', kind:'class', army:'tokugawa', cls:'Q', token:'units/jp-queen.webp', flat:'flat/jp-queen.webp',
                       hook:'Komatsuhime (1573–1620) shut Numata Castle on her own father-in-law when he joined the West.',
                       facts:['Komatsuhime was Honda Tadakatsu\'s daughter and Ieyasu\'s adopted daughter.','In 1600 she refused Sanada Masayuki entry to Numata.','The naginata was the onna-musha\'s classic weapon.'], source:'Sanada and Honda family records' },
    iiNaomasa:       { name:'Ii Naomasa', epithet:'the Red Devil', dates:'1561–1602', kind:'named', army:'tokugawa', cls:'N',
                       token:'units/jp-rider.webp', flat:'flat/jp-knight.webp',
                       hook:'His red-armoured unit opened the battle; he died in 1602 of a bullet wound from the Shimazu pursuit.',
                       facts:['One of the Four Heavenly Kings of the Tokugawa.','His troops wore red-lacquered armour (akazonae).','Wounded chasing Shimazu Yoshihiro at Sekigahara.'], source:'Ii family histories' },
    hondaTadakatsu:  { name:'Honda Tadakatsu', dates:'1548–1610', kind:'named', army:'tokugawa', cls:'N',
                       token:'units/jp-cavalry-shingen.webp', flat:'flat/jp-knight.webp',
                       hook:'Said to have fought 57 battles without a wound; spear Tonbokiri.',
                       facts:['One of the Four Heavenly Kings of the Tokugawa.','Tonbokiri, "dragonfly-cutter", is one of three famous spears.','Fought at Sekigahara in 1600.'], source:'Tradition; Honda family records' },
    yumiGumi:        { name:'Yumi-gumi', kind:'class', army:'tokugawa', cls:'B', token:'units/jp-archer.webp', flat:'flat/jp-bishop.webp',
                       hook:'Bow companies of the Eastern Army; their strategist Honda Masanobu marched with Hidetada and missed the battle.',
                       facts:['Honda Masanobu (1538–1616) began as Ieyasu\'s falconer.','Hattori Masanari the younger (正就), son of the famous Hanzō, led Iga men.','Archers shot from behind shields and palisades.'], source:'Tokugawa jikki' },
    castellanFushimi:{ name:'Castellan of Fushimi', kind:'class', army:'tokugawa', cls:'R', token:'units/jp-fortress-general.webp', flat:'flat/jp-rook.webp',
                       hook:'Torii Mototada held Fushimi ~11 days against ~40,000 and died there, buying Ieyasu time.',
                       facts:['Fushimi fell in early September 1600.','Torii chose to stay knowing he would die.','His blood-stained floorboards became temple ceilings.'], source:'Tradition; Fushimi siege accounts' },
    castellanEdo:    { name:'Castellan of Edo', kind:'class', army:'tokugawa', cls:'R', token:'units/jp-fortress-general.webp', flat:'flat/jp-rook.webp', mirror:true,
                       hook:'Edo, Ieyasu\'s seat since 1590, became the shogun\'s capital.', facts:['Ieyasu entered Edo in 1590.','Sakakibara Yasumasa, a Heavenly King, missed Sekigahara with Hidetada.','Edo is modern Tokyo.'], source:'Standard histories' },
    ashigaru:        { name:'Ashigaru', kind:'class', army:'tokugawa', cls:'P', token:'units/jp-ashigaru.webp', flat:'flat/jp-pawn.webp',
                       hook:'Massed pike and arquebus foot soldiers.', facts:['Ashigaru means "light feet".','Nagashino (1575) made massed arquebus fire famous.','They wore their lord\'s crest on a back banner.'], source:'Standard histories' },
    hondaMasanobu:   { name:'Honda Masanobu', dates:'1538–1616', kind:'coach', army:'tokugawa', token:'units/jp-archer.webp', hook:'Ieyasu\'s falconer turned chief strategist.' },
    // ---- Maurya ----
    ashoka:          { name:'Ashoka', epithet:'Chaṇḍāśoka, "the Fierce"', dates:'r. c. 268–232 BCE', kind:'named', army:'maurya', cls:'K',
                       token:'units/in-king.webp', portrait:'units/in-king.webp', flat:'flat/in-king.webp',
                       hook:'Rock Edict XIII: 100,000 slain and 150,000 deported in Kalinga — and his remorse.',
                       facts:['Conquered Kalinga in his 8th regnal year.','Afterwards called conquest by dhamma the only true conquest.','His edicts are carved on rocks and pillars across India.'], source:'Rock Edict XIII' },
    asandhimitra:    { name:'Asandhimitra', kind:'named', army:'maurya', cls:'Q', token:'units/in-queen.webp', flat:'flat/in-queen.webp',
                       hook:'Ashoka\'s chief queen in the Pali chronicles.', facts:['Named in the Mahāvaṃsa.','Remembered as devout and wise.','Would be the unlockable second hero of Region 2.'], source:'Mahāvaṃsa' },
    chandragupta:    { name:'Chandragupta Maurya', dates:'r. c. 322–297 BCE', kind:'named', army:'maurya', cls:'N',
                       token:'units/in-elephant.webp', flat:'flat/in-knight.webp',
                       hook:'Founder; gave Seleucus I 500 war elephants c. 303 BCE.', facts:['Founded the Maurya dynasty c. 322 BCE.','Treaty with Seleucus I c. 303 BCE.','Ashoka\'s grandfather.'], source:'Strabo; Plutarch' },
    bindusara:       { name:'Bindusara Amitraghāta', dates:'r. c. 297–273 BCE', kind:'named', army:'maurya', cls:'N',
                       token:'units/in-elephant-rider.webp', flat:'flat/in-knight.webp',
                       hook:'"Slayer of Foes"; Ashoka\'s father.', facts:['Amitraghāta means "slayer of foes".','Ruled between Chandragupta and Ashoka.','Corresponded with Antiochus I.'], source:'Athenaeus; Buddhist chronicles' },
    dhanvin:         { name:'Dhanvin', kind:'class', army:'maurya', cls:'B', token:'units/in-archer.webp', flat:'flat/in-bishop.webp',
                       hook:'Megasthenes: bows as tall as a man.', facts:['Rādhagupta was Ashoka\'s chief minister (Aśokāvadāna).','Tushaspa the Yavana governed Girnar under Ashoka.','Archers fought from elephants and on foot.'], source:'Megasthenes, Indica; Junagadh inscription' },
    wardenPataliputra:{ name:'Warden of Pataliputra', kind:'class', army:'maurya', cls:'R', token:'units/in-brute.webp', flat:'flat/in-rook.webp',
                       hook:'Pataliputra: a timber wall with 570 towers and 64 gates.', facts:['Capital of the Maurya empire.','Described by Megasthenes c. 300 BCE.','Modern Patna.'], source:'Megasthenes, Indica' },
    wardenUjjayini:  { name:'Warden of Ujjayinī', kind:'class', army:'maurya', cls:'R', token:'units/in-brute.webp', flat:'flat/in-rook.webp', mirror:true,
                       hook:'Ashoka governed Ujjain as a prince.', facts:['A western provincial capital.','On the trade road to the Arabian Sea.','Ashoka served here before his accession.'], source:'Buddhist chronicles' },
    padati:          { name:'Padāti', kind:'class', army:'maurya', cls:'P', token:'units/in-warrior.webp', flat:'flat/in-pawn.webp',
                       hook:'Mauryan infantry with broad swords and bamboo bows.', facts:['Padāti means foot soldier.','The Arthashastra ranks infantry, cavalry, chariots, elephants.','Megasthenes counted 600,000 foot.'], source:'Megasthenes; Arthashastra' },
    radhagupta:      { name:'Rādhagupta', kind:'coach', army:'maurya', token:'units/in-archer.webp', hook:'Ashoka\'s chief minister in the Aśokāvadāna.' },
    // ---- Campaign named people (Region 1) ----  (hook/facts/source feed the Codex, §2.6; fictional people say so)
    ishida:          { name:'Ishida Mitsunari', dates:'1560–1600', kind:'named', token:'units/jp-king.webp', portrait:'units/jp-king.webp',
                       hook:'Raised the Western Army; executed at Rokujō-gawara, 6 Nov 1600.',
                       facts:['One of Toyotomi Hideyoshi\'s five commissioners (go-bugyō).','Held Ōgaki Castle until the night march of 20 Oct 1600.','Captured near Furuhashi after the battle.'], source:'Standard histories of Sekigahara' },
    shimaSakon:      { name:'Shima Sakon', dates:'d. 1600?', kind:'named', token:'units/jp-dark-samurai.webp',
                       hook:'Ishida\'s first retainer; led the Western ambush at the Kuise River, 20 Oct 1600.',
                       facts:['Tradition says Ishida gave him half of his own 40,000-koku stipend.','Fell at Sekigahara facing Kuroda\'s arquebusiers; some traditions say he survived.','The Kuise River clash was a Western win on the eve of the battle.'], source:'Sekigahara accounts; tradition' },
    kobayakawa:      { name:'Kobayakawa Hideaki', dates:'1582–1602', kind:'named', token:'units/jp-young-samurai.webp',
                       hook:'Came down Mt. Matsuo at about noon on 21 Oct 1600 and broke the West.',
                       facts:['Nephew of Hideyoshi\'s wife Nene; adopted by Hideyoshi, then by Kobayakawa Takakage.','Rewarded with Okayama after the battle.','Died in 1602, aged 20, without an heir.'], source:'Standard histories of Sekigahara' },
    musashi:         { name:'Miyamoto Musashi', dates:'c. 1584–1645', kind:'named', token:'units/jp-ronin-kenshin.webp',
                       hook:'Swordsman and author of the Book of Five Rings (1645).',
                       facts:['Wrote that he won his first duel at 13, against Arima Kihei.','Tradition puts him at Sekigahara, usually on the Western side; it is not certain.','Fought the Yoshioka school in Kyoto in 1604.'], source:'Go Rin no Sho; tradition' },
    okuni:           { name:'Izumo no Okuni', dates:'c. 1571–?', kind:'named', token:'units/jp-queen.webp',
                       hook:'The shrine dancer who began kabuki in Kyoto in 1603.',
                       facts:['Said she served the Izumo shrine.','Danced in men\'s clothes on the dry bed of the Kamo river.','Nothing certain is known of her after about 1607.'], source:'Tōdaiki; tradition' },
    oshima:          { name:'Ōshima Mitsuyoshi', dates:'1508–1604', kind:'named', token:'units/jp-fortress-general.webp',
                       hook:'An archer who fought for the East at Sekigahara aged 92.',
                       facts:['Known as Kumohachi.','His age at Sekigahara comes from family tradition.','Died in 1604.'], source:'Ōshima family tradition' },
    hioki:           { name:'Hioki Sakichi', kind:'named', fictional:true, token:'units/jp-archer.webp',
                       hook:'Fictional: a bowman who walked away from Ukita Hideie\'s line at Ōgaki.',
                       facts:['Ukita Hideie led about 17,000 men, the largest Western contingent.','Desertion before a battle was common on both sides.'], source:'Fiction; Ukita contingent from standard histories' },
    tsuda:           { name:'Tsuda Hanbei', kind:'named', fictional:true, token:'units/jp-archer.webp',
                       hook:'Fictional: the horse thief of Tarui.',
                       facts:['Tarui was a post station on the Nakasendō.','Both armies requisitioned post-station horses.'], source:'Fiction' },
    genba:           { name:'Tetsubō Genba', kind:'named', fictional:true, token:'units/jp-ashigaru.webp',
                       hook:'Fictional: an ex-ashigaru captain of the Gifu garrison turned bandit chief.',
                       facts:['Gifu Castle fell to the Eastern vanguard on 29 Sep 1600.','Ochimusha-gari, hunting fleeing samurai for armour and heads, followed every battle.'], source:'Fiction; Gifu from standard histories' },
    kuroda:          { name:'Kuroda Nagamasa', dates:'1568–1623', kind:'named', token:'flat/jp-knight.webp', flatToken:true,
                       hook:'Brokered Kobayakawa\'s defection for the East.',
                       facts:['Son of Kuroda Kanbei, who spent about a year imprisoned at Arioka Castle (1578–79).','Camped on Maruyama at Sekigahara.','Rewarded with Chikuzen (Fukuoka).'], source:'Standard histories; Kuroda family records' },
    otani:           { name:'Ōtani Yoshitsugu', dates:'d. 1600', kind:'named', token:'flat/jp-bishop.webp', flatToken:true,
                       hook:'Ishida\'s friend, nearly blind from illness; he died at Sekigahara.',
                       facts:['Commanded from a palanquin.','Took his own life when Kobayakawa\'s men broke his line.','The tea-bowl story of his friendship with Ishida is a tradition.'], source:'Standard histories; tradition' },
    hiraoka:         { name:'Hiraoka Yorikatsu', dates:'1560–1607', kind:'named', token:'flat/jp-king.webp', flatToken:true,
                       hook:'Kobayakawa\'s senior retainer and the East\'s man inside the Matsuo camp.',
                       facts:['Kept up the contact with the East before the battle.','Later a Tokugawa lord at Tokuno in Mino.'], source:'Standard histories' },
    okiku:           { name:'O-Kiku of the Crows', kind:'named', fictional:true, token:'flat/jp-pawn.webp', flatToken:true,
                       hook:'Fictional: Genba\'s scout, who finds secrets "lying on the road".', facts:['Bandit scouts sold news to both armies.'], source:'Fiction' },
    otsuru:          { name:'O-Tsuru', kind:'named', fictional:true, token:'flat/jp-queen.webp', flatToken:true,
                       hook:'Fictional: widow-owner of the Fuwa-ya inn.', facts:['Sekigahara was a post town on the Nakasendō where three roads met.'], source:'Fiction' }
  };
  // flat/jp-shogun-alt.webp is unused: it is nearly the same face as flat/jp-king.webp (Hiraoka), so Kuroda rides (flat/jp-knight).
  // NEVER referenced (byte-identical duplicates): units/jp-kabuto-warlord.webp, units/jp-musashi-hideyoshi.webp, units/in-bhairav.webp,
  // places/jp-castle-vector.webp, places/province-castle.webp.

  const CARDS = [
   // ---------- TOKUGAWA ----------
   { id:'katanaStrike',     army:'tokugawa', name:'Katana Strike',     cost:1, type:'strike', target:{kind:'attack'},
     text:'+2 MOD.', short:'+2', art:'units/jp-young-samurai.webp', history:'Designer skill.' },
   { id:'kachidoki',        army:'tokugawa', name:'Kachidoki',         cost:1, type:'strike', target:{kind:'attack'},
     text:'If this attack destroys the defender, gain 2 Spirit.', short:'Kill: +2 Ki', art:'units/jp-ashigaru.webp', history:'The victory shout "Ei! Ei! Ō!".' },
   { id:'naginataSlice',    army:'tokugawa', name:'Naginata Slice',    cost:1, type:'strike', target:{kind:'attack'},
     text:'+1 MOD. A Clash damages only the defender.', short:'+1 · clean Clash', art:'units/jp-queen.webp', history:'The onna-musha\'s polearm.' },
   { id:'samuraiHit',       army:'tokugawa', name:'Samurai Hit',       cost:2, type:'strike', target:{kind:'attack'},
     text:'On a Hit, +1 damage.', short:'+1♥ on Hit', art:'units/jp-dark-samurai.webp', history:'Designer skill.' },
   { id:'teppoVolley',      army:'tokugawa', name:'Teppō Volley',      cost:2, type:'tactic', target:{kind:'enemyNearOwnPawn'},
     text:'Pick an enemy piece touching ≥1 of your Pawns. Roll d20 + the number of your Pawns touching it: 11+ deals 1 damage.', short:'d20+pawns ≥11: 1♥', art:'units/jp-ashigaru.webp', history:'Nagashino 1575.' },
   { id:'sekigaharaFog',    army:'tokugawa', name:'Sekigahara Fog',    cost:2, type:'spell',  target:{kind:'none'},
     text:'Until your next turn, enemy attacks against your pieces get −2 MOD.', short:'enemy −2', art:'units/jp-ronin-kenshin.webp', history:'Fog held the armies until ~8:00, 21 Oct 1600.' },
   { id:'nagashinoStakes',  army:'tokugawa', name:'Nagashino Stakes',  cost:2, type:'spell',  target:{kind:'none'},
     text:'Until your next turn, enemy Knights attacking any of your pieces get −4 MOD.', short:'enemy Knights −4', art:'units/jp-fortress-general.webp', history:'Palisades against cavalry, 1575.' },
   { id:'fushimiLastStand', army:'tokugawa', name:'Fushimi Last Stand', cost:2, type:'rally', target:{kind:'ownNonKing'},
     text:'Choose one of your non-King pieces. Until your next turn, the first time it would be destroyed it survives at 1♥.', short:'survive at 1♥', art:'units/jp-fortress-general.webp', history:'Torii Mototada at Fushimi, 1600.' },
   { id:'hatamotoGuard',    army:'tokugawa', name:'Hatamoto Guard',    cost:2, type:'rally',  target:{kind:'none'},
     text:'Your King gets +2 GRD until your next turn.', short:'King +2 GRD', art:'units/jp-dark-samurai.webp', history:'The shogun\'s bannermen.' },
   { id:'teaCeremony',      army:'tokugawa', name:'Tea Ceremony',      cost:3, type:'rally',  target:{kind:'upTo2Own'},
     text:'Heal 1♥ on up to two of your pieces.', short:'heal 1 ×2', art:'units/jp-queen.webp', history:'Chanoyu before battle.' },
   { id:'minamotoStrike',   army:'tokugawa', name:'Minamoto Strike',   cost:3, type:'strike', target:{kind:'attack'},
     text:'Ignore the defender\'s GRD, Fort and negative Support.', short:'ignore GRD/Fort', art:'units/jp-rider.webp', history:'Ichi-no-Tani, 1184.' },
   { id:'tsunamiBlow',      army:'tokugawa', name:'Tsunami Blow',      cost:3, type:'strike', target:{kind:'attack', attackerCls:['R','Q']},
     text:'Rook or Queen only. On a Hit, up to 3 other enemy pieces touching the target are pushed 1 square directly away from it; a blocked piece takes 1 damage instead.', short:'push ×3', art:'units/jp-fortress-general.webp', history:'Designer skill.' },
   { id:'koanGale',         army:'tokugawa', name:'Kōan Gale',         cost:3, type:'tactic', target:{kind:'enemyNonKingWithin2'},
     text:'Push one enemy non-King piece within 2 squares of any of your pieces up to 2 squares toward its own home rank; if blocked it stops and takes 1 damage.', short:'push 2 home', art:'units/jp-archer.webp', history:'The 1281 typhoon off Takashima, Imari Bay.' },
   { id:'igaShinobi',       army:'tokugawa', name:'Iga Shinobi',       cost:3, type:'tactic', target:{kind:'twoOwnNonKingWithin3'},
     text:'Swap two of your non-King pieces within 3 squares of each other. A pawn may not be swapped onto either back rank.', short:'swap two', art:'units/jp-ronin-kenshin.webp', history:'Hattori Hanzō guided Ieyasu through Iga, 1582.' },
   { id:'arrowStorm',       army:'tokugawa', name:'Arrow Storm',       cost:4, type:'tactic', target:{kind:'block2x2NearOwnBishop'},
     text:'Choose a 2×2 block with at least one square within 2 squares of one of your Bishops. Roll d20 for each enemy piece in it: 11+ deals 1 damage.', short:'2×2: 11+ 1♥', art:'units/jp-archer.webp', history:'Designer\'s "arrow strikes".' },
   // ---------- MAURYA ----------
   { id:'chandashokaRage',  army:'maurya', name:'Chaṇḍāśoka\'s Rage',  cost:1, type:'strike', target:{kind:'attack'},
     text:'+3 MOD. If the defender isn\'t destroyed, the attacker loses 1♥.', short:'+3 · no kill −1♥', art:'units/in-king.webp', history:'Ashoka "the Fierce".' },
   { id:'royalRoad',        army:'maurya', name:'Royal Road',          cost:1, type:'tactic', target:{kind:'ownPawn'},
     text:'One of your Pawns makes an extra non-attacking 1-square forward move now; it may not move onto the far rank.', short:'pawn +1 step', art:'units/in-warrior.webp', history:'The Uttarāpatha trunk road.' },
   { id:'kautilyaSpies',    army:'maurya', name:'Kautilya\'s Spies',   cost:1, type:'tactic', target:{kind:'none'},
     text:'End every enemy Spell effect now in play. If there was none, gain 1 Spirit.', short:'end enemy Spells', art:'units/in-archer.webp', history:'The Arthashastra\'s spy service.' },
   { id:'arjunaSpirit',     army:'maurya', name:'Arjuna Spirit',       cost:2, type:'strike', target:{kind:'attack', attackerCls:['B']},
     text:'Bishop only. Roll 2 d20 and keep the higher.', short:'2d20 best', art:'units/in-archer.webp', history:'Arjuna, archer of the Mahābhārata.' },
   { id:'garudaKick',       army:'maurya', name:'Garuda Kick',         cost:2, type:'strike', target:{kind:'attack'},
     text:'+1 MOD. A Knight attacker deals +1 damage on a Hit.', short:'+1 · Knight +1♥', art:'units/in-elephant-rider.webp', history:'Designer skill.' },
   { id:'lotusBash',        army:'maurya', name:'Lotus Bash',          cost:2, type:'strike', target:{kind:'attack', attackerCls:['R','K']},
     text:'Rook or King only. On a Hit that doesn\'t kill, push the defender 1 square directly away and Stun it.', short:'push + Stun', art:'units/in-brute.webp', history:'Designer skill.' },
   { id:'tigerRage',        army:'maurya', name:'Tiger Rage',          cost:2, type:'strike', target:{kind:'attack'},
     text:'+2 MOD for each heart the attacker is missing (max +4).', short:'+2 per lost ♥', art:'units/in-mace-warrior.webp', history:'Designer skill.' },
   { id:'samsaraSpin',      army:'maurya', name:'Samsara Spin',        cost:2, type:'strike', target:{kind:'attack'},
     text:'After the combat, if the attacker survives and didn\'t move in, move it to any empty adjacent square.', short:'hit & run', art:'units/in-spear-maiden.webp', history:'Designer skill.' },
   { id:'lionCapital',      army:'maurya', name:'Lion Capital Banner', cost:2, type:'strike', target:{kind:'attack'},
     text:'+1 MOD. On a kill, the attacker gains +1 extra ★.', short:'+1 · kill +★', art:'units/in-king.webp', history:'Sarnath Lion Capital, c. 250 BCE.' },
   { id:'striBodyguard',    army:'maurya', name:'Strī Bodyguard',      cost:2, type:'rally',  target:{kind:'none'},
     text:'Your King gets +2 GRD until your next turn and heals 1♥.', short:'King +2 GRD, heal 1', art:'units/in-spear-maiden.webp', history:'Arthashastra 1.21.' },
   { id:'dhammaShield',     army:'maurya', name:'Dhamma Shield',       cost:2, type:'spell',  target:{kind:'ownPiece'},
     text:'Choose one of your pieces. Until your next turn, attacks against it get −3 MOD.', short:'one piece: enemy −3', art:'units/in-queen.webp', history:'The edicts of non-violence.' },
   { id:'gurusBlessing',    army:'maurya', name:'Guru\'s Blessing',    cost:3, type:'rally',  target:{kind:'ownWounded'},
     text:'Heal 2♥ on one of your pieces.', short:'heal 2', art:'units/in-queen.webp', history:'Upagupta, Ashoka\'s teacher.' },
   { id:'elephantStampede', army:'maurya', name:'Elephant Stampede',   cost:3, type:'strike', target:{kind:'attack', attackerCls:['N']},
     text:'Knight only. On a Hit, up to 2 other enemy pieces touching the target (your choice) take 1 damage, no roll.', short:'splash ×2', art:'units/in-elephant.webp', history:'Megasthenes: 9,000 elephants.' },
   { id:'monsoonKalinga',   army:'maurya', name:'Monsoon of Kalinga',  cost:3, type:'spell',  target:{kind:'none'},
     text:'Until your next turn, enemy Bishops, Rooks and Queens move and attack at most 2 squares.', short:'enemy sliders ≤2', art:'units/in-warrior.webp', history:'The Daya in flood.' },
   { id:'kaliKill',         army:'maurya', name:'Kali Kill',           cost:4, type:'strike', target:{kind:'attack'},
     text:'A Hit destroys the defender outright. Against a King it deals +1 damage instead (Royal Armour applies).', short:'Hit = destroy', art:'units/in-elephant.webp', history:'Kali, destroyer of Raktabīja.' }
  ];
  const COMMANDERS = {
    kobayakawaDefects: { army:'tokugawa', name:'Kobayakawa Defects', cost:5,
      text:'Take control of one enemy Pawn, or a Knight/Bishop with exactly 1♥, that touches one of your pieces. It keeps its hearts and stars and can\'t be your Action this turn. A Turncoat pawn can\'t promote.',
      history:'Noon, 21 Oct 1600: Kobayakawa\'s ~15,000 came down Mt. Matsuo onto Ōtani Yoshitsugu.' },
    dhammaVijaya:      { army:'maurya',   name:'Dhamma Vijaya',      cost:5,
      text:'Heal 1♥ on up to 3 of your pieces. Every enemy piece touching your King is Pacified (can\'t attack on its owner\'s next turn).',
      history:'Rock Edict XIII: conquest by dhamma is the only true conquest.' }
  };
  const TRAITS = {
    ichigeki: { army:'tokugawa', name:'Ichigeki', text:'A natural 19 counts as a natural 20 (Heaven\'s Cut).' },
    gajasena: { army:'maurya',   name:'Gajasena', text:'Your Knights (war elephants) have 3♥ instead of 2.' }
  };

  const RENOWN = {
    win:{ rookie:30, veteran:40, warlord:60 }, loss:15, hotseatWin:20, hotseatLoss:10, legend:10, tutorial:20,
    levels:[0, 100, 250, 450, 700],          // index = level
    campaign:{ endingA:150, endingB:150, bystander:75, timuraji:25, perSilver:2, perSilverMax:40 }
  };
  const CHRONICLE = {   // {round},{sq},{name},{target},{army},{class}
    fieldName:  'Round {round}, {sq}: the {class} {name} earned his name.',
    legend:     'Round {round}: {name} became a Legend of the {army}.',
    cut:        'Round {round}, {sq}: {name} struck {target} with Heaven\'s Cut.',
    armour:     'Round {round}: {name} cracked {target}\'s armour at {sq}.',
    lastStand:  'Round {round}: {target} refused to fall at {sq}, as Torii did at Fushimi.',
    turncoat:   'Round {round}: a {class} turned his coat at {sq}, as men did on Mt. Matsuo.',
    regicide:   'Round {round}: {name} slew {target} at {sq}.',
    wpWin:      'Round {round}: the {army} took the War Points they needed, and the field.',
    comeback:   'From four War Points behind, the {army} came back.',
    dusk:       'Dusk fell on round {round}; the {army} held the field on points, {name}.',
    duel:       'Dusk fell on round {round} with the field even; the {army} won the King\'s Duel.',
    rankUp:     'Round {round}, {sq}: {name} rose in rank.',
    legendQueen:'Round {round}, {sq}: {name}, a Legend, was crowned a Queen.',
    legendSlain:'Round {round}, {sq}: {name} cut down the Legend {target}.'
  };
  // Results screen: pick up to 5 beats, priority regicide/wpWin/dusk (always last) > armour > legend > cut > fieldName > others; earliest first.
  const HINTS = [
    { id:'firstRepel',   text:'Missed? You earned Fate: +15% on any future roll.' },
    { id:'firstWound',   text:'Rest heals 1♥ — it uses your turn.' },
    { id:'firstFort',    text:'Forts: +1 GRD now, +1 point at Dusk.' },
    { id:'firstCard',    text:'You can afford a card. One per turn, before you act.' },
    { id:'kingThreat',   text:'Your King is in peril. Threat view is on.' },
    { id:'armourCrack',  text:'The armour is gone for good. Protect the King.' },
    { id:'nearWp',       text:'Two War Points from victory.' },
    { id:'commander',    text:'5 Spirit: your Commander Power is ready.' },
    { id:'firstHeat3',   text:'A hunter is coming. Red arrows show its next step.' }
  ];
  /** V3 Tutorial mode (docs/V3.md §4.3, D10): four lessons on the 8×8 'skirmish8' board, tier v3, no clock, no forced faces.
   *  setup: engine cfg.setup per side (the hub army plays p1; lessonCfg() stamps roster names by class order).
   *  goal (pure check: BC.engine.lessonState): reach {cls, sq[]} · attacks {n} (attacks resolved, any outcome) ·
   *        special {n} (special attacks used) · win (enemy King K.O.). A K.O. of your King fails the lesson ("Try again").
   *  coach: [{on, line, pointer?}] coach bubbles; on = 'start' | 'select' | 'move' | 'cine' (battle screen open) |
   *        V4 (docs/V4-combat.md §4.2): 'ko' | 'wound' | 'miss' | 'backfire' (ev.kind; 'crit' also fires on a crit) |
   *        legacy tiers: 'hit' | 'miss' | 'clash' | 'crit' (the actual result) | 'resolved' (after any result) | 'elixirFull' | 'chooser' |
   *        'special' | 'armour' (first armour save) | 'done'. Lines are i18n keys; {p} in tut.pct is the real odds() %.
   *  aiOnly: the AI moves only these classes (gentle lessons); elixirStart: cfg.elixirStart. */
  const LESSONS = [
    { id:'move', n:1, icon:'N', board:'skirmish8', tier:'v4', seed:1601, ai:'rookie', aiOnly:['K'], human:'p1',
      setup:{ p1:[{ sq:'e1', cls:'K' }, { sq:'b1', cls:'N' }, { sq:'c1', cls:'B' }, { sq:'d2', cls:'P' }, { sq:'e2', cls:'P' }],
              p2:[{ sq:'e8', cls:'K' }, { sq:'d7', cls:'P' }] },
      flags:['c5'], goal:{ kind:'reach', cls:'N', sq:['c5'] },
      coach:[ { on:'start', line:'tut.tapTroop', pointer:'b1' }, { on:'select', line:'tut.tapDot' },
              { on:'move', line:'tut.knightL' }, { on:'move', line:'tut.flag', pointer:'c5' } ] },
    { id:'fight', n:2, icon:'die', board:'skirmish8', tier:'v4', seed:1602, ai:'rookie', aiOnly:['K'], human:'p1',
      setup:{ p1:[{ sq:'e1', cls:'K' }, { sq:'d1', cls:'R' }, { sq:'c3', cls:'N' }, { sq:'d4', cls:'P' }],
              p2:[{ sq:'e8', cls:'K' }, { sq:'e5', cls:'P' }, { sq:'c6', cls:'P' }, { sq:'f6', cls:'B' }] },
      goal:{ kind:'attacks', n:2 },
      coach:[ { on:'start', line:'tut.tapEnemy', pointer:'e5' }, { on:'cine', line:'tut.pct4' }, { on:'cine', line:'tut.dice' },
              { on:'ko', line:'tut.ko' }, { on:'crit', line:'tut.ko' }, { on:'wound', line:'tut.wound' }, { on:'miss', line:'tut.miss' },
              { on:'backfire', line:'tut.backfire' }, { on:'resolved', line:'tut.hold4' } ] },
    { id:'special', n:3, icon:'bolt', board:'skirmish8', tier:'v4', seed:1603, ai:'rookie', aiOnly:['K'], human:'p1',
      elixirStart:{ p1:3, p2:0 },
      setup:{ p1:[{ sq:'e1', cls:'K' }, { sq:'d1', cls:'Q' }, { sq:'f3', cls:'N' }, { sq:'e4', cls:'P' }],
              p2:[{ sq:'e8', cls:'K' }, { sq:'e6', cls:'R' }, { sq:'d6', cls:'P' }] },
      goal:{ kind:'special', n:1 },
      coach:[ { on:'start', line:'tut.special.b' }, { on:'elixirFull', line:'elixir.tipFull' },
              { on:'chooser', line:'elixir.howto', pointer:'choose-special' }, { on:'special', line:'tut.rare' } ] },
    { id:'win', n:4, icon:'crown', board:'skirmish8', tier:'v4', seed:1604, ai:'rookie', aiOnly:['K'], human:'p1',
      setup:{ p1:[{ sq:'g1', cls:'K' }, { sq:'d4', cls:'Q' }, { sq:'a1', cls:'R' }, { sq:'f2', cls:'P' }, { sq:'g2', cls:'P' }, { sq:'h2', cls:'P' }],
              p2:[{ sq:'e8', cls:'K' }, { sq:'e7', cls:'P' }] },
      goal:{ kind:'win' },
      coach:[ { on:'start', line:'tut.beatKing', pointer:'e8' }, { on:'armour', line:'tut.armour4' } ] }
  ];
  /** engine cfg for a lesson (index, id or the lesson object); army = the hub army (p1), rival = p2's army */
  function lessonCfg(which, army, rival, seed) {
    const L = typeof which === 'object' && which ? which : (LESSONS.filter(function (x) { return x.id === which; })[0] || LESSONS[which | 0] || LESSONS[0]);
    const a = army || 'tokugawa', r = rival || (a === 'maurya' ? 'tokugawa' : 'maurya');
    const cfg = { board:L.board, tier:L.tier, mode:'lesson', armies:{ p1:a, p2:r }, ai:{ p1:null, p2:L.ai }, human:[L.human],
      seed: seed == null ? L.seed : seed, clock:null, stampRoster:true,
      setup:{ p1:L.setup.p1.map(function (e) { return Object.assign({}, e); }), p2:L.setup.p2.map(function (e) { return Object.assign({}, e); }) } };
    if (L.elixirStart) cfg.elixirStart = Object.assign({}, L.elixirStart);
    cfg.lesson = L.id;
    return cfg;
  }
  /** v1/v2 API: the first lesson for the chosen army (the old 6×6 guided match is gone, V3 §2.9) */
  function tutorialFor(army) {
    return Object.assign({}, LESSONS[0], { army: army || null, coach: LESSONS[0].coach.map(function (c) { return Object.assign({}, c); }) });
  }



  // ===================== V3 roster: 32 historical people (V3 Appendix A; docs/V3.md §5) =====================
  // Display-only: the engine stamps p.rid / p.persona on standard-board pieces in newMatch and never reads them for rules.
  // Fields: sq8, cls, art, mirror, real, src (record|chronicle|legend), name, title, dates, trait, sw, note, history{en[],ru[]},
  // places[[en, ru, lat, lon, lineEN, lineRU]]; finalize() adds id, army, slot, bio (= note), cry, voice, special.
  const ROSTER = {
  tokugawa: {
    K: { sq8:'e1', cls:'K', art:'jp-shogun-ieyasu', mirror:false, real:true, src:'record',
      name:{ en:'Tokugawa Ieyasu', ru:'Токугава Иэясу' }, title:{ en:'The Patient Shogun', ru:'Терпеливый сёгун' },
      dates:{ en:'1543–1616', ru:'1543–1616' }, trait:{ en:'Patient', ru:'Терпеливый' },
      sw:{ en:'3 ❤, royal armour, 10% defence. Moves one square; if he falls, you lose. Play him like he lived: wait, then strike.',
           ru:'3 ❤, царская броня, защита 10%. Ходит на одну клетку; падёт — проигрыш. Играй как он жил: жди, потом бей.' },
      note:{ en:'Won the Battle of Sekigahara on 21 October 1600 and became shogun in 1603. His family ruled a peaceful Japan until 1868.',
             ru:'Победил при Сэкигахаре 21 октября 1600 года и в 1603-м стал сёгуном. Его род правил мирной Японией до 1868 года.' },
      history:{ en:[
        'Born in 1543 at Okazaki Castle in Mikawa, Ieyasu spent much of his childhood as a hostage of stronger clans.',
        'As a grown lord he allied with Oda Nobunaga, then served Toyotomi Hideyoshi, growing stronger while others wore themselves out.',
        'When Hideyoshi died in 1598, Japan\'s great lords split in two. On 21 October 1600, in the foggy valley of Sekigahara, Ieyasu\'s Eastern Army won in a single day.',
        'He became shogun in 1603 and died at Sunpu in 1616. He is enshrined at Nikkō Tōshōgū, and the Edo period that began with him lasted until 1868.' ],
        ru:[
        'Иэясу родился в 1543 году в замке Окадзаки в провинции Микава. Почти всё детство он провёл заложником у сильных кланов.',
        'Став князем, он заключил союз с Одой Нобунагой, потом служил Тоётоми Хидэёси — и набирал силу, пока другие выдыхались.',
        'После смерти Хидэёси в 1598 году князья Японии раскололись надвое. 21 октября 1600 года в туманной долине Сэкигахара Восточная армия Иэясу победила за один день.',
        'В 1603 году он стал сёгуном, а умер в 1616-м в Сумпу. Его чтят в святилище Никко Тосёгу, а эпоха Эдо, начатая им, длилась до 1868 года.' ] },
      places:[ ['Okazaki Castle','Замок Окадзаки',34.9561,137.1589,'Born here, 1543','Здесь родился, 1543'],
               ['Sekigahara','Сэкигахара',35.3690,136.4630,'The great battle, 21 Oct 1600','Великая битва, 21 окт. 1600'],
               ['Edo (Tokyo)','Эдо (Токио)',35.6852,139.7528,'His castle town, the shogun\'s capital','Его город, столица сёгунов'],
               ['Sunpu (Shizuoka)','Сумпу (Сидзуока)',34.9800,138.3833,'Died here, 1616','Здесь умер, 1616'] ] },

    Q: { sq8:'d1', cls:'Q', art:'jp-queen', mirror:false, real:true, src:'chronicle',
      name:{ en:'Komatsuhime', ru:'Комацу-химэ' }, title:{ en:'Keeper of Numata', ru:'Хранительница Нуматы' },
      dates:{ en:'1573–1620', ru:'1573–1620' }, trait:{ en:'Unyielding', ru:'Непреклонная' },
      sw:{ en:'Any distance, any line, +10% accuracy. Only 2 ❤: keep her out of crowds, use her to finish.',
           ru:'Любое расстояние, любая линия, меткость +10%. Всего 2 ❤: не лезь в толпу, добивай ею.' },
      note:{ en:'Honda Tadakatsu\'s daughter. In 1600 she kept Numata Castle shut against her own father-in-law, who had joined Ieyasu\'s enemies.',
             ru:'Дочь Хонды Тадакацу. В 1600 году она не открыла ворота замка Нумата собственному свёкру, перешедшему к врагам Иэясу.' },
      history:{ en:[
        'Komatsuhime was born in 1573, the eldest daughter of Honda Tadakatsu. The Tokugawa adopted her so she could marry Sanada Nobuyuki, heir of a strong mountain clan.',
        'In 1600 the Sanada split: Nobuyuki stayed with Ieyasu, while his father Masayuki and brother Nobushige (Yukimura) joined the West.',
        'Masayuki came to Numata Castle and asked to come in and see his grandchildren. Komatsuhime refused to open the gate. Later stories say she met him dressed for battle.',
        'Her choice kept the castle safe and her husband on the winning side. She died in 1620.' ],
        ru:[
        'Комацу-химэ родилась в 1573 году, старшая дочь Хонды Тадакацу. Токугава удочерили её, чтобы выдать за Санаду Нобуюки, наследника сильного горного клана.',
        'В 1600 году Санада раскололись: Нобуюки остался с Иэясу, а его отец Масаюки и брат Нобусигэ (Юкимура) ушли к Западу.',
        'Масаюки пришёл к замку Нумата и попросил впустить его к внукам. Комацу-химэ не открыла ворота. Поздние рассказы говорят, что она вышла к нему в боевом облачении.',
        'Её решение сберегло замок, а муж остался на стороне победителей. Она умерла в 1620 году.' ] },
      places:[ ['Numata Castle','Замок Нумата',36.6467,139.0437,'The gate she kept shut, 1600','Ворота, которые она не открыла, 1600'],
               ['Ueda Castle','Замок Уэда',36.4040,138.2470,'Home of the Sanada clan','Родовой замок Санада'] ] },

    N1: { sq8:'b1', cls:'N', art:'jp-rider', mirror:false, real:true, src:'record',
      name:{ en:'Ii Naomasa', ru:'Ии Наомаса' }, title:{ en:'The Red Devil', ru:'Красный дьявол' },
      dates:{ en:'1561–1602', ru:'1561–1602' }, trait:{ en:'Fearless', ru:'Бесстрашный' },
      sw:{ en:'Jumps over anyone, 2 damage, +5% accuracy. Only 2 ❤: after a charge he stands exposed.',
           ru:'Прыгает через всех, урон 2, меткость +5%. Всего 2 ❤: после атаки он открыт.' },
      note:{ en:'One of the Four Heavenly Kings of the Tokugawa. His red-armoured troops opened the fighting at Sekigahara. A wound from that day is said to have hastened his death in 1602.',
             ru:'Один из Четырёх небесных королей Токугава. Его воины в красных доспехах начали бой при Сэкигахаре. Говорят, рана того дня приблизила его смерть в 1602 году.' },
      history:{ en:[
        'Naomasa lost his father as a small child and grew up in hiding. At about fifteen he entered Ieyasu\'s service and rose fast.',
        'Ieyasu gave him veterans of the defeated Takeda clan, and his unit wore their red-lacquered armour. Enemies called him the Red Devil.',
        'At dawn at Sekigahara he and Matsudaira Tadayoshi pushed through the fog to strike first. Chasing the retreating Shimazu, he was shot.',
        'His family later built Hikone Castle. Hikone\'s cat mascot, Hikonyan, wears the Ii clan\'s horned red helmet.' ],
        ru:[
        'Наомаса рано потерял отца и рос, скрываясь от врагов. Лет в пятнадцать он поступил на службу к Иэясу и быстро возвысился.',
        'Иэясу отдал ему ветеранов разбитого клана Такэда, и его отряд надел их красные лакированные доспехи. Враги прозвали его Красным дьяволом.',
        'На рассвете при Сэкигахаре он вместе с Мацудайрой Тадаёси прошёл сквозь туман и ударил первым. Преследуя отходящих Симадзу, он был ранен пулей.',
        'Позже его род построил замок Хиконэ. Кот-талисман Хиконэ, Хиконян, носит рогатый красный шлем рода Ии.' ] },
      places:[ ['Sekigahara','Сэкигахара',35.3690,136.4630,'Struck first in the fog','Первым ударил в тумане'],
               ['Takasaki','Такасаки',36.3219,139.0033,'His castle before 1600','Его замок до 1600'],
               ['Hikone Castle','Замок Хиконэ',35.2764,136.2517,'Built by his family','Построен его родом'] ] },

    N2: { sq8:'g1', cls:'N', art:'jp-cavalry-shingen', mirror:false, real:true, src:'chronicle',
      name:{ en:'Honda Tadakatsu', ru:'Хонда Тадакацу' }, title:{ en:'The Unscarred', ru:'Без единой раны' },
      dates:{ en:'1548–1610', ru:'1548–1610' }, trait:{ en:'Calm', ru:'Невозмутимый' },
      sw:{ en:'Jumps over anyone, 2 damage, +5% accuracy. 2 ❤: legend says he was never wounded, but in this game he can be.',
           ru:'Прыгает через всех, урон 2, меткость +5%. 2 ❤: по легенде его не ранили ни разу, но в игре — могут.' },
      note:{ en:'Another of the Four Heavenly Kings. Tradition says he fought 57 battles without a wound. His spear Tonbokiri is one of Japan\'s three great spears.',
             ru:'Ещё один из Четырёх небесных королей. По преданию, прошёл 57 битв без единой раны. Его копьё Тонбокири — одно из трёх великих копий Японии.' },
      history:{ en:[
        'Born in Mikawa in 1548, Tadakatsu served Ieyasu from boyhood and fought in nearly all his battles.',
        'His helmet carried great deer antlers. His spear was called Tonbokiri, "dragonfly cutter": a dragonfly that landed on the blade was said to fall in two.',
        'Tradition says he went through 57 battles without a wound. At Sekigahara he led a small force and fought hard.',
        'Afterwards Ieyasu gave him Kuwana in Ise. His daughter Komatsuhime kept Numata\'s gate shut in 1600.' ],
        ru:[
        'Тадакацу родился в Микаве в 1548 году, служил Иэясу с детства и сражался почти во всех его битвах.',
        'Его шлем украшали огромные оленьи рога. Копьё звалось Тонбокири — «рассекающее стрекоз»: говорили, что стрекоза, севшая на клинок, распадалась надвое.',
        'Предание утверждает, что он прошёл 57 битв без единой раны. При Сэкигахаре он вёл небольшой отряд и бился яростно.',
        'После победы Иэясу дал ему Кувану в провинции Исэ. Его дочь Комацу-химэ в 1600 году не открыла ворота Нуматы.' ] },
      places:[ ['Okazaki (Mikawa)','Окадзаки (Микава)',34.9561,137.1589,'His home province','Его родная провинция'],
               ['Sekigahara','Сэкигахара',35.3690,136.4630,'Fought here, 1600','Сражался здесь, 1600'],
               ['Kuwana Castle','Замок Кувана',35.0667,136.6936,'His reward after 1600','Его награда после 1600'] ] },

    B1: { sq8:'c1', cls:'B', art:'jp-archer', mirror:false, real:true, src:'record',
      name:{ en:'Kuroda Kanbei', ru:'Курода Камбэй' }, title:{ en:'The Lame Strategist', ru:'Хромой стратег' },
      dates:{ en:'1546–1604', ru:'1546–1604' }, trait:{ en:'Calculating', ru:'Расчётливый' },
      sw:{ en:'Shoots along diagonals, +5% accuracy. 1 damage, 2 ❤: he plans from behind the line, so keep him there.',
           ru:'Бьёт по диагоналям, меткость +5%. Урон 1, 2 ❤: он строит планы за линией фронта — там его и держи.' },
      note:{ en:'Hideyoshi\'s great strategist, who walked with a limp after a year in a cell. In 1600, while his son Nagamasa fought at Sekigahara, he raised his own army in Kyushu for the East.',
             ru:'Великий стратег Хидэёси, хромавший после года в темнице. В 1600 году, пока его сын Нагамаса бился при Сэкигахаре, он собрал своё войско на Кюсю и воевал за Восток.' },
      history:{ en:[
        'Kuroda Yoshitaka, known as Kanbei, was born in 1546 at Himeji in Harima. He became one of Toyotomi Hideyoshi\'s closest advisers and helped plan his campaigns in the west.',
        'In 1578 he went to Arioka Castle to talk the rebel Araki Murashige into surrendering. Instead he was thrown into a cell for about a year. When he was freed, one leg was crippled for life.',
        'He was baptised a Christian under the name Simeon. Later he shaved his head and took the name Josui.',
        'In 1600 his son Nagamasa fought for Ieyasu at Sekigahara. Kanbei, already retired, gathered an army in Kyushu, beat Ōtomo Yoshimune at Ishigakibaru and took castles of the Western side. He died at Fushimi in 1604.' ],
        ru:[
        'Курода Ёситака, известный как Камбэй, родился в 1546 году в Химэдзи в провинции Харима. Он стал одним из ближайших советников Тоётоми Хидэёси и помогал готовить его походы на запад.',
        'В 1578 году он пришёл в замок Ариока уговорить мятежника Араки Мурасигэ сдаться. Вместо этого его бросили в темницу почти на год. Когда его освободили, одна нога осталась искалеченной на всю жизнь.',
        'Он принял крещение под именем Симеон. Позже он обрил голову и взял имя Дзёсуй.',
        'В 1600 году его сын Нагамаса воевал за Иэясу при Сэкигахаре. Уже отошедший от дел Камбэй собрал войско на Кюсю, разбил Отомо Ёсимунэ при Исигакибару и взял замки западной стороны. Он умер в Фусими в 1604 году.' ] },
      places:[ ['Himeji','Химэдзи',34.8394,134.6939,'Born here, 1546','Здесь родился, 1546'],
               ['Arioka Castle (Itami)','Замок Ариока (Итами)',34.7843,135.4205,'A year in a cell, 1578–79','Год в темнице, 1578–1579'],
               ['Nakatsu Castle','Замок Накацу',33.6085,131.1883,'Raised his army here, 1600','Здесь собрал войско, 1600'] ] },

    B2: { sq8:'f1', cls:'B', art:'jp-archer', mirror:true, real:true, src:'chronicle',
      name:{ en:'Hattori Hanzō', ru:'Хаттори Хандзо' }, title:{ en:'Devil Hanzō', ru:'Хандзо-дьявол' },
      dates:{ en:'1542–1596', ru:'1542–1596' }, trait:{ en:'Watchful', ru:'Бдительный' },
      sw:{ en:'Shoots along diagonals, +5% accuracy. 1 damage, 2 ❤: a scout, not a wall.',
           ru:'Бьёт по диагоналям, меткость +5%. Урон 1, 2 ❤: разведчик, а не стена.' },
      note:{ en:'Hattori Masanari, a samurai who led men from Iga. In 1582 he helped Ieyasu escape through the Iga mountains. Films later made him a ninja master.',
             ru:'Хаттори Масанари — самурай, командовавший людьми из Иги. В 1582 году помог Иэясу уйти через горы Иги. Кино позже сделало его мастером-ниндзя.' },
      history:{ en:[
        'Hattori Masanari was born in 1542 into a family from Iga. He served Ieyasu as a warrior and was nicknamed Oni Hanzō, "Devil Hanzō".',
        'In 1582, after Oda Nobunaga was killed at Honnō-ji, Ieyasu was stuck near Sakai with few guards. Hanzō helped guide him home through the mountains of Iga.',
        'Later he commanded a corps of Iga men. Tradition says the Hanzōmon gate of Edo Castle is named after him; a Tokyo subway line still carries the name.',
        'He died in 1596, four years before Sekigahara. The black-clad ninja hero of films and games is a much later legend.' ],
        ru:[
        'Хаттори Масанари родился в 1542 году в семье из Иги. Он служил Иэясу как воин и носил прозвище Они-Хандзо — «Хандзо-дьявол».',
        'В 1582 году, после гибели Оды Нобунаги в Хонно-дзи, Иэясу застрял у Сакаи почти без охраны. Хандзо помог провести его домой через горы Иги.',
        'Позже он командовал отрядом людей из Иги. По преданию, ворота Хандзомон замка Эдо названы в его честь; это имя до сих пор носит линия токийского метро.',
        'Он умер в 1596 году, за четыре года до Сэкигахары. Ниндзя в чёрном из фильмов и игр — гораздо более поздняя легенда.' ] },
      places:[ ['Sakai','Сакаи',34.5733,135.4831,'Ieyasu stranded here, 1582','Здесь застрял Иэясу, 1582'],
               ['Iga Ueno','Ига-Уэно',34.7686,136.1300,'The escape through Iga','Бегство через Игу'],
               ['Hanzōmon, Tokyo','Хандзомон, Токио',35.6857,139.7437,'The gate named after him','Ворота его имени'] ] },

    R1: { sq8:'a1', cls:'R', art:'jp-fortress-general', mirror:false, real:true, src:'record',
      name:{ en:'Torii Mototada', ru:'Тории Мототада' }, title:{ en:'Wall of Fushimi', ru:'Стена Фусими' },
      dates:{ en:'1539–1600', ru:'1539–1600' }, trait:{ en:'Stubborn', ru:'Упрямый' },
      sw:{ en:'3 ❤, 5% defence, sweeps whole rows. Stuck behind his pawns at the start; open a road for him.',
           ru:'3 ❤, защита 5%, бьёт по целым линиям. В начале заперт за пешками — открой ему дорогу.' },
      note:{ en:'Ieyasu\'s friend since boyhood. In 1600 he held Fushimi Castle for about 11 days against a huge Western army and died there, buying Ieyasu time.',
             ru:'Друг Иэясу с детства. В 1600 году около 11 дней держал замок Фусими против огромной западной армии и погиб, выиграв для Иэясу время.' },
      history:{ en:[
        'Born in Mikawa in 1539, Mototada served young Ieyasu while Ieyasu was a hostage, and stayed beside him for fifty years.',
        'In the summer of 1600 Ieyasu marched east and left Torii at Fushimi with a small garrison, knowing the castle would be attacked.',
        'A Western army of about 40,000 besieged it. Torii held for some 11 days; when the walls fell in September 1600 he died with his men.',
        'Floorboards stained with the defenders\' blood were later used as ceilings in Kyoto temples, such as Yōgen-in, where visitors still see them.' ],
        ru:[
        'Мототада родился в Микаве в 1539 году. Он служил юному Иэясу, пока тот был заложником, и пятьдесят лет оставался рядом.',
        'Летом 1600 года Иэясу ушёл на восток и оставил Тории в Фусими с небольшим гарнизоном, зная, что замок атакуют.',
        'Около 40 000 воинов Запада осадили его. Тории держался примерно 11 дней; когда стены пали в сентябре 1600 года, он погиб вместе со своими людьми.',
        'Половицы, залитые кровью защитников, позже стали потолками храмов Киото, например Ёгэн-ин, — их видят и сегодня.' ] },
      places:[ ['Fushimi Castle','Замок Фусими',34.9401,135.7836,'His last stand, 1600','Его последний бой, 1600'],
               ['Yōgen-in, Kyoto','Ёгэн-ин, Киото',34.9893,135.7716,'The "blood ceiling"','«Кровавый потолок»'],
               ['Okazaki (Mikawa)','Окадзаки (Микава)',34.9561,137.1589,'His home province','Его родная провинция'] ] },

    R2: { sq8:'h1', cls:'R', art:'jp-fortress-general', mirror:true, real:true, src:'record',
      name:{ en:'Katō Kiyomasa', ru:'Като Киёмаса' }, title:{ en:'Lord of Kumamoto', ru:'Князь Кумамото' },
      dates:{ en:'1562–1611', ru:'1562–1611' }, trait:{ en:'Stubborn', ru:'Упорный' },
      sw:{ en:'3 ❤, 5% defence, sweeps whole rows. Slow to wake up, but his walls do not fall.',
           ru:'3 ❤, защита 5%, бьёт по целым линиям. Просыпается поздно, но его стены не падают.' },
      note:{ en:'One of the Seven Spears of Shizugatake. He held the fort at Ulsan in Korea through a winter siege and built Kumamoto Castle. In 1600 he fought for the East in Kyushu.',
             ru:'Одно из Семи копий Сидзугатакэ. Он удержал крепость Ульсан в Корее в зимней осаде и построил замок Кумамото. В 1600 году воевал за Восток на Кюсю.' },
      history:{ en:[
        'Katō Kiyomasa was born in 1562 in Nakamura, Owari, the same village as Toyotomi Hideyoshi, a distant relative. He grew up in Hideyoshi\'s household.',
        'At Shizugatake in 1583 he was one of the "Seven Spears" praised for their deeds. He fought in Korea from 1592 to 1598, and in the winter of 1597–98 held the unfinished fort at Ulsan against a large Ming and Korean army, short of food and water.',
        'He was a famous builder of stone walls. His Kumamoto Castle was finished around 1607; its steep curved walls are called "musha-gaeshi", walls that turn back warriors.',
        'In 1600 he sided with Ieyasu and fought the Western lords in Kyushu. He was rewarded with all of Higo and died in 1611. Later tales add a tiger hunt in Korea; that part is legend.' ],
        ru:[
        'Като Киёмаса родился в 1562 году в Накамуре в провинции Овари — в той же деревне, что и Тоётоми Хидэёси, его дальний родственник. Он вырос в доме Хидэёси.',
        'При Сидзугатакэ в 1583 году он стал одним из «Семи копий», прославленных за подвиги. Он воевал в Корее с 1592 по 1598 год, а зимой 1597–1598 года удержал недостроенную крепость Ульсан против большой армии Мин и Кореи, почти без еды и воды.',
        'Он славился как мастер каменных стен. Замок Кумамото был закончен около 1607 года; его крутые изогнутые стены зовут «муся-гаэси» — стены, что отбрасывают воинов.',
        'В 1600 году он встал на сторону Иэясу и воевал с западными князьями на Кюсю. Наградой стала вся провинция Хиго; он умер в 1611 году. Позднейшие сказания добавляют охоту на тигра в Корее — это уже легенда.' ] },
      places:[ ['Nakamura (Nagoya)','Накамура (Нагоя)',35.1640,136.8580,'Born here, 1562','Здесь родился, 1562'],
               ['Kumamoto Castle','Замок Кумамото',32.8063,130.7058,'His castle, finished c. 1607','Его замок, около 1607'],
               ['Ulsan fort','Крепость Ульсан',35.5536,129.3410,'Held the winter siege, 1597–98','Выдержал зимнюю осаду, 1597–1598'] ] },

    P1: { sq8:'a2', cls:'P', art:'jp-ashigaru', mirror:false, real:true, src:'record',
      name:{ en:'Fukushima Masanori', ru:'Фукусима Масанори' }, title:{ en:'Spear of Shizugatake', ru:'Копьё Сидзугатакэ' },
      dates:{ en:'1561–1624', ru:'1561–1624' }, trait:{ en:'Hot-headed', ru:'Вспыльчивый' },
      sw:{ en:'Cheap wall; reach the far edge and he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; дойдёт до края — станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'One of the "Seven Spears of Shizugatake". He led the Eastern vanguard at Sekigahara and later ruled Hiroshima.',
             ru:'Одно из «Семи копий Сидзугатакэ». Вёл авангард Востока при Сэкигахаре, потом правил Хиросимой.' },
      history:{ en:[
        'Born in Owari in 1561, Masanori was a relative of Toyotomi Hideyoshi and grew up in his household.',
        'At Shizugatake in 1583 he won fame as one of the Seven Spears. He had long quarrelled with Ishida Mitsunari, and in 1600 he sided with Ieyasu.',
        'He helped take Gifu Castle, then led the vanguard at Sekigahara against Ukita Hideie\'s army.',
        'He was rewarded with Hiroshima, but in 1619 he lost it for repairing his castle without the shogun\'s permission.' ],
        ru:[
        'Масанори родился в Овари в 1561 году. Он был родственником Тоётоми Хидэёси и вырос в его доме.',
        'При Сидзугатакэ в 1583 году он прославился как одно из Семи копий. Он давно враждовал с Исидой Мицунари и в 1600 году встал на сторону Иэясу.',
        'Он помог взять замок Гифу, а при Сэкигахаре вёл авангард против армии Укиты Хидэиэ.',
        'В награду он получил Хиросиму, но в 1619 году лишился её за ремонт замка без разрешения сёгуна.' ] },
      places:[ ['Kiyosu Castle','Замок Киёсу',35.2161,136.8411,'His castle in 1600','Его замок в 1600'],
               ['Sekigahara','Сэкигахара',35.3690,136.4630,'Led the vanguard','Вёл авангард'],
               ['Hiroshima Castle','Замок Хиросима',34.4027,132.4592,'His reward, lost in 1619','Награда, потерянная в 1619'] ] },

    P2: { sq8:'b2', cls:'P', art:'jp-young-samurai', mirror:false, real:true, src:'record',
      name:{ en:'Yagyū Munenori', ru:'Ягю Мунэнори' }, title:{ en:'Sword Teacher of the Shoguns', ru:'Учитель меча сёгунов' },
      dates:{ en:'1571–1646', ru:'1571–1646' }, trait:{ en:'Composed', ru:'Невозмутимый' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: a master of the sword, still only one life.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: мастер меча, но жизнь одна.' },
      note:{ en:'Master of the Yagyū Shinkage school and sword teacher to the second and third shoguns. He served Ieyasu in the Sekigahara campaign, and his family won back its lands.',
             ru:'Мастер школы Ягю Синкагэ-рю и учитель фехтования второго и третьего сёгунов. Он служил Иэясу в походе Сэкигахары, и его род вернул свои земли.' },
      history:{ en:[
        'Yagyū Munenori was born in 1571 in Yagyū village in Yamato, son of the swordsman Yagyū Muneyoshi (Sekishūsai). Under Hideyoshi the family had lost its lands.',
        'He entered Tokugawa service and in 1600 served Ieyasu during the Sekigahara campaign. Afterwards the family got back its old lands at Yagyū.',
        'He taught the sword to the shoguns Hidetada and Iemitsu. In 1632 he wrote "Heihō Kadensho", where he spoke of "the sword that gives life", and became a chief inspector of the shogunate.',
        'In 1636 his lands passed 10,000 koku, which made him a daimyo. He was a friend of the Zen monk Takuan, and he died in Edo in 1646.' ],
        ru:[
        'Ягю Мунэнори родился в 1571 году в деревне Ягю в провинции Ямато, в семье мастера меча Ягю Мунэёси (Сэкисюсая). При Хидэёси род лишился своих земель.',
        'Он поступил на службу к Токугава и в 1600 году служил Иэясу в походе Сэкигахары. После этого род вернул свои старые земли в Ягю.',
        'Он учил фехтованию сёгунов Хидэтаду и Иэмицу. В 1632 году он написал «Хэйхо кадэнсё», где говорил о «мече, дарующем жизнь», и стал главным инспектором сёгуната.',
        'В 1636 году его владения превысили 10 000 коку, и он стал даймё. Он дружил с дзэнским монахом Такуаном и умер в Эдо в 1646 году.' ] },
      places:[ ['Yagyū (Nara)','Ягю (Нара)',34.7370,135.9280,'His family\'s village','Деревня его рода'],
               ['Edo Castle (Tokyo)','Замок Эдо (Токио)',35.6852,139.7528,'Taught the shoguns here','Здесь учил сёгунов'],
               ['Sekigahara','Сэкигахара',35.3690,136.4630,'With Ieyasu in 1600','С Иэясу в 1600 году'] ] },

    P3: { sq8:'c2', cls:'P', art:'jp-ashigaru', mirror:true, real:true, src:'record',
      name:{ en:'Ōkubo Hikozaemon', ru:'Окубо Хикодзаэмон' }, title:{ en:'The Honest Grumbler', ru:'Честный ворчун' },
      dates:{ en:'1560–1639', ru:'1560–1639' }, trait:{ en:'Blunt', ru:'Прямой' },   // dates: the usual account (Appendix D #13, checked BUILD3)
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out, but he never stops grumbling.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл, но ворчать не перестанет.' },
      note:{ en:'Ōkubo Tadataka, called Hikozaemon: a Tokugawa samurai from Mikawa. In old age he wrote the Mikawa Monogatari, a blunt soldier\'s history of the Tokugawa house.',
             ru:'Хикодзаэмон (Окубо Тадатака) — самурай Токугава из Микавы. В старости написал «Микава-моногатари», честную солдатскую летопись рода.' },
      history:{ en:[
        'Ōkubo Tadataka, known as Hikozaemon, was born in Mikawa in 1560 into the Ōkubo clan, old retainers of the Tokugawa.',
        'He fought in many of Ieyasu\'s battles as a young man and stayed in Tokugawa service for the rest of his long life.',   // modest on purpose: he lived under Ieyasu, Hidetada and Iemitsu (Appendix D #13)
        'In the 1620s he wrote the Mikawa Monogatari for his family: stories of loyal service, and complaints that brave old soldiers were forgotten in peacetime.',
        'Edo storytellers later made him the shogun\'s grumpy, honest adviser. Legend says that, forbidden to ride a palanquin into Edo Castle, he came in sitting in a washtub.' ],
        ru:[
        'Окубо Тадатака, известный как Хикодзаэмон, родился в Микаве в 1560 году в клане Окубо — старых вассалов Токугава.',
        'В молодости он сражался во многих битвах Иэясу и до конца долгой жизни служил дому Токугава.',
        'В 1620-х годах он написал для своей семьи «Микава-моногатари» — рассказы о верной службе и жалобы на то, что в мирное время храбрых старых воинов забыли.',
        'Позже рассказчики Эдо сделали его ворчливым и честным советником сёгуна. Легенда гласит: когда ему запретили въезжать в замок Эдо в паланкине, он въехал, сидя в лохани.' ] },
      places:[ ['Okazaki (Mikawa)','Окадзаки (Микава)',34.9561,137.1589,'His home province','Его родная провинция'],
               ['Edo (Tokyo)','Эдо (Токио)',35.6852,139.7528,'The shogun\'s city, where the legends grew','Город сёгунов, где родились легенды о нём'] ] },

    P4: { sq8:'d2', cls:'P', art:'jp-young-samurai', mirror:true, real:true, src:'record',
      name:{ en:'Kuroda Nagamasa', ru:'Курода Нагамаса' }, title:{ en:'The Persuader', ru:'Мастер уговоров' },
      dates:{ en:'1568–1623', ru:'1568–1623' }, trait:{ en:'Clever', ru:'Хитрый' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: wins with friends around him.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: побеждает в окружении друзей.' },
      note:{ en:'Son of the strategist Kuroda Kanbei. Before Sekigahara he worked to win Western lords over; in the battle his men attacked Ishida\'s own position.',
             ru:'Сын стратега Куроды Канбэя. Перед Сэкигахарой склонял западных князей на сторону Востока, а в бою атаковал позицию самого Исиды.' },
      history:{ en:[
        'Born in 1568, Nagamasa was the son of Kuroda Kanbei, one of Hideyoshi\'s cleverest advisers. As a boy he lived as a hostage of Oda Nobunaga.',
        'In 1600 he joined Ieyasu and held secret talks with Western lords, including Kikkawa Hiroie and Kobayakawa Hideaki.',
        'At Sekigahara his troops attacked Ishida Mitsunari\'s hill, where Shima Sakon fought.',
        'His reward was Chikuzen province. He built Fukuoka Castle and named the city after his family\'s old home. His helmet was shaped like a cliff.' ],
        ru:[
        'Нагамаса родился в 1568 году в семье Куроды Канбэя, одного из умнейших советников Хидэёси. Мальчиком он жил заложником у Оды Нобунаги.',
        'В 1600 году он встал на сторону Иэясу и вёл тайные переговоры с западными князьями, среди них Киккава Хироиэ и Кобаякава Хидэаки.',
        'При Сэкигахаре его войска атаковали холм Исиды Мицунари, где бился Сима Сакон.',
        'В награду он получил провинцию Тикудзэн, построил замок Фукуока и назвал город в честь старой родины своей семьи. Его шлем был похож на утёс.' ] },
      places:[ ['Nakatsu Castle','Замок Накацу',33.6085,131.1883,'Family seat before 1600','Родовой замок до 1600'],
               ['Sekigahara','Сэкигахара',35.3690,136.4630,'Attacked Ishida\'s hill','Атаковал холм Исиды'],
               ['Fukuoka Castle','Замок Фукуока',33.5847,130.3833,'The castle and city he named','Замок и город, названные им'] ] },

    P5: { sq8:'e2', cls:'P', art:'jp-ashigaru', mirror:false, real:true, src:'chronicle',
      name:{ en:'Miyamoto Musashi', ru:'Миямото Мусаси' }, title:{ en:'The Two-Sword Duellist', ru:'Мастер двух мечей' },
      dates:{ en:'c. 1584–1645', ru:'ок. 1584–1645' }, trait:{ en:'Unbeaten', ru:'Непобедимый' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: unbeaten in duels, but one hit still ends him.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: в поединках не проигрывал, но один удар его снимет.' },
      note:{ en:'Japan\'s most famous swordsman. He wrote that he won more than sixty duels, fought with two swords, and set down his art in "The Book of Five Rings".',
             ru:'Самый знаменитый мечник Японии. Он писал, что выиграл больше шестидесяти поединков, сражался двумя мечами и изложил своё искусство в «Книге пяти колец».' },
      history:{ en:[
        'Miyamoto Musashi was born around 1584. In his own book he says he won his first duel at thirteen and more than sixty in all.',
        'Old stories place him at Sekigahara in 1600, on the losing Western side. Many historians now think he fought for the East in Kyushu instead, under Kuroda Kanbei. The sources are thin.',
        'His most famous duel was against Sasaki Kojirō on the island of Ganryūjima, traditionally in 1612. The tale says he arrived late and fought with a wooden sword carved from an oar.',
        'He founded the two-sword Niten Ichi-ryū style. From 1643 he wrote "Go Rin no Sho", "The Book of Five Rings", in the Reigandō cave near Kumamoto. He was also a fine painter, and he died in 1645.' ],
        ru:[
        'Миямото Мусаси родился около 1584 года. В своей книге он пишет, что первый поединок выиграл в тринадцать лет, а всего — больше шестидесяти.',
        'Старые рассказы ставят его при Сэкигахаре в 1600 году, на проигравшей стороне Запада. Многие историки теперь считают, что он воевал за Восток на Кюсю, под началом Куроды Камбэя. Источников мало.',
        'Самый знаменитый его поединок — с Сасаки Кодзиро на острове Ганрюдзима, по преданию в 1612 году. Рассказ говорит, что он опоздал и бился деревянным мечом, вырезанным из весла.',
        'Он основал школу двух мечей Нитэн Ити-рю. С 1643 года он писал «Го рин но сё», «Книгу пяти колец», в пещере Рэйгандо близ Кумамото. Он был и прекрасным художником и умер в 1645 году.' ] },
      places:[ ['Ganryūjima','Ганрюдзима',33.9372,130.9311,'The duel with Kojirō, 1612','Поединок с Кодзиро, 1612'],
               ['Reigandō cave','Пещера Рэйгандо',32.8167,130.6258,'Wrote the Book of Five Rings','Здесь писал «Книгу пяти колец»'],
               ['Kumamoto','Кумамото',32.8031,130.7079,'His last years','Его последние годы'] ] },

    P6: { sq8:'f2', cls:'P', art:'jp-young-samurai', mirror:false, real:true, src:'record',
      name:{ en:'Date Masamune', ru:'Датэ Масамунэ' }, title:{ en:'The One-Eyed Dragon', ru:'Одноглазый дракон' },
      dates:{ en:'1567–1636', ru:'1567–1636' }, trait:{ en:'Bold', ru:'Дерзкий' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one eye, one life, so cover him.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: один глаз, одна жизнь — прикрывай его.' },
      note:{ en:'The One-Eyed Dragon of the north, with a crescent moon on his helmet. In 1600 he fought for Ieyasu against the Uesugi, and later founded the city of Sendai.',
             ru:'Одноглазый дракон севера с полумесяцем на шлеме. В 1600 году он воевал за Иэясу против Уэсуги, а позже основал город Сэндай.' },
      history:{ en:[
        'Date Masamune was born in 1567 at Yonezawa. Smallpox took his right eye when he was a child, and he became known as the One-Eyed Dragon. His helmet bore a large crescent moon.',
        'By his early twenties he ruled much of the north. In 1590 he came very late to Hideyoshi\'s siege of Odawara and, the story goes, appeared dressed in white, ready for death. Hideyoshi let him live.',
        'In 1600 he sided with Ieyasu and took Shiroishi Castle from the Uesugi. He then built Sendai Castle and the city of Sendai around it.',
        'In 1613 he sent his retainer Hasekura Tsunenaga on an embassy to Spain and to the Pope in Rome. He died in Edo in 1636.' ],
        ru:[
        'Датэ Масамунэ родился в 1567 году в Ёнэдзаве. В детстве оспа лишила его правого глаза, и его прозвали Одноглазым драконом. На его шлеме сиял большой полумесяц.',
        'К двадцати с небольшим годам он правил большой частью севера. В 1590 году он сильно опоздал к осаде Одавары, которую вёл Хидэёси, и, по рассказу, явился в белом, готовый к смерти. Хидэёси оставил его в живых.',
        'В 1600 году он встал на сторону Иэясу и взял у Уэсуги замок Сироиси. Затем он построил замок Сэндай и вокруг него — город Сэндай.',
        'В 1613 году он отправил своего вассала Хасэкуру Цунэнагу с посольством в Испанию и к папе в Рим. Он умер в Эдо в 1636 году.' ] },
      places:[ ['Yonezawa','Ёнэдзава',37.9105,140.1037,'Born here, 1567','Здесь родился, 1567'],
               ['Shiroishi Castle','Замок Сироиси',38.0024,140.6170,'Taken from the Uesugi, 1600','Взят у Уэсуги, 1600'],
               ['Sendai Castle','Замок Сэндай',38.2526,140.8561,'The city he founded','Город, который он основал'] ] },

    P7: { sq8:'g2', cls:'P', art:'jp-ashigaru', mirror:true, real:true, src:'record',
      name:{ en:'Ikeda Terumasa', ru:'Икэда Тэрумаса' }, title:{ en:'Lord of the White Heron', ru:'Повелитель Белой цапли' },
      dates:{ en:'1565–1613', ru:'1565–1613' }, trait:{ en:'Proud', ru:'Гордый' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'Ieyasu\'s son-in-law. In 1600 he helped take Gifu Castle in one day; afterwards he rebuilt Himeji Castle into the "White Heron" we see today.',
             ru:'Зять Иэясу. В 1600 году помог за один день взять замок Гифу, а потом перестроил замок Химэдзи — ту самую «Белую цаплю», что стоит сейчас.' },
      history:{ en:[
        'Born in 1565, Terumasa fought for Hideyoshi and in 1594 married Ieyasu\'s daughter Tokuhime.',
        'In late September 1600 the Eastern vanguard, with Terumasa and Fukushima Masanori, took Gifu Castle in a single day. Its young lord, Oda Hidenobu, surrendered.',
        'After Sekigahara he received Harima province and rebuilt Himeji Castle between 1601 and 1609.',
        'Himeji, nicknamed the White Heron Castle, is now a UNESCO World Heritage Site.' ],
        ru:[
        'Тэрумаса родился в 1565 году, воевал за Хидэёси и в 1594-м женился на дочери Иэясу, Току-химэ.',
        'В конце сентября 1600 года авангард Востока с Тэрумасой и Фукусимой Масанори за один день взял замок Гифу. Его юный хозяин Ода Хидэнобу сдался.',
        'После Сэкигахары он получил провинцию Харима и в 1601–1609 годах перестроил замок Химэдзи.',
        'Химэдзи, прозванный замком Белой цапли, теперь в списке Всемирного наследия ЮНЕСКО.' ] },
      places:[ ['Gifu Castle','Замок Гифу',35.4339,136.7819,'Taken in one day, 1600','Взят за один день, 1600'],
               ['Himeji Castle','Замок Химэдзи',34.8394,134.6939,'Rebuilt by him, 1601–1609','Перестроен им, 1601–1609'] ] },

    P8: { sq8:'h2', cls:'P', art:'jp-young-samurai', mirror:true, real:true, src:'record',
      name:{ en:'Kobayakawa Hideaki', ru:'Кобаякава Хидэаки' }, title:{ en:'The Turncoat', ru:'Перебежчик' },
      dates:{ en:'1582–1602', ru:'1582–1602' }, trait:{ en:'Hesitant', ru:'Колеблющийся' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: he decides late, so don\'t leave him alone.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: решает поздно — не оставляй его одного.' },
      note:{ en:'Officially on the Western side, around noon he turned his army against Ōtani Yoshitsugu. His switch decided the Battle of Sekigahara.',
             ru:'Официально он был на стороне Запада, но около полудня повернул армию против Отани Ёсицугу. Его измена решила исход Сэкигахары.' },
      history:{ en:[
        'Born in 1582, Hideaki was a nephew of Hideyoshi\'s wife Nene, and was adopted into the Kobayakawa clan.',
        'In 1600 he was officially on the Western side and even took part in the attack on Fushimi Castle.',
        'At Sekigahara his army of about 15,000 waited on Mount Matsuo. Around noon he attacked the Western flank. Legend says Ieyasu\'s guns fired at the hill to force his choice.',
        'He received Okayama but died in 1602, aged about 20. Later stories blamed the curse of Ōtani Yoshitsugu.' ],
        ru:[
        'Хидэаки родился в 1582 году, племянник Нэнэ, жены Хидэёси, и был принят в клан Кобаякава.',
        'В 1600 году он официально был на стороне Запада и даже участвовал в штурме замка Фусими.',
        'При Сэкигахаре его армия, около 15 000 человек, ждала на горе Мацуо. Около полудня он ударил во фланг Запада. Легенда говорит, что пушки Иэясу выстрелили по горе, чтобы заставить его решиться.',
        'Он получил Окаяму, но умер в 1602 году, лет двадцати. Позднее говорили о проклятии Отани Ёсицугу.' ] },
      places:[ ['Mount Matsuo','Гора Мацуо',35.3524,136.4622,'He waited here until noon','Здесь он ждал до полудня'],
               ['Fushimi Castle','Замок Фусими',34.9401,135.7836,'Attacked it for the West','Штурмовал его за Запад'],
               ['Okayama Castle','Замок Окаяма',34.6650,133.9358,'His reward','Его награда'] ] }
  },

  maurya: {
    K: { sq8:'e8', cls:'K', art:'in-king', mirror:false, real:true, src:'record',
      name:{ en:'Ashoka', ru:'Ашока' }, title:{ en:'Beloved of the Gods', ru:'Возлюбленный богов' },
      dates:{ en:'r. c. 268–232 BCE', ru:'правил ок. 268–232 до н. э.' }, trait:{ en:'Changed', ru:'Изменившийся' },
      sw:{ en:'3 ❤, royal armour, 10% defence. Moves one square; if he falls, you lose. Protect him, then let him finish.',
           ru:'3 ❤, царская броня, защита 10%. Ходит на одну клетку; падёт — проигрыш. Береги его, а потом дай добить.' },
      note:{ en:'Third Maurya emperor. After the bloody conquest of Kalinga he turned to dhamma and carved his message on rocks and pillars across his empire.',
             ru:'Третий император Маурьев. После кровавого завоевания Калинги обратился к дхамме и высек свои слова на скалах и колоннах по всей своей державе.' },
      history:{ en:[
        'Ashoka, Chandragupta\'s grandson, became king around 268 BCE. In his inscriptions he calls himself Devānampiya Piyadasi, "Beloved of the Gods, of gracious looks".',
        'About eight years after his crowning he conquered Kalinga. His own Rock Edict XIII says 150,000 people were carried away and 100,000 killed.',
        'The same edict tells of his remorse. He promoted dhamma (kindness, honesty, respect for every faith) and supported Buddhism.',
        'His lion capital from Sarnath is India\'s national emblem, and the wheel on India\'s flag is called the Ashoka Chakra.' ],
        ru:[
        'Ашока, внук Чандрагупты, стал царём около 268 года до н. э. В надписях он называет себя Деванампия Пиядаси — «Возлюбленный богов, милостиво взирающий».',
        'Примерно через восемь лет после коронации он завоевал Калингу. Его собственный XIII наскальный эдикт говорит: 150 000 человек угнаны, 100 000 убиты.',
        'В том же эдикте — его раскаяние. Он стал проповедовать дхамму (доброту, честность, уважение ко всем верам) и поддерживать буддизм.',
        'Его львиная капитель из Сарнатха — государственный герб Индии, а колесо на флаге Индии называют Ашока-чакрой.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'His capital','Его столица'],
               ['Dhauli','Даули',20.1922,85.8394,'Edicts carved in conquered Kalinga','Эдикты в покорённой Калинге'],
               ['Sarnath','Сарнатх',25.3811,83.0213,'The lion capital','Львиная капитель'],
               ['Kandahar','Кандагар',31.6133,65.7101,'An edict in Greek and Aramaic','Эдикт на греческом и арамейском'] ] },

    Q: { sq8:'d8', cls:'Q', art:'in-queen', mirror:false, real:true, src:'chronicle',
      name:{ en:'Sanghamitra', ru:'Сангхамитра' }, title:{ en:'Bearer of the Bodhi Tree', ru:'Хранительница древа Бодхи' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Devoted', ru:'Преданная' },
      sw:{ en:'Any distance, any line, +10% accuracy. Only 2 ❤: she crossed the sea alone, so strike from far away, never from the crowd.',
           ru:'Любое расстояние, любая линия, меткость +10%. Всего 2 ❤: она пересекла море — бей издалека, не из толпы.' },
      note:{ en:'Ashoka\'s daughter and a Buddhist nun. Tradition says she carried a branch of the Bodhi tree to Sri Lanka; the tree at Anuradhapura is said to grow from it.',
             ru:'Дочь Ашоки, буддийская монахиня. По преданию, она привезла на Шри-Ланку ветвь древа Бодхи — дерево в Анурадхапуре, говорят, выросло из неё.' },
      history:{ en:[
        'Sri Lankan chronicles say Sanghamitra (Sanghamitta in Pali) was Ashoka\'s daughter and Mahinda\'s sister, and that she became a nun.',
        'Queen Anula of Sri Lanka wished to become a nun too, so Sanghamitra sailed to the island with other nuns.',
        'She brought a sapling of the Bodhi tree of Bodh Gaya, the tree under which the Buddha is said to have reached enlightenment.',
        'The Jaya Sri Maha Bodhi at Anuradhapura is said to grow from it, one of the oldest planted trees with a known history. She is remembered in Sri Lanka to this day.' ],
        ru:[
        'Ланкийские хроники говорят, что Сангхамитра (на пали — Сангхамитта) была дочерью Ашоки и сестрой Махинды и стала монахиней.',
        'Царица Шри-Ланки Анула тоже хотела стать монахиней, и Сангхамитра приплыла на остров с другими монахинями.',
        'Она привезла росток древа Бодхи из Бодх-Гаи — дерева, под которым, по преданию, Будда достиг просветления.',
        'Считается, что из него выросло дерево Джая Шри Маха Бодхи в Анурадхапуре — одно из старейших посаженных деревьев с известной историей. На Шри-Ланке её чтят до сих пор.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'Her father\'s court','Двор её отца'],
               ['Bodh Gaya','Бодх-Гая',24.6961,84.9911,'Where the sapling was taken','Отсюда взят росток'],
               ['Sri Maha Bodhi, Anuradhapura','Шри Маха Бодхи, Анурадхапура',8.3449,80.3966,'The tree still grows','Дерево растёт и сейчас'] ] },

    N1: { sq8:'b8', cls:'N', art:'in-elephant', mirror:false, real:true, src:'record',
      name:{ en:'Chandragupta Maurya', ru:'Чандрагупта Маурья' }, title:{ en:'The Founder', ru:'Основатель' },
      dates:{ en:'r. c. 322–297 BCE', ru:'правил ок. 322–297 до н. э.' }, trait:{ en:'Ambitious', ru:'Честолюбивый' },
      sw:{ en:'Jumps over anyone, 2 damage, +5% accuracy. 2 ❤: an elephant charge, not a fortress.',
           ru:'Прыгает через всех, урон 2, меткость +5%. 2 ❤: слоновий натиск, а не крепость.' },
      note:{ en:'Founded the Maurya Empire around 322 BCE. He made peace with Seleucus I, a general of Alexander, and gave him 500 war elephants.',
             ru:'Основал державу Маурьев около 322 года до н. э. Заключил мир с Селевком I, полководцем Александра, и отдал ему 500 боевых слонов.' },
      history:{ en:[
        'Around 322 BCE Chandragupta overthrew the Nanda kings of Magadha and founded the Maurya Empire. Later tradition gives his teacher Chanakya a key role.',
        'Around 305–303 BCE he faced Seleucus I, one of Alexander the Great\'s generals. They made peace: Chandragupta gained lands in the west and gave Seleucus 500 war elephants.',
        'The Greek envoy Megasthenes lived at his capital Pataliputra and described a huge city behind a wooden wall.',
        'Jain tradition says he gave up the throne, became a monk and died at Shravanabelagola in the south.' ],
        ru:[
        'Около 322 года до н. э. Чандрагупта сверг царей Нанда в Магадхе и основал державу Маурьев. Поздняя традиция отводит важную роль его учителю Чанакье.',
        'Около 305–303 годов до н. э. он столкнулся с Селевком I, одним из полководцев Александра Македонского. Они заключили мир: Чандрагупта получил западные земли и отдал Селевку 500 боевых слонов.',
        'Греческий посол Мегасфен жил в его столице Паталипутре и описал огромный город за деревянной стеной.',
        'Джайнская традиция говорит, что он оставил трон, стал монахом и умер в Шраванабелаголе на юге.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'His capital','Его столица'],
               ['Kandahar (Arachosia)','Кандагар (Арахозия)',31.6133,65.7101,'Western lands from the treaty','Западные земли по договору'],
               ['Shravanabelagola','Шраванабелагола',12.8573,76.4846,'Where Jain tradition says he died','Здесь, по джайнскому преданию, он умер'] ] },

    N2: { sq8:'g8', cls:'N', art:'in-elephant-rider', mirror:false, real:true, src:'record',
      name:{ en:'Bindusara', ru:'Биндусара' }, title:{ en:'Slayer of Foes', ru:'Сокрушитель врагов' },
      dates:{ en:'r. c. 297–273 BCE', ru:'правил ок. 297–273 до н. э.' }, trait:{ en:'Curious', ru:'Любознательный' },
      sw:{ en:'Jumps over anyone, 2 damage, +5% accuracy. 2 ❤: hit hard, then step back.',
           ru:'Прыгает через всех, урон 2, меткость +5%. 2 ❤: ударь сильно — и отойди.' },
      note:{ en:'Second Maurya emperor and Ashoka\'s father. Greek writers called him Amitrochates, from Amitraghāta, "slayer of foes".',
             ru:'Второй император Маурьев, отец Ашоки. Греки звали его Амитрохатом — от Амитрагхата, «сокрушитель врагов».' },
      history:{ en:[
        'Bindusara, son of Chandragupta, ruled from about 297 to 273 BCE.',
        'Greek writers called him Amitrochates, from the Sanskrit title Amitraghāta, "slayer of foes".',
        'A Greek story says he asked King Antiochus I for sweet wine, dried figs and a philosopher. Antiochus sent the wine and figs, but replied that Greeks do not sell philosophers.',
        'Buddhist legends say he sent young Ashoka to calm a revolt in Taxila.' ],
        ru:[
        'Биндусара, сын Чандрагупты, правил примерно с 297 по 273 год до н. э.',
        'Греки называли его Амитрохатом — от санскритского титула Амитрагхата, «сокрушитель врагов».',
        'Греческий рассказ гласит: он попросил царя Антиоха I прислать сладкого вина, сушёных смокв и философа. Антиох прислал вино и смоквы, а ответил, что философами греки не торгуют.',
        'Буддийские легенды говорят, что он послал юного Ашоку усмирить восстание в Таксиле.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'His capital','Его столица'],
               ['Taxila','Таксила',33.7463,72.8397,'Where legend sends young Ashoka','Сюда легенда посылает юного Ашоку'] ] },

    B1: { sq8:'c8', cls:'B', art:'in-archer', mirror:false, real:true, src:'legend',
      name:{ en:'Chanakya', ru:'Чанакья' }, title:{ en:'The Kingmaker', ru:'Творец царей' },
      dates:{ en:'4th c. BCE', ru:'IV в. до н. э.' }, trait:{ en:'Cunning', ru:'Хитроумный' },
      sw:{ en:'Strikes along diagonals, +5% accuracy. 1 damage, 2 ❤: a planner. Let others stand in front.',
           ru:'Бьёт по диагоналям, меткость +5%. Урон 1, 2 ❤: он мозг. Пусть впереди стоят другие.' },
      note:{ en:'Chandragupta\'s teacher and minister in Indian tradition. He is also called Kautilya, the name on the Arthashastra, an ancient book on running a state.',
             ru:'По индийской традиции — учитель и министр Чандрагупты. Его также зовут Каутильей — это имя стоит на «Артхашастре», древней книге об управлении государством.' },
      history:{ en:[
        'Indian tradition tells of a clever Brahmin, Chanakya, also called Kautilya or Vishnugupta, who helped young Chandragupta overthrow the Nanda kings.',
        'Legends say a Nanda king insulted him, and he swore to destroy the dynasty.',
        'The Arthashastra, a great book on running a state (taxes, spies, war and law), is credited to Kautilya. Many modern scholars think it reached its final form centuries later.',
        'Fun fact: in chaturanga, the Indian ancestor of chess, the piece we call the queen was the king\'s minister.' ],
        ru:[
        'Индийская традиция рассказывает об умном брахмане Чанакье, которого также зовут Каутильей или Вишнугуптой: он помог юному Чандрагупте свергнуть царей Нанда.',
        'Легенды говорят, что царь из рода Нанда оскорбил его, и он поклялся уничтожить династию.',
        '«Артхашастру», большую книгу об управлении государством (налоги, шпионы, война и закон), приписывают Каутилье. Многие современные учёные думают, что окончательный вид она обрела на века позже.',
        'Любопытно: в чатуранге, индийском предке шахмат, фигура, которую мы зовём ферзём, была министром царя.' ] },
      places:[ ['Taxila','Таксила',33.7463,72.8397,'Tradition says he taught here','По преданию, учил здесь'],
               ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'The Nanda capital he helped take','Столица Нанда, взятая с его помощью'] ] },

    B2: { sq8:'f8', cls:'B', art:'in-archer', mirror:true, real:true, src:'legend',
      name:{ en:'Radhagupta', ru:'Радхагупта' }, title:{ en:'The Loyal Minister', ru:'Верный министр' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Loyal', ru:'Верный' },
      sw:{ en:'Strikes along diagonals, +5% accuracy. 1 damage, 2 ❤: support from behind the line.',
           ru:'Бьёт по диагоналям, меткость +5%. Урон 1, 2 ❤: поддержка из-за спин.' },
      note:{ en:'In the Buddhist legend-book Aśokāvadāna, the minister who helped Ashoka win the throne and served as his chief minister.',
             ru:'В буддийской книге легенд «Ашокавадана» — министр, который помог Ашоке занять трон и стал его первым министром.' },
      history:{ en:[
        'Radhagupta is known only from Buddhist legends, above all the Aśokāvadāna, written long after Ashoka\'s time.',
        'In it he helps young Ashoka take the throne after Bindusara\'s death, against Ashoka\'s elder half-brother Susima.',
        'He then serves as Ashoka\'s chief minister for many years.',
        'The legend even gives him a past life: as a boy, he stood beside the boy who would be reborn as Ashoka when that boy offered the Buddha a handful of dust.' ],
        ru:[
        'Радхагупта известен только из буддийских легенд, прежде всего из «Ашокаваданы», написанной много позже Ашоки.',
        'Там он помогает юному Ашоке занять трон после смерти Биндусары — в споре со старшим сводным братом Сусимой.',
        'Потом он много лет служит первым министром Ашоки.',
        'Легенда даже рассказывает о его прошлой жизни: мальчиком он стоял рядом с ребёнком, будущим Ашокой, когда тот поднёс Будде горсть пыли.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'The court he served','Двор, которому он служил'],
               ['Rajgir (Rajagriha)','Раджгир (Раджагриха)',25.0268,85.4210,'Where the legend\'s gift of dust took place','Здесь, по легенде, Будде поднесли горсть пыли'] ] },

    R1: { sq8:'a8', cls:'R', art:'in-brute', mirror:false, real:true, src:'record',
      name:{ en:'Megasthenes', ru:'Мегасфен' }, title:{ en:'Envoy at Pataliputra', ru:'Посол в Паталипутре' },
      dates:{ en:'c. 300 BCE', ru:'ок. 300 до н. э.' }, trait:{ en:'Observant', ru:'Наблюдательный' },
      sw:{ en:'3 ❤, 5% defence, sweeps rows and files. He described every tower of the capital\'s wall: slow to start, hard to break.',
           ru:'3 ❤, защита 5%, бьёт по линиям. Он описал все башни столичной стены: медленно разгоняется, трудно пробить.' },
      note:{ en:'A Greek envoy sent by Seleucus to the court of Chandragupta. His book "Indica" is lost, but later writers quote it, including its picture of the great wall of Pataliputra.',
             ru:'Греческий посол Селевка при дворе Чандрагупты. Его книга «Индика» утрачена, но поздние авторы цитируют её — в том числе описание великой стены Паталипутры.' },
      history:{ en:[
        'Megasthenes was a Greek who lived at the court of Sibyrtius, governor of Arachosia, around today\'s Kandahar. Seleucus I sent him as envoy to Chandragupta Maurya.',
        'He stayed at Pataliputra and wrote a book called "Indica". It is lost, but Arrian, Strabo and Diodorus quote it at length.',
        'He wrote that the city was guarded by a timber wall with 570 towers and 64 gates, and by a deep moat. Remains of timber walls have been dug up in Patna.',
        'He also wrote about the king\'s war elephants and about Indian society. Some of his stories are fanciful, so historians read him with care.' ],
        ru:[
        'Мегасфен — грек, живший при дворе Сибиртия, правителя Арахозии в районе нынешнего Кандагара. Селевк I отправил его послом к Чандрагупте Маурье.',
        'Он жил в Паталипутре и написал книгу «Индика». Она утрачена, но Арриан, Страбон и Диодор подробно её цитируют.',
        'Он писал, что город защищала деревянная стена с 570 башнями и 64 воротами и глубокий ров. Остатки деревянных стен раскопаны в Патне.',
        'Он писал и о боевых слонах царя, и об устройстве индийского общества. Часть его рассказов фантастична, поэтому историки читают его осторожно.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'Lived at the court','Жил при дворе'],
               ['Kandahar (Arachosia)','Кандагар (Арахозия)',31.6133,65.7101,'Served the governor here first','Сначала служил здесь правителю'] ] },

    R2: { sq8:'h8', cls:'R', art:'in-brute', mirror:true, real:true, src:'record',
      name:{ en:'Porus', ru:'Пор' }, title:{ en:'The King on the Hydaspes', ru:'Царь на Гидаспе' },
      dates:{ en:'died c. 317 BCE', ru:'ум. ок. 317 до н. э.' }, trait:{ en:'Proud', ru:'Гордый' },
      sw:{ en:'3 ❤, 5% defence, sweeps rows and files. A line of elephants: holds well, wakes up late.',
           ru:'3 ❤, защита 5%, бьёт по линиям. Строй слонов: хорошо держит линию, просыпается поздно.' },
      note:{ en:'An Indian king who fought Alexander the Great at the river Hydaspes in 326 BCE. Beaten but unbowed, he asked to be treated as a king, and Alexander gave him back his kingdom.',
             ru:'Индийский царь, сразившийся с Александром Македонским на реке Гидасп в 326 году до н. э. Побеждённый, но не сломленный, он попросил обращаться с ним как с царём, и Александр вернул ему царство.' },
      history:{ en:[
        'Porus, as the Greeks called him, ruled the lands between the rivers Hydaspes (Jhelum) and Acesines (Chenab) in the Punjab.',
        'In 326 BCE Alexander crossed the Hydaspes at night in a storm. Porus met him with foot soldiers, chariots and war elephants. The fight was hard, but Porus was wounded and beaten.',
        'Greek writers say that when Alexander asked how he wished to be treated, Porus answered: "Like a king." Alexander restored his kingdom and added more land to it.',
        'After Alexander left India, Porus was killed around 317 BCE by the Greek commander Eudemus. He stands here as the old power of the Punjab, from before the Mauryas.' ],
        ru:[
        'Пор, как называли его греки, правил землями между реками Гидасп (Джелам) и Акесин (Чинаб) в Пенджабе.',
        'В 326 году до н. э. Александр ночью в грозу переправился через Гидасп. Пор встретил его пехотой, колесницами и боевыми слонами. Бой был тяжёлым, но Пор был ранен и побеждён.',
        'Греческие авторы пишут: когда Александр спросил, как с ним обращаться, Пор ответил: «Как с царём». Александр вернул ему царство и добавил новые земли.',
        'После ухода Александра из Индии Пора около 317 года до н. э. убил греческий военачальник Эвдем. Здесь он — старая сила Пенджаба, что была до Маурьев.' ] },
      places:[ ['Hydaspes (Jhelum)','Гидасп (Джелам)',32.9400,73.7300,'Fought Alexander, 326 BCE','Бился с Александром, 326 до н. э.'],
               ['Taxila','Таксила',33.7463,72.8397,'City of his rival Ambhi','Город его соперника Амбхи'] ] },

    P1: { sq8:'a7', cls:'P', art:'in-warrior', mirror:false, real:true, src:'chronicle',
      name:{ en:'Mahinda', ru:'Махинда' }, title:{ en:'The Island Monk', ru:'Монах острова' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Calm', ru:'Спокойный' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'Ashoka\'s son and a Buddhist monk. Sri Lankan chronicles say he brought Buddhism to the island and met King Devanampiya Tissa at Mihintale.',
             ru:'Сын Ашоки, буддийский монах. Ланкийские хроники говорят, что он принёс буддизм на остров и встретил царя Деванампия Тиссу в Михинтале.' },
      history:{ en:[
        'Sri Lankan chronicles say Mahinda was Ashoka\'s son by Devi, a lady of Vidisha, and became a monk at about twenty.',
        'Around 250 BCE he led a mission to Sri Lanka. Tradition says he met King Devanampiya Tissa on the hill of Mihintale, where the king was hunting deer.',
        'The king accepted the Buddha\'s teaching, and Buddhism has shaped Sri Lanka ever since.',
        'Poson, a festival each June, still remembers his arrival.' ],
        ru:[
        'Ланкийские хроники говорят, что Махинда был сыном Ашоки от Деви, знатной женщины из Видиши, и стал монахом около двадцати лет.',
        'Около 250 года до н. э. он отправился с миссией на Шри-Ланку. По преданию, он встретил царя Деванампия Тиссу на холме Михинтале, где царь охотился на оленя.',
        'Царь принял учение Будды, и с тех пор буддизм определяет жизнь Шри-Ланки.',
        'Праздник Посон каждый июнь вспоминает его прибытие.' ] },
      places:[ ['Vidisha','Видиша',23.5251,77.8081,'His mother\'s home','Родина его матери'],
               ['Mihintale','Михинтале',8.3509,80.5106,'Met the king here','Здесь встретил царя'],
               ['Anuradhapura','Анурадхапура',8.3114,80.4037,'The island\'s capital','Столица острова'] ] },

    P2: { sq8:'b7', cls:'P', art:'in-spear-maiden', mirror:false, real:true, src:'legend',
      name:{ en:'Durdhara', ru:'Дурдхара' }, title:{ en:'Mother of Bindusara', ru:'Мать Биндусары' },
      dates:{ en:'c. 320 BCE', ru:'ок. 320 до н. э.' }, trait:{ en:'Gentle', ru:'Кроткая' },
      sw:{ en:'Cheap wall; at the far edge she becomes a queen. 1 ❤: one hit and she is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыла.' },
      note:{ en:'Chandragupta\'s queen in a Jain legend. She ate the king\'s food, which Chanakya laced with tiny doses of poison, and died; Chanakya saved her unborn son, Bindusara.',
             ru:'Царица Чандрагупты в джайнской легенде. Она поела царской еды, в которую Чанакья подмешивал малые дозы яда, и умерла; Чанакья спас её нерождённого сына Биндусару.' },
      history:{ en:[
        'Durdhara is known only from the "Parishishtaparvan", written by the Jain monk Hemachandra in the twelfth century, some 1,400 years after her time.',
        'The story says Chanakya feared the king would be poisoned, so he mixed tiny doses of poison into Chandragupta\'s food to make him used to it.',
        'The queen, who was with child, ate from the king\'s plate and died. Chanakya cut the baby free and saved him. A drop (bindu) of poison had touched the baby\'s head, so he was named Bindusara.',
        'Historians treat this as legend. Older sources say almost nothing about Bindusara\'s mother.' ],
        ru:[
        'Дурдхара известна только из «Паришиштапарвана», написанного джайнским монахом Хемачандрой в двенадцатом веке, примерно через 1400 лет после неё.',
        'Легенда говорит, что Чанакья боялся, что царя отравят, и подмешивал в еду Чандрагупты малые дозы яда, чтобы приучить его.',
        'Беременная царица поела с царской тарелки и умерла. Чанакья извлёк ребёнка и спас его. Капля (бинду) яда попала младенцу на голову, и его назвали Биндусарой.',
        'Историки считают это легендой. Более древние источники почти ничего не говорят о матери Биндусары.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'Chandragupta\'s capital','Столица Чандрагупты'],
               ['Patan (Gujarat)','Патан (Гуджарат)',23.8493,72.1266,'Where Hemachandra told her story','Здесь Хемачандра записал её историю'] ] },

    P3: { sq8:'c7', cls:'P', art:'in-warrior', mirror:true, real:true, src:'legend',
      name:{ en:'Kunala', ru:'Кунала' }, title:{ en:'Prince of Beautiful Eyes', ru:'Царевич с прекрасными глазами' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Forgiving', ru:'Всепрощающий' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: gentle, and fragile.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: кроток и хрупок.' },
      note:{ en:'Ashoka\'s son in Buddhist legend, named after a bird with beautiful eyes. The legend says he was blinded through a stepmother\'s plot, and forgave her.',
             ru:'Сын Ашоки в буддийской легенде, названный в честь птицы с прекрасными глазами. Легенда говорит, что его ослепили по козням мачехи — и он её простил.' },
      history:{ en:[
        'In the Aśokāvadāna, Kunala is Ashoka\'s son, named after the Himalayan kunala bird, famous for its eyes.',
        'The legend says Queen Tissarakkhā, angry with him, sent a false order to Taxila, and Kunala was blinded.',
        'He came back to Pataliputra as a wandering singer, was recognised by his father, and asked him to forgive the queen.',
        'Jain tradition calls him the father of Samprati, a later Maurya king.' ],
        ru:[
        'В «Ашокавадане» Кунала — сын Ашоки, названный в честь гималайской птицы кунала, знаменитой своими глазами.',
        'Легенда говорит, что царица Тиссаракха, разгневавшись на него, послала в Таксилу ложный приказ, и Кунала был ослеплён.',
        'Он вернулся в Паталипутру бродячим певцом, отец узнал его — и Кунала попросил простить царицу.',
        'Джайнская традиция называет его отцом Сампрати, одного из поздних царей Маурьев.' ] },
      places:[ ['Taxila','Таксила',33.7463,72.8397,'Where the legend takes place','Здесь происходит легенда'],
               ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'Came home as a singer','Вернулся домой певцом'] ] },

    P4: { sq8:'d7', cls:'P', art:'in-mace-warrior', mirror:false, real:true, src:'legend',
      name:{ en:'Bhadrabahu', ru:'Бхадрабаху' }, title:{ en:'The Teacher Who Foresaw Famine', ru:'Учитель, предвидевший голод' },
      dates:{ en:'c. 300 BCE', ru:'ок. 300 до н. э.' }, trait:{ en:'Far-sighted', ru:'Прозорливый' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'A Jain teacher. Digambara tradition says he foresaw a twelve-year famine and led his monks south, with Chandragupta himself, to Shravanabelagola.',
             ru:'Джайнский учитель. Дигамбарская традиция говорит, что он предвидел двенадцатилетний голод и увёл монахов на юг — вместе с самим Чандрагуптой — в Шраванабелаголу.' },
      history:{ en:[
        'Bhadrabahu was a leading teacher of the Jain community. Both main Jain traditions remember him, but they tell his story differently.',
        'The Digambara tradition says he foresaw a famine of twelve years in the north and led many monks south.',
        'In that story Chandragupta Maurya gave up his throne, became his disciple and went with him. Bhadrabahu died on the hill of Chandragiri at Shravanabelagola, and Chandragupta stayed there until his own death.',
        'The Shvetambara tradition tells it another way and places Bhadrabahu\'s last years in Nepal. Historians treat both accounts as tradition, not record.' ],
        ru:[
        'Бхадрабаху был одним из главных учителей джайнской общины. Его помнят обе главные джайнские традиции, но рассказывают о нём по-разному.',
        'Дигамбарская традиция говорит, что он предвидел двенадцатилетний голод на севере и увёл многих монахов на юг.',
        'В этом рассказе Чандрагупта Маурья оставил трон, стал его учеником и пошёл с ним. Бхадрабаху умер на холме Чандрагири в Шраванабелаголе, а Чандрагупта остался там до своей смерти.',
        'Шветамбарская традиция рассказывает иначе и помещает последние годы Бхадрабаху в Непал. Историки считают оба рассказа преданием, а не летописью.' ] },
      places:[ ['Chandragiri, Shravanabelagola','Чандрагири, Шраванабелагола',12.8573,76.4846,'Where tradition says he died','По преданию, здесь умер'],
               ['Ujjain','Удджайн',23.1765,75.7885,'Where he foresaw the famine','Здесь предвидел голод'] ] },

    P5: { sq8:'e7', cls:'P', art:'in-spear-maiden', mirror:true, real:true, src:'record',
      name:{ en:'Karuvaki', ru:'Каруваки' }, title:{ en:'The Second Queen', ru:'Вторая царица' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Generous', ru:'Щедрая' },
      sw:{ en:'Cheap wall; at the far edge she becomes a queen (again). 1 ❤: one hit and she is out.',
           ru:'Живая стена; на краю доски станет ферзём (снова). 1 ❤ — один удар, и выбыла.' },
      note:{ en:'Named in the Queen\'s Edict as Ashoka\'s second queen and mother of Tivala. Her gifts included mango groves, gardens and almshouses.',
             ru:'Названа в «Эдикте царицы» второй царицей Ашоки и матерью Тивалы. Среди её даров — манговые рощи, сады и дома призрения.' },
      history:{ en:[
        'Karuvaki is one of very few women named in Ashoka\'s inscriptions.',
        'The Queen\'s Edict tells officials to record her donations (a mango grove, a garden, an almshouse) as hers.',
        'Modern novels and the 2001 film "Asoka" made her a princess of Kalinga. No ancient source says this.',
        'So her story is short but real: a queen who wanted her gifts remembered.' ],
        ru:[
        'Каруваки — одна из очень немногих женщин, названных в надписях Ашоки.',
        '«Эдикт царицы» велит чиновникам записывать её дары (манговую рощу, сад, дом призрения) как её собственные.',
        'Современные романы и фильм «Ашока» (2001) сделали её царевной Калинги. Ни один древний источник этого не говорит.',
        'Её история коротка, но правдива: царица, которая хотела, чтобы её дары помнили.' ] },
      places:[ ['Kausambi','Каушамби',25.3367,81.3906,'The pillar probably stood here first','Здесь, вероятно, сначала стояла колонна'],
               ['Allahabad Fort (Prayagraj)','Аллахабадский форт (Праяградж)',25.4310,81.8760,'The pillar today','Колонна сегодня'] ] },

    P6: { sq8:'f7', cls:'P', art:'in-mace-warrior', mirror:true, real:true, src:'record',
      name:{ en:'Dasharatha', ru:'Дашаратха' }, title:{ en:'The Cave-Giver', ru:'Даритель пещер' },
      dates:{ en:'r. c. 232–224 BCE', ru:'правил ок. 232–224 до н. э.' }, trait:{ en:'Pious', ru:'Набожный' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'Ashoka\'s grandson and successor. Inscriptions in the Nagarjuni caves in Bihar record that he gave the caves to Ajivika ascetics.',
             ru:'Внук и преемник Ашоки. Надписи в пещерах Нагарджуни (Бихар) говорят, что он подарил эти пещеры аскетам-адживикам.' },
      history:{ en:[
        'Dasharatha, a grandson of Ashoka, is listed in the Puranas among the kings who ruled after him.',
        'In the Nagarjuni Hills near Gaya, three rock-cut caves carry his name as "Dasalatha, Beloved of the Gods".',
        'He gave them to the Ajivikas, a group of ascetics who were rivals of the Buddhists and Jains.',
        'The polished cave walls still shine like glass after 2,200 years.' ],
        ru:[
        'Дашаратха, внук Ашоки, назван в Пуранах среди царей, правивших после него.',
        'В холмах Нагарджуни под Гаей три вырубленные в скале пещеры носят его имя: «Дасалатха, возлюбленный богов».',
        'Он подарил их адживикам — аскетам, соперничавшим с буддистами и джайнами.',
        'Полированные стены пещер блестят, как стекло, уже 2200 лет.' ] },
      places:[ ['Nagarjuni caves','Пещеры Нагарджуни',25.0050,85.0630,'His cave inscriptions','Его пещерные надписи'],
               ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'His capital','Его столица'] ] },

    P7: { sq8:'g7', cls:'P', art:'in-warrior', mirror:false, real:true, src:'legend',
      name:{ en:'Samprati', ru:'Сампрати' }, title:{ en:'The Jain King', ru:'Царь-джайн' },
      dates:{ en:'late 3rd c. BCE', ru:'конец III в. до н. э.' }, trait:{ en:'Builder', ru:'Строитель' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'In Jain tradition, Kunala\'s son and a later Maurya king who spread Jainism widely. Few other sources mention him, and his dates are uncertain.',
             ru:'По джайнской традиции — сын Куналы, царь Маурьев и покровитель джайнизма. Другие источники упоминают его редко, даты неясны.' },
      history:{ en:[
        'Jain texts tell of Samprati, son of the blind prince Kunala and grandson of Ashoka.',
        'They praise him as a great patron of Jainism who sent teachers far and wide and built many temples.',
        'Jain tradition links him with the city of Ujjain in western India.',
        'Some Puranas and Buddhist texts also list him among Ashoka\'s successors, but his exact dates and lands are uncertain.' ],
        ru:[
        'Джайнские тексты рассказывают о Сампрати, сыне слепого царевича Куналы и внуке Ашоки.',
        'Они славят его как великого покровителя джайнизма, который рассылал учителей во все стороны и строил много храмов.',
        'Джайнская традиция связывает его с городом Удджайн на западе Индии.',
        'Некоторые Пураны и буддийские тексты тоже называют его среди преемников Ашоки, но точные даты и границы его царства неясны.' ] },
      places:[ ['Ujjain','Удджайн',23.1765,75.7885,'Linked with him by Jain tradition','С ним связывает джайнская традиция'],
               ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'The Maurya capital','Столица Маурьев'] ] },

    P8: { sq8:'h7', cls:'P', art:'in-mace-warrior', mirror:true, real:true, src:'legend',
      name:{ en:'Rakshasa', ru:'Ракшаса' }, title:{ en:'The Loyal Enemy', ru:'Верный враг' },
      dates:{ en:'c. 320 BCE', ru:'ок. 320 до н. э.' }, trait:{ en:'Loyal', ru:'Верный' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'The Nanda minister of the play "Mudrarakshasa". He plotted against Chandragupta until Chanakya trapped him with his own signet ring, then served the new king to save a friend.',
             ru:'Министр Нандов из пьесы «Мудраракшаса». Он строил заговоры против Чандрагупты, пока Чанакья не поймал его с помощью его же перстня, а затем пошёл служить новому царю, чтобы спасти друга.' },
      history:{ en:[
        'Rakshasa is the hero of "Mudrarakshasa", "Rakshasa\'s Signet Ring", a Sanskrit play by Vishakhadatta written many centuries after the Mauryas.',
        'In the play he is the last loyal minister of the fallen Nanda kings, and he keeps plotting against Chandragupta.',
        'Chanakya gets hold of Rakshasa\'s signet ring and seals a forged letter with it, which turns Rakshasa\'s allies against him.',
        'In the end Rakshasa agrees to become Chandragupta\'s minister to save his friend, the merchant Chandanadasa, from execution. Chanakya had wanted him on his side all along.' ],
        ru:[
        'Ракшаса — герой «Мудраракшасы», то есть «Перстня Ракшасы», санскритской пьесы Вишакхадатты, написанной через много веков после Маурьев.',
        'В пьесе он — последний верный министр павших царей Нанда, и он продолжает строить заговоры против Чандрагупты.',
        'Чанакья добывает перстень Ракшасы и запечатывает им поддельное письмо, и союзники Ракшасы отворачиваются от него.',
        'В конце Ракшаса соглашается стать министром Чандрагупты, чтобы спасти от казни своего друга, купца Чанданадасу. Чанакья с самого начала хотел видеть его на своей стороне.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'The capital in the play','Столица в пьесе'],
               ['Kumrahar (Patna)','Кумрахар (Патна)',25.5975,85.1875,'Ruins of the Mauryan palace','Руины дворца Маурьев'] ] }
  }
  };

  /** V3 Appendix C.3: battle cries (bubble text, game lines) and formant voices, keyed "<army>.<slot>" for the roster and
   *  by enemy id for the 13 named campaign enemies (the campaign data reads CRIES[id] for its ENEMIES). */
  const CRIES = {
    'tokugawa.K': { cry:{ en:'Ei! Ei! Ō!', ru:'Эй! Эй! О!' }, voice:{ type:'man', f0:108, syl:'ei ei o', rough:.25, len:1.1, steps:[1,1.06,.92], tail:'army' } },
    'tokugawa.Q': { cry:{ en:'The gate is shut. Even for family!', ru:'Ворота закрыты. Даже для родни!' }, voice:{ type:'woman', f0:235, syl:'to o sa', rough:0, len:.9, fall:.3 } },
    'tokugawa.N1': { cry:{ en:'Red Devils, charge!', ru:'Красные дьяволы, вперёд!' }, voice:{ type:'man', f0:128, syl:'a ka o ni', rough:.45, len:.85, rise:.3 } },
    'tokugawa.N2': { cry:{ en:'Tonbokiri!', ru:'Тонбокири!' }, voice:{ type:'man', f0:104, syl:'to n bo ki ri', rough:.15, len:.75 } },
    'tokugawa.B1': { cry:{ en:'My plan limps, but it walks!', ru:'План хромает, но идёт!' }, voice:{ type:'man', f0:110, syl:'jo su i', rough:.25, len:1 } },
    'tokugawa.B2': { cry:{ en:'I\'m not a ninja! Probably.', ru:'Я не ниндзя! Наверное.' }, voice:{ type:'man', f0:132, syl:'i ga e', rough:.1, len:.8 } },
    'tokugawa.R1': { cry:{ en:'Fushimi holds! Day eleven!', ru:'Фусими стоит! День одиннадцатый!' }, voice:{ type:'man', f0:94, syl:'o o o', rough:.55, len:1.3, fall:.35 } },
    'tokugawa.R2': { cry:{ en:'Ulsan held! So will this!', ru:'Ульсан выстоял! И это выстоит!' }, voice:{ type:'man', f0:96, syl:'ku ma mo to', rough:.5, len:1.1 } },
    'tokugawa.P1': { cry:{ en:'First spear! Naomasa, wait!', ru:'Первое копьё! Наомаса, стой!' }, voice:{ type:'man', f0:138, syl:'i chi ba n', rough:.35 } },
    'tokugawa.P2': { cry:{ en:'The sword that gives life!', ru:'Меч, дарующий жизнь!' }, voice:{ type:'man', f0:122, syl:'ya gyu', rough:.05, len:.8 } },
    'tokugawa.P3': { cry:{ en:'This goes in my book!', ru:'Это войдёт в мою книгу!' }, voice:{ type:'old', f0:102, syl:'mi ka wa', rough:.4, len:.9 } },
    'tokugawa.P4': { cry:{ en:'Join our side!', ru:'Переходи к нам!' }, voice:{ type:'man', f0:130, syl:'ko chi ra e', rough:.05, len:.8, fall:.15 } },
    'tokugawa.P5': { cry:{ en:'Two swords! One strike!', ru:'Два меча! Один удар!' }, voice:{ type:'man', f0:128, syl:'ni te n', rough:.3, len:.8 } },
    'tokugawa.P6': { cry:{ en:'One eye is plenty!', ru:'Мне и одного глаза хватит!' }, voice:{ type:'man', f0:126, syl:'do ku ga n', rough:.25, rise:.2 } },
    'tokugawa.P7': { cry:{ en:'Gifu in a day!', ru:'Гифу за день!' }, voice:{ type:'man', f0:133, syl:'gi fu', rough:.2 } },
    'tokugawa.P8': { cry:{ en:'Er… now! Charge!', ru:'Э-э… сейчас! Вперёд!' }, voice:{ type:'man', f0:145, syl:'e e ya a', rough:.05, hes:true, steps:[.9,1,1.1,1.1] } },
    'maurya.K': { cry:{ en:'Jaya! Jaya!', ru:'Джая! Джая!' }, voice:{ type:'man', f0:100, syl:'ja ya ja ya', rough:.3, tail:['army','conch'] } },
    'maurya.Q': { cry:{ en:'The tree will outlive us all!', ru:'Дерево переживёт нас всех!' }, voice:{ type:'woman', f0:225, syl:'bo dhi', rough:0, len:1 } },
    'maurya.N1': { cry:{ en:'Make way for the Founder!', ru:'Дорогу основателю!' }, voice:{ type:'man', f0:112, syl:'ma ga dha', rough:.3 } },
    'maurya.N2': { cry:{ en:'Slayer of foes! It\'s my name!', ru:'Сокрушитель врагов! Это имя!' }, voice:{ type:'man', f0:105, syl:'a mi tra', rough:.45, tail:'trumpet' } },
    'maurya.B1': { cry:{ en:'As I planned!', ru:'Всё по плану!' }, voice:{ type:'old', f0:112, syl:'a ha', rough:.2, len:.9, fall:.1 } },
    'maurya.B2': { cry:{ en:'The minister will see you now!', ru:'Министр вас примет!' }, voice:{ type:'man', f0:128, syl:'ku ma ra', rough:.1 } },
    'maurya.R1': { cry:{ en:'Five hundred and seventy towers!', ru:'Пятьсот семьдесят башен!' }, voice:{ type:'giant', f0:90, syl:'pa li bo thra', rough:.5, len:1.1 } },
    'maurya.R2': { cry:{ en:'Treat me as a king!', ru:'Обращайся со мной как с царём!' }, voice:{ type:'giant', f0:88, syl:'ra ja', rough:.55, tail:'trumpet' } },
    'maurya.P1': { cry:{ en:'Sādhu!', ru:'Садху!' }, voice:{ type:'man', f0:122, syl:'sa dhu', rough:0, rise:.1 } },
    'maurya.P2': { cry:{ en:'For my son!', ru:'За моего сына!' }, voice:{ type:'woman', f0:235, syl:'bi ndu', rough:0 } },
    'maurya.P3': { cry:{ en:'Hear my song! Every verse!', ru:'Слушай песню! Все куплеты!' }, voice:{ type:'man', f0:140, syl:'a a', rough:0, len:1.1, vib:.05, rise:.1, fall:.1 } },
    'maurya.P4': { cry:{ en:'Famine is coming! Go south!', ru:'Грядёт голод! Идём на юг!' }, voice:{ type:'old', f0:110, syl:'da ksi na', rough:.25, len:1 } },
    'maurya.P5': { cry:{ en:'A gift from the queen!', ru:'Подарок от царицы!' }, voice:{ type:'woman', f0:225, syl:'a ma', rough:0 } },
    'maurya.P6': { cry:{ en:'Grandpa was Ashoka!', ru:'Мой дед — Ашока!' }, voice:{ type:'man', f0:125, syl:'de va', rough:.1 } },
    'maurya.P7': { cry:{ en:'Few sources! Many deeds!', ru:'Источников мало! Дел много!' }, voice:{ type:'man', f0:130, syl:'u ja i', rough:.1 } },
    'maurya.P8': { cry:{ en:'Who took my ring?!', ru:'Кто взял мой перстень?!' }, voice:{ type:'man', f0:118, syl:'mu dra', rough:.3 } },
    'west.ukita': { cry:{ en:'For Lord Hideyori!', ru:'За господина Хидэёри!' }, voice:{ type:'man', f0:120, syl:'hi de yo ri', rough:.3, len:.8 } },
    'west.hidenobu': { cry:{ en:'Grandfather, watch!', ru:'Дед, смотри!' }, voice:{ type:'man', f0:150, syl:'o da', rough:0 } },
    'west.masayuki': { cry:{ en:'The old fox bites!', ru:'Старый лис кусается!' }, voice:{ type:'old', f0:105, syl:'ki tsu ne', rough:.4 } },
    'west.yukimura': { cry:{ en:'Crimson charge!', ru:'Алый натиск!' }, voice:{ type:'man', f0:130, syl:'a ka', rough:.35, len:.85 } },
    'west.otani': { cry:{ en:'Friend, I\'m here!', ru:'Друг, я здесь!' }, voice:{ type:'old', f0:100, syl:'to mo', rough:.5, breath:.3 } },
    'west.yoshihiro': { cry:{ en:'Straight through!', ru:'Прямо насквозь!' }, voice:{ type:'old', f0:108, syl:'su su me', rough:.6 } },
    'west.toyohisa': { cry:{ en:'Go, uncle!', ru:'Уходи, дядя!' }, voice:{ type:'man', f0:135, syl:'o ji', rough:.2 } },
    'west.ishida': { cry:{ en:'For the Toyotomi!', ru:'За Тоётоми!' }, voice:{ type:'man', f0:125, syl:'to yo to mi', rough:.2, len:.8 } },
    'west.sakon': { cry:{ en:'Not one step back!', ru:'Ни шагу назад!' }, voice:{ type:'man', f0:112, syl:'sa ko n', rough:.45 } },
    'west.konishi': { cry:{ en:'Hold, men of Higo!', ru:'Держись, Хиго!' }, voice:{ type:'man', f0:128, syl:'hi go', rough:.15 } },
    'nanda.dhana': { cry:{ en:'My gold!', ru:'Моё золото!' }, voice:{ type:'giant', f0:90, syl:'ha ha ha', rough:.5, len:.7 } },
    'legend.susima': { cry:{ en:'The throne is mine!', ru:'Трон мой!' }, voice:{ type:'man', f0:118, syl:'ra ja', rough:.35 } },
    'kalinga.commander': { cry:{ en:'Kalinga stands!', ru:'Калинга стоит!' }, voice:{ type:'man', f0:115, syl:'ka li nga', rough:.4 } },
  };
  /** generic cries per class for unnamed units and armies without their own (C §2.7 "Generic") */
  const CRY_CLASS = {
    K: { cry:{ en:'Forward!', ru:'Вперёд!' }, voice:{ type:'man', f0:105, syl:'o o', rough:.3 } },
    Q: { cry:{ en:'For glory!', ru:'За славу!' }, voice:{ type:'woman', f0:225, syl:'a a', rough:0 } },
    N: { cry:{ en:'Charge!', ru:'В атаку!' }, voice:{ type:'man', f0:120, syl:'ha a', rough:.3 } },
    B: { cry:{ en:'Loose!', ru:'Залп!' }, voice:{ type:'man', f0:135, syl:'ha', rough:0 } },
    R: { cry:{ en:'Hold the line!', ru:'Держать строй!' }, voice:{ type:'giant', f0:90, syl:'o o', rough:.5 } },
    P: { cry:{ en:'Hyah!', ru:'Ура!' }, voice:{ type:'man', f0:130, syl:'ya', rough:.1 } }
  };
  /** the roster slot of the piece standing on `sq` in a start position: same-class pieces of that army sorted by file a→h
   *  (K and Q have no number; boards are 8×8 only). `pieces` = [{sq, cls, army}] for the whole start. */
  function slotsFor(pieces, size) {
    const out = {}, groups = {};
    pieces.forEach(function (p) { const k = p.army + '|' + p.cls; (groups[k] = groups[k] || []).push(p); });
    Object.keys(groups).forEach(function (k) {
      const g = groups[k].slice().sort(function (x, y) { return fileOf(x.sq) - fileOf(y.sq) || rankOf(x.sq) - rankOf(y.sq); });
      g.forEach(function (p, i) { out[p.sq + '|' + p.army] = (p.cls === 'K' || p.cls === 'Q') ? (i === 0 ? p.cls : null) : p.cls + (i + 1); });
    });
    return out;
    function fileOf(q) { return q.charCodeAt(0) - 97; }
    function rankOf(q) { return parseInt(q.slice(1), 10); }
  }
  /** REDESIGN §7.1: 'K'|'Q'|'N1'…|'P8'|null. Uses the slot stamped at newMatch (p.rid); else re-derives it from the
   *  start square in piece.id ('<side>-<startSq>') against the standard start position of that board. */
  function rosterSlot(state, piece) {
    if (!piece) return null;
    if (piece.rid) return piece.rid.split('.')[1] || null;
    const sq = typeof piece.id === 'string' ? piece.id.split('-')[1] : null;
    const B = state && state.cfg && BOARDS[state.cfg.board];
    if (!sq || !B || B.custom || !ROSTER[piece.army]) return null;
    const side = piece.side || piece.id.split('-')[0], N = B.size, start = [];
    const back = B.back, r = side === 'p1' ? 1 : N, pr = side === 'p1' ? 2 : N - 1;
    for (let c = 0; c < N; c++) {
      const f = String.fromCharCode(97 + c);
      start.push({ sq: f + r, cls: back[c], army: piece.army }, { sq: f + pr, cls: 'P', army: piece.army });
    }
    const slot = slotsFor(start, N)[sq + '|' + piece.army];
    return slot || null;
  }
  /** the ROSTER entry for a piece (standard boards), or null (campaign pieces use piece.name / crewUid) */
  function rosterFor(state, piece) {
    if (piece && piece.persona) return piece.persona;
    const slot = rosterSlot(state, piece);
    return slot && ROSTER[piece.army] ? (ROSTER[piece.army][slot] || null) : null;
  }

  /** Everything the UI shows about a troop (name tag, character card, cinematic plates), resolved to plain strings in
   *  `lang` (default: the current BC.i18n language). Works for roster troops and campaign pieces (piece.name/skin). */
  function pieceInfo(state, piece, lang) {
    if (!piece) return null;
    const L = lang || (BC.i18n ? BC.i18n.lang() : 'en');
    const tx = function (o) { if (o == null) return ''; if (typeof o === 'string') return o; return o[L] || o.en || ''; };
    const tk = function (key, en) { if (BC.i18n) { const d = BC.i18n.DICT; return (d[L] && d[L][key]) || (d.en && d.en[key]) || en; } return en; };
    const e = rosterFor(state, piece), C = CLASSES[piece.cls] || CLASSES.P;
    const clsName = tk('cls.' + piece.cls, C.name);
    const spc = specialFor(piece.army, piece.cls), cry = (e && e.cry) || (CRY_CLASS[piece.cls] || CRY_CLASS.P).cry;
    const hist = e && e.history ? (e.history[L] || e.history.en || []) : [];
    const art = piece.skin || (piece.art ? 'cut/' + piece.art + '.webp' : (e && e.art ? 'cut/' + e.art + '.webp' : null));
    const out = {
      id: piece.id, rid: piece.rid || (e && e.id ? e.id : null), slot: e ? (e.slot || null) : null, army: piece.army, side: piece.side,
      cls: piece.cls, clsName, glyph: C.glyph,
      name: piece.name ? tx(piece.name) : (e ? tx(e.name) : clsName),
      title: piece.promoted && e ? tk('match.captain', 'Captain') : (e ? tx(e.title) : ''),
      trait: e ? tx(e.trait) : '', bio: e ? tx(e.note || e.bio) : '', dates: e && e.dates ? tx(e.dates) : '', real: !!(e && e.real),
      // V3 (§4.6, §4.9, §4.11): history fields, piece value, special, cry
      sw: e ? tx(e.sw) : '', note: e ? tx(e.note || e.bio) : '', history: hist.slice(), src: e && e.src ? e.src : null,
      places: e && e.places ? e.places.map(function (q) { return { name: L === 'ru' ? q[1] : q[0], lat: q[2], lon: q[3], line: L === 'ru' ? q[5] : q[4] }; }) : [],
      value: MATERIAL[piece.cls] || 0, duel: piece.cls === 'K',
      special: { id: spc.id, perk: spc.perk, name: tx(spc.name), flavour: tx(spc.flavour), effect: tx(spc.fx), aim: spc.aim,
                 critFrom: spc.critFrom || 20, dmg: spc.dmg || 0, safeClash: !!spc.safeClash },
      cry: tx(cry), voice: e && e.voice ? (e.id || null) : null,
      art, mirror: !!(piece.mirror || (e && e.mirror)),
      hp: piece.hp, maxHp: piece.maxHp, stars: piece.stars || 0, legend: (piece.stars || 0) >= STAR_CAP, kos: piece.kos || 0,
      blocks: piece.blocks || 0, wounds: piece.wounds || 0,
      king: piece.cls === 'K', armour: !!piece.armour, armourBroken: piece.cls === 'K' && !piece.armour, promoted: !!piece.promoted,
      stats: { health: piece.maxHp, damage: C.str, aim: 5 * C.atk, guard: 5 * C.grd }
    };
    if (state && state.cfg && TIERS[state.cfg.tier] && TIERS[state.cfg.tier].opposed) {   // V4 §1.2: the opposed-roll numbers
      const c4 = COMBAT4.CLS[piece.cls] || COMBAT4.CLS.P;
      out.combat4 = { hp: piece.maxHp, atk: c4.atk, def: c4.def, pow: c4.pow };     // the v3 `stats` (aim/guard in %) stay for the old card
      out.special.effect = tx(SP_FX4); out.special.aim = COMBAT4.SPECIAL_AIM; out.special.dmg = COMBAT4.SPECIAL_DMG;
      out.special.critFrom = 20; out.special.safeClash = false;
      if (state.cfg.mech === 'v2') {           // V2 (docs/V2-mechanics.md §1, §3, §4): equal stats + growth state
        const c2 = COMBAT_V2.CLS[piece.cls] || COMBAT_V2.CLS.P, sk = SKILLS_V2[piece.cls] || null;
        out.combat4 = { hp: piece.maxHp, atk: c2.atk, def: c2.def, pow: c2.pow };
        out.v2 = { xp: piece.xp || 0, rank: piece.rank || 0, sword: piece.sword || 0, shield: piece.shield || 0, pips: piece.pips || 0,
          grit: piece.grit || 0, exposed: !!piece.exposed, fame: !!piece.fame, banner: !!piece.banner, lastStand: !!piece.lsReady,
          value: COMBAT_V2.VALUE[piece.cls] || 0, title: COMBAT_V2.rankTitle(piece.rank || 0, L), recov: piece.recov != null ? piece.recov : null,
          skill: sk ? { id: sk.id, name: tx(sk.name), desc: tx(sk.desc), passive: !!sk.passive } : null };
      }
    }
    return out;
  }
  // the roster's {en,ru} strings also live in the i18n dictionary as roster.<army>.<slot>.<field> (for tests and tools)
  function extendI18n() {
    if (!(BC.i18n && BC.i18n.extend)) return;
    const dict = { en: {}, ru: {} };
    Object.keys(ROSTER).forEach(function (army) {
      Object.keys(ROSTER[army]).forEach(function (slot) {
        const e = ROSTER[army][slot];
        ['name', 'title', 'trait', 'bio', 'dates', 'sw', 'note'].forEach(function (f) {
          if (!e[f]) return;
          dict.en['roster.' + army + '.' + slot + '.' + f] = e[f].en; dict.ru['roster.' + army + '.' + slot + '.' + f] = e[f].ru;
        });
      });
    });
    // specials: sp.<army>.<cls>.name / .flavour and the three perk lines sp.fx.<perk> (combat.md §4)
    Object.keys(SPECIALS).forEach(function (army) {
      Object.keys(SPECIALS[army]).forEach(function (cls) {
        const e = SPECIALS[army][cls];
        dict.en['sp.' + army + '.' + cls + '.name'] = e.name.en; dict.ru['sp.' + army + '.' + cls + '.name'] = e.name.ru;
        if (e.flavour.en && e.flavour.ru) { dict.en['sp.' + army + '.' + cls + '.flavour'] = e.flavour.en; dict.ru['sp.' + army + '.' + cls + '.flavour'] = e.flavour.ru; }
      });
    });
    Object.keys(PERKS).forEach(function (k) { dict.en['sp.fx.' + k] = PERKS[k].fx.en; dict.ru['sp.fx.' + k] = PERKS[k].fx.ru; });
    // V2 (docs/V2-mechanics.md §2, §7): breakdown line labels v2.line.<kind>, class skills sk2.<id>.name / .desc
    Object.keys(LINES_V2).forEach(function (k) { dict.en['v2.line.' + k] = LINES_V2[k].en; dict.ru['v2.line.' + k] = LINES_V2[k].ru; });
    Object.keys(SKILLS_V2).forEach(function (c) {
      const e = SKILLS_V2[c];
      dict.en['sk2.' + e.id + '.name'] = e.name.en; dict.ru['sk2.' + e.id + '.name'] = e.name.ru;
      dict.en['sk2.' + e.id + '.desc'] = e.desc.en; dict.ru['sk2.' + e.id + '.desc'] = e.desc.ru;
    });
    BC.i18n.extend(dict);
  }

  // ===================== derived tables (engine helpers) =====================
  /** WP when captured (GDD §3.3 / §3.8): promoted Queen 3, promoted Knight 2 follow the new class. */
  const WP = {};
  Object.keys(CLASSES).forEach(function (k) { WP[k] = CLASSES[k].wp; });
  /** AI base values (BUILD_SPEC §8.1, V3 §2.1 Q 9); Gajasena elephant 3.5; King is priced by the King term, not material. */
  const BASE_VALUE = { P:1, N:3, B:3, R:5, Q:9, K:0 };    // V3: = MATERIAL (Q 9)
  const ELEPHANT_VALUE = 3.5;
  const SPIRIT_START_DEFAULT = { p1:1, p2:2 };
  const COMMANDER_COST = 5;
  const SPELL_TYPES = ['spell'];     // card types whose effects Kautilya's Spies can end

  /** §2.6 Codex: battle pages + category list. Entries are generated by the UI from CHARACTERS / CARDS / region data. */
  const CODEX = {
    categories: [
      { id:'people',  name:'People',  from:'CHARACTERS (every entry with a hook)' },
      { id:'cards',   name:'Cards',   from:'CARDS (30) + COMMANDERS (2)' },
      { id:'battles', name:'Battles', from:'CODEX.battles' },
      { id:'places',  name:'Places',  from:'region1 LOCATIONS (25), text = sentence' },
      { id:'endings', name:'Endings', from:'region1 ENDINGS (3) + the Timuraji' }
    ],
    battles: [
      { id:'battle-sekigahara', name:'Sekigahara', army:'tokugawa', board:'sekigahara8',
        text:'21 Oct 1600 · fog until ~8:00 · ~160,000 men · Kobayakawa\'s noon defection', art:'units/jp-shogun-ieyasu.webp' },
      { id:'battle-kalinga', name:'Kalinga', army:'maurya', board:null,
        text:'c. 261 BCE · Rock Edict XIII · Dhauli edicts', art:'places/in-temple-fort.webp' }
    ]
  };

  // plain-English one-liners for the card face on a player's first two matches (GDD §6.12); shorthand (`short`) after that
  const CARD_PLAIN = {
    katanaStrike: '+2 to this attack', kachidoki: 'Kill to gain 2 Ki', naginataSlice: '+1 · Clash hurts only them',
    samuraiHit: 'A Hit deals 1 more ♥', teppoVolley: 'Your Pawns shoot one foe', sekigaharaFog: 'Enemy attacks −2 for a turn',
    nagashinoStakes: 'Enemy Knights −4 for a turn', fushimiLastStand: 'One piece cannot fall', hatamotoGuard: 'King +2 guard for a turn',
    teaCeremony: 'Heal two pieces 1♥', minamotoStrike: 'Ignore their guard and fort', tsunamiBlow: 'Hit pushes 3 foes away',
    koanGale: 'Blow a foe 2 squares back', igaShinobi: 'Swap two of your pieces', arrowStorm: 'Arrows rain on a 2×2 block',
    chandashokaRage: '+3 · miss and you bleed', royalRoad: 'A Pawn steps forward again', kautilyaSpies: 'Cancel enemy Spells',
    arjunaSpirit: 'Bishop rolls 2 dice, best', garudaKick: '+1 · Knight hits harder', lotusBash: 'Hit pushes and stuns',
    tigerRage: '+2 per heart you lost', samsaraSpin: 'Strike, then step away', lionCapital: '+1 · kill earns a star',
    striBodyguard: 'King +2 guard, heal 1♥', dhammaShield: 'Shield one piece: −3', gurusBlessing: 'Heal one piece 2♥',
    elephantStampede: 'Hit tramples 2 more', monsoonKalinga: 'Enemy sliders move ≤2', kaliKill: 'A Hit kills outright'
  };
  const CARD_BY_ID = {};
  CARDS.forEach(function (c) { CARD_BY_ID[c.id] = c; if (!c.plain && CARD_PLAIN[c.id]) c.plain = CARD_PLAIN[c.id]; });
  function card(id) { return CARD_BY_ID[id] || null; }
  function pool(army) { return CARDS.filter(function (c) { return c.army === army; }).map(function (c) { return c.id; }); }
  function deckAverage(ids) { return ids.reduce(function (s, id) { return s + card(id).cost; }, 0) / ids.length; }
  /** Renown level for a Renown total */
  function renownLevel(renown) { let l = 0; RENOWN.levels.forEach(function (t, i) { if (renown >= t) l = i; }); return l; }
  /** cards unlocked for an army at a Renown level (starter ∪ unlock[1..level]) */
  function unlocked(army, level) {
    const a = ARMIES[army]; let out = a.starter.slice();
    for (let l = 1; l <= level; l++) out = out.concat(a.unlock[l] || []);
    return out;
  }

  // ===================== new armies (V3 §8.2): the armies builder fills this block (ARMIES.china, ROSTER.china, SPECIALS.china …)
  /* === V3:army:china === */
  // Shu Han, Three Kingdoms China (221–263 CE), V3 §8.2. Art: assets/cut/china-*.webp (scout "Imperial China" sheet).
  // Sources: src 'record' = Chen Shou's Records of the Three Kingdoms (Sanguozhi, c. 280s CE) and Pei Songzhi's notes;
  // anything from the 14th-century novel Romance of the Three Kingdoms is labelled "In the old novel…" / «В старом романе…».
  ARMIES.china = {
    id:'china', name:'Shu Han', short:'Shu', tag:'Cunning',
    dateLine:'Three Kingdoms · 221–263 CE', label:'The army of Shu Han',
    spiritName:'Qi', fateName:'jade charm', kingTitle:'Emperor',
    colors:{ base:'#0F1F18', base2:'#173A2A', rim:'#1FA463', rimHi:'#6EE7B7', pin:'#D4AF37', ui:'#178A52', uiText:'#F2FFF8' },
    rimShape:'tsuba8', team:'cn', mapRegion:'china', glyphGrad:['#6EE7B7', '#1FA463', '#0B5E3A'],
    pieces8:{ e1:'liuBei', d1:'zhaoYun', b1:'shuRider', g1:'shuRider', c1:'shuStrategist', f1:'shuStrategist',
              a1:'shuGeneral', h1:'shuGeneral', pawn:'shuSoldier' },
    starter:[], deck:[], unlock:{},          // no cards: V3 has no hand (D4); kept empty so legacy code paths stay safe
    battleCry:'For the Han!', perilText:'Emperor in peril'
  };
  Object.assign(CHARACTERS, {
    liuBei:        { name:'Liu Bei', dates:'161–223', kind:'named', army:'china', cls:'K', token:'cut/china-king.webp', portrait:'cut/china-king.webp',
                     hook:'A sandal-seller of royal blood who founded Shu Han and became its emperor in 221.',
                     facts:['Born in Zhuo County, he claimed descent from a Han prince.','Allied with Sun Quan to beat Cao Cao at Red Cliffs, 208.','Died at Baidicheng in 223, leaving his son to Zhuge Liang.'], source:'Chen Shou, Records of the Three Kingdoms' },
    zhaoYun:       { name:'Zhao Yun', dates:'d. 229', kind:'named', army:'china', cls:'Q', token:'cut/china-queen.webp',
                     hook:'At Changban in 208 he carried Liu Bei\'s baby son to safety.',
                     facts:['Courtesy name Zilong, from Changshan.','Protected Lady Gan and the infant Liu Shan at Changban.','Led a decoy army on Zhuge Liang\'s first northern campaign, 228.'], source:'Chen Shou, Records of the Three Kingdoms' },
    shuRider:      { name:'Shu cavalry', kind:'class', army:'china', cls:'N', token:'cut/china-knight.webp',
                     hook:'Liu Bei\'s horsemen, led by generals like Guan Yu and Ma Chao.', facts:['Ma Chao brought riders from the north-west.'], source:'Records of the Three Kingdoms' },
    shuStrategist: { name:'Shu strategist', kind:'class', army:'china', cls:'B', token:'cut/china-bishop.webp',
                     hook:'Advisers who won with plans as much as swords.', facts:['Zhuge Liang and Pang Tong were called the Sleeping Dragon and the Young Phoenix.'], source:'Records of the Three Kingdoms' },
    shuGeneral:    { name:'Shu general', kind:'class', army:'china', cls:'R', token:'cut/china-rook.webp',
                     hook:'Veteran commanders who held bridges, passes and mountains.', facts:['Zhang Fei held the bridge at Changban in 208.'], source:'Records of the Three Kingdoms' },
    shuSoldier:    { name:'Shu soldier', kind:'class', army:'china', cls:'P', token:'cut/china-pawn.webp',
                     hook:'Spearmen and crossbowmen of Shu Han.', facts:['Shu armies marched over the mountain plank roads of Hanzhong.'], source:'Records of the Three Kingdoms' }
  });
  SPECIALS.china = {
    K: sp('hanBanner', 'safe', 'Han Banner', 'Знамя Хань', 'The red banner of the Han still flies.', 'Красное знамя Хань ещё реет.'),
    Q: sp('changbanCharge', 'dmg', 'Changban Charge', 'Натиск у Чанбаня', 'Through Cao Cao\'s riders with the baby prince.', 'Сквозь конницу Цао Цао — с маленьким принцем.'),
    N: sp('tigerCharge', 'crit', 'Tiger General\'s Charge', 'Натиск генерала-тигра', 'The Five Tiger Generals of the old novel.', 'Пять генералов-тигров из старого романа.'),
    B: sp('eightTrigrams', 'dmg', 'Eight Trigrams', 'Восемь триграмм', 'Zhuge Liang\'s stone battle formation.', 'Каменный боевой строй Чжугэ Ляна.'),
    R: sp('bridgeRoar', 'dmg', 'Bridge Roar', 'Рёв на мосту', 'One shout at Changban Bridge, and no one came.', 'Один крик на Чанбаньском мосту — и никто не подошёл.'),
    P: sp('crossbowVolley', 'dmg', 'Repeating Crossbow', 'Многозарядный арбалет', 'Zhuge Liang\'s crossbow: ten bolts at once.', 'Арбалет Чжугэ Ляна: десять болтов разом.')
  };
  (function () {
    const SW = {
      K:{ en:'3 ❤, royal armour, 10% defence. Moves one square; if he falls, you lose.', ru:'3 ❤, царская броня, защита 10%. Ходит на одну клетку; падёт — проигрыш.' },
      Q:{ en:'Any distance, any line, +10% accuracy. Only 2 ❤:', ru:'Любое расстояние, любая линия, меткость +10%. Всего 2 ❤:' },
      N:{ en:'Jumps over anyone, 2 damage, +5% accuracy. Only 2 ❤:', ru:'Прыгает через всех, урон 2, меткость +5%. Всего 2 ❤:' },
      B:{ en:'Shoots along diagonals, +5% accuracy. 1 damage, 2 ❤:', ru:'Бьёт по диагоналям, меткость +5%. Урон 1, 2 ❤:' },
      R:{ en:'3 ❤, 5% defence, sweeps whole rows.', ru:'3 ❤, защита 5%, простреливает целые линии.' },
      P:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤:', ru:'Дешёвая стена; на дальнем краю становится ферзём. 1 ❤:' }
    };
    function sw(cls, en, ru) {      // after a full stop the person's line starts with a capital letter
      const cap = function (pre, t) { return /\.$/.test(pre) ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
      return { en: SW[cls].en + ' ' + cap(SW[cls].en, en), ru: SW[cls].ru + ' ' + cap(SW[cls].ru, ru) };
    }
    function d(en, ru) { return { en, ru: ru || en }; }
    function v(type, f0, syl, rough, x) { return Object.assign({ type, f0, syl, rough }, x || {}); }
    ROSTER.china = {
    K: { sq8:'e1', cls:'K', art:'china-king', mirror:false, real:true, src:'record',
      name:{ en:'Liu Bei', ru:'Лю Бэй' }, title:{ en:'Founder of Shu Han', ru:'Основатель Шу-Хань' },
      dates:d('161–223'), trait:{ en:'Kind-hearted', ru:'Человечный' },
      sw:sw('K', 'He lost many battles and still won a kingdom: keep him safe and let his friends fight.', 'Он проиграл много битв и всё равно добыл царство: береги его, пусть бьются друзья.'),
      note:{ en:'A poor relative of the Han emperors who sold straw sandals as a boy. With loyal friends he built the state of Shu Han and became its emperor in 221.',
             ru:'Бедный родственник ханьских императоров, в детстве торговал соломенными сандалиями. С верными друзьями он создал царство Шу-Хань и в 221 году стал его императором.' },
      history:{ en:[
        'Liu Bei was born in 161 in Zhuo County, near today\'s Beijing. His family claimed descent from a Han prince, but they were poor, and young Liu Bei sold straw sandals and mats.',
        'When the Yellow Turban rebellion broke out in 184 he raised a band of volunteers. Guan Yu and Zhang Fei joined him and stayed at his side for life. In the old novel the three swear brotherhood in a peach garden.',
        'In 208 he allied with Sun Quan, and together they beat Cao Cao\'s great fleet at Red Cliffs. Liu Bei then took Jing and Yi provinces and, in 221, declared himself emperor of Han at Chengdu.',
        'To avenge Guan Yu he attacked Wu and was badly beaten at Yiling in 222. He died at Baidicheng in 223, asking Zhuge Liang to look after his son.' ],
        ru:[
        'Лю Бэй родился в 161 году в уезде Чжо, недалеко от нынешнего Пекина. Его род вёл начало от ханьского князя, но жил бедно, и юный Лю Бэй продавал соломенные сандалии и циновки.',
        'Когда в 184 году вспыхнуло восстание Жёлтых повязок, он собрал отряд добровольцев. К нему пришли Гуань Юй и Чжан Фэй и остались с ним на всю жизнь. В старом романе трое клянутся в братстве в персиковом саду.',
        'В 208 году он заключил союз с Сунь Цюанем, и вместе они разбили огромный флот Цао Цао у Красной скалы. Потом Лю Бэй занял провинции Цзин и И, а в 221 году провозгласил себя ханьским императором в Чэнду.',
        'Чтобы отомстить за Гуань Юя, он пошёл на царство У и был тяжело разбит при Илине в 222 году. Он умер в Байдичэне в 223 году, поручив сына Чжугэ Ляну.' ] },
      places:[ ['Zhuo County','Уезд Чжо',39.49,115.97,'Born here, 161','Здесь родился, 161'],
               ['Red Cliffs (Chibi)','Красная скала (Чиби)',29.72,113.88,'The great river battle, 208','Великая битва на реке, 208'],
               ['Chengdu','Чэнду',30.66,104.07,'His capital as emperor, 221','Его столица, 221'],
               ['Baidicheng','Байдичэн',31.04,109.57,'Died here, 223','Здесь умер, 223'] ],
      cry:{ en:'For the Han!', ru:'За Хань!' }, voice:v('man', 112, 'ha n', .25, { tail:'army' }) },

    Q: { sq8:'d1', cls:'Q', art:'china-queen', mirror:false, real:true, src:'record',
      name:{ en:'Zhao Yun', ru:'Чжао Юнь' }, title:{ en:'Saviour at Changban', ru:'Спаситель при Чанбане' },
      dates:{ en:'died 229', ru:'ум. 229' }, trait:{ en:'Loyal', ru:'Верный' },
      sw:sw('Q', 'strike from far away and finish wounded foes.', 'бей издалека и добивай раненых.'),
      note:{ en:'Liu Bei\'s bodyguard general. At Changban in 208 he carried Liu Bei\'s baby son to safety while enemy cavalry chased them.',
             ru:'Генерал-телохранитель Лю Бэя. При Чанбане в 208 году он вынес в безопасность маленького сына Лю Бэя, пока их гнала вражеская конница.' },
      history:{ en:[
        'Zhao Yun, called Zilong, came from Changshan in the north. He joined Liu Bei early and became the commander of his personal guard.',
        'In 208 Cao Cao\'s riders caught Liu Bei\'s fleeing people at Changban. The official history says Zhao Yun carried the infant Liu Shan in his arms and protected Lady Gan, the boy\'s mother.',
        'In the old novel he rides alone through the whole enemy army with the baby tucked into his armour.',
        'In 228 he led a decoy army on Zhuge Liang\'s first northern campaign. He lost the battle but brought his men home in good order. He died in 229.' ],
        ru:[
        'Чжао Юнь по прозванию Цзылун был родом из Чаншаня на севере. Он рано пришёл к Лю Бэю и стал начальником его личной охраны.',
        'В 208 году всадники Цао Цао настигли беженцев Лю Бэя при Чанбане. Официальная история говорит, что Чжао Юнь нёс на руках младенца Лю Шаня и защищал госпожу Гань, мать мальчика.',
        'В старом романе он один прорывается сквозь всё вражеское войско, спрятав младенца под доспехом.',
        'В 228 году он вёл отвлекающее войско в первом северном походе Чжугэ Ляна. Битву он проиграл, но привёл своих людей домой в порядке. Он умер в 229 году.' ] },
      places:[ ['Changshan (Zhengding)','Чаншань (Чжэндин)',38.15,114.57,'His home','Его родина'],
               ['Changban (Dangyang)','Чанбань (Данъян)',30.82,111.79,'Saved the baby prince, 208','Спас маленького принца, 208'],
               ['Chengdu','Чэнду',30.66,104.07,'Served the Shu court','Служил при дворе Шу'] ],
      cry:{ en:'I am Zhao Zilong!', ru:'Я — Чжао Цзылун!' }, voice:v('man', 136, 'zi lo ng', .1) },

    N1: { sq8:'b1', cls:'N', art:'china-knight', mirror:false, real:true, src:'record',
      name:{ en:'Guan Yu', ru:'Гуань Юй' }, title:{ en:'Lord of the Beard', ru:'Господин Борода' },
      dates:{ en:'died 220', ru:'ум. 220' }, trait:{ en:'Honourable', ru:'Благородный' },
      sw:sw('N', 'he hits hard, then stands alone in the open.', 'бьёт сильно, но потом стоит один на виду.'),
      note:{ en:'Liu Bei\'s most famous general, praised for his loyalty and his long beard. Centuries later the Chinese began to worship him as Guan Di, a god of loyalty and war.',
             ru:'Самый знаменитый генерал Лю Бэя, прославленный верностью и длинной бородой. Через века китайцы стали почитать его как Гуань-ди, бога верности и войны.' },
      history:{ en:[
        'Guan Yu came from Hedong in the north-west and joined Liu Bei in the 180s. Zhuge Liang called him "the Beard" because of his magnificent beard.',
        'In 200 he was captured by Cao Cao, who treated him with honour. Guan Yu repaid him by killing the enemy general Yan Liang at Baima, then rode back to Liu Bei.',
        'Left to guard Jing province, in 219 he flooded and captured a whole army at Fancheng. But while he was away, Lü Meng of Wu seized his base at Jiangling. Guan Yu was caught and executed early in 220.',
        'His big curved halberd, the Green Dragon Crescent Blade, comes from the old novel. Temples to him stand all over China.' ],
        ru:[
        'Гуань Юй был родом из Хэдуна на северо-западе и пришёл к Лю Бэю в 180-х годах. Чжугэ Лян называл его «Бородой» за великолепную бороду.',
        'В 200 году его взял в плен Цао Цао и обращался с ним с почётом. Гуань Юй отплатил ему, убив вражеского генерала Янь Ляна при Байма, а потом ускакал обратно к Лю Бэю.',
        'Оставленный охранять провинцию Цзин, в 219 году он затопил и пленил целое войско при Фаньчэне. Но пока его не было, Люй Мэн из царства У захватил его базу Цзянлин. Гуань Юя схватили и казнили в начале 220 года.',
        'Его большая изогнутая алебарда «Зелёный дракон» взята из старого романа. Храмы в его честь стоят по всему Китаю.' ] },
      places:[ ['Xie County (Yuncheng)','Уезд Се (Юньчэн)',35.03,111.0,'His home','Его родина'],
               ['Fancheng (Xiangyang)','Фаньчэн (Сянъян)',32.04,112.14,'The flood victory, 219','Победа наводнением, 219'],
               ['Jiangling','Цзянлин',30.35,112.19,'The base he lost, 219','База, которую он потерял, 219'] ],
      cry:{ en:'Behold the beard!', ru:'Узрите бороду!' }, voice:v('man', 99, 'lo ng', .4) },

    N2: { sq8:'g1', cls:'N', art:'china-knight', mirror:true, real:true, src:'record',
      name:{ en:'Ma Chao', ru:'Ма Чао' }, title:{ en:'Rider of the West', ru:'Всадник Запада' },
      dates:d('176–222'), trait:{ en:'Bold', ru:'Дерзкий' },
      sw:sw('N', 'jump in, strike, and hope someone covers him.', 'прыгни, ударь и надейся, что его прикроют.'),
      note:{ en:'A famous horseman from the north-west who once fought Cao Cao himself. When he joined Liu Bei in 214, the defenders of Chengdu were so frightened that the city surrendered.',
             ru:'Знаменитый всадник с северо-запада, бившийся с самим Цао Цао. Когда в 214 году он перешёл к Лю Бэю, защитники Чэнду так испугались, что город сдался.' },
      history:{ en:[
        'Ma Chao was the son of Ma Teng, a warlord of Liang province on the north-western frontier, where riders learned war on the steppe.',
        'In 211 he rose against Cao Cao and fought him at Tong Pass. Cao Cao won by setting Ma Chao and his ally Han Sui against each other.',
        'After years on the run, Ma Chao joined Liu Bei during the siege of Chengdu in 214. The city\'s ruler, Liu Zhang, surrendered soon after he arrived.',
        'Liu Bei made him General of Cavalry. Ma Chao died in 222, aged 47, asking Liu Bei to look after his cousin Ma Dai.' ],
        ru:[
        'Ма Чао был сыном Ма Тэна, военачальника провинции Лян на северо-западной границе, где всадники учились войне в степи.',
        'В 211 году он восстал против Цао Цао и сражался с ним у заставы Тунгуань. Цао Цао победил, поссорив Ма Чао с его союзником Хань Суем.',
        'После долгих скитаний Ма Чао перешёл к Лю Бэю во время осады Чэнду в 214 году. Правитель города Лю Чжан вскоре после его прихода сдался.',
        'Лю Бэй назначил его генералом конницы. Ма Чао умер в 222 году в 47 лет, попросив Лю Бэя позаботиться о его двоюродном брате Ма Дае.' ] },
      places:[ ['Tong Pass (Tongguan)','Застава Тунгуань',34.54,110.25,'Fought Cao Cao, 211','Бился с Цао Цао, 211'],
               ['Chengdu','Чэнду',30.66,104.07,'Joined Liu Bei here, 214','Здесь перешёл к Лю Бэю, 214'] ],
      cry:{ en:'Splendid Ma Chao!', ru:'Блистательный Ма Чао!' }, voice:v('man', 124, 'ma a', .35) },

    B1: { sq8:'c1', cls:'B', art:'china-bishop', mirror:false, real:true, src:'record',
      name:{ en:'Zhuge Liang', ru:'Чжугэ Лян' }, title:{ en:'Sleeping Dragon', ru:'Спящий дракон' },
      dates:d('181–234'), trait:{ en:'Wise', ru:'Мудрый' },
      sw:sw('B', 'the brain of the army, so keep him behind the spears.', 'мозг армии, держи его за копьями.'),
      note:{ en:'The most famous strategist in Chinese history. He planned Liu Bei\'s rise, then ran Shu Han as chancellor and led its armies north until his death in 234.',
             ru:'Самый знаменитый стратег в истории Китая. Он задумал возвышение Лю Бэя, потом правил Шу-Хань как канцлер и водил его армии на север до самой смерти в 234 году.' },
      history:{ en:[
        'Zhuge Liang, called Kongming, lived quietly as a farmer-scholar at Longzhong. People called him the Sleeping Dragon, a great talent waiting to wake.',
        'In 207 Liu Bei visited his thatched hut three times before they met; Zhuge Liang wrote about it himself. He laid out a plan: ally with Wu, take the west, then strike north.',
        'After Liu Bei died, Zhuge Liang governed Shu as chancellor. He pacified the south in 225 and led campaigns north against Wei from 228. He is said to have improved a crossbow that shot ten bolts at once.',
        'He fell ill and died in camp on the Wuzhang Plains in 234. In the old novel he also borrows enemy arrows with straw boats and calls up the east wind at Red Cliffs.' ],
        ru:[
        'Чжугэ Лян по прозванию Кунмин тихо жил учёным-земледельцем в Лунчжуне. Люди звали его Спящим драконом — великим талантом, который ждёт пробуждения.',
        'В 207 году Лю Бэй трижды приходил к его соломенной хижине, прежде чем они встретились; Чжугэ Лян сам написал об этом. Он изложил план: союз с У, захват запада, потом удар на север.',
        'После смерти Лю Бэя Чжугэ Лян правил Шу как канцлер. В 225 году он усмирил юг, а с 228-го водил походы на север против Вэй. Говорят, он улучшил арбалет, стрелявший десятью болтами разом.',
        'Он заболел и умер в лагере на равнине Учжан в 234 году. В старом романе он ещё и «одалживает» вражеские стрелы на соломенных лодках и вызывает восточный ветер у Красной скалы.' ] },
      places:[ ['Longzhong (Xiangyang)','Лунчжун (Сянъян)',32.02,112.05,'His thatched hut','Его соломенная хижина'],
               ['Chengdu','Чэнду',30.66,104.07,'Ruled Shu as chancellor','Правил Шу как канцлер'],
               ['Wuzhang Plains','Равнина Учжан',34.27,107.62,'Died in camp, 234','Умер в лагере, 234'] ],
      cry:{ en:'As the stars foretold!', ru:'Как предсказали звёзды!' }, voice:v('man', 121, 'wo lo ng', 0) },

    B2: { sq8:'f1', cls:'B', art:'china-bishop', mirror:true, real:true, src:'record',
      name:{ en:'Pang Tong', ru:'Пан Тун' }, title:{ en:'Young Phoenix', ru:'Птенец феникса' },
      dates:d('179–214'), trait:{ en:'Daring', ru:'Смелый' },
      sw:sw('B', 'bright but fragile, so never leave him in front.', 'умён, но хрупок: не выставляй его вперёд.'),
      note:{ en:'Zhuge Liang\'s rival in brilliance. He urged Liu Bei to take the rich west of China and was killed by an arrow at the siege of Luocheng in 214, aged 36.',
             ru:'Соперник Чжугэ Ляна в уме. Он убедил Лю Бэя взять богатый запад Китая и погиб от стрелы при осаде Лочэна в 214 году, в 36 лет.' },
      history:{ en:[
        'Pang Tong, called Shiyuan, came from Xiangyang. A famous teacher named him the Young Phoenix, just as Zhuge Liang was the Sleeping Dragon.',
        'Liu Bei first gave him a small county to run, and Pang Tong did it badly. Lu Su and Zhuge Liang told Liu Bei he was wasting a genius, and Liu Bei made him a top adviser.',
        'Pang Tong planned the march into Yi province in the west. During the siege of Luocheng in 214 he was hit by a stray arrow and died. Liu Bei wept whenever his name was spoken.' ],
        ru:[
        'Пан Тун по прозванию Шиюань был родом из Сянъяна. Знаменитый учитель назвал его Птенцом феникса, как Чжугэ Ляна — Спящим драконом.',
        'Сначала Лю Бэй дал ему управлять маленьким уездом, и Пан Тун справился плохо. Лу Су и Чжугэ Лян сказали Лю Бэю, что он губит гения, и Лю Бэй сделал его главным советником.',
        'Пан Тун задумал поход в провинцию И на западе. При осаде Лочэна в 214 году его сразила шальная стрела. Лю Бэй плакал всякий раз, когда слышал его имя.' ] },
      places:[ ['Xiangyang','Сянъян',32.04,112.14,'His home','Его родина'],
               ['Luocheng','Лочэн',30.99,104.25,'Fell at the siege, 214','Погиб при осаде, 214'] ],
      cry:{ en:'The phoenix rises!', ru:'Феникс взлетает!' }, voice:v('man', 129, 'fe ng', .1) },

    R1: { sq8:'a1', cls:'R', art:'china-rook', mirror:false, real:true, src:'record',
      name:{ en:'Zhang Fei', ru:'Чжан Фэй' }, title:{ en:'Hero of Changban Bridge', ru:'Герой Чанбаньского моста' },
      dates:{ en:'died 221', ru:'ум. 221' }, trait:{ en:'Fierce', ru:'Свирепый' },
      sw:sw('R', 'a wall nobody wants to touch; open a road and let him roar.', 'стена, которую никто не хочет трогать; открой ему дорогу — и пусть ревёт.'),
      note:{ en:'Liu Bei\'s fierce companion from Zhuo County. In 208 he held a bridge at Changban with twenty riders, and the whole enemy army stopped.',
             ru:'Свирепый товарищ Лю Бэя из уезда Чжо. В 208 году он с двадцатью всадниками удержал мост при Чанбане, и всё вражеское войско остановилось.' },
      history:{ en:[
        'Zhang Fei, called Yide, came from Zhuo County like Liu Bei and followed him from the very beginning, together with Guan Yu.',
        'At Changban in 208 he guarded the rear with only twenty horsemen. He broke the bridge, glared over the river and shouted: "I am Zhang Yide! Come and fight to the death!" No one dared.',
        'In the west he captured the old general Yan Yan and, impressed by his courage, set him free with honour. In 215 he beat Cao Cao\'s general Zhang He at Baxi.',
        'He was harsh to his own men. In 221, just before the war with Wu, two of his officers killed him in his tent.' ],
        ru:[
        'Чжан Фэй по прозванию Идэ был, как и Лю Бэй, из уезда Чжо и шёл за ним с самого начала, вместе с Гуань Юем.',
        'При Чанбане в 208 году он прикрывал отход всего с двадцатью всадниками. Он разрушил мост, грозно посмотрел через реку и крикнул: «Я — Чжан Идэ! Идите и бейтесь насмерть!» Никто не осмелился.',
        'На западе он взял в плен старого генерала Янь Яня и, восхищённый его храбростью, с почётом отпустил. В 215 году он разбил генерала Цао Цао Чжан Хэ при Баси.',
        'Со своими людьми он был суров. В 221 году, перед самой войной с У, двое его командиров убили его в шатре.' ] },
      places:[ ['Zhuo County','Уезд Чжо',39.49,115.97,'His home','Его родина'],
               ['Changban Bridge (Dangyang)','Мост Чанбань (Данъян)',30.82,111.79,'Held the bridge, 208','Удержал мост, 208'],
               ['Langzhong','Ланьчжун',31.58,105.97,'His post and his tomb','Его пост и его могила'] ],
      cry:{ en:'Who dares fight Zhang Fei?', ru:'Кто посмеет биться с Чжан Фэем?' }, voice:v('giant', 88, 'ya a', .7, { len:1.3 }) },

    R2: { sq8:'h1', cls:'R', art:'china-rook', mirror:true, real:true, src:'record',
      name:{ en:'Huang Zhong', ru:'Хуан Чжун' }, title:{ en:'The Old General', ru:'Старый генерал' },
      dates:{ en:'died 220', ru:'ум. 220' }, trait:{ en:'Tireless', ru:'Неутомимый' },
      sw:sw('R', 'slow to start but hard to stop: bring him in once the board opens.', 'медленно разгоняется, но его трудно остановить: введи его, когда доска откроется.'),
      note:{ en:'A veteran general who joined Liu Bei late. At Mount Dingjun in 219 he charged downhill and killed Cao Cao\'s commander Xiahou Yuan.',
             ru:'Генерал-ветеран, поздно пришедший к Лю Бэю. На горе Динцзюнь в 219 году он ударил с горы и убил полководца Цао Цао Сяхоу Юаня.' },
      history:{ en:[
        'Huang Zhong, called Hansheng, served in Jing province near Changsha before he joined Liu Bei around 209.',
        'In 219, during the war for Hanzhong, his troops charged down from Mount Dingjun with drums and shouts. They broke the enemy and killed Xiahou Yuan, one of Cao Cao\'s best generals.',
        'When Liu Bei ranked him beside Guan Yu, Guan Yu grumbled that a great man should not stand next to "an old soldier". Huang Zhong died in 220; the old novel makes him a white-haired archer who never missed.' ],
        ru:[
        'Хуан Чжун по прозванию Ханьшэн служил в провинции Цзин близ Чанши, прежде чем около 209 года перешёл к Лю Бэю.',
        'В 219 году, в войне за Ханьчжун, его воины с барабанами и криками ударили с горы Динцзюнь. Они опрокинули врага и убили Сяхоу Юаня, одного из лучших генералов Цао Цао.',
        'Когда Лю Бэй поставил его рядом с Гуань Юем, Гуань Юй проворчал, что великому мужу не пристало стоять рядом со «старым солдатом». Хуан Чжун умер в 220 году; старый роман делает его седым лучником, не знавшим промаха.' ] },
      places:[ ['Changsha','Чанша',28.23,112.94,'Where he served first','Где он служил сначала'],
               ['Mount Dingjun','Гора Динцзюнь',33.13,106.69,'His great charge, 219','Его великий удар, 219'] ],
      cry:{ en:'Old, not slow!', ru:'Стар, да не слаб!' }, voice:v('old', 96, 'ha ha', .35) },

    P1: { sq8:'a2', cls:'P', art:'china-pawn', mirror:true, real:true, src:'record',
      name:{ en:'Wei Yan', ru:'Вэй Янь' }, title:{ en:'Lover of Shortcuts', ru:'Любитель коротких путей' },
      dates:{ en:'died 234', ru:'ум. 234' }, trait:{ en:'Proud', ru:'Гордый' },
      sw:sw('P', 'brave and pushy; don\'t let him run ahead alone.', 'храбрый и напористый; не пускай его вперёд одного.'),
      note:{ en:'A bold general who guarded Hanzhong for Liu Bei. He wanted to take ten thousand men through the Ziwu Valley to grab Chang\'an by surprise; Zhuge Liang said no.',
             ru:'Смелый генерал, охранявший Ханьчжун для Лю Бэя. Он хотел провести десять тысяч воинов через долину Цзыу и внезапно взять Чанъань; Чжугэ Лян отказал.' },
      history:{ en:[
        'Wei Yan rose from Liu Bei\'s personal followers. In 219 Liu Bei surprised everyone by making him governor of Hanzhong instead of Zhang Fei.',
        'On the northern campaigns he kept asking for a daring shortcut through the Ziwu Valley. Zhuge Liang thought it too risky and refused every time.',
        'When Zhuge Liang died in 234, Wei Yan quarrelled with the official Yang Yi over who should lead the army home. He was chased down and killed by Ma Dai.' ],
        ru:[
        'Вэй Янь вышел из личной свиты Лю Бэя. В 219 году Лю Бэй всех удивил, назначив его правителем Ханьчжуна вместо Чжан Фэя.',
        'В северных походах он всё просил разрешения на дерзкий короткий путь через долину Цзыу. Чжугэ Лян считал это слишком опасным и каждый раз отказывал.',
        'Когда в 234 году Чжугэ Лян умер, Вэй Янь поссорился с чиновником Ян И из-за того, кто поведёт армию домой. Его догнал и убил Ма Дай.' ] },
      places:[ ['Hanzhong','Ханьчжун',33.07,107.03,'Governor here, 219','Здесь правитель, 219'],
               ['Wuzhang Plains','Равнина Учжан',34.27,107.62,'The last quarrel, 234','Последняя ссора, 234'] ],
      cry:{ en:'Shortcut! Trust me!', ru:'Срежем! Доверьтесь мне!' }, voice:v('man', 127, 'zi wu', .3) },

    P2: { sq8:'b2', cls:'P', art:'china-pawn', mirror:false, real:true, src:'record',
      name:{ en:'Jiang Wei', ru:'Цзян Вэй' }, title:{ en:'The Chancellor\'s Heir', ru:'Наследник канцлера' },
      dates:d('202–264'), trait:{ en:'Stubborn', ru:'Упорный' },
      sw:sw('P', 'never gives up, but one hit still ends him.', 'никогда не сдаётся, но один удар всё равно его кончает.'),
      note:{ en:'A young officer of the enemy state Wei who changed sides in 228. Zhuge Liang trained him, and he went on to lead Shu\'s armies to the very end.',
             ru:'Молодой офицер вражеского царства Вэй, перешедший на сторону Шу в 228 году. Чжугэ Лян обучил его, и он водил армии Шу до самого конца.' },
      history:{ en:[
        'Jiang Wei, called Boyue, came from Tianshui. In 228, during Zhuge Liang\'s first northern campaign, he went over to Shu, and Zhuge Liang praised him as a rare talent.',
        'After Zhuge Liang\'s death he led campaign after campaign against Wei, often with little success and much grumbling at court.',
        'When Wei invaded in 263 he held the mountain pass at Jiange. But another Wei army slipped past, and the emperor Liu Shan surrendered. Jiang Wei plotted to restore Shu and was killed in 264.' ],
        ru:[
        'Цзян Вэй по прозванию Боюэ был из Тяньшуя. В 228 году, в первом северном походе Чжугэ Ляна, он перешёл к Шу, и Чжугэ Лян хвалил его как редкий талант.',
        'После смерти Чжугэ Ляна он водил поход за походом против Вэй, часто без успеха и под ворчание двора.',
        'Когда в 263 году Вэй вторглось, он удержал горный проход Цзяньгэ. Но другая армия Вэй прошла в обход, и император Лю Шань сдался. Цзян Вэй задумал возродить Шу и погиб в 264 году.' ] },
      places:[ ['Tianshui','Тяньшуй',34.58,105.72,'His home, left in 228','Родина, покинутая в 228'],
               ['Jiange (Sword Gate)','Цзяньгэ (Врата меча)',32.28,105.52,'Held the pass, 263','Удержал проход, 263'] ],
      cry:{ en:'Join us! I did!', ru:'Переходи к нам! Я перешёл!' }, voice:v('man', 141, 'cheng xi ang', .1) },

    P3: { sq8:'c2', cls:'P', art:'china-pawn', mirror:true, real:true, src:'record',
      name:{ en:'Guan Ping', ru:'Гуань Пин' }, title:{ en:'His Father\'s Shadow', ru:'Тень отца' },
      dates:{ en:'died 220', ru:'ум. 220' }, trait:{ en:'Devoted', ru:'Преданный' },
      sw:sw('P', 'stick him next to a big friend.', 'ставь его рядом с сильным другом.'),
      note:{ en:'Guan Yu\'s son. He fought beside his father in Jing province and shared his fate: both were captured by Wu and executed in 220.',
             ru:'Сын Гуань Юя. Он сражался рядом с отцом в провинции Цзин и разделил его судьбу: обоих взяли в плен воины У и казнили в 220 году.' },
      history:{ en:[
        'The official history says little about Guan Ping: he was Guan Yu\'s son and served with him in Jing province.',
        'When Wu took Jiangling in 219, father and son were trapped. They were captured together and put to death early in 220.',
        'In the old novel Guan Ping is an adopted son who carries his father\'s great blade into battle.' ],
        ru:[
        'Официальная история говорит о Гуань Пине немного: он был сыном Гуань Юя и служил с ним в провинции Цзин.',
        'Когда в 219 году царство У взяло Цзянлин, отец и сын оказались в ловушке. Их схватили вместе и казнили в начале 220 года.',
        'В старом романе Гуань Пин — приёмный сын, который носит в бой огромный клинок отца.' ] },
      places:[ ['Fancheng (Xiangyang)','Фаньчэн (Сянъян)',32.04,112.14,'Fought beside his father, 219','Бился рядом с отцом, 219'],
               ['Jiangling','Цзянлин',30.35,112.19,'The lost base, 219','Потерянная база, 219'] ],
      cry:{ en:'With you, father!', ru:'С тобой, отец!' }, voice:v('man', 152, 'fu qin', 0) },

    P4: { sq8:'d2', cls:'P', art:'china-pawn', mirror:false, real:true, src:'record',
      name:{ en:'Ma Dai', ru:'Ма Дай' }, title:{ en:'The Pursuer', ru:'Преследователь' },
      dates:{ en:'3rd century', ru:'III век' }, trait:{ en:'Quick', ru:'Быстрый' },
      sw:sw('P', 'fast to the chase; keep a friend behind him.', 'быстр в погоне; держи за ним друга.'),
      note:{ en:'Ma Chao\'s cousin, who carried on the family name after Ma Chao died. In 234 he chased down and killed the rebel general Wei Yan.',
             ru:'Двоюродный брат Ма Чао, продолживший род после его смерти. В 234 году он догнал и убил мятежного генерала Вэй Яня.' },
      history:{ en:[
        'Ma Dai rode with his cousin Ma Chao from the north-west. Dying in 222, Ma Chao asked Liu Bei to care for Ma Dai, the last of his clan.',
        'In 234, after Zhuge Liang\'s death, Wei Yan turned against the army\'s new leaders. Ma Dai was sent after him and cut him down.',
        'In the old novel Wei Yan shouts "Who dares kill me?" and Ma Dai answers "I dare!" from right behind him.' ],
        ru:[
        'Ма Дай скакал со своим двоюродным братом Ма Чао с северо-запада. Умирая в 222 году, Ма Чао попросил Лю Бэя позаботиться о Ма Дае — последнем из рода.',
        'В 234 году, после смерти Чжугэ Ляна, Вэй Янь пошёл против новых вождей армии. За ним послали Ма Дая, и тот его сразил.',
        'В старом романе Вэй Янь кричит: «Кто посмеет меня убить?» — а Ма Дай отвечает прямо у него за спиной: «Я посмею!»' ] },
      places:[ ['Hanzhong','Ханьчжун',33.07,107.03,'Shu\'s northern base','Северная база Шу'],
               ['Wuzhang Plains','Равнина Учжан',34.27,107.62,'The chase, 234','Погоня, 234'] ],
      cry:{ en:'I\'ll catch you!', ru:'Я тебя достану!' }, voice:v('man', 133, 'ma dai', .25) },

    P5: { sq8:'e2', cls:'P', art:'china-pawn', mirror:true, real:true, src:'record',
      name:{ en:'Ma Su', ru:'Ма Су' }, title:{ en:'The Man Who Lost Jieting', ru:'Тот, кто потерял Цзетин' },
      dates:d('190–228'), trait:{ en:'Overconfident', ru:'Самонадеянный' },
      sw:sw('P', 'he talks a great battle; keep him off the hilltop.', 'говорит о битвах красиво; не пускай его на вершину холма.'),
      note:{ en:'A brilliant talker whom Zhuge Liang trusted. At Jieting in 228 he camped on a hill against orders, lost his water and the battle, and was sentenced to death.',
             ru:'Блестящий говорун, которому доверял Чжугэ Лян. При Цзетине в 228 году он вопреки приказу встал лагерем на холме, лишился воды, проиграл битву и был приговорён к смерти.' },
      history:{ en:[
        'Ma Su, called Youchang, came from Yicheng and was a younger brother of Ma Liang. Zhuge Liang admired his talk of strategy, but Liu Bei warned that his words went beyond his ability.',
        'Before the southern campaign of 225 he advised: "Attack hearts, not cities." Zhuge Liang followed this advice.',
        'In 228 Zhuge Liang gave him the vanguard at Jieting. Ma Su ignored his orders and Wang Ping\'s warnings and camped on a hill. Zhang He cut him off from water and routed him.',
        'He was sentenced to death for the defeat. Zhuge Liang wept for him, then took the blame himself and asked to be demoted.' ],
        ru:[
        'Ма Су по прозванию Ючан был из Ичэна, младший брат Ма Ляна. Чжугэ Лян восхищался его рассуждениями о стратегии, но Лю Бэй предупреждал, что слова его больше его способностей.',
        'Перед южным походом 225 года он советовал: «Покоряй сердца, а не города». Чжугэ Лян последовал этому совету.',
        'В 228 году Чжугэ Лян доверил ему авангард у Цзетина. Ма Су нарушил приказ, не послушал Ван Пина и встал лагерем на холме. Чжан Хэ отрезал его от воды и разгромил.',
        'За поражение его приговорили к смерти. Чжугэ Лян плакал о нём, а потом взял вину на себя и попросил понизить его в чине.' ] },
      places:[ ['Yicheng','Ичэн',31.72,112.26,'Home of the Ma brothers','Родина братьев Ма'],
               ['Jieting','Цзетин',34.86,105.67,'Camped on the hill, 228','Встал на холме, 228'] ],
      cry:{ en:'Up the hill!', ru:'На холм!' }, voice:v('man', 132, 'shan shang', .1) },

    P6: { sq8:'f2', cls:'P', art:'china-pawn', mirror:false, real:true, src:'record',
      name:{ en:'Fa Zheng', ru:'Фа Чжэн' }, title:{ en:'The Planner of Hanzhong', ru:'Стратег Ханьчжуна' },
      dates:d('176–220'), trait:{ en:'Unforgiving', ru:'Злопамятный' },
      sw:sw('P', 'a planner in a pawn\'s place; one hit ends the plan.', 'стратег на месте пешки; один удар — и плану конец.'),
      note:{ en:'Liu Bei\'s strategist who planned the taking of Hanzhong. His plan at Dingjun Mountain in 219 cost Cao Cao his general Xiahou Yuan.',
             ru:'Стратег Лю Бэя, задумавший взятие Ханьчжуна. Его замысел у горы Динцзюнь в 219 году стоил Цао Цао генерала Сяхоу Юаня.' },
      history:{ en:[
        'Fa Zheng, called Xiaozhi, came from Mei County near Chang\'an. He served Liu Zhang in Yi province but felt wasted there, and helped bring Liu Bei into the west.',
        'He planned Liu Bei\'s campaign for Hanzhong. At Dingjun Mountain in 219 he told Liu Bei the moment had come; Huang Zhong charged and killed the Wei general Xiahou Yuan.',
        'The records say he repaid every kindness and every grudge. Cao Cao is said to have remarked that Liu Bei could not have made that plan alone.',
        'He died in 220, and Liu Bei gave him a posthumous title, the only official so honoured in Liu Bei\'s lifetime. After the defeat at Yiling, Zhuge Liang sighed that Fa Zheng could have stopped that war.' ],
        ru:[
        'Фа Чжэн по прозванию Сяочжи был из уезда Мэй близ Чанъаня. Он служил Лю Чжану в провинции И, но чувствовал себя там ненужным и помог привести Лю Бэя на запад.',
        'Он задумал поход Лю Бэя на Ханьчжун. У горы Динцзюнь в 219 году он сказал Лю Бэю, что час настал; Хуан Чжун ударил и убил вэйского генерала Сяхоу Юаня.',
        'Летописи говорят, что он отплачивал за каждую милость и за каждую обиду. Цао Цао, по рассказу, заметил, что сам Лю Бэй такого плана не придумал бы.',
        'Он умер в 220 году, и Лю Бэй дал ему посмертный титул — единственному сановнику, удостоенному этого при жизни Лю Бэя. После поражения при Илине Чжугэ Лян вздохнул, что Фа Чжэн мог бы остановить ту войну.' ] },
      places:[ ['Mei County','Уезд Мэй',34.27,107.75,'His home','Его родина'],
               ['Dingjun Mountain','Гора Динцзюнь',33.13,106.65,'His plan, 219','Его замысел, 219'],
               ['Chengdu','Чэнду',30.66,104.07,'Served Liu Bei here','Здесь служил Лю Бэю'] ],
      cry:{ en:'Now! Strike now!', ru:'Сейчас! Бей сейчас!' }, voice:v('man', 126, 'ke ji', .15) },

    P7: { sq8:'g2', cls:'P', art:'china-pawn', mirror:true, real:true, src:'record',
      name:{ en:'Ma Liang', ru:'Ма Лян' }, title:{ en:'White Eyebrows', ru:'Белые брови' },
      dates:d('187–222'), trait:{ en:'Gifted', ru:'Одарённый' },
      sw:sw('P', 'the best of five brothers, still only one life.', 'лучший из пяти братьев, но жизнь одна.'),
      note:{ en:'The best of the five Ma brothers, known by his white eyebrows. He won over the southern tribes for Liu Bei and was killed in the disaster at Yiling in 222.',
             ru:'Лучший из пяти братьев Ма, узнаваемый по белым бровям. Он привлёк на сторону Лю Бэя южные племена и погиб в разгроме при Илине в 222 году.' },
      history:{ en:[
        'Ma Liang, called Jichang, came from Yicheng. He and his four brothers were all talented, and people said: "Of the five Ma brothers, White Eyebrows is the best." He had white hairs in his eyebrows.',
        'He joined Liu Bei in Jing province and became a trusted adviser and a friend of Zhuge Liang.',
        'During Liu Bei\'s war against Wu he went to the Wuling region and won the local tribes over to Liu Bei\'s side.',
        'When Liu Bei was crushed at Yiling in 222, Ma Liang was killed. His younger brother was Ma Su. The saying left Chinese an idiom: "white eyebrows" for the best of a group.' ],
        ru:[
        'Ма Лян по прозванию Цзичан был из Ичэна. Он и четверо его братьев были талантливы, и люди говорили: «Из пяти братьев Ма лучший — Белые брови». В бровях у него были белые волоски.',
        'Он пришёл к Лю Бэю в провинции Цзин и стал доверенным советником и другом Чжугэ Ляна.',
        'Во время войны Лю Бэя с У он отправился в край Улин и привлёк местные племена на сторону Лю Бэя.',
        'Когда Лю Бэй был разбит при Илине в 222 году, Ма Лян погиб. Его младшим братом был Ма Су. От той поговорки в китайском осталось выражение «белые брови» — о лучшем из всех.' ] },
      places:[ ['Yicheng','Ичэн',31.72,112.26,'Home of the five brothers','Родина пяти братьев'],
               ['Wuling (Changde)','Улин (Чандэ)',29.03,111.70,'Won over the tribes','Привлёк племена'],
               ['Yiling (Yichang)','Илин (Ичан)',30.69,111.29,'Fell here, 222','Здесь погиб, 222'] ],
      cry:{ en:'White Eyebrows is here!', ru:'Белые брови здесь!' }, voice:v('man', 128, 'bai mei', .1) },

    P8: { sq8:'h2', cls:'P', art:'china-pawn', mirror:false, real:true, src:'record',
      name:{ en:'Liu Shan', ru:'Лю Шань' }, title:{ en:'The Last Emperor of Shu', ru:'Последний император Шу' },
      dates:d('207–271'), trait:{ en:'Carefree', ru:'Беспечный' },
      sw:sw('P', 'Zhao Yun carried him out of one battle already; someone may have to do it again.', 'Чжао Юнь уже однажды вынес его из битвы; возможно, придётся снова.'),
      note:{ en:'Liu Bei\'s son, carried to safety as a baby by Zhao Yun at Changban. He ruled Shu for forty years, then surrendered it to Wei in 263.',
             ru:'Сын Лю Бэя, которого младенцем вынес из битвы при Чанбане Чжао Юнь. Он правил Шу сорок лет, а в 263 году сдал его Вэй.' },
      history:{ en:[
        'Liu Shan, called A Dou as a child, was Liu Bei\'s son. At Changban in 208, when Cao Cao\'s riders overran Liu Bei\'s column, Zhao Yun carried the baby to safety.',
        'He became emperor of Shu Han in 223, aged sixteen, and left the government to Zhuge Liang, and later to others.',
        'In 263 a Wei army under Deng Ai reached Chengdu, and Liu Shan surrendered. He was taken to Luoyang and made Duke of Anle.',
        'Asked at a feast if he missed Shu, he is said to have answered that he was so happy there that he did not think of Shu. He died in 271.' ],
        ru:[
        'Лю Шань, в детстве А Доу, был сыном Лю Бэя. При Чанбане в 208 году, когда конница Цао Цао смяла колонну Лю Бэя, Чжао Юнь вынес младенца в безопасное место.',
        'Он стал императором Шу-Хань в 223 году, в шестнадцать лет, и оставил управление Чжугэ Ляну, а потом другим.',
        'В 263 году армия Вэй во главе с Дэн Аем подошла к Чэнду, и Лю Шань сдался. Его перевезли в Лоян и сделали гуном Аньлэ.',
        'Когда на пиру его спросили, скучает ли он по Шу, он, по рассказу, ответил, что ему здесь так весело, что о Шу он не думает. Он умер в 271 году.' ] },
      places:[ ['Changban (Dangyang)','Чанбань (Данъян)',30.82,111.79,'Rescued by Zhao Yun, 208','Спасён Чжао Юнем, 208'],
               ['Chengdu','Чэнду',30.66,104.07,'Ruled, then surrendered, 263','Правил и сдался, 263'],
               ['Luoyang','Лоян',34.62,112.45,'Lived out his days','Здесь дожил свой век'] ],
      cry:{ en:'I don\'t miss Shu!', ru:'По Шу не скучаю!' }, voice:v('man', 140, 'le bu', 0) }
    };
  })();
  /* === /V3:army:china === */

  /* === V5:supers (engine) — docs/V5-supers.md §1–§2: one signature super per roster hero === */
  /** the ten effect types + the «Натиск» fallback (§1). Every number is added to a TOTAL, to DAMAGE, or remaps a BAND;
   *  no type ever touches a face. aim = added to the attacker's total · exec = extra aim vs a wounded defender ·
   *  noBf = a backfire becomes a miss · pierce = the defender's DEF/Guard/Fort/Forest/Palisade lines are ignored ·
   *  dmg = +❤ on graze/hit/heavy (and a King crit) · sure = miss → graze, backfire → miss · reroll = a none/backfire
   *  first exchange is thrown again (two new seeded dice) · heal = attacker +❤ on a landing blow · ward = Guard +v until
   *  the owner's next turn · volley = the best other adjacent enemy with ≥ 2 ❤ loses 1 ❤ on a landing blow ·
   *  stun = a wounded surviving non-King defender skips its owner's next turn. */
  const SUPER_TYPES = {
    charge: { cost:5, aim:3, dmg:1, noBf:true },
    aim:    { cost:2, aim:3, noBf:true },
    pierce: { cost:2, aim:1, pierce:true, noBf:true },
    dmg:    { cost:4, aim:1, dmg:1 },
    sure:   { cost:2, aim:0, sure:true, noBf:true },
    reroll: { cost:2, aim:0, reroll:true },
    exec:   { cost:1, aim:1, exec:4, noBf:true },
    heal:   { cost:3, aim:2, heal:1, noBf:true },
    ward:   { cost:3, aim:1, ward:2, noBf:true },
    volley: { cost:3, aim:2, volley:1, noBf:true },
    stun:   { cost:3, aim:2, stun:true, noBf:true }
  };
  /** VFX sheet cells (§7), reading order of the 5×3 grid */
  const SUPER_VFX = ['fx_charge', 'fx_pierce', 'fx_cleave', 'fx_thunder', 'fx_bullseye', 'fx_fate', 'fx_hunt', 'fx_incense',
    'fx_shieldwall', 'fx_volley', 'fx_drum', 'fx_stomp', 'fx_smoke', 'fx_dragon', 'fx_wind'];
  function hs(type, en, ru, vfx, len, lru) { return { type, name:{ en, ru }, line:{ en:len, ru:lru }, vfx }; }
  /** HERO_SUPER['<army>.<slot>'] (§2): type, name, one-liner, VFX cell. RU names ≤ 14 characters, no Latin. */
  const HERO_SUPER = {
    'tokugawa.K':  hs('exec',   'Worth the Wait',     'Дождался!',      'fx_hunt',       'Waited sixty years. Can wait one more turn.', 'Ждал шестьдесят лет. Подождёт и ход.'),
    'tokugawa.Q':  hs('ward',   'We\'re Closed',      'Закрыто!',       'fx_shieldwall', 'Not even for my father-in-law.', 'Даже свёкру не открыла.'),
    'tokugawa.N1': hs('dmg',    'Red Devil',          'Красный чёрт',   'fx_cleave',     'Red armour hides the bruises.', 'В красных доспехах синяков не видно.'),
    'tokugawa.N2': hs('pierce', 'Dragonfly Cutter',   'Тонбокири',      'fx_pierce',     'A dragonfly landed on it. Once.', 'На него села стрекоза. Один раз.'),
    'tokugawa.B1': hs('sure',   'Calculated',         'Всё учтено',     'fx_bullseye',   'A year in a cell to think. Every shot counted.', 'Год в темнице на раздумья. Всё рассчитано.'),
    'tokugawa.B2': hs('reroll', 'Nobody Saw That',    'Никто не видел', 'fx_smoke',      'That miss? A ninja was never here.', 'Промах? Ниндзя здесь не было.'),
    'tokugawa.R1': hs('dmg',    'Last Stand',         'Последний бой',  'fx_thunder',    'Fushimi held. To the last man. Literally.', 'Фусими стоял. До последнего. Буквально.'),
    'tokugawa.R2': hs('stun',   'Musha-gaeshi',       'Муся-гаэси',     'fx_drum',       'The wall curves out. Climbers fall back.', 'Стена выгибается — и враг летит вниз.'),
    'tokugawa.P1': hs('aim',    'First Spear',        'Первое копьё',   'fx_charge',     'First at Shizugatake. First here too.', 'Первый при Сидзугатакэ. И тут первый.'),
    'tokugawa.P2': hs('aim',    'Life-Giving Sword',  'Меч жизни',      'fx_charge',     'The sword that gives life. Mostly to me.', 'Меч, дарующий жизнь. В основном мне.'),
    'tokugawa.P3': hs('exec',   'Told You So',        'Я же говорил!',  'fx_hunt',       'Wrote it all down. Will remind you.', 'Всё записал. Ещё напомнит.'),
    'tokugawa.P4': hs('stun',   'Join Our Side',      'Переходи к нам', 'fx_drum',       'Kobayakawa said yes. Eventually.', 'Кобаякава согласился. В итоге.'),
    'tokugawa.P5': hs('ward',   'Two Heavens',        'Два неба',       'fx_shieldwall', 'Two swords: one strikes, one guards.', 'Два меча: один бьёт, другой хранит.'),
    'tokugawa.P6': hs('heal',   'White Robes',        'Белые одежды',   'fx_incense',    'Dressed for death at Odawara. Walked out alive.', 'Под Одаварой оделся к смерти. Ушёл живым.'),
    'tokugawa.P7': hs('volley', 'Storm by Lunch',     'Штурм к обеду',  'fx_volley',     'Gifu took a day. You take a turn.', 'Гифу взял за день. Тебя — за ход.'),
    'tokugawa.P8': hs('reroll', 'Change of Heart',    'Я передумал',    'fx_fate',       'Er… whose side am I on? Again!', 'Э-э… а я за кого? Ещё раз!'),
    'maurya.K':    hs('ward',   'Peace Treaty',       'Мирный договор', 'fx_shieldwall', 'Peace, carved in stone. After Kalinga.', 'Мир, высеченный в камне. После Калинги.'),
    'maurya.Q':    hs('pierce', 'Across the Sea',     'Через море',     'fx_pierce',     'Carried a tree across the sea. Reaches you too.', 'Донесла дерево через море. Дотянется и до тебя.'),
    'maurya.N1':   hs('stun',   '500 Elephants',      'Пятьсот слонов', 'fx_stomp',      'Gave Seleucus 500. Kept the angry ones.', 'Селевку отдал пятьсот. Злых оставил.'),
    'maurya.N2':   hs('dmg',    'Foe-Slayer',         'Амитрагхата',    'fx_cleave',     'It\'s literally his title.', 'Это буквально его титул.'),
    'maurya.B1':   hs('reroll', 'Plan B',             'План Б',         'fx_fate',       'Also wrote plans C through Z.', 'Планы от В до Я тоже готовы.'),
    'maurya.B2':   hs('exec',   'Just Doing My Job',  'Долг службы',    'fx_hunt',       'Crowned one prince. Finishes the rest.', 'Одного царевича короновал. Остальных добьёт.'),
    'maurya.R1':   hs('ward',   'Walls of the Capital', 'Стены столицы', 'fx_shieldwall', '570 towers, 64 gates. All in the book.', '570 башен, 64 ворот. Всё записано.'),
    'maurya.R2':   hs('volley', 'Porus\'s Elephants', 'Слоны Пора',     'fx_volley',     'Alexander remembered these elephants.', 'Александр этих слонов запомнил.'),
    'maurya.P1':   hs('sure',   'The Middle Way',     'Срединный путь', 'fx_bullseye',   'Not a miss. Not a crit. Enlightened graze.', 'Не промах, не крит. Просветлённое ранение.'),
    'maurya.P2':   hs('heal',   'Mother\'s Gift',     'Дар матери',     'fx_incense',    'She gave her son his life. Gives you yours.', 'Подарила сыну жизнь. Подарит и тебе.'),
    'maurya.P3':   hs('stun',   'Lullaby',            'Колыбельная',    'fx_drum',       'Sings so well, enemies forget to move.', 'Поёт так, что враг забывает ходить.'),
    'maurya.P4':   hs('aim',    'Foresight',          'Прозорливость',  'fx_charge',     'Saw a famine twelve years long. Sees your gap.', 'Предвидел голод на двенадцать лет. Видит брешь.'),
    'maurya.P5':   hs('volley', 'Gifts for All',      'Дары всем',      'fx_volley',     'Her edict lists the gifts. And the neighbours.', 'В её указе — дары. И соседям достанется.'),
    'maurya.P6':   hs('reroll', 'Back to the Cave',   'Назад в пещеру', 'fx_smoke',      'Gave away caves. Keeps one for retries.', 'Раздарил пещеры. Одну оставил для повтора.'),
    'maurya.P7':   hs('aim',    'Ahimsa, Mostly',     'Ахимса… почти',  'fx_charge',     'Non-violence. With exceptions.', 'Ненасилие. С исключениями.'),
    'maurya.P8':   hs('dmg',    'Signet Ring',        'Перстень',       'fx_thunder',    'Lost his ring. Found a new master. Hits hard.', 'Потерял перстень, нашёл господина. Бьёт больно.'),
    'china.K':     hs('heal',   'Tears of Liu Bei',   'Слёзы Лю Бэя',   'fx_incense',    'Wept his way to an empire. Works on wounds.', 'Слезами взял царство. И раны лечит.'),
    'china.Q':     hs('pierce', 'I Am Zhao Zilong',   'Я Чжао Цзылун',  'fx_pierce',     'Through Cao Cao\'s army. With a baby.', 'Сквозь войско Цао Цао. С младенцем.'),
    'china.N1':    hs('dmg',    'Green Dragon',       'Зелёный дракон', 'fx_dragon',     'Eighty-two catties of polearm. Plus beard.', 'Восемьдесят два цзиня алебарды. И борода.'),
    'china.N2':    hs('aim',    'Liang Gallop',       'Лянский галоп',  'fx_charge',     'Made Cao Cao cut his own beard to escape.', 'Цао Цао бороду сбрил, лишь бы удрать.'),
    'china.B1':    hs('volley', 'Borrowed Arrows',    'Стрелы взаймы',  'fx_volley',     'Borrowed 100 000 from Cao Cao. Returning now.', 'Занял у Цао Цао сто тысяч. Возвращаю.'),
    'china.B2':    hs('reroll', 'From the Ashes',     'Из пепла',       'fx_wind',       'Phoenixes get a second try.', 'Фениксу положена вторая попытка.'),
    'china.R1':    hs('stun',   'Bridge Roar',        'Рык на мосту',   'fx_drum',       'One shout at Changban. Army reconsidered.', 'Один крик у Чанбаня — войско передумало.'),
    'china.R2':    hs('sure',   'Old, Not Blind',     'Стар, не слеп',  'fx_bullseye',   'An old soldier at Dingjun. Still hits.', 'Под Динцзюнем — старый солдат. Попадает.'),
    'china.P1':    hs('pierce', 'Shortcut',           'Короткий путь',  'fx_pierce',     'The Ziwu plan, finally approved.', 'План через Цзыу наконец одобрен.'),
    'china.P2':    hs('reroll', 'Ninth Time Lucky',   'Девятый поход',  'fx_fate',       'Eight northern campaigns. One more!', 'Восемь походов на север. Ещё один!'),
    'china.P3':    hs('ward',   'Father\'s Shadow',   'Тень отца',      'fx_shieldwall', 'Dad\'s got the beard. I\'ve got his back.', 'У отца борода. У меня — его спина.'),
    'china.P4':    hs('exec',   'I Dare!',            'Я посмею!',      'fx_hunt',       'Someone asked who dares. He did.', 'Кто-то спросил, кто посмеет. Он посмел.'),
    'china.P5':    hs('aim',    'Attack the Heart',   'Бей в сердце',   'fx_charge',     'Win hearts, not cities. This one is a heart.', 'Покоряй сердца, не города. Это — сердце.'),
    'china.P6':    hs('stun',   'Now Is the Time',    'Час настал',     'fx_drum',       'At Dingjun he picked the moment. This is it.', 'Под Динцзюнем он выбрал миг. Вот он.'),
    'china.P7':    hs('dmg',    'White Eyebrows',     'Белые брови',    'fx_thunder',    'Best of five brothers. Hits like all five.', 'Лучший из пяти братьев. Бьёт за всех пятерых.'),
    'china.P8':    hs('sure',   'Too Happy to Miss',  'Не скучаю',      'fx_bullseye',   'Doesn\'t miss Shu. Doesn\'t miss you either.', 'По Шу не скучает. И мимо не бьёт.')
  };
  const SUPER_CACHE = {};
  /** the full super record of a type: {id, type, cost, aim, …effect fields, name, line, vfx, rid} (frozen) */
  function superRecord(id, type, name, line, vfx, rid) {
    return Object.freeze(Object.assign({ id, type, rid: rid || null }, SUPER_TYPES[type], { name, line, vfx }));
  }
  /** the super a piece uses (§1.2): the roster hero's own super by piece.rid (a promoted pawn keeps it), else «Натиск».
   *  Accepts a piece object, a rid string ('china.Q') or a type id ('aim', for AI tables). */
  function superFor(piece) {
    const rid = typeof piece === 'string' ? piece : (piece && piece.rid) || null;
    const key = rid || 'charge';
    if (SUPER_CACHE[key]) return SUPER_CACHE[key];
    let r;
    const h = rid && HERO_SUPER[rid];
    if (h) r = superRecord(rid.replace('.', '_'), h.type, h.name, h.line, h.vfx, rid);
    else if (rid && SUPER_TYPES[rid] && rid !== 'charge') r = superRecord(rid, rid, { en: rid, ru: rid }, { en: '', ru: '' }, 'fx_charge', null);
    else r = superRecord('charge', 'charge', { en: 'Charge', ru: 'Натиск' },
      { en: '+3 to your die · +1 ❤ · no backfire', ru: '+3 к броску · +1 ❤ · без осечки' }, 'fx_charge', null);
    return (SUPER_CACHE[key] = r);
  }
  /* === /V5:supers (engine) === */

  /** stamps every army (including the block above): roster ids / cries / voices / bio alias, specials, army defaults, ARMY_IDS */
  const ARMY_IDS = [];
  (function finalize() {
    Object.keys(ARMIES).forEach(function (id) {
      const a = ARMIES[id];
      if (!a.team) a.team = id.slice(0, 2);
      if (!a.mapRegion) a.mapRegion = 'japan';
      if (!a.glyphGrad) a.glyphGrad = ['#C4B5FD', '#7C3AED', '#4C1D95'];
      ARMY_IDS.push(id);
    });
    Object.keys(SPECIALS).forEach(function (army) { Object.keys(SPECIALS[army]).forEach(function (cls) { normSpecial(SPECIALS[army][cls]); }); });
    Object.keys(ROSTER).forEach(function (army) {
      Object.keys(ROSTER[army]).forEach(function (slot) {
        const e = ROSTER[army][slot];
        e.id = army + '.' + slot; e.army = army; e.slot = slot;
        if (!e.cls) e.cls = slot[0];
        if (e.note && !e.bio) e.bio = e.note;
        const c = CRIES[e.id];
        if (c) { if (!e.cry) e.cry = c.cry; if (!e.voice) e.voice = c.voice; }
        if (!e.cry) e.cry = (CRY_CLASS[e.cls] || CRY_CLASS.P).cry;
        e.special = specialFor(army, e.cls).id;
        if (HERO_SUPER[e.id]) e.super = HERO_SUPER[e.id];      // V5 (docs/V5-supers.md §1.2)
      });
    });
    extendI18n();
  })();
  /** a voice record by id ('tokugawa.K', 'west.ukita', or 'class.P' for the generic class voice) → {type, f0, syl, …} | null */
  function voiceFor(id) {
    if (!id) return null;
    if (/^class\./.test(id)) { const c = CRY_CLASS[id.slice(6)]; return c ? c.voice : null; }
    const k = id.split('.'), e = ROSTER[k[0]] && ROSTER[k[0]][k[1]];
    if (e && e.voice) return e.voice;
    return CRIES[id] ? CRIES[id].voice : null;
  }

  /** AI BATTLE (the «command-freeze» mode, js/aibattle.js + js/ui-aibattle.js): a duel where you never move a unit — both armies
   *  auto-fight on the pure real-time engine and you command three lanes + a scarce purse of Commands, freezing time to read the
   *  odds and give an order. These are the mode's own knobs; the battlefield economy is stock V9 (no TREASURE_V8 override). */
  const AIB = {
    clockMs: 180000,          // a 3:00 match (snappier than BASH BATTLE's 5:00); the UI drives timeUp as usual
    toughen: 2.6,             // owner: castles were falling too fast — every structure (both Ставки, four towers) + every island fort gets ×this HP, so they outlast the first rushes
    paceMul: 0.6,             // owner «слишком быстро»: the whole battle (movement, fights, charge, clock) runs at this fraction of real time — a slower, readable, deliberate clash instead of a rushed scramble
    keepCentre: true,         // owner: the CENTRAL castle (island 'big') + its two lane towers never fall — they stay on the field all match
    enRoute: true,            // owner «лучники по пути должны стрелять, а не идти мимо»: a unit on a march / ordered to attack a tower first clears any foe blocking its path — a shooter holds in range and shoots, a melee unit peels off to strike — and only then reaches its point
    elixMul: 3.6,             // «динамичнее» + «чуть быстрее деплоить»: the passive elixir trickle (both sides) runs ×this, so reinforcement cards come ready ~3× faster — more clashes, quicker reinforcements
    reward: { village: { res: 'gold', n: 3 }, rice: { res: 'elixir', n: 2 }, fort: { res: 'gold', n: 4 }, castle: { res: 'elixir', n: 4 } },   // the one-off bonus a capture drops to the taker (depth: villages pay gold, rice fields + the castle pay elixir)
    playerLevel: 'warlord',   // kept for planMe (reference/tests); the player now drives p1 by hand
    tokens: { start: 3, cap: 6, regenMs: 22000, trailingRegenMs: 14000 },   // the Commands purse; regen is faster when you trail
    freeze: { maxHoldMs: 9000, cooldownMs: 1000 },                           // how long one freeze may hold, and the gap before the next
    recon: { cost: 1, revealMs: 7000 },                                      // a frozen tap lifts a lane's forest fog for a while
    cost: { attack: 1, hold: 0, storm: 2, bombard: 1, capture: 1, help: 2, retreat: 0, recon: 1 },   // Command cost per verb
    opening: { L: 'attack', C: 'attack', R: 'attack' },                      // all three lanes march at the gong (symmetric — so a per-lane order visibly changes ONLY that lane, never a privileged-lane illusion)
    comeback: { behindFrac: 0.35, tokenMul: 1.6 },                           // trailing in total base-HP by > behindFrac → tokens regen ×mul
    // owner COMMANDER tactics pass: a COMMANDER-ONLY combat-tuning block (threaded cfgFor → rs.cfg.bal; plain V9 / sims / the golden
    // fixture never set it, so veteran-vs-veteran stays byte-identical). It makes the rock-paper-scissors read on the field:
    //  · spearHold — a spear wall holds FAR harder vs cavalry (base SPEAR.holdBonus 2 → this): копейщики бьют конницу
    //  · riderVsFoot / riderVsShooter — cavalry rides down foot/archers and shooters/guns harder (base 4 / 3): конница сильнее всех, кроме копий
    //  · shieldGuard — the heavy (warrior-monk / shield) defender adds this to its defence d20: держит удар, вторым после конницы
    //  · bulletArmor — a ranged hit takes this × its normal HP off these types (bullet defence ↑): аркебузир / конница / тяжёлый
    bal: {
      hardStop: true,                                            // owner «3 минуты — жёсткий стоп»: no overtime; the engine itself ends at clockMs
      siegePts: { tower: 20, dmg: 30 },                        // owner «очки и победа — одно»: towers felled + enemy structure HP destroyed count in the points; the points decide at 3:00
      spearHold: 6,                                              // spear wall vs riders: +6 (was +2)
      pikeVsRider: 4,                                            // spearmen charging riders: +4 (the pike outreaches the sabre)
      riderVsFoot: 7, riderVsShooter: 6,                         // cavalry edge vs foot/archer +7, vs shooters/guns +6
      shieldGuard: 4,                                            // heavy holds: +4 to its defence roll
      bulletArmor: { horse: 0.5, shield: 0.45, grenadier: 0.65 }, // cavalry takes ½ bullet dmg, heavy ~0.45×, arquebusier 0.65×
      rangeMul: { cannon: 0.82 },                                // «пушки стреляют чуть короче»: cannon reach 760 → ~623 (drops the long, low-odds shots)
      wave: { horse: 6, shield: 3 },
      mix: { horse: 0.34, shield: 0.25 },                        // V14 «армии пропорциональны»: the auto-reinforcing side keeps riders ≤34% / heavies ≤25% of its field force
      caps: { units: 28, type: { horse: 12, shield: 9, foot: 10 } },   // V14 «намного больше лошадей и тяжёлых»: the field holds more riders / heavies
      speedMul: 1.1,                                             // V14 «скорость на 10% быстрее»: every figure walks ×1.1
      charge: { r: 160, mul: 1.3 },                              // V14 «атака = натиск»: the last 160 to the target at ×1.3 pace
      chain: 200,                                                // V14: a figure whose target fell takes the nearest foe within this
      formation: { gap: 30 },                                    // V14 «строй»: line / square (каре) / wedge (клин) spacing
      palisade: { cost: 3, max: 3, w: 100, depth: 60, def: 4, vsRider: 3, reach: 620 },   // V14 «частокол»: elixir, per side, width, cover depth, +def, +vs riders                             // «тяжёлых по 2, конницы по 4»: one deploy card lands this many (both sides; cost scales, capped at the bar)
      // «обходы флангов»: a blow into a figure's side +3, into its rear +5 (facing = its march, else toward the enemy edge)
      flank: { side: 3, rear: 5, sideCos: 0.45, rearCos: -0.35 },
      // «заманивание в глубину»: an attacker fighting > line past the middle, deep in the enemy half, is cut off from support: −2
      depth: { deep: 2, line: 150 },
      // «генерал окружён гвардией, его можно бросать в бой»: tap the General, then a point — he rides out with his guard (guard men
      // fall first, each adds guardPow to his defence); he strikes around himself; tap the Ставка to bring him home. Near him own
      // figures fight better (+aura attacking; +denseBonus more when ≥ dense crowd round him). His fall: −fallPts, morale fallFight.
      general: { guard: 4, guardPow: 1, speed: 34, escortR: 58, escortType: 'shield', contact: 20, strikeR: 64, strikePct: 100, strikeHit: 65, strikeMs: 1600,
        aura: 2, auraR: 240, dense: 5, denseBonus: 1, fallPts: 17, fallFight: -3, fallShot: -12 }
    },
    // owner «COMMANDER III» (= НАТИСК: the multi-agent redesign — real 3:00, climax, lean economy, march to the front, fast fights,
    // sharp counters, rout + charge). Its own pace / economy / castle HP and a FULL bal block (replaces bal, not merged).
    v3: {
      paceMul: 1,                                                // real speed (readability from the banners, not a global slow-down)
      elixMul: 2.2,                                              // a lean economy ends the reinforcement treadmill (was 3.6)
      toughen: 1.3,                                              // castles ×1.3 HP (was 2.6) — with structMul 1.6 towers fall to a real push
      bal: {
        // ---- НАТИСК (judge plan, owner «быстро, тактично, эпично»): 3:00 hard stop, climax, lean economy, march to the front,
        // fast decisive fights, sharp counters, advance by default. Every knob is COMMANDER-only (rs.cfg.bal).
        hardStop: true,                                            // «3 минуты — жёсткий стоп»: no overtime; the engine itself ends at clockMs
        siegePts: { tower: 20, dmg: 30 },                        // owner «очки и победа — одно»: towers felled + enemy structure HP destroyed count in the points; the points decide at 3:00
        // owner «игра про командование»: after the deployment the player's lanes STAND where he placed them (a held figure keeps
        // its own spot); nothing advances without a command — «Атаковать» takes the lane fort and stops (no auto push on the
        // towers), no auto finale storm for the player's lanes. The AI side keeps its own doctrine.
        command: { stay: true },
        hqOpen: true,                                              // owner «ставка может быть атакована в любой момент»: no tower shield on the Ставка
        fortScale: 0.8,                                          // owner «форты на 20 % меньше — больше манёвра»: fort mounds ×0.8, gates / yards pulled in
        tie: 'structHp',                                           // a tie in towers → the bigger share of enemy structure HP removed
        late: { ms: 60000, mul: 2, finalMs: 20000, finalMul: 3 },  // ×2 elixir from 2:00, ×3 from 2:40
        finale: { autoStorm: true, structMul: 1.25, lastMs: 30000 }, // «ПОСЛЕДНИЙ НАТИСК»: every lane not on «hold» storms at 2:00
        holdLeash: true,                                           // a held / formed-up figure steps out to a foe within HOLD.engage of its post
        archerFront: 90,                                           // shooters keep 90 behind the FRONT-most own melee of their lane
        orderMs: 12000,                                            // a reached tap point holds 12 s, then the lane doctrine takes over
        noWaveWait: true,                                          // no waiting at the rally line for 70% of the lane
        laneRR: true,                                              // reinforcements with no remembered lane round-robin L → C → R
        rally: { back: 70, engageR: 160, maxOwnY: 560 },           // «подкрепления — на передовую»: attack-move to the lane front
        push: { min: 1, keep: 0 },                                 // a lane pushes on the next objective with even one figure
        yardSlots: { n: 6, r: 40 },                                // fort entrants spread over a ring (no 9-on-one-pixel stack)
        gateCap: 6,                                                // castle gate force cap 10 → 6
        terrain: { big: 2 },                                       // the castle's terrain bonus 4 → 2
        fight: { periodMs: 1800, hitsMax: 3 },                     // faster, deadlier fights (was 3000 / 2)
        meleeDmg: { horse: 50, shield: 34, grenadier: 50 },        // % of full HP per melee hit
        structMul: 1.6,                                            // melee blows on towers / Ставка ×1.6 — a real siege path (×2 felled an HQ before 1:00)
        spearMainOnly: true,                                       // the spear wall: the MAIN defender a spearman, struck from the front
        spearHold: { braced: 8, moving: 4 }, bracedMs: 1000,       // a braced wall +8, a moving one +4
        pikeVsRider: 4,                                            // spearmen charging riders: +4
        riderVsFoot: 7, riderVsShooter: 8,                         // cavalry edge vs foot +7, vs every shooter / gun +8
        heavyVsFoot: 3,                                            // heavies (shield / arquebusier) attacking foot / archers +3
        shieldGuard: 2,                                            // the heavy's defence bonus 4 → 2
        counterDmg: { horse: { archer: 2, grenadier: 2, gunner: 2, cannon: 2, mortar: 2, skirmisher: 1.5 }, skirmisher: { cannon: 2, mortar: 2, gunner: 2 },
          foot: { horse: 1.5 }, shield: { foot: 1.5 }, archer: { shield: 1.5 }, grenadier: { shield: 1.5 } },   // a counter's win is a massacre
        archer: { reloadMs: 2500, dmgMul: 1.5 },                   // archers: faster and harder (were ~5% of all damage)
        bulletArmor: { horse: 0.5, shield: 0.8, grenadier: 0.65 }, // riders shrug off missiles; heavies no longer
        rangeMul: { cannon: 0.82 },                                // cannon reach 760 → ~623
        // economy: a leaner trickle + explicit wave prices (no bar clamp) → horses and heavies actually land
        wave: { foot: 3, horse: 3, skirmisher: 3, archer: 3, shield: 2, grenadier: 2, cannon: 1, mortar: 1 },
        waveCost: { foot: 4, horse: 6, skirmisher: 5, archer: 6, shield: 6, grenadier: 8, cannon: 8, mortar: 7 },
        autoOn: { shield: true, skirmisher: true },                // the AI fields every type (mortar vs clumps only)
        mix: { horse: 0.35, skirmisher: 0.15, shield: 0.20, foot: 0.35 },   // ceilings of the field force per type
        mixMin: { archer: 0.15 },                                  // archers below 15% go next
        autoOrder: ['horse', 'foot', 'archer', 'skirmisher', 'foot', 'horse', 'shield', 'archer'],   // the player's auto-drop rotation
        caps: { units: 26, type: { horse: 9, skirmisher: 5, shield: 5, foot: 9, archer: 6, grenadier: 3 } },
        speedMul: 1.1,                                             // V14 «скорость на 10% быстрее»: every figure walks ×1.1
        // V14 «атака = натиск»: the last 160 to the target at ×1.3 pace. НАТИСК: a rider with a 160 run-up and no fight for 4 s hits
        // the first blow +5 (light +3, a hero +2; +2 more vs a heavy; 0 into a braced frontal spear wall), a won charge lands +1 hit,
        // then the rider wheels back 120 and runs in again
        charge: { r: 160, mul: 1.3, windowMs: 4000, edge: { horse: 5, skirmisher: 3, other: 2, vsHeavy: 2, vsBraced: 0 }, wedge: 1, extraHits: 1,
          recoil: { back: 120, waitMs: 1500 } },
        // НАТИСК morale: a beaten figure ROUTS (margin ≥5, HP <45%, or struck in the flank): falls back 160, shaken 2.5 s (no strikes,
        // takes ×1.5); the winner follows up 50. 3 routs of one side within 150 in 5 s → a CASCADE (the hurt figures near break
        // too) and the other side's BREAKTHROUGH in that lane (+2 attack for 5 s, «ПРОРЫВ!»)
        rout: { margin: 5, hpFrac: 0.45, flankAny: true, back: 160, shakenMs: 2500, takenMul: 1.5, pursue: 50, cooldownMs: 6000,
          cascade: { n: 3, r: 150, ms: 5000 }, breakthrough: { atk: 2, ms: 5000 } },
        chain: 200,                                                // V14: a figure whose target fell takes the nearest foe within this
        formation: { gap: 30 },                                    // V14 «строй»: line / square (каре) / wedge (клин) spacing
        palisade: { cost: 3, max: 3, w: 100, depth: 60, def: 4, vsRider: 3, reach: 620 },   // V14 «частокол»: elixir, per side, width, cover depth, +def, +vs riders
        // «обходы флангов»: a blow into a figure's side +3, into its rear +5 (facing = its march, else toward the enemy edge)
        flank: { side: 3, rear: 5, sideCos: 0.45, rearCos: -0.35 },
        // «заманивание в глубину»: an attacker fighting > line past the middle, deep in the enemy half, is cut off from support: −2
        depth: { deep: 0, line: 150 },                             // НАТИСК: no penalty for pushing deep
        // «генерал окружён гвардией, его можно бросать в бой»: tap the General, then a point — he rides out with his guard (guard men
        // fall first, each adds guardPow to his defence); he strikes around himself; tap the Ставка to bring him home. Near him own
        // figures fight better (+aura attacking; +denseBonus more when ≥ dense crowd round him). His fall: −fallPts, morale fallFight.
        general: { guard: 3, guardPow: 1, speed: 34, escortR: 58, escortType: 'shield', contact: 20, strikeR: 64, strikePct: 100, strikeHit: 65, strikeMs: 1600,
          aura: 2, auraR: 240, dense: 5, denseBonus: 1, fallPts: 17, fallFight: -3, fallShot: -12 }
      },
    },
    // owner «COMMANDER IV» = III + the FULL chess army (23 figures: hero, 4 heavy riders, 3 light riders, 4 archers, 3 heavies,
    // 6 spearmen, 2 arquebusiers + 2 guns) and a named HERO per army with a tap ability; Maurya rides war elephants.
    // Merged OVER v3.bal (caps merged key by key).
    v4: {
      toughen: 1.6,                                              // «башни падают слишком рано» (first one at 0:34–0:45): IV castles ×1.6 HP (III: ×1.3)
      paceMul: 0.7,                                              // V89 judge (owner «слишком быстро и каша»): the whole IV battle runs at 0.7 of real time (the UI clock stays a real 3:00)
      elixMul: 1.6,                                              // V89 judge «меньше фигур на поле»: a leaner trickle (III: 2.2) — no end-of-match flood of 45–51 figures
      bal: {
        // ---- V89 judge, «слишком быстро и каша из маленьких фигур» (every key IV-only; a v4 key replaces v3's whole value):
        speedMul: 1.21,                                          // V90 owner «ускорь на 10 %»: every IV figure walks ×1.21 (III: ×1.1)
        // V90 owner «деплоятся в кучу»: a 75-unit grid 5 rows deep (≈ 47 × 44 px, one figure; was 50 × 4 — a 31 × 29 px lattice under 45–52 px figures); the
        // auto-placement draws a battle order: row from the own edge per type (pikes and arquebusiers in front, heavies and light
        // riders behind them, archers, riders, guns by the towers)
        deploy: { cell: 60, rows: 4, noGrid: true, form: { foot: 3, shield: 3, grenadier: 2, archer: 2, skirmisher: 1, horse: 1, cannon: 0 } },   // V92 owner «только первые 3 ряда»: the zone 240 deep (was 375), 9 columns; the grid itself is never drawn
        gunner: { dx: 26, dy: -22 },                             // V92 owner «пушкари ближе к пушкам»: the crewman beside his gun (was one row, 50, straight behind)
        gunWarm: true,                                           // V92 owner «пушки стреляют не сразу»: at the battle start every gun / tower is unloaded (a full reload first)
        hqGun: false,                                            // V92 owner «ставка убирается»: no Ставка building, so no Ставка cannon (the General and his guard fight)
        hqBare: true,
        typeCards: true,                                         // V92 owner: the bottom cards = the роды войск (tap selects the type; a blinking one also buys a wave); no lane rail                                            // V92: the UI draws no palisade / tent at the Ставка — only the General with his retinue
        speed: { horse: 52, skirmisher: 70 },                    // field u/s replacing TREASURE_V8.SPEED: light riders 1.35× the heavy ones (was 1.14×)
        fight: { periodMs: 2000, hitsMax: 2 },                   // a fight lasts a few seconds (2.9 s real an exchange); hitsMax 1 stalled every siege (0.08 towers a match)
        meleeDmg: { horse: 50, shield: 34, grenadier: 50, foot: 50, archer: 50, skirmisher: 50 },   // a foot figure takes two blows, not one
        structMul: 2.2,                                          // the siege keeps pace with the gentler fights (~1 tower a match)
        wave: { foot: 2, horse: 2, skirmisher: 2, archer: 2, shield: 1, grenadier: 1, cannon: 1, mortar: 1 },
        late: { ms: 60000, mul: 2, finalMs: 0, finalMul: 2 },    // ×2 elixir from 2:00; no ×3 flood at 2:40
        glideK: 1.6,                                             // an instant engine jump (rout, recoil) glides at ≤1.6× the paced walk (was 2.5× unpaced, up to 94 px/s)
        rout: { margin: 5, hpFrac: 0.45, flankAny: true, back: 120, shakenMs: 2500, takenMul: 1.5, pursue: 50, cooldownMs: 6000,
          cascade: { n: 3, r: 150, ms: 5000 }, breakthrough: { atk: 2, ms: 5000 } },   // a rout falls back 120 (was 160)
        mass: { scale: 1.07 },   // V92 owner «воины на 7 % меньше» (1.15 → 1.07)                                   // figures drawn ×1.15 (foot 39 → 45 px on a phone)
        // ---- V89 balance judge:
        score: { kill: 0.5, fortTick: { everyMs: 10000, small: 1, big: 2 } },   // «очки за удержание»: a held fort pays every 10 s; a kill counts ½
        aiSiege: { siege: 1.1, late: 0.9, lateMs: 70000 },     // the AI's siege bar for the gentler fights (base 1.3 / 1) + a late window on the 3:00 clock
        hqArmor: [1, 0.6, 0.35],                                 // the always-open Ставка takes ×0.35 while both its towers stand, ×0.6 with one, ×1 with none
        // V92 owner start army: light riders 2, heavy riders 4, arquebusiers 2, foot 4 (+ archers 2, the Rook 1, 2 guns + crews)
        extra: { horse: 1 },
        cut: ['F-CR', 'A-CL', 'A-C2'],
        rows: [{ key: 'LC1', type: 'skirmisher', x: 200, y: 40 }, { key: 'LC3', type: 'skirmisher', x: 400, y: 40 }],
        lightMounted: true,                                      // the light riders (skirmisher) are drawn mounted
        // V89 judge «каша»: the reinforcement caps (the 23-figure starting army is placed regardless; it only gates new waves)
        caps: { units: 20, type: { horse: 7, skirmisher: 3, shield: 4, foot: 7, archer: 5, grenadier: 2 } },
        // owner «герои — все, не один, и выглядят как все»: every chess officer of the army (Q, N1, N2, B1, B2, R1, R2) is a named
        // hero on the field — the same figure as his troop, only a crown + his name; moderate edge, a role skill on its own
        // cooldown (cast automatically), no revive. The pawns P1–P8 carry their roster names too (named, no skill).
        heroes: { multi: true, hpMul: 2, takenMul: 0.75, power: 2, aura: { r: 100, v: 1 }, cdMs: 22000, fallPts: 6, aiCastN: 2,
          flee: { frac: 0.35, healPerS: 3, backFrac: 0.8 }, dashLeash: 80,   // V89 judge: a wounded officer falls back to heal; a held one's dash is leashed
          abil: { tokugawa: { kind: 'pierce', len: 200, n: 3, knock: 30, pct: 50 }, maurya: { kind: 'stomp', r: 90, pct: 40, stallMs: 2500 },
            china: { kind: 'cleave', r: 85, pct: 60 } },
          role: { Q: { kind: 'cleave', r: 80, pct: 50 }, B: { kind: 'volley', r: 260, n: 3, pct: 35 }, R: { kind: 'cleave', r: 70, pct: 55, stallMs: 1500 } } },
        rook: { hpMul: 3, takenMul: 0.5, speedMul: 0.85, dmgMul: 2, power: 3, lead: 40, leash: 260, rowsOnly: true },   // the chess Rook = a tank: very tough, slow, crushing blows (the shield type)
        hammer: { pinN: 2, wingX: 80, back: 90, strikeR: 320 },  // «молот и наковальня»: riders wait on the wing until the foot pin the enemy, then hit its side
        elephant: { armies: ['maurya'], hpMul: 1.5, speedMul: 0.8, chargeEdge: 6, trample: { r: 50, pct: 40 } },
        // ---- «много стоят на месте» (stagnation pass; every key COMMANDER IV-only, read from rs.cfg.bal):
        holdKeepMs: 5000,                                        // the AI re-attacks from a parked «Держать» after 5 s (FLANK.ai.minKeepMs 20 s)
        archerAim: { r: 240, gap: 60 }                          // on «Атаковать» archers close in to 240 (hit ~43 %) instead of plinking at 300–360 (~25 %), 60 behind their own front
        // (judge V89: hqShieldMs dropped — the Ставка is open at once (v3.bal.hqOpen) and armoured by v3.bal.hqArmor instead)
      }
    },
    // owner «COMMANDER, версия 2»: figures ~10% smaller, ~1.5× as many on the field — room for flanks, formations and groupings,
    // with a balance between the heroic lone duel and the massed attack. The block is merged OVER bal for the II mode only.
    v2: {
      scale: 0.9,                                                // figures drawn at 90% size
      elixMul: 1.5,                                              // ×1.5 income on top of elixMul: the bigger army keeps reinforcing
      bal: {
        extra: { foot: 3, archer: 2, horse: 2, shield: 1, grenadier: 1 },   // start: 15 mobile → 24 (+ cannons) ≈ ×1.5
        caps: { units: 38, type: { horse: 14, skirmisher: 8, shield: 7, foot: 13, archer: 9, grenadier: 5 } },
        wave: { foot: 4, horse: 4, skirmisher: 4, archer: 4, shield: 3, grenadier: 2, cannon: 1, mortar: 1 },
        cohesion: { r: 60, n: 2, bonus: 1 },                     // «строй»: ≥2 own figures within 60 → +1 (attack and defence)
        hero: { max: 2 }                                         // «герой»: a lone veteran (nobody joins his fight) adds his rank ≤ +2
      }
    },
    // the ladder: three named enemy generals, each only a { tier, flank, gold } the engine + AI already accept (no knob injection)
    generals: [
      { id: 'rekrut', tier: 'rookie', flank: 'player', gold: 'extra', aiElix: 0.65 },   // V89: the IV foe's purse ×0.65 (the first rung: learn to command)
      { id: 'desatnik', tier: 'veteran', flank: null, gold: 'cannon' },
      { id: 'temnik', tier: 'warlord', flank: null, gold: 'cannon', aiElix: 1.2 }      // V89: the IV foe's purse ×1.2
    ]
  };
  return { data: {
    AIB,
    CLASSES, MOD_CLAMP, BANDS, STAR_CAP, FATE_CAP, FATE_BONUS, SPIRIT_CAP, HAND_SIZE, DECK_SIZE, SUPPORT_CLAMP, LEVEL_EDGE_CLAMP,
    TIERS, BOARDS, ARMIES, FIELD_NAMES, CHARACTERS, CARDS, COMMANDERS, TRAITS, RENOWN, CHRONICLE, HINTS, LESSONS, lessonCfg, tutorialFor, CODEX, ROSTER, rosterSlot, rosterFor, slotsFor, pieceInfo,
    MATERIAL, DUEL_PRIZE, MATCH_MS, ROUND_CAP_V3, COMBAT4, COMBAT_V2, COMBAT_M3, COMBAT_M4, RT_V5, RT_CARDS, RT_CARD_IDS, RT_DECKS, rtDeck, rtLineup, SIEGE_V6, siegeLineup, TREASURE_V8, treasureLineup, SKILLS_V2, LINES_V2, ELIXIR, POWER_MOD, SPECIAL_MOD, PERKS, SP_FX4, SPECIALS, specialFor, SUPER_TYPES, SUPER_VFX, HERO_SUPER, superFor, ARMY_IDS, CRIES, CRY_CLASS, voiceFor,
    WP, BASE_VALUE, ELEPHANT_VALUE, SPIRIT_START_DEFAULT, COMMANDER_COST, SPELL_TYPES,
    card, pool, deckAverage, renownLevel, unlocked
  } };
});
