# Game mechanics V3 "Brawl": implementable spec (lead design, 2026-12-04)

**Owner's vision:** V3 starts as chess and quickly turns into a brawl. Round 3 (owner, 2026-12-04): V3 is the **default** mechanics. Round 4 (owner, 2026-12-04): a match is a **4-minute** sprint (§1).
- **0:00–0:30:** the chess opening.
- **0:30:** brawl. Kill purses and the elixir unlock; reserves can be called. Recruit opens at 0:44.
- **0:58 onwards:** mayhem. Nature strikes every ≈ 18 s (storm, hurricane, tsunami, fog — no earthquake, no downpour); neutral NPCs every 15 s (§8.4); one commander spell per match; the elixir fills faster.
- **Throughout:** ranks with names, class promotion and the elixir. About 75 % of attacks kill, so matches stay short.
- **Requirements:** playable on a 360 px phone, historically flavoured, no real-world brands.

## Panel round (2026-12-05) — overrides the older text below

Owner: «слишком много всего, не понять, что происходит». Goal: readability, pace, decisive endings. Weather, spells and phase banners stay **off**.
1. **Battles:** the V3 window lasts **2.8 s × speedK** (AI throw 0.15 s, dice down by 0.9 s, result 1.6 s, auto-close 2.8 s; tap skips; `M3_T` / `M3_AUTO` in `ui-fx.js`, `timing.js` untouched). An untouched plain human strike throws at once; with an option row the dial waits 0.9 s. The window opens **only when the human attacks or defends**; AI-vs-NPC fights resolve on the board in 0.8 s (red arrow + result floater).
2. **NPCs are passive** (no `aggro`): kill for the purse or hire. `NPC.total` 3, `NPC.at` 1:00 / 1:35 / 2:10 (scaled with the clock), `NPC.max` 2 on board, every NPC still standing **leaves at 3:00** (`NPC.leave`, event `m3npcLeave`).
3. **One message channel** (`m3ui.msg`): one slot, battle result 5 > bounty / hunt 4 > NPC appear / hire 3 > afford 2 > quip 1; banner 1.6 s, bubble 2.2 s; a quip waiting > 1 s is dropped. Generals speak only at match start, bounty / hunt, rank 3 and match end, one at a time, ≤ 1 per 12 s (`genLine`). The NPC bubble stays inside the board (flips left on f–h, max-width 45 %).
4. **Wrong information removed:** fog / robbing / storm quips deleted (`data-v3.js`, `docs/V3-quips.js`, the «Туман рассеивается» start line); with `WX.off` the progress bar shows only the next NPC mark.
5. **Score chip** «3 : 2» (enemy pieces taken, yours first; V4 debug round) next to the clock; in the last 30 s the side behind pulses red.
6. **Less overlay text:** no afford card (the shop portrait pulses gold 3× in 1.2 s + coin ding); «ТВОЙ ХОД» is a 0.8 s chip on your general's panel; no enemy elixir pips.
7. **One board mark per piece** (`UI.badges1`): 💫 > 🎯 (gold glow ring, no badge, no "+2" — the bonus is in the battle window) > ⭐N. An NPC: dashed grey square border + its 14 px emoji only.
8. **Sides:** army tint 35 %; the AI preview is a 3 px red arrow actor → target (no filled squares), the attacker's name on the board edge.
9. **Cut:** the recovery rule (§9) is deleted — daze is the only "can't act" rule. **Recruit is off** by `RECRUIT.off: true` (code kept; `false` restores it): no recruit action, no DECEPTION row against a piece, no need chip (hiring an NPC stays).
10. **Re-sim** (24 veteran games, 4:00, sim clock 1.5 s per ply + 2.8 s per window + 0.8 s per board fight): **78.8 plies** (was 41), regicide **50 %** / time-up 50 % (was 4 % / 96 %), **29.4 windows per match (max 39) — the ≤ 12 target is missed** (every p1–p2 fight has the human in it; cutting it needs a rule change), 0.7 on-board NPC fights, NPC attacks 0, NPC hires 2.2 per match, coins in 57.8 per side (kills 56.7, purses 1.1; 32.9 spent, 7.1 lost to the cap), 2.67 drops per side. Regicide is well above 20 %, so no end-phase rule is added. Playwright (dist, 360 × 740 RU, one veteran match): ≤ 1 transient message on screen at any sample, 0 NPC bubbles outside the board, AI windows 2.80–2.85 s, human windows 3.7 s (0.9 s option wait).

Not done (judged out): Crown Siege / Final Clash / kz-kTrop end-phase changes, 1 s spotlight, class glyph on every piece, economy retune, NPC target telegraph, 2 NPC kinds, Recruit reach buff, MVP end screen, removing quips.

**Scope and selection:**
- V3 is the third value of the Mechanics toggle: `cfg.mech === 'v3'`.
- **Default (round 3):** `SETTINGS0.mech = 'v3'` and `normMech` falls back to `'v3'`. Every saved settings object is moved to V3 **once** (flag `settings.mechR3`, applied after the older `mechV3` move to V1); an explicit V1 / V2 pick made after that is saved with the flag and sticks.
- Same scope as V2: tier `v4` matches (Quick play, vs Friend, campaign skirmishes). Lessons and tutorial stay V1.
- V1 (`docs/MECHANICS-V1.md`, frozen) and V2 (`docs/V2-mechanics.md`) are untouched. Every existing test must still pass.

**Name clash warning:** "V3" already names a *tier* (`tier === 'v3'`, `ROUND_CAP_V3`, `ui-hud.js v3()`, the CSS class `.match.v3`). So:
- Every V3-mechanics identifier uses **`m3`**: `COMBAT_M3`, `s.m3`, `p.m3`, the CSS class `.match.m3`, i18n `m3.*`, and tests `tests/m3-*.test.js`.
- `js/timing.js` is not changed.

**Base rules:**
- V3 builds on V2's board, equal pieces, two-dice margin and class skills.
- It **drops** V2's armour pips, grit, Exposed, wound bonus, fame, XP thresholds, Legend→Queen, last stand and the generals' gifts prelude.
- It **keeps** V2's "Kings' roll decides who moves first; the human holds p1 at the bottom".

Flavour data (spells, phase and event strings, historic names, all quips, new i18n rows) is in **`docs/V3-quips.js`** (§12).

**Round 4 (owner, 2026-12-04) — what changed, overriding the older text below:**
- **Spells (§7):** one tap casts — no aiming, no "Cast" chip. The engine drops the 3×3 on a **seeded random zone over the enemy army** (`m3rnd`, the match seed: a replay lands on the same zone) chosen among the centres holding ≥ 1 enemy the spell can change. Spells **only wound** (1 damage, never below 1 HP — a 1-HP piece is not harmed), **never touch the King** (no King Bind any more: `SPELL.kingBind:false`) and **never wound the Queen** (she can still be pushed, bound or cursed). Zhuge Volley: 8–20 = 1 damage (no K.O. face). The spell button shows the spell's picture (its emoji on a disc in the spell's colour) and a cast banner names it («Камикадзе!», `data-testid="spell-banner"`). The AI casts the same way.
- **Events (§8):** the **Earthquake and the Downpour are gone**. Every slot draws from `[storm, gale, tsunami, fog]` (never the same twice running). Events never kill, never daze and never stop a piece from moving: a storm zone is −2 on attack and defence only (it no longer pins a piece; a mired attacker moves in on a kill). The 2-ply telegraph stays. Slot base 13 s (≈ 18.2 s on 4:00).
- **Wounds daze (§9b):** a piece wounded by a blow, a backfire, a caught recruit or a spell **cannot act on its side's next turn** (💫 on the piece and the char card; engine legal-move generation, so the AI and UI respect it). The **King is exempt**. A piece wounded on its own turn sits out its next own turn. Events never daze. The recovery rule (§9) stays.
- **Clock (§1):** 4:00 (`SCHED.ms = 240000`, `SCHED.base = 180000` = the length the table is written for), so f = 1.4: Brawl 0:30, Recruit 0:44, Mayhem 0:58, events every 18.2 s, grants every 42 s (0:30, 0:58, 1:40, 2:22, 3:04, 3:46 → 6 chests). Ply column: 160 (`MATCH_PLY`).
- **Side marks (§11, all mechanics):** no outline round the figures. Each piece stands on a soft coloured ground ellipse (own green, enemy red-orange, low opacity; `--own-base` / `--foe-base`), the same ellipse under the Classic glyph.
- **Badges (§11):** the V3 badge row sits inside the square's top edge, clipped to the square: at most 2 badges (statuses first, 💫 first of all; ⭐N, 🩸N compact) and a "+N" overflow.
- **AI (§10):** spells priced as the average over the random centres; king hunt `TUNE3.kz` 3 (× the King-zone weight of the V7 search on V3 boards) and `TUNE3.kTrop` 0.1 (pull toward the enemy King in Brawl / Mayhem), which brought regicide back from ≈ 17 % to ≈ 30 % (§14 round 4).

---

## 1. Phases and clock

**Match clock (round 3).** A V3 match runs a **3:00** countdown (`COMBAT_M3.SCHED.ms = 180000`; V1 / V2 keep `MATCH_MS = 300000`; `?clock=` still overrides). There is no clock setting in the app, so there is no 5-minute option on screen, but the schedule stretches to any clock length (below). The engine stays deterministic as follows:
- The UI stamps every action it applies in the live match with `a.t = clock.total − clock.left()` (elapsed playing time, ms).
- The engine keeps `s.m3.t = max(s.m3.t, a.t || 0)`.
- AI search and hypothetical applies carry no `t`, so they never move time.
- Replays carry `t`, so they reproduce exactly.
- **Battle time is charged (round 3, V3 only).** The battle screen (`.cine`, and a cinematic layered over it) still holds the clock while it is open, so time never runs out mid-fight, but its length is taken off the clock when it closes (`CHARGED = {cine, cineov}` in `js/ui-app.js`); a time-up that falls inside the battle fires right after it. A menu or pause over the battle stays free. So 3:00 on the chip is ≈ 3 minutes of real play. V1 / V2 battles still hold the clock for free.
- **Ply fallback:** a threshold fires when **either** `s.m3.t ≥ ms` **or** `s.ply ≥ ply` holds. The ply column assumes the real UI pace of **1.5 s per ply** (`SCHED.plyMs`; ≈ 1.5 s a move plus ≈ 6 s a battle averages out near it once battles are charged).
- **Live timed matches:** once an action carries `a.t` in a clocked match (`s.m3.stamped`), only the ms column applies. `ROUND_CAP_V3` is then raised ×5 so the clock, not the headless cap, ends the match.
- **Untimed / headless matches** use only the ply column; the round cap is `max(ROUND_CAP_V3, ⌈ply.end / 2⌉)` and the event schedule keeps cycling after the end mark.

**The schedule table (`COMBAT_M3.SCHED`):** `{ ms:180000, open:30000, recruit:10000, mayhem:20000, slot:15000, tick:30000, plyMs:1500 }`.
- The chess opening is always `open` = 0:30. Everything after it scales by `f = (T − open) / (ms − open)` for a clock of T ms (`E.m3.schedFor(T)`; 3:00 → f = 1, 5:00 → f = 1.8).
- Recruit at `open + recruit·f`, Mayhem at `open + mayhem·f`, event slot k at `mayhem + slot·f·k`, grant tick k (k ≥ 2) at `mayhem + tick·f·(k − 2)`; tick 1 is the Brawl mark.
- The ply of a mark is `round(ms / 1500)`.
- The flat names `PHASE_MS`, `PHASE_PLY`, `SLOT_MS`, `SLOT_PLY`, `TICK_MS`, `TICK_PLY` are derived for 3:00 (docs, tests); the engine always reads the scaled table.
- API: `E.m3.sched(s)`, `E.m3.schedFor(ms)`, `E.m3.due(s, ms)`; `E.m3.phase(s)` returns `nextTick {k, ms, ply, per:{ms, ply}}` and `nextSlot`.

**When thresholds are checked.** At every ply boundary (in `endTurn`, after the action resolves and before the next side moves).
- At most **one** scheduled world event fires per boundary, and at most one is pending: an event is telegraphed 2 plies ahead (`TELEGRAPH_PLIES`), so each side always gets a move before it lands.
- If two event slots are due at once (a long think), only the later one fires and the earlier one is marked skipped.
- Phase changes, charges and NPC spawns are never skipped (late NPC marks collapse into one spawn). They all apply at the same boundary.

| Elapsed (3:00) | Ply | 5:00 clock | What happens |
|---|---|---|---|
| 0:00 | 0 | 0:00 | **CHESS OPENING** banner. Moves, attacks and class skills. Elixir fills but is locked. |
| 0:30 | 20 | 0:30 | **BRAWL!** banner. Unlocks reserve drops and elixir supers. Spell charge 1. Class skills recharge. |
| 0:40 | 27 | 0:48 | "Recruit open" toast. Recruit unlocks. |
| 0:50 | 33 | 1:06 | **MAYHEM!** banner. Spell charge. Class skills recharge. Elixir +1 every own turn from now. **Event slot 0: Downpour.** |
| 1:05 | 43 | 1:33 | Event slot 1: **Earthquake** |
| 1:20 | 53 | 2:00 | Spell charge. Slot 2: random weather |
| 1:35 · 1:50 · 2:05 · 2:20 · 2:35 · 2:50 | … | every 27 s | Slots 3–8, alternating **Earthquake** / weather; spell charge at 1:50, 2:20, 2:50 |
| 3:00 | 120 | 5:00 | Time up: the existing timeUp flow with V3 scoring (§4) |

**Event schedule rules:**
- Odd slots are earthquakes, even slots weather: a natural event every 15 s and an earthquake every 30 s.
- **Weather deck** (seeded with `s.rng`):
  - Slot 0 is always Downpour.
  - Later weather slots draw from a shuffled deck of `[storm, gale, tsunami, fog]`.
  - When that deck is empty, reshuffle `[rain, storm, gale, tsunami, fog]`.
  - The same kind never comes twice in a row.

**Announcements:**
- **Phase banners** reuse `.twist` and do **not** block input or hold the clock (§11). The banner lines fill in the live schedule ("Recruit at 0:40", "Nature strikes every 15 s · spells and gold every 30 s").
- **Event landing VFX** is a short cinematic. It holds the clock and lasts ≤ 1400 ms × `speedK`.

**Before round 3:** a 5:00 clock with the chess minute to 1:00, Brawl 1:00, Recruit 1:30, Mayhem 2:00, events every 30 s, a spell charge and war chest +2 each minute, a 14-ply minute, and battle screens that held the clock for free (≈ 60 plies a match).

---

## 2. Battle bands per phase

**Pieces:**
- Every non-King piece has **2 HP** (a rank-4 Legend has 3 max).
- **King (owner round 2, 2026-12-04: "the King has too much life — make him like the other pieces"):** **2 HP like every piece, no defence bonus, no Royal Armour** (`KING:{ hp:2, like:true, armour:false }`).
  - A wound takes 1, a K.O. kills him (regicide), exactly as for any piece. Ram or super is a K.O. on him too.
  - Spells and events still never kill him (Zhuge / Earthquake: at most 1, floor 1 HP).
  - History: 3 HP with "every landed blow 1" and Royal Armour in the chess minute (`KING.armour:'chess'`, event `m3unarmour`) gave ≈ 40 % regicide; the old branch is kept in `engine.outcome3` behind `KING.like` for a later tuning pass.
- **Cornered King** (no legal safe square): attackers get +2, as in V2.

**The roll:** both sides throw a d20. `margin = (attD20 + A) − (defD20 + D)`, where A − D is the sum of modifiers, **clamped to ±6** (`COMBAT_M3.CAP`).

**"Higher total wins" (owner 2026-12-06: «у кого больше, тот и победил»):** one table in every phase (`KO:{ chess:0, brawl:0 }, MISS:-5, BF:-13`).

| margin | band (engine id) | effect |
|---|---|---|
| ≤ −13 | `backfire` | the attacker takes 1 (this can kill a 1-HP attacker) |
| −12 … −5 | `miss` | nothing |
| −4 … −1 | `graze` (wound) | 1 damage |
| ≥ 0 (a tie or better) | `crit` (K.O.) | all remaining HP (a King: 1, see below) |

| Phase | KO margin | Even fight: backfire / miss / wound / **K.O.** | K.O. against a 1-HP piece |
|---|---|---|---|
| Chess minute, Brawl and Mayhem | ≥ 0 | 7.0 / 23.0 / 17.5 / **52.5 %** (28 / 92 / 70 / 210 of 400) | 70 % (280) |

Exact counts come from P(diff = k) = (20 − |k|)/400. Before 2026-12-06 the table was KO ≥ −2 (chess) / ≥ −5 (brawl), MISS ≤ −10, BF ≤ −15: 61.75 % / 73.75 % K.O. and 86.25 % landed in an even fight. The new rule is easier to read and makes fights swingier: an even Strike now K.Os half the time and lands 70 %.

**Modifiers** (all go into A − D, then the ±6 cap):

| source | value |
|---|---|
| Rank 1 / 2 / 3+ (attacker) | +1 / +2 / +3 A |
| Rank 5 (defender) | +1 D |
| Cornered King (defender) | +2 for the attacker |
| Spear wall (P, passive) | +2 D |
| Banner (K) | +1 D |
| Charge (N) | +2 A |
| Elixir super | +3 A |
| Mired (Downpour or Thunderstorm), on that piece's own attack **and** defence | −2 |
| Fog: the actor or the target stands in fog | −3 A |
| Bound (Nāgapāśa), defender | −2 D |
| War Curse, defender | −3 D |

**Reference kill rates in brawl:**

| situation | kill rate (K.O.) | landed (K.O. + wound) |
|---|---|---|
| attacker at −3 net | 38.25 % | 57.25 % |
| attacker at −2 net | 42.75 % | 61.75 % |
| even | 52.5 % | 70 % |
| +2 net | 61.75 % | 77.25 % |
| +3 net | 66 % | 80.5 % |
| at the +6 cap | 77.25 % | 88.75 % |
| at the −6 cap | 26.25 % | 42.75 % |

**After the roll:**
- The kill and move-in behaviour is V2's. A **mired** or **volleying** attacker stays on its square even when it kills.
- The battle screen, dice, bands UI and timing are unchanged; only numbers and labels change.

---

## 3. Battle options: STRIKE and Recruit (round 5)

Every option is chosen **inside the battle window**. Tapping an enemy the selected piece can capture opens it. **Round 5 removed Theft and Strike + Theft** (engine `rob` actions fail with "removed"; no Robbed mark, no DECEPTION Theft rows, no AI theft).

| Section | Option | Roll | Odds in an even Brawl fight (exact /400) | Trade-off |
|---|---|---|---|---|
| ⚔ STRIKE | **Strike** | the V3 bands (§2) | K.O. 52.5 % (210), landed 70 % (280) | a kill pays the kill purse (§4) |
| 🎭 DECEPTION | **Recruit** (§3.2) | margin ≥ need | P 34 % · N/B 22.75 % · R 16.5 % · Q 9 % | caught ≤ −12 (9 %, its own line `RECRUIT.bf`; a Strike backfires ≤ −13, 7 %): the recruiter takes 1; 2 per side |

- **Strict chess geometry (round 5):** every attack-like action (Strike, super, class skill, Recruit) targets only a square the piece could **capture on in real chess** (pawn diagonals forward, knight jumps, sliders along open lines, the King one step). The old "8 squares around" widening is gone: a pawn never attacks sideways or straight ahead. `tests/m3-round5.test.js` enumerates every V3 target action for every piece type of both sides against an independent capture checker.
- The Recruit roll plays in the same window: both dice, the totals against the `need` chip, then "Recruited!" / "Caught!". The AI's choice is named on its plate and previewed on the board first (§10).

**Recruit rules:**
- A **whole turn's action** by a non-King piece; the actor does not move.
- **Roll:** the same d20 margin and modifier stack as an attack (including the ±6 cap). Elixir supers and class skills cannot be used.
- **Not allowed** while the actor is bound, stunned, dazed or standing in Tsunami water; never on an NPC.
- The target gets the recovery flag against the actor (§9).

### 3.2 Recruit (from 1:30)
- **Targets:** any enemy except the King.
- **Limits:**
  - At most **2 successful recruits per side per match**.
  - A Queen can only be recruited if the Queen cap (§5) allows it.
  - After a failed attempt, your side may never try that piece again.
- **Success** needs a margin ≥ `need`, where:
  - Base `need` (round 2, easier): P 4 · N/B 7 · R 9 · Q 12 (was 10 / 12 / 13 / 15).
  - +1 per victim rank.
  - −3 if the victim is wounded (below max HP).
  - −2 if your King stands next to the recruiter ("royal promise").
- **Base odds in an even fight:** P 34 % (136/400) · N/B 22.75 % (91) · R 16.5 % (66) · Q 9 % (36). A wounded pawn: 47.5 %.
- **Combo line:** a rank-3 recruiter (+3) against a wounded pawn needs a margin ≥ −3.
- **On success:**
  - The piece changes side and keeps its HP, rank and name. Its pawn direction flips.
  - A recruited pawn already standing on its new side's last rank promotes at once (§5).
  - The recruiter gets +1 win.
- **On failure:** nothing happens. **Caught** on a margin ≤ −12 (`RECRUIT.bf`, 9 % in an even fight — the price of the easier table): the recruiter takes 1.

## 4. Economy and reserves (round 5: kill-only coins)

**Gold:**
- Each side starts with 0. The cap is **24**; anything above is lost.
- **Income: kills only.** No war chest, no auto-loot, no Theft. A kill pays its killer `KILL[cls] + victim rank` (P 2 · N/B 4 · R 6 · Q 9 · K 0, `COMBAT_M3.KILL`), **+ the bounty** `rank × 2` on a named veteran (§5), or the NPC's purse (§8.4: robber 6, thief 5, thug 3, speller 3, monk 2). A backfire kill pays the defender. Spell, event and NPC kills pay nobody. Event `m3loot {side, gold, kill:true}`; the combat event carries `loot`.
- **Reserve prices (round 5):** Pawn 6 · Knight 10 · Bishop 10 · Rook 15. Queens and Kings cannot be bought.
- **On screen (round 5 cinematic shop):** the foot of your King widget shows the four reserve units as **portraits of your army** (`img.m3-ri-img`, `data-testid="shop-portrait"`, glyph fallback) with the price on each. Unaffordable = grey + 🔒; affordable = colour + gold glow (`.m3-ri.can`). Each time a unit **becomes** affordable a card with its portrait pops over the board: "Можно нанять: <name> — <price> 🪙" (`m3.afford`, `.m3-afford`, `data-testid="afford-card"`).

**Reserves:**
- **Slots:** every army has **3 reserve slots per match** (round 2: was 2). They do not refill. The type is chosen when the gold is spent.
- **Drop** (from Brawl): a whole turn's action, at most one per turn. The target square must be:
  - on your own half (ranks 1–4 for p1, 5–8 for p2),
  - empty,
  - free of any active **or telegraphed** event tile,
  - not next to the enemy King.
  - Pawns cannot be dropped on rank 1 or rank 8.
  - When your side is in check, only drops that block the check are legal.
- **The dropped piece:** rank 0, full HP. It cannot act on the turn it lands.
  - **Art:** the roster entry of the first captured own piece of that class, or else the army's first roster piece of that class. It is labelled "Reserve".
  - A dropped pawn moves like any pawn of its side and may double-step from its own second rank.

**Pacing check (round 5, 4:00, veteran AI, 24 games at 5/8/8/12):** gold in per side ≈ 29.4 (kills 21.7, NPC purses 7.8), 22.5 spent, 7.0 left, 2.25 drops per side (rooks 51 %, bishops 39 %). The prices were then raised to 6/10/10/15 so the same income buys ≈ 1.5–2 drops per side (not re-simmed: token budget).

**Score (V3 and V4; owner: «считайте число побеждённых фигур»):** the number of **enemy pieces your side killed**. The King
(his death ends the match), kills by a neutral NPC and recruits do not count; one piece = 1 whatever its class. The chip, the
battle window («+1 съедено» flies to the chip), the time-up tally (one chip per piece taken, no points on it), the results
card and the log («(+1 taken)») all show this number; the battle plates no longer print «Конь · 3 очк.».
- **Time-up:** more pieces taken wins. Level → the **value** of the pieces taken (P1 N3 B3 R5 Q9) decides, shown as a
  «Ценность съеденного 21 : 19» row on the tally and the results card. Level again → the existing seeded King's Duel.

---

## 5. Ranks, bounty and class promotion

**Rank:** rank = the piece's **wins this match** (kills plus successful recruits), capped at 5. Spell and event damage do not count.
- **Emblems like V2 (round 3):** one ⭐ per rank on the piece badge, `⭐4` / `⭐5` beyond 3 (`m3ui.starsText`); the badge title is the rank name. Outlines and the 🩸 wound mark stay readable at 360 px.
- **Rank-up floater:** "⭐⭐ Seasoned · attack +2" / "⭐⭐ Бывалый · атака +2" (`m3.rank.up`, `m3ui.rankUpText`).
- **Character card:** the stars + title and "⚔ attack +N" (`m3.rank.atk`, `data-testid="cc-rank-atk"`).
- **Battle window:** the V3 modifier lines ride V2's plate row under the fighter; "Rank +N" (⭐) comes first, followed by bounty 🎯, NPC 🌀, mired, bound, spear and the rest, with emoji marks.
- Titles reuse i18n `rank.t1..t4`, plus `m3.rank.5` "Immortal of History" / «Бессмертный».
- **V2 bounty hunt (round 5):** at **rank 3** a non-King piece becomes a named veteran (`p.fame`; a field name if it had none): 🎯 badge, aura, the event `m3bounty {sq, id, side, name, rank, gold}` and the notice "Награда за голову: <name>!" (`m3.bounty.ann`). Every attacker gets **+2 "Bounty"** against it (`BOUNTY.atk`). Its killer earns the kill purse plus `rank × 2` coins, a "Охотник за головами!" ribbon (`.v2r.k-hunt`, `data-testid="hunt-rib"`) and a quip (`m3.hunt.q`); event `m3hunt`. The character card shows "🎯 bounty N" (`cc-bounty`).

| Rank | Title | Effect |
|---|---|---|
| 1 | Battle-tested / Обстрелянный | +1 A |
| 2 | Seasoned / Бывалый | +2 A |
| 3 | Veteran / Ветеран | +3 A, aura, **pawn class promotion offered** |
| 4 | Legend / Легенда | +4 A, max HP 3 (heals 1), **Bishop / Knight / Rook → Queen offered** |
| 5 | Immortal of History / Бессмертный | +5 A, +1 D. The piece takes a historic name: the first unused name of its army from `V3_HISTORIC` (seeded order); other armies keep the hero card's name. General's quip `historic`. |

**Class promotion:** once per piece per match. It is free, does not cost the turn, and **heals to full**.
- **Pawn**, at rank 3 (`PROMO_RANK`) → Bishop, Knight or Rook (the player chooses).
- **Bishop, Knight or Rook**, at rank 4 (`QUEEN_RANK`, balance tuning: at rank 3 the sim saw an extra Queen in 57–70 % of games, gate ≤ 25 %) → Queen, optional ("Stay as is" is allowed). This includes a pawn that reached the last rank earlier. A pawn already promoted at rank 3 has used its promotion.
- **Engine flow:** when a kill or recruit lifts a piece to its promotion rank, the engine sets `s.m3.promo = {side, id, options}`. The only legal action is then `{type:'promo3', cls}` (`cls: null` = stay). The turn passes after it. The human sees the picker (§11); the AI chooses at once.
- **Queen cap:** at most **2 Queens per side on the board**. When the cap is reached:
  - The Queen is not offered at rank 4.
  - A pawn reaching the last rank promotes to a **Rook** instead.
  - Recruiting a Queen is illegal.
- **Last-rank pawn promotion:** normal chess (Queen, subject to the cap). It keeps rank and wins and is not the rank-3 promotion.

**Bounty:** killing a ranked piece pays its rank in gold (§4) and in time-up score.

---

## 6. Elixir, supers and class skills

**Elixir** reuses the V1 bar and hero supers with new numbers, in `COMBAT_M3.ELIXIR`:
- Maximum 5; a super costs 5.
- **Start:** the side that moves first has 0, the second side has 1.
- **Filling:** +1 on every second own turn (counting from the first turn), and +1 when you lose a non-pawn piece (comeback help).
- **Locked until Brawl:** it fills during the chess minute but cannot be spent.
- **Super effect** (unified in V3, for readability):
  - +3 A, no backfire, and any landed blow is a K.O. (King: 2 damage).
  - That is 80.5 % (322/400) K.O. in an even fight (a landed blow is margin ≥ −4 with the +3; was 93 %, 372, before 2026-12-06).
  - Name, cry and VFX come from `HERO_SUPER` / `superFor(piece)`, or the generic "Super".
- **Expected use:** about 4 supers per side per match.

**Class skills** keep V2's ids and art.
- Each one recharges at the **start of every phase** (chess, brawl, mayhem), so each class can use it up to 3 times per side per match.
- Effects in V3:

| Class | Skill | V3 effect |
|---|---|---|
| P | Spear wall | Passive: +2 D when a friendly pawn is adjacent. Spent automatically the first time it applies. |
| N | Charge | +2 A on an attack that leaps over a piece |
| B | Volley | Attack from range without moving in. No backfire (a backfire becomes a miss). The KO margin is 3 higher (≥ +3 in every phase = 38.25 % in an even fight; landed 70 % as for a Strike). Cannot target into or out of fog. |
| R | Ram | Any landed blow is a K.O. (King: 2 damage) |
| K | Banner | Friends next to the King get +1 D until your next turn |

---

## 7. Commander's spells

**Charges (round 3):**
- One charge at every grant tick: 0:30 (Brawl), 0:50 (Mayhem), then every 30 s (plies 20, 33, 53, 73, …; on a 5:00 clock every 54 s). Untimed matches keep granting one every tick in the ply column.
- **Bank at most 1:** a charge that arrives while one is held is lost. The spell button glows gold when ready.
- **Once per match per side (round 5, `SPELL.once`):** after the first cast no more charges arrive; the button turns grey with ✔ (`.m3-spell.used`, `data-used`) and a tap says "Чары использованы: одни на матч". The AI casts once: when the average expected gain ≥ 1.2, or after 60 % of the match when ≥ 0.3 (`TUNE3.spellLate`).

**Casting:**
- Free, at most once per own turn, **before** your move. You still move after it.
- Action `{type:'spell', at: centre}`. Every footprint is **3×3**: a centre on files b–g, ranks 2–7 (36 centres). One footprint for every army keeps phone aiming simple.
- **Legality:**
  - The footprint must contain ≥ 1 enemy piece the effect can change.
  - The cast is illegal if it would leave the caster's own King in check.
- **Affects enemies only.**
- **Kings:** never affected by a spell (round 4).
- **King Bind: removed in round 4** (`SPELL.kingBind:false`). Spells never touch the King and never wound the Queen; they only wound (1 damage, floor 1 HP). One tap casts on a seeded random 3×3 over the enemy army (see the round-4 block at the top).
- **A spell is not an attack:** no wins, gold or bounty, and no recovery flag.
- **Statuses** last "until the end of the affected side's next turn". The counter shows 1 turn.

| Army (King) | Spell (EN / RU) | Effect on enemies in the 3×3 |
|---|---|---|
| tokugawa (Ieyasu) | **Kamikaze, the Divine Wind** / Камикадзе — божественный ветер | See the Kamikaze rules below. |
| maurya (Ashoka) | **Nāgapāśa, the Serpent Noose** / Нагапаша — змеиная петля | Every non-King enemy is **Bound**: it cannot move, attack, rob or recruit, and has −2 D (a 61.75 % K.O. target for your move this turn). |
| china (Liu Bei; Zhuge Liang's invention) | **Zhuge Volley** / Залп Чжугэ | One seeded d20 per enemy. 1–7: nothing. 8–16: 1 damage. 17–20: K.O. King: 8–20 = 1 damage, non-lethal. |
| every other army (`_default`) | **War Curse** / Проклятие войны | Enemies have −3 D. |

**Kamikaze rules:**
- Every non-King enemy is blown **1 square straight toward its own back rank** (away from the caster). Pieces nearest that edge resolve first, so chains move together.
- **Blocked push:** a push that hits a piece, the board edge, Tsunami water, or a pawn's own back rank is blocked. The piece stays and takes **1 damage, which can kill**.
- Every affected piece is **Stunned**: it may move but cannot attack, rob or recruit.
- **Slam cap (QA tuning, `COMBAT_M3.SPELL.slams = 2`):** only the first 2 blocked pieces in resolution order take the slam; any further blocked piece is jammed in place (stunned, no damage). Without it a packed back-rank corner took 6 slams per cast and the next cast killed all 6.

Expected value with about 3 enemies inside:

| Spell | Expected value |
|---|---|
| Zhuge Volley | 0.6 K.O. + 1.35 wounds |
| Kamikaze | 3 stuns + about 1 slam (about 0.4 K.O.) + positional chaos |
| Nāgapāśa | 3 bound targets, one of which you usually kill on the same turn |

These are roughly even. Tuning knobs: the Zhuge K.O. face (17), the Kamikaze slam damage, and the Bound −2 D.

The UI and King cries are in §11 and `V3_SPELLS` in `docs/V3-quips.js`.

---

## 8. Mayhem events

### 8.1 Universal rules
1. **Events never kill and never stop a piece from moving** (round 4). HP never drops below 1 from an event; an event wound does not daze.
2. **Kings are immune** to every event effect (round 4: the Earthquake is gone). Kings still cannot enter Tsunami water, because water is terrain.
3. **Zones:**
   - Zones never overlap. A candidate that touches an active or telegraphed zone is rejected.
   - At most 2 zones are active at once.
   - Durations are in plies. The badge shows `ceil(left/2)` turns.
4. **Telegraph:**
   - When a slot fires, the engine picks the kind and the tiles and stores `s.m3.pending = {kind, tiles, dir, landsAt: s.ply + 2}`.
   - The tiles show a dashed outline and a pulsing "!" for 2 plies, so each side gets exactly one move to react.
   - At the boundary of ply `landsAt`, the effect applies to whoever stands there.
5. **No dead ends:** if a side has no legal action at the start of its turn because of event or spell statuses, all statuses on that side's pieces are lifted for that turn.
6. **Determinism:** tiles, the deck and bolts all use `s.rng`, never `Math.random`.

### 8.2 Balanced tile selection (shared by every event)

```
val(p): P1 N3 B3 R5 Q9, King 4 (counted only where the event changes a King: Earthquake), + 0.5 × rank
for each candidate footprint F of this event kind (enumerated list below):
  counted = pieces in F that the effect would actually change
            (quake: HP ≥ 2; gale: can actually be pushed; rain/storm/fog/tsunami: non-King pieces)
  a = Σ val(p1 counted), b = Σ val(p2 counted), na / nb = their counts
  reject F if na == 0 or nb == 0, or F touches an active/telegraphed zone
  imb(F) = |a − b| + 0.5 · |na − nb|
best = min imb; pool = { F : imb ≤ best + 1 } sorted by (a + b) desc, then by index; keep the top 5
pick one with s.rng
fallback (every F rejected): among the 180°-symmetric candidates that touch no zone, the one with the
        minimum imb (geometric fairness on a sparse board); if none is left, the slot is skipped
```

The search uses the board at telegraph time. A side that walks in or out during the telegraph made a choice.

### 8.3 The events

| Event (EN / RU) | Footprint and candidates | Duration | Exact rules |
|---|---|---|---|
| ~~Downpour~~ | removed in round 4 | | |
| **Thunderstorm** / Гроза | 3×3, centre on files b–g, ranks 3–6 (24) | 4 plies | Non-King pieces inside are **Mired**: −2 on their own attack **and** defence (round 4: they may move freely and move in on a kill). When it lands, **one bolt per side** hits that side's highest-value non-King piece inside (seeded tie-break): 1 damage, floor 1, no daze. |
| ~~Earthquake~~ | removed in round 4 | | |
| **Hurricane** / Ураган | One whole rank of 3–6, blowing east or west (8 candidates) | Instant | Every non-King piece on that rank is pushed 1 square downwind, resolving from the downwind end. A push is skipped if the target square is occupied after earlier pushes, off the board, water, or would put **either** King in check. No damage. |
| **Tsunami** / Цунами | 2×4 water block: files a–b or g–h, ranks 2–5, 3–6 or 4–7 (6 candidates) | 4 plies | See the Tsunami rules below. |
| **Fog of War** / Туман войны | 3×3, centre on files b–g, ranks 3–6 (24) | 4 plies | Any attack, rob or recruit where the actor **or** the target stands in fog gets −3 A. Bishop Volleys cannot target into or out of fog. |

**Tsunami rules:**
- No piece may enter or slide through water. Knights may jump over it but cannot land in it.
- Drops cannot land in it.
- Non-King pieces already inside cannot attack, rob or recruit and may only move out.

Cut for phone readability: Wildfire, Dust storm (it duplicates Fog), Eclipse (a global effect with no on-board reading) and Spring sun.

### 8.4 Neutral NPCs (round 5) — behind `COMBAT_M3.NPC.on`
- **Switch:** `NPC.on` (true). One data change turns NPCs off.
- **Spawn:** from Mayhem, one every **36 s of match time** (`NPC.every`, ply fallback via `m3Due`), at most **4 a whole match** (`NPC.total`) and 3 on the board, seeded by the world RNG. Square: empty, dry, **not adjacent to a King**, the middle 4 ranks preferred. No square → `m3npcSkip`.
- **Types** (`NPC.kinds`, art `assets/cut/npc-<kind>.webp`, emoji fallback): robber 🗡️ (knight moves, HP 2, purse 6, hire 8, **aggressive**), thug 👊 (rook ≤ 2, HP 2, purse 3, hire 7, **aggressive**), thief 🦝 (King step, HP 1, 5, hire 5), monk 📿 (bishop, HP 1, 2, hire 4), speller 🔮 (queen ≤ 2, HP 1, 3, hire 6). Names in `NPC.NAMES`. Engine: side `'npc'`, `p.npc = {kind, range}`, skin `npc-<kind>`; its square is tinted grey.
- **Act:** after each full round (every even ply in Mayhem). Only the **thug and the robber** strike: a random piece of either side they can capture by chess rules, through a dice battle (`combat` with `npc:kind`, `defSide`, a −3 "Wild" line, no outright K.O.). With no target they step toward the nearest piece. The thief, monk and speller only wander at random half the time, else stand.
- **On screen:** an NPC strike on the human's piece gets the AI-style preview, then the battle window. An NPC strike on a piece no human plays **resolves on the board**: attacker lit, target flash, a damage / K.O. float, ≈ 0.8 s, no window (`npcBoardFight` in `ui-fx`).
- **Kings:** an NPC never takes a King's last HP (`kingSpared`).
- **Hire:** any own piece whose capture pattern reaches an NPC may hire it for `NPC[kind].hire` coins (4–8): action `{type:'hire', from, to}`, guaranteed, the turn's action. The NPC joins that side with its art, name and short pattern (`p.hired = {kind, range}`) and counts as a normal piece from then on. In the battle window it is the DECEPTION option "Нанять за N 🪙" (`slot:'hire'`). The AI hires too (search over the exact engine children). Event `m3hire {side, from, to, id, kind, gold, name, say}`. API `E.m3.canHire / hirePrice`.
- **Killing one:** the kill pays its purse (§4). NPCs never count for score, rank, bounty or the end check (`m3NpcGone`).
- **Comic lines:** `NPC.SAY[kind]` has `appear`, `hire`, `die` (+ `attack` for the aggressive ones), EN + RU ≤ 50 characters. They show as a speech bubble beside the NPC (`.npc-say`).
- **AI:** NPCs are hostile pawns of the side not to move in the search; the static eval adds an NPC-threat term (`TUNE3.npcRisk`).
- **Events:** `m3npc {sq,id,kind,name,hp,cls,say}`, `m3npcAct`, `m3npcGone`, `m3npcSkip`.

### 8.5 Switched off (round 5, owner): natural events, commander spells, phase text
- `WX.off: true`: no weather, no telegraphs, no event ticks on the progress bar. The code stays in place, and `tests/m3-events` etc. switch it back on per test.
- `SPELL.off: true`: no charges, no spell button or enemy ring in the King widgets, and no spell for the AI.
- `UI.phaseText: false`: no phase banners or overlays; the chip shows the clock only. The phase becomes clear through play: NPCs appear, Recruit and drops unlock.
- **Play** starts the match at once. The Tutorial is reached only from the hub's Tutorial button.
- **Board readability:** the square under each piece takes a soft tone of its army colour (NPCs grey; `.sq[data-occ]`). This replaces the ground ellipse. The telegraph's yellow dashed outline is now a soft fill.

---

## 9b. Wounds daze (round 4)

- A non-King piece that loses HP to a blow (wound band, backfire, the caught-recruit band) or to a spell and survives gets `p.m3.dz` = the ply of its side's next turn (`s.ply + 1` when wounded on the other side's turn, `s.ply + 2` on its own). On that ply `moveGen` gives it nothing and `m3ActorOk` refuses Recruit, so it sits the turn out. The flag clears at the end of that turn.
- The King is exempt. Event damage (the storm bolt) never dazes. The no-dead-end lift (§8.1 rule 5) also lifts the daze.
- UI: 💫 badge first on the piece (`ST_ORDER[0] = 'daze'`; the Kamikaze stun is now 🌀) and "💫 Wounded: sits out its next turn" on the char card (`cc-daze`). The AI's compact board holds a dazed piece still (`mxId` noMove).

## 9. Recovery rule

**The flag:** any piece that is attacked or targeted by a recruit attempt and is still on the board (or still on its side) gets `p.m3.rec = {id: actorId, ply: s.ply + 1}`.
- On its side's next turn (`s.ply === rec.ply`), it may not attack, rob or recruit **that actor**.
- It may move or act against anything else.

**Implementation:**
- It extends V2's `pendingFilter` in `js/engine.js` into a legality filter, so the AI and UI respect it for free.
- The blocked target gets no action chip. The piece shows V2's small "recovering" tag (`m3.st.recover`).

---

## 10. AI under V3 (`js/ai.js`)

**Gold value:** 0.4 material per gold up to 12 gold, then 0.15 per gold, so the AI does not hoard.

**Action EVs** (computed with the same 400-pair enumeration as `odds()`; new `oddsRob` and `oddsRecruit` tables):
- **Rob** = p × gold × gold value − 0.04 (backfire).
- **Recruit** = p × 2 × (value + 0.5 × rank). Never try one below p = 0.20 for a pawn or below p = 0.07 for others.
- **Drop** = piece value − 0.5 (tempo).
  - Consider at most 6 squares per type: squares next to own pieces, or defending an attacked own piece.
  - Buy a rook at ≥ 12 gold; a minor piece at ≥ 8 once 35 % of the clock is gone (`TUNE3.buyMinor`, `late3(s, frac)`); a pawn when gold would otherwise be wasted (≥ 16, or after 75 %, `TUNE3.buyPawn`). Round 2 used the fixed marks 3:00 and 4:30.

**Spells:**
- Score all 36 centres.
  - Bound or stunned enemy: 0.4 × value, +0.3 × value if one of our pieces can attack it this turn.
  - Damage: P(K.O.) × value + 0.3 × value per wound.
  - Kamikaze slam: as damage. War Curse: 0.35 × value.
  - A Bound enemy King: +`TUNE3.kingBind` (1.0) per King in the footprint (round 3). Kamikaze and the Noose skip the King in their per-piece scores.
- Cast if the best score is ≥ 1.5, or ≥ 0.5 when the next grant tick (`phase.nextTick`) is within a third of its period (a banked charge would be wasted).

**Events:**
- Event and status modifiers feed into `odds()`.
- Tsunami tiles are illegal in move generation.
- Entering a Downpour, Thunderstorm or Fog tile scores −0.6 × the piece's value. Telegraphed tiles score half of that.
- Mired, stunned or bound enemies get +1 target priority.

**Promotion:**
- A pawn becomes a Rook (a Knight if that gives check).
- A Bishop, Knight or Rook (offered at rank 4) becomes a Queen when the cap allows.

**Other rules:**
- **Rookie level:** picks a legal recruit at random 15 % of the time when one exists (`TUNE3.rookieMinor`); only 40 % of its legal recruits enter that random pool (`rookieRecruit`). At 30 % / all recruits the rookie robbed in 32 % of combat actions and tried 4.2 recruits a match.
- **Chess minute** (balance tuning): an attack at net modifier ≥ 0 that is not a Volley gets +2.0 at the root (`TUNE3.chessAtk`), so the AI takes even-or-better fights instead of only shuffling; the root ranking also gets a seeded ±0.2 jitter (`chessJit`, not the rookie) so the minute is not one fixed line for every seed. Before this the veteran made 0 attacks in the chess minute.
- **Rob tempo:** `TUNE3.robT` 0.6 (was 0.4) is the price of a rob's standing turn.
- **Budget:** AI search never advances `s.m3.t`. Branching is bounded by the drop and recruit pre-filters above. The existing think floor in `timing.js` is unchanged.

---

**Visible attack preview (round 5, `ui-hud aiPreview`):** before every AI attack, super, skill or recruit the attacker is lit with its name float, a red translucent path runs to a saturated red target square (`ai-from` / `ai-path` / `ai-target`, `boardWrap[data-ai-preview="strike"]`), held max(1.2 s, the speed's preview) × the speed factor (≥ 0.75) before the battle window opens. NPC attacks get the same preview (`npcPreview`, from `BC.fx.play`). AI drops light the landing square and AI spells stamp the spell name for 0.65 s.

## 11. HUD and layout (`.match.m3`, `js/ui-hud.js`, `js/ui-board.js`, `js/ui-fx.js`)

**Changes from today in V3 matches:**
- The elixir row under the board moves **inside your King widget**.
- The view-toggle row (46 px) and the Classic/Historical segmented toggle become **one 28 px icon button** in the top bar.
- The clock becomes a **phase chip**, e.g. "BRAWL · 3:12", coloured by phase:
  - Chess `#6C7BD9`, Brawl `var(--orange)`, Mayhem `#E5484D`.
  - A 3 px progress bar under the top bar has phase ticks at Brawl, Recruit and Mayhem (0:30 / 0:40 / 0:50 on 3:00), white event ticks for weather and brown ones for earthquakes (every 15 s from 0:50), all read from the scaled schedule (`m3ui.ticks`, `schedOf`).
  - The next tick blinks during its last 6 s.

| Element | 360×640 | 390×844 | 1280×720 desktop |
|---|---|---|---|
| Top bar (phase chip, view icon, menu) | 40 px; chip 28, icons 28, menu 32 | 48; chip 32 | 56; chip 36 |
| Enemy King widget (top) | 352×92 | 382×136 | right column 340×188 |
| Enemy portrait | 76×92, bleeds 8 px above | 100×124 | 128×168 |
| Enemy speech bubble (inside the widget, right of the portrait) | 260 wide, ≤ 76 tall, 3 lines at 14/1.25 | 270 × ≤ 110, 15 px | 196 × ≤ 150, 16 px |
| Enemy indicators (spell ring, read-only; gold pill; 5 elixir dots) | ring 28; pill 16 tall; dots 8 | 32; 18; 10 | 40; 20; 12 |
| Board | 352 | 382 | 570 = `min(720, H−150, W−312−340−48)` |
| Gaps above and below the board | 6 / 6 | 10 / 10 | 24 |
| Your King widget (bottom) | 352×124 | 382×168 | 340×220 |
| Your portrait | 96×120, bleeds 12 px | 112×144 | 140×184 |
| Name and rank row; elixir drops (5; tap when full = arm the super) | 16 px; drops 22 tall, ≤ 30 wide | 18; 26 tall | 22; 32×48 |
| **Spell · Skill · Reserve** buttons in your widget | 3 × 44×44, 8 gap | 3 × 52×52 | 3 × 64×64 |
| Vertical total | 40+92+6+352+6+124 = 620 (20 left for the safe area) | 562 used | — |

**Mobile `layout()` rule:** `bs = min(W − 8, H − (top + enemy + you + 12))`, with widget heights from the table by breakpoint (H ≤ 700 / ≤ 760 / taller). The minimum stays 240.

**Your widget's buttons:**
- **Spell:** a conic ring fills toward the next charge, with a gold glow when ready.
  - Tap → a ghost 3×3 footprint follows taps on the board, and the enemies it would hit are highlighted.
  - Tap the same centre again (or the "Cast" chip) to confirm; ✕ cancels.
  - The King shouts `cry` in his bubble, and the general reacts (`spellCast` / `enemySpell`).
- **Skill:** contextual. It shows the selected piece's class skill (Spear wall shows as a passive indicator), and is greyed out with `m3.skill.none` when no skill applies.
- **Reserve:** a 16 px gold count badge.
  - Tap → a tray above the widget with 4 options (P4 N8 B8 R12, 52 px, greyed out if unaffordable) and "Reserves left: n".
  - Pick one → legal drop squares light up → tap a square → the piece hops in (`m3.q.drop` / `reserveDrop`).

**On the board:**
- **Action fan for adjacent enemies:**
  - When a selected piece has more than one option against an adjacent enemy, tapping that enemy opens a fan of up to 3 chips on `.b-over` (z 60): **Attack** (K.O. %), **Rob** (+gold and %), **Recruit** (%).
  - Chips are 40×40, placed above the target square and clamped inside the board. Tapping outside cancels.
  - A single-option target acts as today (V2 attack preview).
- **Promotion picker:** a sheet with 3 options (Bishop, Knight, Rook) or 2 (Queen, Stay as is). Icons are 64 px. The clock holds, as in pawn promotion today.
- **Unit badges** (`.u-bdgs`): Bound, Stunned, Mired, Cursed, Robbed, recovering. At most 2 show at 360, in that priority order.
- **Weather layer `.b-wx`:** inside `.board` right after `.b-squares`, at z 1, with `pointer-events: none`. Tint alpha stays ≤ .38 so pieces remain readable.

| class | look |
|---|---|
| `wx-rain` | `rgba(70,140,255,.28)` + moving streaks (0.6 s) |
| `wx-storm` | `rgba(40,30,90,.38)` + a 120 ms flash every 3 s; bolts use `vfxAt('fx_thunder')` + `shake(pieceEl, 3px, 250ms)` |
| `wx-flood` (Tsunami) | `rgba(30,120,200,.38)` + a 2 s wave gradient |
| `wx-fog` | `rgba(235,235,255,.45)` drifting blobs, 6 s; `fx_smoke` on spawn |
| `wx-gale` | chevrons in the wind direction, 1.2 s, + `fx_wind`; pushed units use the existing move tween at 180 ms |
| Earthquake | `shake(board, 6px, 500ms)` + `burst(…,'dust')` per tile + a crack decal for 2 plies + `.float.dmg` "−1" |
| Telegraph | `outline: 2px dashed #FFE27A; outline-offset: −3px`, 0.8 s opacity pulse |
| Reduced motion | static tint and icon only, no shake |

**Zone counter pill:** on the zone's centre tile in `.b-status` (z 32). It is 22 px tall at 360 and 26 on desktop, with a 14 px icon and the turns left. Tapping it calls `hintBubble(rule, 2500)`.

**Banners:**
- **Phase banner:** reuses `.twist` (top 34 %, full width). Chip 30 / 34 / 44 px, rule line 14 / 15 / 17 px, shown 1800 ms × speedK. It queues behind cinematics, never blocks input and never pauses the clock.
- **Event band:** `.wx-band` inside `.m-board` at z 61 with `pointer-events: none`, overlaying the top of the board. Height 48 / 52 / 60, icon 28 / 28 / 36, name 20 / 22 / 26, rule line 12 / 13 / 15 px. Shown 1400 ms × speedK.
- The human acknowledges nothing. The first time each event kind is ever seen, a one-line hint bubble shows for 2.5 s (`meta.seenWx`).

**Desktop:** the left `.m-stage` card stays at 312 px and gains an "Events" list of the last 3 events (icon and one line).

**Sounds** (synth, using `noiseBurst` recipes):

| id | recipe |
|---|---|
| `wxRain` | lp 2.5 kHz noise, 1.2 s |
| `wxThunder` | hp 3 kHz crack (60 ms), then a 1.4 s lp 120 Hz rumble |
| `wxQuake` | 38–55 Hz sine wobble, 700 ms |
| `wxWind` | band-pass sweep 400→1200 Hz, 1 s |
| `wxWave` | lp swell, 900 ms |
| `wxFog` | soft pad, 1.5 s |
| `phaseChess` | soft gong |
| `phaseBrawl` | taiko ×3 |
| `phaseMayhem` | gong + thunder tail |
| `wxWarn` | two 880 Hz ticks at telegraph time |

**Settings:**
- The Mechanics segment becomes `[V1 Classic] [V2 Growth] [V3 Brawl]` (`mech.v3.s`, `mech.v3.d`). It must fit at 360 (3 segments ≥ 96 px each).
- `normMech` accepts `'v3'`. A running match keeps its rules.

---

## 12. Quips and strings

**`docs/V3-quips.js`** (a docs snippet, checked: 391 strings, 0 Latin letters in RU, every quip within EN ≤ 60 / RU ≤ 56, moods from `BC.generals.MOODS`) holds:
- `V3_SPELLS` (§7): name, short (≤ 14 characters), cry, lore and rule line.
- `V3_HISTORIC`: rank-5 names for the three playable armies.
- `V3_PHASES` and `V3_EVENTS`: banner, chip and band strings.
- `V3_QUIPS`: the generals' quips (Honda Tadakatsu, Chanakya, Zhuge Liang, the court Adviser), 23 scenarios × 2–3 rows.
- `V3_KING_QUIPS`: the Kings' bubble lines for brawl, mayhem, each event and the spell (Ieyasu, Ashoka, Liu Bei, `_default`).
- `V3_I18N`: new `[key, EN, RU]` rows for `js/i18n.js`.

**Wiring:**
- **Kings:** at a phase change, the enemy (top) King speaks the phase line in his big bubble. At an event landing, the King of the side worse affected speaks (mood `deadpan` for weather, `heroic` for phases). At most one King bubble per beat.
- **Generals:** through the existing `genSay` scenarios. Add these to `BC.generals.SCENARIOS`:

| scenario | pr | max per side per match |
|---|---|---|
| phaseChess / phaseBrawl / phaseMayhem | 99 | – |
| historic | 90 | – |
| promoteQueen | 85 | – |
| recruitOk / turncoat | 84 | – |
| spellCast / enemySpell | 80 | – |
| evRain / evStorm / evQuake / evGale / evTsunami / evFog | 75 | – |
| legend | 72 | – |
| promote | 70 | – |
| rankUp | 66 (existing) | 4 |
| reserveDrop | 65 | – |
| lootOk / robbed | 60 | 3 |
| recruitFail | 55 | – |
| lootFail | 40 | 2 |

**Placeholders:** `{spell}` = the caster's `short` name, written «{spell}» in RU. The RU no-Latin tests must fill placeholders before checking, as they already do for `{super}`.

---

## 13. Data block (`js/data.js`, exported)

```js
const COMBAT_M3 = {
  HP:2, KING:{ hp:2, like:true, blow:1, heavyBlow:2, armour:false, mayhemBlow:0 }, CORNERED:2, CAP:6,
  KO:{ chess:0, brawl:0 }, BF:-13, MISS:-5, VOLLEY_KO:3,   // owner 2026-12-06: higher total wins
  SCHED:{ ms:240000, base:180000, open:30000, recruit:10000, mayhem:20000, slot:13000, tick:30000, plyMs:1500 }, MATCH_PLY:160,
  // derived for 4:00 (f = 1.4): PHASE_MS {30000, 44000, 58000}, PHASE_PLY {20, 29, 39}, SLOT_MS 18200, SLOT_PLY 12, TICK_MS 42000, TICK_PLY 28
  TELEGRAPH_PLIES:2, ZONE_PLIES:4, MAX_ZONES:2,
  KILL:{ P:2, N:4, B:4, R:6, Q:9, K:0, rank:1 }, BOUNTY:{ rank:3, atk:2, mult:2 },
  RECRUIT:{ P:4, N:7, B:7, R:9, Q:12, rank:1, wounded:-3, king:-2, max:2, bf:-12 },
  GOLD:{ cap:24 }, PRICE:{ P:6, N:10, B:10, R:15 }, SLOTS:3,
  NPC:{ every:15000, max:3, atk:-3, ko:99, kinds:[robber, thief, thug, monk, speller], <kind>:{move, range, hp, gold, icon}, NAMES },
  SPELL:{ bank:1, once:true, … },
  RANK_MAX:5, RANK_ATK_MAX:5, PROMO_RANK:3, QUEEN_RANK:4, LEGEND_HP:3, HISTORIC_DEF:1, QUEEN_CAP:2,
  ELIXIR:{ max:5, cost:5, start:{ first:0, second:1 }, everyTurns:2, everyMayhem:1, onLossNonPawn:1, superAtk:3 },
  SKILL:{ spear:2, banner:1, charge:2 },
  SPELL:{ bank:1, shape:'3x3', zhuge:{ wound:8 }, bindDef:-2, curseDef:-3, slams:2, kingBind:false },   // round 4
  WX:{ mired:-2, fog:-3, deck:['storm','gale','tsunami','fog'], first:null, fxMs:1400, bannerMs:1800 },     // round 4: no rain / quake
  DAZE:true,                                                                                            // round 4 (§9b)
  VALUE:{ P:1, N:3, B:3, R:5, Q:9, K:4 }, RANK_VAL:0.5
};
```

**State:**
- `s.m3 = { t, phase, recruitOn, minute, slot, deck, lastKind, zones:[{id, kind, tiles, left, dir}], pending, promo }`
- `s.players[side].m3 = { gold, slots, recruits, spell, castPly, skills:{P,N,B,R,K} }`
- `p.fame` (named veteran, round 5), `p.npc = {kind, range}` (NPC), `p.m3 = { wins, rank, promoted, rec, st:{mired, stun, bound, curse}, noRecruit:{p1, p2}, hist }`

**New actions** (all carry an optional `t`):
- `{type:'rob'}` and `rob:true` fail since round 5 ("Theft was removed")
- `{type:'recruit', from, to}`
- `{type:'drop', cls, to}`
- `{type:'spell', at}`: does not pass the turn.
- `{type:'promo3', id, cls}`

**New events** (for the UI and generals):
- `{t:'m3phase', phase}`, `{t:'m3charge', side}`, `{t:'m3bounty', sq, id, side, name, rank, gold}`, `{t:'m3hunt', side, gold, name}`, `{t:'m3npc'}`, `{t:'m3npcAct'}`, `{t:'m3npcGone'}`, `{t:'m3npcSkip'}`
- `{t:'m3rob', ok, gold}`, `{t:'m3recruit', ok}`, `{t:'m3drop'}`, `{t:'m3spell', army, hits}`
- `{t:'m3wxWarn', kind, tiles}`, `{t:'m3wx', kind, tiles, hits}`
- `{t:'m3rank', id, rank}`, `{t:'m3promo', id, cls}` (announced on screen with the new figure; a promoted piece takes its new class's portrait)
- `{t:'m3loot', side, gold, kill:true, id, sq, cls, by}` (round 5: the kill purse only)
- API for the battle window: `E.m3.superRows(s, from, to)` (STRIKE rows, `section:'strike'`, reach-gated), `E.m3.deceitRows(s, from, to)` (DECEPTION rows `rob · strikeRob · recruit` with `p`, `gold`, `available`, `why`, `action`), `canStrikeRob`, `lootGold`, `robGold`.

---

## 14. Acceptance tests (`tests/m3-*.test.js`; the existing 457 must still pass)

1. **Bands:** an exact 400-pair enumeration gives:
   - chess = brawl 28 / 92 / 70 / 210 (owner 2026-12-06, "higher total wins"; was 15 / 40 / 98 / 247 and 15 / 40 / 50 / 295), with the band edges 0 / −4 / −5 / −12 / −13 checked on real rolls;
   - Theft success 345 (round 2);
   - Recruit `need` 4 / 7 / 9 / 12 → 136 / 91 / 66 / 36, caught 36 (round 2);
   - Strike + Theft K.O. 247, landed 309;
   - super K.O. 322 (was 372);
   - the ±6 cap → 105 and 309 (26.25 % / 77.25 %; was 190 / 364).
2. **Phases:**
   - Driven only by ply: brawl at 14, recruit at 21, mayhem at 28, slots every 7.
   - Driven by `a.t`: brawl at 60000 even at ply 3.
   - AI search leaves `s.m3.t` unchanged.
   - Two overdue slots: only the later one fires.
3. **Determinism:** the same seed and the same action list (with `t`) give an identical final state. Repeat for hotseat replay.
4. **King (round 2):** 2 HP, no armour; a wound takes 1, a K.O. kills him (`tests/m3-bands.test.js`, `tests/m3-round2.test.js`). Earthquake / Zhuge leave him at ≥ 1.
5. **Theft:** removed in round 5 (a `rob` action fails); kill-only coins, bounty, NPCs, strict geometry and the one-per-match spell: `tests/m3-round5.test.js`.
6. **Recruit:**
   - Illegal before 1:30 and against the King.
   - The cap of 2 per side.
   - The Queen cap.
   - No second try on the same piece.
   - A success keeps HP, rank and name and flips pawn direction.
   - The recruiter gets +1 win.
7. **Reserves:**
   - Prices 5 / 10 / 10 / 15 and the 3 slots.
   - The drop zone: own half, empty, no event tile, not next to the enemy King, no pawns on ranks 1 or 8.
   - Only check-blocking drops while in check.
   - Rank 0, and the piece cannot act on its landing turn.
8. **Ranks:**
   - Wins → rank, with A +1/+2/+3.
   - Rank 4 gets max HP 3. Rank 5 gets +1 D and a historic name.
   - The promo3 flow: pawn → B/N/R at rank 3; B/N/R → Q or stay at rank 4 (nothing at rank 3); heals to full; once per piece.
   - Queen cap 2: a last-rank pawn becomes a Rook.
   - Kill bounty gold and score: a rank-5 pawn is worth 6.
9. **Elixir:** first mover starts at 0, second at 1; +1 every 2 own turns; +1 per non-pawn loss; cannot be spent before Brawl.
10. **Skills:** they recharge at each phase start (3 uses). Volley has no backfire and K.O.s on ≥ +3 (153/400 even). Ram: a landed blow is a K.O. Charge +2.
11. **Spells:**
    - Charges at the minute marks, banked at most 1, one cast per turn before the move.
    - The 3×3 legality rules, including "not leaving own King in check".
    - Kings are never killed by a spell.
    - Per-army effects: Kamikaze push order and slam, Nāgapāśa bind, Zhuge faces, War Curse.
    - No wins and no recovery flag.
12. **Events:**
    - Never lethal. Kings are immune except the Earthquake.
    - No overlap; at most 2 zones.
    - A 2-ply telegraph before landing.
    - Each kind's rules: mired movement and the −2, the storm bolt per side, the quake mirror, the gale skip rules, water blocking sliders but not knight jumps, fog −3 and no volley.
    - The no-dead-end lift.
13. **Fairness:** over 500 seeded random midgame boards, each event's chosen footprint has both sides present and imb ≤ best + 1. Over the whole run, the mean signed (a − b) is within ±0.5.
14. **Recovery rule:** after being attacked or targeted by a recruit, a piece cannot act against that actor on the next ply but can act against others. The AI never generates such an action.
15. **i18n:**
    - Every `m3.*` / `mech.v3.*` key exists in EN and RU.
    - `docs/V3-quips.js` / `js/data-v3.js` RU strings contain no Latin letters after placeholder filling.
    - Quips respect the length limits.
16. **Layout** (Playwright, EN and RU):
    - At 360×640, the top bar, enemy widget, board, your widget and gaps total ≤ 640 and the board is 352.
    - At 390×844 the board is 382; at 1280×720 it is 570.
    - The spell, skill and reserve buttons are ≥ 44 px.
    - No horizontal scroll.
17b. **Round 4** (`tests/m3-round4.test.js`, 6 tests): the daze (attack and backfire; the King exempt), the seeded random cast (deterministic per seed, varied across seeds), spells never kill and never wound the Queen, one-tap UI and the AI's aimless cast, the 4:00 table, contained badges and the 💫 card line. Updated: the 4:00 phase / tick tests, the event tests (no quake / rain, storms never pin), the spell tests (no King Bind, no K.O. face).
17. **Round 3** (`tests/m3-round3.test.js`, 7 tests): the default + one-time migration, the 3:00 clock and the derived table, the battle time charged to the V3 clock (V1 not), `E.m3.phase().nextTick` / `E.m3.due`, ranks (+1..+5 A lines, titles, ⭐ text, the floater, `linesOf`), the King Bind, and the economy constants. Updated: `m3-phases` (the 3:00 table, a 5:00 stretch, overdue slots, chest ticks, the Mayhem elixir), `m3-qa-fixes`, `m3-ui` (ticks for 3:00 / 5:00 / ply), `m3-actions`, `m3-bands`, `m3-events`, `m3-spells`, `v2-mayhem`, `v2-ui`.
18. **Simulation gate** (`tests/m3-balance.mc.test.js`): 40 seeded veteran-vs-veteran games in CI, 200 by hand.
    - Not added yet: one veteran game takes about 2.4 s headless, so 40 games need about 100 s (over the 20 s CI budget). The gate is checked by hand with the headless runner (seeds `5000 + 13·g`, armies rotating Tokugawa / Maurya / China).
    - Measured after the balance pass (2026-12-04): 240 veteran games, before = the first 20-game run.

| metric | gate | before (20 vet) | after (240 vet) |
|---|---|---|---|
| K.O. per attack, chess minute | 0.58–0.68 | – (0 attacks) | 0.60 (≈ 4 attacks a match) |
| K.O. per attack, brawl and mayhem | 0.72–0.80 | 0.74 | 0.79 |
| captures | 15–20 | 21.1 | 17.7 |
| p1 score | 42–58 % | 50 % | 53 % |
| robs | 10–25 % of combat actions | 25.8 % | 21.0 % |
| recruit attempts | 0.5–2 per match | 1.15 | 1.56 |
| drops | 1–3 per side | 1.9 | 1.7 |
| regicide | 30–45 % | 15 % | 40.5 % |
| rank 3 seen | ≥ 60 % of games | 70 % | 70.5 % |
| rank 5 seen | 5–15 % of games | 15 % | 15 % |
| extra Queen | ≤ 25 % of games | 70 % | 24.5 % |
| projected real time | ≤ 1.2× V1 (≈ 29 battle screens + ≤ 40 s of event VFX) | 68 plies, 26.5 battles | 60 plies, 24.5 battles |

**Round 2 (owner, 2026-12-04; the new AI search of the parallel AI pass, 24 veteran games, seeds `5000 + 13·g`):** plies 61.6 · K.O. per attack chess 0.70 / later 0.83 · captures 22.4 · regicide 46 % (the King now dies like anyone) · p1 42 % · Theft 2.6 and Strike + Theft 5.4 a match · recruit attempts 2.5 a match, ≈ 1 turncoat a match (25 in 24) · drops 2.6 per side · gold in ≈ 92 a match (chest 15, loot 42, Theft purses 35), ≈ 23 left at the end · extra Queen 42 % · 88 ms per decision (max 0.67 s). AI: `TUNE3.recruitT` 0.8 → 1.6 (at 0.8 it tried 5 recruits a match).

**Round 3 (owner, 2026-12-04; 3:00 clock, 96 veteran games, seeds `5000 + 13·g`, the clock stamped at the real UI pace: +1.5 s a ply, +6 s a battle screen, time-up at 3:00; `scratchpad sim3.js / agg3.js`):**

| metric | target | round 2 (5:00, 24 g) | round 3 (3:00, 96 g) |
|---|---|---|---|
| plies a match | fits 3:00 | 61.6 | 38.3 (chess 16.9 · brawl 18.2 · mayhem 19.6 up to the phase start) |
| sim clock / real-time estimate | ≈ 3:00 | – | 157 s / 165 s (14.3 battles) |
| regicide | 30–60 % | 46 % | 36 % (time-up 64 %) |
| p1 score | 42–58 % | 42 % | 52 % |
| K.O. per attack (attacks a match) | – | chess 0.70 · later 0.83 | chess 0.69 (2.0) · brawl 0.83 (2.0) · mayhem 0.79 (8.1) |
| captures | – | 22.4 | 16.3 |
| events a match | – | – | 5.6 landed (6.3 warnings, 1.0 skipped) |
| spells a match | – | – | 9.0 |
| supers a side | – | – | 1.8 |
| gold per side: in / spent / left | gold matters | 46 / – / 23 | 26.7 (chest 5.0 · loot 9.6 · Theft 12.1) / 18.9 / 7.8 |
| drops a side | 1–3 | 2.6 | 1.8 (sides with 0 / 1 / 2 / 3: 31 / 32 / 74 / 55) |
| Theft · Strike + Theft · recruit tries (ok) | – | 2.6 · 5.4 · 2.5 | 1.5 · 3.9 · 0.76 (0.26) |
| rank-ups · rank 3 seen · rank 5 seen | – | – | 9.7 · 33 % · 4 % |
| extra Queen | ≤ 30 % | 42 % | 14 % |
| AI time | – | 88 ms | 40 ms a decision |

Notes: without battle charging (the round-2 clock model) a 3:00 match would hold ≈ 120 plies and regicide rose to ≈ 83 %; with real-time charging and no King Bind it fell to ≈ 25 %. King levers that did not move it reliably: `KING.like`, King HP 3, ±2 King defence, cornered 4, a deeper KO margin, AI check / brawl-attack bonuses, Kings inside weather. Vet vs rookie 40 %, rookie vs rookie 56 % regicide (before King Bind).

**Round 4 (owner, 2026-12-04; 4:00 clock, 30 veteran games, seeds `5000 + 13·(200+g)`, real pace +1.5 s a ply, +6 s a battle; `scratchpad/v3r4 sim3.js / agg3.js`):** plies 49.0 · regicide 37 % (time-up 63 %) · p1 53 % · K.O. per attack chess 0.65 (1.8 att) · brawl 0.76 (2.7) · mayhem 0.76 (12.8) · captures 13.2 · events 5.4 landed (5.7 warnings, 2.6 slots skipped for want of tiles / zones; storm 56 · fog 49 · tsunami 46 · gale 12 over 30 games) · spells 9.6 a match, 7.5 spell wounds a match · dazed piece-turns 12.5 a match · gold per side in 34.8 (loot 15.4 · chest 5.1 · Theft 14.3) / spent 27.5 / left 7.3, 0 lost to the cap · drops 2.45 a side · extra Queen 20 % · rank 3 60 % · rank 5 10 % · AI 81 ms a decision. Before the king-hunt tune the same model gave ≈ 15–20 % regicide on 60 games (King attacks 0.18 a match): spells no longer bind the King. `TUNE3.kz` 3 + `kTrop` 0.1 gave 28 % on those 60 games.

**Round 5 (owner, 2026-12-05; 24 veteran games at prices 5/8/8/12, `scratchpad/v3r5`):** plies 41.0 · regicide 4 % (time-up 96 %) · p1 42 % · captures 18.5 · gold per side in 29.4 (kills 21.7 · NPC purses 7.8) / spent 22.5 / left 7.0 · drops 2.25 a side (then re-priced to 6/10/10/15) · Theft 0 · spells 2.00 a match (one per side) · NPCs 6.9 spawned, 14.8 NPC attacks, 4.5 kills by NPCs, 4.2 NPCs killed a match · rank 3 54 % · 43 ms a decision.

**Other levels:** rookie (10 games): robs 31.7 % → 27 %, recruit attempts 4.2 → 1.6 a match. Warlord (12 games): K.O. chess 0.64, later 0.77, robs 22 %, regicide 17 %, extra Queen 25 %.

**Tuning knobs, in order:** KO margins, King HP (2–3), Zhuge K.O. face, and prices. Used in the 2026-12-04 pass: `KING.armour` ('chess'), `QUEEN_RANK` (4), and in `js/ai.js` `TUNE3`: `robT` 0.4 → 0.6, `chessAtk` 2.0, `chessJit` 0.2, `rookieMinor` 0.3 → 0.15, `rookieRecruit` 0.4.

---

## 15. Build order

**(A) Engine and AI** (`js/data.js`, `js/engine.js`, `js/ai.js`). Do this first; B can mock against the §13 shapes.
1. `COMBAT_M3`, `normMech`/`E.mech` accepting `'v3'`, and the state init.
2. Time stamping, phases, minute grants and skill recharge.
3. Bands, King and modifiers, plus `odds()` for V3.
4. Recovery filter.
5. Rob, Recruit, drop and promo3 actions, with gold and score.
6. Ranks, bounty and elixir.
7. Spells (shared push helper with Hurricane).
8. Event scheduler, balanced picker, the 6 events, the telegraph and statuses.
9. AI evaluation, pre-filters and rookie randomness.

**(B) UI, HUD and VFX** (`js/ui-hud.js`, `js/ui-board.js`, `js/ui-fx.js`, `js/ui-app.js`, `js/ui-screens.js`, `js/audio.js`, `js/i18n.js`, `js/data-generals.js`, a new `js/data-v3.js` from `docs/V3-quips.js`, and `tools/build.js`).
1. Mechanics toggle with 3 segments, and `a.t` stamping in the match loop.
2. The `.m3` layout: top bar with phase chip and progress ticks, both King widgets, buttons, elixir in the widget.
3. Action fan, reserve tray, spell aiming, promotion picker, unit badges.
4. `.b-wx` layer, telegraph, zone pills, event band, phase banners, sounds.
5. Quips and scenarios wiring; i18n rows.

**(C) QA:**
1. Write `tests/m3-*.test.js` per §14 (1–15 alongside A, 16 after B).
2. Run the 200-game simulation and tune only the §14 knobs.
3. Run Playwright at 360×640, 390×844 and 1280×720 in EN and RU, timed and untimed, vs AI and hotseat.
4. Run the full regression: `node --test tests/` (V1 and V2 unchanged) and the build.

## Round 7 (owner)
- AI strike preview: no arrow — the attacker's square framed, the path squares translucent red, the target saturated red, the
  attacker's name on the board edge; ≥ 1.2 s before the battle window.
- Board marks: one row at the piece's feet inside its square — 💫, V2 rank chevrons (1–3, then 3 + the number), one tiny heart
  per heart left (the HP bar is hidden in V3); 🎯 stays a glow ring.
- A double tap on an enemy piece or an NPC opens its info card; the V3 card ends with a big Close button.
- Battle window: on phones the fighters stand on the dice tray (never covered); the quip lane sits on the tray; every battle
  keeps the V5 pace unless `COMBAT_M3.UI.fastBattle`.
- Commander spell back ON (`SPELL.off:false`, `woundOnly:true`): once a match per side, charged at Brawl; one tap casts on a
  seeded random 3×3 over the enemy army; 1 wound each (never the last heart), never King / Queen; a one-time hint points at
  the pulsing button. The AI casts once.
- NPCs off (`NPC.on:false`); when on, an NPC drops on the empty square minimising |nearest p1 − nearest p2| (Chebyshev),
  ties → nearest the centre, then seeded; never next to a King.

## 14. V4 "Wheels" (cfg.mech 'v4', identifiers m4)

V3 rules for everything (phases, coins, drops, spells, elixir, events, NPCs) except how a battle is resolved: **no dice**.

**Debug round (owner: «торопите бой, не показываете бойца, колесо работает неправильно, считаете неправильно»):**
- *Wheels:* a random start angle every battle; no tap is taken before a wheel has spun 0.7 s (an earlier tap is kept and
  stops it then — also a defender's tap while the AI's attack wheel still turns); every stop is a real brake from the spin
  speed over 1.1 s (≈ ¼ turn ± 15 %, so it cannot be aimed by timing); the AI stops the same way after a random 0.65–1.3 s
  wait (no more 6–10× lurch); a stop never sits within 0.03 turn of a seam; «ЖМИ» shows only on the wheel a human must tap
  now and the hub shows the won sector's icon after the stop; sector labels flip so none reads upside down; RU strike names
  are short (Удар · Рубка · Финт · Супер / Блок · Уклон · Отбив · Открыт).
- *Window:* no hidden dice timeline — the matrix line 0.35 s after the defence stop (above the wheels), the result word
  (НОКАУТ! / РАНЕНИЕ! / МИМО! / БЛОК! / КОНТРУДАР!, from the wheels and the HP: a lethal wound is a K.O.) and the strike at
  1.0 s, TAP at 2.4 / 2.6 / 3.3 s, auto-close 2 s later (Fast trims the wheel and result times to 80 % at most). A V4 battle
  is never a dice "trade / equal throws". A K.O.'d fighter falls and stays on stage (greyed) until the window closes (V3 too).
  A stray tap no longer skips the fight: the stage fast-forwards only after the result has been up 0.7 s, and the result
  is on screen ≥ 1.5 s before any close. Measured (dist, 390 × 844): 8.5–10.5 s per window with a tap, ≈ 12 s untouched.
  V3 dice windows share the K.O. pose, the stray-tap rule and the read minimum; the AI's aim beat before its throw is 0.95 s
  (it was capped at 0.25 s).

**Debug round 2 (verifier's second pass):**
- *Hint:* the attack-wheel hint wraps inside its 320 px pill (it ran out of it as dark text on the black stage).
- *Quips on short phones:* the bubbles hang from the top or the foot of the lane under the plates, whichever hides less of
  the two faces; where the lane still digs past 6 % of the fighters and there is free room above the V4 wheels, both fighters
  step down by just that much (size, VS and breathing unchanged). 360 × 640: face cover 58 % → 10 %; 390 × 844: 44 % → 7 %.
- *V3 pace:* V3 dice battles keep V5's dice beats but their own TAP times (5.0 / 5.0 / 5.45 s from the throw, the word at
  2.44 s): an AI miss or graze window is ≈ 8.2 s instead of 6.9 s. The AI recruit roll uses the same beats (0.95 s aim, both
  dice, the word, TAP, 2 s auto close, a fade-out) instead of a squeezed 4.2 s roll; a tap closes it only after 1.5 s of result.
- *Score flyer:* «+1 taken» flies after the window closes, from the square the piece fell on to the score chip (inside the
  window the chip was hidden under the stage and the flyer crossed the K.O. word).

Two wheels of fortune (sector size ∝ weight, `COMBAT_M4` in js/data.js):

- the attacker taps «ЖМИ» to stop the **attack wheel**: Crush 4 · Slash 4 · Feint 4 (+1 Crush and +1 Feint per rank, ≤ 5),
  plus **Special** 4 when the elixir is full after the chess minute (landing on it spends the elixir; it always K.Os);
- then the **defence wheel** spins and the defender taps (the AI stops its own): Block 3 · Dodge 3 · Parry 3 · Open 5
  (+3 Open when the defender is wounded).

| attack \ defence | Block | Dodge | Parry | Open |
|---|---|---|---|---|
| Crush | K.O. | miss | wound | K.O. |
| Slash | blocked | wound | counter (attacker wounded) | K.O. |
| Feint | wound | K.O. | miss | K.O. |
| Special | K.O. | K.O. | K.O. | K.O. |

An even fight lands 71 % (K.O. 50 %). A K.O. / wound / counter is V3's crit / graze / backfire (the King follows V3's King rules).
The two stops (fractions of a turn) are stored in the action (`wheel: {a, d}`) and in the combat event (`ev.m4`), so replays are
exact; without them the engine draws seeded stops. `outcomes()` rows carry the sectors' mid stops as `rep`, so the AI's
expectimax reads the exact wheel odds. A ⭐ veteran pays +1 bounty. Recruit (a dice roll) is off in V4. Class skills and the
dice supers do not apply (the Special sector is the super).
