# TIMURAJI · Battle Chess — V5 generals' banter (call-and-response commentary)

Status: **content + logic contract for the UI builder**. Code: `game/js/data-generals.js` (`BC.generals`, classic script +
`module.exports`), tests: `game/tests/v5-generals.test.js`. Display-only: no rule reads it.

Owner's ask, in one line: «добавь комменты иронические, едкие, геройские от лиц генералов после разных ходов, боев …
диалоговое окошко над генералом … не только победа, поражение их войск, но и общий расклад на доске … кто-то загнан в угол
… разветвленную сетку диалогов».

The speakers are the generals already defined in `BC.lines.general(army)` (`js/data-lines.js`): **Honda Tadakatsu**
(Tokugawa), **Chanakya** (Maurya), **Zhuge Liang** (Shu Han), and the court **Adviser** for any army without one. This file
adds no new identity: name, title and portrait art come from `BC.lines`.

Tone: Stronghold's deadpan adviser meets satirical radio. Ironic, caustic, heroic, family-friendly, historically grounded
(Sekigahara fog, Tonbokiri, Ieyasu's patience, the Arthashastra and Chanakya's untied hair, Ashoka's stone edicts, the
borrowed arrows, the empty fort, Meng Huo ×7). No slurs, no gore, nobody's culture is the joke — the generals mock each
other's luck, plans and vanity, never peoples.

---

## §1 Size of the graph

| Pool | Scenarios | Variants | Lines |
|---|---|---|---|
| `GENERIC` — the speaker's line, any army | 31 | 4–6 each | 158 |
| `RETORT` — the other general's answer, any army | 31 | 4–5 each | 129 |
| `ESC` — scenario escalations, «again» (2nd time) / «tradition» (3rd+) | 12 | 4 + 4 | 96 |
| `ESC_VAL` — shared escalations by valence (good / bad / neutral) for the rest | 3 | 4 + 4 | 24 |
| `POOLS[army]` — Honda / Chanakya / Zhuge Liang's own lines | 12 × 3 | 4 | 144 |
| `ARMY_RETORT[army]` — their own retorts | 12 × 3 | 4 | 144 |
| **Total** | | | **≈ 695**, each EN + RU |

Limits (tested): RU ≤ 70 characters, EN ≤ 75, **after** `{super}` (longest hero super name) and `{foe}` (the other
general's short name: Honda / Chanakya / Zhuge Liang / Adviser — Хонда / Чанакья / Чжугэ Лян / Советник) are filled; RU
contains no Latin letters; every line is unique across the whole file (the no-repeat memory keys on the EN text) and
none copies a `data-lines.js` line. Moods: `gloat`, `despair`, `rage`, `deadpan`, `heroic`, `panic` (one per line, for
the bubble's tint / the portrait's expression).

The 12 per-army scenarios (the most frequent in AI-vs-AI matches, measured over 2 000 plies): `capture`, `officerLost`,
`superUsed`, `enemySuper`, `kingExposed`, `kingCornered`, `enemyKingCornered`, `bigSwing`, `enemyBlunder`,
`luckySurvival`, `hotStreak`, `firstBlood`.

---

## §2 Scenarios (`BC.generals.analyse`)

`analyse(prev, next, events, side, ctx?)` is pure (never mutates), runs on two states and the ply's events from
`E.apply(prev, action)`, and returns tags **from `side`'s point of view**, most important first. The director calls it for
both sides. Cost: ~0.1 ms per ply (board features cached per state object in a `WeakMap`; plain chess geometry for attack
maps).

Notation: S = the point-of-view side (the speaker), F = the other side. *Lead* = S's material minus F's (engine
`MATERIAL`: P1 N3 B3 R5 Q9, King 0; a promoted pawn counts as its new class). *Safe square* = a King's neighbour that is
on the board, not occupied by its own piece, and not attacked by F.

| id | pr | brk | ret % | max | trigger (S's point of view) | S's general talks about |
|---|---|---|---|---|---|---|
| `queenLost` | 96 | ✔ | 85 | | S's queen (or promoted queen) dies | own troops — despair |
| `kingCornered` | 92 | ✔ | 80 | | S's King **becomes** cornered: ≤ 1 safe square and (attacked, or ≥ 2 F officers within 2 squares) | own King — panic |
| `enemyKingCornered` | 90 | ✔ | 80 | | the same for F's King | enemy King — gloat |
| `upsetKill` | 88 | ✔ | 75 | | S's attack K.O.s with `ev.ko ≤ 0.35` | own hero vs the odds |
| `pawnFellsOfficer` | 86 | ✔ | 75 | | S's pawn K.O.s an N / B / R / Q | own pawn — heroic |
| `comeback` | 82 | | 70 | | lead goes from ≤ −3 to ≥ 0 | the swing — heroic |
| `collapse` | 80 | | 70 | | lead goes from ≥ +3 to ≤ 0 | own blunder — despair |
| `promotion` | 78 | | 60 | | S's pawn is promoted (`promote` event) | own pawn — heroic |
| `kingHit` | 76 | | 60 | | F strikes S's King, it survives with damage or cracked armour | own King — panic |
| `winningBig` | 74 | | 65 | | lead crosses to ≥ +8 | the board — gloat |
| `losingBadly` | 73 | | 65 | | lead crosses to ≤ −8 | the board — despair |
| `superUsed` | 70 | | 55 | | S's attack used a super (`ev.super`; name via `D.superFor`, filled into `{super}`) | own super |
| `enemySuper` | 69 | | 55 | | F's attack used a super | enemy super |
| `firstBlood` | 68 | | 60 | | the first death of the match, S's kill | own troops |
| `officerLost` | 64 | | 55 | | S's N / B / R dies | own troops — despair |
| `bigSwing` | 62 | | 55 | | lead rises by ≥ 5 in one ply | the trade |
| `hotStreak` | 60 | | 60 | | S's 3rd (5th, 7th …) K.O. in a row | own dice — gloat |
| `coldStreak` | 59 | | 60 | | S's 3rd (5th, 7th …) failed attack in a row (kind none / backfire) | own dice — rage |
| `luckySurvival` | 58 | | 50 | | F's attack with `ko ≥ 0.75` fails to K.O. S's piece | own survivor — heroic |
| `enemyLuckySurvival` | 57 | | 50 | | S's attack with `ko ≥ 0.75` fails to K.O. | enemy survivor — rage |
| `kingExposed` | 56 | | 50 | | S's King **becomes** exposed (not cornered; attacked, or ≥ 2 F officers within 2, or 1 and no adjacent defender) | own King — panic |
| `materialLead` | 52 | | 50 | | lead goes from ≤ 0 to ≥ +2 (not with `comeback`) | the board |
| `backfire` | 50 | | 60 | | S's attack backfires (kind `backfire`) | own clumsy hero |
| `timeLow` | 48 (+6 if behind) | | 50 | 1 | the clock first reaches ≤ 60 s (`ctx.timeLeftMs`) | the clock — panic |
| `enemyBlunder` | 46 | | 55 | | F moves (no capture) a piece worth ≥ 3 onto a square S attacks, undefended or attacked by a cheaper S piece | enemy troops — gloat |
| `sacrifice` | 45 | | 55 | | S does the same (heroic framing of the identical move) | own troops — heroic |
| `elixirIdle` | 40 | | 50 | 2 | S's elixir has been full for 3 (6) own turns (`players[S].fullTurns`) | own alchemists — deadpan |
| `evenDragging` | 36 | | 50 | 3 | ply ≥ 24, \|lead\| ≤ 2, every 12th ply | the stalemate — deadpan |
| `quietStretch` | 34 | | 45 | 3 | 8 (16, 24 …) plies without an attack | both armies — deadpan |
| `retreat` | 30 | | 50 | 4 | S moves a piece worth ≥ 3 out of danger to a square F does not attack | own troops — deadpan |
| `capture` | 20 + value | | 35 | | S takes any piece | enemy troops — gloat |

`pr` = priority, `brk` = may break the cooldown, `ret %` = chance of a retort, `max` = at most this many lines per side
per match. Mirror pairs (`kingCornered` / `enemyKingCornered`, `superUsed` / `enemySuper`, `luckySurvival` /
`enemyLuckySurvival`, `sacrifice` / `enemyBlunder`, `capture` / `officerLost`·`queenLost`) are emitted for both sides on
the same ply; the director's seeded jitter decides whether the winner gloats or the loser despairs — so the same
situation is voiced from both ends across a match.

Streaks, quiet plies, first blood and the time-low flag live in `memory.stats`; `BC.generals.advance(stats, events, opts)`
returns the next stats object (pure). `analyse` receives the stats **before** the ply in `ctx.stats`.

---

## §3 The graph (scenario → whose line → which retort → escalation)

```
 ply resolved ─► analyse(p1) ∪ analyse(p2) ─► filter (max, same-scenario 6 plies, cooldown) ─► best score
                                                                                          │
     speaker = tag.side's general                                                         ▼
     ├─ 1st time this match ……… POOLS[army][id] (60 %) or GENERIC[id]          ─► LINE  (delay 0)
     ├─ 2nd time ……………………… ESC[id].again      (else ESC_VAL[val].again)
     └─ 3rd+ time …………………… ESC[id].tradition  (else ESC_VAL[val].tradition; from the 4th, half the time the normal pool)
     retort (seeded ret %) = the OTHER general:
         ARMY_RETORT[foeArmy][id] (2/3) or RETORT[id]                           ─► RETORT (delay 1.2 s)
```

Valence decides the emotional shape of the exchange:

| speaker's scenario is… | speaker's mood | retort's mood | example |
|---|---|---|---|
| good for him (val +1) | gloat / heroic | rage / deadpan denial | «Не говорите моим солдатам о шансах. Они всё равно не считают.» → «Этот бросок надо расследовать. Со священником.» |
| bad for him (val −1) | despair / panic / rage | gloat / mock | «Без ферзя, государь, мы в основном пешки с мнением.» → «Ой, это было важно? Выглядело важным.» |
| neutral (val 0) | deadpan | deadpan / sly | «В атаку, трусы! Вежливо, но в атаку!» → «Наслаждайтесь тишиной. Она у нас по расписанию.» |

Escalations make a repeated situation read as a running gag: `kingCornered` ×3 for one side goes «Короля зажали! …» →
«Снова в углу. Он там уже шторы повесил.» → «Пусть угол платит королю аренду. Он там живёт.». The 12 scenarios with their
own escalations: `capture`, `officerLost`, `superUsed`, `enemySuper`, `kingExposed`, `kingCornered`, `enemyKingCornered`,
`enemyBlunder`, `luckySurvival`, `enemyLuckySurvival`, `elixirIdle`, `kingHit`; every other scenario uses the valence
fallback («Опять? Серьёзно? Опять?» / «Это становится традицией. Ужасной.»).

---

## §4 The director (`BC.generals.react`)

```js
var out = BC.generals.react({
  prev, next, events,          // the state before the ply, after it, and E.apply(prev, action).events
  side,                        // optional home side (the human / bottom HUD): its general gets +2 priority
  mover,                       // optional, defaults to prev.turn
  armies: { p1, p2 },          // optional, defaults to next.players[side].army
  memory,                      // the per-match object from BC.generals.newMemory() — the caller keeps it
  timeLeftMs,                  // optional: the match clock (ms) after this ply → timeLow
  only, mute                   // optional: only = the side allowed to OPEN an exchange; mute = a side that never speaks
});
// → [] or
// [ { role:'line',   side:'p1', army:'tokugawa', mood:'panic', scenario:'kingCornered', n:1,
//     text:{ en:'…', ru:'…' }, delayMs:0,    ttlMs:3000 },
//   { role:'retort', side:'p2', army:'china',    mood:'gloat', scenario:'kingCornered',
//     text:{ en:'…', ru:'…' }, delayMs:1200, ttlMs:3000 } ]          // the retort is optional
```

Rules (all deterministic — FNV hash of `state.cfg.seed`, ply, scenario and side; no `Math.random`):

1. **Cooldown**: a normal exchange needs ≥ 2 plies since the last one; minor scenarios (pr < 40) need ≥ 3 and pass a
   seeded 55 % coin. Breakers (`queenLost`, `kingCornered`, `enemyKingCornered`, `upsetKill`, `pawnFellsOfficer`) speak
   on any ply. The same scenario for the same side waits ≥ 6 plies. Measured over 30 veteran-vs-veteran matches:
   **0.31 exchanges per ply**, 56 % of them with a retort.
2. **Score** = pr + seeded jitter (−3 … +3) + 2 for the home side. Best first; if its pools are exhausted, the next.
3. **No exact repeat** in a match (`memory.used`, EN-keyed). With ≥ 8 candidates for the common scenarios and the
   per-match caps, a 5:00 match never runs dry; if it ever did, the general stays silent rather than repeat himself.
4. **Silent** when `next.over` (the results screen keeps `BC.lines` victory / defeat) or when the input is incomplete.
5. Performance: < 0.2 ms per ply on a laptop (tested < 2 ms average over full AI-vs-AI matches).

Other API: `BC.generals.newMemory()`, `analyse`, `advance`, `newStats`, `feat(state)` (cached board features),
`lines(pool, scenario, kind)`, `general(army)` → `{name, title, art, src, short}` (from `BC.lines`), tables `SCENARIOS`,
`GENERIC`, `RETORT`, `ESC`, `ESC_VAL`, `POOLS`, `ARMY_RETORT`, constants `LIMITS`, `MOODS`, `RETORT_MS` (1200),
`TTL_MS` (3000), `SAME_GAP` (6), `TIME_LOW_MS` (60 000).

---

## §5 INTEGRATION (for the UI builder)

**Load.** Add `<script defer src="js/data-generals.js"></script>` to `index.html` right after `js/data-lines.js`
(it reads `BC.data` and `BC.lines` late, so order is forgiving, but keep it next to its sibling).

**Memory.** One `BC.generals.newMemory()` per match: create it where the advisor mounts (`advMount()` in `ui-hud.js`),
recreate it on rematch / new match / load. Do not rewind it on undo.

**Where to call.** Once per resolved ply, **after** the battle screen has closed — i.e. with the same `prev` / `events`
that `M.act` already has:

```js
// ui-app.js, M.act — inside M.play(prev, res.events, action, byAI).then(function () { … }), before M.after():
if (BC.hud && BC.hud.generals) BC.hud.generals(prev, res.events);

// ui-hud.js
function genSay(prev, events) {
  if (!S || !S.gen || !advOn() || !BC.generals) return;
  var m = M(), s = m.state;
  var out = BC.generals.react({ prev: prev, next: s, events: events, side: m.bottomSide(), mover: prev.turn,
    armies: { p1: s.players.p1.army, p2: s.players.p2.army }, memory: S.gen,
    timeLeftMs: clockLive ? clockLeftMs : undefined });
  out.forEach(function (x) { S.timers.push(setTimeout(function () { genBubble(x); }, x.delayMs)); });
}
```

That single call covers both "after each move" and "after each battle": a battle is a ply whose events contain a
`combat`; react() reads it from `events`. `timeUp`, `surrender` and the final regicide return `[]` (`next.over`), so the
results screen's own lines are untouched. When `react()` returned an exchange on this ply, skip the old advisor line
(`advCheck`) for that ply; better, let `advCheck` stand down whenever `BC.generals` is loaded and keep `advSay` only for
`matchStart`. The settings switch «General's advice» and the "Quick and friend battles only" rule (`advOn()`) apply.

**How to show it.**

- A **speech bubble anchored ABOVE the general's portrait in that side's HUD section** (the side's player strip / column,
  where the general is drawn). Use `BC.lines.general(x.army)` for name, title and `assets/<src>` art (the existing
  `advNode()` already builds portrait + panel; put the bubble's tail pointing down at the portrait).
- **Both generals can appear**: the line in the speaker's section, the retort in the other section. Hot-seat and vs-AI
  alike — the AI's general talks too.
- **Timing**: line at once; retort **~1.2 s** later (`delayMs`); each bubble **auto-hides after ~3 s** (`ttlMs`), tap to
  dismiss. A new exchange replaces any bubble still on screen. Never show during the battle cinematic (`.cine`): queue
  and show when it closes.
- **Phone (360 px)**: the bubble lives in the HUD strips, **never over board squares**; max width = the strip width minus
  the portrait; RU text ≤ 70 characters wraps to two lines at 13–14 px. If the opponent's section is at the top, its
  bubble opens downward *inside* the top strip, not onto the board.
- `x.mood` → a tint or the portrait's expression (`gloat` gold, `despair` blue-grey, `rage` red, `deadpan` neutral,
  `heroic` bright, `panic` amber with a small shake). Text: `x.text[BC.i18n.lang()]`.
- Accessibility: `role="status" aria-live="polite"` (as `advNode` does); honour reduced motion (no shake).

---

## §6 Tests (`game/tests/v5-generals.test.js`)

1. every scenario has ≥ 4 lines and ≥ 4 retorts, moods valid, RU ≤ 70 / EN ≤ 75 after filling, RU without Latin;
2. every army with a general (`tokugawa`, `maurya`, `china`) has its own 12 scenarios × (4 lines + 4 retorts), same
   identity as `BC.lines`;
3. no line repeats anywhere; none copies `data-lines.js`;
4–8. `analyse()` detects each scenario on hand-built `E.newMatch({setup})` positions, with real `E.apply` events where
   the engine produces them (seeded faces);
9. `react()` over three full AI-vs-AI matches: identical output on replay, ≤ 1 exchange per 2 plies, cooldowns, no repeat
   in a match, retorts from the other general, < 2 ms per ply;
10. breakers, escalation («again» on the 2nd, «tradition» on the 3rd), `only`, `over`, bad input.
