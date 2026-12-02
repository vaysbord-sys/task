# V4 combat — design B: "attack die + defence die, table-driven"

Role: combat-B designer. Scripts: `scratchpad/v4/design/combat-B/` (`model.js` rules, `enum.js` exact 400-pair
enumeration + attacks-to-K.O. Markov chains, `extras.js` modifiers, `sim.js` + `gates.js` whole-game simulation,
`worth.js` piece-worth regression, `fight.js` combat factor). Final config = `c6.json`. Outputs: `enum-out.txt`,
`extras-out.txt`, `gates-out.txt`, `fight-out.txt`, `worth-*.log`.
Re-run: `cd combat-B && node enum.js c6.json && node gates.js c6.json 300 && node worth.js c6.json 0 3000 easy`.

## 0. The model in one line

**My die = how hard I strike. Their die = how well they defend.**

The attacker throws first and the die lands on a face: that face (plus the attacker's edge) **reads straight off a
fixed ladder** — FUMBLE / MISS / GRAZE / HIT / HEAVY / CRITICAL. Then the defender throws: the face reads off a
4-zone guard strip — OPEN (+1 step), GUARD (no change), BLOCK (−1 step), PARRY (blow fully stopped). Two beats of
suspense, each readable alone.

## 1. Rules (exact)

### 1.1 Attack die (attacker's d20, thrown first)

`a = face + MOD`, `MOD = EDGE + stars + PERFECT(+1) + SPECIAL(+3)`, clamped to −6…+6.
`EDGE = POW(attacker) − POW(defender)`.

| attack face (MOD 0) | tier | note |
|---|---|---|
| natural 1 | **FUMBLE** | always, whatever MOD: backfire, attacker −1 ❤ (the defender die is still thrown, for show only) |
| a ≤ 3 | MISS | |
| a 4–8 | GRAZE | |
| a 9–12 | HIT | |
| a 13–15 | HEAVY | |
| a ≥ 16, or natural 20 | **CRITICAL** | natural 20 is always CRITICAL before the defence die |

The UI draws this ladder as a strip under the attacker die, **slid by MOD** (with +2 the HEAVY band starts at 11),
so the player sees which faces give what before throwing.

### 1.2 Defence die (defender's d20, thrown second)

| defence face | guard | effect on the tier |
|---|---|---|
| 1–5 (25%) | **OPEN** | +1 step (GRAZE→HIT→HEAVY→CRITICAL); a MISS stays a MISS |
| 6–15 (50%) | GUARD | no change |
| 16–19 (20%) | **BLOCK** | −1 step (GRAZE→"BLOCKED" = no damage) |
| natural 20 (5%) | **PARRY** | blow fully stopped (no damage, no counter) |

**STAGGERED:** a wounded piece (hp < max) cannot BLOCK — its 16–19 counts as GUARD (cracked-shield icon on its HP
bar). This is the anti-limbo rule: wounds are a short, dangerous state, not a resting state.

### 1.3 Classes: HP, power, damage

| class | POW | HP | GRAZE | HIT | HEAVY | CRITICAL |
|---|---|---|---|---|---|---|
| Pawn P | 0 | 2 | 1 | 1 | 2 | K.O. |
| Knight N | 1 | 3 | 1 | 2 | 3 | K.O. |
| Bishop B | 1 | 3 | 1 | 2 | 3 | K.O. |
| Rook R | 2 | 3 | 2 | 2 | 3 | K.O. |
| Queen Q | 3 | 3 | 2 | 2 | 3 | K.O. |
| King K | 1 | 3 + Royal Armour | 1 | 2 | 3 | heavy+1 (no instant K.O.) |

- CRITICAL = K.O. on any non-King. On the King: HEAVY dmg + 1.
- **Royal Armour** (kept from V3): the first blow that would drop a full-HP King to 0 leaves it at 1 ❤ and the armour
  cracks. So a King can never be one-shot; the crack is this game's "check".
- Backfire (FUMBLE): attacker −1 ❤ (can K.O. a 1-❤ attacker; a pawn at full HP survives).
- A K.O. moves the attacker in (as V3). Stars +1 MOD each (cap 3), the 3rd star = Legend +1 max ❤ (as V3).
- Campaign `hpBonus` = +1 max ❤ each (unchanged meaning).

### 1.4 Why these numbers

Heavy damage of a class = HP of its equals, so **in an even fight HEAVY or better kills** (one-shot ≈ 40%), and any
wound leaves a target that the next landed blow almost always finishes (90% for even/strong attackers, see §2).
Strength (POW, damage 2 for R/Q grazes) makes strong-vs-weak decisive (Q/R vs P ≈ 85% one-shot); a pawn still
threatens a queen (11% one-shot, 3.35 attacks expected) — the David chance chess players expect from a pawn.

## 2. Exact enumeration (400 die pairs, `enum-out.txt`)

### 2.1 Even matchup (any class vs same class, full HP, no modifiers) — O1 shape

| FUMBLE (backfire) | MISS (incl. blocked/parried) | GRAZE | HIT | HEAVY | CRITICAL |
|---|---|---|---|---|---|
| **5.0%** | **19.3%** (miss 10.5 + blocked 4.8 + parried 4.0) | 16.5% | 19.3% | 17.5% | **22.5%** |

Damage kinds 53.3%, critical 22.5%. P(K.O. in one attack) = **40.0%**; no-change attacks 19.3%.

### 2.2 6×6 tables (rows attacker, cols defender)

E[attacks to K.O. a full-HP target]

|   | P | N | B | R | Q | K |
|---|---|---|---|---|---|---|
| P | 1.90 | 2.71 | 2.71 | 3.00 | 3.35 | 3.05 |
| N | 1.48 | 1.96 | 1.96 | 2.14 | 2.35 | 2.62 |
| B | 1.48 | 1.96 | 1.96 | 2.14 | 2.35 | 2.62 |
| R | 1.17 | 1.76 | 1.76 | 1.90 | 2.07 | 2.41 |
| Q | 1.16 | 1.64 | 1.64 | 1.76 | 1.90 | 2.28 |
| K | 1.48 | 1.96 | 1.96 | 2.14 | 2.35 | 2.62 |

P(one-shot K.O.) %

|   | P | N | B | R | Q | K |
|---|---|---|---|---|---|---|
| P | 40.0 | 18.8 | 18.8 | 15.0 | 11.3 | 0 |
| N | 64.0 | 40.0 | 40.0 | 35.3 | 30.5 | 0 |
| B | 64.0 | 40.0 | 40.0 | 35.3 | 30.5 | 0 |
| R | 85.2 | 44.8 | 44.8 | 40.0 | 35.3 | 0 |
| Q | 86.2 | 49.5 | 49.5 | 44.8 | 40.0 | 0 |
| K | 64.0 | 40.0 | 40.0 | 35.3 | 30.5 | 0 |

Full per-pair outcome split (backfire / miss / blocked / parried / graze / hit / heavy / crit / no-change /
P(K.O. | wounded, next damaging blow)) is in `enum-out.txt`. Strong vs weak shifts mass to HEAVY/CRITICAL
(Q>P: crit 27.5%, heavy 20.3%), weak vs strong to MISS (P>Q: no-change 33.5%, crit 11.3% = natural 20 + OPEN).

### 2.3 Enumeration gates

| gate | value | |
|---|---|---|
| O1 backfire ~5% (every pair, exactly) | 5.0% | PASS |
| O1 miss ~20% (even) | 19.3% | PASS |
| O1 damage kinds 50–60% (even) | 53.3% | PASS |
| O1 critical 15–25% (even) | 22.5% | PASS |
| P1 even one-shot K.O. 30–45% | 40.0% (all of P,N,B,R,Q) | PASS |
| P1 even E[attacks to K.O.] ≤ 2.0 | max 1.96 (N/B), 1.90 (P,R,Q) | PASS |
| P1 Q/R vs P ≤ 1.3 | 1.17 / 1.16 | PASS |
| P1 pawn vs R/Q/K ≤ 3.5 | 3.00 / 3.35 / 3.05 | PASS |
| P1 wounded dies on next landed blow (pairs with POW att ≥ POW def) | min 90.0% | PASS |
| — same over all 36 pairs | mean 88%, min 60% (pawn vs queen) | info |
| P2 even no-change ≤ 25% | 19.3% | PASS |

## 3. Whole-game simulation (`sim.js`, `gates.js`, 600 matches normal-normal + hard-hard)

Own re-implementation of the V3 rules (8×8 chess moves, no check, King K.O. = regicide, battle on capture, move-in
on K.O., auto-Queen, stars, elixir +1/turn +1 on loss, specials, PERFECT on ~50% of throws, shared 5:00 clock,
4 s of clock per ply, clock paused in battles, time-up = material 1/3/3/5/9 + King's Duel +5). Battle real time
per P4 budget + 1.2 s to tap: minor 6.2 s, wound 7.2 s, K.O./critical 8.2 s (also reported with a flat 10 s).
AI proxies: Easy = 1-ply expectimax + noise ±1.2, no threat look; Normal/Hard = 1-ply expectimax over the exact
outcome list + opponent's best expected reply (Hard: weight 1.0, no noise). Not the real ai.js — proxies.

| metric | value | gate |
|---|---|---|
| battles / match | 16.4 | |
| outcome mix in play | crit 36.0, heavy 19.0, hit 17.8, graze 13.2, backfire 4.6, parry 4.1, miss 3.0, blocked 2.5 (%) | AIs pick good fights |
| captures / match (all) | 10.4 (44.5% end by regicide, mean 6.1 min) | |
| captures per 5:00 of clock | **13.5** | P4 12–20 PASS |
| captures in full-length (time-up) matches | **12.2** | P4 12–20 PASS (low end) |
| real time, full-length match | **7.45 min** (flat 10 s battles: 8.16) | P4 ≤ 9–10 PASS |
| real time P90 (all matches) | 8.39 min | PASS |
| avg wounded pieces alive | **1.07** | P2 ≤ 2.5 PASS |
| attacks with no change | **9.5%** | P2 ≤ 25% PASS |
| backfire in play | 4.6% | P2 PASS |
| Hard(proxy) vs Easy(proxy) | **98.3%** | P3 ≥ 85% PASS |
| smart greedy vs random | **100%** | P3 PASS |
| Hard vs Normal | 58.3% | info |
| specials used / match | 5.7 | |

Tempo by opponent style (captures in time-up matches / regicide share): easy-easy 23.0 / 87%; normal-easy 21.8 / 97%;
normal-normal 13.6 / 48%; hard-hard 11.4 / 41%. Careful players trade less; humans vs AI sit in 13–22.

### 3.1 P3 piece worth (`worth.js`)

Logistic regression of game result on piece-count differences (Kaufman method), positions every 6 plies from
games played to regicide (no clock, so the 1/3/3/5/9 time-up score cannot make it circular).

| bots | games / positions | P | N | B | R | Q |
|---|---|---|---|---|---|---|
| combat-B, Easy-proxy | 3000 / 18 009 | 1 | 2.22 | 3.56 | 3.55 | 7.78 |
| combat-B, Normal-proxy (longer games, 2332 decided) | 3000 / 25 019 | 1 | 1.41 | 3.03 | 6.23 | 6.72 |
| **control: deterministic chess (every capture certain), same bots** | 3000 / 15 365 | 1 | 1.36 | 2.06 | 2.52 | 4.17 |
| target | | 1 | 3 | 3 | 5 | 9 |

Order preserved with Easy bots (Q ≫ R ≈ B > N > P; correlation with 1,3,3,5,9 ≈ 0.97) and **closer to 1,3,3,5,9 than the same bots
playing certain-capture chess** — the dice model does not flatten chess values; the rook shortfall is a bot artifact
(it is also low in the control: short games, rooks undeveloped); with the stronger Normal bots in longer games the rook rises to 6.2 and Q/R/B/P ordering holds (Q 6.7 is compressed, N 1.4 is the bots' weak knight play; correlation 0.89). Combat factor (`fight.js`, Lanchester
offence×defence over the starting army mix, P = 1): N/B 1.36, R 1.56, Q 1.67, K 1.50 — monotone and modest.
P3 verdict: PASS on order and on control comparison; the absolute ratios need the real ai.js to confirm (noisy).

## 4. Modifiers re-mapped

### 4.1 HOLD / PERFECT (honesty unchanged)

- PERFECT = **+1 on your own die** (the attacker's die). Declared before the throw, shown as "+1" chip on the die and
  as a slid ladder; never changes a face. Effect even fight: K.O. 40.0 → 44.8%, no-change 19.3 → 14.5%.
- **Defender does NOT hold.** The defender die throws automatically 0.5 s after the attacker die lands. Reasons:
  (1) pace — every AI attack would need a human hold (+2 s, and the clock is paused, so it lengthens real time
  only); (2) honesty is simpler — one declared +1, on one die, by the person acting; (3) symmetry with AI attacks
  that the human only watches. (If the judge wants agency: offer it only on King defence, never elsewhere.)
- odds(s, from, to, {power:true}) enumerates the 400 pairs with MOD+1; the ghost % is exact as in V3 §2.4.

### 4.2 Elixir specials (5 elixir, unchanged economy) = **+3 on the attack die + perk**

| perk (classes) | rule | even fight K.O. | P>Q K.O. |
|---|---|---|---|
| `pierce` (Q, R, B, P; replaces `dmg`) | their BLOCK fails (16–19 = GUARD) and +1 ❤ vs the King | 40.0 → 57.2% | 11.3 → 27.5% |
| `crit` (N) | natural 15–20 is CRITICAL | 40.0 → ~54% | |
| `safe` (K) | no backfire on a FUMBLE; their PARRY counts as BLOCK | K>Q 30.5 → 46.3% | |

All three perks give ≈ +15–17 pp K.O. even (balanced as V3's 49/51). Strings: EN "+3 to your die · their BLOCK
fails · +1 ❤ vs King"; RU "+3 к броску · их блок не сработает · +1 ❤ по королю" (crit: "критический на 15–20" /
"critical on 15–20"; safe: "без осечки · их парирование станет блоком" / "no fumble · their parry becomes a block").

### 4.3 Ranged attackers (Arquebus shot, volley tiers)

Ranged = no backfire (FUMBLE → plain MISS) and no move-in on K.O. (B>R ranged: no-change 29%, K.O. 35%).
Arquebus +2 MOD kept.

### 4.4 King's Duel (time-up)

Unchanged formula, new presentation: both Kings throw d20 + (King ❤ + stars), higher wins, tie re-throws; shown
with the same two dice (p1 gold first, p2 steel second). Exact odds as V3 `duelOdds` (bonus diff 0..4 →
50.0 / 55.1 / 59.9 / 64.5 / 68.8%). Prize +5 unchanged.

### 4.5 Lessons, coach texts, missions (band map)

`riposte → backfire`, `repelled → miss/blocked/parried`, `clash → graze` (no longer hurts the attacker),
`hit → hit/heavy`, `cut → critical`. Scripted tutorial faces become pairs `[attack, defence]`; a single scripted
face means defence = 10 (GUARD). Mission `hpBonus` +1 ❤ each.

## 5. Engine / AI contract (for the builder)

- Data: `CLASSES[c] += { pow, dmg:[graze, hit, heavy] }`, hp per §1.3;
  `COMBAT = { ladder:{ missMax:3, grazeMax:8, hitMax:12, heavyMax:15 }, guard:{ openMax:5, blockMin:16 }, modClamp:6,
  backfire:1, staggered:true, specialAim:3, perfect:1 }`.
- RNG: attack face = `RNG.d20(seed, ply, dieK)`, defence face = `RNG.d20(seed, ply, dieK+1)`; `dieK += 2`. Special,
  PERFECT, stars never change faces (test E6 still holds). Legacy advantage = keep the higher of two attack dice.
- `attackTier(face, mod, critFace)`, `guardOf(face, staggered, perk)`, `outcomeOf(ctx, tier, guard)` replace
  `bandOf`. Reference implementation: `combat-B/model.js resolve()`.
- `odds()` (the only % source, 400 pairs): `p:{ backfire, miss, blocked, parried, graze, hit, heavy, crit }`, `ko`,
  `wound`, `nochange`, `attDeath`, `ladder` (face ranges after MOD, for the strip), `guard` ranges; legacy aliases
  `hit` = P(landed), `kill` = ko, `p.cut` = crit, `p.clash` = 0, `p.miss` = miss+blocked+parried.
- Combat event: `faces:[atk, def]`, `atkTier`, `guard`, `kind`, `dmgDef`, `dmgAtt`, `killedDef`, `killedAtt`,
  `staggered`, `special`, `power`.
- AI hook: `outcomes(state, from, to, opts)` → aggregated chance list `[{p, dmgDef, dmgAtt, koDef, koAtt, kind}]`
  (≤ 8 entries, cache by `attCls|defCls|defHp|defMax|armour|attHp|mod|perk`) → expectimax chance nodes are cheap
  (branching ≈ 5 instead of 400). Eval suggestion used in the sim: value × (0.55 + 0.45·hp/max) + 0.15·stars;
  staggered pieces are worth attacking (no block); King crack = alarm.

## 6. Battle screen beats (Normal speed; Fast ×0.5)

0.0 plates slide in (HP bars with small ★ / wound / shield badges beside them, O5) · 0.25 attacker die thrown,
tumble + 2 bounces, settles at 1.4 s; ladder strip lights the tier ("HEAVY!") · 1.9 defender die thrown, lands
2.9 s; guard strip lights (OPEN / GUARD / BLOCK / PARRY) · 3.1 result sequence: minor (miss, blocked, parried,
graze, fumble) 1.9 s → TAP at **5.0 s**; wound (hit/heavy) 2.6 s → TAP at **5.7 s**; critical / K.O. 3.6 s → TAP at
**6.7 s** (≤ 7 s P4). A tap during the sequence jumps to the TAP state; TAP closes. Auto-continue setting default OFF.

## 7. Why table-driven beats an opposed-margin model for this owner

1. **Two readable beats.** After the attacker die lands the player already knows the tier ("HEAVY!"); the defender
   die then saves or worsens it. In a margin model (`atk + mod − def`) the first die means nothing until the
   second lands — the owner's "show attacker, then defender" sequence would have no first payoff.
2. **Backfire stays exactly 5%** (natural 1) in every matchup. In a margin model backfire lives at very negative
   margins, so weak attackers (pawn vs queen) fumble far more than 5% — breaks P2 and feels unfair.
3. **No limbo by construction.** Two d20s subtracted give a triangular margin: mass piles in the middle → graze/hit
   wounds dominate, crits are rare at the tails — exactly the "piece only wounded again and again" the owner
   rejected. A single d20 on a flat ladder gives crit 22.5% even, and STAGGERED makes the follow-up decisive.
4. **Explainable % and UI**: two printed strips (ladder slid by MOD, guard zones fixed) are the whole rulebook; a
   casual player never subtracts. The odds remain exact (400 pairs) as in V3.

## 8. Risks / notes

- Regicide is common in AI-vs-AI (41–48% of careful matches end before time). Royal Armour keeps the King from
  being one-shot; the Hard AI must value the crack highly (sim proxy already does).
- Captures in careful full-length matches sit at the low end (12.2); casual play is 20+. If the judge wants more,
  shrink BLOCK to 17–19 (even: no-change 18.0%, K.O. 40.8%, E 1.94) rather than raising HP or damage.
- Knight and Bishop are identical fighters; differentiation comes from movement (and the N `crit` special).
