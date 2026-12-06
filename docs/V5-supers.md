# TIMURAJI · Battle Chess — V5 supers (one signature super per hero)

Status: **design contract for the engine, UI and AI builders**. V5 adds to `docs/V4-combat.md`; where this file is silent,
V4 applies unchanged (two d20, six bands, HP table, Royal Armour, elixir economy, STOP dial = PERFECT +1, honesty rules).
Prototype that produced every number here (scratch, not game code):
`/tmp/claude-0/-home-user-task/6cd531ab-8f11-56bf-b539-59eeb2bd8b6b/scratchpad/v5/supers/` — `supers-data.js` (the
tables below as data), `engine-supers.patch` (a ~170-line reference patch to `js/engine.js`), `supersim.js` (balance sim
on the real engine and the real `ai.js`), `results.jsonl`, `exact-tables.md`.

Owner's ask, in one line: «эликсир должен быть виден во время боя … помимо того, что ты нажимаешь стоп, должен выдаваться
выбор использования эликсира тоже по такой же механике … у каждого героя свои супердействия, которые должны визуально
красиво отображаться».

---

## §0 Rulings

| # | Topic | Ruling |
|---|---|---|
| S1 | What a super is | Every roster hero (48: Tokugawa, Maurya, Shu Han × 16) has **one signature super**. It is an attack option paid with elixir, chosen in the battle window **before STOP**, exactly like today's ⚡ chooser. |
| S2 | Engine size | A super is one of **10 effect types** with **fixed numbers per type** (§1). A hero only picks a type, a name and a VFX cell. The engine knows 10 small rules, not 48. |
| S3 | «Натиск» | The V4 generic special stays as the **fallback**: +3 die · +1 ❤ · no backfire · **5 elixir**. It is offered beside the hero super whenever elixir = 5, and it is the only super of non-roster pieces (campaign named enemies, generic armies). |
| S4 | Cost | 1–5 elixir by type (§1). Elixir economy unchanged (max 5, +1 per own turn, +1 per own loss, start p1 2 / p2 0). One super per attack; a super and «Натиск» never stack. PERFECT (STOP in gold, +1) stacks with either. |
| S5 | Honesty | A super only adds declared numbers to a **total**, to **damage**, or remaps **bands**; it never touches a face. Reroll throws **two new seeded dice** (`dieK+2`, `dieK+3`); it never "fixes" a face. Every % on screen comes from `odds(…, {super:true})` and is exact (counts /400; reroll /160000). |
| S6 | Pace | Measured on the real engine (§6): captures per 5:00 15.2 (V4 15.3; spam worst case 15.0), wounded alive 0.88 (spam 1.07), real-time P90 8.7 min, TAP for K.O. ≤ 5.45 s even on a reroll (§3.5). |
| S7 | Balance | Measured (§6): an army where every hero has the same type scores 47–53 % against the designed mix and 51–56 % against V4; armies stay within the V4 spread; Hard still beats Normal 64 %. |
| S8 | AI | Search unchanged; a deterministic **post-pass** picks plain / hero super / «Натиск» by exact odds minus an elixir price (§5). Easy uses supers sometimes, by a seeded coin. |
| S9 | Kings | A King's super works like anyone's; **a King cannot be stunned** (against a King the stun after-effect is skipped; the super still gives its +2 and no backfire, and the one-liner says «Королей не оглушают»). Royal Armour is never pierced. |
| S10 | Promotion | A promoted pawn keeps its hero and its super (Kobayakawa as a Queen still «Я передумал»). |

---

## §1 The ten effect types (+ «Натиск»)

`aim` is added to the attacker's total as a breakdown line labelled with the super's name (kind `special`, like V4's
special line). "No backfire" = a `backfire` band becomes `miss` (as V4 R4 for specials). Damage bonus applies to graze,
hit and heavy, and to a King crit (4 → 5), exactly like V4's special +1 ❤.

| type | cost | aim | effect (besides aim) | no backfire | VFX cells |
|---|---|---|---|---|---|
| `charge` «Натиск» (fallback) | **5** | +3 | +1 ❤ damage | yes | fx_charge |
| `aim` Выпад / Thrust | **2** | +3 | — | yes | fx_charge |
| `pierce` Пробой / Pierce | **2** | +1 | the defender's **DEF, Guard, Fort, Forest and Palisade lines are ignored** (TD = face). Royal Armour still works. | yes | fx_pierce |
| `dmg` Тяжёлая рука / Heavy Hand | **4** | +1 | +1 ❤ damage | **no** (backfire stays) | fx_cleave, fx_thunder, fx_dragon |
| `sure` Наверняка / Sure Hit | **2** | 0 | band remap: **miss → graze**, backfire → miss | yes (via remap) | fx_bullseye |
| `reroll` Вторая попытка / Second Try | **2** | 0 | if the first exchange's result kind is `none` or `backfire`, it is **cancelled** and **both dice are thrown again** (two new seeded faces); the second result stands. | first throw only | fx_fate, fx_smoke, fx_wind |
| `exec` Добивание / Finisher | **1** | +1 | **+4 more (total +5) if the defender is wounded** (`hp < maxHp`, decided before the throw) | yes | fx_hunt |
| `heal` Второе дыхание / Second Wind | **3** | +2 | if the blow lands (kind `ko` or `wound`) and the attacker survives: **attacker +1 ❤** (up to max) | yes | fx_incense |
| `ward` Заслон / Ward | **3** | +1 | after the attack, if the attacker lives: **DEF +2 until the start of its owner's next turn** (engine effect `guard`, v 2, `expires:'ownerNextTurn'`) | yes | fx_shieldwall |
| `volley` Залп / Volley | **3** | +2 | if the blow lands: the most valuable **other enemy adjacent (8 squares) to the target square** with ≥ 2 ❤ loses **1 ❤**; it never K.O.s, never spends armour (value P1 N3 B3 R5 Q9 K10, tie → lowest board index; none eligible → nothing) | yes | fx_volley |
| `stun` Оглушение / Stun | **3** | +2 | if the defender survives **having lost ≥ 1 ❤**: `status.stun = true` → it cannot move or attack on its owner's next turn (cleared at the end of that turn, existing engine rule). Kings are immune (S9). | yes | fx_drum, fx_stomp |

Why these numbers (exact, plain 42.75 % even K.O.; more in §4): every cost-2 type buys roughly +10–15 K.O. points in an even
fight *or* a clear job (pierce vs DEF 2–3, sure/reroll vs a 1-❤ target, exec vs any wounded); the cost-3 types are
+2/+1 dice with a lasting effect; `dmg` at 4 is «Натиск» minus 2 dice and minus backfire immunity. A crit-threshold type
was tried and dropped: under V4 HP a HEAVY already K.O.s every non-King, so it changed nothing.

### 1.1 Exact-odds formulas (what `odds()` returns; the engine keeps one 39-row `byDiff` table per context)

Let `off = atkMod − defMod` (all lines, super aim included), `n(k) = 20 − |k|` the number of face pairs with
`fA − fD = k` (k = −19…19, Σ n = 400), `band(m)` the V4 band of margin m, `R(b)` the type's band remap (identity except
`sure`: miss→graze, backfire→miss; and every no-backfire type: backfire→miss), and `res(b)` the V4 outcome of band b with
the type's damage bonus, giving `kind(b) ∈ {ko, wound, none, backfire}`.

- **aim, pierce, dmg, sure, exec, heal, ward, volley, stun, charge:**
  `count[b] = Σ_k n(k)·[R(band(k + off)) = b]`, `kinds[x] = Σ_k n(k)·[kind(R(band(k+off))) = x]`, all over **400**.
  pierce: `defMod` is computed without the DEF/Guard/Fort/Forest/Palisade lines. exec: `aim = 1 + 4·[def.hp < def.maxHp]`.
  The after-effects of heal/ward/volley/stun are deterministic consequences of the kind and are **not** % — the UI shows
  them as text ("land it: you +1 ❤"), never as a probability.
- **reroll:** first table as above (no remap). `bad = kinds₁[none] + kinds₁[backfire]` (of 400).
  `kinds[x] = ( kinds₁[x]·400·[x ∈ {ko, wound}] + bad·kinds₁[x] ) / 160000`;
  `p[b] = ( count₁[b]·400·[kind(b) ∈ {ko, wound}] + bad·count₁[b] ) / 160000`.
  New field `odds().reroll = bad/400` (the chance you will see the second throw). `bandGrid`/`kindGrid` stay the
  **first-throw** grids (the defender strip after the first die is honest about the first exchange; its caption adds
  "miss → throw again").
  Brute-force check done in the prototype: Q→Q over all 160 000 four-face sequences reproduces `odds().kinds` exactly
  (86355 / 62620 / 8820 / 2205).
- `outcomes()` (AI chance rows): same merge rule; reroll rows carry `den: 160000`, `n` over that, and
  `rep: [fA, fD]` for rows reachable on the first throw or `rep: [fA, fD, fA2, fD2]` (first pair bad) otherwise;
  `apply(s, {…, super:true, faces: rep})` must reproduce the row. Memo key adds the super id (and the exec "wounded" bit
  through `atkMod`).

### 1.2 Engine API (BUILD-ENGINE)

- `js/data.js`: `SUPER_TYPES` (the §1 table as data), `HERO_SUPER['<army>.<slot>'] = {type, name:{en,ru}, line:{en,ru}, vfx}`
  (§2), `superFor(piece)` → `{id, type, cost, aim, …, name, line, vfx}` by `piece.rid`; no rid / unknown → the «Натиск»
  record (`type:'charge'`, cost 5). Extend `finalize()` so every ROSTER entry gets `e.super = HERO_SUPER[e.id]`.
- Action: `{type:'attack', from, to, super:true, power}` (mutually exclusive with `special:true`; both set → illegal).
  Illegal if elixir < cost. Pay first: event `{t:'elixir', side, delta:-cost, value, reason:'super', id}`; count
  `P.supers++`. `legalActions({supers:true})` adds the `super:true` variant when affordable (default off, like `specials`).
- `odds(s, from, to, {super:true, power})` per §1.1; adds `super: id|null`, `superType`, `reroll` (number|null).
- `combat` event adds `super: id|null`, `superType`, `rerolled: null | [fA₁, fD₁]` (the cancelled first faces; `faces` are
  the faces that stand), `volley: null | sq`. After-effect events, after `star`/`legend`: `heal {source:'super'}`,
  `effect {kind:'guard', card:'super:<id>'}`, `damage {source:'super', sq}` (volley), `status {status:'stun', on:true}`.
- Faces: first pair `d20(seed, ply, dieK)`, `dieK+1`; reroll pair `dieK+2`, `dieK+3`; `dieK += 2` per pair actually
  thrown. Same seed + same actions ⇒ same faces with or without a super that does not reroll.
- `E.combat4(att, def, {super:type})` for the AI tables (type record instead of a piece).
- Kings: stun skipped (`def.cls === 'K'`).

---

## §2 Heroes → supers (all 48; RU ≤ 14 characters, no Latin)

Tone brief (owner: «как если бы игру делали Rockstar и Stronghold»): every name is a real, checkable piece of the
person's story told with a straight face and one wink — the Rockstar habit of letting the history be the joke, the
Stronghold habit of a unit announcing itself. The `line` is the one-liner the super banner and the hero card show.

### Tokugawa (Sekigahara, 1600)

| slot | hero | super EN / RU | type · cost | VFX | line EN / RU |
|---|---|---|---|---|---|
| K | Tokugawa Ieyasu | Worth the Wait / Дождался! | exec · 1 | fx_hunt | "Waited sixty years. Can wait one more turn." / «Ждал шестьдесят лет. Подождёт и ход.» |
| Q | Komatsuhime | We're Closed / Закрыто! | ward · 3 | fx_shieldwall | "Not even for my father-in-law." / «Даже свёкру не открыла.» |
| N1 | Ii Naomasa | Red Devil / Красный чёрт | dmg · 4 | fx_cleave | "Red armour hides the bruises." / «В красных доспехах синяков не видно.» |
| N2 | Honda Tadakatsu | Dragonfly Cutter / Тонбокири | pierce · 2 | fx_pierce | "A dragonfly landed on it. Once." / «На него села стрекоза. Один раз.» |
| B1 | Kuroda Kanbei | Calculated / Всё учтено | sure · 2 | fx_bullseye | "A year in a cell to think. Every shot counted." / «Год в темнице на раздумья. Всё рассчитано.» |
| B2 | Hattori Hanzō | Nobody Saw That / Никто не видел | reroll · 2 | fx_smoke | "That miss? A ninja was never here." / «Промах? Ниндзя здесь не было.» |
| R1 | Torii Mototada | Last Stand / Последний бой | dmg · 4 | fx_thunder | "Fushimi held. To the last man. Literally." / «Фусими стоял. До последнего. Буквально.» |
| R2 | Katō Kiyomasa | Musha-gaeshi / Муся-гаэси | stun · 3 | fx_drum | "The wall curves out. Climbers fall back." / «Стена выгибается — и враг летит вниз.» |
| P1 | Fukushima Masanori | First Spear / Первое копьё | aim · 2 | fx_charge | "First at Shizugatake. First here too." / «Первый при Сидзугатакэ. И тут первый.» |
| P2 | Yagyū Munenori | Life-Giving Sword / Меч жизни | aim · 2 | fx_charge | "The sword that gives life. Mostly to me." / «Меч, дарующий жизнь. В основном мне.» |
| P3 | Ōkubo Hikozaemon | Told You So / Я же говорил! | exec · 1 | fx_hunt | "Wrote it all down. Will remind you." / «Всё записал. Ещё напомнит.» |
| P4 | Kuroda Nagamasa | Join Our Side / Переходи к нам | stun · 3 | fx_drum | "Kobayakawa said yes. Eventually." / «Кобаякава согласился. В итоге.» |
| P5 | Miyamoto Musashi | Two Heavens / Два неба | ward · 3 | fx_shieldwall | "Two swords: one strikes, one guards." / «Два меча: один бьёт, другой хранит.» |
| P6 | Date Masamune | White Robes / Белые одежды | heal · 3 | fx_incense | "Dressed for death at Odawara. Walked out alive." / «Под Одаварой оделся к смерти. Ушёл живым.» |
| P7 | Ikeda Terumasa | Storm by Lunch / Штурм к обеду | volley · 3 | fx_volley | "Gifu took a day. You take a turn." / «Гифу взял за день. Тебя — за ход.» |
| P8 | Kobayakawa Hideaki | Change of Heart / Я передумал | reroll · 2 | fx_fate | "Er… whose side am I on? Again!" / «Э-э… а я за кого? Ещё раз!» |

### Maurya (c. 322–185 BCE)

| slot | hero | super EN / RU | type · cost | VFX | line EN / RU |
|---|---|---|---|---|---|
| K | Ashoka | Peace Treaty / Мирный договор | ward · 3 | fx_shieldwall | "Peace, carved in stone. After Kalinga." / «Мир, высеченный в камне. После Калинги.» |
| Q | Sanghamitra | Across the Sea / Через море | pierce · 2 | fx_pierce | "Carried a tree across the sea. Reaches you too." / «Донесла дерево через море. Дотянется и до тебя.» |
| N1 | Chandragupta Maurya | 500 Elephants / Пятьсот слонов | stun · 3 | fx_stomp | "Gave Seleucus 500. Kept the angry ones." / «Селевку отдал пятьсот. Злых оставил.» |
| N2 | Bindusara | Foe-Slayer / Амитрагхата | dmg · 4 | fx_cleave | "It's literally his title." / «Это буквально его титул.» |
| B1 | Chanakya | Plan B / План Б | reroll · 2 | fx_fate | "Also wrote plans C through Z." / «Планы от В до Я тоже готовы.» |
| B2 | Radhagupta | Just Doing My Job / Долг службы | exec · 1 | fx_hunt | "Crowned one prince. Finishes the rest." / «Одного царевича короновал. Остальных добьёт.» |
| R1 | Megasthenes | Walls of the Capital / Стены столицы | ward · 3 | fx_shieldwall | "570 towers, 64 gates. All in the book." / «570 башен, 64 ворот. Всё записано.» |
| R2 | Porus | Porus's Elephants / Слоны Пора | volley · 3 | fx_volley | "Alexander remembered these elephants." / «Александр этих слонов запомнил.» |
| P1 | Mahinda | The Middle Way / Срединный путь | sure · 2 | fx_bullseye | "Not a miss. Not a crit. Enlightened graze." / «Не промах, не крит. Просветлённое ранение.» |
| P2 | Durdhara | Mother's Gift / Дар матери | heal · 3 | fx_incense | "She gave her son his life. Gives you yours." / «Подарила сыну жизнь. Подарит и тебе.» |
| P3 | Kunala | Lullaby / Колыбельная | stun · 3 | fx_drum | "Sings so well, enemies forget to move." / «Поёт так, что враг забывает ходить.» |
| P4 | Bhadrabahu | Foresight / Прозорливость | aim · 2 | fx_charge | "Saw a famine twelve years long. Sees your gap." / «Предвидел голод на двенадцать лет. Видит брешь.» |
| P5 | Karuvaki | Gifts for All / Дары всем | volley · 3 | fx_volley | "Her edict lists the gifts. And the neighbours." / «В её указе — дары. И соседям достанется.» |
| P6 | Dasharatha | Back to the Cave / Назад в пещеру | reroll · 2 | fx_smoke | "Gave away caves. Keeps one for retries." / «Раздарил пещеры. Одну оставил для повтора.» |
| P7 | Samprati | Ahimsa, Mostly / Ахимса… почти | aim · 2 | fx_charge | "Non-violence. With exceptions." / «Ненасилие. С исключениями.» |
| P8 | Rakshasa | Signet Ring / Перстень | dmg · 4 | fx_thunder | "Lost his ring. Found a new master. Hits hard." / «Потерял перстень, нашёл господина. Бьёт больно.» |

### Shu Han (Three Kingdoms, 3rd c.)

| slot | hero | super EN / RU | type · cost | VFX | line EN / RU |
|---|---|---|---|---|---|
| K | Liu Bei | Tears of Liu Bei / Слёзы Лю Бэя | heal · 3 | fx_incense | "Wept his way to an empire. Works on wounds." / «Слезами взял царство. И раны лечит.» |
| Q | Zhao Yun | I Am Zhao Zilong / Я Чжао Цзылун | pierce · 2 | fx_pierce | "Through Cao Cao's army. With a baby." / «Сквозь войско Цао Цао. С младенцем.» |
| N1 | Guan Yu | Green Dragon / Зелёный дракон | dmg · 4 | fx_dragon | "Eighty-two catties of polearm. Plus beard." / «Восемьдесят два цзиня алебарды. И борода.» |
| N2 | Ma Chao | Liang Gallop / Лянский галоп | aim · 2 | fx_charge | "Made Cao Cao cut his own beard to escape." / «Цао Цао бороду сбрил, лишь бы удрать.» |
| B1 | Zhuge Liang | Borrowed Arrows / Стрелы взаймы | volley · 3 | fx_volley | "Borrowed 100 000 from Cao Cao. Returning now." / «Занял у Цао Цао сто тысяч. Возвращаю.» |
| B2 | Pang Tong | From the Ashes / Из пепла | reroll · 2 | fx_wind | "Phoenixes get a second try." / «Фениксу положена вторая попытка.» |
| R1 | Zhang Fei | Bridge Roar / Рык на мосту | stun · 3 | fx_drum | "One shout at Changban. Army reconsidered." / «Один крик у Чанбаня — войско передумало.» |
| R2 | Huang Zhong | Old, Not Blind / Стар, не слеп | sure · 2 | fx_bullseye | "An old soldier at Dingjun. Still hits." / «Под Динцзюнем — старый солдат. Попадает.» |
| P1 | Wei Yan | Shortcut / Короткий путь | pierce · 2 | fx_pierce | "The Ziwu plan, finally approved." / «План через Цзыу наконец одобрен.» |
| P2 | Jiang Wei | Ninth Time Lucky / Девятый поход | reroll · 2 | fx_fate | "Eight northern campaigns. One more!" / «Восемь походов на север. Ещё один!» |
| P3 | Guan Ping | Father's Shadow / Тень отца | ward · 3 | fx_shieldwall | "Dad's got the beard. I've got his back." / «У отца борода. У меня — его спина.» |
| P4 | Ma Dai | I Dare! / Я посмею! | exec · 1 | fx_hunt | "Someone asked who dares. He did." / «Кто-то спросил, кто посмеет. Он посмел.» |
| P5 | Ma Su | Attack the Heart / Бей в сердце | aim · 2 | fx_charge | "Win hearts, not cities. This one is a heart." / «Покоряй сердца, не города. Это — сердце.» |
| P6 | Fa Zheng | Now Is the Time / Час настал | stun · 3 | fx_drum | "At Dingjun he picked the moment. This is it." / «Под Динцзюнем он выбрал миг. Вот он.» |
| P7 | Ma Liang | White Eyebrows / Белые брови | dmg · 4 | fx_thunder | "Best of five brothers. Hits like all five." / «Лучший из пяти братьев. Бьёт за всех пятерых.» |
| P8 | Liu Shan | Too Happy to Miss / Не скучаю | sure · 2 | fx_bullseye | "Doesn't miss Shu. Doesn't miss you either." / «По Шу не скучает. И мимо не бьёт.» |

Fallback: every other piece (campaign `west.*`, `nanda.*`, `legend.*`, `kalinga.*`, generic armies, unknown rid) →
«Натиск» / Charge, cost 5, fx_charge, line = `sp.fx.v4`.

Type spread: aim 6 · pierce 4 · dmg 6 · sure 4 · reroll 6 · exec 4 · heal 3 · ward 5 · volley 4 · stun 6. Every army
has all 10 types (so no army is "the stun army"); costs per army: Tokugawa Σ 40, Maurya Σ 42, Shu Han Σ 40.

---

## §3 The battle window: choosing a super «по такой же механике» (BUILD-UI)

### 3.1 Principle
The super choice **is** the existing chooser, widened: you arm an option during the STOP phase, the STOP press (or the
idle auto-STOP) commits `{super|special, power}` in one go. Nothing about the super depends on timing or skill — the
golden STOP still only gives PERFECT +1 — so the % shown before STOP is the % that resolves.

### 3.2 Layout (phone 390×844 and desktop 1440×900)
- **Elixir in the battle window** (`data-testid="fx-elixir"`): a 5-drop strip on **each plate**, directly under the
  badge row (same 3 px gap), drops 12 px phone / 16 px desktop, elixir purple `--elixir`. Your plate shows yours, the
  foe's plate shows theirs (so an AI super is readable too). When an option is armed, the drops it would spend pulse
  and dim to 40 % (preview); at the throw they drain right-to-left (120 ms each, `sound('elixir')`).
- **Super row** `.sup-row` directly **under the STOP dial** (inside `.hold-zone`, above the TAP slot), one row, centred,
  `gap 8px`, never overlapping fighters or faces:
  `[⚔ УДАР · Нокаут 43%]  [◉ Тонбокири · ●●○○○ · Нокаут 53%]  [⚡ Натиск · ●●●●● · Нокаут 84%]`
  - Button: min 44 px tall (phone) / 52 px (desktop), width `min(31vw, 132px)` phone / 168 px desktop; line 1 = name
    (stroke text 12/14 px, ellipsis never needed: RU ≤ 14), line 2 = cost pips (filled = cost, hollow = rest) + the
    headline % (`odds().headline` of that option, exact).
  - The hero super button carries a 22 px round thumbnail of its VFX cell (left), team-tinted rim.
  - **Not affordable:** the hero super button stays visible but greyed, pips show what is missing (hollow red), tap
    → wiggle + tip "Нужно эликсира: 2" — it teaches the economy. «Натиск» is shown only when affordable (today's rule).
  - Phone width check: 3 × 116 + 2 × 8 = 364 ≤ 390 − 2·12 gutter. At 360 px the % moves under the name.
- **One-liner** under the row (12 px, muted, one line): the armed option's effect from `sup.fx.<type>` — e.g.
  «Сквозь защиту · +1 · без осечки». Plain → empty.

### 3.3 Interaction
- Tap an option = arm it (radio: exactly one of plain / hero / «Натиск»); default armed = plain. Arming updates in the
  same frame: the four chips, the STOP ghost (`odds({super:true, power:true})`), the plate breakdown line
  ("Тонбокири +1", DEF line struck through for pierce), the elixir preview.
- Arming stamps the super **banner** across the top band of the stage (above the heads, never over faces): VFX thumb +
  name + line, 600 ms in, holds while armed at 70 % size. Sound: `sound('superArm', {type})` (one new cue per type
  family is optional; reuse `perfect` if none).
- Keys: `1` plain, `2` hero super, `3` «Натиск», `S` cycles; Space/Enter = STOP (unchanged); Esc cancels the attack.
- STOP / idle auto-STOP commits. AI attacks: its option is shown 300 ms before its throw as an armed chip on its plate
  ("⚡ Тонбокири") plus the banner — the human always sees what hit them.
- Test IDs: `sup-plain`, `sup-hero`, `sup-charge`, `fx-elixir`, `sup-banner`; `data-armed="plain|hero|charge"` on
  `.sup-row`; `data-cost` / `data-p` on each button.

### 3.4 VFX choreography (cells from the VFX sheet, §7)
All VFX live in the stage layer **between and above/below the fighters**; the faces' bounding boxes are a no-draw zone
(Playwright check: no VFX element's box intersects a portrait's face box by more than 10 %).

| when | what |
|---|---|
| throw (0 ms) | the hero's cell plays at 60 % scale from the attacker's side toward the VS disc (projectile cells: fx_charge, fx_pierce, fx_volley, fx_wind slide 260 ms; area cells: fx_drum, fx_stomp, fx_shieldwall, fx_incense pulse in place; slash cells: fx_cleave, fx_dragon, fx_thunder, fx_hunt flash at the VS disc) |
| A (attacker die lands) | the readout shows the super line in gold: `13 +2 ⚡+1 = 16` |
| R (result) | on a landing blow the cell repeats at 100 % on the defender side, 300 ms, then fades |
| R+300 | after-effect: **heal** → fx_incense swirl on the attacker plate, one HP segment refills, "+1 ❤" flyer · **ward** → fx_shieldwall dome behind the attacker portrait + pill `🛡+2` in its badge row · **volley** → arrows arc out of frame; on the board after TAP the splashed unit flashes −1 ❤ · **stun** → fx_drum ring + 3 dizzy stars **above** the defender's head + pill `💫` · **pierce** → the defender's DEF chip cracks |
| reroll | when the first exchange is `none`/`backfire`: no result word; stamp «ЕЩЁ РАЗ!» / "AGAIN!" (250 ms) while **both dice spin together** 500 ms (fast tumble, no teeter) and land on the new faces; the strip re-lights for the new attacker face; then compare/result as normal |
| reduced motion | cells cross-fade in place (no travel, no shake); after-effects as static pills |

### 3.5 Timing (binding; Normal speed, from the throw)
Plain and every super except a rerolled throw keep today's `BC.fx.timeline` (TAP minor 3.1 s · wound 3.7 s · K.O.
4.95 s). After-effects fit inside the existing sequence (they start at R+300 and end before TAP). A **rerolled** battle
adds exactly **+500 ms** (`timeline(group, speed).reroll = 500`, ×0.5 Fast, 300 RM): K.O. TAP 5.45 s ≤ the 5.5 s gate.
At most one reroll per battle by rule.

### 3.6 Board and cards
- Board unit: ward → small 🛡 pill, stun → 💫 pill, inside the square via the existing `.u-bdgs` rule (max 3, +N).
- Hero card (left panel / phone card): a "Супер" row: VFX thumb · name · cost pips · `line` · `sup.fx.<type>`.
- Hub/roster screen: the same row on each hero's page.

### 3.7 Strings (block `// ===== V5:supers =====` in `js/i18n.js`; RU no Latin)

| key | EN | RU |
|---|---|---|
| sup.t.aim / pierce / dmg / sure / reroll / exec / heal / ward / volley / stun / charge | Thrust · Pierce · Heavy Hand · Sure Hit · Second Try · Finisher · Second Wind · Ward · Volley · Stun · Charge | Выпад · Пробой · Тяжёлая рука · Наверняка · Вторая попытка · Добивание · Второе дыхание · Заслон · Залп · Оглушение · Натиск |
| sup.fx.aim | +3 to your die · no backfire | +3 к броску · без осечки |
| sup.fx.pierce | Ignores their defence · +1 · no backfire | Сквозь защиту · +1 · без осечки |
| sup.fx.dmg | +1 to your die · +1 ❤ damage | +1 к броску · +1 ❤ урона |
| sup.fx.sure | Misses become wounds · no backfire | Промах станет ранением · без осечки |
| sup.fx.reroll | Miss or backfire? Both dice throw again, once | Промах или осечка? Оба кубика ещё раз, один раз |
| sup.fx.exec | +1 · +5 against a wounded foe · no backfire | +1 · по раненому +5 · без осечки |
| sup.fx.heal | +2 · no backfire · land it: you +1 ❤ | +2 · без осечки · попал — тебе +1 ❤ |
| sup.fx.ward | +1 · no backfire · defence +2 until your next turn | +1 · без осечки · защита +2 до твоего хода |
| sup.fx.volley | +2 · no backfire · land it: a neighbour −1 ❤ | +2 · без осечки · попал — соседу −1 ❤ |
| sup.fx.stun | +2 · no backfire · wounded foe skips its turn | +2 · без осечки · раненый враг пропустит ход |
| sup.plain | STRIKE | УДАР |
| sup.cost | {n} elixir | эликсир: {n} |
| sup.need | Need {n} more elixir | Нужно ещё эликсира: {n} |
| sup.again | AGAIN! | ЕЩЁ РАЗ! |
| sup.ward | Ward +2 | Заслон +2 |
| sup.stunned | Stunned! | Оглушён! |
| sup.splash | Splash −1 ❤ | Задело −1 ❤ |
| sup.heal | +1 ❤ | +1 ❤ |
| sup.kingImmune | Kings don't get stunned | Королей не оглушают |
| fx.elixir | Elixir | Эликсир |
| sup.row | Super | Супер |
| hero super names + lines | §2 tables | §2 tables |

Store the 48 names/lines in `HERO_SUPER` (data.js, `{en, ru}` pairs like ROSTER), not in i18n rows.

---

## §4 Exact reference table (K.O. % / Wound % / Backfire %, full HP unless noted; prototype `exact-tables.md`)

| option | cost | P→P | N→N | P→Q | Q→P | Q→Q | N→N (1 ❤) | Q→K (armour) |
|---|---|---|---|---|---|---|---|---|
| plain | 0 | 42.75 / 31 / 5.25 | 42.75 / 31 / 5.25 | 19.5 / 42.25 / 11.25 | 83.5 / 0 / 1.5 | 42.75 / 31 / 5.25 | 73.75 / 0 / 5.25 | 0 / 73.75 / 5.25 |
| «Натиск» | 5 | 83.5 / 0 | 83.5 / 0 | 42.75 / 31 | 91 / 0 | 83.5 / 0 | 83.5 / 0 | 0 / 83.5 |
| aim | 2 | 57.25 / 26.25 | 57.25 / 26.25 | 30 / 43.75 | 91 / 0 | 57.25 / 26.25 | 83.5 / 0 | 0 / 83.5 |
| pierce | 2 | 47.5 / 29.75 | 52.5 / 28 | 34 / 43.25 | 86.25 / 0 | 61.75 / 24.5 | 80.5 / 0 | 0 / 86.25 |
| dmg | 4 | 77.25 / 0 / 3.75 | 77.25 / 0 / 3.75 | 34 / 32 / 9 | 86.25 / 0 / 0.75 | 77.25 / 0 / 3.75 | 77.25 / 0 / 3.75 | 0 / 77.25 / 3.75 |
| sure | 2 | 42.75 / 52 | 42.75 / 52 | 19.5 / 69.25 | 98.5 / 0 | 42.75 / 52 | 94.75 / 0 | 0 / 94.75 |
| reroll | 2 | 53.97 / 39.14 / 1.38 | 53.97 / 39.14 / 1.38 | 26.96 / 58.41 / 4.30 | 97.28 / 0 / 0.25 | 53.97 / 39.14 / 1.38 | 93.11 / 0 / 1.38 | 0 / 93.11 / 1.38 |
| exec | 1 | 47.5 / 29.75 | 47.5 / 29.75 | 22.75 / 43.25 | 86.25 / 0 | 47.5 / 29.75 | **88.75** / 0 | 0 / 77.25 |
| heal | 3 | 52.5 / 28 | 52.5 / 28 | 26.25 / 43.75 | 88.75 / 0 | 52.5 / 28 | 80.5 / 0 | 0 / 80.5 |
| ward | 3 | 47.5 / 29.75 | 47.5 / 29.75 | 22.75 / 43.25 | 86.25 / 0 | 47.5 / 29.75 | 77.25 / 0 | 0 / 77.25 |
| volley | 3 | 52.5 / 28 | 52.5 / 28 | 26.25 / 43.75 | 88.75 / 0 | 52.5 / 28 | 80.5 / 0 | 0 / 80.5 |
| stun | 3 | 52.5 / 28 | 52.5 / 28 | 26.25 / 43.75 | 88.75 / 0 | 52.5 / 28 | 80.5 / 0 | 0 / 80.5 (no stun on a King) |

Reroll values are /160000 (shown rounded); everything else /400. Tests (§8) assert these counts.

---

## §5 AI usage rule (BUILD-AI; exactly what the sim ran)

Search and move choice unchanged. After `plan()` picks an attack, a deterministic post-pass chooses the option:

```
options = [plain] + [hero super if elixir ≥ cost and type ≠ charge] + [«Натиск» if elixir ≥ 5]
V(x)    = P1 N3 B3 R5 Q9 K12 (C §1.5 values)
value(o) = ko·V(t) + wound·0.3·V(t) − backfire·0.3·V(a) − attDeath·0.7·V(a)          // from odds(…, o), exact
         + heal:   (ko+wound)·0.45·V(a)/maxHp(a)       if the attacker is wounded
         + ward:   0.15·V(a)
         + volley: (ko+wound)·max over eligible neighbours of 0.45·V(n)/maxHp(n)
         + stun:   wound·0.35·V(t)                       (0 vs a King)
net(o)  = value(o) − λ·cost(o),  λ = 0.30 per drop (Normal, Hard), ×0.4 when elixir ≥ 4 (a full bar wastes drops)
pick argmax net (ties → plain, then hero super); power (PERFECT) as today
```
- **Easy:** when an option is affordable, uses the first non-plain option with probability 0.35 (seeded `rnd`) if it
  raises K.O. by ≥ 10 points; never «Натиск» otherwise.
- The AI never sets faces; reroll is just a different `odds`. Think time impact: ≤ 3 extra `odds()` calls per decision.
- The old V4 «Натиск» pre-pass is replaced by this rule (it is the `charge` option above).

---

## §6 Balance evidence (real engine + real `ai.js`, 5:00 clock, 4 s per action, colours swapped every game, armies rotating Tokugawa/Maurya/Shu Han)

Run: `node supersim.js --mode … --games 400` (seed 5; ladder/Hard 200 games). Raw lines: `results.jsonl`. "V4" = today's
game (AI uses only «Натиск»). Sampling error ≈ ±2.5 points at 400 games, ±3.5 at 200; per army ≈ ±3.

### 6.1 Pace gates (docs/V4-combat.md §0, §8.4)

| run | captures / 5:00 | wounded alive | no-change attacks | real time P50 / P90 | regicide | supers per side · «Натиск» per side |
|---|---|---|---|---|---|---|
| V4 baseline, Normal mirror | 15.30 | 0.83 | 17.1 % | 7.88 / 8.64 min | 19.5 % | 0 · 4.0 |
| **V5 designed, Normal mirror** | **15.16** | **0.88** | **15.9 %** | 7.91 / **8.68** min | 21.2 % | 3.6 · 2.3 |
| V5 "spam" (hero super every time it is affordable — a worst-case human) | 14.99 | 1.07 | 14.2 % | 7.88 / 8.74 min | 21.5 % | 10.1 · 0 |
| V4 baseline, Hard mirror (200) | 15.80 | 0.70 | 15.9 % | — / 8.58 min | 24.5 % | 0 · 4.5 |
| V5 designed, Hard mirror (200) | 15.38 | 0.85 | 15.0 % | 7.85 / 8.54 min | 25.0 % | 2.8 · 3.0 |

All inside the gates: captures 12–20 (and V4's 14–22), wounded ≤ 1.5, no-change ≤ 20 %, P90 ≤ 9.6 min (the sim adds
1.5 s per rerolled battle, more than the 0.5 s §3.5 allows). Supers do **not** speed the game up: they replace most of
the «Натиск» spend (each side now spends ≈ 20 drops per match either way) and spread it over cheaper, more varied blows.
Battle TAP: unchanged timeline; a rerolled K.O. is 4.95 + 0.5 = **5.45 s** ≤ 5.5 s.

### 6.2 Skill still wins (V5 designed, both sides)

| pairing | score | gate |
|---|---|---|
| Hard vs Normal (200) | **64.2 %** | ≥ 60 % |
| Normal vs Easy (200) | **96.0 %** | ≥ 80 % |
| p1 score, Normal mirror | 51.6 % | 42–58 % |
| designed supers vs V4-only (both Normal) | 55.6 % | an option should help, not decide (≤ 60 %) |

### 6.3 No super dominates (win rate of side A when **every** A hero has one type)

| type (cost) | vs V4 (B: «Натиск» only) | vs designed mix (B: §2 supers) | uses / match (A) | K.O. rate per use |
|---|---|---|---|---|
| aim (2) | 51.7 % | 48.5 % | 3.5 | 0.43 (mixed run) |
| pierce (2) | 52.0 % | 51.1 % | 2.3 | 0.53 |
| dmg (4) | 55.5 % | 48.7 % | 0.9 | 0.80 |
| sure (2) | 50.7 % | 49.5 % | 2.4 | 0.54 |
| reroll (2) | 52.1 % | 49.5 % | 3.5 | 0.51 |
| exec (1) | 52.0 % | 52.0 % | 3.0 | 0.65 |
| heal (3) | 53.9 % | 47.2 % | 1.8 | 0.60 |
| ward (3) | 55.1 % | 49.5 % | 6.2 / 5.5 | 0.65 |
| volley (3) | 52.1 % | 48.6 % | 3.5 | 0.75 |
| stun (3) | 56.0 % | 52.7 % | 2.8 | 0.40 |

Every type sits within 47–53 % against the designed mix (≈ ±1 σ of 50 %) and within 50.7–56 % against plain V4.
Tuning done on the way (and re-measured above): **ward** started at +2 and won 59 % vs V4 → now +1; **exec** at cost 2 was
dominated by `sure` on 1-❤ targets → now cost 1 (gives the 1–5 cost ladder a real 1); a **crit-threshold** type was
dropped (no effect under V4 HP). Watch items: an army of *only* volley leaves 1.61 wounded alive (the designed mix: 0.88);
the AI likes ward most (2.2 uses per side per match in the mixed mirror) because of its flat +0.15·V term — if
playtests show Queens hiding behind wards, raise ward to 4 (measured: armies T/M/C 51.9 / 51.7 / 46.3 % at cost 4).

### 6.4 Armies (designed mirror)

| run | Tokugawa | Maurya | Shu Han |
|---|---|---|---|
| V4 baseline Normal mirror | 51.2 % | 50.0 % | 48.8 % |
| V4 baseline Hard mirror | 57.4 % | 48.1 % | 44.4 % |
| V5 Normal mirror, seed 5 | 56.4 % | 50.4 % | 43.1 % |
| V5 Normal mirror, seed 11 | 50.8 % | 46.4 % | 52.9 % |
| V5 mean of the two | 53.6 % | 48.4 % | 48.0 % |

The spread is the same size as V4's own (and flips with the seed), so the hero-to-type map is not tilting the armies; a
Tokugawa edge that exists in V4 Hard play is pre-existing. Do not re-map heroes on less than 800 games per army pair.

Sim deviations from this contract (all conservative): Kings could be stunned in the sim (S9 makes stun slightly weaker);
the AI post-pass ran outside the search exactly as §5; reroll battles were charged +1.5 s of real time instead of 0.5 s.

---

## §7 VFX sheet (Higgsfield / OpenAI-class image model)

- Prompt (one English prompt, 3:2, 5×3 grid, flat #808080, no text/characters):
  `/tmp/claude-0/-home-user-task/6cd531ab-8f11-56bf-b539-59eeb2bd8b6b/scratchpad/v5/vfx-prompt.txt`.
- Cell map (reading order → id, types, heroes): `…/scratchpad/v5/vfx-cells.json`.
- Cells: 1 fx_charge · 2 fx_pierce · 3 fx_cleave · 4 fx_thunder · 5 fx_bullseye / 6 fx_fate · 7 fx_hunt · 8 fx_incense ·
  9 fx_shieldwall · 10 fx_volley / 11 fx_drum · 12 fx_stomp · 13 fx_smoke · 14 fx_dragon · 15 fx_wind.
- Cutting: split the sheet into 5×3 equal cells, trim to the content box + 8 % margin, key out #808080 (tolerance ~18,
  1 px feather), export `assets/fx/<id>.webp` 512 px square (+ a 64 px thumb for the button). If the model returns an
  imperfect grid, find cells by connected non-grey blobs (15 largest), order them by row then column. Until the art
  exists, the UI draws each cell as a CSS/SVG stand-in with the same id (gradient blob + emoji glyph) so nothing waits.

---

## §8 Tests (each builder adds to its own test files)

Engine (`tests/supers.test.js`, new):
1. `SUPER_TYPES` costs/aim exactly as §1; every ROSTER hero has a `HERO_SUPER` entry with a valid type and vfx id;
   RU names ≤ 14 characters, no Latin; non-roster pieces get «Натиск».
2. For P→P, N→N, P→Q, Q→P, Q→Q, N→N(1 ❤), Q→K and every type: `odds({super:true}).kinds` equals §4 (counts /400,
   reroll /160000) and brute force over all faces through `apply(…, faces)` reproduces it (reroll: 160 000 sequences
   for at least one pair).
3. Pierce ignores DEF/Guard/Fort/Forest/Palisade lines and never spends/ignores Royal Armour incorrectly; exec bonus only
   when `hp < maxHp`; sure remaps; no-backfire types never produce `backfire`; `dmg` can.
4. After-effects: heal +1 ❤ only on ko/wound and only up to max; ward adds a `guard` effect v 2 that ends at the owner's
   next turn start and shows up as a defence line; volley picks the right neighbour, never K.O.s, skips 1-❤ pieces;
   stun sets `status.stun` on a wounded survivor (not a King) and the stunned piece has no moves next turn.
5. Elixir: cost paid, `reason:'super'` event, illegal when short, `special` + `super` together illegal.
6. Faces: reroll uses `dieK+2/+3` and only when the first kind is none/backfire; same seed + actions ⇒ same faces.
UI (`tests/fx4.test.js` / new `tests/fx5-supers.test.js`): `timeline().reroll` 500/250/300; the super row's % equals
`Math.round(odds({super:true}).headline)`; Playwright: row under the STOP dial, inside the viewport at 390×844 and
1440×900, no VFX box over a face box, EN + RU, zero console errors.
AI (`tests/ai-v4.test.js`): the post-pass is deterministic per seed; it picks exec on a 1-❤ Queen when elixir ≥ 1; it
never picks stun's bonus against a King; Easy uses a super in ≥ 20 % of affordable attacks over 200 seeded positions.

## §9 File ownership (suggested)
BUILD-ENGINE: `js/data.js` (SUPER_TYPES, HERO_SUPER, superFor), `js/engine.js` (start from `engine-supers.patch`, add
outcomes() reroll rows, King stun immunity), `tests/supers.test.js`. BUILD-UI: `js/ui-fx.js` (super row, elixir strip,
banner, VFX, reroll beat), `css/board.css`, `js/ui-hud.js` (hero card row), i18n block `V5:supers`.
BUILD-AI: `js/ai.js` (§5 post-pass), `tools/selfplay.js` (`--supers` flag mirroring `supersim.js`).
