/* TIMURAJI · Battle Chess — data-quotes.js (BC.quotes)
 * V5.1 hero quotes: tap a hero once and he steps into the general's widget with one ironic first-person line.
 * Every roster hero has a CHARACTER (a temperament built on the real prototype: biography, rivals, sayings, running gag)
 * and 10 unique quotes that follow from it. Display-only text (no rules read it). Tone as js/data-lines.js: Stronghold's
 * deadpan meets GTA-radio satire — family-friendly, historically grounded, never mocking a culture, no gore.
 * Some Shu quotes riff on the 14th-century novel Romance of the Three Kingdoms (the novel is named as such in-line where
 * it matters); some Maurya quotes riff on Buddhist and Jain legends written down centuries later — in-character jokes
 * about a hero's legend, not history claims.
 *
 * API (pure, deterministic: no DOM, no clock, no Math.random):
 *   BC.quotes.character(army, slot)        → {en, ru}           one-line character sketch (class fallback for unknown)
 *   BC.quotes.list(army, slot)             → [{en, ru} × 10]    the hero's quotes (class fallback: slot 'N2' → class N)
 *   BC.quotes.next(army, slot, memory)     → {en, ru}           next quote; cycles through all 10 without repeats, then
 *                                                               reshuffles (never the same quote twice in a row).
 *                                                               memory = any plain object the caller keeps (per match or
 *                                                               per session); memory.seed (optional) varies the order.
 *   BC.quotes.pick(army, slot, memory, lang) → string           next(...) in the current (or given) language
 *   BC.quotes.has(army, slot)              → true when the hero has his own quotes (not the class fallback)
 *   BC.quotes.key(army, slot)              → 'army.slot' or 'class.X' (the memory key used)
 *   BC.quotes.LIMITS, HERO, CLASS, COUNT, hash
 * Limits (tests/v51-quotes.test.js): RU ≤ 80 / EN ≤ 85 characters; RU has no Latin letters; 10 unique quotes per hero,
 * no quote repeated across heroes, none copied from data-lines.js / data-generals.js / roster cries and super lines. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  var LIMITS = { ru: 80, en: 85 };
  var COUNT = 10;

  // ---------------------------------------------------------------------------------------------------------------
  // Heroes: c = [EN, RU] character sketch · q = ten [EN, RU] quotes, first person, shown on a single tap.
  // ---------------------------------------------------------------------------------------------------------------
  var HERO = {
  tokugawa: {
    K: {   // Tokugawa Ieyasu: hostage childhood, the cuckoo poem, barley rice, home-made medicines, the "sulking portrait"
      c: ['Thrifty, patient hypochondriac who mixes his own medicines and simply outlives everyone.',
          'Бережливый терпеливец и самолекарь, который просто переживает всех.'],
      q: [['Nobunaga killed the cuckoo. Hideyoshi coaxed it. I just wait. It\'s cheaper.', 'Нобунага убил кукушку, Хидэёси уговорил. А я жду. Так дешевле.'],
          ['Tap me again in ten years. I\'ll still be here. That\'s the whole plan.', 'Ткни меня лет через десять. Я всё ещё буду тут. В этом весь план.'],
          ['I mix my own medicines. Trust no physician. Trust no tempura.', 'Лекарства смешиваю сам. Врачам не верю. Темпуре — тем более.'],
          ['After Mikatagahara I had my sulking face painted. A reminder. Of humility.', 'После Микатагахары велел нарисовать своё кислое лицо. Для смирения.'],
          ['Hostage at six, shogun at sixty. Career advice: outlive everyone.', 'Заложник в шесть, сёгун в шестьдесят. Совет по карьере: переживи всех.'],
          ['Patch the old banner. Banners don\'t grow on cherry trees.', 'Залатайте старое знамя. Знамёна на сакуре не растут.'],
          ['Hurrying is the enemy\'s job. Mine is lunch. Barley, not white rice.', 'Спешить — работа врага. Моя работа — обед. Ячмень, а не белый рис.'],
          ['Life is a long road with a heavy load. That\'s why I travel by palanquin.', 'Жизнь — долгая дорога с тяжёлой ношей. Поэтому я в паланкине.'],
          ['Two hundred and sixty years of peace. You\'re welcome. Don\'t rush the thanks.', 'Двести шестьдесят лет мира. Не благодарите. Тем более впопыхах.'],
          ['I\'m enshrined at Nikkō. A small bow when you tap would be polite.', 'Меня чтят в Никко. Лёгкий поклон перед тапом был бы уместен.']] },
    Q: {   // Komatsuhime: Honda's daughter, Sanada daughter-in-law, shut Numata's gate on Masayuki, met him armed
      c: ['Iron-willed castle bouncer for whom family drama is the daily commute.',
          'Железная привратница замка; семейные драмы для неё — будни.'],
      q: [['Name? Clan? Is that a Sanada banner? Not tonight.', 'Имя? Клан? Это знамя Санады? Сегодня — нет.'],
          ['Grandpa wants to see the children? Grandpa can wave from the moat.', 'Дедушка хочет повидать внуков? Пусть помашет со рва.'],
          ['Father has antlers on his helmet. I have the keys. Guess who\'s scarier.', 'У папы рога на шлеме. У меня ключи. Угадай, кто страшнее.'],
          ['Husband East, in-laws West. Sanada holidays are a little awkward.', 'Муж за Восток, родня за Запад. Праздники у Санада неловкие.'],
          ['I greet guests in full armour. It saves so much time on small talk.', 'Гостей встречаю в доспехах. Экономит уйму времени на светских беседах.'],
          ['Ieyasu adopted me to arrange a marriage. I read the contract. Twice.', 'Иэясу удочерил меня ради брака. Договор я прочла. Дважды.'],
          ['The gate has two settings: shut, and very shut.', 'У ворот два режима: закрыто и очень закрыто.'],
          ['Masayuki is the trickiest man in Japan. He still slept outside.', 'Масаюки — самый хитрый человек в Японии. И всё равно ночевал снаружи.'],
          ['One tap is a request for entry. Request denied.', 'Один тап — это запрос на вход. Запрос отклонён.'],
          ['My husband sleeps soundly. Someone in this family has to stand on the wall.', 'Муж спит спокойно. Кто-то в этой семье должен стоять на стене.']] },
    N1: {  // Ii Naomasa: the Red Devil, Takeda veterans in red, famously strict, struck first, hurt chasing the Shimazu, Hikonyan
      c: ['Red-obsessed perfectionist drill-master, quietly troubled by his future as a cat mascot.',
          'Помешанный на красном перфекционист-муштровщик; втайне страдает, что станет котом-талисманом.'],
      q: [['Everything red. Armour, banners, spears. The tea? Also red. Discipline.', 'Всё красное. Доспехи, знамёна, копья. Чай? Тоже красный. Дисциплина.'],
          ['Takeda\'s veterans came with their red lacquer. I kept both.', 'Ветераны Такэды пришли со своим красным лаком. Я оставил и то, и другое.'],
          ['My men say I\'m strict. They say it quietly. Very, very quietly.', 'Мои люди говорят, что я строг. Говорят шёпотом. Очень тихим шёпотом.'],
          ['Four centuries later I\'m a cat mascot called Hikonyan. Do not laugh.', 'Через четыре века я — кошачий талисман Хиконян. Не смейся.'],
          ['Rule one: be first. Rule two: see rule one.', 'Правило первое: быть первым. Правило второе: см. правило первое.'],
          ['Spent my childhood hiding. Now I wear red. Overcorrecting? Perhaps.', 'Детство прятался по углам. Теперь хожу в красном. Перебор? Возможно.'],
          ['The Shimazu went home straight through our lines. I\'m still a little bitter.', 'Симадзу ушли домой прямо сквозь наши ряды. Я до сих пор слегка обижен.'],
          ['Ieyasu gives me the hardest jobs. I hand them back finished.', 'Иэясу даёт мне самое трудное. Я возвращаю сделанным.'],
          ['The horns on my helmet aren\'t decoration. They\'re a warning label.', 'Рога на шлеме — не украшение. Это предупреждающая надпись.'],
          ['One tap? Make it count. I dislike idle chatter.', 'Один тап? Пусть будет по делу. Не люблю болтовню.']] },
    N2: {  // Honda Tadakatsu: antlers, Tonbokiri, "too good for Ieyasu" ditty, Nobunaga's praise, the carving-knife legend
      c: ['Serenely unbeatable veteran, polite to a fault, proud father of Komatsuhime.',
          'Безмятежно непобедимый ветеран, вежливый до крайности, гордый отец Комацу.'],
      q: [['Cut my finger carving wood at sixty-two. First wound ever. Took it personally.', 'В шестьдесят два порезался, вырезая по дереву. Первая рана. Обиделся.'],
          ['Antlers on the helmet. People think: deer. Deer think: competition.', 'Рога на шлеме. Люди думают: олень. Олени думают: конкурент.'],
          ['Nobunaga called me a warrior among warriors. I blushed. Under the helmet.', 'Нобунага назвал меня воином среди воинов. Я покраснел. Под шлемом.'],
          ['Light armour only. Heavy armour is for people who get hit.', 'Доспехи у меня лёгкие. Тяжёлые — для тех, в кого попадают.'],
          ['Dragonflies avoid my spear. Bees too. Sparrows have filed a complaint.', 'Стрекозы облетают моё копьё. Пчёлы тоже. Воробьи подали жалобу.'],
          ['My daughter locked her father-in-law out. I raised her well.', 'Дочь не пустила свёкра на порог. Я хорошо её воспитал.'],
          ['A song says Ieyasu has two things too good for him: his yak-hair helmet and me.', 'Поют, что у Иэясу две вещи не по чину: шлем из шерсти яка и я.'],
          ['Calm is a weapon. Like a spear, only quieter.', 'Спокойствие — оружие. Как копьё, только тише.'],
          ['The healers in my camp got bored and took up poetry.', 'Лекари в моём лагере заскучали и взялись за стихи.'],
          ['Tap gently. I have a record to keep.', 'Тыкай аккуратно. У меня рекорд, его надо беречь.']] },
    B1: {  // Kuroda Kanbei: born at Himeji, Hideyoshi's strategist, a year in the Arioka cell (lame after), baptised Simeon, Josui ("like water"), Kyushu 1600
      c: ['Lame, brilliant strategist who plans three moves ahead and walks one step behind.',
          'Хромой гениальный стратег: думает на три хода вперёд, ходит на шаг позади.'],
      q: [['A year in a cell at Arioka. Lovely acoustics for thinking.', 'Год в темнице Ариоки. Прекрасная акустика для раздумий.'],
          ['My leg never recovered. My plans recovered in a week.', 'Нога так и не поправилась. Планы — за неделю.'],
          ['Josui means «like water». Water always finds the gap.', 'Дзёсуй — «как вода». Вода всегда найдёт щель.'],
          ['Baptised Simeon. Strategist by habit, Christian by choice.', 'Крещён Симеоном. Стратег по привычке, христианин по выбору.'],
          ['Hideyoshi trusted me with his campaigns. And worried about it a little.', 'Хидэёси доверял мне походы. И немного этого побаивался.'],
          ['In 1600 my son went to Sekigahara and I took Kyushu. That\'s my retirement.', 'В 1600-м сын пошёл к Сэкигахаре, а я взял Кюсю. Вот такая пенсия.'],
          ['Nagamasa negotiates, I calculate. Between us, nobody gets a fair deal.', 'Нагамаса договаривается, я считаю. С нами честной сделки не бывает.'],
          ['Born at Himeji. Long before the castle got so white.', 'Родился в Химэдзи. Задолго до того, как замок стал таким белым.'],
          ['I walk slowly. My armies don\'t.', 'Хожу я медленно. Мои армии — нет.'],
          ['Tapped? Noted. I\'ve already planned your next tap.', 'Ткнул? Учтено. Твой следующий тычок я уже спланировал.']] },
    B2: {  // Hattori Hanzō: a spearman, the Iga crossing of 1582, Hanzōmon gate and subway line, died 1596, film ninja later
      c: ['Spearman forever mistaken for a ninja; owns a castle gate and a subway line.',
          'Копейщик, которого вечно путают с ниндзя; у него есть ворота замка и ветка метро.'],
      q: [['There\'s a Tokyo subway line named after me. Mind the doors. And me.', 'В Токио есть линия метро моего имени. Осторожно, двери закрываются. И я.'],
          ['Hanzōmon gate is named for me. Four hundred years as a doorman. Unpaid.', 'Ворота Хандзомон названы в мою честь. Четыреста лет привратником. Без жалованья.'],
          ['I\'m a spearman. Spear. Long stick. Not throwing stars. Please.', 'Я копейщик. Копьё. Длинная палка. Не звёздочки. Пожалуйста.'],
          ['The Iga mountains, 1582: the best hike of Ieyasu\'s life. He disagrees.', 'Горы Ига, 1582-й: лучший поход в жизни Иэясу. Он не согласен.'],
          ['The black outfit? It was laundry day. Long story.', 'Чёрный костюм? Был день стирки. Долгая история.'],
          ['They call me Devil Hanzō. I\'d have preferred Punctual Hanzō.', 'Меня зовут Хандзо-дьявол. Я бы предпочёл Хандзо-пунктуальный.'],
          ['I died in 1596. The film studios keep casting me anyway.', 'Я умер в 1596-м. Киностудии всё равно меня снимают.'],
          ['How did I get in? Through the door. Like a normal person.', 'Как я вошёл? Через дверь. Как нормальный человек.'],
          ['Tapped me? Odd. I thought I was standing over… never mind.', 'Ткнул меня? Странно. Я вроде стоял вон там… неважно.'],
          ['I commanded the Iga corps. Roll call takes forever. Nobody answers.', 'Я командовал отрядом из Иги. Перекличка вечная. Никто не отзывается.']] },
    R1: {  // Torii Mototada: fifty years beside Ieyasu, the shrike anecdote, refused court rank, held Fushimi 11 days
      c: ['Grimly loyal childhood friend who volunteers for the hopeless job before you finish asking.',
          'Мрачно-верный друг детства: вызывается на безнадёжное дело, не дослушав вопроса.'],
      q: [['Fifty years at Ieyasu\'s side. Since we were boys, both of us hostages.', 'Полвека рядом с Иэясу. С тех пор, как мы мальчишками были в заложниках.'],
          ['Ieyasu said: hold Fushimi. I asked: how long? He poured more tea.', 'Иэясу сказал: держи Фусими. Я спросил: сколько? Он налил ещё чаю.'],
          ['Forty thousand at my walls. I sent them a very polite no.', 'Сорок тысяч у моих стен. Я ответил им очень вежливым «нет».'],
          ['Someone has to stay behind. I volunteered before he finished the sentence.', 'Кто-то должен остаться. Я вызвался, не дослушав фразу.'],
          ['Young Ieyasu pushed me off a veranda over a badly trained bird. Still loyal.', 'Юный Иэясу столкнул меня с веранды из-за плохо обученной птицы. Всё равно верен.'],
          ['I wrote my son a letter about loyalty. Twelve pages. He read three.', 'Написал сыну письмо о верности. Двенадцать страниц. Он прочёл три.'],
          ['Mikawa men are stubborn. I\'m the one the other Mikawa men call stubborn.', 'Микавцы упрямы. Я тот, кого упрямым зовут даже микавцы.'],
          ['Offered a court title once. Refused. Titles don\'t hold walls. Stubborn men do.', 'Предложили придворный чин. Отказался. Стены держат не чины, а упрямцы.'],
          ['Day one of the siege: fine. Day eleven: also fine, just louder.', 'Первый день осады: нормально. Одиннадцатый: тоже нормально, только громче.'],
          ['Tap all you like. I\'m a wall. Walls are patient.', 'Тыкай сколько хочешь. Я стена. У стен терпение.']] },
    R2: {  // Katō Kiyomasa: Nakamura-born like Hideyoshi, Seven Spears, the tall helmet, Ulsan siege, Kumamoto's walls and wells, Nichiren banner, rival Konishi, tiger legend
      c: ['Towering, stubborn wall-builder who stocks every castle as if Ulsan might happen again.',
          'Высоченный упрямец-строитель: запасает каждый замок, будто Ульсан повторится.'],
      q: [['Born in Nakamura, like Hideyoshi. Same village, different hats.', 'Родился в Накамуре, как и Хидэёси. Деревня та же, шляпы разные.'],
          ['My helmet is tall. I\'m tall. Low doorways fear us both.', 'Шлем у меня высокий. Я тоже. Низкие двери боятся нас обоих.'],
          ['Ulsan, winter, no food, no water. Since then my castles have wells. Many wells.', 'Ульсан, зима, ни еды, ни воды. С тех пор в моих замках колодцы. Много.'],
          ['Kumamoto\'s walls start gentle and end straight up. Like my temper.', 'Стены Кумамото начинаются полого, а кончаются отвесно. Как мой нрав.'],
          ['Tigers in Korea? A good story. I let people tell it.', 'Тигры в Корее? Хорошая история. Пусть рассказывают.'],
          ['Konishi and I were neighbours in Higo. The border was the friendliest part.', 'С Кониси мы были соседями в Хиго. Граница была самым дружелюбным местом.'],
          ['Seven Spears of Shizugatake. Masanori shouts, I build.', 'Семь копий Сидзугатакэ. Масанори кричит, я строю.'],
          ['My banner carries a Nichiren prayer. The enemy reads it as «run».', 'На моём знамени молитва Нитирэна. Враг читает её как «беги».'],
          ['Stone first, then timber, then a little more stone.', 'Сначала камень, потом дерево, потом ещё немного камня.'],
          ['Tapped? Don\'t lean on the wall. It curves outward for a reason.', 'Ткнул? К стене не прислоняйся. Она выгнута не просто так.']] },
    P1: {  // Fukushima Masanori: Seven Spears, lost spear Nihongō in a drinking bet, feud with Mitsunari, lost Hiroshima over a roof
      c: ['Hot-headed brawler who lost his spear on a bet and his castle over a roof repair.',
          'Вспыльчивый рубака: копьё проиграл на спор, а замок — из-за ремонта крыши.'],
      q: [['Lost my famous spear Nihongō to a Kuroda man. A bet over a cup. Don\'t ask.', 'Проспорил своё копьё Нихонго человеку Куроды. Спор за чашей. Не спрашивай.'],
          ['Mitsunari and I don\'t get along. He counts rice. I count enemies.', 'С Мицунари мы не ладим. Он считает рис. Я считаю врагов.'],
          ['Fixed my castle roof without permission. Lost Hiroshima. Roofers, beware.', 'Починил крышу замка без разрешения. Лишился Хиросимы. Кровельщики, берегитесь.'],
          ['Seven Spears of Shizugatake. In the group portrait I\'m the blurry one, charging.', 'Семь копий Сидзугатакэ. На общем портрете я размытый — бегу в атаку.'],
          ['Patience is for Ieyasu. I\'m already on my third charge.', 'Терпение — для Иэясу. Я уже в третьей атаке.'],
          ['Hideyoshi\'s wife raised me. She\'d scold me for Sekigahara. Loudly.', 'Меня растила жена Хидэёси. За Сэкигахару она бы отругала. Громко.'],
          ['Vanguard means first in. Nobody told me there\'s a second part.', 'Авангард — значит первым. Что есть вторая часть, мне не сказали.'],
          ['I\'m not angry. This is my calm face. The angry one is worse.', 'Я не злюсь. Это моё спокойное лицо. Злое — хуже.'],
          ['Gifu fell in a day. Terumasa says it was his day. It was mine.', 'Гифу пал за день. Тэрумаса говорит — его день. Мой.'],
          ['Tap me again and I\'ll take it as a challenge.', 'Ткнёшь ещё раз — сочту за вызов.']] },
    P2: {  // Yagyū Munenori: son of Sekishūsai, the life-giving sword, Takuan's letter on the unmoving mind, chief inspector, daimyo in 1636, son Jūbei
      c: ['Calm, political sword master who teaches shoguns and quietly reports on everyone.',
          'Спокойный мастер меча и политик: учит сёгунов и тихо приглядывает за всеми.'],
      q: [['My father taught me the sword. The shogunate taught me paperwork. Both cut.', 'Отец научил меня мечу. Сёгунат — бумагам. И то и другое режет.'],
          ['Some swords take life, some give it. Mine gives. Usually.', 'Одни мечи отнимают жизнь, другие дарят. Мой дарит. Как правило.'],
          ['Takuan wrote me a whole letter on not letting the mind stop. I read it twice.', 'Такуан написал мне письмо о том, как не дать уму застыть. Я прочёл дважды.'],
          ['Teaching a shogun: you never say «wrong». You say «interesting».', 'Учишь сёгуна — никогда не говоришь «неверно». Говоришь «любопытно».'],
          ['Chief inspector of the shogunate. I watch the daimyo. Politely.', 'Главный инспектор сёгуната. Я присматриваю за даймё. Вежливо.'],
          ['Ten thousand koku made me a daimyo. The sword made the ten thousand.', 'Десять тысяч коку сделали меня даймё. А десять тысяч сделал меч.'],
          ['My son Jūbei wanders off for adventures. Someone has to stay at the office.', 'Мой сын Дзюбэй бродит в поисках приключений. Кто-то должен сидеть в конторе.'],
          ['Lost our village under Hideyoshi, won it back under Ieyasu. Pick your lord well.', 'При Хидэёси лишились деревни, при Иэясу вернули. Господина выбирай с умом.'],
          ['A drawn sword is a failed conversation.', 'Обнажённый меч — это неудавшийся разговор.'],
          ['Tapped? Your stance is open. I\'ve noted it in my report.', 'Ткнул? Стойка открыта. Я отметил это в отчёте.']] },
    P3: {  // Ōkubo Hikozaemon: Mikawa Monogatari, grumbles about peacetime, the washtub ride into Edo Castle
      c: ['Professional grumbler of peacetime who tells the shogun the truth and arrives in a washtub.',
          'Профессиональный ворчун мирного времени: режет сёгуну правду и въезжает в замок в тазу.'],
      q: [['No palanquins allowed into the castle. So I came in a washtub. Rules are rules.', 'Запретили въезжать в замок в паланкине. Приехал в тазу. Правила есть правила.'],
          ['Peace is lovely. Young lords in silk, old soldiers forgotten. Lovely.', 'Мир — это прекрасно. Юнцы в шелках, ветераны забыты. Прекрасно.'],
          ['I tell the shogun the truth. He thanks me. Through his teeth.', 'Я говорю сёгуну правду. Он благодарит. Сквозь зубы.'],
          ['In Mikawa we ate millet and said thank you. Sometimes.', 'В Микаве мы ели просо и говорили спасибо. Иногда.'],
          ['Tapped me? Fine. Now sit down for forty years of grievances.', 'Ткнул? Ладно. Теперь садись и слушай сорок лет обид.'],
          ['Lived to seventy-nine out of spite. Someone has to remember things properly.', 'Дожил до семидесяти девяти назло всем. Кто-то же должен помнить как было.'],
          ['Storytellers made me the shogun\'s grumpy adviser. Accurate. Rude, but accurate.', 'Сказители сделали меня ворчливым советником сёгуна. Верно. Грубо, но верно.'],
          ['Every generation thinks it invented courage. Mine actually did.', 'Каждое поколение думает, что изобрело храбрость. Моё — правда изобрело.'],
          ['I don\'t flatter. I tried once. My face refused.', 'Я не льщу. Однажды попробовал. Лицо отказалось.'],
          ['The Ōkubo served the Tokugawa back when they were still the Matsudaira.', 'Окубо служили Токугаве, когда те ещё звались Мацудайра.']] },
    P4: {  // Kuroda Nagamasa: son of Kanbei, the left-hand anecdote, cliff helmet, Fukuoka vs Hakata, talked Kobayakawa round
      c: ['Smooth recruiter and negotiator living in the shadow of his genius father.',
          'Обаятельный вербовщик и переговорщик в тени отца-гения.'],
      q: [['Ieyasu shook my right hand. Dad asked what my left hand was doing. Dad\'s a lot.', 'Иэясу пожал мне правую руку. Папа спросил: а левая что делала? Папа — это нечто.'],
          ['My helmet is shaped like a cliff. Head-butting me is pointless.', 'Мой шлем — в форме утёса. Бодаться со мной бесполезно.'],
          ['Named my city Fukuoka after the family\'s old home. Everyone still says Hakata.', 'Назвал город Фукуока в честь родового гнезда. А все говорят «Хаката».'],
          ['Kobayakawa took a while. Persuasion is mostly waiting while smiling.', 'С Кобаякавой пришлось долго. Уговоры — это в основном ждать и улыбаться.'],
          ['Dad was Hideyoshi\'s genius. I\'m the genius\'s son. Big difference, Dad says.', 'Папа — гений Хидэёси. Я — сын гения. Большая разница, говорит папа.'],
          ['A hostage as a boy. Learned early: talk well, or don\'t talk at all.', 'В детстве был заложником. Рано понял: говори хорошо или молчи.'],
          ['Every letter I write ends: P.S. Eastern colours would suit you.', 'Все мои письма кончаются так: «Постскриптум: вам к лицу цвета Востока».'],
          ['My men drank Fukushima\'s spear right off him. Diplomacy by other means.', 'Мои люди выпили у Фукусимы его копьё. Дипломатия иными средствами.'],
          ['Negotiation is war with better snacks.', 'Переговоры — та же война, только закуски лучше.'],
          ['Tap me and I\'ll make you an offer. Generous. Limited time only.', 'Ткни — и я сделаю предложение. Щедрое. Ограниченное по времени.']] },
    P5: {  // Miyamoto Musashi: first duel at 13, 60+ duels, late to Ganryūjima with an oar, two swords, Go Rin no Sho in Reigandō, the shrike painting, nine rules
      c: ['Solitary, unbeaten duellist and painter who treats every fight as a lesson in timing.',
          'Одинокий непобедимый дуэлянт и художник: каждый бой для него урок чувства времени.'],
      q: [['First duel at thirteen. My opponent was surprised. So was I.', 'Первый поединок — в тринадцать. Противник удивился. Я тоже.'],
          ['Sixty-odd duels. I stopped counting when counting got boring.', 'Шестьдесят с лишним поединков. Бросил считать, когда стало скучно.'],
          ['Kojirō waited on the beach for hours. Waiting is also a technique. His, not mine.', 'Кодзиро часами ждал на берегу. Ожидание — тоже приём. Его, а не мой.'],
          ['I carved a sword from an oar on the boat. Woodwork is underrated.', 'Вырезал меч из весла прямо в лодке. Столярное дело недооценивают.'],
          ['Why two swords? Because you have two hands. Next question.', 'Почему два меча? Потому что рук две. Следующий вопрос.'],
          ['Wrote my book in a cave. No visitors, no noise, five rings.', 'Писал книгу в пещере. Ни гостей, ни шума, пять колец.'],
          ['Earth, Water, Fire, Wind, Void. Chapter titles. Also my weather report.', 'Земля, Вода, Огонь, Ветер, Пустота. Это главы. И мой прогноз погоды.'],
          ['I paint too. A shrike on a dead branch. One stroke and forty years.', 'Ещё я рисую. Сорокопут на сухой ветке. Один мазок и сорок лет.'],
          ['Do nothing useless. My ninth rule. There is no tenth: it would be useless.', 'Не делай бесполезного — моё девятое правило. Десятого нет: бесполезно.'],
          ['Tapped? Too early. Next time, be late. It works.', 'Ткнул? Рановато. В следующий раз опоздай. Работает.']] },
    P6: {  // Date Masamune: lost his right eye to smallpox, crescent helmet, white robes at Odawara, Ieyasu's unpaid million-koku promise, Sendai, Hasekura in Rome
      c: ['Flamboyant one-eyed lord of the north: late, stylish and somehow always forgiven.',
          'Яркий одноглазый князь севера: опаздывает, щеголяет и почему-то всегда прощён.'],
      q: [['Smallpox took one eye. The other eye does the work of two.', 'Оспа забрала один глаз. Второй работает за двоих.'],
          ['The crescent on my helmet is not decoration. It\'s branding.', 'Полумесяц на шлеме — не украшение. Это фирменный знак.'],
          ['Late to Odawara, I turned up in white. Theatre saved my neck.', 'Опоздал под Одавару и явился в белом. Театр спас мне шею.'],
          ['Sent an embassy to Rome. My man came back a Roman citizen. Beat that.', 'Отправил посольство в Рим. Мой посол вернулся римским гражданином. Переплюнь.'],
          ['Sendai was a quiet hill. Now it\'s my city. With my statue. On a horse.', 'Сэндай был тихим холмом. Теперь это мой город. С моей статуей. На коне.'],
          ['In 1600 Ieyasu promised me a million koku. I\'m still waiting.', 'В 1600-м Иэясу обещал мне миллион коку. Я всё ещё жду.'],
          ['They call me the One-Eyed Dragon. Dragons don\'t need depth perception.', 'Меня зовут Одноглазым драконом. Драконам глазомер ни к чему.'],
          ['I cook for my guests myself. Hosting is a battle too.', 'Гостям готовлю сам. Приём гостей — тоже битва.'],
          ['Born twenty years earlier, I\'d have ruled Japan. Or so I tell everyone.', 'Родись я на двадцать лет раньше — правил бы Японией. Так я всем и говорю.'],
          ['Tapped? Left side, please. The right one I can\'t see.', 'Ткнул? С левой стороны, пожалуйста. Справа я не вижу.']] },
    P7: {  // Ikeda Terumasa: Himeji (White Heron), "Shogun of the West", Ieyasu's son-in-law, Gifu surrendered by noon
      c: ['Vain show-off renovator giving endless guided tours of his White Heron castle.',
          'Тщеславный хвастун-реставратор, без конца водит экскурсии по своей Белой цапле.'],
      q: [['Himeji: five storeys, eight years, one heron. Ask me about the tour.', 'Химэдзи: пять ярусов, восемь лет, одна цапля. Спроси про экскурсию.'],
          ['They call me the Shogun of the West. Unofficially. Loudly. Mostly I do.', 'Меня зовут Сёгуном Запада. Неофициально. Громко. В основном я сам.'],
          ['In four hundred years this castle will be World Heritage. Called it.', 'Через четыреста лет мой замок станет всемирным наследием. Я предупреждал.'],
          ['White plaster resists fire. And looks expensive. Mainly that.', 'Белая штукатурка не горит. И выглядит дорого. Главное — второе.'],
          ['My wife is Ieyasu\'s daughter. Every family dinner is a council of war.', 'Жена — дочь Иэясу. Каждый семейный ужин — военный совет.'],
          ['Some men are tall. I build tall. Same thing, really.', 'Кто-то высокий. А я строю высоко. По сути, одно и то же.'],
          ['Oda Hidenobu handed me Gifu by noon. I gave him a seat in the shade.', 'Ода Хидэнобу сдал мне Гифу к полудню. Я усадил его в тень.'],
          ['Don\'t touch the walls. Fresh plaster. Fresh for eight years now.', 'Не трогай стены. Штукатурка свежая. Свежая уже восемь лет.'],
          ['A heron: elegant, white, stands on one leg for hours. Like me at court.', 'Цапля: изящна, бела, часами стоит на одной ноге. Как я при дворе.'],
          ['You tapped the Lord of Harima. Shall I sign something for you?', 'Ты ткнул владыку Харимы. Автограф дать?']] },
    P8: {  // Kobayakawa Hideaki: adopted twice, 15,000 men on Mount Matsuo, the guns fired at his hill, the noon switch
      c: ['Chronically indecisive young lord for whom every choice has a noon deadline.',
          'Хронически нерешительный юный князь: любое решение откладывает до полудня.'],
      q: [['Fifteen thousand men on a hill, waiting for me to decide. No pressure, they said.', 'Пятнадцать тысяч на горе ждут моего решения. «Никакого давления», говорят.'],
          ['Ieyasu\'s guns fired at my hill. Rude. Also effective.', 'Пушки Иэясу стреляли по моему холму. Грубо. Но действенно.'],
          ['Adopted by Hideyoshi, then by the Kobayakawa. I\'m used to switching homes.', 'Меня усыновил Хидэёси, потом Кобаякава. Я привык менять дом.'],
          ['Tea or sake? East or West? Left or right? Ask me after lunch.', 'Чай или саке? Восток или Запад? Налево или направо? Спроси после обеда.'],
          ['I attacked Fushimi for the West. Then fought for the East. I\'m well-rounded.', 'Штурмовал Фусими за Запад. Потом бился за Восток. Я разносторонний.'],
          ['Noon is my favourite time. That\'s when I make decisions.', 'Полдень — моё любимое время. Тогда я принимаю решения.'],
          ['Ōtani glares at me across the field. I glare back. Then look away.', 'Отани сверлит меня взглядом через поле. Я в ответ. Потом отвожу глаза.'],
          ['Tapped? Wait, are you on my side? Am I on my side?', 'Ткнули? Стоп, вы за меня? А я за себя?'],
          ['History calls me a turncoat. I prefer «late adopter».', 'История зовёт меня перебежчиком. Я предпочитаю «поздний последователь».'],
          ['Let\'s flip a coin. Best of three. Best of seven. Fine, at noon.', 'Давай монетку. До трёх побед. До семи. Ладно, в полдень.']] }
  },
  maurya: {
    K: {   // Ashoka: Kalinga and remorse, Rock Edict I (two peacocks and a deer), hospitals for animals, wells, dhamma officers
      c: ['Reformed conqueror turned compulsive rock-carver, animal-hospital founder and PR genius.',
          'Раскаявшийся завоеватель, ставший заядлым резчиком эдиктов и основателем звериных лечебниц.'],
      q: [['My kitchens once cooked thousands of animals a day. Now two peacocks and a deer.', 'На моей кухне готовили тысячи животных в день. Теперь два павлина и олень.'],
          ['I opened hospitals for people. And for animals. The elephants queue politely.', 'Я открыл лечебницы для людей. И для животных. Слоны стоят в очереди вежливо.'],
          ['My lions are printed on money now. Almost as good as my face.', 'Моих львов теперь печатают на деньгах. Почти как моё лицо.'],
          ['I appointed officers of dhamma. Their job: check you\'re being nice. Are you?', 'Я завёл чиновников дхаммы. Их работа — проверять, добрый ли ты. Ты добрый?'],
          ['Kalinga changed me. From conqueror to the stonemasons\' best customer.', 'Калинга меня изменила. Из завоевателя — в лучшие клиенты каменотёсов.'],
          ['An edict on respecting all faiths. An edict on trees. An edict on edicts.', 'Эдикт об уважении всех вер. Эдикт о деревьях. Эдикт об эдиктах.'],
          ['Wells and shade trees along every road. Drink some water, traveller.', 'Вдоль всех дорог — колодцы и тенистые деревья. Попей водички, путник.'],
          ['My wheel is on a national flag now. I\'m rolling with it.', 'Моё колесо теперь на флаге. Кручусь вместе с ним.'],
          ['Old me would have conquered this board. New me would like a word about it.', 'Прежний я завоевал бы эту доску. Нынешний хочет о ней поговорить.'],
          ['Tap gently. I\'m reformed, not unbreakable.', 'Тыкай нежно. Я исправился, но я не железный.']] },
    Q: {   // Sanghamitra: Ashoka's daughter, a nun; sailed with the Bodhi sapling in a golden vase, ordained Queen Anula, the Anuradhapura tree
      c: ['Practical big-sister nun who shipped a sacred tree overseas and kept every record.',
          'Практичная старшая сестра-монахиня: переправила священное дерево и всё записала.'],
      q: [['Ever shipped a sacred tree by boat? The paperwork alone.', 'Пробовал везти священное дерево на корабле? Одни бумаги чего стоят.'],
          ['My sapling is over two thousand years old. Still growing. Like my patience.', 'Моему саженцу больше двух тысяч лет. Всё ещё растёт. Как и моё терпение.'],
          ['Queen Anula wished to be a nun. Mahinda said: call my sister. Typical brother.', 'Царица Анула хотела стать монахиней. Махинда: «Зовите сестру». Типичный брат.'],
          ['I\'m a nun, not a gardener. But I\'m a very good gardener.', 'Я монахиня, а не садовница. Но садовница очень хорошая.'],
          ['The oldest planted tree with a known history. Known because I kept notes.', 'Старейшее посаженное дерево с известной историей. Известной — я записывала.'],
          ['Brother preaches, I deliver. Someone in this family has to carry the heavy things.', 'Брат проповедует, я доставляю. Кто-то в семье должен таскать тяжёлое.'],
          ['Golden vase, sacred soil, a sea crossing. And not one leaf lost.', 'Золотой сосуд, священная земля, морской переход. Ни одного листика не потеряла.'],
          ['Sanghamitra means «friend of the community». Friend. Not doormat.', 'Сангхамитра — «подруга общины». Подруга. Не коврик у двери.'],
          ['Princess, nun, sailor, gardener. Queen of the board is just my day job.', 'Царевна, монахиня, мореплавательница, садовница. Ферзь — так, подработка.'],
          ['Tapped? Gently. I\'m used to handling fragile things. Don\'t be one.', 'Ткнул? Аккуратно. Я привыкла к хрупкому. Не будь хрупким.']] },
    N1: {  // Chandragupta: boy king game, Chanakya's poison-immunity legend, changes bedrooms (Megasthenes), Seleucus, Jain monk
      c: ['Rags-to-empire founder, paranoid sleeper and poison-hardened pupil of Chanakya.',
          'Основатель «из грязи в цари»: спит в разных спальнях и закалён ядом Чанакьи.'],
      q: [['As a boy I played king with village kids. Chanakya walked by and took it seriously.', 'Мальчишкой играл в царя с деревенскими. Мимо шёл Чанакья и принял всерьёз.'],
          ['I sleep in a different bedroom every night. Megasthenes wrote it down. Thanks.', 'Каждую ночь сплю в другой спальне. Мегасфен это записал. Спасибо, Мегасфен.'],
          ['Chanakya put a pinch of poison in my dinner for years. For immunity. Lovely teacher.', 'Чанакья годами подсыпал мне яд по крупице. Для иммунитета. Чудесный учитель.'],
          ['Seleucus came with an army. Left with elephants and a wedding. Everybody wins.', 'Селевк пришёл с армией. Ушёл со слонами и свадьбой. Все в выигрыше.'],
          ['Pataliputra\'s wall is wooden. Nine miles of it. Termites fear me.', 'Стена Паталипутры деревянная. Пятнадцать километров. Термиты меня боятся.'],
          ['Founded an empire, then quit to become a Jain monk. Now that\'s a career change.', 'Основал империю — и ушёл в джайнские монахи. Вот это смена профессии.'],
          ['The Nandas had money. I had Chanakya. Money lost.', 'У Нандов были деньги. У меня был Чанакья. Деньги проиграли.'],
          ['My grandson will carve edicts. I carved a map.', 'Внук будет высекать эдикты. А я высек карту.'],
          ['A Greek ambassador at my court. Takes notes on everything. Even lunch.', 'При дворе греческий посол. Конспектирует всё. Даже обед.'],
          ['You tapped the Founder. Founders don\'t get tapped. They get statues.', 'Ты ткнул Основателя. Основателей не тыкают. Им ставят памятники.']] },
    N2: {  // Bindusara: between two legends, 101 sons, figs and no philosopher, Amitrochates, the Ajivika astrologer, Taxila
      c: ['Overlooked middle king, the filling between two legends, a gourmet with Greek tastes.',
          'Забытый средний царь, начинка между двумя легендами, гурман с греческими вкусами.'],
      q: [['Dad founded the empire. My son became a legend. I\'m the filling in the sandwich.', 'Отец основал империю. Сын стал легендой. А я — начинка в бутерброде.'],
          ['Legend gives me a hundred and one sons. The family portrait took all week.', 'По легенде у меня сто один сын. Семейный портрет писали неделю.'],
          ['Antiochus sent figs but no philosopher. «Not for sale.» I\'d have rented one.', 'Антиох прислал инжир, а философа — нет. «Не продаётся». Я бы взял в аренду.'],
          ['The Greeks call me Amitrochates. I let them. It\'s hard enough for them as it is.', 'Греки зовут меня Амитрохат. Пусть. Им и так трудно выговаривать.'],
          ['I conquered a bit of the south. Nobody remembers. Dad and son hog the scrolls.', 'Завоевал кусочек юга. Никто не помнит. Отец с сыном заняли все свитки.'],
          ['My astrologer said Ashoka would be great. I asked about me. He coughed.', 'Звездочёт сказал, что Ашока будет великим. Я спросил про себя. Он закашлялся.'],
          ['I sent young Ashoka to calm Taxila without weapons. Character building.', 'Отправил юного Ашоку усмирять Таксилу без оружия. Для закалки характера.'],
          ['Slayer of Foes is a title, not a hobby. On weekends I eat figs.', '«Сокрушитель врагов» — титул, а не хобби. По выходным я ем инжир.'],
          ['Twenty-five quiet years on the throne. Historians hate quiet.', 'Двадцать пять спокойных лет на троне. Историки ненавидят спокойствие.'],
          ['Curious question: why tap me? Second question: may I tap back?', 'Любопытный вопрос: зачем меня тыкать? И второй: можно ткнуть в ответ?']] },
    B1: {  // Chanakya: the untied tuft vow, the thorny grass and buttermilk, Arthashastra (40 ways to embezzle, the fish), chaturanga
      c: ['Cold calculator who never forgets an insult, a debt or a weed root.',
          'Холодный расчётчик, не прощающий ни обид, ни долгов, ни сорняков.'],
      q: [['Swore not to tie my hair till the Nandas fell. Bad hair years. Great results.', 'Поклялся не завязывать прядь, пока не падут Нанды. Причёска — увы, итог — блеск.'],
          ['A thorny grass pricked my foot. I poured buttermilk on its roots. I\'m thorough.', 'Колючая трава уколола мне ногу. Я полил её корни пахтой. Я основательный.'],
          ['My book lists forty ways officials steal. Officials read it as a manual.', 'В моей книге сорок способов, как воруют чиновники. Чиновники читают как пособие.'],
          ['A fish drinks unseen; a clerk pockets coin unseen. I see both.', 'Рыба пьёт воду незаметно, писарь берёт монету незаметно. Я вижу обоих.'],
          ['Your move is predictable. So was the Nanda king. Look where he is now.', 'Твой ход предсказуем. Как и царь Нанда. Посмотри, где он теперь.'],
          ['Taxes, spies, war, law. The chapter on fun was cut by the editor. Me.', 'Налоги, шпионы, война, закон. Главу о веселье вырезал редактор. Я.'],
          ['Scholars say my book was finished centuries later. I say: by my spies.', 'Учёные говорят, книгу дописали века спустя. А я говорю: мои шпионы.'],
          ['In chaturanga the queen was a minister. Obviously. Ministers run everything.', 'В чатуранге ферзь был министром. Разумеется. Министр всем и заправляет.'],
          ['I don\'t smile. I recalculate.', 'Я не улыбаюсь. Я пересчитываю.'],
          ['You tapped me. Interesting. I\'d predicted the other square. Revising.', 'Ты меня ткнул. Любопытно. Я ждал другую клетку. Корректирую.']] },
    B2: {  // Radhagupta: the Aśokāvadāna minister, crowned Ashoka over Susima, the half myrobalan, the handful of dust
      c: ['Fiscal-hawk chief minister guarding the treasury from an over-generous king.',
          'Первый министр-скупердяй, оберегающий казну от слишком щедрого царя.'],
      q: [['The king keeps donating the treasury. I keep un-donating it. Teamwork.', 'Царь раздаёт казну. Я собираю её обратно. Командная работа.'],
          ['In a past life I saw a boy give the Buddha a handful of dust. Smart investment.', 'В прошлой жизни видел, как мальчик дал Будде горсть пыли. Удачная инвестиция.'],
          ['Budget meeting: the king wants to give away everything. I propose half a fruit.', 'Бюджетное совещание: царь хочет раздать всё. Я предлагаю половину плода.'],
          ['Prince Susima wanted the throne. I wanted Ashoka on it. Guess who does paperwork.', 'Сусима хотел трон. Я хотел на нём Ашоку. Угадай, кто из нас умеет в бумаги.'],
          ['Ashoka carves edicts. Who do you think proofreads them?', 'Ашока высекает эдикты. А кто, думаешь, их вычитывает?'],
          ['Thirty years as chief minister. Leave requests: personally denied by me.', 'Тридцать лет первым министром. Заявления на отпуск сам себе отклоняю.'],
          ['A stamp, a seal, a signature. Then you may attack.', 'Печать, оттиск, подпись. Потом можешь атаковать.'],
          ['Known only from legends. Like every good civil servant: invisible.', 'Известен лишь по легендам. Как и положено хорошему чиновнику: незаметен.'],
          ['I have the king\'s ear. And his diary, his purse and his spare sandals.', 'У меня ухо царя. А ещё его расписание, кошелёк и запасные сандалии.'],
          ['Your tap has been registered. Expect a reply within three moons.', 'Ваше касание зарегистрировано. Ответ — в течение трёх лун.']] },
    R1: {  // Megasthenes: Seleucus' envoy, Sandrokottos, Palibothra's 570 towers, seven classes (philosophers first), gold-digging ants, the lost Indica
      c: ['Curious Greek envoy who writes down everything he sees and a few things he only heard.',
          'Любопытный греческий посол: записывает всё, что видел, и кое-что, что только слышал.'],
      q: [['We Greeks call the king Sandrokottos. To his face I say «sir». Safer.', 'Мы, греки, зовём царя Сандрокоттом. В лицо я говорю «государь». Надёжнее.'],
          ['Counted every tower of Palibothra. The guards started counting me.', 'Пересчитал все башни Палиботры. Стража начала считать меня.'],
          ['My book is lost. Arrian and Strabo quote it. Mostly to argue with me.', 'Моя книга утеряна. Арриан и Страбон её цитируют. В основном — чтобы спорить.'],
          ['Ants that dig gold. I didn\'t see them. Someone very honest told me.', 'Муравьи, добывающие золото. Сам не видел. Мне рассказал очень честный человек.'],
          ['I counted seven classes of people here. Philosophers first. Naturally.', 'Я насчитал здесь семь сословий. Философы — первые. Разумеется.'],
          ['Seleucus sent me. He wanted elephants and information. He got both.', 'Меня послал Селевк. Ему нужны были слоны и сведения. Получил и то и другое.'],
          ['From Kandahar to the Ganges. My sandals filed a complaint.', 'От Кандагара до Ганга. Мои сандалии подали жалобу.'],
          ['A Greek in an Indian army. I\'m here for research. The spear is a prop.', 'Грек в индийском войске. Я здесь ради науки. Копьё — реквизит.'],
          ['The wall is timber, the moat is deep, the city is huge. Write that down. I did.', 'Стена деревянная, ров глубокий, город огромный. Запишите. Я записал.'],
          ['Tapped? Hold that pose. I\'m adding you to chapter three.', 'Ткнул? Замри. Добавляю тебя в третью главу.']] },
    R2: {  // Porus: the tall king of the Punjab, the night crossing in a storm, elephants, "like a king", Ambhi of Taxila, Nicaea and Bucephala
      c: ['Proud giant of the Punjab who lost to Alexander and somehow came out with a bigger kingdom.',
          'Гордый великан Пенджаба: проиграл Александру и как-то вышел с царством побольше.'],
      q: [['Greek writers say I was enormous. I prefer «majestic».', 'Греки пишут, что я был огромен. Я предпочитаю «величествен».'],
          ['Alexander asked how to treat me. One word: royally. He took the hint.', 'Александр спросил, как со мной обращаться. По-царски. Он понял намёк.'],
          ['He crossed my river at night in a thunderstorm. Rude.', 'Он переправился через мою реку ночью в грозу. Невежливо.'],
          ['My elephants frightened Alexander\'s horses. His soldiers too, between us.', 'Мои слоны пугали коней Александра. И, между нами, его солдат.'],
          ['Lost the battle, kept the kingdom, gained more land. Defeat, done properly.', 'Проиграл битву, сохранил царство, получил ещё земли. Поражение как надо.'],
          ['Ambhi of Taxila welcomed Alexander with gifts. I welcomed him with elephants.', 'Амбхи из Таксилы встретил Александра дарами. Я встретил слонами.'],
          ['Alexander founded two cities after our battle. None named after me. Petty.', 'После нашей битвы Александр основал два города. Ни одного в мою честь. Мелочно.'],
          ['Hydaspes to the Greeks, Jhelum to you, «my river» to me.', 'Для греков Гидасп, для вас Джелам, для меня — «моя река».'],
          ['Wounded, I stayed on my elephant. Kings don\'t dismount early.', 'Раненый, я не слез со слона. Цари не спешиваются раньше времени.'],
          ['Tapped? Address me as a king first. Then tap.', 'Ткнул? Сначала обратись ко мне как к царю. Потом тыкай.']] },
    P1: {  // Mahinda: monk at twenty, the Sri Lanka mission, King Tissa hunting deer on Mihintale, Poson every June
      c: ['Serene missionary monk who talks kings out of hunting and into the Dhamma.',
          'Безмятежный монах-миссионер: отговаривает царей от охоты и склоняет к дхамме.'],
      q: [['Met a king hunting deer on a hill. Talked him out of the deer. And into the Dhamma.', 'Встретил царя на охоте за оленем. Отговорил от оленя. И уговорил на дхамму.'],
          ['They hold a festival for my arrival every June. I only arrived once.', 'Каждый июнь празднуют мой приезд. А приехал я всего один раз.'],
          ['A monk at twenty. Father conquered lands; I conquered cravings. Mostly mango.', 'Монах в двадцать. Отец покорял земли, я — желания. В основном к манго.'],
          ['In our family a holiday means a trip abroad. With a sermon.', 'В нашей семье отпуск — это поездка за море. С проповедью.'],
          ['Mihintale has many steps. I counted them to meditate. Lost count. Meditated harder.', 'На Михинтале много ступеней. Считал их, медитируя. Сбился. Медитировал усерднее.'],
          ['Came to an island with no luggage. Left it a religion. I travel light.', 'Приехал на остров без багажа. Оставил ему учение. Путешествую налегке.'],
          ['Anger is a hot coal. Kindly hold it away from the robes.', 'Гнев — горячий уголь. Будь добр, держи его подальше от рясы.'],
          ['I don\'t fight. I stand very calmly in the way.', 'Я не дерусь. Я очень спокойно стою на пути.'],
          ['Tap me as often as you like. Each tap is a lesson in patience. For me.', 'Тыкай сколько угодно. Каждый тап — урок терпения. Для меня.'],
          ['A pawn? I prefer «humble vessel». With a promotion clause.', 'Пешка? Я предпочитаю «скромный сосуд». С правом на повышение.']] },
    P2: {  // Durdhara: Chandragupta's queen in Hemachandra's Jain tale; Chanakya's poison-proofing; the drop (bindu) that named Bindusara
      c: ['Gentle queen of a Jain legend, remembered for one fatal dinner and one saved son.',
          'Кроткая царица из джайнской легенды: одна роковая трапеза и один спасённый сын.'],
      q: [['Chanakya fed the king a little poison every day. Nobody told the queen.', 'Чанакья каждый день подкладывал царю немного яда. Царице никто не сказал.'],
          ['Lesson one at court: never eat from the king\'s plate.', 'Урок первый при дворе: не ешь из царской тарелки.'],
          ['A drop touched my son\'s head. They named him after the drop. Bindu. Sweet.', 'Капля коснулась головы сына. Его назвали в честь капли. Бинду. Мило.'],
          ['My whole story fits on one page, written fourteen centuries later. A good page.', 'Вся моя история — одна страница, написанная через четырнадцать веков. Хорошая.'],
          ['Mother of Bindusara, grandmother of Ashoka. Not bad for a legend.', 'Мать Биндусары, бабушка Ашоки. Неплохо для легенды.'],
          ['I trust cooks. I do not trust advisers.', 'Поварам доверяю. Советникам — нет.'],
          ['Chanakya saved my son. I\'ll thank him. From a distance.', 'Чанакья спас моего сына. Поблагодарю. Издалека.'],
          ['Any mother would fight for her child. I just do it on a chessboard.', 'Любая мать бьётся за своё дитя. Я просто делаю это на доске.'],
          ['Historians call me a legend. Legends don\'t need birth records.', 'Историки зовут меня легендой. Легендам не нужны метрики.'],
          ['Tapped? Have you eaten? Not from that plate, dear.', 'Ткнул? Ты ел? Только не с той тарелки, милый.']] },
    P3: {  // Kunala: named for the kunala bird, the wandering singer recognised by his father, forgiving, father of Samprati
      c: ['Gentle troubadour prince who forgives everyone and sets everything to music.',
          'Кроткий царевич-трубадур: всех прощает и обо всём поёт.'],
      q: [['Named after a Himalayan bird with lovely eyes. The bird is owed royalties.', 'Назван в честь гималайской птицы с дивными глазами. Птице положены отчисления.'],
          ['I sing my news. Father recognised me by the chorus.', 'Новости я пою. Отец узнал меня по припеву.'],
          ['My son Samprati builds temples. I wrote him a song about it. Eleven verses.', 'Мой сын Сампрати строит храмы. Я написал ему песню. Одиннадцать куплетов.'],
          ['I\'ve forgiven everyone at court. Twice. Some three times, out of habit.', 'Я простил всех при дворе. Дважды. Некоторых трижды, по привычке.'],
          ['A wandering singer with royal manners. Tips accepted. Kingdoms declined.', 'Бродячий певец с царскими манерами. Чаевые беру. Царства — нет.'],
          ['Every battle needs music. I volunteer.', 'Каждой битве нужна музыка. Я вызываюсь.'],
          ['Forgive me for this attack. And the next one. Saves time.', 'Прости меня за эту атаку. И за следующую. Экономлю время.'],
          ['My voice once stopped a whole palace. Well, my father. Same thing.', 'Мой голос однажды остановил целый дворец. Ну, отца. Это одно и то же.'],
          ['Hum along. It\'s in a key called Kindness Minor.', 'Подпевай. Это в ладу «добрый минор».'],
          ['Tapped? A request! What shall I sing? Don\'t answer. I know.', 'Ткнули? Заявка! Что спеть? Не отвечай. Я знаю.']] },
    P4: {  // Bhadrabahu: Jain teacher, foresaw a twelve-year famine, led monks south with Chandragupta, died on Chandragiri; the Shvetambara version (Nepal)
      c: ['Serene Jain teacher who sees famines coming and walks hundreds of miles to avoid them.',
          'Безмятежный джайнский учитель: видит голод заранее и уходит от него за сотни вёрст.'],
      q: [['Twelve years of famine, I said. Pack light. Head south.', 'Двенадцать лет голода, сказал я. Берите мало. Идём на юг.'],
          ['An emperor gave up his throne to follow me. I said: bring water.', 'Император оставил трон, чтобы идти за мной. Я сказал: возьми воды.'],
          ['Two traditions tell my story two ways. Both agree I was wise. Good.', 'Две традиции рассказывают обо мне по-разному. Обе согласны, что я мудр.'],
          ['I don\'t step on ants. I step around them. Strategy.', 'Я не наступаю на муравьёв. Я их обхожу. Это стратегия.'],
          ['Chandragiri is a fine hill to end a long walk.', 'Чандрагири — прекрасный холм, чтобы закончить долгий путь.'],
          ['They say I knew all the old scriptures by heart. All. Ask me anything. Briefly.', 'Говорят, я знал наизусть все древние писания. Все. Спрашивай. Кратко.'],
          ['Foresight is simple. Look further than lunch.', 'Предвидение — это просто. Смотри дальше обеда.'],
          ['A teacher on a battlefield? I\'m here to supervise the karma.', 'Учитель на поле боя? Я здесь присмотреть за кармой.'],
          ['Some say I went to Nepal instead. I say: I went where I was needed.', 'Говорят, я ушёл в Непал. А я скажу: я шёл туда, где был нужен.'],
          ['Tapped? I saw that coming. Long before you did.', 'Ткнул? Я это предвидел. Задолго до тебя.']] },
    P5: {  // Karuvaki: the second queen whose donations (mango grove, garden, almshouse) must be recorded as hers; film myth
      c: ['Philanthropist queen who insists every single gift be engraved under her name.',
          'Царица-меценатка, требующая высечь каждый дар под её именем.'],
      q: [['I donate. But in my name. Officials, write «Karuvaki» clearly. Bigger.', 'Я жертвую. Но от своего имени. Чиновники, пишите «Каруваки» чётко. Крупнее.'],
          ['A film made me a princess of Kalinga. Lovely costumes. Zero sources.', 'В кино меня сделали царевной Калинги. Костюмы чудесные. Источников — ноль.'],
          ['An almshouse, a garden, a mango grove. My gifts have a ledger. I check it.', 'Богадельня, сад, манговая роща. У моих даров есть реестр. Я его проверяю.'],
          ['Second queen. At the far edge I become queen again. Second time lucky.', 'Вторая царица. Дойду до края — снова стану царицей. Второй раз — на удачу.'],
          ['Mother of Tivala, giver of groves, enemy of anonymous charity.', 'Мать Тивалы, дарительница рощ, враг анонимной благотворительности.'],
          ['Generosity is free. Engraving costs extra. Worth it.', 'Щедрость бесплатна. Гравировка — за отдельную плату. Того стоит.'],
          ['The king carves edicts about kindness. I get mine about gardens. Fair.', 'Царь высекает эдикты о доброте. Мне — о садах. Справедливо.'],
          ['Anything you take from me, you sign for.', 'Всё, что берёшь у меня, — под роспись.'],
          ['Ashoka, stand up straight. People are reading about us.', 'Ашока, выпрямись. Про нас читают.'],
          ['You tapped a donor. Leave a donation. A grove will do.', 'Ты ткнул благотворительницу. Оставь пожертвование. Рощи хватит.']] },
    P6: {  // Dasharatha: Ashoka's grandson, three Nagarjuni caves for the Ajivikas, Mauryan polish, a line in the Puranas
      c: ['Grandson in grandpa\'s shadow who gives mirror-polished caves to the rival team.',
          'Внук в тени деда, дарящий пещеры с зеркальной полировкой соперникам.'],
      q: [['Grandpa loved Buddhists. I gave caves to the Ajivikas. Teen rebellion, Maurya style.', 'Дед любил буддистов. Я подарил пещеры адживикам. Бунт подростка по-маурийски.'],
          ['My cave walls shine like glass. Two thousand years and nobody\'s dusted.', 'Стены моих пещер блестят как стекло. Две тысячи лет — и никто не вытирал пыль.'],
          ['I carved «Beloved of the Gods» on my caves too. It runs in the family.', 'Я тоже высек «Возлюбленный богов» на пещерах. Это у нас семейное.'],
          ['Polish granite until you see your reflection. Admire it. Polish more.', 'Полируй гранит, пока не увидишь отражение. Полюбуйся. Полируй дальше.'],
          ['Eight years on the throne. One line in the Puranas. Samprati, I understand you.', 'Восемь лет на троне. Одна строка в Пуранах. Сампрати, я тебя понимаю.'],
          ['Ascetics want caves. I want ascetics to stop asking. Everyone\'s happy.', 'Аскеты хотят пещеры. Я хочу, чтобы аскеты перестали просить. Все довольны.'],
          ['Pious? Yes. To several schools at once. I hedge.', 'Набожный? Да. Сразу нескольким учениям. Подстраховываюсь.'],
          ['Nagarjuni Hills: three caves, all mine. Grandpa\'s Barabar is next door.', 'Холмы Нагарджуни: три пещеры, все мои. Дедов Барабар — по соседству.'],
          ['Lovely echo in here. Hello… hello… hello.', 'Отличное эхо. Привет… привет… привет.'],
          ['Tapped the grandson. The queue for Grandpa is out the door. Take a number.', 'Ткнул внука. К деду очередь за дверь — возьми талончик.']] },
    P7: {  // Samprati: Jain patron king, Ujjain, legend of countless temples, ahimsa, uncertain dates, son of Kunala
      c: ['Zealous Jain temple-builder with vague dates who apologises to every beetle.',
          'Ревностный строитель джайнских храмов с туманными датами, извиняется перед каждым жуком.'],
      q: [['Jain texts say I built a hundred thousand temples. Even I think that\'s a lot.', 'Джайнские тексты говорят: я построил сто тысяч храмов. Даже мне — многовато.'],
          ['I sweep my path so as not to step on bugs. Sorry, beetle. Sorry, other beetle.', 'Подметаю путь, чтобы не наступить на жуков. Прости, жук. И ты, другой жук.'],
          ['Dad sings, Grandpa carves, I build. Our family can\'t sit still.', 'Папа поёт, дед высекает, я строю. Наша семья не умеет сидеть спокойно.'],
          ['Born, ruled, built. Exact years available on request. Request denied.', 'Родился, правил, строил. Точные годы — по запросу. Запрос отклонён.'],
          ['Ahimsa means non-violence. Chess is… let\'s call it vigorous non-violence.', 'Ахимса — это ненасилие. А шахматы… назовём их энергичным ненасилием.'],
          ['I send teachers far and wide. Some send postcards. Most stay.', 'Рассылаю учителей во все стороны. Кто-то шлёт открытки. Большинство остаётся.'],
          ['Ujjain is lovely. Visit. Bring a temple.', 'Удджайн прекрасен. Приезжайте. Захватите храм.'],
          ['Buddhists list me, the Puranas list me, the Jains praise me. Everybody\'s cousin.', 'Буддисты упоминают, Пураны упоминают, джайны хвалят. Я всем родня.'],
          ['Builder by nature. Give me a square and I\'ll put a shrine on it.', 'Строитель по натуре. Дай мне клетку — поставлю на ней святилище.'],
          ['Careful where you tap. There might be an ant.', 'Осторожно, куда тыкаешь. Там может быть муравей.']] },
    P8: {  // Rakshasa: Nanda minister of the seven-act play Mudrarakshasa, the lost signet ring, the forged letter, friend Chandanadasa, won over by Chanakya
      c: ['Stubbornly loyal minister of a fallen dynasty, out-plotted at last by the only man more stubborn.',
          'Упрямо верный министр павшей династии, которого переиграл лишь упрямец похлеще.'],
      q: [['My name means «demon». My mother had high hopes.', 'Моё имя значит «демон». Мама многого от меня ждала.'],
          ['The Nandas fell. My loyalty didn\'t get the message.', 'Нанды пали. Моя верность об этом не слышала.'],
          ['Lost my signet ring. Chanakya found it. Coincidence? In a play? Never.', 'Потерял перстень с печатью. Чанакья его нашёл. Совпадение? В пьесе? Никогда.'],
          ['A whole play is named after my ring. Not after me. After the ring.', 'Целую пьесу назвали в честь моего перстня. Не меня. Перстня.'],
          ['My friend Chandanadasa hid my family. For him I\'d even serve Chanakya.', 'Мой друг Чанданадаса укрыл мою семью. Ради него я и Чанакье служить готов.'],
          ['I plotted, Chanakya counter-plotted, the audience ate snacks.', 'Я плёл заговор, Чанакья — контрзаговор, зрители ели закуски.'],
          ['Loyal to the old kings for six acts. In act seven, I switched.', 'Шесть актов верен старым царям. В седьмом сменил сторону.'],
          ['Forged letters, borrowed rings, fake friends. Court life.', 'Подложные письма, чужие перстни, мнимые друзья. Придворная жизнь.'],
          ['Chanakya wanted me as his minister all along. Flattering. Terrifying.', 'Чанакья с самого начала хотел меня в министры. Лестно. И жутко.'],
          ['Tapped? Who sent you? Show me your seal.', 'Ткнул? Кто тебя прислал? Покажи печать.']] }
  },
  china: {
    K: {   // Liu Bei: ears he could see, arms to his knees, Prince Jing's 120 sons, the thigh lament, the chopsticks and thunder
      c: ['Sentimental, self-deprecating benevolent leader with famous ears and a habit of losing first.',
          'Сентиментальный самоироничный добряк со знаменитыми ушами: сначала проигрывает, потом побеждает.'],
      q: [['My ears are so big I can see them myself. The official history says so. Proudly.', 'Уши у меня такие, что я сам их вижу. Так и написано в летописи. С гордостью.'],
          ['Arms down to my knees. Very handy for reaching distant provinces.', 'Руки до колен. Очень удобно дотягиваться до дальних провинций.'],
          ['Descended from Prince Jing of Zhongshan. So is half the north. He had 120 sons.', 'Потомок князя Цзина. Как и пол-севера. У него было сто двадцать сыновей.'],
          ['Visited Zhuge Liang\'s hut three times. Third time he was in. Persistence!', 'Трижды ездил к хижине Чжугэ Ляна. На третий раз застал. Настойчивость!'],
          ['Too long out of the saddle, my thighs went soft. I wept. A recurring theme.', 'Давно не сидел в седле — ляжки обросли жирком. Я плакал. Это у меня регулярно.'],
          ['I lose, I flee, I lose again. And then: an empire. Never give up.', 'Проигрываю, бегу, снова проигрываю. А потом — империя. Не сдавайся.'],
          ['Cao Cao said only two heroes exist: him and me. I dropped my chopsticks. «Thunder.»', 'Цао Цао сказал: героев двое — он и я. Я выронил палочки. Сослался на гром.'],
          ['Benevolence is my strategy. When it fails, I have Zhuge Liang.', 'Человечность — моя стратегия. Когда она не работает, есть Чжугэ Лян.'],
          ['Emperor of Han at sixty. A late bloomer, but blooming.', 'Император Хань в шестьдесят. Поздний цветок, зато цветёт.'],
          ['Tap me and I may cry. Happy tears. Probably.', 'Ткни меня — и я, возможно, заплачу. От счастья. Наверное.']] },
    Q: {   // Zhao Yun: Changban, the empty camp at the Han River, refused a convenient bride, Jigu retreat, silk to the troops
      c: ['Flawless, polite bodyguard and the only babysitter Shu fully trusts.',
          'Безупречный, вежливый телохранитель и единственная нянька, которой Шу доверяет.'],
      q: [['Officially: bodyguard. Unofficially: the only man in Shu trusted with the children.', 'Официально — телохранитель. На деле — единственный в Шу, кому доверяют детей.'],
          ['Seven times into Cao Cao\'s army, seven times out. The baby slept through it.', 'Семь раз в армию Цао Цао и семь раз обратно. Младенец всё проспал.'],
          ['At the Han River I opened the camp gates. Cao Cao feared a trap. It was just me.', 'На реке Хань я открыл ворота лагеря. Цао Цао испугался ловушки. А там был я.'],
          ['A governor offered me his widowed sister-in-law. Too convenient. Declined politely.', 'Наместник сватал мне свою вдовую невестку. Слишком удобно. Вежливо отказался.'],
          ['Lost at Jigu, but brought every man home. Losing well is an art.', 'Проиграл при Цзигу, но привёл всех домой. Проигрывать красиво — искусство.'],
          ['Liu Bei offered me a reward. I said: give the silk to the soldiers, it\'s winter.', 'Лю Бэй предлагал награду. Я сказал: отдайте шёлк солдатам, зима ведь.'],
          ['White horse, silver spear, no ego. Well, a small ego. Well polished.', 'Белый конь, серебряное копьё, никакого самолюбия. Ну, чуть-чуть. Начищенного.'],
          ['Lady Gan, the young master, the whole army. I\'m a very busy escort.', 'Госпожа Гань, юный господин, вся армия. Я очень занятой сопровождающий.'],
          ['I advised against invading Wu. Nobody listened. I\'m still polite about it.', 'Я отговаривал идти на У. Никто не слушал. Я до сих пор вежлив по этому поводу.'],
          ['Tap once. If you need me twice, there\'s a baby in danger. Is there?', 'Тапни раз. Нужен дважды — значит, младенец в опасности. Есть младенец?']] },
    N1: {  // Guan Yu: arm treated while feasting (novel: playing Go), Zhuge Liang's letter about Ma Chao, beard bag, Red Hare, Fancheng
      c: ['Magnificently vain man of honour who reads constantly and tends his beard.',
          'Великолепно тщеславный человек чести: вечно читает и холит бороду.'],
      q: [['A doctor treated my arm while I feasted and played Go. Won the game too.', 'Лекарь лечил мне руку, а я пировал и играл в го. Партию тоже выиграл.'],
          ['Zhuge Liang wrote: Ma Chao is good, but no match for the Beard. I framed it.', 'Чжугэ Лян написал: Ма Чао хорош, но до Бороды ему далеко. Я вставил в рамку.'],
          ['In winter my beard wears a silk bag. Frost is the enemy. So are you.', 'Зимой борода носит шёлковый мешочек. Мороз — враг. И ты тоже.'],
          ['Cao Cao gave me gold, titles and a horse. I kept the horse. Red Hare has taste.', 'Цао Цао дарил золото, титулы, коня. Оставил коня. У Красного Зайца есть вкус.'],
          ['I flooded Fancheng and captured a whole army. Damp, but respectful.', 'Затопил Фаньчэн и взял в плен целую армию. Мокрые, но почтительные.'],
          ['Today I\'m the patron of merchants and police. Both ask about the beard.', 'Сегодня я покровитель купцов и полиции. И те, и другие спрашивают про бороду.'],
          ['Rank me beside an old soldier? Huang Zhong is lovely. Lovely and old.', 'Поставить меня рядом со старым солдатом? Хуан Чжун милый. Милый и старый.'],
          ['My blade has a name. My horse has a name. My beard has a reputation.', 'У клинка есть имя. У коня есть имя. У бороды — репутация.'],
          ['I left Cao Cao\'s service with a thank-you letter. Manners matter.', 'Ушёл от Цао Цао, оставив благодарственное письмо. Манеры важны.'],
          ['Tapped. Mind the beard. It took forty years.', 'Ткнул. Аккуратнее с бородой. Её растили сорок лет.']] },
    N2: {  // Ma Chao: Liang frontier rider, Tong Pass, Han Sui split, the first-name faux pas, Zhuge's letter, cousin Ma Dai
      c: ['Flashy frontier rock-star cavalryman still learning court manners.',
          'Блистательный кавалерист-звезда с границы, всё ещё осваивает придворные манеры.'],
      q: [['I called Liu Bei by his first name. Guan Yu and Zhang Fei stood up. Manners: learned.', 'Назвал Лю Бэя запросто, по имени. Гуань и Чжан встали. Манеры выучил быстро.'],
          ['Guan Yu asked who I compare to. Zhuge Liang said: not the Beard. Ouch.', 'Гуань Юй спросил, с кем меня сравнить. Чжугэ ответил: «Не с Бородой». Обидно.'],
          ['Tong Pass: I nearly caught Cao Cao. He dropped his red cloak to blend in.', 'Тунгуань: почти поймал Цао Цао. Он скинул красный плащ, чтобы затеряться.'],
          ['Han Sui and I were allies until Cao Cao chatted with him about old times. Ugh.', 'Мы с Хань Суем дружили, пока Цао Цао не поболтал с ним о старых временах. Эх.'],
          ['Raised in the saddle on the Liang frontier. Walking is for city folk.', 'Вырос в седле на границе Лян. Пешком ходят горожане.'],
          ['Silver armour, lion helmet. Yes, I dress for the occasion. Every occasion.', 'Серебряный доспех, шлем со львом. Да, я одеваюсь по случаю. По любому случаю.'],
          ['General of Cavalry. I asked for General of Splendour. No such rank, apparently.', 'Генерал кавалерии. Просил чин «генерал блеска». Говорят, такого нет.'],
          ['I\'m the one Cao Cao warned his children about.', 'Я тот, кем Цао Цао пугал своих детей.'],
          ['Look after Ma Dai, I said. He\'s a quiet boy. Mostly quiet.', 'Присмотрите за Ма Даем, просил я. Тихий мальчик. В основном тихий.'],
          ['Tapped me? Good choice. Bold choice. Splendid choice.', 'Ткнул меня? Хороший выбор. Дерзкий выбор. Блистательный выбор.']] },
    B1: {  // Zhuge Liang: three visits, wooden oxen, Sima Yi's verdict on his workload, the repeating crossbow, the memorial
      c: ['Insufferably clever gadget-inventing micromanager with a fan.',
          'Невыносимо умный изобретатель-микроменеджер с веером.'],
      q: [['Liu Bei came three times. The first two I was «out». Playing hard to get is strategy.', 'Лю Бэй приходил трижды. Дважды меня «не было». Набивать цену — тоже стратегия.'],
          ['I invented wooden oxen to haul grain. They don\'t moo. Big plus.', 'Я изобрёл деревянных быков возить зерно. Не мычат. Большой плюс.'],
          ['Sima Yi heard I eat little and check every punishment myself. Rude. Accurate.', 'Сыма И узнал, что я мало ем и сам проверяю каждое наказание. Грубо. Но точно.'],
          ['A crossbow that shoots ten bolts at once. Nine felt lazy.', 'Арбалет на десять болтов за раз. Девять — как-то лениво.'],
          ['I compared myself to Guan Zhong and Yue Yi. Everyone laughed. Nobody laughs now.', 'Я сравнивал себя с Гуань Чжуном и Юэ И. Все смеялись. Теперь никто не смеётся.'],
          ['My memorial to the throne has made readers weep for centuries. As intended.', 'Над моим докладом трону веками плачут. Так и задумано.'],
          ['Delegate? Gladly. Just let me check everyone\'s work first. All of it.', 'Делегировать? С радостью. Только сначала проверю работу каждого. Всю.'],
          ['Sleeping Dragon. I wasn\'t asleep. I was waiting for a decent offer.', 'Спящий дракон. Я не спал. Я ждал достойного предложения.'],
          ['Every northern campaign perfectly planned. The rain disagreed.', 'Каждый северный поход спланирован идеально. Дождь был против.'],
          ['You tapped me exactly when I predicted. Shall I tell you your next move?', 'Ты ткнул меня ровно тогда, когда я предсказал. Сказать твой следующий ход?']] },
    B2: {  // Pang Tong: the neglected county, Lu Su's letter, three plans (Liu Bei picks the middle), chained ships (novel)
      c: ['Brilliant procrastinator with a rival complex and a dislike of mirrors.',
          'Гениальный лентяй с комплексом соперника и нелюбовью к зеркалам.'],
      q: [['Let a county pile up for months. Then cleared every case in one afternoon.', 'Месяцами запускал дела уезда. Потом разобрал их все за полдня.'],
          ['Told Cao Cao to chain his ships together. For stability. You\'re welcome, Wu.', 'Посоветовал Цао Цао сковать корабли цепями. «Для устойчивости». Не благодари, У.'],
          ['Dragon or Phoenix: get one and you rule the realm. Liu Bei got both. Greedy.', 'Дракон или Феникс: получи одного — и правь страной. Лю Бэй взял двоих. Жадина.'],
          ['I\'m not lazy. I\'m saving my genius for the important bits.', 'Я не ленивый. Я берегу гениальность для важного.'],
          ['Lu Su wrote: Pang Tong is no county clerk. Thank you, Lu Su.', 'Лу Су написал: «Пан Тун — не уездный писарь». Спасибо, Лу Су.'],
          ['Upper plan, middle plan, lower plan. Liu Bei always picks the middle. Safe man.', 'Верхний, средний и нижний план. Лю Бэй всегда выбирает средний. Осторожный.'],
          ['My teacher named me Phoenix. My mirror calls me something else.', 'Учитель назвал меня Фениксом. Зеркало зовёт иначе.'],
          ['Zhuge Liang has a fan. I have ideas. And no fan. It\'s hot.', 'У Чжугэ Ляна веер. У меня идеи. И никакого веера. Жарко.'],
          ['Phoenixes rise from the ashes. Please don\'t test that today.', 'Фениксы восстают из пепла. Пожалуйста, не проверяй это сегодня.'],
          ['Tapped? Fine. One moment, I\'m finishing a plan. And a nap.', 'Ткнул? Ладно. Минутку, дописываю план. И досыпаю.']] },
    R1: {  // Zhang Fei: the Baxi victory and cliff inscription (legend), painter of flowers (later tradition), Yan Yan, the branches
      c: ['Thunder-voiced bruiser with a secret soft spot for calligraphy and flowers.',
          'Громогласный здоровяк с тайной слабостью к каллиграфии и цветам.'],
      q: [['Beat Zhang He at Baxi, then carved the news on a cliff. In neat calligraphy.', 'Разбил Чжан Хэ при Бакси и высек весть на скале. Красивым почерком.'],
          ['Secretly I paint. Flowers. Delicate ones. TELL NO ONE.', 'По секрету: я рисую. Цветы. Нежные. НИКОМУ НЕ ГОВОРИ.'],
          ['Yan Yan said his generals never surrender. Liked him so much I untied him myself.', 'Янь Янь сказал, что его генералы не сдаются. Так понравился — сам его развязал.'],
          ['Brother Guan is the handsome one. Brother Liu is the kind one. I\'m the volume.', 'Брат Гуань — красавец. Брат Лю — добряк. А я — громкость.'],
          ['My whisper scares horses. My shout scares rivers. One flowed backwards.', 'Мой шёпот пугает коней. Мой крик пугает реки. Одна потекла вспять.'],
          ['The novel says I sold meat and wine in Zhuo. Best customer service: loud.', 'По роману, я торговал в Чжо мясом и вином. Лучший сервис — громкий.'],
          ['Twenty riders dragging branches. Cao Cao saw the dust and thought: army.', 'Двадцать всадников тащат ветки. Цао Цао увидел пыль и решил: армия.'],
          ['I\'ve been told to be gentler with my men. Working on it. VERY GENTLY.', 'Мне велели быть мягче с людьми. Работаю над этим. ОЧЕНЬ МЯГКО.'],
          ['Black beard, round eyes, voice like thunder. My mum says I\'m sweet.', 'Чёрная борода, круглые глаза, голос как гром. Мама говорит, я лапочка.'],
          ['TAPPED?! Sorry. Lovely tap. Excellent tap.', 'ТКНУЛИ?! Простите. Чудесный тап. Отличный тап.']] },
    R2: {  // Huang Zhong: the Changsha duel (novel: spared by Guan Yu, shot his helmet plume), "an old soldier", joined at ~60
      c: ['Competitive senior who keeps proving he isn\'t old. Right up until his nap.',
          'Азартный ветеран, без устали доказывающий, что не стар. До дневного сна.'],
      q: [['Guan Yu spared me when my horse fell. Next day I shot off his helmet plume. Even.', 'Гуань Юй пощадил меня, когда пал мой конь. Назавтра я сбил стрелой его плюмаж.'],
          ['Guan Yu called me «an old soldier». Old? Yes. Soldier? Yes. Guilty.', 'Гуань Юй обозвал меня «старым солдатом». Старый? Да. Солдат? Да. Виновен.'],
          ['Every morning: a hundred bow-draws, a bowl of congee, a nap. Peak form.', 'Каждое утро: сто натяжений лука, миска каши, дрёма. Пиковая форма.'],
          ['Young Zhuge Liang tried to manage my workload. I managed his expectations.', 'Юный Чжугэ Лян пытался меня беречь. Я поберёг его ожидания.'],
          ['White hair is just experience showing through.', 'Седина — это опыт, который проступает наружу.'],
          ['Changed employers at sixty. I recommend it.', 'Сменил работу в шестьдесят. Рекомендую.'],
          ['Drums, shouting, a charge downhill. Then a sit-down. In that order.', 'Барабаны, крик, атака вниз по склону. Потом присесть. Именно в таком порядке.'],
          ['Old archers don\'t miss. They just take longer to aim.', 'Старые лучники не промахиваются. Просто дольше целятся.'],
          ['Retire? I\'ll retire when my arrows do.', 'На покой? Уйду, когда уйдут мои стрелы.'],
          ['Tapped? Young man, my reflexes saw that coming. Yesterday.', 'Ткнули? Юноша, мои рефлексы видели это ещё вчера.']] },
    P1: {  // Wei Yan: the Hanzhong boast ("I'll swallow them"), the Ziwu plan, the quarrel with Yang Yi
      c: ['Overconfident maverick who treats every map as a shortcut opportunity.',
          'Самоуверенный бунтарь: любая карта для него — повод срезать.'],
      q: [['Liu Bei asked my Hanzhong plan. I said: send a hundred thousand, I\'ll swallow them.', 'Лю Бэй спросил о плане обороны. Я сказал: придут сто тысяч — проглочу.'],
          ['Yang Yi and I argued. He cried. I won. Then I lost. Long story.', 'Мы с Ян И поспорили. Он заплакал. Я победил. Потом проиграл. Долгая история.'],
          ['Made governor of Hanzhong instead of Zhang Fei. Zhang Fei is still shouting.', 'Меня сделали наместником вместо Чжан Фэя. Чжан Фэй до сих пор кричит.'],
          ['Ten days through the Ziwu Valley, then Chang\'an. Simple! Why does nobody listen?', 'Десять дней через долину Цзыу — и Чанъань. Просто! Почему никто не слушает?'],
          ['Zhuge Liang calls me reckless. I call it time management.', 'Чжугэ Лян зовёт меня безрассудным. Я называю это тайм-менеджментом.'],
          ['Maps are suggestions. Mountains are opinions.', 'Карты — это советы. Горы — это мнения.'],
          ['I\'ve drawn a new route. It goes through you.', 'Я проложил новый маршрут. Он проходит через тебя.'],
          ['Patience is a long road. I don\'t do long roads.', 'Терпение — длинная дорога. Я по длинным не хожу.'],
          ['Proud? I\'ve earned it. Ask me how. It\'s long; I\'ll skip the boring parts.', 'Гордый? Заслужил. Спроси, как. Это долго; скучное пропущу.'],
          ['Tapped? Quick, while Zhuge isn\'t looking: forward, through the valley!', 'Ткнул? Быстро, пока Чжугэ не видит: вперёд, через долину!']] },
    P2: {  // Jiang Wei: the angelica letter ("far ambition"), endless northern campaigns, held Jiange while others went round
      c: ['Stubborn eternal optimist who simply cannot stop marching north.',
          'Упрямый вечный оптимист, который никак не перестанет ходить на север.'],
      q: [['Mum sent me angelica, the herb of return. I sent back «far ambition». Also a herb.', 'Мама прислала дягиль — «траву возвращения». Я ответил «дальними стремлениями».'],
          ['Campaign nine? Ten? I lost count. The court didn\'t. Loudly.', 'Девятый поход? Десятый? Я сбился. Двор — нет. И очень громко.'],
          ['Held the Jiange pass perfectly. Someone else went round. Always someone else.', 'Держал перевал Цзяньгэ идеально. Кто-то обошёл. Всегда кто-то обходит.'],
          ['Zhuge Liang called me a rare talent. I\'ve lived up to it ever since. Exhausting.', 'Чжугэ Лян назвал меня редким талантом. С тех пор оправдываю. Утомительно.'],
          ['A Tianshui lad, a Shu general. My accent gives me away; my loyalty doesn\'t.', 'Парень из Тяньшуя, генерал Шу. Акцент выдаёт, а верность — нет.'],
          ['Little success, lots of grumbling. That\'s not failure. That\'s a long-term plan.', 'Успехов мало, ворчания много. Это не провал. Это долгосрочный план.'],
          ['Give up? I\'ve never even looked up how to spell it.', 'Сдаться? Я даже не знаю, как это слово пишется.'],
          ['I inherited the Chancellor\'s plans. Not the Chancellor\'s luck.', 'Я унаследовал планы канцлера. Но не его удачу.'],
          ['When everyone else surrendered, I kept plotting. Stubbornness is a love language.', 'Когда все сдались, я продолжал строить планы. Упрямство — язык любви.'],
          ['Tapped! Great. Let\'s march north. Again. Last time. Probably.', 'Ткнул! Отлично. Идём на север. Снова. В последний раз. Наверное.']] },
    P3: {  // Guan Ping: Guan Yu's son (adopted in the novel), carries the great blade, captured with his father in 219
      c: ['Dutiful son in a giant\'s shadow who carries the blade, the bags and the candle.',
          'Преданный сын в тени великана: носит клинок, сумки и свечу.'],
      q: [['In the novel I carry Father\'s blade. It\'s heavy. He says it builds character.', 'В романе я ношу отцовский клинок. Тяжёлый. Отец говорит — закаляет характер.'],
          ['The records say I\'m his son. The novel says adopted. Either way, I carry the bags.', 'В летописи я сын. В романе — приёмный. В любом случае сумки ношу я.'],
          ['Father reads the Annals by candlelight. I hold the candle. Twenty years now.', 'Отец читает «Вёсны и осени» при свече. Свечу держу я. Уже двадцать лет.'],
          ['People pray to Father in temples. To me they say: and you are…?', 'Отцу молятся в храмах. А мне говорят: «А вы кто?»'],
          ['Every morning I comb Father\'s beard. Two hours. He counts the hairs.', 'Каждое утро расчёсываю отцу бороду. Два часа. Он пересчитывает волоски.'],
          ['Being a hero\'s son: all of the danger, half of the statues.', 'Быть сыном героя: опасностей — полно, статуй — вдвое меньше.'],
          ['I\'m not a shadow. Shadows don\'t polish halberds.', 'Я не тень. Тени не начищают алебарды.'],
          ['Red Hare won\'t let me ride him. Only Father. Horses are snobs.', 'Красный Заяц меня к себе не подпускает. Только отца. Кони — снобы.'],
          ['Devoted? I\'m the one who stayed. When it got hard, I stayed.', 'Преданный? Я тот, кто остался. Когда стало трудно — остался.'],
          ['Tapped me? Fine. If you\'re looking for Father, he\'s the beard over there.', 'Ткнул меня? Пожалуйста. Если ищешь отца — он вон та борода.']] },
    P4: {  // Ma Dai: Ma Chao's cousin, Zhuge Liang's sealed orders (novel), "I dare!" right behind Wei Yan
      c: ['Quiet cousin who is always, somehow, standing right behind you.',
          'Тихий кузен, который всегда, каким-то образом, стоит у тебя за спиной.'],
      q: [['Wei Yan shouted «Who dares?» three times. I answered from right behind him.', 'Вэй Янь трижды крикнул «Кто посмеет?». Я ответил прямо у него за спиной.'],
          ['Zhuge Liang left me sealed orders. I love a sealed envelope.', 'Чжугэ Лян оставил мне запечатанный приказ. Обожаю запечатанные конверты.'],
          ['Cousin Ma Chao was splendid. I\'m the cousin who quietly gets things done.', 'Кузен Ма Чао был блистательным. Я кузен, который тихо делает дело.'],
          ['From the Liang plains. I can track a hare across an entire province.', 'Я с равнин Лян. Выслежу зайца через целую провинцию.'],
          ['I don\'t chase. I just arrive slightly after you. Every time.', 'Я не гонюсь. Я просто прибываю чуть позже тебя. Каждый раз.'],
          ['Quick? I finished this sentence before you started reading it.', 'Быстрый? Я закончил эту фразу раньше, чем ты начал её читать.'],
          ['Ma Chao asked Liu Bei to look after me. Liu Bei asked me to look after everyone.', 'Ма Чао просил Лю Бэя приглядеть за мной. Лю Бэй велел мне приглядывать за всеми.'],
          ['Turn around. No, the other way. Too late.', 'Обернись. Нет, в другую сторону. Поздно.'],
          ['The quiet type. Two words a year. Both are «I dare».', 'Тихоня. Два слова в год. И оба — «я посмею».'],
          ['You tapped me. I already knew. I was behind you.', 'Ты меня ткнул. Я уже знал. Я стоял у тебя за спиной.']] },
    P5: {  // Ma Su: Liu Bei's warning, "attack hearts" for the south, the hill at Jieting, Wang Ping's warning, Zhang He cut the water, Zhuge Liang's tears
      c: ['Eloquent armchair strategist who quotes every war manual and ignores every order.',
          'Красноречивый кабинетный стратег: цитирует все трактаты о войне и не слушает приказов.'],
      q: [['Liu Bei said my words exceed my ability. I said: words ARE an ability.', 'Лю Бэй: «Слова его больше способностей». Я: «Слова — и есть способность».'],
          ['«Win hearts, not cities.» My advice. It worked in the south. You\'re welcome.', '«Покоряй сердца, а не города». Мой совет. На юге сработал. Не за что.'],
          ['The manuals say: hold the high ground. Nobody wrote «bring water».', 'В трактатах сказано: занимай высоту. Про воду никто не писал.'],
          ['Wang Ping warned me. Wang Ping can barely read. I had read everything.', 'Ван Пин меня предупреждал. Ван Пин еле читает. А я прочёл всё.'],
          ['Zhang He surrounded my hill. Lovely view of him, honestly.', 'Чжан Хэ окружил мой холм. Вид на него, честно, отличный.'],
          ['My brother is White Eyebrows. I\'m the clever one with ordinary eyebrows.', 'Мой брат — Белые брови. А я — умный, с обычными бровями.'],
          ['The Chancellor wept for me. That\'s how you know you were loved. Or that you lost.', 'Канцлер плакал обо мне. Так понимаешь, что тебя любили. Или что проиграл.'],
          ['I can explain Jieting in eleven chapters. Short version: thirst.', 'Цзетин я объясню в одиннадцати главах. Если коротко: жажда.'],
          ['Theory is perfect. Practice keeps getting in the way.', 'Теория безупречна. Мешает только практика.'],
          ['Tapped? Up here! On the hill! It\'s strategic!', 'Ткнул? Я тут! На холме! Это стратегически!']] },
    P6: {  // Fa Zheng: neglected by Liu Zhang, invited Liu Bei, planned Hanzhong, "now" at Dingjun, two ledgers (favours and grudges), Cao Cao's remark, Yiling
      c: ['Brilliant, vindictive strategist who keeps two ledgers: favours to repay and grudges to settle.',
          'Блестящий и злопамятный стратег с двумя книгами учёта: милости и обиды.'],
      q: [['Liu Zhang never listened to me. So I invited Liu Bei. Problem solved.', 'Лю Чжан меня не слушал. Я пригласил Лю Бэя. Вопрос решён.'],
          ['One ledger for kindnesses, one for grudges. Both always up to date.', 'Одна книга для милостей, другая для обид. Обе всегда в порядке.'],
          ['Cao Cao said Liu Bei could never plan Hanzhong alone. Correct. He had me.', 'Цао Цао сказал, что сам Лю Бэй Ханьчжун не спланировал бы. Верно. У него был я.'],
          ['At Dingjun I said «now». Huang Zhong heard «charge». Same thing.', 'Под Динцзюнем я сказал «сейчас». Хуан Чжун услышал «в атаку». Одно и то же.'],
          ['They say I stood before Liu Bei under the arrows, so he\'d pull back. He did.', 'Говорят, я встал перед Лю Бэем под стрелами, чтобы он отступил. Отступил.'],
          ['The Chancellor knew about my grudges and said nothing. Wise man.', 'Канцлер знал про мои обиды и молчал. Мудрый человек.'],
          ['Liu Bei gave a posthumous title to only one man in his lifetime. Me.', 'Посмертный титул при жизни Лю Бэя получил лишь один человек. Я.'],
          ['If I\'d lived, there\'d be no Yiling. The Chancellor said so himself.', 'Будь я жив, не было бы Илина. Канцлер сам так сказал.'],
          ['Timing is everything. The rest is just walking.', 'Время решает всё. Остальное — просто ходьба.'],
          ['Tapped? I\'ve written that down. Which ledger depends on you.', 'Ткнул? Записал. В какую книгу — зависит от тебя.']] },
    P7: {  // Ma Liang: "White Eyebrows", the five Changs of the Ma family, called Zhuge Liang "elder brother", envoy to Sun Quan, the Wuling tribes, fell after Yiling
      c: ['Polished envoy and best of five brilliant brothers, instantly recognisable by his eyebrows.',
          'Лощёный посланник, лучший из пяти блестящих братьев, узнаваемый по бровям.'],
      q: [['Five brothers, all with «Chang» in our names. Mother kept it simple.', 'Пять братьев, у всех в прозвании «Чан». Мама не усложняла.'],
          ['«White Eyebrows is the best.» They made it a saying. I made it a lifestyle.', '«Лучший — Белые брови». Из этого сделали поговорку. А я — образ жизни.'],
          ['I call Zhuge Liang «elder brother». Historians still argue why. Let them.', 'Я зову Чжугэ Ляна «старшим братом». Историки до сих пор спорят почему. Пусть.'],
          ['Sun Quan received me with respect. Eyebrows open doors.', 'Сунь Цюань принял меня с почётом. Брови открывают двери.'],
          ['The Wuling chiefs joined us. I brought gifts, titles and very good eyebrows.', 'Вожди Улина перешли к нам. Я привёз дары, титулы и отличные брови.'],
          ['My younger brother Ma Su is clever. He knows it. That\'s the problem.', 'Мой младший брат Ма Су умён. И знает это. В этом и беда.'],
          ['White hairs in the eyebrows are a sign of wisdom. I got mine early.', 'Белые волоски в бровях — признак мудрости. Мне они достались рано.'],
          ['A letter, a gift, a kind word. Half my battles ended before they began.', 'Письмо, подарок, доброе слово. Половина моих битв кончалась до начала.'],
          ['Every family has one star. Ours had five. I was the brightest.', 'В каждой семье есть одна звезда. У нас их было пять. Я — ярчайшая.'],
          ['Tapped? Go on, look at the eyebrows. Everyone does.', 'Ткнул? Давай, смотри на брови. Все смотрят.']] },
    P8: {  // Liu Shan (A Dou): slept through Changban in Zhao Yun's arms, "treat the Chancellor as your father", forty years on the throne, Deng Ai, Duke of Anle
      c: ['Easygoing last emperor who let others rule, outlasted everyone and never looked back.',
          'Добродушный последний император: правили другие, а он пережил всех и не оглядывался.'],
      q: [['Zhao Yun carried me through an army as a baby. I slept through it.', 'Младенцем Чжао Юнь пронёс меня сквозь войско. Я всё проспал.'],
          ['Father said: treat the Chancellor as your father. So he did all the work.', 'Отец сказал: почитай канцлера как отца. Вот он всю работу и делал.'],
          ['Forty years on the throne, the longest of the Three Kingdoms. Calm pays.', 'Сорок лет на троне — дольше всех в Троецарствии. Спокойствие окупается.'],
          ['Father\'s last letter: never skip a small good deed. I skipped a few big ones.', 'Последнее письмо отца: не пренебрегай малым добром. Я пренебрёг парой больших.'],
          ['Luoyang has good food and no northern campaigns. I\'m fine, thanks.', 'В Лояне вкусно кормят и нет северных походов. Мне хорошо, спасибо.'],
          ['Everyone calls me A Dou. Even history. Especially history.', 'Все зовут меня А Доу. Даже история. Особенно история.'],
          ['Jiang Wei wanted to march north again. I said: sure, have fun.', 'Цзян Вэй опять хотел на север. Я сказал: конечно, развлекайся.'],
          ['When Deng Ai arrived, I surrendered politely. Nobody got hurt. Except my reputation.', 'Когда пришёл Дэн Ай, я вежливо сдался. Никто не пострадал. Кроме репутации.'],
          ['Duke of Anle. «Anle» means «peace and joy». Fitting.', 'Гун Аньлэ. «Аньлэ» значит «покой и радость». В самый раз.'],
          ['Tapped? Is it dinner time? Can someone else handle this?', 'Ткнул? Уже ужин? А это кто-нибудь другой не решит?']] }
  }
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Class fallback (custom boards, campaign pieces, an army without its own heroes): the Stronghold-style generic piece.
  // ---------------------------------------------------------------------------------------------------------------
  var CLASS = {
    K: { c: ['A king: slow, important, slightly nervous.', 'Король: медленный, важный, слегка нервный.'],
         q: [['The crown is heavy. The king is heavier. Lunch is late.', 'Корона тяжёлая. Король тяжелее. Обед задерживается.'],
             ['One square at a time. Kings don\'t rush. People rush to kings.', 'По одной клетке. Короли не спешат. К королям спешат.'],
             ['If I fall, we lose. No pressure on anyone. Especially me.', 'Паду — проиграем. Никакого давления. Особенно на меня.'],
             ['My taxes are fair. Ask my tax collector. He\'s armed.', 'Налоги у меня справедливые. Спросите сборщика. Он вооружён.'],
             ['A throne, a crown, a castle. And still the slowest piece on the board.', 'Трон, корона, замок. И всё равно самая медленная фигура на доске.'],
             ['The people love me. My adviser says so. My adviser is paid.', 'Народ меня любит. Так говорит советник. Советнику платят.'],
             ['Castling: the royal art of hiding behind a tower.', 'Рокировка — королевское искусство прятаться за башней.'],
             ['Long live me. Specifically, until the end of this game.', 'Да здравствую я. Особенно до конца партии.'],
             ['A king never panics. He delegates the panic.', 'Король не паникует. Он поручает панику другим.'],
             ['You tapped the king? Bold. Usually there\'s a petition first.', 'Ткнул короля? Смело. Обычно сначала подают прошение.']] },
    Q: { c: ['A queen: does all the work, gets none of the crown.', 'Ферзь: делает всю работу, корону носит другой.'],
         q: [['Any direction, any distance. And they call the king important.', 'Любое направление, любое расстояние. А главным считают короля.'],
             ['I do the work. He wears the crown. Classic.', 'Работаю я. Корону носит он. Классика.'],
             ['I started out as a humble vizier in old Persia. Look at me now.', 'Начинала скромным визирем у старых персов. А теперь посмотри на меня.'],
             ['Diagonal, straight, across the board, and back for lunch.', 'По диагонали, прямо, через всю доску — и к обеду обратно.'],
             ['The pawns dream of becoming me. Understandable.', 'Пешки мечтают стать мной. Понимаю их.'],
             ['Two hearts. Spend them wisely. I do.', 'Два сердечка. Распоряжайся с умом. Я так и делаю.'],
             ['I don\'t attend councils. Councils attend me.', 'Я не хожу на советы. Советы приходят ко мне.'],
             ['Keep me out of the crowd. Crowds are for pawns.', 'Держи меня подальше от толпы. Толпа — для пешек.'],
             ['Elegant, dangerous and punctual. All three at once.', 'Изящная, опасная и пунктуальная. Всё сразу.'],
             ['Tap me once. I heard. The whole board heard.', 'Тапни один раз. Я услышала. Вся доска услышала.']] },
    R: { c: ['A rook: a wall that walks, asleep in the corner until the board opens.', 'Ладья: ходячая стена, спит в углу, пока доска не откроется.'],
         q: [['I\'m a tower. I don\'t do diagonals. On principle.', 'Я башня. По диагонали не хожу. Принципиально.'],
             ['Asleep in the corner until the board opens. Then: thunder.', 'Сплю в углу, пока доска не откроется. Потом — гром.'],
             ['Castling is when the king hides behind me. I\'m used to it.', 'Рокировка — это когда король прячется за меня. Я привык.'],
             ['Straight lines. Straight talk. Straight through you.', 'Прямые линии. Прямой разговор. Прямо сквозь тебя.'],
             ['Three hearts and solid masonry. Mostly masonry.', 'Три сердца и добротная кладка. В основном кладка.'],
             ['Clear the pawns, please. I can\'t see the enemy over them.', 'Уберите пешек, пожалуйста. Из-за них врага не видно.'],
             ['A wall that walks. Nobody expects that.', 'Стена, которая ходит. Никто такого не ждёт.'],
             ['I\'ve stood in this corner since the game began. Rent-free.', 'Стою в этом углу с начала партии. Бесплатно.'],
             ['Rooks don\'t sneak round the flank. Rooks arrive.', 'Ладьи не обходят с фланга. Ладьи прибывают.'],
             ['Tapped? Knock louder. Thick walls.', 'Ткнули? Стучи громче. Стены толстые.']] },
    B: { c: ['A bishop: a diagonal thinker with long range and light armour.', 'Слон: мыслит по диагонали, бьёт далеко, брони мало.'],
         q: [['Diagonals only. The straight path is for simpler minds.', 'Только по диагонали. Прямой путь — для простых умов.'],
             ['I never leave my colour. Loyalty, or lack of imagination. You decide.', 'Я не схожу со своего цвета. Верность или скудость воображения — решай сам.'],
             ['Advice from the back line. Arrows from the back line.', 'Советы из второго ряда. Стрелы из второго ряда.'],
             ['Keep me behind the spears. I\'m valuable and slightly fragile.', 'Держи меня за копьями. Я ценный и немного хрупкий.'],
             ['My partner lives on the other colour. We never meet. It\'s for the best.', 'Мой напарник живёт на другом цвете. Мы никогда не встречаемся. Так лучше.'],
             ['I see the whole diagonal. The rest is gossip.', 'Я вижу всю диагональ. Остальное — слухи.'],
             ['In some lands I\'m an elephant, in others a priest. Today, unsure.', 'В одних землях я слон, в других — епископ. Сегодня не уверен.'],
             ['Long range, light armour, heavy opinions.', 'Бью далеко, брони мало, мнений много.'],
             ['Strategy is just geometry with consequences.', 'Стратегия — это геометрия с последствиями.'],
             ['Tapped? Approach diagonally next time. It\'s polite.', 'Ткнул? В следующий раз подходи по диагонали. Это вежливо.']] },
    N: { c: ['A knight: jumps over everyone, then stands there awkwardly.', 'Конь: прыгает через всех, а потом неловко стоит посреди поля.'],
         q: [['L-shaped moves. Nobody understands them. That\'s the point.', 'Ходы буквой «Г». Никто их не понимает. В этом и смысл.'],
             ['Over the pawns, round the bishop, straight into your plans.', 'Через пешек, мимо слона, прямо в твои планы.'],
             ['My horse picks the route. I take the credit.', 'Маршрут выбирает конь. Славу беру я.'],
             ['Charge, strike, then stand there awkwardly. A knight\'s life.', 'Атака, удар, потом неловко стоять посреди поля. Такова жизнь коня.'],
             ['Jumping is not cheating. It\'s cavalry.', 'Прыгать — не жульничество. Это кавалерия.'],
             ['Two hearts and four hooves. Decent odds.', 'Два сердца и четыре копыта. Неплохие шансы.'],
             ['Forks are my speciality. Not the cutlery.', 'Вилки — моя специальность. Не столовые.'],
             ['The horse wanted oats. I wanted glory. We settled on glory.', 'Конь хотел овса. Я — славы. Сошлись на славе.'],
             ['I don\'t do straight lines. Life is more fun with corners.', 'Прямых не признаю. С углами жизнь интереснее.'],
             ['Tapped? Mind the hooves.', 'Ткнул? Осторожно, копыта.']] },
    P: { c: ['A pawn: front row, cheap wall, dreams of promotion.', 'Пешка: первый ряд, дешёвая стена, мечтает о повышении.'],
         q: [['Front row. Best seats in the house. Worst insurance.', 'Первый ряд. Лучшие места. Худшая страховка.'],
             ['One square at a time. Two on my first day, to show enthusiasm.', 'По одной клетке. В первый день — две, для энтузиазма.'],
             ['Reach the far edge and I become a queen. A very steep career ladder.', 'Дойду до края — стану ферзём. Очень крутая карьерная лестница.'],
             ['I\'m a cheap wall. But I\'m a proud cheap wall.', 'Я дешёвая стена. Но гордая дешёвая стена.'],
             ['Officers make the plans. Pawns make them happen.', 'Офицеры строят планы. Пешки их выполняют.'],
             ['Forward, always forward. Reverse gear was never issued.', 'Вперёд, только вперёд. Задний ход нам не выдали.'],
             ['Sideways only when capturing. Regulations.', 'Вбок — только при взятии. Устав.'],
             ['Eight of us in a row. We take turns being brave.', 'Нас восемь в ряд. Храбрые по очереди.'],
             ['One heart, one spear, one chance. Make it count.', 'Одно сердце, одно копьё, один шанс. Не упусти.'],
             ['You tapped the pawn? Finally, some attention.', 'Ткнул пешку? Наконец-то хоть какое-то внимание.']] }
  };

  // ------------------------------------------------- helpers ---------------------------------------------------------
  function pair(p) { return { en: p[0], ru: p[1] }; }
  /** FNV-1a over the seed's string form → stable non-negative int */
  function hash(seed) {
    var s = String(seed == null ? 0 : seed), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function curLang(lang) { return lang || (BC.i18n && BC.i18n.lang ? BC.i18n.lang() : 'en'); }
  function clsOf(slot) {
    var c = String(slot || 'P').charAt(0).toUpperCase();
    return CLASS[c] ? c : 'P';
  }
  function entry(army, slot) {
    var a = army && HERO[army], e = a && slot ? a[slot] : null;
    return e || CLASS[clsOf(slot)];
  }
  function has(army, slot) { return !!(army && slot && HERO[army] && HERO[army][slot]); }
  /** the memory key: 'army.slot' for a roster hero, 'class.X' for the fallback */
  function key(army, slot) { return has(army, slot) ? army + '.' + slot : 'class.' + clsOf(slot); }

  /** {en, ru} one-line character sketch */
  function character(army, slot) { return pair(entry(army, slot).c); }
  /** [{en, ru} × 10] fresh copies */
  function list(army, slot) { return entry(army, slot).q.map(pair); }

  /** deterministic permutation of 0..n-1 for (key, cycle, seed) — Fisher–Yates driven by a tiny LCG seeded by FNV-1a */
  function order(k, cycle, seed, n) {
    var o = [], i, s = hash(k + '|' + cycle + '|' + (seed == null ? 0 : seed)) || 1;
    for (i = 0; i < n; i++) o.push(i);
    for (i = n - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      var j = s % (i + 1), t = o[i]; o[i] = o[j]; o[j] = t;
    }
    return o;
  }
  /** next quote for this hero: every quote once per cycle (no repeats), a fresh order each cycle, and never the same
   *  quote twice in a row across a cycle boundary. memory: a plain object the caller keeps; it is updated in place. */
  function next(army, slot, memory) {
    var qs = entry(army, slot).q, n = qs.length, k = key(army, slot);
    var mem = (memory && typeof memory === 'object') ? memory : {};
    var st = mem[k];
    if (!st || !Array.isArray(st.order) || st.order.length !== n || !(st.pos >= 0)) {
      st = mem[k] = { cycle: 0, pos: 0, order: order(k, 0, mem.seed, n), last: -1 };
    }
    if (st.pos >= n) {
      st.cycle += 1; st.pos = 0; st.order = order(k, st.cycle, mem.seed, n);
      if (n > 1 && st.order[0] === st.last) { var t = st.order[0]; st.order[0] = st.order[1]; st.order[1] = t; }
    }
    var i = st.order[st.pos++];
    st.last = i;
    return pair(qs[i]);
  }
  /** next(...) as a string in the current (or given) language */
  function pick(army, slot, memory, lang) {
    var o = next(army, slot, memory), L = curLang(lang);
    return o[L] || o.en;
  }

  return { quotes: { LIMITS: LIMITS, COUNT: COUNT, HERO: HERO, CLASS: CLASS,
                     character: character, list: list, next: next, pick: pick, has: has, key: key, hash: hash } };
});
