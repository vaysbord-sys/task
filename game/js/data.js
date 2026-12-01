/* TIMURAJI · Battle Chess — data.js (BC.data)
 * Battle Chess data. Every literal in the first part is BUILD_SPEC §2.1–§2.5 verbatim (restating GDD §3);
 * the tail adds derived tables used by the engine (WP, AI base values, CODEX battle pages, helpers).
 * Asset paths are relative to game/assets/. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js','./i18n.js','./rng.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* missing file */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  // ===================== BUILD_SPEC §2.1–§2.5 (verbatim) =====================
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
    3: { support:true,  forts:true,  cards:true,  fate:true,  volley:true,  duskExtras:true,  traits:true,  commander:true,  deckbuilder:true,  statuses:true },
    // ---- v2 (REDESIGN §2.1 E1): the only tiers the v2 UI creates. No forts, no Riposte, no Rest; promotion is always a Queen.
    //      An undefined riposte/rest flag means true, so tiers 1–3 above keep their legacy rules.
    basic: { support:false, forts:false, cards:false, fate:false, volley:false, duskExtras:false, traits:false, commander:false, deckbuilder:false, statuses:false,
             riposte:false, rest:false, autoQueen:true, fixedDeck:false, tutorialCards:false },
    quick: { support:false, forts:false, cards:true,  fate:false, volley:false, duskExtras:false, traits:false, commander:false, deckbuilder:false, statuses:false,
             riposte:false, rest:false, autoQueen:true, fixedDeck:true,  tutorialCards:false }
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
      deck:['katanaStrike','kachidoki','samuraiHit','minamotoStrike','sekigaharaFog','nagashinoStakes','hatamotoGuard','fushimiLastStand'],   // v2 fixed deck (REDESIGN §2.3)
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
      deck:['chandashokaRage','lionCapital','garudaKick','kaliKill','striBodyguard','kautilyaSpies','dhammaShield','gurusBlessing'],   // v2 fixed deck (REDESIGN §2.3)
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
    tsuda:           { name:'Tsuda Hanbei', kind:'named', fictional:true, token:'units/jp-archer.webp',
                       hook:'Fictional: the horse thief of Tarui.',
                       facts:['Tarui was a post station on the Nakasendō.','Both armies requisitioned post-station horses.'], source:'Fiction' },
    genba:           { name:'Tetsubō Genba', kind:'named', fictional:true, token:'units/jp-ashigaru.webp',
                       hook:'Fictional: an ex-ashigaru captain of the Gifu garrison turned bandit chief.',
                       facts:['Gifu Castle fell to the Eastern vanguard on 29 Sep 1600.','Ochimusha-gari, hunting fleeing samurai for armour and heads, followed every battle.'], source:'Fiction; Gifu from standard histories' },
    kuroda:          { name:'Kuroda Nagamasa', dates:'1568–1623', kind:'named', token:'flat/jp-knight.webp', flatToken:true,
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
  // flat/jp-shogun-alt.webp is unused: it is nearly the same face as flat/jp-king.webp (Hiraoka), so Kuroda rides (flat/jp-knight).
  // NEVER referenced (byte-identical duplicates): units/jp-kabuto-warlord.webp, units/jp-musashi-hideyoshi.webp, units/in-bhairav.webp,
  // places/jp-castle-vector.webp, places/province-castle.webp.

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
    dusk:       'Dusk fell on round {round}; the {army} held the field on points, {name}.',
    duel:       'Dusk fell on round {round} with the field even; the {army} won the King\'s Duel.'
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
  /** v2 guided first match (REDESIGN §4.10): the standard 6×6 setup, tier 'basic', no cards. `line` is an i18n key.
   *  wait.select = the square to tap · wait.move/attack = [from, to] · ai.move = a scripted reply · auto = ms before the next step. */
  const TUTORIAL = {
    board:'dhauli6', tier:'basic', mode:'tutorial', seed:1600, ai:'rookie', human:'p1',
    steps:[
      { id:'select', line:'guide.tapTroop', pointer:'c2', wait:{ select:'c2' } },
      { id:'move',   line:'guide.move',     pointer:'c3', wait:{ move:['c2','c3'] } },
      { id:'aiMove', ai:{ move:['d5','d4'] } },
      { id:'attack', line:'guide.attack',   pointer:'d4', wait:{ attack:['c3','d4'] }, forceFace:14, expectBand:'hit', caption:'fx.need' },
      { id:'goal',   line:'guide.goal', vars:{ n:7 }, pointer:'crowns', auto:2500, end:true }
    ]
  };
  /** the tutorial script for the chosen army (v2: the same for both armies; kept for callers of the v1 API) */
  function tutorialFor(army) {
    return Object.assign({}, TUTORIAL, { army: army || null, steps: TUTORIAL.steps.map(function (st) { return Object.assign({}, st); }) });
  }



  // ===================== v2 roster: every troop is a named character (REDESIGN §7) =====================
  // Display-only: the engine stamps p.rid / p.persona on standard-board pieces in newMatch and never reads them for rules.
  const ROSTER = {
  tokugawa: {
    K: { sq8:'e1', art:'jp-shogun-ieyasu', mirror:false, real:true, dates:{ en:'1543–1616', ru:'1543–1616' },
         name:{ en:'Tokugawa Ieyasu', ru:'Токугава Иэясу' }, title:{ en:'The Patient Shogun', ru:'Терпеливый сёгун' },
         trait:{ en:'Patient', ru:'Терпеливый' },
         bio:{ en:'Waited forty years, then won all Japan in one foggy morning at Sekigahara, 21 October 1600.', ru:'Сорок лет ждал своего часа — и за одно туманное утро при Сэкигахаре, 21 октября 1600 года, получил всю Японию.' } },
    Q: { sq8:'d1', art:'jp-queen', mirror:false, real:false,
         name:{ en:'Kaede of Numata', ru:'Каэдэ из Нуматы' }, title:{ en:'Gate-Keeper', ru:'Хранительница врат' },
         trait:{ en:'Unyielding', ru:'Непреклонная' },
         bio:{ en:'Lady Komatsu\'s sworn blade. In 1600 they barred Numata\'s gate to the West.', ru:'Клинок госпожи Комацу. В 1600 году они заперли ворота Нуматы перед Западом.' } },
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
         trait:{ en:'Ruthless', ru:'Беспощадный' },
         bio:{ en:'Chaṇḍāśoka, before Kalinga. The remorse came later.', ru:'Чандашока до Калинги. Раскаяние придёт потом.' } },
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

  Object.keys(ROSTER).forEach(function (army) {
    Object.keys(ROSTER[army]).forEach(function (slot) { const e = ROSTER[army][slot]; e.id = army + '.' + slot; e.army = army; e.slot = slot; });
  });
  /** the roster slot of the piece standing on `sq` in a start position: same-class pieces of that army sorted by file a→h
   *  (K and Q have no number; 6×6 uses K, Q, N1, B1, R1, R2, P1..P6). `pieces` = [{sq, cls, army}] for the whole start. */
  function slotsFor(pieces, size) {
    const out = {}, groups = {};
    pieces.forEach(function (p) { const k = p.army + '|' + p.cls; (groups[k] = groups[k] || []).push(p); });
    Object.keys(groups).forEach(function (k) {
      const g = groups[k].slice().sort(function (x, y) { return fileOf(x.sq) - fileOf(y.sq) || rankOf(x.sq) - rankOf(y.sq); });
      g.forEach(function (p, i) { out[p.sq + '|' + p.army] = (p.cls === 'K' || p.cls === 'Q') ? (i === 0 ? p.cls : null) : p.cls + (i + 1); });
    });
    return out;
    function fileOf(q) { return q.charCodeAt(0) - 97; }
    function rankOf(q) { return parseInt(q.slice(1), 10); }
  }
  /** REDESIGN §7.1: 'K'|'Q'|'N1'…|'P8'|null. Uses the slot stamped at newMatch (p.rid); else re-derives it from the
   *  start square in piece.id ('<side>-<startSq>') against the standard start position of that board. */
  function rosterSlot(state, piece) {
    if (!piece) return null;
    if (piece.rid) return piece.rid.split('.')[1] || null;
    const sq = typeof piece.id === 'string' ? piece.id.split('-')[1] : null;
    const B = state && state.cfg && BOARDS[state.cfg.board];
    if (!sq || !B || B.custom || !ROSTER[piece.army]) return null;
    const side = piece.side || piece.id.split('-')[0], N = B.size, start = [];
    const back = N === 8 ? B.back : (side === 'p1' ? B.backP1 : B.backP2), r = side === 'p1' ? 1 : N, pr = side === 'p1' ? 2 : N - 1;
    for (let c = 0; c < N; c++) {
      const f = String.fromCharCode(97 + c);
      start.push({ sq: f + r, cls: back[c], army: piece.army }, { sq: f + pr, cls: 'P', army: piece.army });
    }
    const slot = slotsFor(start, N)[sq + '|' + piece.army];
    return slot || null;
  }
  /** the ROSTER entry for a piece (standard boards), or null (campaign pieces use piece.name / crewUid) */
  function rosterFor(state, piece) {
    if (piece && piece.persona) return piece.persona;
    const slot = rosterSlot(state, piece);
    return slot && ROSTER[piece.army] ? (ROSTER[piece.army][slot] || null) : null;
  }

  /** Everything the UI shows about a troop (name tag, character card, cinematic plates), resolved to plain strings in
   *  `lang` (default: the current BC.i18n language). Works for roster troops and campaign pieces (piece.name/skin). */
  function pieceInfo(state, piece, lang) {
    if (!piece) return null;
    const L = lang || (BC.i18n ? BC.i18n.lang() : 'en');
    const tx = function (o) { if (o == null) return ''; if (typeof o === 'string') return o; return o[L] || o.en || ''; };
    const tk = function (key, en) { if (BC.i18n) { const d = BC.i18n.DICT; return (d[L] && d[L][key]) || (d.en && d.en[key]) || en; } return en; };
    const e = rosterFor(state, piece), C = CLASSES[piece.cls] || CLASSES.P;
    const clsName = tk('cls.' + piece.cls, C.name);
    return {
      id: piece.id, rid: piece.rid || (e ? e.id : null), slot: e ? e.slot : null, army: piece.army, side: piece.side,
      cls: piece.cls, clsName, glyph: C.glyph,
      name: piece.name ? tx(piece.name) : (e ? tx(e.name) : clsName),
      title: piece.promoted && e ? tk('match.captain', 'Captain') : (e ? tx(e.title) : ''),
      trait: e ? tx(e.trait) : '', bio: e ? tx(e.bio) : '', dates: e && e.dates ? tx(e.dates) : '', real: !!(e && e.real),
      art: piece.skin || (e ? 'cut/' + e.art + '.webp' : null), mirror: !!(e && e.mirror),
      hp: piece.hp, maxHp: piece.maxHp, stars: piece.stars || 0, legend: (piece.stars || 0) >= STAR_CAP, kos: piece.kos || 0,
      king: piece.cls === 'K', armour: !!piece.armour, armourBroken: piece.cls === 'K' && !piece.armour, promoted: !!piece.promoted,
      stats: { health: piece.maxHp, damage: C.str, aim: 5 * C.atk, guard: 5 * C.grd }
    };
  }
  // the roster's {en,ru} strings also live in the i18n dictionary as roster.<army>.<slot>.<field> (for tests and tools)
  if (BC.i18n && BC.i18n.extend) {
    const dict = { en: {}, ru: {} };
    Object.keys(ROSTER).forEach(function (army) {
      Object.keys(ROSTER[army]).forEach(function (slot) {
        const e = ROSTER[army][slot];
        ['name', 'title', 'trait', 'bio', 'dates'].forEach(function (f) {
          if (!e[f]) return;
          dict.en['roster.' + army + '.' + slot + '.' + f] = e[f].en; dict.ru['roster.' + army + '.' + slot + '.' + f] = e[f].ru;
        });
      });
    });
    BC.i18n.extend(dict);
  }

  // ===================== derived tables (engine helpers) =====================
  /** WP when captured (GDD §3.3 / §3.8): promoted Queen 3, promoted Knight 2 follow the new class. */
  const WP = {};
  Object.keys(CLASSES).forEach(function (k) { WP[k] = CLASSES[k].wp; });
  /** AI base values (BUILD_SPEC §8.1); Gajasena elephant 3.5; King is priced by the King term, not material. */
  const BASE_VALUE = { P:1, N:3, B:3, R:5, Q:8, K:0 };
  const ELEPHANT_VALUE = 3.5;
  const SPIRIT_START_DEFAULT = { p1:1, p2:2 };
  const COMMANDER_COST = 5;
  const SPELL_TYPES = ['spell'];     // card types whose effects Kautilya's Spies can end

  /** §2.6 Codex: battle pages + category list. Entries are generated by the UI from CHARACTERS / CARDS / region data. */
  const CODEX = {
    categories: [
      { id:'people',  name:'People',  from:'CHARACTERS (every entry with a hook)' },
      { id:'cards',   name:'Cards',   from:'CARDS (30) + COMMANDERS (2)' },
      { id:'battles', name:'Battles', from:'CODEX.battles' },
      { id:'places',  name:'Places',  from:'region1 LOCATIONS (25), text = sentence' },
      { id:'endings', name:'Endings', from:'region1 ENDINGS (3) + the Timuraji' }
    ],
    battles: [
      { id:'battle-sekigahara', name:'Sekigahara', army:'tokugawa', board:'sekigahara8',
        text:'21 Oct 1600 · fog until ~8:00 · ~160,000 men · Kobayakawa\'s noon defection', art:'units/jp-shogun-ieyasu.webp' },
      { id:'battle-kalinga', name:'Kalinga', army:'maurya', board:'dhauli6',
        text:'c. 261 BCE · Rock Edict XIII · Dhauli edicts', art:'places/in-temple-fort.webp' }
    ]
  };

  // plain-English one-liners for the card face on a player's first two matches (GDD §6.12); shorthand (`short`) after that
  const CARD_PLAIN = {
    katanaStrike: '+2 to this attack', kachidoki: 'Kill to gain 2 Ki', naginataSlice: '+1 · Clash hurts only them',
    samuraiHit: 'A Hit deals 1 more ♥', teppoVolley: 'Your Pawns shoot one foe', sekigaharaFog: 'Enemy attacks −2 for a turn',
    nagashinoStakes: 'Enemy Knights −4 for a turn', fushimiLastStand: 'One piece cannot fall', hatamotoGuard: 'King +2 guard for a turn',
    teaCeremony: 'Heal two pieces 1♥', minamotoStrike: 'Ignore their guard and fort', tsunamiBlow: 'Hit pushes 3 foes away',
    koanGale: 'Blow a foe 2 squares back', igaShinobi: 'Swap two of your pieces', arrowStorm: 'Arrows rain on a 2×2 block',
    chandashokaRage: '+3 · miss and you bleed', royalRoad: 'A Pawn steps forward again', kautilyaSpies: 'Cancel enemy Spells',
    arjunaSpirit: 'Bishop rolls 2 dice, best', garudaKick: '+1 · Knight hits harder', lotusBash: 'Hit pushes and stuns',
    tigerRage: '+2 per heart you lost', samsaraSpin: 'Strike, then step away', lionCapital: '+1 · kill earns a star',
    striBodyguard: 'King +2 guard, heal 1♥', dhammaShield: 'Shield one piece: −3', gurusBlessing: 'Heal one piece 2♥',
    elephantStampede: 'Hit tramples 2 more', monsoonKalinga: 'Enemy sliders move ≤2', kaliKill: 'A Hit kills outright'
  };
  const CARD_BY_ID = {};
  CARDS.forEach(function (c) { CARD_BY_ID[c.id] = c; if (!c.plain && CARD_PLAIN[c.id]) c.plain = CARD_PLAIN[c.id]; });
  function card(id) { return CARD_BY_ID[id] || null; }
  function pool(army) { return CARDS.filter(function (c) { return c.army === army; }).map(function (c) { return c.id; }); }
  function deckAverage(ids) { return ids.reduce(function (s, id) { return s + card(id).cost; }, 0) / ids.length; }
  /** Renown level for a Renown total */
  function renownLevel(renown) { let l = 0; RENOWN.levels.forEach(function (t, i) { if (renown >= t) l = i; }); return l; }
  /** cards unlocked for an army at a Renown level (starter ∪ unlock[1..level]) */
  function unlocked(army, level) {
    const a = ARMIES[army]; let out = a.starter.slice();
    for (let l = 1; l <= level; l++) out = out.concat(a.unlock[l] || []);
    return out;
  }

  return { data: {
    CLASSES, MOD_CLAMP, BANDS, STAR_CAP, FATE_CAP, FATE_BONUS, SPIRIT_CAP, HAND_SIZE, DECK_SIZE, SUPPORT_CLAMP, LEVEL_EDGE_CLAMP,
    TIERS, BOARDS, ARMIES, FIELD_NAMES, CHARACTERS, CARDS, COMMANDERS, TRAITS, RENOWN, CHRONICLE, HINTS, TUTORIAL, tutorialFor, CODEX, ROSTER, rosterSlot, rosterFor, slotsFor, pieceInfo,
    WP, BASE_VALUE, ELEPHANT_VALUE, SPIRIT_START_DEFAULT, COMMANDER_COST, SPELL_TYPES,
    card, pool, deckAverage, renownLevel, unlocked
  } };
});
