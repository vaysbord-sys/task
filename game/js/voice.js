/* TIMURAJI · Battle Chess — voice.js (BC.voice): VOICE COMMANDS for BASH BATTLE, the real-time «Сокровища» / Treasure (V8) mode.
 * OWNER-FIX-2 ADDENDUM 25 / 25b. Three layers, each usable on its own:
 *
 *   1. PARSER (pure, no DOM): parse(text, lang, ctx) → [intent, …] | null. RU + EN, morphology-tolerant (stems + a one-letter
 *      fuzzy pass), several commands per phrase. Vocabulary = one table per language (VOCAB.ru, VOCAB.en): adding a language is
 *      adding a table (and its 'xx-XX' code in LOCALE).
 *        intent = { cmd: 'hold'|'attack'|'advance'|'storm'|'bombard'|'retreat'|'stop'|'help'|'occupy'|'push'|'shift'|'deploy', count?,
 *                   scope: { lane?: 'L'|'C'|'R', type?: 'foot'|'archer'|'horse'|'grenadier'|'cannon', ids?: [unit id], all?: true },
 *                   target?: { kind: 'unit', type, lane? } | { kind: 'castle' } | { kind: 'fort', lane? } | { kind: 'camp' } | { kind: 'nearest' }
 *                          | { kind: 'zone', own?: true, lane? } (ADDENDUM 27: «зону противника») | { kind: 'lane', lane } («на помощь центру»),
 *                   span: [from, to] (chars of the source text), words: 'the clause' }
 *      ADDENDUM 27 A4: ctx.lane = the flank button held while speaking (hold-to-talk): a clause that names no flank and no hero
 *      gets that flank as its scope («лучники, на помощь» → the archers of that flank); a flank named in the words still wins.
 *      'help' («на помощь», "help") = the flank's 'help' command (or the named troops move to the flank losing harder);
 *      'occupy' («займите», «захватите», "occupy", "capture") and 'hold' with a place («держите форт») = go there and hold it:
 *      the flank's own lane fort → the flank's 'capture' command; another fort → an attack order on its gate (a held one: a move
 *      order that stays, HOLD.stayMs); a zone → a move order that stays.
 *      ADDENDUM 28 (the player's point of view: my left = the screen's left for p1; plan() mirrors L / R for p2, OPTS.mirrorP2):
 *      «все в атаку» / "everyone attack" = every flank (also while a flank button is held); 'shift' («левый фланг, переходи на
 *      правый», «левые — на правый», «центр, на левый», "left flank to the right"; target { kind: 'lane' }) = the engine's
 *      { kind: 'flank', lane, cmd: 'shift', to } (the 'help' rules to an explicit lane), a part of a flank → personal moves;
 *      'push' («дальше», «проходите дальше», «продолжайте», "go further", "keep going") = the flank's 'storm' (past the forts to the
 *      enemy base); 'deploy' («деплой лучников на левый», «выставь двух копейщиков в центр», «пушку на правый», «всадника налево»,
 *      "deploy archers left"; intent.count) = in the deployment the hand's figures placed through api.place(id, x, y), in the battle
 *      elixir cards ({ kind: 'buy', unit, pay, x, y }) on a free cell of that lane's third of the zone (melee front row, archers /
 *      cannons back row); a refusal carries plan.msg = the cards' line (tr.reject.* / tr.dep.none), shown as caption + api.toast.
 *      A destination is «на / в / к» + a lane in a direction case or «налево / направо» («на правом фланге» stays a place).
 *      Flanks are the 3 equal vertical thirds of the field (x 0–200 / 200–400 / 400–600 = BC.treasure.laneOf).
 *      ctx.names = [{ id, parts: [normalised name words] }] (namesOf(rs, side) builds it from BC.data.ROSTER for the living units).
 *   2. EXECUTOR: plan(rs, side, intent, TR?) → { inputs: [engine input], ids, lane, label } — maps an intent onto the CURRENT
 *      engine inputs (order / attack / stop); when the engine accepts the JUDGE §2.2 { kind: 'flank', lane, cmd } (feature-detected:
 *      TR.flankOf / TR.FLANK_CMDS, or TR.check answering something other than 'input') a whole-flank scope (one lane or «все», no
 *      type, no names, no attack target) sends it instead — so «правый фланг встать» is a lasting hold, not an 8 s move order.
 *      flankPlan(rs, side, lane, cmd, TR?) is the same mapping for ONE flank command and the emulation the screen's flank strip
 *      shares until the engine lands. execute(api, intent) applies the plan through api.apply and tells api.onFlank(lane, cmd).
 *   3. RECOGNIZER + UI: attach(api) / detach(). Web Speech API (SpeechRecognition / webkitSpeechRecognition), continuous, interim
 *      results, 3 alternatives; a command runs as soon as an INTERIM result holds a complete clause (makeTracker dedupes so the
 *      final result does not fire it again, and upgrades it when a target arrives later). A round mic button on the field, the
 *      «Голосовые приказы» sheet (4 examples → «Включить микрофон» → the browser prompt), states off / asking / listening /
 *      denied / unsupported (button hidden), a 1-line live caption, a caption + flash for every executed order, localStorage
 *      'bc1.voice' (on / off), the key V on desktop. debug holds the latency numbers.
 *
 *   api (given by js/ui-treasure.js) = { rs(): state, side: 'p1', apply(input) → result, toast(text), lang() → 'ru'|'en',
 *        root: screen element, box?: field box, stage?: 60 × 100 stage, paused?() → true while hidden / menu / deploy / over,
 *        names?: ctx.names, Recognition?: a constructor (tests), micHost?: where the mic button goes (the battle screen's top bar,
 *        beside the menu button), onFlank?(lane, cmd, plan): a whole-flank order went out }
 */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  if (!BC.treasure && typeof global !== 'undefined' && global.BC) BC = global.BC;
  function TRg() { return BC.treasure || (typeof global !== 'undefined' && global.BC && global.BC.treasure) || null; }
  function T(k, v) {
    try { if (BC.ui && BC.ui.T) return BC.ui.T(k, v); } catch (e) { /* fall through */ }
    try { if (BC.t) return BC.t(k, v); } catch (e) { /* none */ }
    return k;
  }

  /* ================================================================ 1. vocabulary tables
     A pattern 'abc' matches a word that STARTS with abc (a stem: covers the endings), '=abc' only the word itself.
     Categories: verb (→ cmd), lane, type (own troops before the verb, enemy troops after it), all, tnoun (castle / fort / camp),
     near (nearest), filler (flank, line …: meaningless glue that is skipped). */
  var VOCAB = {
    ru: {
      verb: {
        hold: ['вста', '=стой', '=стойте', 'стоя', '=стоп', '=стоим', 'держ', 'оборон', 'замр', '=месте', 'окоп'],
        attack: ['атак', '=бей', '=бейте', '=бить', '=бой', '=бою', 'руби', 'напад', 'удар', 'круш', 'чардж'],
        advance: ['вперед', 'наступ', 'марш', 'двига', '=иди', '=идите', '=идти', 'продвиг'],
        storm: ['штурм', '=взять', '=возьми', '=возьмите', 'взят'],
        // ADDENDUM 27 A4: «займите зону противника», «захватите форт» (go there and hold it); «на помощь»
        occupy: ['заня', 'занима', '=займи', '=займите', 'займит', 'захват', 'оккуп'],
        help: ['помощ', 'помог', 'подмог', 'выруч', 'поддерж'],
        bombard: ['обстрел', '=огонь', 'огн', 'стреля', 'стрель', '=пли', 'залп', 'пальб', 'бомбар', 'бомбеж', 'бомбит', '=бомби', 'выстрел', 'пали'],
        retreat: ['назад', 'отступ', 'отход', 'отойд', 'отойт', 'отвод', 'домой', 'отбой'],
        stop: ['отмен', 'отстав', 'вольно'],
        // ADDENDUM 28: «дальше», «проходите дальше», «продолжайте» = push past the forts (the flank's storm); «переходи на правый»
        // = the flank joins another lane; «выставь / деплой лучника» = a figure onto the field (deployment: from the hand; battle: a card)
        push: ['дальш', '=далее', 'продолж', 'проход', 'пройд', 'пройт', 'прорыв', 'прорв'],
        shift: ['переход', 'перейд', 'перейт', 'переброс', 'перебрас', 'перемест', 'перевед', 'перевод', 'смести', 'смещ', 'сдвин', 'переключ'],
        deploy: ['деплой', 'деплои', 'выстав', 'постав', 'размест', 'высад', '=купи', 'купит', 'куплю', 'призов', 'призв', 'найми', 'наня', 'вызов', 'добав'],
        // ADDENDUM 29 V9: «объедини лучников и копейщиков» (a merged group), «отпусти» (back to auto), «выключи / включи
        // гренадеров» (the type's auto-reinforcements paused / resumed)
        merge: ['объедин', 'соедин', 'сгрупп', 'сплот', '=сомкнись', '=сомкнитесь'],
        release: ['отпуст', 'отпуск', 'освобод', '=свободны', '=свободен', 'распуст'],
        autoOff: ['выключ', 'отключ', 'пауз', '=хватит', 'приостан'],
        autoOn: ['=включи', '=включите', '=включить', '=включай', '=включайте', 'возобнов', 'запуст']
      },
      lane: { L: ['лев', '=слева'], C: ['центр', 'середин', 'посередин', 'серед', 'средн'], R: ['прав', '=справа'] },
      // a lane word that is a direction by itself («налево», «вправо»): the destination of a shift / deploy
      dir: { L: ['налев', '=влево'], C: ['=вцентр'], R: ['направ', '=вправо'] },
      // «на / в / к» + a lane in a direction case («на правый», «в центр», «к левому»; not «на правом», «в центре»)
      to: ['=на', '=в', '=во', '=к', '=ко'],
      num: { 1: ['=один', '=одного', '=одну', '=одна', '=одним'], 2: ['=два', '=две', '=двух', '=двое', '=двоих', '=пару', '=пара', '=парочку'],
        3: ['=три', '=трех', '=трое', '=троих'], 4: ['=четыре', '=четырех', '=четверо', '=четверых'], 5: ['=пять', '=пяти', '=пятеро'] },
      type: {
        foot: ['пехот', 'пехотин', 'пеш', 'копейщ', 'мечник', 'солдат'],
        archer: ['лучн', 'стрелк', 'стрелок'],
        horse: ['всадн', 'конниц', 'конн', '=конь', '=кони', '=коня', 'кавалер', 'слон', 'наездн'],
        grenadier: ['гренад', 'бомбист', 'бомбометат'],
        cannon: ['пушк', 'пушек', 'пушеч', 'оруди', 'артилл', 'пушкар']
      },
      all: ['=все', '=всем', '=всех', '=вся', 'арми', 'войск'],
      tnoun: { castle: ['замок', 'замк', 'цитадел', 'твердын'], fort: ['крепост', 'форт', 'башн', 'укреплен'],
        camp: ['генерал', 'лагер', 'ставк', 'полковод', 'штаб', 'шатер', 'шатр'], zone: ['=зона', '=зону', '=зоне', '=зоной', 'территор'],
        // ADDENDUM 29 V9 areas: the village (bread), the rice field (rice), the forest (cover: «в засаду»)
        village: ['деревн', 'деревуш', '=село', '=села', '=селу', 'поселен'], rice: ['рисов', '=рис', '=риса', '=поле', '=поля', '=полю', '=полем', 'плантац'],
        forest: ['=лес', '=леса', '=лесу', '=лесом', 'лесн', 'чащ', 'засад', 'рощ'] },
      near: ['ближайш', 'ближн', 'ближе'],
      foe: ['противн', 'враг', 'вражес', 'неприят'],
      own: ['=свою', '=свои', '=своя', '=свой', '=наш', '=нашу', '=наши'],
      filler: ['фланг', 'крыл', 'сторон', 'лини']
    },
    en: {
      verb: {
        hold: ['hold', 'stand', '=stop', 'halt', '=stay', '=wait', 'defend', '=guard', '=freeze'],
        attack: ['attack', 'charge', '=fight', '=kill', '=strike', '=engage'],
        advance: ['advanc', 'forward', 'march', '=go', '=push', '=onward', '=onwards', '=move'],
        storm: ['storm', '=take', '=seize', 'assault', '=siege'],
        occupy: ['occup', 'captur'],
        help: ['=help', 'assist', 'support', '=aid', 'reinforc', 'rescue'],
        bombard: ['=fire', 'bombard', 'shoot', 'volley', '=shell', '=blast'],
        retreat: ['retreat', '=back', 'withdraw', '=home', '=fallback'],
        stop: ['cancel', 'resume', '=dismiss'],
        push: ['further', 'farther', '=beyond', 'continue', '=carry', '=through', '=past'],
        shift: ['shift', 'switch', '=join', 'transfer', 'relocat', '=redeploy', '=swap'],
        deploy: ['deploy', '=place', '=put', '=buy', 'spawn', 'summon', 'recruit', '=hire', '=add', '=drop'],
        merge: ['merge', 'combin', '=unite', '=regroup', '=group'],
        release: ['releas', '=free', '=loose', '=unhold'],
        autoOff: ['disabl', '=pause'],
        autoOn: ['enabl', '=unpause']
      },
      lane: { L: ['left'], C: ['=centre', '=center', '=central', '=middle', '=mid'], R: ['right'] },
      dir: {},
      to: ['=to', '=into', '=onto', '=towards', '=toward'],
      num: { 1: ['=one', '=single'], 2: ['=two', '=couple', '=pair'], 3: ['=three'], 4: ['=four'], 5: ['=five'] },
      type: {
        foot: ['=foot', 'infantr', 'footm', 'spear', 'pikem', 'soldier'],
        archer: ['archer', 'bowm', '=bows'],
        horse: ['rider', 'cavalr', '=horse', '=horses', 'horsem', 'knight', 'elephant'],
        grenadier: ['grenad'],
        cannon: ['cannon', '=gun', '=guns', '=gunner', '=gunners', 'artiller', '=battery']
      },
      all: ['=all', 'everyone', 'everybody', '=army', '=troops', '=whole'],
      tnoun: { castle: ['castle', 'citadel', '=keep'], fort: ['=fort', '=forts', 'fortress', 'tower'], camp: ['general', '=camp', '=base', 'headquarter', '=hq', '=king'],
        zone: ['=zone', '=area', 'territor'], village: ['villag', '=farm', '=farms'], rice: ['=rice', 'paddy', 'paddie', '=field', '=fields'],
        forest: ['forest', '=wood', '=woods', 'ambush', '=trees'] },
      near: ['nearest', 'closest', '=near'],
      foe: ['enem', '=foe', '=foes', 'opponent'],
      own: ['=our', '=own'],
      filler: ['flank', '=wing', '=side', '=line']
    }
  };
  var LOCALE = { ru: 'ru-RU', en: 'en-US' };
  var LANES = ['L', 'C', 'R'];
  var LANE_X = { L: 100, C: 300, R: 500 };

  /* ================================================================ text helpers */
  /** lower case, ё → е, Latin diacritics stripped (ō → o); the same length as the source, so offsets map back */
  function norm(s) {
    s = String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е');
    return s.replace(/[À-ɏ]/g, function (c) { try { var d = c.normalize('NFD')[0]; return d && d.length === 1 ? d : c; } catch (e) { return c; } });
  }
  function words(s) {
    var out = [], re = /[a-z0-9а-я]+/g, m;
    while ((m = re.exec(s))) out.push({ w: m[0], s: m.index, e: m.index + m[0].length });
    return out;
  }
  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, i, j, prev = [], cur;
    if (!m) return n; if (!n) return m;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  function hit(w, pat, fuzzy) {
    if (pat[0] === '=') { var p = pat.slice(1); return w === p || (fuzzy && p.length >= 5 && lev(w, p) <= 1); }
    if (w.indexOf(pat) === 0) return true;
    if (!fuzzy || pat.length < 5 || w.length < pat.length) return false;
    var miss = 0; for (var i = 0; i < pat.length; i++) if (w[i] !== pat[i] && ++miss > 1) return false;
    return true;
  }
  function anyHit(w, list, fz) { for (var i = 0; i < list.length; i++) if (hit(w, list[i], fz)) return true; return false; }
  function mapHit(w, map, fz) { for (var k in map) if (anyHit(w, map[k], fz)) return k; return null; }
  /** the tables to try for a game language: its own first, then the others (different scripts do not collide) */
  function tablesFor(lang) {
    var out = [VOCAB[lang] || VOCAB.en];
    Object.keys(VOCAB).forEach(function (k) { if (VOCAB[k] !== out[0]) out.push(VOCAB[k]); });
    return out;
  }
  function classify1(w, V, fz) {
    var k;
    if ((k = mapHit(w, V.verb, fz))) return { cat: 'verb', val: k };
    if ((k = mapHit(w, V.tnoun, fz))) return { cat: 'tnoun', val: k };
    if (anyHit(w, V.near, fz)) return { cat: 'near', val: 1 };
    if ((k = mapHit(w, V.type, fz))) return { cat: 'type', val: k };
    if (V.dir && (k = mapHit(w, V.dir, fz))) return { cat: 'lane', val: k, dir: true };
    if ((k = mapHit(w, V.lane, fz))) return { cat: 'lane', val: k };
    if (anyHit(w, V.all, fz)) return { cat: 'all', val: 1 };
    if (anyHit(w, V.filler, fz)) return { cat: 'filler', val: 1 };
    if (V.foe && anyHit(w, V.foe, fz)) return { cat: 'foe', val: 1 };
    if (V.own && anyHit(w, V.own, fz)) return { cat: 'own', val: 1 };
    if (V.num && (k = mapHit(w, V.num, fz))) return { cat: 'num', val: +k };
    if (!fz && V.to && anyHit(w, V.to, false)) return { cat: 'to', val: 1 };
    return null;
  }
  /** a hero name word: the best roster unit(s) whose name part it matches (exact, a case ending, or one / two letters off) */
  function nameHit(w, names) {
    if (!names || !names.length || w.length < 3) return null;
    var best = null, bs = 9;
    names.forEach(function (n) {
      (n.parts || []).forEach(function (p) {
        if (p.length < 3) return;
        var s = 9;
        if (w === p) s = 0;
        else if (p.length >= 4 && w.indexOf(p.slice(0, p.length - 1)) === 0 && w.length - p.length <= 2) s = 1;   // Мусаси → Мусасю
        else if (p.length >= 5) { var d = lev(w, p); if (d <= (p.length >= 7 ? 2 : 1)) s = 1 + d; }
        else if (p.length === 4 && lev(w, p) === 1 && w[0] === p[0]) s = 2;
        if (s < bs) { bs = s; best = [n.id]; } else if (s === bs && s < 9 && best.indexOf(n.id) < 0) best.push(n.id);
      });
    });
    return best ? { cat: 'name', val: best, score: bs } : null;
  }
  function classify(w, lang, names) {
    var Ts = tablesFor(lang), r, i;
    if (/^[0-9]+$/.test(w)) return +w > 0 && +w < 10 ? { cat: 'num', val: +w } : null;
    for (i = 0; i < Ts.length; i++) if ((r = classify1(w, Ts[i], false))) return r;
    if ((r = nameHit(w, names))) return r;
    if (w.length >= 5) for (i = 0; i < Ts.length; i++) if ((r = classify1(w, Ts[i], true))) { r.fz = true; return r; }   // fz: only a fuzzy match (js/voice-ai.js: unsure)
    return null;
  }

  /* ================================================================ 1. the parser */
  function newClause(inherit) {
    var c = { cmd: null, lanes: [], types: [], names: null, all: false, target: null, tLane: null, own: false, s: -1, e: -1, count: 0, plural: false };
    if (inherit) { c.lanes = inherit.lanes.slice(); c.types = inherit.types.slice(); c.names = inherit.names ? inherit.names.slice() : null; c.all = inherit.all; }
    return c;
  }
  function hasScope(c) { return c.lanes.length || c.types.length || (c.names && c.names.length) || c.all; }
  /** ADDENDUM 28: is lane token toks[i] a DESTINATION? A direction word («налево»), or after «к» / "to", or after «на / в / во» in
      a direction case («на правый», «в центр», «на левую»; not the place «на правом», «в центре», «на левой») */
  var TO_ALWAYS = { 'к': 1, 'ко': 1, to: 1, into: 1, onto: 1, towards: 1, toward: 1 };
  function laneTo(toks, i) {
    var t = toks[i], p = i > 0 ? toks[i - 1] : null;
    if (t.dir) return true;
    if (!p || p.cat !== 'to') return false;
    if (TO_ALWAYS[p.w]) return true;
    return !/(ом|ем|ой|ей|е|ах|ях)$/.test(t.w);
  }
  /** a type word in the plural nominative («лучники», «пушки», "archers"): troops on the field, not a figure to deploy */
  // ADDENDUM 29 V9: verbs whose types / flanks / «все» after the verb are the troops it acts on (not a target), and the areas
  var OBJ_SCOPE = { merge: 1, release: 1, autoOn: 1, autoOff: 1 };
  var AREA = { village: 1, rice: 1, forest: 1 };
  function pluralWord(w) { return /[иы]$/.test(w) || /[a-z]s$/.test(w); }
  /** parse(text, lang, ctx) → [intent] (several commands in one phrase → several intents) or null (no command in it) */
  function parse(text, lang, ctx) {
    ctx = ctx || {};
    var src = norm(text), ws = words(src), toks = [], known = 0, unknown = 0;
    var KEEP = { going: 1, pushing: 1, moving: 1, on: 1, advancing: 1 };
    var TURN = { turn: 1, switch: 1, shut: 1, flip: 1 }, SPAWNING = { spawning: 1, sending: 1, making: 1, recruiting: 1, training: 1, more: 1 };
    ws.forEach(function (x, k) {
      // "keep going / keep pushing / keep on": the push past the forts (not the castle's keep)
      if (x.w === 'keep' && ws[k + 1] && KEEP[ws[k + 1].w]) { toks.push({ cat: 'verb', val: 'push', s: x.s, e: ws[k + 1].e, w: x.w }); known++; ws[k + 1].skip = true; return; }
      // ADDENDUM 29 V9: "turn / switch / shut off …", "turn on …", "stop spawning …" = a reinforcement type paused / resumed
      var nw = ws[k + 1] && ws[k + 1].w;
      if (TURN[x.w] && (nw === 'off' || nw === 'on')) { toks.push({ cat: 'verb', val: nw === 'off' ? 'autoOff' : 'autoOn', s: x.s, e: ws[k + 1].e, w: x.w }); known++; ws[k + 1].skip = true; return; }
      if ((x.w === 'stop' || x.w === 'no') && nw && SPAWNING[nw]) { toks.push({ cat: 'verb', val: 'autoOff', s: x.s, e: ws[k + 1].e, w: x.w }); known++; ws[k + 1].skip = true; return; }
      if (x.skip) return;
      var c = classify(x.w, lang || 'en', ctx.names);
      if (c) { c.s = x.s; c.e = x.e; c.w = x.w; toks.push(c); if (c.cat !== 'to' && c.cat !== 'num') known++; }
      else if (x.w.length >= 3) unknown++;
    });
    if (!toks.length || !known) return null;
    // glue (flank, line …), prepositions and numbers are skipped when looking at what comes next
    var SKIP = { filler: 1, to: 1, num: 1 };
    var meaning = function (i) { for (var j = i; j < toks.length; j++) if (!SKIP[toks[j].cat]) return toks[j]; return null; };
    var laterTo = function (i) { for (var j = i + 1; j < toks.length; j++) if (toks[j].cat === 'lane' && laneTo(toks, j)) return true; return false; };
    var cur = newClause(), clauses = [cur], lastScopeLane = false;
    var start = function (inherit) { cur = newClause(inherit); clauses.push(cur); };
    var mark = function (t) { if (cur.s < 0) cur.s = t.s; cur.e = t.e; };
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i], nx = meaning(i + 1), nx2 = nx ? meaning(toks.indexOf(nx) + 1) : null;
      switch (t.cat) {
        case 'verb':
          // «вперёд дальше», «идите дальше», "go further": the push past the forts wins over a plain advance (one order)
          if (cur.cmd === 'advance' && t.val === 'push') { cur.cmd = 'push'; mark(t); break; }
          if (cur.cmd === 'push' && t.val === 'advance') { mark(t); break; }
          if (cur.cmd && cur.cmd !== t.val) start(cur);         // «вперёд и в атаку»: a new order for the same troops
          if (!cur.cmd) cur.cmd = t.val;
          mark(t); lastScopeLane = false; break;
        case 'lane':
          // ADDENDUM 28: a destination («на правый», «в центр», «налево», "to the right") → the lane a flank shifts to / a figure
          // is deployed on («идите на правый фланг» = a shift too)
          if (!cur.target && laneTo(toks, i) && (!cur.cmd || { shift: 1, deploy: 1, advance: 1, push: 1, help: 1 }[cur.cmd])) {
            cur.target = { kind: 'lane', lane: t.val }; mark(t); lastScopeLane = false; break;
          }
          if (cur.cmd === 'deploy' && !cur.target) { cur.target = { kind: 'lane', lane: t.val }; mark(t); break; }   // "deploy archers left"
          if (cur.cmd === 'shift') {
            // "shift the left flank to the right": the troops; «левый фланг, переходи правый»: the destination
            if (!cur.lanes.length && !cur.target && laterTo(i)) { cur.lanes.push(t.val); mark(t); break; }
            if (!cur.target) { cur.target = { kind: 'lane', lane: t.val }; mark(t); break; }
          }
          // «на помощь центру»: the flank to help
          if (cur.cmd === 'help' && !cur.target) { cur.target = { kind: 'lane', lane: t.val }; mark(t); break; }
          if (cur.cmd && OBJ_SCOPE[cur.cmd]) { if (cur.lanes.indexOf(t.val) < 0) cur.lanes.push(t.val); mark(t); break; }   // «объедини левый фланг»
          if (cur.cmd) {
            // after the verb: «… центральную пушку» names the TARGET; «…, правый (фланг) в атаку» starts the next command
            var tgtNext = nx && (nx.cat === 'tnoun' || nx.cat === 'near' || (nx.cat === 'type' && !(nx2 && nx2.cat === 'verb')));
            if (tgtNext && !cur.target) { cur.tLane = t.val; mark(t); break; }
            start(null);
          }
          if (cur.lanes.indexOf(t.val) < 0) cur.lanes.push(t.val);
          mark(t); lastScopeLane = true; break;
        case 'type':
          // «выставь двух копейщиков»: the figures to deploy
          // ADDENDUM 29 V9: «объедини лучников и копейщиков», «выключи гренадеров», «отпусти конницу»: the troops it acts on
          if (cur.cmd === 'deploy' || OBJ_SCOPE[cur.cmd]) { if (cur.types.indexOf(t.val) < 0) cur.types.push(t.val); mark(t); break; }
          if (cur.cmd) {
            if (nx && nx.cat === 'verb') { start(null); cur.types.push(t.val); cur.plural = pluralWord(t.w); mark(t); break; }   // «…, лучники огонь»
            if (!cur.target) { cur.target = { kind: 'unit', type: t.val }; if (cur.tLane) cur.target.lane = cur.tLane; mark(t); }
            break;
          }
          if (cur.types.indexOf(t.val) < 0) cur.types.push(t.val);
          cur.plural = pluralWord(t.w);
          mark(t); lastScopeLane = false; break;
        case 'num':
          if (!cur.count) cur.count = t.val;
          break;
        case 'name':
          if (cur.cmd) start(null);
          if (!cur.names) cur.names = [];
          cur.names.push({ ids: t.val, score: t.score, w: t.w });
          mark(t); lastScopeLane = false; break;
        case 'all':
          if (cur.cmd && !OBJ_SCOPE[cur.cmd]) start(null);
          cur.all = true; mark(t); lastScopeLane = false; break;
        case 'tnoun':
          if (!cur.cmd && t.val === 'fort' && lastScopeLane && i > 0 && toks[i - 1].cat === 'lane') cur.tLane = cur.lanes.pop();   // «левую крепость — штурм»
          if (!cur.target) {
            cur.target = { kind: t.val };
            if (cur.tLane && (t.val === 'fort' || t.val === 'zone')) cur.target.lane = cur.tLane;
            if ((t.val === 'zone' || AREA[t.val]) && cur.own) cur.target.own = true;
            if (AREA[t.val] && cur.foe) cur.target.foe = true;          // «вражескую деревню»
          }
          mark(t); lastScopeLane = false; break;
        case 'own':
          cur.own = true; cur.foe = false;
          if (cur.target && (cur.target.kind === 'zone' || AREA[cur.target.kind])) { cur.target.own = true; delete cur.target.foe; }
          break;
        case 'foe':
          if (cur.target && (cur.target.kind === 'zone' || AREA[cur.target.kind])) delete cur.target.own;
          if (cur.target && AREA[cur.target.kind]) cur.target.foe = true;   // «деревню противника»
          cur.own = false; cur.foe = true; break;
        case 'near':
          if (!cur.target && !(nx && nx.cat === 'type')) cur.target = { kind: 'nearest' };
          mark(t); lastScopeLane = false; break;
        default: break;
      }
    }
    // ADDENDUM 28: a destination without a verb: «пушку на правый», «всадника налево» = deploy that figure; «левый фланг на правый»,
    // «лучники в центр» (troops on the field) = shift; «идите на правый фланг» = shift
    clauses.forEach(function (c) {
      if (!c.cmd && c.target && AREA[c.target.kind]) c.cmd = 'occupy';    // «лучники в засаду», «конница — в деревню»
      if (!c.target || c.target.kind !== 'lane') return;
      if (!c.cmd) c.cmd = c.types.length && !c.plural ? 'deploy' : 'shift';
      else if (c.cmd === 'advance' || c.cmd === 'push') c.cmd = 'shift';
    });
    // a clause without a verb lends its scope to the previous order when that one had none («в атаку, центр»)
    var out = [];
    clauses.forEach(function (c, k) {
      if (!c.cmd) {
        var p = k > 0 ? clauses[k - 1] : null;
        if (p && p.cmd && !hasScope(p) && hasScope(c)) { p.lanes = c.lanes; p.types = c.types; p.names = c.names; p.all = c.all; p.e = Math.max(p.e, c.e); }
        return;
      }
      out.push(c);
    });
    if (!out.length) return null;
    if (unknown > known * 2) return null;                       // mostly not an order (chatter that happens to hold a verb)
    var intents = [];
    var heldLane = ctx.lane && LANES.indexOf(ctx.lane) >= 0 ? ctx.lane : null;
    out.forEach(function (c) {
      var span = [c.s, c.e], said = src.slice(c.s, c.e);
      // ADDENDUM 29 V9: a merge is ONE order over every type / flank it names; a toggle is one per type («все» = every type)
      if (c.cmd === 'merge' || c.cmd === 'autoOn' || c.cmd === 'autoOff') {
        var msc = {}, lane0 = c.lanes.length ? c.lanes : heldLane && !c.all ? [heldLane] : [];
        if (c.cmd === 'merge') {
          if (c.types.length > 1) msc.types = c.types.slice(); else if (c.types.length) msc.type = c.types[0];
          if (lane0.length === 1) msc.lane = lane0[0];
          if (!msc.type && !msc.types && !msc.lane) msc.all = true;
          intents.push({ cmd: 'merge', scope: msc, span: span, words: said });
          return;
        }
        (c.types.length ? c.types : c.all ? [null] : []).forEach(function (ty) {
          intents.push({ cmd: 'auto', on: c.cmd === 'autoOn', scope: ty ? { type: ty } : { all: true }, span: span, words: said });
        });
        return;
      }
      // ADDENDUM 28 deploy: one intent per figure type, on the named lane (else the held flank's, else the centre)
      if (c.cmd === 'deploy') {
        var dl = (c.target && c.target.lane) || c.lanes[0] || heldLane || 'C';
        c.types.forEach(function (ty) {
          intents.push({ cmd: 'deploy', scope: { type: ty }, target: { kind: 'lane', lane: dl }, count: c.count || 1, span: span, words: said });
        });
        return;
      }
      var ids = null;
      if (c.names && c.names.length) {
        // several name words: the units named by most of them (Курода Камбэй → Kanbei, not Nagamasa)
        var cnt = {};
        c.names.forEach(function (n) { n.ids.forEach(function (id) { cnt[id] = (cnt[id] || 0) + 1; }); });
        var mx = 0; Object.keys(cnt).forEach(function (id) { mx = Math.max(mx, cnt[id]); });
        ids = Object.keys(cnt).filter(function (id) { return cnt[id] === mx; });
      }
      // ADDENDUM 27 A4: the held flank button scopes a clause that names no flank, no hero and not «все» (ADDENDUM 28: «все в
      // атаку» is every flank even while a flank button is held)
      var held = heldLane && !ids && !c.lanes.length && !c.all ? heldLane : null;
      // a shift needs troops to move: a flank, a type, a hero, «все» or the held flank
      if (c.cmd === 'shift' && !held && !ids && !c.lanes.length && !c.types.length && !c.all) return;
      var lanes = c.lanes.length ? c.lanes : [held], types = c.types.length ? c.types : [null];
      lanes.forEach(function (ln) {
        types.forEach(function (ty) {
          var sc = {};
          if (ids) sc.ids = ids.slice();
          else {
            if (ln) sc.lane = ln;
            if (ty) sc.type = ty;
            if (!held && (c.all || (!ln && !ty))) sc.all = true;
          }
          var it = { cmd: c.cmd, scope: sc, span: span, words: said };
          if (c.target) it.target = Object.assign({}, c.target);
          intents.push(it);
        });
      });
    });
    return intents.length ? intents : null;
  }
  /** the hero names of a side's living units (BC.data.ROSTER[army][slot].name {en, ru}; grenadiers have no roster hero) */
  function namesOf(rs, side) {
    var R = (BC.data && BC.data.ROSTER) || {}, out = [];
    if (!rs || !rs.units) return out;
    var army = rs.cfg && rs.cfg.armies ? rs.cfg.armies[side] : null, ros = R[army] || {};
    rs.units.forEach(function (u) {
      if (u.side !== side || !(u.hp > 0) || u.placed === false || u.type === 'grenadier') return;
      var e = ros[u.slot]; if (!e || !e.name) return;
      var parts = [];
      ['ru', 'en'].forEach(function (l) { if (e.name[l]) words(norm(e.name[l])).forEach(function (x) { if (parts.indexOf(x.w) < 0) parts.push(x.w); }); });
      out.push({ id: u.id, parts: parts, name: e.name });
    });
    return out;
  }

  /* ================================================================ 2. the executor */
  function laneOfX(x) { var G = TRg(); return G && G.laneOf ? G.laneOf(x) : (x < 200 ? 'L' : x > 400 ? 'R' : 'C'); }
  function liveUnits(rs, side) { return rs.units.filter(function (u) { return u.side === side && u.hp > 0 && u.placed !== false; }); }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function centroid(us) { var x = 0, y = 0; us.forEach(function (u) { x += u.x; y += u.y; }); return { x: Math.round(x / us.length), y: Math.round(y / us.length) }; }
  function myY(side, y) { return side === 'p2' ? 1000 - y : y; }
  /** the player's living units an intent's scope names (gunners stand for their cannon, so they are left out) */
  function scopeUnits(rs, side, scope) {
    var us = liveUnits(rs, side).filter(function (u) { return u.type !== 'gunner'; });
    if (scope.ids && scope.ids.length) {
      var named = liveUnits(rs, side).filter(function (u) { return scope.ids.indexOf(u.id) >= 0; });
      return named.map(function (u) { return u.type === 'gunner' && u.cannon ? (us.filter(function (c) { return c.id === u.cannon; })[0] || null) : u; })
        .filter(function (u, i, a) { return u && a.indexOf(u) === i; });
    }
    if (scope.lane) us = us.filter(function (u) { return laneOfX(u.x) === scope.lane; });
    if (scope.type) us = us.filter(function (u) { return u.type === scope.type; });
    return us;
  }
  function isMobile(u) { return u.type !== 'cannon' && u.type !== 'gunner'; }
  function isWeapon(u) { return u.type === 'cannon' || u.type === 'archer'; }
  var VALUE = { cannon: 3, gunner: 2.5, horse: 2, grenadier: 2, archer: 1.5, foot: 1 };
  /** 'camp:<foe>' (the enemy Ставка) — or, while its towers still cover it (HQ FIX: BC.treasure.hqShielded), the enemy tower
   *  the group should take down first (the engine's laneStruct pick for the centre from the group's centroid c) */
  function campTarget(rs, foe, c) {
    var G = TRg();
    if (G && G.hqShielded && G.laneStruct && rs && rs.structs && G.hqShielded(rs, foe)) { var S = G.laneStruct(rs, foe, 'C', c); if (S) return S.id; }
    return 'camp:' + foe;
  }
  /** the engine target string of an intent target for a group of own units (null = none fits) */
  function targetOf(rs, side, tgt, us, scope) {
    if (!tgt) return null;
    var foe = side === 'p1' ? 'p2' : 'p1', c = us.length ? centroid(us) : { x: 300, y: myY(side, 200) };
    if (tgt.kind === 'castle') return 'gate:big';
    if (tgt.kind === 'camp') return campTarget(rs, foe, c);
    if (tgt.kind === 'fort') {
      var ln = tgt.lane || scope.lane || laneOfX(c.x);
      return 'gate:' + ({ L: 'w', C: 'big', R: 'e' })[ln];
    }
    if (tgt.kind === 'unit') {
      var es = liveUnits(rs, foe).filter(function (e) { return e.type === tgt.type || (tgt.type === 'cannon' && e.type === 'gunner'); });
      if (tgt.type === 'cannon') { var guns = es.filter(function (e) { return e.type === 'cannon'; }); if (guns.length) es = guns; }
      if (!es.length) return null;
      if (tgt.lane) {
        var inLane = es.filter(function (e) { return laneOfX(e.x) === tgt.lane; });
        // «центральную пушку» when no gun stands in the centre: the gun nearest to that third's middle
        var ref = { x: LANE_X[tgt.lane], y: c.y };
        es = inLane.length ? inLane : es;
        es.sort(function (a, b) { return Math.abs(a.x - ref.x) - Math.abs(b.x - ref.x) || dist(a, c) - dist(b, c); });
        if (!inLane.length) return es[0].id;
      }
      es.sort(function (a, b) { return dist(a, c) - dist(b, c); });
      return es[0].id;
    }
    return null;
  }
  function nearestFoeIn(rs, side, u, lane) {
    var foe = side === 'p1' ? 'p2' : 'p1', best = null, bd = Infinity;
    liveUnits(rs, foe).forEach(function (e) {
      if (lane && laneOfX(e.x) !== lane) return;
      var d = dist(u, e); if (d < bd) { bd = d; best = e; }
    });
    return best;
  }
  /** the best target of a weapon in its own lane: what it can hit now (fireTargets p × value), else the nearest foe there */
  function bestShot(rs, side, w, G) {
    var lane = laneOfX(w.x), best = null, bv = 0;
    try {
      (G.fireTargets(rs, w.id) || []).forEach(function (t) {
        if (!t || typeof t.target !== 'string' || t.target.indexOf(':') < 0 || t.blocked) return;
        var e = G.unit(rs, t.target); if (!e || e.side === side) return;
        if (laneOfX(e.x) !== lane) return;
        var v = (t.p || 0) * (VALUE[e.type] || 1);
        if (v > bv) { bv = v; best = e.id; }
      });
    } catch (e) { /* no previews */ }
    if (best) return best;
    var n = nearestFoeIn(rs, side, w, lane) || nearestFoeIn(rs, side, w, null);
    return n ? n.id : null;
  }
  /** does the engine know the JUDGE §2.2 flank input { kind: 'flank', side, lane, cmd, line? }? Its helpers (TR.flankOf /
      TR.FLANK_CMDS) say so; else check() must answer something other than 'input' — 'phase' / 'over' come before the kind is
      read, so they prove nothing (no flank command then) */
  function flankOk(rs, side, G) {
    G = G || TRg();
    if (!G || !rs) return false;
    if (typeof G.flankOf === 'function' || Array.isArray(G.FLANK_CMDS)) return true;
    try { var w = G.check(rs, { kind: 'flank', side: side, lane: 'C', cmd: 'hold' }); return w !== 'input' && w !== 'phase' && w !== 'over'; } catch (e) { return false; }
  }
  // ADDENDUM 28: 'push' («дальше», «продолжайте») = the flank's storm: past the line of forts towards the enemy base
  var FLANK_CMD = { hold: 'hold', attack: 'attack', advance: 'attack', storm: 'storm', bombard: 'bombard', retreat: 'retreat', capture: 'capture', help: 'help', push: 'storm' };
  var LANE_FORT = { L: 'w', C: 'big', R: 'e' };
  /** the fort a place target names for a group in `lane` ('castle' → the castle; 'fort' → its lane's, else the group's lane's) */
  function fortOf(tgt, lane) { return tgt.kind === 'castle' ? 'big' : LANE_FORT[tgt.lane || lane] || null; }
  function isPlace(t) { return !!t && (t.kind === 'fort' || t.kind === 'castle' || t.kind === 'zone'); }
  /** a whole-flank intent (one lane or all, no type, no names) whose verb is a flank command → { lane: 'L'|'C'|'R'|'all', cmd };
      an attack AT a named target (a unit, a fort) stays personal orders: the flank command has no target. ADDENDUM 27: «займите»
      (no place, or the flank's own lane fort) and «держите форт» → 'capture'; «на помощь» (no flank named) → 'help' */
  function flankScope(intent) {
    var sc = (intent && intent.scope) || {}, t0 = intent && intent.target, c0 = intent && intent.cmd;
    if (c0 === 'occupy' || (c0 === 'hold' && isPlace(t0))) {
      if (sc.type || (sc.ids && sc.ids.length) || (!sc.lane && !sc.all)) return null;
      if (!t0) return { lane: sc.lane || 'all', cmd: 'capture' };
      if (t0.kind === 'zone') return null;
      // the flank's own lane fort; «все, займите крепость» = every flank its own lane fort
      if (sc.lane && fortOf(t0, sc.lane) === LANE_FORT[sc.lane]) return { lane: sc.lane, cmd: 'capture' };
      if (sc.all && t0.kind === 'fort' && !t0.lane) return { lane: 'all', cmd: 'capture' };
      return null;
    }
    if (c0 === 'help' && t0 && t0.kind === 'lane') return null;    // «на помощь центру»: personal moves to that flank
    if (c0 === 'shift' || c0 === 'deploy') return null;           // their own plans (shiftPlan / deployPlan)
    // «идите дальше за замок»: the place only says «past the forts» — still the flank's storm; a unit target stays personal
    if (c0 === 'push' && t0 && t0.kind !== 'unit' && !sc.type && !(sc.ids && sc.ids.length) && (sc.lane || sc.all)) return { lane: sc.lane || 'all', cmd: 'storm' };
    var cmd = FLANK_CMD[c0];
    if (!cmd || sc.type || (sc.ids && sc.ids.length)) return null;
    if (!sc.lane && !sc.all) return null;
    var t = intent.target;
    // a named target (a unit, «левую крепость», «замок») stays personal orders: the flank command carries none, and «все: взять
    // левую крепость» must not become «все фланги: штурм» of their own lane forts
    if (t && t.kind !== 'nearest') return null;
    return { lane: sc.lane || 'all', cmd: cmd };
  }
  /** flankPlan(rs, side, lane, cmd, TR?) → a plan (as plan()) for ONE flank command — the screen's flank strip and the voice share
      it: the engine's { kind: 'flank', lane, cmd } when it has one; until then the emulation through today's order / attack /
      stop inputs (lane 'all' = the three lanes one by one). plan.flank = { lane, cmd, engine } */
  function flankPlan(rs, side, lane, cmd, G) {
    G = G || TRg();
    cmd = FLANK_CMD[cmd] || cmd;
    var out = { inputs: [], ids: [], lane: lane, cmd: cmd, label: '', why: null, flank: { lane: lane, cmd: cmd, engine: false } };
    if (!rs || !G || !FLANK_CMD[cmd] || ['L', 'C', 'R', 'all'].indexOf(lane) < 0) { out.why = 'none'; return out; }
    out.label = label({ cmd: cmd, scope: lane === 'all' ? { all: true } : { lane: lane } }, rs, side);
    if (flankOk(rs, side, G)) {
      var inp = { kind: 'flank', lane: lane, cmd: cmd };
      if (G.check(rs, Object.assign({ side: side }, inp)) == null) {
        out.inputs.push(inp); out.flank.engine = true;
        out.ids = scopeUnits(rs, side, lane === 'all' ? { all: true } : { lane: lane }).map(function (u) { return u.id; });
      } else out.why = 'none';
      return out;
    }
    (lane === 'all' ? LANES : [lane]).forEach(function (ln) {
      var p = emulate(rs, side, { cmd: cmd, scope: { lane: ln } }, G);
      out.inputs = out.inputs.concat(p.inputs); out.ids = out.ids.concat(p.ids);
    });
    if (!out.inputs.length) out.why = 'none';
    return out;
  }
  /** plan(rs, side, intent, TR?) → { inputs, ids, lane, label, why, flank? } — the engine inputs that carry out one intent */
  function plan(rs, side, intent, G) {
    G = G || TRg();
    // ADDENDUM 28: the player speaks from his own side (my left = the screen's left for p1); p2 sees the field turned round
    var said = intent;
    intent = viewIntent(intent, side);
    // ADDENDUM 29 V9: merge / release / the reinforcement toggles / the village, rice field and forest
    if (intent && rs && G) {
      if (intent.cmd === 'merge') return relabel(mergePlan(rs, side, intent, G), said, rs, side);
      if (intent.cmd === 'auto') return relabel(autoPlan(rs, side, intent, G), said, rs, side);
      if (intent.cmd === 'release' || (intent.cmd === 'stop' && v9(rs, G))) return relabel(releasePlan(rs, side, intent, G), said, rs, side);
      if (intent.target && AREA[intent.target.kind]) return relabel(areaPlan(rs, side, intent, G), said, rs, side);
    }
    if (intent && rs && G && intent.cmd === 'deploy') return relabel(deployPlan(rs, side, intent, G), said, rs, side);
    if (intent && rs && G && intent.cmd === 'shift') return relabel(shiftPlan(rs, side, intent, G), said, rs, side);
    if (said !== intent) return relabel(plan0(rs, side, intent, G), said, rs, side);
    return plan0(rs, side, intent, G);
  }
  /** is this a V9 match (resources, auto-reinforcements, areas, merge / release)? */
  function v9(rs, G) { G = G || TRg(); try { return !!(rs && G && (typeof G.v9on === 'function' ? G.v9on(rs) : rs.v9 && rs.rt)); } catch (e) { return false; } }
  function newPlan(rs, side, intent, cmd) { return { inputs: [], ids: [], lane: (intent.scope || {}).lane || null, cmd: cmd || intent.cmd, label: label(intent, rs, side), why: null }; }
  /** «объедини лучников и копейщиков» → { kind:'merge', ids } (V9: a merged group with a General); before V9 the ADDENDUM 21
      { kind:'group', ids }. The troops: every type named (scope.types), else the scope */
  function mergePlan(rs, side, intent, G) {
    var sc = intent.scope || {}, out = newPlan(rs, side, intent), us = [];
    (sc.types && sc.types.length ? sc.types.map(function (ty) { return Object.assign({}, sc, { type: ty, types: undefined }); }) : [sc]).forEach(function (s1) {
      scopeUnits(rs, side, s1).forEach(function (u) { if (isMobile(u) && us.indexOf(u) < 0) us.push(u); });
    });
    var ids = us.map(function (u) { return u.id; }), inp = v9(rs, G) ? { kind: 'merge', ids: ids } : { kind: 'group', ids: ids };
    if (ids.length && G.check(rs, Object.assign({ side: side }, inp)) == null) { out.inputs.push(inp); out.ids = ids; } else out.why = 'none';
    return out;
  }
  /** «отпусти» (V9; also «отмена» there) → { kind:'release', ids }: the holds and orders end, back to the automatic; before V9:
      a stop */
  function releasePlan(rs, side, intent, G) {
    var out = newPlan(rs, side, intent, 'release'), us = scopeUnits(rs, side, intent.scope || {});
    var held = us.filter(function (u) { return u.order; }), pick = held.length ? held : us, ids = pick.map(function (u) { return u.id; });
    var inp = v9(rs, G) ? { kind: 'release', ids: ids } : { kind: 'stop', ids: ids };
    if (ids.length && G.check(rs, Object.assign({ side: side }, inp)) == null) { out.inputs.push(inp); out.ids = ids; } else out.why = 'none';
    return out;
  }
  /** «выключи / включи гренадеров» → { kind:'auto', type, on } per type (V9 only; «все» = every type) */
  function autoPlan(rs, side, intent, G) {
    var sc = intent.scope || {}, out = newPlan(rs, side, intent), types = sc.type ? [sc.type] : ['foot', 'archer', 'horse', 'grenadier', 'cannon'];
    if (v9(rs, G) || (rs.v9 && rs.phase === 'deploy')) types.forEach(function (ty) {
      var inp = { kind: 'auto', type: ty, on: intent.on !== false };
      if (G.check(rs, Object.assign({ side: side }, inp)) == null) out.inputs.push(inp);
    });
    if (!out.inputs.length) { out.why = 'none'; out.msg = 'vc.none'; }
    out.auto = { types: types, on: intent.on !== false };
    return out;
  }
  /** the area an intent names: village / rice field — «вражеский / противника» = the enemy's, «наш» = ours; neither said: «держи»
      = ours, «захвати / займи» = ours while the enemy holds it, else the enemy's; the forest = ours (an ambush) unless the
      enemy's is named */
  function areaOf(rs, side, t, cmd) {
    var L = (rs.areas || []).filter(function (a) { return a.kind === t.kind; });
    var mine = L.filter(function (a) { return a.side === side; })[0] || null, theirs = L.filter(function (a) { return a.side !== side; })[0] || null;
    if (t.foe) return theirs;
    if (t.own || t.kind === 'forest' || cmd === 'hold') return mine;
    return mine && mine.owner !== side ? mine : theirs || mine;
  }
  /** «держи / захвати деревню», «все в лес»: the troops run into the area and hold it (V9: an indefinite stay order). No troops
      named: the AREA_N nearest free melee figures go (the army is not pulled off the front for one field) */
  var AREA_N = 3;
  function areaPlan(rs, side, intent, G) {
    var sc = intent.scope || {}, out = newPlan(rs, side, intent), a = v9(rs, G) ? areaOf(rs, side, intent.target, intent.cmd) : null;
    if (!a) { out.why = 'none'; out.msg = 'vc.none'; return out; }
    var named = !!(sc.lane || sc.type || (sc.ids && sc.ids.length));
    var us = scopeUnits(rs, side, sc).filter(function (u) { return isMobile(u) && !(u.gold > 0); });
    if (!named) us = us.filter(function (u) { return u.type !== 'archer' || intent.target.kind === 'forest'; })
      .sort(function (p, q) { return dist(p, a) - dist(q, a) || (p.uid || 0) - (q.uid || 0); }).slice(0, AREA_N);
    var ids = us.map(function (u) { return u.id; }), inp = { kind: 'order', ids: ids, to: { x: Math.round(a.x), y: Math.round(a.y) }, one: true, stay: true };
    if (ids.length && G.check(rs, Object.assign({ side: side }, inp)) == null) { out.inputs.push(inp); out.ids = ids; } else out.why = 'none';
    out.area = a.id;
    return out;
  }
  function relabel(p, said, rs, side) { if (p && said) p.label = label(said, rs, side); return p; }
  /** the lanes as the player says them → the engine's lanes (L = x < 200). p2 looks at the field from the other end, so his
      left is the engine's right (OPTS.mirrorP2) */
  var MIRROR = { L: 'R', C: 'C', R: 'L' };
  function viewIntent(it, side) {
    if (!it || side !== 'p2' || !OPTS.mirrorP2) return it;
    var o = Object.assign({}, it);
    o.scope = Object.assign({}, it.scope || {}); if (o.scope.lane) o.scope.lane = MIRROR[o.scope.lane];
    if (it.target) { o.target = Object.assign({}, it.target); if (o.target.lane) o.target.lane = MIRROR[o.target.lane]; }
    return o;
  }
  function plan0(rs, side, intent, G) {
    // a whole flank / all flanks: the engine's flank command when it exists (JUDGE §2.4: the verbs map 1:1 onto cmd)
    var fs = rs && G && intent ? flankScope(intent) : null;
    if (fs && flankOk(rs, side, G)) {
      var fp = flankPlan(rs, side, fs.lane, fs.cmd, G);
      fp.label = label(intent, rs, side); fp.lane = intent.scope.lane || null; fp.cmd = intent.cmd;
      if (fp.inputs.length) return fp;
    }
    var out = emulate(rs, side, intent, G);
    if (fs && out.inputs.length) out.flank = { lane: fs.lane, cmd: fs.cmd, engine: false };
    return out;
  }
  /** the emulation of an intent through today's order / attack / stop inputs (also what a flank command does until the engine
      knows it) */
  function emulate(rs, side, intent, G) {
    G = G || TRg();
    var out = { inputs: [], ids: [], lane: intent && intent.scope ? intent.scope.lane || null : null, label: intent ? label(intent, rs, side) : '', cmd: intent ? intent.cmd : null, why: null };
    if (!rs || !G || !intent) { out.why = 'none'; return out; }
    var sc = intent.scope, us = scopeUnits(rs, side, sc), cmd = intent.cmd, tgt = intent.target;
    if (cmd === 'bombard') { var ws = us.filter(isWeapon); if (!ws.length && sc.all) ws = scopeUnits(rs, side, { all: true }).filter(isWeapon); us = ws; }
    if (!us.length) { out.why = 'none'; return out; }
    var push = function (inp) { if (G.check(rs, Object.assign({ side: side }, inp)) == null) { out.inputs.push(inp); return true; } return false; };
    var ids = function (list) { return list.map(function (u) { return u.id; }); };
    var mob = us.filter(isMobile), guns = us.filter(function (u) { return u.type === 'cannon'; });
    var orderAt = function (list, target) {
      if (!list.length || !target) return [];
      if (push({ kind: 'order', ids: ids(list), target: target, one: true })) return list;
      var done = []; list.forEach(function (u) { if (push({ kind: 'attack', id: u.id, target: target })) done.push(u); });
      return done;
    };
    var hit = [];
    switch (cmd) {
      case 'hold': {
        // «держите форт» / "hold the castle": go there and hold it (as «займите»)
        if (isPlace(tgt)) { hit = takePlace(rs, side, us, tgt, sc.lane || laneOfX(centroid(us).x), push); break; }
        // a move order onto each unit's own spot (formation keeps the offsets) = hold there; cannons stay anyway
        var act = mob.length ? mob : guns;
        if (act.length && push({ kind: 'order', ids: ids(act), to: centroid(act), one: true })) hit = act;
        break;
      }
      case 'stop':
        if (push({ kind: 'stop', ids: ids(us) })) hit = us;
        break;
      case 'advance':
      case 'attack': {
        var t0 = targetOf(rs, side, tgt && tgt.kind !== 'nearest' ? tgt : null, us, sc);
        if (t0) { hit = orderAt(us, t0); break; }
        if (cmd === 'advance' && !(tgt && tgt.kind === 'nearest')) { if (push({ kind: 'stop', ids: ids(us) })) hit = us; break; }
        // attack: everyone charges the nearest foe in his own lane (grouped by target: one order per target); none there → march
        var by = {}, order = [], idle = [];
        us.forEach(function (u) {
          var e = nearestFoeIn(rs, side, u, tgt && tgt.kind === 'nearest' ? null : laneOfX(u.x));
          if (!e) { idle.push(u); return; }
          if (!by[e.id]) { by[e.id] = []; order.push(e.id); }
          by[e.id].push(u);
        });
        order.forEach(function (eid) { hit = hit.concat(orderAt(by[eid], eid)); });
        if (idle.length && push({ kind: 'stop', ids: ids(idle) })) hit = hit.concat(idle);
        break;
      }
      case 'storm': {
        var ts = targetOf(rs, side, tgt, us, sc);
        if (!ts || (tgt && tgt.kind === 'nearest')) ts = 'gate:big';
        hit = orderAt(us, ts);
        break;
      }
      case 'push': {
        // «дальше»: past the forts — a unit target when one is named, else the enemy General's Camp
        var tp = tgt && tgt.kind === 'unit' ? targetOf(rs, side, tgt, us, sc) : null;
        hit = orderAt(us, tp || campTarget(rs, side === 'p1' ? 'p2' : 'p1', us.length ? centroid(us) : null));
        break;
      }
      case 'bombard': {
        var tb = tgt && tgt.kind !== 'nearest' ? targetOf(rs, side, tgt, us, sc) : null;
        if (tb) { hit = orderAt(us, tb); break; }
        var byT = {}, keys = [];
        us.forEach(function (w) { var t = bestShot(rs, side, w, G); if (!t) return; if (!byT[t]) { byT[t] = []; keys.push(t); } byT[t].push(w); });
        keys.forEach(function (t) { hit = hit.concat(orderAt(byT[t], t)); });
        break;
      }
      case 'capture': {
        // «Захватить форт / замок»: each lane's figures take its lane fort (an attack order on the gate; a held fort: go inside)
        var byL = {};
        us.forEach(function (u) { var l = sc.lane || laneOfX(u.x); (byL[l] = byL[l] || []).push(u); });
        LANES.forEach(function (l) { if (byL[l]) hit = hit.concat(takePlace(rs, side, byL[l], { kind: 'fort', lane: l }, l, push)); });
        break;
      }
      case 'occupy': {
        var lo = sc.lane || laneOfX(centroid(us).x);
        hit = takePlace(rs, side, us, tgt && isPlace(tgt) ? tgt : { kind: 'fort', lane: lo }, lo, push);
        break;
      }
      case 'shift':
      case 'help': {
        // the named troops move up to the flank they help (once the move's hold ends they belong to it: u.wing = its lane);
        // ADDENDUM 28 'shift' («лучники, на правый»): the same move to the lane named
        var from = sc.lane || laneOfX(centroid(us).x), to = tgt && tgt.kind === 'lane' ? tgt.lane : null;
        if (cmd === 'shift' && !to) break;
        if (cmd === 'help') {
          if (!to) { try { to = G.helpLane ? G.helpLane(rs, side, from) : null; } catch (e) { to = null; } }
          if (!to || to === from) to = from === 'C' ? 'L' : 'C';
        }
        var mates = liveUnits(rs, side).filter(function (u) { return isMobile(u) && us.indexOf(u) < 0 && laneOfX(u.x) === to; });
        var dest = mates.length ? centroid(mates) : { x: LANE_X[to], y: myY(side, 360) };
        var hm = cmd === 'shift' ? mob.filter(function (u) { return laneOfX(u.x) !== to; }) : mob.length ? mob : [];
        if (hm.length && push({ kind: 'order', ids: ids(hm), to: dest, one: true })) hit = hm;
        out.lane = to;
        break;
      }
      case 'retreat': {
        // back to the own rows (y 25 / 75 / 125 from the own edge) in the same lane, each unit in its own column
        var rows = [125, 75, 25], n = 0;
        mob.slice().sort(function (a, b) { return a.x - b.x; }).forEach(function (u) {
          var to = { x: u.x, y: myY(side, rows[n % 3]) };
          if (push({ kind: 'order', ids: [u.id], to: to, one: true })) { hit.push(u); n++; }
        });
        break;
      }
    }
    out.ids = ids(hit);
    if (!out.inputs.length) out.why = 'none';
    return out;
  }
  /** ADDENDUM 28 «левый фланг, на правый» → { kind: 'flank', lane, cmd: 'shift', to } per source flank (a whole flank, or «все на
      правый» = the other two); its free mobile figures (no gun, no carrier, none on a personal order — the 'help' rules) join that
      lane. A part of a flank (a type, heroes) or an engine without 'shift': personal moves to that flank (emulate) */
  function shiftPlan(rs, side, intent, G) {
    var sc = intent.scope || {}, to = intent.target && intent.target.kind === 'lane' ? intent.target.lane : null;
    var out = { inputs: [], ids: [], lane: to, cmd: 'shift', label: label(intent, rs, side), why: null };
    if (!to) { out.why = 'none'; return out; }
    if (!sc.type && !(sc.ids && sc.ids.length) && (sc.lane || sc.all)) {
      var froms = sc.lane ? [sc.lane] : LANES.filter(function (l) { return l !== to; }), known = false;
      froms.forEach(function (l) {
        if (l === to) return;
        var inp = { kind: 'flank', lane: l, cmd: 'shift', to: to };
        if (G.check(rs, Object.assign({ side: side }, inp)) != null) return;
        known = true;
        var mv = (typeof G.flankUnits === 'function' ? G.flankUnits(rs, side, l) : scopeUnits(rs, side, { lane: l }).map(function (u) { return u.id; }))
          .map(function (id) { return G.unit(rs, id); })
          .filter(function (u) { return u && isMobile(u) && !u.order && !(u.gold > 0); });
        if (!mv.length) return;
        out.inputs.push(inp); out.ids = out.ids.concat(mv.map(function (u) { return u.id; }));
      });
      if (out.inputs.length) { out.shift = { lane: sc.lane || 'all', to: to, engine: true }; return out; }
      if (known || sc.lane === to) { out.why = 'none'; return out; }   // the engine knows 'shift': nobody free to go
    }
    var e = emulate(rs, side, intent, G);
    e.lane = to;
    return e;
  }
  /** ADDENDUM 28 voice deploy: «выставь двух копейщиков в центр», «пушку на правый», "deploy archers left". The deployment: the
      figures of that type still in the hand → { kind: 'place', id, x, y } (the screen places them through api.place); the battle:
      cards → { kind: 'buy', unit, pay: 'elixir', x, y, wing } (count = figures: a squad card brings SQUAD[type]). The cell: a free
      zone cell in that lane's third — the front row for the melee figures, the back row for archers and cannons (the zone's
      nearest free cell when the third is full). Every step is checked on a clone, so a count stops at the elixir / caps; nothing
      placed → why = the engine's reason and msg = the line the cards show (tr.reject.* / tr.dep.none) */
  function deployPlan(rs, side, intent, G) {
    var type = intent.scope && intent.scope.type, lane = (intent.target && intent.target.lane) || 'C', n = Math.max(1, Math.min(9, intent.count | 0 || 1));
    var out = { inputs: [], ids: [], lane: lane, cmd: 'deploy', label: label(intent, rs, side), why: null, msg: null, deploy: { type: type, lane: lane, n: 0 } };
    var fail = function (why, key) { if (!out.inputs.length) { out.why = why; out.msg = key || 'tr.reject.' + why; } };
    if (!type || LANES.indexOf(lane) < 0) { fail('none', 'vc.none'); return out; }
    // ADDENDUM 29 V9: no manual buy — «высади конницу справа» drops the whole type group there in the deployment and, in the
    // battle, moves that type's spawn point (where its reinforcements appear): { kind:'dropGroup', type, x, y }
    if (v9(rs, G)) {
      var D9 = (BC.data && BC.data.TREASURE_V8 && BC.data.TREASURE_V8.DEPLOY) || { cell: 50, rows: 4 }, back9 = type === 'archer' || type === 'cannon';
      var c9 = rs.phase === 'deploy' ? deployCell(rs, side, lane, type, G) : null;
      if (!c9) c9 = { x: LANE_X[lane], y: myY(side, back9 ? D9.cell / 2 : D9.rows * D9.cell - D9.cell / 2) };
      if (rs.phase === 'deploy' && !rs.units.some(function (u) { return u.side === side && u.type === type && u.placed === false; }) &&
          !rs.units.some(function (u) { return u.side === side && u.type === type; })) { fail('hand', 'tr.dep.none'); return out; }
      var d9 = { kind: 'dropGroup', type: type, x: c9.x, y: c9.y }, w9 = G.check(rs, Object.assign({ side: side }, d9));
      if (w9 != null) { fail(w9); return out; }
      out.inputs.push(d9); out.deploy.n = 1; out.deploy.group = true;
      out.ids = rs.units.filter(function (u) { return u.side === side && u.type === type && (rs.phase !== 'deploy' || u.placed === false); }).map(function (u) { return u.id; });
      return out;
    }
    var sim = typeof G.clone === 'function' ? G.clone(rs) : rs, live = sim === rs;
    var step = function (inp) {
      var full = Object.assign({ side: side }, inp), w = G.check(sim, full);
      if (w != null) return w;
      if (!live) G.apply(sim, full);
      out.inputs.push(inp);
      return null;
    };
    if (rs.phase === 'deploy') {
      var hand = rs.units.filter(function (u) { return u.side === side && u.placed === false && u.type === type; });
      if (!hand.length) { fail('hand', 'tr.dep.none'); return out; }
      for (var k = 0; k < Math.min(n, hand.length); k++) {
        var c = deployCell(sim, side, lane, type, G);
        if (!c) { fail('taken'); break; }
        var w = step({ kind: 'place', id: hand[k].id, x: c.x, y: c.y });
        if (w) { fail(w); break; }
        out.ids.push(hand[k].id);
        if (live) break;
      }
    } else {
      var per = typeof G.squadN === 'function' ? Math.max(1, G.squadN(rs, type) | 0) : 1, cards = Math.ceil(n / per);
      for (var b = 0; b < cards; b++) {
        var cb = deployCell(sim, side, lane, type, G);
        if (!cb) { fail('taken'); break; }
        var wb = step({ kind: 'buy', unit: type, pay: 'elixir', x: cb.x, y: cb.y, wing: laneOfX(cb.x) });
        if (wb) { fail(wb); break; }
        if (live) break;
      }
    }
    out.deploy.n = out.inputs.length;
    return out;
  }
  /** a free cell of `side`'s deploy zone in `lane`'s third: melee in the front row, archers / cannons in the back row, nearest the
      third's middle; the third full → TR.nearestDrop towards it (any free zone cell); none → null */
  function deployCell(rs, side, lane, type, G) {
    G = G || TRg();
    var D = (BC.data && BC.data.TREASURE_V8 && BC.data.TREASURE_V8.DEPLOY) || { cell: 50, rows: 4 };
    var back = type === 'archer' || type === 'cannon', lx = LANE_X[lane];
    var cells = (typeof G.deployCells === 'function' ? G.deployCells(rs, side) : []).filter(function (c) { return c.free && laneOfX(c.x) === lane; });
    cells.sort(function (a, b) {
      var ra = myY(side, a.y), rb = myY(side, b.y);
      return (back ? ra - rb : rb - ra) || Math.abs(a.x - lx) - Math.abs(b.x - lx) || a.x - b.x;
    });
    if (cells.length) return { x: cells[0].x, y: cells[0].y };
    var to = { x: lx, y: myY(side, back ? D.cell / 2 : D.rows * D.cell - D.cell / 2) };
    try { return typeof G.nearestDrop === 'function' ? G.nearestDrop(rs, side, null, to) : null; } catch (e) { return null; }
  }
  /** ADDENDUM 27 «займите / держите …»: the units go to a place and hold it → the units that got an order. A fort not held by
      the side: an attack order on its gate (the figures take it; the guns stay); a held fort: a move into it that stays
      (HOLD.stayMs); a zone (the enemy's by default; own: true = ours): a move into it, in the group's lane, that stays */
  function takePlace(rs, side, us, tgt, lane, push) {
    var mob = us.filter(isMobile), D = (BC.data && BC.data.TREASURE_V8 && BC.data.TREASURE_V8.DEPLOY) || { cell: 50, rows: 4 }, zh = D.rows * D.cell;
    var idsOf = function (list) { return list.map(function (u) { return u.id; }); };
    if (!mob.length) return [];
    if (tgt.kind === 'zone') {
      var zx = LANE_X[tgt.lane || lane] || 300, zy = tgt.own ? zh / 2 : 1000 - zh / 2;
      return push({ kind: 'order', ids: idsOf(mob), to: { x: zx, y: myY(side, zy) }, one: true, stay: true }) ? mob : [];
    }
    var fid = fortOf(tgt, lane), isl = (rs.islands || []).filter(function (i) { return i.id === fid; })[0];
    if (!isl) return [];
    if (isl.owner !== side || isl.rubble) {
      if (push({ kind: 'order', ids: idsOf(mob), target: 'gate:' + fid, one: true })) return mob;
      var done = []; mob.forEach(function (u) { if (push({ kind: 'attack', id: u.id, target: 'gate:' + fid })) done.push(u); });
      if (done.length) return done;
    }
    return push({ kind: 'order', ids: idsOf(mob), to: { x: isl.x, y: isl.y }, one: true, stay: true }) ? mob : [];
  }
  /** execute(api, intent) → the plan, its inputs applied through api.apply (the screen's own input path) */
  function execute(api, intent) {
    var rs = api.rs && api.rs(), p = plan(rs, api.side || 'p1', intent, api.TR);
    var okIds = [];
    p.inputs.forEach(function (inp) {
      var r = null;
      // ADDENDUM 28: a deployment placement goes through the screen's own placing (api.place) when it has one
      // ADDENDUM 29 V9: a group drop goes through the screen's own drop (the whoosh, the spawn marker) when it has one
      try { r = inp.kind === 'place' && typeof api.place === 'function' ? api.place(inp.id, inp.x, inp.y) : inp.kind === 'dropGroup' && typeof api.dropGroup === 'function' ? api.dropGroup(inp.type, inp.x, inp.y) : api.apply(inp); } catch (e) { r = null; }
      if (r && r.ok !== false) okIds.push(inp);
    });
    p.applied = okIds.length;
    // the screen hears of a whole-flank order: its flank strip, banner and shout follow the voice exactly like a tap
    if (p.flank && p.applied && typeof api.onFlank === 'function') { try { api.onFlank(p.flank.lane, p.flank.cmd, p); } catch (e) { /* screen */ } }
    return p;
  }

  /* ---------------------------------------------------------------- captions */
  function curLang() {
    try { if (BC.ui && BC.ui.lang) return BC.ui.lang(); } catch (e) { /* none */ }
    try { if (BC.i18n && BC.i18n.lang) return BC.i18n.lang(); } catch (e) { /* none */ }
    return 'en';
  }
  /** the caption of an intent: «Правый фланг: держать линию», «Хаттори Хандзо: в атаку — пушка слева» */
  function label(it, rs, side) {
    var sc = it.scope || {}, head;
    if (sc.ids && sc.ids.length) {
      var L = curLang(), nm = rs ? namesOf(rs, side || 'p1') : [];
      head = sc.ids.map(function (id) { var n = nm.filter(function (x) { return x.id === id; })[0]; return n ? (n.name[L] || n.name.en) : id; }).join(', ');
    }
    else {
      var bits = [];
      if (sc.type) bits.push(T('vc.type.' + sc.type));
      if (sc.lane) bits.push(T('vc.lane.' + sc.lane));
      head = bits.length ? bits.join(', ') : T('vc.all');
    }
    if (sc.types && sc.types.length) head = sc.types.map(function (ty) { return T('vc.type.' + ty); }).join(' + ') + (sc.lane ? ', ' + T('vc.lane.' + sc.lane) : '');
    if (it.count > 1) head += ' ×' + it.count;
    var s = head + ': ' + T('vc.cmd.' + (it.cmd === 'auto' ? (it.on === false ? 'autoOff' : 'autoOn') : it.cmd));
    var tg = it.target;
    if (tg) {
      var tt = tg.kind === 'unit' ? T('vc.tgt.' + tg.type) + (tg.lane ? ' ' + T('vc.tgtLane.' + tg.lane) : '')
        : tg.kind === 'fort' ? T('vc.tgt.fort') + (tg.lane ? ' ' + T('vc.tgtLane.' + tg.lane) : '')
        : tg.kind === 'zone' ? T(tg.own ? 'vc.tgt.zoneOwn' : 'vc.tgt.zone') + (tg.lane ? ' ' + T('vc.tgtLane.' + tg.lane) : '')
        : tg.kind === 'lane' ? T('vc.lane.' + tg.lane)
        : AREA[tg.kind] ? T('vc.tgt.' + tg.kind) + (tg.foe ? ' ' + T('vc.tgt.foeOf') : '') : T('vc.tgt.' + tg.kind);
      s += ' — ' + tt;
    }
    return s;
  }

  /* ================================================================ 3a. interim / final dedupe
     feed(resultIndex, alternatives, isFinal) → the intents to run now. Each result index keeps what already ran per intent
     ordinal; an interim parse runs a clause the moment it is complete; a later (interim or final) parse of the same result runs
     a clause again only when it CHANGED (a target, a scope arrived: an upgrade), so the final never repeats a command.
     stable (≥ 1): how many consecutive identical interim parses a clause needs before it runs (1 = at once). */
  function sig(it) { return JSON.stringify(it.count ? [it.cmd, it.scope, it.target || null, it.count] : it.cmd === 'auto' ? [it.cmd, it.scope, it.on] : [it.cmd, it.scope, it.target || null]); }
  function makeTracker(opts) {
    opts = opts || {};
    var stable = Math.max(1, opts.stable | 0 || 1), done = {}, seen = {};
    return {
      reset: function () { done = {}; seen = {}; },
      done: function () { return done; },
      feed: function (idx, alts, isFinal, lang, ctx) {
        var list = null;
        for (var a = 0; a < (alts || []).length; a++) { list = parse(alts[a], lang, ctx); if (list && list.length) break; }
        if (!list) return [];
        var key = String(idx), run = [];
        done[key] = done[key] || {}; seen[key] = seen[key] || {};
        list.forEach(function (it, k) {
          var s = sig(it);
          if (done[key][k] === s) return;
          var sn = seen[key][k];
          sn = sn && sn.s === s ? { s: s, n: sn.n + 1 } : { s: s, n: 1 };
          seen[key][k] = sn;
          if (!isFinal && sn.n < stable) return;
          done[key][k] = s;
          run.push(it);
        });
        return run;
      }
    };
  }

  /* ================================================================ 3b. recognizer + UI */
  var PREF = 'bc1.voice';
  function store() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
  function prefGet() { try { var s = store(); return s ? s.getItem(PREF) : null; } catch (e) { return null; } }
  function prefSet(v) { try { var s = store(); if (s) s.setItem(PREF, v); } catch (e) { /* storage blocked */ } }
  function nowMs() { try { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); } catch (e) { return Date.now(); } }
  function Ctor(api) {
    if (api && api.Recognition !== undefined) return api.Recognition;
    var w = typeof window !== 'undefined' ? window : null;
    // inside the claude.ai artifact viewer the page is framed without microphone access: the platform's own «dictation»
    // capability holds the mic and hands us the words (partial + final), so it replaces the Web Speech API there
    if (w && w.claude && typeof w.claude.use === 'function') { dictInit(); return DICT === false ? null : DictRec; }
    return w ? (w.SpeechRecognition || w.webkitSpeechRecognition || null) : null;
  }
  /* ---------------------------------------------------------------- the artifact «dictation» backend
     DictRec mimics the slice of SpeechRecognition that start() uses (lang, onstart / onresult / onerror / onend / onspeechend,
     start(), abort()). onPartial → an interim result, onFinal → a final one (one alternative); errors map to the Web Speech
     codes the controller already handles, plus 'needs-tap' (a start without the player's tap: switch off, keep the pref). */
  var DICT = null, DICT_P = null, DICT_NOLANG = false;   // null = still asking, false = not offered here, else the namespace
  function dictInit() {
    if (DICT_P) return DICT_P;
    try {
      DICT_P = window.claude.use('dictation').then(function (d) {
        DICT = d || false;
        if (!d && C && C.R === DictRec) { C.R = null; C.enabled = false; setState('unsupported'); }
        return d;
      }, function () { DICT = false; return null; });
    } catch (e) { DICT = false; DICT_P = { then: function () {} }; }
    return DICT_P;
  }
  function DictRec() { this.lang = 'en-US'; this.continuous = true; this.interimResults = true; this.maxAlternatives = 1; this._idx = 0; this._un = []; this._live = false; }
  DictRec.prototype._emit = function (text, isFinal) {
    if (!this.onresult) return;
    var item = { 0: { transcript: text }, length: 1, isFinal: !!isFinal }, results = [];
    results[this._idx] = item;
    this.onresult({ resultIndex: this._idx, results: results });
  };
  DictRec.prototype._clean = function () { this._un.forEach(function (u) { try { u(); } catch (e) { /* gone */ } }); this._un = []; this._live = false; };
  DictRec.prototype._fail = function (er) { var self = this; self._clean(); if (self.onerror) self.onerror({ error: er }); if (self.onend) self.onend(); };
  DictRec.prototype.start = function () {
    var self = this, d = DICT;
    if (!d) { setTimeout(function () { self._fail(d === false ? 'unsupported' : 'needs-tap'); }, 0); return; }
    self._live = true;
    self._un.push(d.onPartial(function (e) { var t = String((e && e.text) || '').trim(); if (t) self._emit(t, false); }));
    self._un.push(d.onFinal(function (e) {
      var t = String((e && e.text) || '').trim(); if (!t) return;
      if (self.onspeechend) self.onspeechend();
      self._emit(t, true); self._idx++;
    }));
    self._un.push(d.onState(function (e) {
      if (!self._live) return;
      if (e.state === 'listening') { if (self.onstart) self.onstart(); return; }
      if (e.state !== 'idle') return;
      var r = e.reason;
      if (r === 'not_granted') self._fail('not-allowed');
      else if (r === 'unavailable') { if (self._lang && !DICT_NOLANG) { DICT_NOLANG = true; self._fail('needs-tap-retry'); } else self._fail('unsupported'); }
      else if (r === 'dismissed' || r === 'hidden' || r === 'viewer_stopped' || r === 'no_gesture' || r === 'stopped') self._fail('needs-tap');
      else { self._clean(); if (self.onend) self.onend(); }   // time_limit / rate_limited / upstream_error: the controller restarts
    }));
    var lang = String(self.lang || 'en').slice(0, 2);
    self._lang = DICT_NOLANG ? null : lang;
    var pr; try { pr = d.start(self._lang ? { language: self._lang } : {}); } catch (e) { pr = null; }
    if (pr && pr.catch) pr.catch(function (err) {
      if (!self._live) return;
      var c = err && err.code;
      if (c === 'unavailable' && self._lang && !DICT_NOLANG) { DICT_NOLANG = true; self._fail('needs-tap-retry'); return; }
      self._fail(c === 'not_granted' ? 'not-allowed' : c === 'unavailable' ? 'unsupported' : c === 'rate_limited' || c === 'upstream_error' ? 'network' : 'needs-tap');
    });
  };
  DictRec.prototype.abort = function () { var d = DICT; this._clean(); try { if (d && d.stop) d.stop(); } catch (e) { /* stopped */ } };
  DictRec.prototype.stop = DictRec.prototype.abort;
  function el(tag, cls, attrs, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  var MIC_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/>' +
    '<path d="M6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  /** UI timings (ms): an order's caption, the flank / figure flash */
  var OPTS = { capMs: 1600, flashMs: 900, holdGraceMs: 1800, mirrorP2: true };
  var debug = { heardAt: 0, execAt: 0, procMs: 0, speechEndAt: 0, finalAt: 0, leadMs: 0, endToActionMs: null, last: '', log: [] };
  var C = null;   // the attached controller

  function attach(api) {
    detach();
    if (!api || typeof document === 'undefined') return null;
    var R = Ctor(api);
    C = { api: api, R: R, state: R ? 'off' : 'unsupported', enabled: false, rec: null, running: false, tracker: makeTracker({ stable: api.stable }),
      starts: [], restartT: 0, pollT: 0, capT: 0, sheet: null, userAsked: false, pending: {} };
    var host = api.box || api.root;
    C.root = el('div', 'vc', { 'data-testid': 'vc' });
    C.cap = el('div', 'vc-cap', { 'data-testid': 'vc-cap', 'aria-live': 'polite' });
    C.root.appendChild(C.cap);
    if (true) {
      C.btn = el('button', 'vc-mic', { type: 'button', 'data-testid': 'vc-mic', 'data-state': 'off', 'aria-pressed': 'false' });
      C.btn.innerHTML = MIC_SVG + '<i class="vc-ring" aria-hidden="true"></i>';
      C.btn.addEventListener('click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); tap(); });
      ['pointerdown', 'touchstart', 'mousedown'].forEach(function (t) { C.btn.addEventListener(t, function (e) { if (e && e.stopPropagation) e.stopPropagation(); }); });
      C.root.appendChild(C.btn);
    }
    if (host) host.appendChild(C.root);
    // the mic may live elsewhere: the battle screen puts it in its top bar beside the menu button (on the field it covered enemy figures)
    if (C.btn && api.micHost) { C.btn.classList.add('vc-mic-bar'); api.micHost.appendChild(C.btn); }
    C.onKey = function (e) {
      if (!C || !e || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      var k = String(e.key || '').toLowerCase();
      if (k !== 'v' && k !== 'м' && e.code !== 'KeyV') return;
      var tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA') return;
      tap(); if (e.preventDefault) e.preventDefault();
    };
    C.onVis = function () { sync(); };
    document.addEventListener('keydown', C.onKey);
    document.addEventListener('visibilitychange', C.onVis);
    C.pollT = setInterval(sync, 400); if (C.pollT && C.pollT.unref) C.pollT.unref();
    if (R && prefGet() === 'on') C.enabled = true;   // remembered: it starts as soon as the battle runs (sync)
    paint(); sync();
    return C;
  }
  function detach() {
    if (!C) return;
    var c = C; C = null;
    clearInterval(c.pollT); clearTimeout(c.restartT); clearTimeout(c.capT);
    try { document.removeEventListener('keydown', c.onKey); document.removeEventListener('visibilitychange', c.onVis); } catch (e) { /* gone */ }
    if (c.rec) { try { c.rec.onend = null; c.rec.abort(); } catch (e) { /* stopped */ } }
    if (c.sheet && c.sheet.parentNode) c.sheet.parentNode.removeChild(c.sheet);
    if (c.root && c.root.parentNode) c.root.parentNode.removeChild(c.root);
    if (c.btn && c.btn.parentNode) c.btn.parentNode.removeChild(c.btn);
  }
  /** no orders now (hidden, menu, over, the deployment). dep = true: a deploy order — the deployment phase is fine (ADDENDUM 28) */
  function paused(dep) {
    if (!C) return true;
    if (typeof document !== 'undefined' && document.hidden) return true;
    try { if (C.api.paused && C.api.paused(!!dep)) return true; } catch (e) { return true; }
    var rs = C.api.rs && C.api.rs();
    return !rs || !!rs.over || (rs.phase === 'deploy' && !dep);
  }
  function gameLang() { try { return (C && C.api.lang && C.api.lang()) || 'en'; } catch (e) { return 'en'; } }
  function paint() {
    if (!C || !C.btn) return;
    var st = C.state === 'listening' && paused(true) ? 'paused' : C.state;
    C.btn.setAttribute('data-state', st);
    C.btn.setAttribute('aria-pressed', C.enabled ? 'true' : 'false');
    var tip = C.state === 'denied' ? T('vc.denied.title') : C.enabled ? T('vc.mic.on') : T('vc.mic.off');
    C.btn.setAttribute('aria-label', tip); C.btn.setAttribute('title', tip);
    if (C.root) C.root.setAttribute('data-state', st);
    if (C.root) C.root.setAttribute('data-hold', C.hold && !C.hold.released ? C.hold.lane : '');
  }
  function setState(s) { if (!C) return; C.state = s; paint(); }
  /** the mic button / key V */
  function tap() {
    if (!C) return;
    if (C.state === 'unsupported') { openSheet('unsupported'); return; }
    if (C.state === 'denied') { openSheet('denied'); return; }
    if (prefGet() == null && !C.enabled) { openSheet('ask'); return; }
    if (C.enabled) off(); else on();
  }
  function on() {
    if (!C || !C.R) return;
    C.enabled = true; C.userAsked = true; prefSet('on');
    setState('asking');
    start();                       // inside the tap: the browser asks for the microphone now
  }
  function off() {
    if (!C) return;
    C.enabled = false; prefSet('off');
    stop(); setState('off'); caption('', '');
  }
  function start() {
    if (!C || !C.R || C.running) return;
    var r;
    try { r = new C.R(); } catch (e) { setState('unsupported'); return; }
    r.lang = LOCALE[gameLang()] || 'en-US';
    r.continuous = true; r.interimResults = true; r.maxAlternatives = 3;
    r.onstart = function () { if (!C || C.rec !== r) return; C.tracker.reset(); C.pending = {}; setState('listening'); caption(T('vc.listening'), 'heard'); };
    r.onresult = function (e) { if (C && C.rec === r) onResult(e); };
    r.onspeechend = function () { debug.speechEndAt = nowMs(); };
    r.onerror = function (e) {
      if (!C || C.rec !== r) return;
      var er = e && e.error;
      if (er === 'not-allowed' || er === 'service-not-allowed') {
        C.enabled = false; C.running = false; setState('denied');
        if (C.userAsked) openSheet('denied');
      } else if (er === 'audio-capture') { C.enabled = false; setState('off'); try { C.api.toast(T('vc.noMic')); } catch (x) { /* none */ } }
      else if (er === 'needs-tap') { C.enabled = false; C.running = false; setState('off'); }          // dictation: start again from a tap
      else if (er === 'needs-tap-retry') { C.enabled = false; C.running = false; setState('off'); try { C.api.toast(T('vc.retry')); } catch (x) { /* none */ } }
      else if (er === 'unsupported') { C.enabled = false; C.running = false; C.R = null; setState('unsupported'); if (C.userAsked) openSheet('unsupported'); }
      // no-speech / aborted / network: the end handler restarts while enabled
    };
    r.onend = function () {
      if (!C || C.rec !== r) return;
      C.running = false; C.rec = null;
      if (C.state === 'listening' || C.state === 'asking') setState(C.enabled ? 'listening' : 'off');
      if (C.enabled && !paused(true)) {
        var t = nowMs(); C.starts = C.starts.filter(function (x) { return t - x < 8000; });
        var wait = C.starts.length >= 4 ? 3000 : 120;          // a restart storm (no mic, no network) backs off
        clearTimeout(C.restartT); C.restartT = setTimeout(function () { if (C && C.enabled && !paused(true)) start(); }, wait);
      }
    };
    C.rec = r; C.running = true; C.starts.push(nowMs());
    if (C.state === 'off') setState('asking');
    try { r.start(); } catch (e) { C.running = false; C.rec = null; }
  }
  function stop() {
    if (!C) return;
    clearTimeout(C.restartT);
    var r = C.rec; C.rec = null; C.running = false;
    if (r) { try { r.onend = null; r.abort(); } catch (e) { /* stopped */ } }
  }
  /** keep the recognizer running exactly while enabled and the battle is live (not hidden, not in the menu, not over) */
  function sync() {
    if (!C) return;
    var want = C.enabled && C.state !== 'denied' && !paused(true);   // the deployment listens too: «лучника на левый»
    // ADDENDUM 27 A4: the platform dictation can only be started from a tap, and one session runs up to an hour — once enabled it
    // keeps running in the background (a pause only stops the orders: fire() checks paused()); the Web Speech API restarts freely
    var keep = C.R === DictRec && C.enabled && C.state !== 'denied' && !(typeof document !== 'undefined' && document.hidden);
    if (want && !C.running) start();
    else if (!want && C.running && !keep) { stop(); if (C.state === 'listening') caption('', ''); }
    paint();
  }
  function onResult(e) {
    var t0 = nowMs(), res = e.results, from = e.resultIndex || 0;
    debug.heardAt = t0;
    for (var i = from; i < res.length; i++) {
      var r = res[i], alts = [];
      for (var k = 0; k < (r.length || 0); k++) if (r[k] && r[k].transcript) alts.push(r[k].transcript);
      if (!alts.length) continue;
      if (holdFeed(i, alts, !!r.isFinal, t0)) continue;       // ADDENDUM 27 A4: words spoken while a flank button is held
      if (!r.isFinal) caption(alts[0], 'heard');
      var ctx = { names: (C.api.names && (typeof C.api.names === 'function' ? C.api.names() : C.api.names)) || namesOf(C.api.rs(), C.api.side || 'p1') };
      // free-form speech (js/voice-ai.js): an unsure phrase waits for its final words and goes to Claude; a confident one runs here
      var rt = AI() ? AI().route(alts, !!r.isFinal, gameLang(), ctx, C.tracker.done()[String(i)]) : 'local';
      if (rt === 'wait') continue;
      if (rt === 'ai') { aiAsk(alts, ctx, t0, freeFallback(i, alts, ctx, t0)); continue; }
      var run = C.tracker.feed(i, alts, !!r.isFinal, gameLang(), ctx);
      if (r.isFinal) {
        // how much sooner the interim run was than waiting for this final result
        debug.finalAt = nowMs();
        var pend = C.pending[i]; if (pend != null) { debug.leadMs = Math.round(debug.finalAt - pend); delete C.pending[i]; }
      }
      run.forEach(function (it) { fire(it, t0, i, !!r.isFinal); });
    }
  }
  function fire(it, t0, idx, isFinal, say) {
    if (!C || paused(it.cmd === 'deploy')) return null;
    var p = execute(C.api, it);
    if (p.applied) { try { if (AIx() && AIx().remember) AIx().remember(it, p); } catch (e) { /* history */ } }
    var t1 = nowMs();
    debug.execAt = t1; debug.procMs = Math.round((t1 - t0) * 10) / 10; debug.last = p.label;
    // speech end → action (the browser's speechend; negative / null when the order ran while the player was still talking)
    debug.endToActionMs = debug.speechEndAt && t1 - debug.speechEndAt < 5000 ? Math.round(t1 - debug.speechEndAt) : null;
    if (!isFinal && C.pending[idx] == null) C.pending[idx] = t1;
    debug.log.push({ at: Math.round(t1), interim: !isFinal, ms: debug.procMs, cmd: it.cmd, label: p.label, inputs: p.inputs.length });
    if (debug.log.length > 30) debug.log.shift();
    if (C.btn) C.btn.setAttribute('data-latency', String(debug.procMs));
    if (!p.inputs.length) {
      // ADDENDUM 28: a refused deploy says what the card would (no elixir, the limit, none left in the hand)
      var m = p.msg ? T(p.msg) : T('vc.none');
      caption(m, 'miss');
      if (p.msg) { try { C.api.toast(m); } catch (e) { /* none */ } }
      return p;
    }
    caption(say || p.label, 'cmd');
    flash(p);
    return p;
  }
  /* ---------------------------------------------------------------- free-form speech: BC.voiceAI (js/voice-ai.js)
     AI() = the module when a call can go out now (else the keyword path runs exactly as before). aiAsk sends one phrase, shows
     the thinking state on the mic (data-ai) and the caption, then runs the validated intents through fire() (the caption = the
     model's short `say`), or the fallback (the keyword parse) when Claude is unavailable, refused, slow or made nothing valid. */
  var AIMOD = null;   // _.setAI(mod): pinned by tests / a native shell; else BC.voiceAI
  function AIx() { return AIMOD || BC.voiceAI || (typeof global !== 'undefined' && global.BC && global.BC.voiceAI) || null; }
  function AI() { var a = AIx(); try { return a && a.active && a.active() ? a : null; } catch (e) { return null; } }
  function thinking(d, lane) {
    if (!C) return;
    C.thinking = Math.max(0, (C.thinking || 0) + d);
    var on = C.thinking > 0 ? 'thinking' : '';
    if (C.root) C.root.setAttribute('data-ai', on);
    if (C.btn) C.btn.setAttribute('data-ai', on);
    if (d > 0) caption((lane ? T('vc.lane.' + lane) + ': ' : '') + T('vc.ai.think'), 'think');
    else if (!on && C.cap && C.cap.getAttribute('data-kind') === 'think') caption(C.state === 'listening' ? T('vc.listening') : '', 'heard');
  }
  function aiAsk(alts, ctx, t0, fallback) {
    var ai = AI(); if (!ai || !C) { fallback(null); return; }
    var api = C.api, c0 = C;
    thinking(1, ctx && ctx.lane);
    ai.ask({ text: alts[0], lang: gameLang(), ctx: ctx, rs: api.rs && api.rs(), rsNow: function () { return api.rs && api.rs(); }, side: api.side || 'p1', G: api.TR })
      .then(function (res) {
        if (!C || C !== c0) return;
        thinking(-1);
        if (!res || res.fallback) { fallback(res); return; }
        if (res.clarify && !res.intents.length) { caption(res.clarify, 'miss'); try { api.toast(res.clarify); } catch (e) { /* none */ } return; }
        var n = 0;
        res.intents.forEach(function (it) { var p = fire(it, t0, -1, true, res.say); if (p && p.inputs.length) n++; });
        if (!n) fallback(res);
      });
  }
  /** the free-talk fallback: the keyword parse of the final words (as before Claude), else «not understood» */
  function freeFallback(i, alts, ctx, t0) {
    return function (res) {
      if (!C) return;
      var run = C.tracker.feed(i, alts, true, gameLang(), ctx);
      if (run.length) { run.forEach(function (it) { fire(it, t0, i, true); }); return; }
      if (res && res.why === 'empty') return;                 // Claude: not an order (chatter the open mic heard)
      var m = res && res.msg ? T(res.msg) : T('vc.ai.miss');
      caption(m, 'miss');
      if (res && res.msg) { try { C.api.toast(m); } catch (e) { /* none */ } }
    };
  }
  /* ---------------------------------------------------------------- ADDENDUM 27 A4: hold-to-talk per flank
     holdStart(lane): while a flank button is held, the words that arrive belong to that flank (parse ctx.lane) and wait;
     holdEnd(lane, cancel): the release runs the last phrase heard (a partial at once; its final may still upgrade it within
     OPTS.holdGraceMs; nothing heard yet → the first words within the grace run). Result indices a hold took are never run by
     the free-talk tracker. */
  function holdStart(lane) {
    if (!C || LANES.indexOf(lane) < 0) return false;
    holdClear();
    C.hold = { lane: lane, last: null, idx: {}, done: {}, released: false, t0: nowMs() };
    if (C.enabled && !C.running && C.state !== 'denied') start();
    caption(T('vc.lane.' + lane) + ': ' + T('vc.speak'), 'heard');
    paint();
    return true;
  }
  function holdClear() {
    if (!C || !C.hold) return;
    clearTimeout(C.hold.graceT); clearTimeout(C.hold.aiT);
    C.holdIdx = C.holdIdx || {};
    Object.keys(C.hold.idx).forEach(function (k) { C.holdIdx[k] = 1; });
    C.hold = null;
  }
  /** run the hold's phrase (alts) scoped to its flank; only the intents not already run (a final upgrading its partial) */
  function holdRun(alts, t0, isFinal) {
    var H = C.hold; if (!H) return 0;
    var ctx = { names: (C.api.names && (typeof C.api.names === 'function' ? C.api.names() : C.api.names)) || namesOf(C.api.rs(), C.api.side || 'p1'), lane: H.lane };
    // free-form speech: an unsure phrase goes to Claude once (a partial at the release waits a moment for its final words)
    if (H.ai) return 0;
    var rt = AI() && !Object.keys(H.done).length ? AI().route(alts, isFinal, gameLang(), ctx, null) : 'local';
    var send = function (al) { H.ai = true; clearTimeout(H.aiT); aiAsk(al, ctx, t0, function () { holdLocal(H, al, t0, true, ctx); }); };
    if (rt === 'ai') { send(alts); return 0; }
    if (rt === 'wait') {
      clearTimeout(H.aiT);
      H.aiT = setTimeout(function () { if (C && !H.ai && H.last && !Object.keys(H.done).length) send(H.last.alts); }, AIx().opts.holdWaitMs);
      if (H.aiT && H.aiT.unref) H.aiT.unref();
      return 0;
    }
    clearTimeout(H.aiT);
    return holdLocal(H, alts, t0, isFinal, ctx);
  }
  function holdLocal(H, alts, t0, isFinal, ctx) {
    if (!C) return 0;
    var list = null;
    for (var a = 0; a < alts.length; a++) { list = parse(alts[a], gameLang(), ctx); if (list && list.length) break; }
    if (!list) { if (isFinal && !Object.keys(H.done).length) caption(T(H.ai ? 'vc.ai.miss' : 'vc.none'), 'miss'); return 0; }
    var n = 0;
    list.forEach(function (it, k) { var sg = sig(it); if (H.done[k] === sg) return; H.done[k] = sg; n++; fire(it, t0, -1, true); });
    return n;
  }
  function holdFeed(i, alts, isFinal, t0) {
    var H = C && C.hold;
    if (!H) return !!(C && C.holdIdx && C.holdIdx[i]);          // a late result of a finished hold: dropped
    H.idx[i] = 1;
    H.last = { alts: alts, final: isFinal };
    if (!H.released) { caption(T('vc.lane.' + H.lane) + ': ' + alts[0], 'heard'); return true; }
    holdRun(alts, t0, isFinal);
    if (isFinal) holdClear();
    return true;
  }
  function holdEnd(lane, cancel) {
    var H = C && C.hold;
    if (!H || (lane && H.lane !== lane)) return 0;
    if (cancel) { holdClear(); caption('', ''); paint(); return 0; }
    H.released = true;
    var n = 0;
    if (H.last) n = holdRun(H.last.alts, nowMs(), H.last.final);
    if (H.last && H.last.final) holdClear();
    else {
      if (!H.last) caption(T('vc.listening'), 'heard');
      H.graceT = setTimeout(function () { if (C && C.hold === H) holdClear(); }, OPTS.holdGraceMs);
      if (H.graceT && H.graceT.unref) H.graceT.unref();
    }
    paint();
    return n;
  }
  function caption(text, kind) {
    if (!C || !C.cap) return;
    if (kind === 'heard' && C.capHold) return;              // an order's caption stays a moment
    C.cap.textContent = text || '';
    C.cap.setAttribute('data-kind', kind || '');
    C.cap.classList.toggle('on', !!text);
    clearTimeout(C.capT);
    if (kind === 'cmd' || kind === 'miss') {
      C.capHold = true;
      C.capT = setTimeout(function () { if (!C) return; C.capHold = false; caption(C.state === 'listening' ? T('vc.listening') : '', 'heard'); }, OPTS.capMs);
    } else C.capHold = false;
  }
  function flash(p) {
    if (!C) return;
    var stage = C.api.stage || C.api.box;
    if (stage && p.lane) {
      var f = el('div', 'vc-flash vc-lane-' + p.lane, { 'aria-hidden': 'true' });
      stage.appendChild(f);
      setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, OPTS.flashMs);
    }
    (p.ids || []).forEach(function (id) {
      var t = null; try { t = (C.api.root || document).querySelector('.tr-u[data-id="' + id + '"]'); } catch (e) { t = null; }
      if (!t) return;
      t.classList.add('vc-hit');
      setTimeout(function () { try { t.classList.remove('vc-hit'); } catch (e) { /* gone */ } }, OPTS.flashMs);
    });
  }
  /** the sheet: 'ask' (explainer + «Включить микрофон») or 'denied' (how to allow the microphone) */
  function openSheet(kind) {
    if (!C) return;
    closeSheet();
    var sh = el('div', 'vc-sheet', { 'data-testid': 'vc-sheet', 'data-kind': kind, role: 'dialog', 'aria-modal': 'true' });
    var card = el('div', 'vc-card');
    var lang = gameLang() === 'ru' ? 'ru' : 'en';
    sh.addEventListener('click', function (e) { if (e && e.target === sh) closeSheet(); });
    if (kind === 'unsupported') {
      card.appendChild(el('div', 'vc-badge', { 'aria-hidden': 'true' })).innerHTML = MIC_SVG;
      card.appendChild(el('h3', 'vc-h', null, T('vc.unsup.title')));
      card.appendChild(el('p', 'vc-p', null, T('vc.unsup.body')));
      var ok0 = el('button', 'vc-go', { type: 'button', 'data-testid': 'vc-unsup-ok' }, T('vc.denied.ok'));
      ok0.addEventListener('click', closeSheet);
      card.appendChild(ok0);
    } else if (kind === 'denied') {
      card.appendChild(el('h3', 'vc-h', null, T('vc.denied.title')));
      card.appendChild(el('p', 'vc-p', null, T('vc.denied.body')));
      var ok = el('button', 'vc-go', { type: 'button', 'data-testid': 'vc-denied-ok' }, T('vc.denied.ok'));
      ok.addEventListener('click', closeSheet);
      card.appendChild(ok);
    } else {
      card.appendChild(el('div', 'vc-badge', { 'aria-hidden': 'true' })).innerHTML = MIC_SVG;
      card.appendChild(el('h3', 'vc-h', null, T('vc.sheet.title')));
      card.appendChild(el('p', 'vc-p', null, T('vc.sheet.lead')));
      var ul = el('ul', 'vc-ex', { 'data-testid': 'vc-examples', lang: lang });
      [1, 2, 3, 4].forEach(function (n) { ul.appendChild(el('li', null, null, T('vc.ex.' + n))); });
      card.appendChild(ul);
      card.appendChild(el('p', 'vc-note', null, T('vc.sheet.names')));
      var go = el('button', 'vc-go', { type: 'button', 'data-testid': 'vc-enable' }, T('vc.sheet.go'));
      go.addEventListener('click', function () { closeSheet(); on(); });
      var later = el('button', 'vc-later', { type: 'button', 'data-testid': 'vc-later' }, T('vc.sheet.later'));
      later.addEventListener('click', closeSheet);
      card.appendChild(go); card.appendChild(later);
      card.appendChild(el('p', 'vc-fine', null, T('vc.sheet.privacy')));
    }
    sh.appendChild(card);
    ['pointerdown', 'touchstart', 'mousedown'].forEach(function (t) { sh.addEventListener(t, function (e) { if (e && e.stopPropagation) e.stopPropagation(); }); });
    (C.api.root || document.body).appendChild(sh);
    C.sheet = sh;
  }
  function closeSheet() { if (C && C.sheet) { if (C.sheet.parentNode) C.sheet.parentNode.removeChild(C.sheet); C.sheet = null; } }

  var V = {
    parse: parse, plan: plan, execute: execute, label: label, namesOf: namesOf, makeTracker: makeTracker,
    flankPlan: flankPlan, flankOk: flankOk, flankScope: flankScope, FLANK_CMD: FLANK_CMD, deployCell: deployCell, viewIntent: viewIntent,
    attach: attach, detach: detach, tap: function () { tap(); }, enable: function () { on(); }, disable: function () { off(); },
    state: function () { return C ? C.state : 'detached'; }, enabled: function () { return !!(C && C.enabled); },
    // ADDENDUM 27 A4: hold-to-talk per flank; running() = a recognizer / dictation session is live; explain() = the sheet that
    // says why voice is unavailable / blocked here (the dimmed mic's tap)
    holdStart: function (lane) { return holdStart(lane); }, holdEnd: function (lane, cancel) { return holdEnd(lane, cancel); },
    holding: function () { return C && C.hold && !C.hold.released ? C.hold.lane : null; }, running: function () { return !!(C && C.running); },
    // free-form speech (js/voice-ai.js): a Claude call is out for a phrase (the mic's data-ai="thinking")
    thinking: function () { return !!(C && C.thinking > 0); },
    explain: function () { if (C) openSheet(C.state === 'denied' ? 'denied' : 'unsupported'); },
    supported: function () { return !!Ctor(null); }, debug: debug, opts: OPTS, VOCAB: VOCAB, LOCALE: LOCALE, PREF: PREF,
    _: { norm: norm, words: words, lev: lev, classify: classify, scopeUnits: scopeUnits, targetOf: targetOf, sig: sig, ctl: function () { return C; },
      sync: function () { sync(); }, onResult: function (e) { onResult(e); }, openSheet: function (k) { openSheet(k); },
      DictRec: DictRec, setDict: function (d) { DICT = d; DICT_P = null; DICT_NOLANG = false; }, setAI: function (m) { AIMOD = m || null; } }
  };
  return { voice: V };
});
