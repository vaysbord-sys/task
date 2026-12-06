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
    c("tokugawa", "B1", "kanbei", "jp-archer", 0, 1,
      { en:"Kuroda Kanbei", ru:"Курода Камбэй" }, { en:"The Lame Strategist", ru:"Хромой стратег" },
      { en:"A year in a cell left him lame. His plans never limped.", ru:"Год в темнице оставил его хромым. Его планы не хромали никогда." },
      { en:"Calculated", ru:"Всё учтено" }, { en:"A year in a cell to think. Every shot counted.", ru:"Год в темнице на раздумья. Всё рассчитано." }),
    c("tokugawa", "B2", "hanzo", "jp-archer", 1, 0,
      { en:"Hattori Hanzō", ru:"Хаттори Хандзо" }, { en:"Devil Hanzō", ru:"Хандзо-дьявол" },
      { en:"The ninja everyone talks about. Bad news, for a ninja.", ru:"Ниндзя, о котором все говорят. Для ниндзя — так себе новость." },
      { en:"Nobody Saw That", ru:"Никто не видел" }, { en:"That miss? A ninja was never here.", ru:"Промах? Ниндзя здесь не было." }),
    c("tokugawa", "R1", "mototada", "jp-fortress-general", 0, 1,
      { en:"Torii Mototada", ru:"Тории Мототада" }, { en:"Wall of Fushimi", ru:"Стена Фусими" },
      { en:"Held Fushimi so long the West was late for the main event.", ru:"Держал Фусими так долго, что Запад опоздал на главную битву." },
      { en:"Last Stand", ru:"Последний бой" }, { en:"Fushimi held. To the last man. Literally.", ru:"Фусими стоял. До последнего. Буквально." }),
    c("tokugawa", "R2", "kiyomasa", "jp-fortress-general", 1, 0,
      { en:"Katō Kiyomasa", ru:"Като Киёмаса" }, { en:"Lord of Kumamoto", ru:"Князь Кумамото" },
      { en:"Went hungry in the Ulsan siege. Then built Kumamoto so it would never happen again.", ru:"Голодал в осаде Ульсана. Потом построил Кумамото, чтобы такое не повторилось." },
      { en:"Musha-gaeshi", ru:"Муся-гаэси" }, { en:"The wall curves out. Climbers fall back.", ru:"Стена выгибается — и враг летит вниз." }),
    c("tokugawa", "P1", "masanori", "jp-ashigaru", 0, 1,
      { en:"Fukushima Masanori", ru:"Фукусима Масанори" }, { en:"Spear of Shizugatake", ru:"Копьё Сидзугатакэ" },
      { en:"One of the Seven Spears. Argued with the other six daily.", ru:"Одно из Семи копий. С остальными шестью спорил ежедневно." },
      { en:"First Spear", ru:"Первое копьё" }, { en:"First at Shizugatake. First here too.", ru:"Первый при Сидзугатакэ. И тут первый." }),
    c("tokugawa", "P2", "munenori", "jp-young-samurai", 0, 0,
      { en:"Yagyū Munenori", ru:"Ягю Мунэнори" }, { en:"Sword Teacher of the Shoguns", ru:"Учитель меча сёгунов" },
      { en:"Taught two shoguns the sword, and wrote that it should give life.", ru:"Учил мечу двух сёгунов и писал, что меч должен дарить жизнь." },
      { en:"Life-Giving Sword", ru:"Меч жизни" }, { en:"The sword that gives life. Mostly to me.", ru:"Меч, дарующий жизнь. В основном мне." }),
    c("tokugawa", "P3", "hikozaemon", "jp-ashigaru", 1, 0,
      { en:"Ōkubo Hikozaemon", ru:"Окубо Хикодзаэмон" }, { en:"The Honest Grumbler", ru:"Честный ворчун" },
      { en:"Wrote a whole memoir on how everyone else was wrong.", ru:"Написал целые мемуары о том, как ошибались все остальные." },
      { en:"Told You So", ru:"Я же говорил!" }, { en:"Wrote it all down. Will remind you.", ru:"Всё записал. Ещё напомнит." }),
    c("tokugawa", "P4", "nagamasa", "jp-young-samurai", 1, 0,
      { en:"Kuroda Nagamasa", ru:"Курода Нагамаса" }, { en:"The Persuader", ru:"Мастер уговоров" },
      { en:"Won the battle by letter before the first arrow flew.", ru:"Выиграл битву письмами ещё до первой стрелы." },
      { en:"Join Our Side", ru:"Переходи к нам" }, { en:"Kobayakawa said yes. Eventually.", ru:"Кобаякава согласился. В итоге." }),
    c("tokugawa", "P5", "musashi", "jp-ashigaru", 0, 0,
      { en:"Miyamoto Musashi", ru:"Миямото Мусаси" }, { en:"The Two-Sword Duellist", ru:"Мастер двух мечей" },
      { en:"Won sixty duels with two swords. And one with an oar.", ru:"Выиграл шестьдесят поединков двумя мечами. И один — веслом." },
      { en:"Two Heavens", ru:"Два неба" }, { en:"Two swords: one strikes, one guards.", ru:"Два меча: один бьёт, другой хранит." }),
    c("tokugawa", "P6", "masamune", "jp-young-samurai", 0, 0,
      { en:"Date Masamune", ru:"Датэ Масамунэ" }, { en:"The One-Eyed Dragon", ru:"Одноглазый дракон" },
      { en:"Came late to Hideyoshi dressed for his own funeral. It worked.", ru:"Опоздал к Хидэёси, одевшись на собственные похороны. Сработало." },
      { en:"White Robes", ru:"Белые одежды" }, { en:"Dressed for death at Odawara. Walked out alive.", ru:"Под Одаварой оделся к смерти. Ушёл живым." }),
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
    c("maurya", "Q", "sanghamitra", "in-queen", 0, 1,
      { en:"Sanghamitra", ru:"Сангхамитра" }, { en:"Bearer of the Bodhi Tree", ru:"Хранительница древа Бодхи" },
      { en:"Sailed to Lanka with a sacred tree. Customs asked nothing.", ru:"Приплыла на Ланку со священным деревом. Таможня вопросов не задавала." },
      { en:"Across the Sea", ru:"Через море" }, { en:"Carried a tree across the sea. Reaches you too.", ru:"Донесла дерево через море. Дотянется и до тебя." }),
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
    c("maurya", "R1", "megasthenes", "in-brute", 0, 1,
      { en:"Megasthenes", ru:"Мегасфен" }, { en:"Envoy at Pataliputra", ru:"Посол в Паталипутре" },
      { en:"Came as an envoy, stayed to count the towers. All 570 of them.", ru:"Приехал послом, остался считать башни. Все 570." },
      { en:"Walls of the Capital", ru:"Стены столицы" }, { en:"570 towers, 64 gates. All in the book.", ru:"570 башен, 64 ворот. Всё записано." }),
    c("maurya", "R2", "porus", "in-brute", 1, 0,
      { en:"Porus", ru:"Пор" }, { en:"The King on the Hydaspes", ru:"Царь на Гидаспе" },
      { en:"Lost to Alexander and asked to be treated like a king. He was.", ru:"Проиграл Александру и попросил обращаться с ним как с царём. Так и вышло." },
      { en:"Porus's Elephants", ru:"Слоны Пора" }, { en:"Alexander remembered these elephants.", ru:"Александр этих слонов запомнил." }),
    c("maurya", "P1", "mahinda", "in-warrior", 0, 1,
      { en:"Mahinda", ru:"Махинда" }, { en:"The Island Monk", ru:"Монах острова" },
      { en:"Brought the Dharma to Lanka by quizzing the king about mango trees.", ru:"Принёс учение на Ланку, устроив царю викторину про манговые деревья." },
      { en:"The Middle Way", ru:"Срединный путь" }, { en:"Not a miss. Not a crit. Enlightened graze.", ru:"Не промах, не крит. Просветлённое ранение." }),
    c("maurya", "P2", "durdhara", "in-spear-maiden", 0, 0,
      { en:"Durdhara", ru:"Дурдхара" }, { en:"Mother of Bindusara", ru:"Мать Биндусары" },
      { en:"Shared the king's dinner. Chanakya had seasoned it. Her son lived.", ru:"Разделила ужин с царём. Чанакья его приправил. Её сын выжил." },
      { en:"Mother's Gift", ru:"Дар матери" }, { en:"She gave her son his life. Gives you yours.", ru:"Подарила сыну жизнь. Подарит и тебе." }),
    c("maurya", "P3", "kunala", "in-warrior", 1, 0,
      { en:"Kunala", ru:"Кунала" }, { en:"Prince of Beautiful Eyes", ru:"Царевич с прекрасными глазами" },
      { en:"Blind, he sang at his father's court and won a kingdom for his son.", ru:"Слепым пел при дворе отца и выпросил царство для сына." },
      { en:"Lullaby", ru:"Колыбельная" }, { en:"Sings so well, enemies forget to move.", ru:"Поёт так, что враг забывает ходить." }),
    c("maurya", "P4", "bhadrabahu", "in-mace-warrior", 0, 0,
      { en:"Bhadrabahu", ru:"Бхадрабаху" }, { en:"The Teacher Who Foresaw Famine", ru:"Учитель, предвидевший голод" },
      { en:"Predicted a famine and moved south. Took an emperor along.", ru:"Предсказал голод и ушёл на юг. Прихватил с собой императора." },
      { en:"Foresight", ru:"Прозорливость" }, { en:"Saw a famine twelve years long. Sees your gap.", ru:"Предвидел голод на двенадцать лет. Видит брешь." }),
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
    c("maurya", "P8", "rakshasa", "in-mace-warrior", 1, 0,
      { en:"Rakshasa", ru:"Ракшаса" }, { en:"The Loyal Enemy", ru:"Верный враг" },
      { en:"Lost one ring and gained a new king. Chanakya planned both.", ru:"Потерял перстень и обрёл нового царя. Чанакья спланировал и то и другое." },
      { en:"Signet Ring", ru:"Перстень" }, { en:"Lost his ring. Found a new master. Hits hard.", ru:"Потерял перстень, нашёл господина. Бьёт больно." }),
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
      { en:"Took Mount Dingjun as an old soldier. Refuses to retire on principle.", ru:"Взял гору Динцзюнь стариком. На покой не уходит из принципа." },
      { en:"Old, Not Blind", ru:"Стар, не слеп" }, { en:"An old soldier at Dingjun. Still hits.", ru:"Под Динцзюнем — старый солдат. Попадает." }),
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
    c("china", "P5", "masu", "china-pawn", 1, 0,
      { en:"Ma Su", ru:"Ма Су" }, { en:"The Man Who Lost Jieting", ru:"Тот, кто потерял Цзетин" },
      { en:"Gave brilliant advice for years. Then camped on a hill.", ru:"Годами давал блестящие советы. А потом встал лагерем на холме." },
      { en:"Attack the Heart", ru:"Бей в сердце" }, { en:"Win hearts, not cities. This one is a heart.", ru:"Покоряй сердца, не города. Это — сердце." }),
    c("china", "P6", "fazheng", "china-pawn", 0, 0,
      { en:"Fa Zheng", ru:"Фа Чжэн" }, { en:"The Planner of Hanzhong", ru:"Стратег Ханьчжуна" },
      { en:"Repaid every favour and every grudge. Kept careful accounts.", ru:"Отплачивал за каждую милость и каждую обиду. Вёл точный счёт." },
      { en:"Now Is the Time", ru:"Час настал" }, { en:"At Dingjun he picked the moment. This is it.", ru:"Под Динцзюнем он выбрал миг. Вот он." }),
    c("china", "P7", "maliang", "china-pawn", 1, 0,
      { en:"Ma Liang", ru:"Ма Лян" }, { en:"White Eyebrows", ru:"Белые брови" },
      { en:"Five gifted brothers. The one with white eyebrows was the best.", ru:"Пять одарённых братьев. Лучший — тот, что с белыми бровями." },
      { en:"White Eyebrows", ru:"Белые брови" }, { en:"Best of five brothers. Hits like all five.", ru:"Лучший из пяти братьев. Бьёт за всех пятерых." }),
    c("china", "P8", "liushan", "china-pawn", 0, 0,
      { en:"Liu Shan", ru:"Лю Шань" }, { en:"The Last Emperor of Shu", ru:"Последний император Шу" },
      { en:"Rescued as a baby, emperor for forty years, never homesick.", ru:"Спасён младенцем, сорок лет на троне, по дому не скучал." },
      { en:"Too Happy to Miss", ru:"Не скучаю" }, { en:"Doesn't miss Shu. Doesn't miss you either.", ru:"По Шу не скучает. И мимо не бьёт." })
  );
  var byId = {};
  CARDS.forEach(function (x) { byId[x.id] = x; });
  /* alt art: only where a real alternate render of the same hero exists in assets/cut/ */
  [alt('tokugawa:K:ieyasu', 'ieyasu-alt', 'jp-ieyasu-alt',
    { en: '“The Old Tanuki” — what his rivals called him. Never to his face.', ru: '«Старый тануки» — так звали его соперники. За глаза, конечно.' })
  ].forEach(function (x) { CARDS.push(x); byId[x.id] = x; });
  CARDS.forEach(function (x) { x.legendary = x.rarity === 'legendary'; });

  /* card ids of heroes that were replaced by better-known people of the same army and slot: old id → new id.
     Saves made before the swap keep their cards, deck slots and progress (meta.js migrate() maps ids through canon). */
  var RENAMED = {
    'tokugawa:B:unpachi': 'tokugawa:B:kanbei', 'tokugawa:R:tadatsugu': 'tokugawa:R:kiyomasa',
    'tokugawa:P:tadayoshi': 'tokugawa:P:munenori', 'tokugawa:P:takatora': 'tokugawa:P:musashi',
    'tokugawa:P:tadaoki': 'tokugawa:P:masamune',
    'maurya:Q:asandhimitra': 'maurya:Q:sanghamitra', 'maurya:R:pushyagupta': 'maurya:R:megasthenes',
    'maurya:R:tushaspa': 'maurya:R:porus', 'maurya:P:sanghamitra': 'maurya:P:durdhara',
    'maurya:P:tivala': 'maurya:P:bhadrabahu', 'maurya:P:vitashoka': 'maurya:P:rakshasa',
    'china:P:liaohua': 'china:P:masu', 'china:P:wangping': 'china:P:fazheng',
    'china:P:zhangni': 'china:P:maliang', 'china:P:dengzhi': 'china:P:liushan'
  };

  var armyById = {};
  ARMIES.forEach(function (a) { armyById[a.id] = a; });

  function card(id) { return byId[id] || null; }
  /** the current id of a card id from an older save (renamed heroes map to their replacement; others pass through) */
  function canon(id) { return Object.prototype.hasOwnProperty.call(RENAMED, id) ? RENAMED[id] : id; }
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
    RENAMED: RENAMED, card: card, canon: canon, army: army, cards: cards, baseCards: baseCards, cardForKey: cardForKey, playableArmies: playableArmies, tx: tx
  } };
});
