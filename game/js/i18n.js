/* TIMURAJI · Battle Chess — i18n.js (BC.t, BC.tx, BC.lang, BC.i18n)
 * REDESIGN §9. English and Russian. Loaded right after util.js. No DOM is required: window, document, navigator and
 * localStorage are touched only behind typeof checks, so the file loads in Node for tests.
 *
 *   BC.t(key, vars?, fallback?) → string   DICT[lang][key] → DICT.en[key] → fallback → key; "{name}" filled from vars
 *   BC.tx(obj, vars?)            → string   obj[lang] || obj.en || '' for data strings {en, ru}; a plain string passes through
 *   BC.lang                       'en'|'ru' (read-only getter on window.BC; in Node use BC.i18n.lang())
 *   BC.setLang(l)                 same as BC.i18n.setLang
 *   BC.i18n = { lang(), setLang(l), extend(dict), has(key), keys(), on(fn) → off(), LANGS, DICT }
 * setLang persists the raw string to localStorage 'bc1.lang' (try/catch), sets <html lang>, and dispatches
 * 'bc:lang' on document and 'langchange' on window, both with detail {lang}. It never reloads the page.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.BC = root.BC || {};
    Object.keys(api).forEach(function (k) { root.BC[k] = api[k]; });
    try { Object.defineProperty(root.BC, 'lang', { get: function () { return api.i18n.lang(); }, enumerable: true, configurable: true }); }
    catch (e) { root.BC.lang = api.i18n.lang(); }
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const KEY = 'bc1.lang', LANGS = ['en', 'ru'];

  // ------------------------------------------------------------------ dictionary (REDESIGN §9.5 + cards, classes, armies)
  const DICT = { en: {}, ru: {} };
  /** rows: [key, en, ru] */
  function rows(list) { list.forEach(function (r) { DICT.en[r[0]] = r[1]; DICT.ru[r[0]] = r[2]; }); }
  rows([
    // buttons
    ['btn.play', 'PLAY', 'ИГРАТЬ'],
    ['btn.continue', 'CONTINUE', 'ПРОДОЛЖИТЬ'],
    ['btn.fight', 'FIGHT!', 'В БОЙ!'],
    ['btn.resume', 'RESUME', 'ПРОДОЛЖИТЬ'],
    ['btn.playAgain', 'PLAY AGAIN', 'ЕЩЁ РАЗ'],
    ['btn.home', 'HOME', 'В МЕНЮ'],
    ['btn.skip', 'Skip', 'Пропустить'],
    ['btn.close', 'Close', 'Закрыть'],
    ['btn.back', 'Back', 'Назад'],
    ['lang.en', 'EN', 'EN'],
    ['lang.ru', 'RU', 'RU'],
    // hub
    ['hub.campaign', 'Campaign', 'Кампания'],
    ['hub.army', 'Army', 'Армия'],
    ['hub.mode', '{board} · {opp}', '{board} · {opp}'],
    ['hub.saved', 'Round {n} · vs {opp}', 'Раунд {n} · {opp}'],
    ['a11y.sound', 'Sound', 'Звук'],
    ['a11y.settings', 'Settings', 'Настройки'],
    ['a11y.pause', 'Pause', 'Пауза'],
    ['a11y.prevArmy', 'Previous army', 'Предыдущая армия'],
    ['a11y.nextArmy', 'Next army', 'Следующая армия'],
    // play sheet
    ['opp.easy', 'Easy', 'Лёгкий'],
    ['opp.normal', 'Normal', 'Обычный'],
    ['opp.hard', 'Hard', 'Сложный'],
    ['opp.friend', 'vs Friend', 'С другом'],
    ['board.8', '8×8', '8×8'],
    ['board.6', '6×6 Blitz', '6×6 Блиц'],
    ['play.opponent', 'Opponent', 'Соперник'],
    ['play.board', 'Board', 'Поле'],
    ['play.army', 'Army', 'Армия'],
    // armies and classes
    ['army.tokugawa', 'Tokugawa', 'Токугава'],
    ['army.maurya', 'Maurya', 'Маурья'],
    ['army.random', 'Random', 'Случайная'],
    ['army.tokugawa.full', 'Tokugawa Shogunate', 'Сёгунат Токугава'],
    ['army.maurya.full', 'Maurya Empire', 'Империя Маурьев'],
    ['army.title', 'ARMY', 'АРМИЯ'],
    ['cls.P', 'Pawn', 'Пешка'],
    ['cls.N', 'Knight', 'Конь'],
    ['cls.B', 'Bishop', 'Слон'],
    ['cls.R', 'Rook', 'Ладья'],
    ['cls.Q', 'Queen', 'Ферзь'],
    ['cls.K', 'King', 'Король'],
    // how to win
    ['howto.title', 'HOW TO WIN', 'КАК ПОБЕДИТЬ'],
    ['howto.r1', 'Troops move like chess pieces', 'Бойцы ходят как шахматные фигуры'],
    ['howto.r2', 'Tap an enemy to attack. Roll 7+ to hit', 'Нажми на врага — атака! Нужно 7+'],
    ['howto.r3', 'Defeat the King, or get 10 👑', 'Победи короля — или набери 10 👑'],
    ['howto.r3b', 'Defeat the King, or get 7 👑', 'Победи короля — или набери 7 👑'],
    ['howto.more', 'How to play', 'Как играть'],
    ['howto.c1.t', 'Moves', 'Ходы'],
    ['howto.c1.b', 'Troops move like chess pieces. A pawn on the far row becomes a Queen.', 'Бойцы ходят как шахматные фигуры. Пешка на последнем ряду становится ферзём.'],
    ['howto.c2.t', 'The Scale', 'Шкала'],
    ['howto.c2.b', 'MISS: nothing. CLASH: both lose 1 ❤. HIT: they lose ⚔ hearts. CRIT: instant K.O.', 'МИМО: ничего. РАЗМЕН: оба теряют 1 ❤. УДАР: враг получает ⚔ урона. КРИТ: сразу K.O.'],
    ['howto.c3.t', 'Bonuses', 'Бонусы'],
    ['howto.c3.b', 'Each ★ adds 5%. The % on an enemy already counts everything.', 'Каждая ★ даёт +5%. Процент над врагом уже учитывает всё.'],
    ['howto.c4.t', 'Crowns', 'Короны'],
    ['howto.c4.b', 'Defeat troops to earn 👑. First to the target wins.', 'Побеждай бойцов — получай 👑. Кто первым наберёт цель, тот и победил.'],
    ['howto.c5.t', 'Stars', 'Звёзды'],
    ['howto.c5.b', 'A K.O. earns a ★. At ★★★ a troop becomes a Legend: +1 ❤.', 'За K.O. — ★. С ★★★ боец становится легендой: +1 ❤.'],
    ['howto.c6.t', 'King\'s Armour', 'Броня короля'],
    ['howto.c6.b', 'An unhurt King can\'t be K.O.\'d in one blow.', 'Невредимого короля нельзя победить одним ударом.'],
    ['howto.c7.t', 'Cards', 'Карты'],
    ['howto.c7.b', '+1 Spirit each turn. One card per turn, before you act.', '+1 духа каждый ход. Одна карта за ход — сыграй её до действия.'],
    // match
    ['match.yourTurn', 'YOUR TURN', 'ТВОЙ ХОД'],
    ['match.you', 'You', 'Ты'],
    ['match.thinking', 'Thinking…', 'Думает…'],
    ['match.turnsLeft', '{n} turns left · most 👑 wins', 'Осталось ходов: {n} · больше 👑 — победа'],
    ['match.needSpirit', 'Need {n} Spirit', 'Нужно духа: {n}'],
    ['match.spirit', 'Spirit', 'Дух'],
    ['match.captain', 'Captain', 'Капитан'],
    ['hint.details', 'Tap again for details', 'Нажми ещё раз — подробнее'],
    // cinematic
    ['fx.miss', 'MISS', 'МИМО'],
    ['fx.clash', 'CLASH!', 'РАЗМЕН!'],
    ['fx.hit', 'HIT!', 'УДАР!'],
    ['fx.crit', 'CRIT!', 'КРИТ!'],
    ['fx.ko', 'K.O.!', 'K.O.!'],
    ['fx.armour', 'ARMOUR!', 'БРОНЯ!'],
    ['fx.hitChance', 'HIT {p}%', 'УДАР {p}%'],
    ['fx.need', 'Roll {n}+ to hit', 'Нужно {n}+ для удара'],
    ['fx.duel', 'KINGS\' DUEL', 'ДУЭЛЬ КОРОЛЕЙ'],
    ['fx.victory', 'VICTORY', 'ПОБЕДА'],
    ['fx.defeat', 'DEFEAT', 'ПОРАЖЕНИЕ'],
    ['fx.success', 'SUCCESS!', 'УСПЕХ!'],
    ['fx.failed', 'FAILED', 'ПРОВАЛ'],
    ['zone.miss', 'MISS', 'МИМО'],
    ['zone.clash', 'CLASH', 'РАЗМЕН'],
    ['zone.hit', 'HIT', 'УДАР'],
    ['chip.star', '★ +{p}%', '★ +{p}%'],
    ['chip.aim', 'Aim +{p}%', 'Меткость +{p}%'],
    ['chip.guard', 'Guard −{p}%', 'Защита −{p}%'],
    ['chip.level', 'Lv {s}{p}%', 'Ур. {s}{p}%'],
    ['chip.card', '{name} {s}{p}%', '{name} {s}{p}%'],
    // character card
    ['char.health', 'Health', 'Здоровье'],
    ['char.damage', 'Damage', 'Урон'],
    ['char.aim', 'Aim', 'Меткость'],
    ['char.guard', 'Guard', 'Защита'],
    ['char.armour', 'Armour', 'Броня'],
    ['char.armourText', 'Can\'t be K.O.\'d in one blow while unhurt', 'Пока цел, его нельзя победить одним ударом'],
    ['char.armourBroken', 'Armour broken', 'Броня разбита'],
    ['char.movesAs', 'Moves as', 'Ходит как'],
    ['char.legend', 'Legend', 'Легенда'],
    ['char.thisMatch', 'This match: {n} K.O.', 'В этом бою: {n} K.O.'],
    ['char.career', 'Career: {b} battles · {k} K.O.', 'Карьера: боёв {b} · K.O. {k}'],
    ['rank.recruit', 'Recruit', 'Новобранец'],
    ['rank.veteran', 'Veteran', 'Ветеран'],
    ['rank.hero', 'Hero', 'Герой'],
    ['rank.legend', 'Legend', 'Легенда'],
    // results
    ['res.victory', 'VICTORY!', 'ПОБЕДА!'],
    ['res.defeat', 'DEFEAT', 'ПОРАЖЕНИЕ'],
    ['res.mvp', 'MVP', 'MVP'],
    ['res.king', 'The King has fallen', 'Король пал'],
    ['res.crowns', '{n} crowns reached', 'Набрано корон: {n}'],
    ['res.limit', 'Most crowns at the limit', 'Больше корон к концу боя'],
    ['res.duel', 'Won the Kings\' Duel', 'Победа в дуэли королей'],
    ['res.duelLost', 'Lost the Kings\' Duel', 'Поражение в дуэли королей'],
    ['res.surrender', 'Surrendered', 'Капитуляция'],
    ['res.rankUp', '{name} → {rank}!', '{name} → {rank}!'],
    ['res.tryEasy', 'Try Easy?', 'Сыграть полегче?'],
    ['res.cardsNew', 'NEW! Battle Cards', 'НОВОЕ! Боевые карты'],
    ['res.cardsLine', 'Spend Spirit to boost attacks', 'Трать дух на усиление атак'],
    // pause and settings
    ['pause.title', 'PAUSED', 'ПАУЗА'],
    ['pause.howto', 'HOW TO PLAY', 'КАК ИГРАТЬ'],
    ['pause.sound', 'SOUND', 'ЗВУК'],
    ['pause.surrender', 'SURRENDER', 'СДАТЬСЯ'],
    ['pause.sure', 'Sure?', 'Точно?'],
    ['set.title', 'SETTINGS', 'НАСТРОЙКИ'],
    ['set.volume', 'Sound volume', 'Громкость'],
    ['set.vibration', 'Vibration', 'Вибрация'],
    ['set.speed', 'Battle speed', 'Скорость боя'],
    ['set.speedNormal', 'Normal', 'Обычная'],
    ['set.speedFast', 'Fast', 'Быстрая'],
    ['set.language', 'Language', 'Язык'],
    ['set.reducedMotion', 'Reduced motion', 'Меньше анимации'],
    ['set.reset', 'Hold to reset progress', 'Удерживай для сброса'],
    ['set.resetDone', 'Progress reset', 'Прогресс сброшен'],
    ['set.on', 'On', 'Вкл'],
    ['set.off', 'Off', 'Выкл'],
    // guided first match
    ['guide.tapTroop', 'Tap your troop', 'Выбери бойца'],
    ['guide.move', 'Move', 'Ходи сюда'],
    ['guide.attack', 'Tap to attack!', 'Атакуй!'],
    ['guide.goal', 'Get {n} 👑 or beat the King', 'Набери {n} 👑 или победи короля'],
    // cards
    ['cardKind.boost', 'Boost', 'Усиление'],
    ['cardKind.instant', 'Instant', 'Мгновенно'],
    ['cardKind.pick', 'Pick a troop', 'Выбери бойца'],
    // ui extras (moved here from ui-app.js)
    ['match.koToWin', '{have}/{need} K.O. to win', 'K.O.: {have}/{need} до победы'],
    ['match.tapToSkip', 'Tap to skip', 'Нажми, чтобы пропустить'],
    ['match.cardBoost', 'Now attack!', 'Теперь атакуй!'],
    ['match.cardPicked', 'Pick a troop', 'Выбери бойца'],
    ['match.turnFlash', '{army}!', '{army}!'],
    ['char.level', 'Lv {n}', 'Ур. {n}'],
    ['obj.leader', 'Defeat {name} or half their army', 'Победи: {name} или половину войска'],
    ['obj.courier', 'Catch {name} in {n} rounds', 'Поймай: {name} · раундов: {n}'],
    ['obj.escort', 'Keep {name} alive', 'Сбереги: {name}'],
    ['res.reasonLeader', 'The leader has fallen', 'Вожак пал'],
    ['res.reasonRout', 'The army broke', 'Войско бежало'],
    ['a11y.board', 'Board', 'Доска'],
    ['a11y.language', 'Language', 'Язык'],
    ['toast.soundOn', 'Sound on', 'Звук включён'],
    ['toast.soundOff', 'Sound off', 'Звук выключен'],
    ['toast.oldSave', 'Old saved game cleared', 'Старое сохранение удалено']
  ]);
  // REDESIGN §2.3: the 16 v2 deck cards (+ Naginata Slice, the named balance swap): card.<id>.name / card.<id>.fx
  const CARDS = [
    ['katanaStrike', 'Katana Strike', 'Удар катаны', '+10% to hit', '+10% к удару'],
    ['kachidoki', 'Kachidoki', 'Катидоки', 'K.O.: +2 Spirit', 'K.O.: +2 духа'],
    ['samuraiHit', 'Samurai Hit', 'Удар самурая', 'Hit: +1 ❤ damage', 'Удар: +1 ❤ урона'],
    ['minamotoStrike', 'Minamoto Strike', 'Клинок Минамото', 'Ignores their Guard', 'Игнорирует защиту'],
    ['sekigaharaFog', 'Sekigahara Fog', 'Туман Сэкигахары', 'Enemy −10% this turn', 'Враг −10% на ход'],
    ['nagashinoStakes', 'Nagashino Stakes', 'Колья Нагасино', 'Enemy riders −20%', 'Всадники врага −20%'],
    ['hatamotoGuard', 'Hatamoto Guard', 'Гвардия хатамото', 'King −10% to be hit', 'Удар по королю −10%'],
    ['fushimiLastStand', 'Last Stand', 'Последний бой', 'Survives one K.O.', 'Переживёт один K.O.'],
    ['naginataSlice', 'Naginata Slice', 'Взмах нагинаты', '+5%; clash hurts only them', '+5%; размен ранит только врага'],
    ['chandashokaRage', 'Ashoka\'s Rage', 'Ярость Ашоки', '+15%; no K.O. hurts you', '+15%; без K.O. ранит тебя'],
    ['lionCapital', 'Lion Banner', 'Львиное знамя', '+5%; K.O.: +1 ★', '+5%; K.O.: +1 ★'],
    ['garudaKick', 'Garuda Kick', 'Когти Гаруды', '+5%; riders +1 ❤ dmg', '+5%; всадник: +1 ❤ урона'],
    ['kaliKill', 'Kali Kill', 'Гнев Кали', 'Hit = instant K.O.', 'Удар = мгновенный K.O.'],
    ['striBodyguard', 'Strī Guard', 'Женская стража', 'King −10%, heal 1 ❤', 'Удар по королю −10%, +1 ❤'],
    ['kautilyaSpies', 'Kautilya\'s Spies', 'Шпионы Каутильи', 'Cancel enemy spells', 'Отменяет чары врага'],
    ['dhammaShield', 'Dhamma Shield', 'Щит дхаммы', 'Troop −15% to be hit', 'Удар по бойцу −15%'],
    ['gurusBlessing', 'Guru\'s Blessing', 'Благословение гуру', 'Heal 2 ❤', 'Лечит 2 ❤']
  ];
  CARDS.forEach(function (c) {
    DICT.en['card.' + c[0] + '.name'] = c[1]; DICT.ru['card.' + c[0] + '.name'] = c[2];
    DICT.en['card.' + c[0] + '.fx'] = c[3]; DICT.ru['card.' + c[0] + '.fx'] = c[4];
  });

  // ===== campaign (owned by campaign agent): camp.* keys, REDESIGN §10.7 / campaign.md §10.2 =====
  rows([
    ['camp.title', 'Campaign', 'Кампания'],
    ['camp.road', 'Road', 'Путь'],
    ['camp.squad', 'Squad', 'Отряд'],
    ['camp.play', 'PLAY', 'ИГРАТЬ'],
    ['camp.fight', 'FIGHT!', 'В БОЙ!'],
    ['camp.replay', 'REPLAY · +{g}', 'ЕЩЁ РАЗ · +{g}'],
    ['camp.tryAgain', 'TRY AGAIN', 'ЕЩЁ РАЗ'],
    ['camp.continue', 'CONTINUE', 'ДАЛЕЕ'],
    ['camp.start', 'START', 'ВПЕРЁД'],
    ['camp.go', 'GO', 'ВПЕРЁД'],
    ['camp.victory', 'VICTORY!', 'ПОБЕДА!'],
    ['camp.defeat', 'DEFEAT', 'ПОРАЖЕНИЕ'],
    ['camp.nothingLost', 'Nothing lost. Try again?', 'Ничего не потеряно. Ещё раз?'],
    ['camp.gold', 'Gold', 'Золото'],
    ['camp.wanted', 'Wanted', 'Розыск'],
    ['camp.medals', 'Medals', 'Медали'],
    ['camp.lineWin', 'Victory', 'Победа'],
    ['camp.lineMedals', 'New medals', 'Новые медали'],
    ['camp.lineBounty', 'Bounty', 'Награда'],
    ['camp.hunterChip', 'Bounty hunters +{n}!', 'Охотники за головами +{n}!'],
    ['camp.hunterCard', 'Bounty hunter · +25 gold', 'Охотник за головами · +25 золота'],
    ['camp.joinsOnWin', 'JOINS ON WIN', 'ВСТУПИТ ПРИ ПОБЕДЕ'],
    ['camp.joined', 'JOINED!', 'В ОТРЯДЕ!'],
    ['camp.joinedSquad', 'JOINED YOUR SQUAD!', 'ВСТУПАЕТ В ОТРЯД!'],
    ['camp.joinsAfterBoss', '{name} joins after the boss', '{name} присоединится после босса'],
    ['camp.afterBoss', 'after the boss', 'после босса'],
    ['camp.onBench', 'On the bench — swap in Squad', 'В запасе — поменяй в Отряде'],
    ['camp.lockedNode', 'Clear the glowing node first', 'Сначала пройди светящийся узел'],
    ['camp.sure', 'Sure thing', 'Наверняка'],
    ['camp.roll', 'Roll', 'Бросок'],
    ['camp.need', 'need {n}+', 'нужно {n}+'],
    ['camp.needPct', 'need {n}+ · {p}%', 'нужно {n}+ · {p}%'],
    ['camp.success', 'SUCCESS!', 'УСПЕХ!'],
    ['camp.failed', 'FAILED', 'ПРОВАЛ'],
    ['camp.needGold', 'Need {n}', 'Нужно {n}'],
    ['camp.upgrade', 'UPGRADE · {n}', 'УЛУЧШИТЬ · {n}'],
    ['camp.maxNow', 'Max for now · Ch {c} unlocks Lv {l}', 'Пока максимум · Гл. {c} откроет ур. {l}'],
    ['camp.maxed', 'MAX LEVEL', 'МАКС. УРОВЕНЬ'],
    ['camp.level', 'Level {n}', 'Уровень {n}'],
    ['camp.lv', 'Lv {n}', 'Ур. {n}'],
    ['camp.skillLocked', 'Unlocks at Lv 3', 'Откроется на ур. 3'],
    ['camp.inSquad', 'In squad', 'В отряде'],
    ['camp.addSquad', 'Add to squad', 'В отряд'],
    ['camp.toBench', 'To the bench', 'В запас'],
    ['camp.swapPick', 'Tap a squad member to swap', 'Нажми бойца отряда для замены'],
    ['camp.squadCount', 'SQUAD {a}/{b}', 'ОТРЯД {a}/{b}'],
    ['camp.capNote', 'Ch {c}: {n} troops', 'Гл. {c}: {n} бойцов'],
    ['camp.bench', 'Bench', 'Запас'],
    ['camp.career', 'Fights {f} · Wins {w} · K.O. {k}', 'Боёв {f} · Побед {w} · K.O. {k}'],
    ['camp.rankUp', '{name} → {rank}!', '{name} → {rank}!'],
    ['camp.koLine', '+{n} K.O.', '+{n} K.O.'],
    ['camp.chapter', 'CH {n} · {place}', 'ГЛ. {n} · {place}'],
    ['camp.chapters', 'CHAPTERS', 'ГЛАВЫ'],
    ['camp.chapterLocked', 'Beat the boss to unlock', 'Победи босса, чтобы открыть'],
    ['camp.chapterUnlocked', 'CHAPTER {n} UNLOCKED', 'ГЛАВА {n} ОТКРЫТА'],
    ['camp.complete', 'CAMPAIGN COMPLETE', 'КАМПАНИЯ ПРОЙДЕНА'],
    ['camp.ending', 'You hold the Ivory Elephant. History is yours.', 'Белый слон у тебя. История твоя.'],
    ['camp.newLand', 'New land. Nobody knows your face.', 'Новая земля. Тебя здесь не знают.'],
    ['camp.usedNext', 'Used in the next fight', 'Сработает в следующем бою'],
    ['camp.leaveFight', 'Leave fight', 'Покинуть бой'],
    ['camp.objLeader', 'Defeat {name} or half their army', 'Победи: {name} — или половину отряда'],
    ['camp.objCourier', 'Catch {name} in {n} rounds', 'Поймай: {name} · ходов: {n}'],
    ['camp.objEscort', 'Keep {name} alive', 'Сбереги: {name}'],
    ['camp.objLose', 'Lose Musashi or half your squad and you lose', 'Потеряешь Мусаси или пол-отряда — поражение'],
    ['camp.rebuilt', 'The campaign was rebuilt. Fresh start!', 'Кампания обновлена. Начни заново!'],
    ['camp.resetCampaign', 'Reset campaign', 'Сбросить кампанию'],
    ['camp.nitenAgain', 'Two Heavens! Attack again.', 'Два неба! Атакуй ещё раз.'],
    ['camp.tapContinue', 'Tap to continue', 'Нажми, чтобы продолжить'],
    ['camp.squadFull', 'Squad is full', 'Отряд полон'],
    ['camp.legendary', 'LEGENDARY', 'ЛЕГЕНДА'],
    ['camp.type.fight', 'Fight', 'Бой'],
    ['camp.type.heist', 'Heist', 'Ограбление'],
    ['camp.type.choice', 'Choice', 'Выбор'],
    ['camp.type.recruit', 'Recruit', 'Найм'],
    ['camp.type.camp', 'Camp', 'Привал'],
    ['camp.type.boss', 'Boss', 'Босс'],
    ['camp.mod.squadStar', '★ start', '★ на старте'],
    ['camp.mod.enemyLvl-1', 'Enemies −1 Lv', 'Враги −1 ур.'],
    ['camp.mod.leaderHurt', 'Boss −1 ❤', 'Босс −1 ❤'],
    ['camp.mod.heroHurt', 'Musashi −1 ❤', 'Мусаси −1 ❤'],
    ['camp.heatUp', 'Wanted +{n}', 'Розыск +{n}'],
    ['camp.heatDown', 'Wanted −{n}', 'Розыск −{n}']
  ]);
  // ===== /campaign =====

  // ===== fixer r1: How to Win legend, keyboard, campaign clarity =====
  rows([
    ['zone.crit', 'CRIT', 'КРИТ'],
    ['howto.lgMiss', 'Nothing', 'Ничего'],
    ['howto.lgClash', 'Both −1 ❤', 'Оба −1 ❤'],
    ['howto.lgHit', 'Enemy −❤', 'Враг −❤'],
    ['howto.lgCrit', 'Instant K.O.', 'Сразу K.O.'],
    ['fx.cardOn', '⚡ {name}', '⚡ {name}'],
    ['camp.wantedInfo', 'Wanted: the higher it climbs, the more bounty hunters join your fights', 'Розыск: чем он выше, тем больше охотников за головами в твоих боях'],
    ['camp.swapAsk', 'Squad full: swap {out} for {in}?', 'Отряд полон: заменить {out} на {in}?'],
    ['camp.swapYes', 'SWAP', 'ЗАМЕНИТЬ'],
    ['camp.swapKeep', 'KEEP SQUAD', 'ОСТАВИТЬ'],
    ['camp.nextHit', '+5% hit', '+5% к удару'],
    ['camp.nextSkill', 'unlocks {s}', 'открывает: {s}'],
    ['camp.nextMax', 'skill power-up', 'навык сильнее']
  ]);
  // ===== fixer r2: defeat reasons, heist countdown, casual difficulty =====
  rows([
    ['camp.objCourierLeft', 'Catch {name} · {n} rounds left', 'Поймай: {name} · ходов: {n}'],
    ['camp.objCourierLast', 'Catch {name} · last round!', 'Поймай: {name} · последний ход!'],
    ['camp.escaped', 'ESCAPED!', 'УШЁЛ!'],
    ['camp.whyTime', 'Time ran out · they had more 👑', 'Время вышло · у них больше 👑'],
    ['camp.whyRout', 'Half your squad fell', 'Пала половина отряда'],
    ['camp.whyEscaped', '{name} got away', 'Ушёл от погони: {name}'],
    ['camp.whyFell', '{name} fell', 'Пал в бою: {name}'],
    ['camp.whyLeft', 'You left the fight', 'Ты покинул бой'],
    ['res.crowns', 'Crown target reached', 'Цель по коронам'],
    ['res.guardKing', 'Guard your King: a ! over him means danger', 'Береги Короля: «!» над ним — опасность'],
    ['res.nextNormal', 'Two wins! Next: Normal', 'Две победы! Дальше — Обычный']
  ]);

  // ------------------------------------------------------------------ language state
  const listeners = [];
  function store() { try { return typeof localStorage !== 'undefined' ? localStorage : (root && root.localStorage) || null; } catch (e) { return null; } }
  function readStored() {
    try { const ls = store(); const v = ls && ls.getItem(KEY); return LANGS.indexOf(v) >= 0 ? v : null; } catch (e) { return null; }
  }
  function detect() {
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      const l = nav && (nav.language || (nav.languages && nav.languages[0])) || '';
      return /^ru\b/i.test(l) ? 'ru' : 'en';
    } catch (e) { return 'en'; }
  }
  let cur = readStored() || detect();
  function setHtmlLang() {
    try { if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = cur; } catch (e) { /* no DOM */ }
  }
  setHtmlLang();

  function lang() { return cur; }
  function setLang(l) {
    l = String(l || '').toLowerCase();
    if (LANGS.indexOf(l) < 0) return cur;
    const changed = l !== cur;
    cur = l;
    try { const ls = store(); if (ls) ls.setItem(KEY, l); } catch (e) { /* private mode / blocked storage */ }
    setHtmlLang();
    if (changed) {
      listeners.slice().forEach(function (fn) { try { fn(l); } catch (e) { /* a listener's bug is not ours */ } });
      emit('bc:lang', typeof document !== 'undefined' ? document : null);
      emit('langchange', typeof window !== 'undefined' ? window : null);
    }
    return cur;
  }
  function emit(type, target) {
    if (!target || typeof target.dispatchEvent !== 'function') return;
    try {
      let ev;
      if (typeof CustomEvent === 'function') ev = new CustomEvent(type, { detail: { lang: cur } });
      else { ev = document.createEvent('CustomEvent'); ev.initCustomEvent(type, false, false, { lang: cur }); }
      target.dispatchEvent(ev);
    } catch (e) { /* old browser */ }
  }
  function on(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () { const k = listeners.indexOf(fn); if (k >= 0) listeners.splice(k, 1); };
  }

  // ------------------------------------------------------------------ lookups
  function fill(str, vars) {
    if (!vars || str.indexOf('{') < 0) return str;
    return str.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? String(vars[k]) : m; });
  }
  function t(key, vars, fallback) {
    const d = DICT[cur];
    let v = d && d[key];
    if (v == null || v === '') v = DICT.en[key];
    if (v == null || v === '') v = fallback != null ? String(fallback) : String(key);
    return fill(v, vars);
  }
  function tx(obj, vars) {
    if (obj == null) return '';
    if (typeof obj === 'string') return fill(obj, vars);
    if (typeof obj !== 'object') return String(obj);
    const v = obj[cur] != null && obj[cur] !== '' ? obj[cur] : (obj.en != null ? obj.en : '');
    return fill(String(v), vars);
  }
  /** register more keys: { en:{key:str}, ru:{key:str} } (campaign, ui extras). Later calls win. */
  function extend(dict) {
    if (!dict) return;
    LANGS.forEach(function (l) { if (dict[l]) Object.keys(dict[l]).forEach(function (k) { DICT[l][k] = dict[l][k]; }); });
  }
  function has(key) { return DICT.en[key] != null || DICT.ru[key] != null; }
  function keys() {
    const seen = {};
    LANGS.forEach(function (l) { Object.keys(DICT[l]).forEach(function (k) { seen[k] = true; }); });
    return Object.keys(seen);
  }

  const i18n = { lang, setLang, extend, has, keys, on, fill, LANGS, DICT, STORAGE_KEY: KEY };
  const api = { t, tx, setLang, i18n };
  // Node: a live getter on the module object (load.js copies values, so tests read BC.i18n.lang())
  Object.defineProperty(api, 'lang', { get: lang, enumerable: false, configurable: true });
  return api;
});
