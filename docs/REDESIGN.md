# TIMURAJI · BATTLE CHESS: REDESIGN v2 (the build contract)

Owner: redesign-judge. Status: **the single authority for the v2 build.** Where this file conflicts with `docs/GDD.md` or `docs/BUILD_SPEC.md` (v1.1), this file wins. GDD/BUILD_SPEC still describe the engine internals this file does not touch (the move generator, the combat maths, Royal Armour, stars and Legend, the WP formula, Spirit, the AI search, dice keying, the skirmish engine).

Sources merged here: the user's feedback (it overrules everything), `scratchpad/redesign/battle.md` (design-battle), `scratchpad/redesign/campaign.md` and `campaign-data.draft.js` (design-campaign), and a read of the current code. Where I changed a designer's call, the change is marked **[judge]**.

**The product in one line:** a casual, Clash-Royale-clean chess battler. You tap a troop, tap where it goes, and tap an enemy to fight it. Every fight is a 2-second face-off that ends on **the scale**. The troops are named characters you get to know. There is one clear road-style campaign.

## 0. Design rules (every screen must pass all six)

1. **One glance, one action.** Each screen has one obvious big thing to tap.
2. **Show, don't write.** No sentence longer than 8 words during play. Numbers appear only where they decide something: the hit %, hearts and crowns.
3. **Characters are the UI.** Troops are always transparent cutouts (`assets/cut/*.webp`) on clean backgrounds. Never put them in circles, rings, boxes, frames or tiles.
4. **No lines.** No 1 px borders, outlines, grid lines or frames anywhere. Separate things with fill, depth (the bottom "lip" shadow) and space.
5. **Chunky type.** Display text and buttons use the Supercell treatment: a heavy rounded face, a bold dark **text stroke** and a drop shadow. The stroke is on letters, never on boxes.
6. **Feel every fight.** Combat is a readable cinematic of 2.3 to 2.75 s. It auto-plays, a tap skips it, and it never needs a Continue button.

---

## 1. Requirement checklist (every user bullet maps to a spec item)

| # | User requirement | Spec item(s) | Acceptance check |
|---|---|---|---|
| U1 | Minimalistic, Supercell / Clash Royale, not dated or busy | §0 rules, §3 visual system, §4 screens (one primary action per screen) | A1, A13 (screenshot review) |
| U2 | Campaign is not clear | §10: one vertical road per chapter, "tap the glowing node" | A11 |
| U3 | Too much text | §0.2; How to Win is 3 rows of one line each (§4.3); campaign beats ≤ 90 chars | A13 |
| U4 | Casual: quick to understand what to do | §4.3 How to Win, §4.10 guided first match, %-chip as the only odds | A6 |
| U5 | Toggle to play in Russian or English | §9 i18n contract; the EN/RU pill on hub, pause and settings | A10 |
| U6 | Logo not in a circle | §4.1: `assets/ui/logo.webp` floats free over a soft glow; no disc, ring or medallion | A9 |
| U7 | Main colours orange and purple, not golden brown | §3.1 tokens; no brown or parchment colour anywhere | A13 |
| U8 | Characters not in circles on the field; no red or orange rings | §3.3 units: a cutout plus a **neutral** contact shadow plus the health bar. **[judge]** No team-coloured ground glow, so nothing reads as an orange circle | A8 |
| U9 | Nothing inside the tiles | §3.2: two flat colours. No texture, icons, coordinates or fort tiles | A7, A8 |
| U10 | No lines | §0.4, §3.2: no grid lines, frame or borders | A8 |
| U11 | Characters cut out; enlarged so you see faces | §3.3: figures 1.05 to 1.32 squares tall, overflowing upward | A13 |
| U12 | Tap a character: more full body, enlarged, subtle animation | §6.1 select pop, §6.2 name tag, §6.3 character card with full-body idle (desktop: left stage) | A13 |
| U13 | No outlines on boxes; the "lots of outlines" read as chunky stroked text | §0.5, §3.4 text stroke, §3.5 buttons with a lip and no border | A8 |
| U14 | Slick, premium, modern, Gen Z | §3 (tokens, Rubik/Manrope, motion language), §5 cinematic | A13 |
| U15 | Too much small information; Chronicle is not important | §2.4 cut list: Chronicle, captured tray, Sun track, context line, Undo and more are removed from the match screen | A8 |
| U16 | Make the board bigger | §4.5: phone board = viewport width − 6 px (≥ 92%); desktop board 720 px | A4 |
| U17 | Clash rules not clear; keep and star the scale | §2.2 four-zone scale; §4.3 How to Win row 2 shows the scale; the cinematic is built around it (§5) | A6 |
| U18 | No castles on the board, just a chessboard | §2.1 E4: forts off in the shipped tiers; the UI never draws them | A7 |
| U19 | AI too fast; smoother moves | §2.1 E7 think floors (700/900/1,100 ms + jitter); §3.6 hop motion | A5 |
| U20 | Move sounds: Indian for Maurya, samurai for Tokugawa | §8 per-army cue tables | A12 |
| U21 | Every troop has a unique name; tap shows more (character building) | §7 roster (32 names EN+RU, title, trait, bio); §6.3 card; career ranks §4.8 | A13 |
| U22 | Show health | §3.3: **[judge]** a health bar under **every** unit, always visible, in the team colour | A8 |
| U23 | Tapping an enemy attacks at once, with no confirm | §6.1 tap grammar | A3 |
| U24 | Battles too fast to follow; a readable "Battle!" face-off | §5 cinematic: ≥ 2.3 s, both fighters big, the d20 lands on the scale, the result word, hearts dropping, tap to skip | A2 |
| U25 | Cut characters out wherever shown; no "Your army" panel | §4.5 desktop: no army grid; character art only as cutouts | A8 |
| U26 | More animated, more interesting, more polished | §3.6 motion, §5, §4.7 results, §10.6 campaign reveals | A13 |
| U27 | Improve the campaign: messy, not clean, not engaging | §10 (road, 26 nodes, 17 characters, recruit reveals, medals, Wanted) | A11 |

---

## 2. Rules (engine) and what tests change

### 2.1 Engine change list (owner: core)

Everything not listed is unchanged. Tiers 1, 2 and 3 stay exactly as they are, so every legacy rules, odds and balance test keeps passing. v2 ships **two new tier rows**, and the UI only ever creates matches with them.

| # | Change | Where | Tests |
|---|---|---|---|
| E1 | Add `TIERS.basic` and `TIERS.quick`. `basic = { support:false, forts:false, cards:false, fate:false, volley:false, duskExtras:false, traits:false, commander:false, deckbuilder:false, statuses:false, riposte:false, rest:false, autoQueen:true, fixedDeck:false }`. `quick` is the same with `cards:true, fixedDeck:true`. Quick Battle uses `'quick'`. The guided first match, vs Friend and every campaign fight use `'basic'`. Tier keys may be strings, so check every `tier >= 3` comparison: a string tier must behave like tier 1 (`'quick' >= 3` is false, which is correct). | data.js, engine.js | new: data.test (both flag sets) |
| E2 | Flag `riposte:false`: face 1 resolves as `repelled` (MISS) and the attacker takes no damage. `odds()` moves the face-1 5% from `riposte` into `repelled`. An undefined flag means `true`, so legacy tiers keep Riposte. | engine.js `bandOf`/`resolve` (~l.521–533), `odds()` (~l.565) | new: combat.test "quick: face 1 is a miss, no attacker damage"; odds.test "quick odds sum to 1 and p.riposte = 0" |
| E3 | Flag `rest:false`: `legalActions` never emits `{type:'rest'}`, and `apply` rejects it. The AI follows automatically. | engine.js ~l.1262 | new: match.test "quick/basic: no rest action" |
| E4 | **Forts: [judge]** keep `BOARDS.*.forts` as legacy data for tiers 2 and 3. Both new tiers have `forts:false`, so no fort modifier, no Dusk fort points and no fort hint ever appear. The UI never draws forts in any tier (the fort-tile code is deleted). I chose this over emptying the arrays because emptying would change a dozen tier-2 numeric tests for no player-visible gain. | data.js (no change), ui-board.js | new: match.test "quick: a piece on c4 gets no Fort term; duskScore forts = []" |
| E5 | New `ARMIES.<army>.deck`: the fixed 8-card v2 deck (§2.3). **[judge]** `starter` and `unlock` stay untouched (legacy tests). `newPlayer`: `list = cfg.decks[side] || (tier.fixedDeck ? a.deck : a.starter)`. | data.js, engine.js `newPlayer` (~l.208) | new: data.test "deck: 8 ids, all in CARDS, no area-target kinds"; match.test "quick hand ⊂ ARMIES.deck" |
| E6 | New `ROSTER` (§7) plus `BC.data.rosterFor(state, piece)` and `BC.data.rosterSlot(state, piece)` (§7.1). Display-only; the engine never reads them. | data.js | new: data.test "roster: 16 slots per army, unique names, art exists, EN bio ≤ 120, every {en,ru} complete" |
| E7 | AI think floor: Easy (`rookie`) 700 ms, Normal (`veteran`) 900 ms, Hard (`warlord`) 1,100 ms, plus a seeded 0–150 ms jitter (`mulberry32(seed ^ ply)`). It is measured from the start of the AI turn and is the same at both battle speeds. It replaces the flat 650/350 ms. Test mode with `speed=instant` keeps 40 ms. | ui-app.js `think` (~l.478) — owner ui-redesign | acceptance A5 |
| E8 | Flag `autoQueen:true`: any promotion becomes `'Q'`, whatever `act.promo` says (human and AI). The promoted piece keeps its `id`, so it keeps its roster name. | engine.js promotion | new: match.test "basic: promo N is coerced to Q" |
| R1 | Skill `courier`: a piece with it never attacks (`canAttack=false` in `moveGen`); it still moves and can be attacked. Add `courier:{uses:null}` to `SKILL_FX`. | engine.js, cards.js | new: cards.test |
| R2 | `cfg.skirmish.capWinner` (`'p1'`/`'p2'`): when set, the round cap ends the match as a win for that side instead of the WP compare. | engine.js `capEnd` | new: match.test |
| R3 | `armyName(army)`: read `BC.campData.FACTIONS[army].name.en` when present, else `ARMIES[army].short`, else the id. Never touch `BC.region1` (it is deleted). The stratagem lookup must not throw when `BC.region1` is undefined. | engine.js | covered by campaign tests |
| R4 | `p.kos`: an uncapped per-piece K.O. counter, incremented on every combat K.O. the piece scores and copied by clone. The UI and results read it for "K.O. this match" and career stats. | engine.js | new: combat.test |

**Tests that change (core):** none of the 124 legacy assertions need to change for E1–E8, because legacy tiers are untouched. If changes to the `TUTORIAL` data (§4.10) break `tests/match.test.js` tutorial test 19 or `tests/data.test.js` "tutorial data", update those two tests to the v2 steps. **Campaign:** delete `tests/campaign.test.js` and `tests/dsl.test.js`, and add the new `tests/campaign.test.js` (§10.9). **New:** `tests/i18n.test.js` (§9.6). The suite must stay green; report the new count.

### 2.2 The v2 rulebook (what the player is told; enforced by tier `quick`/`basic`)

| Rule | v2 |
|---|---|
| Movement | Standard chess. 8×8 has the pawn double-step and castling; 6×6 has neither. There is no check rule: you may move into danger. |
| Promotion | Always a Queen. The troop keeps its name, art and stars, gains Queen size and a small crown, and its title becomes "Captain" / "Капитан". |
| Attack | Tap an enemy that your selected troop can capture. **It attacks at once.** |
| Roll | One d20 + MOD, where MOD = Aim + ★ − Guard ± card (and ± level edge in the campaign), clamped to −5…+5. |
| **The scale** (4 zones) | **MISS**: face 1, or a total ≤ 4. Nothing happens. **CLASH**: total 5–6. Both troops lose 1 ❤. **HIT**: total ≥ 7. The defender loses the attacker's ⚔ hearts. **CRIT**: face 20. A non-King is K.O.'d; a King takes 2 × ⚔. |
| Hit chance | 70% + 5% × MOD (45–95%). This one number is shown on targets and in the cinematic. |
| After combat | A troop at 0 ❤ is K.O.'d. If the defender is K.O.'d and the attacker lives, the attacker hops into its square. |
| Stars | +1 ★ per combat K.O. (cap 3). At ★★★ the troop becomes a **Legend**: +1 max ❤ and heals 1. |
| King's Armour | An unhurt King can't be K.O.'d in one blow; he survives at 1 ❤. The first wound breaks the armour for good. |
| Crowns (= WP) | Pawn 1, Knight/Bishop/Rook 2, Queen 3, +1 per ★ the victim carried. First to **10** (8×8) or **7** (6×6) wins. |
| Win | Defeat the enemy King, or reach the crown target. |
| Turn limit | After round 24 (8×8) or 16 (6×6), most crowns wins. A tie goes to the **Kings' Duel**: both Kings roll a d20, the higher wins, and ties re-roll. From 3 rounds before the limit a chip shows "3 turns left · most 👑 wins". |
| Cards (`quick` only) | A hand of 4 from the army's fixed 8-card deck. Spirit starts at 1 (first player) or 2, +1 per turn, cap 6, +1 when you lose a troop. One card per turn, before your action. **Cards are off** in the guided first match, in vs Friend and in the campaign. They unlock on the guided match's results screen. |

### 2.3 Cards (kept, simplified; owner of data: core)

**[judge] keeps design-battle's call:** the Clash Royale hand of 4 with a purple Spirit bar. It is hidden in match 1 and unlocks on match 1's results ("NEW! Battle Cards"). Only cards without area targeting stay, played three ways:

- **Boost** (orange card): tap the card and it lifts. Then attack with any troop; the card applies to that attack, and Spirit is paid only if you attack.
- **Instant** (purple card): tap the card and it lifts with its effect bubble. Tap it again to play.
- **Pick** (teal card): tap the card. Your valid troops' squares tint; tap one to play the card on it.

Tapping the lifted card again, or tapping an empty square, cancels. A card you can't afford is 70% desaturated, and tapping it wobbles it with "Need 3 Spirit".

| Army | id (existing) | Cost | Kind | Name EN / RU | Effect bubble EN / RU | Art (cut/) |
|---|---|---|---|---|---|---|
| Tokugawa | katanaStrike | 1 | Boost | Katana Strike / Удар катаны | +10% to hit / +10% к удару | jp-young-samurai |
| | kachidoki | 1 | Boost | Kachidoki / Катидоки | K.O.: +2 Spirit / K.O.: +2 духа | jp-ashigaru |
| | samuraiHit | 2 | Boost | Samurai Hit / Удар самурая | Hit: +1 ❤ damage / Удар: +1 ❤ урона | jp-dark-samurai |
| | minamotoStrike | 3 | Boost | Minamoto Strike / Удар Минамото | Ignores their Guard / Игнорирует защиту | jp-rider |
| | sekigaharaFog | 2 | Instant | Sekigahara Fog / Туман Сэкигахары | Enemy −10% this turn / Враг −10% на ход | jp-ronin-kenshin |
| | nagashinoStakes | 2 | Instant | Nagashino Stakes / Колья Нагасино | Enemy riders −20% / Всадники врага −20% | jp-fortress-general |
| | hatamotoGuard | 2 | Instant | Hatamoto Guard / Гвардия хатамото | King −10% to be hit / По королю −10% | jp-dark-samurai |
| | fushimiLastStand | 2 | Pick | Last Stand / Последний бой | Survives one K.O. / Переживёт один K.O. | jp-fortress-general |
| Maurya | chandashokaRage | 1 | Boost | Ashoka's Rage / Ярость Ашоки | +15%; no K.O. hurts you / +15%; без K.O. ранит тебя | in-king |
| | lionCapital | 2 | Boost | Lion Banner / Львиное знамя | +5%; K.O.: +1 ★ / +5%; K.O.: +1 ★ | in-king |
| | garudaKick | 2 | Boost | Garuda Kick / Удар Гаруды | +5%; riders +1 ❤ dmg / +5%; всадники +1 ❤ | in-elephant-rider |
| | kaliKill | 4 | Boost | Kali Kill / Удар Кали | Hit = instant K.O. / Удар = мгновенный K.O. | in-elephant |
| | striBodyguard | 2 | Instant | Strī Guard / Стражницы-стри | King −10%, heal 1 ❤ / Король −10%, +1 ❤ | in-spear-maiden |
| | kautilyaSpies | 1 | Instant | Kautilya's Spies / Шпионы Каутильи | Cancel enemy spells / Отменяет чары врага | in-archer |
| | dhammaShield | 2 | Pick | Dhamma Shield / Щит дхаммы | Troop −15% to be hit / По бойцу −15% | in-queen |
| | gurusBlessing | 3 | Pick | Guru's Blessing / Благословение гуру | Heal 2 ❤ / Лечит 2 ❤ | in-queen |

- Card rules are unchanged; only the display text is new. The kind is derived from the existing `target.kind`: `attack` → Boost, `none` → Instant, `ownNonKing`/`ownPiece`/`ownWounded` → Pick.
- The names and bubbles live in `js/i18n.js` as `card.<id>.name` and `card.<id>.fx`. Card art comes from `cut/`, not `units/`.
- Deck averages: Tokugawa 1.875, Maurya 2.125. Core runs a 400-game Normal-vs-Normal self-play on `quick` 8×8 and reports the army win rate. If Tokugawa sits below 45%, swap `nagashinoStakes` for `naginataSlice` (cost 1, Boost, "+5%; clash hurts only them" / "+5%; сшибка ранит только их") and report it. This is a report item, not a test.

### 2.4 Cut from the match (all modes)

These are removed from the UI, and the engine keeps them only for legacy tiers:

- Rule tiers as a player choice; forts; Support; Fate; Riposte; Rest.
- Bishop Volley; faction traits; Commander Powers; statuses.
- Deck building, Renown card unlocks and the Next-card preview; Dusk extras.
- The strike sheet, odds breakdown chips, "need N+" text and the Kill%/Hit% split.
- The Chronicle log, captured tray, Sun track, the round counter (except the 3-turns-left chip), the threat-view eye, Undo, the context line, the turn banner strip, the "Your army" grid, the peril banner, coordinates, class badges on tokens and the field-name reveal.
- The table-dice keypad, the hot-seat curtain and board flip, the printable rules page, the Codex screen, the setup screen, the Renown/army level bar, and lore-fact unlocks (no Russian text exists for them).
- `css/print.css` is no longer linked.

---

## 3. Visual system (owner: ui-redesign; tokens in `css/tokens.css`)

### 3.1 Palette: `css/tokens.css` (exact)

```css
:root{
  /* backgrounds — deep purple */
  --bg-0:#0F0424; --bg-1:#1A0840; --bg-2:#26105C; --bg-3:#341A7A; --bg-4:#4A28A8;
  --grad-bg: radial-gradient(130% 90% at 50% 0%, #4A28A8 0%, #26105C 42%, #0F0424 100%);
  --scrim: rgba(15,4,36,.84);
  --ink:#150630;                       /* text stroke + deepest shadow */
  --text:#FFFFFF; --text-2:#D9CCFF; --text-3:#A08FD6;
  /* primary — vivid orange */
  --orange:#FF7A1A; --orange-hi:#FFA63D; --orange-lo:#C44D00;
  --grad-orange: linear-gradient(180deg,#FFB347 0%,#FF7A1A 55%,#F2600C 100%);
  /* secondary — purple */
  --purple:#7C3AED; --purple-hi:#A78BFA; --purple-lo:#3B1A86;
  --grad-purple: linear-gradient(180deg,#9F7AEA 0%,#6D28D9 100%);
  --grad-teal: linear-gradient(180deg,#3FE0CF 0%,#0E9C8C 100%);   /* Pick cards */
  --gold:#FFC93C; --gold-lo:#B7791F;
  --spirit:#D946EF; --spirit-hi:#F0ABFC; --grad-spirit: linear-gradient(90deg,#B026FF,#F0ABFC);
  /* teams — Tokugawa = violet, Maurya = saffron (campaign: your squad = saffron, enemy = violet) */
  --tk:#7C3AED; --tk-hi:#C4B5FD; --tk-lo:#4C1D95;
  --mr:#FF9F1C; --mr-hi:#FFD08A; --mr-lo:#C26A00;
  /* board — the brightest surface; lavender, flat, two-tone */
  --sq-light:#F4EFFC; --sq-dark:#D3C6EE; --board-edge:#9F82E0;
  --board-shadow: 0 24px 48px rgba(10,2,30,.55);
  --unit-shadow: rgba(21,6,48,.38);   /* neutral contact shadow under every figure — never team-coloured */
  /* states (square tints — never rings) */
  --hl-select:rgba(255,201,60,.55); --hl-move:rgba(76,29,149,.32);
  --hl-target:rgba(255,61,127,.42); --hl-last:rgba(255,226,138,.40);
  /* the scale */
  --z-miss:#55467F; --z-clash:#FF5E3A; --z-hit:#2FD27A; --z-crit:#FFC93C;
  /* hearts */
  --heart:#FF4D6D; --heart-empty:#3A2470;
  /* panels: filled, never bordered */
  --panel: linear-gradient(180deg, rgba(74,40,168,.55), rgba(38,16,92,.55));
  --panel-shadow: 0 8px 24px rgba(0,0,0,.35);
  /* radii */
  --r-s:12px; --r-m:20px; --r-l:28px;
  /* motion */
  --t-xs:90ms; --t-s:160ms; --t-m:240ms; --t-l:380ms; --t-xl:600ms;
  --ease-out:cubic-bezier(.22,1,.36,1); --ease-spring:cubic-bezier(.34,1.56,.64,1); --ease-stamp:cubic-bezier(.17,.89,.32,1.49);
  /* type */
  --f-display:"Rubik","Arial Black",system-ui,sans-serif;
  --f-ui:"Manrope",system-ui,"Segoe UI",Roboto,Arial,sans-serif;
}
```

- `body` background is `var(--grad-bg)` on `--bg-0`. Delete every brown, parchment, brass, lacquer and gold-frame token and skin (`data-skin` goes too).
- **Forbidden in all CSS:** `border:` with a visible colour (except `border:0`/`none`), `outline` other than the keyboard focus ring, `box-shadow` used as a 1–2 px ring around a unit, and `border-radius:50%` plus a stroke around any unit.
- **Focus ring:** `:focus-visible { outline: 3px solid var(--gold); outline-offset: 3px }`. Accessibility wins here, and it is invisible to touch users.

### 3.2 Board

- The board is a flat two-tone 8×8 or 6×6 grid (`--sq-light`/`--sq-dark`, a1 dark). There is nothing inside the squares: no texture, icon, glyph, coordinate, fort, terrain, frame or grid line.
- It is one rounded slab: radius 20 (phone) or 24 (desktop), with a `--board-edge` thickness of 8 px (phone) or 10 px (desktop) under it, plus `--board-shadow`.
- State shows only as square tints (`--hl-select`, `--hl-target`, `--hl-last`), the legal-move dot (a centred filled dot 26% of the square, `--hl-move`, no stroke) and the % chip.
- The human is always at the bottom. In vs Friend the board does not flip; the side to move is shown by its banner.

### 3.3 Units on the board

- **Figure:** the cutout `cut/<art>.webp`, bottom-anchored at 88% of the square height and centred horizontally. Height in squares: Pawn 1.05, Bishop 1.15, Knight 1.15 (width capped at 1.05), Rook 1.20, Queen 1.22 (a promoted pawn also 1.22), King 1.32. Figures overflow upward, and lower rows draw on top (z-index = view row).
- **Facing:** the two sides face each other. The bottom side is unflipped and the top side gets `scaleX(-1)`. Same-render twins with `mirror:true` invert that.
- **Contact shadow [judge]:** a feathered ellipse under the feet, `radial-gradient(closest-side, var(--unit-shadow), transparent)`, 70% × 18% of the square, centred at 88%. It is **neutral, never team-coloured**, and has no edge. This replaces design-battle's coloured ground glow, which would read as "an orange circle".
- **Health bar [judge] (on every unit; stacked with its figure, see §15):** it sits under the feet at 92–98% of the square height and is 62% of the square wide, with a height of 6 px (phone) or 8 px (desktop). It has one segment per max heart, with 2 px gaps and radius 3. Filled segments are the **team colour** (`--tk`/`--mr`; campaign: yours `--mr`, enemy `--tk`) and empty ones `--heart-empty`. This bar is the team read and the health read. Kings get a 10 px gold crown pip at the bar's left end; stars show as 9 px gold ★ pips at its right end.
- **Idle:** every troop breathes (scaleY 1 → 1.012, 3.4 s, random phase). A selected troop lifts 6 px, scales to 1.15 and bobs ±3 px over 1.6 s.
- **King under threat:** a gold "!" bubble (20 px) bounces above the King while an enemy can attack him. There is no banner and no ring.
- **Campaign extras:** mirror-twist enemies (`rim:'shade'`) and all Chapter 3 enemies get `filter: grayscale(1) sepia(1) hue-rotate(220deg) saturate(3) brightness(.8)`. Bounty hunters get a 14 px skull chip at the left of their health bar. A courier leader shows a 14 px coin-bag chip instead of the crown pip.

### 3.4 Typography

Load Google Fonts with `display=swap` and Cyrillic subsets: Rubik 800/900 and Manrope 600/700/800. Offline (from `file://`) the fallbacks in `--f-display`/`--f-ui` are used, and nothing may break.

- **Display (Rubik):** headings, buttons, stamps, names, numbers and crowns. Buttons and stamps are UPPERCASE with letter-spacing .5px.
- **Chunky stroke (the Supercell "outline", on letters only):**

  ```css
  .stroke{ text-shadow: 2px 0 0 var(--ink),-2px 0 0 var(--ink),0 2px 0 var(--ink),0 -2px 0 var(--ink),
    2px 2px 0 var(--ink),-2px 2px 0 var(--ink),2px -2px 0 var(--ink),-2px -2px 0 var(--ink),
    0 5px 0 var(--ink),0 8px 14px rgba(0,0,0,.35); }
  ```

  Use 3 px offsets for text ≥ 40 px and 1.5 px for ≤ 18 px.
- **UI (Manrope):** body text, titles, bios and chips. Caption minimum is 12 px.

| Use | Phone / Desktop (px) |
|---|---|
| Results title | 56 / 72 |
| Screen title | 28 / 36 |
| Primary button | 36 / 36 |
| Secondary button | 20 / 22 |
| Cinematic stamp | 64 / 96 |
| Character card name | 30 / 36 |
| Banner name | 18 / 22 |
| Body | 15 / 16 |

**Russian text runs up to 35% longer.** Labels never wrap inside buttons: buttons use `min-width`, and the label shrinks with `font-size: clamp(...)` to at least 85%, then ellipsis.

### 3.5 Buttons and panels

- **Primary button:** `--grad-orange`, radius 20, inner highlight `inset 0 2px 0 rgba(255,255,255,.45)`, lip `0 6px 0 var(--orange-lo)`, and shadow `0 10px 20px rgba(0,0,0,.35)`. On press: translateY(4px) with the lip shrinking to 2px (90 ms).
- **Secondary button:** `--grad-purple` with a `--purple-lo` lip.
- **Icon buttons:** 44×44, `--bg-3` fill, radius 14.
- **Panels:** `--panel`, radius 20–28, `--panel-shadow`. **No borders anywhere.**
- **Segmented pills:** the selected segment is filled orange and the others flat `--bg-3`.

### 3.6 Motion

- Only `transform`, `opacity` and `filter` animate.
- **Piece hop:** 380 ms for 1 square, +40 ms per extra square, capped at 540 ms. Horizontal motion uses `--ease-out`; the vertical arc peaks at −0.35 square at mid-flight. Knights take 460 ms with a −0.6 square arc. The contact shadow shrinks to 60% at the apex. On landing: squash scaleY .88 / scaleX 1.10 (90 ms), then a spring back (160 ms). Built with WAAPI keyframes at 0, 0.5 and 1. Input unlocks at landing.
- **AI turn:** thinking dots show → think floor (E7) → the moving piece lifts (scale 1.12, 220 ms) → hop or cinematic → last-move tint (1,600 ms, then a 400 ms fade) → 200 ms beat → the player's banner glows.
- **Spring pop** (select, chips, cards): scale 0.6 → 1.08 → 1.0 over 240 ms.
- **Crowns:** the counter ticks per digit (80 ms) and pulses 1.15.
- **Cards:** dealt one at a time, 90 ms apart, from the Spirit gem. A lifted card rises 14 px and scales 1.08.
- **Reduced motion** (setting or `prefers-reduced-motion`): hops become 160 ms cross-fades. No bob, breathe, particles or shake.

---

## 4. Screens (owner: ui-redesign unless marked campaign)

Coordinates are CSS px from the top-left. Phone frame 390×844 (safe areas 47 top, 34 bottom); desktop 1440×900. Every layout must also work at 360×640 (the compact rules are given per screen) with no horizontal scroll.

### 4.1 Hub

**Phone (390×844):**

```
y  55  [EN|RU] pill 96×36 @x16  ··················  🔊 44 @x290  ⚙ 44 @x334
y 100  logo.webp 180×180 centred, FREE-FLOATING (no disc/ring/medallion), soft orange radial glow
       behind (rgba(255,122,26,.35), r 140); idle bob ±4 px / 3.2 s
y 290  Your army's King cutout 270 tall, feet at y 560, contact shadow; breathing idle.
       ‹ › chevrons 44×44 at x 8 / x 338, y 410 (or swipe) switch army; the King hops when switched
y 566  Army name "TOKUGAWA" display 22 stroked (RU "ТОКУГАВА")
y 604  Mode chip 220×32 centred: "8×8 · Normal ▾" → Play sheet (§4.2)
y 648  PLAY 300×84 at x 45, display 36 (saved match → CONTINUE + chip "Round 7 · vs Normal")
y 748  [ Campaign ] x24–190   [ Army ] x200–366   166×56 purple, display 20
```

- On first launch, PLAY runs How to Win (§4.3) and then the guided first match (§4.10).
- **Desktop:** logo 280×280 centred at y 40. Your King is 520 px tall, feet at y 860, centred at x 420. The rival King is mirrored at x 1020 at 85% opacity, and clicking either King swaps the armies. The centre column (x 540–900) holds the mode chip (y 560), PLAY 360×90 (y 600) and Campaign/Army 175×60 (y 712). EN|RU, sound and settings sit top-right at y 24.
- **Compact (360×640):** logo 120, King 190 tall, and the buttons move up proportionally. No scroll.
- The Campaign button shows a 3-line mini chip from the campaign: chapter place, "3/9" and Musashi's head (`BC.uiCampaign.hubChip()`; hide it if that returns null).

### 4.2 Play sheet

A bottom sheet 340 px tall (phone) or a centred 520×380 panel (desktop) with three segmented pills:

- **Opponent:** Easy · Normal · Hard · vs Friend.
- **Board:** 8×8 · 6×6 Blitz.
- **Army:** two King heads plus a dice "Random".

Then a big orange PLAY. Defaults after match 1: 8×8, Normal. The choice is saved in `progress.lastSetup`.

### 4.3 How to Win (once before the first match, and from Pause → How to play)

One screen with 3 stacked rows (phone) or 3 columns (desktop). Each row is a picture plus one line, and there is one button.

| Row | Picture | Line (i18n key) |
|---|---|---|
| 1 | 6 cutout heads (pawn → king), each above its chess glyph ♟♞♝♜♛♚ | `howto.r1` Troops move like chess pieces |
| 2 | A tapping-hand icon on an enemy head, then **the scale**: 20 cells in MISS · CLASH · HIT · CRIT, with "7+" over the first HIT cell; the gem bounces and lands on 14 in a 1.2 s loop | `howto.r2` Tap an enemy to attack. Roll 7+ to hit |
| 3 | Enemy King head + "👑 10" | `howto.r3` Defeat the King, or get 10 👑 (6×6: `howto.r3b` 7 👑) |

The button is **FIGHT!** (`btn.fight`). Under it is a ghost text button "How to play" (`howto.more`) that opens a 7-card swipe carousel (`howto.c1…c7`, each with a title and at most 2 lines; texts in §9.5).

### 4.4 Army (collection) screen

- **Header:** back chevron, then the title ARMY (`army.title`), then a two-segment pill Tokugawa | Maurya.
- **Grid:** 3 columns of 112×150 tiles (phone) or 6 columns of 180×230 (desktop). Order: K, Q, N1, N2, B1, B2, R1, R2, P1–P8.
- **Tile:** a vertical gradient from the team colour at 35% to `--bg-2`, radius 18, **no border**. The cutout bust (top 60% of the figure) overflows the tile top by 14 px. Below it the name (UI 800, 13) and the title (UI 600, 11, `--text-2`). The rank ribbon sits bottom-right.
- Tapping a tile opens the character card (§6.3) with career stats.

### 4.5 Match screen

**Phone (390×844):**

```
y  55  OPPONENT BANNER 318×56 @x12, radius 18, bg-2 85%: enemy King HEAD cutout 64 tall overflowing
       the top by 12 (no circle) · name display 18 + difficulty chip · King hearts 18 px ·
       right: 👑 22 + "4" display 22 + "/10" UI 12 + 64×4 progress bar (team colour)
       PAUSE 44×44 @x334 y61.  Thinking: 3-dot bubble beside the head (1.2 s bounce loop)
y 156  BOARD 384×384 @x3 (8×8 → 48 px squares; 6×6 → 64). Top-row figures may overflow up to y 139
y 556  PLAYER BANNER 318×48 @x12 (your King head 52, "You", crowns)
y 628  HAND 4 cards 84×112 @x18/108/198/288
y 756  SPIRIT gem 28×28 @x18 (number display 16) + bar 320×16 @x52 y762, 6 segments
```

- **Cards off** (guided, vs Friend, campaign): the hand and Spirit rows are empty, and the player banner moves to y 690. The board never moves.
- **Campaign:** the crowns block on the opponent banner becomes the objective chip ("Defeat Genba or half their army"); the player banner shows "{k}/{n} K.O. to win".
- **Active side:** its banner lifts 2 px with an inner glow in the team colour at 45%; the other dims to 65%. **YOUR TURN** stamps at board centre (display 44, 700 ms) only on the first turn and after an AI card play.
- **Compact (height ≤ 740):** banners 48; board = min(width − 6, height − 300); cards 76×100; Spirit row 24. At 360×640: board 340 px (94% of width).

**Desktop (1440×900) [judge]:** the board is centred and bigger, character art appears only on the left stage, and there is nothing about "your army" anywhere.

| Region | Rect (x, y, w, h) | Content |
|---|---|---|
| Board | 360, 90, 720, 720 | 8×8 → 90 px squares; 6×6 → 120 px |
| Left stage | 24, 90, 312, 720 | The **last tapped troop** (yours or an enemy): name display 32 stroked, title UI 15, hearts 26 px, 4 stat chips (§6.3), a full-body figure 440 tall with feet at y 790 and the card idle animation, plus a 2-line bio. It is empty (fully transparent) until a troop is tapped, and it never shows a list. |
| Pause | 1376, 16, 48, 48 | — |
| Opponent card | 1104, 90, 312, 136 | Enemy King head 96 overflowing the top, name display 22, difficulty chip, hearts, crowns display 28 + progress bar, thinking dots |
| Player card | 1104, 242, 312, 120 | Your King head 84, "You", crowns |
| Hand | 1104, 386, 312, 400 | 2×2 cards, 148×192 each, 16 px gaps |
| Spirit | 1104, 802, 312, 20 | gem + bar |

With cards off, the opponent and player cards centre vertically in the right column and the hand area is empty.

### 4.6 Pause and settings

- **Pause:** a sheet (phone) or a 420 px panel (desktop) with RESUME (orange), HOW TO PLAY, SOUND on/off, the EN | RU pill, SURRENDER (dark purple; one tap turns it into "Sure?" for 2 s) and HOME. In the campaign, SURRENDER becomes "Leave fight" (`camp.leaveFight`), which counts as a loss.
- **Settings** (hub ⚙): sound volume, vibration, battle speed (Normal | Fast), language (EN | RU), reduced motion, and reset progress (hold for 1.5 s). Everything else from the v1 settings is cut.

### 4.7 Results

**Phone:**

```
y  70  rays: slow conic gradient (orange/purple, 20 s rotation) behind centre
y  90  VICTORY! display 56 orange, stroked, stamp-in 1.8→1 (300 ms) · DEFEAT in --text-2 (never red)
y 170  Winning King cutout 320 tall: 3 celebration hops (victory) / idle gloat (defeat)
y 500  Crowns "👑 10 – 6" display 32 + one reason line (UI 15): "The King has fallen" etc.
y 552  MVP strip 342×88 (bg-2, r 20): bust 104 overflowing top-left, name display 20, "3 K.O. · ★★★", gold MVP tag
y 652  K.O. strip: heads of your troops that scored (36 px) + rank-up chip "Genta → VETERAN!" (if any)
y 700  PLAY AGAIN 300×72 orange
y 780  HOME text button display 18
```

- **After the guided first match:** the card-unlock reveal plays between the crowns and the MVP strip. Four cards fan out (600 ms) with "NEW! Battle Cards" and "Spend Spirit to boost attacks", and the rest waits 1.2 s. It plays whether you win or lose, and sets `progress.cardsUnlocked = true`.
- **After 2 losses in a row:** a chip "Try Easy?" under DEFEAT sets Easy and starts a match.
- **Desktop:** the same stack centred in a 520 px column; the King is 460 tall at x 300 and the MVP bust 300 tall at x 1140.

### 4.8 Career ranks (cosmetic, persisted per roster slot)

| Rank (key) | Career K.O. | Ribbon |
|---|---|---|
| Recruit (`rank.recruit`) | 0 | none |
| Veteran (`rank.veteran`) | 3 | bronze |
| Hero (`rank.hero`) | 10 | silver |
| Legend (`rank.legend`) | 25 | gold |

- Stored in `progress.career["<army>.<slot>"] = { battles, kos }`, updated in `M.finish` for the human side from `p.kos` (R4). Battles count for every slot that started the match.
- Ranks have no gameplay effect. Rank-ups show on Results.

### 4.9 Hot seat ("vs Friend")

Both sides are human. The board doesn't flip and there is no curtain. The banner of the side to move glows, and "YOUR TURN" is replaced by the army name stamp ("TOKUGAWA!").

### 4.10 Guided first match (data: `TUTORIAL` v2, owner core; flow: ui-redesign)

- `board:'dhauli6'`, standard setup (no custom pieces), `tier:'basic'`, `mode:'tutorial'`, seed 1600, AI Easy. The human is p1 and moves first.
- Coach bubbles are pills of at most 4 words next to a pulsing hand pointer. There are no text panels. A "Skip" text button sits top-left.

| Step | Pointer | Bubble key | Waits for |
|---|---|---|---|
| 1 | pawn c2 | `guide.tapTroop` | select c2 |
| 2 | dot c3 | `guide.move` | move c2→c3 |
| 3 | — | — | scripted AI move d5→d4 |
| 4 | enemy pawn d4 (% chip shows 70) | `guide.attack` | attack c3→d4, `forceFace:14` → HIT, K.O. In this first cinematic only, the caption `fx.need` ("Roll 7+ to hit") sits above the scale. |
| 5 | crown counter | `guide.goal` (vars n=7) | 2.5 s, then auto-dismiss; free play |

- Data shape: `TUTORIAL = { board, tier:'basic', seed:1600, steps:[{id, line:<i18n key>, wait:{select|move|attack}, ai:{move}, forceFace, expectBand, auto}] }`. Drop `handAtCardStep`, `cardsEnabledFromStep` and the banner/card steps (update `data.test` to match).
- `progress.tutorialDone = true` at step 5.

---

## 5. The battle cinematic (owner: ui-redesign, `ui-fx.js`)

The engine resolves first, and the cinematic is a pure function of the combat event, so skipping never desyncs. Hit % and scale colours come from the same `odds()` result as the % chip (`odds().faces` gives each face's band).

**Framing:** your troop is lower-left (phone) or left (desktop); the enemy is upper-right or right, whoever attacks. Both are full cutouts with contact shadows over `--scrim`. There are no boxes. The attacker lunges and the defender reacts.

**Timeline (Normal speed): non-lethal 2,300 ms, lethal 2,750 ms.**

| t (ms) | Visual | Sound | Haptic |
|---|---|---|---|
| 0 | The attacker squashes on the board (scaleY .9, 90 ms) | `attack` (attacker's army) | 12 |
| 80–280 | Scrim fades in; the board stays faintly visible (16%) | — | — |
| 120–420 | Fighters slide in with `--ease-spring` (yours from −60% x, enemy from +60% x); their shadows grow | whoosh | — |
| 300–480 | Plates fade in: name (display 20/28), title, hearts row (22/28 px) | — | — |
| 420–700 | **The scale** rises (translateY 40 → 0), already coloured for the final MOD. Up to 2 reason chips pop at its left end at 560 and 620 ("★ +5%", "Katana +10%", "Guard −5%", "Lv +1"). The label "HIT 75%" sits under it. | — | — |
| 700–1500 | **The roll:** a d20 gem (44 px phone / 64 px desktop, attacker's team colour, face number display 18/26) hops cell to cell above the scale. There are 18 hops, with intervals growing linearly from 25 to 85 ms over three left-to-right sweeps, and the last hop lands on the rolled face. | `tick` per hop | — |
| 1500 | **Land.** The gem slams (scale 1.3 → 1.0, 120 ms). The landed cell rises 6 px and glows in its zone colour; the other cells dim to 55%. | `land` | 25 |
| 1560–1800 | **Result word** stamps between the fighters: MISS / CLASH! / HIT! / CRIT! in display 64/96, filled with the zone colour, stroked 4 px, scale 1.8 → 0.92 → 1.0 (`--ease-stamp`, 240 ms) | `hit`/`clash`/`miss`/`crit` (attacker's army) | outcome |
| 1600–1900 | **Action.** HIT/CRIT: the attacker lunges 40 px (120 ms) and returns (180 ms); at 1720 the defender flashes white (80 ms), is knocked back 18 px, shakes 3 × ±6 px and throws 8 sparks. CLASH: both lunge to centre with a clang spark at 1720 and are knocked back 14 px. MISS: the attacker lunges and the defender sidesteps 24 px. | impact/clang/whiff | — |
| 1760–2100 | **Hearts drop:** each lost heart pops (1.3) and shatters into 4 shards falling 30 px (260 ms), 120 ms apart. **Armour save:** a 🛡 slams in front of the King at 1760 with "ARMOUR!" (display 28), cracks at 1900, and the King keeps 1 ❤. | `heartBreak` ×n; `armour` | 35 |
| 2100–2300 (non-lethal) | Fighters shrink and fade toward their squares (FLIP, 200 ms); the scrim fades. Input unlocks at 2300. | — | — |
| 2100–2500 (lethal) | **K.O.!** sub-stamp (display 40/56, gold). The K.O.'d fighter flashes white and dissolves upward into 16 particles (360 ms). A crown flyer "+2 👑" arcs to the victor's crown counter (2300–2700). If a ★ is earned, a star arcs to the killer's plate (2200–2500). | `ko` (victim's army), `crown`, `star` | [30,30,60] |
| 2550–2750 (lethal) | The survivor returns to its square; the scrim fades. If the attacker won, it hops into the square after unlock. Input unlocks at 2750. | — | — |

**Speeds and skip:**
- **Fast:** all times × 0.6.
- **Reduced motion:** fade-ins, the gem shown on its face at once, no shake or particles, 1,200 ms total.
- **Test `speed=instant`:** 0 ms.
- **Tap anywhere:** jump to the final frame and fade out over 150 ms.

**AI attacks:** before the cinematic, the AI attacker lifts on the board (scale 1.12, 220 ms) and the target square tints `--hl-target` for 300 ms. An AI Boost card appears as a reason chip.

**Phone placements:**

| Element | Placement |
|---|---|
| Enemy figure | box 210×260, feet centre (270, 390) |
| Enemy plate | x 20–200, y 150–210 |
| Your figure | box 240×300, feet centre (125, 620) |
| Your plate | x 200–370, y 560–620, right-aligned |
| Result word | centre (195, 455) |
| Scale | x 15–375 (20 cells × 18 px), y 680–724, outer ends rounded 10 |
| Gem | y 632–676 |
| Hit label | y 734–758, display 20 |
| Zone words | MISS · CLASH · HIT · CRIT in UI 800 10 px at y 664, only over zones ≥ 2 cells wide (CRIT shows ★) |
| Cell numbers | only the first HIT face ("7+") and the landed face |

**Desktop placements:** your figure is a 380×470 box with feet at (520, 640), the enemy's feet at (920, 640). Plates sit at y 120–190, the result word at (720, 360), and the scale at x 320–1120 (20 × 40 px), y 700–760. The gem is 64 px at y 628–692 and the hit label display 28 at y 772.

**Kings' Duel:** both Kings face off, each with a plain 1–20 strip (no zones). Their gems roll together (700–1500); the higher wins, and a tie re-rolls (+800 ms). The result word is VICTORY / DEFEAT.

**Campaign CHOICE roll:** the same scale component in two-zone mode (faces < need → `--z-miss`, ≥ need → `--z-hit`, 20 → `--z-crit`, 1 → `--z-miss`) and the same 700–1500 roll. Then a SUCCESS!/FAILED stamp. Export it as `BC.fx.scaleRoll(el, {need, face, army, speed}) → Promise`.

---

## 6. Tap grammar, name tag and the character card (owner: ui-redesign)

### 6.1 Tap grammar (complete)

| You tap… | Result |
|---|---|
| Your troop (your turn) | Select it: square tint `--hl-select`, a pop (1.15, 160 ms spring), the **name tag**, legal dots, and attackable enemies tinted `--hl-target` with a **% chip**. Desktop: the left stage fills. The first 3 times ever, a bubble says "Tap again for details" (`hint.details`). |
| A legal dot | Move (hop). |
| **An attackable enemy** | **Attack immediately**: no sheet, no confirm, no second tap. The cinematic plays (§5). With a lifted Boost card, the card applies. |
| Your selected troop again, or its name tag | Open the character card (§6.3). |
| An enemy you can't attack, or any troop on the AI's turn | Show its name tag for 2.5 s (desktop: also the left stage). Tapping the tag opens its card. |
| An empty non-legal square | Deselect. |
| Long-press any troop (450 ms) | Open the character card. |

**% chip:** a pill 34×20 (phone) or 44×24 (desktop) at the top-centre of the target square, `--bg-1` at 92%, radius 10, showing the hit % in display 13/16. A 💀 is prepended when a HIT would K.O. the target. It counts up from 0 over 200 ms. % chips draw above name tags. No other odds text exists in play.

### 6.2 Name tag

A pill above the figure's head with a 6 px tail: `--bg-1` at 92%, radius 12, padding 6×10, no border. Line 1 is the name (UI 800, 13, white). Line 2 is the title (UI 600, 11, `--text-2`) plus a heart row (11 px). It follows the troop and fades over 160 ms. In the top row on phone it flips below the feet.

### 6.3 Character card

- **Phone:** a bottom sheet 640 tall (radius 28 at the top) over a 70% scrim; swipe down, tap the scrim or tap ✕ to close.
- **Desktop:** the left stage shows the same content inline during a match. The 560×720 panel opens from the Army screen or a long-press.

```
 ground (contact shadow, army-tinted 30% only here — off the board)
 FULL-BODY cutout 360 tall (desktop 440)  ·  idle: breathe scaleY 1→1.025 + bob 0→−5 px (2.8 s) + sway ±0.8° (5.6 s)
 tap the figure → a 240 ms "hey!" hop + the army's `select` cue
 NAME                display 30/36 stroked
 Title · trait chip  UI 700 15 --text-2 · chip bg-3 12
 ❤❤❤ (24 px; lost = --heart-empty)    ★★☆ (22 px gold)   · "Legend" chip at ★★★
 [❤ 3] [⚔ 2] [◎ +5%] [⛨ 5%]          4 stat chips 72×36, icon + value, bg-3 r 12 (labels char.health/damage/aim/guard)
 Moves as ♜ + 5×5 mini move diagram 50×50
 Bio (UI 15, ≤ 2 lines)
 This match: 1 K.O.   ·   Career: 12 battles · 7 K.O. · Veteran    (real people: dates line under the title)
```

| Class | ❤ | ⚔ | ◎ Aim | ⛨ Guard |
|---|---|---|---|---|
| Pawn | 1 | 1 | +0% | 0% |
| Knight | 2 | 2 | +5% | 0% |
| Bishop | 2 | 1 | +5% | 0% |
| Rook | 3 | 2 | +5% | 5% |
| Queen | 2 | 2 | +10% | 0% |
| King | 3 | 2 | +5% | 10% |

- Read the values from `CLASSES`; never hard-code them.
- The King also gets a 🛡 Armour chip (`char.armourText`); once the armour cracks it shows as broken (`char.armourBroken`).
- Campaign troops add a campaign block (§10.6): level, skill, talent and upgrade.

---

## 7. Unique-name roster (data; owner core, pasted into `js/data.js` and exported as `ROSTER`)

### 7.1 Mapping a piece to its character

```js
// Pure, in data.js. Standard boards only; the campaign uses piece.name/crewUid instead.
// Slots: K, Q, N1, N2, B1, B2, R1, R2, P1..P8 (6×6 uses K, Q, N1, B1, R1, R2, P1..P6).
// piece.id is '<side>-<startSq>' (engine makePiece), so the start square is stable for the whole match.
rosterSlot(state, piece) → 'K'|'Q'|'N1'…|'P8'|null
  // 1. sq = piece.id.split('-')[1]; if !sq → null. 2. Look at the START position of that army:
  //    same-class pieces of that army sorted by file a→h get index 1, 2, … in that order.
  //    Pawns: 'P' + (file index among that army's pawns, a→h, 1-based). K and Q have no number.
  //    "Class" means the class at the start square (a promoted pawn keeps its P slot).
rosterFor(state, piece) → ROSTER[piece.army][slot] || null
```

- **Art rule on the board:** use `cut/<art>.webp` from the roster. Sides face each other (§3.3), and `mirror:true` flips the twin. A promoted pawn keeps its own art.
- **Display names:** `BC.tx(entry.name)`; a promoted pawn's title shows `t('match.captain')`.
- Ignore `piece.fieldName` in the UI. `FIELD_NAMES` stays in data for legacy tests.

### 7.2 ROSTER (paste as-is into `js/data.js`; 32 entries, EN + RU)

Real people (`real:true`) each have a unique render. Fictional troops may share renders, with twins alternating `mirror`. Tokugawa = violet; Maurya = saffron.

```js
  const ROSTER = {
  tokugawa: {
    K: { sq8:'e1', art:'jp-shogun-ieyasu', mirror:false, real:true, dates:{ en:'1543–1616', ru:'1543–1616' },
         name:{ en:'Tokugawa Ieyasu', ru:'Токугава Иэясу' }, title:{ en:'The Patient Shogun', ru:'Терпеливый сёгун' },
         trait:{ en:'Patient', ru:'Терпеливый' },
         bio:{ en:'Waited forty years, then won all Japan in one foggy morning at Sekigahara, 21 October 1600.', ru:'Сорок лет ждал своего часа — и за одно туманное утро при Сэкигахаре, 21 октября 1600 года, получил всю Японию.' } },
    Q: { sq8:'d1', art:'jp-queen', mirror:false, real:false,
         name:{ en:'Kaede of Numata', ru:'Каэдэ из Нуматы' }, title:{ en:'Gate-Keeper', ru:'Хранительница врат' },
         trait:{ en:'Unyielding', ru:'Непреклонная' },
         bio:{ en:'Lady Komatsu\'s sworn blade. In 1600 they barred Numata\'s gate to a lord of the West, and it stayed barred.', ru:'Клинок госпожи Комацу. В 1600 году они заперли ворота Нуматы перед князем Запада — и не открыли.' } },
    N1: { sq8:'b1', art:'jp-rider', mirror:false, real:true, dates:{ en:'1561–1602', ru:'1561–1602' },
         name:{ en:'Ii Naomasa', ru:'Ии Наомаса' }, title:{ en:'The Red Devil', ru:'Красный дьявол' },
         trait:{ en:'Reckless', ru:'Безрассудный' },
         bio:{ en:'His red-lacquered riders opened the battle of Sekigahara. First in, last out.', ru:'Его всадники в красных доспехах начали битву при Сэкигахаре. Первым врывается, последним уходит.' } },
    N2: { sq8:'g1', art:'jp-cavalry-shingen', mirror:false, real:true, dates:{ en:'1548–1610', ru:'1548–1610' },
         name:{ en:'Honda Tadakatsu', ru:'Хонда Тадакацу' }, title:{ en:'The Unscarred', ru:'Без единого шрама' },
         trait:{ en:'Calm', ru:'Невозмутимый' },
         bio:{ en:'Fought 57 battles without a wound, they say. A dragonfly that landed on his spear fell in two.', ru:'Говорят, прошёл 57 битв без единой раны. Стрекоза, севшая на его копьё, распалась надвое.' } },
    B1: { sq8:'c1', art:'jp-archer', mirror:false, real:false,
         name:{ en:'Ōta Yoichi', ru:'Ота Ёити' }, title:{ en:'Hawk-Eye', ru:'Ястребиный глаз' },
         trait:{ en:'Sharp-eyed', ru:'Зоркий' },
         bio:{ en:'A falconer\'s son who learned to shoot by watching hawks dive. Never wastes an arrow.', ru:'Сын сокольничего: стрелять учился, глядя, как пикируют ястребы. Ни одной стрелы впустую.' } },
    B2: { sq8:'f1', art:'jp-archer', mirror:true, real:false,
         name:{ en:'Sakai Tatsu', ru:'Сакаи Тацу' }, title:{ en:'Fog Archer', ru:'Лучник тумана' },
         trait:{ en:'Superstitious', ru:'Суеверный' },
         bio:{ en:'Shoots by sound when fog hides the field, which came in handy on the morning of Sekigahara.', ru:'Стреляет на звук, когда поле скрыто туманом, — пригодилось утром при Сэкигахаре.' } },
    R1: { sq8:'a1', art:'jp-fortress-general', mirror:false, real:false,
         name:{ en:'Ōkubo Gonzaemon', ru:'Окубо Гондзаэмон' }, title:{ en:'Wall of Fushimi', ru:'Стена Фусими' },
         trait:{ en:'Stubborn', ru:'Упрямый' },
         bio:{ en:'Held Fushimi for eleven days beside Torii Mototada. Keeps a splinter of the gate in his armour.', ru:'Одиннадцать дней держал Фусими рядом с Тории Мототадой. Хранит щепку от ворот в доспехе.' } },
    R2: { sq8:'h1', art:'jp-fortress-general', mirror:true, real:false,
         name:{ en:'Naitō Daizen', ru:'Найто Дайдзэн' }, title:{ en:'Warden of Edo', ru:'Страж Эдо' },
         trait:{ en:'Grumpy', ru:'Ворчун' },
         bio:{ en:'Built half of Edo\'s walls with his own crews and still complains about the other half.', ru:'Своими руками построил пол-стены Эдо и до сих пор ворчит на вторую половину.' } },
    P1: { sq8:'a2', art:'jp-ashigaru', mirror:false, real:false,
         name:{ en:'Yoshida Hikozaemon', ru:'Ёсида Хикодзаэмон' }, title:{ en:'Banner-Bearer', ru:'Знаменосец' },
         trait:{ en:'Proud', ru:'Гордый' },
         bio:{ en:'Carries the Tokugawa hollyhock on his back and has never once let it touch the mud.', ru:'Носит на спине знамя с мальвой Токугава и ни разу не уронил его в грязь.' } },
    P2: { sq8:'b2', art:'jp-young-samurai', mirror:false, real:false,
         name:{ en:'Yamamoto Genta', ru:'Ямамото Гэнта' }, title:{ en:'Drummer Boy', ru:'Барабанщик' },
         trait:{ en:'Eager', ru:'Нетерпеливый' },
         bio:{ en:'Youngest in the line, loudest on the war drum. Wants a real sword by winter.', ru:'Самый юный в строю и самый громкий на барабане. К зиме мечтает о настоящем мече.' } },
    P3: { sq8:'c2', art:'jp-ashigaru', mirror:true, real:false,
         name:{ en:'Tanaka Kyūzō', ru:'Танака Кюдзо' }, title:{ en:'Pikeman', ru:'Копейщик' },
         trait:{ en:'Hungry', ru:'Голодный' },
         bio:{ en:'Carries a pike twice his height and three rice balls. The rice balls go first.', ru:'Носит пику вдвое выше себя и три рисовых колобка. Колобки заканчиваются первыми.' } },
    P4: { sq8:'d2', art:'jp-young-samurai', mirror:true, real:false,
         name:{ en:'Suzuki Heihachi', ru:'Судзуки Хэйхати' }, title:{ en:'The Gunner', ru:'Стрелок' },
         trait:{ en:'Bold', ru:'Смелый' },
         bio:{ en:'Lost his eyebrows to an arquebus at Nagashino, and his fear along with them.', ru:'При Нагасино лишился бровей от аркебузы — а заодно и страха.' } },
    P5: { sq8:'e2', art:'jp-ashigaru', mirror:false, real:false,
         name:{ en:'Satō Gonroku', ru:'Сато Гонроку' }, title:{ en:'Old Spear', ru:'Старое копьё' },
         trait:{ en:'Cynical', ru:'Циник' },
         bio:{ en:'Has served three lords. This time, he swears, he picked the winning side.', ru:'Служил трём князьям. В этот раз, клянётся, выбрал сторону победителя.' } },
    P6: { sq8:'f2', art:'jp-young-samurai', mirror:false, real:false,
         name:{ en:'Watanabe Sōemon', ru:'Ватанабэ Соэмон' }, title:{ en:'The Farmer', ru:'Крестьянин' },
         trait:{ en:'Homesick', ru:'Скучает по дому' },
         bio:{ en:'Left his rice paddy in Mikawa for the war and counts the days until harvest.', ru:'Оставил рисовое поле в Микаве ради войны и считает дни до жатвы.' } },
    P7: { sq8:'g2', art:'jp-ashigaru', mirror:true, real:false,
         name:{ en:'Itō Kanbei', ru:'Ито Канбэй' }, title:{ en:'The Ear', ru:'Длинное ухо' },
         trait:{ en:'Nosy', ru:'Любопытный' },
         bio:{ en:'Hears every rumour before it happens and sells half of them.', ru:'Слышит любые слухи раньше, чем они случаются, и продаёт половину.' } },
    P8: { sq8:'h2', art:'jp-young-samurai', mirror:true, real:false,
         name:{ en:'Nakamura Tōzō', ru:'Накамура Тодзо' }, title:{ en:'Lucky Tōzō', ru:'Везунчик Тодзо' },
         trait:{ en:'Lucky', ru:'Везучий' },
         bio:{ en:'Survived the fall of Gifu Castle hiding in a rice barrel. Still smells of it.', ru:'Пережил падение замка Гифу в бочке с рисом. Пахнет ею до сих пор.' } }
  },
  maurya: {
    K: { sq8:'e8', art:'in-king', mirror:false, real:true, dates:{ en:'r. c. 268–232 BCE', ru:'правил ок. 268–232 до н. э.' },
         name:{ en:'Ashoka', ru:'Ашока' }, title:{ en:'The Fierce', ru:'Свирепый' },
         trait:{ en:'Fierce', ru:'Свирепый' },
         bio:{ en:'Before Kalinga he was Chaṇḍāśoka, Ashoka the Fierce. The remorse came later. This is the Ashoka before it.', ru:'До Калинги его звали Чандашока — Ашока Свирепый. Раскаяние придёт потом; это Ашока до него.' } },
    Q: { sq8:'d8', art:'in-queen', mirror:false, real:true, dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' },
         name:{ en:'Asandhimitra', ru:'Асандхимитра' }, title:{ en:'The Wise Queen', ru:'Мудрая царица' },
         trait:{ en:'Wise', ru:'Мудрая' },
         bio:{ en:'Ashoka\'s chief queen in the Pali chronicles. Speaks last, and is right first.', ru:'Главная царица Ашоки в палийских хрониках. Говорит последней — и права первой.' } },
    N1: { sq8:'b8', art:'in-elephant', mirror:false, real:true, dates:{ en:'r. c. 322–297 BCE', ru:'правил ок. 322–297 до н. э.' },
         name:{ en:'Chandragupta Maurya', ru:'Чандрагупта Маурья' }, title:{ en:'The Founder', ru:'Основатель' },
         trait:{ en:'Ambitious', ru:'Честолюбивый' },
         bio:{ en:'Built an empire from nothing and traded 500 war elephants to Seleucus for peace.', ru:'Создал империю из ничего и отдал Селевку 500 боевых слонов в обмен на мир.' } },
    N2: { sq8:'g8', art:'in-elephant-rider', mirror:false, real:true, dates:{ en:'r. c. 297–273 BCE', ru:'правил ок. 297–273 до н. э.' },
         name:{ en:'Bindusara', ru:'Биндусара' }, title:{ en:'Slayer of Foes', ru:'Сокрушитель врагов' },
         trait:{ en:'Stern', ru:'Суровый' },
         bio:{ en:'Ashoka\'s father. His title Amitraghāta means "slayer of foes", and his elephant agrees.', ru:'Отец Ашоки. Его титул Амитрагхата значит «сокрушитель врагов» — слон с этим согласен.' } },
    B1: { sq8:'c8', art:'in-archer', mirror:false, real:false,
         name:{ en:'Sudhanva', ru:'Судханва' }, title:{ en:'The Long Bow', ru:'Длинный лук' },
         trait:{ en:'Show-off', ru:'Хвастун' },
         bio:{ en:'His bamboo bow stands as tall as he does. Megasthenes saw bows like it.', ru:'Его бамбуковый лук ростом с него самого — такие луки видел Мегасфен.' } },
    B2: { sq8:'f8', art:'in-archer', mirror:true, real:false,
         name:{ en:'Kanaka', ru:'Канака' }, title:{ en:'Arrow-Singer', ru:'Певец стрел' },
         trait:{ en:'Musical', ru:'Музыкальный' },
         bio:{ en:'Hums the same raga before every shot. Nobody laughs, because it works.', ru:'Перед каждым выстрелом напевает одну и ту же рагу. Никто не смеётся — ведь работает.' } },
    R1: { sq8:'a8', art:'in-brute', mirror:false, real:false,
         name:{ en:'Bhīmaka', ru:'Бхимака' }, title:{ en:'Warden of Pataliputra', ru:'Страж Паталипутры' },
         trait:{ en:'Dutiful', ru:'Верный долгу' },
         bio:{ en:'Guards a wall of 570 towers and knows every tower by name.', ru:'Охраняет стену в 570 башен и знает каждую по имени.' } },
    R2: { sq8:'h8', art:'in-brute', mirror:true, real:false,
         name:{ en:'Vajrasena', ru:'Ваджрасена' }, title:{ en:'Warden of Ujjayinī', ru:'Страж Удджайини' },
         trait:{ en:'Boastful', ru:'Бахвал' },
         bio:{ en:'Taught young Prince Ashoka to wrestle in Ujjain. Still wins.', ru:'Учил юного царевича Ашоку борьбе в Удджайини. До сих пор побеждает.' } },
    P1: { sq8:'a7', art:'in-warrior', mirror:false, real:false,
         name:{ en:'Siha', ru:'Сиха' }, title:{ en:'The Lion', ru:'Лев' },
         trait:{ en:'Loud', ru:'Громкий' },
         bio:{ en:'His name means lion. He roars before every charge; the enemy usually notices.', ru:'Его имя значит «лев». Рычит перед каждой атакой — враг обычно замечает.' } },
    P2: { sq8:'b7', art:'in-mace-warrior', mirror:false, real:false,
         name:{ en:'Bhadra', ru:'Бхадра' }, title:{ en:'Gentle Giant', ru:'Добрый великан' },
         trait:{ en:'Kind', ru:'Добрый' },
         bio:{ en:'Carries wounded friends off the field two at a time. Apologises to enemies.', ru:'Выносит раненых друзей с поля по двое. Извиняется перед врагами.' } },
    P3: { sq8:'c7', art:'in-warrior', mirror:true, real:false,
         name:{ en:'Nāgadatta', ru:'Нагадатта' }, title:{ en:'Snake-Charmer', ru:'Заклинатель змей' },
         trait:{ en:'Fearless', ru:'Бесстрашный' },
         bio:{ en:'Grew up among cobras, so a battlefield feels quite relaxing.', ru:'Вырос среди кобр — поэтому поле боя кажется ему местом отдыха.' } },
    P4: { sq8:'d7', art:'in-mace-warrior', mirror:true, real:false,
         name:{ en:'Vīrasena', ru:'Вирасена' }, title:{ en:'The Volunteer', ru:'Доброволец' },
         trait:{ en:'Clumsy', ru:'Неуклюжий' },
         bio:{ en:'Volunteered for the army twice. The second time was by accident.', ru:'Записался в армию дважды — второй раз случайно.' } },
    P5: { sq8:'e7', art:'in-warrior', mirror:false, real:false,
         name:{ en:'Mitra', ru:'Митра' }, title:{ en:'The Friend', ru:'Друг' },
         trait:{ en:'Generous', ru:'Щедрый' },
         bio:{ en:'Shares his water with everyone. Once, by mistake, with the enemy.', ru:'Делится водой со всеми. Однажды по ошибке — с врагом.' } },
    P6: { sq8:'f7', art:'in-mace-warrior', mirror:false, real:false,
         name:{ en:'Kumbha', ru:'Кумбха' }, title:{ en:'The Pot', ru:'Кувшин' },
         trait:{ en:'Jolly', ru:'Весельчак' },
         bio:{ en:'Named for his belly. Carries the regiment\'s ghee and guards it with his life.', ru:'Прозван за живот. Носит топлёное масло полка и бережёт его ценой жизни.' } },
    P7: { sq8:'g7', art:'in-warrior', mirror:true, real:false,
         name:{ en:'Dhanañjaya', ru:'Дхананджая' }, title:{ en:'The Gambler', ru:'Игрок' },
         trait:{ en:'Risky', ru:'Азартный' },
         bio:{ en:'Bet his sandals that Kalinga falls by noon. Would like them back.', ru:'Поставил сандалии на то, что Калинга падёт к полудню. Хотел бы их вернуть.' } },
    P8: { sq8:'h7', art:'in-mace-warrior', mirror:true, real:false,
         name:{ en:'Gopāla', ru:'Гопала' }, title:{ en:'The Cowherd', ru:'Пастух' },
         trait:{ en:'Dreamy', ru:'Мечтатель' },
         bio:{ en:'Left forty cows in Magadha and talks to them in his sleep.', ru:'Оставил в Магадхе сорок коров и разговаривает с ними во сне.' } }
  }
  };
```

- Every bio is ≤ 120 characters in EN. Names are unique across both armies.
- Unused renders: `jp-dark-samurai`, `jp-ronin-kenshin`, `jp-ieyasu-alt`, `jp-king` and `in-spear-maiden` appear on cards and in the campaign. `jp-kabuto-warlord`, `jp-musashi-hideyoshi` and `in-bhairav` are byte-identical copies of `jp-shogun-ieyasu`, `jp-ashigaru` and `in-brute`; Quick Battle never uses them.

---

## 8. Sounds (owner: core, `js/audio.js`)

- **API (kept):** `BC.audio.play(cue, {army})`, where `army` is `'tokugawa'|'maurya'`. The UI picks the army of the **acting troop**. In the campaign it picks by render prefix (`jp-` → tokugawa, `in-` → maurya), via the helper `BC.audio.armyOf(piece)`, which reads `piece.skin` first and then `piece.army`.
- **Synthesis:** cues are synthesized once into AudioBuffers on the first gesture (as today). Chain: master → SFX gain → compressor. Node stays a silent no-op.
- **Scales:** Tokugawa uses the *in* scale D–E♭–G–A–B♭ (koto/shakuhachi); Maurya uses C–D♭–E–G–A♭ (sitar/bansuri).
- **Cue names (exact):** `select, move, attack, tick, land, hit, clash, miss, crit, ko, armour, turn, victory, defeat`, plus the shared `tap, cardLift, spirit, crown, star, heartBreak, whoosh`. Old cue names may stay as aliases.

| Cue | Tokugawa (samurai) | Maurya (Indian) |
|---|---|---|
| select | *Hyōshigi* wood clap: noise bandpass 2.2 kHz Q 6, 30 ms + sine 1,240 Hz with a 40 ms decay | Tabla "na": sine 700 → 640 Hz over 80 ms + a 10 ms click at 4 kHz |
| move (on land) | Soft taiko "don" (sine 110 → 60 Hz, 160 ms, + lowpassed noise) + a **koto pluck** (Karplus-Strong, 300 ms) on a random note from D4 E♭4 G4 A4 | Bayan "ge" (sine 90 → 120 Hz glide, 250 ms) + a **sitar pluck** (Karplus-Strong with a soft-clip buzz and an octave sympathetic string at −18 dB) on a random note from C4 D♭4 E4 G4 A♭4 |
| attack | **Katana swish**: noise bandpass sweep 800 → 6,000 Hz over 180 ms, then a "shing" of sines 2,637 + 3,951 + 5,274 Hz (400 ms) | **Ghungroo** shimmer (6 sines at 4–6 kHz, 15 ms apart) + whoosh 500 → 3,000 Hz. A Knight (elephant) instead gets a **trumpet**: sawtooth 380 → 520 Hz, 350 ms, 7 Hz vibrato, bandpass 900 Hz |
| tick (roll hop) | Wood click: noise bandpass 3 kHz, 12 ms | Tabla "tin": sine 1,050 Hz, 25 ms |
| land (die) | Sine 120 → 70 Hz, 90 ms + click (shared) | (same) |
| hit | Big taiko: sine 80 → 45 Hz, 260 ms + noise thump | Tabla "dha": bayan 85 Hz (200 ms) + dayan 640 Hz ring (150 ms) |
| clash | Two steel clangs 60 ms apart (523/1,307/2,093 Hz, 350 ms) | Manjira: 2 metallic hits (1,800/2,950/4,700 Hz, 500 ms) 50 ms apart |
| miss | **Shakuhachi** fall: sine 587 → 523 Hz, 300 ms, 5 Hz vibrato + breath noise | **Bansuri** fall: sine 784 → 659 Hz, 300 ms + breath noise |
| crit | Taiko + a koto glissando up the in-scale (45 ms steps) + a *rin* bell (1,320 + 3,170 Hz, 1.2 s) | **Shankh conch**: sawtooth 233 + 466 Hz lowpassed at 1.2 kHz, 120 ms attack, 500 ms hold, pitch 233 → 247 Hz + a sitar strum |
| ko (victim's army) | Low taiko roll (4 × 70 Hz, decrescendo) + koto descent A4 → G4 → D4 | Tabla roll down (5 strokes 640 → 380 Hz) + sitar descent A♭4 → G4 → E4 |
| armour | Gong 98 + 147 + 311 Hz, 1.4 s | Temple *ghanta* 980 + 2,460 Hz + gong body 110 Hz, 1.4 s |
| turn (your turn) | Rin bell, −10 dB, 1.5 s | Ghanta, −10 dB, 1.4 s |
| victory | Taiko triple + a koto pentatonic run up two octaves | Conch + tabla tihai (3×3) + a sitar run up |
| defeat | Shakuhachi long fall 440 → 330 Hz, 900 ms | Bansuri long fall 523 → 392 Hz, 900 ms |

**Shared cues:** `tap` sine 880 Hz 40 ms · `cardLift` noise whoosh 2 kHz 80 ms + pop 660 Hz · `spirit` sine 1,175 Hz + a sparkle (2.3/3.1/4.2 kHz) · `crown` coin ding 1,568 + 2,349 Hz · `star` two plucks (a fifth and an octave) in the army scale · `heartBreak` noise highpass 5 kHz 40 ms + sine 1,900 Hz · `whoosh` noise bandpass 1.2 kHz, 220 ms.

**Haptics (unchanged API):** `BC.audio.haptic(name)`, with the patterns given in the §5 timeline.

---

## 9. i18n contract (owner: core creates `js/i18n.js`; translator completes Russian; every UI owner uses it)

### 9.1 API

```js
// js/i18n.js — UMD like util.js; loaded right after util.js (index.html and tests/load.js).
BC.t(key, vars?)         // → string. Lookup order: DICT[lang][key] → DICT.en[key] → key. "{name}" placeholders are filled from vars.
BC.tx(obj, vars?)        // → obj[lang] || obj.en || '' for data strings {en, ru}; vars filled the same way; a plain string passes through.
BC.lang                  // 'en' | 'ru' — read-only getter on window.BC (Object.defineProperty). Never cache it.
BC.i18n = {
  lang(),                // same as BC.lang (use this in Node)
  setLang(l),            // 'en'|'ru'; persists; sets <html lang>; dispatches document 'bc:lang' {detail:{lang}}; no reload
  extend(dict),          // dict = { en:{key:str}, ru:{key:str} } — lets a module register its own keys (campaign, ui extras)
  has(key), keys(),      // for tests
  DICT                   // { en:{…}, ru:{…} }
};
```

- **Persistence:** `localStorage['bc1.lang']` holds the raw string `'en'` or `'ru'` (not JSON). Every read and write is wrapped in `try/catch`. On first run, if nothing is stored, `navigator.language` starting with `ru` gives `'ru'`, otherwise `'en'`.
- **Live switch:** every mounted screen listens for `bc:lang` and re-renders its text in place. A match in progress keeps running; names come through `BC.tx` at render time, so they switch too.
- **Rules for UI code:** no user-visible string literal in `js/ui-*.js`. Numbers, emoji and `K.O.`/`MVP` may be literals. ARIA labels go through `BC.t` too.
- **Keys** are stable dotted ids grouped by screen. Never use the English text as the key.
- **Ownership of the dictionary:** core writes the API and the full EN + RU table in §9.5 (plus `card.*`, `cls.*` and `army.*`). ui-redesign uses only those keys. If it truly needs a new key, it registers it at the top of the ui file that uses it with `BC.i18n.extend({en:{…}, ru:{…}})`, giving both languages (draft Russian is fine). The translator then moves those into `js/i18n.js` and polishes the Russian. The campaign registers its keys (prefix `camp.`) from `js/data-campaign.js` with `BC.i18n.extend`, and its content strings stay `{en,ru}` objects read through `BC.tx`.

### 9.2 Language toggle

- An **EN | RU** segmented pill (96×36, selected segment orange, `data-testid="lang-toggle"`, each segment a button with `data-lang`). It sits on the hub top-left, in Pause and in Settings.
- The campaign road's top bar has the same pill.

### 9.3 Data strings

- `ROSTER` (§7), `campData` content and card names are `{en,ru}` objects or `card.*` keys. Engine log text stays English: the engine never renders UI, and no engine string is shown in the v2 UI.

### 9.4 Fonts

- Rubik and Manrope both include Cyrillic. Request `&subset=cyrillic,latin` (or the default css2 unicode-range).

### 9.5 Core string table (EN / RU, exact keys)

| key | EN | RU |
|---|---|---|
| btn.play | PLAY | ИГРАТЬ |
| btn.continue | CONTINUE | ПРОДОЛЖИТЬ |
| btn.fight | FIGHT! | В БОЙ! |
| btn.resume | RESUME | ПРОДОЛЖИТЬ |
| btn.playAgain | PLAY AGAIN | ЕЩЁ РАЗ |
| btn.home | HOME | ДОМОЙ |
| btn.skip | Skip | Пропустить |
| btn.close | Close | Закрыть |
| btn.back | Back | Назад |
| lang.en / lang.ru | EN / RU | EN / RU |
| hub.campaign | Campaign | Кампания |
| hub.army | Army | Армия |
| hub.mode | {board} · {opp} | {board} · {opp} |
| hub.saved | Round {n} · vs {opp} | Раунд {n} · {opp} |
| a11y.sound / a11y.settings / a11y.pause | Sound / Settings / Pause | Звук / Настройки / Пауза |
| a11y.prevArmy / a11y.nextArmy | Previous army / Next army | Предыдущая армия / Следующая армия |
| opp.easy / opp.normal / opp.hard / opp.friend | Easy / Normal / Hard / vs Friend | Лёгкий / Обычный / Сложный / С другом |
| board.8 / board.6 | 8×8 / 6×6 Blitz | 8×8 / 6×6 Блиц |
| play.opponent / play.board / play.army | Opponent / Board / Army | Соперник / Поле / Армия |
| army.tokugawa / army.maurya / army.random | Tokugawa / Maurya / Random | Токугава / Маурья / Случайно |
| army.tokugawa.full / army.maurya.full | Tokugawa Shogunate / Maurya Empire | Сёгунат Токугава / Империя Маурьев |
| army.title | ARMY | АРМИЯ |
| howto.title | HOW TO WIN | КАК ПОБЕДИТЬ |
| howto.r1 | Troops move like chess pieces | Бойцы ходят как шахматные фигуры |
| howto.r2 | Tap an enemy to attack. Roll 7+ to hit | Нажми на врага — атака. Нужно 7+ |
| howto.r3 | Defeat the King, or get 10 👑 | Победи короля — или набери 10 👑 |
| howto.r3b | Defeat the King, or get 7 👑 | Победи короля — или набери 7 👑 |
| howto.more | How to play | Как играть |
| howto.c1.t / howto.c1.b | Moves / Troops move like chess pieces. A pawn on the far row becomes a Queen. | Ходы / Бойцы ходят как шахматные фигуры. Пешка на последнем ряду становится ферзём. |
| howto.c2.t / howto.c2.b | The Scale / MISS: nothing. CLASH: both lose 1 ❤. HIT: they lose ⚔ hearts. CRIT: instant K.O. | Шкала / ПРОМАХ: ничего. СШИБКА: оба теряют 1 ❤. УДАР: враг теряет ⚔ сердец. КРИТ: сразу K.O. |
| howto.c3.t / howto.c3.b | Bonuses / Each ★ adds 5%. The % on an enemy already counts everything. | Бонусы / Каждая ★ даёт +5%. Процент над врагом уже учитывает всё. |
| howto.c4.t / howto.c4.b | Crowns / Defeat troops to earn 👑. First to the target wins. | Короны / Побеждай бойцов и получай 👑. Кто первым наберёт цель — победил. |
| howto.c5.t / howto.c5.b | Stars / A K.O. earns a ★. At ★★★ a troop becomes a Legend: +1 ❤. | Звёзды / За K.O. — ★. С ★★★ боец становится легендой: +1 ❤. |
| howto.c6.t / howto.c6.b | King's Armour / An unhurt King can't be K.O.'d in one blow. | Броня короля / Невредимого короля нельзя победить одним ударом. |
| howto.c7.t / howto.c7.b | Cards / +1 Spirit each turn. One card per turn, before you act. | Карты / +1 дух каждый ход. Одна карта за ход, до действия. |
| match.yourTurn | YOUR TURN | ТВОЙ ХОД |
| match.you | You | Ты |
| match.thinking | Thinking… | Думает… |
| match.turnsLeft | {n} turns left · most 👑 wins | Осталось ходов: {n} · побеждает больше 👑 |
| match.needSpirit | Need {n} Spirit | Нужно духа: {n} |
| match.spirit | Spirit | Дух |
| match.captain | Captain | Капитан |
| hint.details | Tap again for details | Нажми ещё раз — подробнее |
| fx.miss / fx.clash / fx.hit / fx.crit | MISS / CLASH! / HIT! / CRIT! | ПРОМАХ / СШИБКА! / УДАР! / КРИТ! |
| fx.ko | K.O.! | K.O.! |
| fx.armour | ARMOUR! | БРОНЯ! |
| fx.hitChance | HIT {p}% | УДАР {p}% |
| fx.need | Roll {n}+ to hit | Нужно {n}+ |
| fx.duel | KINGS' DUEL | ДУЭЛЬ КОРОЛЕЙ |
| fx.victory / fx.defeat | VICTORY / DEFEAT | ПОБЕДА / ПОРАЖЕНИЕ |
| fx.success / fx.failed | SUCCESS! / FAILED | УСПЕХ! / ПРОВАЛ |
| zone.miss / zone.clash / zone.hit | MISS / CLASH / HIT | ПРОМАХ / СШИБКА / УДАР |
| chip.star | ★ +{p}% | ★ +{p}% |
| chip.aim | Aim +{p}% | Меткость +{p}% |
| chip.guard | Guard −{p}% | Защита −{p}% |
| chip.level | Lv {s}{p}% | Ур. {s}{p}% |
| chip.card | {name} {s}{p}% | {name} {s}{p}% |
| char.health / char.damage / char.aim / char.guard / char.armour | Health / Damage / Aim / Guard / Armour | Здоровье / Урон / Меткость / Защита / Броня |
| char.armourText | Can't be K.O.'d in one blow while unhurt | Пока цел, его нельзя победить одним ударом |
| char.armourBroken | Armour broken | Броня разбита |
| char.movesAs | Moves as | Ходит как |
| char.legend | Legend | Легенда |
| char.thisMatch | This match: {n} K.O. | Этот бой: K.O. {n} |
| char.career | Career: {b} battles · {k} K.O. | Карьера: боёв {b} · K.O. {k} |
| cls.P / cls.N / cls.B / cls.R / cls.Q / cls.K | Pawn / Knight / Bishop / Rook / Queen / King | Пешка / Конь / Слон / Ладья / Ферзь / Король |
| rank.recruit / rank.veteran / rank.hero / rank.legend | Recruit / Veteran / Hero / Legend | Новобранец / Ветеран / Герой / Легенда |
| res.victory / res.defeat | VICTORY! / DEFEAT | ПОБЕДА! / ПОРАЖЕНИЕ |
| res.mvp | MVP | MVP |
| res.king | The King has fallen | Король пал |
| res.crowns | {n} crowns reached | Набрано корон: {n} |
| res.limit | Most crowns at the limit | Больше корон к концу |
| res.duel | Won the Kings' Duel | Победа в дуэли королей |
| res.duelLost | Lost the Kings' Duel | Поражение в дуэли королей |
| res.surrender | Surrendered | Сдался |
| res.rankUp | {name} → {rank}! | {name} → {rank}! |
| res.tryEasy | Try Easy? | Попробовать лёгкий? |
| res.cardsNew | NEW! Battle Cards | НОВОЕ! Боевые карты |
| res.cardsLine | Spend Spirit to boost attacks | Трать дух на усиление атак |
| pause.title | PAUSED | ПАУЗА |
| pause.howto | HOW TO PLAY | КАК ИГРАТЬ |
| pause.sound | SOUND | ЗВУК |
| pause.surrender | SURRENDER | СДАТЬСЯ |
| pause.sure | Sure? | Точно? |
| set.title | SETTINGS | НАСТРОЙКИ |
| set.volume | Sound volume | Громкость |
| set.vibration | Vibration | Вибрация |
| set.speed | Battle speed | Скорость боя |
| set.speedNormal / set.speedFast | Normal / Fast | Обычная / Быстрая |
| set.language | Language | Язык |
| set.reducedMotion | Reduced motion | Меньше анимации |
| set.reset | Hold to reset progress | Удерживай, чтобы сбросить прогресс |
| set.resetDone | Progress reset | Прогресс сброшен |
| set.on / set.off | On / Off | Вкл / Выкл |
| guide.tapTroop | Tap your troop | Выбери бойца |
| guide.move | Move | Ходи |
| guide.attack | Tap to attack! | Атакуй! |
| guide.goal | Get {n} 👑 or beat the King | Набери {n} 👑 или победи короля |
| cardKind.boost / cardKind.instant / cardKind.pick | Boost / Instant / Pick a troop | Усиление / Мгновенно / Выбери бойца |
| `card.<id>.name` / `card.<id>.fx` | the 16 rows of §2.3 | the 16 rows of §2.3 |
| toast.oldSave | Old saved game cleared | Старое сохранение удалено |

Campaign keys (`camp.*`) are §10.7. Twists, skills and pools are `{en,ru}` data in `js/data-campaign.js`.

### 9.6 Tests (core, `tests/i18n.test.js`)

1. Every key in `DICT.en` exists in `DICT.ru` and vice versa, and every value is non-empty.
2. `{var}` placeholders match between EN and RU for each key.
3. `t` fills vars; a missing key returns the key; a missing RU value falls back to EN.
4. `tx({en,ru})` follows `setLang`.
5. `setLang` survives a throwing `localStorage` stub.
6. All 16 deck cards have `card.<id>.name` and `.fx` in both languages.
7. Every ROSTER `{en,ru}` has both keys.

---

## 10. Campaign contract (owner: campaign)

`campaign.md` (design-campaign) is the detailed spec. Its content source is `campaign-data.draft.js` (both in `/tmp/claude-0/-home-user-task/6cd531ab-8f11-56bf-b539-59eeb2bd8b6b/scratchpad/redesign/`). This section is binding and overrides both where they differ.

### 10.1 What the campaign is

- **"The Ivory Road":** Musashi's rōnin crew chases a lost ivory chess elephant through two wars.
- **Structure:** 3 chapters, each **one vertical road** of 8–9 nodes: Ch1 Sekigahara 1600 (9 nodes), Ch2 Kalinga 261 BCE (9), Ch3 The Ivory Throne (8).
- **Node types:** FIGHT · HEIST · CHOICE · RECRUIT · CAMP · BOSS.
- **Characters:** 17 named characters, levelled with gold (L1–L5). Squad cap 5/6/7 troops plus Musashi, with automatic formation.
- **Wanted:** one meter (0–5) that adds bounty hunters at 2 and 4.
- **Medals:** 0–3 per fight node.
- **No penalties:** losing costs nothing.
- **Every fight** is a 6×6 match on `board:'skirmish6'`, `tier:'basic'` (no cards), `mode:'skirmish'`, using the match screen of §4.5.
- **Deleted:** everything in GDD §4 (campaign.md §14 lists it).

### 10.2 Judge deltas to the draft data (apply all)

| # | Delta |
|---|---|
| J1 | **Kumohachi**: `art:'jp-cavalry-shingen'`, `cls:'N'`. He is the white-haired old rider ("Ninety winters… still riding"). This frees `jp-fortress-general`. |
| J2 | **Genba**: `art:'jp-fortress-general'`, both in the roster and as the 1-3 leader. `jp-musashi-hideyoshi` is a byte copy of `jp-ashigaru` and would make the bandit king look like your pawns. Never use `jp-musashi-hideyoshi`. |
| J3 | Node 2-7 option B: `ok:['boss:leaderHurt']` (the draft wrote `next:bossHurt`, which is not in the effect vocabulary). |
| J4 | **Chapter 3 enemies are shades:** every p2 piece in a Ch3 fight gets `rim:'shade'` (violet duotone, §3.3), except the 3-8 boss leader and the named Chandragupta. Sharing a face is then thematic ("Same faces. Wrong eyes."). |
| J5 | `in-brute` (identical to `in-bhairav`) is not used anywhere in Ch3 except as Bhairav: 3-4 `e6` → `jp-dark-samurai`; 3-7 `b6` hunter → `in-elephant-rider`. |
| J6 | Campaign fights use `tier:'basic'`, which now exists. There is no tier-1 fallback. |
| J7 | **No mid-fight resume:** leaving the app during a fight means the fight never happened. Clear `state.active` on load; pending modifiers are not burned. (This removes the dependency on the match save.) |
| J8 | Campaign results are the campaign's own overlay (`ownsFinish`), using the §4.7 visual language: VICTORY stamp → medals → gold roll-up → join reveal → K.O. strip → CONTINUE. Defeat: "Nothing lost. Try again?" with TRY AGAIN and ROAD. |
| J9 | Every campaign string is `{en,ru}` data or a `camp.*` key registered with `BC.i18n.extend`. The road, cards and squad re-render on `bc:lang`. |
| J10 | Talents keep the 3 ids `steel`/`shadow`/`charm`; the EN display names are Steel/Shadow/Charm and the RU Сила/Тень/Обаяние. |

### 10.3 Data shapes (`js/data-campaign.js` → `BC.campData`; replaces `BC.region1` entirely)

```js
BC.campData = {
  CHARS,        // { id: { cls, art, talent, skill, skillFrom?, joinLvl, real?, hero?, legendary?, mirror?,
                //         name{en,ru}, tag{en,ru}, bio{en,ru} } }  — 17 entries (campaign.md §10.1 + J1/J2)
  CHAPTERS,     // [{ id:'ch1', n, enemyFaction:'west'|'maurya'|'shade', base, squadCap, hunterArt, namePool,
                //    place{}, year{}, title{}, intro{}, outro{}, nodes:[Node] }]
  TWISTS,       // { tutorial|outnumbered|ambush|heist|elephants|escort|veterans|mirror|bountyStorm|boss: { chip{}, rule{} } }  (campaign.md §6.2)
  SKILL_TEXT,   // { niten|sutemi|longShaft|yabusame|ninetyWinters|kabukiSwap|ironClub|courier: {en,ru} }  (campaign.md §10.3)
  NAME_POOLS,   // { jp:{en:[],ru:[]}, in:{…}, shade:{…}, hunters:{ ch1:{en:[],ru:[]}, ch2, ch3 } }  (campaign.md §10.4)
  COACH,        // { forceFaces:[14,'clash6'], lines:[{en,ru} ×3] }  (campaign.md §6.5)
  ECON: { upgrade:{2:60,3:120,4:240,5:480}, levelCap:{1:3,2:4,3:5}, medalGold:10, bounty:25,
          replay:{ fight:[20,30,40], heist:[60,80,100], boss:[50,75,100] },
          heat:{ max:5, heistWin:2, fightWin:-1, camp:-1, hunters:[[2,1],[4,2]] } },
  FACTIONS: { squad:{name:{en:'Your squad',ru:'Твой отряд'}}, west:{name:{en:'Western Army',ru:'Западная армия'}},
              maurya:{name:{en:'Maurya host',ru:'Войско Маурьев'}}, shade:{name:{en:'Shades',ru:'Тени'}} }
};
// Node:  { id:'1-3', type:'fight'|'heist'|'choice'|'recruit'|'camp'|'boss', title{}, beat{}, twist?, ai?, gold?, cap?, heat?,
//          join?, coach?, ally?, enemy?:[Enemy]|'@mirror', boss?:{name{},tag{},power{}}, pick?:[id,id],
//          a?:{label{}, fx[], cost?}, aText?{}, b?:{label{}, talent, dc, ok[], fail[], okText{}, failText{}} }
// Enemy: { cls, lvl, sq:/^[a-f][4-6]$/, art, name?{}, leader?, courier?, hunter?, skills?, stars?, hpBonus?, rim? }
```

- **Logic** (`js/campaign.js` → `BC.campaign`, pure, Node-testable, no DOM, every mutator returns a new state): exactly the API in campaign.md §12. That includes `newCampaign`, `nodeStatus`, `currentNode`, `hunterCount`, `squadFormation`, `buildMatchCfg` (campaign.md §6.4 with `tier:'basic'`), `fightResult`, `applyFightResult`, `choiceOdds`, `choose`, `recruit`, `camp`, `upgradeCost`, `upgrade`, `setSquad`, `enterChapter`, `serialize`, `load` and `validateData`.
- **Formation** is automatic (campaign.md §4.2); there is no deploy screen.

### 10.4 Rewards and economy (exact)

| Source | Ch1 | Ch2 | Ch3 |
|---|---|---|---|
| FIGHT first clear / replay | 40 / 20 | 60 / 30 | 80 / 40 |
| HEIST first clear / replay (Wanted +2 each time) | 120 / 60 | 160 / 80 | 200 / 100 |
| BOSS first clear / replay | 200 / 50 | 300 / 75 | 400 / 100 |

- New medal: +10 gold each, at most 30 per node, ever.
- Bounty hunter K.O.: +25 gold (paid even on a loss). Start gold is 0.
- Upgrades cost 60/120/240/480 (to L2/L3/L4/L5). The level cap is L3/L4/L5 by highest chapter unlocked.
- **Medals:** 1 for the win · 2 if you lost at most 1 troop · 3 if you lost none (Musashi's wounds don't count; an escort ally counts).
- **Wanted:** heist win +2 · fight/boss win −1 · camp −1 (node data says `heat:-2` for camps; **[judge]** use the node's `heat` value, so camps give −2) · listed choice outcomes ±1 · 0 on first entry to each chapter. Hunters: 1 at ≥ 2, 2 at ≥ 4. 3-7 has its own.
- No chests, shop, timers, energy or other currencies.

### 10.5 Node list (26 nodes, EN + RU). Enemy lineups are in the draft data with J1–J5 applied.

| id | type · twist · AI · cap | Title EN / RU | Beat EN | Beat RU | Reward |
|---|---|---|---|---|---|
| 1-1 | fight · tutorial · rookie | Rice Tax / Рисовый налог | Bandits stole the inn's rice. Get it back before supper. | Разбойники украли рис у трактира. Верни его до ужина. | +40 🪙 |
| 1-2 | recruit | Who's Hiring? / Кто нанимает? | Two strangers want in. Pick one. The other waits until you're famous. | Двое хотят к тебе. Выбери одного. Второй подождёт, пока ты прославишься. | pick okuni / sakichi |
| 1-3 | fight · outnumbered · rookie | Genba's Den / Логово Гэмбы | The bandit king sleeps on stolen armour. Wake him up. | Король разбойников спит на краденых доспехах. Разбуди его. | +40 🪙 · joins: genba |
| 1-4 | choice | The Sealed Letter / Запечатанное письмо | Kuroda pays you to carry a sealed letter to the boy-lord on Mt. Matsuo. | Курода платит, чтобы ты отнёс письмо юному князю на гору Мацуо. |  |
| 1-5 | heist · veteran · cap 10 | The Kunitomo Guns / Ружья Кунитомо | Twenty muskets on an ox-cart. Catch the driver before he bolts. | Двадцать ружей на воловьей телеге. Поймай возницу, пока не удрал. | +120 🪙 · Wanted +2 |
| 1-6 | camp | Enkō-ji Ruins / Руины Энко-дзи | A burned temple full of deserters. Nobody asks names here. Lie low. | Сгоревший храм, полный дезертиров. Имён тут не спрашивают. Затаись. | Wanted -2 |
| 1-7 | recruit | Akasaka Camp / Лагерь Акасака | Two Eastern warriors offer their blades. You can feed only one. | Два воина Востока предлагают мечи. Прокормить ты можешь одного. | pick ii / kumohachi |
| 1-8 | fight · ambush · veteran | Rain on the Kuise / Дождь над Куисэ | Shima Sakon waits in the reeds. The trap is already closing. | Сима Сакон ждёт в камышах. Ловушка уже захлопывается. | +40 🪙 |
| 1-9 | boss · veteran · cap 14 | Hour of the Horse / Час Лошади | Noon. The fog lifts. Ishida Mitsunari draws the oni mask down. | Полдень. Туман уходит. Исида Мицунари опускает маску они. | +200 🪙 · joins: sakon |
| 2-1 | fight · outnumbered · veteran | Daya River / Река Дая | A Maurya captain blocks the ford with six spears. You have fewer. | Капитан Маурьев перекрыл брод шестью копьями. У тебя меньше. | +60 🪙 · joins: ugrasena |
| 2-2 | choice | The Fisherman / Рыбак | A fisherman can row you past the Maurya camp. He wants paying. | Рыбак может провезти тебя мимо лагеря Маурьев. Хочет денег. |  |
| 2-3 | recruit | Dhauli Village / Деревня Даули | The village will lend you one fighter. Choose fast. Drums are coming. | Деревня даст тебе одного бойца. Выбирай быстро. Слышны барабаны. | pick padma / harin |
| 2-4 | heist · veteran · cap 8 | The Salt Convoy / Соляной обоз | Maurya salt rolls to the front. Make it roll to the village instead. | Соль Маурьев едет на фронт. Пусть лучше едет в деревню. | +160 🪙 · Wanted +2 |
| 2-5 | fight · elephants · veteran | The Elephant Line / Стена слонов | Three war elephants. The ground shakes before they even move. | Три боевых слона. Земля дрожит, а они ещё стоят. | +60 🪙 |
| 2-6 | camp | Rock of Edicts / Скала эдиктов | Old words on a rock. Soldiers don't read. Rest in its shadow. | Старые слова на скале. Солдаты не читают. Отдохни в её тени. | Wanted -2 |
| 2-7 | choice | The Monk / Монах | A monk walks between the armies, asking both sides to stop. | Монах идёт между армиями и просит обе стороны остановиться. |  |
| 2-8 | fight · escort · veteran | Save the Queen / Спаси царицу | Queen Asandhimitra shields the wounded of both armies. Get her out alive. | Царица Асандхимитра укрывает раненых обеих армий. Выведи её живой. | +60 🪙 · joins: asandhimitra |
| 2-9 | boss · warlord · cap 14 | Dhauli Hill / Холм Даули | Chaṇḍāśoka himself takes the field. The river runs red behind him. | Сам Чандашока выходит на поле. Река за ним красна. | +300 🪙 |
| 3-1 | fight · veterans · veteran | The Ivory Gate / Костяные врата | Shades of old soldiers. They remember every fight they ever won. | Тени старых солдат. Они помнят каждую свою победу. | +80 🪙 |
| 3-2 | choice | The Mirror Pool / Зеркальный пруд | A pool shows the battle to come. Stare too long and it stares back. | Пруд показывает грядущую битву. Смотришь долго — и он смотрит в ответ. |  |
| 3-3 | recruit | Two Great Lords / Два великих правителя | Ashoka and Ieyasu both offer to lead your vanguard. One goes first. | Ашока и Иэясу оба хотят вести твой авангард. Первым пойдёт один. | pick ashoka / ieyasu |
| 3-4 | heist · veteran · cap 8 | Map of Boards / Карта досок | A shade carries the map to the Throne. Catch him before he fades. | Тень несёт карту к Трону. Поймай её, пока не растаяла. | +200 🪙 · Wanted +2 |
| 3-5 | fight · mirror · veteran | Mirror Army / Зеркальное войско | Your own squad steps out of the fog. Same faces. Wrong eyes. | Из тумана выходит твой же отряд. Те же лица. Чужие глаза. | +80 🪙 |
| 3-6 | camp | Last Fire / Последний костёр | One fire before the Throne. Sharpen blades. Tell bad jokes. | Последний костёр перед Троном. Точите клинки. Шутите плохо. | Wanted -2 |
| 3-7 | fight · bountyStorm · veteran | Bounty Storm / Шторм охотников | Every hunter in history wants the elephant. They found you first. | Все охотники истории хотят слона. Тебя они нашли первым. | +80 🪙 |
| 3-8 | boss · warlord · cap 16 | The Ivory Throne / Костяной трон | Bhairav guards the elephant. He has never lost. Not once. Not ever. | Бхайрав стережёт слона. Он не проигрывал. Ни разу. Никогда. | +400 🪙 · joins: chandragupta |

CHOICE nodes pay per option (see the draft's `a`/`b`). RECRUIT gives the picked character now, and the other joins after that chapter's boss.

### 10.6 Campaign screens (phone 390×844 first; desktop notes inline). Everything follows §3.

- **Road** (campaign.md §3):
  - One vertical ribbon per chapter, bottom → top, 36 px wide (desktop 44), `--bg-3` at 70%; the cleared part fills with `--grad-orange`. No tiles, grid or thin lines.
  - Nodes zig-zag at x = 50/72/30/66/34/70/32/64/50 % of the width, spaced 132 px (desktop 150).
  - **Node discs:** locked 64 px `--bg-2` with the icon at 40%; **current** 88 px `--grad-orange` with a soft scale pulse and a floating **PLAY** ribbon; cleared 72 px `--grad-purple` with medals ●●○ underneath.
  - The node discs are icon buttons, not characters, so the "no circles" rule does not apply to them.
  - Musashi's cutout (96 px, `jp-ronin-kenshin`) stands next to the current node and hops up the ribbon when a node clears (600 ms, 3 hops). The boss cutout (200 px) always stands on the top node, at 70% opacity until it is current.
  - **Top bar (56 px):** back, the chapter chip "CH 1 · SEKIGAHARA" (a sheet to switch chapters), the gold pill, the WANTED pill (5 stars) and the EN|RU pill.
  - **Bottom bar (72 px):** ROAD | SQUAD tabs, with a dot on SQUAD when an upgrade is affordable.
  - Node type icons are inline SVG strings inside `js/ui-campaign.js` (the campaign does not edit `index.html`).
- **Node card** (FIGHT/HEIST/BOSS): a bottom sheet 420 tall (desktop a 520×560 panel). Twist chip · title (display 28) · beat (UI 17, ≤ 2 lines) · an enemy head strip (the leader first, 72 px, with a crown or coin chip) plus a "+1 bounty hunter!" chip · a reward row · pending chips · a big FIGHT! (replay: "REPLAY · +20 🪙"). The boss variant has a 260 px boss cutout breaking out of the top.
- **Choice card:** A is a sure thing (orange button with outcome chips). B is a roll (purple button with the talent, the best character's head and "need 11+ · 50%"); it opens the scale in two-zone mode via `BC.fx.scaleRoll` (§5), then SUCCESS!/FAILED with the outcome line, and back to the road after 1.6 s or a tap.
- **Recruit card:** two 300 px cutouts (desktop 420) side by side, idling, each with name, class, talent and skill. One tap picks. The picked one steps forward with "JOINED!"; the other fades with "{name} joins after the boss".
- **Camp:** a campfire glow with rising CSS sparks, Musashi plus 2 squad cutouts, the beat line, and the Wanted pill animating down. Buttons: SQUAD (primary) and CONTINUE.
- **Join reveal:** a conic light burst; the cutout drops in (1.3 → 1, 380 ms); name (display 40); "JOINED YOUR SQUAD!"; bio.
- **Chapter intro/outro:** the place (display 44), a year chip, one line, and the boss silhouette (`brightness(0)` with an orange rim light) → START. The Ch3 outro is the ending: Chandragupta's join, then "You hold the Ivory Elephant. History is yours.", then CAMPAIGN COMPLETE.
- **Squad:**
  - Header "SQUAD 5/5" with the cap note.
  - The squad row: Musashi plus the troops, 120 px cutouts on one shared contact shadow, each with a level badge.
  - A bench grid of 3 columns (desktop 6), with no border. Characters you haven't met are hidden. Waiting characters show at 40% with "after the boss".
  - Tap → the §6.3 character card plus the campaign block: Level n pips · skill line (locked under L3: "Unlocks at L3") · talent chip · career line · **UPGRADE · 120 🪙** (or "Need 120 🪙" / "Max for now · Ch 2 unlocks L4") · In-squad toggle (disabled for Musashi).
- **Hub chip:** `BC.uiCampaign.hubChip()` returns `{ place:{en,ru}, progress:'3/9', icon:<type>, head:'cut/jp-ronin-kenshin.webp' }`, or `null` before the first open.

### 10.7 Campaign strings

- Use the key table in campaign.md §10.2, with every key prefixed `camp.` (e.g. `camp.replay`, `camp.joinedSquad`, `camp.objLeader`). Register them from `js/data-campaign.js` with `BC.i18n.extend({en:{…}, ru:{…}})`.
- Twists (campaign.md §6.2), skill lines (campaign.md §10.3) and name pools (campaign.md §10.4) are `{en,ru}` data. Shade names render as "Shade {name}" / "Тень-{имя}".

### 10.8 Save format

- **Key `bc2.campaign`:** `{ v:2, kind:'campaign', savedAt, state }`, with `state` exactly as in campaign.md §13. `active` is always cleared on load (J7).
- If `bc1.campaign` exists, delete it and show `camp.rebuilt` ("The campaign was rebuilt. Fresh start!") once.
- Every storage call is wrapped in `try/catch`.
- `resetProgress` (ui-app) also drops `bc2.campaign`.

### 10.9 Campaign tests (`tests/campaign.test.js`, new; delete the old `campaign.test.js` and `dsl.test.js`)

These are the 12 tests in campaign.md §15, plus:

13. Every enemy and character `art` is in `assets/cut/` and is never `jp-musashi-hideyoshi`.
14. In Ch3, `in-brute` is used only by the 3-8 leader (`in-bhairav`).
15. `buildMatchCfg(...).tier === 'basic'` for every fight node, and with J4 every Ch3 enemy except the boss and Chandragupta has `rim:'shade'`.

### 10.10 Campaign ↔ match screen interface (binding for both ui-redesign and campaign)

```js
// campaign side (ui-campaign.js)
var cfg = BC.campaign.buildMatchCfg(state, nodeId, { replay });
BC.match.script = {
  campaign: { node: nodeId, replay: !!replay },
  ownsFinish: true,                      // M.finish() calls onFinish instead of opening #/results
  teamBySide: true,                      // p1 uses --mr, p2 uses --tk (health bars, name tags, glows)
  objective: { kind: 'leader'|'courier'|'escort', name: {en,ru}, n: rounds },   // the chip on the opponent banner
  koTarget: { have: 0, need: n },        // "{have}/{need} K.O. to win" on the player banner (kept live by ui-redesign from state)
  twist: { chip: {en,ru}, rule: {en,ru} },  // shown as a 2 s banner at match start
  coach: { forceFaces: [14, 'clash6'], lines: [{en,ru}, …] } | null,
  names: { '<pieceId>': {en,ru} },       // relabels on a language switch; falls back to piece.name
  describe: function (piece) { return { title:{en,ru}, bio:{en,ru}, trait:{en,ru}|null, extra:{ level, skill:{en,ru}|null } } | null; },
  onFinish: function (res) { /* res.state = the final match */ }
};
BC.match.begin(BC.engine.newMatch(cfg), { opponent: node.ai, humanSide: 'p1', campaign: true });
BC.app.go('match');
```

- **ui-redesign implements:**
  - Honour every field above.
  - `forceFaces[i]` applies to the human's i-th attack as `act.face` with `act.scripted = true`. A number is the face; `'clash6'` means `face = clamp(6 − MOD, 2, 19)`.
  - Pause shows "Leave fight" (`camp.leaveFight`), which calls `BC.match.surrender()`.
  - `M.save()` does nothing while a script is set (as today).
  - After `onFinish`, `M.script` is cleared by the campaign.
- **Unit art:** `piece.skin` (`'cut/<art>.webp'`) wins over the roster.
- **Name:** `script.names[id]` → roster → `piece.name` → `t('cls.'+cls)`.

---

## 11. File ownership (build agents)

| Agent | Owns (writes only these) | Must not touch |
|---|---|---|
| **ui-redesign** | `index.html`, `css/tokens.css`, `css/style.css` (**except** the delimited Campaign section at its end), `css/board.css`, `css/print.css` (may be emptied or unlinked), `js/ui-app.js`, `js/ui-board.js`, `js/ui-input.js`, `js/ui-fx.js`, `js/ui-hud.js`, `js/ui-screens.js` | engine/data/audio/i18n/campaign files, tests |
| **core** | `js/data.js`, `js/engine.js`, `js/cards.js`, `js/ai.js`, `js/audio.js`, `js/i18n.js` (new: API + §9.5 table EN+RU + `card.*`), `tests/load.js` (add `'i18n'` after `'util'`), `tests/data.test.js`, `combat.test.js`, `match.test.js`, `odds.test.js`, `cards.test.js`, `ai.test.js`, `determinism.test.js`, `balance.mc.test.js`, `tests/i18n.test.js` (new) | ui-*, css, campaign files |
| **campaign** | `js/campaign.js`, `js/data-campaign.js`, `js/ui-campaign.js`, `tests/campaign.test.js` (rewrite), delete `tests/dsl.test.js`; the block in `css/style.css` from the line `/* ===== CAMPAIGN (owned by campaign agent) ===== */` to EOF | everything else |
| **translator** (runs after the others) | `js/i18n.js` (Russian polish; moves `BC.i18n.extend` keys into the main table), and replacing leftover hard-coded user-visible strings in `js/ui-*.js` with `BC.t` calls (text-only edits, no logic changes) | logic, css, data shapes |

**Shared-file protocol:**
- **css/style.css:** ui-redesign keeps the marker line `/* ===== CAMPAIGN (owned by campaign agent) ===== */` as the last block of the file and never edits anything after it. Before any whole-file rewrite it must re-read the file and keep the tail byte-for-byte. The campaign agent edits only after the marker (append with Edit; create the marker at EOF if it's missing).
- **index.html:** ui-redesign adds `<script defer src="js/i18n.js">` right after `util.js`. It keeps the script order `util, i18n, rng, data, data-campaign, engine, cards, ai, campaign, audio, ui-app, ui-board, ui-input, ui-fx, ui-hud, ui-screens, ui-campaign`, drops the old rim symbols from the sprite, adds the Google Fonts `<link>` and sets `theme-color` to `#0F0424`.
- **Requests:** anything needed from another owner goes to `scratchpad/redesign/requests-<label>.md`. Don't edit their files.
- **Integration seams:**
  - ui ↔ core: `BC.t`/`BC.tx`/`BC.i18n`, `BC.data.ROSTER`/`rosterFor`/`rosterSlot`, `ARMIES.*.deck`, `TIERS.quick`/`basic`, `BC.audio.play`/`armyOf`, `p.kos`.
  - ui ↔ campaign: §10.10, `BC.uiCampaign.mount(el, params)`/`unmount()`/`hubChip()`, `BC.fx.scaleRoll`.
  - Code against these names even if the other side has not landed yet: guard with `if (BC.x)`, and never crash.

---

## 12. Acceptance checks (Playwright + node; run by every agent on what it owns, and in full by the final verifier)

**Setup:** serve `game/` over `file://` (`page.goto('file://…/game/index.html?test=1')`). Viewports: **390×844, 360×640, 1440×900**. Use `?speed=instant` only where a check says so; timing checks run at Normal speed.

**Test hooks (ui-redesign must provide):**
- `window.BCT = { app, match, state(), lang() }`.
- `data-testid` on: `play`, `lang-toggle` (with `[data-lang=en|ru]` buttons), `pause`, `board`, `cinematic`, `char-card`, `hand`, `name-tag`, `pct-chip`.
- Squares carry `[data-sq="e4"]`; units carry `.unit[data-id="<piece.id>"]`. The cinematic root has `data-phase` = `roll` | `result` | `done`.

| # | Check | Pass when |
|---|---|---|
| A1 | Console clean | Zero `console.error` and zero uncaught `pageerror` across hub → play sheet → Quick Battle 8×8 (5 AI turns) → pause → settings → army → campaign road → node card, at all 3 viewports |
| A2 | Readable combat | Forcing an attack at Normal speed: `[data-testid=cinematic]` is visible ≥ 2,000 ms from the tap; a tap at +600 ms ends it within 300 ms; no Continue button exists inside it |
| A3 | Tap enemy = attack | Select a troop that has a capture, tap the target square: the cinematic opens within 150 ms and no other dialog, sheet or confirm (`[role=dialog]` other than the cinematic) appears |
| A4 | Big board, no scroll | Phone 390 and 360: `board.getBoundingClientRect().width ≥ 0.92 × innerWidth`; all viewports: `document.documentElement.scrollWidth ≤ innerWidth` on every screen. Desktop board ≥ 700 px |
| A5 | AI is not rushed | Over 5 AI turns at Normal (veteran): time from the human move landing to the AI piece starting to move ≥ 700 ms each (≥ 900 ms on veteran); every hop animation lasts ≥ 300 ms |
| A6 | Rules are surfaced | First launch: PLAY shows How to Win with exactly 3 rows and a visible scale element; tapping FIGHT! starts the guided 6×6 match with the coach pointer |
| A7 | No forts | In a Quick Battle on both boards, no element carries a fort class/icon, the squares c4/f4/c5/f5 (8×8) and b3/e4 (6×6) have the same computed background as other squares of their colour, and `BC.engine.odds()` breakdowns never contain `Fort` (`node`: quick tier) |
| A8 | No circles, rings or lines | For every `.unit` and its descendants: no computed `border-width > 0` with a visible colour, no `outline`, no `box-shadow` with a spread ring, and no element with `border-radius ≥ 40%` plus a border or ring. No `.square` has a border or inner content other than the dot/tint/chip. No Chronicle/log, captured tray or "Your army" element exists on the match screen. The health bar exists on every unit |
| A9 | Logo free | The hub logo `img` and its ancestors up to the screen have no `border-radius ≥ 40%` with a background, border or ring |
| A10 | RU everywhere | Click RU: `BCT.lang() === 'ru'` and `localStorage['bc1.lang'] === 'ru'`. On hub, play sheet, match (with a name tag and the character card open), pause, results (forced), army, campaign road and a node card, every visible text node has no word of ≥ 3 Latin letters except the allowlist `EN`, `RU`, `MVP`, `K.O.`. Reload: still RU. Click EN: the hub returns to English |
| A11 | Campaign clear | A new campaign: the road shows Ch1 with exactly one current node (1-1) and the boss visible at the top. Tapping 1-1 opens a card with one primary button; FIGHT! opens the match screen with the objective chip; winning (forced via `BCT`) returns to the road with 1-2 current |
| A12 | Army sounds | `BC.audio.cues()` includes every cue name in §8; `play('move',{army:'tokugawa'})` and `{army:'maurya'}` render different buffers (node: `BC.audio.synth`) |
| A13 | Art direction | Screenshots of hub, match (select + name tag), cinematic mid-roll, character card, results and campaign road at 390×844 and 1440×900 are reviewed against §0 and §3. Orange/purple palette, no brown, chunky stroked display type, cutouts never boxed |
| A14 | Tests green | `node --test tests/` passes; the count is reported |

---

## 13. Superseded, cut and known risks

**Superseded in GDD/BUILD_SPEC:**
- GDD §0 (tiers as a product feature; the campaign "Five Days"), §3.5 promotion choice, §3.9–3.12 for v2 tiers (Riposte, Rest, Support, forts), §4 (the whole campaign), §6 (all screens), and §6.13.
- BUILD_SPEC's UI, screen, CSS and campaign sections.
- The engine sections remain the reference for tiers 1–3.

**Cut on purpose:**
- Everything in §2.4.
- From GDD §4, the whole open-world campaign (campaign.md §14).
- Renown levels and card unlocks; lore-fact unlocks; the Codex; the printable rules.

**Known risks:**
1. Tokugawa's deck averages 1.875 Spirit against Maurya's 2.125. Core reports a self-play army win rate (§2.3).
2. Two pawn renders per army add faces but weaken the class read. The size ladder carries it. If playtests confuse players, fall back to one pawn render per army and keep the names.
3. With no undo, a mis-tap on an enemy can't be taken back. Two deliberate taps plus the visible % chip are the mitigation.
4. Russian runs up to 35% longer. Labels shrink rather than wrap (§3.4).
5. Google Fonts don't load from `file://` without a network. The system fallbacks must look acceptable (Arial Black for display).
6. Campaign win rates come from AI-vs-AI runs on tier 1. `basic` removes Riposte and Rest, which slightly helps attackers, and the courier rule makes heists a little easier. The campaign agent re-runs its sim on `basic` after J1–J5 and reports.
7. `in-elephant-rider` is Bindusara in Quick Battle and a generic elephant in the campaign. This is accepted because the modes are separate and the face rule is applied per mode.
8. ui-redesign touches 6 large JS files at once. Keep `BC.match` (`start`, `begin`, `act`, `finish`, `surrender`, `script`, `state`) and `BC.app` (`go`, `toast`, `settings`, `progress`, `saveProgress`, `KEYS`) stable, because the campaign codes against them.
9. The **match save key** becomes `bc2.match` (v:2, which also stores the tier). An old `bc1.match` is dropped with `toast.oldSave`. Settings stay in `bc1.settings` with new fields `speed`, `reducedMotion`, `vibration`, `volume`. Progress stays in `bc1.progress` with new fields `career`, `cardsUnlocked`, `tutorialDone`, `lastSetup` and `lossStreak`; unknown old fields are ignored.

## 14. QA round 1 fixes (fixer-r1) — these override the sections above where they differ

- **Board layers.** Bottom to top: squares → figures → move dots (`.b-dots`, 34% of a square, purple .62 with a white glow) →
  health bars, crown/star/skull pips and head markers (`.b-hp`, one `.u-hpw` per unit, moved with the unit on every hop) →
  name tag and % chips. A head poking up from the row in front never hides a bar or a dot. The selected troop draws above its row.
- **Name tag (§6.2).** Placed above the head unless that covers a dot, target or % chip; then below the feet, then beside the
  figure (fewest troops covered wins ties). Clamped to an 8 px screen gutter. It passes taps through on select (tap the troop
  again, or long-press, for the card). The guided steps show no tag at all: dot + hand only.
- **Sheets.** A scrim closes its sheet only when the press started on the scrim and ≥ 350 ms after opening (the opening tap's
  click no longer closes the character card on touch). Escape closes the topmost sheet; with none open, Escape opens pause.
- **Pause.** `BC.match.pause()/unpause()/whenRunning()`: the AI turn and event playback wait while the pause sheet is open,
  then resume a beat after RESUME. HOW TO PLAY opens on top of the pause sheet.
- **Keyboard.** Board squares use a roving tabindex (`role=gridcell`, label = square, name, title, hearts). Arrows move,
  Enter/Space tap. Space/Enter/Escape skip a cinematic.
- **Guided first match.** After the scripted moves the rookie AI (`BC.match.tutorialAI`) only makes quiet moves for its first
  5 turns, never attacks the King, and makes a quiet move 60% of the time after that. Novice win rate in simulation: 52%
  (random mover) to 90% (attack-minded), up from 7–37%. How to Win before the guide shows the 6×6 goal (7 👑).
- **How to Win (§4.3).** A four-chip legend under the scale says what each zone does (MISS nothing · CLASH both −1 ❤ ·
  HIT enemy −❤ · CRIT instant K.O.); the demo gem lands in turn on HIT, CLASH, MISS and CRIT and lights its chip.
- **Cinematic (§5), phone.** Side-by-side face-off: names top-left/top-right, the result word above the heads, the scale below
  the feet; reason chips centred above the scale. Zone words that would touch drop by priority CLASH > HIT > MISS. An applied
  Boost card always shows a chip (`⚡ name`). Plates read the campaign title (`describe`) as the board does.
- **Cards you can't play** are grey-violet (grayscale + 55% opacity), never desaturated orange.
- **Campaign.** Enemies drawn with the same render as one of your troops get a darker "rival" grade (`script.twins`), Ch1
  leaders/couriers have their own art, knight couriers are mounted, and leaders/couriers carry a bobbing crown/coin-bag marker
  that pulses at match start. Desktop road is horizontal and fits the whole chapter on one screen; on phone the first look
  starts on the boss and glides to your node. Wanted is a skull + label + five pips (tap: what it does), never stars; heists show
  `Wanted +n` as a warning chip and on the result. The CHOICE gamble lists ✓ success and ✗ fail outcomes. A full squad at a
  recruit asks to swap the weakest member. The squad card says what the next level gives. Browser Back never replays a result.
  The engine now keeps `hunter`, `courier` and `mirror` through every clone.
- **Art.** `assets/cut/jp-rider.webp` was re-cut without its round display base.

## 15. QA round 2 fixes (fixer-r2) — these override the sections above where they differ

- **Health bars (§3.3, §14).** Each `.u-hpw` now lives inside its own `.unit` and is stacked by view row with its figure (the
  `.b-hp` top layer is gone). A troop standing directly in front covers the middle of the bar behind it instead of the bar
  cutting across that troop's face. The selected troop (and the troop lifted for an AI preview) draws above every row, bar
  included. Dots and the name tag still float above all figures. The % chip sits at the bottom-right of the target square.
- **Attack flow.** The attack tap clears dots, tints, % chips, the name tag, hints and the lifted card at once
  (`view.clearSelection()`), before any playback. A Boost card no longer flies to the board centre first: the cinematic opens
  at once and the card pops over the scale and shrinks into its `⚡ name` chip (A3 holds with a card). The cinematic leaves as
  one piece (the whole `.cine` root fades in 180 ms). Landed scale: the other faces shrink (scaleY .6, 85% opacity) and keep
  their zone colours; nothing darkens into olive or maroon.
- **Palette.** `--hl-select` is orange (`rgba(255,122,26,.40)`), `--hl-last` violet (`rgba(167,139,250,.38)`). The active
  banner lifts in purple with the team colour as an outer glow only. A sheet opened over another hides the lower one
  (`.layer.under`), so nothing dims to brown underneath.
- **Difficulty.** Quick Battle defaults to Easy until the player has 2 wins, then Normal, unless they picked an opponent
  (`lastSetup.picked`). Normal in Quick Battle plays casual (`BC.ai.choose(…, {casual, slack:.55, kingSafePly:8})`): no
  attacks on the King before ply 8, and 55% of the time one of the next three choices. The campaign keeps its tuned AI.
  Simulation (attack-minded proxy, 8×8, 30 games): 4/30 → 11/30 wins vs Normal; Easy 16/30. "Try Easy?" shows after the
  first loss. A King-kill defeat adds one coach line (`res.guardKing`); the win reason reads "Crown target reached".
- **Character card.** Desktop: clicking the selected troop again pulses the left stage and puts the troop down (no modal).
  Only one card can be open. Sheets trap Tab focus; board keys are ignored while a sheet or the cinematic is open. Escape
  goes back from Settings and Army. Phone card figure is capped at 300 px (the cutouts are ~370 px tall).
- **Art.** Every binary-alpha cutout in `assets/cut/` was re-exported with a feathered, slightly eroded alpha and colours bled
  outward (no halos). The campaign never uses `jp-kabuto-warlord` (a byte copy of the Tokugawa King): Ch1/Ch3 hunters and
  enemies use `jp-dark-samurai`; Collector Jirō is titled "Bandit boss" and other gang leaders "Gang leader". Campaign test 13
  fails on any byte-duplicate render. Banner busts take a per-art face focus (`.bust[data-art=…]`; Musashi framed on his face).
- **Campaign.** The heist chip counts down ("Catch Tōbei · n rounds left", red pulse at ≤ 3, "last round!") and the courier
  gets an ESCAPED! stamp before the result. A defeat says why (time ran out · half your squad fell · X got away · X fell ·
  you left). The Wanted chip shows only the change that really applied. The swap offer picks the weakest by level, then
  career K.O. Recruit skill lines start with a capital. Desktop road: band at 64% height with a larger zigzag, header block
  higher, the PLAY ribbon flips under its disc if it would touch the header, locked nodes show a dim title (phone: the next
  one), Musashi stands left of the current node, the boss stands up-right of the last node. Phone squad card fits UPGRADE
  on a 390×844 screen. Result titles fit 360 px (`min(64px, 11.5vw)`).
- **Small text.** Match captions are 12 px minimum (zone words, card names, stat labels, difficulty chip, name-tag line).
- **Removed.** `tools/econ.js` (the v1 campaign economy sim, which read `BC.region1` and threw).
