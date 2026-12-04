# Game mechanics V2 — spec (owner-approved 2026-12-03)

Owner: «сделай версию 2 по лучшим примерам… у пешки 3 жизни… дары: кнопка распределить рандомно либо вручную drag and drop».
V1 stays playable: settings toggle **Механика / Mechanics: V1 · V2**. **Default V1 again** (owner 2026-12-04): old saves holding
the former default 'v2' are moved to V1 once (settings flag `mechV3`); a later explicit V2 pick sticks. V1 rules are frozen in
`docs/MECHANICS-V1.md` (commit 1b1fac9) and must keep passing every existing test when the toggle is V1.

Scope: every match that uses tier `v4` (Quick play, vs Friend, campaign skirmishes) reads `cfg.mech` ('v1' | 'v2').
Lessons/tutorial keep V1 (their scripts assume V1 numbers). The hub's checkers / barracks are untouched.

## 1. Equal pieces
- ATK 0, DEF 0, POW 0 for P N B R Q. **HP 3 for every piece, pawns included.**
- King: **HP 3, no extra DEF, no Royal Armour** (2026-12-04: the King is like everyone; owner round 2 dropped the armour too, `COMBAT_V2.KING_ARMOUR: false` — a KILL on him ends the match like any K.O.).
- **Cornered King:** if the King has no legal safe square (every king move is blocked or attacked), attackers get +2 vs him.

## 2. The roll — «mayhem» (owner 2026-12-04: too many wounds and misses → ~75 % of equal fights end in a KILL)
Both throw a d20. margin = (attD20 + A) − (defD20 + D). Bands (same for every class):
| margin | band (engine id) | effect | at A = D |
|---|---|---|---|
| ≤ −14 | backfire | attacker takes 1 | 5.25 % (21/400) |
| −13 … −9 | miss | nothing | 11.25 % (45/400) |
| −8 … −6 | wound (`graze`) | 1 dmg (Charge +1, Ram ×2) | 9.75 % (39/400) |
| ≥ −5 | KILL (`crit`) | all remaining HP (the King too) | **73.75 % (295/400)** |
The `hit` band is empty in V2. Modifiers push the kill rate past 75 %: a wounded defender (+1) 77.25 %, + rank 1 80.5 %.
Exact enumeration test: tests/v2-mayhem.test.js. Measured in AI self-play (10 veteran games): 70.8 % of attacks kill, 17.6 % wound
(Royal Armour cracks and armour pips included), 10 % miss, 1.6 % backfire; 90 plies per game (V1: 99).
Keep the existing battle screen, dice, bands UI and timing (owner likes the current pace); only numbers/labels change.

## 3. Growth — no cap, chess-logical
- Value: P1 N3 B3 R5 Q9 (K counts 4 for XP purposes).
- **XP** on a kill = victim value / own value; on a non-lethal blow = one third of that. (Queen kills pawn: 0.11. Pawn kills Queen: 9.)
- **Rank** thresholds (total XP): 1, 2, 4, 6, 9, 12, 16, 20, 25 … (floor((r+1)²/4)). No cap. Each rank = +1 to A.
  (Tuned by the 200-match AI sim: the original n(n+1)/2 gave a rank-3 veteran in only 26–30 % of games. Pending owner sign-off.)
- **Armour pips (defence):** every enemy attack that misses or backfires against a piece gives it 1 armour pip (shield gift = 1 pip).
  Each pip = +1 to D. Any landed blow shatters ONE pip. **Total defence bonus from all sources ≤ +3**.
- Promotion keeps XP, rank, pips, name.

## 4. Veterans stay vulnerable
- **Exposed:** after a piece attacks, it has −2 D until its own side's next turn.
- **Wounds:** attackers get +1 per HP the defender is missing.
- **Fame:** at rank 3 a piece gets a name (from its hero card) + aura; attackers get +2 vs it.
- **Bounty (2026-12-04):** killing a ranked piece gives the killer extra XP = the victim's rank (pawn rank 1 → +1, rank 5 → +5), on
  top of the normal XP (replaces the old XP/2 "Slayer" inheritance).
- **Recovery rule (2026-12-04):** a piece that was attacked and survived may not attack the piece that attacked it on its side's very
  next turn (it may move, or attack anything else). Enforced in the engine's move generation (`pendingFilter`), so the AI and the UI
  both respect it; the selected piece's blocked attacker gets no attack chip but a small «💫 recovering / оправляется» tag.
- **Grit:** each miss/backfire gives that piece +2 on its next attack roll (shown as an ember on the piece); resets after it attacks.
- **Last stand:** once per named veteran, when it drops to 1 ❤ it gets +2 D for the next attack against it (slow die + heartbeat
  if cheap; a badge + quip is enough).

## 4b. Named ranks and Legend → Queen (2026-12-04)
- Titles: 1 Battle-tested / Обстрелянный · 2 Seasoned / Бывалый · 3 Veteran / Ветеран · 4 Legend / Легенда · 5+ Immortal of History /
  Бессмертный. Shown on the character card (⭐ + title) and as a floater when a piece ranks up.
- **Rank 4 → Queen:** a non-Queen, non-King piece that reaches rank 4 (Legend) is promoted to a Queen on the spot (keeps XP, rank,
  name; full 3 ❤), with the pawn-promotion pop / sound, a «Crowned a Queen!» ribbon and a general's quip.
- Generals' quips (js/data-generals.js): rankUp, legendQueen, legendSlain (an enemy Legend cut down), recover.

## 5. Generals' gifts (pre-match screen, V2 only)
- 2 swords + 2 shields: exactly one sword and one shield for **category 1 (pawns)** and one sword + one shield for
  **category 2 (rook, bishop, knight)**. Never Queen/King.
- Sword = +1 rank (A +1, no fame). Shield = 1 armour pip.
- Screen: the board (own half), 4 banners (sword/shield ×2) with the title
  RU «Дары генерала» · «Вручи знаки доблести достойным: меч — сила удара, щит — стойкость.»
  EN «The General's Gifts» · «Award the badges of valour: the sword strikes harder, the shield holds firm.»
- **Drag-and-drop** a banner onto a piece (valid targets glow; invalid drops bounce back) **or** button «Распределить случайно»
  / «Random». Then «В бой!» / «To battle!». Works with touch and mouse; keyboard: tap banner then tap piece.
- The AI side gets its gifts placed automatically (sensible: sword on an advanced pawn / knight, shield on a central pawn / rook).
- Gifted pieces show a sword/shield badge under them for the whole match.

## 6. Who moves first
After gifts: both Kings throw a d20 (the existing die visuals, ~2 s, one quip); higher moves first, tie → rethrow. The engine
must support `cfg.first` ('p1' | 'p2'); the roll result is seeded (RNG from match seed) so replays are deterministic.

## 7. Class super-skills (V2 replaces the elixir special; elixir bar hidden in V2)
Once per match per side per class, free, offered in the existing super row:
| class | skill | effect |
|---|---|---|
| Pawn (ashigaru / Sikh khalsa) | Spear wall | this defence: +2 D if a friendly pawn is adjacent (passive, auto) |
| Knight | Charge | +1 dmg on a landed blow if it jumped over a piece |
| Bishop | Volley | attack from range without moving in; no backfire |
| Rook | Ram | damage ×2 |
| King | Banner | adjacent friends +1 D until your next turn |
| Queen | — | none (strong by movement) |
The existing V5 hero supers stay in V1 only.

## 8. Badges under pieces (V2)
V1-style emoji (owner 2026-12-04): 🩸 per missing heart, ⭐ per rank ("⭐4" beyond 3; replaces the rank chevrons), 💫 while
recovering; then armour pips (small shields), sword/shield gift icons, ember (grit), aura at rank ≥ 3. Tiny and legible at 360 px.

## 9. AI under V2
Piece value = base (P1 N3 B3 R5 Q9) × (0.4 + 0.6·hp/maxHp) + 0.7·rank + 0.5·pips. Account for the backfire / exposed cost of
attacking; king safety (−1.5 per enemy attacker on the King, −3 if cornered). Levels stay rookie / veteran / warlord.

## 10. Acceptance
- `node --test tests/` green; V1 toggle reproduces V1 numbers exactly.
- New tests: 70.0 % base; bands; XP/rank math; pip cap +3; exposed/wounds/fame/grit; gifts validity (one sword+one shield per
  category, never Q/K); first-move roll determinism; AI picks legal moves under V2.
- AI-vs-AI simulation (≥ 200 matches, warlord vs warlord and veteran vs veteran): report average match length (plies),
  captures per match, queen kills share vs other pieces, % games decided by king kill vs timeout. Tune numbers if the queen
  takes > 1.6× the kills of the average non-pawn piece or matches exceed ~1.5× V1 length.
- Phone 390×844 and 360×640, desktop 1280×720, RU + EN: gifts screen (drag + random), kings' roll, badges, battle readouts.
