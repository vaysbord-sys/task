# TIMURAJI · BATTLE CHESS — Game Design Document v1.1 (audit pass)

*Chess + Fight + History + Magic.* A table-top strategy game for phone, desktop and a printed box.
Status: **final design, ruled by the council judge**. This document is the design authority. `docs/BUILD_SPEC.md` is the programmer contract; it restates every number here as JS literals. If the two ever disagree, fix the disagreement — do not pick one silently.

Ground truth used: the reverse-engineered build (`research/code.md`), the designer's Miro board (`research/miro.md`), the screen recording (`research/video.md`), the art inventory (`research/assets.md`), four council proposals (rules, campaign, economy, UX), three critiques (fun, tabletop, scope) and four simulators (economy contact model, fun-critic geometry sim, table-critic trait sim, scope WP-target sim) plus the audit's full-rules board simulator (`council/sim/audit_sim.js`, 3,000 games per row, §1.3) and the economy port re-run without Future ransoms (`council/sim/econ_noransom_output.txt`).

---

## 0. The product in one screen

| | Decision |
|---|---|
| **Hero mode** | **Battle Chess vs AI** on phone portrait. Flagship field: **Sekigahara 8×8**. On-ramp field: **Dhauli 6×6** (tutorial, first two matches, blitz, every campaign fight). |
| Second mode | **Campaign "Five Days to Sekigahara"** (17–21 Oct 1600): GTA heat + D&D d20 checks + a Clash-style crew deck, every fight played on the same Battle Chess engine. Built as **Region 1 Lite** (all 5 Days, 6 missions, 2 endings, 6 side jobs). |
| Combat | **Clash Roll v1.1**: one d20 + MOD. Natural 1 Riposte · total ≤4 Repelled · 5–6 Clash · 7+ Hit ("need 7+") · natural 20 **Heaven's Cut**. Hit chance = 70% + 5% × MOD, clamped 45–95. Bonuses always help the side that earned them (the current build's inverted sign is gone). |
| Win | Slay the enemy King (3 hearts, **Royal Armour** that cracks on the first wound) **or** be first to **10 War Points** (6×6: **7**). Backstop: Dusk after round 24 (6×6: 16). |
| Magic | 8-card Battle Deck from a 15-card army pool, Spirit (Ki / Prāṇa) cap 6, one card per turn, Commander Powers *Kobayakawa Defects* and *Dhamma Vijaya*. |
| Armies | Tokugawa Shogunate (Sekigahara 1600) vs Maurya Empire (Kalinga, c. 261 BCE). Both are art-complete. |
| Rules load | Three tiers: **Clash** (10 rule items) → **Command** (+6) → **Legends** (+4). Same engine, flags per tier. |
| Tabletop | Every rule resolves with a d20, tokens, cards and a printed double-sided board. Head math: "sum up to eight printed terms, clamp to ±5, add once to the d20, compare with 4 / 6 / 7". |
| Build | Vanilla HTML/CSS/JS, static, offline, works from `file://` and GitHub Pages. Pure engine testable in Node. |

---

## 1. Council rulings

### 1.1 Rulings table (dispute → decision → why, and which side won)

| # | Dispute | Decision | Why (side that won) |
|---|---|---|---|
| R1 | Hero mode: Battle Chess vs Campaign | **Battle Chess vs AI** | All three critics. It is the engine the campaign stands on, proves the pitch in 4 min, is infinitely replayable, is what the box contains, and holds every defect visible today. |
| R2 | Default board: 6×6 (fun) vs 8×8 (table, scope) | **8×8 Sekigahara is the flagship and the Quick Battle default after onboarding. 6×6 Dhauli is the tutorial board, the first two matches, Blitz and every campaign fight.** | Split. Table + scope win the flagship (full roster, chess identity, the box's A side). Fun wins the on-ramp with geometry evidence: first attack at round 2 vs 4–7, 79–85% of plies offer an attack. |
| R3 | Combat system | **Clash Roll v1.1** (rules.md §7 + economy's Queen GRD 0 + natural-20 Heaven's Cut) | Unanimous. Only candidate with honest d20 percentages, risk to the attacker and no one-roll regicide. |
| R4 | Queen GRD +1 (rules) vs 0 (economy) | **0** | Economy. One fewer exception; puts the headline 70% on pawn-vs-Queen; match-neutral in T5b. |
| R5 | Natural 20: 2×STR Crit vs "slays any non-King" | **Heaven's Cut**: non-King slain; a King takes 2×STR, Royal Armour applies. Stamp text "CUT!" | Economy + table + scope. One word instead of multiplication. |
| R6 | Ichigeki (Tokugawa): 19 = Crit 2×STR (fun) vs 19 counts as 20 (table) | **A natural 19 counts as a natural 20.** | Table. Fun's own version kills a 3-heart elephant with any STR-2 attacker anyway; the two readings differ only for pawns/bishops vs 3-heart targets (5 points). One rule, two gold cells on the strip. Gated by self-play P2. |
| R7 | Royal Armour restorable by healing | **Armour cracks on the King's first lost heart and never returns.** | Fun. Kills the "Guru's Blessing resets two turns of work" rage moment; one marker flip at the table. |
| R8 | Duel of Champions | **Cut from v1** (Future). The **King's Duel** (both roll d20, higher wins) stays only as the Dusk tiebreak. | Fun + scope (0.05 duels per game; turns stars into a liability). |
| R9 | Win condition: Dusk 30/20 (rules), 22/16 (economy), 24/16 (table), WP target (scope), Last Hour (fun) | **Slay the King, or first to 10 WP (6×6: 7). Dusk backstop after round 24 (6×6: 16), scored WP + forts + King wounds; tie → King's Duel.** A "Last Hour" banner shows the score race in the final 3 rounds (UI only). | Scope. Geometry sims put Dusk at 58–98% of 8×8 games under rules.md; the audit re-run with the final rules and cards ends 74–90% of games by WP target, 4–12% by regicide, 1–18% at Dusk (§1.3). Economy's 22 and table's 24 both rescale a model with no board. |
| R10 | Rules load (~78 items always on) | **Three tiers**: Clash 10 items, Command +6, Legends +4. | Table. A 10-minute teach holds ~12 items. |
| R11 | Faction traits (6) | **One pair: Ichigeki (Tokugawa) vs Gajasena (Maurya), Tier 3.** Cut Teppō Line, Wait for the Cuckoo, Arthashastra, Kalinga Remorse. | Table (over scope on Teppō). Remorse + hand 5 lean Maurya ≈52.7% before elephants; Cuckoo rewards passivity; Teppō double-counts Support. |
| R12 | Hand size / Vengeance | **Hand 4 for both; Vengeance +1 Spirit per lost piece for both.** | Table + scope. Also fixes the 5-card phone overflow. |
| R13 | Card timing: before or after the action | **Cards are played before the action; the action ends the turn.** A Strike card is declared with its attack. | Scope. Removes a third tap and an AI branch. |
| R14 | Secrets and Summons | **Secrets become visible Spells; Summons cut (Future).** Pool = 15 cards per army. | Scope. No hidden state, no opponent-turn triggers, no dead cards. |
| R15 | Card costs and limits | Economy's re-costs (Tea Ceremony 3, Guru's Blessing 3, Naginata Slice 1, Kobayakawa → Pawn or 1-heart Knight/Bishop) **plus** table's C5 fixes: Elephant Stampede ≤2 splash targets, Tsunami Blow ≤3 pushes, Dhamma Vijaya heals ≤3 and Pacifies only enemies touching the Maurya King. | Economy + table. |
| R16 | Sensitive names | "Kamikaze Push" → **Kōan Gale** (1281 typhoon off Takashima, Imari Bay); the campaign Ashigaru skill → **Sutemi**. "Kali Kill" is **kept** (designer's own name, low risk, respectful Codex text). | Table on Kamikaze; judge on Kali. |
| R17 | Bishop Volley + Fate pump | **A ranged Repelled earns no Fate.** | Scope. |
| R18 | Star sources | **Stars only from kills** (any piece that destroys an enemy). No star for a Cut on a survivor, none for a Riposte that doesn't kill. | Table. One sentence. |
| R19 | Desperate Hour | **Cut** (Future). Vengeance Spirit is the rubber band. | Table + scope over fun's threshold-3 fix. |
| R20 | Next card visible | **Yes**: the top card of your deck is shown face-up. | Fun. Clash Royale planning at zero rules cost. |
| R21 | 6×6 forts b3/e4 (rules, scope) vs c3/d4 (fun) | **b3/e4.** | Scope, confirmed by the judge sim: with c3/d4 the first player wins only 40–47% across five runs *before* P2's +1 Spirit; b3/e4 gives 53–55% P1 in every temperament, which P2's Spirit bonus pulls toward 50. |
| R22 | 6×6 bishops can never reach the Kings | **Swap K and Q on both 6×6 back ranks**: rank 1 = R B Q K N R, rank 6 = R N K Q B R. Each Queen still faces the enemy King's file. | Table (geometry nit), adopted. |
| R23 | 8×8 Spirit start (fun wanted a lower 8×8 start) | **Spirit start is 1/2 on both boards (2/3 on the first turn after Dawn).** No per-board difference. | One number at the table; the WP target already shortens the opening's cost. |
| R24 | Odds display | **Headline = Kill %** (skull) when the attack can kill, else **Hit %** (heart). Bands worded as a DC: **"need 7+"**. "Hit chance" always means Hit + Cut. | Table. A pawn-on-pawn attack kills 80% while the old chip said 70. |
| R25 | Undo leaks future dice | **Dice are keyed by (seed, ply, k)**; undo is allowed only while **no die has been rolled by either side** since your last action. | Scope. |
| R26 | AI unlocks and infrastructure | **All three AI levels open on day one.** Warlord = synchronous depth-2 expectimax with a 250 ms budget; **no Web Worker**. | Fun (unlocks) + scope (bench: 13–17 ms desktop). |
| R27 | Meta: Gold + War Chest + 10 ranks (economy, fun) vs Renown per army (UX, table, scope) | **Renown per army, 4 levels, 2 pool cards per level.** No Gold, no chests, no premium anything. Mastery → Future. | Table + scope. One counter, one unlock table. |
| R28 | Campaign crew in Battle Chess | **Cosmetic only.** Battle Chess is level-flat, identical to the box. | Unanimous critics. |
| R29 | Campaign scope | **Region 1 Lite**: map, 25 locations, Heat, 3 Standings, Matsuo Scale, 7 verbs, crew L1–5, Stratagems, M1–M6, jobs J1 J2 J3 J4 J7 J11, 12 of 20 road events, the Den boss. Night Orders, Commons, garrisons, ransom, intel trading → Future. | Table + scope. |
| R30 | Campaign battle board: 5×5/6×6/6×8 (fun) vs 6×6 only | **6×6 only**, finale included. | Table + scope. One board component, one AI, one teach. |
| R31 | Skirmish timeout ("defender wins" lets you turtle) | **At the round cap, higher WP wins; a tie goes to the side that did not start the fight.** | Fun + scope combined. |
| R32 | Musashi at MOD +6 (level 1+STEEL **and** +STEEL) | **Hero = King stats; hero level = 1 + ⌊STEEL÷2⌋; no separate STEEL bonus; Niten and Kabuki Swap once per skirmish.** | Table + scope. |
| R33 | Campaign level bonus +1…+4 vs clamp | **Level edge = clamp(attacker Lv − defender Lv, −2, +2) added to MOD**; L4 = +1 heart. | Economy. |
| R34 | Campaign fallback duel table | **Deleted.** One combat table in the product. | Table + scope. |
| R35 | Stratagem timing ("instead of a move") | **A Stratagem uses the turn's card slot, before the action.** | Fun + scope. |
| R36 | Matsuo Scale locks on Day 2 | **Start 0, endings at ±4, nightly drift 1 toward 0 unless the hero is trusted (+2) by the side the Scale leans to.** | Fun (drift condition rewritten by the judge so both paths stay reachable). |
| R37 | Fail state: restart the Day (campaign, scope) vs respawn (fun) | **Fallen = wake at the nearest sanctuary at the next Hour**, half silver lost, Heat 0. **No Day rollback, no "Scarred".** | Fun. Danger should be frequent and forgiving; also simpler to build (no dawn snapshot). |
| R38 | Raid on the night you take a district | **A district taken today is immune to tonight's raid.** | Fun. |
| R39 | Dead travel taps | **Tap a far tile to auto-travel**: the hero walks the cheapest path turn by turn and stops on any encounter, rumour marker, location or hunter sighting. | Fun. Same rule at the table (count steps), fewer taps. |
| R40 | Hunter pathing ambiguous, chase is tag | **Hunters move by the hero's own movement rule** (2 steps, +1 if all road; mounted +1) with a fixed tie-break; at Heat 4 the second hunter spawns at the **other** army's HQ (pincer). | Fun + table. |
| R41 | Same render = different people | **Face registry** (§3.14, BUILD_SPEC §9): a real named person never shares a render with another real named person in any mode; fictional rank-and-file (Field Names, Kanbei, Genba, Hioki, Tsuda) are class skins that always show a name plate; class skins may reuse art. 21 distinct renders (3 byte-identical duplicates never referenced). Promoted pawns keep their own art + crown badge. | All three critics; scope's md5 audit. |
| R42 | Art direction | **Lacquer & Lamplight** chrome, **board always the brightest surface**, 2 px ink outline on every token and chip, 2 font families, no animated filters/box-shadows. | UX direction, amended by fun/table/scope. |
| R43 | Token readouts at 40 px | **Below 48 px token diameter, hearts and stars render as "♥2" / "★1" pills**; arcs from 48 px up. | Table + scope. |
| R44 | Table mode, cinematic VS strip, share image, skins, colour presets | **Future.** Pass-mode hot-seat, real-dice keypad and a printable rules page stay. | Scope. |
| R45 | History errors | Gifu fell **29 Sep 1600**; roster labelled "Eastern Army of the **1600 campaign**"; Hideaki = **adopted son**, not heir; Khalsa future army led by **Banda Singh Bahadur**, Gurus only in Codex text; no real religious or ethnic community cast as enslavers. | Table H1–H12. |
| R46 | Tutorial dice script wrong | Knight vs Knight + Katana Strike = **85%**; the forced Clash is a raw **3** (total 6). | Table + scope. |
| R47 | Mirror matches | **Future.** Opponent is always the other army in v1. | Judge (needs a Western Army skin set). |

### 1.2 What "best game mode" means for this product
The best mode is the one that, in a single sitting, delivers all four words of the pitch — **chess** (movement you already know), **fight** (a d20 decides every capture, with odds shown first), **history** (real people with real dates on every token) and **magic** (cards and commander powers) — and that is **identical on a phone, a monitor and a kitchen table**. That is a Battle Chess match. The campaign is the differentiator people describe to friends; it is built second, on the frozen match engine, so every hour spent polishing the match also polishes campaign fights.

### 1.3 Judge simulation (final parameters)
Audit re-run, `council/sim/audit_sim.js` (output `council/sim/audit_output.txt`; re-run `node council/sim/audit_sim.js 3000 8|6 1|2|3 0.5`). Real chess movement on both boards; Clash Roll v1.1; Tiers 1–3; both starter decks (all 16 cards); Spirit 1/2 with Dawn +1, cap 6, Vengeance; Fate; Support; forts; Volley; Royal Armour that cracks on the first heart; WP target; Dusk = WP + forts + King wounds; King's Duel; Ichigeki, Gajasena and both Commander Powers. AI: 1-ply EV with a threat penalty (threatW 0.9 cautious / 0.5 balanced / 0.2 aggressive), the same AI on both sides, 3,000 games per row. These rows use v1.0's unlimited-range Arrow Storm.

| Row | P1 win | Tokugawa win | Ends WP / regicide / Dusk | Rounds median (p10–p90) | Queen deaths by Pawns | ≥4 WP ahead at R8 wins |
|---|---|---|---|---|---|---|
| 8×8 T3 balanced | 48.8 | 54.5 | 84.6 / 11.3 / 4.2 | 13 (9–20) | 27% | 78% |
| 8×8 T3 cautious | 50.9 | 52.3 | 84.8 / 8.1 / 7.1 | 14 (10–23) | 37% | 79% |
| 8×8 T3 aggressive | 50.0 | 56.6 | 89.2 / 9.6 / 1.2 | 11 (8–16) | 13% | 84% |
| 8×8 T2 balanced | 49.9 | 59.6 | 83.3 / 11.7 / 5.0 | 13 (9–21) | 22% | 84% |
| 8×8 T1 balanced | 50.0 | 51.1 | 74.4 / 7.4 / 18.2 | 16 (10–25) | 9% | 81% |
| 6×6 T3 balanced | 49.6 | 59.8 | 87.8 / 9.9 / 2.3 | 8 (5–12) | 42% | n/a (game ends ≈ R8) |
| 6×6 T3 cautious | 47.5 | 61.9 | 87.5 / 8.9 / 3.6 | 8 (6–13) | 61% | n/a |
| 6×6 T3 aggressive | 48.9 | 61.5 | 90.2 / 8.8 / 1.0 | 7 (5–10) | 16% | n/a |
| 6×6 T2 balanced | 50.3 | 66.1 | 88.5 / 8.4 / 3.1 | 8 (5–12) | 42% | n/a |
| 6×6 T1 balanced | 50.2 | 51.0 | 90.4 / 3.7 / 5.9 | 9 (6–15) | 15% | n/a |

Experiments: Arrow Storm removed → Tokugawa 47.9% (8×8 T2) and 54.1% (6×6 T2). Arrow Storm limited to a block within 2 squares of one of your Bishops (the v1.1 rule, §3.10 T15) → 53.6% (8×8 T2) and 50.9% (6×6 T3). WP target +1 leaves regicide at 7.7% on 8×8 (King attacks are under 2% of all attacks).

Read: the first player wins 47.5–50.9% in every row (P1 holds); the median match lasts 13 rounds on 8×8 and 8 on 6×6 (P3 holds); no one-roll regicide and no unending game occurred in 39,000 games (ply cap 400 never reached). Army balance at Tier 2 was the real break; Arrow Storm drove it, and the remaining Tier-2 knobs are listed in §8.3 P2. Spirit waste (3–6 Dawns at the cap per side on 8×8, against P7's ≤1.5) depends on this simple AI and is a watched risk, not a rule change. All rows come from a 1-ply AI; the §8 contract is measured on the real engine with `tools/selfplay.js`.

Earlier evidence behind R2 and R21 (fun-critic geometry sim, no cards or Spirit): on 6×6 the first attack comes at round 2–3 versus 3–6 on 8×8; forts b3/e4 gave Player 1 53–55% before P2's extra Spirit, c3/d4 only 40–47%.

---

## 2. Vision and pillars

**Fantasy.** You command a historical army on a lamp-lit war table. Every capture is a fight you can feel, every unit is a person with a date and a story, and every match writes a short chronicle with your soldiers' names in it.

**Pillars** (every rule and screen must serve at least one):
1. **Chess you already know, fights you can feel.** Chess movement is untouched. Only contact changes.
2. **Odds before commitment.** The same formula (70 + 5 × MOD) is printed on the board edge and drawn on screen. The computer has no hidden math.
3. **Every roll is a story.** Five outcomes; none is "nothing happened" without a consequence (Repelled earns Fate, Clash costs both, Riposte punishes, Cut makes a moment).
4. **Pieces become characters.** Hearts, stars, Legends, Field Names and the Chronicle make you care about one ashigaru.
5. **Short and tactile.** One action and at most one card per turn; combat resolves on the board in 0.9 s; no Continue button, ever.
6. **Table parity.** If a rule can't be done with a die and a token in five seconds, it isn't a rule.

**Audience.** (a) Chess.com players who want spice without losing chess; (b) Clash Royale players who want a 4-minute tactical hit with collection; (c) history lovers (the designer's "2B" segment) who want real people, not fantasy filler.

**Non-goals for v1.** Online multiplayer, monetisation, tokens/NFTs, real-time play, 10×10 boards, procedural campaign maps.

---

## 3. Battle Chess: complete rules

### 3.1 Rule tiers
One engine; the tier is a match setting. The box rulebook is written in the same three pages.

| Tier | Unlock (digital) | Adds |
|---|---|---|
| **1 · Clash** | tutorial | Items 1–10 below. No cards, no Spirit, no Support, no forts, no Fate. |
| **2 · Command** | after the tutorial (default until your first win) | Support ±2 · Forts · Spirit + the army's **starter deck** · Fate · Bishop Volley · Dusk scoring with forts and King wounds |
| **3 · Legends** | after your first win (then the default) | Faction traits (Ichigeki / Gajasena) · Commander Power · deck building from the 15-card pool · statuses (Stun, Pacified, Guard, Turncoat) |

**Tier 1, the 10 items** (each printed on a token or the board edge):
1. Chess moves. No check. Castle = King 2 squares toward an unmoved Rook, neither has moved, path empty (8×8 only). A pawn promotes when it arrives on the far rank.
2. Moving onto an enemy is an **Attack**: roll d20 + MOD.
3. MOD = your ATK + your ★ − their GRD (all printed on the tokens).
4. Natural 1 = **Riposte**: you lose 1♥.
5. Total ≤4 = **Repelled**: nothing happens.
6. Total 5–6 = **Clash**: both lose 1♥.
7. Total 7+ = **Hit**: they lose your STR in hearts. Natural 20 = **Heaven's Cut**: a non-King is slain; a King loses 2×STR.
8. 0♥ = removed. If the target dies and you survive, you move in; otherwise you stay.
9. A kill gives the killer +1★ (max 3). At 3★ the piece is a **Legend**: +1 max heart and heal 1.
10. **Rest** (instead of moving): one wounded piece heals 1♥. **Royal Armour**: a King who has never lost a heart cannot be reduced below 1♥ by one attack or effect; the first lost heart cracks it for good. **Win**: slay the King, or capture 10 WP (6×6: 7) — pawn 1, knight/bishop/rook 2, queen 3, +1 per star the victim carried. Dusk after round 24 (6×6: 16).

### 3.2 Boards and setup

**Board A · Field of Sekigahara, 8×8 (flagship)**
```
     a    b    c    d    e    f    g    h
 8 [ R ][ N ][ B ][ Q ][ K ][ B ][ N ][ R ]   Player 2 (top)
 7 [ P ][ P ][ P ][ P ][ P ][ P ][ P ][ P ]
 6 [   ][   ][   ][   ][   ][   ][   ][   ]
 5 [   ][   ][ F ][   ][   ][ F ][   ][   ]
 4 [   ][   ][ F ][   ][   ][ F ][   ][   ]
 3 [   ][   ][   ][   ][   ][   ][   ][   ]
 2 [ P ][ P ][ P ][ P ][ P ][ P ][ P ][ P ]
 1 [ R ][ N ][ B ][ Q ][ K ][ B ][ N ][ R ]   Player 1 (bottom)
```
Forts (F) c4, f4, c5, f5: Tokugawa *yagura* watchtowers / Maurya *durga* outposts. Pawn double-step from the start rank, castling allowed. WP target **10**, Dusk after round **24**.

**Board B · Dhauli Hill (Kalinga 261 BCE), 6×6 (on-ramp, blitz, campaign)**
```
     a    b    c    d    e    f
 6 [ R ][ N ][ K ][ Q ][ B ][ R ]   Player 2
 5 [ P ][ P ][ P ][ P ][ P ][ P ]
 4 [   ][   ][   ][   ][ F ][   ]
 3 [   ][ F ][   ][   ][   ][   ]
 2 [ P ][ P ][ P ][ P ][ P ][ P ]
 1 [ R ][ B ][ Q ][ K ][ N ][ R ]   Player 1
```
Point-symmetric (each side is the other rotated 180°). Forts **b3, e4**. No pawn double-step, no castling, no en passant. Each side: K, Q, R×2, B, N, 6 pawns = 12 pieces, 17 WP of material (v1.1 fix: was "11 pieces"). WP target **7**, Dusk after round **16**.

**Common:** the local player is always at the bottom. Player 1 is decided by coin flip (digital: seeded). Opponent is always the other army in v1. Player 1 starts with **1 Spirit**, Player 2 with **2**; each gains +1 at their first Dawn, so their first turns are played with 2 and 3.

**Pre-match (digital).** Quick Battle repeats the last settings in one tap. Custom: Opponent (Rookie / Veteran / Warlord / Hot-seat) · Field (Sekigahara 8×8 / Dhauli 6×6) · Army (Tokugawa / Maurya / Random) · Rules tier (Clash / Command / Legends) · Deck (starter or saved custom, Tier 3) · Dice (App / Table dice). First-ever defaults after the tutorial: Dhauli 6×6, Rookie, Command. After the player's second completed match the setup pre-selects Sekigahara 8×8 once, with the chip "Ready for the full field · 8×8".

### 3.3 Class stats

| Class | ♥ | STR | ATK | GRD | WP when captured | Special |
|---|---|---|---|---|---|---|
| Pawn | 1 | 1 | +0 | +0 | 1 | — |
| Knight | 2 (Maurya war elephant **3** with Gajasena, Tier 3) | 2 | +1 | +0 | 2 | jumps |
| Bishop (archer) | 2 | 1 | +1 | +0 | 2 | **Volley** (Tier 2): attacking from 2+ squares away, Riposte and Clash become Repelled, and that Repelled earns no Fate |
| Rook | 3 | 2 | +1 | +1 | 2 | — |
| Queen | 2 | 2 | +2 | +0 | 3 | — |
| King | 3 | 2 | +1 | +2 | — | **Royal Armour** |

Printed on each token rim as `♥3 ⚔2 +1/+2`. A promoted pawn becomes Queen class (WP 3) or Knight class (WP 2) by the player's choice, heals fully and keeps its stars; a Legend's +1 heart carries over.

### 3.4 Turn structure
**Dawn → Command → Action → End.**
1. **Dawn.** +1 Spirit (cap 6). Your own "until your next turn" effects expire.
2. **Command** (optional, Tier 2+). Play **at most one** card, *or* use your Commander Power (Tier 3). A Strike card is declared together with the Attack it modifies.
3. **Action** (exactly one): **Move** (a chess move to an empty square, incl. castling and promotion) · **Attack** (a chess-legal capture onto an enemy; see odds; roll) · **Rest** (one of your wounded pieces heals 1♥; nothing moves) · **Pass** (only if no legal Move or Attack exists). **The action ends your turn.**
4. **End.** Statuses on your pieces that blocked this turn clear. Refill your hand to 4 from the top of your deck. After Player 2's End, the round counter advances; after the last round, Dusk is scored.

A failed attack leaves the attacker on its square; only a kill moves it in (Miro storyboard #2's "you can still move" is replaced by the Fate token — a free move after a failed attack would make attacking risk-free again).

### 3.5 Movement details
- Pawn: 1 forward; 2 from the start rank on 8×8 if both squares are empty; attacks diagonally forward; no en passant.
- Knight L-jump; Bishop diagonal slide; Rook orthogonal slide; Queen both; King 1 square. Sliders stop at the first piece and may attack it.
- **Castling** (8×8): drag the King 2 squares toward an unmoved Rook; the King is unmoved; all squares between empty. The Rook jumps to the King's other side. No check condition exists. Selecting a Rook never opens a dialog.
- **Promotion**: on arrival at the far rank by move or kill. Inline two-button chip on the square (Queen default / Knight). The AI always takes Queen.
- Moving into danger is legal, including for the King (the UI warns, §6.4).
- A pushed piece (cards) never promotes and a pushed pawn counts as moved.

### 3.6 Combat: the Clash Roll

```
Roll 1 d20, add MOD.                              need 7+
  natural 1 .......... RIPOSTE    attacker loses 1 heart
  total 4 or less .... REPELLED   nothing; attacker earns 1 Fate (Tier 2; not from range)
  total 5–6 .......... CLASH      both lose 1 heart
  total 7 or more .... HIT        defender loses attacker's STR
  natural 20 ......... HEAVEN'S CUT  non-King defender slain; a King loses 2×STR
                                    (Tokugawa Ichigeki, Tier 3: a natural 19 also counts as 20)
Hit chance = 70% + 5% × MOD   (MOD clamped −5…+5, so 45%–95%)
```

**MOD** = attacker ATK + attacker ★ + Support (Tier 2, ±2) + Level edge (campaign only, ±2) + card / Fate bonuses − defender GRD − Fort (1 if the defender stands on a fort, Tier 2) − card penalties. The total is clamped to **−5…+5**. When the clamp bites, the UI shows a "capped" chip and greys out Fate.

**Support** = (your other pieces touching the target square) − (the defender's other pieces touching the target square), over all 8 neighbours, clamped ±2. Neither the attacker nor the target counts.

**Band strip by MOD** (printed on the board edge; also the on-screen d20 strip):

| MOD | −5 | −4 | −3 | −2 | −1 | 0 | +1 | +2 | +3 | +4 | +5 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Riposte (face 1) | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 |
| Repelled | 40 | 35 | 30 | 25 | 20 | 15 | 10 | 5 | 0 | 0 | 0 |
| Clash | 10 | 10 | 10 | 10 | 10 | 10 | 10 | 10 | 10 | 5 | 0 |
| Hit | 40 | 45 | 50 | 55 | 60 | 65 | 70 | 75 | 80 | 85 | 90 |
| Heaven's Cut (face 20) | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 | 5 |
| **Hit chance** | **45** | **50** | **55** | **60** | **65** | **70** | **75** | **80** | **85** | **90** | **95** |

With Ichigeki, move 5 points from Hit to Cut in every column (face 19).

**Hit chance at 0★, no Support, no forts:**

| Attacker ↓ / Defender → | Pawn | Knight | Bishop | Rook | Queen | King |
|---|---|---|---|---|---|---|
| Pawn | 70 | 70 | 70 | 65 | 70 | 60 |
| Knight / Bishop / Rook / King | 75 | 75 | 75 | 70 | 75 | 65 |
| Queen | 80 | 80 | 80 | 75 | 80 | 70 |

**Kill chance in one attack, full-HP defender, 0★** (Kill counts the Clash against a 1-heart target):

| Attacker ↓ / Defender → | Pawn ♥1 | Knight ♥2 | Bishop ♥2 | Rook ♥3 | Queen ♥2 | King ♥3 |
|---|---|---|---|---|---|---|
| Pawn (STR 1) | 80 | 5 | 5 | 5 | 5 | 0 |
| Bishop (STR 1) | 85 | 5 | 5 | 5 | 5 | 0 |
| Knight / Rook / King (STR 2) | 85 | 75 | 75 | 5 | 75 | 0 |
| Queen (STR 2) | 90 | 80 | 80 | 5 | 80 | 0 |

Reference-card rule of thumb: **"Kill = Hit chance if their hearts ≤ your STR; +Clash if they have 1 heart; otherwise only a natural 20."** The attacker bleeds (Riposte + Clash) 15% at MOD 0 — a 1-heart pawn attacker dies 15% of the time.

- **Bishop at range 2+ (Volley, Tier 2+):** remove the Clash column from Kill, and bleed is 0%. A ranged Bishop kills a pawn 75% (not 85%).
- **+1-damage Strikes:** with Samurai Hit (+1 damage) a 1-STR attacker kills a 2♥ target at its Hit chance; Kali Kill does the same against any non-King. A pawn kills a fresh Queen 5% of the time (10% for a Tokugawa pawn with Ichigeki), 70% with Samurai Hit or Kali Kill, and 85% with Kali Kill + Fate.

**Resolution order** (identical on screen and table):
1. Declare attacker → target; declare a Strike card (pay Spirit) and/or spend Fate (+3).
2. Count MOD, clamp. Show/print "need N+" and Kill %.
3. Roll. Read the band (face 1 and face 20/19 first, then the total).
4. Bishop at range 2+: Riposte/Clash → Repelled (no Fate).
5. Apply card outcome modifiers (e.g. Naginata Slice, Kali Kill, Samurai Hit).
6. Apply damage. Royal Armour and Last Stand protections apply.
7. Remove dead pieces; each owner gains Vengeance +1 Spirit per lost piece (cap 6); the capturer adds WP. **A piece destroyed by anything other than a combat blow** (card or effect damage: Chaṇḍāśoka self-wound, a push or blocked push, Teppō, Arrow Storm, Stampede splash, Kōan Gale, Iron Club, Kunitomo Volley, Sutemi's removal) **gives its WP (+★ it carried) to the other side; no star is awarded for it; Vengeance applies as normal.** A combat blow is the Hit, Cut, Clash or Riposte damage of an attack.
8. If the defender died and the attacker lives, the attacker moves in (Clash kills included); promotion if applicable.
9. Stars to killers, Legend check, Field Name for a pawn's first kill.
10. Fate: if the attack dealt 0 damage to the defender (Repelled or Riposte) and was not a ranged Volley, the attacker's side gains 1 Fate (max 2).
11. Post-combat card effects (push, splash, reposition). Then check the win.

**Simultaneous ends.** If a Clash kills both Kings, the **defender's** side wins. If both sides reach the WP target in one resolution, higher WP wins; tie → defender.

### 3.7 Hearts, healing, stars, Legends, names
- Hearts only; no hidden 1–99 HP. A wound is a red pip (screen) or an 8 mm red cube on the square's corner (table).
- Healing: **Rest** action (1♥), Rally cards, promotion (full), Legend (heal 1). No passive regeneration. Healing never restores Royal Armour.
- **Stars**: +1 to any piece that destroys an enemy piece with a combat blow (attacker, or a riposting/clashing defender; Kali Kill's destroy counts). Deaths from card or effect damage give no star (§3.6 step 7). Each ★ = +1 MOD on that piece's attacks. Cap 3★.
- **Legend** at 3★: +1 max heart, heal 1, gold rim with a dark halo and laurel mark, a battle-cry line.
- **Field Names**: a pawn's first kill reveals its name (shown in the log, on its token tooltip and in the Chronicle).
  - Tokugawa: Yoshida Hikozaemon, Tanaka Kyūzō, Satō Gonroku, Suzuki Heihachi, Watanabe Sōemon, Itō Kanbei, Yamamoto Genta, Nakamura Tōzō.
  - Maurya: Siha ("Lion"), Bhadra, Nāgadatta, Vīrasena, Mitra, Kumbha, Dhanañjaya, Gopāla.

### 3.8 Kings and winning
- **Royal Armour.** The King starts *armoured*. While armoured, no single attack or card effect can reduce him below 1♥. The first time he loses any heart, the armour **cracks** ("ARMOUR CRACKED" stamp; flip the King's armour marker) and never returns, even if healed to full.
- **Regicide**: the King reaches 0♥ → his army loses immediately.
- **WP target**: the first side whose captured pile totals ≥10 WP (6×6: 7) wins immediately. WP per captured piece: Pawn 1, Knight 2, Bishop 2, Rook 2, Queen or promoted Queen 3, promoted Knight 2, +1 per ★ it carried.
- **Dusk** (after round 24 on 8×8, 16 on 6×6 — i.e. after Player 2's turn in that round): Dusk score = captured WP + 1 per fort you occupy + 1 per heart the enemy King is missing (Tier 1: captured WP only). Higher wins. Tie → **King's Duel**: both players roll a d20 and add their King's ★; higher wins; re-roll ties.
- **Peril.** When an enemy piece can attack your King next turn, the King's rim pulses and a banner reads **"Shogun in peril · Elephant 65%"** / **"Samrāṭ in peril · Rider 65%"**. At the table, saying "Peril" is courtesy, not a rule.
- **Last Hour banner** (UI only): in the final 3 rounds before Dusk, "LAST HOUR · WP 6–5 · 3 rounds" sits under the opponent strip.
- **Surrender**: two taps (menu → Surrender), then one-tap rematch.

### 3.9 Spirit and the Battle Deck (Tier 2+)
- **Spirit** (Tokugawa *Ki* — a red flame; Maurya *Prāṇa* — a saffron lotus): P1 starts at 1, P2 at 2; **+1 at your Dawn**; **cap 6**; **Vengeance +1** each time one of your pieces is destroyed (cap still 6).
- **Deck**: 8 cards. Tier 2 uses the army's starter deck. Tier 3 builds 8 from your unlocked part of the 15-card pool (no duplicates; average cost must be 2.0–2.4; the editor warns outside that band and refuses above 2.75).
- **Cycle**: shuffle, draw 4. A played card goes face-down to the **bottom** of the deck. Refill to 4 at your End. The **top card of your deck is shown face-up as "Next"**.
- **One card per turn.** The Commander Power counts as that card.
- **Card types**: **Strike** (modifies the attack it is declared with; wasted if the attack can't be made — the UI only allows it with a target) · **Tactic** (immediate board effect) · **Spell** (lasting effect "until your next turn") · **Rally** (heal or guard).
- **Hard limits** (balance contract C5): no card deals more than 1 direct damage per target (Strikes may add +1 to their attack); no card affects more than 4 enemy pieces; no card destroys an armoured King; only Kali Kill converts a Hit into destruction. Commander Powers are once-per-match and exempt from the 4-piece limit (Dhamma Vijaya can Pacify every enemy touching the King).
- **Effect stacking**: all MOD sources add, then the sum clamps to ±5. The same Spell played again refreshes its duration, never stacks.
- Effect rolls ("11+ on a d20") are 50% unless the card adds to the die (Teppō Volley), and can't Riposte.
- **"On a Hit" includes a Heaven's Cut** for every card trigger (Samurai Hit, Garuda Kick, Kali Kill, Lotus Bash, Tsunami Blow, Elephant Stampede). A Cut already slays a non-King, so the extra damage matters only against a King (e.g. a Queen's Cut with Samurai Hit deals 5; Royal Armour still applies).

### 3.10 Cards: the two 15-card pools

**Tokugawa Shogunate — pool**

| # | Card | Cost | Type | Effect | History / art |
|---|---|---|---|---|---|
| T1 | **Katana Strike** | 1 | Strike | +2 MOD. | Designer skill. `jp-young-samurai` |
| T2 | **Kachidoki** | 1 | Strike | If this attack destroys the defender, gain 2 Spirit. | The victory shout *Ei! Ei! Ō!* (replaces Miro's "Banzai"). `jp-ashigaru` |
| T3 | **Naginata Slice** | 1 | Strike | +1 MOD. A Clash damages only the defender. | The onna-musha's polearm. `jp-queen` |
| T4 | **Samurai Hit** | 2 | Strike | On a Hit, +1 damage. | Designer skill. `jp-dark-samurai` |
| T5 | **Teppō Volley** | 2 | Tactic | Pick an enemy piece touching ≥1 of your Pawns. Roll d20 + the number of your Pawns touching it: 11+ deals 1 damage. | Nagashino 1575: ~3,000 arquebusiers behind palisades. `jp-ashigaru` |
| T6 | **Sekigahara Fog** | 2 | Spell | Until your next turn, enemy attacks against your pieces get −2 MOD. | Fog held the armies until ~8:00 on 21 Oct 1600. `jp-ronin-kenshin` |
| T7 | **Nagashino Stakes** | 2 | Spell | Until your next turn, enemy Knights attacking any of your pieces get −4 MOD. | Palisades against cavalry. `jp-fortress-general` |
| T8 | **Fushimi Last Stand** | 2 | Rally | Choose one of your non-King pieces. Until your next turn, the first time it would be destroyed it survives at 1♥. | Torii Mototada held Fushimi ~11 days, Aug–Sep 1600. `jp-fortress-general` |
| T9 | **Hatamoto Guard** | 2 | Rally | Your King gets +2 GRD until your next turn. | The shogun's bannermen. `jp-dark-samurai` |
| T10 | **Tea Ceremony** | 3 | Rally | Heal 1♥ on up to two of your pieces. | *Chanoyu* before battle. `jp-queen` |
| T11 | **Minamoto Strike** | 3 | Strike | Ignore the defender's GRD, Fort and negative Support. | Yoshitsune's cliff descent at Ichi-no-Tani, 1184. `jp-rider` |
| T12 | **Tsunami Blow** | 3 | Strike | Rook or Queen only. On a Hit, up to 3 other enemy pieces touching the target are each pushed 1 square directly away from it; a blocked piece takes 1 damage instead. | Designer skill. `jp-fortress-general` |
| T13 | **Kōan Gale** | 3 | Tactic | Push one enemy non-King piece within 2 squares of any of your pieces up to 2 squares toward its own home rank; if blocked it stops and takes 1 damage. | The *kamikaze* typhoon that wrecked Kublai Khan's fleet off Takashima, Imari Bay, 1281 (renamed from Miro's "Kamikaze Push"). `jp-archer` |
| T14 | **Iga Shinobi** | 3 | Tactic | Swap two of your non-King pieces within 3 squares of each other. A pawn may not be swapped onto either back rank. | Hattori Hanzō guided Ieyasu through Iga, 1582. `jp-ronin-kenshin` |
| T15 | **Arrow Storm** | 4 | Tactic | Choose a 2×2 block with at least one square within 2 squares of one of your Bishops. Roll d20 for each enemy piece in it: 11+ deals 1 damage. (No Bishop → can't be played.) | Designer's "arrow strikes". `jp-archer` |

**Starter "Eastern Army"** (avg 2.125): Katana Strike, Kachidoki, Samurai Hit, Teppō Volley, Sekigahara Fog, Fushimi Last Stand, Minamoto Strike, Arrow Storm.
**Renown unlock order** (7 locked): Lv1 Naginata Slice + Hatamoto Guard · Lv2 Nagashino Stakes + Tea Ceremony · Lv3 Tsunami Blow + Kōan Gale · Lv4 Iga Shinobi.

**Maurya Empire — pool**

| # | Card | Cost | Type | Effect | History / art |
|---|---|---|---|---|---|
| M1 | **Chaṇḍāśoka's Rage** | 1 | Strike | +3 MOD. If the defender isn't destroyed, the attacker loses 1♥. | Ashoka "the Fierce" before Kalinga (Miro's "Sikh Rage" re-homed). `in-king` |
| M2 | **Royal Road** | 1 | Tactic | One of your Pawns makes an extra non-attacking 1-square forward move now; it may not move onto the far rank. | The Uttarāpatha trunk road. `in-warrior` |
| M3 | **Kautilya's Spies** | 1 | Tactic | End every enemy Spell effect now in play. If there was none, gain 1 Spirit. | The *Arthashastra*'s spy service. `in-archer` |
| M4 | **Arjuna Spirit** | 2 | Strike | Bishop only. Roll 2 d20 and keep the higher. | Designer skill; Arjuna, archer of the Mahābhārata. `in-archer` |
| M5 | **Garuda Kick** | 2 | Strike | +1 MOD. A Knight attacker deals +1 damage on a Hit. | Designer skill. `in-elephant-rider` |
| M6 | **Lotus Bash** | 2 | Strike | Rook or King only. On a Hit that doesn't kill, push the defender 1 square directly away and **Stun** it (it can't move or attack on its owner's next turn). | Designer skill. `in-brute` |
| M7 | **Tiger Rage** | 2 | Strike | +2 MOD for each heart the attacker is missing (max +4). | Designer skill. `in-mace-warrior` |
| M8 | **Samsara Spin** | 2 | Strike | After the combat, if the attacker survives and didn't move in, move it to any empty adjacent square. | Designer skill. `in-spear-maiden` |
| M9 | **Lion Capital Banner** | 2 | Strike | +1 MOD. On a kill, the attacker gains +1 extra ★. | Sarnath Lion Capital, c. 250 BCE. `in-king` |
| M10 | **Strī Bodyguard** | 2 | Rally | Your King gets +2 GRD until your next turn and heals 1♥. | *Arthashastra* 1.21: armed women guard the king. `in-spear-maiden` |
| M11 | **Dhamma Shield** | 2 | Spell | Choose one of your pieces. Until your next turn, attacks against it get −3 MOD. | The edicts of non-violence. `in-queen` |
| M12 | **Guru's Blessing** | 3 | Rally | Heal 2♥ on one of your pieces. | Upagupta, Ashoka's teacher in the *Ashokavadana* (Miro's "Guru Attack" re-homed). `in-queen` |
| M13 | **Elephant Stampede** | 3 | Strike | Knight only. On a Hit, up to 2 other enemy pieces touching the target (your choice) take 1 damage, no roll. | Megasthenes credits 9,000 elephants. `in-elephant` |
| M14 | **Monsoon of Kalinga** | 3 | Spell | Until your next turn, enemy Bishops, Rooks and Queens move and attack at most 2 squares. | Designer's "move freeze"; the Daya in flood. `in-warrior` |
| M15 | **Kali Kill** | 4 | Strike | A Hit destroys the defender outright. Against a King it deals +1 damage instead (Royal Armour applies). | Designer skill; Kali, destroyer of the demon Raktabīja. `in-elephant` |

**Starter "Kalinga Host"** (avg 2.125): Chaṇḍāśoka's Rage, Royal Road, Arjuna Spirit, Garuda Kick, Strī Bodyguard, Dhamma Shield, Elephant Stampede, Kali Kill.
**Renown unlock order**: Lv1 Kautilya's Spies + Tiger Rage · Lv2 Lotus Bash + Lion Capital Banner · Lv3 Samsara Spin + Guru's Blessing · Lv4 Monsoon of Kalinga.

All 12 Miro skill names survive: Sikh Rage → Chaṇḍāśoka's Rage; Samsara Spin; Lotus Bash; Guru Attack → Guru's Blessing; Garuda Kick; Tiger Rage; Arjuna Spirit; Kali Kill; Samurai Hit; Tsunami Blow; Katana Strike; Kamikaze Push → Kōan Gale.

### 3.11 Commander Powers (Tier 3; cost 5 Spirit; once per match; counts as your card)
- **Tokugawa Ieyasu · "Kobayakawa Defects."** Take control of one enemy **Pawn** (any hearts) or **Knight/Bishop with exactly 1♥ left** that touches one of your pieces. It changes sides (a ⇄ Turncoat badge; at the table a Turncoat ring), keeps its hearts and stars, can't be used for your Action this turn, and a pawn now moves toward its new far rank. **A Turncoat pawn can't promote.** *At about noon on 21 Oct 1600, Kobayakawa Hideaki's ~15,000 men came down Mt. Matsuo onto Ōtani Yoshitsugu and broke the Western Army.*
- **Ashoka · "Dhamma Vijaya."** Heal 1♥ on up to 3 of your pieces. Every enemy piece touching your King is **Pacified** (it can't attack on its owner's next turn). *Rock Edict XIII: after Kalinga, Ashoka called conquest by dhamma the only true conquest.*

### 3.12 Faction traits (Tier 3, one per army)
| Tokugawa — lethal | Maurya — durable |
|---|---|
| **Ichigeki** ("one cut"): a natural 19 counts as a natural 20 (Heaven's Cut 10% instead of 5%). | **Gajasena** ("elephant host"): your Knights (war elephants) have 3♥ instead of 2. |

Tier-3 tuning knobs if army win rate leaves 47–53% at Tier 3 (in order; Tier-2 knobs are in §8.3 P2): (1) Ichigeki applies only to non-pawn attackers; (2) elephants 3♥ → 2♥ + GRD 1; (3) Ichigeki off against Knights.

### 3.13 Fate (Tier 2+)
When your attack deals no damage to the defender (Repelled or Riposte) and was not a ranged Volley, take 1 Fate (Tokugawa *omamori* charm / Maurya *karma* bead). Hold at most 2. Before any attack roll, spend 1 for **+3 MOD (+15%)**. The AI earns and spends Fate under identical rules. Fate bounds bad-luck streaks the same way on paper and on screen.

### 3.14 Rosters and the face registry
Rule: **a real named person never shares a render with another real named person, in any mode. Fictional rank-and-file (Field Names, Kanbei the Ear, Tetsubō Genba, Hioki Sakichi, Tsuda Hanbei) are class skins and always show a name plate. Class skins (unnamed units, titles) may reuse art.** 21 distinct renders exist; `jp-kabuto-warlord`, `jp-musashi-hideyoshi` and `in-bhairav` are byte-identical duplicates and are **never referenced**. Promoted pawns keep their own render with a crown class badge and gold ring (no art swap).

**Tokugawa Shogunate — "the Eastern Army of the 1600 campaign"** (rim crimson `#B3122E`, gold pin-line)

| Square | Class | Shown as | Kind | Token render | Codex hook |
|---|---|---|---|---|---|
| e1 | King | **Tokugawa Ieyasu** (1543–1616) | named | `units/jp-shogun-ieyasu.webp` (portrait `jp-ieyasu-alt.webp`) | "Won Sekigahara on 21 Oct 1600; shogun in 1603; died at Sunpu, 1616." |
| d1 | Queen | **Onna-musha of the East** | class (Codex page: Komatsuhime) | `units/jp-queen.webp` | "Komatsuhime (1573–1620) shut Numata Castle's gates on her own father-in-law when he joined the West." |
| b1 | Knight | **Ii Naomasa**, "the Red Devil" (1561–1602) | named | `units/jp-rider.webp` | "His red-armoured unit opened the battle; he died in 1602 of a bullet wound from the Shimazu pursuit." |
| g1 | Knight | **Honda Tadakatsu** (1548–1610) | named | `units/jp-cavalry-shingen.webp` | "Said to have fought 57 battles without a wound; spear *Tonbokiri*." |
| c1, f1 | Bishop | **Yumi-gumi** (bow company) | class (Codex: Honda Masanobu, Hattori Masanari the younger) | `units/jp-archer.webp` (f1 mirrored) | "Ieyasu's falconer-strategist Honda Masanobu marched with Hidetada and missed the battle." |
| a1, h1 | Rook | **Castellan of Fushimi / Castellan of Edo** | title | `units/jp-fortress-general.webp` (h1 mirrored) | "Torii Mototada held Fushimi ~11 days against ~40,000 and died there, buying Ieyasu time." |
| a2–h2 | Pawn | **Ashigaru** (Field Name on first kill) | class | `units/jp-ashigaru.webp` | "Massed pike and arquebus foot." |

**Maurya Empire — "the Host of Magadha, Kalinga c. 261 BCE"** (rim saffron `#F29F05`, teal pin-line; the three generations ride together by design and the token cards show their dates)

| Square | Class | Shown as | Kind | Token render | Codex hook |
|---|---|---|---|---|---|
| e8 | King | **Ashoka** as *Chaṇḍāśoka* (r. c. 268–232 BCE) | named | `units/in-king.webp` | "Rock Edict XIII: 100,000 slain and 150,000 deported in Kalinga — and his remorse." |
| d8 | Queen | **Asandhimitra** | named | `units/in-queen.webp` | "Ashoka's chief queen in the Pali chronicles." |
| b8 | Knight | **Chandragupta Maurya** (r. c. 322–297 BCE) | named | `units/in-elephant.webp` | "Founder; gave Seleucus I 500 war elephants c. 303 BCE." |
| g8 | Knight | **Bindusara Amitraghāta** (r. c. 297–273 BCE) | named | `units/in-elephant-rider.webp` | "'Slayer of Foes'; Ashoka's father." |
| c8, f8 | Bishop | **Dhanvin** (archers) | class (Codex: Rādhagupta, Tushaspa) | `units/in-archer.webp` | "Megasthenes: bows as tall as a man." |
| a8, h8 | Rook | **Warden of Pataliputra / Warden of Ujjayinī** | title | `units/in-brute.webp` | "Pataliputra: a timber wall with 570 towers and 64 gates (Megasthenes)." |
| a7–h7 | Pawn | **Padāti** (infantry; Field Name on first kill) | class | `units/in-warrior.webp` (alt skin `in-mace-warrior.webp`) | "Broad swords and bamboo bows." |

On 6×6 each army fields its King, Queen, both Rook titles, one Bishop unit, its first Knight (Ii Naomasa / Chandragupta) and 6 pawns.

**Flat icons** (`assets/flat/*`, 192 px) are **class icons** in Battle Chess (log, captured tray, card corners), never a person's face.

### 3.15 AI opponents (all unlocked from the first launch)
Every level evaluates exact outcome distributions from the same `odds()` the UI shows. No cheating: the AI uses the same dice stream, Spirit and Fate rules, and its odds chip is shown for 300 ms before each of its rolls.

| Level | Name (T / M) | Search | Cards | Noise | Budget |
|---|---|---|---|---|---|
| **Rookie** | Ashigaru / Padāti | 1-ply expected value | plays a random affordable card on 35% of turns; never uses the Commander Power | softmax over actions at temperature 1.5 pawn-units; never attacks below 45% except the King | < 30 ms |
| **Veteran** | Samurai / Senāpati | 1-ply EV − 0.8 × the opponent's best single-reply EV | card heuristics (`aiScore` per card); Fate when it lifts kill chance on a target worth ≥3 or the King; Commander when its value ≥ 4 | best action 85%, second-best 15% | < 80 ms |
| **Warlord** | Shogun / Samrāṭ | depth-2 expectimax (its action → chance → your best reply → chance → eval), beam 12 own × 8 replies | full card and Commander enumeration in the beam | ε = 0.05 seeded tie-break | 250 ms hard cap, falls back to 1-ply best |

All levels take a ≥350 ms visible "thinking" beat; the board is input-locked during the AI turn. Optional "Training wheels" (Rookie only, Settings): the Rookie stops playing cards while the human trails by ≥4 WP.

### 3.16 Hot-seat, real dice and undo
- **Pass mode** (hot-seat): when a turn ends, a curtain in the next army's colours ("PASS TO THE MAURYA COMMANDER · hold to reveal", 400 ms hold) hides hands; the board flips so the active player is at the bottom.
- **Table dice**: the app asks "Roll your d20" and shows a 1–20 keypad coloured by band; the log marks the roll "table die". Works in matches and campaign checks.
- **Undo** (vs AI and hot-seat): ↶ reverts your last action and the AI reply that followed, **only if no die was rolled by either side since your last action began**. Otherwise the toast "Rolls are final" appears.

### 3.17 The Chronicle
The engine logs beats: Cuts, Field Names earned, Legends made, Last Stands, Turncoats, the King's first wound ("armour cracked"), comebacks (winning after trailing by ≥4 WP). The results screen composes 3–5 lines from templates with real names, squares and rounds:
> *Round 6, e5: the ashigaru Yoshida Hikozaemon earned his name. Round 14: Honda Tadakatsu cracked Ashoka's armour at e7. Round 17: a padāti turned his coat at noon, as men did on Mt. Matsuo.*

A "Copy" button puts the text on the clipboard. At the table: a Chronicle pad with tick boxes.

### 3.18 Worked examples (each about 5 seconds of head math)
1. **Tier 1.** A Tokugawa ashigaru (0★) attacks a Maurya padāti. MOD = 0 + 0 − 0 = 0 → need 7+. Kill 80% (Hit 70 + Clash 10). Roll 9 → Hit. The padāti dies; the ashigaru moves in, gains ★1 and the Field Name "Yoshida Hikozaemon".
2. **Tier 2.** Chandragupta (Knight, ATK +1) attacks a Tokugawa Castellan (Rook, GRD +1) standing on fort c4; one more Maurya piece touches c4, none of the Rook's friends do. MOD = 1 + 0 + 1 (Support) − 1 − 1 (Fort) = 0 → need 7+, Hit 70%, Kill 5% (3♥ Rook). Roll 6 → Clash: elephant ♥2→1, Rook ♥3→2.
3. **Royal Armour.** Ii Naomasa (Knight) attacks an armoured Ashoka (♥3, GRD +2): MOD −1 → need 8+, Hit 65%, Kill 0%. Natural 20 → Cut: 4 damage, but armour leaves Ashoka at ♥1 and cracks. Next blow can kill.
4. **Tier 3.** A Tokugawa pawn attacks a Maurya war elephant (♥3 with Gajasena): MOD 0, Kill 10% (faces 19–20 with Ichigeki). Roll 19 → Heaven's Cut, elephant slain.

---

## 4. Campaign: "The Timuraji Chronicles"

### 4.1 Frame
Each region is one **Board**: a five-day war at a hinge of history, played as a boxed tabletop map, standalone. The connecting myth (always labelled as myth in the Codex):
> "They say the first chaturanga set was carved after a war so terrible the victor wept. One piece, an ivory elephant, was never found. Storytellers claim it surfaces wherever a single field decides a century: on the Daya river, on the Fuwa road, in the mangroves of Bacalar. Whoever holds it at sunset writes the chronicle."

Codex note: chaturanga is attested in Gupta-era India (~6th century CE), later than Ashoka; the Chronicle tells the legend as a storyteller's tale. Finding the elephant (the *Timuraji*) once per region unlocks the next region's second hero. Recruits are called **raji** in UI copy ("Hire a raji").

**Tone.** *Shōgun* (2024) meets *Red Dead*: grounded, dry, specific, gallows humour from small people between giants. Magic is period folk belief made playable (yamabushi charms, shrine blessings, a dancer holding a room). No fireballs.

| Region | Status |
|---|---|
| 1 · **Five Days to Sekigahara** — Mino Province, Keichō 5, 9th month, 11th–15th day (17–21 Oct 1600) | **Build (Lite scope, §4.25)** |
| 2 · The Board of the Elephant — Kalinga, 261 BCE | Coming soon (art-complete; content not written) |
| 3 · The Board of the Jaguar — Yucatán, 2069 ("Prophet Jaguar") | Coming soon (needs ~12 new renders) |

### 4.2 Historical spine of Region 1 (real; drives timing and dialogue)
- **29 Sep 1600 (Keichō 5/8/23):** Gifu Castle falls to the Eastern vanguard in one day; its scattered garrison feeds the Ibuki bandits.
- **17–19 Oct (9/11–13):** the Eastern vanguard (Fukushima Masanori, Ii Naomasa, Kuroda Nagamasa) waits at Akasaka; Ishida Mitsunari holds Ōgaki Castle; Itō Morimasa holds the Matsuo-yama fort for the West.
- **20 Oct (9/14):** Tokugawa Ieyasu reaches Okayama hill at Akasaka. Kobayakawa Hideaki pushes Itō out of the Matsuo fort. Kuroda Nagamasa and Asano Yukinaga promise Hideaki "two provinces in the Kamigata"; the West had offered him the regency until Toyotomi Hideyori turned fifteen. **Battle of the Kuise River:** Shima Sakon ambushes the Eastern vanguard and wins. That night, in rain, the Western army marches from Ōgaki to Sekigahara.
- **21 Oct (9/15):** fog until about the Hour of the Dragon. Ii Naomasa opens the battle. Around noon Kobayakawa attacks Ōtani Yoshitsugu (the tradition that Ieyasu's arquebusiers fired on Mt. Matsuo to force him is doubted by modern historians; the Codex says so). Wakisaka, Kutsuki, Ogawa and Akaza defect with him. Ōtani commits seppuku. Shimazu Yoshihiro cuts his way out. Mōri Hidemoto on Mt. Nangū never moves because Kikkawa Hiroie blocks him.
- **6 Nov 1600 (10/1):** Ishida, captured at Furuhashi, is executed at Rokujō-gawara in Kyoto.
- **Pacing liberty (stated in the Codex):** the Matsuo fort seizure (9/14) is moved to Day 3 (9/13).

### 4.3 Time
- 5 **Days**. Days 1–4 have 8 **turns**, named for the period's two-hour animal hours: **Hare (5–7), Dragon, Snake, Horse (11–13), Sheep, Monkey, Rooster, Dog (19–21)**. After the Dog comes an automatic **Night**.
- **Night 4** contains mission M5: 3 night turns before dawn.
- **Day 5** has 3 playable turns (Hare, Dragon, Snake). When the Snake turn ends, the **Hour of the Horse** strikes and the finale fires wherever the hero stands.
- Turns, not seconds. The phone shows a 12-segment Hour ring; the table uses a Day/Hour track.

| Day | Date | Main mission | Dawn changes |
|---|---|---|---|
| 1 | 17 Oct 1600 | M1 A Ronin's Price | baseline |
| 2 | 18 Oct | M2 Two Letters | patrol Aoi-2 appears; Matsuo Scale beam shown |
| 3 | 19 Oct | M3 The Fort on Matsuo | Kobayakawa at B8; Charcoal Huts squatted by bandits |
| 4 | 20 Oct | M4 Rain on the Kuise; M5 The Night March (Night 4) | Ieyasu arrives at H4 at the Horse; **rain**: open-tile checks −1, Sneak +1 |
| 5 | 21 Oct | M6 Hour of the Horse | **fog** Hare–Dragon: Sneak +3, Investigate −2; Battle Line live; West HQ moves to B3 |

### 4.4 The map: 8 columns × 10 rows
Columns **A–H** west → east, rows **1–10** north → south (portrait). Not to scale: a game-board compression of the Sekigahara–Ōgaki corridor.

| | A | B | C | D | E | F | G | H |
|---|---|---|---|---|---|---|---|---|
| **1** | M | ★ Ibuki Nobushi Den | M | ★ North Gate | F | F | M | M |
| **2** | M | F | ★ Mogusa Herb Terraces | R | F | ★ Charcoal-Burners' Huts | F | M |
| **3** | F | ★ Mt. Sasao Palisade | P | ★ Maruyama Signal Hill | ★ Kunitomo Gun-Peddlers | P | P | F |
| **4** | F | P | ★ Shimazu Camp | P | P | ★ Momokubari "Peach" Hill | P | ★ Okayama Hill, Akasaka |
| **5** | ★ West Gate | ★ Fuwa Barrier Ruins | R | ★ Sekigahara Post Town | R | ★ Tarui Post Station | R | R |
| **6** | F | ★ Ōtani's Earthworks | ★ Kozeki Village | P | P | ★ Nangū Taisha Shrine | F | W |
| **7** | ★ Yamanaka Village | P | P | ★ Enkō-ji Ruins | P | F | ★ Mt. Nangū | W |
| **8** | M | ★ Mt. Matsuo Fort | M (sentry) | P | P | F | ★ Kuise Ford | W |
| **9** | M | M (sentry) | ★ Hiraoka's Camp | R | P | P | W | ★ Ōgaki Castle |
| **10** | M | F | F | ★ South Gate | P | F | W | W |

**25 locations.** Ōgaki (H9) is ringed by river; its only entry is diagonally from Kuise Ford (G8).

| Code | Terrain | Step cost | Effect |
|---|---|---|---|
| R | Road (Nakasendō, Hokkoku Kaidō, Ise Kaidō) | 1 | road bonus |
| P | Paddy (October stubble, drying racks) | 1 | — |
| F | Forest (cedar, bamboo) | 2 | Sneak and Flee +2; a hunter must end adjacent to see you |
| M | Mountain | 2 | Sneak and Flee +3; as forest for sight |
| W | Kuise river | impassable | cross only via G8 |
| ★ | Location | 1 | counts as road for the road bonus; opens the location sheet |

**Hero movement** (Chebyshev steps, like a chess king): **2 steps** per turn. **+1** if every step this turn is on R or ★ tiles. **+1** with a horse. Maximum 4 (5 on a turn whose path crosses G8 while you own Kuise Ford). Forest/mountain steps cost 2.
**Auto-travel**: tapping a tile beyond reach plans the cheapest path; the hero walks it turn by turn (each turn = MOVE + WORLD, no action) and stops at the first encounter, ❓ marker, location, or hunter that can see him.
**Fog of the map**: location tiles show only their icon until the hero first stands adjacent; then name, owner and services flip face-up. D5 and its neighbours start revealed.
**Start**: hero on D5, Day 1, Hour of the Hare.

### 4.5 Every location
A **district** can be owned by the player (§4.12). A **sanctuary** forbids Fight on its tile and hunters cannot enter it. A **hideout** gives −1 Heat when you end a turn there.

| Tile | Location | Day-1 owner | The sentence | Services (v1) |
|---|---|---|---|---|
| B1 | **Ibuki Nobushi Den** | Bandits | Tetsubō Genba's men sleep in the mugwort caves above the tree line under a stolen Oda banner, counting other people's armour. | Entering starts the **Den boss** skirmish (Genba). Once he is beaten the Den is empty. |
| D1 | **North Gate (Hokkoku Kaidō)** | West | A Western toll-post on the road to Ōmi, where rice carts heading for Ishida's men are weighed and taxed twice. | Exit (2 turns, Heat → 0). Checkpoint: West ≥ +1, or pay 2 (3 at Heat ≥ 2), or a forged pass at Heat ≤ 2, or Sneak DC 14. |
| C2 | **Mogusa Herb Terraces** | district | Ibuki's mountain ascetics dry mugwort on bamboo frames and sell moxa that the whole Nakasendō swears by. | Moxa 2. **Ibuki Fog** stratagem 4 (once per Day). J1 forage (Investigate DC 10). |
| F2 | **Charcoal-Burners' Huts** | district | Three kilns smoke day and night in a clearing; nobody counts how many people sleep in the third hut. | Hideout. Guide 1 (next turn forest costs 1). Take: Bribe 4, or (from Day 3) beat the squatters. J3 / J11 pickups. |
| B3 | **Mt. Sasao Palisade** | West | Shima Sakon's double palisade of chestnut stakes, with Ishida's banner 大一大万大吉 ("one for all, all for one") over the gate. | Shima Sakon (M2 West letter). West HQ from Night 4. |
| D3 | **Maruyama Signal Hill** | East | Kuroda Nagamasa's camp on a bald knoll, dry pine stacked beside a beacon pit for the signal that will start the battle. | Kuroda (M2 East letter). Takenaka Shigekado, lord of Bodaiyama camped with Kuroda, has his quartermaster sell arquebus shot 1. J11. |
| E3 | **Kunitomo Gun-Peddlers** | district | Two Ōmi gunsmiths have parked twenty wrapped *tanegashima* in an ox-cart and are selling to whichever army pays first. | Arquebus 8 (4 if owned). Take: pay a 5-silver retainer. |
| C4 | **Shimazu Camp** | West (aloof) | 1,500 Satsuma men in black lacquer refuse to share a fire with anyone; they say Ishida left them behind at Sunomata and brushed off their lord's night-attack plan at Ōgaki. | Talk and Investigate only (Steal, Intimidate, Fight disabled). Investigate DC 12 → intel *Shimazu will not march* (+1 TONGUE vs West NPCs for the rest of the Day). |
| F4 | **Momokubari "Peach" Hill** | neutral → East (Day 5) | A hilltop shrine where, legend says, Prince Ōama handed peaches to his soldiers in 672 before winning the Jinshin War; peach stones still crunch underfoot. | Days 1–4: Investigate DC 12, once per region → +1 Inspiration; natural 20 → **Peach of Momokubari** stratagem. Day 5: Ieyasu's battle camp. |
| H4 | **Okayama Hill, Akasaka** | East HQ | A low hill bristling with hollyhock-crest banners, where Ii Naomasa's Red Devils polish their scarlet armour and wait for their master. | Ii Naomasa (M4). Ieyasu from Day 4, Horse. Ōshima Mitsuyoshi (J2). |
| A5 | **West Gate (Nakasendō to Ōmi)** | exit | Beyond the cedar arch the road climbs to Ōmi; refugees with roof beams on their backs walk out faster than soldiers walk in. | Exit (2 turns, Heat → 0). Refugee fire: heal 1 Wound, free, once per Day. |
| B5 | **Fuwa Barrier Ruins** | West checkpoint | The stone footings of the 673 CE Fuwa checkpoint, now a Western roadblock where a bored sergeant checks passes by holding them upside down. | Checkpoint (as D1). **Timuraji** hidden: Investigate DC 15 from Day 3. |
| D5 | **Sekigahara Post Town** | contested | Forty houses where three roads meet; every inn room has a different army's spy in it and the same fleas. | **Fuwa-ya Inn**: Rest (heal all, 2; 1 if owned; uses the action), Rumours (1 silver each, free if owned; 2 per Day; Investigate DC 8; a failed rumour roll does not block the second), Change clothes (−1 Heat, 2). **Market**: sake 1, moxa 3, smoke ball 2, straw hat 2, forged pass 3, horse 6. Recruit Ashigaru 2. M1 giver O-Tsuru. |
| F5 | **Tarui Post Station** | district | The Nakasendō's busiest station, its stables full of requisitioned horses and its headman taking bribes from both armies in alternate weeks. | Ashigaru 2 (1 if owned). Hired rider or archer 5 (max 1 per Day). Steal a horse DC 13 (+1 Heat; East −1 if it fails). Take: Talk Gonbei DC 14, Bribe 6, or East ≥ +2. J3 giver; J7 (Okuni). |
| B6 | **Ōtani's Earthworks** | West | Ōtani Yoshitsugu, hooded and nearly blind, has his men dig trenches facing *south*, toward his own ally on Mt. Matsuo. | Ōtani (M5 West). Picket for M5. |
| C6 | **Kozeki Village** | district | Headman Yohei's hamlet, its rice half-cut, the other half flattened by the hooves of men who will not pay for it. | Take: Talk Yohei DC 13 or Bribe 4. |
| F6 | **Nangū Taisha Shrine** | sanctuary | Mino's first shrine, red-lacquered at the foot of Mt. Nangū; its priests sell blessings to both armies and bury the dead of both. | Pray: heal all, 3 (free once per region). **Nangū Blessing** stratagem 3. Respawn point. J1 giver Priest Kiyonari. |
| A7 | **Yamanaka Village** | district | A ridge hamlet of twelve households pressed between Ōtani's trenches and Kobayakawa's mountain, where the women have already buried the family silver. | Take: J7 (Musashi) or Talk DC 12. Perk: hidden path into B8 with no sentry check. |
| D7 | **Enkō-ji Ruins** (fictional) | sanctuary · hideout | A Jōdo temple burned in the 1570s; its roofless hall shelters deserters who pray in whispers and sleep in shifts. | Hideout. Respawn point. J4. |
| G7 | **Mt. Nangū** | West (idle) | Mōri Hidemoto's 15,000 men sit on the mountain with their spears grounded, because Kikkawa Hiroie stands between them and the war. | Talk/Investigate only. Investigate DC 15 → intel *Kikkawa's pact* (+1 to the Tent Check for the East). |
| B8 | **Mt. Matsuo Fort** | West (Itō) → Matsuo after M3 | The best-sited fort in the valley, built by the West for its own reserve and now full of an 18-year-old lord's 15,000 men and his indecision. | Kobayakawa from Day 3. M3, M5, M6. Entering without an audience pass (or the Yamanaka path): **Sentry** encounter. |
| C9 | **Hiraoka's Camp** | Matsuo | Hiraoka Yorikatsu's outer camp at the foot of Matsuo, where he does Kobayakawa's sums, writes Kobayakawa's letters and drinks Kobayakawa's sake. | Audience pass: Talk DC 12 or Bribe 3. Investigate DC 14 → intel *Matsuo sentry rota* (Sneak −3 DC at B8). |
| G8 | **Kuise Ford** | district | Waist-deep water over gravel, with a ferryman named Sukezō who charges 1 mon to the living and nothing to the drowned. | M4 battlefield. Take: M4 (either side). Perk: +1 step (max 5) on any turn whose path crosses it. |
| H9 | **Ōgaki Castle** | West HQ | Ishida Mitsunari's borrowed castle: a moat, a tower and a war council arguing in a room too small for it. | Ishida (Days 1–4). After Night 4: Fukuhara Nagataka's garrison only. |
| D10 | **South Gate (Makita road to Ise)** | exit | A narrow track south over the hills to Ise; on 21 October 1600 the Shimazu will cut their way down it. | Exit (2 turns, Heat → 0). |

Leaving by an exit costs 2 full turns (off the board one turn, re-enter at any exit the next) and sets Heat to 0.

### 4.6 Factions and leaders
Standing with the hero runs **−3…+3** for **East, West, Matsuo** (start 0 unless the hero sheet says otherwise). **+2** = trusted (free checkpoints, −1 silver at their shops, their Night drift protection, §4.17). **−2** = enemy (patrols attack on sight with no Talk option; HQ closed). **−3** with East or West = bounty (Heat can't drop below 2). The **Ibuki bandits are always hostile** in v1. Standing bars appear only once a Standing first changes.

**Definitions the engine uses:** an **army** is East, West or Matsuo. **Army-owned** = a tile whose owner is `east`, `west` or `matsuo` (its shops and services are "army-owned" for Standing discounts and Heat 2/4 responses). **HQ closed** = on that faction's HQ tile no NPC dialogue, mission step or service is offered (the hero may still pass through).

**EAST — Tokugawa coalition** (rim gold `#D4A017`, crest 葵 hollyhock)
- **Tokugawa Ieyasu**, 57 (token `jp-shogun-ieyasu`, portrait `jp-ieyasu-alt`): off-map at Gifu until Day 4, Horse. Tic: patience.
- **Ii Naomasa**, 39, "the Red Devil" (`jp-rider`): at Okayama. Tic: never sits.
- **Kuroda Nagamasa**, 32, the defection broker (flat `jp-shogun-alt`): at Maruyama. Tic: his father.
- **Okudaira Sadaharu**, Ieyasu's liaison to Kobayakawa (name only; M5).
- **Takenaka Shigekado**, lord of Bodaiyama and son of Takenaka Hanbei, camped with Kuroda at Maruyama (D3): his quartermaster's stall sells arquebus shot; J11 giver.
- Goal: turn Kobayakawa before the battle and win in one day. Map behaviour: "strategic" — patrols **Aoi-1** (Day 1+) and **Aoi-2** (Day 2+) offer Talk before Fight even at Heat 3.

**WEST — Ishida Mitsunari's coalition** (rim blue `#2F6FD6`, crest 大)
- **Ishida Mitsunari**, 40, "Jibu-no-shō" (`jp-king`, the oni-masked warlord): Ōgaki until Night 4, then Sasao. Tic: corrects numbers.
- **Shima Sakon** (`jp-dark-samurai`): Ishida paid him half his own 40,000-koku stipend. Tic: weighs everything.
- **Ōtani Yoshitsugu** (flat `jp-bishop`): hooded, ill, nearly blind, Ishida's only true friend. Tic: cannot see you.
- Goal: hold the coalition together for one more day. Map behaviour: "brittle" — patrols **Daiichi-1**, **Daiichi-2** demand passes and attack on a failed check; checkpoints at B5 and D1.

**MATSUO — Kobayakawa Hideaki's camp** (rim violet `#8E44AD`, chevron crest)
- **Kobayakawa Hideaki**, 18 (`jp-young-samurai`): Hideyoshi's wife Nene's nephew, raised as Hideyoshi's adopted son, given away to the Kobayakawa house after Hideyori's birth. Tic: interrupts himself.
- **Hiraoka Yorikatsu** (flat `jp-king`, violet rim): pro-East, does the sums. Tic: abacus.
- Goal: come out alive, rich and on the winning side. Map behaviour: static; two sentries (C8, B9) guard B8.
- The **Matsuo Scale** (−5 West … +5 East) starts at **0** (§4.17).

**IBUKI NOBUSHI — the bandits of Mt. Ibuki** (rim ash-green `#5A7D5A`, crossed-clubs crest)
- **Tetsubō Genba** (fictional; `jp-ashigaru` with green rim and name plate): an ex-ashigaru captain of the Gifu garrison. "Gifu fell in a day and my lord forgot my name in two." *Ochimusha-gari* — hunting fleeing samurai for armour and heads — was a real and expected part of every battle. Tic: ledger.
- **O-Kiku of the Crows** (fictional; flat `jp-pawn`): his scout.
- Map behaviour: no patrols; one **raid** each Night (d8, §4.12); scripted roadblock on D2 in M1.

**Commons NPCs** (no Standing): **O-Tsuru**, widow-owner of the Fuwa-ya (flat `jp-queen`; tic: counts cups) · **Headman Gonbei** of Tarui · **Headman Yohei** of Kozeki · **Priest Kiyonari** of Nangū Taisha · **Sukezō** the ferryman · the **Enkō-ji refugees** (J4 giver, D7).

**Portraits for unnamed or art-less speakers** (every encounter card has one): army NPCs (Takenaka, Itō, Okudaira, the M2 runner, sergeants, the Hunter, the Elite captain, the Ōtani picket) use the `jp-ashigaru` class skin with their faction rim and a name plate; commoners (Gonbei, Yohei, Kiyonari, Sukezō, the refugees) get an ink-monogram disc (first kana or initial on `--paper`). Never use a named face (`jp-rider` = Ii, `jp-cavalry-shingen` = Honda, flat `jp-pawn` = O-Kiku) as a default.

### 4.7 The hero
Pick one of two real people. The one you don't pick becomes the Legendary Queen recruit (J7).

| | **Miyamoto Musashi** (`jp-ronin-kenshin`) | **Izumo no Okuni** (`jp-queen`) |
|---|---|---|
| Who | 16, unkempt, already a killer; tradition puts him on the Western side at Sekigahara; he wrote that he won his first duel at 13 against Arima Kihei. | A shrine dancer from Izumo touring with a troupe of six; in 1603 she will invent kabuki on the dry bed of Kyoto's Kamo river. |
| STEEL / SHADOW / TONGUE / EYE | **+3** / +1 / −1 / +2 | 0 / **+2** / **+3** / 0 |
| Wounds | 4 | 3 |
| Start | 5 silver, 1 Inspiration, West +1 (served as an ashigaru under Ukita) | 8 silver, 2 Inspiration |
| Map skill (once per Day) | **I Do Not Bargain**: turn a failed Intimidate into a success; Heat +1. | **The Whole Room Watches**: one Talk with advantage (roll 2 d20, keep the higher). |
| Skirmish skill (once per skirmish) | **Niten**: after Musashi destroys a piece, he may attack again immediately. | **Kabuki Swap**: as her action, swap places with any friendly piece within 2 squares. |
| Skirmish piece | King stats (♥3, STR 2, ATK +1, GRD +2, Royal Armour); level 1 + ⌊STEEL÷2⌋ = **L2** | King stats; level **L1** |

- Stats are modifiers (−1…+5). +1 stat point after M2 and after M4 (cap +5).
- **Wounds** (hero HP): lose 1 for a failed check with a Wound consequence, a lost skirmish, or a natural 1 on Intimidate/Steal. 0 Wounds = **Fallen** (§4.22). Heal: inn (all), shrine (all), Moxa (1), refugee fire (1, once per Day), and Night heals 1 if you end the Dog turn on an owned district or a sanctuary.
- **Inspiration** (0–3): spend 1 to reroll any d20 the hero rolls (map or skirmish). Gain from: the peach omen, ✦ choices, every natural 20.
- **Inventory**: 6 slots.

| Item | Price / source | Effect |
|---|---|---|
| Moxa bundle | 2 (C2), 3 (market) | heal 1 Wound, any time outside a skirmish |
| Sake jar | 1 | +2 to one Talk with ashigaru, villagers or ferrymen; consumed |
| Straw hat & patched haori | 2 | −1 Heat; consumed |
| Smoke ball | 2 | auto-succeed one Flee; consumed |
| Forged travel pass | 3 | auto-pass one checkpoint or patrol at Heat ≤ 2; consumed |
| Horse | 6, or steal at Tarui DC 13, or J3 | +1 step per turn; lost if the hero Falls |
| Arquebus | 8 (4 with Kunitomo owned) | Map: Intimidate +2. Skirmish: once per skirmish, as the hero's action, shoot one enemy in a straight line ≤3 squares: an attack at +2 MOD where Riposte and Clash become Repelled; the hero doesn't move. 1 shot included; extra shot 1 at D3. |

Intel cards and letters take no slot: *Terms on the table*, *Kikkawa's pact*, *Shimazu will not march*, *Matsuo sentry rota*, Kuroda's letter, Sakon's letter, the Timuraji.

### 4.8 Checks and verbs
**Check = d20 + stat + modifiers ≥ DC.** DC 8 easy · 12 standard · 15 hard · 18 heroic. Natural 20 always succeeds (+1 Inspiration and the option's crit line); natural 1 always fails (+1 Heat and the fumble line). Shown as **"Talk · DC 12 · TONGUE +3 · need 9+ · 60%"**, where % = (21 − need) ÷ 20, clamped 5–95.

Modifiers (always printed on the option): Standing with the NPC's faction adds to Talk and Bribe (−3…+3); **Heat adds to the DC** of every Talk, Intimidate and Sneak with army NPCs (+1 per level); terrain (forest +2, mountain +3 to Sneak/Flee); rain (Day 4: Sneak +1, other open-tile checks −1); fog (Day 5 Hare–Dragon: Sneak +3, Investigate −2); items (sake +2, arquebus +2 Intimidate); intel cards as named (−2/−3 DC).

| Verb | Roll | Typical success | On failure |
|---|---|---|---|
| **Talk** | d20 + TONGUE | pass, job, Standing or Scale change | refused; +1 Heat if you lied to an army officer |
| **Intimidate** | d20 + STEEL | fast success; that faction −1 | Heat +1; becomes a Fight |
| **Bribe** | pay the price | sure success at full price, or pay half and roll Talk DC 12 | the half is lost |
| **Steal** | d20 + SHADOW | item, silver or intel | Heat +1; owner's Standing −1; Fight or Flee |
| **Sneak** | d20 + SHADOW | enter/leave a guarded tile, skip an encounter | spotted: the encounter happens at +2 DC |
| **Investigate** | d20 + EYE | intel, hidden item, rumour, the Timuraji | nothing; not again on that tile this Day |
| **Fight** | skirmish | spoils, XP, removes the patrol | §4.15 |

Free actions: **Flee** (d20 + SHADOW vs 10 + Heat − terrain bonus, +2 with a horse; success = step 1 tile away and end the encounter), **Shop**, **Use item**. **Rest** at an inn or shrine uses the action.

### 4.9 The turn loop (about 40 s)
```
1. MOVE     tap a highlighted tile (or a far tile → auto-travel)
2. RESOLVE  in order: a hunter/patrol encounter → a ❓ road event → the location sheet
3. ACT      one verb (or Rest)
4. WORLD    patrols step 1 along their loop; hunters move; Heat responses; Hour advances
After the Dog: NIGHT (automatic, ~20 s, skippable): bandit raid (d8) → income → upkeep →
heal → Heat −1 → Matsuo drift → missions of today not started fail → 2 new ❓ markers → autosave
```
No unrequested modal ever appears. Dice appear only when a check is made; each check animates in ≤ 900 ms in place.

### 4.10 Heat (the wanted level), 0–5
Shown as five *kōsatsu* (public notice board) pips.

| Heat gain | |
|---|---|
| Failed Steal or Intimidate; natural 1 on any check | +1 |
| Failed lie to an army officer; seen stealing a horse | +1 |
| Starting a Fight with an army patrol (East or West) | +2 |
| Beating a named army officer (East, West or Matsuo) in a skirmish | +2 |
| Killing a named NPC (M5 assassination) | +3 |
| Caught inside an army HQ (failed Sneak at B3, D3, H4, H9, B8) | +2 |

| Heat loss | |
|---|---|
| End the Dog turn (automatic at Night); end a turn in a hideout (F2, D7); straw hat; change clothes at the Fuwa-ya (2) | −1 |
| **Lie low**: spend a whole turn on a forest or mountain tile without moving, Sneak DC 10 + Heat | −2 |
| Leave by an exit (A5, D1, D10; 2 turns) | to 0 |

| Heat | Name | Response |
|---|---|---|
| 0 | Unknown | Patrols ignore you unless you start something. |
| 1 | Noticed | A patrol on your tile stops you: Patrol encounter (Talk DC 10 + Heat). |
| 2 | Questioned | Checkpoints refuse bribes under 3. Army-owned shops +1 silver. |
| 3 | Hunted | **Hunter 1** spawns at the HQ of whichever army (East/West) has the lower Standing (tie: West). |
| 4 | Placarded | **Hunter 2** (mounted: +1 step) spawns at the **other** army's HQ. Army-owned services closed. Inns charge double. |
| 5 | Kill-on-sight | Hunter encounters have no Talk (Bribe 6, Flee or Fight). Ending **3 consecutive turns** at Heat 5 in the open (not hideout, sanctuary, forest or mountain) brings the **Elite squad** (6×6, enemy deploys after you). |

HQ tiles: East H4; West H9 (Days 1–4) then B3.

### 4.11 Patrols, sentries and hunters
- **Patrol loops** (1 step per WORLD phase, printed as arrows on the board):
  - **Aoi-1** (East, Day 1+): H5 → G5 → F5 → E5 → D5 → E5 → F5 → G5 → (repeat)
  - **Aoi-2** (East, Day 2+): D3 → D4 → E4 → F4 → E4 → D4 → (repeat)
  - **Daiichi-1** (West, Day 1+): B5 → C5 → D5 → C4 → B4 → (repeat)
  - **Daiichi-2** (West, Day 1+): G8 → F9 → E9 → D9 → E9 → F9 → (repeat)
- A patrol encounter fires when the hero and a patrol share a tile (after the hero's MOVE or the patrol's step) **and** Heat ≥ 1, or whenever the hero chooses to Talk/Fight a patrol on their tile. A patrol whose faction has Standing ≤ −2 attacks on sight (Fight or Flee only).
- **Sentries** (Matsuo, static on C8 and B9) guard B8: entering B8 without an audience pass, the sentry rota or the Yamanaka path triggers the Sentry encounter, by day and during the Night-4 march.
- **Hunters** use the hero's movement rule (2 steps; +1 if every step is on R/★; Hunter 2 +1). Each step goes to the 8-neighbour that minimises Chebyshev distance to the hero; ties → a road/★ tile, then the tile in the hero's column, then the more northern tile. Forest/mountain cost 2; they never enter W or a sanctuary. A hunter that ends its move on or adjacent to the hero triggers a **Hunter encounter** at the start of the hero's next turn, before MOVE. Its next step is always drawn as a red arrow.
- Hunter encounter: Bribe 2 × Heat (Heat 5: 6) · Talk DC 12 + Heat (not at 5) · Flee DC 10 + Heat − terrain · Fight (Hunter lineup). Winning removes that hunter but adds +1 Heat (escalation is intended). A hunter despawns when Heat drops below its spawn level. **A hunter beaten in a Fight respawns only after Heat first drops below its spawn level and then rises to it again** (no fight loops).

### 4.12 Districts, income, raids, upkeep
| d8 | District | Night income | Perk while owned | How to take it |
|---|---|---|---|---|
| 1 | Fuwa-ya Inn (D5) | 2 | Rumours free; Rest 1 | complete M1 |
| 2 | Kozeki Village (C6) | 1 | upkeep −1 per Night | Talk Yohei DC 13 or Bribe 4 |
| 3 | Mogusa Terraces (C2) | 1 | 1 free Moxa each Night (max 2 held) | J1 |
| 4 | Charcoal Huts (F2) | 1 | guide free | Bribe 4; from Day 3 beat the squatters |
| 5 | Tarui Post Station (F5) | 3 | Ashigaru cost 1 | Talk Gonbei DC 14, Bribe 6, or East ≥ +2 |
| 6 | Kuise Ford (G8) | 2 | +1 step (max 5) on turns whose path crosses G8 | M4 (either side) |
| 7 | Kunitomo Gun-Peddlers (E3) | 0 | Arquebus 4; shot 1 | 5-silver retainer |
| 8 | Yamanaka Village (A7) | 1 | hidden path into B8 | J7 (Musashi) or Talk DC 12 |

- **Upkeep** each Night: 1 silver per 2 crew (round down); the hero is free. If you can't pay, your lowest-level crew card deserts.
- **Bandit raid** each Night, **before income**: roll d8. If that district is yours and **was not taken today**, it flips to the bandits and pays nothing tonight. No raids once the Den boss is beaten. Retake: Bribe O-Kiku 3, or beat a Bandit gang skirmish there. A district taken today shows the ledger line *"Genba's men look at the inn and decide to wait."*

### 4.13 The crew (the Clash layer)
You are a rōnin boss with a crew. Each crew member is a **piece card** (class, art, name, rarity, level, skill). The crew you carry becomes your army on the skirmish board. **Up to 7 crew + the hero.** Crew persist across the region; they never affect Battle Chess (R28).

| Card | Class | Rarity | Art | Recruit | Skill (unlocks at L3) |
|---|---|---|---|---|---|
| **Ashigaru** (up to 5) | Pawn | Common | `jp-ashigaru` | 2 silver at D5 or F5 (1 at Tarui if owned); 2 free from M1; event 12 | **Sutemi**: once per skirmish, this pawn's attack gets +3 MOD; if it doesn't destroy the target, the pawn is removed (counts as captured). |
| **Ashigaru "Kanbei the Ear"** | Pawn | Rare | `jp-ashigaru` + Field Name | M1 recruit option | **Bandit Trails** (map, passive: road events 1 and 3 become "nothing happens") + Sutemi |
| **Hired rider / Hired archer** | Knight / Bishop | Common | `jp-cavalry-shingen` / `jp-archer` | 5 silver at Tarui, max 1 per Day | — |
| **Hioki Sakichi**, deserter from Ukita's bowmen (fictional) | Bishop | Rare | `jp-archer` + name plate | J4 | **Long Shaft**: may attack an enemy exactly 2 squares away orthogonally over an empty square, as a Volley. |
| **Tsuda Hanbei**, horse thief of Tarui (fictional) | Knight | Rare | flat `jp-knight` in the token | J3 | **Yabusame**: after an attack (any result), if he survives and didn't move in, he may move 1 square. |
| **Ōshima Mitsuyoshi** "Kumohachi", archer, b. 1508, fighting for the East at 92 (real, per family tradition) | Rook | Epic | `jp-fortress-general` + name plate | J2 | **Ninety Winters**: the first Hit or Clash against him each skirmish becomes Repelled. |
| **The other hero**: Okuni or Musashi | Queen | Legendary | `jp-queen` / `jp-ronin-kenshin` | J7 | Okuni: Kabuki Swap. Musashi: Niten. (Once per skirmish.) |

**Levels** (crew only):

| Level up | XP needed | Silver | Grants |
|---|---|---|---|
| L1 → L2 | 2 | 2 | level edge |
| L2 → L3 | 4 | 3 | **skill unlocked** |
| L3 → L4 | 6 | 4 | **+1 max heart** |
| L4 → L5 | 8 | 5 | skill upgraded (twice per skirmish, or +1 range) and a gold rim |

- **XP**: +1 per capture the card makes; +1 to every crew card in a won skirmish. Pips on the card.
- Levelling happens at an owned district or the Fuwa-ya ("the crew trains overnight"), any time you stand there.
- **Level edge** in skirmishes = clamp(attacker Lv − defender Lv, −2, +2), added to MOD. A +1 edge wins about 58% of even fights, +2 about 64%.
- **Losing crew**: crew captured in a **lost** skirmish are gone. Crew captured in a **won** skirmish return ("walking wounded").

### 4.14 Stratagems (the campaign's magic)
Hold up to **2**. Single use. Played in the turn's **card slot, before your action** (R35).

| Stratagem | Source | Effect |
|---|---|---|
| **Ibuki Fog** (yamabushi charm) | C2, 4 silver; road event 6 | For the opponent's next 2 turns, enemy pieces may only attack adjacent squares. |
| **Nangū Blessing** | F6, 3 silver | Heal all your pieces fully. |
| **Maruyama Signal Smoke** | J11 | This turn, your action is two moves with one piece; at most one of them may be an attack. |
| **Kunitomo Volley** | Mission Chest | Choose a row: up to 4 enemy pieces in it each take 1 damage on d20 11+. |
| **Turncoat's Letter** | Mission Chest | One enemy pawn adjacent to any of your pieces joins you if d20 + TONGUE ≥ 14. |
| **Peach of Momokubari** | F4 on a natural 20 | Your next attack this skirmish rolls 2 d20 and keeps the higher. |

### 4.15 Skirmish rules (campaign deltas to Battle Chess)
Every campaign fight is a **6×6 Battle Chess board** (the Dhauli geometry, no forts) using **Tier 1 rules** plus these deltas only:
1. **Level edge** (§4.13) added to MOD.
2. **Terrain squares** (up to 4, from the lineup): forest (defender standing there +1 GRD), palisade (+2 GRD), water (impassable), ford (an attacker standing on it −1 MOD).
3. **Stratagems** in the card slot; **hero skills** once per skirmish; the arquebus shot.
4. **Hero = King** (♥3, Royal Armour that cracks once). Hero level 1 + ⌊STEEL÷2⌋. Crew use their class stats (+1♥ at L4).
5. **Deployment**: you place up to the lineup's limit (hero + up to 7) on rows 1–2; "Auto-deploy" repeats the last layout (hero c1, pawns row 2, others row 1). The enemy deploys its listed layout on rows 5–6 (ambush lineups: rows 4–6, placed after you).
6. **Victory**: capture the enemy **♛ leader**, or **rout** them (capture half their pieces, rounded up). You lose if the hero is captured or you are routed (half your pieces, hero included).
7. **Round cap 12** (finales 14): higher captured WP wins; a tie goes to the side that **did not start** the fight.
8. **Retreat**: at the start of your turn, if the hero stands on row 1, you may retreat: the skirmish is lost but costs no Wound (captured crew are still gone).
9. **Aftermath**: a lost skirmish costs the hero 1 Wound. Stars earned in a skirmish reset afterwards; XP persists. Spoils as listed. AI: Veteran.

**Generic lineups** (levels +1 on Days 4–5 unless stated; ♛ = leader):

| Lineup | Enemy | Terrain | Spoils |
|---|---|---|---|
| Aoi patrol (East) | ♛ sergeant pawn L2, 2 pawns L1, rider knight L1 | — | 3 silver; Mission Chest on d6 = 6 |
| Daiichi patrol (West) | ♛ sergeant pawn L2, 2 pawns L1, archer bishop L1 | — | 3 silver |
| Bandit gang | ♛ bandit pawn L2, 3 pawns L1 | 2 forest | 2 silver + d6 item (1–2 sake, 3–4 moxa, 5 smoke ball, 6 forged pass) |
| Charcoal squatters | ♛ bandit pawn L1, 2 pawns L1 (no scaling) | 2 forest | district F2 |
| Matsuo sentries | ♛ violet rook L2, 3 violet pawns L1 (no scaling) | 1 palisade | none; Matsuo −1, Scale −1 |
| Hunter | ♛ knight L(Heat−1), 3 pawns L(Heat−1) (no Day scaling) | — | 2 silver; Heat +1 |
| Elite squad (Heat 5; ambush) | ♛ captain rook L4, 2 knights L3, 3 pawns L3 (no Day scaling) | — | 6 silver; Heat → 3 |
| Ōtani picket (M5) | ♛ pawn L2, 3 pawns L2 (no scaling) | 1 forest | — |
| **Genba's Den (boss)** | ♛ **Tetsubō Genba** (rook L4, *Iron Club*: when he destroys a piece, each enemy adjacent to his square takes 1 damage on d20 11+), O-Kiku (bishop L2, flat `jp-pawn`), 4 pawns L2 (no scaling) | 3 forest | 10 silver; bandit raids end for the region |

### 4.16 Main story: six missions
Missions unlock in order. Each must be **started on its Day** (by reaching its giver or trigger). A mission not started by that Day's Night (M4: by the Monkey) auto-resolves as "history happens without you": the Scale is unchanged, rewards and stat points are lost.

#### M1 · "A Ronin's Price" (Day 1). Teaches move, Talk, Fight, crew.
**Giver:** O-Tsuru at D5. **Setup:** Genba's collector **Kanbei the Ear** (sergeant pawn L2) took the inn's rice tax of 3 bales and is drinking it at a roadblock on D2.
- **Talk DC 12** — he returns 2 of 3 bales.
- **Intimidate DC 11** — all 3 bales.
- **Fight** — Bandit roadblock (♛ Kanbei L2 + 2 pawns L1). O-Tsuru gives 2 Ashigaru **before** the fight. If the player has never completed a Battle Chess match, this skirmish runs the **combat coach**: O-Tsuru's paper slip with 3 lines — "One d20 decides every capture. Total 7 or more hits." (first attack: forced face 14, a Hit) · "Clash! You both bleed." (second attack: forced face = 6 − MOD, a total of 6, e.g. 4 for Musashi at +2 or 5 for Okuni at +1 against an L1 pawn) · "Your crew. Your fight. Odds sit on every target." (free play).
- **✦ Recruit him — Talk DC 15** — Kanbei joins (Rare Ashigaru L2).
**Reward:** 4 silver, **Fuwa-ya district**, 2 Ashigaru (if not already given). Rumours unlock. Scale 0.
*O-Tsuru: "Two gentlemen asked after you this morning. One wore hollyhocks. One wore a frown."*

#### M2 · "Two Letters" (Day 2)
**Givers:** Kuroda (D3) and/or Shima Sakon (B3). Visit either; the other sends a runner the next time you reach D5.
- **Kuroda's letter**: "two provinces in the Kamigata", co-signed by Asano Yukinaga. **Sakon's letter**: the regency until Hideyori turns fifteen.
- Objective: carry a letter to Hiraoka (C9), get an audience pass (Talk DC 12 — −2 with Kuroda's letter, +2 with only Sakon's — or Bribe 3), then deliver it in Hideaki's tent (B8).

| Choice | Scale | Standing | Other |
|---|---|---|---|
| Deliver **Kuroda's** letter | **+2** | East +1 | Kuroda pays 4 on your return |
| Deliver **Sakon's** letter | **−2** | West +1, Matsuo −1 | Sakon pays 4 |
| ✦ Deliver **both** (Talk DC 15 in the tent) | 0 | East +1, West +1 | 8 silver total. Fail: East −1, West −1, Heat +2, Hideaki keeps both. |
| **Read** a letter first (Investigate DC 8, before delivery) | — | — | intel *Terms on the table* (+2 to the Tent Check) |

**+1 stat point** after M2.

#### M3 · "The Fort on Matsuo" (Day 3; historical event moved one day)
Hideaki wants Itō Morimasa's Western garrison out of the fort. Hiraoka asks the hero to open the postern; Itō asks the hero to hold it.

| Choice | How | Scale | Standing |
|---|---|---|---|
| **Help Hiraoka** | skirmish vs Itō's garrison: ♛ gate-captain rook L2 on a palisade square, 2 archer bishops L1, 3 pawns L1 | **+1** | Matsuo +2, West −1 |
| **Help Itō** | skirmish vs Hiraoka's assault: ♛ Hiraoka (bishop L2, flat `jp-king`), knight L2, 4 pawns L1 | **−1** | West +2, Matsuo −2, Heat +2 (named officer); Hideaki takes the fort anyway (history) but now hates the West: **+2 to the Tent Check for the East option**. *Irony is the point.* |
| ✦ **Broker a peaceful handover** (needs Matsuo or West ≥ +1) | Talk DC 15 with Itō: "your lord would rather have you alive at Ōgaki" | 0 | Matsuo +1, West +1; +1 Inspiration |

**Reward:** 3 silver + a Mission Chest.
A lost M3 fight is not the end of the day: the camp offers one more try (either side, or the talk) until Night; a second loss fails M3 (v1.1). The tracker then reads "You fought, and lost", not "History happened without you".

#### M4 · "Rain on the Kuise" (Day 4; the Battle of the Kuise River)
Ieyasu's arrival alarms the West. Shima Sakon plans to bait the Eastern vanguard across the Kuise and ambush it at the ford. It rains (open-tile checks −1). Decide **before the Hour of the Monkey** (turn 6):

| Choice | Trigger | Skirmish (6×6 river board: c3/d3 ford, a3/b3/e3/f3 water) | Effect |
|---|---|---|---|
| **Ride with Sakon** | enter G8 (West ≥ 0) | your crew + 2 Western pawns L1 (loaned) vs ♛ Eastern rider knight L2, 5 pawns L1 | West +2, **Scale −1**, flag `kuise_west_win` (the East fields one fewer pawn in Finale B). Kuise Ford district. |
| **Warn the Eastern vanguard** | at H4, Talk Ii Naomasa DC 12 (East Standing applies) | vs ♛ **Shima Sakon** (rook L3, `jp-dark-samurai`), 2 archers L2, 3 pawns L2 | East +2, West −1, **Scale +1**, Heat +2 (named officer), flag `sakon_wounded` (Sakon is absent from Finale A). Kuise Ford district. |
| Neither by the Monkey | — | — | history: Sakon wins the Kuise; no flag, no district. |
| **Loot the dead** (any choice) | Investigate DC 12 at G8 during the Rooster or Dog | — | 5 silver + 1 random item (d6 as Bandit gang) |

**+1 stat point** after M4.

#### M5 · "The Night March" (Night 4: 3 night turns, move 2, one action each, Sneak +1)
In the rain the Western army marches from Ōgaki to Sekigahara. The hero's side asks for one last act at Matsuo. (The Matsuo drift for Night 4 happens **before** M5.) During the march hunters move and a hideout still gives −1 Heat; there are no patrols, no ❓ events and no shops.

| Path | Offered if | Ask | Check | Result |
|---|---|---|---|---|
| **East** | East ≥ +1 | Bring Ieyasu's liaison **Okudaira Sadaharu** into Hideaki's camp so a Tokugawa officer stands beside the boy at noon | reach B8 within the 3 night turns; entering A7, B7 or C7 triggers the **Ōtani picket**: Sneak DC 13 or the picket skirmish; the B8 sentry check still applies (audience pass, rota or Yamanaka path skip it) | **Scale +2**. If the picket skirmish is lost: Scale +1, Heat +1. |
| **West: warning** | West ≥ +1 | Deliver Ōtani's warning: *"If you turn, my men are already facing you."* | reach B8; Talk DC 13 | **Scale −2** |
| **West: ✦ the knife** | West ≥ +1 | Kill Hiraoka Yorikatsu in his tent | reach C9; Sneak DC 15, then STEEL DC 12 | success **Scale −3**, Matsuo −2, Heat +3. Fail: Scale +1, Heat +2, Matsuo −3. |
| **Neither** | always | — | Rest at the Fuwa-ya | heal all Wounds |

#### M6 · "Hour of the Horse" (Day 5, finale)
- Fog Hare–Dragon (Sneak +3, Investigate −2). West HQ is now B3.
- The **Battle Line** is live: entering C4, D4, E4, C5, E5, C6, D6 or E6 triggers a skirmish against the nearest army's patrol lineup at +1 level, no Talk.
- When the Snake turn ends the Horse strikes. If the hero is on **B8 or C9**: the **Tent Scene**. Anywhere else: the **Bystander** ending.

**Tent Scene.** Ieyasu's arquebusiers fire at Mt. Matsuo ("the traditional account"; the Codex notes the doubt). Hideaki shakes. Read the Scale:
- **≥ +4**: *"Hideaki stands. 'Down the mountain. At Ōtani.'"* → **Finale A**.
- **≤ −4**: *"Hideaki stands. 'Down the mountain. At the red armour.'"* → **Finale B**.
- **−3…+3**: the **Tent Check** — argue for a side with Talk (TONGUE) or Intimidate (STEEL), **DC 14**, + Matsuo Standing; +2 with *Terms on the table*; +2 for the East option if you helped Itō in M3; +1 for the East option with *Kikkawa's pact*. Success: you choose A or B. Failure: Hideaki freezes; history decides — Finale A without the two violet pawns.

**Finale A — "Down Matsuo, into Ōtani"** (6×6, round cap 14). Your side: hero + up to 7 crew + 2 violet pawns L2 (Kobayakawa's men; `jp-ashigaru`, violet rim) unless the Tent Check failed. Enemy: ♛ **Ōtani Yoshitsugu** (bishop L3, flat `jp-bishop`; *Palanquin*: never moves; he attacks without moving in), Ōtani's bodyguard captain (rook L3), 2 archers L2, 4 pawns L2 — one pawn is replaced by **Shima Sakon** (rook L3) unless `sakon_wounded`. Win: capture Ōtani or rout.

**Finale B — "Down Matsuo, into the Red Devils"** (6×6, round cap 14). Your side as above. Enemy: ♛ **Ii Naomasa** (knight L3, `jp-rider`), Eastern rider L3, 2 riders L2, 4 pawns L2 (3 pawns if `kuise_west_win`). Win: capture Ii or rout.

Losing a finale makes the hero Fall; the finale is replayed immediately with full Wounds (no Day replay).

### 4.17 The Matsuo Scale
- Range **−5 (West) … +5 (East)**, start **0**. Each mission card prints exactly how each choice moves it.
- **Night drift** (Nights 1–4): if the Scale is above 0 and East Standing is below +2, it moves 1 toward 0; if below 0 and West Standing is below +2, it moves 1 toward 0. *"Hideaki forgets who his friends are unless someone keeps writing."*
- Endings read it at the Tent Scene: ≥ +4 A, ≤ −4 B, otherwise the Tent Check.
- Both extremes are reachable on the main path alone (e.g. Musashi West: M2 −2, M3 −1, M4 −1, M5 −2 = −6 → −5 with no drift because West reaches +2 on Day 2), and a player who wavers lands in the Tent Check — the climax most players see.

### 4.18 Side jobs
Rumours (Fuwa-ya: 1 silver each, free if owned; 2 per Day; Investigate DC 8; a failed roll doesn't block the second) each reveal one undiscovered job's giver tile. Walking onto a giver also starts the job.

| # | v1 | Job (giver, tile) | Rumour line | Task | Reward |
|---|---|---|---|---|---|
| J1 | ✔ | **Mogusa for the Wounded** (Priest Kiyonari, F6) | "The Nangū priests are burning their last moxa on Eastern boys with Western arrows in them." | Bring 3 Moxa to F6 (buy at C2, or forage at C2: Investigate DC 10, one per turn) | 3 silver, +1 Inspiration, **Mogusa district** |
| J2 | ✔ | **The Old Man's Last War** (Ōshima Mitsuyoshi, H4) | "There's a 92-year-old archer at Akasaka who says he shot at the Saitō before your grandfather was born." | Beat him at archery: EYE checks DC 12, 14, 16 — need 2 of 3. Or ✦ lose gracefully and praise his 1560s (Talk DC 12). | **Ōshima** joins (Epic rook L2), East +1 |
| J3 | ✔ | **The Horse Thief of Tarui** (Headman Gonbei, F5) | "Somebody stole an Eastern courier's horse at Tarui and painted it brown." | Find Tsuda Hanbei at F2 (Investigate DC 12). Then **turn him in** at F5 (East +1, 4 silver) **or** hide him (Sneak DC 12 or Bribe 2) and pay his 3-silver debt. | Hide: **Tsuda Hanbei** joins (Rare knight L1) + **Horse** item |
| J4 | ✔ | **The Deserter's Bow** (refugees, D7) | "Ukita's provost-men are combing Enkō-ji for a bowman who walked away from the Ōgaki line." | A Daiichi patrol arrives: Fight it (Daiichi patrol lineup) or Talk DC 13 + Heat. Or hand him over. | Protect: **Hioki Sakichi** (Rare bishop L1), West −1. Hand over: 4 silver, West +1. |
| J5 | Future | Twenty Guns from Kunitomo (E3) | — | escort an ox-cart to H4 or B3 | 5 silver, district, Kunitomo Volley |
| J6 | Future | Harvest Under the Hooves (Yohei, C6) | — | buy two *kinsei* (anti-looting placards) from the armies | district, silver |
| J7 | ✔ | **The Dancer / The Swordsman** (the hero you didn't pick) | Okuni: "A troupe of dancers is stranded at Tarui; bandits want a song and their silver." Musashi: "A wild boy with two swords is starving at Yamanaka and biting anyone who feeds him." | **Okuni** (F5): beat a Bandit gang skirmish and pay the troupe's inn bill of 2. **Musashi** (A7): feed him (1 sake or 2 silver), then win an opposed roll (hero d20 + STEEL vs Musashi d20 + 3; ties re-roll) or ✦ Talk DC 16 ("I don't need to beat you. I need you fed.") | the Legendary Queen card at L2; Okuni version +1 Inspiration; Musashi version **Yamanaka district** |
| J8 | Future | The Red Armour (Akabane Sōzaemon, H4) | — | retrieve a Takeda banner from the Den | Epic knight |
| J9 | Future | Heads for Silver (Genba) | — | defeat 2 patrols for Genba | silver, Heat +3 |
| J10 | Future | The Hooded Lord's Medicine (Ōtani, B6) | — | bring 2 Moxa | West +1, sentry rota |
| J11 | ✔ | **Dry Pine for Maruyama** (Takenaka Shigekado, D3) | "Kuroda's beacon at Maruyama is soaked; they're paying for dry pine from the charcoal kilns." | Carry 1 dry-pine bundle from F2 to D3 before the Day 4 Rooster | 3 silver, East +1, **Maruyama Signal Smoke** |

**Mission Chest** (after M3 and on spoils that say so; earned only, no timers), d6: 1–2 +3 silver · 3 +2 XP to one crew card · 4 a Stratagem (d6: 1–2 Ibuki Fog, 3 Nangū Blessing, 4 Signal Smoke, 5 Kunitomo Volley, 6 Turncoat's Letter) · 5 an item (d6: 1 sake, 2 moxa, 3 straw hat, 4 smoke ball, 5 forged pass, 6 arquebus shot) · 6 +1 Inspiration and +2 silver.

### 4.19 Road events (d20, rolled when the hero steps on a ❓ marker)
4 markers on Day 1, 2 more each Night (d8 column, d10 row; re-roll onto a location or river). The marker is removed after it is rolled. **v1 builds the 12 marked ✔**; on an unbuilt result, re-roll.

| d20 | v1 | Event | Resolution |
|---|---|---|---|
| 1 | ✔ | **Ochimusha-hunters' snare**: a rope across the path, a bell, three farmers with bamboo spears. | Flee DC 11 or Talk DC 10 ("I'm not worth your trouble"). Fail: −1 Wound. |
| 2 | — | Crow-picked courier | intel *Western order of march* |
| 3 | ✔ | **Bandit toll**: two of Genba's boys with a rope and a song. | Pay 1, Intimidate DC 10, or skirmish (2 bandit pawns L1). |
| 4 | ✔ | **Stray warhorse**, saddle still on, Ukita crest. | EYE DC 12 → Horse item. |
| 5 | — | Mother at the well | promise to free her son at H9 |
| 6 | ✔ | **Yamabushi on the path**, conch on his hip, offering a charm "for a coin and a true answer". | Pay 1 and answer ("I serve myself" / "I serve the realm"): **Ibuki Fog** stratagem. |
| 7 | ✔ | **Rain-swollen ditch** (Day 4: roll twice, take the worse). | SHADOW DC 9, or next turn you move only 1 step. |
| 8 | — | Portuguese powder flask | +1 shot |
| 9 | — | Eastern foragers in Kozeki's rice | Talk or Fight |
| 10 | ✔ | **Shrine fox**: a stone kitsune, its offering bowl overturned. | Right it (free): +1 Inspiration on d20 11+. |
| 11 | — | Spy swap at a teahouse bench | 2 intel |
| 12 | ✔ | **Wounded ashigaru**, leg broken, asks for water. | Give sake or 1 Moxa: he joins as **Ashigaru L1**. |
| 13 | ✔ | **Ii's Red Devils ride by**: eight scarlet riders on the road. | Heat ≥ 2: Sneak DC 12 or a Hunter encounter (East). Otherwise they toss you 1 silver for directions. |
| 14 | — | Hideaki's falconer | audience pass |
| 15 | ✔ | **Gambling ring**: ashigaru playing *chō-han* behind a barn. | Bet 1–3 silver: an even d20 doubles it, odd loses it (the designer's "red roll even, blue uneven"). |
| 16 | ✔ | **Burned farmhouse**, still warm. | Investigate DC 11: 2 silver under the hearthstone. |
| 17 | — | Shimazu outrider | intel or skirmish |
| 18 | — | O-Kiku drops from a tree | buy a rumour |
| 19 | ✔ | **Fog bank** (Day 5: always this result). | Until your next turn patrols and hunters can't see you; +1 step next turn. |
| 20 | ✔ | **The Timuraji glints**: an ivory elephant in a ruined roadside shrine. | If not yet found: you find it (+1 Inspiration). Else a Mission Chest. |

### 4.20 Encounter cards and voices
Every encounter card has a portrait, one line of dialogue, 2–5 options (verb, DC or price, outcome) and a Fight lineup.

**Daiichi-1 patrol (West), Heat 1**
> Sergeant (blue rim, `jp-ashigaru`): "Pass, rōnin. Or a reason I shouldn't take that sword for Lord Jibu's armoury."
- 🗣 Talk DC 11 (10 + Heat; + West Standing): "Shima Sakon is expecting me." Auto-success with Sakon's letter.
- 💰 Bribe 2 (1 + Heat).
- 😠 Intimidate DC 13 (12 + Heat): he backs off; West −1.
- 🥷 Sneak DC 13 (DC 11 in forest): slip away 1 step.
- 📜 Show a forged travel pass (Heat ≤ 2): pass; the pass is used up.
- ⚔ Fight: Daiichi patrol.

**Matsuo sentry (entering B8 without a pass)**
> Violet-rimmed spearman: "His lordship receives no one. His lordship also receives everyone, through Hiraoka-dono. Down there."
- 🗣 Talk DC 12 ("I carry Kuroda-dono's letter"; −2 if true): escorted to C9 at no turn cost.
- 📜 Show *Matsuo sentry rota*: walk in.
- 🥷 Sneak DC 14 (−3 with the rota; Day-5 fog applies as to every Sneak).
- ⚔ Fight: Matsuo sentries (Matsuo −1, Scale −1: "the West's dog attacked us").

**Voices** (no modern slang; honorifics only where natural; people talk about rice, silver, koku, rain and who is lying; each NPC has one tic):

| Speaker | Line |
|---|---|
| O-Tsuru | "Two armies and not one of them pays for the sake. You look like you'd pay. Or at least wash the cups." |
| O-Tsuru (rumour) | "A man in hollyhocks drank three cups and asked about Mt. Matsuo four times. I charged him for five." |
| Kuroda Nagamasa | "My father sat a year in Arioka's dungeon and came out lame. What he learned there: a letter takes a castle faster than a ladder. Carry this one." |
| Kuroda (after Sakon's letter) | "You carried the accountant's promise up that hill. Interesting. Accountants keep receipts, rōnin. So do I." |
| Shima Sakon | "Lord Jibu gave me half his stipend to keep me. Ask yourself what he'd pay to keep a rōnin who can't read. Then ask what he'd pay to bury one." |
| Sakon (before Kuise) | "Tomorrow the Easterners will cross the Kuise to look at us. Let them. Water is a fine place to be surprised in." |
| Ōtani Yoshitsugu | "I cannot see your face, so let me hear it. Will the boy on Matsuo stay on his hill?" |
| Ōtani (why Ishida) | "Once, at a tea gathering, something from my sickness fell into the bowl. Every lord there pretended to sip. Jibu drank it to the bottom. That is why." |
| Kobayakawa Hideaki | "Everyone writes me letters. Nobody asks what I — no. Read me the one with the bigger number." |
| Hideaki (Tent Scene) | "The Taikō raised me as a son, then had one of his own and gave me away like a spare tea bowl. Now both sides call me 'nephew'. Tell me which of them means it." |
| Hiraoka Yorikatsu | "Our lord counts in koku, not in honour. Bring a number, and bring it before noon." |
| Ii Naomasa | "The Red Devils don't ask where a man has been. They ask where he'll stand when the drums start." |
| Tokugawa Ieyasu | "I have waited forty years under other men's banners. I can wait until noon. Can the boy?" |
| Ieyasu (at H4 on Day 4 from the Horse, if Scale ≤ −3) | "Then we will find out tomorrow whether rice from the Kantō is heavier than promises from Osaka." |
| Ishida Mitsunari | "Eighty thousand on our side. Seventy-four, if you count Mōri honestly. Sixty, if you count Kobayakawa honestly. Do not count Kobayakawa honestly." |
| Tetsubō Genba | "Gifu fell in a day and my lord forgot my name in two. Now I keep my own ledger: heads in, silver out." |
| O-Kiku of the Crows | "I don't steal secrets. I find them lying on the road, like everyone else's rice." |
| Headman Yohei | "The rice doesn't care whose crest is on the boot. I do." |
| Ōshima Mitsuyoshi | "I drew my first bow when the Ashikaga still had a shogun worth the name. You stand like a man who's never been shot at. Stand like one who has." |
| Sukezō the ferryman | "One mon to cross. Nothing to come back across face-down. The river's honest; it's the banks that lie." |
| Musashi (hero) | "I don't know whose side I'm on yet. I know which side has rice." |
| Musashi (J7) | "I killed my first man at thirteen. Arima Kihei. He talked too much. You're talking too much." |
| Okuni (hero) | "A dance is a sword that leaves everyone alive and still wins the room." |
| Okuni (J7) | "My troupe eats before I fight. Bandits want a song? I'll give them the one about the drowned tax collector." |

### 4.21 Endings
Each ending is 4 short illustrated cards plus a Codex unlock.

**Ending A — "Aoi Dawn" (historical).**
> "By the Hour of the Sheep it was over. Ōtani Yoshitsugu asked a retainer to hide his head so no one would see his face. The Shimazu cut south down the Makita road and lost a nephew doing it. Ishida Mitsunari was found in a woodcutter's hut at Furuhashi six days later, and on 6 November 1600 he was beheaded at Rokujō-gawara. Offered a persimmon on the way, he refused it: bad for the phlegm. Three years later Tokugawa Ieyasu was shogun. The peace lasted 265 years."
(Codex: the persimmon anecdote is tradition, not certain fact.)

**Ending B — "The Hill Holds" (counterfactual).**
> "Kobayakawa's 15,000 came down Matsuo into Ii Naomasa's flank like a landslide in a rice field. Ieyasu, who had waited forty years under other men's banners, did not wait to be caught: he was riding east by the Hour of the Monkey. Ishida Mitsunari entered Osaka Castle in Hideyori's name and found that a coalition is harder to hold in victory than in fear. By spring, Mōri and Ukita were arguing over Bizen, Kobayakawa was demanding his regency, and Ieyasu was raising Kantō rice and men behind the Hakone pass. The Warring States did not end in 1600. Perhaps they never did."

**Soft fail "Bystander".** Ending A text plus: *"…and nobody wrote down the name of the rōnin watching from the cedar line."*

**Epilogue cards** (any ending): *Musashi* — "In 1604 a 20-year-old rōnin walked into Kyoto and challenged the Yoshioka school…" · *Okuni* — "In 1603, on the dry bed of the Kamo river, a woman from Izumo danced in a man's clothes with a sword at her hip…" · *Genba* — Den beaten: "Genba's ledger was found at Fuwa. Genba was not." Den not beaten: "By 22 October a man called Genba was selling Western armour in Tarui by the cartload."

| Ending | Rewards (persistent) |
|---|---|
| A | +150 Tokugawa Renown, hub banner "Vermilion Seal", Codex *Aoi Dawn* |
| B | +150 Tokugawa Renown, hub banner 大一大万大吉, Codex *The Hill Holds* |
| Bystander | +75 Tokugawa Renown, Codex *The Cedar Line* |
| Timuraji found (any) | +25 Renown, Codex *The Elephant at Fuwa*, unlock flag for Region 2's second hero |
| Leftover silver | +2 Renown per silver (max +40) |

### 4.22 Fail states
| Fail | Trigger | Consequence |
|---|---|---|
| **Fallen** | Wounds reach 0 | Wake at the nearest of F6, D7 or an owned D5 at the **next Hour** with full Wounds. Lose half your silver (round down), Heat → 0, the horse is lost, crew captured in that fight are gone. The world keeps moving — no Day rollback. (Designer's "if you lose, you come back to the initial map", honoured in space, not time.) |
| **Finale lost** | lose Finale A or B | replay the finale at once with full Wounds |
| **Bystander** | not on B8/C9 when the Horse strikes | soft-fail ending, half Renown |
| **Desertion** | can't pay upkeep | lowest-level crew card leaves |
| **Bounty-locked** | Standing −3 with East or West | Heat never drops below 2 |

### 4.23 Campaign economy (silver, Region 1 only)
Silver (*monme*) never leaves the region; leftovers convert to Renown (§4.21).

| Category | Price |
|---|---|
| Ashigaru | 2 (1 with Tarui) |
| Hired rider / archer | 5 (max 1 per Day) |
| Level up L2 / L3 / L4 / L5 | 2 / 3 / 4 / 5 (+ XP 2 / 4 / 6 / 8) |
| Upkeep | 1 per 2 crew per Night |
| Inn rest / shrine prayer / moxa | 2 (1 owned) / 3 / 2–3 |
| Horse / arquebus / shot | 6 / 8 (4) / 1 |
| Ibuki Fog / Nangū Blessing | 4 / 3 |
| Change clothes / straw hat / forged pass | 2 / 2 / 3 |
| Hunter bribe | 2 × Heat (Heat 5: 6) |
| District bribes: Charcoal 4, Kozeki 4, Tarui 6, Kunitomo retainer 5, raid retake 3 | |

Income budget (design target, contract E1; the economy port re-run without Future ransoms gives 55–62 earned per run and 61–78% wishlist across the three archetypes): start 5–8; missions ≈ 15–19; jobs ≈ 6–10; skirmish spoils ≈ 8–14; Den 10; districts ≈ 12–18 over 4 Nights. **Typical total 50–65**; a typical player affords 60–80% of their wishlist and never holds more than ~12 silver after a Night. Choosing is the game.

### 4.24 Campaign session length
Turn 30–45 s · skirmish 3–6 min · Night 15–25 s · **Day 9–12 min** · **Region 1 Lite 45–70 min** (digital). At a table, Region 1 is a 3–4 hour solo "book game" (said on the box).

### 4.25 Region 1 Lite: what the build contains
Map, 25 locations, 4 patrols, 2 sentries, hunters, Heat, Standing (East/West/Matsuo), Matsuo Scale with drift, 7 verbs, 2 heroes, items, intel, 8 districts with the d8 raid, crew L1–5 with 7 card types, 6 Stratagems, M1–M6 with both endings and Bystander, jobs J1/J2/J3/J4/J7/J11, the Den boss, 12 road events, Mission Chest, Fallen respawn, auto-travel, autosave each turn. Everything else in this chapter marked Future stays as data stubs or doc.

### 4.26 Regions 2 and 3 (outlines; "Coming soon" cards in v1)
**Region 2 · The Board of the Elephant — Kalinga, 261 BCE.** Real anchors: Rock Edict XIII (150,000 deported, 100,000 killed, "deep remorse"); the Separate Kalinga Edicts at Dhauli and Jaugada; Edict XIII's warning to the forest peoples (*aṭavi*); Asandhimitra (chief queen), Rādhagupta (chief minister). No Kalinga king's or general's name survives, so Kalinga leaders are fictional and flagged. Map 8×10 river delta (Daya, Mahanadi, Chilika lagoon); 16 planned locations incl. Dhauli Hill, Tosali, Daya Ford, Jaugada, Chilika Port, Atavi Forest, Elephant Corral, Cremation Ground. Factions: Mauryan Army (Ashoka as *Chaṇḍāśoka*), Kalinga Council of Tosali (General Ketu-sena, Guild-mistress Ratnavali — fictional), Atavi forest people (chief Bāṇa — fictional), the Sangha (Upagupta, as legend). Hero Padmā, a Kalinga spear-maiden (`in-spear-maiden`); Timuraji unlock: Asandhimitra. Lever: the **Remorse track**. Endings "The Dhamma Rock" (historical) / "Tosali Stands" (counterfactual).
**Region 3 · The Board of the Jaguar — Yucatán, 2069.** The designer's "Prophet Jaguar" chain: Bacalar → Selva → Chetumal. A Garifuna man escapes a forced-labour farm in a near-future Belize (no real religious or ethnic community is cast as enslavers). Factions: Cruzoob "Talking Cross" Maya (Ah Kin Chik Pakal), Federales (Colonel Ibarra), Cartel del Norte (Señor El Gordo), Barrio Ocho (Jacinto). Hero verbs from Miro: *send jaguar*, *hide*, *behind-the-back strangle*. Needs 12 renders (hero, 4 leaders, 6 crew types, the jaguar).

---

## 5. Meta progression (earned only; no purchase anywhere)

**Renown, one track per army** (Tokugawa, Maurya), shown as a rank banner on the hub.

| Source | Renown (to the army you played) |
|---|---|
| Win vs Rookie / Veteran / Warlord | 30 / 40 / 60 |
| Loss (any AI) | 15 |
| Hot-seat game | 20 to the winner's army, 10 to the loser's |
| Each Legend made | +10 |
| Tutorial completed | +20 |
| Campaign Region 1 ending | §4.21 (Tokugawa track) |

| Level | Renown | Unlocks (per army) |
|---|---|---|
| 0 | 0 | starter 8 cards; all three AI levels; both fields; hot-seat; Campaign Region 1 |
| 1 | 100 | 2 pool cards (§3.10 order) |
| 2 | 250 | 2 pool cards |
| 3 | 450 | 2 pool cards |
| 4 | 700 | last pool card · Maurya alt pawn skin `in-mace-warrior` · "Shogun" / "Samrāṭ" title and gold army rim |

- **Rules tier unlocks** are account-wide: Tier 2 after the tutorial, Tier 3 (and the deck editor) after the first win of any kind.
- **Codex** (collectible lore): a character or unit page unlocks when that piece earns its first star (or is met in the campaign); a card page when the card is first played; a place page when revealed on the campaign map; battle pages (Sekigahara 1600, Kalinga 261 BCE) on finishing a match on that field.
- **Chronicle beats** and Field Names persist in a "Hall" list per army (last 20 Legends and named pawns).
- No Gold, no chests, no energy, no timers, no ads, no premium currency, no paid rerolls. Contract E4.

---

## 6. UX / UI specification: "Lacquer & Lamplight"

### 6.1 Art direction
A dark walnut war table at night under one warm lamp; brass fittings; washi-paper panels; *hanko* ink stamps for results. The same physical vocabulary appears in the box, so the screen looks like the box and the box looks like the screen. **Rules from the critiques:** the **board is always the brightest surface** (no vignette over squares); stamps and the die keep saturated Clash-Royale colour; chrome stays lacquer and brass; **every token rim and odds chip carries a 2 px ink outline** (`--ink`). No neon, no glassmorphism, no purple except the existing logo.

**Colour tokens** (CSS custom properties; exact values in BUILD_SPEC §10.5):
- Table: `--table-0 #0D0805`, `--table-1 #1E140E`, `--table-2 #2B1D14`, `--table-3 #3A281B`, `--brass #C9A24A`, `--brass-hi #E8C877`, `--brass-lo #8C6A26`, `--paper #F2E6CC`, `--paper-2 #E6D5B0`, `--ink #2A1E14`, `--text-hi #F5ECDD`, `--text-mid #CDBFA8`, `--seal #C0392B`.
- Tokugawa: base `#141014`, rim `#B3122E`, pin `#D4AF37`, UI `#9E1027`. Maurya: base `#F4EBD8`, rim `#F29F05`, pin `#0E7C86`, UI `#D98A00`.
- Board "Hinoki & Teak": light `#DCC59A`, dark `#A47A4E`, fort `#8E8A80`, frame `#3B2616`, brass caps `#C9A24A`.
- States: selection `#FFD166`; odds good `#3FA34D` (≥70), mid `#E0A21B` (55–69), bad `#D2453B` (<55) — **as the border of a dark pill** (`#1B1410` fill, white numerals), never as a fill on wood.
- d20 bands: Riposte `#1B1B1B` + ☠ · Repelled `#8C8C8C` + dots · Clash `#E07B24` + hatch · Hit `#3FA34D` solid · Cut `#E8C14A` + ✦. Pattern + label always accompany colour.
- Campaign factions: East `#D4A017` (葵), West `#2F6FD6` (大), Matsuo `#8E44AD` (chevron), Bandits `#5A7D5A` (crossed clubs). **Hero and crew rim: white with a gold inner ring** (distinct from East gold).

**Typography** (2 families): **Cinzel** 700/900 for titles, stamps, die numerals; **Alegreya Sans** 500/700/800 for all UI and lore (italic for dialogue). Self-hosted woff2 in `assets/fonts/` when available, else Google Fonts `<link>`; fallback stack `Georgia, "Times New Roman", serif` / `system-ui, sans-serif` so layouts hold offline. Kanji (葵 大 関ヶ原 気) and Devanagari (प्राण) accents are **inline SVG paths**, not fonts. Sizes: hero title 34/48 px (phone/desktop), screen title 22/28, stamp 28/36, body 15, numbers 16/18 tabular, caption ≥12 (never smaller). Text size setting 100/115/130%.

**Motion tokens**: 80 / 140 / 220 / 360 / 600 ms; `--ease-out cubic-bezier(.2,.8,.2,1)`, `--ease-spring cubic-bezier(.34,1.56,.64,1)`, `--ease-stamp cubic-bezier(.17,.89,.32,1.49)`. Token move = min(140 + 22 × squares, 320) ms; knights hop in an 18 px arc. Only `transform` and `opacity` animate (no animated `filter` or `box-shadow`); the lamp light is a static radial gradient. `prefers-reduced-motion`: moves become 120 ms cross-fades, no shake/zoom/particles.

### 6.2 Tokens (units on the board)
Round tokens, diameter **D = 0.88 × square** (40 px on a 390 px phone at 8×8; 54 px at 6×6; 69 px desktop).
- **Portrait**: head-and-shoulders crop of the 3D render inside a circular mask on a faction backdrop (Tokugawa `radial-gradient(#3A1A22, #141014)`, Maurya `radial-gradient(#FFF6E2, #E9D3A8)`); per-render crop table in BUILD_SPEC §9.
- **Rim shape** (the colour-blind channel): Tokugawa crimson ring cut by **8 tsuba notches** + gold pin-line; Maurya saffron ring with **12 lotus scallops** + teal pin-line. In grayscale: "dark, notched" vs "light, scalloped". Plus a 2 px ink outer stroke.
- **Class badge** bottom-right, 0.34D, inline-SVG chess glyph (♟♞♝♜♛♚); always visible.
- **Hearts / stars**: D ≥ 48 px → pips on the bottom arc (hearts) and top arc (stars). **D < 48 px → two pills**: "♥2" bottom-left and "★1" top-left, 12 px numerals.
- **Legend**: gold rim `#E8C14A` keeping the army's rim shape + a dark outer halo + a laurel mark; one sheen sweep when earned.
- **Statuses** (top-left 0.3D): Stun (white lotus), Pacified (dhamma wheel), Guard (brass shield), Turncoat (⇄). Promoted pawn: crown class badge + gold ring.
- **Armour**: an armoured King shows a small brass shield chip; it shatters when cracked.
- **States**: selected = 3 px `#FFD166` ring + lift (−3 px, scale 1.06); dragging = scale 1.14; exhausted (stunned/pacified) = desaturated; AI-selected = dashed ring for 250 ms.

### 6.3 Board and hints
- Inlaid wood squares, brass-capped frame (3 px phone, 16 px desktop with outside coordinates); phone coordinates in edge squares, 10 px.
- **Forts**: stone squares with a *yagura* / *durga* glyph when occupied; hover "Fort: +1 GRD · +1 at Dusk".
- **Legal move**: dot (28% of square), ripple fade-in 12 ms per square of distance. Castling square shows a rook-hop icon; promotion square a tiny ♛.
- **Attack target**: a ring hugging the target's rim (solid ≥70 / dashed 55–69 / dotted <55) + an **odds pill** top-right of the square showing the headline: **☠80** when a kill is possible without a natural Heaven's Cut, **♥70** (hit chance) otherwise — a kill that only a natural 20 can deliver is not a headline (v1.1). The pill and the strike sheet use the same odds, including an armed Strike and the Fate toggle.
- **Threat view** (T key / 👁 button): crosshatch on every square an enemy can attack next turn; red count badges on threatened pieces. Auto-on for one turn when your King is first threatened.
- **Last move**: from/to squares tinted + an ink-brush arrow (fades to 25% after 1.2 s). **Combat mark**: a sumi blot where a piece fell, fading over 2 turns.
- **King in peril**: a pulsing `::after` ring (transform/opacity only) and the banner "Shogun in peril · Elephant 65%".
- **Active Spells**: a chip on the affected side's strip ("SEKIGAHARA FOG −2 · until your turn") and a faint wash on protected tokens.

### 6.4 Phone layout (390×844, safe areas 47 top / 34 bottom)
```
┌──────────────────────────────────────────┐ 0
│▒▒▒▒▒▒▒▒▒▒▒▒ status bar (47) ▒▒▒▒▒▒▒▒▒▒▒▒▒│
├──────────────────────────────────────────┤ 47
│ ≡  SEKIGAHARA · R7/24  ☀▬▬●▬▬▬▬▬     ⚙  │ 44 top bar: menu · field · round · mini Sun track
├──────────────────────────────────────────┤
│ (◉) ASHOKA · Veteran       ♚♥♥♥ 🛡       │ 50 OPPONENT STRIP: avatar, King hearts + armour,
│  Prāṇa ✿✿✿○○○  ▯▯▯▯  ☸◌  WP 4/10  ···   │    Spirit, card backs (4), Fate, WP race, thinking
├──────────────────────────────────────────┤
│┌8───┬────┬────┬────┬────┬────┬────┬────┐│
││ ◍  │ ◍  │ ◍  │ ◍  │ ◍♚ │ ◍  │ ◍  │ ◍  ││
│├────┼────┼────┼────┼────┼────┼────┼────┤│  BOARD 374×374 (46 px squares)
││ ◍  │ ◍  │ ◍  │ ·  │ ◍  │ ◍  │ ◍  │ ◍  ││  tokens D=40 → ♥/★ pills
││    │    │ ▓▓ │☠80 │    │ ▓▓ │    │    ││  ▓ forts · ☠80 = kill-odds pill
││    │    │ ▓▓ │ ·  │    │ ▓▓ │    │    ││
││    │    │ ◉★ │    │    │    │    │    ││  ◉ selected (gold ring)
││ ◉  │ ◉  │    │ ◉  │ ◉  │ ◉  │ ◉  │ ◉  ││
││ ◉  │ ◉  │ ◉  │ ◉  │ ◉♚ │ ◉  │ ◉  │ ◉  ││
│└───a┴───b┴───c┴───d┴───e┴───f┴───g┴───h┘│
├──────────────────────────────────────────┤ 515
│▌YOUR MOVE · Ii Naomasa ♞ ♥2 ★1   ⓘ ↶ 👁 │ 40 CONTEXT LINE (turn banner, unit, inspect, undo, threat)
├──────────────────────────────────────────┤
│ Ki 🔥🔥🔥○○○   ⛩◉◌   WP 6/10   [Rest ✚]  │ 40 PLAYER STRIP
├──────────────────────────────────────────┤ 595
│ ┌─────┐┌─────┐┌─────┐┌─────┐  ┌──────┐  │
│ │①    ││②    ││②    ││③    │  │⬤ CMD │  │ 175 THUMB ZONE: 4 cards 70×100 (6 px gaps)
│ │[art]││[art]││[art]││[art]│  │  5   │  │     right column 44 px: Commander medallion
│ │KATANA││TEPPŌ││SEKI- ││MINA-│  ├──────┤  │     above the face-up NEXT card mini + deck count
│ │STRIKE││VOLLEY││GAHARA││MOTO │  │NEXT 4│  │
│ └─────┘└─────┘└─────┘└─────┘  └──────┘  │
├──────────────────────────────────────────┤ 770
│▒▒▒▒▒▒▒▒▒▒▒▒▒ home indicator (34) ▒▒▒▒▒▒▒▒│ 804 used of 844 (40 spare split around the board)
└──────────────────────────────────────────┘
```
- **Thumb-zone rule**: everything tapped mid-turn lives in the bottom 255 px (strips + thumb zone): hand, Strike sheet, Undo, Rest, Threat. **During play no sheet covers the board** (only the log sheet, opened deliberately, may).
- Thumb-zone states: Hand (default) · Strike sheet (tap a ringed target) · Inspect peek (long-press 450 ms, or ⓘ) · Card targeting ("Arrow Storm · choose a 2×2 block near your Bishop", Cancel) · Pass curtain (hot-seat).
- **360×640 compact**: top bar and opponent strip merge (48 px); board 352 (44 px squares, frame 0); context and player strips merge (44 px); cards 64×92; total 580 ≤ 640.
- **Browser chrome (visible height ≤ 740 px, e.g. mobile Safari at 660–750 px of `dvh`)**: the compact rules apply at any width — opponent strip and top bar merge (48 px), frame 0, the hand drops to 64×92 cards; squares = min(width ÷ N, (height − 288) ÷ N), i.e. 44 px at 360×640 and 47 px at 390×664.
- **6×6 on phone**: 61 px squares, tokens 54 px with pip arcs.
- **Tablet landscape** (600–1023 px): board left sized to height; one 340 px column right (opponent, context, panel, hand).

### 6.5 Desktop layout (1440×900)
```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ ← Hub  BATTLE CHESS · Field of Sekigahara 8×8 · vs Veteran     ☀ R7/24 ▬▬●▬▬▬▬   🔊 ⚙ ≡     │ 48
├─────────────────────────┬────────────────────────────────────────────┬───────────────────────┤
│ CHRONICLE (log)         │ (◉) ASHOKA · Veteran  ♚♥♥♥🛡  Prāṇa ✿✿✿○○○   │ ┌───────────────────┐ │
│ R7 ♞ Ii Naomasa b1→c3   │     ▯▯▯▯  ☸◌   WP 4/10      ··· thinking    │ │ [full render on a │ │
│ R6 ⚔ Yoshida×e5 d20 14  │ ┌────────────────────────────────────────┐ │ │  plinth, 220 px]  │ │
│    +0 = 14 HIT ✝ Siha   │ │                                        │ │ │ II NAOMASA        │ │
│ …                       │ │      BOARD 624×624 (78 px squares)      │ │ │ ♞ Knight ♥2 ⚔2    │ │
│ CAPTURED                │ │      in a 16 px frame (656×656),        │ │ │ ATK+1 GRD+0 ★1    │ │
│ by you  ♟♟ ♝★  = 5 WP   │ │      coordinates outside the squares    │ │ │ LORE (★ unlocked) │ │
│ by them ♟       1 WP    │ │                                        │ │ │ …  [Codex ↗]      │ │
│ SUN TRACK               │ └────────────────────────────────────────┘ │ └───────────────────┘ │
│ ☀ R7 of 24 · WP race    │ ▌YOUR MOVE  Ki 🔥🔥🔥○○○ ⛩◉◌ WP 6/10 ↶ ✚ 👁 │  ← becomes the STRIKE │
│ 6–4                     │ ┌────┐┌────┐┌────┐┌────┐  ⬤ Kobayakawa ╔══╗│    PANEL on hover /  │
│ [Surrender] [Rules ?]   │ │ ①  ││ ②  ││ ②  ││ ③  │     Defects 5  ║N ║│    click of a target │
└─────────────────────────┴────────────────────────────────────────────┴───────────────────────┘
   left rail 360                 centre 720 (strip 56 · board 656 · hand 140)        right rail 360
```
Board square on desktop: `--sq = min((100dvh − 276px) / 8, (100vw − 2·--rail) / 8 − 4px)`, `--rail = clamp(300px, 25vw, 420px)` → 78 px at 1440×900. Cards 96×134, hover lift 14 px. Right rail default ("Your army"): a grid of your living tokens with hearts; click selects.

### 6.6 Strike sheet (odds-first attack panel)
```
┌──────────────────────────────────────────┐
│ ◉ II NAOMASA ♞★ ⟶ ◍ BINDUSARA ♞ ♥3       │ attacker → defender
│ need 6+ · KILL 10% · HIT 75% · YOU BLEED 15%│ headline line (table language)
│ ┌☠┬··┬··┬╱╱┬╱╱┬■┬■┬■┬■┬■┬■┬■┬■┬■┬■┬■┬■┬■┬✦┬✦┐│ d20 strip: 20 cells, faces 1→20, coloured by band
│ ( ATK +1 )( ★ +1 )( GRD −0 )( Support −1 )│ breakdown chips (scroll) · "capped" chip at ±5
│ ┌────┐┌────┐┌────┐  ┌──────┐ ┌──────────┐│
│ │①KAT││②SAM││③MIN│  │⛩FATE │ │ ATTACK   ││ affordable Strikes (tap = live preview);
│ │+2  ││+1♥ ││ign.│  │ +15% │ │  75%  ⚔  ││ FATE toggle; ATTACK primary 96×56
│ └────┘└────┘└────┘  └──────┘ └──────────┘│
└──────────────────────────────────────────┘
```
- The mock is Tier 3: Ii Naomasa (★1) attacks Bindusara (♥3 with Gajasena) at MOD +1 (ATK +1, ★ +1, GRD 0, Support −1) → need 6+; Ichigeki makes faces 19–20 a Cut, so KILL 10%; bleed = Riposte 5 + Clash 10 = 15%.
- Preview a card or Fate → band boundaries slide (160 ms) and the % counts to the new value.
- **Commit**: tap ATTACK, or tap the same target again **only after the sheet has been visible ≥ 300 ms**. Desktop: click, Space/Enter.
- **Risky** (<55%): ATTACK turns amber, "RISKY · 50%". Never blocks.
- **Table dice**: ATTACK becomes "ROLL YOUR D20" → a 5×4 keypad of 1–20 coloured by band.
- **Inspect sheet**: long-press a token → peek (portrait crop, name, class line, stats, one-line hook, "📜 full lore unlocks at ★1"); drag up for full lore, in-match stats ("1 kill · R6 · e5"), history bullets and a Codex link. Enemy tokens add "Attack odds from your pieces" rows that select an attacker on tap.

### 6.7 Combat presentation (no modal; tap anywhere to skip in 80 ms)
**Standard 900 ms:**

| t (ms) | Board | Die | Text | Sound | Haptic |
|---|---|---|---|---|---|
| 0 | attacker lunges 35% toward the target (120 ms); board scales 1.00 → 1.06 at the target | — | odds pill pulses | `whoosh` | — |
| 80–480 | — | SVG d20 (attacker's army style) tumbles above the target: 3 bounces, 900° spin, numerals flicker | — | dice clicks per bounce | 6 ms per bounce |
| 480 | — | lands; face fills with its band colour | "14 +1 = 15" chip | `dice-land` | 25 ms |
| 480–660 | target reacts | die slides to the square's corner | **stamp** over the target: `HIT −2♥` / `SLAIN` / `CUT!` / `CLASH! −1♥ EACH` / `REPELLED · +FATE` / `RIPOSTE!` / `ARMOUR CRACKED · 1♥` (Cinzel 900, 1.6 → 0.95 → 1.0, ink-bleed) | outcome cue | outcome pattern |
| 660–900 | kill: 8 clip-path shards + attacker slides in; else attacker returns; heart pips pop; board scales back | fades | log line types in | — | — |
| 900 | **input unlocked** (stamp fades by 1500 ms, non-blocking) | | | | |

- Blows on a King use the same sequence with a 1.4× stamp and the gong cue. Speeds (Settings): Standard 0.9 s, Fast 0.45 s, Instant (stamp only).
- AI attacks show the AI's odds pill for 300 ms first, so its dice are visibly fair. AI card plays flip face-up above the opponent strip for 700 ms.
- The engine resolves before the animation; the animation is a pure function of the event list, so skipping never desyncs.

### 6.8 Juice (micro-interactions)
1. Token lift on pick (3 px, scale 1.06, shadow grows) and a 1-frame squash on drop with a wood "tock".
2. Ripple legal-move dots.
3. Odds pills count up from 0 in 200 ms on select; digits roll when a preview changes them.
4. Live d20 strip boundaries slide on card/Fate preview.
5. Played card flies along a bezier to its target and dissolves into 16 ink dots.
6. Spirit pip pops on Dawn; Vengeance Spirit flies in as a spark from the fallen piece's square.
7. Hand refill deals cards one by one (90 ms apart); the Next card flips up last.
8. The die: bounce, shadow scale, facet-shade swaps, a 4° settle wobble.
9. Hanko stamp overshoot with ink bleed and a 3% square darken.
10. Lost hearts burst into 4 red pixels and leave a shaking empty outline.
11. Star pip arcs from the kill square to the killer's rim (400 ms); the third star triggers the Legend sheen and 12 petals (sakura / lotus).
12. Captured tokens shrink to flat icons and arc to the tray (desktop) or the WP number (phone); WP ticks per digit.
13. Ink-brush last-move stroke (dash-offset 260 ms).
14. Turn banner wipes left → right in the new army's colour with a taiko tap on your turn.
15. Peril "lub-dub" pulse on a threatened King.
16. Promotion flip: rotateY 180°, crown badge appears, gold ring flash, ascending arpeggio.
17. Undo rewind: tokens retrace their trails backward with a paper-flip sound.
18. Spring-back on an illegal drop with a square-border shake; disabled cards shake 3× with the reason toast.
19. Armour crack: the King's brass shield chip splits in two and falls away.
20. WP race: when a capture brings a side within 2 WP of the target, its WP chip pulses until the end.
Campaign extras: fog edge burns back with an ember rim; hunters drop onto their HQ tile; the Matsuo beam tilts with a wooden creak; coins arc into the silver counter; Night darkens and Dawn wipes it away.

### 6.9 Audio (WebAudio, synthesized; no audio files)
One `AudioContext`, created on the first `pointerdown`/`keydown`. Every pluck and bell is computed **once in plain JS into an `AudioBuffer`** at first gesture (no DelayNode feedback loops — they can't pitch above ~375 Hz) and replayed with `AudioBufferSourceNode`. Master → SFX gain → compressor. Settings: master volume, mute (`M`).

| Cue | When | Recipe |
|---|---|---|
| `tap` | button | sine 880 Hz, 40 ms |
| `pick` / `place` | token lift / drop | bandpassed noise 1.8 kHz 25 ms + sine 520 Hz / noise 900 Hz 40 ms + sine 180 Hz |
| `dice` | tumble | 6–9 highpassed noise clicks, 40–70 ms apart |
| `dice-land` | die settles | sine 120 → 70 Hz 90 ms + click |
| `hit` | Hit | taiko: sine 95 → 50 Hz 200 ms + lowpassed noise |
| `kill` | piece destroyed | `hit` + highpassed shatter noise 250 ms |
| `clash` | Clash | two metallic clangs (523/1307/2093 Hz partials) 60 ms apart |
| `repel` | Repelled | one clang (659/1650/2637 Hz) |
| `cut` | Heaven's Cut | `hit` + pre-rendered bell at the faction scale's top note |
| `armour` | Royal Armour cracks | gong: 98 + 147 + 311 Hz, 1.4 s decay |
| `star` | star gained | two plucks (5th, octave) in the faction scale |
| `turn` | your turn | singing bowl 440 + 1102 Hz, 1.2 s |
| `victory` / `defeat` | match end | taiko roll + pentatonic run / breathy falling tone |
| `heat` / `check-ok` / `check-fail` | campaign | *hyōshigi* clappers / pluck up / pluck down |

Faction scales: Tokugawa *in* scale D–E♭–G–A–B♭ (koto pluck); Maurya C–D♭–E–G–A♭ (sitar-ish pluck with a buzz). **Haptics** (`navigator.vibrate`, Android; toggle): select 8 · move 12 · illegal [20,40,20] · die land 25 · hit 35 · kill [30,30,60] · cut [20,20,20,20,90] · clash [40,30,40] · riposte [60,40,60] · peril [80,60,80] · victory [30,40,30,40,120] · Heat up [25,25,25].

### 6.10 Accessibility
- Army identity in 4 channels: rim shape, base value (black/ivory), hue, crest; plus the class glyph on every token.
- Outcomes: colour + pattern + text in every stamp and strip cell. Odds: ring style + number.
- Contrast: body text ≥ 4.5:1; UI graphics ≥ 3:1 via the 2 px ink outline and dark odds pills.
- Targets ≥ 44×44 CSS px; board squares ≥ 44 px at 360 px width; keypad keys 60×40 in 64×44 hit areas.
- Screen reader: board `role="grid"`; each square `aria-label` like "e4, Tokugawa Knight Honda Tadakatsu, 2 of 2 hearts, 1 star" / "d6, Maurya Pawn, attack: kill 80 percent"; combat announced in an `aria-live="polite"` region; peril announced assertively.
- Keyboard: full play (arrows move a cursor; Enter/Space select/move/attack; type "e2" then "e4"; `1`–`4` cards; `F` Fate; `R` Rest; `C` Commander; `I` inspect; `T` threat; `L` log; `Z` undo; `M` mute; `Esc` close; `?` shortcuts).
- Motion: honours `prefers-reduced-motion` plus a Settings override; nothing flashes faster than 3 Hz.
- No time pressure vs AI; encounter text never auto-advances while a choice is pending.

### 6.11 Onboarding
**Tutorial (≤ 90 s, 6×6 Dhauli, seeded die, scripted AI).** Reduced armies: King, Knight, 3 pawns each. Coach: **Honda Masanobu** (Tokugawa) or **Rādhagupta** (Maurya), a 56 px token with a paper speech slip; lines ≤ 12 words; every step waits for the player; "Skip tutorial" always visible.

| Step | Coach line (Tokugawa wording) | Player does | Seed / support |
|---|---|---|---|
| 1 | "Two empires. Choose your banner." | taps a King render | army cards at half size |
| 2 | "Drag a soldier forward. Dots show where it can go." | moves a pawn c2→c3 | ghost finger loops the drag |
| — | (AI pawn steps to d4, diagonal to yours) | watches | 250 ms AI ring |
| 3 | "Every attack is a fight. Need 7 or more. Tap him." → "Kill 80%. Attack!" | taps the pawn, taps ATTACK | **forced 14 → Hit, slain** |
| 4 | "A kill earns a star. Each star adds 5%." | — | star pip ringed |
| 5 | "Spend Ki on a card. Katana Strike: +10%. Play it, then strike." (Maurya: "Spend Prāṇa on a card. Garuḍa Kick: +5%. Play it, then strike.") | taps the card, attacks the enemy Knight with your Knight | strip 75 → 85 (Maurya 75 → 80); **forced 3 (Maurya 4) → total 6, Clash** |
| 6 | "Clash! Both bleed. Attacks can cost you hearts." | — | heart pips pulse on both |
| 7 | "Slay their King, or take 7 War Points, to win." | — | King + WP race highlighted |
| 8 | "You command now. Undo is free until a die is rolled." | plays on freely | ↶ pulses once |

Completion: +20 Renown, the chosen King's Codex page, then "Play a full battle (Dhauli 6×6 vs Rookie)". The tutorial seeds are engine test fixtures (BUILD_SPEC §2.5 `TUTORIAL` and §12.1 test 20).

**Just-in-time hints** (one per turn max, each once, dismissed by acting): first Repelled ("Missed? You earned Fate: +15% on any future roll") · first wound ("Rest heals 1♥, uses your turn") · first fort entered · first card affordable · King first threatened · Royal Armour first cracked ("The armour is gone for good") · within 2 WP of victory · Commander affordable (Tier 3) · first campaign Heat 3 ("A hunter is coming. Red arrows show its next step").

### 6.12 Screens and flow
`#/hub` → (`#/setup` → `#/match` → `#/results`) · `#/campaign` · `#/codex` · `#/settings` · `#/rules` (printable). Every screen has ← Back wired to browser history (Android back works). Autosave after every action; "Continue" on the hub.

**Hub (phone)**: lamp-lit table, logo in a 220 px brass medallion, tagline "Chess · Fight · History · Magic", full-width **CONTINUE** (or **PLAY · Tutorial 90 s** on first launch), then a 2-column grid of brass plaques (56 px): Quick Battle · Campaign · Custom Battle · Hot-seat · Codex n/N · Rules & Print. Renown banners for both armies.
**Setup**: segmented rows (44 px segments): Opponent [Rookie][Veteran][Warlord][👥] · Field cards (mini diagrams with forts, "≈ 8 min" / "≈ 4 min") · Army cards (King render on a plinth, name, date line, style tag "Lethal" / "Durable", trait chip, Commander chip) · Rules [Clash][Command][Legends] · Deck (Tier 3) · Dice [App][Table] · **TO BATTLE**.
**Deck screen** (Tier 3): 8 slots (2×4), average cost, the 15-card pool grid with locked silhouettes and their unlock level, type filters, [Starter] [Save]; inline warning "Deck needs 8 cards (6/8)".
**Card face** (70×100 phone, 96×134 desktop): cost gem (flame / lotus) · type icon · art window (55%) · name (caps) · one-line full-English rule on the first two matches, shorthand after. Type colours: Strike `#B23A2E` ⚔ · Tactic `#2E6E8E` ♟ · Spell `#6A4C9C` ☁ · Rally `#3E8E4E` ✚.
**Results**: banner drop, VICTORY / DEFEAT (no red shame screen), "Sekigahara · Round 13 · 10 War Points", the Chronicle scroll (lines appear 250 ms apart), MVP token, stat chips (attacks · hit % · best roll), Renown bar fill and unlocks, [REMATCH] (primary) [Setup] [Copy Chronicle] [Hub]. After a loss: a tip chip ("Try Dhauli 6×6 · 4 min" or "Rookie?" after 2 losses in a row).
**Settings**: volume/mute, haptics, combat speed, AI speed, dice mode, text size, reduced motion, training wheels, reset hints, reset progress (typed "RESET"), export/import save (JSON file).
**Rules page**: the board diagram, the Clash strip, the class card, the tier lists and all 30 cards; prints cleanly via `@media print` (Ink skin) — the tabletop proof inside the build.

### 6.13 Campaign screens
**Map look**: a painted war map on washi: road `#E9DDBF` with a dashed brass centre line, paddy `#C9A65A` with stubble stripes, forest `#4E6B3F` with ink tree glyphs, mountain `#7D7466` with contour rings, river `#4F7FA3` with ripples; location = base terrain + a 30 px icon disc (`assets/places/*`, flats or emoji: 🍶 inn, ⛩ shrine, 🏯 HQ, 🌾 village, 🔥 kiln, ⛵ ford, 🚧 checkpoint, ⇦ exit). **Fog**: unrevealed areas under a plain paper-coloured CSS fade that recedes when explored (no turbulence filter). Tokens: hero 36 px white/gold rim; patrols 26 px faction rim with a dotted next-step arrow; hunters 28 px with a red pulse and a solid red next-step arrow; sentries with a violet ring on B8; ❓ brass coins.

**Phone (390×844)**
```
┌──────────────────────────────────────────┐ 47 safe area
│ ≡  ◔ DAY 2 · SNAKE   🪙9  ⛩⛩⛩▢▢  ♥♥♥ ✦✦ │ 44 TOP BAR: Hour ring, silver, Heat pips, Wounds, Inspiration
├──────────────────────────────────────────┤
│ 📜 M2 · TWO LETTERS ▸  Kuroda's letter → C9│ 36 MISSION TRACKER (⌖ centres the objective)
├──────────────────────────────────────────┤
│   A    B    C    D    E    F    G    H   │
│1 ▲▲  [⛺]  ▲▲  [⇧]   🌲   🌲   ▲▲   ▲▲   │ MAP 8×10, tiles 46 px → 368×460
│2 ▲▲  🌲  [🌿]  ══   🌲  [🔥]  🌲   ▲▲   │ reachable tiles glow brass; "+1" on road-bonus tiles
│3 🌲 [🏯W]  ░░ [🏯E] [🔫]  ░░   ░░   🌲   │
│4 🌲  ░░ [⛺W]  ░░   ░░  [🍑]  ░░  [🏯E] │
│5 [⇦] [🚧] ══  (◉)══ ══  [🐴] ══   ══   │ (◉) hero on D5
│6 🌲 [⛏W] [🌾] ░░   ░░  [⛩]  🌲   ≈≈   │
│7 [🌾] ░░  ░░  [🏚]  ░░   🌲  [⛰W]  ≈≈   │
│8 ▲▲ [🏯M] ▲▲   ░░  ◍→  🌲  [⛵]  ≈≈   │ ◍→ patrol and its next step
│9 ▲▲  ▲▲  [⛺M] ══   ░░   ░░   ≈≈  [🏯W] │
│10▲▲  🌲  🌲  [⇩]   ░░   🌲   ≈≈   ≈≈   │
├──────────────────────────────────────────┤ 587
│ ── SEKIGAHARA POST TOWN · contested       │ BOTTOM SHEET · PEEK 160 px: tile, owner rim,
│ ┌──────────┐┌──────────┐┌──────────┐      │ the 3 most likely verbs with odds
│ │🗣 TALK    ││🔍 INVEST. ││🛒 SHOP    │      │
│ │DC12·need9 ││DC8·need6 ││inn · mkt │      │
│ └──────────┘└──────────┘└──────────┘      │
│ [ ⚑ Standing ]  [ 👥 Crew 5/7 ]  [ ⏭ End ] │
└──────────────────────────────────────────┘ 781 (+34 home)
```
- Sheet heights: Peek 160 · Half 420 (location: services with prices, NPC chips, jobs) · Full 760 (tabs Crew · Inventory · Journal · Standing). Flick > 0.5 px/ms snaps to the next height.
- **Heights < 740 px** (iPhone SE, 360×640): the tracker merges into the top bar, Peek shrinks to 112 px (2 verbs), tiles = min(width ÷ 8, (height − 44 − 112 − safe areas) ÷ 10); if the map still overflows it scrolls vertically with the hero kept centred.
- **Standing drawer**: bars −3…+3 for East / West / Matsuo (each shown once it first moves); the **Matsuo Scale** as a brass balance beam (rotate = value × 3°; West end blue, East end gold, violet marker), introduced on Day 2.
- **Encounter sheet** (half height; map dimmed to 70% above): portrait (64 px token, faction rim), name and faction · Standing · Heat, the dialogue line (Alegreya italic, typed 28 chars per 100 ms, tap to complete), then option rows (56 px): verb icon, line, "DC 11 · TONGUE −1 · need 12+ · 45%", odds bar; certain outcomes read "sure"; risk tag ⚠ shows the failure consequence on hold. The check plays **inside the row**: d20 tumbles 600 ms, chips appear one by one ("16 + STEEL 3 + Arquebus 2 = 21 vs 13"), ✓ / ✕ stamp, consequence chips ([West −1] [Heat +0]); on a failure with Inspiration left, **[✦ Reroll · 2 left]** stays until chosen. A **Continue ▸** appears only here (reading the line matters) and auto-closes after 2.5 s if untouched.
- **Heat feedback**: the new pip slams in, clappers sound, a 15% seal-red edge flash for 200 ms; at 3+ the hunter drops onto its HQ tile and draws its first arrow.
- **Night ledger** (~20 s, skippable): the map darkens; a paper ledger slides up line by line (raid result, income, upkeep, healing, Heat −1, Matsuo drift, missed missions, new ❓); Dawn wipes the darkness away.
- **Skirmish transition**: the tile zooms 1 → 2.2 (400 ms) and cross-fades into the 6×6 board (Paper/Ink skin, terrain squares); the crew deploy tray slides up (tap a crew card, then a home-row square; Auto-deploy).
- **Desktop campaign (1440×900)**: left rail 340 (crew cards with level, XP pips, wounds; Stratagems; inventory), centre map at 80 px tiles (640×800), right rail 340 (mission card, Standing, Matsuo beam, journal); encounters open in the right rail so the map stays visible. Keys: `1`–`7` verbs, `J` journal, `C` crew, `I` inventory, `Space` end turn.

### 6.14 What each UX problem from the recording became
| Problem (video / code) | Fix |
|---|---|
| Board a third of the width, half the screen black | phone board 42% of the device area, desktop 33% (from ~11%) with live rails |
| No turn indicator, log, odds or score | permanent HUD: turn banner, Sun track R/24, Spirit, Fate, WP race x/10, captured tray, Chronicle log |
| Tile art fights the checkers; armies look alike | round tokens, rim shape + base value + hue + crest, 2 px ink outline |
| Only the hovered square highlighted | legal dots, odds-ringed targets, threat view, last-move trail, peril pulse |
| Blocking combat modal, Continue, d6 icon with d100 number | on-board 0.9 s sequence, always a d20, odds first, tap to skip |
| "SHIELDED!" far from the action | stamps land on the target square; the log echoes |
| Dev dropdowns as the main UI | setup screen + Settings; no dropdowns in play |
| Desktop only | phone-first single DOM with a thumb zone |
| Lore as a text wall | Codex unlocked by play; hooks in the Inspect sheet |
| Restart loses the game; no way back | ← Back everywhere, autosave each action, Continue |
| Castling dialog freezes rooks | drag the King 2 squares; no dialog |
| Human can move AI pieces during its delay | input lock + "thinking" dots |
| No mute; AudioContext before a gesture | lazy AudioContext, `M` mute |

---

## 7. Physical tabletop edition: "BATTLE CHESS · Sekigahara × Kalinga"

| Component | Qty | Spec |
|---|---|---|
| Game board | 1 | Double-sided, 6-panel fold, 50 × 50 cm. **A**: Sekigahara 8×8 (56 mm squares), forts c4/f4/c5/f5, Sun track 1–24, two Spirit tracks 0–6, two WP tracks 0–10, the **Clash strip** ("need 7+") on each player's edge. **B**: Dhauli 6×6 (72 mm squares), forts b3/e4, Sun track 1–16, WP tracks 0–7, same printed aids. |
| Unit tokens, Tokugawa | 17 | 38 mm round, 4 mm acrylic, **die-cut 8-notch rim** (readable by touch); render art, class glyph, stat line `♥ ⚔ ATK/GRD`, King token with a flip-over armour marker. 8 Ashigaru, 2 archers, Ii Naomasa, Honda Tadakatsu, 2 Castellans, Onna-musha, Ieyasu, 1 spare pawn. |
| Unit tokens, Maurya | 17 | Same, **die-cut 12-scallop rim**. 8 Padāti, 2 archers, Chandragupta, Bindusara, 2 Wardens, Asandhimitra, Ashoka, 1 spare pawn. |
| d20 | 3 | 1 crimson/black, 1 saffron/gold, 1 ivory (Arjuna Spirit's second die; King's Duel) |
| Wound cubes | 30 | 8 mm red cubes placed on the square's corner (move with the token in one hand) |
| Star washers | 16 | gold washers stacked under a token (0–3 visible from the side) |
| Crown rings | 4 | slipped over a promoted pawn |
| Fate tokens | 4 | 2 *omamori* charms, 2 *karma* beads |
| Status markers | 22 | 3 Stun (lotus), 8 Pacified (wheel), 2 Guard (shield), 2 Turncoat rings, 2 Shield (Dhamma Shield), 2 Last Stand, 3 Spell tiles (Sekigahara Fog / Nagashino Stakes / Monsoon of Kalinga). **A played card goes to the bottom of its deck at once; a lasting card effect is tracked by its marker, removed at the card owner's next Dawn; Stun and Pacified clear at the End of the affected piece's owner's turn (§3.4)** — card order matches the app. |
| Spirit cubes, WP cubes, Sun disc | 5 | |
| Battle Cards | 30 | 15 per army, 63 × 88 mm; starter 8 marked with a seal |
| Commander cards | 2 | Kobayakawa Defects, Dhamma Vijaya |
| Trait cards | 2 | Ichigeki, Gajasena |
| Field Name cards | 16 | 8 per army |
| Reference cards | 2 | Front = **Tier 1** (strip, class table, Royal Armour, Rest, WP values). Back = **Tier 2** (Spirit, Fate, Support, forts, Dusk) and the advantage line for Arjuna Spirit and the Peach: "Advantage: Hit 75% → 94%, 70% → 91%, 65% → 88%". |
| Chronicle pad | 1 | 50 sheets with tick boxes for beats |
| Rulebook | 1 | 12 pp in three tiers (pp. 1–4 Clash, 5–8 Command, 9–12 Legends) + a 24 pp **Codex** |

Every rule resolves with these components and no device: the only arithmetic is summing up to eight printed terms (ATK, ★, Support, Strike, Fate, GRD, Fort, a Spell; campaign: Level edge), clamping to ±5, adding that once to the d20 and comparing with 4, 6 and 7; Support is counted by looking at the 8 squares around the target. Play time: 6×6 12–15 min, 8×8 20–30 min. The campaign box is a separate future product (3–4 h solo book game; needs no extra mat — it uses board side B — but does need a hunter-movement card).

---

## 8. Balance contract (the build must satisfy these)

### 8.1 Engine invariants (Node unit tests)
| # | Invariant |
|---|---|
| C1 | `odds()` hit chance = clamp(70 + 5·MOD, 45, 95) for MOD −8…+8 (clamped ±5); band face counts equal the §3.6 strip face for face; every displayed % is a multiple of 5. |
| C2 | MOD components as §3.6; stars ≤ 3; Support ±2 (Tier 2+ only); Level edge ±2 (campaign only); Fort −1 (Tier 2+); Fate +3; total clamped ±5. |
| C3 | Face 1 → Riposte (ranged bishop: Repelled, no Fate). Face 20 → Cut (Ichigeki: 19 too, Tier 3, Tokugawa only). Both independent of MOD. |
| C4 | Royal Armour: an armoured King never drops below 1♥ from one attack/effect; any lost heart cracks it; healing never restores it. Queen face-20 vs an armoured King → ♥1 and cracked. Pawn vs armoured King: P(kill) = 0. |
| C5 | Cards: ≤1 direct damage per target; ≤4 enemy pieces affected; never destroys an armoured King; only Kali Kill converts Hit → destroy; deck average 2.0–2.4 (refuse > 2.75); Kobayakawa targets only a Pawn or a 1♥ Knight/Bishop touching a friendly piece. |
| C6 | Spirit ∈ [0, 6]; +1 at own Dawn; Vengeance +1 per own piece destroyed; ≤1 card or Commander per turn; Commander once per match; cards only before the action. |
| C7 | Fate ∈ [0, 2]; earned only when an attack deals 0 damage to the defender and was not ranged; spending = +3 MOD. |
| C8 | Stars: +1 per kill only; cap 3; at 3★ +1 max heart and heal 1. |
| C9 | WP: P1 N2 B2 R2 Q3 (promoted Q3, promoted N2) + carried ★; WP target 10 (8×8) / 7 (6×6) ends the game at once; Dusk after round 24 / 16 = WP + forts + enemy King missing hearts (Tier 1: WP only); tie → King's Duel. |
| C10 | Determinism: same seed + same action list → identical state; die = f(seed, ply, k); undo never re-rolls and is refused once any die was rolled since the human's last action. |
| C11 | The UI renders `odds()` output only; a test compares 1,000 random positions' UI model with `odds()`. |

### 8.2 Statistical regression (Monte Carlo in CI, N = 200k)
| # | Metric | Band |
|---|---|---|
| S1 | each cell of the §3.6 hit and kill tables | ±1 pt |
| S2 | Pawn → fresh Queen: Queen loses ≥1 heart (Hit 65 + Cut 5 + Clash 10) | 79–81% (exact 80) |
| S3 | attacks to slay a fresh King (pawns / knights / queens) | 3.6–4.6 / 2.4–3.0 / 2.2–2.8 · one-roll regicide 0 |
| S4 | P→P one-attack kill rise from 0★ to 3★ | +15 pts exactly |

### 8.3 Self-play contract (`tools/selfplay.js`, Warlord vs Warlord, real engine with cards, ≥ 2,000 games per seat × army, Tier 3 unless stated)
| # | Metric | Band | Knobs if outside (in order) |
|---|---|---|---|
| P1 | first-player win rate, each board | **48–52%** | P2 starts with 1 Fate → P2 Spirit start 2 → 3 → Dusk tie goes to P2 |
| P2 | each army's win rate over both seats | **47–53% at Tier 2 and at Tier 3, each board** | Tier 2, in order: (1) Arrow Storm Bishop range (applied in v1.1); (2) Arrow Storm: "Kings are never affected"; (3) Teppō Volley "+ the number of your Pawns touching it" → "+1 if two or more of your Pawns touch it"; (4) Maurya starter: Lion Capital Banner replaces Elephant Stampede and Tiger Rage replaces Arjuna Spirit (on 6×6 those two depend on a single Knight / Bishop; the swapped-out cards take the unlock slots). Tier 3: §3.12 knobs |
| P3 | median match length | 8×8 **11–20 rounds**; 6×6 **6–13** | WP target ±1; Fort GRD |
| P4 | ending mix (Tier 3) | WP target **60–92%**, regicide **5–35%**, Dusk **≤ 15%** | King GRD +2 → +1 (raises regicide); Dusk ±2 |
| P5 | snowball | first-kill side wins ≤ 60%; 8×8: side ≥ 4 WP ahead at round 8 wins 58–80%; 6×6: side ≥ 3 WP ahead at round 5 wins 58–80% | Vengeance +1 → +2 |
| P6 | upsets | ≥ 20% of Queen deaths by Pawns; ≥ 1 Legend in 30–80% of games | Queen GRD; star cap |
| P7 | card flow (8×8) | 6–12 cards played per side; Spirit wasted at cap ≤ 1.5 per side | Spirit cap 6 ↔ 7 |
| P8 | card health | no card in > 80% of Warlord-optimised decks; no card with win-rate-when-played > 58% (2,000+ plays) | re-cost by the 0.25 hearts-per-Spirit budget |
| P9 | AI ladder | Veteran beats Rookie ≥ 65%; Warlord beats Veteran ≥ 60% | search depth, noise |
| P10 | King aggression | King-initiated attacks ≤ 15% of Warlord attacks | King ATK +1 → 0 |
| P11 | campaign finale | an L2-average crew (hero + 5) wins Finale A and B **45–60%** vs Veteran | enemy levels ±1 |
| P12 | human pacing (playtest, n ≥ 10) | vs AI 8×8 median 6–10 min; 6×6 3–5 min; first-session win vs Rookie 60–75% | AI beat delay; training wheels |

Card budget for any future card: ~0.25 expected hearts swung per Spirit (1: +2 MOD or a tempo move; 2: +1 damage, a 50% 1-damage roll, heal 1, −2/−3 MOD defence, push/stun; 3: rule-bending Strike, heal 2, swap; 4: multi-target or destroy-on-Hit; Commander 5: army-level, 2.0–3.0 hearts).

**Self-play run, 2026-12-01** (`tools/selfplay.js`, Warlord vs Warlord, starter decks, 1,000 games per board × tier — half the 2,000-per-seat×army contract, for time; ± is the 95 % interval). No balance knob was changed: every candidate below either failed to move P2 or would break the frozen unit tests (starter average 2.125, King GRD in odds #3 / S3, Spirit start 1/2 in match #15).

| | 8×8 T2 | 8×8 T3 | 6×6 T2 | 6×6 T3 |
|---|---|---|---|---|
| P1 first player | 47.9 % ±3.1 ✗ (edge) | 50.2 % ✓ | 49.1 % ✓ | 48.1 % ✓ |
| P2 Tokugawa / Maurya | **67.9 / 32.1 ✗** | 52.6 / 47.4 ✓ | **76.9 / 23.1 ✗** | **64.5 / 35.5 ✗** |
| P3 median rounds | 14 ✓ | 13 ✓ | 9 ✓ | 10 ✓ |
| P4 WP / regicide / Dusk | 94 / 5 / 1 | **93.2 / 5.3 / 1.5 ✗** (WP > 92) | 95 / 2 / 4 | 88 / 7 / 5 ✓ |
| P5 first kill wins · lead wins | 64 · 90 ✗ | 55 · 80 ✓ | 43 · 87 ✗ | 46 · 80 ✗ (edge) |
| P6 Queen deaths by Pawns · Legend | 35 · 41 ✓ | 27 · 51 ✓ | 38 · 8 ✗ | 33 · 17 ✗ |
| P7 cards/side · Spirit wasted | 6.8 · 2.8 ✗ | 6.7 · 1.15 ✓ | (4.7 · 0.9) | (4.9 · 0.4) |
| P10 King-initiated attacks | 1.0 % ✓ | 1.3 % ✓ | 3.6 % ✓ | 4.2 % ✓ |

P9 (6×6 T3, n = 400 each): Veteran beats Rookie 81 % ✓; Warlord beats Veteran 62 % ✓. P11/P12 are not measured by the tool.
**P2 diagnosis:** swapping the two starter decks flips 6×6 T2 from Tokugawa 76 % to 24 %, so the Tier-2 gap is the decks; at Tier 3 Gajasena closes it on 8×8 but not on 6×6 (one elephant). The Tier-2 knobs were measured in scratch (240–400 games): (2) + (3) → 75.5 % on 6×6; (4) → 76.5 % on 6×6 and 74 % on 8×8 with (2)+(3); cost-neutral Tokugawa re-costs (Katana 2, Teppō 3, Minamoto 2, Arrow Storm 3) → 66–76 %. The stronger the AI, the larger the gap (8×8 T2: 56 % with 12 × 8 beams, 68–70 % with 16 × 12). The Maurya starter needs a Tier-2 answer to Teppō Volley / Arrow Storm (its Strikes depend on the lone Knight/Bishop on 6×6); that is a card-design change outside the knob list, left to the design owner. P4 (8×8 T3) and P5 have code-side knobs (King GRD → odds tests; Vengeance → engine).

### 8.4 Economy contract
| # | Metric | Band |
|---|---|---|
| E1 | Region 1 Lite, typical player: wishlist affordability | 60–80% |
| E2 | silver earned per region | 50–65; median silver after any Night ≤ 12; desertion in ≤ 5% of runs |
| E3 | Renown: all pool cards for one army unlocked by | ≤ 25 matches for a typical player (≈ 28–34 Renown per match; one army) |
| E4 | no premium currency, timers, energy, chests or hidden-odds rewards anywhere in the code | must hold (grep test) |

---

## 9. Future (designed or proposed, deliberately not in v1)
Each item keeps its design in the council archive and comes back in this order once v1 meets the contract.

1. **Duel of Champions** (rules.md §13.1) — with the defender's right to refuse at −1★, loser loses 2♥ (not destroyed).
2. **Field Omens** (Sekigahara: Morning Fog, Ii Naomasa charges, Noon on Mt. Matsuo, the Shimazu Breakout; Dhauli: the Daya in flood, Elephant charge, the Edict on the Rock) — re-timed to land before Dusk 24/16.
3. **Secrets** as a hidden card type, and **Summons**: Rōnin Musashi (4) — "A rōnin fights for whoever feeds him" — and Pataliputra Levy (4).
4. **Table mode** (device flat, far hand rotated 180°, double stamps; Secrets as face-up Stances).
5. **Cinematic VS strip** (1.8 s) for King blows and first Cuts.
6. Additional faction traits (Teppō Line, Wait for the Cuckoo, Arthashastra, Kalinga Remorse) and **Desperate Hour** (threshold 3 on 6×6, 5 on 8×8) — only if self-play shows a need.
7. **Mirror matches** with a Western Army skin set (King: Ishida Mitsunari, `jp-king`) and a Kalinga skin set.
8. Cosmetic **Mastery** per character; board skins (Pataliputra Sandstone, Ink Map); colour-vision presets (Okabe–Ito); left-handed mirroring; Atkinson Hyperlegible font; ambience bus; share-as-image (1080×1350 canvas).
9. Full **Print & Play** sheets (38 mm token sheets, 63×88 card sheets with crop marks).
10. Blitz chess clock for hot-seat; Web Worker / iterative deepening AI; faction AI personalities.
11. Campaign Region 1 full: Night Orders (d6 × 4 factions), Commons track, garrisons, ransom (2 × Level within 2 Days), bandit Standing and the Den's fence, intel trading with O-Kiku, Okudaira escort token, jobs J5 J6 J8 J9 J10, road events 2 5 8 9 11 14 17 18, Akabane Sōzaemon (Epic knight).
12. **Region 2 Kalinga** and **Region 3 Yucatán 2069** (§4.26); Region 3 needs 12 renders.
13. Future armies (no art yet): **Khalsa**, led by Banda Singh Bahadur (1670–1716) or Hari Singh Nalwa (1791–1837) — the Gurus appear only in Codex text, never as pieces or portraits; **Sengoku West** (Ishida's coalition).
14. 10×10 / 8×10 boards from the Miro notes.
15. Online play. (Web3, tokens, NFTs and paid currencies are **out of scope for this product**, not merely deferred.)

---

## 10. History notes and content rules
- Dates used: Gifu fell 29 Sep 1600 (Keichō 5/8/23); Sekigahara 21 Oct 1600 = Keichō 5/9/15; Kuise River 9/14; Ishida executed 6 Nov 1600 at Rokujō-gawara; Torii Mototada held Fushimi ~11 days and died there; Ii Naomasa died 1602 of the Shimazu-pursuit wound; Ōshima Mitsuyoshi 1508–1604; Okuni's kabuki 1603; Musashi's first duel at 13 vs Arima Kihei; Rock Edict XIII 100,000 / 150,000; Chandragupta's 500 elephants to Seleucus c. 303 BCE; Megasthenes' 570 towers / 64 gates and 9,000 elephants; Tushaspa at Girnar; *Arthashastra* 1.21 armed women guards; the 1281 typhoon off Takashima, Imari Bay.
- The Tokugawa roster is "the Eastern Army of the **1600 campaign**": Torii died at Fushimi, Honda Masanobu and Sakakibara Yasumasa marched with Hidetada and missed the battle, Komatsuhime was at Numata. The Codex says so.
- Hattori Masanari in the Codex is "the younger (正就), son of the famous Hanzō Masanari (正成)".
- Kobayakawa Hideaki: nephew of Hideyoshi's wife Nene, adopted by Hideyoshi; the designated heir was Hidetsugu.
- The Maurya roster spans three generations (322–232 BCE) on purpose; token cards carry the dates.
- Removed anachronisms from the old build: Oda Nobunaga (d. 1582) and Takeda Shingen (d. 1573) as Tokugawa knights; Gupta-era kings as Maurya knights; Mahābhārata heroes as pawn names; Lady Tsukiyama "committed seppuku" (she was executed).
- Content rules: no modern slang in period dialogue; no real religious or ethnic community cast as enslavers; Sikh Gurus are never depicted as pieces or portraits; "Banzai" and "Kamikaze" are not used as attack names; every Codex page has a source line (e.g. "Rock Edict XIII", "Megasthenes, *Indica*") and labels traditions as traditions (the persimmon, the arquebus volley at Matsuo, Ōshima's age, the Momokubari peaches of 672, Ōtani's tea bowl, Shima Sakon's half-stipend, and the Shimazu grievance: they felt abandoned at Sunomata and rebuffed over a night attack at Ōgaki).
- Takenaka Shigekado (1573–1631), son of Takenaka Hanbei, was lord of Bodaiyama and fought for the East beside Kuroda Nagamasa at Maruyama; he was not Kuroda's quartermaster.

---

## Changelog (v2 redesign, core rules)
- **v2 (`docs/REDESIGN.md`, binding where it differs):** the shipped game uses the new tiers `basic` (guided match, vs Friend, campaign) and `quick` (Quick Battle, with the fixed 8-card `ARMIES.*.deck`). Both switch off forts (no castles on the board), Riposte (face 1 is a plain MISS), Rest and the promotion choice (always a Queen); every standard-board troop is a named character (`ROSTER`, 32 names EN + RU, stamped as `p.rid`/`p.persona`) and counts its K.O.s (`p.kos`). Tiers 1–3 below are unchanged legacy rules. Self-play, 400 Normal-vs-Normal games on `quick`: 8×8 Tokugawa 53.0% / Maurya 47.0%, 6×6 Tokugawa 50.5%; no deck swap needed.

## Changelog (audit pass)
v1.0 → v1.1. Source: `council/audit.md` (60 findings) and `council/sim/audit_sim.js`. BUILD_SPEC v1.1 carries the same changes as JS literals.

**Balance**
- Arrow Storm (T15): the 2×2 block must have a square within 2 squares of one of your Bishops (sim: Tokugawa 59.6 → 53.6% on 8×8 T2). BUILD target kind `block2x2NearOwnBishop`.
- P2 now applies at Tier 2 and Tier 3 on each board. The Tier-2 knobs are listed in order and **not pre-applied**, because the sim AI is 1-ply: Kings immune to Arrow Storm, the Teppō "+1 if ≥2 Pawns" nerf, and the Maurya starter swaps.
- Band corrections:
  - S2: 79–81%.
  - P4: WP 60–92%, regicide 5–35% (Tier 3); the knob is now King GRD +2 → +1.
  - P5: 8×8 at R8 58–80%; 6×6 ≥3 WP at R5.
  - E2: 50–65.
  - E3: ≈28–34 Renown per match.
- Royal Road may not reach the far rank. A Turncoat pawn can't promote.
- §1.3 is replaced with the audit sim. The economy port was re-run without Future ransoms: 55–62 silver earned and 61–78% of the wishlist bought, inside E1/E2.

**Rules added**
- WP for non-blow deaths goes to the other side, with no star.
- "On a Hit" includes a Cut.
- A beaten hunter respawns only after Heat drops below its spawn level and rises again.
- No raids after the Den is beaten.
- Effect rolls are 50% except Teppō.
- Volley kill footnote, plus a +1-damage Strike line.
- Definitions for army, army-owned and HQ closed.
- What runs during the night march.
- Rumours cost 1 silver.
- Kuise Ford: max 5 steps.
- The B8 sentry check applies at night.

**Contradictions fixed**
- Raid now runs before income.
- Bounty: −3 with East or West → Heat floor 2.
- Checkpoint toll is 2 (3 at Heat ≥ 2). The forged pass now works on patrols too.
- Missions: `day=N` starts, plus Night deadlines.
- F4 becomes East on Day 5, with Ieyasu there.
- Lineups marked "no scaling"; Battle Line `scale:false`.
- Fog is applied once.
- Patrol Sneak uses terrain.
- Moxa and the straw hat are consumed on use.
- Heat +2 for beating Sakon or Hiraoka.
- The M5 picket covers A7/B7/C7.
- Section refs, R23 wording and Tier-2 default corrected.
- Peril example is 65%.
- Phone CSS: overrides at ≤380 px wide and ≤740 px tall, and a 390×664 check.
- Audio limit: ≤1.5 s per cue, ≤6 s total.
- Stray Sun-track text deleted.
- Codex endings: 3. `{class}` placeholder declared. Shimazu Camp: Talk and Investigate only.

**Data**
- Codex hook, facts and source for the 14 campaign people.
- R41 now covers real people only; fictional rank-and-file are name-plated skins.
- Default-portrait rule.
- M1 coach lines.
- Half-bribe and Lie low DSL.
- `refugees` NPC; `ieyasu.westLean` trigger.
- Table: 22 status markers, played cards go to the deck bottom at once, the "up to eight terms" head-math line, and printed advantage odds.

**History**
- Takenaka Shigekado: lord of Bodaiyama, not Kuroda's quartermaster.
- Labelled as traditions: the Momokubari peaches, Ōtani's tea bowl and the Shimazu grievance.

**Corrected or rejected parts of findings**
- §6.6 mock: KILL is 10%, not 5%, because ♥3 Bindusara means Tier 3, where Ichigeki applies. The strip also had 19 cells; it now has 20.
- M1 coach: Musashi vs Kanbei (L2) is MOD +1, not +2. The forced Clash is now face = 6 − MOD.
- "Garuda Kick on a Knight" is dropped from the 1-STR line, because Knights have STR 2.
- The C9 approach to B8 is left open on purpose; the night sentry check covers it.
- Lie low also gets the terrain Sneak bonus (§4.8).
- No rule change for P7 Spirit waste; it depends on the AI.
- `council/economy.md` is not edited.
