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
    B1: {  // Ōshima Unpachi: master archer, fought at about 93
      pre:   [['Ninety-three. Still no spectacles.', 'Девяносто три. Очки не нужны.'],
              ['In my youth arrows flew farther.', 'В мои годы стрелы летели дальше.']],
      preDef:[['Speak up, I can\'t hear you. I can see you.', 'Громче, не слышу. Зато вижу.'],
              ['I was old before your grandfather.', 'Я был стар ещё при твоём деде.']],
      win:   [['And they tell me to retire.', 'А мне говорят: пора на покой.'],
              ['In my day that was a warm-up.', 'В моё время это была разминка.']],
      lose:  [['It\'s my back. My back!', 'Это всё спина. Спина!'],
              ['Well, I made it to ninety-three.', 'Ну хоть до девяноста трёх дожил.']] },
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
    R2: {  // Sakai Tadatsugu: eldest of the Four Kings, famous for the comic shrimp dance; died before Sekigahara
      pre:   [['First the shrimp dance. Then you.', 'Сначала танец креветки. Потом ты.'],
              ['Nagashino taught me: go round the back.', 'Нагасино учит: заходи с тыла.']],
      preDef:[['I\'m the eldest. Manners, please.', 'Я старший. Повежливее.'],
              ['A shrimp bends. It doesn\'t break.', 'Креветка гнётся, но не ломается.']],
      win:   [['Victory dance! Shrimp edition.', 'Победный танец! Креветочный.'],
              ['The old guard still has it.', 'Старая гвардия ещё может.']],
      lose:  [['I missed Sekigahara too. Bad habit.', 'Сэкигахару я тоже пропустил. Привычка.'],
              ['The shrimp has been scooped.', 'Креветку поймали.']] },
    P1: {  // Fukushima Masanori: one of the Seven Spears, led the vanguard — and Naomasa beat him to the first strike
      pre:   [['First spear! Naomasa, don\'t you dare.', 'Первое копьё! Наомаса, даже не думай.'],
              ['One of the Seven Spears. The angry one.', 'Одно из Семи копий. Самое злое.']],
      preDef:[['You attack ME? I\'m the vanguard!', 'На меня? Я же авангард!'],
              ['Careful. I have a temper.', 'Осторожно. Я вспыльчивый.']],
      win:   [['Write it down: Fukushima, first!', 'Запишите: Фукусима — первый!'],
              ['Spear count: one more.', 'Копьё: плюс один.']],
      lose:  [['Who moved the enemy?!', 'Кто передвинул врага?!'],
              ['Naomasa will never let me forget this.', 'Наомаса мне это припомнит.']] },
    P2: {  // Matsudaira Tadayoshi: Ieyasu's son, 20, rode into the fog with his father-in-law, wounded
      pre:   [['Father, watch! No, watch NOW!', 'Отец, смотри! Ну смотри же!'],
              ['Father-in-law says: strike first.', 'Тесть сказал — бить первым.']],
      preDef:[['I\'m the shogun\'s son. Careful.', 'Я сын сёгуна. Аккуратнее.'],
              ['I\'m twenty. I\'m immortal.', 'Мне двадцать. Я бессмертный.']],
      win:   [['Did father see? Tell him!', 'Отец видел? Скажите ему!'],
              ['Fog and youth. Unbeatable.', 'Туман и молодость. Непобедимы.']],
      lose:  [['Just a wound. Don\'t tell mother.', 'Просто ранение. Маме не говорите.'],
              ['Into the fog… a bit too far.', 'В туман… немного слишком.']] },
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
    P5: {  // Tōdō Takatora: served seven masters, Japan's great castle builder, famously tall
      pre:   [['I build walls. And knock others down.', 'Я строю стены. И сношу чужие.'],
              ['Seven masters. None as odd as you.', 'Служил семерым. Таких не встречал.']],
      preDef:[['One moment, I\'ll build a wall.', 'Секунду, сейчас построю стену.'],
              ['I\'m taller than your castle.', 'Я выше твоего замка.']],
      win:   [['Lovely spot for a castle.', 'Отличное место для замка.'],
              ['The moat goes here.', 'Здесь будет ров.']],
      lose:  [['Who designed this battlefield?', 'Кто проектировал это поле?'],
              ['Time to find master number eight.', 'Пора искать восьмого господина.']] },
    P6: {  // Hosokawa Tadaoki: tea master in armour, poet, pupil of Rikyū
      pre:   [['One cup of tea, then one duel.', 'Чашку чая — и в бой.'],
              ['Pardon me. This will be elegant.', 'Прошу прощения. Будет изящно.']],
      preDef:[['You interrupted my tea.', 'Ты прервал мою чайную церемонию.'],
              ['Calm as tea! Mostly.', 'Спокойно, как за чаем! Почти.']],
      win:   [['A haiku: you fell. Tea\'s still warm.', 'Хайку: ты пал. Чай ещё тёплый.'],
              ['Rikyū would approve. Probably.', 'Рикю бы одобрил. Наверное.']],
      lose:  [['The tea is cold. Like this fight.', 'Чай остыл. Как и эта битва.'],
              ['I\'ll write a sad poem about this.', 'Напишу об этом грустный стих.']] },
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
    Q: {   // Asandhimitra: chief queen, one line in the Mahāvaṃsa, "little else is known"
      pre:   [['History forgot me. You won\'t.', 'История меня забыла. Ты — не забудешь.'],
              ['The chronicle gave me one line. Here.', 'Хроника дала мне одну строчку. Вот она.']],
      preDef:[['Wise and devout. Also armed.', 'Мудрая, набожная. И вооружённая.'],
              ['The queen is busy. Make an appointment.', 'Царица занята. Запишитесь на приём.']],
      win:   [['Put that in the Mahavamsa.', 'Внесите это в Махавамсу.'],
              ['Wisdom wins. Again.', 'Мудрость победила. Опять.']],
      lose:  [['And that\'s why little is known of me.', 'Вот почему обо мне мало известно.'],
              ['The chronicle will skip this part.', 'Летопись это пропустит.']] },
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
    R1: {  // Pushyagupta: built the Sudarshana lake dam
      pre:   [['I built a dam. You\'re a puddle.', 'Я строил плотины. Ты — лужа.'],
              ['Engineer coming through!', 'Посторонись, инженер идёт!']],
      preDef:[['The dam holds! So do I.', 'Плотина держит! И я держу.'],
              ['Built to last centuries. Try me.', 'Строил на века. Попробуй.']],
      win:   [['Still holding. Inspect it.', 'Держит. Можете проверить.'],
              ['Someone carve this on a rock.', 'Кто-нибудь, высеките на скале.']],
      lose:  [['A small leak. Nothing serious.', 'Небольшая течь. Ничего страшного.'],
              ['Call Tushaspa. Repairs needed.', 'Зовите Тушаспу. Нужен ремонт.']] },
    R2: {  // Tushaspa: a Yavana governor who gave the lake its channels
      pre:   [['A Yavana serving Ashoka. Surprised?', 'Явана на службе Ашоки. Удивлён?'],
              ['Opening channels. Closing you.', 'Каналы открываю. Тебя — закрываю.']],
      preDef:[['Far from home. Close to you.', 'Далеко от дома. Близко к тебе.'],
              ['Paperwork first. Then the fight.', 'Сначала бумаги. Потом драка.']],
      win:   [['Pushyagupta built it. I improved it.', 'Пушьягупта строил. Я улучшил.'],
              ['Irrigated.', 'Орошено.']],
      lose:  [['Too much water under the bridge.', 'Утекло слишком много воды.'],
              ['Practical result: not great.', 'Практический итог: так себе.']] },
    P1: {  // Mahinda: the monk who brought Buddhism to Lanka and tested its king with a mango riddle
      pre:   [['I\'m a monk. This is awkward.', 'Я монах. Неловко как-то.'],
              ['First, a riddle about mangoes.', 'Сначала загадка про манго.']],
      preDef:[['Sādhu! Now, please, stop.', 'Садху! А теперь, пожалуйста, хватит.'],
              ['Violence is a poor path. Watch.', 'Насилие — плохой путь. Смотри.']],
      win:   [['Sādhu. Let us both reflect.', 'Садху. Давай оба подумаем.'],
              ['The king of Lanka argued too. At first.', 'Царь Ланки тоже сперва спорил.']],
      lose:  [['All things pass. This too.', 'Всё проходит. И это пройдёт.'],
              ['Detachment. Practising it now.', 'Отрешённость. Тренируюсь.']] },
    P2: {  // Sanghamitra: carried a branch of the Bodhi tree to Lanka
      pre:   [['I carried a tree across the sea.', 'Я везла дерево через море.'],
              ['Mind the branch. It\'s sacred.', 'Осторожно, ветка. Она священная.']],
      preDef:[['The tree still grows. I\'ll stand too.', 'Дерево до сих пор растёт. И я устою.'],
              ['My brother\'s the monk. Not me.', 'Монах у нас брат. Не я.']],
      win:   [['Rooted.', 'Укоренилась.'],
              ['Mahinda, did you see that?', 'Махинда, ты видел?']],
      lose:  [['Even trees bend in a storm.', 'И деревья гнутся в бурю.'],
              ['Somebody water the branch.', 'Кто-нибудь, полейте ветку.']] },
    P3: {  // Kunala: prince of beautiful eyes, blinded by a plot, forgave; sang his way home
      pre:   [['Hear my song! It\'s a long one.', 'Слушай мою песню! Она длинная.'],
              ['I forgave my stepmother. You\'re harder.', 'Я простил мачеху. С тобой сложнее.']],
      preDef:[['I forgive you. In advance.', 'Прощаю тебя. Заранее.'],
              ['Wait, I\'m mid-verse.', 'Погоди, я на середине куплета.']],
      win:   [['Encore? No? Fine.', 'На бис? Нет? Ладно.'],
              ['Won. And already forgiven you.', 'Победил. И уже простил.']],
      lose:  [['I forgive you. As usual.', 'Прощаю. Как обычно.'],
              ['That note was flat.', 'Эту ноту я сфальшивил.']] },
    P4: {  // Tivala: the only son named in Ashoka's own inscriptions
      pre:   [['Remember my name! It\'s on a pillar.', 'Запомни моё имя! Оно на колонне.'],
              ['Tivala. Ti-va-la. Write it down.', 'Тивала. Ти-ва-ла. Запиши.']],
      preDef:[['I\'m in the Queen\'s Edict. Are you?', 'Я есть в Эдикте царицы. А ты?'],
              ['Mum will hear about this.', 'Мама об этом узнает.']],
      win:   [['Now you\'ll remember my name.', 'Теперь-то ты запомнишь имя.'],
              ['Carve it: Tivala won.', 'Высеките: Тивала победил.']],
      lose:  [['At least they spelled it right.', 'Хоть имя написали правильно.'],
              ['Remember the name. Forget this.', 'Имя помни. Это — забудь.']] },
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
    P8: {  // Vitashoka: Ashoka's brother, taught about fear by seven days on the throne, became a monk
      pre:   [['Seven days as king teach you a lot.', 'Семь дней царём многому учат.'],
              ['Brother, watch. Or don\'t.', 'Брат, смотри. Или не смотри.']],
      preDef:[['I\'ve feared worse. For seven days.', 'Я боялся хуже. Семь дней подряд.'],
              ['I\'m a monk now. Nearly.', 'Я теперь монах. Почти.']],
      win:   [['Brother\'s lessons work.', 'Уроки брата работают.'],
              ['Seven days? It took a moment.', 'Семь дней? Хватило мгновения.']],
      lose:  [['I was pondering mortality. Then this.', 'Я размышлял о бренности. И вот.'],
              ['Ashoka will make this a lesson.', 'Ашока сделает из этого урок.']] }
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
    P5: {  // Liao Hua: faked his own death to escape Wu, lived to see the end of Shu
      pre:   [['Never too late! Sometimes a bit late.', 'Никогда не поздно! Иногда чуть поздно.'],
              ['Sorry I\'m late. I was dead. Pretend-dead.', 'Простите, опоздал. Был мёртв. Понарошку.']],
      preDef:[['I faked my death once. Want to see?', 'Я раз притворился мёртвым. Показать?'],
              ['I survive everything. It\'s my thing.', 'Я выживаю всегда. Это моё.']],
      win:   [['Late, but on time.', 'Поздно, но вовремя.'],
              ['Mother, we\'re winning!', 'Мама, мы побеждаем!']],
      lose:  [['I\'m pretending. Again.', 'Я притворяюсь. Опять.'],
              ['Wake me when Shu needs me.', 'Разбудите, когда понадоблюсь Шу.']] },
    P6: {  // Wang Ping: could barely read; his unit beat its drums and stood firm at Jieting
      pre:   [['Can\'t read. Can hit.', 'Читать не умею. Бить — умею.'],
              ['Beat the drums! Louder!', 'Бей в барабаны! Громче!']],
      preDef:[['Drums! Let him think it\'s an ambush.', 'Барабаны! Пусть думает — засада.'],
              ['I know ten characters. «No» is one.', 'Я знаю десять иероглифов. «Нет» — один.']],
      win:   [['No reading required.', 'Тут и читать не надо.'],
              ['Everyone ran. I stayed. Like Jieting.', 'Все бежали. Я остался. Как при Цзетине.']],
      lose:  [['I\'ll sign the report with a cross.', 'Подпишу доклад крестиком.'],
              ['Drums… quieter now.', 'Барабаны… тише.']] },
    P7: {  // Zhang Ni: old and ill, he still joined one last northern campaign
      pre:   [['One more march! Then I rest.', 'Ещё один поход! И на покой.'],
              ['Old, ill, and already on my way.', 'Старый, больной — и уже в пути.']],
      preDef:[['I tamed the southern hills. You\'re flat.', 'Я усмирил южные горы. Ты — равнина.'],
              ['Do I look tired? Don\'t answer.', 'Я выгляжу усталым? Не отвечай.']],
      win:   [['One more march, then. Make it two.', 'Значит, ещё два похода.'],
              ['Duty done. Next duty.', 'Долг исполнен. Следующий долг.']],
      lose:  [['Well. That was the last march.', 'Ну вот. Это и был последний поход.'],
              ['Diligent to the end.', 'Исполнителен до конца.']] },
    P8: {  // Deng Zhi: the honest envoy who mended the alliance with Wu
      pre:   [['Words win too! These aren\'t words.', 'Слово тоже побеждает! Но это — не слово.'],
              ['Diplomacy failed. Sorry in advance.', 'Дипломатия не помогла. Заранее простите.']],
      preDef:[['Let\'s negotiate. No? Fine.', 'Давай договоримся. Нет? Ладно.'],
              ['Sun Quan liked honesty. Honestly: run.', 'Сунь Цюань ценил честность. Честно: беги.']],
      win:   [['Treaty signed. By you. Lying down.', 'Договор подписан. Тобой. Лёжа.'],
              ['Honest result. Honestly.', 'Честный итог. Честно.']],
      lose:  [['I\'ll lodge a formal protest.', 'Подам официальную ноту протеста.'],
              ['Words. I should have used words.', 'Надо было словами. Словами!']] }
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
                      ['The fog is lifting. So are the excuses.', 'Туман рассеивается. Отговорки — тоже.']],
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
                      ['That is one stratagem. I have thirty-six.', 'Это одна стратагема. У меня их тридцать шесть.'],
                      ['Even the wooden oxen were impressed.', 'Даже деревянные быки впечатлились.']],
        timeLow:     [['The incense is burning low.', 'Благовоние почти догорело.'],
                      ['Little time. The east wind waits for no one.', 'Времени мало. Восточный ветер ждать не будет.'],
                      ['Hurry. I have six more northern campaigns.', 'Быстрее. У меня ещё шесть северных походов.']],
        victory:     [['Victory. The tripod of the realm tilts our way.', 'Победа. Треножник Поднебесной клонится к нам.'],
                      ['The stars were right. I was righter.', 'Звёзды были правы. А я — правее.'],
                      ['In a thousand years they\'ll still exaggerate this.', 'Через тысячу лет это ещё будут приукрашивать.']],
        defeat:      [['The stars were… optimistic.', 'Звёзды были… оптимистичны.'],
                      ['Retreat. I\'ll play the zither on the wall.', 'Отступаем. Сыграю на цитре на стене.'],
                      ['A setback. I\'ll march north again. Six times.', 'Неудача. Вернусь на север. Шесть раз.']]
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

  // ------------------------------------------------- helpers ---------------------------------------------------------
  function pair(p) { return { en: p[0], ru: p[1] }; }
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
                    hero: hero, hasHero: hasHero, pick: pick, general: general, say: say, hash: hash } };
});
