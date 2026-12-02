# TIMURAJI · Battle Chess — V4 combat contract (two dice, fast fights)

Status: **authoritative**. V4 overrides `docs/V3.md` wherever they conflict; where V4 is silent, V3 still applies
(look, i18n, honesty rules §2.4, 5:00 clock §2.5, material P1 N3 B3 R5 Q9, King's Duel §2.6, file conventions).

Inputs judged (durable copies in `docs/v4-proto/`): `design/combat-A.md` (opposed roll), `design/combat-B.md` (attack
ladder + guard die), `design/ux.md` (battle flow + `ux-proto/`), and the independent pace analysis (harness in
`harness/`, results in `harness/out/`). The judge re-ran the tuned model on the harness (`harness/out/gate-JAT3.txt`,
identical to the analyst's numbers) and wrote the reference implementation `docs/v4-proto/v4-combat-ref.js`, whose output
`docs/v4-proto/ref-tables.txt` is the source of every exact number below.

Hard constraints for every builder (unchanged): vanilla JS, classic `<script defer>` UMD files, no build, runs from
`file://` and as an artifact; engine pure and seeded (`BC.rng` only); EN + RU for every player-facing string (RU without
Latin words); 360×640, 390×844, 1440×900; reduced motion; zero console errors; **every % shown is exact from
`odds()`**; nothing the player does changes a face; no STOP button; no git commits; `node --test tests/` green (update
tests whose rule legitimately changed and say which; never delete a test to go green).

---

## §0 Rulings

### 0.1 The model: combat-A "opposed roll", tuned (A-T3). Why, in five lines

1. It is the only design whose two dice are *both* real: attacker total vs defender total, so the owner's "both
   characters throw" is literally the rule, and strength shifts the odds smoothly (every +1 ≈ 3–5 points).
2. On the shared harness it rewards skill more than B (Hard beats Normal 70.5 % vs 61 %) and ends fewer games by a lucky
   King kill (43 % vs 67 % regicide in Normal mirrors); B's King dies in ~2.3 Queen attacks.
3. It keeps the owner's ~20 % MISS feel in real play (14–15 % in play, 21 % even) where B collapses to ~9 %.
4. The tuning (Knight/Bishop HP 3, damage +1) gives 18.3 captures per 5:00 match, 0.92 wounded pieces alive on
   average, and puts the minor pieces between Pawn and Rook (in plain A a Knight fought like a Pawn).
5. B's one real advantage, "the first die already means something", is grafted in (§3.3): when the attacker's die lands,
   the defender's 20-cell strip lights up with the result each of their faces would give.

### 0.2 Rulings table

| # | Topic | Ruling |
|---|---|---|
| R1 | Combat model | **Opposed roll** (§1). Attacker d20 thrown FIRST, defender d20 SECOND; the result is the margin between the two totals. Six bands: BACKFIRE / MISS / GRAZE / HIT / HEAVY / CRITICAL. |
| R2 | HP ("more health", O2 vs pace, O7) | **O7 wins.** Small scale: P 2 · N 3 · B 3 · R 3 · Q 3 · K 4. One ordinary blow never kills a healthy equal piece (GRAZE leaves it on 1 ❤), but 42.75 % of even attacks still end in a K.O., and a wounded equal piece dies on ~100 % of the next *landing* blows. No army HP variations in Quick play. |
| R3 | Strong vs weak | Class strength (ATK/DEF) shifts the margin; POW adds damage. Q→P K.O. 83.5 %, P→Q 19.5 %. |
| R4 | Backfire | Margin ≤ −14: attacker loses 1 ❤. 5.25 % in an even fight, 11.25 % for a Pawn attacking a Queen (a long shot is risky), 1.5 % for Q→P; 1.7 % of attacks in play. Never on ranged attacks or specials (they become MISS). |
| R5 | King | HP 4, ATK 1, DEF 3, POW +1. **Royal Armour (V4 meaning):** the first blow that *would K.O.* the King leaves him on 1 ❤ and the armour is gone (once per match). Non-lethal blows do not spend it (V3 spent it on any blow). A CRITICAL on the King deals 4 ❤ instead of a K.O. A King is never K.O.'d by one attack from full health. |
| R6 | King gate (judge ruling on P1) | The "weak vs strong ≤ 3.5 attacks" gate applies to the material ladder P < N/B < R < Q. **The King is measured by its own, stricter gate:** never one-shot from full health; Q→K and R→K between 3.0 and 4.0 attacks (3.52 / 3.75). P→K is 5.49 by design. Reason: any King that a Pawn kills in ≤ 3.5 attacks dies to a Queen in ≤ 2.3 (all variants tried: HP 3, DEF 2, both), which turns matches into a regicide lottery and breaks P3 (strategy over luck). This tightens what matters (the King is not cheap) rather than loosening pace. |
| R7 | Elixir special | Economy unchanged (5 drops, +1 per own turn, +1 per loss, start p1 2 / p2 0). **One effect for every army and class:** +3 to your die total, +1 ❤ on every damaging band (and on a King CRITICAL: 5), cannot backfire. Names and flavour stay; V3 perks `dmg/crit/safe` are ignored in V4 (kept for legacy tiers). Even K.O. 42.75 → 83.5 %. Specials per match are unchanged from V3 (10.1 vs 9.5). |
| R8 | HOLD / PERFECT | Attacker only: PERFECT = +1 on your own die total, declared before the throw (ring and honesty maths as V3 §2.4). Even K.O. 42.75 → 47.5 %. **No defence HOLD**: the defender's die throws by itself 150 ms after the attacker's lands (pace; one declared modifier, by the person acting). The AI's attacking PERFECT rate stays rookie 30 / veteran 55 / warlord 80 %. |
| R9 | Ranged | No backfire (→ MISS) and no move-in on a K.O. Everything else identical. |
| R10 | King's Duel | Formula unchanged: d20 + King ❤ left (now 0–4) + ★ (max 3); higher wins +5; tie re-throws. Shown on the same two-die tray, p1's die first. |
| R11 | Material, clock | Unchanged: P1 N3 B3 R5 Q9 K0, 5:00 shared clock paused during battles, King K.O. wins at once, time-up = material + Duel. |
| R12 | Tier and saves | New tier **`v4`** = `v3` + `opposed:true`. Every V4 match (Quick, vs Friend, lessons, missions) is created with `tier:'v4'`; `v3` and older tiers keep the single-die resolver and all their tests. `newMatch` stamps `s.rulesV = 4`. UI bumps `MATCH_V` to 4: any saved match with `v !== 4` or `state.cfg.tier !== 'v4'` is dropped with the existing `save.old` toast. |
| R13 | Battle screen pace | Binding timeline §3.2: TAP TO CONTINUE appears **4.2 / 4.8 / 6.2 s** after the throw (minor / wound / K.O.); from the first die landing that is 3.0 / 3.6 / 5.0 s (owner's "5 s sequence" at full length for K.O., compressed for minor results). AI battle from opening to TAP ≤ 6.8 s. Fast ×0.5. The UX doc's 5.8 / 6.3 / 7.0 s fails P4 and is not used. |
| R14 | TAP | Every battle (AI attacks too) ends on a big **TAP TO CONTINUE** button; the clock stays paused until the fade-out after the tap. Tap during the sequence skips to the TAP state. Setting "After a battle": Tap (default) / Auto 2 s / Auto 4 s. `?speed=instant` keeps today's no-screen auto-continue. |
| R15 | Badges (O5) | Small emoji pills (⭐ K.O.s · 🩸 wounds · 🛡 blocks) **directly under each plate's HP bar**, like the v2 small stars; no big icons over the fighters or the result word. Board badges stay small and inside the square. |
| R16 | AI (O6) | New search: expectimax over the exact outcome rows from `E.outcomes()`, node-budgeted iterative deepening, deterministic per seed; Hard ≥ 3 plies. Gates in §8. Easy must attack. |
| R17 | Files | §6. BUILD-ENGINE first (API), BUILD-UI and BUILD-AI in parallel against this contract; `v4-combat-ref.js` is the mock for both until the engine lands. |

### 0.3 Gate evidence (final config, judge re-run; `harness/out/gate-JAT3.txt`, `ref-tables.txt`)

Exact numbers are counts over the 400 face pairs. Simulated numbers: real V3 engine + real `ai.js` with V4 combat,
shared 5:00 clock, 4 s of clock per action, battles pause the clock, 400 Normal-vs-Normal matches unless noted.

| Gate | Target | Result | |
|---|---|---|---|
| O1 even mix | ~5 / ~20 / 50–60 / 15–25 | backfire **5.25** · miss **21.0** · damage **54.25** (graze 31.0 / hit 12.75 / heavy 10.5) · crit **19.5** | PASS |
| O1 strong→weak / weak→strong | more / fewer big results | Q→P crit 30.0, K.O. 83.5 · P→Q crit 11.25, K.O. 19.5 | PASS |
| P1 even one-shot K.O. | 30–45 % | **42.75 %** (171/400, every class pair of equals) | PASS |
| P1 even E[attacks to K.O.] | ≤ 2.0 | **1.93** | PASS |
| P1 strong→weak Q→P / R→P | ≤ 1.3 | **1.20 / 1.24** | PASS |
| P1 weak→strong P→Q / P→R / P→N | ≤ 3.5 | **3.16 / 2.86 / 2.62** | PASS |
| P1 King gate (R6) | never one-shot; Q/R→K 3.0–4.0 | 0 % one-shot; **3.52 / 3.75** | PASS |
| P1 wounded dies next | "usually" | equal pieces: target 1 ❤ below max dies on **73.75 %** of attacks = every landing blow; sim: 71.3 % of attacks on a wounded target K.O. it (fresh 68.4 %) | PASS |
| P2 wounded pieces alive (avg) | ≤ 2.5 | **0.92** (Hard mirror 0.95) | PASS |
| P2 attacks with no change | ≤ ~25 % | **15.1 %** in play (exact even 21.0 %) | PASS |
| P2 backfire | rare, small | 5.25 % even, **1.7 %** in play, always 1 ❤ | PASS |
| P3 piece worth | order 1 < 3 ≈ 3 < 5 < 9 | handicap (Hard mirror, score drop): P 8.0 · N 4.3 · B 6.8 · R 16.7 · Q 25.3 (chess control 0.8 · 16.6 · 11.8 · 16.7 · 32.0); regression to K.O. (Normal): P 0.2 · N 3.1 · B 4.8 · R 3.7 · Q 9.2, corr 0.935 (chess control corr 0.76) | PASS on order and Q/R; minors partial (all dice models lose knight forks) → §8 values minors by their combat tables |
| P3 Hard vs Easy | ≥ 85 % | **98.7 %** (current ai.js) | PASS |
| P3 smart vs random | overwhelming | Normal vs random **100 %**, greedy vs random **100 %** | PASS |
| P3 skill step | strategy > luck | Hard vs Normal **70.5 %** | PASS |
| P4 captures per 5:00 | 12–20 | **18.3** (P10 11, P90 23); Hard mirror 16.9; at 5 s/action 16.8; at 3 s/action 19.5 | PASS |
| P4 real time | ≤ 9–10 min | binding timeline §3.2: full-length matches **P50 8.69 / P90 9.25 / max 9.59 min** (Hard mirror 8.51 / 9.12 / 9.74); +0.3 s per battle and +1 s per K.O. slack: P90 9.42 | PASS |
| P4 battle on screen | ≤ ~7 s before TAP | throw→TAP 4.2 / 4.8 / 6.2 s; AI open→TAP 4.8 / 5.4 / 6.8 s | PASS |
| P5 readable | two dice, few kinds, exact % | 2 dice, 6 bands, 4 chips (K.O. / Wound / Miss / Backfire), every % = count/400 | PASS |
| Known AI gaps (owned by §8) | — | Easy mirror only 10.5 captures (Easy too passive, pre-existing); Normal mirror p1 41 % / p2 58.5 % (pre-existing, v3 40.5 / 57.8) | → §8 gates |

---

## §1 Exact rules (tier `v4`)

Reference: `docs/v4-proto/v4-combat-ref.js` (`resolve`). If this text and the reference disagree, the reference wins
and the judge fixes the text.

### 1.1 The throw
- Attacker total `TA = fA + ATK[cls] + ★ (max 3) + PERFECT (+1) + special (+3) + other attack lines`.
- Defender total `TD = fD + DEF[cls] + other defence lines`.
- `margin = TA − TD`. **No natural-1/20 rules and no clamp**: every probability is a plain count over 400 pairs.
- Faces: `fA = RNG.d20(cfg.seed, ply, dieK)`, then `fD = RNG.d20(cfg.seed, ply, dieK + 1)`; `dieK += 2`. Same seed +
  same actions ⇒ same faces, with or without special/PERFECT. `action.faces = [fA, fD]` overrides both **for tests and
  AI simulation only**; no UI flow may set it.
- "Other lines" (only if a board/mission/legacy feature produces them under v4): breakdown lines of kind `grd`, `fort`
  and the terrain lines Forest/Palisade go to the **defender** with their magnitude (`Forest −1` becomes `DEF +1`);
  every other line (`atk`, `stars`, `support`, `level`, `skill` e.g. Arquebus +2, `fate`, `card`, `spell`, `terrain`
  e.g. Ford −1) goes to the **attacker** with its sign. Today's V3 content produces none of these in Quick play.

### 1.2 Classes

| class | ❤ HP | ATK | DEF | POW (damage bonus) |
|---|---|---|---|---|
| Pawn P | 2 | 0 | 0 | 0 |
| Knight N | 3 | 1 | 1 | +1 |
| Bishop B | 3 | 1 | 1 | +1 |
| Rook R | 3 | 2 | 2 | +1 |
| Queen Q | 3 | 3 | 3 | +1 |
| King K | 4 | 1 | 3 | +1, Royal Armour |

Same for every army (no army variations in V4). `hpBonus` (missions) +1 max ❤ each; a third ★ (Legend) +1 max ❤ and
+1 ❤ (unchanged); a promoted pawn becomes a full-HP Queen (unchanged, `baseHp` by tier).

### 1.3 Bands and damage

| margin | band | EN / RU name | effect |
|---|---|---|---|
| ≤ −14 | `backfire` | Backfire / Осечка | attacker −1 ❤ (Royal Armour applies to a King attacker). Ranged or special: becomes `miss`. |
| −13 … −6 | `miss` | Miss / Мимо | nothing |
| −5 … +1 | `graze` | Graze / Царапина | defender −(1 + POW) ❤ |
| +2 … +4 | `hit` | Hit / Удар | defender −(2 + POW) ❤ |
| +5 … +7 | `heavy` | Heavy blow / Мощный удар | defender −(3 + POW) ❤ |
| ≥ +8 | `crit` | Critical / Крит | defender K.O.; a King takes 4 ❤ instead (then Royal Armour) |

Special: +1 ❤ on graze/hit/heavy and on a King crit (5). Any band can be the K.O. (a GRAZE finishes a 1-❤ target).
Result **kinds** (what chips, coach and AI read): `ko` (defender dies), `wound` (defender loses ❤ and lives),
`backfire` (attacker loses ❤), `none` (no ❤ change). Exactly one kind per pair.

### 1.4 Royal Armour (King only, once per match)
If a blow would leave an armoured King at ≤ 0 ❤, he stays on **1 ❤**, `armour = false`, event `armourCrack`. A blow
that leaves him above 0 does not touch the armour. This applies to any source (combat, backfire on an attacking King,
mission effects). So a full King needs at least two landing blows, and a King on 1 ❤ with armour survives one more.

### 1.5 After the blow (unchanged V3 order, new triggers)
- Defender K.O. by a melee attack ⇒ attacker moves in (any band), promotion as V3. Ranged / Arquebus / palanquin: no move-in.
- Attacker K.O.'d by its own backfire ⇒ it dies; the defender's side scores its material and the defender gets ⭐ + `kos`.
- Stars: K.O. ⇒ +1 ★ to the survivor who caused it (cap 3; third ★ = Legend). ★ = +1 ATK each (attacker side only).
- Counters (badges): `wounds` +1 to each piece that lost ≥ 1 ❤ in the attack; `blocks` +1 to the defender when it lost
  0 ❤ and survived (miss, backfire); `kos` as above.

### 1.6 Exact tables (plain attack, full HP; `ref-tables.txt` has PERFECT, special, ranged, 3★, wounded targets)

One-shot K.O. % (rows attacker, columns defender P N B R Q K):

|   | P | N | B | R | Q | K |
|---|---|---|---|---|---|---|
| P | 42.75 | 26.25 | 26.25 | 22.75 | 19.50 | 0 |
| N | 77.25 | 42.75 | 42.75 | 38.25 | 34.00 | 0 |
| B | 77.25 | 42.75 | 42.75 | 38.25 | 34.00 | 0 |
| R | 80.50 | 47.50 | 47.50 | 42.75 | 38.25 | 0 |
| Q | 83.50 | 52.50 | 52.50 | 47.50 | 42.75 | 0 |
| K | 77.25 | 42.75 | 42.75 | 38.25 | 34.00 | 0 |

E[attacks to K.O.] (exact Markov chain, immortal attacker):

|   | P | N | B | R | Q | K |
|---|---|---|---|---|---|---|
| P | 1.93 | 2.62 | 2.62 | 2.86 | 3.16 | 5.49 |
| N | 1.29 | 1.93 | 1.93 | 2.08 | 2.25 | 4.02 |
| R | 1.24 | 1.79 | 1.79 | 1.93 | 2.08 | 3.75 |
| Q | 1.20 | 1.67 | 1.67 | 1.79 | 1.93 | 3.52 |
| K | 1.29 | 1.93 | 1.93 | 2.08 | 2.25 | 4.02 |

Even mix (counts /400): backfire 21 · miss 84 · graze 124 · hit 51 · heavy 42 · crit 78 → K.O. 171 · wound 124 ·
none 84 · backfire 21. With PERFECT K.O. 190; with special 334; special + PERFECT 345. N with 3★ vs N: K.O. 229.
King's Duel P(p1 wins) for bonus difference 0…4: 50.0 / 55.1 / 59.9 / 64.5 / 68.8 %.

### 1.7 What does not change
Movement, no check, no castling, pawn double step, auto-Queen, elixir economy, clock, material, time-up scoring,
missions' goal kinds and `hpBonus`, lessons' structure, Shu Han army data (it uses the same class table).

---

## §2 Engine API contract (BUILD-ENGINE)

### 2.1 Data (`js/data.js`)
- `TIERS.v4 = Object.assign({}, TIERS.v3, { opposed:true, rulesV:4 })`.
- `COMBAT4 = { CLS:{ P:{hp:2,atk:0,def:0,pow:0}, N:{hp:3,atk:1,def:1,pow:1}, B:{…same as N}, R:{hp:3,atk:2,def:2,pow:1},
  Q:{hp:3,atk:3,def:3,pow:1}, K:{hp:4,atk:1,def:3,pow:1} }, BANDS:{ backfire:-14, miss:-6, graze:1, hit:4, heavy:7 }`
  (inclusive upper bounds; crit above), `BASE_DMG:{graze:1,hit:2,heavy:3}, KING_CRIT:4, BACKFIRE_DMG:1, SPECIAL_AIM:3,
  SPECIAL_DMG:1, POWER_AIM:1, KINDS:['ko','wound','none','backfire'] }`. Export it.
- `LESSONS[*].tier = 'v4'`; lesson coach `on` keys per §4.2. `specialFor()` unchanged (names/flavour); V4 reads only
  `name`, `flavour`, `id`.
- `BASE_VALUE` for the AI stays `MATERIAL` (Q 9); the AI adds HP and combat terms itself (§8).

### 2.2 Engine (`js/engine.js`)
- `opposed(s) = !!tierOf(s).opposed`. `baseHp(cls, army, tier)` returns `COMBAT4.CLS[cls].hp` when the tier is opposed.
- `newMatch`: for tier v4 set `s.rulesV = 4`; pieces get v4 HP; everything else as v3.
- `combatCtx` (v4): builds `ctx.atkLines` / `ctx.defLines` (each `{label, value, kind, id?}`), `ctx.atkMod`,
  `ctx.defMod` per §1.1 (ATK label `ATK`, DEF label `DEF`, `★`, special name `+3`, `Perfect +1`). Keep `ctx.breakdown`
  = atkLines followed by defLines with defence values negated, and `ctx.mod = atkMod − defMod` (legacy readers).
- `bandOf4(margin)` → band name; `outcome4(ctx, band)` → `{band, dmgDef, dmgAtt, destroy}` per §1.3; `wound()` uses
  the V4 armour rule (§1.4) when opposed (no `env.shield` in v4).
- **`odds(s, from, to, {special, power})` (v4 shape)** — still the only source of every % in the UI:
  ```
  { v:4, opposed:true,
    p:{ backfire, miss, graze, hit, heavy, crit },        // exact /400, sum 1 (special/ranged: backfire folded into miss)
    kinds:{ ko, wound, none, backfire },                    // exact, mutually exclusive, sum 1 → the four chips
    ko, kill:ko, wound, none, backfire,                     // same numbers, flat
    hit,                                                    // legacy meaning: P(defender loses ≥ 1 ❤ or dies) = ko + wound
    bleed, attDeath,                                        // P(attacker loses ❤), P(attacker dies)
    eDmg, eDmgAtt,                                          // expected ❤ lost by defender / attacker
    dmg:{ graze, hit, heavy, crit },                        // ❤ each band deals to THIS target ('ko' for crit on non-King)
    atk:{ mod, lines:[…] }, def:{ mod, lines:[…] },         // the two breakdowns the plates/readouts show
    mod, rawMod:mod, capped:false, breakdown,               // legacy (atk − def)
    bandGrid, kindGrid,                                     // 400-char strings, index (fA−1)*20 + (fD−1);
                                                            //   bandGrid chars B M G H V C (backfire miss graze hit heaVy crit), kindGrid K W N F (ko wound none backfire)
    headline:{ kind:'ko'|'wound', value },                  // board chip: K.O.% when > 0, else Wound%
    special:id|null, power:bool, ranged:bool }
  ```
  V3's `faces`, `need`, `critFrom`, `p.riposte/repelled/clash/cut` are **not** provided in v4 (UI and AI move to the new
  fields). Legacy tiers return the V3 shape unchanged. Ghost/PERFECT/special % = `odds({…}).ko` (or `.wound` when ko is 0).
- **`outcomes(s, from, to, opts)`** (new, pure, memoised by class/HP/armour/stars/modifier key; works on every tier: v4
  enumerates 400 pairs, legacy enumerates its 20 faces / 400 advantage pairs): rows merged by result, sorted by `n` desc,
  at most 6: `[{ n, p, kind, bands:{band:n}, defHp, defArmour, attHp, attArmour, rep:[fA, fD] }]` (`rep` = first pair in
  index order giving that row; legacy `rep:[face]`). `apply(s, {…attack, faces: row.rep})` must reproduce the row.
- **`apply(s, {type:'attack', from, to, special, power, faces?})`** v4 events, in order: `elixir` (special) →
  **`combat`** → `damage`/`armourCrack` → `death` → `move` (move-in) → `promote` → `star`/`legend`:
  ```
  { t:'combat', v:4, side, from, to, attId, defId, attCls, defCls,
    faces:[fA, fD], face:fA, totals:{att:TA, def:TD}, margin, mods:{att, def}, lines:{att:[…], def:[…]},
    band, kind, dmgDef, dmgAtt, killedDef, killedAtt, armourCrack:null|'att'|'def', movedIn, ranged, table,
    special:id|null, power, defHpBefore, defMax, attHpBefore, attMax, p, kinds, ko }
  ```
  `log` line: `"<att> (e4) attacks <def> (d5): 13+2 vs 9+1 → +5 HEAVY"`. Chronicle beat `cut` fires on `crit`.
- `duelOdds`, `endByTime`, `material`, `legalActions({specials})`, `goalState`, `lessonState`: unchanged API; the
  Duel bonus now reads v4 King HP (0–4).
- `E._` exports for the AI: `opposed`, `bandOf4`, `outcome4`, plus the existing internals.

### 2.3 Campaign (`js/campaign.js`, `js/data-campaign.js`)
- `buildCfg` → `tier:'v4'`. Goal kinds untouched. `hpBonus` = +1 max ❤.
- **Round-limit check (required):** run each of the 16 missions 40 times with the Hard AI playing p1 under `v3` and
  under `v4` (new script `tools/missions4.js`, owned by BUILD-ENGINE); any mission whose v4 clear rate is more than 15 points below v3
  gets +2 `rounds` (goal text that names the number updates with it, EN+RU). Record the table in the PR notes.

### 2.4 Save / version
Engine: `s.rulesV = 4` (v4 only). UI: `MATCH_V = 4`; on boot drop `bc2.match` when `v !== 4 || state.cfg.tier !== 'v4'`
(toast `save.old`, existing). `M.resume` refuses the same. Lessons/missions are never saved (unchanged).

---

## §3 Battle screen (BUILD-UI) — UX doc `design/ux.md` with the changes below

Keep from `ux.md`: §0 overview, §2 layout table (tray with two slots, attacker slot on the attacker's side, you always on
the left, VS disc, world layer for zoom/shake), §4 result choreography (except TAP times), §5 die physics as pure
`poseAt(plan, t)` (start from `ux-proto/d20v4.js`), §6 HP bar, §7 badges, §8 TAP/skip/keyboard/setting, §10 test IDs.
**Drop:** guard pills and the guard-chevron flight (B only), "NAT" tags, the attack-ladder strip under the attacker
die, the separate compare beat. **Change:** timings (§3.2), strips (§3.3), chips (§3.4).

### 3.1 Event the screen consumes
`ev` = the v4 `combat` event (§2.2). The screen needs `faces`, `totals`, `mods`, `lines`, `band`, `kind`, `dmgDef`,
`dmgAtt`, `killedDef`, `killedAtt`, `armourCrack`, `special`, `power`, `defHpBefore/defMax/attHpBefore/attMax`, and the
pre-roll `odds()` (`kinds`, `kindGrid`). The final HP/badges always equal the post-apply state.

### 3.2 Binding timeline (ms; O = screen opens, 0 = throw)

| Normal | what | `data-phase` |
|---|---|---|
| O+0 | attacker squash on board; `attack`; **clock paused** | intro |
| O+60–500 | scrim, fighters slide in, plates pop (HP bar + small badges) | intro |
| O+500 | human: chooser (elixir 5) + HOLD ready. AI: throws at **O+600** (no ring; its PERFECT chip appears on its readout) | hold |
| 0–150 | attacker die flies from HOLD / its edge | die-att |
| 150–850 | tumble, 7 face changes at `150 + 700·(i/7)^1.7`, two hops (.55 / .22 × die) with squash .18 / .08, shadow follows height; `dieTick`, `dieClack` | die-att |
| 850–1050 | teeter on the edge between the teeter face and the result | die-att |
| 1050–1200 | tip; **A = 1200** face final; settle thunk to 1320, digit 1.28× cream, other faces dim | att-landed |
| 1250 | readout pops `13 +2 = 15`; **defender strip lights up** (§3.3) | att-landed |
| 1350–2550 | defender die from the defender's side, team colour: fly 150, tumble 650 (6 faces), hops .5 / .2, **teeter 300** (rocks between two cells of different colour when possible), tip 100; **D = 2550** | die-def |
| 2600 | defender readout `9 +3 = 12`; margin chip `+3 → HIT` in the band colour; winner slot gold ring, loser dims, VS arrow at the loser | compare |
| **R = 2700** | result word slams (+ "K.O.!" sub-line when lethal); sequence starts (ux.md §4 choreography) | sequence |
| R+1500 = **4200** | TAP for **minor**: miss, non-lethal backfire, non-lethal graze | tap |
| R+2100 = **4800** | TAP for **wound**: non-lethal hit / heavy (incl. a King crit or armour save) | tap |
| R+3500 = **6200** | TAP for **K.O.** (any lethal result incl. backfire K.O.): impact R+260, hit-stop 140, HP drain from R+540, dissolve at drain end + 100 (420 ms, 16 dust), ⭐ flyer +250→+530 into the victor's ⭐ badge, "+N pts" flyer +700 (900 ms), victor hop + `cryWin` +900, freeze-frame glow until TAP | tap |

- **Fast** (setting): every value ×0.5 → A 600, D 1275, R 1350, TAP **2100 / 2400 / 3100**; AI throws at O+300.
- **Reduced motion:** dice cross-fade through their last 4 faces in place (100 ms each): A 400, D 900, R 1000; no
  hops/shake/zoom/particles/lunges; TAP **2000 / 2300 / 2800**; static glow instead of pulse.
- **`?speed=instant`:** no battle screen, auto-continue, clock never stops (tests). **`?speed=turbo`:** ×0.1, still needs TAP (QA).
- Expose `BC.fx.timeline(kind, speed)` returning this table so tests read numbers from one place.

### 3.3 Dice tray and strips (graft from design B)
- Two slots: die (64 px phone / 52 at H ≤ 700 / 96 desktop) → readout (label ATTACK/DEFENCE, `face ±mod = total`
  28 / 22 / 36 px). No strip under the attacker die.
- **Defender strip** (20 cells under the defender die), hidden until A+50: cell f is coloured by `kindGrid[(fA−1)*20 + f−1]`:
  K.O. = gold/red, Wound = orange, Miss = grey, Backfire = pink. A one-line caption above it: EN "Their die: ≤ 7 K.O."
  / RU «Их кубик: до 7 — нокаут» (the largest face that still gives K.O.; "no K.O." when none; for a King target the
  caption names the best kind). The landed face cell gets `.landed`. This gives the first die its payoff.
- Pre-roll the tray shows both dice idle (defender at .55 opacity) and the four chips (§3.4).

### 3.4 Chips, HOLD, chooser
- Pre-roll chips (one row, mutually exclusive, from `odds().kinds`): `K.O. 43%` · `Wound 31%` · `Miss 21%` ·
  `Backfire 5%` (hide a 0 % chip). Rounded `Math.round(p*100)` from the one `odds()` call.
- Chooser (elixir 5): `[⚔ ATTACK K.O. 43%] [⚡ SPECIAL K.O. 84%]` (+ special name and "+3 · +1 ❤ · no backfire").
  Against an armoured King the buttons show Wound % (headline kind).
- HOLD ring and PERFECT arc exactly as V3 §2.4; the ghost shows `odds({special, power:true}).ko`; the arc greys out
  with MAX when PERFECT adds 0 points.
- Board % chip on enemies = `odds().headline` (K.O.% or Wound%).

### 3.5 TAP TO CONTINUE
As ux.md §8: bottom centre, `min(100% − 32px, 420px)` × 72 px phone (64 at H ≤ 700; 380 × 64 desktop with the
`Enter ↵` chip); pop-in, **armed after 350 ms** (`data-armed`), pulse from +600 ms; Enter/Space/tap closes; a tap
elsewhere in the TAP state wiggles it. After the throw, a tap anywhere else (or Esc/Space/Enter) jumps to the final frame
within 150 ms and shows TAP. The `BC.fx.play` promise resolves only after the fade-out; the shell resumes the clock then.
Setting `bc1.settings.battleAuto` = 0 (default) / 2 / 4 s with a draining `tap-ring`. Hot seat always taps.

### 3.6 HP bar and badges (O5)
- Plate: name · role line (`♜ Rook · 5 pts`) · **segmented HP bar** (one rounded segment per ❤ up to 8, dense ticks
  above) + `2/3` · **badge row directly under the bar** (gap 3 px), left-aligned on your plate, mirrored on the foe's.
- Bar colour: > 50 % green `#2FD27A`, 26–50 % `--gold`, ≤ 25 % or exactly 1 ❤ `--heart` with a soft pulse ("one more
  blow"). King: gold rim = armour; cracks grey/dashed on `armourCrack` (sound `armour`).
- Badges `.bdg`: pill 22 px (26 desktop), dark translucent fill, `BC.glyphs.badge(kind)` at 18 / 22 px **without** the
  digit, count as stroked text; order ⭐ K.O.s · 🩸 wounds · 🛡 blocks; zero counts hidden on plates. Earned in the
  sequence: pop 0 → 1.3 → 1 with a 900 ms gold glow; only ⭐ flies (small). **Removed:** `.res-icon`, `.block-shield`,
  `.pl-star` 30 px, any icon > 32 px over the fighters or the result word.
- Board units: keep the small `.u-bdgs`, anchored at the right end of the unit HP bar, `clamp(12px, sq·.28, 22px)`,
  max 3 (+N), always inside the square. Unit HP bar segmented up to 6 ❤ (team colour).
- Left panel / phone card: same bar as the plate, all three badges with zeros greyed (learning aid).

### 3.7 Sounds (`js/audio.js`)
Existing cues reused: `dieTick {i}`, `dieClack {k}`, `dieTeeter`, `dieSettle`, `land`, `hit`, `miss`, `crit`, `ko`,
`clash`, `hurt`, `shield`, `wound`, `star`, `armour`, `cryWin`. Mapping: backfire → `clash` + `hurt`; miss →
`miss`; graze → `hit {soft:true}`; hit → `hit`; heavy → `hit {heavy:true}`; crit → `crit`; K.O. → `ko`. The defender
die passes `{role:'def'}` (pitch −3 semitones). **New cues:** `dieThrow {role}` (short whoosh as each die leaves) and
`tapReady` (soft two-note chime when TAP arms). Both render clean in `tests/audio.test.js`.

### 3.8 King's Duel and other dice
The time-up Duel uses the same tray: p1's die first, then p2's (the second teeters), totals `d20 + ❤ + ★`, tie →
"CLASH! Again" re-throw, winner +5, then TAP TO CONTINUE → results. The CHOICE roll (if any) uses one slot.

---

## §4 Lessons, coach, missions, help text (EN + RU; RU has no Latin words)

### 4.1 Where strings go
BUILD-ENGINE adds rules text to the `V4:engine` block of `js/i18n.js`; BUILD-UI adds screen text to `V4:ui`. To change
an existing key, **redefine it in your V4 block** (later rows win); never edit other blocks.

### 4.2 Lesson 2 ("fight") and coach keys
Coach `on` values become: `ko`, `wound`, `miss`, `backfire` (from `ev.kind`; `crit` also fires on a crit). Lesson 2
coach: `start → tut.tapEnemy`, `cine → tut.pct4`, `cine → tut.dice`, `ko → tut.ko`, `wound → tut.wound`,
`miss → tut.miss`, `backfire → tut.backfire`, `resolved → tut.hold4`. Lesson 4: `armour → tut.armour4`. Lessons still
never force a face.

### 4.3 Strings (`V4:engine`)

| key | EN | RU |
|---|---|---|
| band.backfire / miss / graze / hit / heavy / crit | Backfire · Miss · Graze · Hit · Heavy blow · Critical | Осечка · Мимо · Царапина · Удар · Мощный удар · Крит |
| kind.ko / wound / none / backfire | K.O. · Wound · Miss · Backfire | Нокаут · Рана · Мимо · Осечка |
| rule.oneLine | Both fighters throw a die and add their strength. Win big for a K.O.; lose by 6 or more and you miss; by 14 or more it backfires. | Оба бойца бросают кубик и прибавляют силу. Крупная победа — нокаут; проиграл на 6 и больше — мимо, на 14 и больше — осечка. |
| howto.r2 | Tap an enemy: you both throw, the bigger total wins | Нажми на врага: бросаете оба, побеждает больший итог |
| howto.c2.t | The dice | Кубики |
| howto.c2.b | You throw, then they throw. Win by 8+: K.O. · by 2–7: big wound · close: graze · lose by 6+: miss · by 14+: backfire, you lose 1 ❤. | Ты бросаешь, потом враг. Выиграл на 8+: нокаут · на 2–7: сильная рана · почти поровну: царапина · проиграл на 6+: мимо · на 14+: осечка, ты теряешь 1 ❤. |
| howto.c3.b | Each ★ adds +1 to your die. The % on an enemy already counts everything. | Каждая ★ даёт +1 к броску. Процент над врагом уже учитывает всё. |
| howto.c6.b | A King survives his first deadly blow on 1 ❤. | Король переживёт первый смертельный удар — останется 1 ❤. |
| howto.c7.b | +1 each turn. Full bar = one ⚡ SPECIAL: +3 to your die, +1 ❤ damage, no backfire. | +1 за ход. Полная шкала — один ⚡ суперудар: +3 к броску, +1 ❤ урона, без осечки. |
| howto.lgMiss / lgClash / lgHit / lgCrit | Nothing · You −1 ❤ · Enemy −❤ · K.O. | Ничего · Ты −1 ❤ · Враг −❤ · Нокаут |
| sp.fx.v4 | +3 to your die · +1 ❤ · no backfire | +3 к броску · +1 ❤ · без осечки |
| tut.pct4 | {p}% = your chance to knock it out | {p}% — шанс выбить врага |
| tut.dice | You throw first, then they throw | Сначала бросаешь ты, потом враг |
| tut.ko | K.O.! Your troop earns a ★ | Нокаут! Твой боец получает ★ |
| tut.wound | Wounded! One more blow finishes it | Ранен! Ещё удар — и готов |
| tut.miss | Missed! It happens | Промах! Так бывает |
| tut.backfire | Backfire! Your troop lost 1 ❤ | Осечка! Твой боец потерял 1 ❤ |
| tut.hold4 | Hold, let go on gold: +1 to your die | Держи и отпусти на золоте: +1 к броску |
| tut.armour4 | Armour! The King survives one deadly blow | Броня! Король переживёт один смертельный удар |

Lesson data switches the old keys `tut.pct / tut.hit / tut.clash / tut.hold / tut.armour` to the new ones (the old keys
stay in the dictionary for legacy tiers).

### 4.4 Strings (`V4:ui`)

| key | EN | RU |
|---|---|---|
| fx.slot.att / fx.slot.def | ATTACK / DEFENCE | АТАКА / ЗАЩИТА |
| fx.word.backfire … crit | BACKFIRE! · MISS · GRAZE · HIT! · HEAVY BLOW! · CRITICAL! | ОСЕЧКА! · МИМО · ЦАРАПИНА · УДАР! · МОЩНЫЙ УДАР! · КРИТ! |
| fx.ko | K.O.! | НОКАУТ! |
| fx.margin | {s}{n} → {band} | {s}{n} → {band} |
| fx.strip | Their die: ≤ {f} K.O. | Их кубик: до {f} — нокаут |
| fx.stripNone | Their die: no K.O. this time | Их кубик: нокаута не будет |
| fx.chip.ko / wound / miss / backfire | K.O. {p}% · Wound {p}% · Miss {p}% · Backfire {p}% | Нокаут {p}% · Рана {p}% · Мимо {p}% · Осечка {p}% |
| fx.tap / fx.continue / fx.enter | TAP TO CONTINUE / CONTINUE / Enter ↵ | НАЖМИ — ДАЛЬШЕ / ДАЛЬШЕ / Ввод ↵ |
| fx.skip | Tap to skip | Нажми — пропустить |
| set.battleAuto / .tap / .a2 / .a4 | After a battle / Tap to continue / Auto after 2 s / Auto after 4 s | После боя / Нажать, чтобы продолжить / Само через 2 с / Само через 4 с |

### 4.5 Missions
Goal kinds, texts and stars unchanged; `hpBonus` +1 ❤; round limits per §2.3. Named enemies keep their class (V4 HP).

---

## §5 Tests

Ownership: §6. Numbers come from `docs/v4-proto/ref-tables.txt`; port `attacksToKO` into the test where needed.

### 5.1 New — BUILD-ENGINE
`tests/combat4.test.js`
1. Even bands for P–P, N–N, R–R, Q–Q: counts `{backfire 21, miss 84, graze 124, hit 51, heavy 42, crit 78}`; K.O. 171.
2. One-shot K.O. counts, full 6×6 grid (171 105 105 91 78 0 / 309 171 171 153 136 0 / … / K row 309 171 171 153 136 0).
3. Brute force: for 6 pairings × {plain, power, special}, `apply` with all 400 `faces` reproduces `odds().p` and
   `odds().kinds` exactly; `bandGrid`/`kindGrid` agree with each applied result.
4. Damage: Q graze on Q −2; P graze on N −1; N heavy on full Q = K.O.; crit on full King → 1 ❤ + `armourCrack`;
   second lethal blow K.O.s; a non-lethal blow keeps `armour === true`.
5. Backfire: attacker −1; special and ranged turn it into miss; a 1-❤ attacker dies, defender side scores material, defender gets ⭐.
6. Faces: attacker `d20(seed, ply, dieK)`, defender `dieK+1`, `dieK` +2; same seed/actions ⇒ same faces with and without special/power.
7. PERFECT +1 on attacker only; special +3 and +1 ❤, no backfire; ★ +1 ATK each, cap 3; Legend +1 max ❤.
8. Event shape (§2.2) and order; move-in on melee K.O.; no move-in on ranged.
9. `outcomes()`: Σn = 400, ≤ 6 rows, rows sorted, `rep` reproduces each row through `apply`; works on tier `basic` (20 faces).
10. E[attacks] spot checks: Q→P 1.20, R→P 1.24, P→Q 3.16, N–N 1.93, Q→K 3.52 (±0.005).

`tests/v4-match.test.js`
1. `newMatch` tier v4: HP per class (P2 N3 B3 R3 Q3 K4), `rulesV === 4`, elixir start p1 3 on turn 1 / p2 1.
2. `timeUp` on v4: Duel bonus uses King HP 4 (+★); `duelOdds` equals brute force; totals = material + 5.
3. Lessons are tier v4; lesson 2 coach keys exist in EN and RU; campaign `buildCfg` tier v4.
4. One mission of each goal kind wins and loses under v4 (scripted faces).
5. Legacy guard: tier v3 `odds()` still returns the V3 shape (`p.riposte…cut`, `5·(14+m)` rule).

`tests/determinism.test.js`: add a v4 config golden (recorded once, commented).

### 5.2 Changed (legitimately) — and why
- `tests/data.test.js:116` `L.tier` → `'v4'` (lessons moved to v4).
- `tests/campaign.test.js:49` `cfg.tier` → `'v4'` (missions moved to v4).
- Shell/fixer tests that assert `tierFor() === 'v3'` or `MATCH_V === 3` → v4 / 4.
- `tests/d20.test.js` (BUILD-UI): single `d20` testid → `die-att`/`die-def`; timing assertions → `BC.fx.timeline`
  / `BC.d20.timing2`; the 14-tick `plan()` test stays if `plan()` stays (Duel).
- Any v3 battle-timing assertion (V3 A7) moves to the §3.2 numbers.
Everything else on tiers `v3`, `basic`, `quick`, `1–3` stays as is.

### 5.3 New — BUILD-UI
`tests/fx4.test.js` (pure, Node): `BC.fx.timeline` numbers per §3.2 for normal/fast/rm; kind grouping
(minor/wound/ko) for every band × lethal; strip caption face for 3 seeded cases; chip rounding uses `odds().kinds`.
`tests/audio.test.js`: `dieThrow`, `tapReady` render finite, peak ≤ .9.
`tests/i18n-ui.test.js`: V4 keys present in EN and RU; RU without Latin.

### 5.4 New — BUILD-AI
`tests/ai-v4.test.js`, `tests/ai-tactics.test.js` (§8.5).

---

## §6 File ownership

| Builder | Owns (may edit) |
|---|---|
| **BUILD-ENGINE** (first) | `js/engine.js`, `js/data.js`, `js/campaign.js`, `js/data-campaign.js`, new `tools/missions4.js`, `tests/*` except the files listed for the other two, i18n block `V4:engine`. |
| **BUILD-UI** (after the engine API is in, or against `v4-combat-ref.js`) | `js/ui-fx.js`, `js/d20.js`, `js/ui-hud.js`, `js/ui-board.js`, `js/ui-glyphs.js`, `js/ui-input.js`, `js/ui-app.js`, `js/ui-screens.js`, `js/ui-campaign.js`, `js/audio.js`, `css/*`, i18n block `V4:ui`; tests `tests/d20.test.js`, `tests/audio.test.js`, `tests/i18n-ui.test.js`, new `tests/fx4.test.js`. |
| **BUILD-AI** (parallel with UI) | `js/ai.js`, `tools/selfplay.js`, new `tools/ai-v3-baseline.js` (Node only, never in `index.html`), `tests/ai.test.js`, new `tests/ai-*.test.js`. |

Rules: no new browser JS files (so `index.html` is untouched). Shared `js/i18n.js`: Edit only inside your block. The
engine API in §2.2 is binding; if a builder needs a change, it asks the judge, it does not edit another builder's file.
Everyone runs `node --test tests/` before finishing.

---

## §7 QA checklist (owner points → checks). Playwright at 360×640, 390×844, 1440×900, DSF 1, EN + RU, zero console errors

| Owner point | Check |
|---|---|
| **O1** outcome mix | Q1 `odds()` for N vs N: backfire 5.25, miss 21, graze 31, hit 12.75, heavy 10.5, crit 19.5 (%); Q→P K.O. 83.5, P→Q 19.5. Q2 Chips on the battle screen equal `round(odds().kinds*100)`. Q3 200 seeded AI battles in the browser: every band appears; each result word matches `ev.band`. |
| **O2** health | Q4 Plates and board bars show P 2, N/B/R/Q 3, K 4 segments; a GRAZE on a full equal piece leaves 1 ❤ and the bar turns red and pulses; wounds persist on the board. Q5 A full King survives a CRITICAL on 1 ❤ (rim cracks). |
| **O3** two dice, order, landing | Q6 `die-att` reaches `data-phase=settled` with `data-face = faces[0]` **before** `die-def` leaves `idle`; `die-def` settles on `faces[1]`; readouts' `data-total` = face + mod. Q7 Each die shows ≥ 2 hops, a teeter and a tip (phase sequence fly→tumble→teeter→tip→settle); final digit enlarged. Q8 The defender strip appears after A and its landed cell's colour equals `ev.kind`. |
| **O4** result sequence + TAP | Q9 Normal, unskipped: `tap-continue` appears at 4200 / 4800 / 6200 ± 200 ms after the throw for minor / wound / K.O.; Fast 2100 / 2400 / 3100 ± 150. Q10 `.cine` stays open and the clock does not change for 3 s after TAP appears, for a human attack **and** an AI attack; closes ≤ 400 ms after the tap. Q11 A tap during `die-def` shows TAP within 200 ms with final HP/badges. Q12 TAP is ≥ 64 px tall, inside the viewport, below the tray, armed after 350 ms. Q13 `?speed=instant`: no `.cine` ever. Q14 Setting Auto 2 s closes by itself after 2 s ± 0.2 s; default is Tap. |
| **O5** small badges | Q15 Badges sit inside their plate with their top within 6 px of the `hpbar` bottom; no `.res-icon`/`.block-shield`; no image/SVG > 32 px intersects the fighters or `res-word` during the sequence. Q16 Board badges inside their square (±0.5 px) in all three views. Q17 After a K.O. the victor's ⭐ count increments by 1 on the plate. |
| **O6** AI | Q18 §8.4 gates printed by `node tools/selfplay.js --v4gates` all PASS; Q19 Hard move p95 ≤ 500 ms in the browser on a 4× CPU-throttled 390×844 page (Playwright CDP `Emulation.setCPUThrottlingRate 4`). Q20 Easy attacks in the browser within its first 6 turns when a capture with K.O. ≥ 40 % exists (seeded). |
| **O7** pace | Q21 `tools/selfplay.js --v4gates` (real engine) reproduces §0.3 within: captures 14–22 (Normal mirror), wounded alive ≤ 1.5, no-change ≤ 20 %, real time P90 ≤ 9.6 min with §3.2 timing, Hard vs Easy ≥ 90 %. Q22 A full 5:00 browser match (Normal vs AI, 4 s per human move scripted) finishes in ≤ 10 min wall time at Normal speed. |
| Honesty | Q23 Same seed + actions ⇒ same faces with/without PERFECT/special; no UI code passes `faces`; no `[data-testid=stop]`. |

---

## §8 AI (BUILD-AI, owner point O6)

### 8.1 Targets by level (ids unchanged: `rookie` Easy, `veteran` Normal, `warlord` Hard)

| | Easy | Normal | Hard |
|---|---|---|---|
| Search | 1 ply over chance rows + softmax (T 0.6) | expectimax 2 plies + capture quiescence (1 extra chance layer) | iterative deepening to ≥ 3 plies (+ quiescence 2), beam at depth ≥ 2 |
| Node budget (deterministic) | 1.5 k | 15 k | 60 k |
| Wall-clock safety cap (browser) | 80 ms | 250 ms | 500 ms |
| Blunder / noise | 20 % pick among top-3 by softmax | none | none |
| PERFECT rate | 30 % | 55 % | 80 % |
| Must | attack: if a capture with K.O. ≥ 40 % or positive EV exists, attack with ≥ 60 % probability | never hang Q/R; protect attacked pieces; trade up | all of Normal + King safety, focus fire, clock play |

Determinism: the search is bounded by the **node budget**, so the same state + seed ⇒ the same move on any machine; the
wall-clock cap only trims on very slow devices (tests pass `opts.deterministic:true`, which disables it).

### 8.2 Search
- Chance nodes from `E.outcomes()` (≤ 6 rows, memoised by key); children via `E.apply(s, {…a, faces: row.rep})`.
  Prune rows with p < 0.01 at depth ≥ 2. Moves are deterministic nodes; the side to move maximises its own eval.
- Move ordering: captures by `p(K.O.) × V(target) − p(backfire death) × V(attacker)`, then threats to the King, checks
  on wounded pieces, then quiet moves by a cheap positional score; killer move per ply. Star1-style bound on chance
  nodes optional.
- Specials: when the bar is full, every capture is also tried with `special:true`; take it when its EV beats the plain
  attack by ≥ 0.6 points or when it raises K.O. on a target worth ≥ 5 or on the King.
- Quiescence: at the leaf, the side to move may play its best capture (expected value, both sides once on Hard).

### 8.3 Evaluation (side to move's view, points ≈ pawns)
- Piece: `V × (0.55 + 0.45 × hp/maxHp) + 0.15 × ★ × (V ≥ 3 ? 1 : 0.5)`, `V` = MATERIAL (P1 N3 B3 R5 Q9), plus a combat
  term so minors are not undervalued: `+0.4 × (offence share)` where offence share = mean one-shot K.O. vs the enemy
  pieces left (from the §1.6 table, memoised).
- King: `1.2 × hp + 0.8 × armourUnused − 0.6 × (enemy pieces that can attack the King next turn) − 1.5 × [armour spent and
  hp ≤ 2 and attacked]`; regicide ±1000.
- Hanging: −`expected loss` for each own piece attacked by a cheaper or equal enemy and not defended (expected loss =
  best enemy p(K.O.) × value); `+0.5 ×` the same for enemy pieces.
- Focus fire comes from the HP term (a wounded target has a higher p(K.O.) and the eval rewards finishing it).
- Elixir 0.12 per drop (0.3 at 5 when a capture is available). Pawn advance 0.05 per rank past the middle.
- Clock (V3 §2.7 kept): `late = clamp(1 − timeLeft/60 s, 0, 1)`; leading ⇒ avoid attacks with p(K.O.) < 0.5 by
  `late × 0.5 × V[attacker]`; trailing by ≥ 3 ⇒ attacks gain `late × 0.5 × V[target]`; the King's Duel term `late ×
  0.4 × (own King hp − enemy King hp)`.

### 8.4 Measurable gates (`node tools/selfplay.js --v4gates`, real engine, tier v4, 5:00 clock, 4 s per action, colours swapped every game, fixed seeds)

| Gate | Games | Pass |
|---|---|---|
| Hard beats **v3-Hard** (frozen copy of today's `ai.js` in `tools/ai-v3-baseline.js`, running on the v4 engine through a small adapter that feeds its five legacy band slots from `E.outcomes` rows grouped by result, as `docs/v4-proto/harness/core.js` does) | 400 | ≥ 70 % score |
| Hard beats Normal | 400 | ≥ 60 % |
| Normal beats Easy | 400 | ≥ 80 % |
| Hard beats Easy | 200 | ≥ 90 % |
| Easy actually attacks | Easy vs Easy 200 | ≥ 12 captures per match on average and ≥ 0.25 attacks per own turn |
| First-move balance | Normal and Hard mirrors, 400 each | p1 score 42–58 % (today Normal 41 %, a pre-existing quirk to fix) |
| Pace with the new AI | Normal mirror 400 | captures 14–22, wounded alive ≤ 1.5, no-change ≤ 20 % |
| Think time (Node) | 200 positions from Hard games | Hard p95 ≤ 150 ms, Normal ≤ 60 ms, Easy ≤ 20 ms (≈ ×3–4 on a phone → ≤ 500 ms) |
| Determinism | 50 positions × 2 runs | identical actions |

`--v4gates` prints a PASS/FAIL table and exits 1 on a FAIL; `--quick` runs ¼ of the games for iteration.

### 8.5 Tests (`tests/ai-v4.test.js`, `tests/ai-tactics.test.js`)
- Deterministic plans per seed; `special`/`power` booleans; legacy tiers still get legal plans (`tests/ai.test.js` stays green).
- Tactics suite (≥ 12 scripted v4 positions, Normal and Hard must pass all, Easy ≥ half): take a hanging Queen; finish a
  1-❤ Rook instead of hitting a full Knight; move/defend a Queen attacked by a Pawn; don't attack a Queen with a 1-❤ Pawn
  when backfire would lose it for nothing; protect a King with spent armour on 1–2 ❤; use the special on a K.O. worth ≥ 5;
  don't leave the King attackable by two pieces; trade a Knight for a Rook; avoid a capture that hangs the attacker to a
  Queen; prefer a 77 % K.O. on a Pawn with a Knight over a 34 % shot at a Queen when the Queen can't escape anyway (focus);
  when leading late, don't take < 50 % shots with the Queen; when trailing late, attack.
- Easy: in 20 seeded positions with a capture of K.O. ≥ 40 %, Easy attacks in ≥ 12.
