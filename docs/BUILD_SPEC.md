# TIMURAJI · BATTLE CHESS — BUILD SPEC v1.1 (programmer contract; audit pass)

This is the contract for the vanilla-JS build in `/home/user/task/game/`. The design authority is `docs/GDD.md`; every number below is restated from it as JS-ready literals. If you find a mismatch, fix the mismatch in both documents — never pick one silently.

All ```js data blocks in §2–§3 and §7 were concatenated and machine-checked by the judge (asset paths exist, no duplicate named faces, 25 locations = 25 `L` tiles, patrol loops adjacent, lineup squares legal, every DSL effect/condition string matches §4); `tests/data.test.js` and `tests/dsl.test.js` must repeat those checks. Blocks fenced as `text` are type shapes, not code.

**Non-negotiables**
1. Static site: `game/index.html` + CSS + classic `<script defer>` files. **No framework, no build step, no backend, no ES modules, no `fetch()` of local data, no Web Workers.** It must run from a double-clicked `file://index.html` and from GitHub Pages.
2. Engine (`js/data*.js`, `js/engine.js`, `js/cards.js`, `js/ai.js`, `js/campaign.js`) is **pure**: no DOM, no `window`, no `Date.now()` except the AI time budget (injected clock), no `Math.random()` (all randomness through `BC.rng`). Every engine file loads in Node with `require()`.
3. The UI never computes rules. It renders engine state and plays engine **events**. One `odds()` feeds the strike sheet, the AI and the tests.
4. Phone portrait 360–430 px (one thumb) **and** desktop 1440×900 (mouse + keyboard) from **one DOM**.
5. No currency purchase, no timers/energy/chests, no network calls (fonts excepted, with offline fallback).

---

## 1. Files and modules

```
game/
  index.html            single page; <link> CSS; <script defer> in the order below; hash router root
  css/
    tokens.css          all custom properties (§10.5) — the only place hex codes live
    style.css           layout grid, breakpoints, hub/setup/results/settings/codex, sheets, toasts, cards
    board.css           board, tokens, hints, stamps, die, campaign map tiles, skirmish terrain
    print.css           @media print rules page (Ink skin)
  assets/               (exists) units/ flat/ places/ ui/ ; optional fonts/ (woff2)
  js/
    util.js             UMD helper, deep clone, coord helpers (sq ↔ index, "D5" ↔ {c,r}), clamp
    rng.js              hash32, d20(seed,ply,k), mulberry32 for shuffles
    data.js             CLASSES, BANDS, TIERS, BOARDS, ARMIES, CHARACTERS, CARDS, COMMANDERS, TRAITS,
                        RENOWN, FIELD_NAMES, CHRONICLE, HINTS, TUTORIAL, CODEX (Battle Chess)
    data-campaign.js    REGION1: terrain, locations, factions, NPCs, patrols, heroes, items, intel,
                        districts, crew cards, stratagems, lineups, missions, jobs, events, endings, lines
    engine.js           board geometry, legalMoves, support, odds(), resolveAttack(), newMatch(),
                        apply(), isOver(), dusk scoring, undo guard, peril scan
    cards.js            CARD_FX (modify / outcome / after / play / aiScore), COMMANDER_FX, SKILL_FX
    ai.js               evaluate(), rookie/veteran/warlord choosers, card candidate generation
    campaign.js         newCampaign(), reachable(), planPath(), move(), resolve queue, check(),
                        DSL interpreter, act(), world(), night(), march(), finale(), skirmish bridge
    audio.js            AudioContext on first gesture, pre-rendered buffers, play(cue), haptics
    ui-app.js           router, screen mount/unmount, settings, persistence, progress (Renown/Codex/hints)
    ui-board.js         board + token render, hints, FLIP moves, pills vs arcs, threat view
    ui-input.js         pointer state machine (tap / drag / long-press) + keyboard cursor & notation
    ui-fx.js            event player: combat sequence, die SVG, stamps, shards, skip, speeds
    ui-hud.js           top bar, strips, hand, Next card, strike sheet, inspect sheet, log, toasts
    ui-screens.js       hub, setup, deck, results, codex, settings, rules page, tutorial coach
    ui-campaign.js      map, fog, sheets (peek/half/full), encounter sheet, night ledger, deploy tray
  tests/                node --test  (Node ≥ 18)
    odds.test.js combat.test.js match.test.js cards.test.js determinism.test.js
    ai.test.js campaign.test.js dsl.test.js data.test.js balance.mc.test.js
  tools/
    selfplay.js         Warlord vs Warlord contract runner (prints the P-table, exits non-zero outside bands)
    econ.js             campaign economy Monte Carlo (E-table)
```

**Load order** in `index.html` (all `defer`): `util, rng, data, data-campaign, engine, cards, ai, campaign, audio, ui-app, ui-board, ui-input, ui-fx, ui-hud, ui-screens, ui-campaign`. `ui-app.js` boots on `DOMContentLoaded`.

**UMD shell** (every JS file):
```js
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js','./rng.js','./data.js','./data-campaign.js','./engine.js','./cards.js','./ai.js','./campaign.js']
      .forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* later files */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  /* ... */
  return { /* exported names, e.g. engine: {...} */ };
});
```
Engine files export namespaces: `BC.util`, `BC.rng`, `BC.data`, `BC.region1`, `BC.engine`, `BC.cards`, `BC.ai`, `BC.campaign`. Tests do `const BC = require('../js/campaign.js')` style imports of each file (each file re-exports only its own namespace; tests merge them via a tiny `tests/load.js`).

---

## 2. Battle Chess data (`js/data.js`)

### 2.1 Classes, bands, tiers, boards
```js
const CLASSES = {
  P: { name:'Pawn',   hp:1, str:1, atk:0, grd:0, wp:1, glyph:'♟' },
  N: { name:'Knight', hp:2, str:2, atk:1, grd:0, wp:2, glyph:'♞' },
  B: { name:'Bishop', hp:2, str:1, atk:1, grd:0, wp:2, glyph:'♝', volley:true },
  R: { name:'Rook',   hp:3, str:2, atk:1, grd:1, wp:2, glyph:'♜' },
  Q: { name:'Queen',  hp:2, str:2, atk:2, grd:0, wp:3, glyph:'♛' },
  K: { name:'King',   hp:3, str:2, atk:1, grd:2, wp:0, glyph:'♚', royalArmour:true }
};
const MOD_CLAMP = 5;                 // MOD ∈ [-5, +5]
const BANDS = { riposteFace:1, cutFace:20, ichigekiFace:19, repelledMax:4, clashMin:5, clashMax:6, hitMin:7 };
const STAR_CAP = 3, FATE_CAP = 2, FATE_BONUS = 3, SPIRIT_CAP = 6, HAND_SIZE = 4, DECK_SIZE = 8;
const SUPPORT_CLAMP = 2, LEVEL_EDGE_CLAMP = 2;

const TIERS = {
  1: { support:false, forts:false, cards:false, fate:false, volley:false, duskExtras:false, traits:false, commander:false, deckbuilder:false, statuses:false },
  2: { support:true,  forts:true,  cards:true,  fate:true,  volley:true,  duskExtras:true,  traits:false, commander:false, deckbuilder:false, statuses:false },
  3: { support:true,  forts:true,  cards:true,  fate:true,  volley:true,  duskExtras:true,  traits:true,  commander:true,  deckbuilder:true,  statuses:true }
};

const BOARDS = {
  sekigahara8: { id:'sekigahara8', name:'Field of Sekigahara', size:8, date:'21 Oct 1600',
    back:'RNBQKBNR',              // P1 rank 1 a→h; P2 rank 8 uses the same string a→h
    pawnDouble:true, castling:true, forts:['c4','f4','c5','f5'], wpTarget:10, dusk:24,
    spiritStart:{ p1:1, p2:2 }, minutes:'≈ 8 min' },
  dhauli6: { id:'dhauli6', name:'Dhauli Hill', size:6, date:'c. 261 BCE',
    backP1:'RBQKNR',              // rank 1 a→f
    backP2:'RNKQBR',              // rank 6 a→f (P1 rotated 180°)
    pawnDouble:false, castling:false, forts:['b3','e4'], wpTarget:7, dusk:16,
    spiritStart:{ p1:1, p2:2 }, minutes:'≈ 4 min' },
  skirmish6: { id:'skirmish6', name:'Skirmish', size:6, custom:true, pawnDouble:false, castling:false,
    forts:[], wpTarget:null, dusk:null, roundCap:12 }   // campaign; pieces placed by lineup/deploy
};
```
Coordinates: `"e4"` ↔ index `r*N + c` with `c = file − 'a'`, `r = rank − 1` (rank 1 = P1's home, bottom of screen for P1). Board geometry is player-agnostic; the UI flips for display.

### 2.2 Armies (Battle Chess)
```js
const ARMIES = {
  tokugawa: {
    id:'tokugawa', name:'Tokugawa Shogunate', short:'Tokugawa', tag:'Lethal',
    dateLine:'Sekigahara · 21 Oct 1600', label:'The Eastern Army of the 1600 campaign',
    spiritName:'Ki', fateName:'omamori', kingTitle:'Shogun',
    colors:{ base:'#141014', base2:'#3A1A22', rim:'#B3122E', rimHi:'#E0384F', pin:'#D4AF37', ui:'#9E1027', uiText:'#FFF3E6' },
    rimShape:'tsuba8',
    pieces8:{ e1:'ieyasu', d1:'onnaMusha', b1:'iiNaomasa', g1:'hondaTadakatsu', c1:'yumiGumi', f1:'yumiGumi',
              a1:'castellanFushimi', h1:'castellanEdo', pawn:'ashigaru' },
    pieces6:{ K:'ieyasu', Q:'onnaMusha', N:'iiNaomasa', B:'yumiGumi', R:['castellanFushimi','castellanEdo'], pawn:'ashigaru' },
    starter:['katanaStrike','kachidoki','samuraiHit','teppoVolley','sekigaharaFog','fushimiLastStand','minamotoStrike','arrowStorm'],
    unlock:{ 1:['naginataSlice','hatamotoGuard'], 2:['nagashinoStakes','teaCeremony'], 3:['tsunamiBlow','koanGale'], 4:['igaShinobi'] },
    commander:'kobayakawaDefects', trait:'ichigeki', coach:'hondaMasanobu',
    battleCry:'Ei! Ei! Ō!', perilText:'Shogun in peril'
  },
  maurya: {
    id:'maurya', name:'Maurya Empire', short:'Maurya', tag:'Durable',
    dateLine:'Kalinga · c. 261 BCE', label:'The Host of Magadha',
    spiritName:'Prāṇa', fateName:'karma bead', kingTitle:'Samrāṭ',
    colors:{ base:'#F4EBD8', base2:'#FFF6E2', rim:'#F29F05', rimHi:'#FFC247', pin:'#0E7C86', pinHi:'#21A7B3', ui:'#D98A00', uiText:'#1F1408' },
    rimShape:'lotus12',
    pieces8:{ e8:'ashoka', d8:'asandhimitra', b8:'chandragupta', g8:'bindusara', c8:'dhanvin', f8:'dhanvin',
              a8:'wardenPataliputra', h8:'wardenUjjayini', pawn:'padati' },
    pieces6:{ K:'ashoka', Q:'asandhimitra', N:'chandragupta', B:'dhanvin', R:['wardenPataliputra','wardenUjjayini'], pawn:'padati' },
    starter:['chandashokaRage','royalRoad','arjunaSpirit','garudaKick','striBodyguard','dhammaShield','elephantStampede','kaliKill'],
    unlock:{ 1:['kautilyaSpies','tigerRage'], 2:['lotusBash','lionCapital'], 3:['samsaraSpin','gurusBlessing'], 4:['monsoonKalinga'] },
    commander:'dhammaVijaya', trait:'gajasena', coach:'radhagupta',
    battleCry:'Victory by dhamma, or by the sword.', perilText:'Samrāṭ in peril',
    cosmetics:{ 4:{ pawnSkin:'units/in-mace-warrior.webp' } }
  }
};
// Board orientation: in Battle Chess v1 the human's army is P1 (bottom) in vs-AI; P1/P2 order (who moves first)
// is a seeded coin flip, so "P1" in the engine means "moves first". The UI keeps the local human at the bottom.
const FIELD_NAMES = {
  tokugawa:['Yoshida Hikozaemon','Tanaka Kyūzō','Satō Gonroku','Suzuki Heihachi','Watanabe Sōemon','Itō Kanbei','Yamamoto Genta','Nakamura Tōzō'],
  maurya:['Siha','Bhadra','Nāgadatta','Vīrasena','Mitra','Kumbha','Dhanañjaya','Gopāla']
};
```
> Engine note: `newMatch(cfg)` assigns `side:'p1'|'p2'` (move order) and `bottom` (army drawn at the bottom). Geometry uses `side`: p1 pawns move toward higher ranks. If the human army is chosen to move second, the engine still uses the human as `p2` on ranks 7–8 (6×6: 5–6) and the UI flips the board 180° so the human is at the bottom.

### 2.3 Characters registry (one real named person = one render; class skins and fictional rank-and-file may repeat)
```js
const CHARACTERS = {
  // ---- Tokugawa ----
  ieyasu:          { name:'Tokugawa Ieyasu', dates:'1543–1616', kind:'named', army:'tokugawa', cls:'K',
                     token:'units/jp-shogun-ieyasu.webp', portrait:'units/jp-ieyasu-alt.webp', flat:'flat/jp-king.webp',
                     hook:'Won Sekigahara on 21 Oct 1600; shogun in 1603; died at Sunpu, 1616.',
                     facts:['Waited as a hostage and an ally for forty years before 1600.','His Eastern Army met the Western Army in the fog of 21 Oct 1600.','The Tokugawa peace lasted until 1868.'], source:'Standard histories of Sekigahara' },
  onnaMusha:       { name:'Onna-musha of the East', kind:'class', army:'tokugawa', cls:'Q', token:'units/jp-queen.webp', flat:'flat/jp-queen.webp',
                     hook:'Komatsuhime (1573–1620) shut Numata Castle on her own father-in-law when he joined the West.',
                     facts:['Komatsuhime was Honda Tadakatsu\'s daughter and Ieyasu\'s adopted daughter.','In 1600 she refused Sanada Masayuki entry to Numata.','The naginata was the onna-musha\'s classic weapon.'], source:'Sanada and Honda family records' },
  iiNaomasa:       { name:'Ii Naomasa', epithet:'the Red Devil', dates:'1561–1602', kind:'named', army:'tokugawa', cls:'N',
                     token:'units/jp-rider.webp', flat:'flat/jp-knight.webp',
                     hook:'His red-armoured unit opened the battle; he died in 1602 of a bullet wound from the Shimazu pursuit.',
                     facts:['One of the Four Heavenly Kings of the Tokugawa.','His troops wore red-lacquered armour (akazonae).','Wounded chasing Shimazu Yoshihiro at Sekigahara.'], source:'Ii family histories' },
  hondaTadakatsu:  { name:'Honda Tadakatsu', dates:'1548–1610', kind:'named', army:'tokugawa', cls:'N',
                     token:'units/jp-cavalry-shingen.webp', flat:'flat/jp-knight.webp',
                     hook:'Said to have fought 57 battles without a wound; spear Tonbokiri.',
                     facts:['One of the Four Heavenly Kings of the Tokugawa.','Tonbokiri, "dragonfly-cutter", is one of three famous spears.','Fought at Sekigahara in 1600.'], source:'Tradition; Honda family records' },
  yumiGumi:        { name:'Yumi-gumi', kind:'class', army:'tokugawa', cls:'B', token:'units/jp-archer.webp', flat:'flat/jp-bishop.webp',
                     hook:'Bow companies of the Eastern Army; their strategist Honda Masanobu marched with Hidetada and missed the battle.',
                     facts:['Honda Masanobu (1538–1616) began as Ieyasu\'s falconer.','Hattori Masanari the younger (正就), son of the famous Hanzō, led Iga men.','Archers shot from behind shields and palisades.'], source:'Tokugawa jikki' },
  castellanFushimi:{ name:'Castellan of Fushimi', kind:'class', army:'tokugawa', cls:'R', token:'units/jp-fortress-general.webp', flat:'flat/jp-rook.webp',
                     hook:'Torii Mototada held Fushimi ~11 days against ~40,000 and died there, buying Ieyasu time.',
                     facts:['Fushimi fell in early September 1600.','Torii chose to stay knowing he would die.','His blood-stained floorboards became temple ceilings.'], source:'Tradition; Fushimi siege accounts' },
  castellanEdo:    { name:'Castellan of Edo', kind:'class', army:'tokugawa', cls:'R', token:'units/jp-fortress-general.webp', flat:'flat/jp-rook.webp', mirror:true,
                     hook:'Edo, Ieyasu\'s seat since 1590, became the shogun\'s capital.', facts:['Ieyasu entered Edo in 1590.','Sakakibara Yasumasa, a Heavenly King, missed Sekigahara with Hidetada.','Edo is modern Tokyo.'], source:'Standard histories' },
  ashigaru:        { name:'Ashigaru', kind:'class', army:'tokugawa', cls:'P', token:'units/jp-ashigaru.webp', flat:'flat/jp-pawn.webp',
                     hook:'Massed pike and arquebus foot soldiers.', facts:['Ashigaru means "light feet".','Nagashino (1575) made massed arquebus fire famous.','They wore their lord\'s crest on a back banner.'], source:'Standard histories' },
  hondaMasanobu:   { name:'Honda Masanobu', dates:'1538–1616', kind:'coach', army:'tokugawa', token:'units/jp-archer.webp', hook:'Ieyasu\'s falconer turned chief strategist.' },
  // ---- Maurya ----
  ashoka:          { name:'Ashoka', epithet:'Chaṇḍāśoka, "the Fierce"', dates:'r. c. 268–232 BCE', kind:'named', army:'maurya', cls:'K',
                     token:'units/in-king.webp', portrait:'units/in-king.webp', flat:'flat/in-king.webp',
                     hook:'Rock Edict XIII: 100,000 slain and 150,000 deported in Kalinga — and his remorse.',
                     facts:['Conquered Kalinga in his 8th regnal year.','Afterwards called conquest by dhamma the only true conquest.','His edicts are carved on rocks and pillars across India.'], source:'Rock Edict XIII' },
  asandhimitra:    { name:'Asandhimitra', kind:'named', army:'maurya', cls:'Q', token:'units/in-queen.webp', flat:'flat/in-queen.webp',
                     hook:'Ashoka\'s chief queen in the Pali chronicles.', facts:['Named in the Mahāvaṃsa.','Remembered as devout and wise.','Would be the unlockable second hero of Region 2.'], source:'Mahāvaṃsa' },
  chandragupta:    { name:'Chandragupta Maurya', dates:'r. c. 322–297 BCE', kind:'named', army:'maurya', cls:'N',
                     token:'units/in-elephant.webp', flat:'flat/in-knight.webp',
                     hook:'Founder; gave Seleucus I 500 war elephants c. 303 BCE.', facts:['Founded the Maurya dynasty c. 322 BCE.','Treaty with Seleucus I c. 303 BCE.','Ashoka\'s grandfather.'], source:'Strabo; Plutarch' },
  bindusara:       { name:'Bindusara Amitraghāta', dates:'r. c. 297–273 BCE', kind:'named', army:'maurya', cls:'N',
                     token:'units/in-elephant-rider.webp', flat:'flat/in-knight.webp',
                     hook:'"Slayer of Foes"; Ashoka\'s father.', facts:['Amitraghāta means "slayer of foes".','Ruled between Chandragupta and Ashoka.','Corresponded with Antiochus I.'], source:'Athenaeus; Buddhist chronicles' },
  dhanvin:         { name:'Dhanvin', kind:'class', army:'maurya', cls:'B', token:'units/in-archer.webp', flat:'flat/in-bishop.webp',
                     hook:'Megasthenes: bows as tall as a man.', facts:['Rādhagupta was Ashoka\'s chief minister (Aśokāvadāna).','Tushaspa the Yavana governed Girnar under Ashoka.','Archers fought from elephants and on foot.'], source:'Megasthenes, Indica; Junagadh inscription' },
  wardenPataliputra:{ name:'Warden of Pataliputra', kind:'class', army:'maurya', cls:'R', token:'units/in-brute.webp', flat:'flat/in-rook.webp',
                     hook:'Pataliputra: a timber wall with 570 towers and 64 gates.', facts:['Capital of the Maurya empire.','Described by Megasthenes c. 300 BCE.','Modern Patna.'], source:'Megasthenes, Indica' },
  wardenUjjayini:  { name:'Warden of Ujjayinī', kind:'class', army:'maurya', cls:'R', token:'units/in-brute.webp', flat:'flat/in-rook.webp', mirror:true,
                     hook:'Ashoka governed Ujjain as a prince.', facts:['A western provincial capital.','On the trade road to the Arabian Sea.','Ashoka served here before his accession.'], source:'Buddhist chronicles' },
  padati:          { name:'Padāti', kind:'class', army:'maurya', cls:'P', token:'units/in-warrior.webp', flat:'flat/in-pawn.webp',
                     hook:'Mauryan infantry with broad swords and bamboo bows.', facts:['Padāti means foot soldier.','The Arthashastra ranks infantry, cavalry, chariots, elephants.','Megasthenes counted 600,000 foot.'], source:'Megasthenes; Arthashastra' },
  radhagupta:      { name:'Rādhagupta', kind:'coach', army:'maurya', token:'units/in-archer.webp', hook:'Ashoka\'s chief minister in the Aśokāvadāna.' },
  // ---- Campaign named people (Region 1) ----  (hook/facts/source feed the Codex, §2.6; fictional people say so)
  ishida:          { name:'Ishida Mitsunari', dates:'1560–1600', kind:'named', token:'units/jp-king.webp', portrait:'units/jp-king.webp',
                     hook:'Raised the Western Army; executed at Rokujō-gawara, 6 Nov 1600.',
                     facts:['One of Toyotomi Hideyoshi\'s five commissioners (go-bugyō).','Held Ōgaki Castle until the night march of 20 Oct 1600.','Captured near Furuhashi after the battle.'], source:'Standard histories of Sekigahara' },
  shimaSakon:      { name:'Shima Sakon', dates:'d. 1600?', kind:'named', token:'units/jp-dark-samurai.webp',
                     hook:'Ishida\'s first retainer; led the Western ambush at the Kuise River, 20 Oct 1600.',
                     facts:['Tradition says Ishida gave him half of his own 40,000-koku stipend.','Fell at Sekigahara facing Kuroda\'s arquebusiers; some traditions say he survived.','The Kuise River clash was a Western win on the eve of the battle.'], source:'Sekigahara accounts; tradition' },
  kobayakawa:      { name:'Kobayakawa Hideaki', dates:'1582–1602', kind:'named', token:'units/jp-young-samurai.webp',
                     hook:'Came down Mt. Matsuo at about noon on 21 Oct 1600 and broke the West.',
                     facts:['Nephew of Hideyoshi\'s wife Nene; adopted by Hideyoshi, then by Kobayakawa Takakage.','Rewarded with Okayama after the battle.','Died in 1602, aged 20, without an heir.'], source:'Standard histories of Sekigahara' },
  musashi:         { name:'Miyamoto Musashi', dates:'c. 1584–1645', kind:'named', token:'units/jp-ronin-kenshin.webp',
                     hook:'Swordsman and author of the Book of Five Rings (1645).',
                     facts:['Wrote that he won his first duel at 13, against Arima Kihei.','Tradition puts him at Sekigahara, usually on the Western side; it is not certain.','Fought the Yoshioka school in Kyoto in 1604.'], source:'Go Rin no Sho; tradition' },
  okuni:           { name:'Izumo no Okuni', dates:'c. 1571–?', kind:'named', token:'units/jp-queen.webp',
                     hook:'The shrine dancer who began kabuki in Kyoto in 1603.',
                     facts:['Said she served the Izumo shrine.','Danced in men\'s clothes on the dry bed of the Kamo river.','Nothing certain is known of her after about 1607.'], source:'Tōdaiki; tradition' },
  oshima:          { name:'Ōshima Mitsuyoshi', dates:'1508–1604', kind:'named', token:'units/jp-fortress-general.webp',
                     hook:'An archer who fought for the East at Sekigahara aged 92.',
                     facts:['Known as Kumohachi.','His age at Sekigahara comes from family tradition.','Died in 1604.'], source:'Ōshima family tradition' },
  hioki:           { name:'Hioki Sakichi', kind:'named', fictional:true, token:'units/jp-archer.webp',
                     hook:'Fictional: a bowman who walked away from Ukita Hideie\'s line at Ōgaki.',
                     facts:['Ukita Hideie led about 17,000 men, the largest Western contingent.','Desertion before a battle was common on both sides.'], source:'Fiction; Ukita contingent from standard histories' },
  tsuda:           { name:'Tsuda Hanbei', kind:'named', fictional:true, token:'units/jp-archer.webp',   // v1.1 fix: yabusame archer skin (fictional may repeat)
                     hook:'Fictional: the horse thief of Tarui.',
                     facts:['Tarui was a post station on the Nakasendō.','Both armies requisitioned post-station horses.'], source:'Fiction' },
  genba:           { name:'Tetsubō Genba', kind:'named', fictional:true, token:'units/jp-ashigaru.webp',
                     hook:'Fictional: an ex-ashigaru captain of the Gifu garrison turned bandit chief.',
                     facts:['Gifu Castle fell to the Eastern vanguard on 29 Sep 1600.','Ochimusha-gari, hunting fleeing samurai for armour and heads, followed every battle.'], source:'Fiction; Gifu from standard histories' },
  kuroda:          { name:'Kuroda Nagamasa', dates:'1568–1623', kind:'named', token:'flat/jp-knight.webp', flatToken:true,   // v1.1 fix: shogun-alt was Hiraoka's face again
                     hook:'Brokered Kobayakawa\'s defection for the East.',
                     facts:['Son of Kuroda Kanbei, who spent about a year imprisoned at Arioka Castle (1578–79).','Camped on Maruyama at Sekigahara.','Rewarded with Chikuzen (Fukuoka).'], source:'Standard histories; Kuroda family records' },
  otani:           { name:'Ōtani Yoshitsugu', dates:'d. 1600', kind:'named', token:'flat/jp-bishop.webp', flatToken:true,
                     hook:'Ishida\'s friend, nearly blind from illness; he died at Sekigahara.',
                     facts:['Commanded from a palanquin.','Took his own life when Kobayakawa\'s men broke his line.','The tea-bowl story of his friendship with Ishida is a tradition.'], source:'Standard histories; tradition' },
  hiraoka:         { name:'Hiraoka Yorikatsu', dates:'1560–1607', kind:'named', token:'flat/jp-king.webp', flatToken:true,
                     hook:'Kobayakawa\'s senior retainer and the East\'s man inside the Matsuo camp.',
                     facts:['Kept up the contact with the East before the battle.','Later a Tokugawa lord at Tokuno in Mino.'], source:'Standard histories' },
  okiku:           { name:'O-Kiku of the Crows', kind:'named', fictional:true, token:'flat/jp-pawn.webp', flatToken:true,
                     hook:'Fictional: Genba\'s scout, who finds secrets "lying on the road".', facts:['Bandit scouts sold news to both armies.'], source:'Fiction' },
  otsuru:          { name:'O-Tsuru', kind:'named', fictional:true, token:'flat/jp-queen.webp', flatToken:true,
                     hook:'Fictional: widow-owner of the Fuwa-ya inn.', facts:['Sekigahara was a post town on the Nakasendō where three roads met.'], source:'Fiction' }
};
// NEVER referenced (byte-identical duplicates): units/jp-kabuto-warlord.webp, units/jp-musashi-hideyoshi.webp, units/in-bhairav.webp,
// places/jp-castle-vector.webp, places/province-castle.webp.
```
`tests/data.test.js` asserts: no two entries with `kind ∈ {named, coach}` and `!fictional` share a `token` (real people never share a face; fictional rank-and-file such as Kanbei, Genba, Hioki and Tsuda are class skins with a name plate); every `kind:'named'` entry has `hook`, `facts` and `source`; no entry references a NEVER file; every path exists on disk.

**Default portraits** (encounter cards, §4.20 of the GDD): `DEFAULT_PORTRAIT(speaker)` = the speaker's `char` token if set; else, for an army speaker (`faction` ∈ east/west/matsuo, the Hunter by its faction, the Elite captain, the M2 runner, Itō, Okudaira, Takenaka) `units/jp-ashigaru.webp` with that faction's rim and a name plate; else (commoners: Gonbei, Yohei, Kiyonari, Sukezō, the refugees) a CSS ink-monogram disc (first kana or initial on `--paper`). Never default to `jp-rider`, `jp-cavalry-shingen` or `flat/jp-pawn` (named faces).

### 2.4 Cards (30) — records (behaviour in `cards.js`, §6.4)
`type`: `strike` (declared with an attack; `attackerCls` filter), `tactic`, `spell` (lasting `ownerNextTurn`), `rally`.
`target.kind`: `attack` · `none` · `ownPiece` · `ownNonKing` · `ownWounded` · `ownPawn` · `enemyNearOwnPawn` · `enemyNonKingWithin2` · `block2x2NearOwnBishop` (a 2×2 block with ≥1 square within Chebyshev 2 of one of your Bishops; none → card unplayable) · `twoOwnNonKingWithin3` · `upTo2Own`.
```js
const CARDS = [
 // ---------- TOKUGAWA ----------
 { id:'katanaStrike',     army:'tokugawa', name:'Katana Strike',     cost:1, type:'strike', target:{kind:'attack'},
   text:'+2 MOD.', short:'+2', art:'units/jp-young-samurai.webp', history:'Designer skill.' },
 { id:'kachidoki',        army:'tokugawa', name:'Kachidoki',         cost:1, type:'strike', target:{kind:'attack'},
   text:'If this attack destroys the defender, gain 2 Spirit.', short:'Kill: +2 Ki', art:'units/jp-ashigaru.webp', history:'The victory shout "Ei! Ei! Ō!".' },
 { id:'naginataSlice',    army:'tokugawa', name:'Naginata Slice',    cost:1, type:'strike', target:{kind:'attack'},
   text:'+1 MOD. A Clash damages only the defender.', short:'+1 · clean Clash', art:'units/jp-queen.webp', history:'The onna-musha\'s polearm.' },
 { id:'samuraiHit',       army:'tokugawa', name:'Samurai Hit',       cost:2, type:'strike', target:{kind:'attack'},
   text:'On a Hit, +1 damage.', short:'+1♥ on Hit', art:'units/jp-dark-samurai.webp', history:'Designer skill.' },
 { id:'teppoVolley',      army:'tokugawa', name:'Teppō Volley',      cost:2, type:'tactic', target:{kind:'enemyNearOwnPawn'},
   text:'Pick an enemy piece touching ≥1 of your Pawns. Roll d20 + the number of your Pawns touching it: 11+ deals 1 damage.', short:'d20+pawns ≥11: 1♥', art:'units/jp-ashigaru.webp', history:'Nagashino 1575.' },
 { id:'sekigaharaFog',    army:'tokugawa', name:'Sekigahara Fog',    cost:2, type:'spell',  target:{kind:'none'},
   text:'Until your next turn, enemy attacks against your pieces get −2 MOD.', short:'enemy −2', art:'units/jp-ronin-kenshin.webp', history:'Fog held the armies until ~8:00, 21 Oct 1600.' },
 { id:'nagashinoStakes',  army:'tokugawa', name:'Nagashino Stakes',  cost:2, type:'spell',  target:{kind:'none'},
   text:'Until your next turn, enemy Knights attacking any of your pieces get −4 MOD.', short:'enemy Knights −4', art:'units/jp-fortress-general.webp', history:'Palisades against cavalry, 1575.' },
 { id:'fushimiLastStand', army:'tokugawa', name:'Fushimi Last Stand', cost:2, type:'rally', target:{kind:'ownNonKing'},
   text:'Choose one of your non-King pieces. Until your next turn, the first time it would be destroyed it survives at 1♥.', short:'survive at 1♥', art:'units/jp-fortress-general.webp', history:'Torii Mototada at Fushimi, 1600.' },
 { id:'hatamotoGuard',    army:'tokugawa', name:'Hatamoto Guard',    cost:2, type:'rally',  target:{kind:'none'},
   text:'Your King gets +2 GRD until your next turn.', short:'King +2 GRD', art:'units/jp-dark-samurai.webp', history:'The shogun\'s bannermen.' },
 { id:'teaCeremony',      army:'tokugawa', name:'Tea Ceremony',      cost:3, type:'rally',  target:{kind:'upTo2Own'},
   text:'Heal 1♥ on up to two of your pieces.', short:'heal 1 ×2', art:'units/jp-queen.webp', history:'Chanoyu before battle.' },
 { id:'minamotoStrike',   army:'tokugawa', name:'Minamoto Strike',   cost:3, type:'strike', target:{kind:'attack'},
   text:'Ignore the defender\'s GRD, Fort and negative Support.', short:'ignore GRD/Fort', art:'units/jp-rider.webp', history:'Ichi-no-Tani, 1184.' },
 { id:'tsunamiBlow',      army:'tokugawa', name:'Tsunami Blow',      cost:3, type:'strike', target:{kind:'attack', attackerCls:['R','Q']},
   text:'Rook or Queen only. On a Hit, up to 3 other enemy pieces touching the target are pushed 1 square directly away from it; a blocked piece takes 1 damage instead.', short:'push ×3', art:'units/jp-fortress-general.webp', history:'Designer skill.' },
 { id:'koanGale',         army:'tokugawa', name:'Kōan Gale',         cost:3, type:'tactic', target:{kind:'enemyNonKingWithin2'},
   text:'Push one enemy non-King piece within 2 squares of any of your pieces up to 2 squares toward its own home rank; if blocked it stops and takes 1 damage.', short:'push 2 home', art:'units/jp-archer.webp', history:'The 1281 typhoon off Takashima, Imari Bay.' },
 { id:'igaShinobi',       army:'tokugawa', name:'Iga Shinobi',       cost:3, type:'tactic', target:{kind:'twoOwnNonKingWithin3'},
   text:'Swap two of your non-King pieces within 3 squares of each other. A pawn may not be swapped onto either back rank.', short:'swap two', art:'units/jp-ronin-kenshin.webp', history:'Hattori Hanzō guided Ieyasu through Iga, 1582.' },
 { id:'arrowStorm',       army:'tokugawa', name:'Arrow Storm',       cost:4, type:'tactic', target:{kind:'block2x2NearOwnBishop'},
   text:'Choose a 2×2 block with at least one square within 2 squares of one of your Bishops. Roll d20 for each enemy piece in it: 11+ deals 1 damage.', short:'2×2: 11+ 1♥', art:'units/jp-archer.webp', history:'Designer\'s "arrow strikes".' },
 // ---------- MAURYA ----------
 { id:'chandashokaRage',  army:'maurya', name:'Chaṇḍāśoka\'s Rage',  cost:1, type:'strike', target:{kind:'attack'},
   text:'+3 MOD. If the defender isn\'t destroyed, the attacker loses 1♥.', short:'+3 · no kill −1♥', art:'units/in-king.webp', history:'Ashoka "the Fierce".' },
 { id:'royalRoad',        army:'maurya', name:'Royal Road',          cost:1, type:'tactic', target:{kind:'ownPawn'},
   text:'One of your Pawns makes an extra non-attacking 1-square forward move now; it may not move onto the far rank.', short:'pawn +1 step', art:'units/in-warrior.webp', history:'The Uttarāpatha trunk road.' },
 { id:'kautilyaSpies',    army:'maurya', name:'Kautilya\'s Spies',   cost:1, type:'tactic', target:{kind:'none'},
   text:'End every enemy Spell effect now in play. If there was none, gain 1 Spirit.', short:'end enemy Spells', art:'units/in-archer.webp', history:'The Arthashastra\'s spy service.' },
 { id:'arjunaSpirit',     army:'maurya', name:'Arjuna Spirit',       cost:2, type:'strike', target:{kind:'attack', attackerCls:['B']},
   text:'Bishop only. Roll 2 d20 and keep the higher.', short:'2d20 best', art:'units/in-archer.webp', history:'Arjuna, archer of the Mahābhārata.' },
 { id:'garudaKick',       army:'maurya', name:'Garuda Kick',         cost:2, type:'strike', target:{kind:'attack'},
   text:'+1 MOD. A Knight attacker deals +1 damage on a Hit.', short:'+1 · Knight +1♥', art:'units/in-elephant-rider.webp', history:'Designer skill.' },
 { id:'lotusBash',        army:'maurya', name:'Lotus Bash',          cost:2, type:'strike', target:{kind:'attack', attackerCls:['R','K']},
   text:'Rook or King only. On a Hit that doesn\'t kill, push the defender 1 square directly away and Stun it.', short:'push + Stun', art:'units/in-brute.webp', history:'Designer skill.' },
 { id:'tigerRage',        army:'maurya', name:'Tiger Rage',          cost:2, type:'strike', target:{kind:'attack'},
   text:'+2 MOD for each heart the attacker is missing (max +4).', short:'+2 per lost ♥', art:'units/in-mace-warrior.webp', history:'Designer skill.' },
 { id:'samsaraSpin',      army:'maurya', name:'Samsara Spin',        cost:2, type:'strike', target:{kind:'attack'},
   text:'After the combat, if the attacker survives and didn\'t move in, move it to any empty adjacent square.', short:'hit & run', art:'units/in-spear-maiden.webp', history:'Designer skill.' },
 { id:'lionCapital',      army:'maurya', name:'Lion Capital Banner', cost:2, type:'strike', target:{kind:'attack'},
   text:'+1 MOD. On a kill, the attacker gains +1 extra ★.', short:'+1 · kill +★', art:'units/in-king.webp', history:'Sarnath Lion Capital, c. 250 BCE.' },
 { id:'striBodyguard',    army:'maurya', name:'Strī Bodyguard',      cost:2, type:'rally',  target:{kind:'none'},
   text:'Your King gets +2 GRD until your next turn and heals 1♥.', short:'King +2 GRD, heal 1', art:'units/in-spear-maiden.webp', history:'Arthashastra 1.21.' },
 { id:'dhammaShield',     army:'maurya', name:'Dhamma Shield',       cost:2, type:'spell',  target:{kind:'ownPiece'},
   text:'Choose one of your pieces. Until your next turn, attacks against it get −3 MOD.', short:'one piece: enemy −3', art:'units/in-queen.webp', history:'The edicts of non-violence.' },
 { id:'gurusBlessing',    army:'maurya', name:'Guru\'s Blessing',    cost:3, type:'rally',  target:{kind:'ownWounded'},
   text:'Heal 2♥ on one of your pieces.', short:'heal 2', art:'units/in-queen.webp', history:'Upagupta, Ashoka\'s teacher.' },
 { id:'elephantStampede', army:'maurya', name:'Elephant Stampede',   cost:3, type:'strike', target:{kind:'attack', attackerCls:['N']},
   text:'Knight only. On a Hit, up to 2 other enemy pieces touching the target (your choice) take 1 damage, no roll.', short:'splash ×2', art:'units/in-elephant.webp', history:'Megasthenes: 9,000 elephants.' },
 { id:'monsoonKalinga',   army:'maurya', name:'Monsoon of Kalinga',  cost:3, type:'spell',  target:{kind:'none'},
   text:'Until your next turn, enemy Bishops, Rooks and Queens move and attack at most 2 squares.', short:'enemy sliders ≤2', art:'units/in-warrior.webp', history:'The Daya in flood.' },
 { id:'kaliKill',         army:'maurya', name:'Kali Kill',           cost:4, type:'strike', target:{kind:'attack'},
   text:'A Hit destroys the defender outright. Against a King it deals +1 damage instead (Royal Armour applies).', short:'Hit = destroy', art:'units/in-elephant.webp', history:'Kali, destroyer of Raktabīja.' }
];
const COMMANDERS = {
  kobayakawaDefects: { army:'tokugawa', name:'Kobayakawa Defects', cost:5,
    text:'Take control of one enemy Pawn, or a Knight/Bishop with exactly 1♥, that touches one of your pieces. It keeps its hearts and stars and can\'t be your Action this turn. A Turncoat pawn can\'t promote.',
    history:'Noon, 21 Oct 1600: Kobayakawa\'s ~15,000 came down Mt. Matsuo onto Ōtani Yoshitsugu.' },
  dhammaVijaya:      { army:'maurya',   name:'Dhamma Vijaya',      cost:5,
    text:'Heal 1♥ on up to 3 of your pieces. Every enemy piece touching your King is Pacified (can\'t attack on its owner\'s next turn).',
    history:'Rock Edict XIII: conquest by dhamma is the only true conquest.' }
};
const TRAITS = {
  ichigeki: { army:'tokugawa', name:'Ichigeki', text:'A natural 19 counts as a natural 20 (Heaven\'s Cut).' },
  gajasena: { army:'maurya',   name:'Gajasena', text:'Your Knights (war elephants) have 3♥ instead of 2.' }
};
```

### 2.5 Renown, Chronicle, hints, tutorial
```js
const RENOWN = {
  win:{ rookie:30, veteran:40, warlord:60 }, loss:15, hotseatWin:20, hotseatLoss:10, legend:10, tutorial:20,
  levels:[0, 100, 250, 450, 700],          // index = level
  campaign:{ endingA:150, endingB:150, bystander:75, timuraji:25, perSilver:2, perSilverMax:40 }
};
const CHRONICLE = {   // {round},{sq},{name},{target},{army},{class}
  fieldName:  'Round {round}, {sq}: the {class} {name} earned his name.',
  legend:     'Round {round}: {name} became a Legend of the {army}.',
  cut:        'Round {round}, {sq}: {name} struck {target} with Heaven\'s Cut.',
  armour:     'Round {round}: {name} cracked {target}\'s armour at {sq}.',
  lastStand:  'Round {round}: {target} refused to fall at {sq}, as Torii did at Fushimi.',
  turncoat:   'Round {round}: a {class} turned his coat at {sq}, as men did on Mt. Matsuo.',
  regicide:   'Round {round}: {name} slew {target} at {sq}.',
  wpWin:      'Round {round}: the {army} took the War Points they needed, and the field.',
  comeback:   'From four War Points behind, the {army} came back.',
  dusk:       'Dusk fell on round {round}; the {army} held the field on points.'
};
// Results screen: pick up to 5 beats, priority regicide/wpWin/dusk (always last) > armour > legend > cut > fieldName > others; earliest first.
const HINTS = [
  { id:'firstRepel',   text:'Missed? You earned Fate: +15% on any future roll.' },
  { id:'firstWound',   text:'Rest heals 1♥ — it uses your turn.' },
  { id:'firstFort',    text:'Forts: +1 GRD now, +1 point at Dusk.' },
  { id:'firstCard',    text:'You can afford a card. One per turn, before you act.' },
  { id:'kingThreat',   text:'Your King is in peril. Threat view is on.' },
  { id:'armourCrack',  text:'The armour is gone for good. Protect the King.' },
  { id:'nearWp',       text:'Two War Points from victory.' },
  { id:'commander',    text:'5 Spirit: your Commander Power is ready.' },
  { id:'firstHeat3',   text:'A hunter is coming. Red arrows show its next step.' }
];
const TUTORIAL = {
  board:'dhauli6', tier:1, seed:1600,
  setup:{ p1:{ K:'d1', N:'e2', P:['b2','c2','d2'] }, p2:{ K:'c6', N:'e6', P:['c5','d5','e5'] } },
  cardsEnabledFromStep:'card', handAtCardStep:['katanaStrike'], spiritAtCardStep:3,
  steps:[
    { id:'banner',  line:'Two empires. Choose your banner.', wait:'chooseArmy' },
    { id:'move',    line:'Drag a soldier forward. Dots show where it can go.', wait:{ move:['c2','c3'] } },
    { id:'aiMove',  ai:{ move:['d5','d4'] } },
    { id:'attack',  line:'Every attack is a fight. Need 7 or more. Tap him.', line2:'Kill 80%. Attack!', wait:{ attack:['c3','d4'] }, forceFace:14, expectBand:'hit' },
    { id:'star',    line:'A kill earns a star. Each star adds 5%.', auto:1800 },
    { id:'aiMove2', ai:{ move:['e6','f4'] } },                 // the elephant/rider now threatens your knight on e2
    { id:'card',    line:'Spend Ki on a card. Katana Strike: +10%. Play it, then strike.',
                    wait:{ strike:'katanaStrike', attack:['e2','f4'] }, forceFace:3, expectMod:3, expectBand:'clash' }, // 75%→85%; 3+3 = 6 = Clash
    { id:'clash',   line:'Clash! Both bleed. Attacks can cost you hearts.', auto:1800 },
    { id:'king',    line:'Slay their King, or take 7 War Points, to win.', auto:2000 },
    { id:'free',    line:'You command now. Undo is free until a die is rolled.', end:true }   // AI = Rookie from here
  ]
};
```
A Maurya player gets `TUTORIAL.byArmy.maurya` (v1.1 fix — a Maurya player was handed Katana Strike, a Tokugawa card): hand `['garudaKick']`, card step line "Spend Prāṇa on a card. Garuḍa Kick: +5%. Play it, then strike.", `forceFace:4`, `expectMod:2` (4 + 2 = 6 = Clash), 75%→80%. `tutorialFor(army)` returns the merged script. Forced faces are sent with `scripted:true`, so the engine does not label them "table dice".
Every scripted move is validated by `tests/match.test.js` (`legalMoves()` must contain it at that step); the forced faces must produce the stated band.

### 2.6 Codex categories
Codex entries are generated from data: every `CHARACTERS` entry with `hook` (16 Battle Chess + 2 coaches + campaign people), every card (30), both battle pages (`battle-sekigahara`: "21 Oct 1600 · fog until ~8:00 · ~160,000 men · Kobayakawa's noon defection", `battle-kalinga`: "c. 261 BCE · Rock Edict XIII · Dhauli edicts"), every Region 1 location (25, text = `sentence`), campaign endings (3) and the Timuraji. Unlock rules in GDD §5.

---

## 3. Campaign data (`js/data-campaign.js`, namespace `BC.region1`)

### 3.1 Map
```js
const REGION1 = {
  id:'sekigahara1600', name:'Five Days to Sekigahara', cols:8, rows:10,
  // rows 1..10 top→bottom; columns A..H. L = location (see LOCATIONS); R road; P paddy; F forest; M mountain; W river
  terrain:[
    'M L M L F F M M',   // 1
    'M F L R F L F M',   // 2
    'F L P L L P P F',   // 3
    'F P L P P L P L',   // 4
    'L L R L R L R R',   // 5
    'F L L P P L F W',   // 6
    'L P P L P F L W',   // 7
    'M L M P P F L W',   // 8
    'M M L R P P W L',   // 9
    'M F F L P F W W'    // 10
  ],
  stepCost:{ R:1, P:1, L:1, F:2, M:2, W:Infinity }, roadLike:['R','L'],
  heroSteps:2, roadBonus:1, horseBonus:1, maxSteps:4, maxStepsFord:5,   // fordStep perk: +1 (cap 5) on a turn whose path crosses G8 with G8 owned
  start:{ pos:'D5', day:1, hour:0 }, revealedAtStart:['D5','C4','C5','C6','D4','D6','E4','E5','E6'],
  hours:['Hare','Dragon','Snake','Horse','Sheep','Monkey','Rooster','Dog'],
  turnsPerDay:{ 1:8, 2:8, 3:8, 4:8, 5:3 }, marchTurns:3,
  sanctuaries:['F6','D7'], hideouts:['F2','D7'], exits:['A5','D1','D10'], checkpoints:['B5','D1'],
  hq:{ east:'H4', west:{ 1:'H9', 2:'H9', 3:'H9', 4:'H9', 5:'B3' }, matsuo:'B8', bandit:'B1' },
  battleLine:['C4','D4','E4','C5','E5','C6','D6','E6'],
  sentries:['C8','B9'], sentryGuards:'B8',
  patrols:{
    aoi1:     { faction:'east', loop:['H5','G5','F5','E5','D5','E5','F5','G5'], fromDay:1, lineup:'aoiPatrol' },
    aoi2:     { faction:'east', loop:['D3','D4','E4','F4','E4','D4'],          fromDay:2, lineup:'aoiPatrol' },
    daiichi1: { faction:'west', loop:['B5','C5','D5','C4','B4'],               fromDay:1, lineup:'daiichiPatrol' },
    daiichi2: { faction:'west', loop:['G8','F9','E9','D9','E9','F9'],          fromDay:1, lineup:'daiichiPatrol' }
  },
  markersDay1:['E4','B7','F3','D9'],
  weather:{ 4:{ rain:true, sneak:+1, openCheck:-1 }, 5:{ fogHours:[0,1], sneak:+3, investigate:-2 } }
};
```
`tests/campaign.test.js` asserts: 25 `L` tiles, each has a `LOCATIONS` entry; H9's only passable neighbour is G8; every patrol loop step is adjacent (Chebyshev 1) and passable.

### 3.2 Locations (25)
`kind`: `location` · `district` · `sanctuary` · `hq` · `exit` · `checkpoint`. `services` use the option DSL (§4). `icon` is an emoji fallback; `art` an asset path where one fits. (v1.1 fix) The UI never renders the emoji: `BC.board.placeGlyph(icon)` draws the matching ink glyph (`#p-*` in the index.html sprite). Flat renders are keyed by the `#key-paper` SVG filter (their checkerboard backdrop is baked in).
```js
const LOCATIONS = {
  B1:{ name:'Ibuki Nobushi Den', owner:'bandit', kind:'hq', icon:'⛺', art:'places/castle-icon.webp',
       sentence:'Tetsubō Genba\'s men sleep in the mugwort caves above the tree line under a stolen Oda banner, counting other people\'s armour.',
       onEnter:[{ when:['!flag:denBeaten'], encounter:'denBoss' }] },
  D1:{ name:'North Gate (Hokkoku Kaidō)', owner:'west', kind:'exit', checkpoint:true, icon:'⇧',
       sentence:'A Western toll-post on the road to Ōmi, where rice carts heading for Ishida\'s men are weighed and taxed twice.' },
  C2:{ name:'Mogusa Herb Terraces', owner:'neutral', kind:'district', icon:'🌿',
       sentence:'Ibuki\'s mountain ascetics dry mugwort on bamboo frames and sell moxa that the whole Nakasendō swears by.',
       services:[ { verb:'buy', label:'Moxa', price:2, ok:['item:moxa'] },
                  { verb:'buy', label:'Ibuki Fog charm', price:4, oncePerDay:true, ok:['strat:ibukiFog'] },
                  { verb:'investigate', label:'Forage moxa', dc:10, stat:'eye', when:['job:J1=active'], ok:['item:moxa'] } ] },
  F2:{ name:'Charcoal-Burners\' Huts', owner:'neutral', kind:'district', hideout:true, icon:'🔥',
       sentence:'Three kilns smoke day and night in a clearing; nobody counts how many people sleep in the third hut.',
       services:[ { verb:'buy', label:'Hire a guide (forest costs 1 next turn)', price:1, ok:['guide'] },
                  { verb:'bribe', label:'Buy the kilns', price:4, when:['!owned:F2','day<=2'], ok:['district:F2'] },
                  { verb:'fight', label:'Drive out the squatters', when:['!owned:F2','day>=3'], fight:{ lineup:'charcoalSquatters', win:['district:F2'] } } ] },
  B3:{ name:'Mt. Sasao Palisade', owner:'west', kind:'hq', icon:'🏯',
       sentence:'Shima Sakon\'s double palisade of chestnut stakes, with Ishida\'s banner 大一大万大吉 ("one for all, all for one") over the gate.' },
  D3:{ name:'Maruyama Signal Hill', owner:'east', kind:'location', icon:'🏯',
       sentence:'Kuroda Nagamasa\'s camp on a bald knoll, dry pine stacked beside a beacon pit for the signal that will start the battle.',
       services:[ { verb:'buy', label:'Arquebus shot', price:1, when:['has:arquebus'], ok:['item:shot'] } ] },
  E3:{ name:'Kunitomo Gun-Peddlers', owner:'neutral', kind:'district', icon:'🔫',
       sentence:'Two Ōmi gunsmiths have parked twenty wrapped tanegashima in an ox-cart and are selling to whichever army pays first.',
       services:[ { verb:'buy', label:'Arquebus', price:8, priceOwned:4, when:['!has:arquebus'], ok:['item:arquebus'] },
                  { verb:'bribe', label:'Pay the gunsmiths a retainer', price:5, when:['!owned:E3'], ok:['district:E3'] } ] },
  C4:{ name:'Shimazu Camp', owner:'west', kind:'location', aloof:true, icon:'⛺', disabledVerbs:['steal','intimidate','fight'],   // Talk and Investigate only
       sentence:'1,500 Satsuma men in black lacquer refuse to share a fire with anyone; they say Ishida left them behind at Sunomata and brushed off their lord\'s night-attack plan at Ōgaki.',
       services:[ { verb:'investigate', label:'Watch the Satsuma fires', dc:12, stat:'eye', oncePerDay:true, ok:['intel:shimazu'] } ] },
  F4:{ name:'Momokubari "Peach" Hill', owner:'neutral', ownerFromDay5:'east', kind:'location', icon:'🍑',   // Day 5: Ieyasu's battle camp (NPCS.ieyasu)
       sentence:'A hilltop shrine where, legend says, Prince Ōama handed peaches to his soldiers in 672 before winning the Jinshin War; peach stones still crunch underfoot.',
       services:[ { verb:'investigate', label:'Read the peach omen', dc:12, stat:'eye', when:['day<=4','!flag:peach'], ok:['insp+1','flag:peach'], crit:['strat:peach','insp+1','flag:peach'] } ] },
  H4:{ name:'Okayama Hill, Akasaka', owner:'east', kind:'hq', icon:'🏯',
       sentence:'A low hill bristling with hollyhock-crest banners, where Ii Naomasa\'s Red Devils polish their scarlet armour and wait for their master.' },
  A5:{ name:'West Gate (Nakasendō to Ōmi)', owner:'neutral', kind:'exit', icon:'⇦',
       sentence:'Beyond the cedar arch the road climbs to Ōmi; refugees with roof beams on their backs walk out faster than soldiers walk in.',
       services:[ { verb:'rest', label:'Refugee fire (heal 1 Wound)', price:0, oncePerDay:true, ok:['wound+1'] } ] },
  B5:{ name:'Fuwa Barrier Ruins', owner:'west', kind:'checkpoint', checkpoint:true, icon:'🚧',
       sentence:'The stone footings of the 673 CE Fuwa checkpoint, now a Western roadblock where a bored sergeant checks passes by holding them upside down.',
       services:[ { verb:'investigate', label:'Search the old footings', dc:15, stat:'eye', when:['day>=3','!flag:timuraji'], ok:['relic'] } ] },
  D5:{ name:'Sekigahara Post Town', owner:'contested', kind:'district', districtName:'Fuwa-ya Inn', icon:'🍶',
       sentence:'Forty houses where three roads meet; every inn room has a different army\'s spy in it and the same fleas.',
       services:[ { verb:'rest', label:'Rest at the Fuwa-ya (heal all)', price:2, priceOwned:1, ok:['wound=max','endTurn'] },
                  { verb:'investigate', label:'Rumours', dc:8, stat:'eye', price:1, freeIfOwned:true, perDay:2, retryOnFail:true, ok:['rumour'] },   // a failed rumour roll does not block the second
                  { verb:'buy', label:'Change clothes', price:2, ok:['heat-1'] },
                  { verb:'buy', label:'Sake', price:1, ok:['item:sake'] },
                  { verb:'buy', label:'Moxa', price:3, ok:['item:moxa'] },
                  { verb:'buy', label:'Smoke ball', price:2, ok:['item:smoke'] },
                  { verb:'buy', label:'Straw hat & haori', price:2, ok:['item:hat'] },
                  { verb:'buy', label:'Forged travel pass', price:3, ok:['item:pass'] },
                  { verb:'buy', label:'Horse', price:6, when:['!has:horse'], ok:['item:horse'] },
                  { verb:'recruit', label:'Hire an Ashigaru', price:2, when:['crewCount<7'], ok:['crew:ashigaru@1'] } ] },
  F5:{ name:'Tarui Post Station', owner:'neutral', kind:'district', icon:'🐴',
       sentence:'The Nakasendō\'s busiest station, its stables full of requisitioned horses and its headman taking bribes from both armies in alternate weeks.',
       services:[ { verb:'recruit', label:'Hire an Ashigaru', price:2, priceOwned:1, when:['crewCount<7'], ok:['crew:ashigaru@1'] },
                  { verb:'recruit', label:'Hire a rider', price:5, oncePerDay:'hire', when:['crewCount<7'], ok:['crew:hiredRider@1'] },
                  { verb:'recruit', label:'Hire an archer', price:5, oncePerDay:'hire', when:['crewCount<7'], ok:['crew:hiredArcher@1'] },
                  { verb:'steal', label:'Steal a horse', dc:13, stat:'shadow', when:['!has:horse'], ok:['item:horse','heat+1'], fail:['heat+1','east-1'] },
                  { verb:'talk', label:'Headman Gonbei: sell me the station', dc:14, stat:'tongue', when:['!owned:F5'], ok:['district:F5'] },
                  { verb:'bribe', label:'Bribe Gonbei for the station', price:6, when:['!owned:F5'], ok:['district:F5'] } ],
       onEnter:[{ when:['east>=2','!owned:F5'], effects:['district:F5'] }] },
  B6:{ name:'Ōtani\'s Earthworks', owner:'west', kind:'location', icon:'⛏',
       sentence:'Ōtani Yoshitsugu, hooded and nearly blind, has his men dig trenches facing south, toward his own ally on Mt. Matsuo.' },
  C6:{ name:'Kozeki Village', owner:'neutral', kind:'district', icon:'🌾',
       sentence:'Headman Yohei\'s hamlet, its rice half-cut, the other half flattened by the hooves of men who will not pay for it.',
       services:[ { verb:'talk', label:'Headman Yohei: let me protect you', dc:13, stat:'tongue', when:['!owned:C6'], ok:['district:C6'] },
                  { verb:'bribe', label:'Pay Yohei\'s rice debt', price:4, when:['!owned:C6'], ok:['district:C6'] } ] },
  F6:{ name:'Nangū Taisha Shrine', owner:'neutral', kind:'sanctuary', icon:'⛩',
       sentence:'Mino\'s first shrine, red-lacquered at the foot of Mt. Nangū; its priests sell blessings to both armies and bury the dead of both.',
       services:[ { verb:'rest', label:'Pray (heal all)', price:3, freeOncePerRegion:true, ok:['wound=max','endTurn'] },
                  { verb:'buy', label:'Nangū Blessing', price:3, ok:['strat:nanguBlessing'] } ] },
  A7:{ name:'Yamanaka Village', owner:'neutral', kind:'district', icon:'🌾',
       sentence:'A ridge hamlet of twelve households pressed between Ōtani\'s trenches and Kobayakawa\'s mountain, where the women have already buried the family silver.',
       services:[ { verb:'talk', label:'Ask the women for the ridge path', dc:12, stat:'tongue', when:['!owned:A7'], ok:['district:A7'] } ] },
  D7:{ name:'Enkō-ji Ruins', owner:'neutral', kind:'sanctuary', hideout:true, icon:'🏚',
       sentence:'A Jōdo temple burned in the 1570s; its roofless hall shelters deserters who pray in whispers and sleep in shifts.' },
  G7:{ name:'Mt. Nangū', owner:'west', kind:'location', aloof:true, icon:'⛰', disabledVerbs:['steal','intimidate','fight','bribe'],
       sentence:'Mōri Hidemoto\'s 15,000 men sit on the mountain with their spears grounded, because Kikkawa Hiroie stands between them and the war.',
       services:[ { verb:'investigate', label:'Watch Kikkawa\'s messengers', dc:15, stat:'eye', when:['!intel:kikkawa'], ok:['intel:kikkawa'] } ] },
  B8:{ name:'Mt. Matsuo Fort', owner:'west', ownerFromDay3:'matsuo', kind:'hq', icon:'🏯', guardedBySentries:true,
       sentence:'The best-sited fort in the valley, built by the West for its own reserve and now full of an 18-year-old lord\'s 15,000 men and his indecision.' },
  C9:{ name:'Hiraoka\'s Camp', owner:'matsuo', kind:'location', icon:'⛺',
       sentence:'Hiraoka Yorikatsu\'s outer camp at the foot of Matsuo, where he does Kobayakawa\'s sums, writes Kobayakawa\'s letters and drinks Kobayakawa\'s sake.',
       services:[ { verb:'talk', label:'Ask Hiraoka for an audience', dc:12, stat:'tongue', faction:'matsuo', when:['!intel:audience'],
                    mods:[{ when:['intel:letterKuroda'], v:-2 }, { when:['intel:letterSakon','!intel:letterKuroda'], v:2 }], ok:['intel:audience'] },
                  { verb:'bribe', label:'Grease Hiraoka\'s abacus', price:3, when:['!intel:audience'], ok:['intel:audience'] },
                  { verb:'investigate', label:'Study the sentry rota', dc:14, stat:'eye', when:['!intel:rota'], ok:['intel:rota'] } ] },
  G8:{ name:'Kuise Ford', owner:'neutral', kind:'district', icon:'⛵',
       sentence:'Waist-deep water over gravel, with a ferryman named Sukezō who charges 1 mon to the living and nothing to the drowned.' },
  H9:{ name:'Ōgaki Castle', owner:'west', kind:'hq', icon:'🏯', art:'places/jp-castle-icon.webp',
       sentence:'Ishida Mitsunari\'s borrowed castle: a moat, a tower and a war council arguing in a room too small for it.' },
  D10:{ name:'South Gate (Makita road to Ise)', owner:'neutral', kind:'exit', icon:'⇩',
       sentence:'A narrow track south over the hills to Ise; on 21 October 1600 the Shimazu will cut their way down it.' }
};
```
Talk/Bribe `mods.v` are **DC deltas** (positive = harder). Checkpoint tiles (B5, D1) and exits add generated services: checkpoint pass (`when:['west>=1']` sure / forged pass at Heat ≤ 2 / toll 2, 3 at Heat ≥ 2 / Sneak DC 14 `army:true`) and "Leave the board (2 turns, Heat 0)".

### 3.3 Factions, NPCs, heroes, items, intel, districts
```js
const FACTIONS = {
  east:   { name:'East (Tokugawa coalition)', rim:'#D4A017', crest:'aoi',     hq:'H4', standing:true },
  west:   { name:'West (Ishida\'s coalition)', rim:'#2F6FD6', crest:'dai',     hq:'H9', standing:true },
  matsuo: { name:'Matsuo (Kobayakawa)',        rim:'#8E44AD', crest:'chevron', hq:'B8', standing:true },
  bandit: { name:'Ibuki Nobushi',              rim:'#5A7D5A', crest:'clubs',   hq:'B1', standing:false, hostile:true }
};
const NPCS = {
  otsuru:   { name:'O-Tsuru', role:'widow-owner of the Fuwa-ya', at:'D5', char:'otsuru', tic:'counts cups' },
  kuroda:   { name:'Kuroda Nagamasa', role:'Eastern commander, defection broker', at:'D3', faction:'east', char:'kuroda', tic:'his father' },
  ii:       { name:'Ii Naomasa', role:'the Red Devil', at:'H4', faction:'east', char:'iiNaomasa', tic:'never sits' },
  ieyasu:   { name:'Tokugawa Ieyasu', at:{ 4:'H4', 5:'F4' }, fromDay:4, fromHour:3, faction:'east', char:'ieyasu', tic:'patience' },
  takenaka: { name:'Takenaka Shigekado', role:'lord of Bodaiyama, camped with Kuroda (his quartermaster sells shot)', at:'D3', faction:'east' },
  sakon:    { name:'Shima Sakon', role:'Ishida\'s first retainer', at:'B3', faction:'west', char:'shimaSakon', tic:'weighs everything' },
  ishida:   { name:'Ishida Mitsunari', at:{ 1:'H9',2:'H9',3:'H9',4:'H9',5:'B3' }, faction:'west', char:'ishida', tic:'corrects numbers' },
  otani:    { name:'Ōtani Yoshitsugu', at:'B6', faction:'west', char:'otani', tic:'cannot see you' },
  ito:      { name:'Itō Morimasa', role:'Western castellan of Matsuo', at:'B8', untilDay:3, faction:'west' },
  hideaki:  { name:'Kobayakawa Hideaki', at:'B8', fromDay:3, faction:'matsuo', char:'kobayakawa', tic:'interrupts himself' },
  hiraoka:  { name:'Hiraoka Yorikatsu', at:'C9', faction:'matsuo', char:'hiraoka', tic:'abacus' },
  genba:    { name:'Tetsubō Genba', at:'B1', faction:'bandit', char:'genba', tic:'ledger' },
  okiku:    { name:'O-Kiku of the Crows', at:'B1', faction:'bandit', char:'okiku' },
  gonbei:   { name:'Headman Gonbei', at:'F5' },
  yohei:    { name:'Headman Yohei', at:'C6' },
  kiyonari: { name:'Priest Kiyonari', at:'F6' },
  sukezo:   { name:'Sukezō the ferryman', at:'G8' },
  refugees: { name:'Enkō-ji refugees', at:'D7' },
  oshima:   { name:'Ōshima Mitsuyoshi', at:'H4', char:'oshima', tic:'dates' }
};
const HEROES = {
  musashi: { name:'Miyamoto Musashi', char:'musashi', stats:{ steel:3, shadow:1, tongue:-1, eye:2 }, wounds:4, silver:5, insp:1,
             standing:{ west:1 }, mapSkill:'iDoNotBargain', skirmishSkill:'niten', recruitJob:'J7', recruitAt:'A7' },
  okuni:   { name:'Izumo no Okuni', char:'okuni', stats:{ steel:0, shadow:2, tongue:3, eye:0 }, wounds:3, silver:8, insp:2,
             standing:{}, mapSkill:'wholeRoomWatches', skirmishSkill:'kabukiSwap', recruitJob:'J7', recruitAt:'F5' }
};
const INSP_MAX = 3, STAT_MAX = 5, INVENTORY_SLOTS = 6, CREW_MAX = 7, STRAT_MAX = 2;
const ITEMS = {
  moxa:     { name:'Moxa bundle', slot:true, use:['wound+1'], useOutsideSkirmish:true, consumed:true },
  sake:     { name:'Sake jar', slot:true, checkBonus:{ verb:'talk', v:2, npcs:['ashigaru','villager','ferryman'] }, consumed:true },
  hat:      { name:'Straw hat & patched haori', slot:true, use:['heat-1'], consumed:true },
  smoke:    { name:'Smoke ball', slot:true, autoFlee:true, consumed:true },
  pass:     { name:'Forged travel pass', slot:true, autoPass:{ maxHeat:2 }, consumed:true },
  horse:    { name:'Horse', slot:true, stepBonus:1, lostOnFall:true },
  arquebus: { name:'Arquebus', slot:true, checkBonus:{ verb:'intimidate', v:2 }, skirmishShot:{ range:3, mod:2, noCounter:true }, shots:1 },
  shot:     { name:'Arquebus shot', slot:false, addsShot:1 }
};
const INTEL = {
  terms:       { name:'Terms on the table', text:'+2 to the Tent Check.' },
  kikkawa:     { name:'Kikkawa\'s pact', text:'+1 to the Tent Check for the East.' },
  shimazu:     { name:'Shimazu will not march', text:'+1 TONGUE vs West NPCs for the rest of the Day.', expires:'endOfDay' },
  rota:        { name:'Matsuo sentry rota', text:'Sneak DC −3 at B8; show it to walk past the sentries.' },
  audience:    { name:'Audience pass', text:'Enter Mt. Matsuo Fort without a sentry check.' },
  letterKuroda:{ name:'Kuroda\'s letter', text:'"Two provinces in the Kamigata."' },
  letterSakon: { name:'Sakon\'s letter', text:'The regency until Hideyori turns fifteen.' },
  pine:        { name:'Dry-pine bundle', text:'For Maruyama\'s beacon.' },
  tsuda:       { name:'Tsuda Hanbei found', text:'The horse thief is hiding in the third hut.' }
};
const DISTRICTS = [   // index + 1 = d8 raid roll
  { tile:'D5', name:'Fuwa-ya Inn',          income:2, perk:'rumoursFree,rest1' },
  { tile:'C6', name:'Kozeki Village',        income:1, perk:'upkeep-1' },
  { tile:'C2', name:'Mogusa Terraces',       income:1, perk:'freeMoxa' },
  { tile:'F2', name:'Charcoal Huts',         income:1, perk:'guideFree' },
  { tile:'F5', name:'Tarui Post Station',    income:3, perk:'ashigaru1' },
  { tile:'G8', name:'Kuise Ford',            income:2, perk:'fordStep' },
  { tile:'E3', name:'Kunitomo Gun-Peddlers', income:0, perk:'arquebus4' },
  { tile:'A7', name:'Yamanaka Village',      income:1, perk:'matsuoPath' }
];
const RAID = { retakeBribe:3, retakeLineup:'banditGang', freshImmune:true };
const UPKEEP_PER_2_CREW = 1;
```

### 3.4 Crew cards, levels, stratagems, skills
```js
const CREW = {
  ashigaru:     { name:'Ashigaru', cls:'P', rarity:'common', char:'ashigaru', skill:'sutemi', max:5 },
  kanbei:       { name:'Ashigaru "Kanbei the Ear"', cls:'P', rarity:'rare', char:'ashigaru', fieldName:'Kanbei the Ear', skill:'sutemi', mapPerk:'banditTrails' },
  hiredRider:   { name:'Hired rider', cls:'N', rarity:'common', skin:'units/jp-cavalry-shingen.webp', skill:null },
  hiredArcher:  { name:'Hired archer', cls:'B', rarity:'common', skin:'units/jp-archer.webp', skill:null },
  hioki:        { name:'Hioki Sakichi', cls:'B', rarity:'rare', char:'hioki', skill:'longShaft' },
  tsuda:        { name:'Tsuda Hanbei', cls:'N', rarity:'rare', char:'tsuda', skill:'yabusame' },
  oshima:       { name:'Ōshima Mitsuyoshi "Kumohachi"', cls:'R', rarity:'epic', char:'oshima', skill:'ninetyWinters' },
  okuniCrew:    { name:'Izumo no Okuni', cls:'Q', rarity:'legendary', char:'okuni', skill:'kabukiSwap' },
  musashiCrew:  { name:'Miyamoto Musashi', cls:'Q', rarity:'legendary', char:'musashi', skill:'niten' },
  violetPawn:   { name:'Kobayakawa ashigaru', cls:'P', rarity:'loan', skin:'units/jp-ashigaru.webp', rim:'#8E44AD', finaleOnly:true }
};
const LEVELS = { 2:{ xp:2, silver:2 }, 3:{ xp:4, silver:3, skill:true }, 4:{ xp:6, silver:4, hp:1 }, 5:{ xp:8, silver:5, skillUp:true, goldRim:true } };
const STRATAGEMS = {
  ibukiFog:      { name:'Ibuki Fog', text:'For the opponent\'s next 2 turns, enemy pieces may only attack adjacent squares.' },
  nanguBlessing: { name:'Nangū Blessing', text:'Heal all your pieces fully.' },
  signalSmoke:   { name:'Maruyama Signal Smoke', text:'This turn your action is two moves with one piece; at most one may be an attack.' },
  kunitomoVolley:{ name:'Kunitomo Volley', text:'Choose a row: up to 4 enemy pieces in it each take 1 damage on d20 11+.' },
  turncoat:      { name:'Turncoat\'s Letter', text:'One enemy pawn adjacent to your pieces joins you if d20 + TONGUE ≥ 14.' },
  peach:         { name:'Peach of Momokubari', text:'Your next attack this skirmish rolls 2 d20 and keeps the higher.' }
};
const SKILLS = {   // behaviour in cards.js SKILL_FX; uses = per skirmish (L5 doubles where noted)
  sutemi:        { name:'Sutemi', uses:1, l5:'uses2', text:'This pawn\'s attack gets +3 MOD; if it doesn\'t destroy the target, the pawn is removed (counts as captured).' },
  banditTrails:  { name:'Bandit Trails', map:true, text:'Road events 1 and 3 become "nothing happens".' },
  longShaft:     { name:'Long Shaft', uses:Infinity, l5:'range3', text:'May attack an enemy exactly 2 squares away orthogonally over an empty square, as a Volley.' },
  yabusame:      { name:'Yabusame', uses:Infinity, l5:'move2', text:'After an attack, if he survives and didn\'t move in, he may move 1 square.' },
  ninetyWinters: { name:'Ninety Winters', uses:1, l5:'uses2', text:'The first Hit or Clash against him becomes Repelled.' },
  kabukiSwap:    { name:'Kabuki Swap', uses:1, l5:'uses2', text:'As the action, swap places with any friendly piece within 2 squares.' },
  niten:         { name:'Niten', uses:1, l5:'uses2', text:'After destroying a piece, attack again immediately.' },
  palanquin:     { name:'Palanquin', text:'Never moves; attacks without moving in.' },
  ironClub:      { name:'Iron Club', text:'When he destroys a piece, each enemy adjacent to his square takes 1 damage on d20 11+.' }
};
const HERO_LEVEL = steel => 1 + Math.floor(steel / 2);       // Musashi 2, Okuni 1
```

### 3.5 Skirmish lineups (6×6; P2 = enemy on ranks 4–6)
`enemy[]` entries: `{cls, lvl, sq, leader?, char?, skin?, skills?, name?}`. Default skins by class: P `units/jp-ashigaru.webp`, N `units/jp-cavalry-shingen.webp`, B `units/jp-archer.webp`, R `units/jp-fortress-general.webp`. `scale:true` = +1 level on Days 4–5. `cap` = round cap. `terrain` squares: `forest`, `palisade`, `water`, `ford`.
```js
const LINEUPS = {
  aoiPatrol:     { faction:'east', scale:true, cap:12, enemy:[ {cls:'P',lvl:2,sq:'c5',leader:true,name:'Aoi sergeant'}, {cls:'P',lvl:1,sq:'b5'}, {cls:'P',lvl:1,sq:'d5'}, {cls:'N',lvl:1,sq:'e6'} ],
                   spoils:['silver+3','chestOn6'] },
  daiichiPatrol: { faction:'west', scale:true, cap:12, enemy:[ {cls:'P',lvl:2,sq:'d5',leader:true,name:'Daiichi sergeant'}, {cls:'P',lvl:1,sq:'c5'}, {cls:'P',lvl:1,sq:'e5'}, {cls:'B',lvl:1,sq:'c6'} ],
                   spoils:['silver+3'] },
  banditGang:    { faction:'bandit', scale:true, cap:12, terrain:{ forest:['b4','e3'] },
                   enemy:[ {cls:'P',lvl:2,sq:'c6',leader:true,name:'Bandit boss'}, {cls:'P',lvl:1,sq:'b5'}, {cls:'P',lvl:1,sq:'c5'}, {cls:'P',lvl:1,sq:'d5'} ],
                   spoils:['silver+2','itemRollBandit'] },
  banditToll:    { faction:'bandit', scale:false, cap:12, enemy:[ {cls:'P',lvl:1,sq:'c5',leader:true}, {cls:'P',lvl:1,sq:'d5'} ], spoils:['silver+1'] },
  m1Kanbei:      { faction:'bandit', scale:false, cap:12, enemy:[ {cls:'P',lvl:2,sq:'d5',leader:true,name:'Kanbei the Ear'}, {cls:'P',lvl:1,sq:'c5'}, {cls:'P',lvl:1,sq:'e5'} ],
                   spoils:[], coachIfNoMatch:true },
  charcoalSquatters:{ faction:'bandit', scale:false, cap:12, terrain:{ forest:['a4','f4'] },
                   enemy:[ {cls:'P',lvl:1,sq:'d6',leader:true}, {cls:'P',lvl:1,sq:'c5'}, {cls:'P',lvl:1,sq:'e5'} ], spoils:[] },
  matsuoSentries:{ faction:'matsuo', scale:false, cap:12, terrain:{ palisade:['c6'] },
                   enemy:[ {cls:'R',lvl:2,sq:'c6',leader:true,rim:'#8E44AD'}, {cls:'P',lvl:1,sq:'b5'}, {cls:'P',lvl:1,sq:'c5'}, {cls:'P',lvl:1,sq:'d5'} ],
                   spoils:['matsuo-1','scale-1'] },
  hunter:        { faction:'byHunter', scale:false, cap:12, levelFrom:'heat-1',
                   enemy:[ {cls:'N',lvl:'H',sq:'d6',leader:true}, {cls:'P',lvl:'H',sq:'c5'}, {cls:'P',lvl:'H',sq:'d5'}, {cls:'P',lvl:'H',sq:'e5'} ],
                   spoils:['silver+2','heat+1'] },
  eliteSquad:    { faction:'byHunter', scale:false, cap:12, ambush:true,
                   enemy:[ {cls:'R',lvl:4,sq:'d6',leader:true,name:'Elite captain'}, {cls:'N',lvl:3,sq:'b6'}, {cls:'N',lvl:3,sq:'e6'}, {cls:'P',lvl:3,sq:'c4'}, {cls:'P',lvl:3,sq:'d4'}, {cls:'P',lvl:3,sq:'e4'} ],
                   spoils:['silver+6','heat=3'] },
  otaniPicket:   { faction:'west', scale:false, cap:12, terrain:{ forest:['c4'] },
                   enemy:[ {cls:'P',lvl:2,sq:'d5',leader:true}, {cls:'P',lvl:2,sq:'b5'}, {cls:'P',lvl:2,sq:'c5'}, {cls:'P',lvl:2,sq:'e5'} ], spoils:[] },
  denBoss:       { faction:'bandit', scale:false, cap:12, terrain:{ forest:['b4','d3','e4'] },
                   enemy:[ {cls:'R',lvl:4,sq:'d6',leader:true,char:'genba',skills:['ironClub']}, {cls:'B',lvl:2,sq:'c6',char:'okiku'},
                           {cls:'P',lvl:2,sq:'b5'}, {cls:'P',lvl:2,sq:'c5'}, {cls:'P',lvl:2,sq:'d5'}, {cls:'P',lvl:2,sq:'e5'} ],
                   spoils:['silver+10','flag:denBeaten'] },
  battleLineEast:{ faction:'east', scale:false, plus:1, cap:12, enemy:'@aoiPatrol', spoils:['silver+3'] },   // +1 level total (Day 5 only)
  battleLineWest:{ faction:'west', scale:false, plus:1, cap:12, enemy:'@daiichiPatrol', spoils:['silver+3'] },
  m3Ito:         { faction:'west', scale:false, cap:12, terrain:{ palisade:['d6'] },
                   enemy:[ {cls:'R',lvl:2,sq:'d6',leader:true,name:'Gate captain'}, {cls:'B',lvl:1,sq:'c6'}, {cls:'B',lvl:1,sq:'e6'}, {cls:'P',lvl:1,sq:'c5'}, {cls:'P',lvl:1,sq:'d5'}, {cls:'P',lvl:1,sq:'e5'} ] },
  m3Hiraoka:     { faction:'matsuo', scale:false, cap:12,
                   enemy:[ {cls:'B',lvl:2,sq:'d6',leader:true,char:'hiraoka'}, {cls:'N',lvl:2,sq:'b6'}, {cls:'P',lvl:1,sq:'b5'}, {cls:'P',lvl:1,sq:'c5'}, {cls:'P',lvl:1,sq:'d5'}, {cls:'P',lvl:1,sq:'e5'} ] },
  m4East:        { faction:'east', scale:false, cap:12, terrain:{ water:['a3','b3','e3','f3'], ford:['c3','d3'] }, allies:[ {cls:'P',lvl:1}, {cls:'P',lvl:1} ],
                   enemy:[ {cls:'N',lvl:2,sq:'d6',leader:true,name:'Eastern rider'}, {cls:'P',lvl:1,sq:'a5'}, {cls:'P',lvl:1,sq:'b5'}, {cls:'P',lvl:1,sq:'c5'}, {cls:'P',lvl:1,sq:'d5'}, {cls:'P',lvl:1,sq:'e5'} ] },
  m4Sakon:       { faction:'west', scale:false, cap:12, terrain:{ water:['a3','b3','e3','f3'], ford:['c3','d3'] },
                   enemy:[ {cls:'R',lvl:3,sq:'d6',leader:true,char:'shimaSakon'}, {cls:'B',lvl:2,sq:'c6'}, {cls:'B',lvl:2,sq:'e6'}, {cls:'P',lvl:2,sq:'c5'}, {cls:'P',lvl:2,sq:'d5'}, {cls:'P',lvl:2,sq:'e5'} ] },
  finaleA:       { faction:'west', scale:false, cap:14, finale:true,
                   enemy:[ {cls:'B',lvl:3,sq:'d6',leader:true,char:'otani',skills:['palanquin']}, {cls:'R',lvl:3,sq:'c6',name:'Ōtani\'s bodyguard captain'},
                           {cls:'B',lvl:2,sq:'b6'}, {cls:'B',lvl:2,sq:'e6'}, {cls:'P',lvl:2,sq:'b5'}, {cls:'P',lvl:2,sq:'c5'}, {cls:'P',lvl:2,sq:'d5'},
                           {cls:'P',lvl:2,sq:'e5', replaceUnless:'sakon_wounded', with:{ cls:'R', lvl:3, char:'shimaSakon' } } ] },
  finaleB:       { faction:'east', scale:false, cap:14, finale:true,
                   enemy:[ {cls:'N',lvl:3,sq:'d6',leader:true,char:'iiNaomasa'}, {cls:'N',lvl:3,sq:'c6',name:'Eastern rider'}, {cls:'N',lvl:2,sq:'b6'}, {cls:'N',lvl:2,sq:'e6'},
                           {cls:'P',lvl:2,sq:'b5'}, {cls:'P',lvl:2,sq:'c5'}, {cls:'P',lvl:2,sq:'d5'}, {cls:'P',lvl:2,sq:'e5', removeIf:'kuise_west_win'} ] }
};
```
Hunter `lvl:'H'` = max(1, heat − 1) at spawn. Allies (`m4East`) and violet pawns deploy with the player on row 2 after the crew.

### 3.6 Endings and lines
```js
const ENDINGS = {
  A: { title:'Aoi Dawn', renown:150, banner:'Vermilion Seal', codex:'endingA',
       text:'By the Hour of the Sheep it was over. Ōtani Yoshitsugu asked a retainer to hide his head so no one would see his face. The Shimazu cut south down the Makita road and lost a nephew doing it. Ishida Mitsunari was found in a woodcutter\'s hut at Furuhashi six days later, and on 6 November 1600 he was beheaded at Rokujō-gawara. Offered a persimmon on the way, he refused it: bad for the phlegm. Three years later Tokugawa Ieyasu was shogun. The peace lasted 265 years.' },
  B: { title:'The Hill Holds', renown:150, banner:'大一大万大吉', codex:'endingB',
       text:'Kobayakawa\'s 15,000 came down Matsuo into Ii Naomasa\'s flank like a landslide in a rice field. Ieyasu, who had waited forty years under other men\'s banners, did not wait to be caught: he was riding east by the Hour of the Monkey. Ishida Mitsunari entered Osaka Castle in Hideyori\'s name and found that a coalition is harder to hold in victory than in fear. By spring, Mōri and Ukita were arguing over Bizen, Kobayakawa was demanding his regency, and Ieyasu was raising Kantō rice and men behind the Hakone pass. The Warring States did not end in 1600. Perhaps they never did.' },
  bystander: { title:'The Cedar Line', renown:75, codex:'endingBystander', baseText:'A',
       coda:'…and nobody wrote down the name of the rōnin watching from the cedar line.' }
};
const EPILOGUES = {
  musashi:'In 1604 a 20-year-old rōnin walked into Kyoto and challenged the Yoshioka school…',
  okuni:'In 1603, on the dry bed of the Kamo river, a woman from Izumo danced in a man\'s clothes with a sword at her hip…',
  genbaBeaten:'Genba\'s ledger was found at Fuwa. Genba was not.',
  genbaFree:'By 22 October a man called Genba was selling Western armour in Tarui by the cartload.'
};
const MYTH = 'They say the first chaturanga set was carved after a war so terrible the victor wept. One piece, an ivory elephant, was never found. Storytellers claim it surfaces wherever a single field decides a century: on the Daya river, on the Fuwa road, in the mangroves of Bacalar. Whoever holds it at sunset writes the chronicle.';
```
All NPC voice lines from GDD §4.20 live in `LINES` keyed by `npcId.context` (e.g. `otsuru.greet`, `otsuru.rumour`, `kuroda.letter`, `kuroda.afterSakon`, `sakon.letter`, `sakon.kuise`, `otani.greet`, `otani.why`, `hideaki.greet`, `hideaki.tent`, `hiraoka.greet`, `ii.greet`, `ieyasu.greet`, `ieyasu.westLean`, `ishida.greet`, `genba.greet`, `okiku.greet`, `yohei.greet`, `oshima.greet`, `sukezo.greet`, `musashi.hero`, `musashi.recruit`, `okuni.hero`, `okuni.recruit`), text copied verbatim from the GDD table. `ieyasu.westLean` is shown at H4 on Day 4 from the Horse if `scale <= -3` (in place of `ieyasu.greet`).

### 3.7 Encounters, missions, jobs, road events (data in the DSL of §4)
```js
const ENCOUNTERS = {
  patrolEast: { speaker:'Aoi sergeant', char:'ashigaru', faction:'east', line:'Hollyhock patrol. Name, master, and where you were last night.',
    options:[ { verb:'talk', label:'"I sell rice to whoever pays."', stat:'tongue', dc:10, army:true, faction:'east', ok:['pass'] },
              { verb:'bribe', label:'A coin for their trouble', price:'1+heat', ok:['pass'] },
              { verb:'intimidate', label:'"Step aside."', stat:'steel', dc:12, army:true, ok:['pass','east-1'], fail:['heat+1','fightNow'] },
              { verb:'sneak', label:'Slip into the stubble', stat:'shadow', dc:12, army:true, terrain:true, ok:['pass','stepAway'] },
              { verb:'show', label:'Forged travel pass', when:['has:pass','heat<=2'], sure:true, ok:['pass','item-:pass'] },
              { verb:'fight', label:'Fight', fight:{ lineup:'aoiPatrol', initiator:'hero', start:['heat+2'] } } ] },
  patrolWest: { speaker:'Daiichi sergeant', char:'ashigaru', faction:'west', line:'Pass, rōnin. Or a reason I shouldn\'t take that sword for Lord Jibu\'s armoury.',
    options:[ { verb:'talk', label:'"Shima Sakon is expecting me."', stat:'tongue', dc:10, army:true, faction:'west', autoIf:['intel:letterSakon'], ok:['pass'] },
              { verb:'bribe', label:'Pay the sergeant', price:'1+heat', ok:['pass'] },
              { verb:'intimidate', label:'"Take it, then."', stat:'steel', dc:12, army:true, ok:['pass','west-1'], fail:['heat+1','fightNow'] },
              { verb:'sneak', label:'Slip away', stat:'shadow', dc:12, army:true, terrain:true, ok:['pass','stepAway'] },
              { verb:'show', label:'Forged travel pass', when:['has:pass','heat<=2'], sure:true, ok:['pass','item-:pass'] },
              { verb:'fight', label:'Fight', fight:{ lineup:'daiichiPatrol', initiator:'hero', start:['heat+2'] } } ] },
  hunter:     { speaker:'Hunter', charByFaction:true, line:'Your face is on the board at the crossroads. It\'s a poor likeness.',
    options:[ { verb:'bribe', label:'Buy your face back', price:'2*heat|6@5', ok:['hunterLeaves'] },
              { verb:'talk', label:'"You have the wrong man."', stat:'tongue', dc:'12+heat', when:['heat<=4'], ok:['hunterLeaves'] },
              { verb:'flee', label:'Run', stat:'shadow', dc:'10+heat', terrain:true, ok:['stepAway'] },
              { verb:'fight', label:'Fight', fight:{ lineup:'hunter', initiator:'enemy', win:['hunterRemoved'] } } ] },
  eliteSquad: { speaker:'Elite captain', line:'Lord\'s orders. No questions, no answers.', noTalk:true,
    options:[ { verb:'fight', label:'Fight (they deploy after you)', fight:{ lineup:'eliteSquad', initiator:'enemy' } } ] },
  sentry:     { speaker:'Violet-rimmed spearman', faction:'matsuo', line:'His lordship receives no one. His lordship also receives everyone, through Hiraoka-dono. Down there.',
    options:[ { verb:'talk', label:'"I carry Kuroda-dono\'s letter."', stat:'tongue', dc:12, mods:[{ when:['intel:letterKuroda'], v:-2 }], ok:['move:C9'] },
              { verb:'show', label:'Show the sentry rota', when:['intel:rota'], sure:true, ok:['enterB8'] },
              { verb:'sneak', label:'Climb past the stakes', stat:'shadow', dc:14, mods:[{ when:['intel:rota'], v:-3 }], ok:['enterB8'], fail:['heat+2'] },   // Day-5 fog comes from REGION1.weather (Sneak +3), never twice
              { verb:'fight', label:'Fight the sentries', fight:{ lineup:'matsuoSentries', initiator:'hero', win:['enterB8'] } } ] },
  checkpoint: { speaker:'Bored sergeant', faction:'west', line:'Pass. Upside down is fine. We read slowly here.',
    options:[ { verb:'show', label:'"Lord Jibu knows me."', when:['west>=1'], sure:true, ok:['pass'] },
              { verb:'show', label:'Forged travel pass', when:['has:pass','heat<=2'], sure:true, ok:['pass','item-:pass'] },
              { verb:'bribe', label:'Toll', price:'2|3@2', ok:['pass'] },   // 2 silver; 3 at Heat ≥ 2
              { verb:'sneak', label:'Go round through the cedars', stat:'shadow', dc:14, army:true, ok:['pass'] } ] },
  denBoss:    { speaker:'Tetsubō Genba', char:'genba', faction:'bandit', line:'Gifu fell in a day and my lord forgot my name in two. Now I keep my own ledger: heads in, silver out.',
    options:[ { verb:'fight', label:'Fight for the Den', fight:{ lineup:'denBoss', initiator:'hero' } },
              { verb:'leave', label:'Back down the mountain', ok:['stepAway'] } ] }
};
// Reserved effects used above: pass (encounter ends, hero stays), stepAway (hero moves 1 tile away from the source, free),
// fightNow (start that encounter's fight option), hunterLeaves (hunter despawns until Heat rises again), enterB8,
// hunterRemoved (that hunter slot is marked beaten and respawns only after Heat first drops below its spawn level and then rises to it again; the +1 Heat is the hunter lineup's spoils, applied once).
// v1.1 audit note (campaign build): patrol fights moved Heat +2 from win:[] to start:[] — GDD §4.10 charges it for *starting* a fight with an army patrol.

const MISSIONS = {
  M1:{ day:1, title:'A Ronin\'s Price', steps:[
    { id:'give', at:'D5', when:['day=1','mission:M1=none'], speaker:'otsuru', lineKey:'otsuru.m1',
      line:'Genba\'s collector took my rice tax — three bales — and he\'s drinking it at the roadblock on D2. Two gentlemen asked after you this morning. One wore hollyhocks. One wore a frown.',
      options:[ { verb:'talk', label:'"I\'ll get your rice back."', sure:true, ok:['mission:M1=active','crew:ashigaru@1','crew:ashigaru@1','roadblock:D2'] } ] },
    { id:'kanbei', at:'D2', when:['mission:M1=active'], speaker:'Kanbei the Ear', char:'ashigaru', line:'Rice? This rice? This is Genba\'s rice. It\'s in his ledger. Look — it\'s written.',
      options:[
        { verb:'talk', label:'"Two bales back and nobody bleeds."', stat:'tongue', dc:12, ok:['@m1reward'] },
        { verb:'intimidate', label:'"All three. Now."', stat:'steel', dc:11, ok:['@m1reward'], fail:['heat+1','fightNow'] },
        { verb:'talk', label:'✦ "Genba forgot your name too. Walk with me."', stat:'tongue', dc:15, insp:true, ok:['@m1reward','crew:kanbei@2'] },
        { verb:'fight', label:'Fight', fight:{ lineup:'m1Kanbei', initiator:'hero', win:['@m1reward'] } } ] } ],
    onDeadline:['mission:M1=failed'], deadline:'night',   // fired at that Day's NIGHT if still 'none'
    coach:'COACH_M1',
    macros:{ m1reward:['silver+4','district:D5','rumoursUnlocked','mission:M1=done','roadblock-:D2'] } },

  M2:{ day:2, title:'Two Letters', steps:[
    { id:'kuroda', at:'D3', when:['day=2','!intel:letterKuroda','!flag:m2delivered'], speaker:'kuroda', lineKey:'kuroda.letter',
      options:[ { verb:'talk', label:'Take Kuroda\'s letter', sure:true, ok:['intel:letterKuroda','mission:M2=active'] } ] },
    { id:'sakon', at:'B3', when:['day=2','!intel:letterSakon','!flag:m2delivered'], speaker:'sakon', lineKey:'sakon.letter',
      options:[ { verb:'talk', label:'Take Sakon\'s letter', sure:true, ok:['intel:letterSakon','mission:M2=active'] } ] },
    { id:'runner', at:'D5', when:['mission:M2=active','!flag:m2runner','!flag:m2delivered'], speaker:'A runner',
      line:'Compliments of the other side. They heard you carry paper.',
      options:[ { verb:'talk', label:'Take the second letter', sure:true, ok:['secondLetter','flag:m2runner'] },
                { verb:'leave', label:'Refuse', ok:['flag:m2runner'] } ] },
    { id:'read', at:'*', when:['mission:M2=active','any:intel:letterKuroda|intel:letterSakon','!intel:terms','!flag:m2delivered'], menu:'inventory',
      options:[ { verb:'investigate', label:'Read the letter by lamplight', stat:'eye', dc:8, ok:['intel:terms'] } ] },
    { id:'tent', at:'B8', when:['mission:M2=active','!flag:m2delivered'], speaker:'hideaki', lineKey:'hideaki.greet',
      options:[
        { verb:'talk', label:'Deliver Kuroda\'s letter', when:['intel:letterKuroda'], sure:true, ok:['scale+2','east+1','silver+4','@m2done'] },
        { verb:'talk', label:'Deliver Sakon\'s letter', when:['intel:letterSakon'], sure:true, ok:['scale-2','west+1','matsuo-1','silver+4','@m2done'] },
        { verb:'talk', label:'✦ Deliver both, and let him choose', when:['intel:letterKuroda','intel:letterSakon'], stat:'tongue', dc:15,
          ok:['east+1','west+1','silver+8','@m2done'], fail:['east-1','west-1','heat+2','@m2done'] } ] } ],
    onDeadline:['mission:M2=failed'], deadline:'night',
    macros:{ m2done:['flag:m2delivered','intel-:letterKuroda','intel-:letterSakon','mission:M2=done','stat+1'] } },

  M3:{ day:3, title:'The Fort on Matsuo', steps:[
    { id:'choose', at:['C9','B8'], when:['day=3','mission:M3=none'], speaker:'hiraoka', line:'The boy wants Itō\'s men out of his fort by nightfall. Itō wants them in. You want silver. Good: we can do sums.',
      options:[
        { verb:'fight', label:'Help Hiraoka open the postern', fight:{ lineup:'m3Ito', initiator:'hero', win:['scale+1','matsuo+2','west-1','@m3reward'], lose:['mission:M3=failed'] } },
        { verb:'fight', label:'Help Itō hold the fort', fight:{ lineup:'m3Hiraoka', initiator:'hero', win:['scale-1','west+2','matsuo-2','heat+2','flag:m3ito','@m3reward'], lose:['mission:M3=failed'] } },
        { verb:'talk', label:'✦ "Your lord would rather have you alive at Ōgaki."', when:['any:matsuo>=1|west>=1'], stat:'tongue', dc:15, insp:true,
          ok:['matsuo+1','west+1','insp+1','@m3reward'] } ] } ],
    onDeadline:['mission:M3=failed'], deadline:'night',
    macros:{ m3reward:['silver+3','chest','mission:M3=done','owner:B8=matsuo'] } },

  M4:{ day:4, title:'Rain on the Kuise', deadlineHour:5, steps:[
    { id:'sakon', at:'G8', when:['day=4','hour<5','mission:M4=none','west>=0'], speaker:'sakon', lineKey:'sakon.kuise',
      options:[ { verb:'fight', label:'Ride with Sakon', fight:{ lineup:'m4East', initiator:'hero', win:['west+2','scale-1','flag:kuise_west_win','district:G8','@m4done'], lose:['mission:M4=failed'] } },
                { verb:'leave', label:'Not today' } ] },
    { id:'warn', at:'H4', when:['day=4','hour<5','mission:M4=none'], speaker:'ii', lineKey:'ii.greet',
      options:[ { verb:'talk', label:'"Sakon is waiting at the ford."', stat:'tongue', dc:12, faction:'east',
                  ok:['fightNow'], fight:{ lineup:'m4Sakon', initiator:'hero', win:['east+2','west-1','scale+1','flag:sakon_wounded','district:G8','heat+2','@m4done'], lose:['mission:M4=failed'] } } ] },
    { id:'loot', at:'G8', when:['day=4','hour>=6','!flag:m4loot'], speaker:null, line:'The ford is quiet now. The river keeps what it was given.',
      options:[ { verb:'investigate', label:'Search the dead', stat:'eye', dc:12, ok:['silver+5','itemRollBandit','flag:m4loot'], fail:['flag:m4loot'] } ] } ],
    onDeadline:['mission:M4=failed'],   // at the start of the Monkey turn if still none
    macros:{ m4done:['mission:M4=done','stat+1'] } },

  M5:{ phase:'march', title:'The Night March', steps:[
    { id:'choose', at:'*', when:['phase=march','mission:M5=none'], speaker:null, line:'In the rain the Western army marches from Ōgaki to Sekigahara. You have three hours of darkness.',
      options:[ { verb:'talk', label:'East: bring Okudaira Sadaharu to the boy\'s side', when:['east>=1'], sure:true, ok:['mission:M5=active','flag:m5east'] },
                { verb:'talk', label:'West: carry Ōtani\'s warning', when:['west>=1'], sure:true, ok:['mission:M5=active','flag:m5warn'] },
                { verb:'talk', label:'✦ West: the knife for Hiraoka', when:['west>=1'], sure:true, ok:['mission:M5=active','flag:m5knife'] },
                { verb:'rest', label:'Neither: sleep at the Fuwa-ya', sure:true, ok:['wound=max','mission:M5=done','endMarch'] } ] },
    { id:'picket', at:['A7','B7','C7'], when:['flag:m5east','!flag:m5picket'], speaker:'Ōtani picket', char:'ashigaru', line:'Halt. Lord Ōtani cannot see you. We can.',
      options:[ { verb:'sneak', label:'Slip past in the rain', stat:'shadow', dc:13, ok:['flag:m5picket'] , fail:['fightNow'] },
                { verb:'fight', label:'Fight', fight:{ lineup:'otaniPicket', initiator:'enemy', win:['flag:m5picket'], lose:['scale+1','heat+1','mission:M5=done','endMarch'] } } ] },
    { id:'eastArrive', at:'B8', when:['flag:m5east'], speaker:'hideaki', line:'A Tokugawa officer at my elbow. How thoughtful. How — yes. Stay.',
      options:[ { verb:'talk', label:'Present Okudaira Sadaharu', sure:true, ok:['scale+2','mission:M5=done','endMarch'] } ] },
    { id:'warn', at:'B8', when:['flag:m5warn'], speaker:'hideaki', line:'Ōtani\'s men face south? Toward me? How rude. How — read it again.',
      options:[ { verb:'talk', label:'"If you turn, his men are already facing you."', stat:'tongue', dc:13, ok:['scale-2','mission:M5=done','endMarch'], fail:['mission:M5=done','endMarch'] } ] },
    { id:'knife1', at:'C9', when:['flag:m5knife','!flag:m5in'], speaker:null, line:'Hiraoka\'s lamp is still lit. The abacus clicks.',
      options:[ { verb:'sneak', label:'Under the tent wall', stat:'shadow', dc:15, ok:['flag:m5in'], fail:['scale+1','heat+2','matsuo-3','mission:M5=done','endMarch'] } ] },
    { id:'knife2', at:'C9', when:['flag:m5in'], speaker:null, line:'He looks up from the sums.',
      options:[ { verb:'check', label:'Strike', stat:'steel', dc:12, ok:['scale-3','matsuo-2','heat+3','mission:M5=done','endMarch'], fail:['scale+1','heat+2','matsuo-3','mission:M5=done','endMarch'] } ] } ],
    onMarchEnd:['mission:M5=done'] },

  M6:{ day:5, title:'Hour of the Horse', finale:true }   // logic in campaign.finale(), §5.9
};
// M1 combat coach (skirmish m1Kanbei, only if progress.matches === 0): speaker O-Tsuru's paper slip.
// forceFaces: first player attack face 14 (Hit); second player attack face = 6 − MOD clamped 2..19 (total 6 = Clash;
// Musashi vs an L1 pawn MOD +2 → 4, Okuni → 5); then free play (real dice).
const COACH_M1 = { speaker:'otsuru', forceFaces:[14, 'clash6'], lines:[
  'One d20 decides every capture. Total 7 or more hits.',
  'Clash! You both bleed.',
  'Your crew. Your fight. Odds sit on every target.' ] };

const JOBS = {
  J1:{ title:'Mogusa for the Wounded', giver:'kiyonari', at:'F6', rumour:'The Nangū priests are burning their last moxa on Eastern boys with Western arrows in them.', steps:[
    { id:'give', at:'F6', when:['job:J1=none'], speaker:'kiyonari', line:'Three bundles of moxa, from the terraces on Ibuki. Our hands are full of the dying.',
      options:[ { verb:'talk', label:'"Three bundles. I\'ll be back."', sure:true, ok:['job:J1=active'] } ] },
    { id:'deliver', at:'F6', when:['job:J1=active','itemCount:moxa>=3'], speaker:'kiyonari', line:'Both armies will bleed less tonight. The kami noticed.',
      options:[ { verb:'talk', label:'Hand over 3 Moxa', sure:true, ok:['item-:moxa','item-:moxa','item-:moxa','silver+3','insp+1','district:C2','job:J1=done'] } ] } ] },
  J2:{ title:'The Old Man\'s Last War', giver:'oshima', at:'H4', rumour:'There\'s a 92-year-old archer at Akasaka who says he shot at the Saitō before your grandfather was born.', steps:[
    { id:'contest', at:'H4', when:['job:J2=none'], speaker:'oshima', lineKey:'oshima.greet',
      options:[ { verb:'contest', label:'Shoot against him (EYE 12 / 14 / 16, best 2 of 3)', when:['!flag:j2contested'], stat:'eye', dcs:[12,14,16], need:2, ok:['crew:oshima@2','east+1','job:J2=done'], fail:['flag:j2contested'] },
                { verb:'talk', label:'✦ Lose gracefully and praise his 1560s', stat:'tongue', dc:12, insp:true, ok:['crew:oshima@2','east+1','job:J2=done'] } ] } ] },
  J3:{ title:'The Horse Thief of Tarui', giver:'gonbei', at:'F5', rumour:'Somebody stole an Eastern courier\'s horse at Tarui and painted it brown.', steps:[
    { id:'give', at:'F5', when:['job:J3=none'], speaker:'gonbei', line:'The Easterners want their horse and a thief. I want the Easterners to go away.',
      options:[ { verb:'talk', label:'"I\'ll find him."', sure:true, ok:['job:J3=active'] } ] },
    { id:'find', at:'F2', when:['job:J3=active','!intel:tsuda'], speaker:null, line:'Brown paint on a grey horse, and a man asleep beside it in the third hut.',
      options:[ { verb:'investigate', label:'Search the huts', stat:'eye', dc:12, ok:['intel:tsuda'] } ] },
    { id:'decide', at:'F2', when:['job:J3=active','intel:tsuda'], speaker:'Tsuda Hanbei', char:'tsuda', line:'I didn\'t steal it. I liberated it from a man who doesn\'t know which end bites.',
      options:[ { verb:'talk', label:'Turn him in at Tarui', sure:true, ok:['east+1','silver+4','job:J3=done','intel-:tsuda'] },
                { verb:'sneak', label:'Hide him from the patrol and pay his debt (3)', stat:'shadow', dc:12, cost:3, ok:['crew:tsuda@1','item:horse','job:J3=done','intel-:tsuda'] },
                { verb:'bribe', label:'Bribe the patrol (2) and pay his debt (3)', price:5, ok:['crew:tsuda@1','item:horse','job:J3=done','intel-:tsuda'] } ] } ] },
  J4:{ title:'The Deserter\'s Bow', giver:'refugees', at:'D7', rumour:'Ukita\'s provost-men are combing Enkō-ji for a bowman who walked away from the Ōgaki line.', steps:[
    { id:'protect', at:'D7', when:['job:J4=none'], speaker:'Hioki Sakichi', char:'hioki', line:'I shot well for Ukita. Then I stopped. That\'s all. That\'s the crime.',
      options:[ { verb:'talk', label:'Talk the provost-men away', stat:'tongue', dc:13, army:true, ok:['crew:hioki@1','west-1','job:J4=done'], fail:['fightNow'] },
                { verb:'fight', label:'Fight the provost-men', fight:{ lineup:'daiichiPatrol', initiator:'hero', win:['crew:hioki@1','west-1','job:J4=done'], lose:['job:J4=failed'] } },
                { verb:'talk', label:'Hand him over', sure:true, ok:['silver+4','west+1','job:J4=done'] } ] } ] },
  J7:{ title:'The Dancer / The Swordsman', giverByHero:{ musashi:'A7', okuni:'F5' },
       rumourByHero:{ musashi:'A troupe of dancers is stranded at Tarui; bandits want a song and their silver.', okuni:'A wild boy with two swords is starving at Yamanaka and biting anyone who feeds him.' },
       steps:[
    { id:'okuni', at:'F5', when:['hero:musashi','job:J7=none'], speaker:'okuni', lineKey:'okuni.recruit',
      options:[ { verb:'fight', label:'Drive off the bandits', fight:{ lineup:'banditGang', initiator:'hero', win:['flag:j7fought'] } } ] },
    { id:'okuniPay', at:'F5', when:['hero:musashi','flag:j7fought','job:J7=none'], speaker:'okuni', line:'And the inn bill? Heroes always forget the inn bill.',
      options:[ { verb:'bribe', label:'Pay the troupe\'s bill', price:2, ok:['crew:okuniCrew@2','insp+1','job:J7=done'] } ] },
    { id:'musashiFeed', at:'A7', when:['hero:okuni','job:J7=none','!flag:j7fed'], speaker:'musashi', lineKey:'musashi.recruit',
      options:[ { verb:'use', label:'Give him sake', when:['has:sake'], sure:true, ok:['item-:sake','flag:j7fed'] },
                { verb:'bribe', label:'Buy him a meal', price:2, ok:['flag:j7fed'] } ] },
    { id:'musashiWin', at:'A7', when:['hero:okuni','flag:j7fed','job:J7=none'], speaker:'musashi', line:'Fed. Now prove you\'re worth following.',
      options:[ { verb:'opposed', label:'Cross swords (your d20 + STEEL vs his d20 + 3)', stat:'steel', npcBonus:3, ok:['crew:musashiCrew@2','district:A7','job:J7=done'], fail:['wound-1'] },
                { verb:'talk', label:'✦ "I don\'t need to beat you. I need you fed."', stat:'tongue', dc:16, insp:true, ok:['crew:musashiCrew@2','district:A7','job:J7=done'] } ] } ] },
  J11:{ title:'Dry Pine for Maruyama', giver:'takenaka', at:'D3', rumour:'Kuroda\'s beacon at Maruyama is soaked; they\'re paying for dry pine from the charcoal kilns.', steps:[
    { id:'give', at:'D3', when:['job:J11=none'], speaker:'takenaka', line:'Wet pine smokes and lies. Bring me dry pine from the kilns before the rain.',
      options:[ { verb:'talk', label:'"Before the rain."', sure:true, ok:['job:J11=active'] } ] },
    { id:'pick', at:'F2', when:['job:J11=active','!intel:pine'], speaker:null, line:'The burners sell you a bundle that crackles in your hands.',
      options:[ { verb:'talk', label:'Take a bundle', sure:true, ok:['intel:pine'] } ] },
    { id:'deliver', at:'D3', when:['job:J11=active','intel:pine','beforeDayHour:4,6'], speaker:'takenaka', line:'Dry. Good. When this burns, the valley will hear it.',
      options:[ { verb:'talk', label:'Hand over the pine', sure:true, ok:['intel-:pine','silver+3','east+1','strat:signalSmoke','job:J11=done'] } ] } ] }
};

const EVENTS = {   // d20 road events; built:false results are re-rolled
  1:{ built:true, title:'Ochimusha-hunters\' snare', line:'A rope across the path, a bell, three farmers with bamboo spears.', skipIf:'crewPerk:banditTrails',
      options:[ { verb:'flee', label:'Run', stat:'shadow', dc:11, terrain:true, ok:[], fail:['wound-1'] },
                { verb:'talk', label:'"I\'m not worth your trouble."', stat:'tongue', dc:10, ok:[], fail:['wound-1'] } ] },
  3:{ built:true, title:'Bandit toll', line:'Two of Genba\'s boys with a rope and a song.', skipIf:'crewPerk:banditTrails',
      options:[ { verb:'bribe', label:'Pay', price:1, ok:[] }, { verb:'intimidate', label:'"Sing elsewhere."', stat:'steel', dc:10, ok:[], fail:['heat+1','fightNow'] },
                { verb:'fight', label:'Fight', fight:{ lineup:'banditToll', initiator:'hero' } } ] },
  4:{ built:true, title:'Stray warhorse', line:'Saddle still on, Ukita crest on the cloth.',
      options:[ { verb:'investigate', label:'Catch it', stat:'eye', dc:12, when:['!has:horse'], ok:['item:horse'] }, { verb:'leave', label:'Let it go' } ] },
  6:{ built:true, title:'Yamabushi on the path', line:'A conch on his hip; he offers a charm "for a coin and a true answer".',
      options:[ { verb:'bribe', label:'"I serve myself." (1 silver)', price:1, ok:['strat:ibukiFog'] }, { verb:'bribe', label:'"I serve the realm." (1 silver)', price:1, ok:['strat:ibukiFog'] },
                { verb:'leave', label:'Walk on' } ] },
  7:{ built:true, title:'Rain-swollen ditch', line:'Brown water where the path used to be.', rollTwiceOnDay:4,
      options:[ { verb:'check', label:'Jump it', stat:'shadow', dc:9, ok:[], fail:['nextMove1'] } ] },
  10:{ built:true, title:'Shrine fox', line:'A stone kitsune, its offering bowl overturned.',
      options:[ { verb:'roll', label:'Right the bowl', dc:11, flat:true, ok:['insp+1'], fail:[] } ] },
  12:{ built:true, title:'Wounded ashigaru', line:'Leg broken, he asks for water.',
      options:[ { verb:'use', label:'Give sake', when:['has:sake','crewCount<7'], sure:true, ok:['item-:sake','crew:ashigaru@1'] },
                { verb:'use', label:'Give moxa', when:['has:moxa','crewCount<7'], sure:true, ok:['item-:moxa','crew:ashigaru@1'] }, { verb:'leave', label:'Leave him' } ] },
  13:{ built:true, title:'Ii\'s Red Devils ride by', line:'Eight scarlet riders on the road.',
      options:[ { verb:'sneak', label:'Into the ditch', when:['heat>=2'], stat:'shadow', dc:12, ok:[], fail:['hunterEncounter:east'] },
                { verb:'talk', label:'Give directions', when:['heat<=1'], sure:true, ok:['silver+1'] } ] },
  15:{ built:true, title:'Gambling ring', line:'Ashigaru playing chō-han behind a barn.',
      options:[ { verb:'bet', label:'Bet 1–3 silver: even doubles, odd loses', betMax:3, ok:['betWin'], fail:['betLose'] }, { verb:'leave', label:'Walk on' } ] },
  16:{ built:true, title:'Burned farmhouse', line:'Still warm.',
      options:[ { verb:'investigate', label:'Lift the hearthstone', stat:'eye', dc:11, ok:['silver+2'] }, { verb:'leave', label:'Leave it' } ] },
  19:{ built:true, title:'Fog bank', line:'The valley disappears.', forcedOnDay:5, options:[ { verb:'auto', sure:true, ok:['fogbank'] } ] },
  20:{ built:true, title:'The Timuraji glints', line:'An ivory elephant in a ruined roadside shrine.',
      options:[ { verb:'auto', sure:true, ok:['relicOrChest'] } ] },
  2:{built:false}, 5:{built:false}, 8:{built:false}, 9:{built:false}, 11:{built:false}, 14:{built:false}, 17:{built:false}, 18:{built:false}
};
const CHEST = { 1:['silver+3'], 2:['silver+3'], 3:['xp+2'], 4:['stratRoll'], 5:['itemRollChest'], 6:['insp+1','silver+2'] };
const ITEM_ROLLS = { bandit:{1:'sake',2:'sake',3:'moxa',4:'moxa',5:'smoke',6:'pass'}, chest:{1:'sake',2:'moxa',3:'hat',4:'smoke',5:'pass',6:'shot'} };
const STRAT_ROLL = { 1:'ibukiFog', 2:'ibukiFog', 3:'nanguBlessing', 4:'signalSmoke', 5:'kunitomoVolley', 6:'turncoat' };
```

---

## 4. The campaign DSL (interpreted by `campaign.js`)

**Effects** (strings; applied left to right; unknown effect = thrown error in tests):

| Effect | Meaning |
|---|---|
| `silver+N` / `silver-N` | change silver (never below 0; a price that can't be paid makes the option disabled) |
| `heat+N` / `heat-N` / `heat=N` | Heat clamped 0–5; triggers spawn/despawn checks |
| `east±N` `west±N` `matsuo±N` | Standing clamped −3…+3; marks that bar "seen" |
| `scale±N` | Matsuo Scale clamped −5…+5 (beam shown from Day 2) |
| `insp±N` | Inspiration clamped 0–3 |
| `wound-N` / `wound+N` / `wound=max` | lose / heal Wounds (0 → Fallen, §5.8) |
| `item:id` / `item-:id` | add (needs a free slot; else the UI asks what to drop) / remove one |
| `intel:id` / `intel-:id` | add / remove an intel card (no slot) |
| `crew:id@L` | add a crew card at level L (if crew is full, the UI asks which to release) |
| `strat:id` | add a Stratagem (max 2; else replace) |
| `flag:k` / `unflag:k` | set / clear a flag |
| `district:TILE` | player owns it; added to `takenToday` (raid-immune tonight) |
| `owner:TILE=faction` | location owner change |
| `mission:Mx=state` / `job:Jx=state` | `none` · `active` · `done` · `failed` |
| `stat+1` | grant a stat point (UI picks the stat; cap +5) |
| `move:TILE` | move the hero (no turn cost) |
| `enterB8` | move the hero into B8 without a sentry check |
| `chest` / `chestOn6` | roll the Mission Chest (§3.7 `CHEST`) / roll d6 and open on 6 |
| `itemRollBandit` / `itemRollChest` / `stratRoll` / `xp+2` | table rolls; `xp+2` lets the player pick a crew card |
| `relic` / `relicOrChest` | find the Timuraji (+1 Inspiration, flag `timuraji`) / chest if already found |
| `rumour` | reveal one undiscovered built job's giver tile (and its rumour line) |
| `rumoursUnlocked` | enables the Fuwa-ya rumour service |
| `secondLetter` | add whichever M2 letter the hero lacks |
| `pass` / `stepAway` / `fightNow` / `hunterLeaves` / `hunterRemoved` / `hunterEncounter:faction` | encounter control (§5.7); `hunterRemoved` adds no Heat itself (the hunter lineup's spoils carry the single +1, GDD §4.11) |
| `nextMove1` / `fogbank` / `guide` | next turn 1 step / invisible to patrols & hunters until next turn + 1 step / next turn forest costs 1 |
| `betWin` / `betLose` | event 15 (stake chosen 1–3) |
| `roadblock:TILE` / `roadblock-:TILE` | visual roadblock token |
| `endTurn` / `endMarch` | end the hero's turn now / end the Night-4 march |
| `@macro` | expand the mission's macro list |

**Conditions** (`when` arrays; all must hold): `day>=N`, `day=N`, `day<=N`, `hour<N`, `hour>=N`, `phase=march`, `flag:k`, `!flag:k`, `east>=N` (also `west`, `matsuo`; `>=`, `<=`), `heat>=N`, `heat<=N`, `has:item`, `!has:item`, `itemCount:item>=N`, `intel:id`, `!intel:id`, `hero:musashi|okuni`, `silver>=N`, `owned:TILE`, `!owned:TILE`, `mission:Mx=state`, `job:Jx=state`, `crewCount<7`, `fog`, `beforeDayHour:D,H` (strictly before Day D hour H), `any:a|b` (either condition), `!movedThisTurn` (the hero has not moved this turn; "Stay" counts as not moving).

**Option record**
```text
{ verb:'talk'|'intimidate'|'bribe'|'buy'|'recruit'|'steal'|'sneak'|'investigate'|'flee'|'check'|'contest'|'opposed'|'roll'|'bet'|'use'|'show'|'rest'|'fight'|'leave'|'auto',
  label, when?:[cond], stat?:'steel'|'shadow'|'tongue'|'eye', dc?:number|'N+heat', dcs?:[..] (contest), need?:n,
  price?:number|'1+heat'|'2*heat|6@5'|'2|3@2', priceOwned?:n, cost?:n (paid on success), sure?:true, insp?:true (✦ marker),
  half?:true (generated half-price bribe twin), retryOnFail?:true (a failed roll doesn't block the next use that Day),
  army?:true (DC += Heat), faction?:'east'|'west'|'matsuo' (Talk/Bribe roll += Standing), terrain?:true (Flee/Sneak terrain bonus),
  mods?:[{ when:[cond], v:dcDelta }], autoIf?:[cond], flat?:true (no stat), npcBonus?:n (opposed),
  ok:[effect], fail?:[effect], crit?:[effect] (nat 20; default ok + insp+1), fumble?:[effect] (nat 1; default fail + heat+1),
  fight?:{ lineup, initiator:'hero'|'enemy', start?:[effect] (applied when the fight begins), win?:[effect], lose?:[effect] },
  oncePerDay?:true|key, perDay?:n, freeIfOwned?:true, freeOncePerRegion?:true }
```
**Price forms**: a number; `'A+heat'`; `'2*heat'`; and `'X|Y@N'` = Y when Heat ≥ N, else X (`'2*heat|6@5'` = 6 at Heat 5; `'2|3@2'` = 3 at Heat ≥ 2). Prices are paid up front, before any roll.
**Generated options** (built by `campaign.js` when a sheet opens; not written in the data):
- **Half-price bribe**: every `bribe` option with a price gets a twin `{ verb:'bribe', half:true, label:'Half: '+label, price:ceil(p/2), stat:'tongue', dc:12, faction:<same as the encounter/location>, ok:<same>, fail:[] }` — on a failed Talk the half is lost (GDD §4.8). No twin for `sure:true` shows or for 0-price options.
- **Lie low**: on any F or M tile, `{ verb:'sneak', label:'Lie low', stat:'shadow', dc:'10+heat', terrain:true, when:['!movedThisTurn'], ok:['heat-2','endTurn'], fail:['endTurn'] }`.
- **Checkpoint** (B5, D1): `show` West ≥ +1 (sure) · `show` forged pass at Heat ≤ 2 · `bribe` toll `'2|3@2'` · `sneak` DC 14 `army:true`.
**Check** = `check(stat, dc, mods, face)` → `{ face, total, need, ok, nat }` where `need = dc − statMod − rollBonuses` (clamped 2…20), `p = (21 − need)/20` clamped 0.05…0.95, natural 20 always succeeds, natural 1 always fails. The UI shows `"Talk · DC 12 · TONGUE +3 · need 9+ · 60%"`; situational modifiers are printed as separate terms after the stat (GDD §4.8 "always printed"), e.g. `"Sneak · DC 10 · SHADOW +2 · Forest +2 · need 6+ · 75%"` (v1.1 fix: the stat term used to absorb them). Advantage (Okuni's skill, Peach, Arjuna) = two faces, keep the higher.
**Encounter rule**: each option may be attempted **once per encounter**; the encounter stays open after a failed check (unless the failure effect closes it: `fightNow`, `stepAway`, `endTurn`, `pass`) until a success, **Leave**, or a fight.

---

## 5. Engine API, state shapes and state machines

### 5.1 Match state (plain JSON; `structuredClone`-safe)
```text
MatchState = {
  v:1, kind:'match',
  cfg:{ board:'sekigahara8'|'dhauli6'|'skirmish6', tier:1|2|3, mode:'ai'|'hotseat'|'tutorial'|'skirmish',
        armies:{ p1:'tokugawa', p2:'maurya' }, ai:{ p1:null, p2:'veteran' }, human:['p1'],
        decks:{ p1:[cardIds], p2:[cardIds] }, dice:'app'|'table', seed:uint32, speed:'standard',
        // skirmish only:
        skirmish:null | { lineup, initiator:'p1'|'p2', cap:12, levels:true, terrain:{ forest:[], palisade:[], water:[], ford:[] },
                          leaderId, stratagems:[ids], heroId, trainingWheels:false } },
  size:8, board:[Piece|null],          // index = r*size + c
  turn:'p1', round:1, ply:0, dieK:0,   // dieK = dice rolled in this ply
  lastRollPly:-1,                      // ply index of the most recent roll (undo guard)
  players:{ p1:PlayerState, p2:PlayerState },
  effects:[ { id, kind, owner, expires:'ownerNextTurn'|'twoOpponentTurns'|'endOfAttack', data } ],
  log:[ LogLine ], chronicle:[ Beat ], over:null | { winner:'p1'|'p2', reason:'regicide'|'wp'|'dusk'|'duel'|'surrender'|'rout'|'leader'|'cap' }
};
PlayerState = { army, spirit, fate, deck:[ids], hand:[ids], cpUsed:false, cardPlayed:false, captured:[ { cls, stars, wp } ], wp:0,
                fieldNameIdx:0, skillUses:{} };
Piece = { id:'p1-e1', side:'p1', army:'tokugawa', cls:'K', char:'ieyasu', hp:3, maxHp:3, stars:0, moved:false,
          armour:true /*K only*/, fieldName:null, promoted:null /*'Q'|'N'*/, turncoat:false,
          status:{ stun:false, pacified:false }, lastStand:false, guard:0, lvl:1 /*skirmish*/, skills:[] /*skirmish*/,
          leader:false, crewUid:null };
Action =
  { type:'card', id, targets:[sq...] }                     // Command step (Tier 2+); does not end the turn
| { type:'commander', targets:[sq] }                        // Tier 3
| { type:'stratagem', id, targets:[...] }                   // skirmish card slot
| { type:'move', from, to, promo?:'Q'|'N' }
| { type:'attack', from, to, strike?:cardId, strikeTargets?:[sq], fate?:bool, face?:1..20, face2?:1..20 }  // face = table dice
| { type:'rest', sq } | { type:'pass' } | { type:'surrender' }
| { type:'skill', id:'kabukiSwap'|'arquebus', from, to, face? };
Event = { t:'move'|'castle'|'promote'|'combat'|'damage'|'heal'|'death'|'armourCrack'|'star'|'legend'|'fieldName'|'spirit'|'fate'
              |'card'|'effect'|'effectEnd'|'push'|'status'|'turncoat'|'turn'|'peril'|'win', ...payload };
```
`combat` event payload: `{ from, to, faces:[f] | [f1,f2], face, mod, breakdown:[{label,value}], band:'riposte'|'repelled'|'clash'|'hit'|'cut', ranged:bool, dmgAtt, dmgDef, killedAtt, killedDef, movedIn }`.

### 5.2 Engine API (`BC.engine`, all pure)
```text
newMatch(cfg) → state                         // setup, shuffle decks (mulberry32(seed ^ 0x5EED ^ sideIdx)), draw 4, Spirit start
legalMoves(state, sq) → [{ to, type:'move'|'attack'|'castle', promo?:true }]
legalActions(state) → [Action]                // for AI and tests (cards expanded with legal target lists)
support(state, attackerSq, targetSq) → int    // clamped ±2; 0 if tier < 2
odds(state, from, to, opts={strike, fate}) → {
  mod, rawMod, capped:bool, breakdown:[{label,value}],
  faces:{ riposte:[1], repelled:[...], clash:[...], hit:[...], cut:[20]|[19,20] },
  p:{ riposte, repelled, clash, hit, cut },  hit:p.hit+p.cut,  kill, bleed, need:7-mod (clamped 2..20),
  headline:{ kind:'kill'|'hit', value } }   // 'kill' only when a kill is possible on a band other than Heaven's Cut; a kill that needs the Cut alone → {kind:'hit'} (v1.1, GDD §6.3)
resolveAttack(state, action, face, face2?) → { state, events }   // deterministic
apply(state, action, io={ clock }) → { state, events }            // the only mutator; validates; rolls via rng unless action.face
isOver(state) → null | { winner, reason }
duskScore(state, side) → int
canUndo(stack) → bool                                              // §7
perilFor(state, side) → [{ from, to, kill, hit }]
```
`odds()` is the single source for the strike sheet, AI, tests and the rules page.

### 5.3 Match turn flow (state machine)
```
NEW → TURN_START
TURN_START(side):
  spirit = min(6, spirit + 1)   (also on each side's first turn: starts 1/2 → plays first turns with 2/3)   [event spirit +1 'dawn'] (Tier ≥2)
  expire effects where owner===side && expires==='ownerNextTurn'   [effectEnd]
  decrement 'twoOpponentTurns' effects owned by the opponent
  cardPlayed = false ; if mode==='ai' && side is AI → AI_THINK else AWAIT
  emit turn{side, round}; if perilFor(side).length → emit peril
AWAIT:
  Command (optional, ≤1, Tier ≥2): card | commander | stratagem   → stays in AWAIT (cardPlayed = true)
  Action (exactly 1): move | attack | rest | pass(only if no move/attack) | skill | surrender
  → RESOLVE
RESOLVE: apply → events → isOver? → END_GAME
END(side):
  clear status.stun/pacified on side's pieces ; guard effects keep their own expiry
  refill hand to 4 from deck top (played cards were put at the bottom when played)
  if side === 'p2': round += 1 ; if round > dusk (skirmish: > cap) → DUSK/CAP scoring → END_GAME
  ply += 1 ; dieK = 0 ; → TURN_START(other)
AI_THINK: ≥350 ms visible beat (UI); action = ai.choose(state, level, clock) ; → RESOLVE
END_GAME: over = {winner, reason}; emit win
```
Win checks after every resolution, in this order: (1) a King at 0♥ (both → the defender's side wins); (2) WP ≥ target (both → higher; tie → defender); (3) skirmish leader captured / rout; then at END: Dusk or cap.

### 5.4 Combat resolution steps (`resolveAttack`)
```
1  validate: chess-legal capture (Monsoon: sliders ≤2 squares; Ibuki Fog: adjacent only); attacker not stunned/pacified
2  if strike: check type/attackerCls, pay cost, put card at deck bottom, emit card
   if fate: fate -= 1
3  m = odds(state, from, to, {strike, fate})           // includes card modify() hooks and skills (Sutemi +3)
4  face = action.face ?? rng.d20(seed, ply, dieK++) ; (Arjuna/Peach: face2 too, keep higher)
   lastRollPly = ply
5  band: face===1 → riposte ; face===20 || (ichigeki && face===19) → cut ;
         else total = face + m.mod : ≤4 repelled, 5–6 clash, ≥7 hit
6  ranged = attacker.cls==='B' && chebyshev(from,to) ≥ 2 (or Long Shaft / arquebus) ; if ranged && band∈{riposte,clash} → repelled
7  outcome hooks: Ninety Winters (hit|clash → repelled, once); Naginata (clash: attacker takes 0);
                  Kali Kill (hit on non-King → destroy; on King +1 dmg)
   "On a Hit" card triggers (Samurai Hit, Garuda, Kali, Lotus, Tsunami, Stampede) fire on band hit OR cut;
   on a cut the extra damage only matters against a King (a non-King is already slain)
8  damage: riposte → att −1 ; clash → att −1, def −1 ; hit → def −(STR + Samurai Hit/Garuda +1) ;
           cut → def non-King: hp=0 ; King: −(2×STR + Samurai Hit/Garuda/Kali +1)
9  protect: armoured King → hp = max(1, hp − dmg), armour=false if dmg>0 [armourCrack] ; Last Stand → survive at 1 (consume)
10 deaths: remove; captor.captured.push({cls, stars, wp}); captor.wp += WP(cls,promoted)+stars ; owner.spirit = min(6, +1) [Vengeance]
   captor = the side opposite the dead piece's owner, ALWAYS — also for deaths not caused by a combat blow
   (Chaṇḍāśoka self-wound, push/blocked push, Teppō, Arrow Storm, Stampede splash, Kōan Gale, Iron Club, Sutemi removal);
   such deaths award no star (step 12 credits only combat-blow kills)
11 move-in: def dead && att alive && band∈{hit,cut,clash} && !palanquin → attacker to target; pawn on far rank → PROMOTE (never if turncoat)
12 stars: each piece whose combat blow killed (attacker; defender on riposte/clash) +1 (cap 3; Lion Capital +1 more); reaching 3 → legend: maxHp+1, hp+1 [legend]; pawn's first kill → fieldName
13 fate: if dmgDef===0 && band∈{repelled,riposte} && !ranged → attacker side fate = min(2, +1) (tier ≥2)
14 after hooks: Tsunami push, Elephant splash, Lotus push+stun, Samsara reposition (UI target), Yabusame, Niten, Iron Club, Chaṇḍāśoka self-wound
15 log line + chronicle beats ; return events
```
**Push rule** (Tsunami, Lotus, Kōan): direction = sign(dr), sign(dc) from source to target (diagonals stay diagonal); a piece that would leave the board or hit any piece stops and takes 1 damage (Royal Armour applies); pushed pieces never promote; a pushed pawn counts as moved. **Clamp**: every MOD source adds, then the total clamps to ±5.

### 5.5 Card play (Command step)
```
CARD_SELECT(id) → if cost > spirit or cardPlayed → toast reason
  strike → stays selected; attaches to the next Attack declared this turn (strike sheet preview)
  others → TARGETING(target.kind) → legal target set from cards.fx[id].targets(state, side)
TARGET_CHOSEN → apply({type:'card', id, targets}) → spirit −= cost ; card → deck bottom ; fx.play() ; events
CANCEL → back to AWAIT (nothing spent)
```

### 5.6 Campaign state
```text
CampaignState = {
  v:1, kind:'campaign', region:'sekigahara1600', seed:uint32, tick:0,     // tick = RNG ply for campaign rolls
  day:1, hour:0, phase:'day'|'night'|'march'|'tent'|'skirmish'|'ended', marchLeft:0,
  hero:{ id:'musashi', pos:'D5', stats:{steel,shadow,tongue,eye}, wounds, maxWounds, insp, items:[], shots:0,
         skillUsedToday:false, statPoints:0, nextMove1:false, fogbank:false, guide:false },
  silver, heat, heat5Streak:0, standing:{ east:0, west:0, matsuo:0 }, standingSeen:{ east:false, west:false, matsuo:false },
  scale:0, crew:[ { uid, card, lvl, xp } ], stratagems:[], intel:[], districts:{ /*tile:'player'|'bandit'*/ }, takenToday:[],
  patrols:{ aoi1:0, aoi2:0, daiichi1:0, daiichi2:0 },          // loop index
  hunters:[ { id:'h1', faction:'west', pos:'H9', mounted:false, spawnHeat:3 } ],
  markers:['E4','B7','F3','D9'], revealed:{ D5:true, ... }, investigatedToday:{}, usedToday:{}, usedRegion:{},
  missions:{ M1:'none', ... }, jobs:{ J1:'none', ... }, knownJobs:{}, flags:{}, rumoursToday:0,
  encounter:null | { kind, id, stepId, triedOptions:[], tile }, queue:[],           // RESOLVE queue
  skirmish:null | { match:MatchState, lineup, context:{ source, win:[effects], lose:[effects] } },
  travel:null | { path:[tiles] }, log:[], ending:null
};
```

### 5.7 Campaign turn flow (state machine)
```
TURN_START: if pending hunter encounter (hunter on/adjacent after last WORLD) → ENCOUNTER(hunter)
            if heat===5 && heat5Streak>=3 → ENCOUNTER(eliteSquad)
            → AWAIT_MOVE
AWAIT_MOVE: reachable(state) (Dijkstra: budget 2 [+1 horse] over all terrain ∪ budget 3 [+1 horse] over R/L only;
            forest/mountain cost 2 (guide: 1); nextMove1 caps at 1; W impassable; never into a sentry-guarded B8 unless allowed;
            fordStep: if G8 is owned, a path through G8 gets +1 budget, total cap maxStepsFord 5)
            tap tile in reach → MOVE ; tap far tile → travel = planPath() → MOVE(first leg) ; "Stay" allowed
MOVE: hero.pos = tile; reveal adjacent tiles; if B8 && !intel:audience && !(came from A7 && owned:A7) → queue sentry
      queue: [patrol on tile && (heat≥1 || standing≤−2)] → [❓ marker] → [mission/job steps at tile] → [location sheet]
RESOLVE: pop queue → ENCOUNTER / EVENT / LOCATION. Travel stops if the queue is non-empty or a hunter sees the hero.
ACT: exactly one verb or service with a roll/cost (Shop/Use item/Flee are free) ; or End Turn
WORLD: patrols step +1 along loop (active from fromDay); patrol now on hero tile → queue patrol encounter for next TURN_START
       hunters: each takes its steps toward the hero (tie-break: road/L tile → hero's column → north); never W or sanctuary
       heat responses: spawn hunter 1 at 3 (HQ of lower-standing army, tie west), hunter 2 at 4 (other HQ, mounted); despawn when heat < spawnHeat
       hunter slots beaten in a Fight (hunterRemoved) set beaten=true; a beaten slot does not spawn until heat < spawnHeat has occurred
       (that clears beaten) and heat rises to spawnHeat again
       heat5Streak = (heat===5 && hero in open) ? +1 : 0 ; hideout → heat −1   (Lie low resolves in ACT, §4)
       hour += 1 ; M4 deadline check ; if hour === turnsPerDay[day] → NIGHT (day 1–4) or TENT (day 5)
NIGHT: raid d8 (skip if takenToday or flag:denBeaten; a raided district flips to 'bandit' before income)
       → income Σ districts (owned) → upkeep floor(crew/2) (Kozeki −1; can't pay → the lowest-level card deserts, one per Night, and the rest is paid as far as silver goes — GDD §4.12/§4.22 singular) → heal 1 if on owned district/sanctuary
       → heat −1 (floor 2 if east or west standing is −3) → Matsuo drift (scale>0 && east<2 → −1 ; scale<0 && west<2 → +1)
       → missions with deadline:'night' and day===today still 'none' → apply onDeadline → 2 markers (d8 col, d10 row, reroll L/W)
       → takenToday=[] ; usedToday={} ; rumoursToday=0 ; skillUsedToday=false ; intel 'shimazu' expires → autosave
       day 4 → MARCH (marchLeft = 3; Sneak +1; M5 choose card) ; else day += 1, hour = 0
MARCH: like a day turn (move 2, one action, Sneak +1) with: hunters move; hideout −1 Heat applies; no patrol steps or patrol encounters;
       no ❓ events (markers stay); no shops (buy/recruit services hidden); the B8 sentry check applies; when marchLeft hits 0 or endMarch → day 5, hour 0
Definitions: army = east|west|matsuo; army-owned tile = LOCATIONS[t].owner (after ownerFromDayN) ∈ army; HQ closed (standing ≤ −2 with
       that faction) = no NPC lines, mission steps or services on that faction's HQ tile; Standing −3 with east or west = Heat floor 2.
TENT (end of Day 5 Snake): hero on B8/C9 → read scale: ≥4 A ; ≤−4 B ; else Tent Check (§5.9) → SKIRMISH(finaleA|finaleB)
       else → ENDING(bystander)
SKIRMISH: §5.10 ; win → apply win effects / ending ; lose → wound −1, lose effects (finale: retry)
```
**Fallen** (wounds 0, any time): hero → nearest of F6 / D7 / owned D5 by Chebyshev distance (ties F6); wounds = max; silver = floor(silver/2); heat = 0; horse removed; hour += 1 (if that ends the day, run NIGHT); crew captured in the fight that caused it are already removed.

### 5.8 Encounter flow
```
OPEN(card) → visible options = options.filter(when) ; each with computed { need, p, price, disabledReason }
CHOOSE(option):
  price/cost → pay or disabled ; sure → APPLY(ok)
  roll → face from rng.d20(seed, tick, k) or table keypad ; Okuni/Peach advantage → 2 faces
  RESULT: ok/fail (+crit/fumble) ; if fail && insp>0 → offer Reroll (stays until chosen) ; APPLY effects
  fight → SKIRMISH(lineup) → result → APPLY(win|lose)
  leave → CLOSE
APPLY: interpret effects ; if effect closes (pass, stepAway, endTurn, fightNow) → CLOSE ; else stay open (triedOptions += id)
```

### 5.9 Finale (M6)
`tentCheck(option:'east'|'west', verb:'talk'|'intimidate')`: DC 14, stat TONGUE (talk) or STEEL (intimidate), bonuses: `+standing.matsuo`, `+2 intel:terms`, `+2 flag:m3ito (east only)`, `+1 intel:kikkawa (east only)`. Success → chosen finale with 2 violet pawns; failure → `finaleA` without violet pawns. Finale lose → hero wounds = max, replay. Finale win → `ENDINGS[A|B]`; Bystander → `ENDINGS.bystander`. Then `phase='ended'`, Renown awarded (§2.5 `RENOWN.campaign`), epilogue cards.

### 5.10 Skirmish bridge
```
buildSkirmish(campaign, lineupId, { initiator }) → MatchState:
  cfg.board='skirmish6', tier=1, mode='skirmish', armies { p1:'crew', p2:lineup.faction }, ai { p2:'veteran' }
  P2 pieces from lineup.enemy (lvl += 1 on days 4–5 if scale; 'H' = max(1, heat−1); battleLine plus:1; replaceUnless/removeIf flags)
  P1 = hero (cls K, King stats, armour, lvl = 1+floor(steel/2), skill = hero skirmish skill, crewUid:'hero')
       + chosen crew (≤7, deploy tray; auto: hero c1, pawns row 2 left→right by level, others row 1) + allies/violet pawns on row 2
       crew L4+ → maxHp +1 ; crew skills from CREW[card].skill when lvl ≥ 3 (uses doubled / upgraded at L5)
  ambush → enemy may use ranks 4–6 and deploys after the player
  terrain → forest (+1 GRD to a defender on it), palisade (+2), water (impassable), ford (attacker on it −1 MOD)
  stratagems → available in the card slot (cost 0, single use, consumed from campaign.stratagems)
  victory: leader captured | rout (captured ≥ ceil(n/2) of the other side's starting pieces; hero counts for the player)
  cap: after round cap → higher WP; tie → side that did not initiate
result → { won, capturedCrewUids, xpGains:{ uid:n } } → campaign: remove captured crew if lost; XP +1 per capture, +1 each if won;
         stars reset; hero wound −1 if lost (retreat: no wound)
```

---

## 6. Card, commander and skill behaviour (`js/cards.js`)

Each entry in `CARD_FX[id]` implements a subset of:
`targets(state, side) → [targetSets]` · `modify(ctx)` (adds to MOD breakdown before the roll; ctx = {state, att, def, from, to, add(label,v), flags}) · `outcome(ctx)` (may change band/damage) · `after(ctx)` (post-combat) · `play(state, side, targets, rng) → events` · `aiScore(state, side) → { value, targets }` (expected hearts swung × piece value; ≤ 1 ms).

| Card | Hook | Implementation notes |
|---|---|---|
| Katana Strike | modify | +2 |
| Kachidoki | after | if defender destroyed: spirit +2 (cap 6) |
| Naginata Slice | modify, outcome | +1; band clash → attacker damage 0 |
| Samurai Hit | outcome | band hit → +1 damage |
| Teppō Volley | targets, play | enemy pieces with ≥1 own pawn in 8-neighbourhood; face = d20 + count; ≥11 → 1 damage; armour applies; no riposte |
| Sekigahara Fog | play | effect `{kind:'modVsOwner', v:-2, owner, expires:'ownerNextTurn'}` |
| Nagashino Stakes | play | effect `{kind:'modVsOwner', v:-4, attackerCls:['N']}` |
| Fushimi Last Stand | targets, play | piece.lastStand = true until owner's next Dawn |
| Hatamoto Guard | play | own King guard +2 until owner's next Dawn |
| Tea Ceremony | targets(upTo2Own wounded), play | heal 1 each (≤ maxHp) |
| Minamoto Strike | modify | remove the GRD, Fort and negative Support components from the breakdown |
| Tsunami Blow | after | on hit: up to 3 other enemies adjacent to the target (player picks; AI picks highest value), push away from target |
| Kōan Gale | targets, play | enemy non-King within Chebyshev 2 of any own piece; push up to 2 toward its home rank (P2 home = top) |
| Iga Shinobi | targets, play | two own non-King within Chebyshev 3; pawns can't land on rank 1/last |
| Arrow Storm | targets, play | 2×2 blocks with ≥1 square within Chebyshev 2 of an own Bishop (none → unplayable); one d20 per enemy piece inside (k increments); ≥11 → 1 damage |
| Chaṇḍāśoka's Rage | modify, after | +3; if defender survives and attacker alive → attacker −1 |
| Royal Road | targets, play | own pawn whose forward square is empty and is not on the far rank → step 1 (so it never promotes) |
| Kautilya's Spies | play | remove all effects with owner = opponent and kind from a Spell; if none → spirit +1 |
| Arjuna Spirit | modify | flag `advantage` (two faces, keep higher); bishop only |
| Garuda Kick | modify, outcome | +1; knight attacker & hit → +1 damage |
| Lotus Bash | outcome, after | hit && defender alive → push 1 away; status.stun = true |
| Tiger Rage | modify | +2 × (maxHp − hp), max +4 |
| Samsara Spin | after | attacker alive && not moved in → move to a chosen empty adjacent square |
| Lion Capital Banner | modify, after | +1; on kill +1 extra star |
| Strī Bodyguard | play | King guard +2 until next Dawn; King heal 1 |
| Dhamma Shield | targets, play | effect `{kind:'modVsPiece', pieceId, v:-3}` |
| Guru's Blessing | targets, play | heal 2 |
| Elephant Stampede | after | knight attacker & hit → up to 2 other enemies adjacent to the target take 1 damage (armour applies) |
| Monsoon of Kalinga | play | effect `{kind:'slideLimit', v:2, vs:'opponent', cls:['B','R','Q']}` (legalMoves honours it) |
| Kali Kill | outcome | hit: non-King → destroy; King → +1 damage |
| **Kobayakawa Defects** | targets, play | enemy P, or N/B with hp===1, adjacent to any own piece; side/army flip; `turncoat=true`; pawn direction follows new side; a turncoat pawn never promotes (it stops on the far rank); `exhausted` for this turn |
| **Dhamma Vijaya** | targets, play | heal 1 on up to 3 own pieces (player picks; AI: lowest hp/maxHp first); every enemy adjacent to own King → status.pacified |
| Sutemi (skill) | modify, after | +3; if target not destroyed → remove the pawn (captured by defender's side) |
| Long Shaft | legalMoves | orthogonal distance-2 attack over an empty square, ranged |
| Yabusame | after | survived && not moved in → optional 1-square move |
| Ninety Winters | outcome | first hit/clash against him → repelled (uses) |
| Kabuki Swap | action | swap with a friendly piece within Chebyshev 2 |
| Niten | after | on kill → the same piece may make one more attack immediately (no card) |
| Arquebus shot | action | straight line ≤3, blocked by pieces; attack with +2 MOD, ranged |
| Palanquin | legalMoves | the piece has attacks but no quiet moves; never moves in |
| Iron Club | after | on kill → each enemy adjacent to Genba's square: d20 ≥ 11 → 1 damage |
| Ibuki Fog (strat) | play | effect `{kind:'adjacentOnly', vs:'opponent', expires:'twoOpponentTurns'}` |
| Nangū Blessing | play | all own pieces hp = maxHp |
| Signal Smoke | play | flag: this turn's action = two moves of one piece, ≤1 attack |
| Kunitomo Volley | play | choose a rank; up to 4 enemy pieces on it (nearest to the hero first), each d20 ≥ 11 → 1 damage |
| Turncoat's Letter | play | adjacent enemy pawn; d20 + hero TONGUE ≥ 14 → side flip |
| Peach | play | flag advantage on the next attack this skirmish |

**AI card scoring** (`aiScore`): value = Σ (expected hearts removed × target value) + Σ (expected hearts saved × 0.8 × own value) − cost × 0.25 × 3. Strikes are scored inside the attack enumeration as Δ(EV) of the paired attack.

---

## 7. RNG, determinism and undo (`js/rng.js`)
```js
function hash32(a, b, c) {
  let h = (a ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA77)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7FEB352D) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x846CA68B) >>> 0; h ^= h >>> 16;
  return h >>> 0;
}
function d20(seed, ply, k) { return 1 + (hash32(seed, ply, k) % 20); }
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
```
- Match dice: `d20(cfg.seed, state.ply, state.dieK++)`. Campaign dice: `d20(seed, state.tick, k)`; `tick` increments once per resolved option/move. The d8/d6/d10 rolls use `1 + hash32(...) % n` with the same keys.
- Table-dice mode: the action carries `face`; the engine uses it, still increments `dieK`, logs "table die".
- **Undo** (vs AI and hot-seat): the UI keeps a stack of `{state, events}` snapshots taken at the start of each human turn. `canUndo` is true only if `state.lastRollPly < snapshot.ply` (no die rolled since that human turn began, by either side). Undo restores the snapshot (reverting the human action and the AI reply). In hot-seat, undo is available until the curtain drops. Campaign: undo only the last MOVE before anything resolved.
- Replay determinism test: same seed + same action list → deep-equal states.

---

## 8. AI (`js/ai.js`)

### 8.1 Evaluation (from side S's point of view)
```
value(piece) = base[cls] × (0.5 + 0.5 × hp/maxHp) + 0.4 × stars          base: P 1, N 3 (Gajasena elephant 3.5), B 3, R 5, Q 8
material     = Σ own value − Σ enemy value
king         = −4 × (ownKing.maxHp − hp) + 4 × (enemyKing.maxHp − hp) + 1.5 × (ownKing.armour − enemyKing.armour)
kingDanger   = − Σ over enemy pieces that can attack own King next turn: odds.hit × STR × (armour ? 1 : 3)
wpRace       = 1.2 × (ownWP − enemyWP) + 3 × [ownWP ≥ target − 2] − 3 × [enemyWP ≥ target − 2]
spirit       = 0.3 × (ownSpirit − enemySpirit) ; fate = 0.4 × (ownFate − enemyFate)
forts        = 0.5 × forts held (×2 in the last 4 rounds before Dusk)
dusk         = after round dusk−4: 1.5 × (ownDuskScore − enemyDuskScore)
mobility     = 0.03 × own legal moves (Veteran/Warlord root only)
terminal     = ±1000 (King dead, WP target reached, skirmish leader/rout)
```
Expected value of an action = Σ over the 5 bands of `p(band) × Eval(state after band)` (Repelled and Riposte share one child that differs only in attacker hearts). Card candidates come from `aiScore` (top 3 non-strike cards with their best targets) plus each attack paired with ≤2 affordable strikes.

### 8.2 Levels
| Level | Algorithm | Notes |
|---|---|---|
| Rookie | 1-ply EV; softmax with T = 1.5 over all actions; random affordable card on 35% of turns (Tier ≥2); never Commander; never attacks below 45% except a King | < 30 ms; Training wheels: no cards while the human trails by ≥4 WP |
| Veteran | 1-ply EV − 0.8 × (opponent's best single-reply EV against the resulting position, 1-ply); best action 85%, second 15% (seeded); Fate if it raises kill chance on a target with value ≥3 or the King; Commander if its aiScore ≥ 4 | < 80 ms; also the skirmish AI (uses Stratagems with value ≥ 1.5) |
| Warlord | depth-2 expectimax: own action (beam 12 by 1-ply EV) → chance → opponent reply (beam 8 by their 1-ply EV, they maximise) → chance → Eval; ε = 0.05 seeded tie-break; hard budget 250 ms via the injected clock, falling back to the best completed 1-ply ranking | synchronous, after one rAF with the "thinking" dots painted |

The AI never reads hidden information (the opponent's hand order); it uses the same `odds()` and the same dice keys.

*Note 2026-12-01 (ai.js as built):* Warlord's beams are **16 own × 12 replies** (not 12 × 8): the P9 knob "search depth"; Warlord vs Veteran measured 62 % (6×6 T3, n = 400) and decisions take ~25 ms median, so the 250 ms cap holds. Replies are searched **without the opponent's cards or Strikes** (their hand is hidden; Fate is public); a depth-2 leaf adds ½ × the side to move's best capture (quick EV) as a horizon patch. Non-Strike cards, the Commander and stratagems are enumerated per id with `aiScore`'s targets, each followed (per dice branch: success/failure from the roll's need) by its 2 best 1-ply actions and the 3 best plain actions, all at depth 2. Eval additions to §8.1 (small): pawn advance, minor-piece development and centre, King shelter 0.12 per adjacent ally (≤ 3), King off its home rank −0.25 per rank; Spirit weight 0.15 (not 0.3) and a 6th point counts as 5 (it would waste the next Dawn). `ai.choose(state, level, clock, opts)` and `ai.choose(state, {level, clock, budget, trainingWheels})` both work; a card is returned before the action.

---

## 9. Asset mapping (`assets/`)

| File | Use | Token crop `{x, y, scale}` |
|---|---|---|
| units/jp-shogun-ieyasu.webp | Ieyasu token (BC King; campaign East leader) | 50% 18% 1.7 |
| units/jp-ieyasu-alt.webp | Ieyasu portrait (inspect, campaign dialogue, setup card) | — |
| units/jp-king.webp | Ishida Mitsunari (campaign West leader) | 50% 18% 1.7 |
| units/jp-queen.webp | Onna-musha (BC Queen class) · Okuni (campaign hero / crew) | 50% 18% 1.7 |
| units/jp-rider.webp | Ii Naomasa (BC Knight b1; campaign) | 44% 16% 1.55 |
| units/jp-cavalry-shingen.webp | Honda Tadakatsu (BC Knight g1) · hired rider / generic knight class skin (campaign) | 44% 16% 1.55 |
| units/jp-archer.webp | Yumi-gumi (BC Bishop) · Hioki Sakichi · generic archer | 46% 20% 1.6 |
| units/jp-fortress-general.webp | Castellans (BC Rook) · Ōshima Mitsuyoshi · generic rook | 50% 22% 1.5 |
| units/jp-ashigaru.webp | Ashigaru (BC Pawn) · campaign pawns · Genba (green rim) · violet pawns | 50% 18% 1.7 |
| units/jp-ronin-kenshin.webp | Musashi (campaign hero / crew); card art | 50% 18% 1.7 |
| units/jp-young-samurai.webp | Kobayakawa Hideaki; Katana Strike art | 50% 18% 1.7 |
| units/jp-dark-samurai.webp | Shima Sakon; Samurai Hit / Hatamoto Guard art | 50% 18% 1.7 |
| units/in-king.webp | Ashoka | 50% 18% 1.7 |
| units/in-queen.webp | Asandhimitra | 50% 18% 1.7 |
| units/in-elephant.webp | Chandragupta | 44% 16% 1.55 |
| units/in-elephant-rider.webp | Bindusara | 44% 16% 1.55 |
| units/in-archer.webp | Dhanvin (BC Bishop) | 46% 20% 1.6 |
| units/in-brute.webp | Wardens (BC Rook) | 50% 22% 1.5 |
| units/in-warrior.webp | Padāti (BC Pawn) | 50% 18% 1.7 |
| units/in-mace-warrior.webp | Maurya alt pawn skin (Renown 4); Tiger Rage art | 50% 18% 1.7 |
| units/in-spear-maiden.webp | card art (Samsara Spin, Strī Bodyguard); future Region 2 hero Padmā | 50% 18% 1.7 |
| flat/jp-*.webp, flat/in-*.webp | BC class icons (log, captured tray, card corners); campaign flat portraits (Kuroda = jp-shogun-alt, Ōtani = jp-bishop, Hiraoka = jp-king, O-Kiku = jp-pawn, O-Tsuru = jp-queen, Tsuda = jp-knight) | — |
| places/castle-icon.webp | B1 Den marker; generic castle icon | — |
| places/jp-castle-icon.webp | HQ markers (H9, H4, B3, B8) | — |
| places/in-temple-fort.webp | Codex battle page "Kalinga"; Region 2 card | — |
| ui/logo.webp | hub medallion, favicon source | — |
| **never referenced** | jp-kabuto-warlord, jp-musashi-hideyoshi, in-bhairav (duplicates), jp-castle-vector, province-castle (duplicates) | — |

Crops live in `data.js` `CROPS[path]`; the implementer may tune by eye (one line per render). Preload only the two armies in play (`<link rel="preload" as="image">` injected by the setup screen). All `<img>` get `decoding="async"`, `draggable="false"`, `alt` = character name.

---

## 10. UI architecture

### 10.1 Router and screens
Hash routes: `#/hub`, `#/setup`, `#/match`, `#/results`, `#/campaign`, `#/codex`, `#/settings`, `#/rules`, `#/deck`. `history.pushState`; Android/browser back returns to the previous screen; leaving a match goes through the menu sheet ("Leave · progress is autosaved"). Each screen module exports `mount(root, params)` / `unmount()`.

### 10.2 Rendering model
`apply()` returns events; `ui-fx.play(events, {speed})` plays them in order on a single timeline (Web Animations API, returns a Promise); after each event the board re-renders from the post-event state slice, so `fx.skip()` (any tap on the `.skip-catcher`, or any key) jumps to the final state in ≤80 ms and can never desync. Input is locked while the AI thinks or an animation plays (`pointer-events:none` + 4% darkening on the board only).

### 10.3 Input state machine (`ui-input.js`)
```
IDLE --pointerdown on square--> PRESSED(t0, x0, y0) [setPointerCapture]
PRESSED --move > 6 px--> DRAGGING (token in drag layer, +40 px upward offset on touch, legal squares shown)
PRESSED --held 450 ms, move ≤ 8 px--> LONGPRESS → inspect sheet
PRESSED --up < 450 ms--> TAP: own piece → select | dot → move | ringed target → strike sheet | same target again (sheet visible ≥300 ms) → attack | empty → deselect
DRAGGING --up on legal--> move ; on target → strike sheet (a drag never rolls) ; else spring back + illegal haptic
Keyboard: arrows move a dashed cursor; Enter/Space = tap; typed "e2" then "e4" = select + move/target; 1–4 cards; F Fate; R Rest; C Commander; I inspect; T threat; L log; Z undo; M mute; Esc close; ? shortcuts.
```
Board CSS: `touch-action:none; user-select:none; -webkit-touch-callout:none; -webkit-tap-highlight-color:transparent`.

### 10.4 Layout variables and breakpoints
```css
/* phone (default; width < 600, or portrait < 760) */
--sq: min( (100vw - 16px - 6px) / var(--n), (100dvh - 380px) / var(--n) );   /* 46px @390×844, 61px @390 on 6×6 */
@media (max-width:380px)  { --frame:0px; --sq: min( (100vw - 8px) / var(--n), (100dvh - 380px) / var(--n) ); }  /* 44px @360 */
@media (max-height:740px) { --frame:0px; --sq: min( (100vw - 8px) / var(--n), (100dvh - 288px) / var(--n) ); }  /* compact: 44px @360×640, 47px @390×664 */
/* 288 = merged top bar/opponent strip 48 + merged context/player strip 44 + hand 136 (64×92 cards) + 60 safe areas/gaps */
/* tablet landscape 600–1023 */
@media (min-width:600px) and (orientation:landscape) { /* board left sized to height; 340px column right */ }
/* desktop ≥ 1024 landscape */
@media (min-width:1024px) and (orientation:landscape) {
  --rail: clamp(300px, 25vw, 420px);
  --sq: min( (100dvh - 276px) / var(--n), (100vw - 2 * var(--rail)) / var(--n) - 4px );  /* 78px @1440×900 */
}
--token: calc(var(--sq) * .88);  .token[data-small] when --token < 48px → pills instead of pip arcs
```
z-index: board 1 · hints 2 · tokens 3 · fx 10 · drag 20 · sheets 40 · toasts 50 · pass curtain 60 · menus 70 · tutorial coach 80.
Animate only `transform`/`opacity`; `will-change:transform` only on `.board` during a combat sequence; particle nodes pooled (≤40).

### 10.5 `css/tokens.css` (complete list of custom properties)
```css
:root{
  --table-0:#0D0805; --table-1:#1E140E; --table-2:#2B1D14; --table-3:#3A281B; --table-line:#4A3423;
  --brass:#C9A24A; --brass-hi:#E8C877; --brass-lo:#8C6A26; --paper:#F2E6CC; --paper-2:#E6D5B0; --paper-edge:#CBB78E;
  --ink:#2A1E14; --ink-2:#5A4632; --text-hi:#F5ECDD; --text-mid:#CDBFA8; --text-lo:#9A8A72; --seal:#C0392B;
  --tk-base:#141014; --tk-base-2:#3A1A22; --tk-rim:#B3122E; --tk-rim-hi:#E0384F; --tk-pin:#D4AF37; --tk-ui:#9E1027; --tk-ui-text:#FFF3E6;
  --mr-base:#F4EBD8; --mr-base-2:#FFF6E2; --mr-rim:#F29F05; --mr-rim-hi:#FFC247; --mr-pin:#0E7C86; --mr-pin-hi:#21A7B3; --mr-ui:#D98A00; --mr-ui-text:#1F1408;
  --sq-light:#DCC59A; --sq-dark:#A47A4E; --coord-on-light:#7A5A38; --coord-on-dark:#EAD9B5; --fort:#8E8A80; --fort-edge:#5F5B53; --frame:#3B2616; --frame-cap:#C9A24A;
  --sel:#FFD166; --dot:rgba(28,18,10,.40); --trail:rgba(255,209,102,.30); --trail-ink:rgba(42,30,20,.55); --threat:rgba(210,69,59,.24); --peril:#FF3B30;
  --odds-good:#3FA34D; --odds-mid:#E0A21B; --odds-bad:#D2453B; --pill:#1B1410;
  --band-riposte:#1B1B1B; --band-repelled:#8C8C8C; --band-clash:#E07B24; --band-hit:#3FA34D; --band-cut:#E8C14A;
  --legend:#E8C14A; --heart:#E5484D; --disabled:rgba(245,236,221,.35);
  --f-east:#D4A017; --f-west:#2F6FD6; --f-matsuo:#8E44AD; --f-bandit:#5A7D5A; --hero-rim:#FFFFFF;
  --map-road:#E9DDBF; --map-paddy:#C9A65A; --map-forest:#4E6B3F; --map-mountain:#7D7466; --map-river:#4F7FA3;
  --type-strike:#B23A2E; --type-tactic:#2E6E8E; --type-spell:#6A4C9C; --type-rally:#3E8E4E;
  --t-instant:80ms; --t-fast:140ms; --t-base:220ms; --t-slow:360ms; --t-cine:600ms;
  --ease-out:cubic-bezier(.2,.8,.2,1); --ease-in:cubic-bezier(.4,0,1,1); --ease-inout:cubic-bezier(.65,0,.35,1);
  --ease-spring:cubic-bezier(.34,1.56,.64,1); --ease-stamp:cubic-bezier(.17,.89,.32,1.49);
  --r-xs:4px; --r-sm:8px; --r-md:12px; --r-lg:20px; --r-frame:6px;
  --font-title:"Cinzel", Georgia, "Times New Roman", serif; --font-ui:"Alegreya Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  --text-scale:1;
}
html{ font-size:calc(16px * var(--text-scale)); background:var(--table-1); color:var(--text-hi); }
body{ background: radial-gradient(ellipse 70% 55% at 50% 38%, #4A3220 0%, #2B1D14 45%, #140D08 80%, #0D0805 100%); }
@media (prefers-reduced-motion: reduce){ :root{ --t-fast:0ms; --t-base:120ms; --t-slow:120ms; --t-cine:150ms; } }
```

### 10.6 Event → presentation map (`ui-fx.js`)
| Event | Standard (0.9 s path) | Fast | Instant |
|---|---|---|---|
| move | FLIP slide min(140+22·sq, 320) ms; knight arc | 120 ms | none |
| combat | §GDD 6.7 timeline: lunge 0–120, die 80–480, stamp 480–660, resolve 660–900 | die lands 200, stamp 250, total 450 | stamp only 400 ms fade |
| death | 8 clip-path shards 220 ms + tray arc after unlock | shards 120 | fade |
| armourCrack | gong + shield chip splits (300 ms) | 150 | icon swap |
| star / legend / fieldName | star arc 400 / sheen + 12 petals 900 / banner unfurl 300 | halved | text only |
| spirit / fate | pip pop 200 / coin flip 400 | 100 | none |
| card | flip 700 above the strip (AI) or fly to target (player) + 16 ink dots | 300 | none |
| push | slide 160 + bump | 100 | none |
| turn | banner wipe 360 + taiko (your turn) | 200 | none |
| win | results route after 600 ms | 300 | 0 |

### 10.7 Audio (`audio.js`)
`AudioContext` on the first `pointerdown`/`keydown`; then synthesise all cues of GDD §6.9 into `AudioBuffer`s in plain JS (Karplus–Strong and FM computed sample-by-sample at 48 kHz, ≤1.5 s each, ≤6 s total ≈ 1.2 MB of mono float), then `play(cue)` creates an `AudioBufferSourceNode` → SFX gain (0.8) → master (0.6) → `DynamicsCompressor` (−18 dB, 3:1). No DelayNode feedback loops. Haptics via `navigator.vibrate` (feature-detected, Settings toggle) with GDD §6.9 patterns.
*Note 2026-12-01 (audio.js as built):* to fit every §6.9 cue (plus whoosh, card, stamp, shards, promote, undo, illegal, peril, coin, heal) into the 6 s budget, 19 primitives are pre-rendered (5.9 s, 1.1 MB) and cues are composed from them at play time (layering, scheduling, pitch by `playbackRate`, e.g. `kill` = taiko + shatter, `star` = two faction plucks a 5th and an octave up, `dice` = 6–9 scheduled clicks). `play(cue)` also fires the cue's §6.9 haptic pattern.

---

## 11. Save format (`localStorage`)
All reads/writes wrapped in `try/catch`; the game runs fully without storage (private mode). Keys:
```text
'bc1.settings' = { v:1, volume:0.6, muted:false, haptics:true, speed:'standard'|'fast'|'instant', aiSpeed:'normal'|'fast',
                   dice:'app'|'table', textScale:1, reducedMotion:'system'|'on'|'off', trainingWheels:false, threatDefault:false }
'bc1.progress' = { v:1, renown:{ tokugawa:0, maurya:0 }, tier:1, tutorialDone:false, matches:0, wins:0,
                   codex:{ [entryId]:true }, hints:{ [hintId]:true }, hall:{ tokugawa:[], maurya:[] },   // last 20 Legends / named pawns
                   decks:{ tokugawa:[8 ids], maurya:[8 ids] }, lastSetup:{ board, opponent, army, tier, dice },
                   campaign:{ endings:[], timuraji:false, banners:[] }, firstMatchCards:2 }   // full-English card text for the first 2 matches
'bc1.match'    = { v:1, kind:'match', state:MatchState, undo:[snapshots ≤ 2], savedAt }          // after every apply()
'bc1.campaign' = { v:1, kind:'campaign', state:CampaignState, savedAt }                         // after every campaign action and each Night
```
Version mismatch (`v !== 1`) → discard that key with the toast "Saved game from an older version was cleared". Settings → Export/Import writes/reads a JSON file containing all four keys (`<a download>` / `<input type=file>`). Reset progress requires typing `RESET`.

---

## 12. Acceptance criteria and tests

### 12.1 Node unit tests (`node --test tests/`; must all pass)
**odds.test.js**
1. For every class pair × MOD −8…+8: `hit === clamp(70 + 5·clamp(MOD,−5,5), 45, 95)/100`; band face counts match GDD §3.6 strip; all % multiples of 5.
2. Pawn → Pawn at MOD 0: `p = {riposte:.05, repelled:.15, clash:.10, hit:.65, cut:.05}`, `kill = .80`, `bleed = .15`, `need = 7`, headline `{kind:'kill', value:80}`.
3. Pawn → fresh King: `hit .60`, `kill 0`. Queen → King at 2♥ (armour cracked): `kill .70`. Knight → Rook (3♥): `kill .05`.
4. Tier 3 Tokugawa Knight → Maurya Knight (3♥ Gajasena): `p.cut .10`, `kill .10`. Tier 2 (no traits): Maurya knight has 2♥ and `kill .75`.
5. Support: 3 friendly touching the target, 0 enemy → +2; 0 friendly, 4 enemy → −2; Tier 1 → 0.
6. MOD clamp with Legend Queen + Support 2 + Fate = +5, `capped:true`.
7. Volley: bishop 3 squares away, face 1 → band `repelled`, attacker Fate unchanged.

**combat.test.js** (forced faces)
8. Each band × each class; damage = STR; Clash both −1; Riposte attacker −1; a Clash between two 1♥ pawns removes both, both sides +1 Spirit, both capture WP.
9. Royal Armour: Queen face 20 vs armoured King (3♥) → King 1♥, `armour:false`, event `armourCrack`. Heal King to 3 (Guru's Blessing), then Queen face 20 → King dies.
10. Stars: kill +1, cap 3; third star → maxHp +1, hp +1, event `legend`; pawn's first kill → `fieldName` = FIELD_NAMES[army][0].
11. Fate: Repelled (melee) → +1; second → 2; third → stays 2; ranged Repelled → +0; spending → +3 MOD.
12. Promotion on a quiet move to the last rank; on a kill; correct far rank for both sides on 6×6 and 8×8; promoted pawn keeps stars and heals.
13. Castling refused if King or Rook moved or a square between is occupied; tapping a Rook never yields a castle action from the Rook.
14. Push off-board / into a piece → 1 damage; armoured King pushed into a wall → 1♥ min.
14a. Non-blow deaths: a pawn killed by Arrow Storm, Teppō, a blocked push or Stampede splash gives its WP (+★) to the other side and no star; Chaṇḍāśoka's self-wound killing the attacker gives the defender's side the WP; Vengeance +1 to the dead piece's owner.
14b. Samurai Hit on a forced face 20 vs a 3♥ cracked King with a Queen → 5 damage (Cut counts as a Hit); Stampede splash fires on a Cut.

**match.test.js**
15. `newMatch` both boards: piece counts (32 / 24 — 6×6 is 6 back-rank pieces + 6 pawns per side, per the §3.2 diagram and its 17 WP; v1.1 said 22), 6×6 back ranks `RBQKNR` / `RNKQBR`, forts, Spirit start 1/2 → 2/3 after first Dawns, hands of 4.
15a. Royal Road refuses a pawn whose forward square is the far rank; a Turncoat pawn reaching the far rank does not promote; Arrow Storm offers only blocks within Chebyshev 2 of an own Bishop and is unplayable with no Bishop.
16. One card per turn; a card after the action is impossible (the action ends the turn); Commander once per match, counts as the card.
17. WP target ends the game immediately at 10 (8×8) / 7 (6×6); simultaneous → higher WP, tie → defender.
18. Dusk after round 24 / 16: score = WP + forts + enemy King missing hearts (Tier 1: WP only); tie → King's Duel (forced faces).
19. Both Kings die in one Clash → defender's side wins.
20. Tutorial (both armies): every scripted move is in `legalMoves`; forced faces give `hit` then `clash` (MOD +3 Tokugawa / +2 Maurya); each army's card belongs to that army; scripted faces are not table dice.

**cards.test.js** — one fixture per card/commander/skill (35+): legal targets, effect, events; C5 limits (≤1 direct damage per target, ≤4 enemy pieces, never kills an armoured King, Kali Kill the only destroy-on-Hit); deck average 2.125 for both starters; Kobayakawa refuses a 2♥ Knight and a King.

**determinism.test.js** — 500 random legal action sequences (seeded), replayed twice → deep-equal; `d20(1,2,3)` is stable across runs (snapshot value); undo guard: quiet move → AI rolls → `canUndo === false`; quiet move → AI quiet → `canUndo === true` and restore equals the pre-move state.

**ai.test.js** — all levels return a legal action on 200 random positions; Warlord ≤ 250 ms (injected clock) per decision on the 8×8 midgame fixture; Warlord takes a 70% shot at a 1♥ cracked King over a defensive move; Veteran does not attack a 3♥ Rook with a pawn at 65% when the pawn is then hit back at 80%; Rookie never plays the Commander.

**data.test.js** — 30 cards, 15 per army, ids unique, costs 1–4; every `art`/`token` path exists in `game/assets/`; no NEVER file referenced; no two named characters share a token; starter decks ⊂ pool; unlock lists ∪ starter = pool.

**campaign.test.js / dsl.test.js**
21. 25 locations match the `L` tiles; H9 reachable only from G8; patrol loops adjacent and passable.
22. Movement: 2 steps; +1 only if every step on R/L; forest costs 2; horse +1; max 4 (5 through G8 with Kuise owned); W impassable; auto-travel path cost equals the sum of turns.
23. Heat 3 spawns a hunter at the lower-standing army's HQ (tie West = H9 on Days 1–4, B3 on Day 5); Heat 4 spawns a mounted hunter at the other HQ; hunter tie-break deterministic; hunters never enter F6/D7 or W; a hunter beaten at Heat 3 (Heat → 4) does not respawn until Heat has dropped below 3 and returned to 3.
24. Night: raid before income (a raided district pays nothing), income, upkeep floor(crew/2), Kozeki −1, desertion when broke, raid skips districts in `takenToday` and never runs after `flag:denBeaten`, Matsuo drift rule (both directions), M1–M3 not started by their Day's Night become `failed`, Heat floor 2 at Standing −3, 2 markers on valid tiles.
25. Check odds `p = (21 − need)/20` clamped; nat 1 / nat 20; advantage; encounter options attempted once; failure keeps the encounter open unless closing.
26. Every effect and condition string in all data parses; unknown strings throw.
27. Matsuo Scale paths: Musashi West main path ends ≤ −4; Okuni East main path with one East job ends ≥ +4; a mixed path lands in −3…+3 (Tent Check).
28. Fallen: respawn tile, half silver, Heat 0, horse lost, hour +1, no rollback.
29. Skirmish bridge: hero has King stats and level 1+⌊STEEL/2⌋; level edge clamp ±2; Musashi vs an L1 pawn attacks at MOD +2 (hero ATK 1 + edge 1), never +6; cap tie → non-initiator; captured crew removed only on a loss.
30. Finale lineups honour `sakon_wounded` and `kuise_west_win`.

**balance.mc.test.js** (N = 200k) — GDD §8.2 S1–S4 within bands.

### 12.2 Tools
- `node tools/selfplay.js --games 2000 --board sekigahara8|dhauli6 --tier 2|3` prints P1–P11 (GDD §8.3; P2 must pass at Tier 2 and Tier 3 on each board) as a table and exits 1 outside a band. Run before every release; not in the fast test suite.
  *Note 2026-12-01:* also `--workers N` (default 4), `--level`, `--seed`, `--decks starter|random`, `--ladder` (P9), `--json`, `--quiet`. The AI runs without a clock, so a run is reproducible from `--seed`. P11 (campaign finale), P12 (playtest) and P8's deck-share half are not measured by this tool. 1,000 games per board × tier take 2.5–4 min on 4 cores.
- `node tools/econ.js` runs 20k campaign economy simulations (typical / completionist / outlaw) and prints E1–E2.

### 12.3 Browser checks (Playwright; Chromium; viewport and `isMobile` as stated; `?seed=7&speed=instant` test hooks)
**Phone 390×844 (isMobile, hasTouch)**
1. `file://…/game/index.html` and `http://localhost/…` both load with **zero console errors**; no network request except optional fonts.
2. First launch shows "PLAY · Tutorial 90 s"; completing the tutorial script with the scripted taps ends on the results screen; Renown +20 stored.
3. Quick Battle (Dhauli 6×6 vs Rookie): board visible, **no horizontal scroll** (`scrollWidth ≤ 390`), board width ≥ 352 px, each square ≥ 44 px, tokens show pip arcs (D ≥ 48).
4. Sekigahara 8×8: squares = 46 ± 1 px (repeat at 390×664, the Safari-toolbar height: squares 47 ± 1 px, compact strips, no vertical page scroll); tokens show ♥/★ **pills** (D < 48); the thumb zone (hand) does not overlap the board rect; 4 hand cards + Commander/Next column fit within 390 px.
5. Tap a pawn → legal dots appear; tap an enemy in range → strike sheet shows `need 7+`, a Kill or Hit %, and the d20 strip with 20 cells; the board rect is not covered by the sheet.
6. Tap ATTACK → a stamp appears on the target square; input unlocks within 1.0 s at standard speed (measured with `speed=standard`); no modal dialog element exists during the match (`[role=dialog]` count 0).
7. Double-tap on a target within 300 ms of the sheet opening does **not** roll.
8. Undo after a quiet move vs AI restores the board; after any roll the undo button is disabled and shows "Rolls are final".
9. All interactive elements ≥ 44×44 px; no computed font-size < 12 px; reload resumes the match (Continue on hub).
   > Note (UI build): board coordinates render at 12 px, not GDD §6.3's 10 px, because GDD §6.1 (caption ≥ 12, never smaller) and this check both require 12.
10. Campaign: hero select → map with 80 tiles in an 8-wide grid, Peek sheet ≈160 px, top bar shows Day/Hour, silver, Heat pips; tapping D4 then End advances the Hour; an encounter row shows "need N+ · %".
11. 360×640: match board 352 px wide, total layout ≤ 640 px tall without vertical page scroll; campaign map tiles ≥ 44 px, Peek 112 px.

**Desktop 1440×900**
12. Three columns (≈360 / 720 / 360); board squares 78 ± 2 px; left rail shows the Chronicle log and captured trays; right rail shows "Your army".
13. Hovering an enemy in range shows the strike panel in the right rail; Space attacks; keyboard notation `e2` `e4` moves a pawn; `T` toggles threat view; `Z` undoes; `M` mutes.
14. Grayscale screenshot (CSS `filter:grayscale(1)` on `<html>`): Tokugawa and Maurya tokens differ in rim silhouette (snapshot diff of the rim SVG ids `#rim-tk` / `#rim-mr`).
15. Rules page prints (emulate `print` media) with the board diagram, Clash strip and all 30 cards visible.
16. Lighthouse accessibility ≥ 95 on hub, setup and match (CI optional).

### 12.4 Definition of done (v1)
- All 12.1 tests pass; 12.3 checks pass at both viewports; self-play P1–P4 inside bands on both boards (or the knob changes are recorded in the GDD).
- Battle Chess: tutorial, Quick/Custom battle, 3 AI levels, Tiers 1–3, both armies, both fields, hot-seat Pass mode, table dice, undo, results with Chronicle, Codex, Renown unlocks, Settings, rules page.
- Campaign Region 1 Lite as GDD §4.25, both endings and Bystander reachable (test 27), autosave/resume.

---

## 13. Build order (gates, not dates)
1. **G1 Engine** — `util`, `rng`, `data`, `engine`, `cards`, tests 1–20 + cards + determinism; `tools/selfplay.js` runs.
2. **G2 Hero match** — phone portrait match screen: board, tokens, hints, strike sheet, 0.9 s fx, hand, AI (3 levels), hub, setup, results. Then desktop layout.
3. **G3 Hero polish** — tutorial, Codex, Renown, audio/haptics, hot-seat Pass mode, table dice, undo, settings, rules page, a11y. **Battle Chess shippable.**
4. **G4 Campaign Lite** — `data-campaign`, `campaign.js` + DSL tests, map UI, encounter sheet, skirmish bridge on the frozen engine, M1–M6, jobs, events, endings.
5. **G5 Tuning** — self-play and economy runs; adjust only the documented knobs; update both docs.
