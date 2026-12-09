/* TIMURAJI · Battle Chess — data-lines.js (BC.lines)
 * V5 comedy lines: what every roster hero says around a battle, and what each army's general mutters from the corner.
 * Display-only text (no rules read it). Tone: Stronghold's deadpan advisor meets GTA-radio irony — family-friendly,
 * historically grounded: biography callbacks, name-drop pride, invitations to defect, bathos, sparing anachronism.
 *
 * API (all pure, deterministic):
 *   BC.lines.hero(army, slot)            → { pre:[{en,ru}…], preDef:[…], win:[…], lose:[…] }   (class fallback for unknown)
 *   BC.lines.general(army)               → { id, name:{en,ru}, title:{en,ru}, art, src, lines:{ <event>:[{en,ru}×3] } }
 *   BC.lines.pick(army, slot, kind, seed, lang)   → string   (seed: number or string, e.g. ply + piece id)
 *   BC.lines.say(army, event, seed, lang)         → string   (a general's line)
 *   BC.lines.talk(army, kind, seed, lang)        → string   (V7 board talk: taunt / reply / deploy, ≤ 30 chars)
 *   BC.lines.KINDS, BC.lines.EVENTS, BC.lines.LIMITS
 * Some Shu lines riff on the 14th-century novel Romance of the Three Kingdoms (peach garden, east wind, borrowed arrows,
 * empty fort, Meng Huo ×7, «I dare!», Fallen Phoenix Slope): in-character jokes about a hero's legend, not history claims.
 * Limits (tests/v5-lines.test.js): hero lines RU ≤ 42 / EN ≤ 46 chars; general lines RU ≤ 56 / EN ≤ 60; RU has no Latin. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  var KINDS = ['pre', 'preDef', 'win', 'lose'];
  var EVENTS = ['matchStart', 'firstBlood', 'bigCapture', 'lostPiece', 'kingInDanger', 'elixirReady', 'superUsed', 'timeLow', 'victory', 'defeat'];
  var LIMITS = { hero: { ru: 42, en: 46 }, general: { ru: 56, en: 60 } };

  // ---------------------------------------------------------------------------------------------------------------
  // Heroes: [EN, RU] pairs. pre = attacker before the roll · preDef = defender's retort · win = after winning the fight ·
  // lose = after losing it / being struck down. Two options each.
  // ---------------------------------------------------------------------------------------------------------------
  var HERO = {
  tokugawa: {
    K: {   // Tokugawa Ieyasu: hostage childhood, waited out everyone, the cuckoo poem
      pre:   [['I waited forty years. You won\'t take long.', 'Я ждал сорок лет. На тебя — минута.'],
              ['Patience over. Briefly.', 'Терпение кончилось. Ненадолго.']],
      preDef:[['I\'ll wait. You\'ll get tired.', 'Я подожду. Ты устанешь.'],
              ['Hostage at six. You don\'t scare me.', 'Заложник с шести лет. Не пугай.']],
      win:   [['Waited. Won. As usual.', 'Подождал. Победил. Как обычно.'],
              ['The cuckoo sang. I barely waited.', 'Кукушка запела. Я почти не ждал.']],
      lose:  [['Fine. I\'ll wait for the rematch.', 'Ладно. Подожду реванша.'],
              ['For the chronicle: I was resting.', 'Летописцу: я просто отдыхал.']] },
    Q: {   // Komatsuhime: shut Numata's gate on her own father-in-law
      pre:   [['Even my father-in-law got no further.', 'Даже свёкор дальше ворот не прошёл.'],
              ['Honda\'s daughter. Do the maths.', 'Я дочь Хонды. Делай выводы.']],
      preDef:[['The gate is shut. For you too.', 'Ворота закрыты. Для тебя тоже.'],
              ['Grandpa wasn\'t let in. Nor are you.', 'Дедушку не пустила. И тебя не пущу.']],
      win:   [['Visiting hours are over.', 'Приёмные часы окончены.'],
              ['Papa will be proud. Again.', 'Папа будет гордиться. Снова.']],
      lose:  [['Who left the gate open?', 'Кто оставил ворота открытыми?'],
              ['Don\'t tell my father.', 'Только папе не говорите.']] },
    N1: {  // Ii Naomasa: the Red Devil, struck first in the fog, shot chasing the Shimazu; Hikone's cat wears his helmet
      pre:   [['Red armour: you\'ll see me coming. Too late.', 'Красный — чтобы ты видел. Поздно.'],
              ['The Red Devil makes house calls.', 'Красный дьявол выезжает на дом.']],
      preDef:[['Charging the Red Devil? Bold.', 'На Красного дьявола? Смело.'],
              ['Usually I\'m the one charging.', 'Вообще-то нападаю обычно я.']],
      win:   [['Fog, enemy, done. Next.', 'Туман, враг, готово. Следующий.'],
              ['One day they\'ll make a cat of me.', 'Когда-нибудь в мою честь сделают кота.']],
      lose:  [['Should not have chased the Shimazu…', 'Не надо было гнаться за Симадзу…'],
              ['Devil down. Temporarily.', 'Дьявол повержен. Временно.']] },
    N2: {  // Honda Tadakatsu: 57 battles without a wound, the dragonfly-cutting spear Tonbokiri
      pre:   [['Fifty-seven battles. You\'re next.', 'Пятьдесят семь битв. Ты — следующий.'],
              ['Tonbokiri cuts dragonflies. You\'re bigger.', 'Тонбокири рубит стрекоз. Ты крупнее.']],
      preDef:[['Not one wound in 57 battles. Try.', 'Ни одной раны за 57 битв. Попробуй.'],
              ['A dragonfly tried that too.', 'Стрекоза тоже пробовала.']],
      win:   [['Wounds: still zero. Keep counting.', 'Ран по-прежнему ноль. Считайте дальше.'],
              ['Fifty-eight. I need a longer scroll.', 'Пятьдесят восемь. Нужен свиток длиннее.']],
      lose:  [['Fifty-seven battles… and THIS?', 'Пятьдесят семь битв… и вот это?'],
              ['Not a wound. A misunderstanding.', 'Это не рана. Это недоразумение.']] },
    B1: {  // Kuroda Kanbei: Hideyoshi's strategist, lamed by a year in the Arioka cell, Josui, father of Nagamasa
      pre:   [['A year in a cell. I planned this there.', 'Год в темнице. Там я это и спланировал.'],
              ['My leg limps. My aim doesn\'t.', 'Нога хромает. Прицел — нет.']],
      preDef:[['You\'re in my plan. Page four.', 'Ты в моём плане. Страница четыре.'],
              ['Arioka didn\'t break me. Nor will you.', 'Ариока меня не сломала. И ты не сломаешь.']],
      win:   [['Exactly as calculated.', 'Ровно как рассчитано.'],
              ['Nagamasa, are you watching? Learn.', 'Нагамаса, смотришь? Учись.']],
      lose:  [['That was not in the plan. I\'ll add it.', 'Этого не было в плане. Допишу.'],
              ['Back to the cell to think again.', 'Обратно в темницу — думать заново.']] },
    B2: {  // Hattori Hanzō: led Ieyasu through Iga in 1582; films later made him a ninja
      pre:   [['I\'m not a ninja. That\'s the films.', 'Я не ниндзя. Это всё кино.'],
              ['You didn\'t see me. Nobody does.', 'Ты меня не видел. Никто не видит.']],
      preDef:[['Behind you. No, really.', 'Я сзади. Нет, правда.'],
              ['I led Ieyasu through Iga. And you out.', 'Иэясу я вывел из Ига. Тебя — вон.']],
      win:   [['Gone before the dust settled.', 'Ушёл раньше, чем осела пыль.'],
              ['Iga taught me shortcuts.', 'Ига научила срезать путь.']],
      lose:  [['They won\'t show this in the films.', 'Этого в кино не покажут.'],
              ['Ninjas trip too. Not that I am one.', 'Ниндзя тоже спотыкаются. Я не ниндзя.']] },
    R1: {  // Torii Mototada: held Fushimi about 11 days to buy his friend time
      pre:   [['Out from behind the walls. For once.', 'Раз в жизни вышел из-за стен.'],
              ['Eleven days at Fushimi. You\'ll be shorter.', 'Одиннадцать дней в Фусими. Ты — короче.']],
      preDef:[['I held a castle for 11 days. You?', 'Я держал замок 11 дней. А ты?'],
              ['Knock all you like. Nobody\'s home.', 'Стучи-стучи. Не откроют.']],
      win:   [['Day twelve. Still holding.', 'День двенадцатый. Держимся.'],
              ['Ieyasu owes me a cup of tea.', 'Иэясу должен мне чашку чая.']],
      lose:  [['I bought time. That was the job.', 'Я выиграл время. Это и была работа.'],
              ['Tell Ieyasu: as we agreed.', 'Скажите Иэясу: как договаривались.']] },
    R2: {  // Katō Kiyomasa: one of the Seven Spears, held Ulsan starving, built Kumamoto's curved walls; tall helmet
      pre:   [['One of the Seven Spears. The tall one.', 'Одно из Семи копий. Самое высокое.'],
              ['Ulsan taught me to hold. Now I push.', 'Ульсан научил держать. Теперь давлю.']],
      preDef:[['My walls curve. You\'ll slide off.', 'Мои стены изогнуты. Соскользнёшь.'],
              ['I held Ulsan starving. You\'re a snack.', 'Ульсан держал голодным. Ты — закуска.']],
      win:   [['Another stone for Kumamoto.', 'Ещё один камень для Кумамото.'],
              ['The tiger is a legend. This is real.', 'Тигр — легенда. А это — правда.']],
      lose:  [['Fell off my own wall. Embarrassing.', 'Свалился со своей же стены. Позор.'],
              ['Tell Masanori I slipped. Nothing more.', 'Скажите Масанори: поскользнулся. И всё.']] },
    P1: {  // Fukushima Masanori: one of the Seven Spears, led the vanguard — and Naomasa beat him to the first strike
      pre:   [['First spear! Naomasa, don\'t you dare.', 'Первое копьё! Наомаса, даже не думай.'],
              ['One of the Seven Spears. The angry one.', 'Одно из Семи копий. Самое злое.']],
      preDef:[['You attack ME? I\'m the vanguard!', 'На меня? Я же авангард!'],
              ['Careful. I have a temper.', 'Осторожно. Я вспыльчивый.']],
      win:   [['Write it down: Fukushima, first!', 'Запишите: Фукусима — первый!'],
              ['Spear count: one more.', 'Копьё: плюс один.']],
      lose:  [['Who moved the enemy?!', 'Кто передвинул врага?!'],
              ['Naomasa will never let me forget this.', 'Наомаса мне это припомнит.']] },
    P2: {  // Yagyū Munenori: Shinkage-ryū, sword teacher of two shoguns, "the sword that gives life", friend of Takuan
      pre:   [['A lesson. The shoguns pay for these.', 'Урок. Сёгуны за такие платят.'],
              ['Sword out. Mind calm.', 'Меч наружу. Ум спокоен.']],
      preDef:[['I teach shoguns. You\'re not one.', 'Я учу сёгунов. Ты не сёгун.'],
              ['Your stance is wrong. I\'ll inspect it.', 'Стойка неверная. Сейчас проверю.']],
      win:   [['Lesson over. No charge.', 'Урок окончен. Бесплатно.'],
              ['Takuan would call that no-mind.', 'Такуан назвал бы это «не-умом».']],
      lose:  [['Even teachers get a lesson.', 'Иногда и учителю дают урок.'],
              ['Don\'t tell the shogun. Please.', 'Сёгуну только не говорите.']] },
    P3: {  // Ōkubo Hikozaemon: the honest grumbler who wrote a blunt soldier's history
      pre:   [['In my day we attacked properly.', 'В наше время нападали как надо.'],
              ['This goes in my memoirs. Not kindly.', 'Это войдёт в мемуары. Не в твою пользу.']],
      preDef:[['Young people. No respect.', 'Ох уж эта молодёжь.'],
              ['Quiet, I\'m writing a book.', 'Тише, я книгу пишу.']],
      win:   [['Chapter twelve: I was right again.', 'Глава двенадцатая: я снова прав.'],
              ['Nobody thanks the old soldier.', 'Спасибо не скажут. Как всегда.']],
      lose:  [['I\'ll complain about this in writing.', 'Я на это напишу жалобу.'],
              ['Record it as a tactical retreat.', 'Запишите: тактическое отступление.']] },
    P4: {  // Kuroda Nagamasa: the persuader who talked Western lords (Kobayakawa!) over
      pre:   [['Last offer: join our side?', 'Последнее предложение: к нам?'],
              ['Talking failed. Plan B.', 'Уговоры не сработали. План Б.']],
      preDef:[['Why fight? Join our side!', 'Зачем драться? Переходи к нам!'],
              ['I talked Kobayakawa round. You\'re next.', 'Кобаякаву я уговорил. Ты следующий.']],
      win:   [['The offer still stands, by the way.', 'Предложение, кстати, в силе.'],
              ['See? You should have joined us.', 'Видишь? Надо было к нам.']],
      lose:  [['Fine. Maybe I\'ll join YOUR side.', 'Ладно. Может, это я к вам перейду.'],
              ['Bad day for diplomacy.', 'Плохой день для дипломатии.']] },
    P5: {  // Miyamoto Musashi: 60+ duels, two swords, late to Ganryūjima with an oar, The Book of Five Rings, painter
      pre:   [['Duel number sixty-one. Ready?', 'Поединок номер шестьдесят один. Готов?'],
              ['Two swords. You have one. Unfair? Yes.', 'Два меча. У тебя один. Нечестно? Да.']],
      preDef:[['Sorry I\'m late. That was on purpose.', 'Простите, опоздал. Нарочно.'],
              ['I won with an oar once. You\'re easier.', 'Я раз победил веслом. Ты попроще.']],
      win:   [['That goes in the Book of Five Rings.', 'Это войдёт в «Книгу пяти колец».'],
              ['Now I\'ll paint it. A shrike, maybe.', 'Теперь нарисую. Может, сорокопута.']],
      lose:  [['Sixty wins. Don\'t count this one.', 'Шестьдесят побед. Эту не считайте.'],
              ['Back to the cave to rewrite a ring.', 'В пещеру — переписать одно кольцо.']] },
    P6: {  // Date Masamune: the One-Eyed Dragon, crescent helmet, came to Odawara in white, founded Sendai, embassy to Rome
      pre:   [['The crescent rises. You set.', 'Полумесяц восходит. Ты — заходишь.'],
              ['The dragon of the north comes south.', 'Дракон севера идёт на юг.']],
      preDef:[['I came to Odawara in white. Still here.', 'К Одаваре пришёл в белом. И жив.'],
              ['Aim for my blind side? Bold guess.', 'Бить с незрячей стороны? Смело.']],
      win:   [['A letter to Rome: we won.', 'Письмо в Рим: мы победили.'],
              ['Sendai will hear of this.', 'Сэндай об этом узнает.']],
      lose:  [['Bad angle. My blind side.', 'Неудачный угол. Слепая сторона.'],
              ['Fetch the white robes. Again.', 'Несите белые одежды. Опять.']] },
    P7: {  // Ikeda Terumasa: took Gifu in a day, Ieyasu's son-in-law, built the White Heron (Himeji)
      pre:   [['Gifu took a day. You\'ll take less.', 'Гифу — за день. Тебя — быстрее.'],
              ['The shogun\'s son-in-law. Make way.', 'Зять сёгуна. Посторонись.']],
      preDef:[['I take castles. You\'re a shed.', 'Я беру замки. А ты — сарай.'],
              ['Not the face! Himeji is watching.', 'Не по лицу! Химэдзи смотрит.']],
      win:   [['Before lunch. As promised.', 'До обеда. Как и обещал.'],
              ['I\'ll build a white castle here.', 'Построю здесь белый замок.']],
      lose:  [['My father-in-law will hear of this…', 'Тесть об этом узнает…'],
              ['Sometimes a day isn\'t enough.', 'Иногда и дня мало.']] },
    P8: {  // Kobayakawa Hideaki: the turncoat whose noon switch decided Sekigahara
      pre:   [['Er… which side am I on today?', 'Э-э… я сегодня за кого?'],
              ['Right! I\'ve decided! I think.', 'Всё, решился! Кажется.']],
      preDef:[['Wait, I\'m on your side! No?', 'Стой, я же за вас! Нет?'],
              ['Can we talk this over? At noon?', 'Давай обсудим? В полдень?']],
      win:   [['Picked the right side! This time.', 'Угадал сторону! На этот раз.'],
              ['That was the plan. Since noon.', 'Так и было задумано. С полудня.']],
      lose:  [['Should have switched sooner.', 'Надо было перейти раньше.'],
              ['Can I switch back?', 'А можно обратно?']] }
  },
  maurya: {
    K: {   // Ashoka: Chaṇḍāśoka the Fierce, then dhamma after Kalinga, edicts on rocks
      pre:   [['Before dhamma, I was much worse.', 'До дхаммы я был страшнее.'],
              ['I\'ll carve this on a rock later.', 'Потом высеку это на скале.']],
      preDef:[['I\'m reformed. Mostly.', 'Я исправился. В основном.'],
              ['Beloved of the gods. Not of you.', 'Возлюбленный богов. Не твой.']],
      win:   [['New edict: I won.', 'Новый эдикт: я победил.'],
              ['I feel bad. Briefly. Very briefly.', 'Мне жаль. Недолго. Очень недолго.']],
      lose:  [['A lesson in humility. Carve it.', 'Урок смирения. Высечь на камне.'],
              ['Fine. Dhamma says forgive.', 'Ладно. Дхамма велит прощать.']] },
    Q: {   // Sanghamitra: Ashoka's daughter, a nun; sailed to Lanka with a sapling of the Bodhi tree; Mahinda's sister
      pre:   [['A nun with a sapling. Fear me.', 'Монахиня с саженцем. Бойся.'],
              ['Mind the branch. It\'s sacred.', 'Осторожно, ветка. Она священная.']],
      preDef:[['The tree still grows. I\'ll stand too.', 'Дерево до сих пор растёт. И я устою.'],
              ['Ashoka\'s daughter. Choose your move well.', 'Дочь Ашоки. Выбирай ход с умом.']],
      win:   [['Rooted.', 'Укоренилась.'],
              ['Mahinda, did you see that?', 'Махинда, ты видел?']],
      lose:  [['Even trees bend in a storm.', 'И деревья гнутся в бурю.'],
              ['Somebody water the branch.', 'Кто-нибудь, полейте ветку.']] },
    N1: {  // Chandragupta: founded the empire, gave Seleucus 500 elephants, pupil of Chanakya
      pre:   [['I gave Seleucus 500 elephants. Here\'s one.', 'Селевку я отдал 500 слонов. Вот ещё.'],
              ['I built an empire. You\'re an evening.', 'Я построил империю. Ты — на вечер.']],
      preDef:[['Chanakya warned me about you.', 'Чанакья меня про тебя предупреждал.'],
              ['Even Alexander\'s men turned back.', 'Даже воины Александра повернули.']],
      win:   [['One more province. Paperwork later.', 'Ещё одна провинция. Бумаги потом.'],
              ['All as Chanakya planned. Annoying.', 'Всё по плану Чанакьи. Даже обидно.']],
      lose:  [['Chanakya didn\'t plan for this.', 'Этого Чанакья не планировал.'],
              ['Should have kept one elephant.', 'Надо было оставить себе слона.']] },
    N2: {  // Bindusara: "Amitrochates", slayer of foes; asked a Seleucid king for figs and a philosopher
      pre:   [['Slayer of foes. It says so on my title.', 'Сокрушитель врагов. Так и написано.'],
              ['I asked the Greeks for figs and a sage.', 'Я просил у греков инжир и философа.']],
      preDef:[['The Greeks sent figs. You sent… you?', 'Греки прислали инжир. А ты — себя?'],
              ['I\'m Ashoka\'s dad. Mind your step.', 'Я папа Ашоки. Полегче.']],
      win:   [['One more foe. The title holds.', 'Ещё один враг. Титул оправдан.'],
              ['Philosophy lesson over.', 'Урок философии окончен.']],
      lose:  [['Slayer of foes… how ironic.', 'Сокрушитель врагов… иронично.'],
              ['Not a word to Ashoka.', 'Ашоке ни слова.']] },
    B1: {  // Chanakya: the kingmaker, author of the Arthashastra (statecraft, spies)
      pre:   [['As I planned! Page four hundred.', 'Всё по плану! Страница четыреста.'],
              ['I wrote the book on this. Literally.', 'Я написал об этом книгу. Буквально.']],
      preDef:[['I foresaw this. Chapter nine.', 'Я это предвидел. Глава девятая.'],
              ['My spies said you\'d come.', 'Мои шпионы сказали, что ты придёшь.']],
      win:   [['As I planned! Obviously.', 'Всё по плану! Разумеется.'],
              ['I make kings. And unmake foes.', 'Царей я делаю. Врагов — отменяю.']],
      lose:  [['That was… part of a bigger plan.', 'Это… часть большего плана.'],
              ['I\'ll add a chapter on this.', 'Допишу об этом главу.']] },
    B2: {  // Radhagupta: the loyal minister who put Ashoka on the throne
      pre:   [['For the prince! He\'s king now, but still.', 'За царевича! Он уже царь, но всё же.'],
              ['The minister will see you now.', 'Министр вас примет. Сейчас.']],
      preDef:[['Appointments through my office.', 'Записываться через мою канцелярию.'],
              ['Loyal to Ashoka. Less so to you.', 'Верен Ашоке. Тебе — не очень.']],
      win:   [['Filed under «resolved».', 'Подшито в папку «решено».'],
              ['Ministers fight too. Rarely.', 'Министры тоже дерутся. Редко.']],
      lose:  [['I need a minister of my own.', 'Мне самому нужен министр.'],
              ['Report to the king: a delay.', 'Доложите царю: задержка.']] },
    R1: {  // Megasthenes: Seleucus' envoy at Pataliputra, wrote the lost Indica (570 towers, 64 gates; gold-digging ants)
      pre:   [['Envoy of Seleucus. Diplomatic immunity!', 'Посол Селевка. Неприкосновенность!'],
              ['Hold still. I\'m writing you down.', 'Не двигайся. Я тебя описываю.']],
      preDef:[['Sixty-four gates. All shut to you.', 'Шестьдесят четыре ворот. Все закрыты.'],
              ['I\'m a guest here. Mind your manners.', 'Я тут гость. Повежливее.']],
      win:   [['Noted for the Indica. Chapter one.', 'Записано в «Индику». Глава первая.'],
              ['Seleucus will want a full report.', 'Селевк захочет полный отчёт.']],
      lose:  [['Blame the gold-digging ants.', 'Валите всё на муравьёв-золотоискателей.'],
              ['This part of the book will be lost.', 'Эта часть книги потеряется.']] },
    R2: {  // Porus: met Alexander at the Hydaspes with elephants; asked to be treated "like a king"; kingdom restored
      pre:   [['My elephants met Alexander. Now, you.', 'Мои слоны видели Александра. Теперь тебя.'],
              ['A king attacks like a king.', 'Царь и нападает по-царски.']],
      preDef:[['Even Alexander gave my kingdom back.', 'Даже Александр вернул мне царство.'],
              ['I stood at the Hydaspes. I\'ll stand here.', 'Я стоял на Гидаспе. Устою и тут.']],
      win:   [['How to treat me? Like a winner.', 'Как со мной обращаться? Как с победителем.'],
              ['The elephants send their regards.', 'Слоны передают привет.']],
      lose:  [['Beaten, not bowed. Like last time.', 'Побеждён, но не сломлен. Как тогда.'],
              ['A storm at night. Always a storm.', 'Ночью гроза. Вечно гроза.']] },
    P1: {  // Mahinda: the monk who brought Buddhism to Lanka and tested its king with a mango riddle
      pre:   [['I\'m a monk. This is awkward.', 'Я монах. Неловко как-то.'],
              ['First, a riddle about mangoes.', 'Сначала загадка про манго.']],
      preDef:[['Sādhu! Now, please, stop.', 'Садху! А теперь, пожалуйста, хватит.'],
              ['Violence is a poor path. Watch.', 'Насилие — плохой путь. Смотри.']],
      win:   [['Sādhu. Let us both reflect.', 'Садху. Давай оба подумаем.'],
              ['The king of Lanka argued too. At first.', 'Царь Ланки тоже сперва спорил.']],
      lose:  [['All things pass. This too.', 'Всё проходит. И это пройдёт.'],
              ['Detachment. Practising it now.', 'Отрешённость. Тренируюсь.']] },
    P2: {  // Durdhara: Chandragupta's queen in a Jain legend; Chanakya's poison-proofing killed her, her son Bindusara lived
      pre:   [['A mother fights for her son.', 'Мать бьётся за сына.'],
              ['I\'ve tasted worse than you.', 'Я пробовала кое-что похуже.']],
      preDef:[['Chanakya, is this your plan too?', 'Чанакья, это тоже твой план?'],
              ['Careful. I\'m the mother of a king.', 'Осторожно. Я мать царя.']],
      win:   [['Bindusara, mother won!', 'Биндусара, мама победила!'],
              ['A drop of luck. Enough.', 'Капля удачи. Хватило.']],
      lose:  [['Never taste the king\'s dish.', 'Не пробуйте царское блюдо.'],
              ['Save my son. Nothing else matters.', 'Спасите сына. Остальное неважно.']] },
    P3: {  // Kunala: prince of beautiful eyes, blinded by a plot, forgave; sang his way home
      pre:   [['Hear my song! It\'s a long one.', 'Слушай мою песню! Она длинная.'],
              ['I forgave my stepmother. You\'re harder.', 'Я простил мачеху. С тобой сложнее.']],
      preDef:[['I forgive you. In advance.', 'Прощаю тебя. Заранее.'],
              ['Wait, I\'m mid-verse.', 'Погоди, я на середине куплета.']],
      win:   [['Encore? No? Fine.', 'На бис? Нет? Ладно.'],
              ['Won. And already forgiven you.', 'Победил. И уже простил.']],
      lose:  [['I forgive you. As usual.', 'Прощаю. Как обычно.'],
              ['That note was flat.', 'Эту ноту я сфальшивил.']] },
    P4: {  // Bhadrabahu: Jain teacher who foresaw a twelve-year famine and led monks (and Chandragupta) south
      pre:   [['I foresaw this move. Years ago.', 'Я предвидел этот ход. Давно.'],
              ['A teacher strikes gently. Mostly.', 'Учитель бьёт мягко. Обычно.']],
      preDef:[['I saw you coming. I see famines too.', 'Я видел, что ты придёшь. И голод вижу.'],
              ['My pupil was an emperor. And you?', 'Мой ученик был императором. А ты?']],
      win:   [['As foreseen. Now, south.', 'Как предсказано. Теперь на юг.'],
              ['Chandragupta, take notes.', 'Чандрагупта, записывай.']],
      lose:  [['I foresaw this too. Didn\'t help.', 'И это я предвидел. Не помогло.'],
              ['Time for the hill at Shravanabelagola.', 'Пора на холм в Шраванабелаголе.']] },
    P5: {  // Karuvaki: the second queen whose gifts were mango groves, gardens and almshouses
      pre:   [['I donate gardens. And defeats.', 'Я дарю сады. И поражения.'],
              ['A gift from the second queen.', 'Подарок от второй царицы.']],
      preDef:[['Mind the mango grove!', 'Не топчи манговую рощу!'],
              ['Second queen. First in a fight.', 'Вторая царица. Первая в драке.']],
      win:   [['Enter it in the edict. Under gifts.', 'Внесите в эдикт. В графу «дары».'],
              ['Have a mango. For the road.', 'Возьми манго. На дорожку.']],
      lose:  [['Charity for the enemy. Hm.', 'Благотворительность врагу. Хм.'],
              ['Second again.', 'Опять вторая.']] },
    P6: {  // Dasharatha: Ashoka's grandson, gave caves to ascetics
      pre:   [['I give away caves. Want one?', 'Я раздаю пещеры. Хочешь одну?'],
              ['Grandfather was Ashoka. No pressure.', 'Дед — Ашока. Никакого давления.']],
      preDef:[['Grandson of Ashoka. Behave.', 'Я внук Ашоки. Веди себя прилично.'],
              ['I\'ll retreat into a cave. Kidding.', 'Уйду в пещеру. Шучу.']],
      win:   [['One cave, freshly vacated.', 'Пещера освободилась.'],
              ['Grandfather would be proud. Maybe.', 'Дед бы гордился. Наверное.']],
      lose:  [['I\'ll be in my cave.', 'Я буду в своей пещере.'],
              ['Big sandals to fill, grandfather.', 'Дед, твои сандалии великоваты.']] },
    P7: {  // Samprati: the Jain king few sources mention; dates uncertain
      pre:   [['Few sources mention me. Let\'s fix that.', 'Обо мне мало источников. Исправим.'],
              ['Onward, Ujjain! Ujjain? Hello?', 'Вперёд, Удджайн! Удджайн, ты где?']],
      preDef:[['I spare even ants. You\'re no ant.', 'Я и муравья не трону. Но ты не муравей.'],
              ['My dates are vague. My aim isn\'t.', 'Даты мои неточны. Удар — точен.']],
      win:   [['There. Now you have a source.', 'Вот вам и источник.'],
              ['I\'ll put a temple here. A small one.', 'Поставлю тут храм. Маленький.']],
      lose:  [['Dates uncertain. Defeat, certain.', 'Даты неточны. Поражение — точно.'],
              ['Don\'t write this down.', 'Это не записывайте.']] },
    P8: {  // Rakshasa: the Nanda minister of the play Mudrarakshasa, undone by his own signet ring, won over by Chanakya
      pre:   [['For the Nandas! Still. Always.', 'За Нандов! До сих пор. Всегда.'],
              ['I\'ve plotted against better kings.', 'Я плёл заговоры и против царей получше.']],
      preDef:[['That letter is forged. I never sealed it!', 'Письмо поддельное. Я не запечатывал!'],
              ['Chanakya sent you, didn\'t he?', 'Тебя Чанакья подослал, да?']],
      win:   [['One for the Nandas.', 'Это — за Нандов.'],
              ['Even Chanakya can be outplayed. Once.', 'Даже Чанакью можно переиграть. Разок.']],
      lose:  [['Fine. I\'ll serve. For Chandanadasa.', 'Ладно. Буду служить. Ради Чанданадасы.'],
              ['Never lend anyone your ring.', 'Никому не одалживайте перстень.']] }
  },
  china: {
    K: {   // Liu Bei: sandal-seller turned emperor, the peach-garden oath, weeps easily
      pre:   [['From sandals to throne. You\'re a step.', 'От сандалий до трона. Ты — ступенька.'],
              ['Brothers! Er… where are my brothers?', 'Братья! Э-э… где мои братья?']],
      preDef:[['Benevolence first. Then the sword.', 'Сначала человечность. Потом меч.'],
              ['I swore an oath in a peach garden. Not to you.', 'Клялся в персиковом саду. Не тебе.']],
      win:   [['I\'m so moved. I may weep.', 'Я тронут. Сейчас заплачу.'],
              ['Need sandals? Cheap.', 'Сандалии не нужны? Недорого.']],
      lose:  [['Back to the sandal trade…', 'Обратно в торговлю сандалиями…'],
              ['Guan Yu! Zhang Fei! Anyone!', 'Гуань Юй! Чжан Фэй! Хоть кто-нибудь!']] },
    Q: {   // Zhao Yun (Zilong): carried the baby heir through Changban; "his whole body is courage"
      pre:   [['I am Zhao Zilong!', 'Я — Чжао Цзылун!'],
              ['I crossed Changban with a baby. You\'re easy.', 'Я прошёл Чанбань с младенцем. Ты — легче.']],
      preDef:[['I am Zhao Zilong! Didn\'t you hear?', 'Я — Чжао Цзылун! Не расслышал?'],
              ['All courage. Liu Bei said so.', 'Я весь — отвага. Лю Бэй сказал.']],
      win:   [['Zhao Zilong. Remember the spelling.', 'Чжао Цзылун. Запомни, как пишется.'],
              ['Easier than carrying a baby.', 'Это проще, чем нести младенца.']],
      lose:  [['Still Zhao Zilong. Just lying down.', 'Всё ещё Чжао Цзылун. Просто лёжа.'],
              ['Somebody hold the baby.', 'Кто-нибудь, подержите младенца.']] },
    N1: {  // Guan Yu: the magnificent beard, the Green Dragon blade, later worshipped as a god
      pre:   [['Behold the beard. Then the blade.', 'Узри бороду. Затем — клинок.'],
              ['Gods don\'t miss. I\'m nearly one.', 'Боги не промахиваются. Я — почти бог.']],
      preDef:[['Careful. Don\'t touch the beard.', 'Осторожно. Бороду не трогать.'],
              ['I was reading. This had better be good.', 'Я читал летопись. Повод веский?']],
      win:   [['The beard remains immaculate.', 'Борода безупречна, как прежде.'],
              ['They\'ll pray to me later. Start now.', 'Потом мне будут молиться. Начни сейчас.']],
      lose:  [['Not the beard!', 'Только не по бороде!'],
              ['A god of war… on a bad day.', 'Бог войны… в неудачный день.']] },
    N2: {  // Ma Chao: "Splendid Ma Chao"; Cao Cao fled him; Chengdu surrendered at the sight of him
      pre:   [['Cao Cao shaved his beard to flee me.', 'Цао Цао бороду сбрил, лишь бы удрать.'],
              ['A city surrendered at the sight of me. You?', 'Город сдался, увидев меня. А ты?']],
      preDef:[['Splendid Ma Chao. It\'s official.', 'Блистательный Ма Чао. Это официально.'],
              ['Chengdu gave up. Take the hint.', 'Чэнду сдался. Намёк понят?']],
      win:   [['Splendid, as advertised.', 'Блистательно, как и обещал.'],
              ['Another city? No? Just you, then.', 'Ещё город? Нет? Только ты.']],
      lose:  [['The west wind betrayed me.', 'Западный ветер меня подвёл.'],
              ['Don\'t tell Cao Cao.', 'Только Цао Цао не говорите.']] },
    B1: {  // Zhuge Liang: the fan, 100,000 borrowed arrows, the empty fort, Meng Huo caught seven times
      pre:   [['As the stars foretold! Roughly.', 'Как предсказали звёзды! Примерно.'],
              ['I borrowed 100,000 arrows. Have one.', 'Я занял сто тысяч стрел. Держи одну.']],
      preDef:[['The gates are open. Come in. If you dare.', 'Ворота открыты. Входи. Если решишься.'],
              ['Fan in hand. You worry.', 'Веер в руке. Волнуйся сам.']],
      win:   [['Foreseen. Fanned. Finished.', 'Предвидел. Обмахнулся. Готово.'],
              ['I\'ll let you go. Six more times.', 'Отпущу. Ещё шесть раз.']],
      lose:  [['The stars… lied?', 'Звёзды… соврали?'],
              ['The east wind is late.', 'Восточный ветер опаздывает.']] },
    B2: {  // Pang Tong: the Young Phoenix, rival of Zhuge Liang, fell at the slope later named for him
      pre:   [['Zhuge Liang is second best. Watch.', 'Чжугэ Лян — второй. Смотри.'],
              ['The phoenix rises! Briefly, but rises.', 'Феникс взлетает! Ненадолго, но взлетает.']],
      preDef:[['Judge my plans, not my face.', 'Суди по планам, а не по лицу.'],
              ['Just don\'t send me down a slope.', 'Только не по склону, умоляю.']],
      win:   [['Phoenix one, Dragon zero.', 'Феникс — один, Дракон — ноль.'],
              ['Tell Zhuge Liang. Slowly.', 'Расскажите Чжугэ Ляну. Медленно.']],
      lose:  [['I knew that slope had a bad name.', 'Знал я, что у склона дурное имя.'],
              ['Zhuge Liang will be unbearable now.', 'Чжугэ Лян теперь будет невыносим.']] },
    R1: {  // Zhang Fei: held Changban bridge with twenty riders by roaring at an army
      pre:   [['Who dares fight Zhang Fei? Oh. You.', 'Кто посмеет биться с Чжан Фэем? А, ты.'],
              ['I\'ll shout first. Then hit.', 'Сначала крикну. Потом ударю.']],
      preDef:[['An army stopped at my bridge. You too.', 'Армия встала у моего моста. Встань и ты.'],
              ['I AM ZHANG FEI! Sorry. Indoor voice.', 'Я — ЧЖАН ФЭЙ! Ой. Потише.']],
      win:   [['Twenty riders, one bridge, one you.', 'Двадцать всадников, мост — и ты.'],
              ['Brother Liu, look! Brother Guan, look!', 'Брат Лю, смотри! Брат Гуань, смотри!']],
      lose:  [['Too quiet. Should have shouted.', 'Слишком тихо. Надо было орать.'],
              ['Not at the bridge! Unfair!', 'Не на мосту! Нечестно!']] },
    R2: {  // Huang Zhong: the old general who charged down Mount Dingjun and killed Xiahou Yuan
      pre:   [['Old, not slow! Ask Xiahou Yuan.', 'Стар, да не слаб! Спроси Сяхоу Юаня.'],
              ['Downhill charge! My knees object.', 'Атака с горы! Колени против.']],
      preDef:[['Respect your elders. With a shield.', 'Уважай старших. Щитом.'],
              ['I\'ve outlived better than you.', 'Я пережил и получше тебя.']],
      win:   [['Mount Dingjun, part two.', 'Динцзюньшань, часть вторая.'],
              ['And they call me old.', 'А ещё говорят — старый.']],
      lose:  [['Now I\'m old AND slow.', 'Вот теперь и стар, и слаб.'],
              ['My knees did warn me.', 'Колени ведь предупреждали.']] },
    P1: {  // Wei Yan: wanted the Ziwu Valley shortcut; Zhuge Liang said no; Ma Dai got him in the end
      pre:   [['Shortcut through the Ziwu Valley!', 'Срежем через долину Цзыу!'],
              ['Zhuge said no. Doing it anyway.', 'Чжугэ сказал нет. Делаю всё равно.']],
      preDef:[['I don\'t do defence. I do shortcuts.', 'Я не обороняюсь. Я срезаю.'],
              ['My plan was better, you know.', 'Мой план был лучше, между прочим.']],
      win:   [['Told you. Shortcut.', 'Говорил же: короче.'],
              ['Ten thousand men? I needed one.', 'Десять тысяч? Хватило одного.']],
      lose:  [['The long way would have been fine.', 'Длинный путь был бы в самый раз.'],
              ['Is Ma Dai behind me?', 'Ма Дай у меня за спиной?']] },
    P2: {  // Jiang Wei: defected from Wei in 228, Zhuge Liang's heir, campaign after northern campaign
      pre:   [['I switched sides once. You could too.', 'Я сменил сторону. И ты можешь.'],
              ['Northern campaign number twelve!', 'Северный поход номер двенадцать!']],
      preDef:[['Join us. I did. No regrets.', 'Переходи к нам. Я перешёл — не жалею.'],
              ['The Chancellor taught me this one.', 'Этому меня научил канцлер.']],
      win:   [['For the Chancellor! He\'d approve.', 'За канцлера! Он бы одобрил.'],
              ['Best move I made: joining Shu.', 'Переход к Шу — лучшее решение.']],
      lose:  [['Campaign twelve: postponed.', 'Поход двенадцатый: перенесён.'],
              ['Still better than staying in Wei.', 'Всё равно лучше, чем в Вэй.']] },
    P3: {  // Guan Ping: Guan Yu's son
      pre:   [['With you, father! Father? Watch!', 'С тобой, отец! Отец, смотри!'],
              ['Beard pending. Courage ready.', 'Борода ещё растёт. Храбрость — уже.']],
      preDef:[['Father has the beard. I have the sword.', 'У отца — борода. У меня — меч.'],
              ['I wouldn\'t. My dad is Guan Yu.', 'Не советую. Мой папа — Гуань Юй.']],
      win:   [['Father, did you see? Father?', 'Отец, ты видел? Отец?'],
              ['A future god\'s son. Of course.', 'Сын будущего бога. Ну конечно.']],
      lose:  [['Father will be furious. Beard and all.', 'Отец будет в ярости. Вместе с бородой.'],
              ['His shadow is chilly.', 'В тени отца прохладно.']] },
    P4: {  // Ma Dai: "Who dares strike me down?" — "I dare!" (he ended Wei Yan's revolt)
      pre:   [['I\'ll catch you! I catch everyone.', 'Я тебя достану! Я всех достаю.'],
              ['Ma Chao\'s cousin. The quiet one.', 'Двоюродный брат Ма Чао. Тихий.']],
      preDef:[['Who dares? I dare!', 'Кто посмеет? Я посмею!'],
              ['Running? I\'m the Pursuer.', 'Убегать? Я же Преследователь.']],
      win:   [['Caught. Told you.', 'Поймал. Я же говорил.'],
              ['Cousin Ma Chao would say: splendid.', 'Брат Ма Чао сказал бы: блистательно.']],
      lose:  [['You\'re quicker than Wei Yan.', 'Ты шустрее Вэй Яня.'],
              ['I\'ll catch you next time.', 'В следующий раз достану.']] },
    P5: {  // Ma Su: brilliant talker; "attack hearts"; camped on the hill at Jieting against orders and lost the water
      pre:   [['To the hilltop! High ground always wins.', 'На вершину! Высота всегда побеждает.'],
              ['I read every book on war. Every one.', 'Я прочёл все книги о войне. Все.']],
      preDef:[['Who needs water with a view like this?', 'Зачем вода, когда такой вид?'],
              ['Wang Ping is fussing again. Ignore him.', 'Ван Пин опять ворчит. Не слушайте.']],
      win:   [['See? The hill was a fine idea.', 'Видите? Холм был отличной идеей.'],
              ['Liu Bei doubted me. Look now.', 'Лю Бэй во мне сомневался. А зря.']],
      lose:  [['Who cut off the water?!', 'Кто перекрыл воду?!'],
              ['Chancellor, please… don\'t cry.', 'Канцлер, прошу… не плачьте.']] },
    P6: {  // Fa Zheng: planned Hanzhong, chose the moment at Dingjun; repaid every favour and every grudge
      pre:   [['I picked this moment. Like at Dingjun.', 'Я выбрал этот миг. Как под Динцзюнем.'],
              ['You wronged me once. I remember.', 'Ты меня однажды обидел. Я помню.']],
      preDef:[['I repay every grudge. With interest.', 'Я плачу за каждую обиду. С процентами.'],
              ['Cao Cao knew my plans were mine.', 'Цао Цао знал: такие планы — мои.']],
      win:   [['A debt repaid. Who\'s next on the list?', 'Долг возвращён. Кто там следующий?'],
              ['Xiahou Yuan learned this too.', 'Сяхоу Юань тоже это усвоил.']],
      lose:  [['Write this one down. I\'ll repay it.', 'Запишите. Я за это отплачу.'],
              ['Without me, who will stop the next war?', 'Без меня кто остановит следующую войну?']] },
    P7: {  // Ma Liang: "White Eyebrows", best of the five Ma brothers; won over the Wuling tribes; fell after Yiling
      pre:   [['White Eyebrows. The best of five.', 'Белые брови. Лучший из пятерых.'],
              ['My brothers are good. I am better.', 'Братья хороши. А я лучше.']],
      preDef:[['Stare at the eyebrows all you like.', 'Смотри на брови сколько хочешь.'],
              ['I won the Wuling tribes with words.', 'Я завоевал племена Улина словом.']],
      win:   [['As expected of White Eyebrows.', 'Чего ещё ждать от Белых бровей.'],
              ['Write home: Ma Liang wins again.', 'Напишите домой: Ма Лян опять победил.']],
      lose:  [['Don\'t tell Ma Su. He\'ll gloat.', 'Ма Су не говорите. Будет злорадствовать.'],
              ['Yiling again… I hate Yiling.', 'Опять Илин… Не люблю Илин.']] },
    P8: {  // Liu Shan (A Dou): carried out of Changban by Zhao Yun; last emperor of Shu; "too happy here to miss Shu"
      pre:   [['Zhao Yun, carry me in! No? Fine.', 'Чжао Юнь, отнеси меня! Нет? Ладно.'],
              ['The Chancellor said I should try this.', 'Канцлер сказал: попробуй сам.']],
      preDef:[['I\'m the emperor. Ask the Chancellor.', 'Я император. Спросите канцлера.'],
              ['Careful. Zhao Yun carried me once.', 'Осторожно. Меня носил Чжао Юнь.']],
      win:   [['I won? Let\'s have a feast.', 'Я победил? Устроим пир.'],
              ['Father would be amazed. Truly.', 'Отец бы изумился. Правда.']],
      lose:  [['Fine. Luoyang is nice anyway.', 'Ладно. В Лояне тоже неплохо.'],
              ['Shu? Never heard of it.', 'Шу? Не слыхал о таком.']] }
  }
  };

  // class fallback for pieces without a roster entry (campaign crews, other armies)
  var CLASS = {
    K: { pre:   [['The king attacks. Rare, but it happens.', 'Король атакует. Редко, но бывает.'], ['Make way for the crown.', 'Дорогу короне.']],
         preDef:[['Guards! Er… fine, I\'ll do it.', 'Стража! Э-э… ладно, сам.'], ['Bow first. Then attack.', 'Сначала поклон. Потом атака.']],
         win:   [['Long live me.', 'Да здравствую я.'], ['Royal decree: you lost.', 'Царский указ: ты проиграл.']],
         lose:  [['Record it as a strategic pause.', 'Запишите как стратегическую паузу.'], ['The crown is dented. Barely.', 'Корона помята. Слегка.']] },
    Q: { pre:   [['Out of the way, please.', 'Позвольте пройти.'], ['I\'ll be quick.', 'Я быстро.']],
         preDef:[['Wrong door.', 'Не та дверь.'], ['You? Against me? Sweet.', 'Ты? Против меня? Мило.']],
         win:   [['Next.', 'Следующий.'], ['As expected.', 'Как и ожидалось.']],
         lose:  [['That was brand-new armour.', 'Это была новая броня.'], ['Not my best day.', 'Не мой день.']] },
    N: { pre:   [['Charge! The horse agrees.', 'В атаку! Конь согласен.'], ['Hold on to your helmet.', 'Держи шлем.']],
         preDef:[['Hooves first.', 'Сначала копыта.'], ['My horse bites.', 'Мой конь кусается.']],
         win:   [['The horse did half the work.', 'Половину сделал конь.'], ['Gallop of victory!', 'Победный галоп!']],
         lose:  [['The horse had other plans.', 'У коня были другие планы.'], ['I\'ll walk back.', 'Обратно пойду пешком.']] },
    B: { pre:   [['Loose! Aiming first, ideally.', 'Залп! Желательно прицелившись.'], ['Hold still. It helps.', 'Не дёргайся. Так проще.']],
         preDef:[['You\'re in my sights.', 'Ты на прицеле.'], ['I never miss. Often.', 'Я не промахиваюсь. Часто.']],
         win:   [['Told you: aim first, then loose.', 'Говорил же: сначала целюсь.'], ['Right where I aimed.', 'Куда целился.']],
         lose:  [['The wind. Definitely the wind.', 'Ветер. Точно ветер.'], ['Out of arrows. And luck.', 'Кончились стрелы. И удача.']] },
    R: { pre:   [['Walls can walk. Surprise.', 'Стены тоже ходят. Сюрприз.'], ['Here comes the masonry.', 'Каменная кладка идёт.']],
         preDef:[['Knock all you like. Nobody\'s home.', 'Стучи. Никого нет дома.'], ['I am the wall.', 'Я и есть стена.']],
         win:   [['Still standing.', 'Стою.'], ['Solid as ever.', 'Крепок, как всегда.']],
         lose:  [['Repairs needed.', 'Требуется ремонт.'], ['A crack. Small one.', 'Трещина. Маленькая.']] },
    P: { pre:   [['Me? Attack? Fine!', 'Я? В атаку? Ладно!'], ['Nobody expects the pawn.', 'Пехоту никто не ждёт.']],
         preDef:[['Just a pawn. A grumpy one.', 'Я просто пехота. Сердитая.'], ['I was told to stand here.', 'Мне велели тут стоять.']],
         win:   [['Promotion, please?', 'Повышение можно?'], ['Tell the general!', 'Генералу расскажите!']],
         lose:  [['Nobody remembers pawns anyway.', 'Пехоту всё равно не помнят.'], ['Worth a try.', 'Попробовать стоило.']] }
  };

  // ---------------------------------------------------------------------------------------------------------------
  // V7 talk (owner: «верни комментарии, общение в облачках персонажей друг с другом»): short lines per culture for the board's
  // speech-bubble exchanges (js/ui-field.js talk): taunt = an opener before a fight, reply = the other side answering a taunt
  // or a newcomer, deploy = a piece stepping onto the field. Each fits a phone bubble whole (EN / RU ≤ 30 chars, 2 lines).
  // Historical in tone: banners, clans, the Mandate of Heaven, Sun Tzu, Chanakya's Arthashastra, dharma, the Ganges.
  // ---------------------------------------------------------------------------------------------------------------
  var TALK = {
    tokugawa: {   // Japan: the clans of Sekigahara, banners, the way of the bow and the spear
      taunt:  [['Your banner falls today.', 'Твоё знамя падёт сегодня.'], ['Draw, if you dare.', 'Обнажай меч, если смеешь.'],
               ['The clan demands victory.', 'Клан требует победы.'], ['One strike. One lesson.', 'Один удар. Один урок.']],
      reply:  [['Words are wind. Steel answers.', 'Слова — ветер. Ответит сталь.'], ['Speak less. Strike true.', 'Меньше слов. Точнее удар.'],
               ['We\'ll see whose banner stands.', 'Посмотрим, чьё знамя устоит.'], ['My ancestors are watching.', 'Предки смотрят на меня.'],
               ['Come, then. I am ready.', 'Иди же. Я готов.'], ['The cherry falls. Not me.', 'Сакура опадёт. Не я.']],
      deploy: [['For the shōgun!', 'За сёгуна!'], ['The clan is here.', 'Клан на поле.'], ['Banners up!', 'Знамёна вверх!'], ['I take my post.', 'Встаю на пост.']]
    },
    china: {      // China: the Three Kingdoms, Sun Tzu, the Mandate of Heaven, the east wind
      taunt:  [['Sun Tzu wrote about you.', 'Сунь-цзы писал о таких.'], ['Heaven has chosen. Not you.', 'Небо выбрало. Не тебя.'],
               ['Your formation has holes.', 'В твоём строю дыры.'], ['Kneel to the Han.', 'Склонись перед Хань.']],
      reply:  [['Empty boasts, empty fort.', 'Пустые слова, пустая крепость.'], ['Heaven decides. Not you.', 'Решает Небо. Не ты.'],
               ['Fine words. Poor tactics.', 'Слова красивы, тактика слаба.'], ['The river flows past you.', 'Река течёт мимо тебя.'],
               ['Come. The east wind waits.', 'Иди. Восточный ветер ждёт.'], ['Sun Tzu would laugh.', 'Сунь-цзы бы посмеялся.']],
      deploy: [['For the Han!', 'За Хань!'], ['The banners of Shu!', 'Знамёна Шу!'], ['Formation ready!', 'Строй готов!'], ['I answer the call.', 'Я пришёл на зов.']]
    },
    maurya: {     // India: the Mauryan realm, Chanakya, war elephants, dharma, the Ganges
      taunt:  [['Chanakya planned your fall.', 'Чанакья спланировал твой крах.'], ['The elephants are restless.', 'Слоны теряют терпение.'],
               ['Bow to Pataliputra.', 'Склонись перед Паталипутрой.'], ['Your luck ends here.', 'Твоя удача кончилась.']],
      reply:  [['Chanakya foresaw you.', 'Чанакья тебя предвидел.'], ['The elephant does not hurry.', 'Слон не спешит.'],
               ['Dharma is on my side.', 'Дхарма на моей стороне.'], ['Speak to my shield.', 'Говори с моим щитом.'],
               ['The Ganges has seen worse.', 'Ганг видал и похуже.'], ['Come. Pataliputra awaits.', 'Иди. Паталипутра ждёт.']],
      deploy: [['For the Maurya!', 'За Маурьев!'], ['Victory to the emperor!', 'Слава императору!'], ['The war drums call.', 'Зовут боевые барабаны.'], ['I stand for the realm.', 'Я стою за державу.']]
    },
    _default: {
      taunt:  [['Ready yourself.', 'Готовься.'], ['Your turn to fall.', 'Твой черёд падать.'], ['Here I come.', 'Иду на тебя.'], ['Stand and fight.', 'Стой и сражайся.']],
      reply:  [['Bold words.', 'Смелые слова.'], ['We shall see.', 'Посмотрим.'], ['Come and try.', 'Подойди и попробуй.'], ['I am not afraid.', 'Я не боюсь.'],
               ['Talk is cheap.', 'Болтать легко.'], ['Show me, then.', 'Так покажи.']],
      deploy: [['Reporting for battle!', 'Прибыл к бою!'], ['Ready!', 'Готов!'], ['To arms!', 'К оружию!'], ['I hold this ground.', 'Держу эту землю.']]
    }
  };
  var TALK_KINDS = ['taunt', 'reply', 'deploy'], TALK_MAX = 30;

  // ---------------------------------------------------------------------------------------------------------------
  // Generals / advisors: one real figure per army, popping up with a portrait to comment on the match.
  // art = the assets/cut id (src = 'cut/<art>.webp', relative to assets/).
  // ---------------------------------------------------------------------------------------------------------------
  var GENERAL = {
    tokugawa: {
      id: 'hondaTadakatsu', art: 'jp-cavalry-shingen',
      name: ['Honda Tadakatsu', 'Хонда Тадакацу'], title: ['General of the vanguard', 'Генерал авангарда'],
      lines: {
        matchStart:  [['Battle fifty-eight. Try not to embarrass me.', 'Битва пятьдесят восьмая. Не опозорьте меня.'],
                      ['Lord Ieyasu is waiting. He\'s good at that.', 'Господин Иэясу ждёт. Он это умеет.'],
                      ['Draw. Strike. Explain later.', 'Вынул. Ударил. Объяснения потом.']],
        firstBlood:  [['First strike. I\'m counting.', 'Первый удар. Я считаю.'],
                      ['Good. Now do that fifty-six more times.', 'Хорошо. Теперь ещё пятьдесят шесть раз.'],
                      ['Naomasa would have been faster. Still, fine.', 'Наомаса был бы быстрее. Но неплохо.']],
        bigCapture:  [['Now THAT goes in the chronicle.', 'Вот это — в летопись.'],
                      ['Tonbokiri approves. It rarely does.', 'Тонбокири одобряет. Он редко одобряет.'],
                      ['Even a dragonfly would be impressed.', 'Даже стрекоза бы впечатлилась.']],
        lostPiece:   [['That one won\'t make the tea ceremony.', 'Этого на чайной церемонии не будет.'],
                      ['Unfortunate. Write it small in the chronicle.', 'Досадно. Запишите в летопись мелко.'],
                      ['I\'ve never been hit. You could try that too.', 'Меня ни разу не задели. Попробуйте и вы.']],
        kingInDanger:[['Milord is in danger. Move. Slowly is fine.', 'Господин в опасности. Ходите. Можно медленно.'],
                      ['Protect the shogun! Future shogun. Whatever!', 'Берегите сёгуна! Будущего. Неважно!'],
                      ['If the lord falls, we go home. Without lunch.', 'Падёт господин — идём домой. Без обеда.']],
        elixirReady: [['The elixir is ready. Don\'t gulp it.', 'Эликсир готов. Не пейте залпом.'],
                      ['Elixir up. Use it before Ishida does.', 'Эликсир готов. Пустите в дело раньше Исиды.'],
                      ['Fresh elixir. Smells of victory. And fish.', 'Свежий эликсир. Пахнет победой. И рыбой.']],
        superUsed:   [['Flashy. I\'d have just used a spear.', 'Эффектно. Я бы просто копьём.'],
                      ['A super move. In my day it was a move.', 'Суперприём. В моё время это был приём.'],
                      ['They\'ll tell their grandchildren. Quietly.', 'Враг расскажет внукам. Шёпотом.']],
        timeLow:     [['The sun is setting. Finish it.', 'Солнце садится. Заканчивайте.'],
                      ['Little time left. Even Ieyasu is hurrying.', 'Время на исходе. Даже Иэясу торопится.'],
                      ['Hurry. History doesn\'t wait. Only Ieyasu does.', 'Быстрее. История не ждёт. Ждёт только Иэясу.']],
        victory:     [['Victory. And still not a single wound.', 'Победа. И снова ни единой раны.'],
                      ['Write it down: the East wins. Again.', 'Запишите: Восток победил. Опять.'],
                      ['Two hundred and fifty years of peace start here.', 'Отсюда начнутся двести пятьдесят лет мира.']],
        defeat:      [['We lost. I\'m unwounded. Small comfort.', 'Проиграли. Я цел — слабое утешение.'],
                      ['Fall back to Edo. And not a word to anyone.', 'Отходим в Эдо. И никому ни слова.'],
                      ['Ieyasu says wait. So we wait. For a rematch.', 'Иэясу говорит: ждём. Ждём реванша.']]
      } },
    maurya: {
      id: 'chanakya', art: 'in-archer',
      name: ['Chanakya', 'Чанакья'], title: ['Royal adviser', 'Царский советник'],
      lines: {
        matchStart:  [['Everything is going to plan. I wrote the plan.', 'Всё идёт по плану. План писал я.'],
                      ['Arthashastra, book ten: war. Open it.', 'Артхашастра, книга десятая: война. Читайте.'],
                      ['My spies are in place. So are their spies.', 'Шпионы на местах. И шпионы за шпионами.']],
        firstBlood:  [['First strike. Exactly on schedule.', 'Первый удар. Точно по расписанию.'],
                      ['Write that down. I already have.', 'Запишите. Я уже записал.'],
                      ['Good. The empire grows by one square.', 'Хорошо. Империя выросла на клетку.']],
        bigCapture:  [['A major prize. The treasury thanks you.', 'Крупная добыча. Казна благодарит.'],
                      ['I predicted that. Privately. Trust me.', 'Я это предсказал. Про себя. Поверьте.'],
                      ['Even the Nandas fell slower.', 'Даже Нанды падали медленнее.']],
        lostPiece:   [['A loss. Already in the budget.', 'Потеря. Уже учтена в смете.'],
                      ['Regrettable. Also part of the plan. Probably.', 'Досадно. Но это тоже часть плана. Видимо.'],
                      ['Note to self: hire more spies.', 'Пометка: нанять ещё шпионов.']],
        kingInDanger:[['The emperor is exposed. That was NOT the plan.', 'Царь открыт. Вот этого в плане не было.'],
                      ['Protect the king. Kings are hard to make.', 'Берегите царя. Царей делать непросто.'],
                      ['Move the king. Dignity can wait.', 'Уводите царя. Достоинство — потом.']],
        elixirReady: [['Elixir ready. Use it wisely. Or at all.', 'Эликсир готов. С умом, пожалуйста.'],
                      ['The physicians have outdone themselves.', 'Лекари превзошли себя.'],
                      ['Elixir: budgeted, brewed, waiting.', 'Эликсир: учтён, сварен, ждёт.']],
        superUsed:   [['Elegant. Chapter eleven, verse two.', 'Изящно. Глава одиннадцатая, стих второй.'],
                      ['Overkill. I approve.', 'С запасом. Одобряю.'],
                      ['That will scare the neighbours for a century.', 'Соседи будут бояться лет сто.']],
        timeLow:     [['Time is short. So is my patience.', 'Время на исходе. Как и моё терпение.'],
                      ['The water clock is nearly empty.', 'Водяные часы почти пусты.'],
                      ['Hurry. History is taking minutes.', 'Быстрее. История ведёт протокол.']],
        victory:     [['Victory. I\'ll take the credit. Quietly.', 'Победа. Заслугу я присвою. Тихо.'],
                      ['The empire grows. My book sells.', 'Империя растёт. Книга продаётся.'],
                      ['Exactly as written. Chapter by chapter.', 'Всё как я написал. Глава за главой.']],
        defeat:      [['A setback. I have a plan for setbacks.', 'Неудача. На неудачи у меня тоже план.'],
                      ['We lost. I blame the spies\' spies.', 'Проиграли. Виноваты шпионы шпионов.'],
                      ['Retreat. Regroup. Rewrite book ten.', 'Отступить. Собраться. Переписать книгу десятую.']]
      } },
    china: {
      id: 'zhugeLiang', art: 'china-bishop',
      name: ['Zhuge Liang', 'Чжугэ Лян'], title: ['Chancellor of Shu', 'Канцлер Шу'],
      lines: {
        matchStart:  [['Liu Bei visited me three times for this. Don\'t waste it.', 'Лю Бэй трижды приходил за мной. Не подведите.'],
                      ['I have read the stars. They say: move.', 'Я прочёл звёзды. Они говорят: ходите.'],
                      ['The Sleeping Dragon is awake. Briefly.', 'Спящий дракон проснулся. Ненадолго.']],
        firstBlood:  [['First strike. As the stars foretold.', 'Первый удар. Как предсказали звёзды.'],
                      ['Good. A wave of the fan in approval.', 'Хорошо. Одобрительный взмах веером.'],
                      ['One down. We have a hundred thousand arrows.', 'Один есть. Стрел у нас — сто тысяч.']],
        bigCapture:  [['Magnificent. I\'ll pretend I planned it.', 'Великолепно. Сделаю вид, что так задумано.'],
                      ['Even Cao Cao felt that one.', 'Это даже Цао Цао почувствовал.'],
                      ['Capture it. Release it? No. Keep it.', 'Пленить. Отпустить? Нет. Оставить.']],
        lostPiece:   [['A loss. The stars did mention something.', 'Потеря. Звёзды что-то такое говорили.'],
                      ['Regrettable. I shall fan the sorrow away.', 'Досадно. Развею печаль веером.'],
                      ['No panic. Open the gates. Play the zither.', 'Без паники. Откройте ворота. Играйте на цитре.']],
        kingInDanger:[['Lord Liu Bei, perhaps step aside? Politely.', 'Господин Лю Бэй, отойдите? Вежливо.'],
                      ['The emperor is exposed. Zhao Yun, Changban rules!', 'Император открыт. Чжао Юнь, как при Чанбане!'],
                      ['The Han in danger. Fewer tears, more moves.', 'Хань в опасности. Меньше слёз, больше ходов.']],
        elixirReady: [['Elixir ready. Unlike the east wind.', 'Эликсир готов. В отличие от восточного ветра.'],
                      ['I brewed it myself. Between stratagems.', 'Сварил сам. Между стратагемами.'],
                      ['The elixir is ready. Use it before dawn.', 'Эликсир готов. Используйте до рассвета.']],
        superUsed:   [['Spectacular. Someone write a novel about it.', 'Зрелищно. Напишите об этом роман.'],
                      ['One stratagem. I have a fan full of them.', 'Одна стратагема. У меня их полный веер.'],
                      ['Even the wooden oxen were impressed.', 'Даже деревянные быки впечатлились.']],
        timeLow:     [['The incense is burning low.', 'Благовоние почти догорело.'],
                      ['Little time. The east wind waits for no one.', 'Времени мало. Восточный ветер ждать не будет.'],
                      ['Hurry. I still have five northern campaigns.', 'Быстрее. Впереди ещё пять северных походов.']],
        victory:     [['Victory. The tripod of the realm tilts our way.', 'Победа. Треножник Поднебесной клонится к нам.'],
                      ['The stars were right. I was righter.', 'Звёзды были правы. А я — правее.'],
                      ['In a thousand years they\'ll still exaggerate this.', 'Через тысячу лет это ещё будут приукрашивать.']],
        defeat:      [['The stars were… optimistic.', 'Звёзды были… оптимистичны.'],
                      ['Retreat. I\'ll play the zither on the wall.', 'Отступаем. Сыграю на цитре на стене.'],
                      ['A setback. I\'ll march north again. Five times.', 'Неудача. Вернусь на север. Пять раз.']]
      } },
    // fallback for any army without its own general: the Stronghold-style court adviser
    _default: {
      id: 'advisor', art: null,
      name: ['The Adviser', 'Советник'], title: ['Court adviser', 'Придворный советник'],
      lines: {
        matchStart:  [['Milord, the enemy has arrived. Rudely.', 'Милорд, враг прибыл. Без приглашения.'],
                      ['The troops are ready, milord. Mostly.', 'Войска готовы, милорд. В основном.'],
                      ['Milord, a fine day for a battle. Allegedly.', 'Милорд, отличный день для битвы. Якобы.']],
        firstBlood:  [['First strike, milord. Morale is up.', 'Первый удар, милорд. Боевой дух растёт.'],
                      ['The enemy is displeased, milord.', 'Враг недоволен, милорд.'],
                      ['A promising start, milord. Don\'t spoil it.', 'Многообещающее начало, милорд. Не испортите.']],
        bigCapture:  [['A great prize, milord! The people cheer.', 'Знатная добыча, милорд! Народ ликует.'],
                      ['The enemy is very sad, milord.', 'Враг очень расстроен, милорд.'],
                      ['Splendid, milord. I\'ll update the ledgers.', 'Превосходно, милорд. Обновлю учётные книги.']],
        lostPiece:   [['We lost a good one, milord.', 'Мы потеряли хорошего бойца, милорд.'],
                      ['The troops are unhappy, milord.', 'Войска недовольны, милорд.'],
                      ['Milord, that was ours.', 'Милорд, это был наш.']],
        kingInDanger:[['Milord, the king is in danger!', 'Милорд, король в опасности!'],
                      ['Milord, I suggest moving. Urgently.', 'Милорд, советую сделать ход. Срочно.'],
                      ['The enemy approaches the king, milord.', 'Враг приближается к королю, милорд.']],
        elixirReady: [['The elixir is ready, milord.', 'Эликсир готов, милорд.'],
                      ['Milord, the alchemists report success.', 'Милорд, алхимики докладывают: готово.'],
                      ['Elixir available, milord. Use it.', 'Эликсир в наличии, милорд. Пользуйтесь.']],
        superUsed:   [['Impressive, milord. Very loud.', 'Впечатляет, милорд. Очень громко.'],
                      ['The enemy did not enjoy that, milord.', 'Врагу это не понравилось, милорд.'],
                      ['Milord, the bards are already writing.', 'Милорд, барды уже сочиняют.']],
        timeLow:     [['Milord, time is running out.', 'Милорд, время на исходе.'],
                      ['The sun is low, milord.', 'Солнце низко, милорд.'],
                      ['Milord, I suggest hurrying. Politely.', 'Милорд, предлагаю поторопиться. Вежливо.']],
        victory:     [['Victory, milord! The people love you.', 'Победа, милорд! Народ вас любит.'],
                      ['The enemy has fled, milord. Quickly.', 'Враг бежал, милорд. Быстро.'],
                      ['A glorious day, milord. Taxes up?', 'Славный день, милорд. Поднимем налоги?']],
        defeat:      [['Milord, we have lost.', 'Милорд, мы проиграли.'],
                      ['The troops have gone home, milord.', 'Войска разошлись по домам, милорд.'],
                      ['Milord, perhaps next time.', 'Милорд, может, в следующий раз.']]
      } }
  };

  // ---------------------------------------------------------------------------------------------------------------
  // V8 «Сокровища» / Treasure: event lines (contract §13). [EN, RU] × 3 per event; RU ≤ 42, EN ≤ 46, RU has no Latin.
  // The irony doubles as a rule reminder (a miss at 80 %, a win at long odds, the spear wall, the far guards leaving).
  // ---------------------------------------------------------------------------------------------------------------
  var TR_EVENTS = ['missHigh', 'winLow', 'nat20', 'nat1', 'cannonWreck', 'silenced', 'anchored', 'cartWreck', 'guardsSurrender', 'spearWall', 'sackDrop',
    'sackPick', 'castleTaken', 'walls', 'firstGold', 'campHit'];
  var TREASURE = {
    missHigh: [['Eighty percent. He trusted the other twenty.', 'Восемьдесят процентов. Поверил двадцати.'],
      ['The ball had other plans.', 'У ядра были свои планы.'],
      ['Aim was perfect. The ball disagreed.', 'Прицел был идеален. Ядро не согласилось.']],
    winLow: [['Three to one. I counted twice.', 'Трое на одного. Я пересчитал дважды.'],
      ['Nobody told me the odds.', 'Шансы мне никто не сказал.'],
      ['Arithmetic is overrated.', 'Арифметика переоценена.']],
    nat20: [['The dice love me today.', 'Кубик сегодня меня любит.'],
      ['Twenty! Somebody write that down.', 'Двадцать! Кто-нибудь, запишите.'],
      ['Fate owed me one.', 'Судьба была мне должна.']],
    nat1: [['Never speak of this.', 'Об этом ни слова.'],
      ['My sandal came off. Honest.', 'У меня слетела сандалия. Честно.'],
      ['One. The loneliest number.', 'Единица. Самое одинокое число.']],
    cannonWreck: [['That cannon owed us money anyway.', 'Эта пушка и так была нам должна.'],
      ['Scrap metal. Lovely scrap metal.', 'Металлолом. Чудесный металлолом.'],
      ['No more booms from that one.', 'Эта больше не бабахнет.']],
    silenced: [['Nobody home at the cannon.', 'У пушки никого. Тишина.'],
      ['The gun is quiet. Suspiciously.', 'Пушка молчит. Подозрительно.'],
      ['A cannon with no crew is a bench.', 'Пушка без расчёта — это скамейка.']],
    anchored: [['Alone at the gun. I fire, I don\'t push.', 'Я один. Стреляю, но не толкаю.'],
      ['Half a crew. Full attitude.', 'Полрасчёта. Полный характер.'],
      ['This gun stays here. So do I.', 'Пушка стоит тут. И я тоже.']],
    cartWreck: [['Walk. The oxen insist.', 'Пешком. Волы настаивают.'],
      ['The cart retires. We don\'t.', 'Повозка всё. Мы — нет.'],
      ['Nobody insured the wheels.', 'Колёса никто не страховал.']],
    guardsSurrender: [['We were paid until noon.', 'Нам платили до полудня.'],
      ['Not our gold, not our war.', 'Не наше золото, не наша война.'],
      ['We\'ll be at the tavern.', 'Мы будем в трактире.']],
    spearWall: [['Horses hate pointy things. So do I.', 'Кони не любят острое. Я тоже.'],
      ['Charge the hedgehog, they said.', 'Атакуй ежа, говорили они.'],
      ['Spears up. Horses, think again.', 'Копья вверх. Кони, подумайте ещё.']],
    sackDrop: [['Gold on the grass. Finders keepers.', 'Золото в траве. Кто нашёл — того.'],
      ['That sack had a long day.', 'У мешка был тяжёлый день.'],
      ['Somebody dropped a purse?', 'Кто-то обронил кошелёк?']],
    sackPick: [['Lost and found. Mostly found.', 'Бюро находок. В основном находок.'],
      ['Shiny. Mine now.', 'Блестит. Теперь моё.'],
      ['Free gold. The best kind of gold.', 'Даровое золото — лучшее золото.']],
    castleTaken: [['Nice castle. We\'ll keep it.', 'Хороший замок. Оставим себе.'],
      ['Wipe your feet. It\'s ours now.', 'Вытирайте ноги. Замок теперь наш.'],
      ['New house, new rules.', 'Новый дом — новые порядки.']],
    walls: [['The walls are just a suggestion now.', 'Стены теперь — просто совет.'],
      ['Who built these walls? Refund, please.', 'Кто строил эти стены? Верните деньги.'],
      ['Cracks everywhere. Morale too.', 'Трещины везде. В боевом духе тоже.']],
    firstGold: [['First gold home. Mother would be proud.', 'Первое золото дома. Мама бы гордилась.'],
      ['The treasury has treasure!', 'В казне завелась казна!'],
      ['Unloaded. Now spend it wisely.', 'Выгрузили. Теперь потратим с умом.']],
    campHit: [['Somebody knocked. Loudly.', 'Кто-то постучал. Громко.'],
      ['That was the good wall.', 'Это была хорошая стена.'],
      ['Mind the furniture!', 'Осторожнее, тут мебель!']]
  };

  // ---------------------------------------------------------------------------------------------------------------
  // BASH BATTLE (OWNER-FIX-2 ADDENDUM 27 C «liveliness»): short comic lines over the figures at battle moments — a charge,
  // a cannonball that hurt, a duel won, a retreat, a small fort taken, a long standoff, a General with the enemy too close.
  // Culturally neutral (samurai, Indian and Chinese armies alike), [EN, RU], 4 per event, RU ≤ 34 and EN ≤ 36 so a tiny
  // bubble holds them in two lines, RU without Latin. Spoken through the same trSay / field quip path as TREASURE (rate
  // limited by BC.trlife.funGate: one bubble every ~5 s at most).
  // ---------------------------------------------------------------------------------------------------------------
  var TR_FUN_EVENTS = ['charge', 'cannonHit', 'duelWon', 'flee', 'fortTaken', 'standoff', 'genDanger'];
  var TREASURE_FUN = {
    charge: [['Forward! Hold my sandals!', 'Вперёд! Подержите сандалии!'],
      ['Charge! Then lunch.', 'В атаку! А потом обед.'],
      ['Last one there cleans the stables!', 'Последний чистит конюшни!'],
      ['My horse is braver than me.', 'Мой конь храбрее меня.']],
    cannonHit: [['Who ordered the iron ball?', 'Кто заказывал чугунный шар?'],
      ['Ow. That was not rice.', 'Ай. Это был не рис.'],
      ['My ears ring in two keys.', 'В ушах звенит на два голоса.'],
      ['Missed me! Mostly.', 'Мимо! Почти.']],
    duelWon: [['Next! No pushing.', 'Следующий! Не толпитесь.'],
      ['I trained for this. Twice.', 'Я к этому готовился. Дважды.'],
      ['Put that in the chronicle.', 'Запишите это в летопись.'],
      ['That\'s all? I just woke up.', 'И всё? Я только проснулся.']],
    flee: [['Tactical sprint!', 'Тактический бег!'],
      ['I left the kettle on!', 'Я забыл снять чайник!'],
      ['Not fleeing. Advancing backwards.', 'Не бегу. Наступаю назад.'],
      ['Mother said: come home alive.', 'Мама велела вернуться живым.']],
    fortTaken: [['Our fort now. Wipe your feet.', 'Форт наш. Ноги вытирайте.'],
      ['Nice view. Bad previous owners.', 'Вид отличный. Хозяева — так себе.'],
      ['Raise the flag! Right way up.', 'Флаг поднять! Правильной стороной.'],
      ['Dibs on the window spot.', 'Чур, я сплю у окна.']],
    standoff: [['Are we fighting or posing?', 'Мы воюем или позируем?'],
      ['After you. No, after you.', 'Только после вас. Нет, после вас.'],
      ['Staring contest. I\'m winning.', 'Игра в гляделки. Я веду.'],
      ['Wake me when it starts.', 'Разбудите, когда начнётся.']],
    genDanger: [['Guards? Anybody? Hello?', 'Стража? Кто-нибудь? Ау?'],
      ['I\'m the General. Hit someone else!', 'Я полководец. Бейте других!'],
      ['Too close! I\'m thinking here!', 'Слишком близко! Я тут думаю!'],
      ['This was not in my plan.', 'Этого в моём плане не было.']]
  };

  // ---------------------------------------------------------------------------------------------------------------
  // BASH BATTLE (V8): the two Generals' own voice, spoken from their HUD widgets (UI-FIXES #3). Per army, in character,
  // ironic, historically flavoured; short (RU ≤ 46, EN ≤ 50) so a bubble stays within two lines beside the face.
  // Events (from the speaker's side): start · kill (we felled one) · loss (we lost one) · bigWon / bigLost (a big melee) ·
  // gold (gold banked at home) · foeGenFell (their General fell) · ownGenFell (the speaker himself is struck down — his
  // parting words; the battle goes on, ADDENDUM 19) · clock (time is running out) · deploy (a tactical hint while you place
  // your troops, ADDENDUM 18) · reveal (his reaction when the veil lifts off the enemy army).
  // ---------------------------------------------------------------------------------------------------------------
  var TR_GEN_EVENTS = ['start', 'kill', 'loss', 'bigWon', 'bigLost', 'gold', 'foeGenFell', 'ownGenFell', 'clock', 'deploy', 'reveal'];
  var TR_GEN = {
    tokugawa: {
      start: [['Patience. Then a spear. Mostly the spear.', 'Терпение. Потом копьё. В основном копьё.'],
        ['Sekigahara was harder. And wetter.', 'При Сэкигахаре было труднее. И сырее.'],
        ['Bow to the enemy. Then attack him.', 'Поклонитесь врагу. Потом атакуйте.']],
      kill: [['One less. The chronicler sharpens his brush.', 'Минус один. Летописец точит кисть.'],
        ['A clean cut. The sensei would nod.', 'Чистый удар. Сэнсэй бы кивнул.'],
        ['Good. Bow politely to the fallen.', 'Хорошо. Вежливо поклонитесь павшему.']],
      loss: [['We lost one. Lord Ieyasu will sigh.', 'Потеряли бойца. Господин Иэясу вздохнёт.'],
        ['He fell with honour. And too early.', 'Пал с честью. И слишком рано.'],
        ['Ashigaru are cheap. Still a pity.', 'Асигару дешёвые. Но всё равно жаль.']],
      bigWon: [['A real battle! The poets will lie about it.', 'Настоящая сеча! Поэты всё приукрасят.'],
        ['That fight goes on a folding screen.', 'Эту сечу нарисуют на ширме.'],
        ['Like Nagashino, only with fewer guns.', 'Как при Нагасино, только пушек меньше.']],
      bigLost: [['That went badly. Fall back with dignity.', 'Вышло скверно. Отходим с достоинством.'],
        ['A bad day. Even cherry blossoms fall.', 'Худой день. Сакура тоже опадает.'],
        ['Note to self: never do that again.', 'Пометка: так больше не делать.']],
      gold: [['Gold home. The rice merchants rejoice.', 'Золото дома. Рисовые купцы ликуют.'],
        ['Koban in the chest. Edo will be built.', 'Кобаны в сундуке. Эдо будет построен.'],
        ['More gold. Lord Ieyasu counts it twice.', 'Ещё золото. Иэясу пересчитает дважды.']],
      foeGenFell: [['Their general fell! Raise the banners!', 'Их полководец пал! Знамёна выше!'],
        ['Their commander is down. Their spirit too.', 'Их командир повержен. И их дух тоже.'],
        ['Their general fell. Now they argue who leads.', 'Их полководец пал. Теперь спорят, кто главный.']],
      ownGenFell: [['I am hit! Fight on. Without me, apparently.', 'Я ранен! Бейтесь дальше. Видимо, без меня.'],
        ['Carry me off. Slowly, with dignity.', 'Несите меня. Медленно, с достоинством.'],
        ['A trifle. Well, a rather large trifle.', 'Пустяк. Ну, довольно крупный пустяк.']],
      clock: [['The sun is setting. Finish it.', 'Солнце садится. Заканчивайте.'],
        ['The incense stick is almost gone.', 'Палочка благовоний почти сгорела.'],
        ['Little time. Even Ieyasu hurries now.', 'Времени мало. Даже Иэясу торопится.']],
      deploy: [['Riders on a flank. Strike from the side.', 'Конницу на фланг. Ударим сбоку.'],
        ['Spears in front, bows behind. Old wisdom.', 'Копья вперёд, луки за ними. Старая мудрость.'],
        ['Hide the guns where they least expect.', 'Пушки туда, где их не ждут.']],
      reveal: [['So that is their plan. Amusing.', 'Так вот их замысел. Забавно.'],
        ['I have seen worse. At Sekigahara.', 'Видал и хуже. При Сэкигахаре.'],
        ['They stand like a tea ceremony. Attack!', 'Стоят, как на чайной церемонии. В атаку!']]
    },
    maurya: {
      start: [['Arthashastra, book ten: win.', 'Артхашастра, книга десятая: побеждать.'],
        ['The elephants are fed. The spies too.', 'Слоны накормлены. Шпионы тоже.'],
        ['Every move is budgeted. Spend wisely.', 'Каждый ход учтён в смете. Тратьте с умом.']],
      kill: [['One enemy fewer. As budgeted.', 'Одним врагом меньше. Как по смете.'],
        ['Excellent. Enter it in the ledger.', 'Превосходно. Внесите в учётную книгу.'],
        ['The spies report: he is gone.', 'Шпионы докладывают: его больше нет.']],
      loss: [['A loss. A new tax will cover it.', 'Потеря. Покроем новым налогом.'],
        ['Regrettable. Hire two more.', 'Досадно. Наймите ещё двоих.'],
        ['That was an expensive soldier.', 'Это был дорогой воин.']],
      bigWon: [['A great victory. The treasury purrs.', 'Великая победа. Казна мурлычет.'],
        ['Alexander turned back from less.', 'Александр поворачивал и от меньшего.'],
        ['Chapter eleven, verse two. Textbook.', 'Глава одиннадцатая, стих второй. По книге.']],
      bigLost: [['That was not in the plan. Revise the plan.', 'Этого в плане не было. Правим план.'],
        ['Unpleasant. The spies will explain.', 'Неприятно. Шпионы объяснят.'],
        ['We lost a fight, not the war.', 'Проиграли сечу, а не войну.']],
      gold: [['Gold home. The treasury IS the army.', 'Золото дома. Казна — это и есть войско.'],
        ['Taxed, counted, locked away.', 'Обложено, сосчитано, под замком.'],
        ['More gold. Pataliputra applauds.', 'Ещё золото. Паталипутра рукоплещет.']],
      foeGenFell: [['Their general fell. My spies send regards.', 'Их полководец пал. Шпионы шлют привет.'],
        ['Cut off the head, the body stumbles.', 'Срежь голову — тело споткнётся.'],
        ['Their commander is gone. On schedule.', 'Их командир пал. Точно по расписанию.']],
      ownGenFell: [['I fall… Read book ten. Without me.', 'Я падаю… Читайте книгу десятую. Без меня.'],
        ['A wound! That was not in the budget!', 'Ранен! Этого нет в смете!'],
        ['Carry on. Take my notes. Not my purse.', 'Продолжайте. Берите записи. Не кошелёк.']],
      clock: [['The water clock drips. Hurry.', 'Водяные часы капают. Быстрее.'],
        ['Time is money. Stop wasting it.', 'Время — деньги. Не тратьте его.'],
        ['Count the gold and the losses. Quickly.', 'Считайте золото и потери. Быстро.']],
      deploy: [['Elephants to the centre. Spies to the flanks.', 'Слонов в центр. Шпионов на фланги.'],
        ['A good formation saves a great deal.', 'Хороший строй — большая экономия.'],
        ['Archers behind the foot. As the book says.', 'Лучников за пехотой. Как в книге.']],
      reveal: [['The spies were right. Mostly.', 'Шпионы не соврали. Почти.'],
        ['Their plan is visible. And cheap.', 'Их замысел виден. И дёшев.'],
        ['Expected. Enter it in the ledger.', 'Ожидаемо. Внесите в книгу.']]
    },
    china: {
      start: [['Sun Tzu said: know your enemy. Hello.', 'Сунь-цзы велел знать врага. Здравствуйте.'],
        ['I read the stars. They said: attack.', 'Я прочёл звёзды. Они сказали: в атаку.'],
        ['Thirty-six stratagems. Let us try one.', 'Тридцать шесть стратагем. Начнём с одной.']],
      kill: [['One down. A wave of the fan.', 'Один повержен. Взмах веером.'],
        ['As the stars foretold. Roughly.', 'Как предсказали звёзды. Примерно.'],
        ['Fine. Borrow his arrows too.', 'Отлично. Заберите и его стрелы.']],
      loss: [['A loss. The stars did hint at it.', 'Потеря. Звёзды на это намекали.'],
        ['Sad. A poem first, then revenge.', 'Грустно. Сперва стихи, потом месть.'],
        ['Even at Red Cliffs someone fell.', 'И у Красной скалы кто-то падал.']],
      bigWon: [['Red Cliffs again, only drier.', 'Опять Красная скала, только суше.'],
        ['A fine stratagem. Mine, of course.', 'Славная стратагема. Моя, разумеется.'],
        ['Cao Cao would have fled from this.', 'От такого и Цао Цао бы бежал.']],
      bigLost: [['The east wind blew the wrong way.', 'Восточный ветер подул не туда.'],
        ['Flight is stratagem thirty-six.', 'Бегство — тридцать шестая стратагема.'],
        ['Calm. Open the gates, play the zither.', 'Спокойно. Ворота настежь, играем на цитре.']],
      gold: [['Gold home. Shu will dine tonight.', 'Золото дома. Шу сегодня поужинает.'],
        ['Wooden oxen will haul it all.', 'Деревянные быки всё довезут.'],
        ['The treasury smiles. So do I.', 'Казна улыбается. И я тоже.']],
      foeGenFell: [['Their general fell. The fan approves.', 'Их полководец пал. Веер одобряет.'],
        ['Without a head a dragon is a worm.', 'Без головы дракон — просто червяк.'],
        ['Their commander is down. Now the rest.', 'Их командир повержен. Теперь остальные.']],
      ownGenFell: [['I fall… Open the third silk bag.', 'Я падаю… Вскройте третий шёлковый мешочек.'],
        ['The stars warned me. I did not listen.', 'Звёзды предупреждали. Я не послушал.'],
        ['Go on without me. Mind my fan.', 'Продолжайте без меня. Берегите веер.']],
      clock: [['The incense is almost ash. Hurry.', 'Благовоние почти истлело. Быстрее.'],
        ['The east wind waits for no one.', 'Восточный ветер никого не ждёт.'],
        ['Little time. Fewer poems, more deeds.', 'Времени мало. Меньше стихов, больше дел.']],
      deploy: [['Show weakness where you are strong.', 'Покажи слабость там, где силён.'],
        ['Cavalry on the wing, like the wind.', 'Конницу на крыло, подобно ветру.'],
        ['A clever formation is half the victory.', 'Хитрый строй — половина победы.']],
      reveal: [['As I foresaw in the stars.', 'Как я и предвидел по звёздам.'],
        ['Their formation has a hole. I see it.', 'В их строю дыра. Я её вижу.'],
        ['Hm. They read books too.', 'Хм. Они тоже читали книги.']]
    },
    _default: {
      start: [['To your posts. Try to look fierce.', 'По местам. Постарайтесь выглядеть грозно.'],
        ['A fine day for a battle. Allegedly.', 'Отличный день для битвы. Якобы.'],
        ['The troops are ready. Mostly.', 'Войска готовы. В основном.']],
      kill: [['One fewer. Morale is up.', 'Одним меньше. Боевой дух растёт.'],
        ['Good blow. Do it again.', 'Хороший удар. Повторите.'],
        ['The enemy is displeased.', 'Враг недоволен.']],
      loss: [['We lost a good one.', 'Мы потеряли хорошего бойца.'],
        ['That one was ours.', 'Это был наш.'],
        ['The troops are unhappy.', 'Войска недовольны.']],
      bigWon: [['A glorious melee!', 'Славная сеча!'],
        ['The bards are already writing.', 'Барды уже сочиняют.'],
        ['Splendid. I will update the ledgers.', 'Превосходно. Обновлю учётные книги.']],
      bigLost: [['That went badly.', 'Вышло скверно.'],
        ['Regroup. Quietly.', 'Перестроиться. Тихо.'],
        ['Let us never speak of this.', 'Об этом лучше не вспоминать.']],
      gold: [['Gold home. Taxes can wait.', 'Золото дома. Налоги подождут.'],
        ['The treasury grows.', 'Казна растёт.'],
        ['More gold. More troops.', 'Ещё золото. Ещё войска.']],
      foeGenFell: [['Their general fell!', 'Их полководец пал!'],
        ['Their leader is down. Press on!', 'Их вождь повержен. Вперёд!'],
        ['Without a head they wobble.', 'Без головы они шатаются.']],
      ownGenFell: [['I am hit! Fight on!', 'Я ранен! Бейтесь дальше!'],
        ['Carry on without me.', 'Продолжайте без меня.'],
        ['Only a flesh wound. A big one.', 'Пустяк, а не рана. Большой.']],
      clock: [['Time is running out.', 'Время на исходе.'],
        ['The sun is low. Hurry.', 'Солнце низко. Быстрее.'],
        ['Little time left.', 'Времени почти не осталось.']],
      deploy: [['Place them well. No time to shuffle later.', 'Ставь с умом. Переставлять некогда.'],
        ['Strong flank, or strong centre? Choose.', 'Сильный фланг или центр? Выбирай.'],
        ['Archers behind, spears in front.', 'Лучники сзади, копья спереди.']],
      reveal: [['So that is their army. Hm.', 'Вот оно, их войско. Хм.'],
        ['Not bad. Not good either.', 'Неплохо. Но и не хорошо.'],
        ['Now we know. Forward!', 'Теперь мы знаем. Вперёд!']]
    }
  };

  // ------------------------------------------------- helpers ---------------------------------------------------------
  function pair(p) { return { en: p[0], ru: p[1] }; }
  /** BASH BATTLE: one General voice line (army's own set, `_default` otherwise); '' for an unknown event */
  function trGen(army, event, seed, lang) {
    var set = ((TR_GEN[army] || TR_GEN._default)[event]) || [];
    return set.length ? txt(pair(set[hash(seed) % set.length]), lang) : '';
  }
  /** V8 Treasure: one event line as a string (event ∈ TR_EVENTS; seed picks the option); '' for an unknown event */
  // ---------------------------------------------------------------------------------------------------------------
  // BASH BATTLE V9 «Экономика и командование» (OWNER-FIX-2 ADDENDUM 29 §6): what a figure says when you take command of it —
  // a tap that selects it (cmdSelect), the merged group's new General (cmdGeneral), and the replies to the orders «В атаку»
  // (cmdAttack), «Держать здесь» (cmdHold), «Отпустить» (cmdRelease). [EN, RU], RU ≤ 34 and EN ≤ 36, RU without Latin;
  // rate-limited by the screen (one select line every ~2.4 s).
  // ---------------------------------------------------------------------------------------------------------------
  var TR_CMD_EVENTS = ['cmdSelect', 'cmdGeneral', 'cmdAttack', 'cmdHold', 'cmdRelease'];
  var TREASURE_CMD = {
    cmdSelect: [['Yes, I\'m ready!', 'Да, я готов!'], ['At your command!', 'Слушаю, командир!'], ['Orders, sir?', 'Какие будут приказы?'],
      ['Ready and waiting.', 'Готов и жду.'], ['Point me somewhere.', 'Покажите куда.'], ['Sword sharp, boots on.', 'Меч наточен, сапоги надеты.'],
      ['I was born ready. Mostly.', 'Я родился готовым. Почти.'], ['Say the word!', 'Только скажите!'], ['Who, me? Yes, me!', 'Кто, я? Да, я!'],
      ['Awaiting orders.', 'Жду приказа.'], ['Finally, some attention.', 'Наконец-то меня заметили.'], ['I\'m all ears. And armour.', 'Весь внимание. И в доспехах.'],
      ['Where to, chief?', 'Куда идём, начальник?'], ['Ready to make history.', 'Готов войти в историю.'], ['Just finished my rice.', 'Как раз доел рис.'],
      ['Yes? I\'m listening.', 'Да? Слушаю.'], ['Lead the way!', 'Ведите!'], ['I won\'t let you down.', 'Не подведу!'],
      ['Let\'s do something brave.', 'Давайте сделаем что-то смелое.'], ['Here, sir! Present!', 'Здесь! На месте!'], ['My spear is itching.', 'Копьё так и чешется.'],
      ['Tell me it\'s not uphill.', 'Только не в гору, прошу.'], ['Glory awaits, right?', 'Нас ждёт слава, да?'], ['I volunteer! Wait, for what?', 'Я доброволец! А куда?'],
      ['Ready when you are.', 'Готов, когда скажете.'], ['Mother said I\'d be a hero.', 'Мама говорила: буду героем.'], ['Standing by!', 'На посту!'],
      ['Command me, I\'m bored.', 'Командуйте, мне скучно.']],
    cmdGeneral: [['Follow me, lads! I have a star!', 'За мной! У меня звезда!'], ['I lead now. Try to keep up.', 'Теперь веду я. Не отставать.'],
      ['A star suits me, doesn\'t it?', 'Звезда мне к лицу, правда?'], ['General? Me? Finally!', 'Генерал? Я? Наконец-то!'],
      ['Form up behind the shiny one.', 'Строиться за блестящим!'], ['One group, one plan: mine.', 'Один отряд, один план: мой.'],
      ['I\'ve read a book on tactics.', 'Я читал книгу о тактике.'], ['Stay close, stay brave.', 'Держитесь рядом и смело.'],
      ['This star means snacks for all.', 'Звезда — значит угощаю.'], ['Together we\'re a wall!', 'Вместе мы стена!']],
    cmdAttack: [['Charge!', 'В атаку!'], ['For the banner!', 'За знамя!'], ['They won\'t know what hit them.', 'Они и не поймут, что было.'],
      ['On my way!', 'Уже бегу!'], ['Finally, some action!', 'Наконец-то дело!'], ['Sharpened for this!', 'Ради этого и точил!']],
    cmdHold: [['We hold here.', 'Стоим здесь.'], ['Not one step back.', 'Ни шагу назад.'], ['I\'ll plant my feet.', 'Врасту в землю.'],
      ['This spot is ours.', 'Это место наше.'], ['Holding. Bring snacks.', 'Держим. Несите еду.'], ['Like a rock.', 'Как скала.']],
    cmdRelease: [['Free at last!', 'Наконец свобода!'], ['Back to the fight!', 'Обратно в бой!'], ['My legs were asleep.', 'Ноги совсем затекли.'],
      ['Off we go!', 'Пошли!'], ['Moving out!', 'Выдвигаемся!']]
  };
  // ---------------------------------------------------------------------------------------------------------------
  // ADDENDUM 30 §2: the three new roles have their own voice when you take command of them. The tank «Щитоносец» is stoic and
  // immovable, the «Мортира» booms from the back, the «Застрельщик» is quick and cheeky. Same events as TREASURE_CMD
  // (cmdSelect / cmdGeneral / cmdAttack / cmdHold); anything missing falls back to the shared lines. [EN, RU], RU without Latin.
  // ---------------------------------------------------------------------------------------------------------------
  var TREASURE_CMD_TYPE = {
    shield: {
      cmdSelect: [['The wall stands ready.', 'Стена готова.'], ['Behind me, lads.', 'За мной, ребята.'], ['I take the blows.', 'Удары — на меня.'],
        ['Shield up. Orders?', 'Щит поднят. Приказ?'], ['Nothing gets past.', 'Никто не пройдёт.'], ['Heavy, but ready.', 'Тяжёлый, но готов.']],
      cmdGeneral: [['Form on my shield!', 'Стройся за щитом!'], ['I\'m the wall now.', 'Теперь стена — это я.'], ['Hold the line with me.', 'Держим строй со мной.']],
      cmdAttack: [['Slowly, surely.', 'Медленно, но верно.'], ['Push them back!', 'Тесни их!'], ['The wall advances.', 'Стена идёт вперёд.']],
      cmdHold: [['Here I plant.', 'Здесь врастаю.'], ['Not one step.', 'Ни шагу.'], ['Break on me.', 'Разбейтесь о меня.']]
    },
    mortar: {
      cmdSelect: [['Give me a target.', 'Дайте цель.'], ['Shell loaded.', 'Снаряд заряжен.'], ['I rain from afar.', 'Бью издалека.'],
        ['Mind the blast.', 'Берегись взрыва.'], ['Where shall it land?', 'Куда ронять?'], ['Keep the blob honest.', 'Отучу их толпиться.']],
      cmdGeneral: [['Aim behind me.', 'Целься из-за меня.'], ['I command the range.', 'Дистанция за мной.'], ['Clear the field!', 'Расчищаю поле!']],
      cmdAttack: [['On the way!', 'Снаряд пошёл!'], ['Fire for effect!', 'Огонь на поражение!'], ['Scatter them!', 'Рассею их!']],
      cmdHold: [['I don\'t move far.', 'Я далеко не хожу.'], ['Dug in here.', 'Окопался здесь.'], ['Guard my flanks.', 'Прикройте фланги.']]
    },
    skirmisher: {
      cmdSelect: [['Fast and loose!', 'Быстро и налегке!'], ['Point, I\'m gone.', 'Укажите — и меня нет.'], ['Catch me if you can.', 'Догони, если сможешь.'],
        ['Javelin\'s ready.', 'Дротик наготове.'], ['Round the flank?', 'В обход по флангу?'], ['Too quick for them.', 'Слишком шустрый для них.']],
      cmdGeneral: [['Follow if you can!', 'Догоняйте, если сможете!'], ['We strike and vanish.', 'Ударим и исчезнем.'], ['Light feet, lead on!', 'Лёгок на ногу, веду!']],
      cmdAttack: [['Flank them!', 'Во фланг им!'], ['Dart in!', 'Налечу!'], ['Hit and run!', 'Ударил и ушёл!']],
      cmdHold: [['Hard to stand still.', 'Тяжело стоять на месте.'], ['Watching the flank.', 'Стерегу фланг.'], ['Resting my legs.', 'Даю ногам отдых.']]
    }
  };
  function trSay(event, seed, lang, type) {
    // ADDENDUM 30: a role's own set first (shield / mortar / skirmisher), else the shared command / battle lines
    var typed = type && TREASURE_CMD_TYPE[type] && TREASURE_CMD_TYPE[type][event];
    var set = typed || TREASURE[event] || TREASURE_FUN[event] || TREASURE_CMD[event] || [];   // V9: the command replies too          // ADDENDUM 27 C: the comic battle-moment lines too
    return set.length ? txt(pair(set[hash(seed) % set.length]), lang) : '';
  }
  function norm(set) { var o = {}; Object.keys(set).forEach(function (k) { o[k] = set[k].map(pair); }); return o; }
  /** FNV-1a over the seed's string form → stable non-negative int (same seed, same line, every run) */
  function hash(seed) {
    var s = String(seed == null ? 0 : seed), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function curLang(lang) { return lang || (BC.i18n && BC.i18n.lang ? BC.i18n.lang() : 'en'); }
  function txt(o, lang) { var L = curLang(lang); return o ? (o[L] || o.en || '') : ''; }

  /** {pre, preDef, win, lose} as arrays of {en, ru}; unknown army/slot → the class fallback (slot 'N2' → class N). */
  function hero(army, slot) {
    var a = HERO[army], e = a && slot ? a[slot] : null;
    if (!e) { var c = String(slot || 'P').charAt(0).toUpperCase(); e = CLASS[c] || CLASS.P; }
    return norm(e);
  }
  function hasHero(army, slot) { return !!(HERO[army] && HERO[army][slot]); }
  /** one hero line as a string. kind ∈ KINDS; seed picks the option deterministically. */
  function pick(army, slot, kind, seed, lang) {
    var set = hero(army, slot)[kind] || [];
    return set.length ? txt(set[hash(seed) % set.length], lang) : '';
  }
  /** one V7 talk line as a string: kind ∈ TALK_KINDS (taunt / reply / deploy); an unknown army speaks the neutral set */
  function talk(army, kind, seed, lang) {
    var set = ((TALK[army] || TALK._default)[kind]) || [];
    return set.length ? txt(pair(set[hash(seed) % set.length]), lang) : '';
  }
  /** {id, name:{en,ru}, title:{en,ru}, art, src, lines:{event:[{en,ru}…]}} — `_default` adviser for unknown armies. */
  function general(army) {
    var g = GENERAL[army] || GENERAL._default;
    return { id: g.id, army: GENERAL[army] ? army : null, name: pair(g.name), title: pair(g.title), art: g.art,
             src: g.art ? 'cut/' + g.art + '.webp' : null, lines: norm(g.lines) };
  }
  /** one general line as a string. event ∈ EVENTS. */
  function say(army, event, seed, lang) {
    var set = general(army).lines[event] || [];
    return set.length ? txt(set[hash(seed) % set.length], lang) : '';
  }

  return { lines: { KINDS: KINDS, EVENTS: EVENTS, LIMITS: LIMITS, HERO: HERO, CLASS: CLASS, GENERAL: GENERAL,
                    hero: hero, hasHero: hasHero, pick: pick, general: general, say: say, hash: hash,
                    TALK: TALK, TALK_KINDS: TALK_KINDS, TALK_MAX: TALK_MAX, talk: talk,
                    TREASURE: TREASURE, TR_EVENTS: TR_EVENTS, TREASURE_FUN: TREASURE_FUN, TR_FUN_EVENTS: TR_FUN_EVENTS, TREASURE_CMD: TREASURE_CMD, TR_CMD_EVENTS: TR_CMD_EVENTS, TREASURE_CMD_TYPE: TREASURE_CMD_TYPE, trSay: trSay, TR_GEN: TR_GEN, TR_GEN_EVENTS: TR_GEN_EVENTS, trGen: trGen } };
});
