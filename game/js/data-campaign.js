/* TIMURAJI · Battle Chess — campaign data v3: "Quick Missions" (docs/V3.md §7, Appendix B).
 * Namespace BC.campData. Pure data: every player-facing string is {en, ru}. Two chapters × 8 short objective missions on
 * the 8×8 skirmish board. The player is always p1 (bottom, ranks 1–2) and moves first.
 *
 * Mission setup notation (Appendix B §2.2):
 *   p1 / p2: [who, sq, opts?] for a roster person ('tokugawa.K') or a named enemy ('west.ishida'; class and art from
 *            ENEMIES), or ['@unit', cls, sq, opts?] for an unnamed unit (art from UNITS[unit][cls]).
 *   opts: { leader:true, hpBonus:n, runner:'rank1' }.
 *   stars: ['win'] · ['roundsMax',n] · ['lostMax',n] · ['alive',id…] · ['unhurt',id] · ['ko',enemyId] · ['kosMax',n] · ['kosMin',n]
 *   Star 1 is always the goal itself. Losing a mission costs nothing.
 * Judge fixes applied: 1-8 uses tokugawa.P7 at c2 and rewards B1, P4, P6; no forced faces anywhere (hints only);
 * missions have no clock.
 * Campaign-builder balance pass (headless sims, scratch v3/campaign/sim.js; Appendix B says "tune by playtest"):
 *   1-3 14 rounds (★ in 10), no Gifu bishop · 1-4 two Sanada spearmen · 1-7 Shimazu starts e8 with 2 ❤, Toyohisa d7,
 *   one more spearman on g2, ★ in 4 rounds · 1-8 20 rounds, Ukita (met at Fushimi) and two spearmen stay home, Sakon
 *   without the extra ❤, an Eastern archer on f1 · 2-1 16 rounds (★ in 12), a war elephant on g1.
 * V4 round-limit check (docs/V4-combat.md §2.3, tools/missions4.js: Hard AI as p1, 40 seeds, v3 vs v4 clear rate):
 *   1-7 10 → 12, 1-8 20 → 22, 2-7 12 → 14 rounds (each lost > 15 points under v4; no goal text names these numbers).
 *   Capture / king targets hold their ground (BC.campaign.missionAI). ENEMIES get id, cry and voice from BC.data.CRIES in BC.campaign (campaign.js). */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  const CHAPTERS = [
    { id:'ch1', n:1, army:'tokugawa', enemy:'west', map:'japan',
      title:{ en:'Sekigahara 1600', ru:'Сэкигахара, 1600' },
      intro:{ en:'1600. Japan splits in two. Lead Ieyasu\'s Eastern Army, one short mission at a time.',
              ru:'1600 год. Япония раскололась надвое. Веди Восточную армию Иэясу — миссия за миссией.' },
      outro:{ en:'The East wins. In 1603 Ieyasu becomes shogun, and Japan gets 250 years of peace.',
              ru:'Восток победил. В 1603 году Иэясу стал сёгуном, и Япония получила 250 лет мира.' } },
    { id:'ch2', n:2, army:'maurya', enemy:'various', map:'india',
      title:{ en:'Road to Kalinga', ru:'Путь к Калинге' },
      intro:{ en:'Three generations of the Maurya: a founder, a "slayer of foes", and Ashoka, who will regret his greatest victory.',
              ru:'Три поколения Маурьев: основатель, «сокрушитель врагов» и Ашока, который пожалеет о своей величайшей победе.' },
      outro:{ en:'"Conquest by dhamma is the best conquest," Ashoka carved in stone. His words are still read today.',
              ru:'«Лучшая победа — победа дхаммой», — высек Ашока на камне. Его слова читают и сегодня.' } }
  ];

  /* chapter-map pins (Appendix B, last paragraph) */
  const PLACES = {
    iga:      { name:{ en:'Iga Ueno', ru:'Ига-Уэно' }, lat:34.7686, lon:136.1300 },
    fushimi:  { name:{ en:'Fushimi Castle', ru:'Замок Фусими' }, lat:34.9401, lon:135.7836 },
    gifu:     { name:{ en:'Gifu Castle', ru:'Замок Гифу' }, lat:35.4339, lon:136.7819 },
    numata:   { name:{ en:'Numata Castle', ru:'Замок Нумата' }, lat:36.6467, lon:139.0437 },
    seki:     { name:{ en:'Sekigahara', ru:'Сэкигахара' }, lat:35.3690, lon:136.4630 },
    matsuo:   { name:{ en:'Mount Matsuo', ru:'Гора Мацуо' }, lat:35.3524, lon:136.4622 },
    patali:   { name:{ en:'Pataliputra', ru:'Паталипутра' }, lat:25.5958, lon:85.1846 },
    kandahar: { name:{ en:'Kandahar', ru:'Кандагар' }, lat:31.6133, lon:65.7101 },
    taxila:   { name:{ en:'Taxila', ru:'Таксила' }, lat:33.7463, lon:72.8397 },
    dhauli:   { name:{ en:'Dhauli · Tosali', ru:'Даули · Тосали' }, lat:20.1922, lon:85.8394 }
  };

  /* the opposing side's army id per mission: labels the enemy banner (FACTIONS) and voices (audio by id prefix) */
  const FACTIONS = {
    west:    { name:{ en:'Western Army', ru:'Армия Запада' } },
    raiders: { name:{ en:'Raiders', ru:'Разбойники' } },
    nanda:   { name:{ en:'Nanda Kingdom', ru:'Магадха' } },
    drill:   { name:{ en:'Drill yard', ru:'Учебный плац' } },
    taxila:  { name:{ en:'Taxila', ru:'Таксила' } },
    susima:  { name:{ en:'Susima\'s men', ru:'Люди Сусимы' } },
    kalinga: { name:{ en:'Kalinga', ru:'Калинга' } }
  };

  const MISSIONS = [
  // ======================================================== CHAPTER 1 · SEKIGAHARA 1600
  { id:'1-1', ch:1, kind:'reach', ai:'rookie', rounds:12, icon:'flag', enemy:'raiders', place:'iga',
    target:{ who:'tokugawa.K', sq:['d8','e8','f8'] },
    title:{ en:'Escape through Iga', ru:'Бегство через Игу' },
    goal:{ en:'Bring Ieyasu to a flag square.', ru:'Доведи Иэясу до клетки с флагом.' },
    chip:{ en:'Ieyasu to the flag', ru:'Иэясу — к флагу' },
    intro:{ en:'1582. Nobunaga is dead, and Ieyasu is far from home. Hanzō knows the mountain paths.',
            ru:'1582 год. Нобунага убит, Иэясу далеко от дома. Хандзо знает горные тропы.' },
    history:{ en:'After Nobunaga\'s death at Honnō-ji in 1582, Ieyasu fled home from near Sakai across the Iga mountains, guided by Hattori Hanzō and local men.',
              ru:'После гибели Нобунаги в Хонно-дзи в 1582 году Иэясу бежал домой от Сакаи через горы Иги; путь ему указывали Хаттори Хандзо и местные люди.' },
    hint:{ en:'Tap Ieyasu, then a glowing square.', ru:'Нажми Иэясу, потом светящуюся клетку.' },
    p1:[ ['tokugawa.K','e1'], ['tokugawa.B2','c1'], ['@iga','P','d2'], ['@iga','P','e2'], ['@iga','P','f2'] ],
    p2:[ ['@raider','P','b6'], ['@raider','P','d6'], ['@raider','P','f5'], ['@raider','P','h6'], ['@raider','N','g8'] ],
    stars:[ ['win'], ['roundsMax',9], ['lostMax',0] ], reward:{ cards:['tokugawa.K','tokugawa.B2'] } },

  { id:'1-2', ch:1, kind:'survive', ai:'rookie', rounds:8, icon:'hourglass', enemy:'west', place:'fushimi', protect:['tokugawa.R1'],
    title:{ en:'Hold Fushimi', ru:'Удержать Фусими' },
    goal:{ en:'Keep Torii standing for 8 rounds.', ru:'Продержись 8 ходов — Тории должен устоять.' },
    chip:{ en:'Keep Torii alive', ru:'Сбереги Тории' },
    intro:{ en:'Summer 1600. Torii stays behind so Ieyasu can march. Every round you hold is a gift of time.',
            ru:'Лето 1600 года. Тории остаётся, чтобы Иэясу успел уйти. Каждый удержанный ход — подарок времени.' },
    history:{ en:'Torii held Fushimi for about 11 days against some 40,000 men and died when it fell in September 1600. History: he did not survive. In the game, he can.',
              ru:'Тории держал Фусими около 11 дней против примерно 40 000 воинов и погиб, когда замок пал в сентябре 1600 года. В истории он не выжил. В игре — может.' },
    hint:{ en:'Survive! The counter shows rounds left.', ru:'Продержись! Счётчик показывает, сколько ходов осталось.' },
    p1:[ ['tokugawa.R1','d1'], ['@fushimiArcher','B','c1'], ['@fushimiArcher','B','f1'],
         ['@garrison','P','b3'], ['@garrison','P','c3'], ['@garrison','P','d3'], ['@garrison','P','e3'], ['@garrison','P','f3'], ['@garrison','P','g3'] ],
    p2:[ ['west.ukita','d8',{leader:true}], ['@westRider','N','b8'], ['@westRider','N','g8'],
         ['@westSpear','P','a6'], ['@westSpear','P','c6'], ['@westSpear','P','e6'], ['@westSpear','P','g6'] ],
    stars:[ ['win'], ['unhurt','tokugawa.R1'], ['lostMax',2] ], reward:{ cards:['tokugawa.R1'] } },

  { id:'1-3', ch:1, kind:'capture', ai:'rookie', rounds:14, icon:'target', enemy:'west', place:'gifu', target:{ who:'west.hidenobu' },
    title:{ en:'Gifu in a Day', ru:'Гифу за один день' },
    goal:{ en:'Knock out Oda Hidenobu.', ru:'Выбей Оду Хидэнобу.' },
    chip:{ en:'Knock out Hidenobu', ru:'Выбей Хидэнобу' },
    intro:{ en:'Gifu Castle sits on a mountain. Its lord is Nobunaga\'s grandson. Fukushima and Ikeda race to the top.',
            ru:'Замок Гифу стоит на горе. Его хозяин — внук Нобунаги. Фукусима и Икэда наперегонки рвутся наверх.' },
    history:{ en:'In late September 1600 the Eastern vanguard took Gifu Castle in a single day. Oda Hidenobu surrendered, was spared, and became a monk.',
              ru:'В конце сентября 1600 года авангард Востока взял замок Гифу за один день. Ода Хидэнобу сдался, был пощажён и стал монахом.' },
    hint:{ en:'The red ring marks your target.', ru:'Красное кольцо — твоя цель.' },
    p1:[ ['tokugawa.P1','d2'], ['tokugawa.P7','e2'], ['@eastSpear','P','c2'], ['@eastSpear','P','f2'],
         ['@eastRider','N','b1'], ['@eastRider','N','g1'], ['@eastArcher','B','c1'] ],
    p2:[ ['west.hidenobu','e8',{leader:true}], ['@gifuGuard','P','d6'], ['@gifuGuard','P','e6'], ['@gifuGuard','P','f6'],
         ['@gifuGuard','N','g8'] ],
    stars:[ ['win'], ['roundsMax',10], ['alive','tokugawa.P1','tokugawa.P7'] ], reward:{ cards:['tokugawa.P1','tokugawa.P7'] } },

  { id:'1-4', ch:1, kind:'hold', ai:'veteran', rounds:8, icon:'gate', enemy:'west', place:'numata', squares:['d1','e1'],
    title:{ en:'The Gate of Numata', ru:'Ворота Нуматы' },
    goal:{ en:'No enemy on the gate squares for 8 rounds.', ru:'Не пускай врагов на ворота 8 ходов.' },
    chip:{ en:'Guard the gate', ru:'Охраняй ворота' },
    intro:{ en:'Grandpa Sanada is at the gate and wants in. Komatsuhime says no.',
            ru:'Дедушка Санада стоит у ворот и хочет войти. Комацу-химэ говорит «нет».' },
    history:{ en:'In 1600 Komatsuhime refused to open Numata Castle to Sanada Masayuki. No battle was fought: her "no" was enough.',
              ru:'В 1600 году Комацу-химэ не открыла замок Нумата Санаде Масаюки. Битвы не было: её «нет» хватило.' },
    hint:{ en:'Enemies must not stand on the gate.', ru:'Враги не должны встать на ворота.' },
    p1:[ ['tokugawa.Q','d2'], ['@numataGuard','R','a1'], ['@numataGuard','R','h1'],
         ['@numataGuard','P','c3'], ['@numataGuard','P','d3'], ['@numataGuard','P','e3'], ['@numataGuard','P','f3'] ],
    p2:[ ['west.masayuki','d8',{leader:true}], ['west.yukimura','g8'], ['@sanadaArcher','B','c8'],
         ['@sanadaSpear','P','b6'], ['@sanadaSpear','P','d6'] ],
    stars:[ ['win'], ['unhurt','tokugawa.Q'], ['ko','west.yukimura'] ], reward:{ cards:['tokugawa.Q'] } },

  { id:'1-5', ch:1, kind:'reach', ai:'veteran', rounds:8, icon:'flag', enemy:'west', place:'seki', target:{ who:'tokugawa.N1', sq:['e6'] },
    title:{ en:'First into the Fog', ru:'Первым в туман' },
    goal:{ en:'Ride Ii Naomasa to the flag square.', ru:'Доведи Ии Наомасу до клетки с флагом.' },
    chip:{ en:'Ii Naomasa to the flag', ru:'Ии Наомаса — к флагу' },
    intro:{ en:'Dawn, 21 October 1600. Thick fog. Ii wants the first strike, before anyone else.',
            ru:'Рассвет, 21 октября 1600 года. Густой туман. Ии хочет ударить первым, раньше всех.' },
    history:{ en:'In the morning fog, Ii Naomasa and young Matsudaira Tadayoshi slipped ahead of Fukushima\'s vanguard and opened the battle.',
              ru:'В утреннем тумане Ии Наомаса и юный Мацудайра Тадаёси обогнали авангард Фукусимы и начали битву.' },
    hint:{ en:'A rider jumps in an L. Plan the jumps to the flag.', ru:'Всадник прыгает буквой «Г». Рассчитай прыжки до флага.' },
    p1:[ ['tokugawa.N1','d1'], ['tokugawa.P2','e2'], ['@eastSpear','P','c2'], ['@eastSpear','P','f2'], ['@eastArcher','B','f1'] ],
    p2:[ ['@ukitaSpear','R','e8'], ['@ukitaArcher','B','c8'], ['@ukitaSpear','P','b6'], ['@ukitaSpear','P','d7'], ['@ukitaSpear','P','f7'], ['@ukitaSpear','P','g6'] ],
    stars:[ ['win'], ['roundsMax',5], ['alive','tokugawa.P2'] ], reward:{ cards:['tokugawa.N1','tokugawa.P2'] } },

  { id:'1-6', ch:1, kind:'survive', ai:'veteran', rounds:8, icon:'shield', enemy:'west', place:'matsuo', protect:['tokugawa.P8'], altWin:{ ko:'west.otani' },
    title:{ en:'Noon on Mount Matsuo', ru:'Полдень на горе Мацуо' },
    goal:{ en:'Keep Kobayakawa alive for 8 rounds, or knock out Ōtani.', ru:'Сбереги Кобаякаву 8 ходов или выбей Отани.' },
    chip:{ en:'Save Kobayakawa or K.O. Ōtani', ru:'Спаси Кобаякаву или выбей Отани' },
    intro:{ en:'Noon. Kobayakawa has finally switched sides. Ōtani saw it coming and charges at him.',
            ru:'Полдень. Кобаякава наконец перешёл на другую сторону. Отани это предвидел и бросился на него.' },
    history:{ en:'Around noon Kobayakawa\'s army attacked Ōtani Yoshitsugu\'s flank. Ōtani held at first, then more lords switched, and the Western army broke.',
              ru:'Около полудня армия Кобаякавы ударила во фланг Отани Ёсицугу. Отани сначала устоял, но перешли и другие князья, и армия Запада дрогнула.' },
    p1:[ ['tokugawa.P8','h4'], ['@kobaSpear','P','g3'], ['@kobaSpear','P','h3'], ['tokugawa.P5','e2'], ['@eastSpear','P','d2'],
         ['tokugawa.N2','g1'], ['@eastArcher','B','c1'] ],
    p2:[ ['west.otani','c8',{leader:true}], ['@otaniRider','N','b8'], ['@otaniRider','N','f8'], ['@otaniArcher','B','d8'],
         ['@otaniSpear','P','b6'], ['@otaniSpear','P','c6'], ['@otaniSpear','P','d6'] ],
    stars:[ ['win'], ['alive','tokugawa.P5'], ['ko','west.otani'] ], reward:{ cards:['tokugawa.P8','tokugawa.P5','tokugawa.N2'] } },

  { id:'1-7', ch:1, kind:'stop', ai:'veteran', rounds:12, icon:'hand', enemy:'west', place:'seki', target:{ who:'west.yoshihiro', escape:'rank1' },
    title:{ en:'The Shimazu Breakout', ru:'Прорыв Симадзу' },
    goal:{ en:'Knock out Shimazu before he reaches your back row.', ru:'Выбей Симадзу, пока он не дошёл до твоего последнего ряда.' },
    chip:{ en:'Stop Shimazu', ru:'Останови Симадзу' },
    intro:{ en:'The West is beaten, but old Shimazu won\'t run away. He runs straight through you.',
            ru:'Запад разбит, но старый Симадзу не бежит назад. Он бежит прямо сквозь тебя.' },
    history:{ en:'Shimazu Yoshihiro broke through the Eastern army and escaped home. His nephew Toyohisa died covering him; Ii Naomasa was shot in the chase. History: he escaped. Can you change it?',
              ru:'Симадзу Ёсихиро прорвался сквозь Восточную армию и ушёл домой. Племянник Тоёхиса погиб, прикрывая его; Ии Наомаса был ранен в погоне. В истории он ушёл. А у тебя?' },
    hint:{ en:'Shimazu runs for your back row!', ru:'Симадзу бежит к твоему последнему ряду!' },
    p1:[ ['tokugawa.N1','b1'], ['tokugawa.N2','g1'], ['tokugawa.P2','d2'], ['@eastSpear','P','c2'], ['@eastSpear','P','e2'], ['@eastSpear','P','f2'], ['@eastSpear','P','g2'], ['@eastArcher','B','c1'] ],
    p2:[ ['west.yoshihiro','e8',{leader:true, runner:'rank1'}], ['west.toyohisa','d7'],
         ['@shimazuSpear','P','d6'], ['@shimazuSpear','P','e6'], ['@shimazuSpear','P','f6'] ],
    stars:[ ['win'], ['alive','tokugawa.N1'], ['roundsMax',4] ], reward:{ cards:[] } },

  { id:'1-8', ch:1, kind:'king', ai:'veteran', rounds:22, icon:'crown', enemy:'west', place:'seki', target:{ who:'west.ishida' },
    title:{ en:'Ishida\'s Last Stand', ru:'Последний бой Исиды' },
    goal:{ en:'Knock out Ishida Mitsunari. Keep Ieyasu safe.', ru:'Выбей Исиду Мицунари. Береги Иэясу.' },
    chip:{ en:'Knock out Ishida', ru:'Выбей Исиду' },
    intro:{ en:'The final push. Shima Sakon guards Ishida\'s hill. End the war today.',
            ru:'Последний натиск. Сима Сакон стережёт холм Исиды. Закончи войну сегодня.' },
    history:{ en:'Ishida fled the field, was caught days later, and was executed in Kyoto in November 1600 with Konishi Yukinaga.',
              ru:'Исида бежал с поля боя, через несколько дней был схвачен и в ноябре 1600 года казнён в Киото вместе с Кониси Юкинагой.' },
    p1:[ ['tokugawa.K','e1'], ['tokugawa.N1','b1'], ['tokugawa.N2','g1'], ['tokugawa.B1','c1'],
         ['tokugawa.P1','b2'], ['tokugawa.P7','c2'], ['tokugawa.P4','d2'], ['tokugawa.P5','e2'], ['tokugawa.P6','f2'], ['@eastArcher','B','f1'] ],
    p2:[ ['west.ishida','e8'], ['west.sakon','d8'], ['west.konishi','c8'],
         ['@westSpear','P','d7'], ['@westSpear','P','e7'], ['@westSpear','P','f7'] ],
    stars:[ ['win'], ['lostMax',3], ['ko','west.sakon'] ], reward:{ cards:['tokugawa.B1','tokugawa.P4','tokugawa.P6'], chapter:'ch1' } },

  // ======================================================== CHAPTER 2 · ROAD TO KALINGA
  { id:'2-1', ch:2, kind:'king', ai:'rookie', rounds:16, icon:'crown', enemy:'nanda', place:'patali', target:{ who:'nanda.dhana' },
    title:{ en:'Chanakya\'s Vow', ru:'Клятва Чанакьи' },
    goal:{ en:'Knock out the Nanda king.', ru:'Выбей царя Нанда.' },
    chip:{ en:'Knock out Dhana Nanda', ru:'Выбей Дхана Нанду' },
    intro:{ en:'c. 322 BCE. A young leader and his sharp-tongued teacher march on the richest king in India.',
            ru:'Ок. 322 года до н. э. Юный вождь и его острый на язык учитель идут на богатейшего царя Индии.' },
    history:{ en:'Around 322 BCE Chandragupta overthrew the Nanda dynasty of Magadha. Tradition says Chanakya guided him; the details are legend.',
              ru:'Около 322 года до н. э. Чандрагупта сверг династию Нанда в Магадхе. Предание говорит, что его вёл Чанакья; подробности — легенда.' },
    p1:[ ['maurya.N1','b1'], ['maurya.B1','c1'], ['@mauryaArcher','B','f1'], ['@mauryaElephant','N','g1'],
         ['@mauryaSpear','P','b2'], ['@mauryaSpear','P','c2'], ['@mauryaSpear','P','d2'], ['@mauryaSpear','P','e2'], ['@mauryaSpear','P','f2'] ],
    p2:[ ['nanda.dhana','e8'], ['@nandaGuard','N','g8'],
         ['@nandaGuard','P','c7'], ['@nandaGuard','P','d7'], ['@nandaGuard','P','e7'], ['@nandaGuard','P','f7'] ],
    stars:[ ['win'], ['alive','maurya.B1'], ['roundsMax',12] ], reward:{ cards:['maurya.N1','maurya.B1'] } },

  { id:'2-2', ch:2, kind:'reach', ai:'rookie', rounds:8, icon:'flag', enemy:'drill', place:'kandahar', target:{ who:'maurya.N1', sq:['f8','g8','h8'] },
    title:{ en:'The Treaty Elephants', ru:'Слоны по договору' },
    goal:{ en:'Walk the elephant to a flag square.', ru:'Проведи слона до клетки с флагом.' },
    chip:{ en:'Elephant to the flag', ru:'Слона — к флагу' },
    intro:{ en:'Drill day! 500 elephants are promised to King Seleucus. Show the drill spearmen yours can\'t be stopped.',
            ru:'Учебный день! Царю Селевку обещано 500 слонов. Покажи учебным копейщикам, что твоего не остановить.' },
    history:{ en:'Around 303 BCE Chandragupta made peace with Seleucus I and gave him 500 war elephants (Strabo). Many think they fought at Ipsus in 301 BCE.',
              ru:'Около 303 года до н. э. Чандрагупта заключил мир с Селевком I и отдал ему 500 боевых слонов (Страбон). Многие считают, что они сражались при Ипсе в 301 году до н. э.' },
    p1:[ ['maurya.N1','b1'], ['maurya.R1','a1'] ],
    p2:[ ['@drill','R','h8'], ['@drill','P','c5'], ['@drill','P','d6'], ['@drill','P','e5'], ['@drill','P','f6'], ['@drill','P','g6'] ],
    stars:[ ['win'], ['roundsMax',5], ['unhurt','maurya.N1'] ], reward:{ cards:['maurya.R1'] } },

  { id:'2-3', ch:2, kind:'mercy', ai:'rookie', rounds:12, icon:'lotus', enemy:'taxila', place:'taxila', target:{ who:'maurya.K', sq:['d8','e8'] },
    title:{ en:'Taxila Opens Its Gates', ru:'Таксила открывает ворота' },
    goal:{ en:'Bring Prince Ashoka to the city gate. Fight as little as you can.', ru:'Доведи царевича Ашоку до ворот. Сражайся как можно меньше.' },
    chip:{ en:'Ashoka to the gate', ru:'Ашоку — к воротам' },
    intro:{ en:'Taxila has risen in revolt. Young Ashoka is sent to calm it, with an army that has no weapons, as the legend says.',
            ru:'Таксила восстала. Юного Ашоку посылают её усмирить — по легенде, с войском без оружия.' },
    history:{ en:'Buddhist legend says Bindusara sent Ashoka to Taxila; the people met him, saying they were angry with bad ministers, not the king.',
              ru:'Буддийская легенда говорит: Биндусара послал Ашоку в Таксилу, и жители вышли к нему, сказав, что сердиты на дурных министров, а не на царя.' },
    hint:{ en:'Fewer K.O.s, more stars.', ru:'Меньше нокаутов — больше звёзд.' },
    p1:[ ['maurya.K','e1'], ['@mauryaArcher','B','c1'], ['@mauryaElephant','N','g1'],
         ['@mauryaSpear','P','d2'], ['@mauryaSpear','P','e2'], ['@mauryaSpear','P','f2'] ],
    p2:[ ['@taxila','N','b8'], ['@taxila','P','b6'], ['@taxila','P','c5'], ['@taxila','P','d6'], ['@taxila','P','f6'], ['@taxila','P','g5'] ],
    stars:[ ['win'], ['unhurt','maurya.K'], ['kosMax',1] ], reward:{ cards:['maurya.K','maurya.N2'] } },

  { id:'2-4', ch:2, kind:'capture', ai:'veteran', rounds:12, icon:'target', enemy:'susima', place:'patali', target:{ who:'legend.susima' },
    title:{ en:'The Gates of Pataliputra', ru:'Ворота Паталипутры' },
    goal:{ en:'Knock out Prince Susima.', ru:'Выбей царевича Сусиму.' },
    chip:{ en:'Knock out Susima', ru:'Выбей Сусиму' },
    intro:{ en:'The old king is dead. Two brothers, one throne. Radhagupta has a plan.',
            ru:'Старый царь умер. Два брата, один трон. У Радхагупты есть план.' },
    history:{ en:'In the Aśokāvadāna, Ashoka wins the throne from his elder half-brother Susima with minister Radhagupta\'s help. Historians cannot confirm the details.',
              ru:'В «Ашокавадане» Ашока отнимает трон у старшего сводного брата Сусимы с помощью министра Радхагупты. Подробности историки подтвердить не могут.' },
    p1:[ ['maurya.K','e1'], ['maurya.B2','c1'], ['@mauryaElephant','N','b1'], ['@mauryaElephant','N','g1'],
         ['@mauryaSpear','P','c2'], ['@mauryaSpear','P','d2'], ['@mauryaSpear','P','e2'], ['@mauryaSpear','P','f2'] ],
    p2:[ ['legend.susima','d8',{leader:true, hpBonus:1}], ['@susimaGuard','B','c8'], ['@susimaGuard','N','g8'],
         ['@susimaGuard','P','c6'], ['@susimaGuard','P','d6'], ['@susimaGuard','P','e6'] ],
    stars:[ ['win'], ['alive','maurya.B2'], ['lostMax',1] ], reward:{ cards:['maurya.B2'] } },

  { id:'2-5', ch:2, kind:'hold', ai:'veteran', rounds:8, icon:'gate', enemy:'kalinga', place:'dhauli', squares:['c1','d1','e1','f1'],
    title:{ en:'Kalinga\'s Elephants', ru:'Слоны Калинги' },
    goal:{ en:'Keep the elephants out of your camp for 8 rounds.', ru:'8 ходов не пускай слонов в свой лагерь.' },
    chip:{ en:'Guard the camp', ru:'Охраняй лагерь' },
    intro:{ en:'c. 261 BCE. Kalinga refuses to bow, and it has elephants too. Hold the camp.',
            ru:'Ок. 261 года до н. э. Калинга не склоняется — и у неё тоже есть слоны. Удержи лагерь.' },
    history:{ en:'Greek writers, drawing on Megasthenes, said Kalinga\'s king kept hundreds of war elephants. Ashoka invaded about eight years into his reign.',
              ru:'Греческие авторы со слов Мегасфена писали, что царь Калинги держал сотни боевых слонов. Ашока вторгся туда примерно на восьмом году правления.' },
    p1:[ ['@mauryaElephant','N','b1'], ['@mauryaElephant','N','g1'], ['@mauryaArcher','B','c2'], ['@mauryaArcher','B','f2'],
         ['@mauryaSpear','P','b3'], ['@mauryaSpear','P','c3'], ['@mauryaSpear','P','d3'], ['@mauryaSpear','P','e3'], ['@mauryaSpear','P','f3'], ['@mauryaSpear','P','g3'] ],
    p2:[ ['@kalingaElephant','N','b8',{hpBonus:1}], ['@kalingaElephant','N','d8',{hpBonus:1}], ['@kalingaElephant','N','f8',{hpBonus:1}],
         ['@kalingaSpear','P','b6'], ['@kalingaSpear','P','d6'], ['@kalingaSpear','P','f6'], ['@kalingaSpear','P','h6'] ],
    stars:[ ['win'], ['lostMax',3], ['kosMin',3] ], reward:{ cards:[] } },

  { id:'2-6', ch:2, kind:'survive', ai:'veteran', rounds:8, icon:'hourglass', enemy:'kalinga', place:'dhauli', protect:['maurya.K'],
    title:{ en:'Dhauli Hill', ru:'Холм Даули' },
    goal:{ en:'Keep Ashoka safe for 8 rounds.', ru:'Сбереги Ашоку 8 ходов.' },
    chip:{ en:'Keep Ashoka safe', ru:'Сбереги Ашоку' },
    intro:{ en:'Kalinga strikes back, hard. Nobody expected them to fight like this.',
            ru:'Калинга наносит ответный удар, и сильный. Никто не ждал, что они будут так биться.' },
    history:{ en:'Kalinga resisted fiercely. Ashoka\'s edicts were later carved on a rock at Dhauli, near the old Kalinga city of Tosali.',
              ru:'Калинга сопротивлялась отчаянно. Позже эдикты Ашоки высекли на скале в Даули, рядом со старым городом Калинги — Тосали.' },
    p1:[ ['maurya.K','e1'], ['maurya.B2','d1'], ['@mauryaArcher','B','c1'], ['@mauryaElephant','N','g1'],
         ['@mauryaSpear','P','c2'], ['@mauryaSpear','P','d2'], ['@mauryaSpear','P','e2'], ['@mauryaSpear','P','f2'] ],
    p2:[ ['@kalingaElephant','N','b8'], ['@kalingaElephant','N','g8'], ['@kalingaArcher','B','c8'], ['@kalingaArcher','B','f8'],
         ['@kalingaSpear','P','a6'], ['@kalingaSpear','P','c6'], ['@kalingaSpear','P','e6'], ['@kalingaSpear','P','g6'], ['@kalingaSpear','P','h6'] ],
    stars:[ ['win'], ['unhurt','maurya.K'], ['lostMax',2] ], reward:{ cards:[] } },

  { id:'2-7', ch:2, kind:'capture', ai:'veteran', rounds:14, icon:'target', enemy:'kalinga', place:'dhauli', target:{ who:'kalinga.commander' },
    title:{ en:'The Walls of Tosali', ru:'Стены Тосали' },
    goal:{ en:'Knock out Kalinga\'s commander.', ru:'Выбей полководца Калинги.' },
    chip:{ en:'Knock out the commander', ru:'Выбей полководца' },
    intro:{ en:'The last Kalinga army stands before its city. Its commander has no name in history, but plenty of courage.',
            ru:'Последнее войско Калинги стоит перед своим городом. У его полководца нет имени в истории — зато храбрости хватает.' },
    history:{ en:'Ashoka\'s Rock Edict XIII gives the war\'s numbers but names no Kalinga leader. Their names are lost.',
              ru:'XIII наскальный эдикт Ашоки называет числа войны, но ни одного вождя Калинги. Их имена утеряны.' },
    p1:[ ['maurya.K','e1'], ['maurya.B2','c1'], ['@mauryaGuard','R','a1'], ['@mauryaGuard','R','h1'], ['@mauryaElephant','N','b1'], ['@mauryaElephant','N','g1'], ['@mauryaArcher','B','f1'],
         ['@mauryaSpear','P','b2'], ['@mauryaSpear','P','c2'], ['@mauryaSpear','P','d2'], ['@mauryaSpear','P','e2'], ['@mauryaSpear','P','f2'], ['@mauryaSpear','P','g2'] ],
    p2:[ ['kalinga.commander','e8',{leader:true, hpBonus:1}], ['@kalingaElephant','N','b8',{hpBonus:1}], ['@kalingaElephant','N','g8',{hpBonus:1}],
         ['@kalingaArcher','B','c8'], ['@kalingaArcher','B','f8'],
         ['@kalingaSpear','P','b6'], ['@kalingaSpear','P','c6'], ['@kalingaSpear','P','d6'], ['@kalingaSpear','P','e6'], ['@kalingaSpear','P','f6'], ['@kalingaSpear','P','g6'] ],
    stars:[ ['win'], ['lostMax',3], ['roundsMax',9] ], reward:{ cards:[] } },

  { id:'2-8', ch:2, kind:'mercy', ai:'rookie', rounds:12, icon:'lotus', enemy:'kalinga', place:'dhauli', target:{ who:'maurya.K', sq:['d8','e8'] },
    title:{ en:'After the Battle', ru:'После битвы' },
    goal:{ en:'Walk Ashoka to the city. Knock out as few as you can.', ru:'Проведи Ашоку в город. Выбей как можно меньше врагов.' },
    chip:{ en:'Ashoka to the city', ru:'Ашоку — в город' },
    intro:{ en:'Kalinga has fallen. Ashoka walks across the field and sees what victory cost.',
            ru:'Калинга пала. Ашока идёт по полю и видит, чего стоила победа.' },
    history:{ en:'Rock Edict XIII: 150,000 deported, 100,000 killed, many more dead. Ashoka wrote of deep sorrow and said conquest by dhamma is the best conquest.',
              ru:'XIII наскальный эдикт: 150 000 угнаны, 100 000 убиты, ещё больше погибли. Ашока написал о глубокой скорби и назвал лучшей победой победу дхаммой.' },
    p1:[ ['maurya.K','e1'], ['maurya.B2','d1'], ['@mauryaElephant','N','g1'],
         ['@mauryaSpear','P','c2'], ['@mauryaSpear','P','d2'], ['@mauryaSpear','P','e2'], ['@mauryaSpear','P','f2'] ],
    p2:[ ['@kalingaArcher','B','c8'], ['@kalingaSpear','P','b6'], ['@kalingaSpear','P','d6'], ['@kalingaSpear','P','e6'], ['@kalingaSpear','P','g6'] ],
    stars:[ ['win'], ['kosMax',3], ['kosMax',1] ], reward:{ cards:['maurya.Q'], chapter:'ch2' } }
  ];

  /* every named opponent is a real person (or a legend / an unnamed real commander, marked by src) */
  const ENEMIES = {
    'west.ukita':    { cls:'Q', art:'jp-kabuto-warlord', src:'record', place:'seki', name:{ en:'Ukita Hideie', ru:'Укита Хидэиэ' }, title:{ en:'Commander of the West', ru:'Полководец Запада' }, dates:{ en:'1572–1655', ru:'1572–1655' },
                       note:{ en:'One of the five regents Hideyoshi left behind. He led the largest Western army at Sekigahara and was later exiled to the island of Hachijō, where he lived to old age.',
                              ru:'Один из пяти регентов, оставленных Хидэёси. Вёл самую большую армию Запада при Сэкигахаре; позже был сослан на остров Хатидзё и дожил там до старости.' },
                       // content (BUILD3): his own fact and pins; the derived ones were mission 1-2's Torii line and a "Hold Fushimi" pin label
                       fact:{ en:'In 1600 he commanded the Western siege of Fushimi. After Sekigahara he hid with the Shimazu in Satsuma, surrendered in 1603 and spent about fifty years in exile on Hachijō.',
                              ru:'В 1600 году он командовал осадой Фусими. После Сэкигахары скрывался у Симадзу в Сацуме, в 1603 году сдался и около пятидесяти лет прожил в ссылке на Хатидзё.' },
                       places:[ ['Sekigahara','Сэкигахара',35.3690,136.4630,'Led the West\'s largest army','Вёл самую большую армию Запада'],
                                ['Hachijō-jima','Остров Хатидзё',33.1095,139.7915,'His island of exile','Остров его ссылки'] ] },
    'west.hidenobu': { cls:'R', art:'jp-ieyasu-alt', src:'record', place:'gifu', name:{ en:'Oda Hidenobu', ru:'Ода Хидэнобу' }, title:{ en:'Nobunaga\'s Grandson', ru:'Внук Нобунаги' }, dates:{ en:'1580–1605', ru:'1580–1605' },
                       note:{ en:'Lord of Gifu Castle. When the Eastern army took it in one day in 1600, he surrendered, was spared, and became a monk.',
                              ru:'Хозяин замка Гифу. Когда в 1600 году Восток взял замок за один день, он сдался, был пощажён и стал монахом.' } },
    'west.masayuki': { cls:'R', art:'jp-fortress-general', src:'record', place:'numata', name:{ en:'Sanada Masayuki', ru:'Санада Масаюки' }, title:{ en:'The Old Fox', ru:'Старый лис' }, dates:{ en:'1547–1611', ru:'1547–1611' },
                       note:{ en:'A crafty mountain lord who joined the West. At Ueda he held up the army of Ieyasu\'s son Hidetada, who then arrived too late for Sekigahara.',
                              ru:'Хитрый горный князь, вставший на сторону Запада. У Уэды он задержал армию Хидэтады, сына Иэясу, и тот опоздал к Сэкигахаре.' } },
    'west.yukimura': { cls:'N', art:'jp-rider', src:'record', place:'numata', name:{ en:'Sanada Yukimura', ru:'Санада Юкимура' }, title:{ en:'Crimson Rider', ru:'Алый всадник' }, dates:{ en:'1567–1615', ru:'1567–1615' },
                       note:{ en:'Masayuki\'s son, properly named Nobushige. Fifteen years later he became the hero of the Osaka campaign and died there in 1615.',
                              ru:'Сын Масаюки, настоящее имя — Нобусигэ. Через пятнадцать лет он стал героем Осакской кампании и погиб там в 1615 году.' } },
    'west.otani':    { cls:'R', art:'jp-dark-samurai', src:'record', place:'matsuo', name:{ en:'Ōtani Yoshitsugu', ru:'Отани Ёсицугу' }, title:{ en:'The Loyal Friend', ru:'Верный друг' }, dates:{ en:'died 1600', ru:'ум. 1600' },
                       note:{ en:'Ishida\'s friend, gravely ill, carried into battle in a palanquin. He held off Kobayakawa at first, then took his own life when his line broke.',
                              ru:'Друг Исиды, тяжело больной, его несли в бой в паланкине. Сначала он сдержал Кобаякаву, а когда строй рухнул, покончил с собой.' } },
    'west.yoshihiro':{ cls:'N', art:'jp-cavalry-shingen', src:'record', place:'seki', name:{ en:'Shimazu Yoshihiro', ru:'Симадзу Ёсихиро' }, title:{ en:'The Devil Shimazu', ru:'Дьявол Симадзу' }, dates:{ en:'1535–1619', ru:'1535–1619' },
                       note:{ en:'A veteran lord from Satsuma in the far south. At 65 he broke straight through the Eastern army and got home alive.',
                              ru:'Старый князь из Сацумы на крайнем юге. В 65 лет он прорвался прямо сквозь Восточную армию и вернулся домой живым.' } },
    'west.toyohisa': { cls:'R', art:'jp-young-samurai', src:'record', place:'seki', name:{ en:'Shimazu Toyohisa', ru:'Симадзу Тоёхиса' }, title:{ en:'The Rearguard', ru:'Арьергард' }, dates:{ en:'1570–1600', ru:'1570–1600' },
                       note:{ en:'Yoshihiro\'s nephew. He died covering his uncle\'s escape from Sekigahara.',
                              ru:'Племянник Ёсихиро. Погиб, прикрывая отход дяди от Сэкигахары.' } },
    'west.ishida':   { cls:'K', art:'jp-king', src:'record', place:'seki', name:{ en:'Ishida Mitsunari', ru:'Исида Мицунари' }, title:{ en:'Leader of the West', ru:'Вождь Запада' }, dates:{ en:'1560–1600', ru:'1560–1600' },
                       note:{ en:'A brilliant administrator loyal to Hideyoshi\'s young son. He raised the Western army, lost at Sekigahara, and was executed in Kyoto.',
                              ru:'Блестящий управленец, верный юному сыну Хидэёси. Собрал армию Запада, проиграл при Сэкигахаре и был казнён в Киото.' } },
    'west.sakon':    { cls:'R', art:'jp-dark-samurai', src:'chronicle', place:'seki', name:{ en:'Shima Sakon', ru:'Сима Сакон' }, title:{ en:'Ishida\'s Right Hand', ru:'Правая рука Исиды' }, dates:{ en:'died 1600?', ru:'ум. 1600?' },
                       note:{ en:'Ishida\'s famous chief retainer. Most accounts say he fell at Sekigahara fighting Kuroda\'s men; legends say he escaped.',
                              ru:'Знаменитый главный вассал Исиды. По большинству рассказов, пал при Сэкигахаре в бою с людьми Куроды; легенды говорят, что он спасся.' } },
    'west.konishi':  { cls:'B', art:'jp-archer', src:'record', place:'seki', name:{ en:'Konishi Yukinaga', ru:'Кониси Юкинага' }, title:{ en:'The Christian Lord', ru:'Князь-христианин' }, dates:{ en:'died 1600', ru:'ум. 1600' },
                       note:{ en:'A merchant\'s son who became a general and a Christian lord. Captured after Sekigahara, he was executed with Ishida.',
                              ru:'Сын купца, ставший полководцем и князем-христианином. Схвачен после Сэкигахары и казнён вместе с Исидой.' } },
    'nanda.dhana':   { cls:'K', art:'in-bhairav', src:'legend', place:'patali', name:{ en:'Dhana Nanda', ru:'Дхана Нанда' }, title:{ en:'The Richest King', ru:'Богатейший царь' }, dates:{ en:'4th c. BCE', ru:'IV в. до н. э.' },
                       note:{ en:'The last Nanda king of Magadha in Indian tradition, famous for his wealth. Chandragupta overthrew him around 322 BCE.',
                              ru:'По индийской традиции — последний царь Нанда в Магадхе, знаменитый богатством. Чандрагупта сверг его около 322 года до н. э.' } },
    'legend.susima': { cls:'R', art:'in-bhairav', src:'legend', place:'patali', name:{ en:'Susima', ru:'Сусима' }, title:{ en:'The Elder Brother', ru:'Старший брат' }, dates:{ en:'3rd c. BCE', ru:'III в. до н. э.' },
                       note:{ en:'Ashoka\'s elder half-brother in Buddhist legend, Bindusara\'s favourite heir. The legends say he lost the fight for the throne.',
                              ru:'Старший сводный брат Ашоки в буддийской легенде, любимый наследник Биндусары. По легендам, проиграл борьбу за трон.' } },
    'kalinga.commander': { cls:'R', art:'in-mace-warrior', src:'record', place:'dhauli', name:{ en:'Kalinga\'s Commander', ru:'Полководец Калинги' }, title:{ en:'Name Lost to History', ru:'Имя утеряно' }, dates:{ en:'c. 261 BCE', ru:'ок. 261 до н. э.' },
                       note:{ en:'Ashoka\'s edict tells us how many fought and died for Kalinga, but not a single name. This piece stands for all of them.',
                              ru:'Эдикт Ашоки говорит, сколько людей сражались и погибли за Калингу, но не называет ни одного имени. Эта фигура — за всех них.' } }
  };

  /* unnamed soldiers: board caption "<name> · <class>"; history card: "History does not record these soldiers' names." */
  const UNITS = {
    iga:            { name:{ en:'Iga guides', ru:'Проводники из Иги' },        P:'jp-ashigaru' },
    raider:         { name:{ en:'Mountain raiders', ru:'Горные разбойники' },  P:'jp-ashigaru', N:'jp-dark-samurai' },
    garrison:       { name:{ en:'Fushimi garrison', ru:'Гарнизон Фусими' },    P:'jp-ashigaru' },
    fushimiArcher:  { name:{ en:'Fushimi archers', ru:'Лучники Фусими' },      B:'jp-archer' },
    eastSpear:      { name:{ en:'Eastern spearmen', ru:'Копейщики Востока' },  P:'jp-ashigaru' },
    eastRider:      { name:{ en:'Eastern riders', ru:'Всадники Востока' },     N:'jp-rider' },
    eastArcher:     { name:{ en:'Eastern archers', ru:'Лучники Востока' },     B:'jp-archer' },
    westSpear:      { name:{ en:'Western spearmen', ru:'Копейщики Запада' },   P:'jp-ashigaru' },
    westRider:      { name:{ en:'Western riders', ru:'Всадники Запада' },      N:'jp-rider' },
    gifuGuard:      { name:{ en:'Gifu guards', ru:'Стража Гифу' },             P:'jp-ashigaru', B:'jp-archer', N:'jp-rider' },
    numataGuard:    { name:{ en:'Numata guards', ru:'Стража Нуматы' },         P:'jp-ashigaru', R:'jp-fortress-general' },
    sanadaSpear:    { name:{ en:'Sanada spearmen', ru:'Копейщики Санада' },    P:'jp-ashigaru' },
    sanadaArcher:   { name:{ en:'Sanada archers', ru:'Лучники Санада' },       B:'jp-archer' },
    ukitaSpear:     { name:{ en:'Ukita\'s men', ru:'Воины Укиты' },            P:'jp-ashigaru', R:'jp-dark-samurai' },
    ukitaArcher:    { name:{ en:'Ukita\'s archers', ru:'Лучники Укиты' },      B:'jp-archer' },
    kobaSpear:      { name:{ en:'Kobayakawa\'s men', ru:'Воины Кобаякавы' },   P:'jp-young-samurai' },
    otaniSpear:     { name:{ en:'Ōtani\'s men', ru:'Воины Отани' },            P:'jp-ashigaru' },
    otaniRider:     { name:{ en:'Ōtani\'s riders', ru:'Всадники Отани' },      N:'jp-rider' },
    otaniArcher:    { name:{ en:'Ōtani\'s archers', ru:'Лучники Отани' },      B:'jp-archer' },
    shimazuSpear:   { name:{ en:'Shimazu men', ru:'Воины Симадзу' },           P:'jp-ashigaru' },
    mauryaSpear:    { name:{ en:'Maurya spearmen', ru:'Копейщики Маурьев' },   P:'in-warrior' },
    mauryaArcher:   { name:{ en:'Maurya archers', ru:'Лучники Маурьев' },      B:'in-archer' },
    mauryaElephant: { name:{ en:'Maurya war elephant', ru:'Боевой слон Маурьев' }, N:'in-elephant-rider' },
    mauryaGuard:    { name:{ en:'Palace guard', ru:'Дворцовая стража' },       R:'in-brute' },
    nandaGuard:     { name:{ en:'Nanda guards', ru:'Стража Нанда' },           P:'in-mace-warrior', N:'in-elephant-rider' },
    drill:          { name:{ en:'Drill spearmen', ru:'Учебные копейщики' },    P:'in-warrior', R:'in-brute' },
    taxila:         { name:{ en:'Taxila militia', ru:'Ополчение Таксилы' },    P:'in-warrior', N:'in-elephant-rider' },
    susimaGuard:    { name:{ en:'Susima\'s guards', ru:'Стража Сусимы' },      P:'in-mace-warrior', B:'in-archer', N:'in-elephant-rider' },
    kalingaSpear:   { name:{ en:'Kalinga spearmen', ru:'Копейщики Калинги' },  P:'in-mace-warrior' },
    kalingaElephant:{ name:{ en:'Kalinga elephants', ru:'Слоны Калинги' },     N:'in-elephant-rider' },
    kalingaArcher:  { name:{ en:'Kalinga archers', ru:'Лучники Калинги' },     B:'in-archer' }
  };
  /* shared lines for unnamed soldiers (character card, history board) */
  const UNIT_TEXT = {
    title:{ en:'Unnamed soldiers', ru:'Безымянные воины' },
    note:{ en:'History does not record these soldiers\' names.', ru:'История не сохранила имён этих воинов.' }
  };

  return { campData: { VERSION: 3, CHAPTERS, MISSIONS, ENEMIES, UNITS, UNIT_TEXT, FACTIONS, PLACES } };
});
