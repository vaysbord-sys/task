/* TIMURAJI · Battle Chess — data-v3.js (BC.v3): the V3 "Brawl" flavour data (docs/V3-mechanics.md §7, §8, §12), copied from
 * docs/V3-quips.js (build step B). Display-only text; the rules live in js/engine.js (COMBAT_M3). Rows are [EN, RU] or [mood, EN, RU].
 *   BC.v3.SPELLS[army|'_default']   {id, fx, name, short, cry, lore, rule}
 *   BC.v3.HISTORIC[army]           rank-5 names in the engine's seeded order (E.m3.historic → {army, idx})
 *   BC.v3.PHASES / EVENTS          banner, chip and band strings
 *   BC.v3.QUIPS[army][scenario]    the generals' V3 scenarios (registered into BC.generals with register3)
 *   BC.v3.KING_QUIPS[army][key]    the Kings' bubble lines (brawl, mayhem, rain … fog, spell)
 *   BC.v3.spellOf(army), kingLine(army, key), histName(army, idx) → [EN, RU] | null
 * Loads after data-generals.js (late). In node: require('./data-v3.js').v3 */
(function (root, factory) {
  var api = factory(root.BC || (root.BC = {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC.v3 = api.v3;
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  /** commander spells (§7): every footprint is 3x3; fx = wind | bind | arrows | curse. _default = every non-playable army */
  var V3_SPELLS = {
    tokugawa: {
      id: 'kamikaze',
      fx: 'wind',
      name: ['Kamikaze, the Divine Wind', 'Камикадзе — божественный ветер'],
      short: ['Kamikaze', 'Камикадзе'],
      cry: ['Kamikaze! Blow them home!', 'Камикадзе! Сдуть их домой!'],
      lore: ['The typhoons of 1274 and 1281 wrecked two invasion fleets.', 'Тайфуны 1274 и 1281 годов разбили два флота вторжения.'],
      rule: ['Enemies blown 1 back and stunned; blocked: −1 heart (never the last)', 'Враги отброшены на клетку и оглушены; упёрлись: −1 сердце (не последнее)']
    },
    maurya: {
      id: 'nagapasha',
      fx: 'bind',
      name: ['Nāgapāśa, the Serpent Noose', 'Нагапаша — змеиная петля'],
      short: ['Nāgapāśa', 'Нагапаша'],
      cry: ['Bind them, Nāgas!', 'Вяжите их, наги!'],
      lore: ['The serpent-noose astra of the epics binds even heroes.', 'Змеиная петля из эпоса связывает даже героев.'],
      rule: ['Enemies bound for a turn: no move, no attack, defence −2', 'Враги связаны на ход: ни шага, ни удара, защита −2']
    },
    china: {
      id: 'zhugeVolley',
      fx: 'arrows',
      name: ['Zhuge Volley', 'Залп Чжугэ'],
      short: ['Zhuge Volley', 'Залп Чжугэ'],
      cry: ['Ten bolts a pull! Loose!', 'Десять болтов за раз! Залп!'],
      lore: ['The repeating crossbow credited to Zhuge Liang: ten bolts a load.', 'Многозарядный арбалет Чжугэ Ляна: десять болтов за зарядку.'],
      rule: ['A die per enemy: 8–20 wounds (never the last heart, never the Queen)', 'Кубик на врага: 8–20 ранит (не последнее сердце, не ферзя)']
    },
    _default: {
      id: 'warCurse',
      fx: 'curse',
      name: ['War Curse', 'Проклятие войны'],
      short: ['War Curse', 'Проклятие'],
      cry: ['Your courage fails you!', 'Да оставит вас отвага!'],
      lore: ['Every army has its own way to curse a foe.', 'У каждой армии свой способ проклясть врага.'],
      rule: ['Enemies: defence −3 until their next turn ends', 'Враги: защита −3 до конца их хода']
    }
  };

  /** rank 5 (§5): the piece takes the first unused name of its army, in seeded order; other armies keep the hero card name */
  var V3_HISTORIC = {
    tokugawa: [
      ['Hattori Hanzō', 'Хаттори Хандзо'],
      ['Torii Mototada', 'Тории Мототада'],
      ['Sakakibara Yasumasa', 'Сакакибара Ясумаса'],
      ['Sakai Tadatsugu', 'Сакаи Тадацугу'],
      ['Ōkubo Tadayo', 'Окубо Тадаё'],
      ['Watanabe Moritsuna', 'Ватанабэ Морицуна']
    ],
    maurya: [
      ['Rākṣasa', 'Ракшаса'],
      ['Parvataka', 'Парватака'],
      ['Bhāgurāyaṇa', 'Бхагураяна'],
      ['Kuṇāla', 'Кунала'],
      ['Samprati', 'Сампрати'],
      ['Daśaratha', 'Дашаратха']
    ],
    china: [
      ['Guan Yu', 'Гуань Юй'],
      ['Zhang Fei', 'Чжан Фэй'],
      ['Huang Zhong', 'Хуан Чжун'],
      ['Ma Chao', 'Ма Чао'],
      ['Wei Yan', 'Вэй Янь'],
      ['Jiang Wei', 'Цзян Вэй']
    ]
  };

  /** phase banners and the phase chip (§1, §11) */
  var V3_PHASES = {
    chess: {
      name: ['CHESS OPENING', 'ШАХМАТНЫЙ ДЕБЮТ'],
      chip: ['CHESS', 'ШАХМАТЫ'],
      sub: ['Classic duels. Think two moves ahead.', 'Честные поединки. Думай на два хода вперёд.'],
      color: '#6C7BD9'
    },
    brawl: {
      name: ['BRAWL!', 'СВАЛКА!'],
      chip: ['BRAWL', 'СВАЛКА'],
      sub: ['Theft, reserves, spells, supers · Recruit at {n}', 'Кража, резерв, чары, суперудары · вербовка с {n}'],
      color: 'var(--orange)'
    },
    recruit: {
      name: ['Recruit unlocked', 'Вербовка открыта'],
      toast: true
    },
    mayhem: {
      name: ['MAYHEM!', 'ХАОС!'],
      chip: ['MAYHEM', 'ХАОС'],
      sub: ['Nature strikes every {s} s · spells and gold every {n} s', 'Природа бьёт каждые {s} с · чары и золото каждые {n} с'],
      color: '#E5484D'
    }
  };

  /** event band: name + one rule line (§8, §11) */
  var V3_EVENTS = {
    rain: {
      name: ['DOWNPOUR', 'ЛИВЕНЬ'],
      rule: ['Mired: can\'t move · fights −2 · 2 turns', 'Увязли: ни шагу · бой −2 · 2 хода']
    },
    storm: {
      name: ['THUNDERSTORM', 'ГРОЗА'],
      rule: ['Fights −2, lightning wounds one fighter a side (never the last heart)', 'Бой −2, молния ранит по бойцу с каждой стороны (не последнее сердце)']
    },
    quake: {
      name: ['EARTHQUAKE', 'ЗЕМЛЕТРЯСЕНИЕ'],
      rule: ['−1 heart on the fault · nobody dies', '−1 сердце на разломе · никто не гибнет']
    },
    gale: {
      name: ['HURRICANE', 'УРАГАН'],
      rule: ['Row blown 1 square {dir}', 'Ряд сдуло на клетку {dir}'],
      dir: {
        e: ['right', 'вправо'],
        w: ['left', 'влево']
      }
    },
    tsunami: {
      name: ['TSUNAMI', 'ЦУНАМИ'],
      rule: ['Water: no entry, no attacks from it · 2 turns', 'Вода: не войти, из неё не бить · 2 хода']
    },
    fog: {
      name: ['FOG OF WAR', 'ТУМАН ВОЙНЫ'],
      rule: ['Fights in fog −3 · no volleys through · 2 turns', 'Бой в тумане −3 · залпы не проходят · 2 хода']
    },
    warn: {
      name: ['Something stirs here…', 'Здесь что-то назревает…']
    }
  };

  /** generals' quips (§12): army → scenario → [mood, EN, RU] rows. Honda Tadakatsu (tokugawa), Chanakya (maurya), Zhuge Liang (china), the court Adviser (_default) */
  var V3_QUIPS = {
    tokugawa: {
      phaseChess: [
        ['deadpan', 'Half a minute of chess. Then my way.', 'Полминуты шахмат. Потом — по-моему.'],
        ['heroic', 'Ranks straight, spears up. As Lord Ieyasu likes.', 'Ряды ровно, копья вверх. Как любит Иэясу.'],
        ['deadpan', 'A calm opening. I\'ll pretend to enjoy it.', 'Спокойный дебют. Сделаю вид, что мне нравится.']
      ],
      phaseBrawl: [
        ['heroic', 'Enough chess! Tonbokiri is bored!', 'Хватит шахмат! Тонбокири скучает!'],
        ['gloat', 'Now the real Sekigahara begins.', 'Вот теперь начинается настоящая Сэкигахара.'],
        ['rage', 'Grab their purses, grab their men, grab lunch!', 'Хватайте кошели, людей и обед!']
      ],
      phaseMayhem: [
        ['panic', 'The sky joins in! Nobody ordered the sky!', 'Небо вступило в бой! Небу никто не приказывал!'],
        ['heroic', 'Wind, fire, earth! Fifty-seven battles, never this.', 'Ветер, огонь, земля! Такого не было ни разу.'],
        ['deadpan', 'Mayhem. Finally, a fair fight. For me.', 'Хаос. Наконец-то честный бой. Для меня.']
      ],
      rankUp: [
        ['gloat', 'Promoted in the field. That\'s how I started.', 'Повышен в бою. Я так и начинал.'],
        ['deadpan', 'Rank up. Still got scratched, though. Work on it.', 'Новый ранг. Но поцарапан. Работай над этим.'],
        ['heroic', 'Another notch on the spear! Keep going!', 'Ещё одна зарубка на копье! Вперёд!']
      ],
      legend: [
        ['heroic', 'A legend! Paint him on a folding screen!', 'Легенда! Нарисуйте его на ширме!'],
        ['gloat', 'Rank four. Almost as famous as me. Almost.', 'Четвёртый ранг. Почти как я. Почти.'],
        ['deadpan', 'Legend. Now the enemy aims at him. Good luck.', 'Легенда. Теперь враг целится в него. Удачи.']
      ],
      historic: [
        ['heroic', 'Five kills! History writes his name in ink!', 'Пять побед! История пишет его имя тушью!'],
        ['gloat', 'A warrior of history. Ieyasu wants his seal.', 'Воин истории. Иэясу просит его печать.'],
        ['deadpan', 'He\'s in the chronicle now. Big print, for once.', 'Теперь он в летописи. Крупным шрифтом.']
      ],
      promote: [
        ['heroic', 'Ashigaru to officer! The East rewards spears!', 'Из асигару в офицеры! Восток ценит копья!'],
        ['deadpan', 'Hideyoshi carried sandals once. Look at you.', 'Хидэёси когда-то носил сандалии. А ты гляди.'],
        ['gloat', 'Promoted. Mind the new armour; it\'s on loan.', 'Повышен. Береги доспех — он казённый.']
      ],
      promoteQueen: [
        ['heroic', 'A queen of the East! Komatsuhime approves!', 'Ферзь Востока! Комацухимэ одобряет!'],
        ['gloat', 'Crowned at rank three. My daughter waited longer.', 'Корона на третьем ранге. Дочь ждала дольше.'],
        ['deadpan', 'A queen. Try not to lose her by lunch.', 'Ферзь. Постарайтесь не потерять к обеду.']
      ],
      lootOk: [
        ['gloat', 'Their purse is ours. War pays after all.', 'Их кошель — наш. Война всё-таки окупается.'],
        ['deadpan', 'Gold taken. I\'ll tell Ieyasu it was a gift.', 'Золото взято. Скажу Иэясу, что подарок.'],
        ['heroic', 'Spoils for the Eastern Army!', 'Трофеи — Восточной армии!']
      ],
      lootFail: [
        ['despair', 'Empty-handed. Not even a rice ball.', 'С пустыми руками. Даже рисового шарика нет.'],
        ['rage', 'He kept his coins? Shameful. For us.', 'Он сберёг монеты? Позор. Нам.'],
        ['deadpan', 'Samurai make poor pickpockets. Noted.', 'Самурай — плохой карманник. Учтено.']
      ],
      robbed: [
        ['rage', 'Robbed! Count the spoons! And the spears!', 'Нас ограбили! Пересчитайте ложки! И копья!'],
        ['deadpan', 'Our gold changed sides. Kobayakawa-style.', 'Наше золото перешло к ним. Как Кобаякава.'],
        ['despair', 'Ieyasu saved that gold for forty years.', 'Иэясу копил это золото сорок лет.']
      ],
      recruitOk: [
        ['gloat', 'He switched sides! Kobayakawa did too. It worked.', 'Перешёл к нам! Кобаякава тоже. Сработало.'],
        ['heroic', 'Welcome to the East! Keep the old armour.', 'Добро пожаловать на Восток! Доспех оставь.'],
        ['deadpan', 'A turncoat. Useful. Watch him anyway.', 'Перебежчик. Полезен. Но глаз не спускать.']
      ],
      recruitFail: [
        ['deadpan', 'He said no. Loyal. Annoyingly loyal.', 'Он отказался. Верный. Досадно верный.'],
        ['rage', 'Refused our offer? Then he gets the spear.', 'Отказался? Тогда получит копьё.'],
        ['despair', 'Not every general is a Kobayakawa. Pity.', 'Не каждый генерал — Кобаякава. Жаль.']
      ],
      turncoat: [
        ['rage', 'Traitor! I\'ll remember your face. And your horse.', 'Предатель! Запомню твоё лицо. И коня.'],
        ['despair', 'One of ours defected. The fog wasn\'t even thick.', 'Наш перебежал. А туман даже не густой.'],
        ['deadpan', 'He left. Took his spear. It was our spear.', 'Ушёл. Забрал копьё. Это было наше копьё.']
      ],
      reserveDrop: [
        ['heroic', 'Reserves! The Ii Red Devils take the field!', 'Резерв! Красные дьяволы Ии — на поле!'],
        ['gloat', 'Fresh troops. Paid with their own gold.', 'Свежие войска. Оплачено их же золотом.'],
        ['deadpan', 'Reinforcements. Ieyasu kept them waiting. Of course.', 'Подкрепление. Иэясу их придерживал. Конечно.']
      ],
      evRain: [
        ['deadpan', 'Rain. It rained before Sekigahara too. We won.', 'Дождь. Перед Сэкигахарой тоже лил. Мы победили.'],
        ['despair', 'Wet armour, wet powder, wet everything.', 'Мокрый доспех, мокрый порох, мокро всё.'],
        ['gloat', 'Let them slip. Our straw sandals grip.', 'Пусть скользят. Наши сандалии не скользят.']
      ],
      evStorm: [
        ['panic', 'Raijin is drumming! Lower the spears!', 'Райдзин бьёт в барабан! Копья ниже!'],
        ['deadpan', 'Lightning. Tonbokiri is a long spear. I\'m worried.', 'Молния. Тонбокири — длинное копьё. Тревожно.'],
        ['heroic', 'Thunder for the East! The sky beats our drum!', 'Гром за Восток! Небо бьёт в наш барабан!']
      ],
      evQuake: [
        ['panic', 'The earth shakes! Fushimi castle fell like this!', 'Земля трясётся! Так рухнул замок Фусими!'],
        ['deadpan', 'An earthquake. Japan says hello.', 'Землетрясение. Япония передаёт привет.'],
        ['heroic', 'Stand firm! Nobody falls today. They wobble.', 'Стоять! Сегодня никто не падает. Только шатается.']
      ],
      evGale: [
        ['gloat', 'A divine wind! The Mongols would know it.', 'Божественный ветер! Монголы бы его узнали.'],
        ['panic', 'Hold your helmets! My antlers work as sails!', 'Держите шлемы! Мои рога — как паруса!'],
        ['deadpan', 'Typhoon season. Bad timing for invaders.', 'Сезон тайфунов. Плохое время для захватчиков.']
      ],
      evTsunami: [
        ['panic', 'Tsunami! To high ground! Or a tall horse!', 'Цунами! На возвышенность! Или на высокого коня!'],
        ['deadpan', 'The sea visits. Uninvited, as always.', 'Море пришло в гости. Без приглашения, как всегда.'],
        ['despair', 'Washed away. The chronicle will be soggy.', 'Смыло. Летопись будет мокрой.']
      ],
      evFog: [
        ['gloat', 'Sekigahara fog! We know this weather.', 'Туман Сэкигахары! Мы знаем эту погоду.'],
        ['heroic', 'In the fog Naomasa struck first. Strike first!', 'В тумане Наомаса ударил первым. Бейте первыми!'],
        ['deadpan', 'Can\'t see a thing. Neither can they. Fair.', 'Ничего не видно. Им тоже. Честно.']
      ],
      spellCast: [
        ['heroic', 'Kamikaze! The divine wind blows for us!', 'Камикадзе! Божественный ветер — за нас!'],
        ['gloat', 'It sank two fleets. You are a small fleet.', 'Он потопил два флота. Вы — флот маленький.'],
        ['deadpan', 'Wind, please. Thank you.', 'Ветер, пожалуйста. Спасибо.']
      ],
      enemySpell: [
        ['deadpan', '{spell}? I have weathered typhoons.', '«{spell}»? Я переживал тайфуны.'],
        ['rage', 'Sorcery! Fight with spears like honest men!', 'Колдовство! Деритесь копьями, как честные люди!'],
        ['despair', 'Even my helmet antlers felt that.', 'Даже рога на шлеме это почувствовали.']
      ]
    },
    maurya: {
      phaseChess: [
        ['deadpan', 'Chess? Our descendants invent it. Play anyway.', 'Шахматы? Их изобретут потомки. Играйте.'],
        ['gloat', 'A quiet minute. My spies are busy, though.', 'Тихая минута. Зато шпионы заняты.'],
        ['deadpan', 'Book ten, chapter one: begin politely.', 'Книга десятая, глава первая: начинайте вежливо.']
      ],
      phaseBrawl: [
        ['gloat', 'Now we rob them. Legally. I wrote the law.', 'Теперь грабим. Законно. Закон писал я.'],
        ['heroic', 'Brawl! Every enemy has a price. Find it!', 'Свалка! У каждого врага есть цена. Найдите!'],
        ['deadpan', 'Gold, defectors, chaos. My favourite chapter.', 'Золото, перебежчики, хаос. Любимая глава.']
      ],
      phaseMayhem: [
        ['panic', 'Mayhem! It was in the appendix! Nobody reads it!', 'Хаос! Это было в приложении! Его не читают!'],
        ['deadpan', 'The gods have joined. Unbudgeted.', 'Боги вступили в игру. Вне сметы.'],
        ['heroic', 'Let the heavens rage. The plan holds!', 'Пусть небеса бушуют. План в силе!']
      ],
      rankUp: [
        ['gloat', 'Promotion. And a raise. A very small raise.', 'Повышение. И прибавка. Очень маленькая.'],
        ['deadpan', 'Rank up. Entered in the registry. In triplicate.', 'Новый ранг. Внесён в реестр. В трёх копиях.'],
        ['heroic', 'A ratha rises! The empire notices.', 'Ратха растёт! Империя замечает.']
      ],
      legend: [
        ['heroic', 'A mahāratha! The epics have a sequel!', 'Махаратха! У эпоса продолжение!'],
        ['gloat', 'Legend status. His statue is in the budget.', 'Статус легенды. Статуя заложена в смету.'],
        ['deadpan', 'A legend. The enemy\'s spies will want him.', 'Легенда. Вражеские шпионы его захотят.']
      ],
      historic: [
        ['heroic', 'Five kills! Carve his name on a pillar!', 'Пять побед! Высечь его имя на колонне!'],
        ['gloat', 'History will remember him. I remember the cost.', 'История его запомнит. Я помню, сколько стоил.'],
        ['deadpan', 'A hero for the ages. Ashoka will issue an edict.', 'Герой на века. Ашока издаст указ.']
      ],
      promote: [
        ['gloat', 'Footman to officer. Merit pays. So do taxes.', 'Из пехоты в офицеры. Заслуги платят. Налоги тоже.'],
        ['deadpan', 'Chandragupta started small. Look at him now.', 'Чандрагупта начинал с малого. А теперь гляньте.'],
        ['heroic', 'Promoted! Pick your weapon, pick your glory!', 'Повышен! Выбирай оружие, выбирай славу!']
      ],
      promoteQueen: [
        ['heroic', 'Crowned! Asandhimitra has company!', 'Коронован! У Асандхимитры компания!'],
        ['gloat', 'A new queen. Cheaper than a royal wedding.', 'Новый ферзь. Дешевле царской свадьбы.'],
        ['deadpan', 'Queen. Paperwork filed. Try to keep her.', 'Ферзь. Бумаги оформлены. Берегите её.']
      ],
      lootOk: [
        ['gloat', 'Revenue! Book two, on the treasury, approves.', 'Доход! Книга вторая, о казне, одобряет.'],
        ['deadpan', 'Gold collected. Call it a war tax.', 'Золото собрано. Назовём это военным налогом.'],
        ['heroic', 'The treasury grows! So will the army!', 'Казна растёт! И армия вырастет!']
      ],
      lootFail: [
        ['despair', 'No gold. A poor enemy is a bad investment.', 'Ни монеты. Бедный враг — плохое вложение.'],
        ['deadpan', 'He hid it well. Hire him as treasurer.', 'Хорошо спрятал. Нанять бы его казначеем.'],
        ['rage', 'Not even a copper pana? Unacceptable!', 'Даже медной паны нет? Недопустимо!']
      ],
      robbed: [
        ['rage', 'Theft! From ME! I wrote the laws on theft!', 'Кража! У МЕНЯ! Я писал законы о кражах!'],
        ['despair', 'The treasury lighter. My heart heavier.', 'Казна легче. На сердце тяжелее.'],
        ['deadpan', 'Robbed. I\'ll add it to their tax bill.', 'Ограблены. Впишу это в их налоговый счёт.']
      ],
      recruitOk: [
        ['gloat', 'He joined us. Like Rakshasa did. Eventually.', 'Перешёл к нам. Как Ракшаса. В итоге.'],
        ['deadpan', 'Every man has a price. His was reasonable.', 'У каждого есть цена. У него — разумная.'],
        ['heroic', 'Welcome to the empire! Pension included!', 'Добро пожаловать в империю! Пенсия включена!']
      ],
      recruitFail: [
        ['deadpan', 'He refused. Note: raise the offer.', 'Отказался. Пометка: поднять предложение.'],
        ['despair', 'Loyal to the end. How inconvenient.', 'Верен до конца. Как неудобно.'],
        ['rage', 'Rejected MY offer? My offers are famous!', 'Отверг МОЁ предложение? Они знамениты!']
      ],
      turncoat: [
        ['rage', 'One of ours defected! Check his pay records!', 'Наш перебежал! Проверьте его жалованье!'],
        ['deadpan', 'He left. I knew. I let him. Probably.', 'Он ушёл. Я знал. Я позволил. Наверное.'],
        ['despair', 'Their spy recruited my spy\'s friend. Again.', 'Их шпион завербовал друга моего шпиона.']
      ],
      reserveDrop: [
        ['gloat', 'Reserves, bought with their gold. Elegant.', 'Резерв на их же золото. Изящно.'],
        ['heroic', 'Fresh padāti from Pataliputra! Forward!', 'Свежие падати из Паталипутры! Вперёд!'],
        ['deadpan', 'Reinforcements. Exactly on budget. Nearly.', 'Подкрепление. Строго по смете. Почти.']
      ],
      evRain: [
        ['deadpan', 'Monsoon. Every year. Still a surprise.', 'Муссон. Каждый год. И каждый раз сюрприз.'],
        ['despair', 'Rain. The elephants love it. Nobody else.', 'Дождь. Слоны в восторге. Остальные — нет.'],
        ['gloat', 'Varuna sends rain. Let them stand in it.', 'Варуна шлёт дождь. Пусть они в нём постоят.']
      ],
      evStorm: [
        ['panic', 'Indra\'s thunderbolt! Duck! Elephants first!', 'Ваджра Индры! Пригнитесь! Слоны первыми!'],
        ['deadpan', 'Thunder. The gods are filing a complaint.', 'Гром. Боги подают жалобу.'],
        ['heroic', 'Let Indra strike. We stand!', 'Пусть Индра бьёт. Мы стоим!']
      ],
      evQuake: [
        ['panic', 'The earth shakes! Did someone cut the budget?', 'Земля трясётся! Кто-то урезал смету?'],
        ['deadpan', 'Earthquake. Even the ground wants a bribe.', 'Землетрясение. Даже земле нужна взятка.'],
        ['heroic', 'Shaken, not fallen. Like the empire.', 'Потрясены, но не пали. Как и империя.']
      ],
      evGale: [
        ['panic', 'A cyclone! Hold the royal parasols!', 'Циклон! Держите царские зонты!'],
        ['deadpan', 'Strong wind. My spies\' reports flew away.', 'Сильный ветер. Донесения шпионов улетели.'],
        ['gloat', 'Let Vayu blow. He blows on them harder.', 'Пусть Ваю дует. На них — сильнее.']
      ],
      evTsunami: [
        ['panic', 'The Ganges is rising! Onto the elephants!', 'Ганг выходит из берегов! На слонов!'],
        ['deadpan', 'A flood. Kalinga is coastal. I did warn you.', 'Наводнение. Калинга у моря. Я предупреждал.'],
        ['despair', 'Washed away. Like my afternoon plans.', 'Смыло. Как и мои планы на день.']
      ],
      evFog: [
        ['gloat', 'Fog! My spies\' favourite weather!', 'Туман! Любимая погода моих шпионов!'],
        ['deadpan', 'Can\'t see. Good. Neither can their spies.', 'Не видно. Хорошо. Их шпионам тоже.'],
        ['heroic', 'Move unseen. Strike unannounced.', 'Двигайтесь незримо. Бейте внезапно.']
      ],
      spellCast: [
        ['heroic', 'Nāgapāśa! The serpent noose binds you!', 'Нагапаша! Змеиная петля вяжет вас!'],
        ['gloat', 'Bound by serpents. Read the fine print.', 'Связаны змеями. Читайте мелкий шрифт.'],
        ['deadpan', 'Not in the Arthashastra. Works anyway.', 'В Артхашастре этого нет. Но работает.']
      ],
      enemySpell: [
        ['deadpan', '{spell}. Impressive. Who paid for it?', '«{spell}». Впечатляет. Кто платил?'],
        ['rage', 'Magic? That\'s cheating! I would know!', 'Магия? Это жульничество! Уж я-то знаю!'],
        ['despair', 'That was not in my forecast.', 'Этого не было в моём прогнозе.']
      ]
    },
    china: {
      phaseChess: [
        ['deadpan', 'Chess first. I played it in the thatched hut.', 'Сначала шахматы. Играл ещё в соломенной хижине.'],
        ['gloat', 'One minute of calm. The fan barely moves.', 'Минута покоя. Веер едва шевелится.'],
        ['heroic', 'Form the Eight Arrays. Calmly. Beautifully.', 'Стройте Восемь построений. Спокойно. Красиво.']
      ],
      phaseBrawl: [
        ['gloat', 'Stratagem time. All thirty-six of them.', 'Время стратагем. Всех тридцати шести.'],
        ['heroic', 'Brawl! Take their gold, take their men!', 'Свалка! Берите их золото, берите их людей!'],
        ['deadpan', 'The scholarly part is over. Sadly.', 'Учёная часть окончена. К сожалению.']
      ],
      phaseMayhem: [
        ['gloat', 'The heavens move. I may have asked them.', 'Небеса пришли в движение. Может, я попросил.'],
        ['panic', 'Too much weather! I only asked for wind!', 'Слишком много погоды! Я просил только ветер!'],
        ['heroic', 'Heaven, earth and men. All three at war!', 'Небо, земля и люди. Все трое — в бою!']
      ],
      rankUp: [
        ['heroic', 'Promoted! Write it on bamboo!', 'Повышен! Запишите на бамбуке!'],
        ['deadpan', 'Rank up. The stars nodded slightly.', 'Новый ранг. Звёзды слегка кивнули.'],
        ['gloat', 'Growing fast. Like Shu. Briefly.', 'Растёт быстро. Как Шу. Ненадолго.']
      ],
      legend: [
        ['heroic', 'A Tiger General! Guan Yu would raise a cup!', 'Тигр-генерал! Гуань Юй поднял бы чашу!'],
        ['gloat', 'Legend. They\'ll write a novel. Exaggerated.', 'Легенда. Напишут роман. С преувеличениями.'],
        ['deadpan', 'A legend. Now every crossbow aims at him.', 'Легенда. Теперь в него целится каждый арбалет.']
      ],
      historic: [
        ['heroic', 'Five kills! He joins the Five Tigers!', 'Пять побед! В ряды Пяти тигров!'],
        ['gloat', 'History will remember him. And my fan.', 'История запомнит его. И мой веер.'],
        ['deadpan', 'Immortal. Liu Bei will weep. He weeps a lot.', 'Бессмертен. Лю Бэй заплачет. Он часто плачет.']
      ],
      promote: [
        ['gloat', 'A soldier becomes an officer. Merit, not birth.', 'Солдат стал офицером. По заслугам, не по роду.'],
        ['deadpan', 'Liu Bei sold straw sandals. You can be a rook.', 'Лю Бэй продавал сандалии. Ты будешь ладьёй.'],
        ['heroic', 'Horse, scroll or tower. Choose wisely!', 'Конь, свиток или башня. Выбирай мудро!']
      ],
      promoteQueen: [
        ['heroic', 'Crowned! Zhao Yun, you have a rival!', 'Коронован! Чжао Юнь, у тебя соперник!'],
        ['gloat', 'A new queen. The tripod tilts our way.', 'Новый ферзь. Треножник клонится к нам.'],
        ['deadpan', 'Queen. Do not lose her at Changban.', 'Ферзь. Только не потеряйте у Чанбаня.']
      ],
      lootOk: [
        ['gloat', 'Borrowed. Like the hundred thousand arrows.', 'Одолжили. Как сто тысяч стрел.'],
        ['deadpan', 'Gold for the wooden oxen to carry.', 'Золото — деревянным быкам на спину.'],
        ['heroic', 'Spoils for Shu! The Han treasury thanks you!', 'Трофеи для Шу! Казна Хань благодарит!']
      ],
      lootFail: [
        ['despair', 'Empty sleeves. Only scholars have those.', 'Пустые рукава. Такие бывают лишь у учёных.'],
        ['deadpan', 'No gold. Cao Cao must have taxed him first.', 'Пусто. Видно, Цао Цао обобрал его раньше.'],
        ['rage', 'Nothing? My fan is trembling with anger.', 'Ничего? Мой веер дрожит от гнева.']
      ],
      robbed: [
        ['rage', 'They robbed us! Even the straw boats!', 'Нас обокрали! Даже соломенные лодки!'],
        ['deadpan', 'Our gold left. I\'ll borrow it back later.', 'Наше золото ушло. Позже одолжу обратно.'],
        ['despair', 'The treasury of Shu was small already.', 'Казна Шу и так была невелика.']
      ],
      recruitOk: [
        ['gloat', 'He joins Shu! So did Jiang Wei. He was great.', 'Он с нами! Цзян Вэй тоже перешёл. И был хорош.'],
        ['heroic', 'Welcome! The peach garden has room!', 'Добро пожаловать! В персиковом саду есть место!'],
        ['deadpan', 'Won over by words. Cheaper than arrows.', 'Склонён словом. Дешевле стрел.']
      ],
      recruitFail: [
        ['deadpan', 'Refused. I released Meng Huo seven times.', 'Отказался. Мэн Хо я отпускал семь раз.'],
        ['despair', 'My eloquence failed. The fan droops.', 'Красноречие подвело. Веер поник.'],
        ['gloat', 'Fine. We ask again. And again. Seven times.', 'Ладно. Спросим ещё. И ещё. Раз семь.']
      ],
      turncoat: [
        ['rage', 'Defected! Even Wei Yan had the decency to wait!', 'Перебежал! Даже Вэй Янь имел совесть ждать!'],
        ['despair', 'A son of Shu, gone. I\'ll fan away the tears.', 'Сын Шу ушёл. Развею слёзы веером.'],
        ['deadpan', 'He left. I foresaw it. I just didn\'t say.', 'Ушёл. Я это предвидел. Просто не сказал.']
      ],
      reserveDrop: [
        ['heroic', 'Reserves! Straight out of the brocade bag!', 'Резерв! Прямо из парчового мешочка!'],
        ['gloat', 'Fresh troops, paid by the enemy. Elegant.', 'Свежие войска за счёт врага. Изящно.'],
        ['deadpan', 'Hidden reserves. I always keep a bag.', 'Скрытый резерв. У меня всегда есть мешочек.']
      ],
      evRain: [
        ['despair', 'Rain. It drowned my trap for Sima Yi too.', 'Дождь. Он и мою ловушку для Сыма И залил.'],
        ['deadpan', 'Rain. The stars mentioned it. Quietly.', 'Дождь. Звёзды упоминали. Вполголоса.'],
        ['gloat', 'Let them stand in puddles. Strategy is dry.', 'Пусть стоят в лужах. Стратегия — сухая.']
      ],
      evStorm: [
        ['panic', 'Lightning! Lower the halberds!', 'Молния! Алебарды ниже!'],
        ['deadpan', 'Thunder. Heaven is clearing its throat.', 'Гром. Небо прочищает горло.'],
        ['heroic', 'The heavens drum for Shu!', 'Небеса бьют в барабаны за Шу!']
      ],
      evQuake: [
        ['panic', 'The earth moves! The tripod is wobbling!', 'Земля движется! Треножник шатается!'],
        ['deadpan', 'An earthquake. A bad omen. For them, I hope.', 'Землетрясение. Дурной знак. Надеюсь, для них.'],
        ['heroic', 'Shaken, unbroken. Shu stands on mountains.', 'Потрясены, не сломлены. Шу стоит на горах.']
      ],
      evGale: [
        ['gloat', 'An east wind! I ordered one at Red Cliffs.', 'Восточный ветер! Я заказывал его у Красной скалы.'],
        ['panic', 'Too much wind! I asked for a breeze!', 'Слишком много ветра! Я просил ветерок!'],
        ['deadpan', 'Wind. Hold your hats. And your strategists.', 'Ветер. Держите шапки. И стратегов.']
      ],
      evTsunami: [
        ['gloat', 'A flood! Guan Yu drowned seven armies so.', 'Потоп! Так Гуань Юй утопил семь армий.'],
        ['panic', 'Water everywhere! Boats! Where are the boats?', 'Всюду вода! Лодки! Где лодки?'],
        ['deadpan', 'The river visits. It was always rude.', 'Река пришла в гости. Всегда была невежлива.']
      ],
      evFog: [
        ['gloat', 'Fog! Prepare the straw boats!', 'Туман! Готовьте соломенные лодки!'],
        ['deadpan', 'Fog. Cao Cao gave me arrows in such weather.', 'Туман. В такую погоду Цао Цао дарил мне стрелы.'],
        ['heroic', 'Unseen, we advance. A dragon in the clouds.', 'Незримо наступаем. Дракон в облаках.']
      ],
      spellCast: [
        ['heroic', 'Ten bolts a pull! Loose!', 'Десять болтов за раз! Залп!'],
        ['gloat', 'Returning the arrows Cao Cao lent me.', 'Возвращаю стрелы, что одолжил Цао Цао.'],
        ['deadpan', 'My crossbow. My design. Your problem.', 'Мой арбалет. Мой чертёж. Ваша проблема.']
      ],
      enemySpell: [
        ['deadpan', '{spell}? I have thirty-six answers.', '«{spell}»? На это есть стратагема.'],
        ['rage', 'Sorcery! Only I summon weather here!', 'Колдовство! Погоду здесь вызываю только я!'],
        ['despair', 'The stars did not warn me. Rude stars.', 'Звёзды не предупредили. Невоспитанные звёзды.']
      ]
    },
    _default: {
      phaseChess: [
        ['deadpan', 'A calm start, milord. Enjoy it. Briefly.', 'Спокойное начало, милорд. Ненадолго.'],
        ['heroic', 'The chess opening, milord. Think first.', 'Шахматный дебют, милорд. Сначала думаем.']
      ],
      phaseBrawl: [
        ['gloat', 'The brawl begins, milord. Purses out.', 'Началась свалка, милорд. Доставайте кошели.'],
        ['panic', 'Milord, the rules just left the room!', 'Милорд, правила только что вышли из зала!']
      ],
      phaseMayhem: [
        ['panic', 'Milord, the weather has joined the war!', 'Милорд, погода вступила в войну!'],
        ['deadpan', 'Mayhem, milord. As predicted. By nobody.', 'Хаос, милорд. Как и предсказывали. Никто.']
      ],
      rankUp: [
        ['gloat', 'A promotion, milord. Morale rises.', 'Повышение, милорд. Боевой дух растёт.'],
        ['deadpan', 'Rank up, milord. He wants a raise.', 'Новый ранг, милорд. Просит прибавку.']
      ],
      legend: [
        ['heroic', 'A legend, milord! The bards are thrilled.', 'Легенда, милорд! Барды в восторге.'],
        ['deadpan', 'Legend, milord. Now everyone aims at him.', 'Легенда, милорд. Теперь все целятся в него.']
      ],
      historic: [
        ['heroic', 'Five kills, milord! History takes note.', 'Пять побед, милорд! История записывает.'],
        ['gloat', 'A hero of history, milord. A statue?', 'Герой истории, милорд. Статую?']
      ],
      promote: [
        ['heroic', 'A field promotion, milord!', 'Повышение прямо в бою, милорд!'],
        ['deadpan', 'New rank, new armour, same pay, milord.', 'Новый чин, новый доспех, оклад тот же.']
      ],
      promoteQueen: [
        ['heroic', 'A new queen, milord! Long may she reign.', 'Новый ферзь, милорд! Долгих лет.'],
        ['deadpan', 'A queen, milord. Please don\'t lose her.', 'Ферзь, милорд. Пожалуйста, не теряйте.']
      ],
      lootOk: [
        ['gloat', 'Gold, milord! The treasury smiles.', 'Золото, милорд! Казна улыбается.'],
        ['deadpan', 'Looted, milord. Very legal. Probably.', 'Ограблен, милорд. Очень законно. Наверное.']
      ],
      lootFail: [
        ['despair', 'Empty pockets, milord. His, not ours.', 'Пустые карманы, милорд. Его, не наши.'],
        ['deadpan', 'No gold, milord. He spent it on armour.', 'Золота нет, милорд. Всё ушло на доспех.']
      ],
      robbed: [
        ['rage', 'Milord, they robbed us! Rudely!', 'Милорд, нас ограбили! Грубо!'],
        ['despair', 'The treasury is lighter, milord.', 'Казна полегчала, милорд.']
      ],
      recruitOk: [
        ['gloat', 'He\'s ours now, milord. Loyal. For now.', 'Теперь он наш, милорд. Верен. Пока что.'],
        ['heroic', 'A new recruit, milord! From their side!', 'Новобранец, милорд! С их стороны!']
      ],
      recruitFail: [
        ['deadpan', 'He declined, milord. Politely. With a sword.', 'Он отказался, милорд. Вежливо. Мечом.'],
        ['despair', 'No deal, milord. Loyalty is so annoying.', 'Не вышло, милорд. Верность так раздражает.']
      ],
      turncoat: [
        ['rage', 'Milord, one of ours defected!', 'Милорд, наш перебежал к врагу!'],
        ['despair', 'He left us, milord. With his helmet.', 'Он ушёл от нас, милорд. Со шлемом.']
      ],
      reserveDrop: [
        ['heroic', 'Reserves deployed, milord!', 'Резерв введён, милорд!'],
        ['gloat', 'Fresh troops, milord. Paid in their gold.', 'Свежие войска, милорд. На их золото.']
      ],
      evRain: [
        ['deadpan', 'Rain, milord. Mud for everyone.', 'Дождь, милорд. Грязь для всех.'],
        ['despair', 'Milord, the troops are wet and sad.', 'Милорд, войска мокрые и грустные.']
      ],
      evStorm: [
        ['panic', 'Lightning, milord! Lower the banners!', 'Молния, милорд! Опустите знамёна!'],
        ['deadpan', 'Thunder, milord. Loud, as advertised.', 'Гром, милорд. Громкий, как обещали.']
      ],
      evQuake: [
        ['panic', 'Milord, the ground is moving!', 'Милорд, земля движется!'],
        ['deadpan', 'An earthquake, milord. Nobody died. Yet.', 'Землетрясение, милорд. Никто не погиб. Пока.']
      ],
      evGale: [
        ['panic', 'A hurricane, milord! Hold your crown!', 'Ураган, милорд! Держите корону!'],
        ['deadpan', 'Windy, milord. The banners love it.', 'Ветрено, милорд. Знамёна в восторге.']
      ],
      evTsunami: [
        ['panic', 'A great wave, milord! Higher ground!', 'Огромная волна, милорд! Повыше!'],
        ['deadpan', 'The sea has arrived, milord. Uninvited.', 'Море прибыло, милорд. Без приглашения.']
      ],
      evFog: [
        ['deadpan', 'Fog, milord. I can\'t see the enemy.', 'Туман, милорд. Врага не видно.'],
        ['gloat', 'Fog, milord. Perfect for surprises.', 'Туман, милорд. Идеально для сюрпризов.']
      ],
      spellCast: [
        ['heroic', 'The commander\'s spell, milord! Behold!', 'Чары полководца, милорд! Узрите!'],
        ['gloat', 'That will leave a mark, milord.', 'Это оставит след, милорд.']
      ],
      enemySpell: [
        ['panic', 'Milord, they cast {spell}!', 'Милорд, они колдуют: «{spell}»!'],
        ['deadpan', '{spell}, milord. Rude, but impressive.', '«{spell}», милорд. Грубо, но впечатляет.']
      ]
    }
  };

  /** Kings' bubble quips (§12): Ieyasu (tokugawa), Ashoka (maurya), Liu Bei (china), _default for every other King */
  var V3_KING_QUIPS = {
    tokugawa: {
      brawl: ['Enough etiquette. Take their purses.', 'Хватит церемоний. Берите их кошельки.'],
      mayhem: ['When heaven joins the battle, sit tight.', 'Когда небо вступает в бой — не суетись.'],
      rain: ['Rain is patient. So am I.', 'Дождь терпелив. Я тоже.'],
      storm: ['Heaven drums louder than our taiko.', 'Небо бьёт громче наших барабанов.'],
      quake: ['Even the earth bows to the Shogun.', 'Даже земля кланяется сёгуну.'],
      gale: ['A polite wind would ask first.', 'Вежливый ветер спросил бы разрешения.'],
      tsunami: ['Fine. We fight like carp.', 'Что ж. Будем биться, как карпы.'],
      fog: ['Fog at Sekigahara again? I know how this ends.', 'Опять туман у Сэкигахары? Я знаю, чем кончится.'],
      spell: ['Kamikaze! Blow them home!', 'Камикадзе! Сдуть их домой!']
    },
    maurya: {
      brawl: ['Spare them. Rob them, but spare them.', 'Пощадите их. Ограбьте, но пощадите.'],
      mayhem: ['Even the gods want a front seat.', 'Даже боги хотят место в первом ряду.'],
      rain: ['The monsoon is late. The elephants are not.', 'Муссон опоздал. Слоны — нет.'],
      storm: ['I gave up war. The sky didn\'t.', 'Я отрёкся от войны. Небо — нет.'],
      quake: ['Steady, friends. Pillars stand.', 'Спокойно, друзья. Колонны стоят.'],
      gale: ['Somebody hold the parasol!', 'Кто-нибудь, держите зонт!'],
      tsunami: ['The Ganges sends its regards.', 'Ганг передаёт привет.'],
      fog: ['In fog, every elephant is a surprise.', 'В тумане каждый слон — сюрприз.'],
      spell: ['Bind them, Nāgas!', 'Вяжите их, наги!']
    },
    china: {
      brawl: ['Recruit, don\'t kill. Good men are rare.', 'Вербуйте, а не рубите. Хорошие люди редки.'],
      mayhem: ['Heaven, earth and men against us. Splendid.', 'Небо, земля и люди против нас. Чудесно.'],
      rain: ['Rain for the farmers, mud for the enemy.', 'Дождь — крестьянам, грязь — врагу.'],
      storm: ['Thunder! I nearly dropped my chopsticks.', 'Гром! Я чуть не выронил палочки.'],
      quake: ['The mountains of Shu are restless.', 'Горы Шу сегодня неспокойны.'],
      gale: ['Did my strategist borrow the wind again?', 'Мой стратег опять одолжил ветер?'],
      tsunami: ['Rivers decide more battles than generals.', 'Реки решают битвы чаще генералов.'],
      fog: ['Fog! Bring the straw boats, we\'re collecting arrows.', 'Туман! Несите соломенные лодки — соберём стрелы.'],
      spell: ['Ten bolts a pull! Loose!', 'Десять болтов за раз! Залп!']
    },
    _default: {
      brawl: ['Enough chess. Now we fight!', 'Хватит шахмат. Теперь — драка!'],
      mayhem: ['Even the sky has joined the battle!', 'Даже небо вступило в бой!'],
      rain: ['Mud to the knees. Nobody moves.', 'Грязь по колено. Никто не двигается.'],
      storm: ['The sky is angry today.', 'Небо сегодня сердито.'],
      quake: ['The earth bucks like a wild horse!', 'Земля брыкается, как дикий конь!'],
      gale: ['Hold on to your crowns!', 'Держитесь за короны!'],
      tsunami: ['The sea came uninvited.', 'Море пришло без приглашения.'],
      fog: ['I can\'t see my own banner.', 'Не вижу собственного знамени.'],
      spell: ['Your courage fails you!', 'Да оставит вас отвага!']
    }
  };

  function spellOf(army) { return V3_SPELLS[army] || V3_SPELLS._default; }
  function kingLine(army, key) { var k = V3_KING_QUIPS[army] || V3_KING_QUIPS._default; return k[key] || V3_KING_QUIPS._default[key] || null; }
  function histName(army, idx) { var L = V3_HISTORIC[army]; return L && L[idx] ? L[idx] : null; }

  /* V3 §12: the generals' scenarios (pr, max per side per match). Registered at load into BC.generals (data-generals.js
     register3) so V1 / V2 matches never see them; ret 0 = no retort (the V3 quips have no answers). */
  var SCEN3 = {
    phaseChess: { pr: 99, val: 0, brk: true, ret: 0 }, phaseBrawl: { pr: 99, val: 0, brk: true, ret: 0 }, phaseMayhem: { pr: 99, val: 0, brk: true, ret: 0 },
    historic: { pr: 90, val: 1, brk: true, ret: 0 }, promoteQueen: { pr: 85, val: 1, brk: true, ret: 0 },
    recruitOk: { pr: 84, val: 1, brk: true, ret: 0 }, turncoat: { pr: 84, val: -1, brk: true, ret: 0 },
    spellCast: { pr: 80, val: 1, brk: true, ret: 0 }, enemySpell: { pr: 80, val: -1, brk: true, ret: 0 },
    evRain: { pr: 75, val: 0, brk: true, ret: 0 }, evStorm: { pr: 75, val: 0, brk: true, ret: 0 }, evQuake: { pr: 75, val: 0, brk: true, ret: 0 },
    evGale: { pr: 75, val: 0, brk: true, ret: 0 }, evTsunami: { pr: 75, val: 0, brk: true, ret: 0 }, evFog: { pr: 75, val: 0, brk: true, ret: 0 },
    legend: { pr: 72, val: 1, brk: false, ret: 0 }, promote: { pr: 70, val: 1, brk: false, ret: 0 },
    rankUp3: { pr: 66, val: 1, brk: false, ret: 0, max: 4, pool: 'rankUp' },
    reserveDrop: { pr: 65, val: 1, brk: false, ret: 0 },
    lootOk: { pr: 60, val: 1, brk: false, ret: 0, max: 3 }, robbed: { pr: 60, val: -1, brk: false, ret: 0, max: 3 },
    recruitFail: { pr: 55, val: -1, brk: false, ret: 0 }, lootFail: { pr: 40, val: -1, brk: false, ret: 0, max: 2 }
  };
  var EV_SCEN = { rain: 'evRain', storm: 'evStorm', quake: 'evQuake', gale: 'evGale', tsunami: 'evTsunami', fog: 'evFog' };
  function sideOf(state, id) { var b = (state && state.board) || []; for (var i = 0; i < b.length; i++) if (b[i] && b[i].id === id) return b[i].side; return null; }
  /** pure: the V3 scenario tags of one ply for `side` (add(id, extra) from BC.generals.analyse) */
  function analyse3(prev, next, events, side, add) {
    if (!next || !next.m3) return;
    var foe = side === 'p1' ? 'p2' : 'p1';
    (events || []).forEach(function (ev) {
      if (!ev || !ev.t) return;
      if (ev.t === 'm3phase' && (ev.phase === 'brawl' || ev.phase === 'mayhem')) add(ev.phase === 'brawl' ? 'phaseBrawl' : 'phaseMayhem', { m3: true });
      else if (ev.t === 'm3hist' && ev.side === side) add('historic', { m3: true });
      else if (ev.t === 'm3promo' && ev.side === side && ev.cls) add(ev.cls === 'Q' ? 'promoteQueen' : 'promote', { m3: true, cls: ev.cls });
      else if (ev.t === 'm3recruit') {
        if (ev.ok) add(ev.side === side ? 'recruitOk' : 'turncoat', { m3: true });
        else if (ev.side === side) add('recruitFail', { m3: true });
      } else if (ev.t === 'm3rob') {
        if (ev.ok) add(ev.side === side ? 'lootOk' : 'robbed', { m3: true, gold: ev.gold });
        else if (ev.side === side) add('lootFail', { m3: true });
      } else if (ev.t === 'm3spell') {
        var sp = spellOf(ev.army);
        add(ev.side === side ? 'spellCast' : 'enemySpell', { m3: true, spell: { en: sp.short[0], ru: sp.short[1] } });
      } else if (ev.t === 'm3wx' && EV_SCEN[ev.kind]) add(EV_SCEN[ev.kind], { m3: true, kind: ev.kind });
      else if (ev.t === 'm3legend' && sideOf(next, ev.id) === side) add('legend', { m3: true });
      else if (ev.t === 'm3rank' && ev.side === side && ev.rank > 0 && ev.rank < 4 && ev.delta > 0) add('rankUp3', { m3: true, rank: ev.rank });
      else if (ev.t === 'm3drop' && ev.side === side) add('reserveDrop', { m3: true, cls: ev.cls });
    });
    void foe; void prev;
  }
  /** the pools for BC.generals: army → scenario → rows (rankUp3 reads the quips' rankUp rows) */
  function pools3() {
    var out = {};
    Object.keys(V3_QUIPS).forEach(function (a) {
      out[a] = {};
      Object.keys(SCEN3).forEach(function (id) { var src = V3_QUIPS[a][SCEN3[id].pool || id]; if (src) out[a][id] = src; });
    });
    return out;
  }
  var G = BC.generals;
  if (G && typeof G.register3 === 'function') G.register3({ scenarios: SCEN3, pools: pools3(), analyse: analyse3 });

  return { v3: { SPELLS: V3_SPELLS, HISTORIC: V3_HISTORIC, PHASES: V3_PHASES, EVENTS: V3_EVENTS, QUIPS: V3_QUIPS, KING_QUIPS: V3_KING_QUIPS,
    SCEN3: SCEN3, EV_SCEN: EV_SCEN, spellOf: spellOf, kingLine: kingLine, histName: histName, analyse3: analyse3, pools3: pools3 } };
});
