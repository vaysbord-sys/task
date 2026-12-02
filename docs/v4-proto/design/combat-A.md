# V4 combat design — combat-A "opposed roll" (designer proposal)

Scripts (Node, no deps): `/tmp/claude-0/-home-user-task/6cd531ab-8f11-56bf-b539-59eeb2bd8b6b/scratchpad/v4/design/combat-A/`
- `model.js` — the whole rule set as data + `bandDist` (exact count over the 400 die pairs), `damage`, `outcomes`.
- `tables.js` — `node tables.js --all` → 6×6 outcome tables, P(one-shot K.O.), exact E[attacks to K.O.] (Markov chain),
  P(finish a grazed target); for plain, PERFECT, elixir special, special+PERFECT, defender PERFECT, ranged. Output: `tables.txt`.
- `sim.js` + `run.js` — whole-game simulator (standard 8×8 movement, V3 rules: no check/castling, pawn double step,
  auto-Queen, King K.O. = regicide; HP, stars, elixir specials, PERFECT, 5:00 shared clock, time-up = material + King's
  Duel +5). Bots: `smart` (2-ply expectimax over the exact outcome distribution + capture-threat leaf), `greedy`
  (1.5-ply), `easy` (1-ply, 25 % random), `random`. `node run.js <label> --games N [--p1 x --p2 y --ply 4 --battle 10]`.
- `worth.sh`, `worthg.sh` (piece-worth by handicap, combat-A vs a pure-chess control `CHESS=1`), `gates.sh` (final runs),
  `combatworth.js` (analytic combat factor). Raw results: `gates.jsonl`, `worth-*.jsonl`, `worthg-*.jsonl`.

## 1. The rule in one sentence (casual player)

> **Both fighters throw a d20 and add their strength; the more the attacker wins by, the bigger the blow — lose by 6 or
> more and you miss, lose by 14 or more and it backfires.**

## 2. Rules

### 2.1 Throw
- Attacker total `A = d20 + ATK[class] + ★ (max 3) + PERFECT(+1) + special(+3)`.
- Defender total `D = d20 + DEF[class] + defender PERFECT(+1, human HOLD or AI rate)`.
- `MARGIN = A − D`. Faces: `fA = d20(seed, ply, dieK++)`, then `fD = d20(seed, ply, dieK++)` (same seed + actions ⇒
  same faces; nothing the player does changes a face). No natural-1/20 rules: every band is a margin window, so the
  odds are a plain count over 400 pairs and the board/battle can show the *margin needed* ("need +2 for a K.O.").

### 2.2 Bands (margin windows; names EN / RU suggestion)

| margin | band | effect |
|---|---|---|
| ≤ −14 | **BACKFIRE** / ОТДАЧА | attacker loses 1 ❤ (can finish a 1-❤ attacker). Ranged attack: becomes MISS. Special: becomes MISS. |
| −13 … −6 | **MISS** / ПРОМАХ | nothing |
| −5 … +1 | **GRAZE** / ЦАРАПИНА | 1 + POW ❤ |
| +2 … +4 | **HIT** / УДАР | 2 + POW ❤ |
| +5 … +7 | **HEAVY** / ТЯЖЁЛЫЙ УДАР | 3 + POW ❤ |
| ≥ +8 | **CRITICAL** / КРИТ | K.O. (King: 4 ❤, Royal Armour applies) |

Even matchup (equal strength, no modifiers), exact /400: **backfire 5.25 · miss 21.0 · graze 31.0 · hit 12.75 ·
heavy 10.5 · critical 19.5** → damage kinds 54.25 %, crit 19.5 % (O1 shape ✓). Margin distribution of two d20 is
triangular, so every +1 modifier shifts ≈ 2.5–5 pp; this is what makes "stronger vs weaker" readable.

### 2.3 Classes (small HP scale — P1)

| class | ❤ HP | ATK | DEF | POW (dmg bonus) | note |
|---|---|---|---|---|---|
| Pawn P | 2 | 0 | 0 | 0 | |
| Knight N | 2 | 1 | 1 | 0 | |
| Bishop B | 2 | 1 | 1 | 0 | ranged only where a mission/skill makes it so |
| Rook R | 3 | 2 | 2 | +1 | |
| Queen Q | 3 | 3 | 3 | +1 | |
| King K | 4 | 1 | 3 | +1 | **Royal Armour**: the first blow that would K.O. him leaves 1 ❤ (once per match; shield badge) |

Why these numbers: a GRAZE from an equal piece always leaves the target on **1 ❤** (minors 2−1, R/Q 3−2), and any
landing blow from an equal finishes it — wounds are a one-turn state, not a resting state. Strength is one integer per
class (ATK = DEF except the Queen hits like she defends and the King is a defender: ATK 1 / DEF 3). Stars: +1 ATK each
(cap 3) and +1 max ❤ at 3 stars (unchanged from V3). Mission `hpBonus` = +1 ❤ (existing data only uses 1 — elephants
N 3 ❤ — fine). Army variations: recommend none in Quick play for v4 (mirror balance); if wanted, trade ±1 ❤ against ∓1
ATK on one class and re-run `node run.js` mirror (e.g. Maurya elephants N: 3 ❤, ATK 0).

### 2.4 Exact tables (plain attack; `tables.txt` has all modifiers)

**P(one-shot K.O. of a full-HP target) %** (rows attacker, cols defender)

|   | P | N | B | R | Q | K |
|---|---|---|---|---|---|---|
| P | 42.8 | 38.3 | 38.3 | 22.8 | 19.5 | 0 |
| N | 47.5 | 42.8 | 42.8 | 26.3 | 22.8 | 0 |
| B | 47.5 | 42.8 | 42.8 | 26.3 | 22.8 | 0 |
| R | 80.5 | 77.3 | 77.3 | 42.8 | 38.3 | 0 |
| Q | 83.5 | 80.5 | 80.5 | 47.5 | 42.8 | 0 |
| K | 77.3 | 73.8 | 73.8 | 38.3 | 34.0 | 0 |

(King column 0 by design: Royal Armour; the King needs two landing blows.)

**E[attacks to K.O.]** (exact; same attacker re-attacking, backfire ignored)

|   | P | N | B | R | Q | K |
|---|---|---|---|---|---|---|
| P | 1.93 | 2.08 | 2.08 | 2.86 | 3.16 | 5.49 |
| N | 1.79 | 1.93 | 1.93 | 2.62 | 2.86 | 5.01 |
| B | 1.79 | 1.93 | 1.93 | 2.62 | 2.86 | 5.01 |
| R | 1.24 | 1.29 | 1.29 | 1.93 | 2.08 | 3.75 |
| Q | 1.20 | 1.24 | 1.24 | 1.79 | 1.93 | 3.52 |
| K | 1.29 | 1.36 | 1.36 | 2.08 | 2.25 | 4.02 |

**Outcome mix by matchup (backfire / miss / graze / hit / heavy / crit %)**
- even (P–P, N–N, B–B, N–B, R–R, Q–Q): 5.3 / 21.0 / 31.0 / 12.8 / 10.5 / 19.5
- strong→weak Q→P: 1.5 / 15.0 / 26.3 / 14.5 / 12.8 / 30.0 (graze already kills a pawn: K.O. 83.5 %)
- R→N: 3.8 / 19.0 / 29.8 / 13.5 / 11.3 / 22.8 (K.O. 77.3 %)
- weak→strong P→Q: 11.3 / 27.0 / 31.8 / 10.5 / 8.3 / 11.3 (K.O. 19.5 %; heavy 3 ❤ also kills)
- P→K: 11.3 / 27.0 / 31.8 / 10.5 / 8.3 / 11.3 (King never one-shot)

**P(K.O. on the next attack | target already took one GRAZE)**: equal pieces 70–77 %; R/Q/K on any minor or pawn
100 %; a minor on a grazed R/Q 34–38 % per attack (58 % of its *landing* attacks).

### 2.5 PACE GATES (P1–P5) — numbers and verdicts

Final config, `gates.sh` → `gates.jsonl` (smart vs smart, 400 matches, 5:00 clock, 4 s clock per action, battles pause
the clock; real time = clock + battles × battle length).

| gate | target | combat-A | verdict |
|---|---|---|---|
| P1 even P(one-shot K.O.) | 30–45 % | **42.8 %** (P–P, N–N, B–B, R–R, Q–Q all equal) | PASS |
| P1 even E[attacks to K.O.] | ≤ 2.0 | **1.93** | PASS |
| P1 strong→weak E (Q→P / R→P) | ≤ 1.3 | **1.20 / 1.24** (Q→N 1.24, R→N 1.29) | PASS |
| P1 weak→strong E (P→Q / P→R / N→Q) | ≤ 3.5 | **3.16 / 2.86 / 2.86** (King excluded: 3.5–5.5 by Royal Armour) | PASS |
| P1 wounded dies on next attack | "usually" | equal pieces **70–77 %** per attack; sim: **67 %** of attacks on a wounded target K.O. it | PASS |
| P2 wounded pieces alive (time avg) | ≤ 2.5 | **0.80** | PASS |
| P2 attacks with no HP/material change | ≤ ~25 % | **16.3 %** (exact even: 21.0 %) | PASS |
| P2 backfire | ~5 %, small | exact even 5.25 %; in play **2.7 %** of attacks (bots avoid long shots), 1 ❤ | PASS |
| P4 captures per 5:00 match | 12–20 | **12.9** mean (P90 19); 19.6 battles; 0.66 K.O. per battle | PASS (low end) |
| P4 real time per match | ≤ 9–10 min | **7.7 / 8.0 / 8.3 min** at 9 / 10 / 11 s per battle (P90 10.1 at 11 s) | PASS |
| P4 sensitivity: 3 s per action | — | 16.0 captures, 8.5 min (P90 11.6) | PASS mean |
| P4 sensitivity: 5 s per action | — | 9.9 captures, 7.4 min | captures FAIL (slow players) |
| endings | — | time-up 80 %, regicide 20 % | — |
| first-move balance | ~50 % | p1 48.0 / p2 48.7 / draw 3.3 | PASS |
| P3 Hard beats Easy | ≥ 85 % | smart vs easy **97.5 %** (both colours, 200 games) | PASS (model bots) |
| P3 smart beats random | overwhelmingly | greedy vs random **100 %** (400), smart vs random **100 %** | PASS |
| P3 skill step | — | smart (2-ply) vs greedy (1.5-ply) **74.5 %** | strategy > luck |
| P3 piece worth order | 1 < 3 ≈ 3 < 5 < 9 | handicap score loss P 0.00 · N 0.02 · B 0.05 · R 0.10 · Q 0.29 (order PASS) | see note |
| P5 readable % | exact | every % = count/400, quarter-percent grid; shown rounded | PASS |

P3 worth note (`worthg.sh`, greedy vs greedy, regicide format, 3000 games per removed piece, colours alternate):
score of the side missing the piece — combat-A P .502 · N .476 · B .454 · R .403 · Q .208; **pure-chess control with the
same bot** (`CHESS=1`) P .494 · N .497 · B .421 · R .385 · Q .177. Same order, and combat-A keeps ~85–90 % of the chess
effect for R and Q (no inflation). Absolute 1:3:3:5:9 cannot be resolved by a 1.5-ply bot (it barely uses pawns/knights
even in pure chess), so the gate is judged *relative to chess under the same bot*: PASS. Analytic combat factor
(`combatworth.js`, vs the starting army mix): offence P(1-shot) P 37 · N/B 42 · R 72 · Q 75 %; toughness E P 1.75 · N/B
1.88 · R 2.60 · Q 2.85 — strong pieces are better fighters (O1) on top of their chess mobility; the handicap runs show
this does not distort worth beyond chess.

Smart-bot 5:00 handicap runs (older config Q DEF 2, `worth-A-qdef2.jsonl` vs `worth-chess.jsonl`): missing Q → score
0.42 (chess control 0.26); N/B/R inside noise (±0.03) in both — the 75-action match + King's Duel is noisy, see §6.

## 3. Re-maps

### 3.1 Elixir special (one per army/class name, ONE effect)
**+3 to your own die, +1 ❤ on every damaging band (King crit 5), cannot backfire.** Names/flavour stay (V3 Appendix C);
the three V3 perks (dmg/crit/safe) collapse into this single effect — one rule to explain ("Special: +3, +1 damage, no
backfire"), and the V3 perks were tuned for the old single-die bands. Cost/fill unchanged (5 drops, +1/turn, +1 on
loss). Exact: even matchup K.O. 42.8 → **83.5 %**; P→Q 19.5 → 47.5 %; Q→Q 83.5 %; vs King: two landings still needed
(armour). Sim: ≈ 6 specials per match (3 per side) — it is the "finisher" and helps pace. If the judge wants it weaker:
drop the +1 ❤ (then even K.O. 57.3 %).

### 3.2 HOLD / PERFECT
- Attacking: unchanged honesty contract — PERFECT = declared `+1` on your own die total, shown in the breakdown before
  the throw; ring/arc as V3 §2.4. Exact gain at even: K.O. 42.8 → 47.5 %, miss+backfire 26.25 → 22.8 %.
- **Recommend: the human also HOLDs the defence die when the AI attacks** (`+1 DEF` on PERFECT; even K.O. against you
  42.8 → 38.3 %). It gives the player agency on AI turns and makes the owner's "defender throw" a moment. To protect
  pace: the defence ring starts as the attacker's die lands and **auto-releases after 1.2 s with no bonus**; Fast mode
  0.8 s; `?speed=instant`/tests skip. AI defends with PERFECT at its level rate (rookie 30 / veteran 55 / warlord 80 %,
  seeded `mulberry32(seed ^ ply ^ 0xDEF)`), so it is symmetric. Engine: `apply({type:'attack', power, defPower})`;
  `odds(s, from, to, {power, defPower, special})`.

### 3.3 King's Duel (time-up) — already two dice
Keep V3 §2.6 with the new HP: each side throws d20 + King ❤ left (0–4) + ★ (max 3); higher wins +5, tie re-throws; `duelOdds`
exact over 400 pairs. Present it with the same two-die stage as a battle (p1 die lands, then p2 die).

### 3.4 King rules
HP 4, ATK 1, DEF 3, POW +1, Royal Armour (first lethal blow → 1 ❤, once; armour does **not** crack on non-lethal
damage, so the shield always means "survives one killing blow"). No check; regicide = K.O. Result: a full-HP King needs
≥ 2 landing blows (E 3.5 Q→K … 5.5 P→K), so regicide needs a real attack, not one lucky die (sim: ~20 % of 5:00 matches end
by regicide — see §2.5).

### 3.5 Ranged / archers (missions, skills like Arquebus, Long Shaft)
No backfire at range (BACKFIRE → MISS); everything else identical. Melee only can recoil.

### 3.6 AI hooks (for the AI designer)
- `E.outcomes(s, from, to, {special, power, defPower})` → ≤ 6 rows `{band, p, defHp, attHp, defArmour}` (exact /400);
  collapse equal results (usually 2–4 branches) for expectimax. Memoise by `(attCls, defCls, atkMod, defMod, defHp,
  attHp, armour, perk)` — the key space is tiny (sim uses a plain object cache).
- `expectedDamage = Σ p·dmg`, `pKO = Σ p·[defHp ≤ 0]`, `pRecoilDeath = Σ p·[attHp ≤ 0]`.
- Evaluation used in the sim (works): piece value `V·(0.55 + 0.45·hp/max) + 0.15·★` with V = 1,3,3,5,9; King `1.2·hp +
  0.8·armour`; ±1000 regicide; elixir 0.12/drop; leaf adds 0.6× the side-to-move's best expected capture gain
  (cheap quiescence — removes most "hanging piece" blunders). Focus fire comes for free (a wounded target has a higher
  pKO and lower remaining value to defend). The 2-ply expectimax with this eval runs ≈ 20 ms/move in Node.
- Specials: evaluate each capture twice (with/without special) when the bar is full; take the special when it raises
  expected value (sim: ~3/side/match).

## 4. Engine contract changes (for the builder)
- `bandOf(margin, critCut=8)` → `'backfire'|'miss'|'graze'|'hit'|'heavy'|'crit'`; `outcomeOf(ctx, band)` → `{dmgDef,
  dmgAtt, destroy}` per §2.2; `combatCtx` gets `ctx.atkMod` (ATK + ★ + power + special) and `ctx.defMod` (DEF +
  defPower) with separate breakdown lists `atkBreakdown` / `defBreakdown` (clamp each to ±6).
- `oddsFromCtx` enumerates the 400 pairs: returns `p.{backfire,miss,graze,hit,heavy,crit}`, `kill`, `bleed`, `attDeath`,
  `needKO` (smallest margin that K.O.s), and legacy aliases `p.miss = miss+backfire`, `p.clash = graze`, `p.hit =
  graze+hit+heavy+crit`, `p.cut = crit`, `hit` (= P(any damage)) so V3 UI/coach readers keep working.
- Event `combat` gains `faces:{att, def}`, `totals:{att, def}`, `margin`, `band` (new names), `dmgDef`, `dmgAtt`.
- Legacy tiers 1–3/basic/quick keep the single-die resolver (all their tests unchanged); V4 combat behind
  `tier.opposed:true` on `TIERS.v3`.
- Tests that legitimately change: combat/odds tests that assert V3 band faces for tier v3 (e.g. "P(hit) = 5·(14+m) %"),
  elixir perk tests (crit 17–20 / safe clash), clock duel bonus (King HP 3 → 4), determinism goldens for v3 configs.
- Lessons / coach: rename band keys (riposte→backfire, repelled→miss, clash→graze, hit→hit|heavy, cut→crit).
  Missions: `hpBonus` +1 ❤ stays; goal kinds untouched.

## 5. Battle screen timing (Normal; Fast ×0.5; meets P4 ≤ ~7 s before TAP)

| t (s) | beat |
|---|---|
| 0.0–0.3 | fighters slide in, plates show ❤ + small badges (★ / wound / shield) next to the HP bar (O5) |
| 0.3–1.5 | **attacker die**: throw arc + 3D tumble 0.8 s, two bounces 0.25 s, settle/teeter 0.15 s, face pulse; total pops "14 +3 = 17" |
| 1.3–2.5 | **defender die** (starts while the first one settles; human HOLD here when defending, auto 1.2 s) → "9 +1 = 10" |
| 2.5–3.0 | margin chip between the totals "+7 → HEAVY" with the band colour |
| 3.0–end | result sequence: MISS/GRAZE 2.0 s · HIT/HEAVY 3.0 s · CRIT/K.O./BACKFIRE-K.O. 4.0 s (lunge, impact flash, damage number, ❤ bar drains heart by heart, recoil on backfire, dodge on miss, K.O. shatter) |
| 5.0 / 6.0 / 7.0 | **TAP TO CONTINUE** (big bottom button). Tap during the sequence skips straight to this state. Clock paused until tap. Settings: auto-continue after N s (default OFF). |

Measured assumption for the real-time gate: battle = 5–7 s + ~1 s tap + 0.5 s close (+1.2 s defence HOLD on AI
attacks) ≈ **8–10 s**; the sim reports 9 / 10 / 11 s.

## 6. Risks / notes for the judge
- The 5:00 format itself is luck-heavy at time-up (captured points + a +5 King's Duel coin-flip-ish roll). In the handicap
  runs a whole missing Queen moved the smart-vs-smart score only to 0.42 (pure chess control 0.26) — partly the format,
  partly the bots. If the judge wants strategy to dominate more, shrink `DUEL_PRIZE` to 3 or make it a tie-break.
- Pawns are tougher than in chess (2 ❤, a pawn's attack K.O.s a minor 38 %), so pawn walls take ~2 attacks — this is the
  main source of the extra battles vs pure chess (≈19 battles vs ≈11 captures-as-battles in the chess control), but
  captures per match rise slightly (12.9 vs 10.6), because wounded pieces die fast.
