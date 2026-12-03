/* TIMURAJI · Battle Chess — ui-hub.js (BC.hub, BC.hubStrings)
 * V6 Games hub + Barracks + Checkers screen (docs/V6-hub.md §2). Self-contained: needs BC.roster, BC.meta, BC.checkers
 * and css/hub.css (+ css/tokens.css); it does NOT need ui-app.js, the SVG sprite of index.html or any network asset.
 *
 *   var ctrl = BC.hub.open(container, { lang:'ru'|'en', onPlayChess: fn, onClose: fn,
 *                                       screen?:'hub'|'barracks'|'checkers', tab?:'collection'|'deck'|'shop',
 *                                       store?: Storage-like (default localStorage), now?: Date|ms (shop day), seed?: n });
 *   ctrl.go(screen, params) · ctrl.setLang(l) · ctrl.close() · ctrl.state() → the BC.meta state
 *
 * Strings: BC.hubStrings = [[key, en, ru], …] — RU has no Latin letters (tests/v6-meta.test.js); merged into js/i18n.js
 * later (docs/V6-hub.md §9). Until then t(key) reads this table. Class names are all `gh-…` so nothing collides with
 * style.css (which already owns `.hub`). */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  // ================================================================== strings
  var STRINGS = [
    // hub
    ['gh.title', 'GAMES', 'ИГРЫ'],
    ['gh.tagline', 'One universe. Many battlefields.', 'Одна вселенная. Много полей битвы.'],
    ['gh.lv', 'Lv {n}', 'Ур. {n}'],
    ['gh.level', 'Level {n}', 'Уровень {n}'],
    ['gh.xp', '{a} / {b} XP', '{a} / {b} опыта'],
    ['gh.xpMax', 'Max level', 'Высший уровень'],
    ['gh.gold', 'Gold', 'Золото'],
    ['gh.back', 'Back', 'Назад'],
    ['gh.close', 'Close', 'Закрыть'],
    ['gh.soon', 'SOON', 'СКОРО'],
    ['gh.play', 'PLAY', 'ИГРАТЬ'],
    ['gh.new', 'NEW', 'НОВОЕ'],
    ['gh.soonTitle', 'Coming soon', 'Скоро в игре'],
    ['gh.more', 'DETAILS', 'ПОДРОБНЕЕ'],
    ['gh.soonNote', 'An original game of the TIMURAJI universe, in development.', 'Оригинальная игра вселенной ТИМУРАДЖИ. В разработке.'],
    ['gh.workingTitle', 'Working title', 'Рабочее название'],
    ['gh.chessNoHook', 'Chess opens from the main menu.', 'Шахматы открываются из главного меню.'],
    ['gh.barracksCta', 'Heroes, deck, shop', 'Герои, колода, лавка'],
    ['gh.deckOf', 'Battle Deck · {n} heroes', 'Боевая колода · героев: {n}'],
    ['game.chess.name', 'CHESS', 'ШАХМАТЫ'],
    ['game.chess.sub', 'Dice, heroes and real armies', 'Кости, герои и настоящие армии'],
    ['game.checkers.name', 'CHECKERS', 'ШАШКИ'],
    ['game.checkers.sub', 'Russian rules · your deck on the board', 'Русские правила · твоя колода на доске'],
    ['game.road.name', 'THE GREAT ROAD', 'ВЕЛИКИЙ ПУТЬ'],
    ['game.road.sub', 'Trade cities across the eras', 'Торговые города сквозь эпохи'],
    ['game.road.concept', 'A trading race along one road that runs through history. Two to four merchants roll caravan dice around a ring of 28 waystations, from Chang’an through Samarkand and Merv to Venice, where every city lives in three eras at once. Raise caravanserais and workshops, trade silk, spice and paper from your own warehouse, and pay a toll whenever you rest in a rival’s city. Each lap the road moves on an era: cities transform, old routes close and new goods appear. Heroes from your Barracks lead the caravans with one-shot gifts (Zhuge Liang “borrows” a toll, Chanakya seals a trade treaty). The richest guild when the road reaches the Age of Steam wins.',
      'Торговая гонка по одной дороге сквозь историю. От двух до четырёх купцов бросают караванные кости и идут по кольцу из 28 стоянок — от Чанъаня через Самарканд и Мерв до Венеции, — где каждый город живёт сразу в трёх эпохах. Строй караван-сараи и мастерские, торгуй шёлком, пряностями и бумагой со своего склада и плати пошлину, когда отдыхаешь в чужом городе. С каждым кругом дорога переходит в новую эпоху: города меняются, старые пути закрываются, появляются новые товары. Герои из Казармы ведут караваны и дают разовые умения: Чжугэ Лян «занимает» пошлину, Чанакья заключает торговый договор. Побеждает самая богатая гильдия, когда дорога доходит до века пара.'],
    ['game.blades.name', 'LANDS OF BLADES', 'ЗЕМЛИ КЛИНКОВ'],
    ['game.blades.sub', 'Forge, steel, rice, timber, clans', 'Кузня, сталь, рис, лес, кланы'],
    ['game.blades.concept', 'An island of hexagonal provinces ruled by clans who live by the forge. Each turn the war drum (two dice) wakes the provinces: rice terraces, cedar forests, iron hills, charcoal kilns and river ports. Rice and timber raise villages and dojos; ore and charcoal become steel, and your smith folds steel into katanas, the game’s true currency: trade them, gift them to win allies, or hand them to samurai who march across the borders. A wandering ronin squats in one province and demands tribute until someone pays him off. The first clan to earn 10 Honour, from forged blades, castles and the strongest warband, rules the islands.',
      'Остров шестигранных провинций, где правят кланы, живущие кузней. Каждый ход боевой барабан (две кости) будит провинции: рисовые террасы, кедровые леса, железные холмы, угольные печи и речные гавани. Рис и лес идут на деревни и додзё, руда и уголь становятся сталью, а кузнец складывает сталь в катаны — главную валюту игры: их меняют, дарят ради союза или вручают самураям для похода за границу. Бродячий ронин занимает одну провинцию и требует дань, пока кто-нибудь от него не откупится. Побеждает клан, первым набравший 10 очков Чести за выкованные клинки, замки и самый сильный отряд.'],
    ['game.mini.name', 'MINI-GAMES', 'МИНИ-ИГРЫ'],
    ['game.mini.sub', 'Quick bouts between battles', 'Короткие забавы между битвами'],
    ['mini.fate.name', 'Fate Roll', 'Кость судьбы'],
    ['mini.fate.text', 'A push-your-luck duel: keep rolling the twenty-sided die to stack your hero’s strike, and stop before a 1 breaks it.', 'Дуэль на удачу: бросай двадцатигранник, копи силу удара героя и остановись раньше, чем единица всё сломает.'],
    ['mini.tower.name', 'Siege Tower', 'Осадная башня'],
    ['mini.tower.text', 'One-tap timing: drop swinging castle blocks; every clean stack raises your banner higher over the enemy wall.', 'Игра в одно касание: роняй качающиеся блоки замка — каждый ровный ярус поднимает знамя выше вражеской стены.'],
    ['mini.scrolls.name', 'Memory Scrolls', 'Свитки памяти'],
    ['mini.scrolls.text', 'Flip scroll pairs of heroes; every pair you match reveals a line from that hero’s chronicle.', 'Открывай свитки парами: каждая найденная пара героев раскрывает строку из их летописи.'],
    // barracks
    ['bk.title', 'BARRACKS', 'КАЗАРМА'],
    ['bk.tab.collection', 'Collection', 'Коллекция'],
    ['bk.tab.deck', 'Deck', 'Колода'],
    ['bk.tab.shop', 'Shop', 'Лавка'],
    ['bk.all', 'All', 'Все'],
    ['bk.collected', 'Heroes {a} / {b}', 'Героев: {a} из {b}'],
    ['bk.opensAt', 'Opens at Lv {n}', 'Откроется на ур. {n}'],
    ['bk.comingSoon', 'Coming soon', 'Скоро'],
    ['bk.packSoon', '{army} pack · coming soon', 'Набор «{army}» · скоро'],
    ['bk.notOwned', 'Not in your barracks yet', 'Пока не в казарме'],
    ['bk.findInShop', 'Look for this hero in the shop.', 'Ищи этого героя в лавке.'],
    ['bk.max', 'MAX', 'МАКС'],
    ['bk.upgrade', 'UPGRADE', 'УЛУЧШИТЬ'],
    ['bk.needCopies', '{n} more copies needed', 'Нужно ещё копий: {n}'],
    ['bk.needGold', 'Not enough gold', 'Не хватает золота'],
    ['bk.inDeck', 'IN DECK', 'В КОЛОДЕ'],
    ['bk.toDeck', 'TO DECK', 'В КОЛОДУ'],
    ['bk.sell', 'Sell', 'Продать'],
    ['bk.sellLast', 'In the deck — can’t sell the last copy', 'В колоде — последнюю копию не продать'],
    ['bk.sold', 'Sold for {g} gold', 'Продано за {g} золота'],
    ['bk.bought', '{name} ×{n} joined the barracks', '{name} ×{n} — в казарме'],
    ['bk.upgraded', '{name} reached Lv {n}!', '{name}: уровень {n}!'],
    ['bk.copies', 'Copies', 'Копии'],
    ['bk.perks', 'Hero levels', 'Уровни героя'],
    ['perk.1', 'Joins the barracks', 'Вступает в казарму'],
    ['perk.2', 'Bronze frame', 'Бронзовая рамка'],
    ['perk.3', 'Silver frame and the title «{title}»', 'Серебряная рамка и титул «{title}»'],
    ['perk.4', 'Super: «{super}»', 'Суперприём: «{super}»'],
    ['perk.5', 'Gold frame and alt art in the shop', 'Золотая рамка и альтернативный арт в лавке'],
    ['perk.5plain', 'Gold frame', 'Золотая рамка'],
    ['bk.fair', 'Levels never change dice or odds — only looks and glory.', 'Уровни не меняют кости и шансы — только облик и славу.'],
    ['bk.titleLocked', 'Title opens at Lv 3', 'Титул откроется на ур. 3'],
    ['bk.altArt', 'Alt art', 'Особый арт'],
    ['chr.title', 'Chronicle', 'Летопись'],
    ['chr.matches', 'Battles', 'Битвы'],
    ['chr.wins', 'Wins', 'Победы'],
    ['chr.captures', 'Captures', 'Взятия'],
    ['chr.deaths', 'Falls', 'Падения'],
    ['chr.supers', 'Supers', 'Суперы'],
    ['chr.moment', 'Remembered for', 'Запомнился'],
    ['chr.noMoment', 'Still waiting for the deed songs are made of.', 'Ещё ждёт подвига, о котором сложат песни.'],
    ['chr.last', 'Last battles', 'Последние битвы'],
    ['chr.none', 'No battles yet. Take this hero to the field!', 'Пока без битв. Возьми героя в бой!'],
    ['chr.vs', 'vs {army}', 'против: {army}'],
    ['chr.cap', '{n} cap.', 'взятий: {n}'],
    ['chr.fell', 'fell ×{n}', 'пал ×{n}'],
    ['moment.captures', '{n} captures in one battle · {game} · {date}', 'Взятий за один бой: {n} · {game} · {date}'],
    ['moment.firstWin', 'First victory · {game} · {date}', 'Первая победа · {game} · {date}'],
    ['moment.chain', 'A chain of {n} captures in a single move · {game} · {date}', 'Цепочка из {n} взятий за один ход · {game} · {date}'],
    ['gh.res.win', 'Win', 'Победа'],
    ['gh.res.loss', 'Loss', 'Поражение'],
    ['gh.res.draw', 'Draw', 'Ничья'],
    ['g.chess', 'chess', 'шахматы'],
    ['g.checkers', 'checkers', 'шашки'],
    ['role.K', 'King', 'Король'],
    ['role.Q', 'Queen', 'Ферзь'],
    ['role.R', 'Rook', 'Ладья'],
    ['role.B', 'Bishop', 'Слон'],
    ['role.N', 'Knight', 'Конь'],
    ['role.P', 'Pawn', 'Пешка'],
    ['rar.common', 'Common', 'Обычная'],
    ['rar.rare', 'Rare', 'Редкая'],
    ['rar.epic', 'Epic', 'Эпическая'],
    ['rar.legendary', 'Legendary', 'Легендарная'],
    ['rars.epic', 'Epic cards', 'Эпические карты'],
    ['rars.legendary', 'Legendary cards', 'Легендарные карты'],
    ['rars.rare', 'Rare cards', 'Редкие карты'],
    ['rars.common', 'Common cards', 'Обычные карты'],
    ['deck.title', 'Battle Deck', 'Боевая колода'],
    ['deck.hint', 'One hero per role. Armies may mix.', 'По одному герою на роль. Армии можно смешивать.'],
    ['deck.checkers', 'Checkers: your Pawn leads the men, your King crowns the kings.', 'В шашках твоя Пешка ведёт шашки, а Король — дамки.'],
    ['deck.pick', 'Choose: {role}', 'Выбери: {role}'],
    ['deck.set', '{role}: {name}', '{role}: {name}'],
    ['shop.title', 'Today’s offers', 'Товары дня'],
    ['shop.refresh', 'New offers in {t}', 'Обновление через {t}'],
    ['shop.sold', 'SOLD', 'ПРОДАНО'],
    ['shop.rarityLock', '{rarity} from Lv {n}', '{rarity} — с ур. {n}'],
    ['shop.sellTitle', 'Sell spare copies', 'Продать лишние копии'],
    ['shop.sellNone', 'No spare copies yet. Duplicates from the shop land here.', 'Лишних копий пока нет. Сюда попадают повторы из лавки.'],
    ['shop.spare', 'spare ×{n}', 'лишних ×{n}'],
    ['shop.noGold', 'Not enough gold', 'Не хватает золота'],
    ['shop.alt', 'Alt art unlocked!', 'Открыт особый арт!'],
    // checkers
    ['ck.title', 'CHECKERS', 'ШАШКИ'],
    ['ck.you', 'You', 'Ты'],
    ['ck.yourTurn', 'Your move', 'Твой ход'],
    ['ck.aiTurn', '{army} is thinking…', '{army} думает…'],
    ['ck.mustCapture', 'Capture is mandatory!', 'Бить обязательно!'],
    ['ck.keepCapturing', 'Keep capturing!', 'Бей дальше!'],
    ['ck.difficulty', 'Difficulty', 'Сложность'],
    ['ck.easy', 'Easy', 'Лёгкий'],
    ['ck.normal', 'Normal', 'Обычный'],
    ['ck.hard', 'Hard', 'Сложный'],
    ['ck.start', 'FIGHT!', 'В БОЙ!'],
    ['ck.lineup', 'Your men and kings come from your Battle Deck', 'Твои шашки и дамки — из Боевой колоды'],
    ['ck.vs', 'vs {army}', 'против: {army}'],
    ['ck.resign', 'Resign', 'Сдаться'],
    ['ck.again', 'PLAY AGAIN', 'ЕЩЁ РАЗ'],
    ['ck.toHub', 'GAMES', 'К ИГРАМ'],
    ['ck.win', 'VICTORY!', 'ПОБЕДА!'],
    ['ck.loss', 'DEFEAT', 'ПОРАЖЕНИЕ'],
    ['ck.draw', 'DRAW', 'НИЧЬЯ'],
    ['ck.why.winNoMoves', 'The enemy has no moves left.', 'У соперника не осталось ходов.'],
    ['ck.why.lossNoMoves', 'You have no moves left.', 'У тебя не осталось ходов.'],
    ['ck.why.kings15', '15 king moves each without a capture.', 'По 15 ходов дамками без взятий.'],
    ['ck.why.repetition', 'The same position for the third time.', 'Одна и та же позиция в третий раз.'],
    ['ck.why.resign', 'The game was resigned.', 'Партия сдана.'],
    ['ck.reward', '+{g} gold · +{x} XP', '+{g} золота · +{x} опыта'],
    ['ck.levelUp', 'Level {n}!', 'Уровень {n}!'],
    ['ck.unlockRarity', 'In the shop now: {what}', 'Теперь в лавке: {what}'],
    ['ck.unlockArmy', '{army} pack: coming soon', 'Набор «{army}»: скоро'],
    ['ck.captured', 'Captured {n}', 'Взято: {n}'],
    ['ck.heroLine', '{name}: {n} captures', '{name}: взятий {n}'],
    ['ck.rules', 'Rules', 'Правила'],
    ['ck.rulesText', 'Russian draughts. Men step forward but capture both ways. Capturing is mandatory, and a capture goes on while it can — you choose the line. Kings fly along diagonals and capture from a distance. A man that reaches the far edge mid-capture is crowned and keeps capturing. No moves left — you lose.',
      'Русские шашки. Простые ходят вперёд, а бьют в обе стороны. Бить обязательно, и взятие продолжается, пока есть кого бить, — линию выбираешь сам. Дамки летают по диагоналям и бьют издалека. Простая, дошедшая до края во время взятия, сразу становится дамкой и бьёт дальше. Нет ходов — поражение.'],
    ['ck.leave', 'Leave this game? It will not count.', 'Выйти из партии? Она не будет засчитана.'],
    ['ck.leaveYes', 'LEAVE', 'ВЫЙТИ'],
    ['ck.stay', 'STAY', 'ОСТАТЬСЯ'],
    ['ck.sq', 'Square {sq}', 'Поле {sq}'],
    // the one key the chess hub (ui-screens.js) needs for its entry button (docs/V6-hub.md §9.4)
    ['hub.games', 'Games', 'Игры']
  ];
  var DICT = { en: {}, ru: {} };
  STRINGS.forEach(function (r) { DICT.en[r[0]] = r[1]; DICT.ru[r[0]] = r[2]; });
  // Self-register into js/i18n.js when it is loaded first (index.html: i18n.js is earlier in the defer chain), so
  // BC.t('hub.games') / BC.t('gh.*') work app-wide with no edit to i18n.js. Never overwrites a key i18n.js defines:
  // if the owner later moves these rows into i18n.js, i18n.js wins.
  try {
    if (BC.i18n && typeof BC.i18n.extend === 'function' && typeof BC.i18n.has === 'function') {
      var add = { en: {}, ru: {} };
      STRINGS.forEach(function (r) { if (!BC.i18n.has(r[0])) { add.en[r[0]] = r[1]; add.ru[r[0]] = r[2]; } });
      BC.i18n.extend(add);
    }
  } catch (e) { /* no i18n — the local table is enough */ }

  // ================================================================== small helpers
  var LANG = 'ru';
  function fill(s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] != null ? String(v[k]) : m; }); }
  function t(k, v) {
    var s = DICT[LANG][k];
    if (s == null) { try { var g = BC.t && BC.i18n && BC.i18n.has && BC.i18n.has(k) ? BC.t(k, v) : null; if (g) return g; } catch (e) { /* no i18n */ } s = DICT.en[k] != null ? DICT.en[k] : k; }
    return fill(s, v);
  }
  function tx(o) { return o == null ? '' : (typeof o === 'string' ? o : (o[LANG] || o.en || '')); }
  function h(sel, attrs) {
    var m = String(sel).match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i) || [];
    var el = document.createElement(m[1] || 'div');
    (m[2] || '').replace(/([.#])([\w-]+)/g, function (x, k, v) { if (k === '.') el.classList.add(v); else el.id = v; });
    var kids = Array.prototype.slice.call(arguments, 2);
    if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (p) { if (p.indexOf('--') === 0) el.style.setProperty(p, v[p]); else el.style[p] = v[p]; });
      else if (k === 'dataset') Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
      else if (/^on[A-Z]/.test(k)) el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (function add(list) { list.forEach(function (c) { if (c == null || c === false) return; if (Array.isArray(c)) add(c); else el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
    return el;
  }
  var SVGNS = 'http://www.w3.org/2000/svg';
  /* icons: paths share the 24×24 grid of index.html's sprite (same drawings) so the hub never depends on that sprite */
  var IC = {
    back: 'M15.4 3.6 17.2 5.4 10.6 12l6.6 6.6-1.8 1.8L7 12z',
    next: 'M8.6 3.6 6.8 5.4 13.4 12l-6.6 6.6 1.8 1.8L17 12z',
    close: 'm5.6 4.2 6.4 6.4 6.4-6.4 1.4 1.4-6.4 6.4 6.4 6.4-1.4 1.4-6.4-6.4-6.4 6.4-1.4-1.4 6.4-6.4-6.4-6.4z',
    lock: 'M12 2a5 5 0 0 1 5 5v3h1.5c.8 0 1.5.7 1.5 1.5v9c0 .8-.7 1.5-1.5 1.5h-13C4.7 22 4 21.3 4 20.5v-9c0-.8.7-1.5 1.5-1.5H7V7a5 5 0 0 1 5-5zm0 2.4A2.6 2.6 0 0 0 9.4 7v3h5.2V7A2.6 2.6 0 0 0 12 4.4z',
    star: 'm12 2.2 2.95 6.1 6.65.85-4.9 4.6 1.3 6.6L12 17.1l-6 3.25 1.3-6.6L2.4 9.15l6.65-.85z',
    crown: 'M3 7.5 7.5 11 12 4.5 16.5 11 21 7.5 19.2 18H4.8zM4.8 19.2h14.4v2H4.8z',
    swords: 'M3 2.5h3.6l9.2 9.2-3.6 3.6L3 6.1zM21 2.5h-3.6l-5.6 5.6 3.6 3.6L21 6.1zM5.4 14.6l4 4-1.6 1.6-1.2-1.2-2.2 2.2-1.6-1.6 2.2-2.2-1.2-1.2zM18.6 14.6l1.6 1.6-1.2 1.2 2.2 2.2-1.6 1.6-2.2-2.2-1.2 1.2-1.6-1.6z',
    check: 'm9.2 15.8-4.4-4.4-2.3 2.3 6.7 6.7L21.5 8.1l-2.3-2.3z',
    flag: 'M5 2.5h2v19H5zm3 1.2h11.5l-3 4.3 3 4.3H8z',
    help: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-.1 13.6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 5.5c-2.4 0-4.1 1.4-4.3 3.6h2.6c.1-.9.8-1.4 1.7-1.4 1 0 1.6.6 1.6 1.4 0 .7-.4 1.1-1.3 1.7-1.2.8-1.6 1.6-1.6 3v.4h2.5v-.3c0-.8.3-1.2 1.3-1.8 1.2-.8 1.9-1.7 1.9-3.1 0-2.1-1.8-3.5-4.4-3.5z',
    up: 'M12 3.5 20.5 12l-1.8 1.8-5.4-5.4V20.5h-2.6V8.4l-5.4 5.4L3.5 12z',
    bag: 'M8.5 2.5h7l-1.8 3.6h-3.4zM9.6 7.4h4.8c3.8 2 6.6 6 6.6 10 0 2.4-1.8 4.1-4.2 4.1H7.2C4.8 21.5 3 19.8 3 17.4c0-4 2.8-8 6.6-10z',
    cards: 'M4 4.5 13 2l3.5 13-9 2.5zM15 5.6l5 1.4-3.6 13.2-6.3-1.7 6.9-1.9z',
    dice: 'M5 2.5h14A2.5 2.5 0 0 1 21.5 5v14a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 19V5A2.5 2.5 0 0 1 5 2.5zm2.5 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm9 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm-4.5 4.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm9 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    tower: 'M5 21.5V9l2-1V4h2.4v2h1.8V4h1.6v2h1.8V4H17v4l2 1v12.5h-5V17a2 2 0 0 0-4 0v4.5z',
    scroll: 'M6 3h11a3 3 0 0 1 3 3v1h-3v11a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-1h3V6a3 3 0 0 1 1-2.2zM8 8v1.8h7V8zm0 3.6v1.8h7v-1.8z'
  };
  function ic(name, cls) {
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'gh-ic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', IC[name] || IC.star); p.setAttribute('fill-rule', 'evenodd');
    s.appendChild(p);
    return s;
  }
  function svg(markup, cls) { var w = h('span' + (cls ? '.' + cls : '')); w.innerHTML = markup; return w; }
  /* the gold coin: a round mon with a square hole (an Asian cash coin, not a dollar) */
  function coin(cls) { return svg('<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" class="c-rim"/><circle cx="12" cy="12" r="7.6" class="c-face"/><rect x="9.3" y="9.3" width="5.4" height="5.4" rx="1" class="c-hole"/></svg>', 'gh-coin' + (cls ? ' ' + cls : '')); }
  /** a round portrait crop of a full-figure cutout (head and shoulders), used by discs, avatars and pieces */
  function face(c, base) { return h('span.gh-face', h('img' + (c && c.mirror ? '.mirror' : ''), { src: (base || '') + (c ? c.art : ''), alt: '', draggable: 'false' })); }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  var GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  function R() { return BC.roster; }
  function MT() { return BC.meta; }
  function CK() { return BC.checkers; }
  function cardName(c) { return tx(c.name); }
  function armyName(id) { var a = R().army(id); return a ? tx(a.name) : id; }
  function dateLabel(d) {
    if (!d) return '';
    var p = String(d).split('-');
    return p.length === 3 ? p[2] + '.' + p[1] : d;
  }

  // ================================================================== the controller
  function open(container, opts) {
    opts = opts || {};
    LANG = opts.lang === 'en' ? 'en' : 'ru';
    var store = opts.store;            // undefined → BC.meta uses localStorage (try/catch, memory fallback)
    var S = MT().load(store);
    var ui = { screen: null, tab: opts.tab || 'collection', filter: 'all', timers: [], sheet: null };
    var root = h('div.gh', { 'data-lang': LANG });
    var toasts = h('div.gh-toasts', { role: 'status', 'aria-live': 'polite' });
    container.appendChild(root);
    function now() { return opts.now != null ? new Date(opts.now) : new Date(); }
    function day() { return MT().today(now()); }
    function commit(r) { if (r && r.ok) { S = r.state; MT().save(S, store); } return r; }
    function toast(msg, kind) {
      var el = h('div.gh-toast' + (kind ? '.' + kind : ''), msg);
      toasts.appendChild(el);
      setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 320); }, 2200);
    }
    function clearTimers() { ui.timers.forEach(function (x) { clearInterval(x); clearTimeout(x); }); ui.timers = []; }
    function onKey(e) { if (e.key === 'Escape' && ui.sheet) { e.preventDefault(); ui.sheet.close(); } }
    document.addEventListener('keydown', onKey);

    // ------------------------------------------------------------ top bar: back · title · level/xp · gold
    function topBar(o) {
      var li = MT().levelInfo(S.profile.xp);
      var back = o.back ? h('button.gh-ibtn', { type: 'button', 'aria-label': t('gh.back'), title: t('gh.back'), 'data-testid': 'gh-back', onClick: o.back }, ic('back')) : h('span.gh-ibtn-sp');
      var lvl = h('div.gh-lvl', { 'data-testid': 'gh-level', title: t('gh.level', { n: li.level }) },
        h('span.gh-lvl-badge', svg('<svg viewBox="0 0 40 44" aria-hidden="true"><path d="M20 1.5 37.5 8v13.5C37.5 32 30 39.5 20 42.5 10 39.5 2.5 32 2.5 21.5V8z"/></svg>', 'gh-lvl-shield'),
          h('b.gh-stroke-sm', String(li.level))),
        h('span.gh-lvl-col',
          h('span.gh-lvl-name', t('gh.level', { n: li.level })),
          h('span.gh-xpbar', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(li.need || 1), 'aria-valuenow': String(li.into), 'aria-label': li.need ? t('gh.xp', { a: li.into, b: li.need }) : t('gh.xpMax') },
            h('i', { style: { width: Math.round(li.pct * 100) + '%' } }),
            h('em', li.need ? t('gh.xp', { a: li.into, b: li.need }) : t('gh.xpMax')))));
      var gold = h('div.gh-gold', { 'data-testid': 'gh-gold', title: t('gh.gold') }, coin(), h('b.gh-stroke-sm', fmt(S.profile.gold)));
      return h('header.gh-top', back, o.title ? h('h1.gh-top-title.gh-stroke', o.title) : h('span.gh-top-title'), h('div.gh-top-right', lvl, gold));
    }
    function refreshTop() {
      var old = root.querySelector('.gh-top');
      if (old && ui.topOpts) old.replaceWith(topBar(ui.topOpts));
    }

    // ------------------------------------------------------------ sheets
    function sheet(cls, testid) {
      if (ui.sheet) ui.sheet.close(true);
      var scrim = h('div.gh-scrim');
      var body = h('div.gh-sheet' + (cls ? '.' + cls : ''), { role: 'dialog', 'aria-modal': 'true', 'data-testid': testid || 'gh-sheet' });
      var x = h('button.gh-ibtn.gh-sheet-x', { type: 'button', 'aria-label': t('gh.close'), title: t('gh.close'), onClick: function () { s.close(); } }, ic('close'));
      body.appendChild(x);
      var layer = h('div.gh-layer', scrim, body);
      scrim.addEventListener('click', function () { s.close(); });
      root.appendChild(layer);
      requestAnimationFrame(function () { layer.classList.add('in'); });
      var s = { body: body, layer: layer, close: function (instant) {
        if (ui.sheet === s) ui.sheet = null;
        if (instant) { layer.remove(); return; }
        layer.classList.remove('in'); layer.classList.add('out');
        setTimeout(function () { layer.remove(); }, 260);
        if (s.onClose) s.onClose();
      } };
      ui.sheet = s;
      setTimeout(function () { try { x.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }, 30);
      return s;
    }

    // ------------------------------------------------------------ card element
    function frameOf(level) { return MT().perks(level).frame; }
    function cardEl(c, o) {
      o = o || {};
      var own = S.collection[c.id], lv = own ? own.level : 0;
      var cost = own ? MT().upgradeCost(c.id, lv) : null;
      var can = own && MT().canUpgrade(S, c.id).ok;
      var a = R().army(c.army);
      var el = h((o.tag || 'button') + '.gh-card', {
        type: o.tag ? null : 'button', 'data-rarity': c.rarity, 'data-frame': own ? frameOf(lv) : 'none', 'data-owned': own ? '1' : '0',
        'data-card': c.id, 'data-testid': 'gh-card', 'data-shop': o.shop ? '1' : null, 'aria-label': cardName(c) + ' · ' + t('role.' + c.role) + ' · ' + t('rar.' + c.rarity),
        style: { '--army': a ? a.color : '' }, onClick: o.onClick || null },
        h('span.gh-card-face',
          h('span.gh-card-glow'),
          h('img.gh-card-art' + (c.mirror ? '.mirror' : ''), { src: (opts.base || '') + c.art, alt: '', draggable: 'false', loading: 'lazy' }),
          h('span.gh-card-role', { 'aria-hidden': 'true' }, GLYPH[c.role]),
          own ? h('span.gh-card-lv.gh-stroke-sm', t('gh.lv', { n: lv })) : (o.shop ? h('span.gh-card-new.gh-stroke-sm', t('gh.new')) : h('span.gh-card-lock', ic('lock'))),
          c.alt ? h('span.gh-card-alt', t('bk.altArt')) : null,
          can ? h('span.gh-card-up', ic('up')) : null),
        h('span.gh-card-name', cardName(c)),
        o.noBar ? null : (own ? h('span.gh-card-bar' + (can ? '.ready' : '') + (cost ? '' : '.max'),
          h('i', { style: { width: cost ? Math.min(100, Math.round(own.count / cost.copies * 100)) + '%' : '100%' } }),
          h('em', cost ? own.count + '/' + cost.copies : t('bk.max'))) : h('span.gh-card-bar.none', h('em', '—'))));
      return el;
    }
    function lockedCard(army, role) {
      return h('div.gh-card.gh-card-ghost', { 'data-rarity': R().ROLE_RARITY[role], 'data-owned': '0', style: { '--army': army.color }, 'aria-label': tx(army.name) + ' · ' + t('role.' + role) + ' · ' + t('bk.comingSoon') },
        h('span.gh-card-face', h('span.gh-card-sil', GLYPH[role]), h('span.gh-card-lock', ic('lock'))),
        h('span.gh-card-name', t('role.' + role)),
        h('span.gh-card-bar.none', h('em', t('bk.comingSoon'))));
    }

    // ================================================================ HUB
    function deckFan() {
      var fan = h('div.gh-fan', { 'aria-hidden': 'true' });
      MT().deckCards(S).forEach(function (c, i) {
        if (!c) return;
        fan.appendChild(h('span.gh-fan-c', { 'data-rarity': c.rarity, style: { '--i': i, '--army': R().army(c.army).color } },
          h('img' + (c.mirror ? '.mirror' : ''), { src: (opts.base || '') + c.art, alt: '', draggable: 'false' })));
      });
      return fan;
    }
    function tile(id, o) {
      var live = !!o.live;
      var el = h('button.gh-tile.gh-tile-' + id + (live ? '.live' : '.soon') + (o.wide ? '.wide' : ''), { type: 'button', 'data-testid': 'gh-tile-' + id, 'data-game': id, onClick: o.onClick },
        h('span.gh-tile-art', o.art),
        h('span.gh-tile-txt',
          o.kicker ? h('span.gh-tile-kick', o.kicker) : null,
          h('span.gh-tile-name.gh-stroke', o.name),
          h('span.gh-tile-sub', o.sub),
          o.extra || null),
        live ? h('span.gh-tile-go.gh-stroke-sm', t('gh.play'), ic('next')) : h('span.gh-ribbon.gh-stroke-sm', t('gh.soon')),
        !live && !o.wide ? h('span.gh-tile-more', t('gh.more'), ic('next')) : null);
      return el;
    }
    function chessArt() {
      var k = MT().deckCards(S)[0];
      return [h('span.gh-board-bg'), k ? h('img.gh-tile-hero' + (k.mirror ? '.mirror' : ''), { src: (opts.base || '') + k.art, alt: '', draggable: 'false' }) : null, h('span.gh-glyph-big', '♜')];
    }
    function checkersArt() {
      var d = MT().deckCards(S), p = d[5], k = d[0];
      function disc(c, cls) { return h('span.gh-disc.' + cls, c ? face(c, opts.base) : null); }
      return [h('span.gh-board-bg.dark'), disc(p, 'd1'), disc(p, 'd2'), disc(k, 'd3.king')];
    }
    function roadArt() {
      return svg('<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
        '<path class="dune2" d="M0 78 C40 60 70 66 110 74 S170 62 200 70 V120 H0z"/>' +
        '<path class="dune" d="M0 92 C50 76 90 90 130 86 S180 78 200 84 V120 H0z"/>' +
        '<path class="road" d="M10 112 C40 96 60 104 84 92 S120 70 146 72 S182 58 196 48"/>' +
        '<g class="city"><rect x="26" y="88" width="16" height="12" rx="2"/><path d="M26 88 a8 8 0 0 1 16 0z"/></g>' +
        '<g class="city"><rect x="96" y="70" width="18" height="14" rx="2"/><path d="M96 70 a9 9 0 0 1 18 0z"/><rect x="116" y="64" width="5" height="20" rx="2"/></g>' +
        '<g class="city"><rect x="166" y="46" width="14" height="12" rx="2"/><path d="M166 46 a7 7 0 0 1 14 0z"/></g>' +
        '<circle class="sun" cx="160" cy="24" r="12"/></svg>', 'gh-svgart');
    }
    function bladesArt() {
      var hex = function (x, y, cls) { return '<path class="hx ' + cls + '" transform="translate(' + x + ' ' + y + ')" d="M0 -20 17.3 -10 17.3 10 0 20 -17.3 10 -17.3 -10z"/>'; };
      return svg('<svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
        hex(60, 40, 'rice') + hex(95, 40, 'iron') + hex(130, 40, 'wood') + hex(42, 70, 'wood') + hex(77, 70, 'forge') + hex(112, 70, 'rice') + hex(147, 70, 'iron') + hex(60, 100, 'iron') + hex(95, 100, 'rice') + hex(130, 100, 'forge') +
        '<g class="katana" transform="rotate(-28 100 64)"><rect x="40" y="61" width="104" height="5" rx="2.5"/><rect x="144" y="59" width="6" height="9" rx="1.5" class="tsuba"/><rect x="150" y="61.2" width="26" height="4.6" rx="2" class="tsuka"/></g></svg>', 'gh-svgart');
    }
    function miniArt() {
      return h('span.gh-mini-icons', h('span', ic('dice')), h('span', ic('tower')), h('span', ic('scroll')));
    }
    function soonSheet(id) {
      var s = sheet('gh-soon-sheet', 'gh-soon');
      var art = id === 'road' ? roadArt() : id === 'blades' ? bladesArt() : miniArt();
      s.body.appendChild(h('div.gh-soon-art.gh-tile-' + id, art));
      s.body.appendChild(h('div.gh-kicker', t('gh.soonTitle')));
      s.body.appendChild(h('h2.gh-h2.gh-stroke', t('game.' + id + '.name')));
      if (id === 'mini') {
        s.body.appendChild(h('ul.gh-mini-list', ['fate', 'tower', 'scrolls'].map(function (m, i) {
          return h('li', h('span.gh-mini-ic', ic(['dice', 'tower', 'scroll'][i])), h('div', h('b', t('mini.' + m + '.name')), h('p', t('mini.' + m + '.text'))));
        })));
      } else {
        s.body.appendChild(h('div.gh-wt', t('gh.workingTitle')));
        s.body.appendChild(h('p.gh-concept', t('game.' + id + '.concept')));
      }
      s.body.appendChild(h('p.gh-note', t('gh.soonNote')));
    }
    function renderHub() {
      ui.topOpts = { back: opts.onClose ? function () { ctrl.close(); } : null, title: null };
      var page = h('main.gh-page.gh-hub', { 'data-testid': 'gh-hub' });
      page.appendChild(topBar(ui.topOpts));
      page.appendChild(h('div.gh-hero', h('h1.gh-title.gh-stroke-lg', t('gh.title')), h('p.gh-tagline', t('gh.tagline'))));
      var bar = h('button.gh-barracks', { type: 'button', 'data-testid': 'gh-open-barracks', onClick: function () { go('barracks', { tab: 'collection' }); } },
        deckFan(),
        h('span.gh-barracks-txt', h('span.gh-barracks-name.gh-stroke', t('bk.title')), h('span.gh-barracks-sub', t('gh.barracksCta')),
          h('span.gh-barracks-deck', t('gh.deckOf', { n: MT().deckCards(S).filter(Boolean).length }))),
        h('span.gh-barracks-go', ic('next')));
      page.appendChild(bar);
      var grid = h('div.gh-tiles');
      grid.appendChild(tile('chess', { live: true, name: t('game.chess.name'), sub: t('game.chess.sub'), art: chessArt(),
        onClick: function () { if (typeof opts.onPlayChess === 'function') opts.onPlayChess(); else toast(t('gh.chessNoHook')); } }));
      grid.appendChild(tile('checkers', { live: true, name: t('game.checkers.name'), sub: t('game.checkers.sub'), art: checkersArt(), kicker: t('gh.new'),
        onClick: function () { go('checkers'); } }));
      grid.appendChild(tile('road', { name: t('game.road.name'), sub: t('game.road.sub'), art: roadArt(), onClick: function () { soonSheet('road'); } }));
      grid.appendChild(tile('blades', { name: t('game.blades.name'), sub: t('game.blades.sub'), art: bladesArt(), onClick: function () { soonSheet('blades'); } }));
      grid.appendChild(tile('mini', { wide: true, name: t('game.mini.name'), sub: t('game.mini.sub'), art: miniArt(),
        extra: h('span.gh-mini-chips', ['fate', 'tower', 'scrolls'].map(function (m) { return h('span.gh-chip', t('mini.' + m + '.name')); })),
        onClick: function () { soonSheet('mini'); } }));
      page.appendChild(grid);
      return page;
    }

    // ================================================================ BARRACKS
    function renderBarracks(p) {
      ui.tab = (p && p.tab) || ui.tab || 'collection';
      ui.topOpts = { back: function () { go('hub'); }, title: t('bk.title') };
      var page = h('main.gh-page.gh-barracks-page', { 'data-testid': 'gh-barracks', 'data-tab': ui.tab });
      page.appendChild(topBar(ui.topOpts));
      page.appendChild(h('h1.gh-ptitle.gh-stroke', t('bk.title')));
      var tabs = h('div.gh-seg.gh-tabs', { role: 'tablist' });
      [['collection', 'cards'], ['deck', 'swords'], ['shop', 'bag']].forEach(function (x) {
        tabs.appendChild(h('button.gh-seg-b', { type: 'button', role: 'tab', 'aria-selected': String(ui.tab === x[0]), 'aria-pressed': String(ui.tab === x[0]), 'data-testid': 'gh-tab-' + x[0],
          onClick: function () { if (ui.tab !== x[0]) go('barracks', { tab: x[0] }); } }, ic(x[1]), h('span', t('bk.tab.' + x[0]))));
      });
      page.appendChild(tabs);
      var body = h('div.gh-tabbody');
      page.appendChild(body);
      if (ui.tab === 'deck') renderDeck(body);
      else if (ui.tab === 'shop') renderShop(body);
      else renderCollection(body);
      return page;
    }
    function renderCollection(body) {
      var L = S.profile.level;
      var chips = h('div.gh-filters', { role: 'group', 'data-testid': 'gh-filters' });
      R().IPS.forEach(function (ip) { chips.appendChild(h('span.gh-ip', tx(ip.name))); });
      function chip(id, label, locked, color) {
        return h('button.gh-fchip' + (locked ? '.locked' : ''), { type: 'button', 'aria-pressed': String(ui.filter === id), 'data-army': id, style: color ? { '--army': color } : null,
          onClick: function () { ui.filter = id; rerender(); } }, locked ? ic('lock') : (color ? h('i.gh-dot') : null), label);
      }
      chips.appendChild(chip('all', t('bk.all')));
      R().ARMIES.forEach(function (a) { chips.appendChild(chip(a.id, tx(a.name), !a.playable, a.color)); });
      body.appendChild(chips);
      var allCards = R().CARDS.filter(function (c) { return R().army(c.army).playable; });
      var have = allCards.filter(function (c) { return S.collection[c.id]; }).length;
      body.appendChild(h('div.gh-count', t('bk.collected', { a: have, b: allCards.length })));
      var grid = h('div.gh-grid', { 'data-testid': 'gh-collection' });
      var fa = ui.filter === 'all' ? null : R().army(ui.filter);
      if (fa && !fa.playable) {
        body.appendChild(h('div.gh-pack', { style: { '--army': fa.color } }, h('span.gh-pack-lock', ic('lock')),
          h('div', h('b', t('bk.packSoon', { army: tx(fa.name) })), h('span', (fa.king ? tx(fa.king) + ' · ' : '') + tx(fa.era) + ' · ' + (L >= fa.unlockLevel ? t('bk.comingSoon') : t('bk.opensAt', { n: fa.unlockLevel }))))));
        R().ROLES.forEach(function (r) { grid.appendChild(lockedCard(fa, r)); });
      } else {
        var list = fa ? allCards.filter(function (c) { return c.army === fa.id; }) : allCards;
        var order = { K: 0, Q: 1, R: 2, B: 3, N: 4, P: 5 };
        list = list.slice().sort(function (x, y) {
          var ox = S.collection[x.id] ? 0 : 1, oy = S.collection[y.id] ? 0 : 1;
          return ox - oy || order[x.role] - order[y.role] || (x.base ? 0 : 1) - (y.base ? 0 : 1);
        });
        list.forEach(function (c) { grid.appendChild(cardEl(c, { onClick: function () { detail(c.id); } })); });
      }
      body.appendChild(grid);
    }
    function momentText(m) {
      if (!m) return null;
      if (m.text) return tx(m.text);
      var v = { n: m.n, game: t('g.' + (m.g || 'chess')), date: dateLabel(m.d) };
      return t('moment.' + (m.kind || 'captures'), v);
    }
    function detail(id) {
      var c = R().card(id); if (!c) return;
      var s = sheet('gh-detail', 'gh-detail');
      function paint() {
        var b = s.body; while (b.children.length > 1) b.removeChild(b.lastChild);
        var own = S.collection[id], lv = own ? own.level : 0, a = R().army(c.army);
        var head = h('div.gh-d-head', { style: { '--army': a.color } },
          cardEl(c, { tag: 'div', noBar: true }),
          h('div.gh-d-id',
            h('div.gh-d-chips', h('span.gh-chip.r-' + c.rarity, t('rar.' + c.rarity)), h('span.gh-chip', GLYPH[c.role] + ' ' + t('role.' + c.role)), h('span.gh-chip.army', { style: { '--army': a.color } }, h('i.gh-dot'), tx(a.name))),
            h('h2.gh-d-name.gh-stroke', cardName(c)),
            lv >= 3 ? h('div.gh-d-title', tx(c.title)) : h('div.gh-d-title.locked', ic('lock'), t('bk.titleLocked')),
            h('p.gh-d-blurb', '“' + tx(c.blurb) + '”')));
        b.appendChild(head);
        // level + upgrade
        var box = h('div.gh-d-up');
        if (!own) {
          box.appendChild(h('div.gh-d-none', ic('lock'), h('div', h('b', t('bk.notOwned')), h('span', t('bk.findInShop')))));
        } else {
          var cost = MT().upgradeCost(id, lv), chk = MT().canUpgrade(S, id);
          box.appendChild(h('div.gh-d-lvrow',
            h('span.gh-d-lv.gh-stroke-sm', { 'data-frame': frameOf(lv) }, t('gh.lv', { n: lv })),
            h('div.gh-d-copies', h('span', t('bk.copies')),
              h('span.gh-card-bar' + (chk.ok ? '.ready' : '') + (cost ? '' : '.max'), h('i', { style: { width: cost ? Math.min(100, Math.round(own.count / cost.copies * 100)) + '%' : '100%' } }), h('em', cost ? own.count + '/' + cost.copies : t('bk.max'))))));
          if (cost) {
            var upBtn = h('button.gh-btn.gh-btn-orange.gh-d-upbtn', { type: 'button', 'data-testid': 'gh-upgrade', disabled: chk.ok ? null : true,
              onClick: function () {
                var r = commit(MT().upgrade(S, id));
                if (r.ok) { toast(t('bk.upgraded', { name: cardName(c), n: r.level }), 'good'); refreshTop(); paint(); rerenderBelow(); }
              } }, h('span.gh-btn-label.gh-stroke', t('bk.upgrade')), h('span.gh-btn-cost', coin(), fmt(cost.gold)));
            box.appendChild(upBtn);
            if (!chk.ok) box.appendChild(h('div.gh-d-why', chk.err === 'copies' ? t('bk.needCopies', { n: cost.copies - own.count }) : t('bk.needGold')));
          }
          var inDeck = S.deck[c.role] === id;
          var sp = MT().sellPrice(id);
          var canSell = own.count > 0 || !inDeck;
          box.appendChild(h('div.gh-d-actions',
            h('button.gh-btn.gh-btn-purple', { type: 'button', 'data-testid': 'gh-to-deck', disabled: inDeck ? true : null,
              onClick: function () { var r = commit(MT().setDeck(S, c.role, id)); if (r.ok) { toast(t('deck.set', { role: t('role.' + c.role), name: cardName(c) })); paint(); rerenderBelow(); } } },
              inDeck ? ic('check') : null, h('span.gh-btn-label.gh-stroke', inDeck ? t('bk.inDeck') : t('bk.toDeck'))),
            h('button.gh-btn.gh-btn-dark', { type: 'button', 'data-testid': 'gh-sell', disabled: canSell ? null : true, title: canSell ? '' : t('bk.sellLast'),
              onClick: function () { var r = commit(MT().sell(S, id)); if (r.ok) { toast(t('bk.sold', { g: r.gold })); refreshTop(); paint(); rerenderBelow(); } } },
              h('span.gh-btn-label.gh-stroke', t('bk.sell')), h('span.gh-btn-cost', coin(), '+' + fmt(sp)))));
          if (!canSell) box.appendChild(h('div.gh-d-why', t('bk.sellLast')));
        }
        b.appendChild(box);
        // perks ladder
        var hasAlt = R().CARDS.some(function (x) { return x.altOf === (c.altOf || c.id); });
        var perks = h('ol.gh-perks');
        for (var L = 1; L <= MT().ECON.maxHeroLevel; L++) {
          var txt = L === 3 ? t('perk.3', { title: tx(c.title) }) : L === 4 ? t('perk.4', { super: tx(c.superName) }) : L === 5 ? (hasAlt && !c.alt ? t('perk.5') : t('perk.5plain')) : t('perk.' + L);
          perks.appendChild(h('li' + (lv >= L ? '.on' : ''), h('span.gh-perk-lv', { 'data-frame': frameOf(L) }, String(L)), h('span', txt, L === 4 && lv >= 4 ? h('em', ' — ' + tx(c.superLine)) : null)));
        }
        b.appendChild(h('section.gh-d-sec', h('h3', t('bk.perks')), perks, h('p.gh-fair', ic('dice'), t('bk.fair'))));
        // chronicle
        var ch = MT().chronicle(S, id);
        var stats = h('div.gh-stats', [['matches', ch.matches], ['wins', ch.wins], ['captures', ch.captures], ['deaths', ch.deaths], ['supers', ch.supers]].map(function (x) {
          return h('div.gh-stat', h('b.gh-stroke-sm', String(x[1])), h('span', t('chr.' + x[0])));
        }));
        var mom = momentText(ch.moment);
        var battles = ch.battles.length ? h('ul.gh-battles', ch.battles.map(function (bt) {
          return h('li.r-' + bt.r, h('span.gh-res', t('gh.res.' + bt.r)),
            h('span.gh-bt-main', h('span.gh-bt-g', t('g.' + bt.g) + (bt.o ? ' · ' + t('chr.vs', { army: armyName(bt.o) }) : '')),
              h('span.gh-bt-c', t('chr.cap', { n: bt.c }) + (bt.x ? ' · ' + t('chr.fell', { n: bt.x }) : ''))),
            h('span.gh-bt-d', dateLabel(bt.d)));
        })) : h('p.gh-empty', t('chr.none'));
        b.appendChild(h('section.gh-d-sec.gh-chron', { 'data-testid': 'gh-chronicle' }, h('h3', t('chr.title')), stats,
          h('div.gh-moment' + (mom ? '' : '.empty'), h('span.gh-moment-k', ic('star'), t('chr.moment')), h('p', mom || t('chr.noMoment'))),
          h('h4', t('chr.last')), battles));
      }
      paint();
    }
    /** repaint the page under an open sheet (collection bars, deck, shop) without closing the sheet */
    function rerenderBelow() {
      var page = root.querySelector('.gh-page');
      if (!page || ui.screen === 'checkers') return;
      clearTimers();
      var fresh = buildScreen(ui.screen, ui.params);
      root.replaceChild(fresh, page);
    }
    function renderDeck(body) {
      body.appendChild(h('div.gh-deck-head', h('h2.gh-h2.gh-stroke', t('deck.title')), h('p.gh-hint', t('deck.hint'))));
      var slots = h('div.gh-deck', { 'data-testid': 'gh-deck' });
      R().ROLES.forEach(function (role) {
        var id = S.deck[role], c = id ? R().card(id) : null;
        slots.appendChild(h('div.gh-slot', { 'data-role': role },
          h('span.gh-slot-role', GLYPH[role] + ' ' + t('role.' + role)),
          c ? cardEl(c, { onClick: function () { picker(role); } }) : h('button.gh-card.gh-card-empty', { type: 'button', onClick: function () { picker(role); } }, GLYPH[role])));
      });
      body.appendChild(slots);
      body.appendChild(h('div.gh-notes', h('p.gh-note', ic('swords'), t('deck.checkers')), h('p.gh-note', ic('dice'), t('bk.fair'))));
    }
    function picker(role) {
      var s = sheet('gh-picker', 'gh-picker');
      s.body.appendChild(h('h2.gh-h2.gh-stroke', t('deck.pick', { role: t('role.' + role) })));
      var grid = h('div.gh-grid.gh-grid-pick');
      R().cards({ role: role }).filter(function (c) { return S.collection[c.id]; }).forEach(function (c) {
        var el = cardEl(c, { onClick: function () {
          var r = commit(MT().setDeck(S, role, c.id));
          if (r.ok) { toast(t('deck.set', { role: t('role.' + role), name: cardName(c) })); s.close(); rerender(); }
        } });
        if (S.deck[role] === c.id) el.classList.add('picked');
        grid.appendChild(el);
      });
      s.body.appendChild(grid);
    }
    function untilMidnight() {
      var n = now(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
      var sec = Math.max(0, Math.floor((m - n) / 1000));
      function p(x) { return (x < 10 ? '0' : '') + x; }
      return p(Math.floor(sec / 3600)) + ':' + p(Math.floor(sec / 60) % 60) + ':' + p(sec % 60);
    }
    function renderShop(body) {
      var r = MT().shop(S, day());
      if (r.state !== S) commit(r);
      var timer = h('span.gh-timer', t('shop.refresh', { t: untilMidnight() }));
      if (opts.now == null) ui.timers.push(setInterval(function () { timer.textContent = t('shop.refresh', { t: untilMidnight() }); }, 1000));
      body.appendChild(h('div.gh-shop-head', h('h2.gh-h2.gh-stroke', t('shop.title')), timer));
      var grid = h('div.gh-offers', { 'data-testid': 'gh-shop' });
      S.shop.offers.forEach(function (o, i) {
        var c = R().card(o.id);
        var afford = S.profile.gold >= o.price;
        grid.appendChild(h('div.gh-offer' + (o.sold ? '.sold' : ''), { 'data-rarity': c.rarity },
          cardEl(c, { shop: true, noBar: true, onClick: function () { detail(c.id); } }),
          h('span.gh-offer-x.gh-stroke-sm', '×' + o.copies),
          h('button.gh-btn.gh-btn-buy' + (afford ? '' : '.poor'), { type: 'button', 'data-testid': 'gh-buy', disabled: o.sold ? true : null, 'aria-label': cardName(c) + ' ×' + o.copies + ' · ' + o.price,
            onClick: function () {
              var res = commit(MT().buy(S, i, day()));
              if (res.ok) { toast(t('bk.bought', { name: cardName(c), n: res.copies }), 'good'); refreshTop(); rerender(); }
              else if (res.err === 'gold') toast(t('shop.noGold'), 'bad');
            } }, o.sold ? h('span.gh-btn-label', t('shop.sold')) : [coin(), h('span.gh-btn-label.gh-stroke-sm', fmt(o.price))])));
      });
      body.appendChild(grid);
      var L = S.profile.level, locks = R().RARITIES.filter(function (x) { return L < MT().ECON.shopRarityLevel[x]; });
      if (locks.length) body.appendChild(h('div.gh-locks', locks.map(function (x) { return h('span.gh-chip', ic('lock'), t('shop.rarityLock', { rarity: t('rars.' + x), n: MT().ECON.shopRarityLevel[x] })); })));
      // sell spare copies
      var spare = Object.keys(S.collection).filter(function (id) { return S.collection[id].count > 0; });
      var sellBox = h('section.gh-sellbox', h('h3', t('shop.sellTitle')));
      if (!spare.length) sellBox.appendChild(h('p.gh-empty', t('shop.sellNone')));
      else spare.forEach(function (id) {
        var c = R().card(id);
        sellBox.appendChild(h('div.gh-sellrow',
          h('span.gh-sell-art', face(c, opts.base)),
          h('div.gh-sell-txt', h('b', cardName(c)), h('span', t('rar.' + c.rarity) + ' · ' + t('shop.spare', { n: S.collection[id].count }))),
          h('button.gh-btn.gh-btn-dark.gh-btn-sm.gh-sellbtn', { type: 'button', 'aria-label': t('bk.sell') + ' · ' + cardName(c), title: t('bk.sell'),
            onClick: function () { var res = commit(MT().sell(S, id)); if (res.ok) { toast(t('bk.sold', { g: res.gold })); refreshTop(); rerender(); } } },
            h('span.gh-btn-label.gh-stroke-sm', t('bk.sell')), h('span.gh-btn-cost', coin(), '+' + fmt(MT().sellPrice(id))))));
      });
      body.appendChild(sellBox);
    }

    // ================================================================ CHECKERS
    var G = null;     // the checkers session
    function ckArmies() {
      var d = MT().deckCards(S), me = d[5] ? d[5].army : 'tokugawa';
      var others = R().playableArmies().filter(function (a) { return a !== me; });
      var n = (S.stats.byGame.checkers && S.stats.byGame.checkers.matches) || 0;
      var ai = others[n % others.length] || 'maurya';
      var base = R().baseCards(ai);
      return { men: d[5], king: d[0], aiArmy: ai, aiMen: base[5], aiKing: base[0] };
    }
    function renderCheckers() {
      ui.topOpts = { back: function () { leaveCheckers(); }, title: t('ck.title') };
      var page = h('main.gh-page.gh-ck', { 'data-testid': 'gh-checkers' });
      page.appendChild(topBar(ui.topOpts));
      if (!G) G = { phase: 'setup', diff: (S.ckDiff || 'normal'), seed: (opts.seed != null ? opts.seed : (Date.now() >>> 0)) };
      var cast = ckArmies(); G.cast = cast;
      if (!G.game) G.game = CK().newGame({ seed: G.seed });
      var aiName = armyName(cast.aiArmy);
      var aiStrip = h('div.gh-ck-player.ai', { style: { '--army': R().army(cast.aiArmy).color } },
        h('span.gh-ck-ava', face(cast.aiKing, opts.base)),
        h('div.gh-ck-pn', h('b', aiName), h('span.gh-ck-cap', { 'data-k': 'ai' }, '')));
      var meStrip = h('div.gh-ck-player.me',
        h('span.gh-ck-ava', face(cast.king, opts.base)),
        h('div.gh-ck-pn', h('b', t('ck.you')), h('span.gh-ck-cap', { 'data-k': 'me' }, '')));
      var status = h('div.gh-ck-status', { 'data-testid': 'gh-ck-status', role: 'status', 'aria-live': 'polite' });
      var board = h('div.gh-ck-board', { 'data-testid': 'gh-ck-board' });
      var squares = h('div.gh-ck-squares'), layer = h('div.gh-ck-pieces', { 'aria-hidden': 'true' });
      for (var row = 7; row >= 0; row--) for (var col = 0; col < 8; col++) {
        var i = row * 8 + col;
        if (CK().dark(i)) squares.appendChild(h('button.gh-sq.dark', { type: 'button', 'data-i': String(i), 'aria-label': t('ck.sq', { sq: CK().idxToSq(i) }), onClick: onSquare(i) }));
        else squares.appendChild(h('span.gh-sq.light'));
      }
      board.appendChild(squares); board.appendChild(layer);
      var files = h('div.gh-ck-files', 'abcdefgh'.split('').map(function (f) { return h('span', f); }));
      var actions = h('div.gh-ck-actions',
        h('button.gh-btn.gh-btn-dark.gh-btn-sm', { type: 'button', onClick: function () { rulesSheet(); } }, ic('help'), h('span.gh-btn-label.gh-stroke-sm', t('ck.rules'))),
        h('button.gh-btn.gh-btn-dark.gh-btn-sm', { type: 'button', 'data-testid': 'gh-ck-resign', onClick: function () { if (G.phase === 'play') finish({ winner: 'b', reason: 'resign' }); } }, ic('flag'), h('span.gh-btn-label.gh-stroke-sm', t('ck.resign'))));
      var side = h('div.gh-ck-side', aiStrip, status, meStrip, actions);
      page.appendChild(h('div.gh-ck-wrap', h('div.gh-ck-boardwrap', board, files), side));
      G.view = { board: board, layer: layer, squares: squares, status: status, els: {} };
      if (G.phase === 'setup') page.appendChild(setupPanel());
      paintBoard();
      return page;
    }
    function setupPanel() {
      var cast = G.cast;
      var seg = h('div.gh-seg.gh-diff', { role: 'group', 'aria-label': t('ck.difficulty') });
      ['easy', 'normal', 'hard'].forEach(function (d) {
        seg.appendChild(h('button.gh-seg-b', { type: 'button', 'aria-pressed': String(G.diff === d), 'data-diff': d, onClick: function () {
          G.diff = d; S.ckDiff = d; MT().save(S, store);
          Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.diff === d)); });
        } }, t('ck.' + d)));
      });
      function mini(c, king) { return h('span.gh-disc.mine' + (king ? '.king' : ''), face(c, opts.base), king ? h('span.gh-crown', ic('crown')) : null); }
      return h('div.gh-ck-setup', { 'data-testid': 'gh-ck-setup' },
        h('div.gh-ck-setup-card',
          h('div.gh-ck-lineup', mini(cast.men), mini(cast.king, true), h('span.gh-vs.gh-stroke', '×'),
            h('span.gh-disc.theirs', { style: { '--army': R().army(cast.aiArmy).color } }, face(cast.aiMen, opts.base))),
          h('p.gh-hint', t('ck.lineup')),
          h('div.gh-kicker', t('ck.vs', { army: armyName(cast.aiArmy) })),
          h('div.gh-label', t('ck.difficulty')), seg,
          h('button.gh-btn.gh-btn-orange.gh-btn-big', { type: 'button', 'data-testid': 'gh-ck-start', onClick: function () { startCheckers(); } }, h('span.gh-btn-label.gh-stroke', t('ck.start')))));
    }
    function startCheckers() {
      G.phase = 'play'; G.sel = null; G.busy = false;
      G.stats = { menCaps: 0, kingCaps: 0, menLost: 0, kingsLost: 0, chain: 0, myCaps: 0, aiCaps: 0 };
      G.game = CK().newGame({ seed: G.seed });
      G.pids = []; G.nextPid = 1;
      G.game.board.forEach(function (v, i) { G.pids[i] = v ? G.nextPid++ : null; });
      var p = root.querySelector('.gh-ck-setup'); if (p) p.remove();
      paintBoard();
    }
    function leaveCheckers() {
      if (G && G.phase === 'play' && !G.game.over && G.game.ply > 0) {
        var s = sheet('gh-confirm', 'gh-confirm');
        s.body.appendChild(h('h2.gh-h2.gh-stroke', t('ck.leave')));
        s.body.appendChild(h('div.gh-d-actions',
          h('button.gh-btn.gh-btn-dark', { type: 'button', onClick: function () { s.close(); } }, h('span.gh-btn-label.gh-stroke', t('ck.stay'))),
          h('button.gh-btn.gh-btn-orange', { type: 'button', 'data-testid': 'gh-ck-leave', onClick: function () { s.close(true); G = null; go('hub'); } }, h('span.gh-btn-label.gh-stroke', t('ck.leaveYes')))));
        return;
      }
      G = null; go('hub');
    }
    function rulesSheet() {
      var s = sheet('gh-rules', 'gh-rules');
      s.body.appendChild(h('h2.gh-h2.gh-stroke', t('ck.rules')));
      s.body.appendChild(h('p.gh-concept', t('ck.rulesText')));
    }
    function sqPos(i) { return { x: (i % 8) * 100, y: (7 - Math.floor(i / 8)) * 100 }; }
    function pieceArt(v) {
      var c = G.cast;
      return v === 1 ? c.men : v === 2 ? c.king : v === -1 ? c.aiMen : c.aiKing;
    }
    /** draw pieces from G.game + G.pids; overrides {pid: square} and ghosts {square: true} show a move in progress */
    function paintBoard(over, ghosts) {
      var V = G.view; if (!V) return;
      over = over || {}; ghosts = ghosts || {};
      var game = G.game, seen = {};
      for (var i = 0; i < 64; i++) {
        var v = game.board[i]; if (!v) continue;
        var pid = G.pids ? G.pids[i] : 'p' + i;
        if (pid == null) pid = 'p' + i;
        seen[pid] = true;
        var el = V.els[pid];
        var at = over[pid] != null ? over[pid] : i;
        var king = Math.abs(v) === 2 || (G.promo && G.promo[pid]);
        var art = pieceArt(king ? (v > 0 ? 2 : -2) : (v > 0 ? 1 : -1));
        if (!el) {
          el = h('span.gh-piece', h('span.gh-piece-in', h('span.gh-face', h('img', { alt: '', draggable: 'false' }))), h('span.gh-crown', ic('crown')));
          V.els[pid] = el; V.layer.appendChild(el);
        }
        el.classList.toggle('w', v > 0); el.classList.toggle('b', v < 0); el.classList.toggle('king', !!king);
        el.classList.toggle('ghost', !!ghosts[i]);
        if (v < 0) el.style.setProperty('--army', R().army(G.cast.aiArmy).color);
        var img = el.querySelector('img');
        var src = (opts.base || '') + art.art;
        if (img.getAttribute('src') !== src) img.setAttribute('src', src);
        img.classList.toggle('mirror', !!art.mirror);
        var p = sqPos(at);
        el.style.transform = 'translate(' + p.x + '%, ' + p.y + '%)';
        el.dataset.sq = CK().idxToSq(at);
      }
      Object.keys(V.els).forEach(function (pid) {
        if (seen[pid]) return;
        var el = V.els[pid]; delete V.els[pid];
        el.classList.add('gone'); setTimeout(function () { el.remove(); }, 300);
      });
      paintHighlights();
      paintStatus();
    }
    function paintHighlights() {
      var V = G.view, game = G.game;
      var btns = V.squares.querySelectorAll('.gh-sq.dark');
      var mine = G.phase === 'play' && !G.busy && !game.over && game.turn === 'w';
      var moves = mine ? CK().legalMoves(game) : [];
      var forced = moves.length && moves[0].caps.length > 0;
      var movable = {}, targets = {}, capT = {};
      var sel = G.sel;
      if (sel) {
        sel.moves.forEach(function (m) { var nx = m.path[sel.step + 1]; if (nx != null) { targets[nx] = true; if (m.caps.length) capT[nx] = true; } });
      } else moves.forEach(function (m) { movable[m.from] = true; });
      var last = game.last;
      Array.prototype.forEach.call(btns, function (b) {
        var i = +b.dataset.i;
        b.classList.toggle('movable', !!movable[i] && !forced);
        b.classList.toggle('forced', !!movable[i] && forced);
        b.classList.toggle('sel', !!sel && sel.path[sel.step] === i);
        b.classList.toggle('target', !!targets[i] && !capT[i]);
        b.classList.toggle('captarget', !!capT[i]);
        b.classList.toggle('last', !!last && !sel && (last.from === i || last.to === i));
        b.disabled = !mine;
      });
    }
    function paintStatus() {
      var V = G.view, game = G.game;
      var txt = '', kind = '';
      if (G.phase === 'setup') txt = t('ck.lineup');
      else if (game.over) txt = '';
      else if (game.turn === 'b') { txt = t('ck.aiTurn', { army: armyName(G.cast.aiArmy) }); kind = 'ai'; }
      else if (G.sel && G.sel.step > 0) { txt = t('ck.keepCapturing'); kind = 'forced'; }
      else if (CK().mustCapture(game)) { txt = t('ck.mustCapture'); kind = 'forced'; }
      else { txt = t('ck.yourTurn'); kind = 'me'; }
      V.status.textContent = txt; V.status.dataset.kind = kind;
      var cnt = CK().count(game);
      var capMe = 12 - (cnt.b + cnt.bk), capAi = 12 - (cnt.w + cnt.wk);
      var a = root.querySelector('.gh-ck-cap[data-k="me"]'), b = root.querySelector('.gh-ck-cap[data-k="ai"]');
      if (a) a.textContent = t('ck.captured', { n: capMe });
      if (b) b.textContent = t('ck.captured', { n: capAi });
    }
    function onSquare(i) {
      return function () {
        if (!G || G.phase !== 'play' || G.busy || G.game.over || G.game.turn !== 'w') return;
        var moves = CK().legalMoves(G.game), sel = G.sel;
        if (sel) {
          var next = sel.moves.filter(function (m) { return m.path[sel.step + 1] === i; });
          if (next.length) {
            var step = sel.step + 1;
            var done = next.filter(function (m) { return m.path.length === step + 1; });
            if (done.length && done.length === next.length) { G.sel = null; playMove(done[0], sel.step, 'me'); return; }
            // partial multi-jump: hop now, keep choosing
            G.sel = { from: sel.from, step: step, path: sel.path.concat([i]), moves: next };
            var pid = G.pids[sel.from], ov = {}, gh = {};
            ov[pid] = i;
            next[0].caps.slice(0, step).forEach(function (c) { gh[c] = true; });
            paintBoard(ov, gh);
            return;
          }
          if (sel.step > 0) return;            // mid-capture: only the next landing squares count
        }
        var mine = moves.filter(function (m) { return m.from === i; });
        if (mine.length) { G.sel = { from: i, step: 0, path: [i], moves: mine }; paintBoard(); return; }
        if (G.sel) { G.sel = null; paintBoard(); }
      };
    }
    function sleep(ms) { return new Promise(function (r) { ui.timers.push(setTimeout(r, ms)); }); }
    function playMove(m, fromStep, who) {
      G.busy = true;
      var pid = G.pids[m.from], ov = {}, gh = {};
      var hop = opts.fast ? 0 : 230;
      var chain = Promise.resolve();
      m.caps.slice(0, fromStep).forEach(function (c) { gh[c] = true; });
      for (var k = Math.max(1, fromStep + 1); k < m.path.length; k++) {
        (function (k) {
          chain = chain.then(function () {
            ov[pid] = m.path[k];
            if (m.caps[k - 1] != null) gh[m.caps[k - 1]] = true;
            if (G.promo == null) G.promo = {};
            var r = Math.floor(m.path[k] / 8);
            if (m.promote && ((who === 'me' && r === 7) || (who === 'ai' && r === 0))) G.promo[pid] = true;
            paintBoard(ov, gh);
            return sleep(hop);
          });
        })(k);
      }
      return chain.then(function () {
        var before = G.game.board;
        // stats
        if (who === 'me') {
          if (m.king) G.stats.kingCaps += m.caps.length; else G.stats.menCaps += m.caps.length;
          G.stats.chain = Math.max(G.stats.chain, m.caps.length);
        } else m.caps.forEach(function (c) { if (Math.abs(before[c]) === 2) G.stats.kingsLost++; else G.stats.menLost++; });
        G.game = CK().apply(G.game, m);
        G.pids[m.to] = pid; if (m.to !== m.from) G.pids[m.from] = null;
        m.caps.forEach(function (c) { G.pids[c] = null; });
        G.promo = null;
        G.busy = false;
        if (!G.view || !root.contains(G.view.board)) return;
        paintBoard();
        if (G.game.over) { ui.timers.push(setTimeout(function () { finish(G.game.over); }, opts.fast ? 0 : 450)); return; }
        if (G.game.turn === 'b') aiTurn();
      });
    }
    function aiTurn() {
      G.busy = true; paintHighlights(); paintStatus();
      ui.timers.push(setTimeout(function () {
        if (!G || G.phase !== 'play' || G.game.over) return;
        var m = CK().chooseMove(G.game, { difficulty: G.diff, seed: G.seed });
        G.busy = false;
        if (m) playMove(m, 0, 'ai');
      }, opts.fast ? 0 : 380));
    }
    function finish(over) {
      if (!G || G.phase !== 'play') return;
      G.phase = 'over';
      var res = over.winner == null ? 'draw' : (over.winner === 'w' ? 'win' : 'loss');
      var st = G.stats, cast = G.cast;
      var heroes = [{ card: cast.men.id, captures: st.menCaps, deaths: st.menLost, moment: st.chain >= 3 ? { kind: 'chain', n: st.chain, g: 'checkers', d: day() } : null }];
      var anyKing = st.kingCaps > 0 || st.kingsLost > 0 || G.game.board.some(function (v) { return v === 2; }) || st.promoted;
      if (anyKing || res === 'win') heroes.push({ card: cast.king.id, captures: st.kingCaps, deaths: st.kingsLost });
      var r = commit(MT().recordMatch(S, { game: 'checkers', result: res, difficulty: G.diff, opponent: cast.aiArmy, captures: st.menCaps + st.kingCaps, date: day(), heroes: heroes }));
      refreshTop();
      paintBoard();
      var why = over.reason === 'resign' ? t('ck.why.resign') : over.reason === 'no-moves' ? (res === 'win' ? t('ck.why.winNoMoves') : t('ck.why.lossNoMoves')) : t('ck.why.' + over.reason);
      var s = sheet('gh-result.r-' + res, 'gh-result');
      s.body.appendChild(h('div.gh-res-head', h('span.gh-res-ic', ic(res === 'win' ? 'crown' : res === 'draw' ? 'swords' : 'flag')), h('h2.gh-res-title.gh-stroke-lg', t('ck.' + res)), h('p', why)));
      s.body.appendChild(h('div.gh-res-reward', h('span', coin(), '+' + fmt(r.reward.gold)), h('span', ic('star'), '+' + fmt(r.reward.xp))));
      var lines = h('ul.gh-res-lines');
      heroes.forEach(function (x) { var c = R().card(x.card); lines.appendChild(h('li', h('span.gh-res-face', face(c, opts.base)), h('span', t('ck.heroLine', { name: cardName(c), n: x.captures })))); });
      s.body.appendChild(lines);
      r.levelUps.forEach(function (L) { s.body.appendChild(h('div.gh-res-lvl.gh-stroke-sm', t('ck.levelUp', { n: L }))); });
      r.unlocks.forEach(function (u) { s.body.appendChild(h('div.gh-res-unlock', u.kind === 'rarity' ? t('ck.unlockRarity', { what: t('rars.' + u.id) }) : t('ck.unlockArmy', { army: armyName(u.id) }))); });
      s.body.appendChild(h('div.gh-d-actions',
        h('button.gh-btn.gh-btn-dark', { type: 'button', onClick: function () { s.close(true); G = null; go('hub'); } }, h('span.gh-btn-label.gh-stroke', t('ck.toHub'))),
        h('button.gh-btn.gh-btn-orange', { type: 'button', 'data-testid': 'gh-ck-again', onClick: function () { s.close(true); G = null; go('checkers'); } }, h('span.gh-btn-label.gh-stroke', t('ck.again')))));
    }

    // ================================================================ router
    function buildScreen(name, p) {
      if (name === 'barracks') return renderBarracks(p);
      if (name === 'checkers') return renderCheckers(p);
      return renderHub(p);
    }
    function go(name, p) {
      clearTimers();
      if (ui.sheet) ui.sheet.close(true);
      if (name !== 'checkers' && G) { G = null; }
      ui.screen = name; ui.params = p || {};
      if (name === 'barracks' && p && p.tab) ui.tab = p.tab;
      root.innerHTML = '';
      root.dataset.screen = name;
      root.appendChild(buildScreen(name, ui.params));
      root.appendChild(toasts);
      try { root.scrollTop = 0; if (root.scrollIntoView && container === document.body) window.scrollTo(0, 0); } catch (e) { /* jsdom */ }
    }
    function rerender() {
      var keepScroll = window.scrollY;
      var page = root.querySelector('.gh-page');
      clearTimers();
      if (page) root.replaceChild(buildScreen(ui.screen, ui.params), page);
      try { window.scrollTo(0, keepScroll); } catch (e) { /* jsdom */ }
    }

    var ctrl = {
      go: go,
      setLang: function (l) { LANG = l === 'en' ? 'en' : 'ru'; root.dataset.lang = LANG; var g = G; go(ui.screen || 'hub', Object.assign({}, ui.params, { tab: ui.tab })); G = g; },
      state: function () { return S; },
      reload: function () { S = MT().load(store); rerender(); },
      close: function () {
        ctrl.destroy();
        if (typeof opts.onClose === 'function') opts.onClose();
      },
      /** tear down without calling onClose (the router's unmount) */
      destroy: function () { clearTimers(); document.removeEventListener('keydown', onKey); if (root.parentNode) root.remove(); },
      _game: function () { return G; }
    };
    go(opts.screen || 'hub', { tab: opts.tab });
    return ctrl;
  }

  /* Router module for ui-app.js (docs/V6-hub.md §9.2): mount(el, params) / unmount(), the same shape as BC.screens.*.
     Back and "play chess" go to the chess hub; the language follows BC.i18n. Only used once the 'games' route exists. */
  var screen = (function () {
    var cur = null, off = null;
    function app() { return BC.app; }
    return {
      mount: function (el, p) {
        p = p || {};
        var lang = 'ru';
        try { lang = BC.i18n && BC.i18n.lang ? BC.i18n.lang() : (BC.lang || 'ru'); } catch (e) { /* default */ }
        cur = open(el, { lang: lang, screen: p.screen, tab: p.tab,
          onPlayChess: function () { if (app()) app().go('hub'); },
          onClose: function () { cur = null; if (app()) app().go('hub'); } });
        try { off = BC.i18n && BC.i18n.on ? BC.i18n.on(function (l) { if (cur) cur.setLang(l); }) : null; } catch (e) { off = null; }
      },
      unmount: function () {
        if (off) { try { off(); } catch (e) { /* gone */ } off = null; }
        if (cur) { cur.destroy(); cur = null; }
      },
      ctrl: function () { return cur; }
    };
  })();

  return { hubStrings: STRINGS, hub: { open: open, screen: screen, t: function (k, v, l) { var o = LANG; if (l) LANG = l; var s = t(k, v); LANG = o; return s; }, STRINGS: STRINGS } };
});
