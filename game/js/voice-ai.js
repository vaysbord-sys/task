/* TIMURAJI · Battle Chess — voice-ai.js (BC.voiceAI): FREE-FORM voice orders for BASH BATTLE, understood by Claude.
 * Owner: «Не просто одну мою команду распознавать — понимай контекст: что игрок говорит, чего он хочет, и выполняй. Это может
 * быть выставление карт на поле или приказ, сказанные тысячей других способов.»
 *
 * js/voice.js (BC.voice) stays the fast path: its keyword parser runs first and a CONFIDENT, complete parse executes at once.
 * Anything else (unknown words, a fuzzy match, context words like «ещё / тоже / туда же / отмени», a long sentence) comes here:
 *
 *   route(alts, isFinal, lang, ctx, done) → 'local' | 'wait' | 'ai'   (voice.js asks before it runs a phrase)
 *   ask({ text, lang, ctx, rs, side, G }) → Promise<{ intents, say, clarify, msg, fallback, why }> — NEVER rejects:
 *       builds the prompt (the strict action schema + the live battle state + the last few orders + the utterance), calls the
 *       provider once (no retry, ever) with a timeout, validates every returned action (schema, then a dry run of BC.voice.plan
 *       whose inputs pass TR.check) and maps it onto the SAME intents the keyword parser makes, so BC.voice.execute / plan carry it
 *       out exactly like a parsed phrase. fallback: true = use the keyword result (no provider, refused, timed out, nothing valid).
 *   remember(intent, plan) — the rolling history (the last HISTORY_N utterances and what they did) for «ещё раз», «теперь центр
 *       тоже», «отмени».
 *
 * PROVIDER (pluggable): setProvider(fn) — fn(req) → Promise<the model's JSON reply>, req = { prompt, utterance, lang, context,
 * history, tier: 'quick', signal, timeoutMs }. The default provider is the claude.ai artifact capability «sample»
 * (window.claude.use('sample') → sample.json(prompt, { modelTier: 'quick', cache: false, signal })); the page must be published
 * with capabilities { dictation: {}, sample: {} }. Outside claude.ai (Telegram / a native build) give a provider that POSTs to a
 * server holding the Claude API key. SERVER CONTRACT (same JSON in / out):
 *     POST /voice-ai   { prompt, utterance, lang, context, history }  → 200 { actions: [...], say } | { actions: [], clarify }
 *     the server sends `prompt` as the single user message to a fast Claude model (temperature 0, max_tokens ~300) and returns
 *     the reply's JSON unchanged; errors → a JSON { code: 'rate_limited' | 'not_granted' | 'upstream_error' } with a 4xx / 5xx.
 * A provider rejects { code } like «sample» does: not_granted / sampling_disabled / not_declared / capability_* / unavailable switch
 * the AI off for this view (the keyword parser keeps working); rate_limited backs off (OPTS.backoffMs); anything else → keyword.
 */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  // bind({ voice, treasure, data }) pins the modules (node tests, a native shell); else BC / global.BC at call time
  var DEP = {};
  function G0() { return (typeof global !== 'undefined' && global.BC) || null; }
  function VC() { return DEP.voice || BC.voice || (G0() && G0().voice) || null; }
  function TRg() { return DEP.treasure || BC.treasure || (G0() && G0().treasure) || null; }
  function DATA() { return DEP.data || BC.data || (G0() && G0().data) || null; }
  function bind(d) { DEP = Object.assign({}, d || {}); }

  var LANES = ['L', 'C', 'R'];
  var TYPES = ['foot', 'archer', 'horse', 'grenadier', 'cannon'];
  // ADDENDUM 29 V9: merge (a group with a General), release (end holds / orders), auto (a type's reinforcements on / off)
  var CMDS = ['hold', 'attack', 'storm', 'bombard', 'retreat', 'capture', 'help', 'shift', 'push', 'occupy', 'stop', 'deploy', 'merge', 'release', 'auto'];
  var ALIAS = { cancel: 'stop', advance: 'attack', charge: 'attack', fire: 'bombard', buy: 'deploy', place: 'deploy', move: 'shift', defend: 'hold', take: 'storm',
    group: 'merge', combine: 'merge', unite: 'merge', free: 'release', unhold: 'release', toggle: 'auto', reinforce: 'auto' };
  // V9 areas: the village and the rice field (capture points: they pay gold) and the forest (hides who stands in it)
  var AREAS = { village: 1, rice: 1, forest: 1 };
  var TARGETS = ['unit', 'fort', 'castle', 'camp', 'nearest', 'zone', 'village', 'rice', 'forest'];
  var TARGETED = { attack: 1, storm: 1, bombard: 1, push: 1, hold: 1, occupy: 1, capture: 1 };
  var MIRROR = { L: 'R', C: 'C', R: 'L' };
  var HISTORY_N = 5;
  /** timings (ms): a call's timeout once the viewer has allowed Claude; the first call waits for the consent dialog; a
      rate limit backs off; at most `maxInFlight` calls at once (more → the keyword path); the hold release waits `holdWaitMs`
      for the final words of a non-confident phrase */
  var OPTS = { timeoutMs: 2500, consentMs: 25000, backoffMs: 30000, maxInFlight: 2, holdWaitMs: 700, tier: 'quick', maxWords: 5 };
  var OFF_CODES = { not_granted: 1, sampling_disabled: 1, not_declared: 1, capability_disabled: 1, capability_removed: 1, unavailable: 1, session_expired: 1 };
  var S = { provider: null, custom: false, off: false, offWhy: null, backoffUntil: 0, granted: false, inFlight: 0, history: [] };
  var debug = { calls: 0, ok: 0, fails: 0, lastMs: null, lastWhy: null, lastPrompt: '', lastReply: null, dropped: [] };
  function now() { try { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); } catch (e) { return Date.now(); } }

  /* ================================================================ provider */
  var SAMPLE_P = null;
  /** the claude.ai artifact «sample» capability (null where the page is not in a Claude viewer, or the org has no sampling) */
  function claudeProvider(req) {
    var w = typeof window !== 'undefined' ? window : null;
    if (!w || !w.claude || typeof w.claude.use !== 'function') return Promise.reject({ code: 'unavailable' });
    if (!SAMPLE_P) { try { SAMPLE_P = Promise.resolve(w.claude.use('sample')).catch(function () { return null; }); } catch (e) { SAMPLE_P = Promise.resolve(null); } }
    return SAMPLE_P.then(function (sample) {
      if (!sample || typeof sample.json !== 'function') throw { code: 'unavailable' };
      return sample.json(req.prompt, { modelTier: req.tier || 'quick', cache: false, signal: req.signal });
    });
  }
  function setProvider(fn) { S.provider = typeof fn === 'function' ? fn : null; S.custom = !!S.provider; S.off = false; S.offWhy = null; S.backoffUntil = 0; S.granted = S.custom; S.inFlight = 0; }
  function provider() { return S.provider || claudeProvider; }
  /** can a call go out now? (a custom provider, or a Claude viewer; not switched off; not backing off) */
  function active() {
    if (S.off) return false;
    if (S.backoffUntil && Date.now() < S.backoffUntil) return false;
    if (S.custom) return true;
    var w = typeof window !== 'undefined' ? window : null;
    return !!(w && w.claude && typeof w.claude.use === 'function');
  }

  /* ================================================================ routing: keyword first */
  // words that carry no order (skipped) and words that only make sense with the previous orders (→ Claude)
  var STOP = { ru: ['пожалуйста', 'давай', 'давайте', 'ребята', 'парни', 'братцы', 'быстро', 'быстрее', 'быстрей', 'срочно', 'немедленно', 'живо', 'мои', 'мой', 'моя', 'мою', 'эй', 'так', 'ну', 'все', 'это', 'теперь', 'сейчас', 'пусть'],
    en: ['the', 'please', 'now', 'quick', 'quickly', 'guys', 'my', 'and', 'our', 'hey', 'all', 'go', 'get', 'lets', 'let'] };
  var CONTEXT = ['еще', 'ещё', 'снова', 'опять', 'тоже', 'также', 'туда', 'там', 'тех', 'этих', 'тем', 'им', 'их', 'они', 'его', 'ее', 'её', 'повтори', 'повтор',
    'отмени', 'отменить', 'верни', 'вместо', 'наоборот', 'again', 'cancel', 'too', 'also', 'same', 'there', 'them', 'those', 'these', 'they', 'it', 'that', 'undo', 'repeat', 'instead', 'more'];
  /** how sure is the keyword parse of text? { known, unknown, fuzzy, context, n } over its words */
  function wordStats(text, lang, ctx) {
    var V = VC(), st = { known: 0, unknown: 0, fuzzy: 0, context: false, n: 0 };
    if (!V || !V._) return st;
    var ws = V._.words(V._.norm(text)), stop = (STOP[lang] || []).concat(STOP.en, STOP.ru);
    ws.forEach(function (x) {
      st.n++;
      if (CONTEXT.indexOf(x.w) >= 0) { st.context = true; return; }
      if (stop.indexOf(x.w) >= 0) return;
      var c = V._.classify(x.w, lang || 'en', ctx && ctx.names);
      if (!c) { if (x.w.length >= 3) st.unknown++; return; }
      if (c.fz) st.fuzzy++; else st.known++;
    });
    return st;
  }
  /** a keyword parse is confident when every word is understood (or one stray word in a short phrase), none only by a fuzzy
      match, and nothing refers to the previous orders («ещё», «тоже», «отмени» with a history) */
  function confident(text, intents, lang, ctx) {
    if (!intents || !intents.length) return false;
    var st = wordStats(text, lang, ctx);
    if (st.context && (S.history.length || !/отмен|cancel/.test(String(text).toLowerCase()))) return false;
    if (st.fuzzy) return false;
    return st.unknown === 0 || (st.unknown === 1 && st.n <= OPTS.maxWords);
  }
  /** route(alts, isFinal, lang, ctx, done) → 'local' (the keyword path, as before), 'wait' (an unsure interim: wait for the final
      words), 'ai' (an unsure final: ask Claude). done = what the keyword path already ran for this phrase (it stays local) */
  function route(alts, isFinal, lang, ctx, done) {
    if (!active()) return 'local';
    if (done && Object.keys(done).length) return 'local';
    var V = VC(); if (!V) return 'local';
    var list = null, txt = (alts && alts[0]) || '';
    for (var a = 0; a < (alts || []).length; a++) { list = V.parse(alts[a], lang, ctx); if (list && list.length) { txt = alts[a]; break; } }
    if (confident(txt, list, lang, ctx)) return 'local';
    if (!String(txt).trim()) return 'local';
    return isFinal ? 'ai' : 'wait';
  }

  /* ================================================================ the battle as the player sees it */
  function viewLane(l, side) { var V = VC(); return side === 'p2' && (!V || !V.opts || V.opts.mirrorP2 !== false) ? MIRROR[l] || l : l; }
  function laneOfX(x) { var G = TRg(); return G && G.laneOf ? G.laneOf(x) : (x < 200 ? 'L' : x > 400 ? 'R' : 'C'); }
  function num(v) { return typeof v === 'number' && isFinite(v) ? Math.round(v * 10) / 10 : undefined; }
  function who(owner, side) { return owner === side ? 'me' : owner === 'npc' || owner == null ? 'neutral' : 'foe'; }
  /** hp / max / down of any structure (a fort, a tower, the Ставка, a camp) — read defensively: the engine is changing */
  function hpOf(o) {
    var r = {};
    if (!o || typeof o !== 'object') return r;
    if (num(o.hp) != null) r.hp = num(o.hp);
    var mx = num(o.hpMax != null ? o.hpMax : o.maxHp != null ? o.maxHp : o.max);
    if (mx != null) r.max = mx;
    if (o.rubble || o.destroyed || o.fallen || o.dead || o.down) r.down = true;
    return r;
  }
  function structList(v, side) {
    var out = [];
    var one = function (o, key) {
      if (!o || typeof o !== 'object') return;
      var e = hpOf(o), sd = o.side || o.owner || (key === 'p1' || key === 'p2' ? key : null);
      if (sd) e.of = who(sd, side);
      if (num(o.x) != null) e.lane = viewLane(laneOfX(o.x), side);
      else if (o.lane && LANES.indexOf(o.lane) >= 0) e.lane = viewLane(o.lane, side);
      if (o.id != null) e.id = String(o.id);
      out.push(e);
    };
    if (Array.isArray(v)) v.forEach(function (o) { one(o); });
    else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) {
      var o = v[k];
      if (Array.isArray(o)) o.forEach(function (x) { one(Object.assign({ side: k }, x)); });
      else one(o, k);
    });
    return out;
  }
  function blankLanes() { return { L: {}, C: {}, R: {} }; }
  /** context(rs, side, ctx) → the compact battle state sent with every call (lanes from the player's view) */
  function context(rs, side, ctx) {
    ctx = ctx || {};
    var G = TRg(), D = DATA(), X = D && D.TREASURE_V8, V = VC(), out = {};
    if (!rs) return out;
    var foe = side === 'p1' ? 'p2' : 'p1';
    out.phase = rs.phase === 'deploy' ? 'deploy' : rs.over ? 'over' : 'live';
    if (num(rs.t) != null && G && G.TIME && G.TIME.clockMs) out.clockLeftS = Math.max(0, Math.round((G.TIME.clockMs - rs.t) / 1000));
    if (rs.overtime) out.overtime = true;
    var v9 = false;
    try { v9 = !!(G && typeof G.v9on === 'function' && G.v9on(rs)); } catch (e) { v9 = false; }
    if (v9) {
      // ADDENDUM 29 V9 (the hybrid economy): no cards to buy — elixir (below) auto-spawns the regulars, gold (locations, kills)
      // the specials and extras; the reinforcement toggles per type (on / off), the spawn points, the areas, groups
      out.v9 = true;
      try {
        var R = rs.res && rs.res[side]; if (R) { out.res = {}; Object.keys(R).forEach(function (k) { out.res[k] = Math.floor(num(R[k]) || 0); }); }
        if (typeof G.income === 'function') { var inc = G.income(rs, side); out.income = {}; Object.keys(inc).forEach(function (k) { out.income[k] = Math.round(inc[k] * 100) / 100; }); }
        if (typeof G.nextSpawn === 'function') { var ns = G.nextSpawn(rs, side); out.costs = {}; Object.keys(ns).forEach(function (t) { if (TYPES.indexOf(t) >= 0) out.costs[t] = ns[t].cost + ' ' + ns[t].res; }); }
        if (rs.spawnAuto && rs.spawnAuto[side]) { out.auto = {}; TYPES.forEach(function (t) { if (rs.spawnAuto[side][t] != null) out.auto[t] = !!rs.spawnAuto[side][t]; }); }
        if (rs.spawn && rs.spawn[side]) { out.spawnAt = {}; Object.keys(rs.spawn[side]).forEach(function (t) { var p = rs.spawn[side][t]; if (p && p.x != null) out.spawnAt[t] = viewLane(laneOfX(p.x), side); }); }
        var fc = typeof G.forestCount === 'function' ? G.forestCount(rs, side) : {};
        if (Array.isArray(rs.areas)) out.areas = rs.areas.map(function (a) {
          var e = { kind: a.kind, half: a.side === side ? 'ours' : 'enemy', owner: a.kind === 'forest' ? null : who(a.owner, side) };
          if (a.kind === 'forest') e.mineIn = fc[a.id] || 0;
          return e;
        });
        if (typeof G.groupInfo === 'function') { var gi = G.groupInfo(rs, side); if (gi.length) out.groups = gi.map(function (g) { return { type: g.type || g.kind, n: (g.ids || []).length }; }); }
      } catch (e) { /* V9 state */ }
    }
    if (rs.elixir && num(rs.elixir[side]) != null) out.elixir = num(rs.elixir[side]);
    if (X && X.ELIXIR && X.ELIXIR.cap) out.elixirCap = X.ELIXIR.cap;
    // the cards: elixir price, figures per card, why not now
    try {
      if (!v9 && G && typeof G.shop === 'function') {
        out.cards = {};
        G.shop(rs, side).forEach(function (r) {
          if (TYPES.indexOf(r.unit) < 0) return;
          var c = { cost: r.priceElixir != null ? r.priceElixir : r.price };
          if (r.n > 1) c.n = r.n;
          var why = r.whyElixir !== undefined ? r.whyElixir : r.why;
          if (why) c.no = why;
          out.cards[r.unit] = c;
        });
      }
    } catch (e) { /* no shop */ }
    if (X && X.CAPS) { out.caps = {}; if (X.CAPS.units != null) out.caps.units = X.CAPS.units; if (X.CAPS.type) out.caps.type = X.CAPS.type; if (X.CAPS.cannons != null) out.caps.cannons = X.CAPS.cannons; }
    var units = rs.units || [], onField = function (u) { return u.hp > 0 && u.placed !== false && u.x != null; };
    if (rs.phase === 'deploy') {
      out.hand = {};
      units.forEach(function (u) { if (u.side === side && u.placed === false && TYPES.indexOf(u.type) >= 0) out.hand[u.type] = (out.hand[u.type] || 0) + 1; });
    }
    out.mine = blankLanes(); out.foe = blankLanes();
    units.forEach(function (u) {
      if (!onField(u) || TYPES.indexOf(u.type) < 0) return;
      // V9: an enemy hidden in a forest is not in the state (the player cannot see it either)
      if (v9 && u.side === foe && G && typeof G.visible === 'function') { try { if (!G.visible(rs, side, u)) return; } catch (e) { /* fog */ } }
      var L = viewLane(laneOfX(u.x), side), box = u.side === side ? out.mine : u.side === foe ? out.foe : null;
      if (box) box[L][u.type] = (box[L][u.type] || 0) + 1;
    });
    if (rs.flank && rs.flank[side]) { out.flankCmd = {}; LANES.forEach(function (l) { var f = rs.flank[side][l]; if (f && f.cmd) out.flankCmd[viewLane(l, side)] = f.cmd; }); }
    if (Array.isArray(rs.islands)) out.forts = rs.islands.map(function (i) {
      var e = Object.assign({ lane: viewLane(laneOfX(i.x), side), owner: who(i.owner, side) }, hpOf(i));
      if (i.id === 'big' || i.size === 'big') e.castle = true;
      // owner pass: FORTS.wear — the battles fought at a fort wear it down (rubble at wearMax: no capture, no points)
      if (num(i.wearMax) && num(i.wear) != null) { e.wear = num(i.wear); e.wearMax = num(i.wearMax); }
      return e;
    });
    var st = [];
    ['towers', 'tower', 'stavka', 'stavkas', 'hq', 'bases', 'camps'].forEach(function (k) {
      if (rs[k]) structList(rs[k], side).forEach(function (e) { e.kind = k; st.push(e); });
    });
    // ADDENDUM 27 STAGE B: the engine keeps them in rs.structs = { p1: { hq, L, R }, p2: … } (kind 'hq' = the Ставка / 'tower')
    if (rs.structs && typeof rs.structs === 'object') ['p1', 'p2'].forEach(function (sd) {
      var c = rs.structs[sd]; if (!c) return;
      ['hq', 'L', 'R'].forEach(function (k) {
        var o = c[k]; if (!o) return;
        structList([Object.assign({ side: sd }, o)], side).forEach(function (e) { e.kind = o.kind === 'hq' ? 'stavka' : 'tower'; st.push(e); });
      });
    });
    if (st.length) out.structures = st;
    // the own heroes by name (the player may call one: «Хаттори, помоги центру»)
    try {
      var lang = ctx.lang === 'ru' ? 'ru' : 'en', nm = V ? V.namesOf(rs, side) : [];
      if (nm.length) out.heroes = nm.map(function (n) {
        var u = G && G.unit ? G.unit(rs, n.id) : null;
        return [n.id, (n.name && (n.name[lang] || n.name.en)) || n.id, u ? u.type : '', u && u.x != null ? viewLane(laneOfX(u.x), side) : ''];
      });
    } catch (e) { /* no names */ }
    if (ctx.lane && LANES.indexOf(ctx.lane) >= 0) out.heldFlank = ctx.lane;
    return out;
  }

  /* ================================================================ the prompt */
  var SCHEMA = [
    'ACTIONS (one JSON object each; leave out the fields you do not need):',
    '  {"cmd":"hold"}      stand and hold the line (with a target fort/castle/zone: go there and hold it)',
    '  {"cmd":"attack"}    charge the nearest enemies, or the target',
    '  {"cmd":"storm"}     assault a fort or the castle (target), default the castle',
    '  {"cmd":"bombard"}   archers and cannons fire (at the target, else the best shot)',
    '  {"cmd":"retreat"}   fall back to our own rows',
    '  {"cmd":"capture"}   take and hold the lane\'s own fort',
    '  {"cmd":"help","to":"C"}   move to support another flank ("to" left out = the flank in most trouble)',
    '  {"cmd":"shift","to":"R"}  the troops move over to lane "to" (required)',
    '  {"cmd":"push"}      go on past the forts towards the enemy base',
    '  {"cmd":"stop"}      cancel their current orders (back to automatic)',
    '  {"cmd":"deploy","type":"archer","count":2,"to":"L"}  new figures onto the field ("type" required; count 1-5; deploy phase: from the hand, battle: elixir cards)',
    'ONLY WHEN STATE.v9 (automatic reinforcements: elixir pays the regulars, gold the specials; there is NO buying):',
    '  {"cmd":"deploy","type":"horse","to":"R"}  deploy phase: drop that whole group there; battle: move where its reinforcements appear',
    '  {"cmd":"auto","type":"grenadier","on":false}  pause ("on":false) or resume ("on":true) a type\'s reinforcements (no type = all)',
    '  {"cmd":"merge","types":["archer","foot"]}  merge those troops into one group with a General ("types" or "type"/"lane")',
    '  {"cmd":"release"}   end their holds and orders (back to automatic)',
    '  {"cmd":"hold"|"occupy","target":"village"|"rice"|"forest","foe":true}  run into that area and hold it ("foe": the enemy\'s',
    '      one, "own": ours; village / rice field pay gold, forest = an ambush); «захвати деревню» = occupy village',
    'FIELDS: "lane": whose troops, "L"|"C"|"R"|"all" (left out = all, or the held flank); "type": only own troops of that kind;',
    '  "hero": one own unit id from heroes; "target": "unit"|"fort"|"castle"|"camp"|"nearest"|"zone"; "tType": the enemy unit type',
    '  (target unit); "tLane": "L"|"C"|"R" (target unit / fort / zone); "own": true (zone = our own zone, else the enemy\'s).',
    '  "types": a list of own troop types (merge only); "on": true|false (auto only).',
    'TYPES: foot = spearmen / копейщики / пехота; archer = лучники / стрелки; horse = всадники / конница / кавалерия / cavalry / riders;',
    '  grenadier = гренадеры; cannon = пушки / артиллерия / guns. castle = the big centre fort; camp = the enemy General\'s camp / Ставка.'
  ].join('\n');
  var RULES = [
    'RULES: lanes are as the PLAYER sees the screen (left = screen left; our side is at the bottom). Understand ANY phrasing, slang,',
    'indirect wish or several orders at once and map it onto these actions only. Use HISTORY: «ещё / ещё раз / again» repeats the last',
    'action (new words change it: «ещё двоих» = count 2), «тоже / too» gives the last action to a new scope, «туда же» = the same lane,',
    '«отмени / cancel» = stop for the troops of the last action. Respect elixir, card costs and caps for deploy (STATE.v9: no costs,',
    'never a count; «выключи / включи X» = auto); in the deploy phase',
    'only deploy works; "count" is figures, not cards. Prefer acting over asking; clarify only when nothing sensible fits. Words that are',
    'not an order to the army (chatter, talk to someone else) → {"actions":[]}. No other fields, no prose.'
  ].join('\n');
  function compact(o) { try { return JSON.stringify(o); } catch (e) { return '{}'; } }
  function historyLines() {
    if (!S.history.length) return '(none)';
    return S.history.map(function (h) { return '"' + h.said + '" -> ' + compact(h.actions); }).join('\n');
  }
  /** prompt(text, lang, rs, side, ctx) → the whole input of one call (memoryless: instructions + data + output format) */
  function prompt(text, lang, rs, side, ctx) {
    ctx = Object.assign({ lang: lang }, ctx || {});
    var L = lang === 'ru' ? 'Russian' : 'English', st = context(rs, side, ctx);
    var held = st.heldFlank ? 'HELD FLANK: ' + st.heldFlank + ' (the player holds this flank\'s button: orders naming no troops are for it)\n' : '';
    return [
      'You turn a spoken order of the player of BASH BATTLE (a real-time battle on 3 vertical lanes) into game actions.',
      SCHEMA, RULES,
      'REPLY with ONLY one JSON object: {"actions":[...],"say":"a short confirmation in ' + L + ', at most 6 words"}',
      '  or, only when truly ambiguous: {"actions":[],"clarify":"a short question in ' + L + '"}',
      'EXAMPLE: «пусть лучники справа прикроют центр» -> {"actions":[{"cmd":"help","lane":"R","type":"archer","to":"C"}],"say":"Лучники справа прикрывают центр"}',
      'STATE: ' + compact(st),
      'HISTORY (oldest first):\n' + historyLines(),
      held + 'PLAYER SAID (' + L + '): "' + String(text || '').replace(/"/g, '\'').slice(0, 300) + '"'
    ].join('\n');
  }

  /* ================================================================ validation: action → intent */
  function laneOk(l) { return LANES.indexOf(l) >= 0; }
  /** toIntent(action, info) → an intent of the keyword parser's shape (player's view) or { bad: reason } */
  function toIntent(a, info) {
    info = info || {};
    if (!a || typeof a !== 'object' || Array.isArray(a)) return { bad: 'shape' };
    var cmd = String(a.cmd || a.action || a['do'] || '').toLowerCase().trim();
    cmd = ALIAS[cmd] || cmd;
    if (CMDS.indexOf(cmd) < 0) return { bad: 'cmd' };
    var lane = a.lane == null || a.lane === '' ? null : String(a.lane).toUpperCase() === 'ALL' ? 'all' : String(a.lane).toUpperCase();
    if (lane && lane !== 'all' && !laneOk(lane)) return { bad: 'lane' };
    var type = a.type == null || a.type === '' ? null : String(a.type).toLowerCase();
    if (type && TYPES.indexOf(type) < 0) return { bad: 'type' };
    var to = a.to == null || a.to === '' ? null : String(a.to).toUpperCase();
    if (to && !laneOk(to)) return { bad: 'to' };
    var hero = a.hero == null || a.hero === '' ? null : String(a.hero);
    if (hero && (info.heroes || []).indexOf(hero) < 0) return { bad: 'hero' };
    var held = laneOk(info.held) ? info.held : null;
    if (cmd === 'auto') {
      var on = a.on === false || a.on === 'false' || a.on === 0 ? false : a.on == null && /off|pause|stop/.test(String(a.state || a.mode || '')) ? false : true;
      return type ? { cmd: 'auto', on: on, scope: { type: type } } : { cmd: 'auto', on: on, scope: { all: true } };
    }
    if (cmd === 'deploy') {
      if (!type) return { bad: 'type' };
      var n = Math.round(+a.count || 1); n = Math.max(1, Math.min(5, n || 1));
      var dl = to || (laneOk(lane) ? lane : null) || held || 'C';
      return { cmd: 'deploy', scope: { type: type }, target: { kind: 'lane', lane: dl }, count: n };
    }
    var sc = {};
    if (hero) sc.ids = [hero];
    else {
      if (laneOk(lane)) sc.lane = lane;
      else if (!lane && held) sc.lane = held;
      if (type) sc.type = type;
      if (lane === 'all' || (!sc.lane && !type)) sc.all = true;
    }
    if (cmd === 'merge' && Array.isArray(a.types)) {
      var tys = [];
      for (var ti = 0; ti < a.types.length; ti++) { var ty = String(a.types[ti] || '').toLowerCase(); if (TYPES.indexOf(ty) < 0) return { bad: 'type' }; if (tys.indexOf(ty) < 0) tys.push(ty); }
      if (tys.length === 1) { sc.type = tys[0]; delete sc.all; } else if (tys.length > 1) { sc.types = tys; delete sc.type; delete sc.all; }
    }
    var it = { cmd: cmd, scope: sc };
    if (cmd === 'merge' || cmd === 'release') return it;
    if (cmd === 'shift') { if (!to) return { bad: 'to' }; it.target = { kind: 'lane', lane: to }; }
    else if (cmd === 'help') {
      if (to) it.target = { kind: 'lane', lane: to };
      // «пошли конницу на помощь центру» (troops from several lanes, or the held lane itself): they move over to that lane
      if (to && !(sc.lane && sc.lane !== to)) it.cmd = 'shift';
    }
    else if (a.target != null && a.target !== '' && TARGETED[cmd]) {
      var tk = String(a.target).toLowerCase(), tl = a.tLane == null || a.tLane === '' ? null : String(a.tLane).toUpperCase();
      if (TARGETS.indexOf(tk) < 0) return { bad: 'target' };
      if (tl && !laneOk(tl)) return { bad: 'tLane' };
      var t = { kind: tk };
      if (tk === 'unit') { var tt = String(a.tType || '').toLowerCase(); if (TYPES.indexOf(tt) < 0) return { bad: 'tType' }; t.type = tt; }
      if (tl && (tk === 'unit' || tk === 'fort' || tk === 'zone')) t.lane = tl;
      if (tk === 'zone' && a.own === true) t.own = true;
      if (AREAS[tk]) { if (a.foe === true || a.own === false) t.foe = true; else if (a.own === true) t.own = true; if (cmd === 'storm' || cmd === 'capture' || cmd === 'attack') it.cmd = 'occupy'; }
      it.target = t;
    }
    // «захватить форт» = occupy with no place (the flank's capture); capture AT a fort / zone = occupy that place
    if (cmd === 'capture') it.cmd = 'occupy';
    return it;
  }
  /** validate(reply, rs, side, G, info) → { intents, dropped: [{ action, why }], say, clarify, msg }: every action must pass the
      schema AND a dry run of BC.voice.plan whose engine inputs TR.check accepts (an action nobody can carry out is dropped; a
      refused deploy keeps the cards' reason in msg) */
  function validate(reply, rs, side, G, info) {
    var V = VC(), out = { intents: [], dropped: [], say: '', clarify: '', msg: null };
    G = G || TRg();
    if (!reply || typeof reply !== 'object') { out.dropped.push({ action: reply, why: 'reply' }); return out; }
    var acts = Array.isArray(reply) ? reply : Array.isArray(reply.actions) ? reply.actions : reply.cmd ? [reply] : [];
    if (typeof reply.say === 'string') out.say = reply.say.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (typeof reply.clarify === 'string') out.clarify = reply.clarify.replace(/\s+/g, ' ').trim().slice(0, 120);
    acts.slice(0, 6).forEach(function (a) {
      var it = toIntent(a, info);
      if (it.bad) { out.dropped.push({ action: a, why: it.bad }); return; }
      var p = null;
      try { p = V && rs && G ? V.plan(rs, side, it, G) : null; } catch (e) { p = null; }
      var ok = !!(p && p.inputs && p.inputs.length);
      if (ok) {
        // the first input must pass the engine's own check on the live state (plan checks the rest on its clone)
        try { ok = G.check(rs, Object.assign({ side: side }, p.inputs[0])) == null; } catch (e) { ok = false; }
      }
      if (!ok) { out.dropped.push({ action: a, why: (p && p.why) || 'check' }); if (p && p.msg && !out.msg) out.msg = p.msg; return; }
      out.intents.push(it);
    });
    if (out.intents.length) out.clarify = '';
    debug.dropped = out.dropped;
    return out;
  }

  /* ================================================================ the call */
  function fail(why, extra) { return Object.assign({ intents: [], say: '', clarify: '', msg: null, fallback: true, why: why }, extra || {}); }
  /** ask({ text, lang, ctx, rs, side, G }) → Promise of the result (never rejects; one provider call at most) */
  function ask(o) {
    o = o || {};
    if (!active()) return Promise.resolve(fail(S.off ? 'off' : 'backoff'));
    if (S.inFlight >= OPTS.maxInFlight) return Promise.resolve(fail('busy'));
    var side = o.side || 'p1', lang = o.lang === 'ru' ? 'ru' : 'en', ctx = o.ctx || {}, rs = o.rs;
    var pr = prompt(o.text, lang, rs, side, ctx);
    var info = { held: ctx.lane, heroes: [] };
    try { info.heroes = (VC() ? VC().namesOf(rs, side) : []).map(function (n) { return n.id; }); } catch (e) { /* none */ }
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var ms = S.granted ? OPTS.timeoutMs : OPTS.consentMs, t0 = now(), timer = null, settled = false;
    debug.calls++; debug.lastPrompt = pr; S.inFlight++;
    var req = { prompt: pr, utterance: String(o.text || ''), lang: lang, context: context(rs, side, Object.assign({ lang: lang }, ctx)), history: S.history.slice(),
      tier: OPTS.tier, signal: ctl ? ctl.signal : undefined, timeoutMs: ms };
    return new Promise(function (resolve) {
      var done = function (r) {
        if (settled) return; settled = true;
        clearTimeout(timer); S.inFlight = Math.max(0, S.inFlight - 1);
        debug.lastMs = Math.round(now() - t0); debug.lastWhy = r.why || null;
        if (r.fallback) debug.fails++; else debug.ok++;
        resolve(r);
      };
      timer = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) { /* aborted */ } done(fail('timeout')); }, ms);
      var p;
      try { p = Promise.resolve(provider()(req)); } catch (e) { p = Promise.reject(e); }
      p.then(function (reply) {
        if (settled) return;
        if (reply == null) { S.off = true; S.offWhy = 'unavailable'; done(fail('unavailable')); return; }
        S.granted = true;
        debug.lastReply = reply;
        var rsNow = o.rsNow ? o.rsNow() : rs;    // the battle moved on while Claude thought: validate on the state of now
        var v = validate(reply, rsNow, side, o.G, info);
        if (!v.intents.length && !v.clarify) { done(fail(v.dropped.length ? 'invalid' : 'empty', { msg: v.msg, say: v.say })); return; }
        var said = String(o.text || '');
        v.intents.forEach(function (it) { it.words = said; it.ai = true; });
        done({ intents: v.intents, say: v.say, clarify: v.clarify, msg: v.msg, fallback: false, why: null, dropped: v.dropped });
      }, function (err) {
        if (settled) return;
        var code = (err && err.code) || 'upstream_error';
        if (OFF_CODES[code]) { S.off = true; S.offWhy = code; }
        else if (code === 'rate_limited') S.backoffUntil = Date.now() + OPTS.backoffMs;
        done(fail(code));
      });
    });
  }

  /* ================================================================ history */
  /** compact form of an intent for the history / the prompt (the schema's own fields) */
  function actionOf(it) {
    if (!it) return null;
    var sc = it.scope || {}, a = { cmd: it.cmd === 'occupy' && !it.target ? 'capture' : it.cmd };
    if (it.cmd === 'deploy') { a.type = sc.type; if (it.count > 1) a.count = it.count; if (it.target && it.target.lane) a.to = it.target.lane; return a; }
    if (it.cmd === 'auto') { if (sc.type) a.type = sc.type; a.on = it.on !== false; return a; }
    if (sc.types && sc.types.length) a.types = sc.types.slice();
    if (sc.ids && sc.ids.length) a.hero = sc.ids[0];
    if (sc.lane) a.lane = sc.lane; else if (sc.all) a.lane = 'all';
    if (sc.type) a.type = sc.type;
    var t = it.target;
    if (t) {
      if (t.kind === 'lane') a.to = t.lane;
      else { a.target = t.kind; if (t.type) a.tType = t.type; if (t.lane) a.tLane = t.lane; if (t.own) a.own = true; if (t.foe) a.foe = true; }
    }
    return a;
  }
  /** remember(intent, plan): an executed order joins the rolling history (the same utterance's orders share one entry) */
  function remember(it, p) {
    if (!it || (p && p.inputs && !p.inputs.length)) return;
    var said = String(it.words || '').trim() || '?', last = S.history[S.history.length - 1], a = actionOf(it);
    if (last && last.said === said && now() - last.at < 4000) { if (last.actions.length < 6) last.actions.push(a); last.at = now(); return; }
    S.history.push({ said: said.slice(0, 120), actions: [a], at: now() });
    while (S.history.length > HISTORY_N) S.history.shift();
  }
  function reset() { S.history = []; S.backoffUntil = 0; S.inFlight = 0; }

  var A = {
    route: route, ask: ask, prompt: prompt, context: context, validate: validate, toIntent: toIntent, confident: confident, wordStats: wordStats,
    remember: remember, history: function () { return S.history.slice(); }, reset: reset, actionOf: actionOf,
    setProvider: setProvider, provider: provider, active: active, bind: bind,
    state: function () { return { off: S.off, offWhy: S.offWhy, backoff: S.backoffUntil > Date.now(), granted: S.granted, inFlight: S.inFlight, custom: S.custom }; },
    opts: OPTS, debug: debug, CMDS: CMDS, TYPES: TYPES, HISTORY_N: HISTORY_N
  };
  return { voiceAI: A };
});
