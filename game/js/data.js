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
    KO:{ chess:-2, brawl:-5 }, BF:-15, MISS:-10, VOLLEY_KO:3,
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
  /** Hybrid Auto («Автобитва»): the autopilot of a Quick vs-AI match on V3 "Brawl" rules (settings.play = 'auto').
   *  PACE = how long the ghost move waits before it plays (ms) by pace and phase (chess ≥ 1.2 s at Normal: time to read the ghost);
   *  promoMs = the autopilot's wait on a pending promotion pick once the picker is closed; promoIdleMs = an open picker (your pick)
   *  holds the countdown this long untouched; spellGraceMs = a banked spell waits this long for your own tap before the autopilot may
   *  cast it; BIAS.king = King care (Guard / the autopilot) per enemy attacker removed from a struck King;
   *  minResumeMs = the least left after a hold ends; holdIdleMs = an untouched hold lets go; lateSpellMs = the autopilot casts a
   *  banked spell itself in the last 20 s; lastChanceMs = the Spell button glows from 0:30; rallyPlies = how long a rally flag lasts;
   *  OVERFLOW = the autopilot only spends coins on drops / hires at this much gold; window.gapMs = at most one super fight in the
   *  full window per 20 s of match time; WD_MS = the watchdog's grace past an overdue countdown. BIAS = the order weights in pawn
   *  units (ai.js orderBias3; tune here, not in code). AI = the opponent's own orders (orders:false = the kill-switch). Not frozen:
   *  tests flip AI.orders and restore it. */
  const AUTO_M3 = {
    PACE: { calm: { brawl: 2400, chess: 1600 }, normal: { brawl: 1500, chess: 1200 }, fast: { brawl: 900, chess: 800 } },
    promoMs: 600, promoIdleMs: 4000, minResumeMs: 600, minPlyMs: 700, holdIdleMs: 10000, lateSpellMs: 20000, spellGraceMs: 45000, lastChanceMs: 30000,
    rallyPlies: 8, OVERFLOW: 20, window: { gapMs: 20000 }, WD_MS: 4000,
    BIAS: { focus: { atk: 1.2, step: 0.15 }, rally: { step: 0.15, atk: 0.3 }, king: { guard: 1.0, care: 0.5, full: 0.5 },
      charge: { atk: 0.3, fwd: 0.05, sup: 0.5, back: -0.15 },
      guard: { risky: -0.6, opt: 0, ring: 0.15, kWalk: -0.5 },
      steady: { sup: -2.0 } },
    AI: { orders: true, focusAtk: 0.6, chargeLeftMs: 90000, guardLeftMs: 60000, guardLead: 2, toastGapMs: 10000, queenAttackers: 2, kingReach: 2 }
  };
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

    B1: { sq8:'c1', cls:'B', art:'jp-archer', mirror:false, real:true, src:'chronicle',
      name:{ en:'Ōshima Unpachi', ru:'Осима Умпати' }, title:{ en:'The Old Archer', ru:'Старый лучник' },
      dates:{ en:'1508–1604', ru:'1508–1604' }, trait:{ en:'Sharp-eyed', ru:'Зоркий' },
      sw:{ en:'Shoots along diagonals, +5% accuracy. 1 damage, 2 ❤: keep the old man behind the front line.',
           ru:'Бьёт по диагоналям, меткость +5%. Урон 1, 2 ❤: держи старика за линией фронта.' },
      note:{ en:'Ōshima Mitsuyoshi, a master archer famous for his long life. At about 93 he fought for the East in 1600 and became the first lord of Seki in Mino.',
             ru:'Осима Мицуёси — мастер лука, прославившийся долголетием. Около 93 лет он воевал за Восток в 1600 году и стал первым князем Сэки в Мино.' },
      history:{ en:[
        'Ōshima Mitsuyoshi, called Unpachi, came from Mino province. Orphaned young, he is said to have taken his first enemy with an arrow at thirteen.',
        'He served several lords in turn, Oda Nobunaga and Toyotomi Hideyoshi among them, and was known as a superb archer.',
        'In 1600, at an age of about 93, he joined the Eastern side. After the war his lands were raised to 18,000 koku and he became lord of Seki.',
        'He died in 1604. Old records disagree about his exact age, but all agree he was a very, very old soldier.' ],
        ru:[
        'Осима Мицуёси по прозвищу Умпати был родом из провинции Мино. Рано осиротев, он, по преданию, в тринадцать лет сразил первого врага стрелой.',
        'Он служил разным князьям, среди них Оде Нобунаге и Тоётоми Хидэёси, и славился как превосходный лучник.',
        'В 1600 году, около 93 лет от роду, он встал на сторону Востока. После войны его владения выросли до 18 000 коку, и он стал князем Сэки.',
        'Он умер в 1604 году. Старые записи расходятся в его возрасте, но все согласны: солдат был очень и очень стар.' ] },
      places:[ ['Seki (Mino)','Сэки (Мино)',35.4958,136.9177,'His domain after 1600','Его княжество после 1600'],
               ['Gifu (Mino)','Гифу (Мино)',35.4339,136.7819,'Heart of his home province','Сердце родной провинции'],
               ['Sekigahara','Сэкигахара',35.3690,136.4630,'Fought for the East at about 93','Воевал за Восток около 93 лет'] ] },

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

    R2: { sq8:'h1', cls:'R', art:'jp-fortress-general', mirror:true, real:true, src:'chronicle',
      name:{ en:'Sakai Tadatsugu', ru:'Сакаи Тадацугу' }, title:{ en:'The Eldest King', ru:'Старший из королей' },
      dates:{ en:'1527–1596', ru:'1527–1596' }, trait:{ en:'Jolly', ru:'Весельчак' },
      sw:{ en:'3 ❤, 5% defence, sweeps whole rows. Slow to wake up: bring him in once the board opens.',
           ru:'3 ❤, защита 5%, бьёт по целым линиям. Просыпается поздно — вводи его, когда доска откроется.' },
      note:{ en:'Eldest of the Four Heavenly Kings. At Nagashino in 1575 he led the surprise raid on the Takeda forts on Mount Tobigasu. He died before Sekigahara.',
             ru:'Старший из Четырёх небесных королей. При Нагасино в 1575 году внезапно атаковал форты Такэда на горе Тобигасу. Умер до Сэкигахары.' },
      history:{ en:[
        'Born in 1527, Tadatsugu was the oldest of Ieyasu\'s great generals and one of the Four Heavenly Kings.',
        'At the Battle of Nagashino in 1575 he led a surprise raid on the Takeda forts on Mount Tobigasu, helping to trap the Takeda army.',
        'He held Yoshida Castle, in today\'s Toyohashi, and was famous for a comic "shrimp-scooping" dance (ebi-sukui) at feasts.',
        'He retired in 1588 and died in Kyoto in 1596, four years before Sekigahara. He stands in this army as the elder of the Tokugawa house.' ],
        ru:[
        'Тадацугу родился в 1527 году — самый старший из великих полководцев Иэясу и один из Четырёх небесных королей.',
        'В битве при Нагасино в 1575 году он внезапно атаковал форты Такэда на горе Тобигасу и помог запереть армию Такэда.',
        'Он владел замком Ёсида в нынешнем Тоёхаси и славился на пирах шуточным «танцем ловли креветок» (эби-сукуи).',
        'В 1588 году он ушёл на покой и умер в Киото в 1596-м, за четыре года до Сэкигахары. В этом войске он — старейшина дома Токугава.' ] },
      places:[ ['Yoshida Castle (Toyohashi)','Замок Ёсида (Тоёхаси)',34.7692,137.3906,'His castle','Его замок'],
               ['Nagashino','Нагасино',34.9233,137.5592,'The raid of 1575','Набег 1575 года'],
               ['Kyoto','Киото',35.0116,135.7681,'Died here, 1596','Здесь умер, 1596'] ] },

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
      name:{ en:'Matsudaira Tadayoshi', ru:'Мацудайра Тадаёси' }, title:{ en:'The Young Lord', ru:'Юный князь' },
      dates:{ en:'1580–1607', ru:'1580–1607' }, trait:{ en:'Eager', ru:'Нетерпеливый' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: brave, but one hit ends him.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: храбр, но одного удара хватит.' },
      note:{ en:'Ieyasu\'s fourth son. At 20 he rode with his father-in-law Ii Naomasa to open the fighting at Sekigahara, and was wounded.',
             ru:'Четвёртый сын Иэясу. В 20 лет вместе с тестем Ии Наомасой начал бой при Сэкигахаре и был ранен.' },
      history:{ en:[
        'Born in 1580, Tadayoshi was Ieyasu\'s fourth son. He married a daughter of Ii Naomasa.',
        'At dawn at Sekigahara he and Ii slipped ahead of the vanguard through the fog to strike first.',
        'He was wounded in the fighting with the Shimazu but survived, and received the rich domain of Kiyosu in Owari.',
        'He died young, in 1607, only 27 years old.' ],
        ru:[
        'Тадаёси родился в 1580 году, четвёртый сын Иэясу. Он был женат на дочери Ии Наомасы.',
        'На рассвете при Сэкигахаре они с Ии сквозь туман обогнали авангард и ударили первыми.',
        'В схватке с Симадзу он был ранен, но выжил и получил богатое княжество Киёсу в Овари.',
        'Он умер молодым, в 1607 году, всего в 27 лет.' ] },
      places:[ ['Sekigahara','Сэкигахара',35.3690,136.4630,'First into the fog','Первым в туман'],
               ['Kiyosu Castle','Замок Киёсу',35.2161,136.8411,'His domain after 1600','Его княжество после 1600'] ] },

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

    P5: { sq8:'e2', cls:'P', art:'jp-ashigaru', mirror:false, real:true, src:'record',
      name:{ en:'Tōdō Takatora', ru:'Тодо Такатора' }, title:{ en:'The Castle Master', ru:'Мастер замков' },
      dates:{ en:'1556–1630', ru:'1556–1630' }, trait:{ en:'Restless', ru:'Непоседа' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: builds walls, cannot take hits.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: строит стены, но удар не держит.' },
      note:{ en:'Served many masters before Ieyasu and became Japan\'s great castle builder: Imabari, Uwajima, Tsu. At Sekigahara he fought Ōtani Yoshitsugu\'s army.',
             ru:'Служил многим господам до Иэясу и стал великим строителем замков: Имабари, Увадзима, Цу. При Сэкигахаре бился с армией Отани Ёсицугу.' },
      history:{ en:[
        'Born in Ōmi in 1556, Takatora served several lords in turn. A saying credited to him claims a samurai should change masters seven times.',
        'He became famous as a castle builder, with high stone walls and wide moats: Imabari, Uwajima and Tsu among them.',
        'At Sekigahara he fought Ōtani Yoshitsugu\'s army on the southern side of the field.',
        'He became one of Ieyasu\'s trusted lords and lived until 1630.' ],
        ru:[
        'Такатора родился в Оми в 1556 году и служил разным князьям. Ему приписывают поговорку: самурай должен сменить господина семь раз.',
        'Он прославился как строитель замков с высокими каменными стенами и широкими рвами — среди них Имабари, Увадзима и Цу.',
        'При Сэкигахаре он бился с армией Отани Ёсицугу на южной стороне поля.',
        'Он стал одним из доверенных князей Иэясу и прожил до 1630 года.' ] },
      places:[ ['Imabari Castle','Замок Имабари',34.0650,133.0050,'A sea castle he built','Морской замок его постройки'],
               ['Tsu Castle','Замок Цу',34.7189,136.5056,'His later seat','Его поздняя резиденция'],
               ['Sekigahara','Сэкигахара',35.3690,136.4630,'Fought Ōtani\'s army','Бился с армией Отани'] ] },

    P6: { sq8:'f2', cls:'P', art:'jp-young-samurai', mirror:false, real:true, src:'record',
      name:{ en:'Hosokawa Tadaoki', ru:'Хосокава Тадаоки' }, title:{ en:'Tea Master in Armour', ru:'Мастер чая в доспехах' },
      dates:{ en:'1563–1646', ru:'1563–1646' }, trait:{ en:'Refined', ru:'Утончённый' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: elegant, still fragile.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤: изящен, но хрупок.' },
      note:{ en:'Warrior, poet and pupil of the tea master Sen no Rikyū. His wife Gracia died in 1600 rather than be taken hostage by Ishida.',
             ru:'Воин, поэт и ученик мастера чая Сэн-но Рикю. Его жена Грация погибла в 1600 году, но не стала заложницей Исиды.' },
      history:{ en:[
        'Born in 1563, Tadaoki was the son of the cultured lord Hosokawa Yūsai. He was a fierce warrior and one of the leading pupils of the tea master Sen no Rikyū.',
        'His wife, Hosokawa Gracia (Tama), was a Christian and a daughter of Akechi Mitsuhide.',
        'In 1600 Ishida tried to take the wives of Eastern lords in Osaka as hostages. Gracia refused, and died in the Hosokawa mansion, which was then set on fire.',
        'Tadaoki fought for the East at Sekigahara, received Buzen with Kokura Castle, and lived to 82.' ],
        ru:[
        'Тадаоки родился в 1563 году, сын просвещённого князя Хосокавы Юсая. Он был свирепым воином и одним из лучших учеников мастера чая Сэн-но Рикю.',
        'Его жена, Хосокава Грация (Тама), была христианкой и дочерью Акэти Мицухидэ.',
        'В 1600 году Исида пытался взять в заложницы жён восточных князей в Осаке. Грация отказалась и погибла в усадьбе Хосокава, которую затем подожгли.',
        'Тадаоки воевал за Восток при Сэкигахаре, получил провинцию Будзэн с замком Кокура и дожил до 82 лет.' ] },
      places:[ ['Osaka','Осака',34.6873,135.5259,'Gracia\'s death, 1600','Гибель Грации, 1600'],
               ['Sekigahara','Сэкигахара',35.3690,136.4630,'Fought for the East','Воевал за Восток'],
               ['Kokura Castle','Замок Кокура',33.8847,130.8747,'His reward','Его награда'] ] },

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
      name:{ en:'Asandhimitra', ru:'Асандхимитра' }, title:{ en:'The Chief Queen', ru:'Главная царица' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Wise', ru:'Мудрая' },
      sw:{ en:'Any distance, any line, +10% accuracy. Only 2 ❤: strike from far away, never from the crowd.',
           ru:'Любое расстояние, любая линия, меткость +10%. Всего 2 ❤: бей издалека, не из толпы.' },
      note:{ en:'Ashoka\'s chief queen in the Sri Lankan chronicle Mahāvaṃsa, remembered as wise and devoted to the Buddha\'s teaching. Little else is known.',
             ru:'Главная царица Ашоки в ланкийской хронике «Махавамса», запомнившаяся мудростью и преданностью учению Будды. Больше о ней почти ничего не известно.' },
      history:{ en:[
        'Asandhimitra appears in the Mahāvaṃsa, a chronicle written in Sri Lanka many centuries after Ashoka.',
        'It names her as Ashoka\'s chief queen and a faithful follower of the Buddha.',
        'The chronicle says she died late in Ashoka\'s reign, after which Tissarakkhā became chief queen.',
        'Ashoka\'s own inscriptions do not name her, so historians treat these stories with care.' ],
        ru:[
        'Асандхимитра упоминается в «Махавамсе» — хронике, написанной на Шри-Ланке через много веков после Ашоки.',
        'Хроника называет её главной царицей Ашоки и верной последовательницей Будды.',
        'По хронике, она умерла в конце правления Ашоки, и главной царицей стала Тиссаракха.',
        'В собственных надписях Ашоки её имени нет, поэтому историки относятся к этим рассказам осторожно.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'The royal court','Царский двор'],
               ['Anuradhapura','Анурадхапура',8.3114,80.4037,'Where her story was written down','Здесь записали её историю'] ] },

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
      name:{ en:'Pushyagupta', ru:'Пушьягупта' }, title:{ en:'Builder of the Lake', ru:'Строитель озера' },
      dates:{ en:'c. 300 BCE', ru:'ок. 300 до н. э.' }, trait:{ en:'Patient', ru:'Терпеливый' },
      sw:{ en:'3 ❤, 5% defence, sweeps rows and files. A wall of water: slow to start, hard to break.',
           ru:'3 ❤, защита 5%, бьёт по линиям. Стена воды: медленно разгоняется, трудно пробить.' },
      note:{ en:'Chandragupta\'s governor in the west. A later rock inscription at Junagadh says he built the dam of the Sudarshana lake near Mount Girnar.',
             ru:'Наместник Чандрагупты на западе. Поздняя наскальная надпись в Джунагадхе говорит, что он построил плотину озера Сударшана у горы Гирнар.' },
      history:{ en:[
        'Pushyagupta is named in a rock inscription at Junagadh in Gujarat, carved for the ruler Rudradaman around 150 CE.',
        'It says he was Chandragupta Maurya\'s provincial governor and built the Sudarshana lake, a reservoir held back by a dam near Mount Girnar.',
        'Four centuries later a great storm broke the dam, and Rudradaman had it repaired. That is why the inscription tells the story.',
        'The same rock also carries edicts of Ashoka.' ],
        ru:[
        'Пушьягупта упомянут в наскальной надписи в Джунагадхе (Гуджарат), высеченной для правителя Рудрадамана около 150 года н. э.',
        'Надпись говорит, что он был наместником Чандрагупты Маурьи и построил озеро Сударшана — водохранилище за плотиной у горы Гирнар.',
        'Через четыре века сильная буря прорвала плотину, и Рудрадаман велел её починить. Поэтому надпись и рассказывает эту историю.',
        'На том же камне высечены и эдикты Ашоки.' ] },
      places:[ ['Junagadh rock','Скала в Джунагадхе',21.5249,70.4818,'The inscription','Надпись'],
               ['Mount Girnar','Гора Гирнар',21.4945,70.5054,'The Sudarshana lake stood nearby','Рядом было озеро Сударшана'] ] },

    R2: { sq8:'h8', cls:'R', art:'in-brute', mirror:true, real:true, src:'record',
      name:{ en:'Tushaspa', ru:'Тушаспа' }, title:{ en:'Warden of Girnar', ru:'Страж Гирнара' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Practical', ru:'Практичный' },
      sw:{ en:'3 ❤, 5% defence, sweeps rows and files. Holds a line well, wakes up late.',
           ru:'3 ❤, защита 5%, бьёт по линиям. Хорошо держит линию, просыпается поздно.' },
      note:{ en:'Ashoka\'s governor at Girnar, called a Yavana, the Indian word for Greeks and other westerners. He gave the Sudarshana lake its water channels.',
             ru:'Наместник Ашоки в Гирнаре, названный яваной — так индийцы звали греков и других западных людей. Он провёл от озера Сударшана каналы.' },
      history:{ en:[
        'The Junagadh inscription names Tushaspa as a "Yavana king", the governor of this region under Ashoka.',
        'Yavana was the Indian word for Greeks and, more loosely, for westerners. Many scholars think his own name sounds Iranian.',
        'He improved Pushyagupta\'s lake by adding conduits, channels that carried its water to the fields.',
        'Together, the builder and the warden show how the Maurya Empire was run far from its capital.' ],
        ru:[
        'Надпись в Джунагадхе называет Тушаспу «царём-яваной» — наместником этих земель при Ашоке.',
        'Яванами индийцы звали греков, а шире — западных людей. Многие учёные считают, что само его имя звучит по-ирански.',
        'Он улучшил озеро Пушьягупты, проведя каналы, по которым вода шла на поля.',
        'Строитель и страж вместе показывают, как держава Маурьев управлялась вдали от столицы.' ] },
      places:[ ['Junagadh rock','Скала в Джунагадхе',21.5249,70.4818,'The inscription','Надпись'],
               ['Mount Girnar','Гора Гирнар',21.4945,70.5054,'His water channels','Его каналы'] ] },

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

    P2: { sq8:'b7', cls:'P', art:'in-spear-maiden', mirror:false, real:true, src:'chronicle',
      name:{ en:'Sanghamitra', ru:'Сангхамитра' }, title:{ en:'Bearer of the Bodhi Tree', ru:'Хранительница древа Бодхи' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Devoted', ru:'Преданная' },
      sw:{ en:'Cheap wall; at the far edge she becomes a queen. 1 ❤: one hit and she is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыла.' },
      note:{ en:'Ashoka\'s daughter and a Buddhist nun. Tradition says she carried a branch of the Bodhi tree to Sri Lanka; the tree at Anuradhapura is said to grow from it.',
             ru:'Дочь Ашоки, буддийская монахиня. По преданию, она привезла на Шри-Ланку ветвь древа Бодхи — дерево в Анурадхапуре, говорят, выросло из неё.' },
      history:{ en:[
        'Sri Lankan chronicles say Sanghamitra (Sanghamitta in Pali) was Ashoka\'s daughter and Mahinda\'s sister, and that she became a nun.',
        'Queen Anula of Sri Lanka wished to become a nun too, so Sanghamitra sailed to the island with other nuns.',
        'She brought a sapling of the Bodhi tree of Bodh Gaya, the tree under which the Buddha is said to have reached enlightenment.',
        'The Jaya Sri Maha Bodhi at Anuradhapura is said to grow from it, one of the oldest planted trees with a known history.' ],
        ru:[
        'Ланкийские хроники говорят, что Сангхамитра (на пали — Сангхамитта) была дочерью Ашоки и сестрой Махинды и стала монахиней.',
        'Царица Шри-Ланки Анула тоже хотела стать монахиней, и Сангхамитра приплыла на остров с другими монахинями.',
        'Она привезла росток древа Бодхи из Бодх-Гаи — дерева, под которым, по преданию, Будда достиг просветления.',
        'Считается, что из него выросло дерево Джая Шри Маха Бодхи в Анурадхапуре — одно из старейших посаженных деревьев с известной историей.' ] },
      places:[ ['Bodh Gaya','Бодх-Гая',24.6961,84.9911,'Where the sapling was taken','Отсюда взят росток'],
               ['Sri Maha Bodhi, Anuradhapura','Шри Маха Бодхи, Анурадхапура',8.3449,80.3966,'The tree still grows','Дерево растёт и сейчас'] ] },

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

    P4: { sq8:'d7', cls:'P', art:'in-mace-warrior', mirror:false, real:true, src:'record',
      name:{ en:'Tivala', ru:'Тивала' }, title:{ en:'The Prince in Stone', ru:'Царевич в камне' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Quiet', ru:'Тихий' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'The only son of Ashoka named in Ashoka\'s own inscriptions: the "Queen\'s Edict" calls him the son of the second queen, Karuvaki.',
             ru:'Единственный сын Ашоки, названный в его собственных надписях: «Эдикт царицы» называет его сыном второй царицы, Каруваки.' },
      history:{ en:[
        'Ashoka\'s edicts rarely mention his family. One short inscription, the Queen\'s Edict on the Allahabad pillar, is an exception.',
        'It records gifts of the "second queen" Karuvaki and calls her "mother of Tivala".',
        'Nothing else is known about Tivala, not even whether he outlived his father.',
        'In this game Tivala stands for everyone history remembers by a single line.' ],
        ru:[
        'Эдикты Ашоки редко говорят о его семье. Исключение — короткая надпись на колонне в Аллахабаде, «Эдикт царицы».',
        'В ней записаны дары «второй царицы» Каруваки, а сама она названа «матерью Тивалы».',
        'Больше о Тивале не известно ничего — даже пережил ли он отца.',
        'В этой игре Тивала — за всех, кого история помнит одной строкой.' ] },
      places:[ ['Kausambi','Каушамби',25.3367,81.3906,'Where the pillar probably first stood','Здесь, вероятно, колонна стояла сначала'],
               ['Allahabad Fort (Prayagraj)','Аллахабадский форт (Праяградж)',25.4310,81.8760,'The pillar today','Колонна сегодня'] ] },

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
      name:{ en:'Vitashoka', ru:'Виташока' }, title:{ en:'The Brother Who Became a Monk', ru:'Брат, ставший монахом' },
      dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' }, trait:{ en:'Thoughtful', ru:'Задумчивый' },
      sw:{ en:'Cheap wall; at the far edge he becomes a queen. 1 ❤: one hit and he is out.',
           ru:'Живая стена; на краю доски станет ферзём. 1 ❤ — один удар, и выбыл.' },
      note:{ en:'Ashoka\'s younger brother in Buddhist legend (called Tissa in Pali). The legend says Ashoka taught him about fear and death, and he became a monk.',
             ru:'Младший брат Ашоки в буддийской легенде (на пали — Тисса). Легенда говорит, что Ашока преподал ему урок о страхе и смерти, и он стал монахом.' },
      history:{ en:[
        'In the Sanskrit Aśokāvadāna he is Vītaśoka; in the Pali chronicles he is called Tissa.',
        'One legend says Ashoka let him sit on the throne for seven days, telling him he would die at the end, to show him how fear spoils every pleasure.',
        'Vitashoka then left the palace and became a Buddhist monk.',
        'Like many Maurya stories, this one comes from legends written down centuries later.' ],
        ru:[
        'В санскритской «Ашокавадане» его зовут Виташока, в палийских хрониках — Тисса.',
        'Легенда говорит, что Ашока посадил его на трон на семь дней, объявив, что потом его казнят, — чтобы показать, как страх отравляет любую радость.',
        'После этого Виташока ушёл из дворца и стал буддийским монахом.',
        'Как и многие истории о Маурьях, эта взята из легенд, записанных через века.' ] },
      places:[ ['Pataliputra (Patna)','Паталипутра (Патна)',25.5958,85.1846,'The palace he left','Дворец, который он покинул'],
               ['Bodh Gaya','Бодх-Гая',24.6961,84.9911,'Heart of the faith he chose','Сердце веры, которую он выбрал'] ] }
  }
  };

  /** V3 Appendix C.3: battle cries (bubble text, game lines) and formant voices, keyed "<army>.<slot>" for the roster and
   *  by enemy id for the 13 named campaign enemies (the campaign data reads CRIES[id] for its ENEMIES). */
  const CRIES = {
    'tokugawa.K': { cry:{ en:'Ei! Ei! Ō!', ru:'Эй! Эй! О!' }, voice:{ type:'man', f0:108, syl:'ei ei o', rough:.25, len:1.1, steps:[1,1.06,.92], tail:'army' } },
    'tokugawa.Q': { cry:{ en:'The gate is shut. Even for family!', ru:'Ворота закрыты. Даже для родни!' }, voice:{ type:'woman', f0:235, syl:'to o sa', rough:0, len:.9, fall:.3 } },
    'tokugawa.N1': { cry:{ en:'Red Devils, charge!', ru:'Красные дьяволы, вперёд!' }, voice:{ type:'man', f0:128, syl:'a ka o ni', rough:.45, len:.85, rise:.3 } },
    'tokugawa.N2': { cry:{ en:'Tonbokiri!', ru:'Тонбокири!' }, voice:{ type:'man', f0:104, syl:'to n bo ki ri', rough:.15, len:.75 } },
    'tokugawa.B1': { cry:{ en:'Ninety-three and sharp!', ru:'Девяносто три — а глаз острый!' }, voice:{ type:'old', f0:98, syl:'ho ho i', rough:.35, len:1.2 } },
    'tokugawa.B2': { cry:{ en:'I\'m not a ninja! Probably.', ru:'Я не ниндзя! Наверное.' }, voice:{ type:'man', f0:132, syl:'i ga e', rough:.1, len:.8 } },
    'tokugawa.R1': { cry:{ en:'Fushimi holds! Day eleven!', ru:'Фусими стоит! День одиннадцатый!' }, voice:{ type:'man', f0:94, syl:'o o o', rough:.55, len:1.3, fall:.35 } },
    'tokugawa.R2': { cry:{ en:'Shrimp dance!', ru:'Танец креветки!' }, voice:{ type:'old', f0:100, syl:'e bi su ku i', rough:.3, len:.7, rise:.35 } },
    'tokugawa.P1': { cry:{ en:'First spear! Naomasa, wait!', ru:'Первое копьё! Наомаса, стой!' }, voice:{ type:'man', f0:138, syl:'i chi ba n', rough:.35 } },
    'tokugawa.P2': { cry:{ en:'Father, watch this!', ru:'Отец, смотри!' }, voice:{ type:'man', f0:150, syl:'sa ki ni', rough:0, rise:.3 } },
    'tokugawa.P3': { cry:{ en:'This goes in my book!', ru:'Это войдёт в мою книгу!' }, voice:{ type:'old', f0:102, syl:'mi ka wa', rough:.4, len:.9 } },
    'tokugawa.P4': { cry:{ en:'Join our side!', ru:'Переходи к нам!' }, voice:{ type:'man', f0:130, syl:'ko chi ra e', rough:.05, len:.8, fall:.15 } },
    'tokugawa.P5': { cry:{ en:'A castle goes here!', ru:'Здесь будет замок!' }, voice:{ type:'man', f0:120, syl:'i shi ga ki', rough:.2, len:.85 } },
    'tokugawa.P6': { cry:{ en:'Calm as tea!', ru:'Спокойно, как за чаем!' }, voice:{ type:'man', f0:118, syl:'cha a', rough:0, rise:.1, fall:.15 } },
    'tokugawa.P7': { cry:{ en:'Gifu in a day!', ru:'Гифу за день!' }, voice:{ type:'man', f0:133, syl:'gi fu', rough:.2 } },
    'tokugawa.P8': { cry:{ en:'Er… now! Charge!', ru:'Э-э… сейчас! Вперёд!' }, voice:{ type:'man', f0:145, syl:'e e ya a', rough:.05, hes:true, steps:[.9,1,1.1,1.1] } },
    'maurya.K': { cry:{ en:'Jaya! Jaya!', ru:'Джая! Джая!' }, voice:{ type:'man', f0:100, syl:'ja ya ja ya', rough:.3, tail:['army','conch'] } },
    'maurya.Q': { cry:{ en:'History forgot me. Big mistake!', ru:'История меня забыла. Зря!' }, voice:{ type:'woman', f0:220, syl:'dha ma', rough:0, len:1.1 } },
    'maurya.N1': { cry:{ en:'Make way for the Founder!', ru:'Дорогу основателю!' }, voice:{ type:'man', f0:112, syl:'ma ga dha', rough:.3 } },
    'maurya.N2': { cry:{ en:'Slayer of foes! It\'s my name!', ru:'Сокрушитель врагов! Это имя!' }, voice:{ type:'man', f0:105, syl:'a mi tra', rough:.45, tail:'trumpet' } },
    'maurya.B1': { cry:{ en:'As I planned!', ru:'Всё по плану!' }, voice:{ type:'old', f0:112, syl:'a ha', rough:.2, len:.9, fall:.1 } },
    'maurya.B2': { cry:{ en:'The minister will see you now!', ru:'Министр вас примет!' }, voice:{ type:'man', f0:128, syl:'ku ma ra', rough:.1 } },
    'maurya.R1': { cry:{ en:'The dam holds!', ru:'Плотина держит!' }, voice:{ type:'giant', f0:88, syl:'ho o', rough:.6, len:1.3 } },
    'maurya.R2': { cry:{ en:'Irrigation time!', ru:'Время орошения!' }, voice:{ type:'giant', f0:92, syl:'va a ri', rough:.5 } },
    'maurya.P1': { cry:{ en:'Sādhu!', ru:'Садху!' }, voice:{ type:'man', f0:122, syl:'sa dhu', rough:0, rise:.1 } },
    'maurya.P2': { cry:{ en:'Mind the sacred branch!', ru:'Осторожно, священная ветка!' }, voice:{ type:'woman', f0:240, syl:'bo dhi', rough:0 } },
    'maurya.P3': { cry:{ en:'Hear my song! All nine verses!', ru:'Слушай песню! Все девять куплетов!' }, voice:{ type:'man', f0:140, syl:'a a', rough:0, len:1.1, vib:.05, rise:.1, fall:.1 } },
    'maurya.P4': { cry:{ en:'Remember my name!', ru:'Запомни моё имя!' }, voice:{ type:'boy', f0:260, syl:'ti va la', rough:0 } },
    'maurya.P5': { cry:{ en:'A gift from the queen!', ru:'Подарок от царицы!' }, voice:{ type:'woman', f0:225, syl:'a ma', rough:0 } },
    'maurya.P6': { cry:{ en:'Grandpa was Ashoka!', ru:'Мой дед — Ашока!' }, voice:{ type:'man', f0:125, syl:'de va', rough:.1 } },
    'maurya.P7': { cry:{ en:'Few sources! Many deeds!', ru:'Источников мало! Дел много!' }, voice:{ type:'man', f0:130, syl:'u ja i', rough:.1 } },
    'maurya.P8': { cry:{ en:'Seven days!', ru:'Семь дней!' }, voice:{ type:'man', f0:135, syl:'sa pta', rough:.05 } },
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
      name:{ en:'Liao Hua', ru:'Ляо Хуа' }, title:{ en:'Better Late Than Never', ru:'Лучше поздно, чем никогда' },
      dates:{ en:'died 264', ru:'ум. 264' }, trait:{ en:'Resilient', ru:'Живучий' },
      sw:sw('P', 'he survives everything except a direct hit.', 'переживёт всё, кроме прямого удара.'),
      note:{ en:'An officer of Guan Yu who was captured by Wu, faked his own death and escaped with his mother back to Liu Bei. He lived to see the end of Shu Han.',
             ru:'Офицер Гуань Юя, попавший в плен к У. Он притворился мёртвым и бежал с матерью обратно к Лю Бэю. Он дожил до конца Шу-Хань.' },
      history:{ en:[
        'Liao Hua, called Yuanjian, was Guan Yu\'s clerk. When Guan Yu fell in 220, Liao Hua ended up a prisoner of Wu.',
        'Longing to return, he spread word that he had died, then slipped away west with his old mother and met Liu Bei on the march.',
        'He served Shu for over forty years. A later saying jokes: "Shu has no great generals left, so Liao Hua leads the vanguard." He died in 264, on the way to exile in the north.' ],
        ru:[
        'Ляо Хуа по прозванию Юаньцзянь был писарем Гуань Юя. Когда в 220 году Гуань Юй пал, Ляо Хуа оказался в плену у У.',
        'Мечтая вернуться, он пустил слух о своей смерти, а потом тайком ушёл на запад со старой матерью и встретил Лю Бэя в походе.',
        'Он служил Шу больше сорока лет. Позднее присловье шутит: «В Шу не осталось великих генералов — вот и Ляо Хуа ведёт авангард». Он умер в 264 году по дороге в ссылку на север.' ] },
      places:[ ['Jiangling','Цзянлин',30.35,112.19,'Captured here, 220','Здесь попал в плен, 220'],
               ['Chengdu','Чэнду',30.66,104.07,'Served Shu to the end','Служил Шу до конца'] ],
      cry:{ en:'Never too late!', ru:'Никогда не поздно!' }, voice:v('old', 107, 'bu wan', .3) },

    P6: { sq8:'f2', cls:'P', art:'china-pawn', mirror:false, real:true, src:'record',
      name:{ en:'Wang Ping', ru:'Ван Пин' }, title:{ en:'The Unshaken', ru:'Непоколебимый' },
      dates:{ en:'died 248', ru:'ум. 248' }, trait:{ en:'Steady', ru:'Стойкий' },
      sw:sw('P', 'holds his square, but he cannot take a blow.', 'держит свою клетку, но удара не выдержит.'),
      note:{ en:'A general who could barely read, yet saw clearly. At Jieting in 228 his small unit stood firm and beat its drums while the rest of the army ran.',
             ru:'Генерал, едва умевший читать, но видевший ясно. При Цзетине в 228 году его небольшой отряд стоял твёрдо и бил в барабаны, пока остальная армия бежала.' },
      history:{ en:[
        'Wang Ping came from Baxi in the west and first served Cao Cao. In 219 he went over to Liu Bei. The records say he knew fewer than ten written characters.',
        'At Jieting in 228 he warned the commander Ma Su not to camp on a hill away from water. Ma Su ignored him and was crushed. Wang Ping\'s thousand men beat their drums and held, and the enemy feared a trap.',
        'In 244 he defended Hanzhong against a huge Wei invasion and turned it back. He died in 248.' ],
        ru:[
        'Ван Пин был родом из Баси на западе и сначала служил Цао Цао. В 219 году он перешёл к Лю Бэю. Летописи говорят, что он знал меньше десяти иероглифов.',
        'При Цзетине в 228 году он предупреждал командира Ма Су не ставить лагерь на холме вдали от воды. Ма Су не послушал и был разбит. Тысяча воинов Ван Пина била в барабаны и стояла, и враг побоялся засады.',
        'В 244 году он защитил Ханьчжун от огромного вторжения Вэй и отбросил его. Он умер в 248 году.' ] },
      places:[ ['Jieting','Цзетин',34.86,105.67,'Stood firm, 228','Выстоял, 228'],
               ['Hanzhong','Ханьчжун',33.07,107.03,'Saved it, 244','Спас его, 244'] ],
      cry:{ en:'Beat the drums!', ru:'Бей в барабаны!' }, voice:v('man', 119, 'gao di', .2) },

    P7: { sq8:'g2', cls:'P', art:'china-pawn', mirror:true, real:true, src:'record',
      name:{ en:'Zhang Ni', ru:'Чжан Ни' }, title:{ en:'One More March', ru:'Ещё один поход' },
      dates:{ en:'died 254', ru:'ум. 254' }, trait:{ en:'Dutiful', ru:'Исполнительный' },
      sw:sw('P', 'marches anywhere you send him; one hit ends the march.', 'пойдёт куда пошлёшь; один удар — и поход окончен.'),
      note:{ en:'A governor who brought peace to the wild southern hills of Shu. Old and ill, he still joined one last campaign north in 254 and died fighting.',
             ru:'Правитель, принёсший мир в дикие южные горы Шу. Старый и больной, он всё же пошёл в последний поход на север в 254 году и погиб в бою.' },
      history:{ en:[
        'Zhang Ni, called Boqi, came from Baxi. He joined Liu Bei when Shu took the west and served in its southern campaigns.',
        'As governor of Yuexi in the far south-west he won over the hill peoples, and when he left they followed him weeping.',
        'In 254, though sick, he insisted on marching north with Jiang Wei. He fell in battle near Didao, holding back the enemy so others could win.' ],
        ru:[
        'Чжан Ни по прозванию Боци был из Баси. Он пришёл к Лю Бэю, когда Шу заняло запад, и служил в южных походах.',
        'Правителем Юэси на дальнем юго-западе он завоевал доверие горных народов, и когда он уезжал, они шли за ним со слезами.',
        'В 254 году, хоть и больной, он настоял на походе на север с Цзян Вэем. Он пал в бою близ Дидао, сдерживая врага, чтобы победили другие.' ] },
      places:[ ['Yuexi (Xichang)','Юэси (Сичан)',27.89,102.26,'Governed the south','Правил югом'],
               ['Didao (Lintao)','Дидао (Линьтао)',35.38,103.86,'Fell in battle, 254','Пал в бою, 254'] ],
      cry:{ en:'One more march!', ru:'Ещё один поход!' }, voice:v('man', 137, 'shu a', .15) },

    P8: { sq8:'h2', cls:'P', art:'china-pawn', mirror:false, real:true, src:'record',
      name:{ en:'Deng Zhi', ru:'Дэн Чжи' }, title:{ en:'The Peacemaker', ru:'Миротворец' },
      dates:{ en:'died 251', ru:'ум. 251' }, trait:{ en:'Honest', ru:'Честный' },
      sw:sw('P', 'better at talking than fighting, so keep him covered.', 'говорит лучше, чем бьётся, так что прикрывай его.'),
      note:{ en:'The envoy who mended the alliance with Wu in 223, after the two states had fought a bitter war. Sun Quan of Wu admired his honest words.',
             ru:'Посол, восстановивший союз с У в 223 году после жестокой войны двух царств. Сунь Цюань из У восхищался его честными словами.' },
      history:{ en:[
        'Deng Zhi, called Bozhi, was a descendant of a famous Han general. Zhuge Liang noticed his good sense.',
        'In 223, right after Liu Bei\'s defeat by Wu, Zhuge Liang sent him to the Wu court. Deng Zhi spoke so plainly and wisely that Sun Quan broke with Wei and allied with Shu again.',
        'He later commanded the eastern border at Jiangzhou for many years and was known for living simply. He died in 251.' ],
        ru:[
        'Дэн Чжи по прозванию Бочжи был потомком знаменитого ханьского генерала. Чжугэ Лян заметил его здравый ум.',
        'В 223 году, сразу после поражения Лю Бэя от У, Чжугэ Лян отправил его ко двору У. Дэн Чжи говорил так прямо и мудро, что Сунь Цюань порвал с Вэй и снова заключил союз с Шу.',
        'Позже он много лет командовал восточной границей в Цзянчжоу и славился скромной жизнью. Он умер в 251 году.' ] },
      places:[ ['Wuchang (Ezhou)','Учан (Эчжоу)',30.39,114.89,'The Wu court, 223','Двор У, 223'],
               ['Jiangzhou (Chongqing)','Цзянчжоу (Чунцин)',29.56,106.55,'Guarded the east','Охранял восток'] ],
      cry:{ en:'Words win too!', ru:'Слово тоже побеждает!' }, voice:v('man', 123, 'he wu', 0) }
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
    'tokugawa.B1': hs('sure',   'Still Got It',       'Глаз-алмаз',     'fx_bullseye',   'Ninety-three. Glasses not invented yet.', 'Девяносто три. Очки ещё не изобрели.'),
    'tokugawa.B2': hs('reroll', 'Nobody Saw That',    'Никто не видел', 'fx_smoke',      'That miss? A ninja was never here.', 'Промах? Ниндзя здесь не было.'),
    'tokugawa.R1': hs('dmg',    'Last Stand',         'Последний бой',  'fx_thunder',    'Fushimi held. To the last man. Literally.', 'Фусими стоял. До последнего. Буквально.'),
    'tokugawa.R2': hs('stun',   'Shrimp Dance',       'Танец креветки', 'fx_drum',       'The enemy stops to watch. Mistake.', 'Враг засмотрелся. Зря.'),
    'tokugawa.P1': hs('aim',    'First Spear',        'Первое копьё',   'fx_charge',     'First at Shizugatake. First here too.', 'Первый при Сидзугатакэ. И тут первый.'),
    'tokugawa.P2': hs('aim',    'No Orders Needed',   'Без приказа',    'fx_charge',     'Started Sekigahara early. In the fog.', 'Начал Сэкигахару раньше всех. В тумане.'),
    'tokugawa.P3': hs('exec',   'Told You So',        'Я же говорил!',  'fx_hunt',       'Wrote it all down. Will remind you.', 'Всё записал. Ещё напомнит.'),
    'tokugawa.P4': hs('stun',   'Join Our Side',      'Переходи к нам', 'fx_drum',       'Kobayakawa said yes. Eventually.', 'Кобаякава согласился. В итоге.'),
    'tokugawa.P5': hs('ward',   'Built It Myself',    'Сам построил',   'fx_shieldwall', 'Changed masters seven times. Walls, never.', 'Сменил семь хозяев. Стены — ни разу.'),
    'tokugawa.P6': hs('heal',   'Tea Break',          'Чайная пауза',   'fx_incense',    'War can wait. The tea cannot.', 'Война подождёт. Чай — нет.'),
    'tokugawa.P7': hs('volley', 'Storm by Lunch',     'Штурм к обеду',  'fx_volley',     'Gifu took a day. You take a turn.', 'Гифу взял за день. Тебя — за ход.'),
    'tokugawa.P8': hs('reroll', 'Change of Heart',    'Я передумал',    'fx_fate',       'Er… whose side am I on? Again!', 'Э-э… а я за кого? Ещё раз!'),
    'maurya.K':    hs('ward',   'Peace Treaty',       'Мирный договор', 'fx_shieldwall', 'Peace, carved in stone. After Kalinga.', 'Мир, высеченный в камне. После Калинги.'),
    'maurya.Q':    hs('pierce', 'Subtle Hint',        'Тонкий намёк',   'fx_pierce',     'The chief queen does not repeat herself.', 'Старшая царица не повторяет дважды.'),
    'maurya.N1':   hs('stun',   '500 Elephants',      'Пятьсот слонов', 'fx_stomp',      'Gave Seleucus 500. Kept the angry ones.', 'Селевку отдал пятьсот. Злых оставил.'),
    'maurya.N2':   hs('dmg',    'Foe-Slayer',         'Амитрагхата',    'fx_cleave',     'It\'s literally his title.', 'Это буквально его титул.'),
    'maurya.B1':   hs('reroll', 'Plan B',             'План Б',         'fx_fate',       'Also wrote plans C through Z.', 'Планы от В до Я тоже готовы.'),
    'maurya.B2':   hs('exec',   'Just Doing My Job',  'Долг службы',    'fx_hunt',       'Crowned one prince. Finishes the rest.', 'Одного царевича короновал. Остальных добьёт.'),
    'maurya.R1':   hs('ward',   'The Dam Holds',      'Плотина держит', 'fx_shieldwall', 'Sudarshana lake. Built to last centuries.', 'Озеро Сударшана. Строил на века.'),
    'maurya.R2':   hs('volley', 'Open the Sluices',   'Открыть шлюзы',  'fx_volley',     'Irrigation, but aggressive.', 'Орошение, но агрессивное.'),
    'maurya.P1':   hs('sure',   'The Middle Way',     'Срединный путь', 'fx_bullseye',   'Not a miss. Not a crit. Enlightened graze.', 'Не промах, не крит. Просветлённое ранение.'),
    'maurya.P2':   hs('heal',   'Bodhi Sapling',      'Росток Бодхи',   'fx_incense',    'Carried a tree to Lanka. Carries you too.', 'Донесла дерево до Ланки. Донесёт и тебя.'),
    'maurya.P3':   hs('stun',   'Lullaby',            'Колыбельная',    'fx_drum',       'Sings so well, enemies forget to move.', 'Поёт так, что враг забывает ходить.'),
    'maurya.P4':   hs('aim',    'Quiet Poke',         'Тихий тычок',    'fx_charge',     'The only prince named in stone. Pokes hard.', 'Единственный царевич в надписи. Тычет больно.'),
    'maurya.P5':   hs('volley', 'Gifts for All',      'Дары всем',      'fx_volley',     'Her edict lists the gifts. And the neighbours.', 'В её указе — дары. И соседям достанется.'),
    'maurya.P6':   hs('reroll', 'Back to the Cave',   'Назад в пещеру', 'fx_smoke',      'Gave away caves. Keeps one for retries.', 'Раздарил пещеры. Одну оставил для повтора.'),
    'maurya.P7':   hs('aim',    'Ahimsa, Mostly',     'Ахимса… почти',  'fx_charge',     'Non-violence. With exceptions.', 'Ненасилие. С исключениями.'),
    'maurya.P8':   hs('dmg',    'King for a Week',    'Царь на неделю', 'fx_thunder',    'Seven days on the throne. Make them count.', 'Семь дней на троне. Надо успеть.'),
    'china.K':     hs('heal',   'Tears of Liu Bei',   'Слёзы Лю Бэя',   'fx_incense',    'Wept his way to an empire. Works on wounds.', 'Слезами взял царство. И раны лечит.'),
    'china.Q':     hs('pierce', 'I Am Zhao Zilong',   'Я Чжао Цзылун',  'fx_pierce',     'Through Cao Cao\'s army. With a baby.', 'Сквозь войско Цао Цао. С младенцем.'),
    'china.N1':    hs('dmg',    'Green Dragon',       'Зелёный дракон', 'fx_dragon',     'Eighty-two catties of polearm. Plus beard.', 'Восемьдесят два цзиня алебарды. И борода.'),
    'china.N2':    hs('aim',    'Liang Gallop',       'Лянский галоп',  'fx_charge',     'Made Cao Cao cut his own beard to escape.', 'Цао Цао бороду сбрил, лишь бы удрать.'),
    'china.B1':    hs('volley', 'Borrowed Arrows',    'Стрелы взаймы',  'fx_volley',     'Borrowed 100 000 from Cao Cao. Returning now.', 'Занял у Цао Цао сто тысяч. Возвращаю.'),
    'china.B2':    hs('reroll', 'From the Ashes',     'Из пепла',       'fx_wind',       'Phoenixes get a second try.', 'Фениксу положена вторая попытка.'),
    'china.R1':    hs('stun',   'Bridge Roar',        'Рык на мосту',   'fx_drum',       'One shout at Changban. Army reconsidered.', 'Один крик у Чанбаня — войско передумало.'),
    'china.R2':    hs('sure',   'Old, Not Blind',     'Стар, не слеп',  'fx_bullseye',   'Seventy at Dingjun. Still hits.', 'Под Динцзюнем ему семьдесят. Попадает.'),
    'china.P1':    hs('pierce', 'Shortcut',           'Короткий путь',  'fx_pierce',     'The Ziwu plan, finally approved.', 'План через Цзыу наконец одобрен.'),
    'china.P2':    hs('reroll', 'Ninth Time Lucky',   'Девятый поход',  'fx_fate',       'Eight northern campaigns. One more!', 'Восемь походов на север. Ещё один!'),
    'china.P3':    hs('ward',   'Father\'s Shadow',   'Тень отца',      'fx_shieldwall', 'Dad\'s got the beard. I\'ve got his back.', 'У отца борода. У меня — его спина.'),
    'china.P4':    hs('exec',   'I Dare!',            'Я посмею!',      'fx_hunt',       'Someone asked who dares. He did.', 'Кто-то спросил, кто посмеет. Он посмел.'),
    'china.P5':    hs('aim',    'Vanguard by Default', 'Я за главного', 'fx_charge',     'No great generals left. So: Liao Hua.', 'Великих не осталось. Значит, Ляо Хуа.'),
    'china.P6':    hs('stun',   'Fake Ambush',        'Ложная засада',  'fx_drum',       'Drums at Jieting. Nobody behind them.', 'Барабаны у Цзетина. За ними — никого.'),
    'china.P7':    hs('dmg',    'One Last March',     'Ещё один марш',  'fx_thunder',    'Sick, old, marching anyway.', 'Больной, старый — и всё равно в поход.'),
    'china.P8':    hs('sure',   'Words Land Too',     'Слово в цель',   'fx_bullseye',   'Talked Wu into peace. Talks you into a wound.', 'Уговорил У на мир. Уговорит и на ранение.')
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

  return { data: {
    CLASSES, MOD_CLAMP, BANDS, STAR_CAP, FATE_CAP, FATE_BONUS, SPIRIT_CAP, HAND_SIZE, DECK_SIZE, SUPPORT_CLAMP, LEVEL_EDGE_CLAMP,
    TIERS, BOARDS, ARMIES, FIELD_NAMES, CHARACTERS, CARDS, COMMANDERS, TRAITS, RENOWN, CHRONICLE, HINTS, LESSONS, lessonCfg, tutorialFor, CODEX, ROSTER, rosterSlot, rosterFor, slotsFor, pieceInfo,
    MATERIAL, DUEL_PRIZE, MATCH_MS, ROUND_CAP_V3, COMBAT4, COMBAT_V2, COMBAT_M3, COMBAT_M4, AUTO_M3, SKILLS_V2, LINES_V2, ELIXIR, POWER_MOD, SPECIAL_MOD, PERKS, SP_FX4, SPECIALS, specialFor, SUPER_TYPES, SUPER_VFX, HERO_SUPER, superFor, ARMY_IDS, CRIES, CRY_CLASS, voiceFor,
    WP, BASE_VALUE, ELEPHANT_VALUE, SPIRIT_START_DEFAULT, COMMANDER_COST, SPELL_TYPES,
    card, pool, deckAverage, renownLevel, unlocked
  } };
});
