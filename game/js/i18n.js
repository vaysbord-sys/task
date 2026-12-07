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
    ['btn.resume', 'RESUME', 'ИГРАТЬ'],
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
    ['play.opponent', 'Opponent', 'Соперник'],
    ['play.board', 'Board', 'Поле'],
    ['play.army', 'Army', 'Армия'],
    // armies and classes
    ['army.tokugawa', 'Tokugawa', 'Токугава'],
    ['army.maurya', 'Maurya', 'Маурья'],
    ['army.random', 'Random', 'случайный'],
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
    ['howto.title', 'HOW TO WIN', 'ПРАВИЛА'],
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

  // ===== campaign (owned by campaign agent): camp.* keys, V3 §7 Quick Missions / Appendix B §2.5 =====
  rows([
    ['camp.title', 'Campaign', 'Кампания'],
    ['camp.chapterN', 'Chapter {n}', 'Глава {n}'],
    ['camp.chapterLocked', 'Clear Chapter {n} to unlock', 'Пройди главу {n}, чтобы открыть'],
    ['camp.chapterUnlocked', 'Chapter {n} unlocked!', 'Глава {n} открыта!'],
    ['camp.lockedNode', 'Clear the mission before it first', 'Сначала пройди предыдущую миссию'],
    ['camp.mission', 'Mission {n}', 'Миссия {n}'],
    ['camp.play', 'PLAY', 'ИГРАТЬ'],
    ['camp.history', 'History', 'История'],
    ['camp.where', 'Where it happened', 'Где это было'],
    ['camp.goal', 'Goal', 'Задача'],
    ['camp.stars', 'Stars', 'Звёзды'],
    ['camp.people', 'In this mission', 'В этой миссии'],
    ['camp.rounds', '{n} rounds', 'Ходов: {n}'],
    ['camp.roundOf', 'Round {n}/{max}', 'Ход {n}/{max}'],
    ['camp.lastRound', 'Last round!', 'Последний ход!'],
    ['camp.start', 'START', 'ВПЕРЁД'],
    ['camp.continue', 'CONTINUE', 'ДАЛЕЕ'],
    ['camp.next', 'Next mission', 'Дальше'],
    ['camp.retry', 'Try again', 'Ещё раз'],
    ['camp.replay', 'Play again', 'Сыграть снова'],
    ['camp.map', 'Map', 'Карта'],
    ['camp.tryAgain', 'Nothing lost. Try again?', 'Ничего не потеряно. Ещё раз?'],
    ['camp.newCard', 'New history card!', 'Новая историческая карточка!'],
    ['camp.newCards', '{n} new history cards!', 'Новые исторические карточки: {n}!'],
    ['camp.tapCard', 'Tap a card to read the story', 'Нажми карточку, чтобы прочесть историю'],
    ['camp.complete', 'Campaign complete!', 'Кампания пройдена!'],
    ['camp.rebuilt3', 'The campaign is now Quick Missions. Fresh start!', 'Кампания теперь — быстрые миссии. Начнём заново!'],
    ['camp.leaveFight', 'Leave mission', 'Покинуть миссию'],
    ['camp.hintOk', 'Got it', 'Понятно'],
    ['camp.kind.reach', 'Escort', 'Доведи'],
    ['camp.kind.survive', 'Survive', 'Выстой'],
    ['camp.kind.capture', 'Capture', 'Выбей'],
    ['camp.kind.hold', 'Hold', 'Удержи'],
    ['camp.kind.stop', 'Stop', 'Останови'],
    ['camp.kind.king', 'Topple', 'Сверни'],
    ['camp.kind.mercy', 'Mercy', 'Милосердие'],
    ['camp.star.win', 'Complete the goal', 'Выполни задачу'],
    ['camp.star.roundsMax', 'Win within {n} rounds', 'Победи за {n} ходов'],
    ['camp.star.lostNone', 'Lose nobody', 'Не потеряй никого'],
    ['camp.star.lostMax', 'Lose {n} or fewer', 'Потеряй не больше {n}'],
    ['camp.star.alive', 'Keep {name} alive', 'Сбереги: {name}'],
    ['camp.star.unhurt', '{name} keeps full health', '{name} без единой раны'],
    ['camp.star.ko', 'Knock out {name}', 'Выбей: {name}'],
    ['camp.star.kosNone', 'Knock out nobody', 'Не выбей никого'],
    ['camp.star.kosMax', 'Knock out {n} or fewer', 'Выбей не больше {n}'],
    ['camp.star.kosMin', 'Knock out {n} or more', 'Выбей хотя бы {n}'],
    ['camp.end.goal', 'Mission complete!', 'Миссия выполнена!'],
    ['camp.end.time', 'Out of time!', 'Время вышло!'],
    ['camp.end.escaped', 'He got away!', 'Он ушёл!'],
    ['camp.end.gate', 'The gate fell!', 'Ворота пали!'],
    ['camp.end.fallen', '{name} has fallen.', 'Пал в бою: {name}'],
    ['camp.end.lost', 'Defeat', 'Поражение'],
    ['camp.end.left', 'You left the mission', 'Ты покинул миссию'],
    ['camp.and', 'and', 'и'],
    ['camp.a11y.node', 'Mission {n}: {title}', 'Миссия {n}: {title}'],
    ['camp.a11y.stars', '{n} of 3 stars', 'Звёзд: {n} из 3']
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

  // ===== V3 (docs/V3.md §9): one block per builder. Edit ONLY inside your own block; never rewrite this file. =====
  // ===== V3:core (engine/ai/audio/data strings) =====
  // Special names / flavours (sp.<army>.<cls>.name|flavour) and roster fields are added from js/data.js at load (data-driven).
  rows([
    ['sp.fx.dmg', '+15% to hit · +1 ❤ damage', '+15% к удару · +1 ❤ урона'],
    ['sp.fx.crit', '+15% to hit · K.O. on 17–20', '+15% к удару · K.O. на 17–20'],
    ['sp.fx.safe', '+15% to hit · Clash only hurts them', '+15% к удару · в размене ранен только враг'],
    ['sp.label', 'Special', 'Суперудар'],
    ['pow.label', 'Perfect', 'Идеально']
  ]);
  // ===== /V3:core =====
  // ===== V3:shell (top bar, menu, hub, tutorial, clock, results, settings) =====
  rows([
    // top bar + ☰ MENU (U §1.3)
    ['menu.title', 'MENU', 'МЕНЮ'],
    ['menu.a11y', 'Open menu', 'Открыть меню'],
    ['menu.restart', 'RESTART', 'ЗАНОВО'],
    ['menu.skipLesson', 'SKIP LESSON', 'ПРОПУСТИТЬ'],
    ['menu.toTutorial', 'All lessons', 'Все уроки'],
    ['menu.soundOn', 'Sound: On', 'Звук: вкл'],
    ['menu.soundOff', 'Sound: Off', 'Звук: выкл'],
    ['top.round', 'ROUND {n}', 'РАУНД {n}'],
    // hub = PLAY mode (U §2.4)
    ['hub.tutorial', 'TUTORIAL', 'ОБУЧЕНИЕ'],
    ['hub.friend', 'VS FRIEND', 'С ДРУГОМ'],
    ['hub.games', 'GAMES', 'ИГРЫ'],
    ['hub.difficulty', 'Difficulty', 'Сложность'],
    ['hub.vs', 'vs {army}', 'Соперник: {army}'],
    ['hub.newBattle', 'New battle', 'Новый бой'],
    ['hub.new', 'NEW', 'НОВОЕ'],
    ['hub.lessons', '{n}/4', '{n}/4'],
    ['hub.seeArmy', 'See your army ›', 'Твоя армия ›'],
    ['chooser.title', 'New here?', 'Впервые здесь?'],
    ['chooser.learn', 'LEARN IN 3 MIN', 'НАУЧИСЬ ЗА 3 МИН'],
    ['chooser.play', 'JUST PLAY', 'СРАЗУ В БОЙ'],
    // TUTORIAL mode (U §3.4, V3 §4.13)
    ['tut.title', 'TUTORIAL', 'ОБУЧЕНИЕ'],
    ['tut.sub', '{n} lessons · 3 min', '{n} урока · 3 мин'],
    ['tut.move.t', 'MOVE', 'ХОДЫ'],
    ['tut.move.b', 'Tap a troop, then a dot', 'Выбери бойца, потом точку'],
    ['tut.fight.t', 'ATTACK', 'АТАКА'],
    ['tut.fight.b', 'Tap an enemy. The die decides', 'Нажми на врага. Решает кубик'],
    ['tut.special.t', 'SPECIAL', 'СУПЕРУДАР'],
    ['tut.special.b', 'Fill the elixir, hit hard', 'Копи эликсир — бей сильнее'],
    ['tut.win.t', 'WIN', 'ПОБЕДА'],
    ['tut.win.b', 'Beat the King, or lead on points', 'Победи короля или веди по очкам'],
    ['tut.start', 'START · {name}', 'НАЧАТЬ · {name}'],
    ['tut.done', 'LESSON DONE!', 'УРОК ПРОЙДЕН!'],
    ['tut.next', 'NEXT', 'ДАЛЕЕ'],
    ['tut.retry', 'Try again', 'Ещё раз'],
    ['tut.ready', 'You\'re ready!', 'Ты готов!'],
    ['tut.playNow', 'PLAY NOW', 'В БОЙ'],
    ['tut.tapTroop', 'Tap your troop', 'Выбери бойца'],
    ['tut.charge', 'Move to fill elixir: +1 each turn', 'Ходи — эликсир +1 за ход'],
    ['tut.tapDot', 'Tap a dot to move', 'Нажми на точку — ход'],
    ['tut.knightL', 'The Knight jumps in an L', 'Конь прыгает буквой «Г»'],
    ['tut.flag', 'Bring the Knight to the flag', 'Доведи коня до флажка'],
    ['tut.tapEnemy', 'Tap the enemy to attack', 'Нажми на врага — атака'],
    ['tut.pct', '{p}% = your chance to hit', '{p}% — шанс попасть'],
    ['tut.hit', 'Hit!', 'Попал!'],
    ['tut.miss', 'Missed! It happens', 'Промах! Так бывает'],
    ['tut.clash', 'Clash: both lose 1 ❤', 'Размен: оба теряют 1 ❤'],
    ['tut.hold', 'Hold, let go on gold: +5%', 'Держи и отпусти на золоте: +5%'],
    ['tut.rare', 'Rare! It fills again in 5 turns', 'Редкий удар! Эликсир снова наполнится за 5 ходов'],
    ['tut.armour', 'Armour! The King needs 2 hits', 'Броня! Королю нужно 2 удара'],
    ['tut.beatKing', 'Beat the King to win at once', 'Победи короля — и сразу победа'],
    ['tut.meet', 'Your army', 'Твоя армия'],
    ['tut.clockRule', 'No King down in 5:00? Captured pieces score points', 'За 5:00 король устоял? Считаем очки за трофеи'],
    ['tut.duelRule', 'Then the Kings duel: winner\u00a0+5', 'Потом дуэль королей: победителю\u00a0+5'],
    ['elixir.tipFull', 'Elixir full! Attack an enemy and pick ⚡ SPECIAL.', 'Эликсир полон! Атакуй и выбери ⚡ СУПЕР.'],
    // VIEW toggle (U §4.1)
    ['view.title', 'VIEW', 'ВИД'],
    ['view.cinematic', 'Heroes', 'Герои'],
    ['view.hybrid', 'Hybrid', 'Гибрид'],
    ['view.classic', 'Classic', 'Классика'],
    ['view.cinematic.d', 'Animated fighters', 'Живые бойцы'],
    ['view.hybrid.d', 'Fighters + chess sign', 'Бойцы + значок фигуры'],
    ['view.classic.d', 'Real chess pieces', 'Настоящие шахматы'],
    ['view.toast', 'View: {name}', 'Вид: {name}'],
    // clock, results breakdown (V3 §4.1, §4.12, §4.13)
    ['clock.a11y', 'Time left {t}', 'Осталось {t}'],
    ['clock.time', 'TIME!', 'ВРЕМЯ!'],
    ['tally.title', 'Captured', 'Трофеи'],
    ['tally.none', 'No captures', 'Нет трофеев'],
    ['tally.subtotal', 'Subtotal', 'Итого'],
    ['res.time', 'Time! Points decide', 'Время! Решают очки'],
    ['res.draw', 'DRAW', 'НИЧЬЯ'],
    ['res.duelRow', 'King\'s Duel', 'Дуэль королей'],
    ['res.total', 'Total', 'Всего'],
    ['res.kingWin', 'King defeated — instant win', 'Король повержен — победа сразу'],
    ['res.vsShort', 'vs', 'против'],
    // How to play cards (V3 §4.13) and settings
    ['howto.r3', 'Defeat the King, or lead when time runs out', 'Победи короля или веди по очкам к концу времени'],
    ['howto.c4.t', 'Clock & points', 'Часы и очки'],
    ['howto.c4.b', '5:00 per match. Beat the King to win at once. At 0:00 captures score ♟1 ♞3 ♝3 ♜5 ♛9, then the Kings duel for +5.', '5:00 на бой. Победи короля — выиграешь сразу. В 0:00 считаем трофеи: ♟1 ♞3 ♝3 ♜5 ♛9, потом дуэль королей за +5.'],
    ['howto.c7.t', 'Elixir', 'Эликсир'],
    ['howto.c7.b', '+1 each turn. Full bar = one ⚡ SPECIAL attack.', '+1 за ход. Полная шкала — один ⚡ суперудар.'],
    ['howto.c8.t', 'Throw the die', 'Бросок кубика'],
    ['howto.c8.b', 'Hold the button. Let go on gold: +5%.', 'Держи кнопку. Отпусти на золоте: +5%.'],
    ['set.cries', 'Battle cries', 'Боевые кличи'],
    ['set.view', 'View', 'Вид'],
    ['save.old', 'Old battle removed — new rules', 'Старый бой удалён — новые правила']
  ]);
  // ===== /V3:shell =====
  // ===== V3:match-ui (battle screen, elixir, badges, captions, views, left panel, history board) =====
  rows([
    // elixir bar (V3 §4.7, C §4)
    ['elixir.name', 'Elixir', 'Эликсир'],
    ['elixir.count', '{n}/5', '{n}/5'],
    ['elixir.ready', 'SPECIAL READY', 'СУПЕР ГОТОВ'],
    ['elixir.howto', 'Full? Attack and pick ⚡ SPECIAL', 'Шкала полна? Атакуй и выбери ⚡ СУПЕР'],
    ['elixir.tipFull', 'Elixir full! Attack an enemy and pick ⚡ SPECIAL.', 'Эликсир полон! Атакуй и выбери ⚡ СУПЕР.'],
    ['elixir.need', 'Elixir {n}/5 · +1 each turn', 'Эликсир {n}/5 · +1 за ход'],
    ['elixir.pick', 'Pick a troop to see its special', 'Выбери бойца — увидишь его суперудар'],
    ['elixir.foeReady', 'Enemy special ready!', 'У врага готов суперудар!'],
    ['elixir.a11y', 'Elixir {n} of 5', 'Эликсир: {n} из 5'],
    ['sp.short.dmg', '+1 ❤', '+1 ❤'],
    ['sp.short.crit', 'K.O. on 17–20', 'K.O. на 17–20'],
    ['sp.short.safe', 'safe clash', 'размен без урона'],
    // running score + piece values (V3 §4.11)
    ['score.pts', '{n} pts', '{n} очк.'],
    ['score.ptsShort', 'pts', 'очк.'],
    ['score.plus', '+{n} pts', '+{n} очк.'],
    ['score.a11y', '{army}: {n} points', '{army}, очки: {n}'],
    ['role.value', '{role} · {n} pts', '{role} · {n} очк.'],
    ['role.value1', '{role} · {n} pt', '{role} · {n} очк.'],
    ['role.duel', 'King · duel', 'Король · дуэль'],
    ['role.leader', 'Leader', 'Вожак'],
    // battle screen (V3 §3, C §4)
    ['fx.choose.normal', 'ATTACK {p}%', 'АТАКА {p}%'],
    ['fx.choose.special', 'SPECIAL {p}%', 'СУПЕР {p}%'],
    ['fx.special', 'SPECIAL!', 'СУПЕРУДАР!'],
    ['fx.tapSpecial', 'Pick ⚡ SPECIAL', 'Выбери ⚡ СУПЕР'],
    ['fx.hold', 'HOLD', 'ДЕРЖИ'],
    ['fx.roll', 'ROLL', 'БРОСОК'],
    ['fx.holdHint', 'Hold, let go on gold: +5%', 'Держи и отпусти на золоте: +5%'],
    ['fx.perfect', 'PERFECT! +5%', 'ИДЕАЛЬНО! +5%'],
    ['fx.throw', 'Throw!', 'Бросок!'],
    ['fx.max', 'MAX', 'МАКС'],
    ['fx.dodged', 'DODGED!', 'УВОРОТ!'],
    ['fx.blocked', 'BLOCKED!', 'БЛОК!'],
    ['fx.bothHurt', 'Both −1 ❤', 'Оба −1 ❤'],
    ['fx.onlyThem', 'Only them −1 ❤', 'Ранен только враг'],
    ['fx.wound', '−{n} ❤', '−{n} ❤'],
    ['fx.winner', 'WINNER!', 'ПОБЕДА!'],
    ['fx.legend.miss', 'MISS · nothing', 'МИМО · ничего'],
    ['fx.legend.clash', 'CLASH · both −1', 'РАЗМЕН · оба −1'],
    ['fx.legend.clashSafe', 'CLASH · only them −1', 'РАЗМЕН · только враг −1'],
    ['fx.legend.hit', 'HIT · −{n} ❤', 'УДАР · −{n} ❤'],
    ['fx.legend.crit', 'CRIT · K.O.', 'КРИТ · K.O.'],
    ['fx.legend.critFrom', '{n}–20 · K.O.', '{n}–20 · K.O.'],
    ['plate.hit', 'Hit {p}%', 'Удар {p}%'],
    ['plate.guard', 'Defence −{p}%', 'Защита −{p}%'],
    ['plate.dmg', 'Damage {n}', 'Урон {n}'],
    ['match.tapToSkip', 'Tap to skip', 'Нажми, чтобы пропустить'],
    // King's Duel (V3 §3.7)
    ['duel.title', 'KING\'S DUEL', 'ДУЭЛЬ КОРОЛЕЙ'],
    ['duel.bonus', 'Duel bonus +{n}', 'Бонус дуэли +{n}'],
    ['duel.again', 'CLASH! Again', 'РАЗМЕН! Ещё раз'],
    ['duel.prize', '+{n} to the winner', '+{n} победителю'],
    ['duel.lost', 'DUEL LOST', 'ДУЭЛЬ ПРОИГРАНА'],
    ['duel.wins', '{name} wins +{n}', '{name}: +{n} очк.'],
    ['duel.decides', 'The winner takes the match', 'Победитель забирает матч'],
    ['duel.winsM3', '{name} wins the match', '{name} побеждает'],
    // board caption + left panel / character card (V3 §4.5, §4.6, U §7.3)
    ['sq.hearts', '{hp} of {max} hearts', 'сердца: {hp} из {max}'],
    ['char.accuracy', 'Accuracy', 'Меткость'],
    ['char.defence', 'Defence', 'Защита'],
    ['char.strong', 'Strong', 'Сильные стороны'],
    ['char.weak', 'Weak', 'Слабые стороны'],
    ['char.noBattles', 'No battles yet', 'Ещё не сражался'],
    ['char.kos', '{n} K.O.', 'K.O.: {n}'],
    ['char.blocks', '{n} blocks', 'Блоки: {n}'],
    ['char.wounds', '{n} wounds', 'Раны: {n}'],
    ['char.storyMap', 'STORY & MAP', 'ИСТОРИЯ И КАРТА'],
    ['sw.P.s', 'Cheap and many. Becomes a Queen at the far end', 'Их много. Дойдёт до конца — станет ферзём'],
    ['sw.P.w', '1 ❤ — falls to any hit', '1 ❤ — падает от любого удара'],
    ['sw.N.s', 'Jumps over troops. Great for surprise attacks', 'Прыгает через бойцов. Мастер внезапных атак'],
    ['sw.N.w', 'Only 2 ❤', 'Всего 2 ❤'],
    ['sw.B.s', 'Long diagonal reach', 'Бьёт далеко по диагонали'],
    ['sw.B.w', 'Never leaves its square colour', 'Всегда ходит по клеткам одного цвета'],
    ['sw.R.s', '3 ❤ and a little Defence. Rules open lines', '3 ❤ и немного защиты. Хозяин открытых линий'],
    ['sw.R.w', 'Slow to get into play', 'Поздно вступает в бой'],
    ['sw.Q.s', 'Moves anywhere. Best Accuracy', 'Ходит куда угодно. Лучшая меткость'],
    ['sw.Q.w', 'Only 2 ❤ — protect her', 'Всего 2 ❤ — береги её'],
    ['sw.K.s', 'Armour: can\'t fall to one blow while unhurt', 'Броня: пока цел, не падает с одного удара'],
    ['sw.K.w', 'Lose him and you lose', 'Пал король — проиграл бой'],
    // history board (V3 §4.9, A.2, U §9.6)
    ['hist.note', 'HISTORICAL NOTE', 'ИСТОРИЧЕСКАЯ СПРАВКА'],
    ['hist.more', 'Read more ›', 'Подробнее ›'],
    ['hist.map', 'MAP', 'КАРТА'],
    ['hist.story', 'STORY', 'ИСТОРИЯ'],
    ['hist.fact', 'Did you know?', 'А ты знал?'],
    ['hist.legend', 'Legend', 'Предание'],
    ['hist.src.record', 'From records', 'По документам'],
    ['hist.src.chronicle', 'From chronicles', 'По хроникам'],
    ['hist.src.legend', 'Legend', 'Легенда'],
    ['hist.sw', 'Strengths & weaknesses', 'Сильные и слабые стороны'],
    ['hist.close', 'Close', 'Закрыть'],
    ['hist.japan', 'Japan', 'Япония'],
    ['hist.india', 'Maurya India', 'Индия Маурьев'],
    ['hist.china', 'China', 'Китай'],
    ['hist.mapCredit', 'Map data: Natural Earth', 'Карта: Нэчурал Эрс'],
    ['hist.army.tokugawa', 'Tokugawa house and the Eastern Army, 1560–1615', 'Дом Токугава и Восточная армия, 1560–1615'],
    ['hist.army.maurya', 'Legends of the Maurya across three generations', 'Легенды Маурьев: три поколения']
  ]);
  // ===== /V3:match-ui =====
  // ===== V3:content (roster/history UI strings, polish) =====
  rows([
    // history board army chip for campaign personas whose id prefix is not an army or faction ('legend.susima' is a Maurya prince)
    ['army.legend', 'Maurya', 'Маурья']
  ]);
  // ===== /V3:content =====
  // ===== V3:army:china =====
  rows([
    ['army.china', 'Shu', 'Шу'],
    ['army.china.full', 'Shu Han', 'Шу-Хань'],
    ['hist.army.china', 'Liu Bei\'s companions and the Shu Han state, 184–264', 'Соратники Лю Бэя и царство Шу-Хань, 184–264']
  ]);
  // ===== /V3:army:china =====
  // ===== V4 (docs/V4-combat.md §6): two-dice combat. Edit ONLY inside your own block; never rewrite this file. =====
  // ===== V4:engine (combat outcomes, specials, lessons, coach, missions, help text) =====
  rows([
    // bands (§1.3) and result kinds (the four chips, coach, AI)
    ['band.backfire', 'Backfire', 'Осечка'],
    ['band.miss', 'Miss', 'Мимо'],
    ['band.graze', 'Graze', 'Ранение'],
    ['band.hit', 'Hit', 'Удар'],
    ['band.heavy', 'Heavy blow', 'Мощный удар'],
    ['band.crit', 'Critical', 'Крит'],
    ['kind.ko', 'K.O.', 'Нокаут'],
    ['kind.wound', 'Wound', 'Рана'],
    ['kind.none', 'Miss', 'Мимо'],
    ['kind.backfire', 'Backfire', 'Осечка'],
    // rules and help (redefines the V3 lines that described the single die)
    ['rule.oneLine', 'Both fighters throw a die and add their strength. Win big for a K.O.; lose by 6 or more and you miss; by 14 or more it backfires.',
      'Оба бойца бросают кубик и прибавляют силу. Крупная победа — нокаут; проиграл на 6 и больше — мимо, на 14 и больше — осечка.'],
    ['howto.r2', 'Tap an enemy: you both throw, the bigger total wins', 'Нажми на врага: бросаете оба, побеждает больший итог'],
    ['howto.c2.t', 'The dice', 'Кубики'],
    ['howto.c2.b', 'You throw, then they throw. Win by 8+: K.O. · by 2–7: big wound · close: graze · lose by 6+: miss · by 14+: backfire, you lose 1 ❤.',
      'Ты бросаешь, потом враг. Выиграл на 8+: нокаут · на 2–7: сильная рана · почти поровну: ранение · проиграл на 6+: мимо · на 14+: осечка, ты теряешь 1 ❤.'],
    ['howto.c3.b', 'Each ★ adds +1 to your die. The % on an enemy already counts everything.', 'Каждая ★ даёт +1 к броску. Процент над врагом уже учитывает всё.'],
    ['howto.c6.b', 'A King survives his first deadly blow on 1 ❤.', 'Король переживёт первый смертельный удар — останется 1 ❤.'],
    ['howto.c7.b', '+1 each turn. Full bar = one ⚡ SPECIAL: +3 to your die, +1 ❤ damage, no backfire.', '+1 за ход. Полная шкала — один ⚡ суперудар: +3 к броску, +1 ❤ урона, без осечки.'],
    ['howto.lgMiss', 'Nothing', 'Ничего'],
    ['howto.lgClash', 'You −1 ❤', 'Ты −1 ❤'],
    ['howto.lgHit', 'Enemy −❤', 'Враг −❤'],
    ['howto.lgCrit', 'K.O.', 'Нокаут'],
    ['sp.fx.v4', '+3 to your die · +1 ❤ · no backfire', '+3 к броску · +1 ❤ · без осечки'],
    // lesson coach (§4.2)
    ['tut.pct4', '{p}% = your chance to knock it out', '{p}% — шанс выбить врага'],
    ['tut.dice', 'You throw first, then they throw', 'Сначала бросаешь ты, потом враг'],
    ['tut.ko', 'K.O.! Your troop earns a ★', 'Нокаут! Твой боец получает ★'],
    ['tut.wound', 'Wounded! One more blow finishes it', 'Ранен! Ещё удар — и готов'],
    ['tut.miss', 'Missed! It happens', 'Промах! Так бывает'],
    ['tut.backfire', 'Backfire! Your troop lost 1 ❤', 'Осечка! Твой боец потерял 1 ❤'],
    ['tut.hold4', 'Hold, let go on gold: +1 to your die', 'Держи и отпусти на золоте: +1 к броску'],
    ['tut.armour4', 'Armour! The King survives one deadly blow', 'Броня! Король переживёт один смертельный удар']
  ]);
  // ===== /V4:engine =====
  // ===== V4:ui (battle screen, dice tray, TAP TO CONTINUE, HP bar, badges, settings) =====
  rows([
    // dice tray (§3.3)
    ['fx.slot.att', 'ATTACK', 'АТАКА'],
    ['fx.slot.def', 'DEFENCE', 'ЗАЩИТА'],
    ['fx.word.backfire', 'BACKFIRE!', 'ОСЕЧКА!'],
    ['fx.word.miss', 'MISS', 'МИМО'],
    ['fx.word.graze', 'GRAZE', 'РАНЕНИЕ'],
    ['fx.word.hit', 'HIT!', 'УДАР!'],
    ['fx.word.heavy', 'HEAVY BLOW!', 'МОЩНЫЙ УДАР!'],
    ['fx.word.crit', 'CRITICAL!', 'КРИТ!'],
    ['fx.ko', 'K.O.!', 'НОКАУТ!'],
    ['fx.margin', '{s}{n} → {band}', '{s}{n} → {band}'],
    ['fx.strip', 'Their die: ≤ {f} K.O.', 'Их кубик: до {f} — нокаут'],
    ['fx.stripNone', 'Their die: no K.O.', 'Их кубик: без нокаута'],
    ['fx.stripAll', 'Their die: all K.O.', 'Их кубик: всё — нокаут'],
    ['fx.stripW', 'Their die: ≤ {f} wound', 'Их кубик: до {f} — рана'],
    ['fx.stripMe', 'Your die: {f}+ = safe', 'Твой кубик: {f}+ — цел'],
    ['fx.stripMeNone', 'Your die: no K.O.', 'Твой кубик: без нокаута'],
    ['fx.stripMeAll', 'Your die: all K.O.', 'Твой кубик: всё — нокаут'],
    ['fx.stripMeW', 'Your die: {f}+ = no wound', 'Твой: {f}+ — без раны'],
    // chips and chooser (§3.4)
    ['fx.chip.ko', 'K.O. {p}%', 'Нокаут {p}%'],
    ['fx.chip.wound', 'Wound {p}%', 'Рана {p}%'],
    ['fx.chip.miss', 'Miss {p}%', 'Мимо {p}%'],
    ['fx.chip.backfire', 'Backfire {p}%', 'Осечка {p}%'],
    ['fx.ch.normal', '⚔ ATTACK', '⚔ АТАКА'],
    ['fx.ch.special', '⚡ SPECIAL', '⚡ СУПЕР'],
    ['fx.holdHint', 'Hold, let go on gold: +1 to your die', 'Держи и отпусти на золоте: +1 к броску'],
    ['fx.perfect', 'PERFECT! +1', 'ИДЕАЛЬНО! +1'],
    ['fx.perfectChip', 'Perfect +1', 'Идеально +1'],
    // TAP TO CONTINUE (§3.5)
    ['fx.tap', 'TAP TO CONTINUE', 'НАЖМИ — ДАЛЬШЕ'],
    ['fx.continue', 'CONTINUE', 'ДАЛЬШЕ'],
    ['fx.enter', 'Enter ↵', 'Ввод ↵'],
    ['fx.skip', 'Tap to skip', 'Нажми — пропустить'],
    ['fx.pts', '+{n} pts', '+{n} очк.'],
    ['set.battleAuto', 'After a battle', 'После боя'],
    ['set.battleAuto.tap', 'Tap to continue', 'Нажать, чтобы продолжить'],
    ['set.battleAuto.a2', 'Auto after 2 s', 'Само через 2 с'],
    ['set.battleAuto.a4', 'Auto after 4 s', 'Само через 4 с'],
    // HP bar, badges, character card (§3.6)
    ['badge.star', 'K.O.s', 'Нокауты'],
    ['badge.drop', 'Wounds', 'Раны'],
    ['badge.shield', 'Blocks', 'Блоки'],
    ['char.atk', 'Attack', 'Атака'],
    ['char.def', 'Defence', 'Защита'],
    ['char.pow', 'Power', 'Сила'],
    ['char.kos', '{n} K.O.', 'Нокауты: {n}'],
    ['duel.tot', '{f} + {b} = {t}', '{f} + {b} = {t}'],
    ['howto.c8.b', 'Hold the button. Let go on gold: +1 to your die.', 'Держи кнопку. Отпусти на золоте: +1 к броску.']
  ]);
  // ===== /V4:ui =====
  // ===== V41:battle (STOP dial, trade moment) =====
  rows([
    ['fx.stop', 'STOP', 'СТОП'],
    ['fx.stopHint', 'Tap STOP when the arrow is on gold: +1 to your die', 'Жми «СТОП», когда стрелка на золоте: +1 к броску'],
    ['fx.goldGhost', 'Gold → {t}', 'Золото → {t}'],
    ['tut.hold4', 'Tap STOP when the arrow is on gold: +1 to your die', 'Жми «СТОП», когда стрелка на золоте: +1 к броску'],
    ['howto.c8.b', 'An arrow runs round the dial. Tap STOP on gold: +1 to your die.', 'Стрелка бежит по кругу. Жми «СТОП» на золоте: +1 к броску.'],
    ['fx.trade', 'TRADE!', 'РАЗМЕН!'],
    ['fx.tradeEven', 'Even dice', 'Ровные броски'],
    ['fx.tradeBack', 'It bounced back', 'Удар вернулся']
  ]);
  // ===== /V41:battle =====
  // ===== V41:hub (hub carousel + rival dice, results podium: Winner / MVP / Trade) =====
  rows([
    ['hub.vsMark', 'VS', '⚔'],
    ['hub.reroll', 'Roll another rival', 'Другой соперник'],
    ['res.role.winner', 'Winner', 'Победитель'],
    ['res.role.second', 'Runner-up hero', 'Второй герой'],
    ['res.role.yourBest', 'Your best fighter', 'Твой лучший боец'],
    ['res.role.rivalMvp', 'Rival MVP', 'MVP соперника'],
    ['res.rival', 'Rival', 'Соперник'],
    ['res.blocksN', '{n} blocks', 'блоков: {n}'],
    ['res.trade', 'TRADE!', 'РАЗМЕН!'],
    ['res.tradeSub', 'Even fight: nobody gave way', 'Равный бой: никто не уступил']
  ]);
  // ===== /V41:hub =====
  // ===== V41:fixer (final-screen fallbacks, plural) =====
  rows([
    ['res.blocks1', '1 block', 'блоков: 1'],
    ['res.role.yourKing', 'Your King', 'Твой король'],
    ['res.role.beaten', 'Defeated', 'Побеждён'],
    ['res.guardKing', 'Guard your King: a ! at his feet means danger', 'Береги Короля: «!» у его ног — опасность'],
    ['fx.stopHint', 'Tap STOP on gold: +1 to your die', 'Жми «СТОП» на золоте: +1 к броску']
  ]);
  // ===== /V41:fixer =====
  // ===== V42:ru (RU localisation pass: epic, historical, grammatical; no «крит», «нокаут», «супер», MVP). EN copied verbatim. =====
  rows([
    // result bands (owner: no «крит»; band.crit is a neutral placeholder until the owner picks a set)
    ['band.backfire', 'Backfire', 'Отпор'],
    ['band.miss', 'Miss', 'Промах'],
    ['band.graze', 'Graze', 'Ранение'],
    ['band.hit', 'Hit', 'Удар'],
    ['band.heavy', 'Heavy blow', 'Тяжкий удар'],
    ['band.crit', 'Critical', 'Сокрушительный удар'],
    ['kind.ko', 'K.O.', 'Сражён'],
    ['kind.wound', 'Wound', 'Рана'],
    ['kind.none', 'Miss', 'Промах'],
    ['kind.backfire', 'Backfire', 'Отпор'],
    ['fx.word.backfire', 'BACKFIRE!', 'ОТПОР!'],
    ['fx.word.miss', 'MISS', 'ПРОМАХ'],
    ['fx.word.graze', 'GRAZE', 'РАНЕНИЕ'],
    ['fx.word.hit', 'HIT!', 'УДАР!'],
    ['fx.word.heavy', 'HEAVY BLOW!', 'ТЯЖКИЙ УДАР!'],
    ['fx.word.crit', 'CRITICAL!', 'СОКРУШЕНИЕ!'],
    ['fx.ko', 'K.O.!', 'СРАЖЁН!'],
    ['fx.miss', 'MISS', 'ПРОМАХ'],
    ['fx.crit', 'CRIT!', 'СОКРУШЕНИЕ!'],
    ['zone.miss', 'MISS', 'ПРОМАХ'],
    ['zone.clash', 'CLASH', 'ОТПОР'],
    ['zone.crit', 'CRIT', 'СРАЖЁН'],
    ['fx.legend.miss', 'MISS · nothing', 'ПРОМАХ · ничего'],
    ['fx.legend.crit', 'CRIT · K.O.', 'СОКРУШИТЕЛЬНЫЙ УДАР · сражён'],
    ['fx.legend.critFrom', '{n}–20 · K.O.', '{n}–20 · сражён'],
    ['fx.chip.ko', 'K.O. {p}%', 'Сражён {p}%'],
    ['fx.chip.miss', 'Miss {p}%', 'Промах {p}%'],
    ['fx.chip.backfire', 'Backfire {p}%', 'Отпор {p}%'],
    ['fx.strip', 'Their die: ≤ {f} K.O.', 'Их кубик: до {f} — сражён'],
    ['fx.stripNone', 'Their die: no K.O.', 'Их кубик: не сразить'],
    ['fx.stripAll', 'Their die: all K.O.', 'Их кубик: всё — сражён'],
    ['fx.stripMeNone', 'Your die: no K.O.', 'Твой кубик: устоишь'],
    ['fx.stripMeAll', 'Your die: all K.O.', 'Твой кубик: не устоять'],
    ['sp.short.crit', 'K.O. on 17–20', 'Сражает на 17–20'],
    // battle screen
    ['fx.ch.special', '⚡ SPECIAL', 'НАТИСК'],
    ['fx.choose.special', 'SPECIAL {p}%', 'НАТИСК {p}%'],
    ['fx.special', 'SPECIAL!', 'НАТИСК!'],
    ['fx.tapSpecial', 'Pick ⚡ SPECIAL', 'Выбери ⚡ НАТИСК'],
    ['fx.perfect', 'PERFECT! +1', 'В ЯБЛОЧКО! +1'],
    ['fx.perfectChip', 'Perfect +1', 'Точно +1'],
    ['pow.label', 'Perfect', 'Точный бросок'],
    ['fx.skip', 'Tap to skip', 'Нажми, чтобы пропустить'],
    ['fx.stopHint', 'Tap STOP on gold: +1 to your die', 'Нажми «СТОП» на золоте: +1 к броску'],
    ['fx.tradeEven', 'Even dice', 'Равные броски'],
    ['fx.blocked', 'BLOCKED!', 'ОТРАЖЁН!'],
    ['fx.winner', 'WINNER!', 'ПОБЕДА!'],
    ['fx.duel', 'KINGS\' DUEL', 'ПОЕДИНОК КОРОЛЕЙ'],
    // special attack: «суперудар» → «натиск» (Суворов: «глазомер, быстрота, натиск»)
    ['sp.label', 'Special', 'Натиск'],
    ['elixir.ready', 'SPECIAL READY', 'НАТИСК ГОТОВ'],
    ['elixir.howto', 'Full? Attack and pick ⚡ SPECIAL', 'Шкала полна? Атакуй и выбери ⚡ НАТИСК'],
    ['elixir.tipFull', 'Elixir full! Attack an enemy and pick ⚡ SPECIAL.', 'Эликсир полон! Атакуй и выбери ⚡ НАТИСК.'],
    ['elixir.pick', 'Pick a troop to see its special', 'Выбери бойца — увидишь его натиск'],
    ['elixir.foeReady', 'Enemy special ready!', 'Враг готов к натиску!'],
    // King's Duel: «дуэль» → «поединок»
    ['duel.title', 'KING\'S DUEL', 'ПОЕДИНОК КОРОЛЕЙ'],
    ['duel.bonus', 'Duel bonus +{n}', 'Поединок: +{n}'],
    ['duel.again', 'CLASH! Again', 'НИЧЬЯ! Ещё раз'],
    ['duel.lost', 'DUEL LOST', 'ПОЕДИНОК ПРОИГРАН'],
    ['res.duel', 'Won the Kings\' Duel', 'Победа в поединке королей'],
    ['res.duelLost', 'Lost the Kings\' Duel', 'Поражение в поединке королей'],
    ['res.duelRow', 'King\'s Duel', 'Поединок королей'],
    ['role.duel', 'King · duel', 'Король · поединок'],
    ['tut.duelRule', 'Then the Kings duel: winner\u00a0+5', 'Затем поединок королей: победителю\u00a0+5'],
    // rules and help
    ['rule.oneLine', 'Both fighters throw a die and add their strength. Win big for a K.O.; lose by 6 or more and you miss; by 14 or more it backfires.', 'Оба бойца бросают кубик и прибавляют свою силу. Крупный перевес — враг сражён; отстал на 6 и больше — промах, на 14 и больше — враг даёт отпор.'],
    ['howto.r1', 'Troops move like chess pieces', 'Бойцы ходят, как шахматные фигуры'],
    ['howto.r2', 'Tap an enemy: you both throw, the bigger total wins', 'Нажми на врага: бросают оба, больший итог побеждает'],
    ['howto.r3', 'Defeat the King, or lead when time runs out', 'Сокруши короля или веди в счёте, когда выйдет время'],
    ['howto.c1.b', 'Troops move like chess pieces. A pawn on the far row becomes a Queen.', 'Бойцы ходят, как шахматные фигуры. Пешка, дошедшая до последнего ряда, становится ферзём.'],
    ['howto.c2.b', 'You throw, then they throw. Win by 8+: K.O. · by 2–7: big wound · close: graze · lose by 6+: miss · by 14+: backfire, you lose 1 ❤.', 'Ты бросаешь, затем враг. Перевес 8+: враг сражён · 2–7: тяжкая рана · почти поровну: ранение · отстал на 6+: промах · на 14+: отпор, ты теряешь 1 ❤.'],
    ['howto.c3.t', 'Bonuses', 'Преимущества'],
    ['howto.c4.t', 'Clock & points', 'Время и очки'],
    ['howto.c4.b', '5:00 per match. Beat the King to win at once. At 0:00 captures score ♟1 ♞3 ♝3 ♜5 ♛9, then the Kings duel for +5.', '5:00 на бой. Сразишь короля — победа сразу. В 0:00 считаются трофеи: ♟1 ♞3 ♝3 ♜5 ♛9, затем поединок королей за +5.'],
    ['howto.c5.b', 'A K.O. earns a ★. At ★★★ a troop becomes a Legend: +1\u00a0❤.', 'За каждого сражённого — ★. С ★★★ боец становится легендой: +1 ❤.'],
    ['howto.c6.b', 'A King survives his first deadly blow on 1 ❤.', 'Король переживёт первый смертельный удар и устоит с 1 ❤.'],
    ['howto.c7.b', '+1 each turn. Full bar = one ⚡ SPECIAL: +3 to your die, +1 ❤ damage, no backfire.', '+1 за ход. Полная шкала — один ⚡ натиск: +3 к броску, +1 ❤ урона, и отпора не будет.'],
    ['howto.c8.b', 'An arrow runs round the dial. Tap STOP on gold: +1 to your die.', 'Стрелка бежит по кругу. Нажми «СТОП» на золоте: +1 к броску.'],
    ['howto.lgCrit', 'K.O.', 'Выбит из боя'],
    ['sp.fx.v4', '+3 to your die · +1 ❤ · no backfire', '+3 к броску · +1 ❤ · без отпора'],
    // lessons
    ['tut.sub', '{n} lessons · 3 min', 'Уроков: {n} · 3 мин'],
    ['tut.move.b', 'Tap a troop, then a dot', 'Выбери бойца, затем точку'],
    ['tut.special.t', 'SPECIAL', 'НАТИСК'],
    ['tut.win.b', 'Beat the King, or lead on points', 'Сокруши короля или веди в счёте'],
    ['tut.ready', 'You\'re ready!', 'Ты готов к битве!'],
    ['tut.playNow', 'PLAY NOW', 'В БОЙ!'],
    ['tut.charge', 'Move to fill elixir: +1 each turn', 'Каждый ход — +1 эликсира'],
    ['tut.tapDot', 'Tap a dot to move', 'Нажми на точку, чтобы пойти'],
    ['tut.pct4', '{p}% = your chance to knock it out', '{p}% — шанс сразить врага'],
    ['tut.ko', 'K.O.! Your troop earns a ★', 'Враг сражён! Твой боец получает ★'],
    ['tut.wound', 'Wounded! One more blow finishes it', 'Ранен! Ещё один удар — и он падёт'],
    ['tut.backfire', 'Backfire! Your troop lost 1 ❤', 'Отпор! Твой боец теряет 1 ❤'],
    ['tut.hold4', 'Tap STOP when the arrow is on gold: +1 to your die', 'Нажми «СТОП» на золоте: +1 к броску'],
    ['tut.beatKing', 'Beat the King to win at once', 'Сразишь короля — сразу победишь'],
    ['tut.clockRule', 'No King down in 5:00? Captured pieces score points', 'Король устоял за 5:00? Считаем трофеи'],
    ['tut.meet', 'Your army', 'Твоё войско'],
    ['chooser.learn', 'LEARN IN 3 MIN', 'ОБУЧЕНИЕ · 3 МИН'],
    // army, hub, menus
    ['army.title', 'ARMY', 'ВОЙСКО'],
    ['hub.army', 'Army', 'Войско'],
    ['play.army', 'Army', 'Войско'],
    ['army.random', 'Random', 'Наугад'],
    ['a11y.prevArmy', 'Previous army', 'Предыдущее войско'],
    ['a11y.nextArmy', 'Next army', 'Следующее войско'],
    ['hub.seeArmy', 'See your army ›', 'Твоё войско ›'],
    ['hub.saved', 'Round {n} · vs {opp}', 'Ход {n} · {opp}'],
    ['top.round', 'ROUND {n}', 'ХОД {n}'],
    ['btn.resume', 'RESUME', 'ПРОДОЛЖИТЬ'],
    ['btn.playAgain', 'PLAY AGAIN', 'ЕЩЁ БОЙ'],
    ['pause.sure', 'Sure?', 'Уверен?'],
    ['set.battleAuto', 'After a battle', 'После схватки'],
    ['set.battleAuto.tap', 'Tap to continue', 'По нажатию'],
    ['set.battleAuto.a2', 'Auto after 2 s', 'Через 2 с'],
    ['set.battleAuto.a4', 'Auto after 4 s', 'Через 4 с'],
    ['view.classic', 'Classic', 'Фигуры'],
    ['view.classic.d', 'Real chess pieces', 'Обычные шахматные фигуры'],
    ['save.old', 'Old battle removed — new rules', 'Старая битва удалена: правила изменились'],
    ['match.captain', 'Captain', 'Предводитель'],
    ['role.leader', 'Leader', 'Предводитель'],
    ['match.koToWin', '{have}/{need} K.O. to win', 'Сражено: {have}/{need}'],
    // results and the final screen
    ['res.mvp', 'MVP', 'ГЕРОЙ БОЯ'],
    ['res.role.rivalMvp', 'Rival MVP', 'Герой соперника'],
    ['res.role.beaten', 'Defeated', 'Повержен'],
    ['res.kingWin', 'King defeated — instant win', 'Король повержен — мгновенная победа'],
    ['res.time', 'Time! Points decide', 'Время вышло! Решают очки'],
    ['res.tryEasy', 'Try Easy?', 'Сыграть на «Лёгком»?'],
    ['res.crowns', 'Crown target reached', 'Короны собраны'],
    ['res.guardKing', 'Guard your King: a ! at his feet means danger', 'Береги короля: «!» у его ног — угроза'],
    ['res.nextNormal', 'Two wins! Next: Normal', 'Две победы! Дальше — «Обычный»'],
    ['res.blocksN', '{n} blocks', 'Отражено: {n}'],
    ['res.blocks1', '1 block', 'Отражено: 1'],
    ['res.tradeSub', 'Even fight: nobody gave way', 'Равный бой: никто не уступил'],
    ['tally.none', 'No captures', 'Трофеев нет'],
    ['tally.subtotal', 'Subtotal', 'Сумма'],
    ['res.total', 'Total', 'Итого'],
    // character card and badges (labels with a colon avoid wrong number agreement: «Сражено: 5»)
    ['badge.star', 'K.O.s', 'Сражено'],
    ['badge.shield', 'Blocks', 'Отражено'],
    ['char.kos', '{n} K.O.', 'Сражено: {n}'],
    ['char.blocks', '{n} blocks', 'Отражено: {n}'],
    ['char.thisMatch', 'This match: {n} K.O.', 'В этом бою сражено: {n}'],
    ['char.career', 'Career: {b} battles · {k} K.O.', 'Битв: {b} · сражено: {k}'],
    ['char.noBattles', 'No battles yet', 'Ещё не бывал в бою'],
    ['char.armourText', 'Can\'t be K.O.\'d in one blow while unhurt', 'Пока невредим, одним ударом его не сразить'],
    ['char.armourBroken', 'Armour broken', 'Броня пробита'],
    ['sq.hearts', '{hp} of {max} hearts', 'Сердец: {hp} из {max}'],
    ['sw.P.s', 'Cheap and many. Becomes a Queen at the far end', 'Их много. Дойдёт до края доски — станет ферзём'],
    ['sw.P.w', '1 ❤ — falls to any hit', '1 ❤ — гибнет от любого удара'],
    ['sw.N.s', 'Jumps over troops. Great for surprise attacks', 'Прыгает через бойцов. Мастер внезапных ударов'],
    ['sw.B.w', 'Never leaves its square colour', 'Не покидает клеток своего цвета'],
    ['sw.K.s', 'Armour: can\'t fall to one blow while unhurt', 'Броня: пока невредим, одним ударом не сразить'],
    ['sw.K.w', 'Lose him and you lose', 'Пал король — проигран бой'],
    // history board
    ['hist.fact', 'Did you know?', 'А знаешь ли ты?'],
    ['hist.src.record', 'From records', 'По записям'],
    ['hist.src.chronicle', 'From chronicles', 'По летописям'],
    ['hist.src.legend', 'Legend', 'Предание'],
    ['hist.army.maurya', 'Legends of the Maurya across three generations', 'Предания Маурьев: три поколения'],
    // campaign
    ['camp.next', 'Next mission', 'Далее'],
    ['camp.kind.king', 'Topple', 'Сокруши'],
    ['camp.kind.mercy', 'Mercy', 'Пощади'],
    ['camp.star.roundsMax', 'Win within {n} rounds', 'Победи не позже {n}-го хода'],
    ['camp.star.kosNone', 'Knock out nobody', 'Никого не выбивай'],
    ['camp.nextMax', 'skill power-up', 'навык усилен'],
    ['obj.courier', 'Catch {name} in {n} rounds', 'Поймай: {name} · ходов: {n}'],
    // legacy battle cards: «K.O.» → «сразил»
    ['card.kachidoki.fx', 'K.O.: +2 Spirit', 'Сразил: +2 духа'],
    ['card.fushimiLastStand.fx', 'Survives one K.O.', 'Переживёт гибельный удар'],
    ['card.chandashokaRage.fx', '+15%; no K.O. hurts you', '+15%; не сразил — ранен сам'],
    ['card.lionCapital.fx', '+5%; K.O.: +1\u00a0★', '+5%; сразил: +1 ★'],
    ['card.kaliKill.fx', 'Hit = instant K.O.', 'Удар = враг сражён'],
    ['camp.objCourierLeft', 'Catch {name} · {n} rounds left', 'Поймай: {name} · осталось ходов: {n}']
  ]);
  // ===== /V42:ru =====
  // ===== V42:ru-review (RU copy edit after V42:ru: one term per concept, grammar, gender-neutral lines). EN copied verbatim. =====
  rows([
    // one form of the instant-kill band everywhere (chip, big word, legend); owner still picks the final word
    ['band.crit', 'Critical', 'Сокрушение'],
    ['fx.koF', 'K.O.!', 'СРАЖЕНА!'],
    ['band.graze', 'Graze', 'Ранение'],
    ['fx.word.graze', 'GRAZE', 'РАНЕНИЕ'],
    ['howto.c2.b', 'You throw, then they throw. Win by 8+: K.O. · by 2–7: big wound · close: graze · lose by 6+: miss · by 14+: backfire, you lose 1 ❤.', 'Ты бросаешь, затем враг. Перевес 8+: враг сражён · 2–7: удар · почти поровну: ранение · отстаёшь на 6+: промах · на 14+: отпор, ты теряешь 1 ❤.'],
    ['fx.legend.crit', 'CRIT · K.O.', 'СОКРУШЕНИЕ · сражён'],
    // rules: «как» of manner takes no comma; hit+heavy (2–7) is a wound, not only a «тяжкая рана»; one tense
    ['howto.r1', 'Troops move like chess pieces', 'Бойцы ходят как шахматные фигуры'],
    ['howto.r2', 'Tap an enemy: you both throw, the bigger total wins', 'Нажми на врага: бросают оба, побеждает больший итог'],
    ['howto.c1.b', 'Troops move like chess pieces. A pawn on the far row becomes a Queen.', 'Бойцы ходят как шахматные фигуры. Пешка, дошедшая до последнего ряда, становится ферзём.'],
    ['howto.c2.b', 'You throw, then they throw. Win by 8+: K.O. · by 2–7: big wound · close: graze · lose by 6+: miss · by 14+: backfire, you lose 1 ❤.', 'Ты бросаешь, затем враг. Перевес 8+: враг сражён · 2–7: рана · почти поровну: ранение · отстаёшь на 6+: промах · на 14+: отпор, ты теряешь 1 ❤.'],
    ['rule.oneLine', 'Both fighters throw a die and add their strength. Win big for a K.O.; lose by 6 or more and you miss; by 14 or more it backfires.', 'Оба бойца бросают кубик и прибавляют свою силу. Большой перевес — враг сражён; отстаёшь на 6 и больше — промах; на 14 и больше — враг даёт отпор.'],
    ['howto.lgCrit', 'K.O.', 'Снят с доски'],   // the legend head already reads «СРАЖЁН»; «Выбит» was the campaign's other K.O. verb
    ['howto.r3b', 'Defeat the King, or get 7 👑', 'Сокруши короля или набери 7 👑'],
    ['guide.goal', 'Get {n} 👑 or beat the King', 'Набери {n} 👑 или сокруши короля'],
    // the special button reads «НАТИСК» with no ⚡, so the hints quote the button as it is
    ['fx.tapSpecial', 'Pick ⚡ SPECIAL', 'Выбери «НАТИСК»'],
    ['elixir.howto', 'Full? Attack and pick ⚡ SPECIAL', 'Шкала полна? Атакуй и выбери «НАТИСК»'],
    ['elixir.tipFull', 'Elixir full! Attack an enemy and pick ⚡ SPECIAL.', 'Эликсир полон! Атакуй врага и выбери «НАТИСК».'],
    // lessons
    ['tut.charge', 'Move to fill elixir: +1 each turn', 'Каждый ход — +1 к эликсиру'],
    ['tut.clockRule', 'No King down in 5:00? Captured pieces score points', 'Короли выстояли 5:00? Считаем трофеи'],
    ['tut.armour', 'Armour! The King needs 2 hits', 'Броня! Короля не сразить одним ударом'],
    // battle strips (nowrap, 130 px at 360×640, 10 px font): «всё — сражён» / «не сразить» read as broken Russian; «Твой кубик: 12+ — без раны» measured 134 px
    ['fx.stripNone', 'Their die: no K.O.', 'Их кубик: сразить нельзя'],
    ['fx.stripAll', 'Their die: all K.O.', 'Их кубик: не спасёт'],
    ['fx.stripMe', 'Your die: {f}+ = safe', 'Твой кубик: {f}+ — жив'],
    ['fx.stripMeW', 'Your die: {f}+ = no wound', 'Твой кубик: {f}+ — цел'],
    // K.O. is «сразить» across the game (the campaign said «выбей»); kosNone says it the epic way
    ['camp.kind.capture', 'Capture', 'Срази'],
    ['camp.star.ko', 'Knock out {name}', 'Срази: {name}'],
    ['camp.star.kosNone', 'Knock out nobody', 'Пощади всех врагов'],
    ['camp.star.kosMax', 'Knock out {n} or fewer', 'Срази не больше {n}'],
    ['camp.star.kosMin', 'Knock out {n} or more', 'Срази хотя бы {n}'],
    // a fallen hero may be a woman (Komatsu-hime): no masculine «Пал»
    ['camp.end.fallen', '{name} has fallen.', 'Не уберегли: {name}'],
    ['camp.whyFell', '{name} fell', 'Не уберегли: {name}'],
    ['camp.wantedInfo', 'Wanted: the higher it climbs, the more bounty hunters join your fights', 'Розыск: чем выше награда, тем больше охотников за головами в твоих боях'],
    // one word per concept: a match is «бой», the leader is «предводитель», a deadly blow is «смертельный»
    ['char.career', 'Career: {b} battles · {k} K.O.', 'Боёв: {b} · сражено: {k}'],
    ['res.reasonLeader', 'The leader has fallen', 'Предводитель пал'],
    ['obj.leader', 'Defeat {name} or half their army', 'Цель: {name} или половина войска'],
    ['card.fushimiLastStand.fx', 'Survives one K.O.', 'Переживёт смертельный удар'],
    // «ДАЛЕЕ» everywhere (tut.next, camp.continue); «НАЖМИ, ЧТОБЫ ПРОДОЛЖИТЬ» wraps to two lines in the 328 px button
    ['fx.continue', 'CONTINUE', 'ДАЛЕЕ'],
    ['fx.tap', 'TAP TO CONTINUE', 'НАЖМИ — ДАЛЕЕ']
  ]);
  // ===== /V42:ru-review =====
  // ===== V5:board (view toggle under the board, board mode V1 / V2, the general advisor) =====
  rows([
    ['bm.title', 'BOARD', 'ПОЛЕ'],
    ['bm.set', 'Board mode', 'Режим поля'],
    ['bm.v1.l', 'V1', 'Вид 1'],
    ['bm.v2.l', 'V2', 'Вид 2'],
    ['bm.v1.d', 'One view for every piece', 'Один вид для всех фигур'],
    ['bm.v2.d', 'Whoever moves sees chess pieces; the rest stay heroes', 'Кто ходит — видит шахматные фигуры, остальные — герои'],
    ['bm.toast1', 'Board 1: one view for everyone', 'Поле 1: один вид для всех'],
    ['bm.toast2', 'Board 2: the side to move turns into chess pieces', 'Поле 2: кто ходит — тот в шахматных фигурах'],
    ['adv.set', 'General\'s advice', 'Советы генерала']
  ]);
  // ===== /V5:board =====
  // ===== V2:ui (docs/V2-mechanics.md §5–§8: the MECHANICS toggle, the General's gifts, the Kings' roll, badges, class skills) =====
  rows([
    ['mech.set', 'Mechanics', 'Механика'],
    ['mech.v1.d', 'Classic rules: every class differs, elixir and hero supers', 'Классика: у каждого класса свои силы, эликсир и суперудары героев'],
    ['mech.v2.d', 'Equal troops that grow: ranks, armour, gifts, class skills', 'Равные бойцы растут: ранги, броня, дары, умения классов'],
    ['gf.title', 'The General\'s Gifts', 'Дары генерала'],
    ['gf.sub', 'Award the badges of valour: the sword strikes harder, the shield holds firm.', 'Вручи знаки доблести достойным: меч — сила удара, щит — стойкость.'],
    ['gf.random', 'Random', 'Распределить случайно'],
    ['gf.go', 'To battle!', 'В бой!'],
    ['gf.sword1', 'Sword for a pawn', 'Меч — пешке'],
    ['gf.shield1', 'Shield for a pawn', 'Щит — пешке'],
    ['gf.sword2', 'Sword for a rook, bishop or knight', 'Меч — ладье, слону или коню'],
    ['gf.shield2', 'Shield for a rook, bishop or knight', 'Щит — ладье, слону или коню'],
    ['gf.cat1', 'Pawn', 'Пешке'],
    ['gf.cat2', 'Rook · Bishop · Knight', 'Ладье · слону · коню'],
    ['gf.hint', 'Drag a banner onto a troop — or tap a banner, then a troop', 'Перетащи знамя на бойца — или нажми знамя, затем бойца'],
    ['gf.left', 'Gifts left: {n}', 'Осталось даров: {n}'],
    ['gf.ready', 'All gifts awarded!', 'Все дары вручены!'],
    ['gf.bad', 'This gift is for another troop', 'Этот дар — другому бойцу'],
    ['gf.placed', '{gift}: {name}', '{gift}: {name}'],
    ['gf.player', 'Player {n} · {army}', 'Игрок {n} · {army}'],
    ['gf.sword', 'Sword: +1 to the attack roll', 'Меч: +1 к броску атаки'],
    ['gf.shield', 'Shield: 1 armour (+1 defence)', 'Щит: 1 броня (+1 к защите)'],
    ['kr.title', 'Who moves first?', 'Кто ходит первым?'],
    ['kr.sub', 'The Kings throw the die: the higher number moves first', 'Короли бросают кость: у кого больше — тот ходит первым'],
    ['kr.first', '{army} moves first!', '{army} ходит первым!'],
    ['kr.tie', 'A tie — throw again!', 'Ничья — ещё бросок!'],
    ['kr.you', 'You', 'Вы'],
    ['kr.q1', 'Fortune rides with me!', 'Удача со мной!'],
    ['kr.q2', 'Follow my lead!', 'За мной!'],
    ['kr.q3', 'The first blow is mine.', 'Первый удар — мой.'],
    ['kr.q4', 'Heaven has chosen.', 'Небо сделало выбор.'],
    ['kr.q5', 'Ready the ranks!', 'Строиться!'],
    ['kr.q6', 'Watch and learn.', 'Смотри и учись.'],
    ['v2.badge.rank', 'Rank {n}', 'Ранг {n}'],
    ['v2.badge.pips', 'Armour {n}', 'Броня {n}'],
    ['v2.badge.sword', 'The General\'s sword: +1 attack', 'Меч генерала: +1 к атаке'],
    ['v2.badge.shield', 'The General\'s shield', 'Щит генерала'],
    ['v2.badge.grit', 'Grit: +2 on the next attack', 'Злость: +2 к следующей атаке'],
    ['v2.badge.fame', 'Named veteran: a bounty on its head (+2 to hit it)', 'Именитый ветеран: за его голову награда (+2 к удару по нему)'],
    ['v2.badge.exposed', 'Exposed: −2 defence until its side moves', 'Открыт: −2 к защите до своего хода'],
    ['v2.badge.stand', 'Last stand: +2 defence against the next blow', 'Последний рубеж: +2 к защите от следующего удара'],
    ['v2.badge.banner', 'Under the Banner: +1 defence', 'Под знаменем: +1 к защите'],
    ['sk2.why.used', 'Already used this match', 'Уже использовано в этом бою'],
    ['sk2.why.noJump', 'Needs a leap over a piece', 'Нужен прыжок через фигуру'],
    ['sk2.why.adjacent', 'Only from range', 'Только издали'],
    ['sk2.once', 'Once per match', 'Раз за бой'],
    ['v2.lines', 'Modifiers', 'Поправки'],
    // QA fixes (V2 (docs/V2-mechanics.md) §3–§5, §7, §8): settings words, the V2 character card, growth notices, skill hints
    ['mech.v1.s', 'Classic', 'Классика'],
    ['mech.v2.s', 'Growth', 'Рост'],
    ['mech.next', 'New rules start with the next match', 'Новые правила — со следующего боя'],
    ['mech.now', 'This match: {v}', 'Этот бой: {v}'],
    ['v2.cc.rank', 'Rank', 'Ранг'],
    ['v2.cc.xp', 'XP {xp} / {next}', 'Опыт {xp} / {next}'],
    ['v2.cc.career', 'Career: {rank}', 'Карьера: {rank}'],
    ['v2.sw.Q.s', 'The strongest mover on the board (no class skill)', 'Самая подвижная фигура (без умения класса)'],
    ['v2.sw.P.w', 'One step at a time; a lone pawn has no Spear wall', 'Ходит по шагу; в одиночку — без стены копий'],
    ['v2.sw.N.w', 'Short reach: has to leap into the fight', 'Бьёт вблизи — надо впрыгнуть в бой'],
    ['v2.sw.B.w', 'Diagonals only: half the board is out of reach', 'Только диагонали: полдоски ему недоступно'],
    ['v2.sw.R.w', 'Slow to get out from behind the pawns', 'Медленно выходит в бой из-за пешек'],
    ['v2.sw.Q.w', 'Every attack leaves her exposed (−2 defence)', 'После каждой атаки открыта (−2 к защите)'],
    ['v2.sw.K.w', 'If he falls, the battle is lost; cornered, he is easier to hit (+2)', 'Падёт король — бой проигран; в западне по нему легче попасть (+2)'],
    ['v2.ev.rank', 'Rank {n}!', 'Ранг {n}!'],
    ['v2.ev.fame', '{name} is a named veteran now: a bounty on its head!', '{name} — именитый ветеран: за его голову награда!'],
    ['v2.ev.slayer', '{name} slays {victim}: bounty +{xp} XP', '{name} сразил {victim}: награда +{xp} опыта'],
    ['v2.ev.pip', '+1 armour', '+1 броня'],
    ['v2.ev.crack', 'Armour cracked', 'Броня треснула'],
    ['v2.ev.stand', '{name}: last stand! +2 defence', '{name}: последний рубеж! +2 к защите'],
    ['v2.ev.banner', 'Under the Banner: +1 defence ({n})', 'Под знаменем: +1 к защите ({n})'],
    ['v2.rib.fame', 'Named veteran!', 'Именитый ветеран!'],
    ['v2.rib.slayer', 'Slayer!', 'Победитель героя!'],
    ['v2.q.stand', 'Not one step back!', 'Ни шагу назад!'],
    ['v2.q.slayer', 'Their champion falls to me!', 'Их герой пал от моей руки!'],
    ['sk2.why.noGain', 'Gains nothing here: keep it for later', 'Здесь ничего не даст — прибереги'],
    ['sk2.nobf', 'no backfire', 'без отпора'],
    ['res.careerUp', '{name} · career rank: {rank}!', '{name} · звание за карьеру: {rank}!'],
    // V2 «mayhem» (2026-12-04): named ranks, Legend → Queen, the recovery rule, the 🩸 badge
    ['rank.t1', 'Battle-tested', 'Обстрелянный'],
    ['rank.t2', 'Seasoned', 'Бывалый'],
    ['rank.t3', 'Veteran', 'Ветеран'],
    ['rank.t4', 'Legend', 'Легенда'],
    ['rank.t5', 'Immortal of History', 'Бессмертный'],
    ['v2.ev.queen', '{name}, a Legend, is crowned a Queen!', '{name}, легенда, коронован ферзём!'],
    ['v2.ev.recover', 'Recovering: no strike back next turn', 'Оправляется: не ответит обидчику'],
    ['v2.tag.recover', 'recovering', 'оправляется'],
    ['v2.badge.blood', 'Wounded: {n} ❤ lost', 'Ранен: потеряно {n} ❤'],
    ['v2.rib.queen', 'Crowned a Queen!', 'Коронован ферзём!']
  ]);
  // ===== /V2:ui =====
  // ===== V3 "Brawl" (docs/V3-mechanics.md §11, §12; rows from docs/V3-quips.js V3_I18N + the HUD extras) =====
  rows([
    ['mech.v3.s', 'Brawl', 'Свалка'],
    ['mech.v3.d', 'A 3-minute brawl: chess opening, then theft, recruits, spells and wild weather', 'Свалка на 3 минуты: шахматный дебют, потом кражи, вербовка, чары и буйная погода'],
    ['mech.v4.s', 'Wheels', 'Колесо'],
    ['mech.v4.d', 'Brawl rules, but no dice: the attacker stops a wheel of strikes, the defender a wheel of guards', 'Правила Свалки, но без кубиков: атакующий крутит колесо ударов, защитник — колесо защит'],
    ['wh.tap', 'TAP', 'ЖМИ'],
    ['wh.strike', 'Strike', 'Удар'],
    ['wh.special', 'Special', 'Супер'],
    ['wh.crush', 'Crush', 'Удар'],
    ['wh.slash', 'Slash', 'Рубка'],
    ['wh.feint', 'Feint', 'Финт'],
    ['wh.block', 'Block', 'Блок'],
    ['wh.dodge', 'Dodge', 'Уклон'],
    ['wh.parry', 'Parry', 'Отбив'],
    ['wh.open', 'Open', 'Открыт'],
    ['wh.att', 'ATTACK', 'АТАКА'],
    ['wh.def', 'DEFENCE', 'ЗАЩИТА'],
    ['wh.hint', 'Tap to stop the wheel — the sector under the pointer is your strike', 'Жми — колесо встанет, удар под стрелкой твой'],
    ['wh.defHint', 'Your guard: tap to stop the wheel!', 'Твоя защита: жми, чтобы остановить колесо!'],
    ['wh.r.ko', 'K.O.', 'НОКАУТ'],
    ['wh.r.wound', 'wound', 'ранение'],
    ['wh.r.miss', 'miss', 'мимо'],
    ['wh.r.blocked', 'blocked', 'блок'],
    ['wh.r.counter', 'counter!', 'контрудар!'],
    ['wh.vs', '{a} vs {d} → {r}', '{a} против «{d}» → {r}'],
    // V4 debug round: the result word comes from the wheels (a lethal wound is a K.O.), never from a dice band
    ['wh.r.woundKo', 'wound → K.O.', 'ранение → нокаут'],
    ['wh.r.counterKo', 'counter → K.O.!', 'контрудар → нокаут!'],
    ['wh.word.ko', 'K.O.!', 'НОКАУТ!'],
    ['wh.word.wound', 'WOUND!', 'РАНЕНИЕ!'],
    ['wh.word.miss', 'MISS!', 'МИМО!'],
    ['wh.word.blocked', 'BLOCKED!', 'БЛОК!'],
    ['wh.word.counter', 'COUNTER!', 'КОНТРУДАР!'],
    ['m3.kill.plus', '+1 taken', '+1 съедено'],
    ['m3.tally.value', 'Value taken', 'Ценность съеденного'],
    ['m3.res.timeValue', 'Time! Pieces taken are level — the value of the pieces taken decides', 'Время! Фигур съедено поровну — решает их ценность'],
    ['m3.act.recruit', 'Recruit', 'Завербовать'],
    ['m3.act.reserve', 'Reserve', 'Резерв'],
    ['m3.act.spell', 'Spell', 'Чары'],
    ['m3.act.skill', 'Skill', 'Умение'],
    ['m3.act.super', 'Super', 'Суперудар'],
    ['m3.gold', '{n} gold', '{n} золота'],
    ['m3.rec.ok', 'Joins your side!', 'Переходит к вам!'],
    ['m3.rec.fail', 'Refused', 'Отказался'],
    ['m3.rec.left', 'Recruits left: {n}', 'Вербовок осталось: {n}'],
    ['m3.res.title', 'Call a reserve', 'Вызвать резерв'],
    ['m3.res.slots', 'Reserves left: {n}', 'Резерв: осталось {n}'],
    ['m3.res.pick', 'Tap a lit square on your half', 'Нажмите светлую клетку на своей половине'],
    ['m3.res.poor', 'Not enough gold', 'Не хватает золота'],
    ['m3.promo.title', 'Veteran! Choose a new class', 'Ветеран! Выберите новый класс'],
    ['m3.promo.queen', 'Crown a Queen?', 'Короновать ферзём?'],
    ['m3.promo.keep', 'Stay as is', 'Остаться'],
    ['m3.rank.5', 'Immortal of History', 'Бессмертный'],
    ['m3.st.mired', 'Mired', 'Увяз'],
    ['m3.st.stunned', 'Stunned', 'Оглушён'],
    ['m3.st.daze', 'Wounded: sits out its next turn', 'Ранен: пропускает свой следующий ход'],
    ['m3.st.bound', 'Bound', 'Связан'],
    ['m3.st.cursed', 'Cursed', 'Проклят'],
    ['m3.st.recover', 'recovering', 'оправляется'],
    ['m3.line.mud', 'Mud', 'Грязь'],
    ['m3.line.fog', 'Fog', 'Туман'],
    ['m3.line.bound', 'Bound', 'Связан'],
    ['m3.line.curse', 'Curse', 'Проклятие'],
    ['m3.line.charge', 'Charge', 'Наскок'],
    ['m3.line.super', 'Super', 'Суперудар'],
    ['m3.line.mired', 'Mud', 'Грязь'],
    ['m3.line.theft', 'Theft', 'Кража'],
    ['m3.rank.up', '{stars} {title} · attack +{n}', '{stars} {title} · атака +{n}'],
    ['m3.rank.atk', 'Attack +{n} from rank', 'Атака +{n} за ранг'],
    ['m3.spell.random', 'Strikes a random 3×3 of the enemy army · wounds only, never the King', 'Бьёт по случайному квадрату 3×3 вражеской армии · только ранит, короля не трогает'],
    ['m3.spell.ready', 'Spell ready', 'Чары готовы'],
    ['m3.spell.hint', 'Spell ready — tap the icon to cast it', 'Заклинание готово — нажми на значок, чтобы применить'],
    ['m3.spell.next', 'Next spell in {s} s', 'Чары через {s} с'],
    ['m3.skill.none', 'No skill for this troop now', 'У этого бойца сейчас нет умения'],
    ['m3.act.attack', 'Attack', 'Атака'],
    ['m3.cast', 'Cast', 'Колдовать'],
    ['m3.cancel', 'Cancel', 'Отмена'],
    ['m3.lockedBrawl', 'Opens with the Brawl (0:30)', 'Откроется со свалкой (0:30)'],
    ['m3.lockedRecruit', 'Recruit opens at {n}', 'Вербовка — с {n}'],
    // V3 QA fixes: the super row's reasons, the time-up score (troops on the board + bounty)
    ['sk2.why.locked', 'Elixir unlocks with the Brawl (0:30)', 'Эликсир — со свалкой (0:30)'],
    ['sk2.why.fog', 'Volleys cannot fly into or out of fog', 'Залп не летит в туман и из тумана'],
    ['m3.tally.title', 'Score', 'Счёт'],
    ['m3.tally.eaten', 'Pieces taken', 'Съеденные фигуры'],
    ['m3.tally.kills', 'Taken', 'Съедено'],
    ['m3.res.time', 'Time! Pieces taken decide', 'Время! Решает число съеденных фигур'],
    ['m3.tally.board', 'Troops on the board', 'Войска на доске'],
    ['m3.tally.bounty', 'Bounty', 'Награды'],
    ['m3.tally.troops', 'Troops', 'Войска'],
    ['m3.tally.none', 'No troops left', 'Войск не осталось'],
    ['m3.cc.wins', 'Wins this match: {n}', 'Побед в этом бою: {n}'],
    ['m3.sw.P.s', 'Spear wall: +2 defence next to a friendly pawn (once a phase, by itself)', 'Стена копий: +2 к защите рядом со своей пешкой (раз за фазу, сама)'],
    ['m3.sw.N.s', 'Charge: +2 to an attack that leaps over a piece (once a phase)', 'Наскок: +2 к атаке с прыжком через фигуру (раз за фазу)'],
    ['m3.sw.B.s', 'Volley: strike from range without moving in, no backfire (once a phase)', 'Залп: удар издали, не входя на клетку, без отпора (раз за фазу)'],
    ['m3.sw.R.s', 'Ram: any landed blow is a K.O. (once a phase)', 'Таран: любой попавший удар сражает (раз за фазу)'],
    ['m3.sw.Q.s', 'Moves like a queen: reaches any troop in a straight line', 'Ходит как ферзь: достаёт любого по прямой'],
    ['m3.sw.K.s', 'Banner: friends next to him get +1 defence (once a phase). Royal armour saves him once', 'Знамя: свои рядом получают +1 к защите (раз за фазу). Царская броня спасёт его один раз'],
    ['m3.sw.w', '2 ❤ and no armour: about three blows in four take it down', '2 ❤ и без брони: примерно три удара из четырёх его сражают'],
    ['m3.sw.K.w', '3 ❤, no defence bonus, every blow deals 1. If he falls, you lose', '3 ❤, без бонуса к защите, каждый удар снимает 1. Падёт — проигрыш'],
    ['m3.spell.none', 'No enemy for the spell there', 'Там чарам не по кому бить'],
    ['m3.spell.used', 'Spell used: one per match', 'Чары использованы: одни на матч'],
    ['m3.spell.empty', 'No charge: the next comes with the next tick', 'Заряда нет: следующий — на следующей отметке'],
    ['m3.spell.foe', 'Enemy spell: {name}', 'Вражеские чары: {name}'],
    ['m3.events', 'Events', 'События'],
    ['m3.turns', '{n} turns', 'ходов: {n}'],
    ['m3.res.none', 'No reserve slots left', 'Резерв исчерпан'],
    ['m3.res.nowhere', 'No square to drop it on', 'Некуда поставить'],
    ['m3.res.done', 'Reserve called in!', 'Резерв на поле!'],
    ['m3.need', 'need {n}+', 'нужно {n}+'],
    ['m3.margin', 'margin {n}', 'разница {n}'],
    ['m3.hist', '{name} enters history!', '{name} входит в историю!'],
    ['m3.legend', '{name} is a Legend: 3 hearts', '{name} — легенда: 3 сердца'],
    ['m3.lift', 'No legal move: statuses lifted', 'Ходов нет: путы сняты'],
    ['m3.backfire', 'Backfire! −1', 'Осечка! −1'],
    ['m3.skill.passive', 'Passive: works by itself', 'Пассивно: срабатывает само'],
    ['m3.skill.ready', '{name}: arm it in the battle window', '{name}: включите в окне боя'],
    ['m3.skill.pick', 'Select a troop to see its skill', 'Выберите бойца, чтобы увидеть умение'],
    ['m3.elixir.locked', 'Elixir unlocks with the Brawl (0:30)', 'Эликсир — со свалкой (0:30)'],
    ['m3.elixir.ready', 'Super ready: arm it in the battle window', 'Суперудар готов: включите в окне боя'],
    ['m3.score', 'Score {n}', 'Очки {n}'],
    ['m3.drop.who', '{army} calls a reserve', '{army}: резерв на поле'],
    ['m3.promo.free', 'Free · heals to full', 'Бесплатно · полное лечение'],
    ['m3.st.robbed', 'Robbed: the purse is gone', 'Ограблен: кошелька больше нет'],
    ['m3.st.telegraph', 'Something lands here next turn', 'Здесь что-то грянет через ход'],
    ['m3.wx.water', 'Water: no entry', 'Вода: не войти'],
    // V3 round 2 (owner 2026-12-04): the battle window's STRIKE / DECEPTION sections, auto-loot, the reserve strip, promotions
    ['m3.sec.strike', 'Strike', 'Удар'],
    ['m3.sec.deceit', 'Deception', 'Обман'],
    ['m3.opt.plain', 'Strike', 'Удар'],
    ['m3.opt.recruit', 'Recruit', 'Перекуп'],
    ['m3.opt.hire', 'Hire', 'Нанять'],
    ['m3.hired', 'Mercenary', 'Наёмник'],
    ['m3.opt.hireN', 'Hire for {n} 🪙', 'Нанять за {n} 🪙'],
    ['m3.opt.hireLine', 'Pay the NPC: it joins your side at once', 'Заплати — и наёмник сразу на твоей стороне'],
    ['m3.hire.log', '{name} hired for {n} 🪙', '{name}: нанят за {n} 🪙'],
    ['m3.opt.okP', 'Success {p}%', 'Успех {p}%'],
    ['m3.opt.landP', 'Hit {p}%', 'Попадание {p}%'],
    ['m3.opt.bfP', 'Caught {p}%', 'Поймают {p}%'],
    ['m3.why.gold', 'Not enough coins', 'Не хватает монет'],
    ['m3.opt.recLine', 'Turn this enemy to your side', 'Переманить врага на свою сторону'],
    ['m3.why.locked', 'Unlocks at the Brawl', 'Откроется в Драке'],
    ['m3.why.recLocked', 'Recruit unlocks at {n}', 'Перекуп откроется в {n}'],
    ['m3.why.range', 'Out of reach', 'Не достать'],
    ['m3.why.reach', 'Cannot strike it from here', 'Отсюда не ударить'],
    ['m3.why.max', 'No recruits left this match', 'Перекупы кончились'],
    ['m3.why.tried', 'Already refused you', 'Уже отказал вам'],
    ['m3.why.queenCap', 'Two Queens already', 'Уже два ферзя'],
    ['m3.why.status', 'Cannot act now', 'Сейчас не может'],
    ['m3.why.recover', 'Still recovering from it', 'Ещё не оправился'],
    ['m3.why.targetKing', 'A King cannot be bought', 'Короля не перекупить'],
    ['m3.why.king', 'The King does not haggle', 'Король не торгуется'],
    ['m3.w.recOk', 'Recruited!', 'Перекуплен!'],
    ['m3.w.recFail', 'Refused', 'Отказ'],
    ['m3.w.caught', 'Caught!', 'Пойман!'],
    ['m3.w.sub.recOk', 'joins your army', 'переходит к вам'],
    ['m3.w.sub.foeRec', 'goes over to the enemy', 'перешёл к врагу'],
    ['m3.w.sub.caught', 'the go-between takes a blow', 'посредник получил удар'],
    ['m3.loot', '+{n} for the kill', '+{n} за победу'],
    // V3 round 5 (owner): V2's bounty hunt, neutral NPCs in Mayhem, kill-only coins, purchase alerts
    ['m3.bounty.ann', 'Bounty on {name}: {n} coins to its killer', 'Награда за голову: {name} · {n} монет убийце'],
    ['m3.score.a11y', 'Score: you {a}, enemy {b}', 'Счёт: вы {a}, враг {b}'],
    ['m3.npc.leave', '{name} leaves the field', '{name} покидает поле'],
    ['m3.hunt.rib', 'Bounty hunter!', 'Охотник за головами!'],
    ['m3.hunt.q', 'Bounty hunter! The reward is mine.', 'Охотник за головами! Награда моя.'],
    ['m3.hunt.log', 'Bounty claimed: {name} · +{n}', 'Награда получена: {name} · +{n}'],
    ['m3.afford', 'Can hire: {name} — {n} 🪙', 'Можно нанять: {name} — {n} 🪙'],
    ['m3.npc.title', 'Neutral', 'Нейтрал'],
    ['m3.npc.robber', 'Robber', 'Разбойник'],
    ['m3.npc.thief', 'Thief', 'Вор'],
    ['m3.npc.thug', 'Thug', 'Громила'],
    ['m3.npc.monk', 'Monk', 'Монах'],
    ['m3.npc.speller', 'Speller', 'Колдун'],
    ['m3.npc.ann', '{title} {name} enters the fray!', '{title} {name} врывается в бой!'],
    ['m3.npc.gone', '{name} is driven off', '{name} повержен'],
    ['m3.cc.bounty', 'Bounty: {n} coins', 'Награда: {n} монет'],
    ['m3.cc.npc', 'Purse: {n} coins', 'Кошелёк: {n} монет'],
    ['m3.st.bounty', 'Named veteran: +2 to hit it, a bounty for its killer', 'Именитый ветеран: +2 к удару по нему, награда убийце'],
    ['m3.coins', 'Coins: {n}', 'Монеты: {n}'],
    ['m3.res.lock', '{n} coins to unlock', 'Нужно {n} монет'],
    ['m3.res.strip', 'Reserves', 'Резерв'],
    ['promo.ann', 'Promoted!', 'Повышение!'],
    ['promo.ann.to', '{name} becomes a {cls}', '{name}: теперь {cls}'],
    ['promo.ann.stay', '{name} stays as is', '{name} остаётся как есть']
  ]);
  // ===== V5:engine (docs/V5-supers.md §1, §3.7: super type names and effect lines; hero names/lines live in data.js HERO_SUPER) =====
  rows([
    ['sup.t.aim', 'Thrust', 'Выпад'],
    ['sup.t.pierce', 'Pierce', 'Пробой'],
    ['sup.t.dmg', 'Heavy Hand', 'Тяжёлая рука'],
    ['sup.t.sure', 'Sure Hit', 'Наверняка'],
    ['sup.t.reroll', 'Second Try', 'Вторая попытка'],
    ['sup.t.exec', 'Finisher', 'Добивание'],
    ['sup.t.heal', 'Second Wind', 'Второе дыхание'],
    ['sup.t.ward', 'Ward', 'Заслон'],
    ['sup.t.volley', 'Volley', 'Залп'],
    ['sup.t.stun', 'Stun', 'Оглушение'],
    ['sup.t.charge', 'Charge', 'Натиск'],
    ['sup.fx.aim', '+3 to your die · no backfire', '+3 к броску · без осечки'],
    ['sup.fx.pierce', 'Ignores their defence · +1 · no backfire', 'Сквозь защиту · +1 · без осечки'],
    ['sup.fx.dmg', '+1 to your die · +1 ❤ damage', '+1 к броску · +1 ❤ урона'],
    ['sup.fx.sure', 'Misses become wounds · no backfire', 'Промах станет ранением · без осечки'],
    ['sup.fx.reroll', 'Miss or backfire? Both dice throw again, once', 'Промах или осечка? Оба кубика ещё раз, один раз'],
    ['sup.fx.exec', '+1 · +5 against a wounded foe · no backfire', '+1 · по раненому +5 · без осечки'],
    ['sup.fx.heal', '+2 · no backfire · land it: you +1 ❤', '+2 · без осечки · попал — тебе +1 ❤'],
    ['sup.fx.ward', '+1 · no backfire · defence +2 until your next turn', '+1 · без осечки · защита +2 до твоего хода'],
    ['sup.fx.volley', '+2 · no backfire · land it: a neighbour −1 ❤', '+2 · без осечки · попал — соседу −1 ❤'],
    ['sup.fx.stun', '+2 · no backfire · wounded foe skips its turn', '+2 · без осечки · раненый враг пропустит ход'],
    ['sup.fx.charge', '+3 to your die · +1 ❤ · no backfire', '+3 к броску · +1 ❤ · без осечки'],
    ['sup.kingImmune', 'Kings don\'t get stunned', 'Королей не оглушают']
  ]);
  // ===== /V5:engine =====
  // ===== V5:battle (battle window: option row, elixir strip, read beat zones, after-effects; docs/V5-supers.md §3.7) =====
  rows([
    ['sup.plain', 'STRIKE', 'УДАР'],
    ['sup.row', 'Super', 'Приём'],
    ['sup.cost', '{n} elixir', 'эликсир: {n}'],
    ['sup.need', 'Need {n} more elixir', 'Нужно ещё эликсира: {n}'],
    ['sup.again', 'AGAIN!', 'ЕЩЁ РАЗ!'],
    ['sup.ward', 'Ward +2', 'Заслон +2'],
    ['sup.stunned', 'Stunned!', 'Оглушён!'],
    ['sup.splash', 'Splash −1 ❤', 'Задело −1 ❤'],
    ['sup.heal', '+1 ❤', '+1 ❤'],
    ['fx.elixir', 'Elixir', 'Эликсир'],
    ['v5b.att.ko', 'K.O.!', 'Сразил!'],
    ['v5b.att.wound', 'Wounded them', 'Ранил!'],
    ['v5b.att.none', 'Miss', 'Промах'],
    ['v5b.att.backfire', 'Bounced back', 'Отпор!'],
    ['v5b.def.ko', 'Struck down', 'Сражён'],
    ['v5b.def.wound', 'Wound', 'Ранение'],
    ['v5b.def.none', 'Blocked!', 'Отбил!'],
    ['v5b.def.backfire', 'Hit back!', 'Дал отпор!'],
    ['v5b.hp', '−{n} ❤', '−{n} ❤'],
    ['v5b.noDmg', 'No damage', 'Без урона'],
    ['v5b.armour', 'Armour cracked', 'Броня треснула']
  ]);
  // ===== /V5:battle =====
  // ===== V5:generals (owner: the RU bullseye idiom is gone from the perfect-throw chips; the generals' banter lives in js/data-generals.js) =====
  rows([
    ['fx.perfect', 'PERFECT +1', '+1'],
    ['fx.perfectChip', 'Perfect +1', 'Точно +1'],
    ['pow.label', 'Perfect', 'Точный бросок']
  ]);
  // ===== /V5:generals =====
  // ===== V52:speed (owner: «всё очень долго» — the battle screen closes by itself, quick by default) =====
  rows([
    ['set.battleAuto.quick', 'Auto · quick', 'Само · быстро'],
    ['set.battleAuto.slow', 'Auto · slow', 'Само · медленно'],
    ['set.battleAuto.tapShort', 'On tap', 'По нажатию']
  ]);
  // ===== /V52:speed =====
  // ===== Game mode (Classic / Auto Battle) =====
  rows([
    ['play.set', 'Game mode', 'Режим игры'],
    ['play.classic', 'Classic', 'Классика'],
    ['play.auto', 'Auto Battle', 'Автобитва'],
    ['play.classic.d', 'You move every piece yourself.', 'Каждый ход делаешь сам.'],
    ['play.auto.d', 'Both armies fight at once, in real time. Play cards with elixir and give orders.', 'Оба войска бьются одновременно. Играй карты за эликсир и отдавай приказы.'],
    ['auto.rules', 'Auto Battle plays the Brawl rules against the computer (Quick match).', 'Автобитва идёт по правилам Свалки против компьютера (быстрый бой).'],
  ]);
  // ===== /Game mode =====
  // ===== V3 dice rule (owner 2026-12-06 «у кого больше, тот и победил»; COMBAT_M3 KO 0 · MISS −5 · BF −13; the How to play card under Brawl) =====
  rows([
    ['howto.c2.m3', 'Both fighters throw a die and add their strength. Higher total wins: equal or more — K.O. · behind by 1–4: wound · by 5–12: miss · by 13+: backfire, you lose 1 ❤. A King takes 2 landed blows.',
      'Оба бойца бросают кубик и прибавляют силу. У кого больше, тот и победил: столько же или больше — враг сражён · отстал на 1–4: рана · на 5–12: промах · на 13+: отпор, ты теряешь 1 ❤. Короля валят два удара.'],
  ]);
  // ===== /V3 dice rule =====
  // ===== V5:field (fights on the board: result words, banners, streaks, emotes, the Battles setting, the attack chip row — js/ui-field.js) =====
  rows([
    ['ff.ko', 'K.O.!', 'Сражён!'],
    ['ff.miss', 'Miss', 'Мимо'],
    ['ff.dmg', '−{n} ❤', '−{n} ❤'],
    ['ff.joins', 'Joins!', 'Перешёл!'],
    ['ff.caught', 'Caught!', 'Попался!'],
    ['ff.go', 'Fight!', 'В бой!'],
    ['ff.b.double', 'Double elixir!', 'Двойной эликсир!'],
    ['ff.b.ot', 'Overtime! First kill wins', 'Овертайм! Первый удар решает'],
    ['ff.b.kingFalls', 'The King has fallen!', 'Король пал!'],
    ['ff.b.time', 'Time!', 'Время!'],
    ['ff.b.super', '⚡ {name}', '⚡ {name}'],
    ['ff.b.duel', 'King\'s Duel', 'Поединок королей'],
    ['ff.b.value', 'Time! Equal kills: value decides', 'Время! Поровну — решает ценность'],
    ['ff.b.wave', 'Reinforcements!', 'Подкрепление!'],
    ['ff.gap.ko', 'K.O.', 'сражён'],
    ['ff.gap.wound', 'wound', 'ранен'],
    ['ff.gap.miss', 'miss', 'мимо'],
    ['ff.gap.backfire', 'backfire', 'отпор'],
    ['ff.b.streak2', 'Double kill!', 'Двойной удар!'],
    ['ff.b.streak3', 'Triple kill!', 'Тройной удар!'],
    ['ff.b.streak4', 'Rampage!', 'Разгром!'],
    ['ff.emote.gg', 'Well played!', 'Хорошо сыграно!'],
    ['ff.emote.haha', 'Ha-ha!', 'Ха-ха!'],
    ['ff.emote.wow', 'Whoa!', 'Ого!'],
    ['ff.emote.bring', 'Bring it!', 'Ну держись!'],
    ['ff.set', 'Battles', 'Бои'],
    ['ff.set.board', 'On board', 'На доске'],
    ['ff.set.window', 'In window', 'В окне'],
    ['ff.set.board.d', 'Dice roll right on the board, the game never stops', 'Кубики катятся прямо на доске, игра не прерывается'],
    ['ff.set.window.d', 'Every fight opens the battle window', 'Каждый бой открывается в окне битвы'],
    ['ff.set.auto', 'In Auto Battle, battles are always on the board', 'В Автобитве бои всегда на доске'],
    ['ff.toast', 'Battles: {v}', 'Бои: {v}'],
    ['ff.chip.strike', 'Strike', 'Удар'],
    ['ff.chip.ko', 'K.O. {p}%', 'Сражён {p}%'],
    ['ff.chip.pct', '{p}%', '{p}%'],
    ['ff.chip.cost', '{n} 💧', '{n} 💧'],
    ['ff.chip.hint', 'Pick a blow · tap the target again for a plain strike', 'Выбери удар · ещё раз по цели — простой удар'],
    ['ff.a11y.chips', 'Attack options', 'Варианты атаки']
  ]);
  // ===== /V5:field =====
  // ===== V5 real time («Автобитва» in real time — js/rt.js, js/ui-rt.js; RU rows carry no Latin letters) =====
  rows([
    ['rt.count', 'Ready…', 'Готовьсь…'],
    ['rt.fight', 'Fight!', 'В бой!'],
    ['rt.double', '×2 elixir', '×2 эликсир'],
    ['rt.ot', 'Overtime: next kill wins', 'Овертайм: кто первым срубит'],
    ['rt.duel', 'Duel of Kings', 'Поединок Королей'],
    ['rt.you', 'You', 'Ты'],
    ['rt.foe', 'Enemy', 'Враг'],
    ['rt.elixir', 'Elixir', 'Эликсир'],
    ['rt.next', 'Next', 'Далее'],
    ['rt.tokens', 'Commands', 'Приказы'],
    ['rt.score', 'Eaten', 'Срублено'],
    ['rt.surrender', 'Surrender?', 'Сдаться?'],
    ['rt.surrenderYes', 'Give up', 'Сдаюсь'],
    ['rt.surrenderNo', 'Fight on', 'Биться дальше'],
    ['rt.flag', 'Surrender', 'Сдаться'],
    ['rt.coach1', 'Drag a card onto the board', 'Перетащи карту на поле'],
    ['rt.coach2', 'Tap your piece, then a square: an order', 'Нажми свою фигуру, потом клетку: приказ'],
    ['rt.coach3', 'Press and hold a piece to keep it in place', 'Удерживай фигуру, чтобы она стояла'],
    ['rt.kingAlarm', 'Your King is under attack!', 'Король под ударом!'],
    ['rt.threat', 'Danger', 'Угроза'],
    ['rt.reject.elixir', 'Not enough elixir', 'Мало эликсира'],
    ['rt.reject.target', 'Not there', 'Сюда нельзя'],
    ['rt.reject.armyFull', 'The army is full (16)', 'Войско полное (16)'],
    ['rt.reject.queenCap', 'Two Queens at most', 'Не больше двух ферзей'],
    ['rt.reject.noSquare', 'No free square', 'Нет свободной клетки'],
    ['rt.reject.noTarget', 'No target', 'Нет цели'],
    ['rt.reject.wallActive', 'The wall is already up', 'Стена уже стоит'],
    ['rt.reject.noPawn', 'No pawns', 'Нет пешек'],
    ['rt.reject.kingDanger', 'Too dangerous for the King', 'Королю туда опасно'],
    ['rt.reject.other', 'Not now', 'Сейчас нельзя'],
    ['rt.reject.card', 'Unknown card', 'Нет такой карты'],
    ['rt.ko', 'K.O.', 'Сражён'],
    ['rt.wound', '−1 ❤', '−1 ❤'],
    ['rt.miss', 'Miss', 'Промах'],
    ['rt.backfire', 'Backfire', 'Отпор'],
    ['rt.hold', 'Hold', 'Стоять'],
    ['rt.order', 'Order', 'Приказ'],
    ['rt.streak', '{n} in a row!', '{n} подряд!'],
    ['rt.deck', 'Deck', 'Колода'],
    ['rt.deck.pick', 'Pick 8 cards', 'Выбери 8 карт'],
    ['rt.deck.reset', 'Default deck', 'Обычная колода'],
    ['rt.deck.done', 'Done', 'Готово'],
    ['rt.autoCards', 'Cards play themselves at full elixir', 'Карты сами при полном эликсире'],
    ['rt.enemyEmotes', 'Enemy emotes', 'Реплики врага'],
    ['rt.emotes', 'Emotes', 'Реплики'],
    ['rt.emote.wp', 'Well played', 'Хорошо сыграно'],
    ['rt.emote.haha', 'Ha-ha!', 'Ха-ха!'],
    ['rt.emote.whoa', 'Whoa!', 'Ого!'],
    ['rt.emote.bring', 'Bring it!', 'Давай!'],
    ['rt.res.cards', 'Cards played', 'Сыграно карт'],
    ['rt.res.best', 'Best streak', 'Лучшая серия'],
    ['rt.res.wasted', 'Elixir wasted', 'Эликсира сгорело'],
    ['rt.res.orders', 'Orders given', 'Приказов отдано'],
    ['rt.reason.regicide', 'The King has fallen', 'Король пал'],
    ['rt.reason.time', 'Time: more pieces eaten', 'Время: больше срублено'],
    ['rt.reason.ot', 'Overtime kill', 'Удар в овертайме'],
    ['rt.reason.duel', 'Duel of Kings', 'Поединок Королей'],
    ['rt.reason.value', 'Time: equal kills, more value eaten', 'Время: поровну, но съедено ценнее'],
    ['rt.reason.surrender', 'Surrender', 'Сдача'],
    ['rtc.pawn', 'Pawn', 'Пешка'], ['rtc.pawn.d', 'Drop a pawn on your half', 'Пешка на твою половину'],
    ['rtc.knight', 'Knight', 'Конь'], ['rtc.knight.d', 'Drop a knight on your half', 'Конь на твою половину'],
    ['rtc.rook', 'Rook', 'Ладья'], ['rtc.rook.d', 'Drop a rook on your half', 'Ладья на твою половину'],
    ['rtc.queen', 'Queen', 'Ферзь'], ['rtc.queen.d', 'Drop a queen (two at most)', 'Ферзь (не больше двух)'],
    ['rtc.volley', 'Volley', 'Залп'], ['rtc.volley.d', 'Arrows on a 3×3 area: a high roll wounds', 'Стрелы на 3×3: высокий бросок ранит'],
    ['rtc.fireball', 'Fireball', 'Огнешар'], ['rtc.fireball.d', 'Burns a cross of 5 squares: 1 ❤ each, can finish', 'Жжёт крест из 5 клеток: по 1 ❤, может добить'],
    ['rtc.heal', 'Heal', 'Лечение'], ['rtc.heal.d', 'Heals and frees your pieces on 3×3', 'Лечит и освобождает твоих на 3×3'],
    ['rtc.bind', 'Bind', 'Путы'], ['rtc.bind.d', 'Enemies on 3×3 stand still a while', 'Враги на 3×3 замирают'],
    ['rtc.charge', 'Charge', 'Натиск'], ['rtc.charge.d', 'Your front pawns strike at once, stronger', 'Передние пешки бьют сразу и сильнее'],
    ['rtc.hunt', 'Hunt', 'Охота'], ['rtc.hunt.d', 'Mark an enemy: your pieces hunt it, stronger', 'Метка на враге: твои охотятся сильнее'],
    ['rtc.wall', 'Wall', 'Стена'], ['rtc.wall.d', 'Guards close in on your King, tougher', 'Стража сходится к Королю, крепче'],
    ['rtc.super', 'Super', 'Удар силы'], ['rtc.super.d', 'One piece gets a super strike', 'Одна фигура получает удар силы']
  ]);
  // ===== /V5 real time =====
  // ===== V5b screen (owner: the menu button back, «Выйти из боя», the Manual | Auto switch under the board; RU rows carry no Latin letters) =====
  rows([
    ['menu.quit', 'Quit battle', 'Выйти из боя'],
    ['menu.quitAsk', 'Quit? The battle counts as a loss.', 'Выйти? Бой будет засчитан как поражение.'],
    ['menu.quitYes', 'Quit', 'Выйти'],
    ['menu.quitNo', 'Keep fighting', 'Остаться'],
    ['menu.quitDone', 'Battle left: counted as a loss', 'Бой покинут: засчитано поражение'],
    ['rt.pilot', 'Who controls your army', 'Кто ведёт твоё войско'],
    ['rt.pilot.manual', 'Manual', 'Вручную'],
    ['rt.pilot.auto', 'Auto', 'Авто'],
    ['rt.pilot.manual.d', 'Your pieces wait for your orders', 'Фигуры ждут твоих приказов'],
    ['rt.pilot.auto.d', 'Your pieces fight on their own', 'Фигуры бьются сами'],
    ['rt.pilot.coach', "You're in control: tap a piece, then a square", 'Ты управляешь: тапни фигуру, затем клетку'],
    ['rt.pilot.toastManual', 'Manual: your pieces wait for orders', 'Вручную: фигуры ждут приказов'],
    ['rt.pilot.toastAuto', 'Auto: your pieces fight on their own', 'Авто: фигуры бьются сами']
  ]);
  // ===== /V5b screen =====
  // ===== V6 siege («Осада» / Siege — js/ui-siege.js, js/data-techniques.js plates; RU rows carry no Latin letters) =====
  rows([
    ['play.siege', 'Siege', 'Осада'],
    ['play.siege.d', 'Deploy your reserve with elixir. Each turn: one deploy, one move. Strike down the King.', 'Высаживай резерв за эликсир. За ход: одна высадка и один ход. Срази короля.'],
    ['ff.set.siege', 'In Siege, battles are always on the board', 'В Осаде бои всегда на доске'],
    ['sg.plate.power', 'power {n}', 'сила {n}'],
    ['sg.plate.raw', 'd20 {face} {mod} = {n} · {tier}', 'к20 {face} {mod} = {n} · {tier}'],
    ['sg.tier.common', 'common technique', 'обычный приём'],
    ['sg.tier.strong', 'strong technique', 'сильный приём'],
    ['sg.tier.legendary', 'legendary technique', 'легендарный приём'],
    ['sg.line.rtGuard', 'Guard', 'Стража'],
    ['sg.you', 'You', 'Ты'],
    ['sg.foe', 'Enemy', 'Враг'],
    ['sg.reserve', 'Your reserve', 'Твой резерв'],
    ['sg.foeReserve', 'The enemy reserve', 'Резерв врага'],
    ['sg.elixir', 'Elixir', 'Эликсир'],
    ['sg.score', 'King ❤ · material eaten', '❤ короля · съедено'],
    ['sg.score.v7', 'King ❤ · material eaten', '❤ короля · съедено'],
    ['sg.lead.king', 'Leading: King ❤', 'Впереди: ❤ короля'],
    ['sg.lead.eaten', 'Leading: material', 'Впереди: по съеденному'],
    ['sg.king', 'King', 'Король'],
    ['sg.hp', '❤ {hp} of {max}', '❤ {hp} из {max}'],
    ['sg.rush', '×2 elixir', '×2 эликсир'],
    ['sg.ot', 'Overtime', 'Овертайм'],
    ['sg.catchUp', 'Behind: elixir +25%', 'Отстаёшь: эликсир +25%'],
    ['sg.backIn', '{n}s', '{n} с'],
    ['sg.card.title', '{name}: {cost} elixir, {n} in reserve', '{name}: {cost} эликсира, в резерве {n}'],
    ['sg.card.wait', 'Deploy on your turn', 'Высадка — в твой ход'],
    ['sg.card.one', 'One deploy per turn', 'Одна высадка за ход'],
    ['sg.card.next', 'Deploy again next turn', 'Высадка — в следующий ход'],
    ['sg.static', 'The King holds his square', 'Король не сходит с места'],
    ['sg.coach.first', 'Pick a piece in your reserve, then a square on your 3 ranks', 'Выбери фигуру в резерве и клетку на своих трёх рядах'],
    ['sg.coach.pick', 'Now tap a lit square (or drag the card)', 'Теперь нажми светлую клетку (или перетащи)'],
    ['sg.coach.poor', 'Not enough elixir yet: {n} needed', 'Пока мало эликсира: нужно {n}'],
    ['sg.coach.order', 'Tap your piece, then a square: an order', 'Нажми свою фигуру, потом клетку: приказ'],
    ['sg.coach.move', 'Now tap a lit square: your move', 'Теперь нажми клетку: это твой ход'],
    ['sg.tip.hang', 'A piece is under attack: move it away or trade', 'Фигура под боем — уведи или разменяй'],
    ['sg.tip.one', 'Deploy and move in the same turn', 'Высади и сходи в один ход'],
    ['sg.tip.king', 'Your King has no guard next to him', 'Король без защиты'],
    ['sg.tip.full', 'Elixir full: deploy!', 'Эликсир полон — высаживай!'],
    ['sg.turn.mine', 'Your turn', 'Твой ход'],
    ['sg.turn.them', 'Their turn', 'Ход соперника'],
    ['sg.turn.skipped', 'Turn skipped', 'Ход пропущен'],
    ['sg.turn.yours', 'Your turn: deploy one piece, then make one move', 'Твой ход: высади одну фигуру и сделай один ход'],
    ['sg.turn.foe', 'Enemy turn', 'Ход врага'],
    ['sg.turn.idle', 'Make a move or deploy a unit', 'Делай ход или выставляй фигуру'],
    ['sg.turn.left', 'Turn passes in {n} s', 'Ход сгорит через {n} с'],
    ['sg.turn.timeout', 'Time is up: the turn is skipped', 'Время вышло: ход пропущен'],
    ['sg.turn.truce', 'Opening: no attacks for the first turns', 'Начало боя: в первые ходы атаковать нельзя'],
    ['sg.turn.deployed', 'Deployed: now make your move', 'Высадка сделана, теперь ходи'],
    ['sg.turn.noMove', 'No move: the turn passes', 'Ходить некем: ход переходит'],
    ['sg.turn.wait', 'Your turn: deploy one piece, then tap a piece and a square', 'Твой ход: высади фигуру, потом нажми фигуру и клетку'],
    ['sg.endTurn', 'End turn', 'Закончить ход'],
    ['sg.endTurn.hint', 'Skip the rest of your turn', 'Пропустить остаток хода'],
    ['sg.done', 'Done', 'Готово'],
    ['sg.pass', 'Skip', 'Пропуск'],
    ['sg.hint.born', 'It has just landed: it moves next turn', 'Только высадилась, ходит со следующего хода'],
    ['sg.auto.deploy', 'Auto: a {name} lands', 'Авто: высадка — {name}'],
    ['sg.auto.kingStrike', 'Auto: {name} strikes the King', 'Авто: {name} бьёт короля'],
    ['sg.auto.king', 'Auto: {name} guards the King', 'Авто: {name} защищает короля'],
    ['sg.auto.save', 'Auto: {name} gets out of danger', 'Авто: {name} уходит из-под боя'],
    ['sg.auto.win', 'Auto: {name} wins material', 'Авто: {name} выигрывает фигуру'],
    ['sg.auto.free', 'Auto: {name} takes a loose piece', 'Авто: {name} берёт незащищённую'],
    ['sg.auto.trade', 'Auto: {name} trades', 'Авто: {name} идёт на размен'],
    ['sg.auto.quiet', 'Auto: {name} moves', 'Авто: ходит {name}'],
    ['sg.reject.side', 'Not your side', 'Не твоя сторона'],
    ['sg.reject.over', 'The battle is over', 'Бой окончен'],
    ['sg.reject.count', 'Wait for the start', 'Дождись начала'],
    ['sg.reject.cls', 'This piece cannot be deployed', 'Эту фигуру нельзя высадить'],
    ['sg.reject.turn', 'Not your turn', 'Сейчас не твой ход'],
    ['sg.reject.deployed', 'One deploy per turn', 'Только одна высадка за ход'],
    ['sg.reject.none', 'None of these left in the reserve', 'В резерве таких нет'],
    ['sg.reject.elixir', 'Not enough elixir', 'Мало эликсира'],
    ['sg.reject.square', 'Not a square of the board', 'Это не клетка доски'],
    ['sg.reject.rank', 'Only on your first 3 ranks', 'Только на свои три первых ряда'],
    ['sg.reject.occupied', 'The square is taken', 'Клетка занята'],
    ['sg.reject.reserved', 'A fight is on there', 'Там идёт схватка'],
    ['sg.reject.attacked', 'That square is under enemy fire', 'Клетка под ударом врага'],
    ['sg.reject.pawnRank', 'A pawn cannot land there', 'Пешке сюда нельзя'],
    ['sg.reject.queenCap', 'Too many Queens', 'Слишком много ферзей'],
    ['sg.reject.half', 'Only on your own ranks', 'Только на свои ряды'],
    ['sg.reject.event', 'Not on that square', 'На эту клетку нельзя'],
    ['sg.reject.king', 'Too close to the enemy King', 'Слишком близко к вражескому королю'],
    ['sg.reject.noSquare', 'No free square to land on', 'Нет свободной клетки для высадки'],
    ['sg.reject.static', 'The King never moves', 'Король не двигается'],
    ['sg.reject.piece', 'No such piece', 'Нет такой фигуры'],
    ['sg.reject.kind', 'Not in Siege', 'В Осаде так нельзя'],
    ['sg.reject.other', 'Not now', 'Сейчас нельзя'],
    ['sg.elixFull', 'Elixir full', 'Эликсир полон'],
    ['sg.b.rush', 'Last 45 s: elixir ×2!', 'Последние 45 с: эликсир ×2!'],
    ['sg.b.ot', 'Overtime! The first to lead wins', 'Овертайм! Кто первым выйдет вперёд — победит'],
    ['sg.b.kingHit', 'The enemy King is struck!', 'Удар по вражескому королю!'],
    ['sg.b.rookLost', 'Rook down! It returns to the reserve', 'Ладья пала! Она вернётся в резерв'],
    ['sg.b.draw', 'Draw', 'Ничья'],
    ['sg.reason.regicide', 'The King has fallen', 'Король пал'],
    ['sg.reason.timeKing', 'Time: the King has more ❤', 'Время: у короля больше ❤'],
    ['sg.reason.timeEaten', 'Time: King ❤ level, more material eaten', 'Время: ❤ поровну, съедено больше'],
    ['sg.reason.ot', 'Overtime: first to lead', 'Овертайм: вышел вперёд первым'],
    ['sg.reason.draw', 'Draw: level even after overtime', 'Ничья: поровну и после овертайма'],
    ['sg.reason.surrender', 'Surrender', 'Сдача'],
    ['sg.res.king', 'King', 'Король'],
    ['sg.res.kingHp', 'King ❤', '❤ короля'],
    ['sg.res.eaten', 'Eaten', 'Съедено'],
    ['sg.res.material', 'Material eaten', 'Съедено (очки)'],
    ['sg.res.materialN', 'Pieces eaten: {n}', 'Съедено фигур: {n}'],
    ['sg.res.turns', 'Turns', 'Ходов'],
    ['sg.res.kingBlows', 'Blows on the King', 'Ударов по королю'],
    ['sg.res.kingTip', 'Keep pieces next to your King: each one guards him', 'Держи фигуры рядом с королём: каждая его защищает'],
    ['sg.res.deploys', 'Deploys', 'Высадок'],
    ['sg.res.spent', 'Elixir spent', 'Эликсира потрачено'],
    ['sg.res.orders', 'Orders', 'Приказов'],
    ['sg.howto.title', 'How to play Siege', 'Как играть в Осаду'],
    ['sg.howto.1', 'Your reserve is under the board: tap a piece, then a lit square on your first 3 ranks. Landing costs elixir, and elixir refills over time.', 'Резерв под доской: нажми фигуру, потом светлую клетку на своих трёх рядах. Высадка стоит эликсир, он копится со временем.'],
    ['sg.howto.2', 'Sides take turns, one action at a time: deploy at most one piece, then make one move or attack. A new piece moves from your next turn.', 'Ходы по очереди: высади не больше одной фигуры, потом один ход или удар. Новая фигура ходит со следующего хода.'],
    ['sg.howto.3', 'Your two rooks start on the corners and fight like any piece. Every piece moves as in chess. A fallen piece returns to your reserve.', 'Две ладьи стоят в углах и бьются как обычные фигуры. Все фигуры ходят как в шахматах. Павшая фигура вернётся в резерв.'],
    ['sg.howto.4', 'Win: strike down the King. When time runs out: more King ❤, then more material eaten (pawn 1, knight 3, bishop 3, rook 5, queen 9).', 'Победа: срази короля. Когда время выйдет: больше ❤ у короля, потом больше съедено (пешка 1, конь 3, слон 3, ладья 5, ферзь 9).'],
    ['sg.howto.d1', 'your 3 ranks', 'твои 3 ряда'],
    ['sg.howto.d2v7', 'your rooks start here', 'здесь стоят твои ладьи'],
    ['sg.howto.ok', 'To battle!', 'В бой!']
  ]);
  // ===== /V6 siege =====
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
