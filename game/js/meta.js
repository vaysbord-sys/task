/* TIMURAJI · Battle Chess — meta.js (BC.meta)
 * V6 meta-progression for the Games hub and the Barracks (docs/V6-hub.md §4–§6): profile (gold, xp, level),
 * hero-card collection, Battle Deck, daily shop, buy / sell / upgrade, per-hero chronicles and match rewards.
 *
 * Pure and Node-testable: every operation takes a state and returns { ok, state, err?, … } with a NEW state (the input is
 * never mutated). Persistence is the only side effect: load()/save() use localStorage 'bc1.meta' behind try/catch with an
 * in-memory fallback (private mode, sandboxed iframes), and every stored blob goes through migrate().
 *
 * FAIRNESS (owner decision, revisitable — docs/V6-hub.md §5.3): hero levels never touch combat. Dice, odds, HP, MOD and the
 * AI stay identical whatever the collection; levels only unlock frames, the hero's title, the super's showcase and alt art.
 * Needs BC.roster (js/data-roster.js) loaded first. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./data-roster.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* missing file */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function RO() { return BC.roster; }

  var KEY = 'bc1.meta';
  var SCHEMA = 1;

  // ------------------------------------------------------------------ economy (docs/V6-hub.md §4 — every number lives here)
  var ECON = {
    startGold: 500,
    price: { common: 40, rare: 100, epic: 250, legendary: 600 },          // gold per copy in the shop
    sellRate: 0.4,                                                          // sell = 40% of the buy price, rounded down
    offerCopies: { common: 3, rare: 2, epic: 1, legendary: 1 },             // one daily offer = this many copies
    offerPlan: ['common', 'common', 'rare', 'rare', 'epic', 'legendary'],   // the 6 daily slots (locked rarities step down)
    shopRarityLevel: { common: 1, rare: 1, epic: 3, legendary: 5 },         // player level that opens each rarity in the shop
    upgradeCopies: [2, 4, 10, 20],                                          // spare copies to go L1→2, 2→3, 3→4, 4→5
    upgradeGold: [40, 120, 300, 800],                                       // gold for the same steps …
    upgradeGoldMult: { common: 1, rare: 1.5, epic: 2, legendary: 3 },       // … times the rarity multiplier
    maxHeroLevel: 5,
    altLevel: 5,                                                            // a hero at this level puts its alt art in the shop
    reward: { win: 100, draw: 40, loss: 20, perCapture: 10, captureCap: 10 },   // gold per match
    xp: { win: 50, draw: 25, loss: 15, perCapture: 5, captureCap: 10 },         // xp per match
    difficulty: { easy: 1, normal: 1.25, hard: 1.5 },                       // multiplies the result part (not captures)
    xpBase: 100, xpStep: 50, maxLevel: 30,                                  // xp to go L→L+1 = xpBase + xpStep·(L−1)
    battlesKept: 10
  };
  /** what each hero level unlocks — cosmetic only (FAIRNESS above) */
  var PERKS = [
    { level: 1, frame: 'plain' },
    { level: 2, frame: 'bronze' },
    { level: 3, frame: 'silver', title: true },
    { level: 4, frame: 'silver', title: true, super: true },
    { level: 5, frame: 'gold', title: true, super: true, alt: true }
  ];
  var ROLES = ['K', 'Q', 'R', 'B', 'N', 'P'];

  // ------------------------------------------------------------------ helpers
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function int0(v) { return Math.max(0, Math.floor(num(v, 0))); }
  function hashStr(s) {
    var h = 2166136261 >>> 0; s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** 'YYYY-MM-DD' in local time */
  function today(now) {
    var d = now instanceof Date ? now : new Date(now == null ? Date.now() : now);
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function ok(state, extra) { return Object.assign({ ok: true, state: state }, extra || {}); }
  function fail(state, err) { return { ok: false, state: state, err: err }; }

  // ------------------------------------------------------------------ levels
  function xpToNext(level) { return ECON.xpBase + ECON.xpStep * (level - 1); }
  /** total xp → { level, into, need, pct } */
  function levelInfo(xp) {
    xp = int0(xp);
    var L = 1, left = xp;
    while (L < ECON.maxLevel && left >= xpToNext(L)) { left -= xpToNext(L); L++; }
    var need = L >= ECON.maxLevel ? 0 : xpToNext(L);
    return { level: L, into: left, need: need, pct: need ? left / need : 1 };
  }
  function shopRarities(level) {
    return RO().RARITIES.filter(function (r) { return level >= ECON.shopRarityLevel[r]; });
  }
  function armyOpen(level, armyId) { var a = RO().army(armyId); return !!a && level >= a.unlockLevel; }
  function armyAvailable(level, armyId) { var a = RO().army(armyId); return !!a && a.playable && level >= a.unlockLevel; }
  /** what reaching `level` opens (for the level-up toast) */
  function unlocksAt(level) {
    var out = [];
    RO().RARITIES.forEach(function (r) { if (ECON.shopRarityLevel[r] === level && level > 1) out.push({ kind: 'rarity', id: r }); });
    RO().ARMIES.forEach(function (a) { if (a.unlockLevel === level && level > 1) out.push({ kind: 'army', id: a.id, playable: a.playable }); });
    return out;
  }
  function perks(level) {
    var p = PERKS[0];
    PERKS.forEach(function (x) { if (level >= x.level) p = x; });
    return p;
  }

  // ------------------------------------------------------------------ prices
  function buyPrice(cardId) { var c = RO().card(cardId); return c ? ECON.price[c.rarity] : 0; }
  function sellPrice(cardId) { return Math.floor(buyPrice(cardId) * ECON.sellRate); }
  /** {copies, gold} for the next upgrade of a card at `level`, or null at max */
  function upgradeCost(cardId, level) {
    var c = RO().card(cardId);
    if (!c || level >= ECON.maxHeroLevel) return null;
    return { copies: ECON.upgradeCopies[level - 1], gold: Math.round(ECON.upgradeGold[level - 1] * ECON.upgradeGoldMult[c.rarity]) };
  }

  // ------------------------------------------------------------------ state
  function emptyChron() { return { matches: 0, wins: 0, captures: 0, deaths: 0, supers: 0, best: 0, moment: null, battles: [] }; }
  function fresh() {
    var st = { v: SCHEMA, profile: { gold: ECON.startGold, xp: 0, level: 1 }, collection: {}, deck: {}, chronicle: {},
      shop: null, stats: { matches: 0, wins: 0, draws: 0, losses: 0, byGame: {} } };
    RO().playableArmies().forEach(function (a) {
      RO().baseCards(a).forEach(function (c) { st.collection[c.id] = { count: 0, level: 1 }; });
    });
    RO().baseCards(RO().playableArmies()[0]).forEach(function (c) { st.deck[c.role] = c.id; });
    return st;
  }
  function owned(st, cardId) { return !!(st && st.collection && st.collection[cardId]); }
  function heroLevel(st, cardId) { return owned(st, cardId) ? st.collection[cardId].level : 0; }
  function chronicle(st, cardId) { return (st.chronicle && st.chronicle[cardId]) || emptyChron(); }
  function deckCards(st) { return ROLES.map(function (r) { return st.deck[r] ? RO().card(st.deck[r]) : null; }); }

  /** a card id from any save in its current form (heroes replaced in a later roster map to their successor) */
  function cid(id) { var R = RO(); return R && R.canon ? R.canon(id) : id; }

  /** normalise any stored blob to the current schema (never throws) */
  function migrate(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fresh();
    var src = clone(raw), v = num(src.v, 0);
    if (v < 1) {
      /* v0 (pre-release prototype): { gold, xp, cards:{id: copies}, deck:[id…] } → v1 */
      var v1 = { v: 1, profile: { gold: num(src.gold, ECON.startGold), xp: num(src.xp, 0) }, collection: {}, deck: {}, chronicle: {}, stats: src.stats };
      var cardsIn = src.cards || src.collection || {};
      Object.keys(cardsIn).forEach(function (id) {
        var e = cardsIn[id];
        if (typeof e === 'number') v1.collection[cid(id)] = { count: Math.max(0, e - 1), level: 1 };
        else if (e && typeof e === 'object') v1.collection[cid(id)] = { count: e.count, level: e.level };
      });
      (Array.isArray(src.deck) ? src.deck : []).forEach(function (id) { var c = RO().card(cid(id)); if (c) v1.deck[c.role] = c.id; });
      src = v1;
    }
    /* v1 normalisation (also defends against hand-edited / partial blobs and future versions) */
    var st = fresh(), starter = st.collection;
    var prof = src.profile || {};
    st.profile.gold = int0(prof.gold != null ? prof.gold : ECON.startGold);
    st.profile.xp = int0(prof.xp);
    st.profile.level = levelInfo(st.profile.xp).level;
    var col = {};
    Object.keys(src.collection || {}).forEach(function (id) {
      var e = src.collection[id], nid = cid(id); if (!RO().card(nid) || !e) return;
      var got = { count: int0(e.count), level: Math.min(ECON.maxHeroLevel, Math.max(1, Math.floor(num(e.level, 1)))) };
      if (col[nid]) got = { count: col[nid].count + got.count, level: Math.max(col[nid].level, got.level) };   // old + new id in one save
      col[nid] = got;
    });
    st.collection = Object.keys(col).length ? col : starter;
    var deck = {};
    ROLES.forEach(function (r) {
      var id = src.deck && src.deck[r] && cid(src.deck[r]), c = id && RO().card(id);
      if (c && c.role === r && st.collection[id]) deck[r] = id;
      else {   // keep the deck legal: first owned card of that role
        var pick = Object.keys(st.collection).filter(function (k) { return RO().card(k).role === r; })[0];
        if (pick) deck[r] = pick;
      }
    });
    st.deck = deck;
    Object.keys(src.chronicle || {}).forEach(function (id) {
      var e = src.chronicle[id], nid = cid(id); if (!RO().card(nid) || !e || (nid !== id && src.chronicle[nid])) return;
      var ch = emptyChron();
      ['matches', 'wins', 'captures', 'deaths', 'supers', 'best'].forEach(function (k) { ch[k] = int0(e[k]); });
      ch.moment = e.moment && typeof e.moment === 'object' ? e.moment : (typeof e.moment === 'string' ? { text: e.moment } : null);
      ch.battles = (Array.isArray(e.battles) ? e.battles : []).slice(0, ECON.battlesKept);
      st.chronicle[nid] = ch;
    });
    if (src.shop && typeof src.shop.date === 'string' && Array.isArray(src.shop.offers)) {
      st.shop = { date: src.shop.date, offers: src.shop.offers.filter(function (o) { return o && RO().card(cid(o.id)); })
        .map(function (o) { return cid(o.id) === o.id ? o : Object.assign({}, o, { id: cid(o.id) }); }) };
    }
    var s = src.stats || {};
    st.stats = { matches: int0(s.matches), wins: int0(s.wins), draws: int0(s.draws), losses: int0(s.losses), byGame: s.byGame && typeof s.byGame === 'object' ? s.byGame : {} };
    st.v = SCHEMA;
    return st;
  }

  // ------------------------------------------------------------------ persistence (try/catch everywhere; memory fallback)
  var MEM = { raw: null };
  function defaultStore() {
    try { var g = typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : null); return g && g.localStorage ? g.localStorage : null; }
    catch (e) { return null; }
  }
  function memStore() {
    var m = {};
    return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
  }
  function load(store) {
    var s = store === undefined ? defaultStore() : store, raw = null;
    try { raw = s ? s.getItem(KEY) : null; } catch (e) { raw = null; }
    if (raw == null) raw = MEM.raw;
    var obj = null;
    try { obj = raw ? JSON.parse(raw) : null; } catch (e) { obj = null; }
    return obj ? migrate(obj) : fresh();
  }
  function save(st, store) {
    var s = store === undefined ? defaultStore() : store, raw;
    try { raw = JSON.stringify(st); } catch (e) { return false; }
    MEM.raw = raw;
    try { if (!s) return false; s.setItem(KEY, raw); return true; } catch (e) { return false; }
  }
  function reset(store) {
    var s = store === undefined ? defaultStore() : store;
    MEM.raw = null;
    try { if (s) s.removeItem(KEY); } catch (e) { /* storage blocked */ }
    return fresh();
  }

  // ------------------------------------------------------------------ shop
  /** the cards that may appear in a shop for this player: open armies, open rarities, alt art of maxed heroes */
  function shopPool(st) {
    var L = st.profile.level, rar = shopRarities(L);
    return RO().CARDS.filter(function (c) {
      if (!armyAvailable(L, c.army) || rar.indexOf(c.rarity) < 0) return false;
      if (c.alt) return heroLevel(st, c.altOf) >= ECON.altLevel && !owned(st, c.id);
      return true;
    });
  }
  /** 6 deterministic offers for (date, player) — same date + same player state ⇒ same offers */
  function shopFor(date, st) {
    var rnd = mulberry32(hashStr('bc-shop:' + date)), pool = shopPool(st), rar = shopRarities(st.profile.level);
    var taken = {}, offers = [];
    var alts = pool.filter(function (c) { return c.alt; });
    ECON.offerPlan.forEach(function (want, i) {
      var r = want;
      while (rar.indexOf(r) < 0) r = RO().RARITIES[RO().RARITIES.indexOf(r) - 1];
      var cand = pool.filter(function (c) { return c.rarity === r && !c.alt && !taken[c.id]; });
      if (i === ECON.offerPlan.length - 1 && alts.length && rnd() < 0.5) cand = alts.filter(function (c) { return !taken[c.id]; });
      else rnd();
      if (!cand.length) cand = pool.filter(function (c) { return !taken[c.id]; });
      if (!cand.length) return;
      var c = cand[Math.floor(rnd() * cand.length) % cand.length];
      taken[c.id] = true;
      var copies = ECON.offerCopies[c.rarity];
      offers.push({ id: c.id, copies: copies, price: copies * ECON.price[c.rarity], sold: false });
    });
    return offers;
  }
  /** the stored shop for `date` (rolled over when the day changes) */
  function shop(st, date) {
    date = date || today();
    if (st.shop && st.shop.date === date && st.shop.offers.length) return ok(st, { offers: st.shop.offers });
    var s = clone(st);
    s.shop = { date: date, offers: shopFor(date, s) };
    return ok(s, { offers: s.shop.offers });
  }
  function addCopies(s, id, n) {
    if (s.collection[id]) s.collection[id].count += n;
    else s.collection[id] = { count: n - 1, level: 1 };
  }
  function buy(st, index, date) {
    var r = shop(st, date), s = clone(r.state), o = s.shop.offers[index];
    if (!o) return fail(st, 'no-offer');
    if (o.sold) return fail(st, 'sold');
    if (s.profile.gold < o.price) return fail(st, 'gold');
    s.profile.gold -= o.price;
    addCopies(s, o.id, o.copies);
    o.sold = true;
    return ok(s, { card: o.id, copies: o.copies, price: o.price });
  }
  /** sell one copy: a spare copy first; the last copy only if the card is not in the deck */
  function sell(st, cardId) {
    if (!owned(st, cardId)) return fail(st, 'not-owned');
    var s = clone(st), e = s.collection[cardId], gold = sellPrice(cardId);
    if (e.count > 0) e.count--;
    else {
      if (s.deck[RO().card(cardId).role] === cardId) return fail(st, 'in-deck');
      delete s.collection[cardId];       // the chronicle stays: a hero bought back keeps its history
    }
    s.profile.gold += gold;
    return ok(s, { gold: gold, removed: !s.collection[cardId] });
  }
  function canUpgrade(st, cardId) {
    if (!owned(st, cardId)) return { ok: false, err: 'not-owned' };
    var e = st.collection[cardId], cost = upgradeCost(cardId, e.level);
    if (!cost) return { ok: false, err: 'max' };
    if (e.count < cost.copies) return { ok: false, err: 'copies', cost: cost };
    if (st.profile.gold < cost.gold) return { ok: false, err: 'gold', cost: cost };
    return { ok: true, cost: cost };
  }
  function upgrade(st, cardId) {
    var chk = canUpgrade(st, cardId);
    if (!chk.ok) return fail(st, chk.err);
    var s = clone(st), e = s.collection[cardId];
    e.count -= chk.cost.copies; s.profile.gold -= chk.cost.gold; e.level++;
    return ok(s, { level: e.level, cost: chk.cost, perks: perks(e.level) });
  }
  function setDeck(st, role, cardId) {
    var c = RO().card(cardId);
    if (!c || ROLES.indexOf(role) < 0) return fail(st, 'bad-card');
    if (c.role !== role) return fail(st, 'wrong-role');
    if (!owned(st, cardId)) return fail(st, 'not-owned');
    var s = clone(st); s.deck[role] = cardId;
    return ok(s);
  }

  // ------------------------------------------------------------------ matches → rewards + chronicles
  /** rewards for a summary, without applying them */
  function rewardFor(summary) {
    var res = summary.result === 'win' || summary.result === 'draw' ? summary.result : 'loss';
    var mult = ECON.difficulty[summary.difficulty] || 1;
    var cap = Math.min(int0(summary.captures), ECON.reward.captureCap), capX = Math.min(int0(summary.captures), ECON.xp.captureCap);
    return { result: res, gold: Math.round(ECON.reward[res] * mult) + cap * ECON.reward.perCapture,
      xp: Math.round(ECON.xp[res] * mult) + capX * ECON.xp.perCapture };
  }
  /**
   * summary = { game:'chess'|'checkers'|…, result:'win'|'loss'|'draw', difficulty:'easy'|'normal'|'hard', opponent:'maurya',
   *             captures:n, date:'YYYY-MM-DD', heroes:[{ card:id | key:'tokugawa.N1', captures, deaths, supers, moment }] }
   * heroes missing → every deck card is credited with the match (no captures/deaths).
   */
  function recordMatch(st, summary, now) {
    summary = summary || {};
    var s = clone(st), rw = rewardFor(summary), date = summary.date || today(now);
    var before = s.profile.level;
    s.profile.gold += rw.gold; s.profile.xp += rw.xp;
    s.profile.level = levelInfo(s.profile.xp).level;
    var levelUps = [], unlocks = [];
    for (var L = before + 1; L <= s.profile.level; L++) { levelUps.push(L); unlocks = unlocks.concat(unlocksAt(L)); }
    var g = String(summary.game || 'chess');
    s.stats.matches++;
    if (rw.result === 'win') s.stats.wins++; else if (rw.result === 'draw') s.stats.draws++; else s.stats.losses++;
    var bg = s.stats.byGame[g] || (s.stats.byGame[g] = { matches: 0, wins: 0 });
    bg.matches++; if (rw.result === 'win') bg.wins++;
    var heroes = Array.isArray(summary.heroes) && summary.heroes.length ? summary.heroes
      : ROLES.map(function (r) { return s.deck[r] ? { card: s.deck[r] } : null; }).filter(Boolean);
    var seen = {}, touched = [];
    heroes.forEach(function (h) {
      var id = h.card || (h.key && RO().cardForKey(h.key) ? RO().cardForKey(h.key).id : null);
      if (!id || !RO().card(id) || seen[id]) return;
      seen[id] = true; touched.push(id);
      var ch = s.chronicle[id] || (s.chronicle[id] = emptyChron());
      var cap = int0(h.captures), dead = h.deaths != null ? int0(h.deaths) : (h.died ? 1 : 0), sup = int0(h.supers);
      ch.matches++; if (rw.result === 'win') ch.wins++;
      ch.captures += cap; ch.deaths += dead; ch.supers += sup;
      ch.battles.unshift({ d: date, g: g, r: rw.result, o: summary.opponent || null, c: cap, x: dead, s: sup });
      if (ch.battles.length > ECON.battlesKept) ch.battles.length = ECON.battlesKept;
      if (h.moment) ch.moment = typeof h.moment === 'string' ? { text: h.moment } : h.moment;
      else if (cap > ch.best) ch.moment = { kind: 'captures', n: cap, g: g, d: date, o: summary.opponent || null };
      else if (!ch.moment && rw.result === 'win') ch.moment = { kind: 'firstWin', g: g, d: date, o: summary.opponent || null };
      if (cap > ch.best) ch.best = cap;
    });
    return ok(s, { reward: rw, levelUps: levelUps, unlocks: unlocks, heroes: touched });
  }

  return { meta: {
    KEY: KEY, SCHEMA: SCHEMA, ECON: ECON, PERKS: PERKS, ROLES: ROLES,
    fresh: fresh, migrate: migrate, load: load, save: save, reset: reset, memStore: memStore, today: today,
    levelInfo: levelInfo, xpToNext: xpToNext, shopRarities: shopRarities, armyOpen: armyOpen, armyAvailable: armyAvailable, unlocksAt: unlocksAt, perks: perks,
    buyPrice: buyPrice, sellPrice: sellPrice, upgradeCost: upgradeCost,
    owned: owned, heroLevel: heroLevel, chronicle: chronicle, deckCards: deckCards,
    shopPool: shopPool, shopFor: shopFor, shop: shop, buy: buy, sell: sell, canUpgrade: canUpgrade, upgrade: upgrade, setDeck: setDeck,
    rewardFor: rewardFor, recordMatch: recordMatch, _hash: hashStr, _rng: mulberry32
  } };
});
