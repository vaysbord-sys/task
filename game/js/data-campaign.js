/* TIMURAJI · Battle Chess — Region 1 campaign data ("Five Days to Sekigahara").
 * Namespace BC.region1. Pure data: every record below is the BUILD_SPEC §3 contract (restating GDD §4);
 * effects and conditions are strings in the campaign DSL (BUILD_SPEC §4) interpreted by js/campaign.js. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js','./rng.js','./data.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* later files */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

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
  const LOCATIONS = {
    B1:{ name:'Ibuki Nobushi Den', owner:'bandit', kind:'hq', icon:'⛺', art:'places/castle-icon.webp',
         sentence:'Tetsubō Genba\'s men sleep in the mugwort caves above the tree line under a stolen Oda banner, counting other people\'s armour.',
         onEnter:[{ when:['!flag:denBeaten'], encounter:'denBoss' }] },
    D1:{ name:'North Gate (Hokkoku Kaidō)', owner:'west', kind:'exit', checkpoint:true, icon:'⇧',
         sentence:'A Western toll-post on the road to Ōmi, where rice carts heading for Ishida\'s men are weighed and taxed twice.',
         services:[ { verb:'steal', label:'Skim the rice-tax box', dc:14, stat:'shadow', oncePerDay:true, ok:['silver+4','heat+1','west-1'], fail:['heat+2','west-1'] } ] },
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
         sentence:'Shima Sakon\'s double palisade of chestnut stakes, with Ishida\'s banner 大一大万大吉 ("one for all, all for one") over the gate.',
         services:[ { verb:'steal', label:'Cut a purse in the camp market', dc:13, stat:'shadow', oncePerDay:true, ok:['silver+3','heat+1'], fail:['heat+2','west-1'] } ] },
    D3:{ name:'Maruyama Signal Hill', owner:'east', kind:'location', icon:'🏯',
         sentence:'Kuroda Nagamasa\'s camp on a bald knoll, dry pine stacked beside a beacon pit for the signal that will start the battle.',
         services:[ { verb:'buy', label:'Arquebus shot', price:1, when:['has:arquebus'], ok:['item:shot'] },
                    { verb:'steal', label:'Pocket a courier\'s purse by the beacon pit', dc:14, stat:'shadow', oncePerDay:true, ok:['silver+3','heat+1'], fail:['heat+2','east-1'] } ] },
    E3:{ name:'Kunitomo Gun-Peddlers', owner:'neutral', kind:'district', icon:'🔫',
         sentence:'Two Ōmi gunsmiths have parked twenty wrapped tanegashima in an ox-cart and are selling to whichever army pays first.',
         services:[ { verb:'buy', label:'Arquebus', price:8, priceOwned:4, when:['!has:arquebus'], ok:['item:arquebus'] },
                    { verb:'bribe', label:'Pay the gunsmiths a retainer', price:5, when:['!owned:E3'], ok:['district:E3'] },
                    { verb:'steal', label:'Lift a powder flask off the ox-cart', dc:13, stat:'shadow', oncePerDay:true, when:['!owned:E3'], ok:['silver+3','heat+1'], fail:['heat+2'] } ] },
    C4:{ name:'Shimazu Camp', owner:'west', kind:'location', aloof:true, icon:'⛺', disabledVerbs:['steal','intimidate','fight'],   // Talk and Investigate only
         sentence:'1,500 Satsuma men in black lacquer refuse to share a fire with anyone; they say Ishida left them behind at Sunomata and brushed off their lord\'s night-attack plan at Ōgaki.',
         services:[ { verb:'investigate', label:'Watch the Satsuma fires', dc:12, stat:'eye', oncePerDay:true, ok:['intel:shimazu'] } ] },
    F4:{ name:'Momokubari "Peach" Hill', owner:'neutral', ownerFromDay5:'east', kind:'location', icon:'🍑',   // Day 5: Ieyasu's battle camp (NPCS.ieyasu)
         sentence:'A hilltop shrine where, legend says, Prince Ōama handed peaches to his soldiers in 672 before winning the Jinshin War; peach stones still crunch underfoot.',
         services:[ { verb:'investigate', label:'Read the peach omen', dc:12, stat:'eye', when:['day<=4','!flag:peach'], ok:['insp+1','flag:peach'], crit:['strat:peach','insp+1','flag:peach'] } ] },
    H4:{ name:'Okayama Hill, Akasaka', owner:'east', kind:'hq', icon:'🏯',
         sentence:'A low hill bristling with hollyhock-crest banners, where Ii Naomasa\'s Red Devils polish their scarlet armour and wait for their master.',
         services:[ { verb:'steal', label:'Walk off with a lacquered Red Devil helmet', dc:15, stat:'shadow', oncePerDay:true, ok:['silver+5','heat+2'], fail:['heat+2','east-1'] } ] },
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
                    { verb:'steal', label:'Rob the requisition office', dc:14, stat:'shadow', oncePerDay:true, when:['!owned:F5'], ok:['silver+4','heat+1'], fail:['heat+2','east-1'] },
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
         sentence:'Waist-deep water over gravel, with a ferryman named Sukezō who charges 1 mon to the living and nothing to the drowned.',
         services:[ { verb:'steal', label:'Empty Sukezō\'s fare box', dc:12, stat:'shadow', oncePerDay:true, when:['!owned:G8'], ok:['silver+2','heat+1'], fail:['heat+1'] } ] },
    H9:{ name:'Ōgaki Castle', owner:'west', kind:'hq', icon:'🏯', art:'places/jp-castle-icon.webp',
         sentence:'Ishida Mitsunari\'s borrowed castle: a moat, a tower and a war council arguing in a room too small for it.',
         services:[ { verb:'steal', label:'Lift the war council\'s silver tray', dc:16, stat:'shadow', oncePerDay:true, ok:['silver+6','heat+2','insp+1'], fail:['heat+3','west-1'] } ] },
    D10:{ name:'South Gate (Makita road to Ise)', owner:'neutral', kind:'exit', icon:'⇩',
         sentence:'A narrow track south over the hills to Ise; on 21 October 1600 the Shimazu will cut their way down it.' }
  };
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
    finaleA:       { faction:'west', scale:false, cap:14, finale:true, terrain:{ forest:['a3','f3'] },   // the cedars of Matsuo's slope
                     enemy:[ {cls:'B',lvl:3,sq:'d6',leader:true,char:'otani',skills:['palanquin']}, {cls:'R',lvl:3,sq:'c6',name:'Ōtani\'s bodyguard captain'},
                             {cls:'B',lvl:2,sq:'b6'}, {cls:'B',lvl:2,sq:'e6'}, {cls:'P',lvl:2,sq:'b5'}, {cls:'P',lvl:2,sq:'c5'}, {cls:'P',lvl:2,sq:'d5'},
                             {cls:'P',lvl:2,sq:'e5', replaceUnless:'sakon_wounded', with:{ cls:'R', lvl:3, char:'shimaSakon' } } ] },
    finaleB:       { faction:'east', scale:false, cap:14, finale:true, terrain:{ forest:['a3','f3'] },
                     enemy:[ {cls:'N',lvl:3,sq:'d6',leader:true,char:'iiNaomasa'}, {cls:'N',lvl:3,sq:'c6',name:'Eastern rider'}, {cls:'N',lvl:2,sq:'b6'}, {cls:'N',lvl:2,sq:'e6'},
                             {cls:'P',lvl:2,sq:'b5'}, {cls:'P',lvl:2,sq:'c5'}, {cls:'P',lvl:2,sq:'d5'}, {cls:'P',lvl:2,sq:'e5', removeIf:'kuise_west_win'} ] }
  };
  // display names (Chronicle lines, deploy titles, result banners)
  const LINEUP_NAMES = { aoiPatrol:'the Aoi patrol', daiichiPatrol:'the Daiichi patrol', banditGang:'the bandit gang', banditToll:'the bandit toll',
    m1Kanbei:'Kanbei\'s roadblock', charcoalSquatters:'the charcoal squatters', matsuoSentries:'the Matsuo sentries', hunter:'the hunter', eliteSquad:'the elite squad',
    otaniPicket:'Ōtani\'s picket', denBoss:'Genba\'s Den', battleLineEast:'the Battle Line (East)', battleLineWest:'the Battle Line (West)', m3Ito:'Itō\'s garrison',
    m3Hiraoka:'Hiraoka\'s assault', m4East:'the Kuise ford (Eastern vanguard)', m4Sakon:'the Kuise ford (Shima Sakon)', finaleA:'the slope into Ōtani', finaleB:'the slope into the Red Devils' };
  Object.keys(LINEUPS).forEach(function (k) { if (!LINEUPS[k].name) LINEUPS[k].name = LINEUP_NAMES[k] || k; });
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
      options:[ { verb:'talk', label:'"I carry Kuroda-dono\'s letter." · he walks you down to Hiraoka for a pass', stat:'tongue', dc:12, mods:[{ when:['intel:letterKuroda'], v:-2 }], ok:['move:C9'] },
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
  // hunterRemoved (that hunter slot is marked beaten and respawns only after Heat first drops below its spawn level and then rises to it again;
  // the +1 Heat for beating a hunter is the hunter lineup's spoils, GDD §4.11 — applied once).
  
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
  
    // a lost fight is not the end of the day: the fort can be tried once more before nightfall (the second loss fails M3)
    M3:{ day:3, title:'The Fort on Matsuo', steps:[
      { id:'choose', at:['C9','B8'], when:['day=3','mission:M3=none','!flag:m3lost'], speaker:'hiraoka', line:'The boy wants Itō\'s men out of his fort by nightfall. Itō wants them in. You want silver. Good: we can do sums.',
        options:[
          { verb:'fight', label:'Help Hiraoka open the postern', fight:{ lineup:'m3Ito', initiator:'hero', win:['scale+1','matsuo+2','west-1','@m3reward'], lose:['flag:m3lost'] } },
          { verb:'fight', label:'Help Itō hold the fort', fight:{ lineup:'m3Hiraoka', initiator:'hero', win:['scale-1','west+2','matsuo-2','heat+2','flag:m3ito','@m3reward'], lose:['flag:m3lost'] } },
          { verb:'talk', label:'✦ "Your lord would rather have you alive at Ōgaki."', when:['any:matsuo>=1|west>=1'], stat:'tongue', dc:15, insp:true,
            ok:['matsuo+1','west+1','insp+1','@m3reward'] } ] },
      { id:'retry', at:['C9','B8'], when:['day=3','mission:M3=none','flag:m3lost'], speaker:'hiraoka', line:'They threw you back down the slope. The sun is still up, and the gate is still a gate. Once more, or let the boy wait.',
        options:[
          { verb:'fight', label:'The postern again · last chance today', fight:{ lineup:'m3Ito', initiator:'hero', win:['scale+1','matsuo+2','west-1','@m3reward'], lose:['mission:M3=failed'] } },
          { verb:'fight', label:'Hold the fort for Itō · last chance today', fight:{ lineup:'m3Hiraoka', initiator:'hero', win:['scale-1','west+2','matsuo-2','heat+2','flag:m3ito','@m3reward'], lose:['mission:M3=failed'] } },
          { verb:'talk', label:'✦ "Your lord would rather have you alive at Ōgaki."', when:['any:matsuo>=1|west>=1'], stat:'tongue', dc:15, insp:true,
            ok:['matsuo+1','west+1','insp+1','@m3reward'] },
          { verb:'leave', label:'Not now' } ] } ],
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

  // ---- NPC voices (GDD §4.20, verbatim), keyed npcId.context ----
  const LINES = {
    'otsuru.greet':      'Two armies and not one of them pays for the sake. You look like you\'d pay. Or at least wash the cups.',
    'otsuru.rumour':     'A man in hollyhocks drank three cups and asked about Mt. Matsuo four times. I charged him for five.',
    'otsuru.m1':         'Genba\'s collector took my rice tax — three bales — and he\'s drinking it at the roadblock on D2. Two gentlemen asked after you this morning. One wore hollyhocks. One wore a frown.',
    'kuroda.letter':     'My father sat a year in Arioka\'s dungeon and came out lame. What he learned there: a letter takes a castle faster than a ladder. Carry this one.',
    'kuroda.afterSakon': 'You carried the accountant\'s promise up that hill. Interesting. Accountants keep receipts, rōnin. So do I.',
    'sakon.letter':      'Lord Jibu gave me half his stipend to keep me. Ask yourself what he\'d pay to keep a rōnin who can\'t read. Then ask what he\'d pay to bury one.',
    'sakon.kuise':       'Tomorrow the Easterners will cross the Kuise to look at us. Let them. Water is a fine place to be surprised in.',
    'otani.greet':       'I cannot see your face, so let me hear it. Will the boy on Matsuo stay on his hill?',
    'otani.why':         'Once, at a tea gathering, something from my sickness fell into the bowl. Every lord there pretended to sip. Jibu drank it to the bottom. That is why.',
    'hideaki.greet':     'Everyone writes me letters. Nobody asks what I — no. Read me the one with the bigger number.',
    'hideaki.tent':      'The Taikō raised me as a son, then had one of his own and gave me away like a spare tea bowl. Now both sides call me \'nephew\'. Tell me which of them means it.',
    'hiraoka.greet':     'Our lord counts in koku, not in honour. Bring a number, and bring it before noon.',
    'ii.greet':          'The Red Devils don\'t ask where a man has been. They ask where he\'ll stand when the drums start.',
    'ieyasu.greet':      'I have waited forty years under other men\'s banners. I can wait until noon. Can the boy?',
    'ieyasu.westLean':   'Then we will find out tomorrow whether rice from the Kantō is heavier than promises from Osaka.',
    'ishida.greet':      'Eighty thousand on our side. Seventy-four, if you count Mōri honestly. Sixty, if you count Kobayakawa honestly. Do not count Kobayakawa honestly.',
    'genba.greet':       'Gifu fell in a day and my lord forgot my name in two. Now I keep my own ledger: heads in, silver out.',
    'okiku.greet':       'I don\'t steal secrets. I find them lying on the road, like everyone else\'s rice.',
    'yohei.greet':       'The rice doesn\'t care whose crest is on the boot. I do.',
    'oshima.greet':      'I drew my first bow when the Ashikaga still had a shogun worth the name. You stand like a man who\'s never been shot at. Stand like one who has.',
    'sukezo.greet':      'One mon to cross. Nothing to come back across face-down. The river\'s honest; it\'s the banks that lie.',
    'musashi.hero':      'I don\'t know whose side I\'m on yet. I know which side has rice.',
    'musashi.recruit':   'I killed my first man at thirteen. Arima Kihei. He talked too much. You\'re talking too much.',
    'okuni.hero':        'A dance is a sword that leaves everyone alive and still wins the room.',
    'okuni.recruit':     'My troupe eats before I fight. Bandits want a song? I\'ll give them the one about the drowned tax collector.'
  };
  // Which LINES key an NPC speaks when the hero stands on its tile (campaign.npcsAt picks; HQ closed = silent).
  const GREETINGS = { otsuru:'otsuru.greet', kuroda:'kuroda.letter', sakon:'sakon.letter', otani:'otani.greet', hideaki:'hideaki.greet',
    hiraoka:'hiraoka.greet', ii:'ii.greet', ieyasu:'ieyasu.greet', ishida:'ishida.greet', genba:'genba.greet', okiku:'okiku.greet',
    yohei:'yohei.greet', oshima:'oshima.greet', sukezo:'sukezo.greet' };

  // ---- Tent Scene (GDD §4.16 M6) ----
  const TENT = {
    intro:'Ieyasu\'s arquebusiers fire at Mt. Matsuo — the traditional account; modern historians doubt it. Hideaki shakes.',
    east:'Hideaki stands. \'Down the mountain. At Ōtani.\'',
    west:'Hideaki stands. \'Down the mountain. At the red armour.\'',
    freeze:'Hideaki freezes. History decides.',
    dc:14,
    finales:{ A:{ title:'Down Matsuo, into Ōtani', lineup:'finaleA' }, B:{ title:'Down Matsuo, into the Red Devils', lineup:'finaleB' } }
  };
  // ---- Night ledger lines (GDD §4.12, §4.17) ----
  const NIGHT_LINES = {
    raidWait:'Genba\'s men look at the inn and decide to wait.',
    raided:'Genba\'s men took {name} in the night. It pays nothing tonight.',
    raidMiss:'Genba\'s men raided {name}. Nothing of yours was there.',
    drift:'Hideaki forgets who his friends are unless someone keeps writing.',
    desert:'{name} slipped away before dawn. Nobody pays a rōnin\'s men in promises.',
    noRaid:'The Den is quiet. Nobody counts other people\'s armour tonight.'
  };
  // Map of the bystander/ending reward keys onto RENOWN.campaign (BC.data) keys.
  const ENDING_RENOWN_KEY = { A:'endingA', B:'endingB', bystander:'bystander' };

  return { region1: {
    REGION1, LOCATIONS, FACTIONS, NPCS, HEROES, INSP_MAX, STAT_MAX, INVENTORY_SLOTS, CREW_MAX, STRAT_MAX,
    ITEMS, INTEL, DISTRICTS, RAID, UPKEEP_PER_2_CREW, CREW, LEVELS, STRATAGEMS, SKILLS, HERO_LEVEL, LINEUPS,
    ENDINGS, EPILOGUES, MYTH, ENCOUNTERS, MISSIONS, COACH_M1, JOBS, EVENTS, CHEST, ITEM_ROLLS, STRAT_ROLL,
    LINES, GREETINGS, TENT, NIGHT_LINES, ENDING_RENOWN_KEY
  } };
});
