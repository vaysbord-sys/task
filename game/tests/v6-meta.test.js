/* v6-meta.test.js — V6 meta-progression (docs/V6-hub.md §4–§6): starter, levels, daily shop determinism, buy / sell (40 %),
 * Clash-style upgrades, deck rules, recordMatch rewards + chronicles, persistence (try/catch, memory fallback), migrate(),
 * hero levels never touch combat, and BC.hubStrings: complete EN/RU with no Latin words in RU. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
global.BC = Object.assign({}, require('../js/data-roster.js'));
const M = require('../js/meta.js').meta;
const R = global.BC.roster;
const E = M.ECON;
const DAY = '2026-12-03';

test('v6 meta 1: a fresh profile has 500 gold and the 6 base cards of all three armies at level 1, with a legal deck', () => {
  const s = M.fresh();
  assert.equal(s.v, M.SCHEMA);
  assert.deepEqual(s.profile, { gold: 500, xp: 0, level: 1 });
  const ids = Object.keys(s.collection).sort();
  const want = ['tokugawa', 'maurya', 'china'].flatMap(a => R.baseCards(a).map(c => c.id)).sort();
  assert.deepEqual(ids, want);
  ids.forEach(id => assert.deepEqual(s.collection[id], { count: 0, level: 1 }));
  M.ROLES.forEach(r => { assert.ok(s.collection[s.deck[r]], r); assert.equal(R.card(s.deck[r]).role, r); });
});

test('v6 meta 2: levels follow the xp curve; shop rarities and army packs open by player level', () => {
  assert.equal(M.levelInfo(0).level, 1);
  assert.equal(M.levelInfo(99).level, 1);
  assert.equal(M.levelInfo(100).level, 2);
  assert.equal(M.levelInfo(100 + 150).level, 3);
  assert.equal(M.levelInfo(100 + 150 + 200 + 10).into, 10);
  assert.deepEqual(M.shopRarities(1), ['common', 'rare']);
  assert.deepEqual(M.shopRarities(3), ['common', 'rare', 'epic']);
  assert.deepEqual(M.shopRarities(5), ['common', 'rare', 'epic', 'legendary']);
  assert.equal(M.armyOpen(2, 'rome'), false); assert.equal(M.armyOpen(3, 'rome'), true);
  assert.equal(M.armyAvailable(30, 'rome'), false, 'a pack without cards is never available');
  assert.ok(M.unlocksAt(3).some(u => u.kind === 'rarity' && u.id === 'epic'));
  assert.ok(M.unlocksAt(3).some(u => u.kind === 'army' && u.id === 'rome'));
});

test('v6 meta 3: the daily shop is 6 deterministic offers per date, gated by level, and changes with the date', () => {
  const s = M.fresh();
  const a = M.shopFor(DAY, s), b = M.shopFor(DAY, M.fresh()), c = M.shopFor('2026-12-04', s);
  assert.equal(a.length, 6);
  assert.deepEqual(a, b, 'same date ⇒ same offers');
  assert.notDeepEqual(a.map(o => o.id), c.map(o => o.id), 'another date ⇒ other offers');
  assert.equal(new Set(a.map(o => o.id)).size, 6, 'no duplicate offers');
  a.forEach(o => {
    const card = R.card(o.id);
    assert.ok(['common', 'rare'].includes(card.rarity), 'level 1 sees only common/rare: ' + o.id);
    assert.equal(o.copies, E.offerCopies[card.rarity]);
    assert.equal(o.price, o.copies * E.price[card.rarity]);
    assert.ok(R.army(card.army).playable);
  });
  const hi = M.fresh(); hi.profile.xp = 5000; hi.profile.level = M.levelInfo(5000).level;
  const rs = M.shopFor(DAY, hi).map(o => R.card(o.id).rarity);
  assert.ok(rs.includes('legendary') && rs.includes('epic'), 'high level sees epic + legendary: ' + rs);
  // stored per day: shop() keeps the same offers all day and rolls over at the next date
  const r1 = M.shop(s, DAY), r2 = M.shop(r1.state, DAY), r3 = M.shop(r2.state, '2026-12-04');
  assert.equal(r2.state, r1.state, 'no change within the day');
  assert.equal(r3.state.shop.date, '2026-12-04');
});

test('v6 meta 4: buy spends gold and adds copies once per offer; sell pays 40% and protects the deck', () => {
  let s = M.fresh();
  const offers = M.shop(s, DAY).offers;
  const i = offers.findIndex(o => R.card(o.id).rarity === 'common');
  const o = offers[i];
  const had = s.collection[o.id];
  let r = M.buy(s, i, DAY);
  assert.ok(r.ok);
  assert.equal(r.state.profile.gold, 500 - o.price);
  const e = r.state.collection[o.id];
  assert.equal(e.count, had ? had.count + o.copies : o.copies - 1);
  assert.equal(s.profile.gold, 500, 'input state untouched (pure)');
  assert.equal(M.buy(r.state, i, DAY).err, 'sold');
  s = r.state;
  const poor = Object.assign({}, s, { profile: Object.assign({}, s.profile, { gold: 0 }) });
  const j = s.shop.offers.findIndex(x => !x.sold);
  assert.equal(M.buy(poor, j, DAY).err, 'gold');
  // sell
  assert.equal(M.sellPrice('tokugawa:P:masanori'), Math.floor(E.price.common * 0.4));
  assert.equal(M.sellPrice('tokugawa:K:ieyasu'), Math.floor(E.price.legendary * 0.4));
  const deckP = s.deck.P;
  assert.equal(M.sell(s, deckP).err, 'in-deck', 'the last copy of a deck card cannot be sold');
  const notDeck = Object.keys(s.collection).find(id => s.deck[R.card(id).role] !== id && s.collection[id].count === 0);
  r = M.sell(s, notDeck);
  assert.ok(r.ok && r.removed);
  assert.equal(r.state.profile.gold, s.profile.gold + M.sellPrice(notDeck));
  assert.equal(M.sell(r.state, notDeck).err, 'not-owned');
  const withSpare = JSON.parse(JSON.stringify(s)); withSpare.collection[deckP].count = 2;
  r = M.sell(withSpare, deckP);
  assert.ok(r.ok && !r.removed); assert.equal(r.state.collection[deckP].count, 1);
});

test('v6 meta 5: upgrades cost 2/4/10/20 copies + gold, stop at level 5, and unlock cosmetic perks only', () => {
  let s = M.fresh();
  const id = 'tokugawa:P:masanori';
  assert.deepEqual(E.upgradeCopies, [2, 4, 10, 20]);
  assert.equal(M.canUpgrade(s, id).err, 'copies');
  s.collection[id].count = 2 + 4 + 10 + 20; s.profile.gold = 99999;
  const costs = [];
  for (let L = 1; L < 5; L++) {
    const before = s.collection[id].count, cost = M.upgradeCost(id, L);
    const r = M.upgrade(s, id);
    assert.ok(r.ok, 'L' + L);
    assert.equal(r.state.collection[id].level, L + 1);
    assert.equal(r.state.collection[id].count, before - cost.copies);
    costs.push(cost.gold); s = r.state;
  }
  assert.deepEqual(costs, E.upgradeGold.map(g => Math.round(g * E.upgradeGoldMult.common)));
  assert.equal(M.upgrade(s, id).err, 'max');
  assert.equal(M.upgradeCost('tokugawa:K:ieyasu', 1).gold, Math.round(E.upgradeGold[0] * E.upgradeGoldMult.legendary));
  assert.equal(M.perks(3).title, true); assert.equal(M.perks(4).super, true); assert.equal(M.perks(5).alt, true); assert.equal(M.perks(5).frame, 'gold');
  // fairness: nothing in a perk is a combat stat
  M.PERKS.forEach(p => Object.keys(p).forEach(k => assert.ok(['level', 'frame', 'title', 'super', 'alt'].includes(k), 'perk field ' + k)));
  // a maxed hero puts its alt art into the shop pool
  const alt = R.cards({ alt: true })[0];
  const t = M.fresh(); t.collection[alt.altOf].level = 5; t.profile.xp = 5000; t.profile.level = M.levelInfo(5000).level;
  assert.ok(M.shopPool(t).some(c => c.id === alt.id));
  assert.ok(!M.shopPool(M.fresh()).some(c => c.alt));
});

test('v6 meta 6: deck slots take only owned cards of that role, armies may mix', () => {
  let s = M.fresh();
  let r = M.setDeck(s, 'Q', 'maurya:Q:sanghamitra'); assert.ok(r.ok); s = r.state;
  r = M.setDeck(s, 'B', 'china:B:zhugeliang'); assert.ok(r.ok); s = r.state;
  assert.equal(new Set(M.deckCards(s).map(c => c.army)).size, 3);
  assert.equal(M.setDeck(s, 'Q', 'maurya:K:ashoka').err, 'wrong-role');
  assert.equal(M.setDeck(s, 'N', 'tokugawa:N:tadakatsu').err, 'not-owned');
  assert.equal(M.setDeck(s, 'N', 'nope:N:x').err, 'bad-card');
});

test('v6 meta 7: recordMatch awards gold/xp (win 100 · draw 40 · loss 20, +10 per capture) and writes chronicles', () => {
  assert.deepEqual(M.rewardFor({ result: 'win', captures: 0 }), { result: 'win', gold: 100, xp: 50 });
  assert.deepEqual(M.rewardFor({ result: 'draw', captures: 2 }), { result: 'draw', gold: 60, xp: 35 });
  assert.deepEqual(M.rewardFor({ result: 'loss', captures: 1 }), { result: 'loss', gold: 30, xp: 20 });
  assert.equal(M.rewardFor({ result: 'win', captures: 99 }).gold, 100 + E.reward.captureCap * 10, 'captures capped');
  assert.equal(M.rewardFor({ result: 'win', difficulty: 'hard' }).gold, 150);
  let s = M.fresh();
  const p = s.deck.P;
  let r = M.recordMatch(s, { game: 'checkers', result: 'win', difficulty: 'normal', opponent: 'maurya', captures: 4, date: DAY,
    heroes: [{ card: p, captures: 4, deaths: 2 }, { key: 'tokugawa.K', captures: 0 }] });
  assert.ok(r.ok);
  s = r.state;
  assert.equal(s.profile.gold, 500 + 125 + 40);
  assert.equal(s.profile.xp, Math.round(50 * 1.25) + 20);
  const ch = M.chronicle(s, p);
  assert.deepEqual([ch.matches, ch.wins, ch.captures, ch.deaths], [1, 1, 4, 2]);
  assert.equal(ch.battles[0].g, 'checkers'); assert.equal(ch.battles[0].o, 'maurya'); assert.equal(ch.battles[0].d, DAY);
  assert.equal(ch.moment.kind, 'captures'); assert.equal(ch.moment.n, 4);
  assert.equal(M.chronicle(s, 'tokugawa:K:ieyasu').matches, 1, 'roster key resolves to the card');
  // custom memorable moment; last 10 battles kept, newest first
  for (let k = 0; k < 12; k++) s = M.recordMatch(s, { game: 'chess', result: k % 2 ? 'loss' : 'draw', captures: 1, date: '2026-12-' + (10 + k), heroes: [{ card: p, captures: 1, moment: k === 11 ? 'Held the bridge' : null }] }).state;
  const c2 = M.chronicle(s, p);
  assert.equal(c2.battles.length, 10); assert.equal(c2.battles[0].d, '2026-12-21');
  assert.deepEqual(c2.moment, { text: 'Held the bridge' });
  assert.equal(s.stats.matches, 13); assert.equal(s.stats.byGame.checkers.wins, 1);
  // heroes omitted → the whole deck is credited
  const d = M.recordMatch(M.fresh(), { result: 'loss' }).state;
  M.ROLES.forEach(rl => assert.equal(M.chronicle(d, d.deck[rl]).matches, 1));
  // level-ups are reported with what they unlock
  const big = M.fresh(); big.profile.xp = 240; big.profile.level = M.levelInfo(240).level;
  const lu = M.recordMatch(big, { result: 'win', captures: 0 });
  assert.deepEqual(lu.levelUps, [3]);
  assert.ok(lu.unlocks.some(u => u.id === 'epic'));
});

test('v6 meta 8: persistence — versioned blob in bc1.meta, broken / blocked storage falls back to memory', () => {
  const store = M.memStore();
  let s = M.recordMatch(M.fresh(), { result: 'win', captures: 3 }).state;
  assert.equal(M.save(s, store), true);
  const raw = JSON.parse(store.getItem('bc1.meta'));
  assert.equal(raw.v, M.SCHEMA);
  assert.deepEqual(M.load(store), s);
  // garbage → fresh, never throws
  store.setItem('bc1.meta', '{not json'); assert.deepEqual(M.load(store).profile, M.fresh().profile);
  // a storage that throws on every access: save() reports false, load() uses the in-memory copy
  const evil = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); }, removeItem() { throw new Error('x'); } };
  const s2 = M.recordMatch(M.fresh(), { result: 'draw' }).state;
  assert.equal(M.save(s2, evil), false);
  assert.deepEqual(M.load(evil).profile, s2.profile, 'memory fallback');
  assert.doesNotThrow(() => M.reset(evil));
  assert.deepEqual(M.load(null), M.fresh(), 'no storage at all');
});

test('v6 meta 9: migrate() upgrades a v0 blob, repairs bad fields and keeps the deck legal', () => {
  const v0 = { gold: 777, xp: 120, cards: { 'tokugawa:K:ieyasu': 3, 'maurya:N:bindusara': 1, 'bogus:X:y': 9 }, deck: ['maurya:N:bindusara'] };
  const s = M.migrate(v0);
  assert.equal(s.v, M.SCHEMA);
  assert.equal(s.profile.gold, 777); assert.equal(s.profile.level, 2);
  assert.deepEqual(s.collection['tokugawa:K:ieyasu'], { count: 2, level: 1 });
  assert.ok(!s.collection['bogus:X:y']);
  assert.equal(s.deck.N, 'maurya:N:bindusara');
  assert.equal(s.deck.K, 'tokugawa:K:ieyasu');
  M.ROLES.forEach(r => { if (s.deck[r]) assert.ok(s.collection[s.deck[r]], r); });
  // v1 with junk
  const junk = { v: 1, profile: { gold: -5, xp: 'x' }, collection: { 'china:K:liubei': { count: -3, level: 99 } }, deck: { K: 'tokugawa:K:ieyasu' }, chronicle: { 'china:K:liubei': { matches: 2, moment: 'Wept', battles: new Array(20).fill({ r: 'win' }) } } };
  const j = M.migrate(junk);
  assert.equal(j.profile.gold, 0); assert.equal(j.profile.xp, 0);
  assert.deepEqual(j.collection['china:K:liubei'], { count: 0, level: 5 });
  assert.equal(j.deck.K, 'china:K:liubei', 'deck repaired to an owned King');
  assert.equal(j.chronicle['china:K:liubei'].battles.length, 10);
  assert.deepEqual(j.chronicle['china:K:liubei'].moment, { text: 'Wept' });
  assert.deepEqual(M.migrate(null), M.fresh()); assert.deepEqual(M.migrate([1, 2]), M.fresh());
  assert.deepEqual(M.migrate(M.migrate(junk)), j, 'idempotent');
});

test('v6 meta 9b: migrate() maps card ids of replaced heroes to their successors (collection, deck, chronicle, shop)', () => {
  Object.keys(R.RENAMED).forEach(old => {
    assert.equal(R.card(old), null, old + ' is no longer a card');
    const now = R.card(R.RENAMED[old]);
    assert.ok(now, old + ' maps to an existing card');
    assert.equal(now.role, old.split(':')[1], old + ' keeps its role');
    assert.equal(R.canon(old), now.id);
  });
  assert.equal(R.canon('tokugawa:K:ieyasu'), 'tokugawa:K:ieyasu');
  const old = { v: 1, profile: { gold: 50, xp: 0 },
    collection: { 'maurya:Q:asandhimitra': { count: 3, level: 2 }, 'china:P:dengzhi': { count: 1, level: 1 }, 'china:P:liushan': { count: 2, level: 3 } },
    deck: { Q: 'maurya:Q:asandhimitra', P: 'china:P:dengzhi' },
    chronicle: { 'maurya:Q:asandhimitra': { matches: 4, wins: 3 } },
    shop: { date: DAY, offers: [{ id: 'tokugawa:P:takatora', price: 10 }, { id: 'bogus:X:y', price: 1 }] } };
  const s = M.migrate(old);
  assert.deepEqual(s.collection['maurya:Q:sanghamitra'], { count: 3, level: 2 });
  assert.deepEqual(s.collection['china:P:liushan'], { count: 3, level: 3 }, 'old + new copies merge, best level kept');
  assert.ok(!s.collection['maurya:Q:asandhimitra'] && !s.collection['china:P:dengzhi']);
  assert.equal(s.deck.Q, 'maurya:Q:sanghamitra'); assert.equal(s.deck.P, 'china:P:liushan');
  assert.equal(s.chronicle['maurya:Q:sanghamitra'].matches, 4);
  assert.deepEqual(s.shop.offers.map(o => o.id), ['tokugawa:P:musashi']);
  assert.deepEqual(M.migrate(s), s, 'idempotent');
});

test('v6 meta 10: BC.hubStrings — unique keys, EN and RU filled, placeholders match, RU without Latin words', () => {
  const H = require(path.join(__dirname, '..', 'js', 'ui-hub.js'));
  const rows = H.hubStrings;
  assert.ok(Array.isArray(rows) && rows.length > 100);
  const keys = new Set(), vars = s => (String(s).match(/\{\w+\}/g) || []).sort().join();
  const bad = [];
  rows.forEach(([k, en, ru]) => {
    assert.ok(!keys.has(k), 'duplicate key ' + k); keys.add(k);
    assert.ok(en && String(en).trim() && ru && String(ru).trim(), 'empty ' + k);
    assert.equal(vars(ru), vars(en), 'placeholders ' + k);
    const words = String(ru).replace(/\{\w+\}/g, '').match(/[A-Za-z]{2,}/g) || [];
    if (words.some(w => !/^(MVP|EN|RU|[IVXLC]+)$/.test(w)) || /[A-Za-z]/.test(String(ru).replace(/\{\w+\}/g, '').replace(/\b[IVXLC]+\b/g, ''))) bad.push(k + ' = ' + ru);
  });
  assert.deepEqual(bad, [], 'Latin letters in RU');
  // the original-IP rule: no third-party game names anywhere in the hub copy
  const all = rows.map(r => r[1] + ' ' + r[2]).join(' ');
  const third = /monopoly|\bcatan\b|clash royale|монопол|клэш|(^|[^а-яё])катан([^а-яё]|$)/i;
  assert.ok(!third.test(all), 'third-party game name in hub copy: ' + (all.match(third) || [])[0]);
});

test('v6 meta 11: BC.hubStrings can be merged into js/i18n.js without overwriting an existing key', () => {
  const H = require(path.join(__dirname, '..', 'js', 'ui-hub.js'));
  const I = require(path.join(__dirname, '..', 'js', 'i18n.js'));
  const have = new Set(I.i18n.keys());
  const clash = H.hubStrings.filter(r => have.has(r[0])).map(r => r[0]);
  assert.deepEqual(clash, [], 'hub keys already used by i18n.js: ' + clash.join(', '));
});

test('v6 meta 12: loaded after js/i18n.js (as in index.html), ui-hub.js registers its strings with BC.i18n without overwriting', () => {
  const fs = require('fs'), vm = require('vm');
  const ctx = { console, self: undefined }; ctx.self = ctx; vm.createContext(ctx);
  for (const f of ['i18n.js', 'data-roster.js', 'meta.js', 'checkers.js', 'ui-hub.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
  const BC = ctx.BC;
  assert.equal(typeof BC.hub.open, 'function');
  BC.i18n.setLang('ru'); assert.equal(BC.t('hub.games'), 'ИГРЫ'); assert.equal(BC.t('gh.title'), 'ИГРЫ');
  BC.i18n.setLang('en'); assert.equal(BC.t('hub.games'), 'GAMES');
  assert.equal(BC.t('res.draw'), 'DRAW', 'the chess results key is untouched');
});
