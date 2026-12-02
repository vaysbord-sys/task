# V4 battle flow: UX design (O3, O4, O5, P4, P5)

Role: battle-flow UX designer. Nothing in `game/` was edited.
Prototype: `scratchpad/v4/design/ux/proto/index.html`, which runs on its own from file:// and loads `game/css/tokens.css` and
the real cut-out art. It renders every frame as a **pure function `render(t)`**: `?sc=heavyko|heavy|hit|graze|blocked|miss|backfire|dense`
`&speed=normal|fast|rm&lang=en|ru&t=<ms>` freezes one frame, and leaving out `t` plays the sequence live.
`proto/d20v4.js` is the proposed replacement for the DOM/roll part of `game/js/d20.js`. Its geometry, numbering, `neighbours`,
`plan` and `teeterFor` are copied unchanged. `proto/shoot.js` takes the screenshots, which are in `proto/shots/`.
The contact sheets I checked are `proto/sheet-a…g.png`, `proto/die-att.png` and `proto/die-def.png`.
Frames checked at 390×844, 360×640 and 1440×900, in EN and RU, at Normal, Fast and reduced motion: zero console errors and no horizontal scroll.

The flow does not depend on the combat model. It needs only the fields in §1, so it works with design B (an attack ladder plus a
guard die: what the strips show) and with an opposed-totals model, where the strips are hidden and the two totals decide.

---

## 0. What changes from V3 §3, in one screen

| V3 | V4 |
|---|---|
| One die rolls across one 20-cell scale. | **Two dice, two slots** in a *dice tray*. The ATTACKER throws first and its die lands; then the DEFENDER throws from its own side in its own team colour. Each slot has its own small 20-cell strip (attack ladder / guard zones), so the strip a player reads always belongs to that die. |
| 14 face changes over 2.2 s, plus teeter and tip: 3.3 s for one die. | Attacker die **1.6 s to land** (9 face changes, 3 hops with squash, a short teeter). Defender die **1.53 s** (8 face changes and a **longer teeter, because this die decides**). Rolls are pure `poseAt(plan, t)`. |
| Result word, then big 🛡/🩸/⭐ icons over the fighters and over the word. | **No icons over the fighters or the word.** Badges are small pills directly under each plate's HP bar (the v2 style the owner liked), with counts and a small pop when one is earned. Only ⭐ flies, at 30→20 px. |
| Hearts row with "2/3". | **Segmented HP bar plus number**, scaling from 1 to 14 HP (dense mode above 8). It drains segment by segment with a white flash and a pink ghost. |
| The popup closes by itself after a ~2 s hold. | Result sequence, then a **BIG "TAP TO CONTINUE"** button (72 px phone / 64 desktop) for **every** battle, AI attacks included. The clock stays paused until the tap. A tap during the sequence skips to the TAP state. |

---

## 1. Event contract the battle screen needs (engine → UI)

```
ev = { t:'combat', from, to, special, power,
  faces:[atkFace, defFace],                 // both from BC.rng; the UI never changes them
  mods:[atkMod, defMod],                    // declared before the throw (stars, PERFECT, special, edge…)
  atkTier: 'backfire'|'miss'|'graze'|'hit'|'heavy'|'crit' | null,   // ladder models: the tier read from die 1
  guard:   'open'|'guard'|'block'|'parry' | null,                    // ladder models: the zone read from die 2
  kind:    'backfire'|'miss'|'blocked'|'parried'|'graze'|'hit'|'heavy'|'crit',  // final outcome
  dmgDef, dmgAtt, killedDef, killedAtt, armourCrack, staggered, natural: 1|20|null }
odds(s, from, to, opts) → { …exact %, ladder:[20 tiers after MOD], guardZones:[20 zones] }   // feeds both strips
```
If `atkTier`/`guard` are null (an opposed model), the slots show only `face ± mod = total`, the strips are hidden, and the compare
highlights the higher total.

---

## 2. Layout (measured in the prototype)

| element | 390×844 | 360×640 (H ≤ 700) | 1440×900 (desktop ≥ 1000×600) |
|---|---|---|---|
| plates (name 18/16/26 px, role, HP row, badge row) | top 56, each `50% − 22px` wide, at 14 px from each edge | top 48, 158 wide | top 92, 340 wide, at `50% ± 480px` |
| fighters (you = left) | 150–450, 50% wide each | 134–308 | 176–566, 420 wide, at `50% ± 470px` |
| result word (display, stroke 5) | top 162, 52 px (sub 30) | top 122, 36 px (sub 22) | top 140, 84 px (sub 44) |
| **dice tray** | 12 px gutters, 460–636 (176 tall), die **64** | 310–452 (142), die **52** | 880 wide centred, 578–802 (224), die **96** |
| slot (×2) + VS disc 40 px | each `50% − 22px`; die → readout (label 11 px, total 28 px, pill 22 px) → strip 12 px | total 22 px, pill 20 px, strip 10 px | total 36 px, pill 26 px, strip 16 px |
| odds chips (pre-roll only) | under the tray | under the tray | above the tray |
| HOLD (pre-roll) | bottom 28, 104 px | bottom 16, 88 px | between the fighters at top 46%, 128 px |
| **TAP TO CONTINUE** | bottom max(16, safe-area), `min(100% − 32px, 420px)` × **72** | × **64** | 380 × 64 centred, bottom 14 (tray ends at 802, button starts at 822) |

- The attacker's slot is on the attacker's side: a human attack puts it left, an AI attack puts it right. The **you side is always left**,
  as in V3. The attacker's die is thrown from the HOLD button (human) or from the far edge of its own half (AI). The defender's die is
  always thrown from the far edge of the defender's half and is tinted with the defender's team colour (`create({team})`).
- During the result sequence the tray steps back: `scale(.9) translateY(10px)` and opacity .75 over 300 ms. It stays readable while the
  fighters own the screen.
- The punch-in zoom and the shake apply to a **`world` layer** (fighters, rays, particles, flash) only. Plates, word, tray and TAP never
  move. The first prototype run zoomed the plates off-screen, and that is fixed.
- The damage floater sits at the target's chest (50% of the art box height), offset 12% of the art width outwards, and rises 40 px.
  It never covers the result word: checked in all 7 outcome frames.

---

## 3. Exact timelines (ms)

Two t = 0 points: **O** = the battle screen opens, **0** = the throw (HOLD released; AI: auto-throw).

### 3.1 Intro (before the throw)

| O + ms | Normal | Fast (×0.6) | Reduced motion |
|---|---|---|---|
| 0 | attacker squash on the board (90); sound `attack`; **clock paused** | same | same |
| 60–260 | scrim in | 36–156 | fade 150 |
| 100–500 | fighters slide in (`--ease-spring`), idle bob | 60–300 | fade, no slide |
| 300–560 | plates pop; tray rises (translateY 16 → 0); defender die idles in its slot (opacity .55, slow spin) | 180–336 | fade |
| 350–1,500 | battle-cry bubble + voice (shortened from 1.35 s) | 210–900 | text only, 1,000 |
| 500 | **human:** chooser (if elixir 5) + HOLD; idle hint at +2.5 s; auto quick-throw at +8 s (unchanged) | 300 | 300 |
| 900 | **AI:** auto-throw. There is no hold ring for the AI; its PERFECT (+1) chip simply appears on its readout | 540 | 400 |

### 3.2 Throw to TAP: Normal (k = 1)

| ms from throw | what | data-phase |
|---|---|---|
| 0–180 | **attacker die FLY**: arcs from the HOLD button / its edge, starting 1.6 × die above the table, while spinning (decaying extra Z-roll) | `die-att` |
| 180 | contact 1: **squash** sy .78 / sx 1.13 for 70 ms, rebound 70 ms; `dieClack` | |
| 180–1,180 | **tumble**: 9 face changes at `t_i = 1180·(i/9)^1.7` (fast → slow); 3 hops of 0.62 / 0.30 / 0.12 × die height, contacts at 540, 800 and 1,000 with squash .14 / .08 / .05; horizontal ease-out `1−(1−p)^2.4`; shadow scales 1 → .45 and fades .5 → .18 with height; the strip cell under the current front face lifts (`.up`); `dieTick` per face (rate 1.25 → .85) | |
| 1,180–1,440 | **teeter** on the edge between the teeter face and the result: rolls up onto the edge (25%), then two damped rocks, lifted .07 × die | |
| 1,440–1,600 | **tip**: cubic ease-in onto the face. **A = 1,600 (face is final)** | |
| 1,600–1,750 | **settle**: thunk (rock about X 0.10 rad, damped), squash .07, `dieSettle` + `land`, haptic 25; front-face digit scales 1.28 in cream `#FFF6C8`, other faces dim to .78; strip cell `.landed` | `att-landed` |
| 1,650 | readout total pops (scale 1.3 → 1, 220): **"13"** | |
| 1,750 | mod chip and total: **"13 +1 = 14"** (natural 1/20: "NAT 20" tag and the mod is not added) | |
| 1,950 | **tier pill** pops (240): `HEAVY`; the attacker reacts: HEAVY/CRIT → wind-up lean back 10 px; MISS/BACKFIRE → wobble ±6° | |
| 2,150–3,680 | **defender die**: same physics, preset `def` (fly 180, tumble 850 with 8 faces, hops .55/.30/.10, **teeter 340**, tip 160). **D = 3,680** | `die-def` |
| 3,680–3,830 | settle (as above) | |
| 3,730 | total pops: **"4"** | |
| 3,850 | **guard pill**: `OPEN ▲` / `GUARD` / `BLOCK ▼` / `PARRY ✕`; the defender reacts: OPEN → flinch back 12 px; BLOCK/PARRY → brace −6 px | |
| **3,950 = cmp** | **compare**: if the guard changes the tier, a chevron (▲ red / ▼ blue / ✕) flies in an arc from the guard pill to the tier pill (200) | `compare` |
| 4,150 | tier pill flips (rotateX 90 → 0, 240) to the **final tier** with ▲/▼ (`CRITICAL ▲`, or `BLOCKED`) | |
| 4,150 | **winner slot**: gold 2 px ring + radial glow; loser slot opacity .55, saturate .5; VS → ▶ / ◀ pointing at the loser | |
| 4,250 | **result word slams** (scale 1.6 → 1, 220, `--ease-stamp`) + outcome cue; CRITICAL adds gold rays behind the word | |
| **4,350 = R** | result sequence starts (§4) | `sequence` |
| **R + 1,450 = 5,800** | TAP for **minor** outcomes: backfire (not lethal), miss, blocked, parried, graze | `tap` |
| **R + 1,950 = 6,300** | TAP for **wound** outcomes: hit, heavy (not lethal) | |
| **R + 2,650 = 7,000** | TAP for **critical or any K.O.** | |

The owner's "~5 s sequence", counted from the first die landing (A) to TAP, is **4.2 s / 4.7 s / 5.4 s** (minor / wound / K.O.).
Throw to TAP is **5.8 / 6.3 / 7.0 s**, inside the ≤ ~7 s gate in P4.
An AI battle from opening to TAP takes 6.7 / 7.2 / 7.9 s.

### 3.3 Fast (k = 0.6, all values above × 0.6; prototype `T0`)

A 960 · attacker settled 1,050 · tier pill 1,170 · defender throw 1,290 · D 2,208 · cmp 2,370 · **R 2,610** · TAP **3,480 / 3,780 / 4,200**.
That is ×0.6 of Normal. To reach the owner's ~×0.5, Fast may also drop the attacker teeter (−156): TAP 3,324 / 3,624 / 4,044.

### 3.4 Reduced motion

No fly, tumble, hops, squash, shake, zoom, particles, rays or lunges. Fighters only fade and tint.

| ms | what |
|---|---|
| 0–480 | attacker die cross-fades through the last 4 faces of its walk in place (120 ms each), then shows the face |
| 480 / 560 / 640 | total / mod and total / tier pill (no pop) |
| 760–1,240 | defender die, the same |
| 1,240 / 1,320 | total / guard pill |
| 1,420 | compare: the tier pill swaps without flipping; winner ring / loser dim |
| 1,500 | word fades in (150) |
| **R = 1,600** | HP segments empty without ghost (70 ms each); badges appear without pop; a K.O. victim fades to 0 opacity over 300 ms (no dissolve) |
| **R + 1,000 / 1,300 / 1,600** | TAP (no pulse; a static glow instead) → **2.6 / 2.9 / 3.2 s** |

### 3.5 `?speed=instant` (k = 0, tests)

No battle screen at all: `cinematic()` resolves `null` at once, as V3 does today, and the game continues automatically. The clock is
never stopped. The HOLD auto-releases with `power:false` and the chooser keeps its default.
Optional test speed: `?speed=turbo` (k = 0.1) plays the whole flow in about 0.7 s but **still needs the TAP**. QA can use it to test
the gate quickly.

---

## 4. Result sequence choreography (ms from R, Normal; ×k for Fast)

Shared terms:
- **lunge(px)** = attacker translate towards the target, peak at 35% of 340 ms.
- **I** = impact time.
- **hit-stop** = both fighters freeze for the stated ms.
- **drain** = the target's HP segments, right-most first, at `per = min(110, 450 / lost)` ms each: 60 ms white flash, then a pink
  ghost shrinking over 250 ms. It starts at **I + stop + 140**.
- **floater** = "−n" at the target's chest, which pops (220), rises 40 px and fades out in its last 25% (900 ms), starting at drain − 120.

| kind | attacker | defender | impact FX | floater | HP drain | badge | TAP |
|---|---|---|---|---|---|---|---|
| **backfire** | lunge 40 (220 ms), then at I = 110 **recoil** −36 px, rotate −10° (420); white flash 130 | taunt hop 18 px at R + 800 | 6 sparks; shake 5 | "−1" pink over the **attacker** | attacker, 1 segment | 🩸 on the attacker's plate at drain end + 100 | 1,450 |
| **miss** (dodge) | lunge 48 | **dodge slide** 34 px away, 2 afterimages (.35 / .15) | `whoosh` | — | — | 🛡 on the defender's plate at R + 400 (the engine counts it as a block) | 1,450 |
| **blocked** | lunge 48, bounce back −16 at I = 110 (260) | block lean +8 px | 10 pale-blue "clang" sparks at the contact point; `shieldClang`; shake 4 | — | — | 🛡 at R + 400 | 1,450 |
| **parried** | as blocked + stagger −6° (400) | as blocked | 12 sparks; `shieldClang` + `steel` | — | — | 🛡 at R + 400 | 1,450 |
| **graze** | lunge 48, I = 110 | flinch 18 px + 8°, white flash 130 | 6 sparks; shake 4 | "−1" 30 px, `#FFB3C2` | from ~360 | 🩸 at drain end + 100 | 1,450 |
| **hit** | lunge 56, I = 110 | flinch 26 + 8° | 10 sparks; shake 6 | "−n" 38 px, `#FF4D6D` | from ~360 | 🩸 | 1,950 |
| **heavy** | wind-up −12 (0–150), lunge 70 (150–490), I = 260, **hit-stop 80** | flinch 36 + knee sink 10 px (700) | 14 sparks; shake 9; 80 ms flash at 25% team colour | "−n" 46 px | from ~480 | 🩸 | 1,950 |
| **critical** | as heavy, lunge 76, **hit-stop 140** | flinch 40 + sink | 18 gold sparks; shake 11; **punch-in** world scale 1.06 (I−100 → +420); rays behind the word | "−n" 56 px gold | from ~540 | 🩸, or ⭐ when lethal | 2,650 |
| **K.O.** (any lethal, including crit and backfire) | victor pose hop 18 px at koAt + 900, plus `cryWin` | **dissolve** at koAt = drain end + 100: opacity 1 → 0, scale .7, rotate 14°, blur 3, brightness 2 (420); 16 dust particles (600) | "K.O.!" sub-line under the word at koAt | — | to 0 | **⭐ flyer** from the victim to the victor's ⭐ badge (koAt + 250 → +530, 30 → 20 px arc), then the badge pops; **"+N pts"** flyer at koAt + 700 (900 ms) to the score chip | 2,650 |

- **King, Royal Armour.** The gold rim around the King's HP bar cracks: it turns grey and dashed at I + 140, with sound `armour`. There
  is no icon over the fighter.
- **Staggered** (design B): a grey cracked-shield mini badge joins the defender's badge row at drain end. It is a badge, not a word over the fighter.
- **Victor hop** when there is no K.O.: at R + 800 for minor outcomes and R + 1,100 for wounds. It goes to the side the compare highlighted.

---

## 5. The die (`d20v4.js`, drop-in API; `plan`/`neighbours`/`teeterFor` are unchanged)

```
BC.d20.timing2(role, k)  → {fly, tumble, teeter, tip, settle, n, bounces, roll, land, total}   role 'att' | 'def'
BC.d20.plan2({face, seed, role, k, size, x0, x1, y0, zones?, teeter?}) → P                    // pure
BC.d20.poseAt(P, t) → {q, tx, ty, sx, sy, shadow:{s,o}, phase}                                // pure, any t
die = BC.d20.create({size, team, testid}) → { el, setPose(p), show(face), idle(t), roll(o)→Promise, snap(), front }
```

| preset | fly | tumble | faces | hops (× die) | teeter | tip | settle | land / total |
|---|---|---|---|---|---|---|---|---|
| `att` | 180 | 1,000 | 9 | .62 / .30 / .12 | 260 | 160 | 150 | **1,600 / 1,750** |
| `def` | 180 | 850 | 8 | .55 / .26 / .10 | 340 | 160 | 150 | **1,530 / 1,680** |

- **Squash and stretch** is applied on a 2D wrapper (`.d20-sq`, transform-origin 50% 92%) outside the 3D body, so the matrix3d
  rotation is never skewed.
- **Readable final face**: the `.landed` class scales the front digit 1.28 in cream and dims the other faces to .78. Below the die,
  the readout total is 28 / 22 / 36 px.
- The teeter face is still the neighbour whose zone differs most. In the prototype, defender face 4 (OPEN) rocks against 12 (GUARD).
  This is the "will it block?" moment.
- Because the roll is a pure pose, **skip = `setPose(poseAt(P, P.tm.total))`**. Seeking and tests are deterministic, and a slow
  frame cannot desync.
- The seed is `(cfg.seed ^ ply·2654435761 ^ 0xD20 ^ dieIndex·0x9E37)`. It is cosmetic only, because the face comes from the engine.
- Keep `BC.d20.plan` and `timing` for the King's Duel and the CHOICE roll, or move them to `role:'def'`.
- Test updates: `tests/d20` timing expectations move to `timing2`. The old 14-tick test stays for `plan()` if it is kept.

---

## 6. HP display (from 1 to 14 HP)

| where | bar | number | colour |
|---|---|---|---|
| **battle plate** | `.hpbar` 104×14 phone / 170×18 desktop; 2 px ink frame, radius 8; **≤ 8 HP: one rounded segment per HP with 2 px gaps; 9–14: dense** (no gaps, a 1 px ink tick per HP, a heavier tick every 5) | "2/3" display 15 / 18 px (max in 11 px `--text-2`), on the outer side of the bar | health state: > 50% `#2FD27A`; 26–50% `--gold`; **≤ 25% or exactly 1 HP (max ≥ 2) `--heart` `#FF4D6D` with a soft pulse** (opacity .75 ↔ 1, 900 ms) = "one more hit finishes it" |
| **board unit** (existing `.u-hp`) | 62% of the square width, 6 / 8 px; ≤ 6 HP segmented, more than 6 dense with ticks | none (no room) | **team colour** (identity on the board); empty `#3A2470`; at 1 HP the filled segment gets a red outline (`peril`) |
| **left panel / phone character card** | 180×16 desktop, 140×14 card; same segmentation | "2/3" 18 px | health state, as on the plate |

- **Drain:** as described in §4. **Heal / +max** (Legend, `hpBonus`): a new segment grows from 0 in green over 200 ms.
- **King:** 2 px `--gold` rim (`.armour`) and the existing crown pip on the left; it cracks to grey and dashed.
- The prototype's `dense` scenario (14 / 12 HP, −6) was screenshotted and reads well.

---

## 7. O5 badges: small emoji pills right next to the HP bar

- **Component `.bdg`:** pill 22 px tall phone / 26 desktop, radius 11, background `rgba(21,6,48,.62)` with an inner 1.5 px white
  rim at 12%. It holds the SVG from `BC.glyphs.badge(kind)` at 18 / 22 px, **without the digit inside the SVG**, followed by the count
  as text: display 13 / 15 px, white, 2.5 px ink stroke. Zero counts are hidden on plates.
- **Placement:** a `.bdgs` row **directly under the HP bar** (gap 3 px), starting at the bar's outer edge: left-aligned on the you
  plate, mirrored (row-reverse) on the foe plate. Order: ⭐ K.O.s (`p.kos`, the same meaning as the board ⭐), 🩸 wounds
  (`p.wounds`), 🛡 blocks (`p.blocks`), then the staggered and armour status minis.
- **Earned during the sequence:** scale 0 → 1.3 → 1 (260 ms, `--ease-stamp`), the count ticks up, and a gold rim and glow (`.new`)
  stays for 900 ms. Sounds: `star` / `wound` / `shield`. Only ⭐ has a flyer, and it is small.
- **Removed:** `.res-icon` (56–80 px icons over the fighters), `.block-shield` over the defender, and `.pl-star` (30 px).
- **Board units:** keep the `.u-bdgs` art. Anchor the row to the **right end of the HP bar**, just above it: `bottom = bar top + 1px`,
  size `clamp(12px, sq·.28, 22px)`, at most 3 (Hybrid 2) plus a "+N" pill, always inside the square. Pop on rise as today.
- **Left panel / character card:** the same `.bdg` pills, always showing all three with zeros greyed (.4), so a beginner learns what
  they mean.

---

## 8. TAP TO CONTINUE, skip, keyboard, settings

- **Button** `button.tap[data-testid=tap-continue]`, using the sizes in §2. `--grad-orange`, 4 px ink ring, 7 px `--orange-lo` drop,
  display 26 px (24 desktop), stroke 4.
  - Labels: EN phone **"TAP TO CONTINUE"**, desktop **"CONTINUE"** with a key chip "Enter ↵".
  - RU phone **«НАЖМИ — ДАЛЬШЕ»**, desktop **«ДАЛЬШЕ»** with the chip «Ввод ↵». Both RU labels contain no Latin letters.
- **Appear:** pop 0 → 1.3 → 1 (260 ms). **Armed after 350 ms** (`data-armed="1"`); earlier taps are ignored, so a double tap cannot
  skip and close in one go. **Pulse** from +600 ms: scale 1 → 1.04 and a glow ring 0 → 10 px, 1.1 s loop. Reduced motion: static glow.
- **Close:** a tap or click on the button, or Enter or Space once armed. Then `.cine` fades out (300 ms, ×k), input unlocks, the
  winner moment plays on the board, and **the clock resumes**. A tap elsewhere in the TAP state only wiggles the button (±3°, 200 ms).
  It does not close.
- **Skip:** after the throw, a tap or click anywhere other than the button (or Space, Enter or Esc) jumps within 150 ms to the **final
  frame** and shows the TAP button:
  - both dice at `poseAt(total)`, readouts complete, the compare decided, the word shown;
  - HP at its final value, badges final with no pop, the K.O. victim gone, ⭐ in its slot, points credited;
  - only the outcome cue plays, with no ticks.

  Before the throw, a tap on HOLD is a throw and never a skip (unchanged).
- **AI attacks:** the same flow and the same TAP. The human must tap, as the owner asked.
- **Setting "After a battle"** «После боя» has three values: **Tap to continue** (default) «Нажать, чтобы продолжить», **Auto after 2 s**
  «Само через 2 с», **Auto after 4 s** «Само через 4 с». Store it as `bc1.settings.battleAuto` = 0 / 2 / 4. With auto, a ring
  (`data-testid=tap-ring`) drains around the button and then continues automatically. Hot seat always taps.
- **Clock:** paused from O until the fade-out after TAP ends. This is what the shell already does on the `cinematic()` promise; the
  promise now resolves only after TAP.

---

## 9. Strings (add to `js/i18n.js`, EN / RU)

| key | EN | RU |
|---|---|---|
| fx.slot.att / fx.slot.def | ATTACK / DEFENCE | АТАКА / ЗАЩИТА |
| fx.tier.backfire…crit | Backfire · Miss · Graze · Hit · Heavy · Critical | Осечка · Мимо · Царапина · Удар · Мощный · Крит |
| fx.guard.open/guard/block/parry | Open ▲ · Guard · Block ▼ · Parry ✕ | Открыт ▲ · Стойка · Блок ▼ · Парир. ✕ |
| fx.word.* | BACKFIRE! · MISS · BLOCKED! · PARRIED! · GRAZE · HIT! · HEAVY BLOW! · CRITICAL! | ОСЕЧКА! · МИМО · БЛОК! · ПАРИРОВАЛ! · ЦАРАПИНА · УДАР! · МОЩНЫЙ УДАР! · КРИТ! |
| fx.ko | K.O.! | НОКАУТ! |
| fx.nat | NAT {n} | НАТ. {n} |
| fx.tap / fx.continue / fx.enter | TAP TO CONTINUE / CONTINUE / Enter ↵ | НАЖМИ — ДАЛЬШЕ / ДАЛЬШЕ / Ввод ↵ |
| fx.odds.* (pre-roll chips) | K.O. {p}% · Wound {p}% · No effect {p}% · Backfire {p}% | Нокаут {p}% · Рана {p}% · Без эффекта {p}% · Осечка {p}% |
| set.battleAuto + values | After a battle: Tap to continue / Auto after 2 s / Auto after 4 s | После боя: Нажать, чтобы продолжить / Само через 2 с / Само через 4 с |

- "K.O." is Latin, so the RU chip uses «Нокаут».
- All percentages come from `odds()` (400 pairs), rounded the same way everywhere. The four chips are mutually exclusive and sum to 100.

---

## 10. DOM / data-testid list for QA

| testid | element | attributes QA can read |
|---|---|---|
| `cinematic` | root `.cine` (kept) | `data-phase` = intro · choose · hold · die-att · att-landed · die-def · compare · sequence · tap · out |
| `res-seq` | sequence state node | `data-kind` (final kind), `data-group` = minor · wound · ko, `data-phase` |
| `plate-att`, `plate-def` | plates (classes `p-you` / `p-foe`) | |
| `hpbar` | bar in each plate (also `unit-hp` on the board, `cc-hpbar` on the card) | `data-hp`, `data-max`, `data-st` = hi · mid · low; one `<i>` per HP |
| `hp-num` | "2/3" | |
| `plate-badges` | badge row under the bar | |
| `badge-star`, `badge-drop`, `badge-shield`, `badge-stagger` | `.bdg` pills | `data-n` |
| `plate-hit` | attacker chip (kept) | |
| `cry`, `choose-normal`, `choose-special`, `hold`, `cine-cancel` | as V3 | |
| `dice-tray` | the tray | |
| `slot-att`, `slot-def` | slots | `data-win` = 1 · 0 after compare |
| `die-att`, `die-def` | `.d20` elements (replace the single `d20` testid) | `data-phase` = idle · fly · tumble · teeter · tip · settle · settled; `data-face` = current front face (equals `faces[i]` once settled) |
| `ro-att`, `ro-def` | readouts | `data-face`, `data-mod`, `data-total` |
| `tier-att`, `guard-def` | pills | `data-tier` / `data-guard`; `tier-att` changes to the final tier after compare |
| `strip-att`, `strip-def` | strips | 20 children; `.landed` on the face cell |
| `vs` | centre disc | `data-dir` = att · def (arrow points at the loser) |
| `res-word`, `res-ko` | word, K.O. line | `data-kind` |
| `dmg-float`, `star-fly`, `pts-fly` | flyers (transient) | `data-n`, `data-target` = att · def |
| `tap-continue` | the button | `data-armed` = 0 · 1 |
| `tap-ring` | auto-continue countdown (only when the setting is on) | |
| `skip-hint` | "Tap to skip" | |

Test hooks on `BCT.fx`:
- `phase()`
- `toTap()`: same as a skip tap
- `cont()`: presses continue, ignoring arming
- `last()`: `{faces, mods, kind, tapAt, openedAt}`
- `timeline()`: the T0 table for the current speed

---

## 11. Acceptance checks (Playwright: 360×640, 390×844, 1440×900, DSF 1, EN + RU)

1. A battle shows `die-att` settled on `faces[0]` **before** `die-def` leaves `idle`. `die-def` then settles on `faces[1]`, and the
   readouts' `data-total` equals face + mod.
2. Normal speed: the throw-to-`tap-continue` time is ≤ 6.0 s (minor), 6.5 s (wound), 7.2 s (K.O.), allowing 200 ms of jitter.
   Fast: ≤ 4.4 s. Reduced motion: ≤ 3.4 s.
3. The `.cine` element stays open, and `[data-testid=clock]` does not change, for 3 s after `tap-continue` appears. It closes within
   400 ms of pressing the button. The same holds when the AI attacks.
4. A tap during `die-def` produces the `tap` phase within 200 ms; the final HP and badges equal the post-apply state.
5. No element with `.res-icon` or `.block-shield`, and no image or SVG larger than 32 px, intersects the fighters' art boxes or
   `res-word` during the sequence.
6. Badges are inside their plate and their top edge is within 6 px of the `hpbar` bottom. On the board, the unit badges stay inside the square.
7. `tap-continue` is at least 64 px tall on phone and is fully inside the viewport. The tray's bottom edge is above the button's top
   edge at all three sizes. `scrollWidth` equals the viewport width.
8. `hpbar` has `max` children; at 9 or more HP it has the class `dense`.
9. `?speed=instant`: no `.cine` element ever appears, and the existing 233 tests stay green after the `d20` testid and timing
   expectations are updated.

---

## 12. Notes and risks for the builder and the judge

- **Pace:** 16 battles per match at about 6.5 s plus about 1 s of reaction to tap is about 2.0 min of paused clock. Added to the
  5:00 clock, a match takes about 7–7.5 min, which meets the 9–10 min gate in P4. The minor TAP at 5.8 s is the main lever if the
  judge needs more speed. It could drop to R + 1,100.
- **The attacker die no longer sits inside the HOLD button after the throw.** It flies from the button into its slot, the same gesture as V3.
- **One-die models, the King's Duel and the CHOICE roll** can reuse the tray. The duel uses two slots, with Kings on the plates.
- Design B's natural 1 shows `1` and the "NAT 1" tag. It must not show `1 +2 = 3`, which the prototype's backfire frame still does.
  The rule is written in §3.2.
- Prototype limits: the art is placeholder (generic names), there is no audio, the chooser and HOLD are static, and only the
  you-attacks orientation is shown. The AI orientation mirrors the slots.
