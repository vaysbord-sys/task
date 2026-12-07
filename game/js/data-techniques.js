/* TIMURAJI · Battle Chess — data-techniques.js (BC.techniques): the technique plates of «Осада» / Siege (V6).
 *
 * A display layer only: the engine dice are unchanged. Every fight on the Siege board shows, over each fighter, a plate
 * «Название · сила N» — N is that fighter's roll total, the name comes from this table: culture × piece class × band.
 *   band by the TOTAL: common 1–9, strong 10–16, legendary 17+ (a total below 1 reads as 1).
 *   R = the tower (Siege rooks are always towers).
 * Status `st` (never shown to players): 'И' historical, 'П' half-historical, 'Л' legend. Where the source gives a mixed status
 * (И/П, Л/П) the table keeps the weaker one. Chinese cavalry never gets a lance charge (no stirrups in the period).
 * The original terms (characters / IAST) live in the comments only — no CJK in any UI string.
 * Tables are per culture; FACTION swaps the cells that would name a faction's own enemy (Sanada fought Tokugawa, Cao Cao's
 * riders fought Liu Bei, …): such a cell is listed in EXCLUDE by its EN name and replaced for that army only.
 *
 *   BC.techniques = { CULTURE_OF, TIERS, TABLE, FACTION, EXCLUDE, tierOf(total), cultureOf(army), lookup(army, cls, tier, seed?),
 *                     plate(army, cls, total, lang, o?) → {name, n, tier, st, culture, power, text} }
 *   o = { seed (picks among the variants of a cell, stable per fight), level (progression hook, ignored for now) } */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.BC = Object.assign(root.BC || {}, api); }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  if (!BC.data && typeof global !== 'undefined' && global.BC) BC = global.BC;

  /** the playable armies → their culture (fallback: D.ARMIES[a].mapRegion when it has a table, then 'japan') */
  var CULTURE_OF = { tokugawa: 'japan', maurya: 'india', china: 'china' };
  var TIERS = [{ id: 'common', max: 9 }, { id: 'strong', max: 16 }, { id: 'legendary', max: Infinity }];
  function t(en, ru, st) { return { en: en, ru: ru, st: st }; }

  /* a cell is one technique or a list of variants (the concept gives several for that troop type) */
  var TABLE = {
    china: {
      P: { common: t('Halberd square', 'Квадрат алебардщиков', 'И'),
        strong: t('Gagged night march', 'Ночной марш с кляпами', 'И'),                         // 銜枚
        legendary: t('Wei elite infantry', 'Пехота Вэй у-цзу', 'И') },                           // 魏武卒
      N: { common: t('Mounted archers', 'Конные лучники', 'И'),                                  // 胡服騎射
        strong: t('Tiger and Leopard riders', 'Тигры и барсы', 'И'),                             // 虎豹騎
        legendary: t('Fire oxen', 'Огненные быки', 'П') },                                      // 火牛陣 (И/П)
      B: { common: t('Fewer campfires', 'Меньше костров', 'И'),                                  // 減灶
        strong: t('Wagon fort', 'Лагерь из повозок', 'И'),                                       // 車營
        legendary: t('Volley at Maling', 'Залп при Малине', 'И') },                              // 萬弩齊發
      R: { common: t('Ram and ladder', 'Таран и лестница', 'И'),
        strong: [t('Mohist defence', 'Оборона по Мо-цзы', 'И'),                                  // 墨守
          t('Flooding the walls', 'Затопление стен', 'И')],                                     // 水攻
        legendary: t('Traction trebuchet', 'Требушет', 'И') },                                   // 霹靂車
      Q: { common: t('Swapped banners', 'Подмена знамён', 'И'),                                  // 拔幟易幟
        strong: t('Back to the river', 'Спиной к реке', 'И'),                                    // 背水陣
        legendary: t('Break the cauldrons', 'Разбить котлы', 'И') },                             // 破釜沉舟
      K: { common: t('Songs of Chu', 'Песни Чу', 'И'),                                           // 四面楚歌
        strong: t('Besiege Wei, save Zhao', 'Осадить Вэй, спасти Чжао', 'И'),                    // 圍魏救趙
        legendary: [t('Empty fort', 'Пустая крепость', 'Л'),                                     // 空城計
          t('Arrows from straw boats', 'Стрелы на соломенных лодках', 'Л')] }                    // 草船借箭
    },
    japan: {
      P: { common: t('Wall of long spears', 'Стена длинных копий', 'П'),                         // 槍衾 (И/П)
        strong: t('Anti-cavalry palisade', 'Частокол против конницы', 'И'),                      // 馬防柵
        legendary: t('Arquebus volley', 'Залп аркебуз', 'И') },
      N: { common: t('Way of bow and horse', 'Путь лука и коня', 'И'),                           // 弓馬の道
        strong: t('Red armour riders', 'Красные доспехи', 'И'),                                  // 赤備え
        legendary: t('Turning wheel', 'Вращающееся колесо', 'Л') },                              // 車懸り (Л/П)
      B: { common: t('Night raid of scouts', 'Ночной налёт лазутчиков', 'П'),
        strong: t('Fire pots', 'Зажигательные горшки', 'И'),                                     // 焙烙火矢
        legendary: t('Woodpecker tactic', 'Тактика «Дятел»', 'П') },                             // 啄木鳥戦法
      R: { common: t('Trap gate', 'Ворота-ловушка', 'И'),                                        // 枡形
        strong: [t('Starving siege', 'Осада голодом', 'И'),                                      // 兵糧攻め
          t('Siege by water', 'Осада водой', 'И')],                                             // 水攻め
        legendary: t('Great cannons', 'Тяжёлые пушки', 'И') },                                   // 大筒
      Q: { common: t('False retreat', 'Ложное отступление', 'П'),                                // 釣り野伏せ (И/П)
        strong: t('Rear-guard of the doomed', 'Арьергард смертников', 'И'),                      // 捨て奸
        legendary: t('Sanada\'s charge', 'Удар Санады', 'И') },
      K: { common: t('Great march back', 'Великий поход назад', 'И'),                            // 中国大返し
        strong: t('Strike at the camp', 'Удар по ставке', 'И'),                                  // 桶狭間
        legendary: t('Shadow double', 'Двойник', 'Л') }                                          // 影武者 (Л/П)
    },
    india: {
      P: { common: t('Staff array', 'Строй-посох', 'И'),                                         // daṇḍa vyūha
        strong: t('Crooked warfare', 'Обманная война', 'И'),                                     // kūṭayuddha (Arthaśāstra)
        legendary: t('Two-handed sword', 'Двуручный меч', 'И') },                                // Arrian
      N: { common: t('Flank ride', 'Обход с фланга', 'И'),
        strong: t('Chariot ram', 'Колесница-таран', 'И'),
        legendary: t('Krishna at the reins', 'Кришна-возничий', 'Л') },
      B: { common: t('Secret agents', 'Тайные агенты', 'И'),                                     // gūḍhapuruṣa
        strong: t('Foot-braced longbow', 'Длинный лук с упором ноги', 'И'),
        legendary: t('Shot by sound', 'Выстрел на звук', 'Л') },                                 // śabdavedhī
      R: { common: t('Elephant at the gate', 'Слон ломает ворота', 'И'),
        strong: t('Wall of elephants', 'Стена слонов', 'И'),
        legendary: t('Hundred-slayer', 'Шатагхни', 'И') },                                       // śataghnī
      Q: { common: t('Falcon against bow', 'Сокол против лука', 'И'),                            // śyena / cāpa vyūha
        strong: t('Bed of arrows', 'Ложе из стрел', 'Л'),
        legendary: t('Wheel trap', 'Ловушка «колесо»', 'Л') },                                   // cakravyūha
      K: { common: [t('Four means', 'Четыре средства', 'И'),                                     // sāma dāna bheda daṇḍa
          t('Porridge from the edges', 'Кашу едят с краёв', 'Л')],
        strong: t('Five hundred elephants', 'Пятьсот слонов', 'И'),
        legendary: t('Victory by dharma', 'Победа дхармой', 'И') }                               // dhamma-vijaya
    }
  };
  var CLASSES = ['P', 'N', 'B', 'R', 'Q', 'K'];

  /* per-faction exclusions: a culture cell that names the army's own historical enemy never shows for that army
     (EXCLUDE: the EN names), FACTION gives that army its own cell instead (same class, same band) */
  var EXCLUDE = {
    tokugawa: ['Sanada\'s charge',                                  // Sanada Yukimura charged Ieyasu's camp at Osaka (1615)
      'Rear-guard of the doomed',                                    // 捨て奸: the Shimazu broke out through the Tokugawa lines at Sekigahara
      'Strike at the camp'],                                         // 桶狭間: young Ieyasu served the beaten Imagawa side
    china: ['Tiger and Leopard riders',                              // 虎豹騎: Cao Cao's guard cavalry, which routed Liu Bei at Changban
      'Wei elite infantry',                                          // 魏武卒: «Wei» reads as Shu's arch-enemy
      'Break the cauldrons']                                         // 破釜沉舟: Xiang Yu, the rival of the Han that Shu Han claims to continue
  };
  var FACTION = {
    tokugawa: {
      Q: { strong: t('Victory at Nagakute', 'Победа при Нагакутэ', 'И'),                        // 長久手 (1584)
        legendary: t('Sekigahara turncoat', 'Перебежчик при Сэкигахаре', 'И') },                // 小早川の寝返り (1600)
      K: { strong: t('Crossing of Iga', 'Переход через Ига', 'И') }                              // 神君伊賀越え (1582)
    },
    china: {
      P: { legendary: t('Wudang flying army', 'Летучее войско Удан', 'И') },                     // 無當飛軍 (Wang Ping)
      N: { strong: t('Xiliang cavalry', 'Конница Силяна', 'И') },                                // 西涼騎 (Ma Chao)
      Q: { legendary: t('Zhao Yun at Changban', 'Чжао Юнь при Чанбане', 'И') }                   // 長坂 (208)
    }
  };
  function excluded(army, cell) { var L = EXCLUDE[army]; return !!(L && cell && L.indexOf(cell.en) >= 0); }

  /** the band of a roll total: ≤ 9 common, 10–16 strong, ≥ 17 legendary */
  function tierOf(total) {
    var n = +total || 0;
    for (var i = 0; i < TIERS.length; i++) if (n <= TIERS[i].max) return TIERS[i].id;
    return 'legendary';
  }
  function cultureOf(army) {
    if (CULTURE_OF[army]) return CULTURE_OF[army];
    var D = BC.data, a = D && D.ARMIES && D.ARMIES[army];
    if (a && a.mapRegion && TABLE[a.mapRegion]) return a.mapRegion;
    return 'japan';
  }
  function mix(seed) {
    var s = String(seed == null ? '' : seed), x = 2166136261;
    for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    return x >>> 0;
  }
  /** lookup(army, cls, tier, seed?) → {en, ru, st}: a list cell picks a variant by the seed (the first one without a seed) */
  function lookup(army, cls, tier, seed) {
    var k = CLASSES.indexOf(cls) >= 0 ? cls : 'P', c = TABLE[cultureOf(army)], row = c[k];
    var own = FACTION[army] && FACTION[army][k] && FACTION[army][k][tier];          // the faction's own cell first
    var cell = own || row[tier] || row.common;
    var list = (Array.isArray(cell) ? cell : [cell]).filter(function (x) { return !excluded(army, x); });
    if (!list.length) list = [row.common].concat(TIERS.map(function (b) { return row[b.id]; })).filter(function (x) { return x && !Array.isArray(x) && !excluded(army, x); });
    if (!list.length) list = [Array.isArray(row.common) ? row.common[0] : row.common];
    return list.length === 1 || seed == null ? list[0] : list[mix(seed) % list.length];
  }
  function powerText(n, lang) {
    var I = BC.i18n, d = I && I.DICT ? (I.DICT[lang] || I.DICT.en) : null, f = d && d['sg.plate.power'];
    if (!f) f = lang === 'ru' ? 'сила {n}' : 'power {n}';
    return f.replace('{n}', String(n));
  }
  /** plate(army, cls, total, lang, o) → {name, n, tier, st, culture, power, text}; text = «Название · сила N» */
  function plate(army, cls, total, lang, o) {
    o = o || {};
    var L = lang === 'ru' ? 'ru' : 'en', n = Math.max(1, Math.round(+total || 0)), tier = tierOf(total);
    var T0 = lookup(army, cls, tier, o.seed), name = T0[L] || T0.en, pw = powerText(n, L);
    void o.level;                                                    // progression hook (technique levels): not used yet
    return { name: name, n: n, tier: tier, st: T0.st, culture: cultureOf(army), power: pw, text: name + ' · ' + pw };
  }

  var API = { CULTURE_OF: CULTURE_OF, TIERS: TIERS, TABLE: TABLE, FACTION: FACTION, EXCLUDE: EXCLUDE, CLASSES: CLASSES, excluded: excluded, tierOf: tierOf, cultureOf: cultureOf, lookup: lookup, plate: plate };
  if (typeof BC === 'object' && BC) BC.techniques = API;
  return { techniques: API };
});
