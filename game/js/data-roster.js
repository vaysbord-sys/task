/* TIMURAJI · Battle Chess — data-roster.js (BC.roster)
 * V6 hero-card catalogue for the Barracks (docs/V6-hub.md §3). Pure data + lookups; no DOM, loads in Node.
 * One card per roster hero of every playable army: id 'army:role:variant' (variant = the hero's slug), rarity by role
 * (P common · N/B/R rare · Q epic · K legendary), art in assets/cut/. Alt-art cards are separate cards with `alt:true`
 * and `altOf`. The 11 armies of docs/armies/README.md are LOCKED placeholders (name, era, no art) so the army/IP
 * filter can show future packs. Names, titles and super names mirror js/data.js ROSTER (tests/v6-roster.test.js checks).
 * Every card carries ip:'timuraji' — other IPs plug in as new IPS rows + their own cards later. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROLES = ['K', 'Q', 'R', 'B', 'N', 'P'];
  var RARITIES = ['common', 'rare', 'epic', 'legendary'];
  var ROLE_RARITY = { P: 'common', N: 'rare', B: 'rare', R: 'rare', Q: 'epic', K: 'legendary' };
  var IPS = [
    { id: 'timuraji', name: { en: 'TIMURAJI', ru: 'ТИМУРАДЖИ' }, live: true }
  ];

  /* playable armies first, then the locked packs in README order. unlockLevel = player level that opens the pack's
     shop (a locked pack also needs its cards to exist: `playable`). colour = the army's palette A (team tint). */
  var ARMIES = [
    { id: 'tokugawa', team: 'tk', color: '#7C3AED', playable: true, unlockLevel: 1, name: { en: 'Tokugawa', ru: 'Токугава' },
      era: { en: 'Japan · 1600', ru: 'Япония · 1600' } },
    { id: 'maurya', team: 'mr', color: '#FF9F1C', playable: true, unlockLevel: 1, name: { en: 'Maurya', ru: 'Маурья' },
      era: { en: 'India · c. 261 BCE', ru: 'Индия · ок. 261 до н. э.' } },
    { id: 'china', team: 'cn', color: '#1FA463', playable: true, unlockLevel: 1, name: { en: 'Shu Han', ru: 'Шу-Хань' },
      era: { en: 'China · 221–263', ru: 'Китай · 221–263' } },
    { id: 'rome', color: '#C8282E', playable: false, unlockLevel: 3, name: { en: 'Rome', ru: 'Рим' }, era: { en: '58–44 BCE', ru: '58–44 до н. э.' }, king: { en: 'Julius Caesar', ru: 'Гай Юлий Цезарь' } },
    { id: 'sparta', color: '#B5813A', playable: false, unlockLevel: 3, name: { en: 'Sparta', ru: 'Спарта' }, era: { en: '480 BCE', ru: '480 до н. э.' }, king: { en: 'Leonidas I', ru: 'Леонид I' } },
    { id: 'mongols', color: '#57AEE0', playable: false, unlockLevel: 4, name: { en: 'Mongols', ru: 'Монголы' }, era: { en: '1206–1227', ru: '1206–1227' }, king: { en: 'Genghis Khan', ru: 'Чингисхан' } },
    { id: 'rus', color: '#2A4B9B', playable: false, unlockLevel: 4, name: { en: 'Rus', ru: 'Русь' }, era: { en: '945–1037', ru: '945–1037' }, king: { en: 'Vladimir the Great', ru: 'Владимир Святославич' } },
    { id: 'vikings', color: '#5E6E7E', playable: false, unlockLevel: 5, name: { en: 'Vikings', ru: 'Викинги' }, era: { en: '793–1066', ru: '793–1066' }, king: { en: 'Harald Hardrada', ru: 'Харальд Суровый' } },
    { id: 'crusaders', color: '#B71C1C', playable: false, unlockLevel: 5, name: { en: 'Crusaders', ru: 'Крестоносцы' }, era: { en: '1191', ru: '1191' }, king: { en: 'Richard the Lionheart', ru: 'Ричард Львиное Сердце' } },
    { id: 'aztec', color: '#C0174F', playable: false, unlockLevel: 6, name: { en: 'Aztecs', ru: 'Ацтеки' }, era: { en: '1428–1521', ru: '1428–1521' }, king: { en: 'Moctezuma II', ru: 'Моктесума II' } },
    { id: 'maya', color: '#23A7B6', playable: false, unlockLevel: 6, name: { en: 'Maya', ru: 'Майя' }, era: { en: '681–768', ru: '681–768' }, king: { en: 'Shield Jaguar the Great', ru: 'Щит-Ягуар Великий' } },
    { id: 'zulu', color: '#D9A441', playable: false, unlockLevel: 7, name: { en: 'Zulu', ru: 'Зулу' }, era: { en: 'c. 1816–1828', ru: 'ок. 1816–1828' }, king: { en: 'Shaka', ru: 'Шака' } },
    { id: 'maori', color: '#C9A35B', playable: false, unlockLevel: 7, name: { en: 'Māori', ru: 'Маори' }, era: { en: '1769–1800', ru: '1769–1800' }, king: { en: 'Paramount chief', ru: 'Верховный вождь' } },
    { id: 'fiji', color: '#A04E2A', playable: false, unlockLevel: 8, name: { en: 'Fiji', ru: 'Фиджи' }, era: { en: 'c. 1840', ru: 'ок. 1840' }, king: { en: 'Ratu Seru Cakobau', ru: 'Рату Серу Какобау' } }
  ];
  ARMIES.forEach(function (a) { a.ip = 'timuraji'; });

  var CARDS = [];
  /** c(army, slot, variant, art, mirror, base, name, title, blurb, superName, superLine) */
  function c(army, slot, variant, art, mirror, base, name, title, blurb, superName, superLine) {
    var role = slot.charAt(0);
    return { id: army + ':' + role + ':' + variant, army: army, role: role, variant: variant, slot: slot, key: army + '.' + slot,
      rarity: ROLE_RARITY[role], art: 'assets/cut/' + art + '.webp', mirror: !!mirror, base: !!base, alt: false, altOf: null,
      ip: 'timuraji', name: name, title: title, blurb: blurb, superName: superName, superLine: superLine };
  }
  /** an alt-art card of an existing hero: same history slot, own art; enters the shop once that hero reaches ALT_LEVEL */
  function alt(ofId, variant, art, blurb) {
    var b = byId[ofId], a = Object.assign({}, b);
    a.id = b.army + ':' + b.role + ':' + variant; a.variant = variant; a.art = 'assets/cut/' + art + '.webp';
    a.base = false; a.alt = true; a.altOf = ofId; a.blurb = blurb; a.mirror = false;
    return a;
  }

  CARDS.push(
    // ---- tokugawa
    c("tokugawa", "K", "ieyasu", "jp-shogun-ieyasu", 0, 1,
      { en:"Tokugawa Ieyasu", ru:"Токугава Иэясу" }, { en:"The Patient Shogun", ru:"Терпеливый сёгун" },
      { en:"Outlived every rival, then took the country. Patience is a weapon.", ru:"Пережил всех соперников — и забрал страну. Терпение тоже оружие." },
      { en:"Worth the Wait", ru:"Дождался!" }, { en:"Waited sixty years. Can wait one more turn.", ru:"Ждал шестьдесят лет. Подождёт и ход." }),
    c("tokugawa", "Q", "komatsuhime", "jp-queen", 0, 1,
      { en:"Komatsuhime", ru:"Комацу-химэ" }, { en:"Keeper of Numata", ru:"Хранительница Нуматы" },
      { en:"Locked her own father-in-law out of the castle. Family dinners got tense.", ru:"Не пустила в замок родного свёкра. Семейные ужины стали напряжёнными." },
      { en:"We're Closed", ru:"Закрыто!" }, { en:"Not even for my father-in-law.", ru:"Даже свёкру не открыла." }),
    c("tokugawa", "N1", "naomasa", "jp-rider", 0, 1,
      { en:"Ii Naomasa", ru:"Ии Наомаса" }, { en:"The Red Devil", ru:"Красный дьявол" },
      { en:"Dressed his whole unit in red so nobody could miss them. Nobody did.", ru:"Одел весь отряд в красное, чтобы их точно заметили. Заметили все." },
      { en:"Red Devil", ru:"Красный чёрт" }, { en:"Red armour hides the bruises.", ru:"В красных доспехах синяков не видно." }),
    c("tokugawa", "N2", "tadakatsu", "jp-cavalry-shingen", 0, 0,
      { en:"Honda Tadakatsu", ru:"Хонда Тадакацу" }, { en:"The Unscarred", ru:"Без единой раны" },
      { en:"Fifty-seven battles, not one scratch. The medics got bored.", ru:"Пятьдесят семь битв — ни царапины. Лекари заскучали." },
      { en:"Dragonfly Cutter", ru:"Тонбокири" }, { en:"A dragonfly landed on it. Once.", ru:"На него села стрекоза. Один раз." }),
    c("tokugawa", "B1", "unpachi", "jp-archer", 0, 1,
      { en:"Ōshima Unpachi", ru:"Осима Умпати" }, { en:"The Old Archer", ru:"Старый лучник" },
      { en:"Still shooting at ninety-three. Still blaming the wind.", ru:"В девяносто три всё ещё стреляет. И всё ещё винит ветер." },
      { en:"Still Got It", ru:"Глаз-алмаз" }, { en:"Ninety-three. Glasses not invented yet.", ru:"Девяносто три. Очки ещё не изобрели." }),
    c("tokugawa", "B2", "hanzo", "jp-archer", 1, 0,
      { en:"Hattori Hanzō", ru:"Хаттори Хандзо" }, { en:"Devil Hanzō", ru:"Хандзо-дьявол" },
      { en:"The ninja everyone talks about. Bad news, for a ninja.", ru:"Ниндзя, о котором все говорят. Для ниндзя — так себе новость." },
      { en:"Nobody Saw That", ru:"Никто не видел" }, { en:"That miss? A ninja was never here.", ru:"Промах? Ниндзя здесь не было." }),
    c("tokugawa", "R1", "mototada", "jp-fortress-general", 0, 1,
      { en:"Torii Mototada", ru:"Тории Мототада" }, { en:"Wall of Fushimi", ru:"Стена Фусими" },
      { en:"Held Fushimi so long the West was late for the main event.", ru:"Держал Фусими так долго, что Запад опоздал на главную битву." },
      { en:"Last Stand", ru:"Последний бой" }, { en:"Fushimi held. To the last man. Literally.", ru:"Фусими стоял. До последнего. Буквально." }),
    c("tokugawa", "R2", "tadatsugu", "jp-fortress-general", 1, 0,
      { en:"Sakai Tadatsugu", ru:"Сакаи Тадацугу" }, { en:"The Eldest King", ru:"Старший из королей" },
      { en:"Danced the shrimp dance at feasts. On the field nobody laughed.", ru:"На пирах плясал танец креветки. В бою никто не смеялся." },
      { en:"Shrimp Dance", ru:"Танец креветки" }, { en:"The enemy stops to watch. Mistake.", ru:"Враг засмотрелся. Зря." }),
    c("tokugawa", "P1", "masanori", "jp-ashigaru", 0, 1,
      { en:"Fukushima Masanori", ru:"Фукусима Масанори" }, { en:"Spear of Shizugatake", ru:"Копьё Сидзугатакэ" },
      { en:"One of the Seven Spears. Argued with the other six daily.", ru:"Одно из Семи копий. С остальными шестью спорил ежедневно." },
      { en:"First Spear", ru:"Первое копьё" }, { en:"First at Shizugatake. First here too.", ru:"Первый при Сидзугатакэ. И тут первый." }),
    c("tokugawa", "P2", "tadayoshi", "jp-young-samurai", 0, 0,
      { en:"Matsudaira Tadayoshi", ru:"Мацудайра Тадаёси" }, { en:"The Young Lord", ru:"Юный князь" },
      { en:"Started Sekigahara first. Nobody had said “go”.", ru:"Начал Сэкигахару первым. Хотя «начали» никто не говорил." },
      { en:"No Orders Needed", ru:"Без приказа" }, { en:"Started Sekigahara early. In the fog.", ru:"Начал Сэкигахару раньше всех. В тумане." }),
    c("tokugawa", "P3", "hikozaemon", "jp-ashigaru", 1, 0,
      { en:"Ōkubo Hikozaemon", ru:"Окубо Хикодзаэмон" }, { en:"The Honest Grumbler", ru:"Честный ворчун" },
      { en:"Wrote a whole memoir on how everyone else was wrong.", ru:"Написал целые мемуары о том, как ошибались все остальные." },
      { en:"Told You So", ru:"Я же говорил!" }, { en:"Wrote it all down. Will remind you.", ru:"Всё записал. Ещё напомнит." }),
    c("tokugawa", "P4", "nagamasa", "jp-young-samurai", 1, 0,
      { en:"Kuroda Nagamasa", ru:"Курода Нагамаса" }, { en:"The Persuader", ru:"Мастер уговоров" },
      { en:"Won the battle by letter before the first arrow flew.", ru:"Выиграл битву письмами ещё до первой стрелы." },
      { en:"Join Our Side", ru:"Переходи к нам" }, { en:"Kobayakawa said yes. Eventually.", ru:"Кобаякава согласился. В итоге." }),
    c("tokugawa", "P5", "takatora", "jp-ashigaru", 0, 0,
      { en:"Tōdō Takatora", ru:"Тодо Такатора" }, { en:"The Castle Master", ru:"Мастер замков" },
      { en:"Served seven lords. Every castle he built outlasted the contract.", ru:"Служил семи господам. Каждый его замок пережил контракт." },
      { en:"Built It Myself", ru:"Сам построил" }, { en:"Changed masters seven times. Walls, never.", ru:"Сменил семь хозяев. Стены — ни разу." }),
    c("tokugawa", "P6", "tadaoki", "jp-young-samurai", 0, 0,
      { en:"Hosokawa Tadaoki", ru:"Хосокава Тадаоки" }, { en:"Tea Master in Armour", ru:"Мастер чая в доспехах" },
      { en:"Poet, tea master, general. Tea first.", ru:"Поэт, мастер чая, полководец. Чай — первым делом." },
      { en:"Tea Break", ru:"Чайная пауза" }, { en:"War can wait. The tea cannot.", ru:"Война подождёт. Чай — нет." }),
    c("tokugawa", "P7", "terumasa", "jp-ashigaru", 1, 0,
      { en:"Ikeda Terumasa", ru:"Икэда Тэрумаса" }, { en:"Lord of the White Heron", ru:"Повелитель Белой цапли" },
      { en:"Rebuilt Himeji so white the herons got jealous.", ru:"Отстроил Химэдзи таким белым, что цапли обзавидовались." },
      { en:"Storm by Lunch", ru:"Штурм к обеду" }, { en:"Gifu took a day. You take a turn.", ru:"Гифу взял за день. Тебя — за ход." }),
    c("tokugawa", "P8", "hideaki", "jp-young-samurai", 1, 0,
      { en:"Kobayakawa Hideaki", ru:"Кобаякава Хидэаки" }, { en:"The Turncoat", ru:"Перебежчик" },
      { en:"Switched sides mid-battle and decided it. Still unsure for whom.", ru:"Сменил сторону посреди битвы и решил её исход. Сам не понял, чей." },
      { en:"Change of Heart", ru:"Я передумал" }, { en:"Er… whose side am I on? Again!", ru:"Э-э… а я за кого? Ещё раз!" }),
    // ---- maurya
    c("maurya", "K", "ashoka", "in-king", 0, 1,
      { en:"Ashoka", ru:"Ашока" }, { en:"Beloved of the Gods", ru:"Возлюбленный богов" },
      { en:"Conquered Kalinga, felt terrible, carved apologies into rocks nationwide.", ru:"Завоевал Калингу, раскаялся и высек извинения на скалах по всей стране." },
      { en:"Peace Treaty", ru:"Мирный договор" }, { en:"Peace, carved in stone. After Kalinga.", ru:"Мир, высеченный в камне. После Калинги." }),
    c("maurya", "Q", "asandhimitra", "in-queen", 0, 1,
      { en:"Asandhimitra", ru:"Асандхимитра" }, { en:"The Chief Queen", ru:"Главная царица" },
      { en:"The emperor ruled. The chief queen reviewed.", ru:"Император правил. Главная царица проверяла." },
      { en:"Subtle Hint", ru:"Тонкий намёк" }, { en:"The chief queen does not repeat herself.", ru:"Старшая царица не повторяет дважды." }),
    c("maurya", "N1", "chandragupta", "in-elephant", 0, 1,
      { en:"Chandragupta Maurya", ru:"Чандрагупта Маурья" }, { en:"The Founder", ru:"Основатель" },
      { en:"Founded an empire, then traded five hundred elephants for peace.", ru:"Основал империю, а потом выменял пятьсот слонов на мир." },
      { en:"500 Elephants", ru:"Пятьсот слонов" }, { en:"Gave Seleucus 500. Kept the angry ones.", ru:"Селевку отдал пятьсот. Злых оставил." }),
    c("maurya", "N2", "bindusara", "in-elephant-rider", 0, 0,
      { en:"Bindusara", ru:"Биндусара" }, { en:"Slayer of Foes", ru:"Сокрушитель врагов" },
      { en:"Asked a Greek king for wine, figs and a philosopher. Got two of three.", ru:"Просил у греческого царя вина, инжира и философа. Получил два из трёх." },
      { en:"Foe-Slayer", ru:"Амитрагхата" }, { en:"It's literally his title.", ru:"Это буквально его титул." }),
    c("maurya", "B1", "chanakya", "in-archer", 0, 1,
      { en:"Chanakya", ru:"Чанакья" }, { en:"The Kingmaker", ru:"Творец царей" },
      { en:"Wrote the handbook on ruling. Chapter one: have a plan B.", ru:"Написал учебник власти. Глава первая: держи план Б." },
      { en:"Plan B", ru:"План Б" }, { en:"Also wrote plans C through Z.", ru:"Планы от В до Я тоже готовы." }),
    c("maurya", "B2", "radhagupta", "in-archer", 1, 0,
      { en:"Radhagupta", ru:"Радхагупта" }, { en:"The Loyal Minister", ru:"Верный министр" },
      { en:"Put Ashoka on the throne. Then did the paperwork.", ru:"Посадил Ашоку на трон. Потом оформил бумаги." },
      { en:"Just Doing My Job", ru:"Долг службы" }, { en:"Crowned one prince. Finishes the rest.", ru:"Одного царевича короновал. Остальных добьёт." }),
    c("maurya", "R1", "pushyagupta", "in-brute", 0, 1,
      { en:"Pushyagupta", ru:"Пушьягупта" }, { en:"Builder of the Lake", ru:"Строитель озера" },
      { en:"Built a lake that outlived the empire by eight centuries.", ru:"Построил озеро, пережившее империю на восемь веков." },
      { en:"The Dam Holds", ru:"Плотина держит" }, { en:"Sudarshana lake. Built to last centuries.", ru:"Озеро Сударшана. Строил на века." }),
    c("maurya", "R2", "tushaspa", "in-brute", 1, 0,
      { en:"Tushaspa", ru:"Тушаспа" }, { en:"Warden of Girnar", ru:"Страж Гирнара" },
      { en:"Added canals to the lake. Plumbing, but heroic.", ru:"Провёл к озеру каналы. Водопровод, но героический." },
      { en:"Open the Sluices", ru:"Открыть шлюзы" }, { en:"Irrigation, but aggressive.", ru:"Орошение, но агрессивное." }),
    c("maurya", "P1", "mahinda", "in-warrior", 0, 1,
      { en:"Mahinda", ru:"Махинда" }, { en:"The Island Monk", ru:"Монах острова" },
      { en:"Brought the Dharma to Lanka by quizzing the king about mango trees.", ru:"Принёс учение на Ланку, устроив царю викторину про манговые деревья." },
      { en:"The Middle Way", ru:"Срединный путь" }, { en:"Not a miss. Not a crit. Enlightened graze.", ru:"Не промах, не крит. Просветлённое ранение." }),
    c("maurya", "P2", "sanghamitra", "in-spear-maiden", 0, 0,
      { en:"Sanghamitra", ru:"Сангхамитра" }, { en:"Bearer of the Bodhi Tree", ru:"Хранительница древа Бодхи" },
      { en:"Sailed to Lanka with a sacred tree. Customs asked nothing.", ru:"Приплыла на Ланку со священным деревом. Таможня вопросов не задавала." },
      { en:"Bodhi Sapling", ru:"Росток Бодхи" }, { en:"Carried a tree to Lanka. Carries you too.", ru:"Донесла дерево до Ланки. Донесёт и тебя." }),
    c("maurya", "P3", "kunala", "in-warrior", 1, 0,
      { en:"Kunala", ru:"Кунала" }, { en:"Prince of Beautiful Eyes", ru:"Царевич с прекрасными глазами" },
      { en:"Sang so well that he talked a kingdom out of his grandfather.", ru:"Пел так, что выпросил у деда царство." },
      { en:"Lullaby", ru:"Колыбельная" }, { en:"Sings so well, enemies forget to move.", ru:"Поёт так, что враг забывает ходить." }),
    c("maurya", "P4", "tivala", "in-mace-warrior", 0, 0,
      { en:"Tivala", ru:"Тивала" }, { en:"The Prince in Stone", ru:"Царевич в камне" },
      { en:"The only son of Ashoka named in stone. Mentions it often.", ru:"Единственный сын Ашоки, названный в камне. Напоминает об этом часто." },
      { en:"Quiet Poke", ru:"Тихий тычок" }, { en:"The only prince named in stone. Pokes hard.", ru:"Единственный царевич в надписи. Тычет больно." }),
    c("maurya", "P5", "karuvaki", "in-spear-maiden", 1, 0,
      { en:"Karuvaki", ru:"Каруваки" }, { en:"The Second Queen", ru:"Вторая царица" },
      { en:"Got an imperial edict about her own donations. Lovely.", ru:"Получила императорский указ о собственных пожертвованиях. Мило." },
      { en:"Gifts for All", ru:"Дары всем" }, { en:"Her edict lists the gifts. And the neighbours.", ru:"В её указе — дары. И соседям достанется." }),
    c("maurya", "P6", "dasharatha", "in-mace-warrior", 1, 0,
      { en:"Dasharatha", ru:"Дашаратха" }, { en:"The Cave-Giver", ru:"Даритель пещер" },
      { en:"Gave caves to hermits. Prime real estate, no windows.", ru:"Дарил пещеры отшельникам. Элитное жильё, правда без окон." },
      { en:"Back to the Cave", ru:"Назад в пещеру" }, { en:"Gave away caves. Keeps one for retries.", ru:"Раздарил пещеры. Одну оставил для повтора." }),
    c("maurya", "P7", "samprati", "in-warrior", 0, 0,
      { en:"Samprati", ru:"Сампрати" }, { en:"The Jain King", ru:"Царь-джайн" },
      { en:"A Jain emperor who would not hurt a fly. The flies stayed nervous.", ru:"Император-джайн, мухи не обидит. Мухи всё равно нервничали." },
      { en:"Ahimsa, Mostly", ru:"Ахимса… почти" }, { en:"Non-violence. With exceptions.", ru:"Ненасилие. С исключениями." }),
    c("maurya", "P8", "vitashoka", "in-mace-warrior", 1, 0,
      { en:"Vitashoka", ru:"Виташока" }, { en:"The Brother Who Became a Monk", ru:"Брат, ставший монахом" },
      { en:"Tried the throne for a week as a lesson. Picked the monastery.", ru:"Примерил трон на неделю ради урока. Выбрал монастырь." },
      { en:"King for a Week", ru:"Царь на неделю" }, { en:"Seven days on the throne. Make them count.", ru:"Семь дней на троне. Надо успеть." }),
    // ---- china
    c("china", "K", "liubei", "china-king", 0, 1,
      { en:"Liu Bei", ru:"Лю Бэй" }, { en:"Founder of Shu Han", ru:"Основатель Шу-Хань" },
      { en:"Sold sandals, cried a lot, founded an empire. In that order.", ru:"Торговал сандалиями, много плакал, основал царство. Именно в таком порядке." },
      { en:"Tears of Liu Bei", ru:"Слёзы Лю Бэя" }, { en:"Wept his way to an empire. Works on wounds.", ru:"Слезами взял царство. И раны лечит." }),
    c("china", "Q", "zhaoyun", "china-queen", 0, 1,
      { en:"Zhao Yun", ru:"Чжао Юнь" }, { en:"Saviour at Changban", ru:"Спаситель при Чанбане" },
      { en:"Rode through a whole army carrying a baby. The baby slept.", ru:"Прорубился сквозь целое войско с младенцем на руках. Младенец спал." },
      { en:"I Am Zhao Zilong", ru:"Я Чжао Цзылун" }, { en:"Through Cao Cao's army. With a baby.", ru:"Сквозь войско Цао Цао. С младенцем." }),
    c("china", "N1", "guanyu", "china-knight", 0, 1,
      { en:"Guan Yu", ru:"Гуань Юй" }, { en:"Lord of the Beard", ru:"Господин Борода" },
      { en:"The beard had its own silk bag. The halberd had its own name.", ru:"У бороды был свой шёлковый мешочек. У алебарды — своё имя." },
      { en:"Green Dragon", ru:"Зелёный дракон" }, { en:"Eighty-two catties of polearm. Plus beard.", ru:"Восемьдесят два цзиня алебарды. И борода." }),
    c("china", "N2", "machao", "china-knight", 1, 0,
      { en:"Ma Chao", ru:"Ма Чао" }, { en:"Rider of the West", ru:"Всадник Запада" },
      { en:"Chased Cao Cao so hard he shaved his beard to hide.", ru:"Гнал Цао Цао так, что тот сбрил бороду, лишь бы не узнали." },
      { en:"Liang Gallop", ru:"Лянский галоп" }, { en:"Made Cao Cao cut his own beard to escape.", ru:"Цао Цао бороду сбрил, лишь бы удрать." }),
    c("china", "B1", "zhugeliang", "china-bishop", 0, 1,
      { en:"Zhuge Liang", ru:"Чжугэ Лян" }, { en:"Sleeping Dragon", ru:"Спящий дракон" },
      { en:"Borrowed a hundred thousand arrows from the enemy. Interest pending.", ru:"Занял у врага сто тысяч стрел. Проценты пока не начислены." },
      { en:"Borrowed Arrows", ru:"Стрелы взаймы" }, { en:"Borrowed 100 000 from Cao Cao. Returning now.", ru:"Занял у Цао Цао сто тысяч. Возвращаю." }),
    c("china", "B2", "pangtong", "china-bishop", 1, 0,
      { en:"Pang Tong", ru:"Пан Тун" }, { en:"Young Phoenix", ru:"Птенец феникса" },
      { en:"Brilliant, unlucky and terrible at picking roads.", ru:"Гениален, невезуч и ужасно выбирал дороги." },
      { en:"From the Ashes", ru:"Из пепла" }, { en:"Phoenixes get a second try.", ru:"Фениксу положена вторая попытка." }),
    c("china", "R1", "zhangfei", "china-rook", 0, 1,
      { en:"Zhang Fei", ru:"Чжан Фэй" }, { en:"Hero of Changban Bridge", ru:"Герой Чанбаньского моста" },
      { en:"Held a bridge alone just by yelling. Acoustics won the day.", ru:"Удержал мост в одиночку — одним криком. Победила акустика." },
      { en:"Bridge Roar", ru:"Рык на мосту" }, { en:"One shout at Changban. Army reconsidered.", ru:"Один крик у Чанбаня — войско передумало." }),
    c("china", "R2", "huangzhong", "china-rook", 1, 0,
      { en:"Huang Zhong", ru:"Хуан Чжун" }, { en:"The Old General", ru:"Старый генерал" },
      { en:"Took Mount Dingjun at seventy. Refuses to retire on principle.", ru:"Взял гору Динцзюнь в семьдесят. На покой не уходит из принципа." },
      { en:"Old, Not Blind", ru:"Стар, не слеп" }, { en:"Seventy at Dingjun. Still hits.", ru:"Под Динцзюнем ему семьдесят. Попадает." }),
    c("china", "P1", "weiyan", "china-pawn", 1, 1,
      { en:"Wei Yan", ru:"Вэй Янь" }, { en:"Lover of Shortcuts", ru:"Любитель коротких путей" },
      { en:"Pitched the same mountain shortcut for years. Nobody listened.", ru:"Годами предлагал срезать путь через горы. Никто не слушал." },
      { en:"Shortcut", ru:"Короткий путь" }, { en:"The Ziwu plan, finally approved.", ru:"План через Цзыу наконец одобрен." }),
    c("china", "P2", "jiangwei", "china-pawn", 0, 0,
      { en:"Jiang Wei", ru:"Цзян Вэй" }, { en:"The Chancellor's Heir", ru:"Наследник канцлера" },
      { en:"Inherited Zhuge Liang’s job and his habit of marching north.", ru:"Унаследовал должность Чжугэ Ляна и его привычку ходить на север." },
      { en:"Ninth Time Lucky", ru:"Девятый поход" }, { en:"Eight northern campaigns. One more!", ru:"Восемь походов на север. Ещё один!" }),
    c("china", "P3", "guanping", "china-pawn", 1, 0,
      { en:"Guan Ping", ru:"Гуань Пин" }, { en:"His Father's Shadow", ru:"Тень отца" },
      { en:"Carried the halberd while Dad combed the beard.", ru:"Носил алебарду, пока отец расчёсывал бороду." },
      { en:"Father's Shadow", ru:"Тень отца" }, { en:"Dad's got the beard. I've got his back.", ru:"У отца борода. У меня — его спина." }),
    c("china", "P4", "madai", "china-pawn", 0, 0,
      { en:"Ma Dai", ru:"Ма Дай" }, { en:"The Pursuer", ru:"Преследователь" },
      { en:"Famous for one line and one very fast blade.", ru:"Прославился одной фразой и одним очень быстрым клинком." },
      { en:"I Dare!", ru:"Я посмею!" }, { en:"Someone asked who dares. He did.", ru:"Кто-то спросил, кто посмеет. Он посмел." }),
    c("china", "P5", "liaohua", "china-pawn", 1, 0,
      { en:"Liao Hua", ru:"Ляо Хуа" }, { en:"Better Late Than Never", ru:"Лучше поздно, чем никогда" },
      { en:"Faked his death to escape Wu. Then honestly outlived almost everyone.", ru:"Притворился мёртвым, чтобы сбежать от У. Потом честно пережил почти всех." },
      { en:"Vanguard by Default", ru:"Я за главного" }, { en:"No great generals left. So: Liao Hua.", ru:"Великих не осталось. Значит, Ляо Хуа." }),
    c("china", "P6", "wangping", "china-pawn", 0, 0,
      { en:"Wang Ping", ru:"Ван Пин" }, { en:"The Unshaken", ru:"Непоколебимый" },
      { en:"Said “don’t camp on the hill”. Was right. Got promoted.", ru:"Сказал: «Не ставьте лагерь на холме». Был прав. Получил повышение." },
      { en:"Fake Ambush", ru:"Ложная засада" }, { en:"Drums at Jieting. Nobody behind them.", ru:"Барабаны у Цзетина. За ними — никого." }),
    c("china", "P7", "zhangni", "china-pawn", 1, 0,
      { en:"Zhang Ni", ru:"Чжан Ни" }, { en:"One More March", ru:"Ещё один поход" },
      { en:"Marched to war gravely ill. The doctors gave up arguing.", ru:"Ушёл в поход тяжелобольным. Лекари устали спорить." },
      { en:"One Last March", ru:"Ещё один марш" }, { en:"Sick, old, marching anyway.", ru:"Больной, старый — и всё равно в поход." }),
    c("china", "P8", "dengzhi", "china-pawn", 0, 0,
      { en:"Deng Zhi", ru:"Дэн Чжи" }, { en:"The Peacemaker", ru:"Миротворец" },
      { en:"Talked Wu back into an alliance. Diplomacy is a long spear.", ru:"Уговорил У снова дружить. Дипломатия — тоже длинное копьё." },
      { en:"Words Land Too", ru:"Слово в цель" }, { en:"Talked Wu into peace. Talks you into a wound.", ru:"Уговорил У на мир. Уговорит и на ранение." })
  );
  var byId = {};
  CARDS.forEach(function (x) { byId[x.id] = x; });
  /* alt art: only where a real alternate render of the same hero exists in assets/cut/ */
  [alt('tokugawa:K:ieyasu', 'ieyasu-alt', 'jp-ieyasu-alt',
    { en: '“The Old Tanuki” — what his rivals called him. Never to his face.', ru: '«Старый тануки» — так звали его соперники. За глаза, конечно.' })
  ].forEach(function (x) { CARDS.push(x); byId[x.id] = x; });
  CARDS.forEach(function (x) { x.legendary = x.rarity === 'legendary'; });

  var armyById = {};
  ARMIES.forEach(function (a) { armyById[a.id] = a; });

  function card(id) { return byId[id] || null; }
  function army(id) { return armyById[id] || null; }
  function cards(filter) {
    filter = filter || {};
    return CARDS.filter(function (x) {
      return (!filter.army || x.army === filter.army) && (!filter.role || x.role === filter.role) &&
        (!filter.ip || x.ip === filter.ip) && (!filter.rarity || x.rarity === filter.rarity) &&
        (filter.alt == null || x.alt === filter.alt);
    });
  }
  /** the 6 base cards of a playable army, in role order K Q R B N P */
  function baseCards(armyId) {
    return ROLES.map(function (r) { return CARDS.filter(function (x) { return x.army === armyId && x.role === r && x.base; })[0]; }).filter(Boolean);
  }
  /** chess roster key ('tokugawa.N1') → card (non-alt) */
  function cardForKey(key) {
    for (var i = 0; i < CARDS.length; i++) if (CARDS[i].key === key && !CARDS[i].alt) return CARDS[i];
    return null;
  }
  function playableArmies() { return ARMIES.filter(function (a) { return a.playable; }).map(function (a) { return a.id; }); }
  function tx(o, lang) { return o == null ? '' : (typeof o === 'string' ? o : (o[lang] || o.en || '')); }

  return { roster: {
    VERSION: 1, ROLES: ROLES, RARITIES: RARITIES, ROLE_RARITY: ROLE_RARITY, IPS: IPS, ARMIES: ARMIES, CARDS: CARDS,
    card: card, army: army, cards: cards, baseCards: baseCards, cardForKey: cardForKey, playableArmies: playableArmies, tx: tx
  } };
});
