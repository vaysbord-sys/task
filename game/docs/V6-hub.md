# V6: Games hub and Barracks

Status: built as new files only, and not yet wired into `index.html`. §9 has the integration patch.
Preview: `hub-preview.html` (query: `?lang=en`, `?screen=barracks|checkers`, `?tab=collection|deck|shop`, `?reset=1`, `?mem=1`).
Tests: `node --test tests/v6-roster.test.js tests/v6-meta.test.js tests/v6-checkers.test.js`.

| File | Global | What it is |
|---|---|---|
| `js/data-roster.js` | `BC.roster` | Hero cards (48), armies (3 playable, 11 locked), rarities, IPs |
| `js/meta.js` | `BC.meta` | Profile: gold, xp, collection, deck, daily shop, upgrades, chronicles, persistence. Pure functions |
| `js/checkers.js` | `BC.checkers` | Russian draughts rules engine and AI. Pure, no DOM |
| `js/ui-hub.js` | `BC.hub`, `BC.hubStrings` | Hub, Barracks and Checkers screens, plus a router module `BC.hub.screen` |
| `css/hub.css` | | All classes are `gh-…` (style.css already owns `.hub`). Colours use tokens.css vars, and the hub-only literals are custom properties on `.gh` |
| `hub-preview.html` | | Standalone dev page with no network and no index.html dependencies |

Every module is a UMD IIFE like the rest of `js/`. It works as a classic `<script>`, from `file://`, inside a sandboxed iframe (where localStorage throws and the hub falls back to memory) and under `require()` in Node.

---

## 1. Product shape

The game becomes **one universe with many battlefields**. The heroes of TIMURAJI (the 48 generals of data.js) live in a persistent **Barracks**. Every game mode spends and earns the same **gold** and **xp**, and writes the same **hero chronicles**. Chess stays the flagship. Checkers is the first second mode. Two original board games and a mini-game shelf are announced as "coming soon".

Fairness rule (decided here, owner may revisit, see §10): **hero levels never change rules, dice or odds** in any mode. Upgrades are cosmetic and narrative only (frame, title, super name and line, alt art), so a fresh profile and a maxed profile play the same game.

## 2. Screens

All screens are phone-first (390 px reference), with breakpoints at 370, 420, 600, 700 and 1000 px. Tap targets are at least 44 px, and `prefers-reduced-motion` is honoured.

### 2.1 Hub (`screen:'hub'`)
- **Top bar**: back button (when `onClose` is given), level shield with xp bar, and gold. Below 700 px the title moves to its own row (`.gh-ptitle`).
- **Title**: «ИГРЫ» / "GAMES" and the tagline.
- **Barracks banner**: a fan of the 6 deck cards, «Боевая колода · героев: 6», and an arrow. Opens Barracks.
- **Tiles** (2-column grid, 2 + 2 + wide):
  - **Chess** (live): the deck king portrait. PLAY calls `opts.onPlayChess()`.
  - **Checkers** (live, NEW tag): three deck portraits as discs. PLAY opens the checkers setup.
  - **The Great Road** (soon): a sheet with the concept paragraph (§7).
  - **Lands of Blades** (soon): a sheet with the concept paragraph (§7).
  - **Mini-games** (soon, wide): a sheet with three mini-game ideas (§7.3).

### 2.2 Barracks (`screen:'barracks'`, tabs `collection | deck | shop`)
- **Collection**:
  - IP chips (only TIMURAJI is live, the slot exists for future IPs) and army chips.
  - Cards grouped by army, then by role order K Q R B N P.
  - Each card shows its rarity frame, level badge, copies bar (x / needed) and a "deck" mark.
  - Unowned cards show as ghosts (silhouette, "in the shop").
  - Locked armies get a «Скоро» pack panel with name, era and king, and their unlock level.
- **Card detail sheet**:
  - Portrait, rarity / role / army chips, name, title (locked until L3) and a blurb quote.
  - Level badge and copies bar, then UPGRADE (gold price) or the copies still needed.
  - IN DECK / TO DECK, and SELL (+gold).
  - The perk ladder L1–L5 with the current level highlighted.
  - A fairness note.
  - **Chronicle**: matches, wins, captures, deaths and supers, the best match, a "moment" line, and the last 10 battles (date, game, result, opponent, captures).
- **Deck**:
  - 6 role slots (K Q R B N P), with any owned card of that role in each, and armies may mix.
  - Tapping a slot opens a picker sheet.
  - The deck is what checkers puts on the board (§6.4) and what chess *could* skin (open question).
- **Shop**:
  - 6 daily offers, deterministic per date (seeded by `bc-shop:YYYY-MM-DD`), with a countdown to local midnight.
  - Offers render in full colour. NEW marks a card you don't own.
  - Rarities the player hasn't unlocked show a lock chip with the level.
  - Each offer can be bought once per day.
  - Below the offers is a "sell spare copies" list.

### 2.3 Checkers (`screen:'checkers'`)
- **Setup overlay**: your lineup (deck P as men, deck K as kings) against the opponent army, difficulty (easy / normal / hard), and FIGHT.
- **Board**:
  - 8×8 with the a–h legend. Pieces are round portraits that keep a stable id, so they animate between squares.
  - Highlights: movable pieces, forced capture (pulse), the selected piece, targets, capture landings and the last move.
  - Multi-jumps are entered one step at a time ("keep capturing!").
- **Side panel** (beside the board on desktop, stacked on phones): opponent and you, with capture counters, a status line, RULES and RESIGN.
- **Result sheet**:
  - WIN / DRAW / LOSS and the reason.
  - Gold and xp rewards, a hero line per hero, level-up and unlock lines.
  - TO GAMES / AGAIN.
- **Leaving** mid-game asks for confirmation; the game does not count.

## 3. Data model

### 3.1 Roster (`BC.roster`)
```
ROLES     ['K','Q','R','B','N','P']
RARITIES  ['common','rare','epic','legendary']   ROLE_RARITY { P:common, N/B/R:rare, Q:epic, K:legendary }
IPS       [{ id:'timuraji', name:{en,ru}, live:true }]
ARMIES    [{ id, code, color, name:{en,ru}, era:{en,ru}, king:{en,ru}, unlockLevel, playable }]
          playable: tokugawa · maurya · china (Shu Han), all at unlockLevel 1
          locked (playable:false): rome 3 · sparta 3 · mongols 4 · rus 4 · vikings 5 · crusaders 5 ·
                                  aztec 6 · maya 6 · zulu 7 · maori 7 · fiji 8
CARDS     [{ id:'army:role:slug', army, role, variant, slot, key:'army.SLOT', rarity,
             art:'assets/cut/<art>.webp', mirror, base, alt, altOf, ip,
             name:{en,ru}, title:{en,ru}, blurb:{en,ru}, superName:{en,ru}, superLine:{en,ru} }]
helpers   card(id) · army(id) · cards(filter) · baseCards(army) · cardForKey('tokugawa.N1') · playableArmies() · tx(o, lang)
```
- **48 hero cards**, one per data.js ROSTER slot (16 × 3 armies). The test `v6-roster` fails if names, titles, art or supers drift from data.js.
- **6 base cards per army** (K, Q, N1, B1, R1, P1) are owned from the start.
- **1 alt card**: `tokugawa:K:ieyasu-alt` (`assets/cut/jp-ieyasu-alt.webp`). It enters the shop pool only once the base Ieyasu reaches L5. It is the only genuine alternate render in `assets/`; the `flat/` sheets have opaque checkered backgrounds and were rejected.

### 3.2 Meta state v1 (`localStorage['bc1.meta']`)
```
{ v: 1,
  profile:    { gold, xp, level },
  collection: { [cardId]: { count /* spare copies toward the next level */, level /* 1..5 */ } },   // present = owned
  deck:       { K, Q, R, B, N, P: cardId },
  chronicle:  { [cardId]: { matches, wins, captures, deaths, supers, best, moment, battles:[≤10 {d,g,r,o,c,x,s}] } },
  shop:       { date:'YYYY-MM-DD', offers:[{ card, rarity, copies, price, sold }] } | null,
  stats:      { matches, wins, draws, losses, byGame:{ [game]:{ matches, wins } } } }
```
- In `battles`, `d` is the date, `g` the game, `r` win/draw/loss, `o` the opponent, `c` captures, `x` died, and `s` supers.
- `moment` is `{kind:'captures'|'firstWin'|'chain', n, g, d, o}` or `{text}`.
- Every read and write is wrapped in try/catch. If storage is blocked (a sandboxed iframe, private mode, quota) the module uses an in-memory store, and `BC.meta.memStore()` can be passed explicitly.
- `migrate()` repairs any blob. v0 `{gold, xp, cards:{id:copies}, deck:[…]}` becomes v1. Unknown cards are dropped, and the deck is always made legal again.
- **API** (every mutator is pure and returns `{ok, state, err, …}` with a cloned state):
  - `load(store) · save(st, store) · reset(store) · fresh(now)`
  - `levelInfo(xp) · xpToNext(L) · shopRarities(L) · armyOpen/armyAvailable(L, army) · unlocksAt(L) · perks(L)`
  - `buyPrice/sellPrice(card) · upgradeCost(card, L) · owned · heroLevel · chronicle · deckCards`
  - `shop(st, date) · buy(st, idx, date) · sell(st, card) · canUpgrade · upgrade(st, card) · setDeck(st, role, card)`
  - `rewardFor(summary) · recordMatch(st, summary, now)`, which returns `{reward:{result,gold,xp}, levelUps:[L], unlocks:[{kind,id}], heroes}`

`recordMatch` summary (the same shape for every game):
```
{ game:'chess'|'checkers'|…, result:'win'|'draw'|'loss', difficulty:'easy'|'normal'|'hard', opponent:armyId,
  captures:n, date?, heroes:[{ card | key, captures, deaths|died, supers, moment? }] }
```

## 4. Economy (all numbers live in `BC.meta.ECON`, tunable without code changes)

| Item | Value |
|---|---|
| Starting gold | 500 (and 18 base cards owned: 6 per army) |
| Card price | common 40 · rare 100 · epic 250 · legendary 600 |
| Copies per offer | common 3 · rare 2 · epic 1 · legendary 1 |
| Daily plan | common, common, rare, rare, epic, legendary (6 offers) |
| Sell | 40 % of price, one copy at a time; spare copies go first; the last copy of a deck card can't be sold; the chronicle is kept |
| Upgrade copies L1→2→3→4→5 | 2 · 4 · 10 · 20 (36 total) |
| Upgrade gold | 40 · 120 · 300 · 800 × rarity multiplier (common 1, rare 1.5, epic 2, legendary 3): to L5 that's 1260 / 1890 / 2520 / 3780 gold |
| Match gold | win 100 · draw 40 · loss 20, plus 10 per capture (cap 10 captures) |
| Match xp | win 50 · draw 25 · loss 15, plus 5 per capture (cap 10) |
| Difficulty multiplier | easy ×1 · normal ×1.25 · hard ×1.5. It applies to the result part only, so captures are not inflated |

Example: winning on hard with 12 captures gives 100×1.5 + 10×10 = **250 gold** and 50×1.5 + 5×10 = **125 xp**.

Pacing: a typical player wins about half their games with around 5 captures, so they earn roughly 110 gold and 55 xp a match. A rare card (100) costs one match, and a legendary (600) about five or six. Taking a common hero to L5 costs about 12 shop visits for copies plus 1260 gold, which is about two weeks of casual play per hero. That is meant to be slow; see §10.

## 5. Progression

- **Player level**: going from L to L+1 costs `100 + 50·(L−1)` xp (100, 150, 200, …), up to a maximum of level 30.
- **Shop rarities**: common and rare at L1, epic at L3, legendary at L5.
- **Army packs**: the locked armies "open" at levels 3–8 as **coming-soon panels**. They have no cards yet. When cards are added, flip `playable:true` and add the CARDS rows.
- **Hero perks** (cosmetic only, `BC.meta.PERKS`):

| Hero level | Perk |
|---|---|
| L1 | joins the Barracks, plain frame |
| L2 | bronze frame |
| L3 | silver frame and the hero's **title** (from data.js) |
| L4 | the **super name and line** shown on the card (V5 supers in chess are unchanged, see §10) |
| L5 | gold frame, and the **alt art** enters the shop (Ieyasu only for now) |

- **Level-up feedback**: the result sheet lists "Level N!" and any unlocks (a rarity in the shop, an army pack).

## 6. Checkers (Russian draughts, `BC.checkers`)

### 6.1 Rules implemented
- 8×8 board, dark squares only, with a1 dark. White (the player) moves first from rows 1–3.
- Men move one step diagonally forward and **capture both forward and backward**.
- **Capturing is mandatory.** The player may pick any capture line, not necessarily the longest. A capture must continue while it can.
- **Kings fly**: they move any distance along a free diagonal and capture from a distance.
  - After a capture a king may land on any free square beyond the captured piece.
  - If one of those landings lets the capture continue, the king **must** choose one of those.
- A man that reaches the last row **mid-capture becomes a king immediately and keeps capturing as a king**.
- **Turkish strike**: captured pieces stay on the board until the move ends. They can't be jumped twice and they block lines.
- **End of game**:
  - A side with no legal move loses: `no-moves`, which covers having no pieces.
  - It is a draw after 30 plies of only king moves with no capture (`kings15`, 15 moves each),
  - or on threefold repetition of the same position with the same side to move (`repetition`).

### 6.2 API
```
newGame({seed}) · fromPosition({w, wk, b, bk, turn}, seed) · legalMoves(st) · mustCapture(st) · movable(st)
apply(st, move) → new state (pure; throws on an illegal move or a finished game) · chooseMove(st, {difficulty, seed}) → move | null
move  = { from, to, path:[idx…], caps:[idx…], promote, king }
state = { board:Int8Array-like[64] (1 man, 2 king, −1/−2 black), turn:'w'|'b', ply, kingRun, rep, over:{winner, reason}|null, seed, last }
```

### 6.3 AI
Negamax with alpha-beta and a capture extension (6 plies). The evaluation counts material (man 100, king 320) plus advancement, a centre bonus, the back-rank guard, an edge penalty for men and a long-diagonal bonus for kings. Levels:

| Level | Depth | Seeded noise |
|---|---|---|
| easy | 2 | ±90 |
| normal | 4 | ±22 |
| hard | 6 | ±3 |

The noise comes from a seeded mulberry32, so the same seed always gives the same game, which the tests rely on.

### 6.4 Meta hookup
Your men wear the **deck pawn's** portrait and your kings the **deck king's**. The opponent is a random other army, with its base P and K. `recordMatch` receives:
- the P card: `captures` is captures by men, `deaths` is men lost, and the moment is `chain` for a multi-capture of 3 or more;
- the K card, if a king was crowned or the game was won.

## 7. Original designs (coming soon)

These are original designs in their genres and use no names, boards, card names or art from existing games.

### 7.1 «Великий путь» / The Great Road (trading race)
A trading race along one road that runs through history. Two to four merchants roll caravan dice around a ring of 28 waystations, from Chang'an through Samarkand and Merv to Venice, and every city exists in three eras at once.
- Players build caravanserais and workshops, and trade silk, spice and paper from their own warehouse.
- A player who rests in a rival's city pays a toll.
- Each lap moves the road on one era: cities transform, old routes close and new goods appear.
- Barracks heroes lead the caravans with one-shot gifts. For example, Zhuge Liang "borrows" a toll and Chanakya seals a trade treaty.
- The richest guild when the road reaches the Age of Steam wins.

### 7.2 «Земли клинков» / Lands of Blades (hex resource game)
An island of hexagonal provinces ruled by clans who live by the forge.
- Each turn the war drum (two dice) wakes the provinces: rice terraces, cedar forests, iron hills, charcoal kilns and river ports.
- Rice and timber raise villages and dojos.
- Ore and charcoal become steel, and the smith folds steel into **katanas**, the game's real currency. Katanas are traded, given to win allies, or handed to samurai who march across borders.
- A wandering ronin occupies one province and demands tribute until someone pays him off.
- The first clan to earn 10 Honour wins. Honour comes from forged blades, castles and the strongest warband.

### 7.3 Mini-games
| Mini-game | Idea |
|---|---|
| «Кость судьбы» / Fate Roll | A push-your-luck d20 duel: keep rolling to build your hero's strike, and stop before a 1 breaks it. It reuses `d20.js` |
| «Осадная башня» / Siege Tower | One-tap timing: drop swinging castle blocks, and each clean stack raises your banner higher |
| «Свитки памяти» / Memory Scrolls | Match pairs of hero scrolls; each pair reveals a line of that hero's chronicle |

All mini-games would pay small amounts of gold through `recordMatch({game:'mini.*'})` and give no xp, so they can't be farmed for levels.

## 8. Strings

`BC.hubStrings` holds 156 rows of `[key, en, ru]`. The key families are `gh.*`, `game.*`, `mini.*`, `bk.*`, `perk.*`, `chr.*`, `moment.*`, `g.*`, `role.*`, `rar.*`, `rars.*`, `deck.*`, `shop.*`, `ck.*` and `hub.games`.

The tests (`v6-meta` 10–12) check that:
- every key is unique;
- EN and RU are both filled;
- placeholders match between EN and RU;
- RU has **no Latin letters** (Roman numerals like «Моктесума II» are allowed);
- no third-party game names appear;
- **no key collides with js/i18n.js**;
- when loaded after i18n.js, ui-hub.js registers its rows through `BC.i18n.extend` without overwriting anything.

## 9. Integration plan (owner applies; nothing below has been applied)

Load order: ui-hub.js must load **after** i18n.js (so its strings self-register) and after ui-app.js (so `BC.app` exists when the router module runs). The end of the current defer chain satisfies both.

Line numbers below are as of 2026-12-03, and the files are being edited elsewhere, so go by the **anchor text** quoted with each one.

### 9.1 `index.html`
After line 16 (`<link rel="stylesheet" href="css/board.css">`):
```html
<link rel="stylesheet" href="css/hub.css">
```
After line 83 (`<script defer src="js/ui-campaign.js"></script>`):
```html
<script defer src="js/data-roster.js"></script>
<script defer src="js/meta.js"></script>
<script defer src="js/checkers.js"></script>
<script defer src="js/ui-hub.js"></script>
```

### 9.2 `js/ui-app.js`: the route
Line 541:
```js
  var ROUTES = ['hub', 'match', 'results', 'army', 'campaign', 'settings', 'howto', 'tutorial', 'games'];
```
In `mount(name)`, replace the line `var mod = name === 'campaign' ? …` (line 567) with:
```js
    var mod = name === 'campaign' ? (BC.uiCampaign && BC.uiCampaign.mount ? BC.uiCampaign : null)
            : name === 'games' ? (BC.hub && BC.hub.screen ? BC.hub.screen : null)
            : (BC.screens && BC.screens[name]);
```
`BC.hub.screen` already provides `mount(el, params)` and `unmount()`:
- back and chess PLAY call `BC.app.go('hub')`;
- the language follows `BC.i18n.on`;
- Escape closes the hub's own sheets.

Deep links work: `go('games', {screen:'barracks', tab:'shop'})`.

Optional: add `currentName === 'games'` to the Escape → `go('hub')` list in `onKey` (line 592, `if (e.key === 'Escape' && (currentName === 'settings' || …`). The hub already closes its own sheets on Escape.

### 9.3 `js/ui-app.js`: chess results feed the Barracks
In `M.finish`, right after its `saveProgress();` (line 1463, the one followed by `drop(KEYS.match);`):
```js
    // V6 (docs/V6-hub.md §9.3): chess results feed the Barracks — gold, xp, hero chronicles. Never affects the match.
    if (!hot && !tutorial && human && BC.meta && BC.roster) {
      try {
        var foe = human === 'p1' ? 'p2' : 'p1', lvl = (s.cfg.ai && s.cfg.ai[foe]) || 'rookie';
        var alive = {}; (s.board || []).forEach(function (p) { if (p) alive[p.id] = true; });
        var heroes = [];
        M.meta.startSlots.forEach(function (x) {
          var c = BC.roster.cardForKey(x.key);
          if (c) heroes.push({ card: c.id, captures: M.stats.kos[x.id] || 0, died: !alive[x.id] });
        });
        var caps = heroes.reduce(function (a, x) { return a + x.captures; }, 0);
        var rec = BC.meta.recordMatch(BC.meta.load(), {
          game: 'chess', result: draw ? 'draw' : won ? 'win' : 'loss',
          difficulty: { rookie: 'easy', veteran: 'normal', warlord: 'hard' }[lvl] || 'normal',
          opponent: (s.cfg.armies && s.cfg.armies[foe]) || null,
          captures: caps, heroes: heroes }, Date.now());
        if (rec.ok) { BC.meta.save(rec.state); M.meta.v6 = { reward: rec.reward, levelUps: rec.levelUps, unlocks: rec.unlocks }; }
      } catch (e) { console.warn('v6 meta', e); }
    }
```
- `res.meta.v6` then reaches the results screen, so ui-screens.js can show "+155 gold · +78 xp" later.
- `s.cfg.armies` holds army id strings (engine.js `newMatch`: `{ p1:'tokugawa', p2:'maurya' }`).
- The heroes come from the 16 pieces that started, so a chronicle can be written for a card the player doesn't own yet. That is harmless, and it shows up once the card is owned.

### 9.4 `js/ui-screens.js`: the entry button
In `hub.mount`, after the `friend` button is built (line 282, after `friend.appendChild(h('span.btn-label.stroke', T('hub.friend')));`):
```js
    var games = ui().btn('purple', '', function () { A().go('games'); }, { class: 'mode-btn games-btn', 'data-testid': 'games' });
    games.innerHTML = '';
    games.appendChild(ui().icon('dice', 'mode-ic'));
    games.appendChild(h('span.btn-label.stroke', T('hub.games')));
```
Then change `h('div.hub-modes', tut, camp, friend))` (line 288) to `h('div.hub-modes', tut, camp, friend, games))`. The `.hub-modes` grid may need a fourth column, or a 2×2 layout on phones, in style.css.

### 9.5 `js/i18n.js`
**No edit is required.** ui-hub.js calls `BC.i18n.extend()` at load with every hub row that i18n.js doesn't already define, `hub.games` ('Games' / 'Игры') included. To centralise the strings later, paste the rows inside one more `rows([...])` block. i18n.js then wins and the self-registration skips those keys:
```js
  rows([
    ['hub.games', 'Games', 'Игры'],
    // …or the whole table: copy BC.hubStrings from js/ui-hub.js
  ]);
```

### 9.6 After integrating
- Run `node --test tests/v6-*.test.js`. Test 11 fails if a new i18n.js key collides with a hub key.
- Open `index.html#/games`.
- Fonts: the hub uses `var(--f-display)` / `var(--f-ui)` from tokens.css, so in index.html it gets Rubik and Manrope automatically.

## 10. Open design questions for the owner
1. **Locked armies**: there are 11 placeholders (rome … fiji, palette from the README) at levels 3–8. Is that the right list and order? Should some stay hidden?
2. **Super at hero L4** vs V5, where supers are on for everyone in chess. Right now L4 only reveals the super's name and line on the card. Options: keep it cosmetic (current), or gate supers by level (which breaks fairness and needs a symmetric rule for the AI).
3. **Upgrade pace**: 36 copies to L5 means about 12 legendary offers for one king, roughly two weeks of daily visits. Should it be faster? `upgradeCopies` is one array.
4. **Shop gating**: epic at L3 and legendary at L5. Should the start feel more generous (legendary offer locked but visible from day 1), or is this right?
5. **Chess deck**: should the Barracks deck **skin chess pieces** (the deck K replaces the king's portrait in a match)? The hub already treats the deck as "your lineup", and chess still uses the 16 data.js slots.
6. **Checkers opponent**: random other army now. Should it rotate, follow a ladder, or come from the campaign?
7. **Alt art**: only Ieyasu has a real alternate render. More alts need art (the `flat/` sheets are unusable).
8. **Mini-games economy**: gold only and no xp (proposed). Should there be a daily cap?

## 11. Known limits
- `hub-preview.html` loads no web fonts, by design (no network assets), so it renders in the system stack. Inside index.html it uses Rubik and Manrope.
- Checkers has no undo and no hint button, and draws by agreement are not offered.
- The coming-soon tiles are informational only.
