/* ui-campaign.js — "The Timuraji Chronicles" campaign screen (GDD §4, §6.13; BUILD_SPEC §5.6–5.10, §10).
   Map with fog, roads, patrols and hunters; peek/half/full bottom sheet (phone) or rails (desktop); encounter sheet with
   in-row d20 checks; Night ledger; deploy tray; the skirmish hand-off to the real match screen (BC.match + a script) and back;
   Tent Scene; endings. The UI never computes rules: every option, price, odds and outcome comes from BC.campaign. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './rng.js', './data.js', './data-campaign.js', './engine.js', './cards.js', './ai.js', './campaign.js']
      .forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* later files */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  var hasDOM = typeof document !== 'undefined';
  function R() { return BC.region1; }
  function C() { return BC.campaign; }
  function A() { return BC.app; }
  function M() { return BC.match; }
  function E() { return BC.engine; }
  function DD() { return BC.data; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function icon(id, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function sign(n) { return (n >= 0 ? '+' : '−') + Math.abs(n); }
  function pct(p) { return Math.round((p || 0) * 100); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function tc(t) { return { c: t.charCodeAt(0) - 65, r: parseInt(t.slice(1), 10) - 1 }; }
  function tn(c, r) { return 'ABCDEFGH'.charAt(c) + (r + 1); }
  function speedK() { var s = A().speed(); return s === 'instant' ? 0 : s === 'fast' ? 0.5 : 1; }
  function dur(ms) { var k = speedK(); return A().reducedMotion() ? Math.min(ms * k, 120) : ms * k; }
  var SAVE_KEY = 'bc1.campaign';

  // =================================================================== sprite (campaign glyphs; injected once)
  var SPRITE =
    '<svg xmlns="http://www.w3.org/2000/svg" class="sprite" aria-hidden="true" id="cmp-sprite"><defs>' +
    // verbs
    '<symbol id="v-talk" viewBox="0 0 24 24"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 5.5a1.5 1.5 0 1 0 0 .01zm5 0a1.5 1.5 0 1 0 0 .01zm5 0a1.5 1.5 0 1 0 0 .01z"/></symbol>' +
    '<symbol id="v-coin" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm-2.5 4.5h5v5h-5z"/></symbol>' +
    '<symbol id="v-fist" viewBox="0 0 24 24"><path d="M6 9.5V7a2 2 0 0 1 4 0V6a2 2 0 0 1 4 0v.5a2 2 0 0 1 4 0V8a2 2 0 0 1 3 1.7V14a8 8 0 0 1-8 8h-1a7 7 0 0 1-6.6-4.7L4 13.5a2 2 0 0 1 2-2.7zM8 10v3h1.5V7a.9.9 0 0 0-1.5 0zm3.5 0V6a.9.9 0 0 1 1.5 0v4zm3.5 0V6.6a.9.9 0 0 1 1.5 0V10z"/></symbol>' +
    '<symbol id="v-sneak" viewBox="0 0 24 24"><path d="M7.5 3c1.7 0 3 2.2 3 5s-1 4.5-2.4 4.5S5 10.9 5 8s1-5 2.5-5zm-1 11h3.3c.4 0 .7.4.6.8l-.6 3.4a2 2 0 0 1-2 1.8 2 2 0 0 1-2-2.3l.4-3a.9.9 0 0 1 .3-.7zM16.5 6c1.5 0 2.5 2 2.5 4.6s-1.4 4-2.8 4-2.6-1.4-2.6-4S15 6 16.5 6zm-2.3 11.2h3.6c.4 0 .7.4.6.8l-.5 2.2a2 2 0 0 1-3.9-.2l-.3-2c0-.5.2-.8.5-.8z"/></symbol>' +
    '<symbol id="v-eye" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M10.5 3a7.5 7.5 0 0 1 6 12l5 5-1.5 1.5-5-5A7.5 7.5 0 1 1 10.5 3zm0 2.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/></symbol>' +
    '<symbol id="v-hand" viewBox="0 0 24 24"><path d="M9 3a1.5 1.5 0 0 1 1.5 1.5V11h1V3.5a1.5 1.5 0 0 1 3 0V11h1V5a1.5 1.5 0 0 1 3 0v9.5A7.5 7.5 0 0 1 11 22a7 7 0 0 1-5.6-2.8L2.5 15a1.6 1.6 0 0 1 2.3-2.2L7.5 15V4.5A1.5 1.5 0 0 1 9 3z"/></symbol>' +
    '<symbol id="v-run" viewBox="0 0 24 24"><path d="M14 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9.6 7.4l4.1.5c.6.1 1.1.5 1.4 1l1.4 2.6 3 .8-.6 2.1-3.6-1-1-1.6-1 3.6 2.6 2.3V22h-2.2v-3.4l-2.8-2.4-1.2 3.6L5 21l-.6-2.1 3-1 2.2-6.9-1.7.6-1.2 3-2-.8 1.6-4zM3 9h4v1.6H3zm-1 3h4v1.6H2z"/></symbol>' +
    '<symbol id="v-bag" viewBox="0 0 24 24"><path d="M9 2h6l-1.5 3h-3zm-.5 4h7c2.8 2 6 6 6 10a6 6 0 0 1-6 6h-7a6 6 0 0 1-6-6c0-4 3.2-8 6-10zm3.5 4.2c-1.5 0-2.4.8-2.4 1.9 0 2.4 3.6 1.8 3.6 3 0 .5-.5.8-1.2.8-.8 0-1.5-.3-2-.8l-.8 1.2c.5.5 1.2.8 2 .9V18h1.4v-.8c1.3-.2 2.1-1 2.1-2.1 0-2.5-3.6-1.9-3.6-3 0-.4.4-.7 1-.7s1.2.2 1.6.6l.8-1.1c-.4-.4-1-.6-1.6-.7V9.4h-1.4v.8z"/></symbol>' +
    '<symbol id="v-banner" viewBox="0 0 24 24"><path d="M5 2h2v20H5zm3 1h11l-3 4.5 3 4.5H8z"/></symbol>' +
    '<symbol id="v-door" viewBox="0 0 24 24"><path d="M4 21V5l9-3v19zm11-17h5v17h-5v-2h3V6h-3zM10 11.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/></symbol>' +
    '<symbol id="v-die" viewBox="0 0 24 24"><path d="M12 1.5l9.2 5.3v10.6L12 22.5l-9.2-5.1V6.8zm0 3L6 8h12zm-7 5.3v6.2l5.6 3.1zm14 0l-5.6 9.3 5.6-3.1z"/></symbol>' +
    '<symbol id="v-pray" viewBox="0 0 24 24"><path d="M2 6.5h20v2.3h-2.4v12.7h-2.4V8.8H6.8v12.7H4.4V8.8H2zM3.5 3h17v2h-17zM8.8 11h6.4v2H8.8z"/></symbol>' +
    // world glyphs
    '<symbol id="m-tree" viewBox="0 0 20 24"><path d="M10 1l5 7h-2.5l4.5 6h-3l4 6H11v3H9v-3H2l4-6H3l4.5-6H5z"/></symbol>' +
    '<symbol id="m-peak" viewBox="0 0 40 24"><path d="M0 24L14 4l5 6 5-8 16 22z"/><path fill="var(--snow, rgba(255,250,235,.85))" d="M14 4l3.6 5.2-2.1-1.2-1.6 2.2-1.4-1.8-2 1.6zM24 2l3.4 5.3-2.1-.9-1.5 2-1.6-2.1-1 1.1z"/></symbol>' +
    '<symbol id="m-wave" viewBox="0 0 24 8"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M1 5c2.5-3 4.5-3 7 0s4.5 3 7 0 4.5-3 7 0"/></symbol>' +
    '<symbol id="m-rack" viewBox="0 0 24 16"><path d="M2 3h20v1.6H2zm1 1.6h1.4V16H3zm16.6 0H21V16h-1.4zM5 5h14l-1 8H6z" opacity=".9"/></symbol>' +
    '<symbol id="m-coin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5"/><text x="12" y="16.8" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="900" font-size="14" fill="var(--ink)">?</text></symbol>' +
    // HUD glyphs
    '<symbol id="h-mon" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 1.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21zM9.3 9.3v5.4h5.4V9.3z"/></symbol>' +
    '<symbol id="h-placard" viewBox="0 0 24 24"><path d="M1 6.5L12 1l11 5.5V9H1zM3 10h18v8H3zm2 9h2.2v4H5zm11.8 0H19v4h-2.2z"/></symbol>' +
    '<symbol id="h-insp" viewBox="0 0 24 24"><path d="M12 0l2.3 8.2L22.5 6l-6 6.1 6 5.9-8.2-2.2L12 24l-2.3-8.2-8.2 2.2 6-5.9-6-6.1 8.2 2.2z"/></symbol>' +
    '<symbol id="h-target" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M11 1h2v3.1A8 8 0 0 1 19.9 11H23v2h-3.1A8 8 0 0 1 13 19.9V23h-2v-3.1A8 8 0 0 1 4.1 13H1v-2h3.1A8 8 0 0 1 11 4.1zm1 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z"/></symbol>' +
    '<symbol id="h-end" viewBox="0 0 24 24"><path d="M3 4l9 8-9 8zm9 0l9 8-9 8z"/></symbol>' +
    '<symbol id="h-crew" viewBox="0 0 24 24"><path d="M8 3a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm8.5 1.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM1.5 20c0-4 2.9-7 6.5-7s6.5 3 6.5 7zm14 0c0-2.4-.8-4.6-2.2-6.1A5.4 5.4 0 0 1 22.5 19v1z"/></symbol>' +
    '<symbol id="h-scale" viewBox="0 0 24 24"><path d="M11 2h2v2.2l7 1.6V7l-1 .2 3 7a4 4 0 0 1-8 0l3-7.6-4-1V20h4v2H7v-2h4V5.6l-4 1L10 14a4 4 0 0 1-8 0l3-7-1-.2V5.8l7-1.6zM5 9.5L3.2 14h3.6zm14 0L17.2 14h3.6z"/></symbol>' +
    '<symbol id="h-bag" viewBox="0 0 24 24"><path d="M8 7V5a4 4 0 0 1 8 0v2h4l1 15H3L4 7zm2 0h4V5a2 2 0 0 0-4 0z"/></symbol>' +
    '<symbol id="h-book" viewBox="0 0 24 24"><path d="M3 3h7a3 3 0 0 1 2 .8A3 3 0 0 1 14 3h7v16h-7a2 2 0 0 0-2 2 2 2 0 0 0-2-2H3zm2 2v12h5c.7 0 1.4.2 2 .5V6a1 1 0 0 0-1-1zm14 0h-6a1 1 0 0 0-1 1v11.5c.6-.3 1.3-.5 2-.5h5z"/></symbol>' +
    '<symbol id="h-moon" viewBox="0 0 24 24"><path d="M14.5 2A10 10 0 1 0 22 16.5 8 8 0 0 1 14.5 2z"/></symbol>' +
    // crests
    '<symbol id="cr-east" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 4.2c2.6 1.6 3.6 4.4 2 7.3-.6 1-1.3 1.3-2 1.3s-1.4-.3-2-1.3c-1.6-2.9-.6-5.7 2-7.3zm-6.9 12c.1-3 2-5.3 5.4-5.2 1.1 0 1.8.5 2.1 1.1.4.6.4 1.4-.2 2.4-1.7 2.9-4.6 3.4-7.3 1.7zm13.8 0c-2.7 1.7-5.6 1.2-7.3-1.7-.6-1-.6-1.8-.2-2.4.3-.6 1-1.1 2.1-1.1 3.4-.1 5.3 2.2 5.4 5.2z"/></symbol>' +
    '<symbol id="cr-west" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11 3.8h2.1v4.4h6.1v2H13.7c.9 3.3 2.9 5.9 6 7.6l-1.3 1.8c-3-1.8-5-4.5-6.3-7.7-1.3 3.2-3.4 5.9-6.4 7.7l-1.3-1.8c3.2-1.7 5.2-4.3 6.1-7.6H4.8v-2H11z"/></symbol>' +
    '<symbol id="cr-matsuo" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 15.5L12 6l7.5 9.5-2.6.1L12 9.6l-4.9 6zm0 3.4L12 9.5l7.5 9.4-2.6.1L12 13l-4.9 6z"/></symbol>' +
    '<symbol id="cr-bandit" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6 4.5l2.6 1.1 9.9 11.9-1.7 1.5L6.9 7.1zm12 0l-.9 2.6-3.6 4.3-1.7-1.4 3.6-4.4zM8.5 14.4l1.7 1.4-2.9 3.6L5.5 20l.3-2z"/></symbol>' +
    '</defs></svg>';
  function ensureSprite() { if (hasDOM && !document.getElementById('cmp-sprite')) document.body.insertAdjacentHTML('afterbegin', SPRITE); }
  var VERB_ICON = { talk: 'v-talk', bribe: 'v-coin', intimidate: 'v-fist', sneak: 'v-sneak', investigate: 'v-eye', steal: 'v-hand', flee: 'v-run',
    buy: 'v-bag', recruit: 'v-banner', show: 'i-scroll', rest: 'i-rest', fight: 'i-swords', leave: 'v-door', bet: 'v-die', roll: 'v-die',
    contest: 'i-swords', opposed: 'v-fist', check: 'v-eye', use: 'h-bag', auto: 'i-info', special: 'v-door', open: 'v-talk' };
  var VERB_NAME = { talk: 'Talk', bribe: 'Bribe', intimidate: 'Intimidate', sneak: 'Sneak', investigate: 'Investigate', steal: 'Steal', flee: 'Flee',
    buy: 'Shop', recruit: 'Recruit', show: 'Show', rest: 'Rest', fight: 'Fight', leave: 'Leave', bet: 'Bet', roll: 'Roll', contest: 'Contest',
    opposed: 'Duel', check: 'Check', use: 'Use', open: 'Talk' };
  var FACTION_SHORT = { east: 'East', west: 'West', matsuo: 'Matsuo', bandit: 'Ibuki bandits', player: 'Yours', neutral: 'Neutral', contested: 'Contested' };
  var HOURS12 = ['Rat', 'Ox', 'Tiger', 'Hare', 'Dragon', 'Snake', 'Horse', 'Sheep', 'Monkey', 'Rooster', 'Dog', 'Boar'];
  var DATES = { 1: '17 Oct 1600', 2: '18 Oct 1600', 3: '19 Oct 1600', 4: '20 Oct 1600', 5: '21 Oct 1600' };
  var LINEUP_TITLE = { aoiPatrol: 'Aoi patrol', daiichiPatrol: 'Daiichi patrol', banditGang: 'Bandit gang', banditToll: 'Bandit toll', m1Kanbei: 'Kanbei\'s roadblock',
    charcoalSquatters: 'Charcoal squatters', matsuoSentries: 'Matsuo sentries', hunter: 'The hunter', eliteSquad: 'Elite squad', otaniPicket: 'Ōtani\'s picket',
    denBoss: 'Genba\'s Den', battleLineEast: 'The Battle Line · East', battleLineWest: 'The Battle Line · West', m3Ito: 'Itō\'s garrison', m3Hiraoka: 'Hiraoka\'s assault',
    m4East: 'Rain on the Kuise · the Eastern vanguard', m4Sakon: 'Rain on the Kuise · Shima Sakon', finaleA: 'Down Matsuo, into Ōtani', finaleB: 'Down Matsuo, into the Red Devils' };
  var MAP_ICON = { B1: 'places/castle-icon.webp', H9: 'places/jp-castle-icon.webp', B8: 'places/province-castle.webp', H4: 'places/jp-castle-vector.webp' };

  // =================================================================== display armies for skirmishes
  /* The match HUD reads BC.data.ARMIES[army] for names, Spirit and peril text. Campaign skirmishes use the armies
     'crew' (the hero's side) and the factions east / west / matsuo / bandit (BUILD_SPEC §5.10). These display records give
     the HUD what it reads; at Tier 1 they carry no cards, trait or commander, so the engine's rules are unchanged. */
  var DISPLAY_ARMIES = {
    crew: { name: 'Your crew', short: 'Rōnin crew', kingTitle: 'Hero', perilText: 'Hero in peril' },
    east: { name: 'East (Tokugawa coalition)', short: 'East', kingTitle: 'Captain', perilText: 'Hero in peril' },
    west: { name: 'West (Ishida\'s coalition)', short: 'West', kingTitle: 'Captain', perilText: 'Hero in peril' },
    matsuo: { name: 'Matsuo (Kobayakawa)', short: 'Matsuo', kingTitle: 'Captain', perilText: 'Hero in peril' },
    bandit: { name: 'Ibuki Nobushi', short: 'Ibuki bandits', kingTitle: 'Boss', perilText: 'Hero in peril' }
  };
  function registerArmies() {
    var A_ = DD().ARMIES;
    Object.keys(DISPLAY_ARMIES).forEach(function (k) {
      if (A_[k]) return;
      var d = DISPLAY_ARMIES[k];
      A_[k] = { id: k, name: d.name, short: d.short, tag: 'Campaign', dateLine: 'Sekigahara · Oct 1600', label: d.name, spiritName: 'Ki', fateName: 'omamori',
        kingTitle: d.kingTitle, perilText: d.perilText, rimShape: 'tsuba8', campaignOnly: true,
        pieces6: { K: null, Q: null, N: null, B: null, R: [null, null], pawn: null }, pieces8: { pawn: null },
        starter: [], unlock: {}, commander: null, trait: null };
    });
  }

  // =================================================================== state + persistence
  var S = {
    st: null, root: null, mounted: false, busy: false, desk: false, mq: null,
    sheet: 'peek', tab: 'crew', inspect: null, travelAsk: null, presenting: false, freeze: null,
    prevHeat: null, prevSilver: null, typed: {}, deploy: null, ending: 0, story: null, keypadFor: null, bet: 1, sake: false, adv: false,
    lastResult: null, lastEnc: null
  };
  function load() { var v = A().load(SAVE_KEY); return v && v.state && v.state.kind === 'campaign' ? v.state : null; }
  function save() { if (S.st) A().store(SAVE_KEY, { v: 1, kind: 'campaign', state: S.st, savedAt: Date.now() }); }
  function hasSave() { var s = load(); return !!(s && s.phase !== 'ended'); }
  function seedNow() {
    var p = A().params(); if (p.seed != null) return (+p.seed) >>> 0;
    try { var a = new Uint32Array(1); window.crypto.getRandomValues(a); return a[0] >>> 0; } catch (e) { return (Date.now() * 2654435761) >>> 0; }
  }

  // =================================================================== small view helpers
  var SHORT = { B1: 'Ibuki Den', D1: 'North Gate', C2: 'Mogusa', F2: 'Charcoal Huts', B3: 'Sasao', D3: 'Maruyama', E3: 'Kunitomo', C4: 'Shimazu',
    F4: 'Peach Hill', H4: 'Okayama', A5: 'West Gate', B5: 'Fuwa Barrier', D5: 'Post Town', F5: 'Tarui', B6: 'Ōtani', C6: 'Kozeki', F6: 'Nangū Shrine',
    A7: 'Yamanaka', D7: 'Enkō-ji', G7: 'Mt. Nangū', B8: 'Matsuo Fort', C9: 'Hiraoka', G8: 'Kuise Ford', H9: 'Ōgaki', D10: 'South Gate' };
  var TERRAIN_NAME = { R: 'Road', P: 'Paddy', F: 'Forest', M: 'Mountain', W: 'Kuise river', L: 'Location' };
  function hero() { return R().HEROES[S.st.hero.id]; }
  function crewCard(c) { return R().CREW[c.card]; }
  function crewName(c) { var C_ = crewCard(c); return C_.fieldName || C_.name; }
  function crewArt(c) {
    var C_ = crewCard(c);
    if (C_.skin) return C_.skin;
    var ch = C_.char && DD().CHARACTERS[C_.char];
    return ch && ch.token ? ch.token : 'units/jp-ashigaru.webp';
  }
  function charArt(id) { var ch = id && DD().CHARACTERS[id]; return ch && ch.token ? ch.token : null; }
  function portrait(path, opts) { return BC.board.portraitHTML(path, opts || {}); }
  /** a round portrait disc with a faction rim (map tokens, encounter faces, crew cards) */
  function face(path, rim, opts) {
    opts = opts || {};
    var flat = path && path.indexOf('flat/') === 0;
    return '<span class="fc' + (opts.cls ? ' ' + opts.cls : '') + (flat ? ' flat' : '') + '" data-rim="' + (rim || 'none') + '">' +
      (path ? '<span class="fc-art">' + (flat ? '<img class="art" src="assets/' + path + '" alt="' + esc(opts.alt || '') + '" draggable="false">' : portrait(path, { alt: opts.alt || '' })) + '</span>' : '<span class="fc-mono">' + esc(opts.mono || '?') + '</span>') +
      (opts.badge ? '<i class="fc-badge">' + icon('g-' + opts.badge) + '</i>' : '') + '</span>';
  }
  function crest(f) { return f && f !== 'player' && f !== 'neutral' && f !== 'contested' ? '<svg class="ic crest" data-f="' + f + '" aria-hidden="true"><use href="#cr-' + f + '"/></svg>' : ''; }
  function ownerChip(owner) { return owner ? '<i class="own" data-owner="' + owner + '">' + crest(owner) + esc(FACTION_SHORT[owner] || cap(owner)) + '</i>' : ''; }
  function hourName(st) { return R().REGION1.hours[Math.min(st.hour, 7)]; }
  function oddsBand(p) { var v = pct(p); return v >= 70 ? 'good' : v >= 55 ? 'mid' : 'bad'; }
  function districtOf(t) { return R().DISTRICTS.find(function (d) { return d.tile === t; }) || null; }

  // =================================================================== title screen (hero select)
  function renderTitle(root) {
    var saved = load(), H = R().HEROES, D_ = R();
    var cont = saved && saved.phase !== 'ended'
      ? '<button class="btn hero cmp-continue" data-act="continue">' + icon('i-play') + '<span><b>CONTINUE</b><small>' + esc(H[saved.hero.id].name) + ' · Day ' + saved.day +
        (saved.phase === 'march' ? ' · Night march' : ' · Hour of the ' + D_.REGION1.hours[Math.min(saved.hour, 7)]) + ' · ' + saved.silver + ' silver</small></span></button>' : '';
    var heroCard = function (id) {
      var h = H[id], s = h.stats, other = id === 'musashi' ? 'okuni' : 'musashi';
      var skill = id === 'musashi' ? ['I Do Not Bargain', 'Once a Day turn a failed Intimidate into a success; Heat +1.'] : ['The Whole Room Watches', 'Once a Day, one Talk with advantage: roll 2 d20, keep the higher.'];
      var sk2 = id === 'musashi' ? ['Niten', 'After Musashi destroys a piece, he may attack again at once.'] : ['Kabuki Swap', 'As her action, swap places with any friendly piece within 2 squares.'];
      return '<button class="hc" data-act="hero" data-id="' + id + '">' +
        '<span class="hc-art">' + portrait(DD().CHARACTERS[h.char].token, { full: true, alt: h.name }) + '</span>' +
        '<span class="hc-body"><b class="hc-name">' + esc(h.name) + '</b>' +
        '<em class="hc-line">"' + esc(D_.LINES[id + '.hero']) + '"</em>' +
        '<span class="hc-stats">' + ['steel', 'shadow', 'tongue', 'eye'].map(function (k) { return '<i' + (s[k] >= 2 ? ' class="hi"' : '') + '><small>' + k.toUpperCase() + '</small><b>' + sign(s[k]) + '</b></i>'; }).join('') + '</span>' +
        '<span class="hc-meta">' + icon('i-heart') + h.wounds + ' Wounds · ' + icon('h-mon') + h.silver + ' silver · ' + icon('h-insp') + h.insp + ' Inspiration' + (h.standing.west ? ' · West +1' : '') + '</span>' +
        '<span class="hc-skill"><b>' + esc(skill[0]) + '</b> · ' + esc(skill[1]) + '</span>' +
        '<span class="hc-skill"><b>' + esc(sk2[0]) + '</b> · ' + esc(sk2[1]) + ' Skirmish level L' + D_.HERO_LEVEL(s.steel) + '.</span>' +
        '<span class="hc-foot">The one you don\'t pick waits on the map as a Legendary recruit (' + esc(H[other].name.split(' ').pop()) + ').</span>' +
        '</span></button>';
    };
    root.innerHTML = '<div class="screen cmp-title">' +
      '<header class="scr-head"><button class="link back" data-act="back">' + icon('i-back') + 'Hub</button><h1 class="scr-title">Campaign</h1><span class="scr-spacer"></span></header>' +
      '<section class="ct-hero"><small class="ct-kicker">The Timuraji Chronicles · Region 1</small><h2>Five Days to Sekigahara</h2>' +
      '<p class="ct-date">Mino Province · Keichō 5, 9th month, 11th–15th day · 17–21 October 1600</p>' +
      '<blockquote class="ct-myth">' + esc(D_.MYTH) + '<cite>— a storyteller\'s legend, not history</cite></blockquote></section>' +
      cont +
      '<h3 class="ct-sub">' + (cont ? 'Or start again as' : 'Choose your rōnin') + '</h3>' +
      '<div class="hcs">' + heroCard('musashi') + heroCard('okuni') + '</div>' +
      '<h3 class="ct-sub">Coming soon</h3><div class="ct-soon">' +
      '<div class="soon"><b>The Board of the Elephant</b><small>Kalinga · 261 BCE</small></div>' +
      '<div class="soon"><b>The Board of the Jaguar</b><small>Yucatán · 2069</small></div></div>' +
      ((A().progress.campaign && A().progress.campaign.endings || []).length ? '<p class="ct-done">Endings seen: ' + A().progress.campaign.endings.map(function (e) { return esc((R().ENDINGS[e] || {}).title || e); }).join(' · ') + '</p>' : '') +
      '</div>';
  }

  // =================================================================== the map (static terrain built once per mount)
  function roadLink(a, b) {
    var T = C().terrainAt;
    if (!C().roadLike(a) || !C().roadLike(b)) return false;
    if (T(a) === 'L' && T(b) === 'L') {   // two locations are linked only along the great road or a short track
      var pa = tc(a), pb = tc(b);
      return pa.r === 4 && pb.r === 4 || (a === 'B5' && b === 'B6') || (a === 'B6' && b === 'B5') || (a === 'D3' && b === 'E3') || (a === 'E3' && b === 'D3') ||
        (a === 'F4' && b === 'F5') || (a === 'F5' && b === 'F4') || (a === 'F5' && b === 'F6') || (a === 'F6' && b === 'F5') || (a === 'B6' && b === 'C6') || (a === 'C6' && b === 'B6') ||
        (a === 'G7' && b === 'G8') || (a === 'G8' && b === 'G7') || (a === 'H4' && b === 'H5') || (a === 'H5' && b === 'H4');
    }
    return true;
  }
  function decoSVG(t) {
    var k = C().terrainAt(t), p = tc(t), h = (p.c * 7 + p.r * 13 + p.c * p.r) % 5, out = '';
    var roads = '';
    var dirs = [[0, -1, '50,0'], [1, 0, '100,50'], [0, 1, '50,100'], [-1, 0, '0,50']];
    if (C().roadLike(t)) dirs.forEach(function (d) {
      var c = p.c + d[0], r = p.r + d[1];
      if (c < 0 || c > 7 || r < 0 || r > 9) return;
      var n = tn(c, r);
      if (roadLink(t, n)) roads += '<path class="rd" d="M50,50 L' + d[2] + '"/><path class="rd-c" d="M50,50 L' + d[2] + '"/>';
    });
    if (t === 'G8') roads += '<path class="rd ferry" d="M50,50 L100,100"/>';
    if (t === 'H9') roads += '<path class="rd ferry" d="M50,50 L0,0"/>';
    if (roads) out += '<svg class="ct-roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + roads + '</svg>';
    if (k === 'F') {
      var spots = [[18, 30, 34], [52, 18, 30], [62, 54, 38], [20, 64, 30], [42, 40, 26]];
      out += '<svg class="ct-deco trees" viewBox="0 0 100 100" aria-hidden="true">' + spots.slice(0, 3 + (h % 3)).map(function (s, i) {
        var w = s[2] - ((h + i) % 3) * 3; return '<use href="#m-tree" x="' + (s[0] + (h % 2) * 4) + '" y="' + s[1] + '" width="' + w + '" height="' + (w * 1.2) + '"/>';
      }).join('') + '</svg>';
    } else if (k === 'M') {
      out += '<svg class="ct-deco peaks" viewBox="0 0 100 100" aria-hidden="true"><ellipse class="ctr" cx="50" cy="62" rx="44" ry="26"/><ellipse class="ctr" cx="50" cy="62" rx="30" ry="17"/>' +
        '<use href="#m-peak" x="' + (8 + h * 3) + '" y="26" width="64" height="40"/>' + (h % 2 ? '<use href="#m-peak" x="50" y="44" width="42" height="26"/>' : '') + '</svg>';
    } else if (k === 'W') {
      out += '<svg class="ct-deco waves" viewBox="0 0 100 100" aria-hidden="true"><use href="#m-wave" x="10" y="' + (18 + h * 2) + '" width="44" height="14"/><use href="#m-wave" x="44" y="' + (48 + h) + '" width="44" height="14"/><use href="#m-wave" x="14" y="76" width="36" height="12"/></svg>';
    } else if (k === 'P' && h === 2) {
      out += '<svg class="ct-deco rack" viewBox="0 0 100 100" aria-hidden="true"><use href="#m-rack" x="26" y="30" width="48" height="32"/></svg>';
    }
    return out;
  }
  function buildMap(host) {
    var tiles = C().tiles(), L = R().LOCATIONS, html = '';
    tiles.forEach(function (t) {
      var p = tc(t), k = C().terrainAt(t), loc = L[t];
      var base = k === 'L' ? (loc.kind === 'hq' || loc.kind === 'checkpoint' ? 'Lh' : loc.kind === 'sanctuary' ? 'Ls' : 'L') : k;
      html += '<div class="ct" id="ct-' + t + '" data-t="' + base + '" data-tile="' + t + '" role="gridcell" style="--c:' + p.c + ';--r:' + p.r + '">' +
        '<i class="ct-ground"></i>' + decoSVG(t) +
        (loc ? '<span class="ct-loc" data-kind="' + loc.kind + '">' + (MAP_ICON[t] ? '<img src="assets/' + MAP_ICON[t] + '" alt="" draggable="false">' : BC.board.placeGlyph(loc.icon)) + '</span>' +
          '<b class="ct-name">' + esc(SHORT[t] || loc.name) + '</b>' : '') +
        '<i class="ct-fog"></i><i class="ct-hl"></i><b class="ct-badge"></b></div>';
    });
    host.innerHTML = '<div class="cmp-grid" role="grid" aria-label="Campaign map, 8 columns by 10 rows">' + html + '</div>' +
      '<svg class="cmp-arrows" viewBox="0 0 800 1000" preserveAspectRatio="none" aria-hidden="true"></svg>' +
      '<div class="cmp-tokens" aria-hidden="true"></div>';
  }
  function tilePx() { var t = S.root && S.root.querySelector('.ct'); return t ? t.getBoundingClientRect().width : 46; }

  /** dynamic tile classes: fog, reach, owner, objective, travel, markers */
  function paintMap() {
    var st = S.st, host = S.root.querySelector('.cmp-map'); if (!host) return;
    var reach = (!S.presenting && canMove()) ? C().reachable(st) : {};
    var obj = objectiveTiles(st), horse = st.hero.items.indexOf('horse') >= 0, base = 2 + (horse ? 1 : 0);
    var bline = st.day === 5 && st.phase === 'day';
    var travel = {};
    if (S.travelAsk && S.travelAsk.plan) S.travelAsk.plan.path.forEach(function (t) { travel[t] = true; });
    C().tiles().forEach(function (t) {
      var e = document.getElementById('ct-' + t); if (!e) return;
      var rev = !!st.revealed[t];
      var cls = 'ct' + (rev ? ' rev' : '') + (reach[t] ? ' reach' : '') + (obj.main.indexOf(t) >= 0 ? ' obj' : obj.side.indexOf(t) >= 0 ? ' obj side' : '') +
        (t === st.hero.pos ? ' here' : '') + (S.inspect === t ? ' insp' : '') + (bline && R().REGION1.battleLine.indexOf(t) >= 0 ? ' bline' : '') + (travel[t] ? ' path' : '') + (S.travelAsk && S.travelAsk.tile === t ? ' dest' : '');
      if (e.className !== cls) {
        if (rev && e.classList.contains('ct') && !e.classList.contains('rev') && e._seen) e.classList.add('burn');
        e.className = cls;
      }
      e._seen = true;
      var own = R().LOCATIONS[t] ? (rev ? C().ownerOf(st, t) : 'hidden') : '';
      if (e.getAttribute('data-owner') !== own) { if (own) e.setAttribute('data-owner', own); else e.removeAttribute('data-owner'); }
      var b = '';
      if (reach[t] && reach[t].cost > base && reach[t].road) b = '+1';
      var bd = e.querySelector('.ct-badge'); if (bd.textContent !== b) bd.textContent = b;
      var lbl = t + ', ' + (R().LOCATIONS[t] ? (rev ? R().LOCATIONS[t].name : 'unexplored location') : TERRAIN_NAME[C().terrainAt(t)]) +
        (t === st.hero.pos ? ', you are here' : '') + (reach[t] ? ', reachable this turn' : '') + (st.markers.indexOf(t) >= 0 ? ', road event' : '');
      if (e.getAttribute('aria-label') !== lbl) e.setAttribute('aria-label', lbl);
    });
    paintTokens();
    paintArrows();
    centerMap();
    clearTimeout(S.panT); S.panT = setTimeout(function () { if (S.root) centerMap(); }, 280);
  }
  function canMove() { var st = S.st; return (st.phase === 'day' || st.phase === 'march') && !st.turn.moved && !st.encounter && !st.pending; }

  // ---- tokens on the map (hero, patrols, hunters, sentries, ❓ markers, owned-district banners)
  function mtok(key, t, inner, cls) { return { key: key, t: t, html: inner, cls: cls }; }
  function pieceTok(o) {
    var p = Object.assign({ id: o.id, side: 'p1', army: o.army, cls: o.cls || 'P', char: o.char || null, hp: 1, maxHp: 1, stars: 0, moved: false, armour: false,
      promoted: false, turncoat: false, status: {}, lastStand: false, guard: 0, exhausted: false }, o.skin ? { skin: o.skin } : {});
    return BC.board.tokenNode(p, { mini: true }).outerHTML;
  }
  function paintTokens() {
    var st = S.st, layer = S.root.querySelector('.cmp-tokens'); if (!layer) return;
    var list = [];
    st.markers.forEach(function (t) { list.push(mtok('mk-' + t, t, '<svg class="coin" viewBox="0 0 24 24"><use href="#m-coin"/></svg>', 'mk')); });
    Object.keys(st.districts).forEach(function (t) { if (st.districts[t] === 'player') list.push(mtok('fl-' + t, t, icon('v-banner'), 'flag')); else if (st.districts[t] === 'bandit') list.push(mtok('fl-' + t, t, icon('cr-bandit'), 'flag bandit')); });
    R().REGION1.sentries.forEach(function (t) { list.push(mtok('se-' + t, t, pieceTok({ id: 'se-' + t, army: 'matsuo', cls: 'P', skin: 'units/jp-ashigaru.webp' }), 'u sentry')); });
    C().patrolPositions(st).forEach(function (p) {
      list.push(mtok('pa-' + p.id, p.tile, pieceTok({ id: p.id, army: p.faction, cls: 'P', skin: 'units/jp-ashigaru.webp' }), 'u patrol' + (st.revealed[p.tile] ? '' : ' fogged')));
    });
    st.hunters.forEach(function (h) {
      list.push(mtok('hu-' + h.id, h.pos, pieceTok({ id: h.id, army: h.faction, cls: h.mounted ? 'N' : 'P', skin: 'units/jp-ashigaru.webp' }) + '<i class="pulse"></i>', 'u hunter'));
    });
    var hp = { id: 'hero', army: 'crew', cls: 'K', char: hero().char };
    list.push(mtok('hero', st.hero.pos, pieceTok(hp) + (st.hero.items.indexOf('horse') >= 0 ? '<i class="horse">' + icon('g-N') + '</i>' : ''), 'u hero'));
    var seen = {};
    list.forEach(function (m) {
      var e = layer.querySelector('[data-k="' + m.key + '"]');
      if (!e) { e = el('div', 'mt ' + m.cls); e.setAttribute('data-k', m.key); e.innerHTML = '<div class="mt-in">' + m.html + '</div>'; layer.appendChild(e); if (m.key.indexOf('hu-') === 0) e.classList.add('drop'); }
      else {
        if (e.className !== 'mt ' + m.cls) e.className = 'mt ' + m.cls;
        if (e._h !== m.html && e._h != null) e.firstChild.innerHTML = m.html;
      }
      e._h = m.html;
      var p = tc(m.t);
      e.style.setProperty('--c', p.c); e.style.setProperty('--r', p.r);
      e.dataset.t = m.t;
      seen[m.key] = true;
    });
    Array.prototype.slice.call(layer.children).forEach(function (e) { if (!seen[e.getAttribute('data-k')]) e.remove(); });
    // two units on one tile: nudge them apart
    var byTile = {};
    Array.prototype.slice.call(layer.querySelectorAll('.mt.u')).forEach(function (e) { (byTile[e.dataset.t] = byTile[e.dataset.t] || []).push(e); });
    Object.keys(byTile).forEach(function (t) {
      var arr = byTile[t];
      arr.forEach(function (e, i) { e.style.setProperty('--dx', arr.length > 1 ? ((i - (arr.length - 1) / 2) * 0.32).toFixed(2) : 0); e.style.setProperty('--dy', arr.length > 1 ? (i % 2 ? 0.12 : -0.12) : 0); });
    });
  }
  function centerOf(t) { var p = tc(t); return { x: p.c * 100 + 50, y: p.r * 100 + 50 }; }
  function arrowPath(tiles, cls, marker) {
    if (!tiles || tiles.length < 2) return '';
    var d = tiles.map(function (t, i) { var c = centerOf(t); return (i ? 'L' : 'M') + c.x + ',' + c.y; }).join(' ');
    return '<path class="' + cls + '" d="' + d + '" marker-end="url(#' + marker + ')"/>';
  }
  function paintArrows() {
    var st = S.st, svg = S.root.querySelector('.cmp-arrows'); if (!svg) return;
    var html = '<defs>' +
      '<marker id="ah-red" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ah red"/></marker>' +
      '<marker id="ah-east" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="ah east"/></marker>' +
      '<marker id="ah-west" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="ah west"/></marker>' +
      '<marker id="ah-brass" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="ah brass"/></marker></defs>';
    if (st.phase === 'day') C().patrolPositions(st).forEach(function (p) {
      var a = centerOf(p.tile), b = centerOf(p.next);
      var mx = a.x + (b.x - a.x) * 0.72, my = a.y + (b.y - a.y) * 0.72;
      html += '<path class="pa-arrow ' + p.faction + (st.revealed[p.tile] ? '' : ' fogged') + '" d="M' + (a.x + (b.x - a.x) * 0.3) + ',' + (a.y + (b.y - a.y) * 0.3) + ' L' + mx + ',' + my + '" marker-end="url(#ah-' + p.faction + ')"/>';
    });
    if (st.phase === 'day' || st.phase === 'march') C().hunterPlans(st).forEach(function (h) {
      if (h.path && h.path.length) html += arrowPath([h.pos].concat(h.path), 'hu-arrow', 'ah-red');
    });
    if (S.travelAsk && S.travelAsk.plan) {
      var P = S.travelAsk.plan;
      html += arrowPath(P.path, 'tr-arrow', 'ah-brass');
      var k = 0;
      P.legs.forEach(function (leg) { k++; var c = centerOf(leg[leg.length - 1]); html += '<g class="tr-stop"><circle cx="' + c.x + '" cy="' + (c.y - 30) + '" r="15"/><text x="' + c.x + '" y="' + (c.y - 24.5) + '">' + k + '</text></g>'; });
    }
    if (st.turn && st.turn.path && st.turn.path.length > 1 && st.turn.moved) html += arrowPath(st.turn.path, 'mv-trail', 'ah-brass');
    svg.innerHTML = html;
  }
  /** keep the hero visible above the sheet (phone): pan the map up when a taller sheet covers it */
  function centerMap() {
    var wrap = S.root.querySelector('.cmp-mapwrap'), map = S.root.querySelector('.cmp-map'); if (!wrap || !map) return;
    if (S.desk) { map.style.setProperty('--pan', '0px'); return; }
    var sheet = S.root.querySelector('.cmp-sheet');
    var wrapH = wrap.clientHeight, mapH = map.offsetHeight;
    var cover = sheet ? Math.max(0, sheet.getBoundingClientRect().top < wrap.getBoundingClientRect().bottom ? wrap.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top : 0) : 0;
    var visible = wrapH - cover, tile = tilePx();
    var focus = S.inspect || (S.st.encounter && S.st.encounter.tile) || S.st.hero.pos;
    var off = map.offsetTop, y = (tc(focus).r + 0.5) * tile + off;
    var pan = 0;
    if (off + mapH > visible) pan = Math.max(Math.min(0, visible / 2 - y), visible - mapH - off - 4);
    if (pan > 0) pan = 0;
    map.style.setProperty('--pan', Math.round(pan) + 'px');
    var capEl = wrap.querySelector('.map-cap');
    if (capEl) {
      var show = off + pan > 34;
      capEl.textContent = show ? 'Mino · ' + (DATES[S.st.day] || '') + ' · ' + weatherLine(S.st) : '';
      capEl.style.top = Math.max(4, (off + pan) / 2 - 9) + 'px';
    }
  }

  // =================================================================== objectives (mission tracker, ⌖ and map rings)
  function currentMission(st) {
    if (st.phase === 'march') return 'M5';
    return { 1: 'M1', 2: 'M2', 3: 'M3', 4: 'M4', 5: 'M6' }[st.day] || null;
  }
  function stepTiles(st, id) {
    var Q = R().MISSIONS[id] || R().JOBS[id], out = [];
    (Q.steps || []).forEach(function (s) {
      if (s.menu || s.at === '*') return;
      try { if (!C().holds(st, s.when)) return; } catch (e) { return; }
      (Array.isArray(s.at) ? s.at : [s.at]).forEach(function (t) { if (out.indexOf(t) < 0) out.push(t); });
    });
    return out;
  }
  function objectiveTiles(st) {
    var id = currentMission(st), main = [], side = [];
    if (id === 'M6') main = st.phase === 'day' ? ['B8', 'C9'] : [];
    else if (m2NeedsPass(st)) main = ['C9', 'B8'];     // GDD M2: the letter goes to Hiraoka (C9) for an audience pass first
    else if (id) main = stepTiles(st, id);
    Object.keys(R().JOBS).forEach(function (j) {
      var status = st.jobs[j];
      if (status === 'active') stepTiles(st, j).forEach(function (t) { if (side.indexOf(t) < 0) side.push(t); });
      else if (status === 'none' && st.knownJobs[j]) stepTiles(st, j).forEach(function (t) { if (side.indexOf(t) < 0) side.push(t); });
    });
    return { id: id, main: main, side: side.filter(function (t) { return main.indexOf(t) < 0; }) };
  }
  /** M2 with a letter in hand but no way past the Matsuo sentries yet (no audience pass, no rota) */
  function m2NeedsPass(st) {
    return currentMission(st) === 'M2' && st.missions.M2 === 'active' && !st.flags.m2delivered &&
      (st.intel || []).indexOf('audience') < 0 && (st.intel || []).indexOf('rota') < 0;
  }
  function objLabel(st, id, t) {
    if (SHORT[t]) return SHORT[t];
    var Q = R().MISSIONS[id] || R().JOBS[id], step = Q && (Q.steps || []).find(function (s) { return s.at === t; });
    if (step && step.speaker) return R().NPCS[step.speaker] ? R().NPCS[step.speaker].name : step.speaker;
    return TERRAIN_NAME[C().terrainAt(t)];
  }
  function trackerInfo(st) {
    var id = currentMission(st); if (!id) return null;
    var Q = R().MISSIONS[id], status = st.missions[id], o = objectiveTiles(st);
    var where = o.main.map(function (t) { return objLabel(st, id, t) + ' ' + t; }).join(' or ');
    var text;
    if (st.phase === 'march') text = st.missions.M5 === 'none' ? 'Choose your part in the night' : (where ? 'Reach ' + where : 'Lie low until dawn') + ' · ' + st.marchLeft + ' night turn' + (st.marchLeft === 1 ? '' : 's') + ' left';
    else if (id === 'M6') text = 'Stand on Matsuo Fort B8 or Hiraoka\'s Camp C9 when the Horse strikes';
    else if (m2NeedsPass(st)) text = 'Audience pass: Hiraoka C9, then the tent at Matsuo B8';
    else if (status === 'done') text = 'Done · side jobs and districts until Night';
    else if (status === 'failed') text = st.flags['lost_' + id] ? 'You fought, and lost · history moves on without your banner' : 'History happened without you';
    else if (where) text = (status === 'none' ? 'Start: ' : '') + where;
    else if (id === 'M4' && st.hour >= 5) text = 'Too late to choose a side at the Kuise';
    else text = 'Explore · rumours at the Fuwa-ya';
    return { id: id, title: Q.title, status: status, text: text, tile: o.main[0] || null };
  }

  // =================================================================== top bar
  function hourRing(st) {
    // 12 animal hours; Hare..Dog (3..10) are the day's turns, the rest is night
    var cur = st.phase === 'night' || st.phase === 'march' ? 11 + Math.max(0, 3 - (st.marchLeft || 0)) : 3 + Math.min(st.hour, 7);
    var segs = '', r1 = 15, r0 = 10;
    for (var i = 0; i < 12; i++) {
      var a0 = (i / 12) * Math.PI * 2 - Math.PI / 2 + 0.04, a1 = ((i + 1) / 12) * Math.PI * 2 - Math.PI / 2 - 0.04;
      var p = function (a, r) { return (18 + r * Math.cos(a)).toFixed(2) + ',' + (18 + r * Math.sin(a)).toFixed(2); };
      var night = i < 3 || i > 10;
      var state = (i % 12) === (cur % 12) ? 'cur' : (night ? 'night' : (i < cur ? 'past' : 'fut'));
      segs += '<path class="hr-' + state + '" d="M' + p(a0, r1) + ' A' + r1 + ',' + r1 + ' 0 0 1 ' + p(a1, r1) + ' L' + p(a1, r0) + ' A' + r0 + ',' + r0 + ' 0 0 0 ' + p(a0, r0) + 'Z"/>';
    }
    return '<svg class="hour-ring" viewBox="0 0 36 36" aria-hidden="true">' + segs + '<circle cx="18" cy="18" r="6.5" class="hr-core"/></svg>';
  }
  function heatPips(st, slam) {
    var names = ['Unknown', 'Noticed', 'Questioned', 'Hunted', 'Placarded', 'Kill-on-sight'];
    var s = '<span class="heat" data-heat="' + st.heat + '" aria-label="Heat ' + st.heat + ' of 5, ' + names[st.heat] + '" title="Heat ' + st.heat + ' · ' + names[st.heat] + '">';
    for (var i = 0; i < 5; i++) s += '<i class="hp' + (i < st.heat ? ' on' : '') + (slam && i >= slam[0] && i < slam[1] ? ' slam' : '') + '">' + icon('h-placard') + '</i>';
    return s + '</span>';
  }
  function topHTML(st, slam) {
    var h = st.hero, phaseLbl = st.phase === 'march' ? 'NIGHT MARCH' : st.phase === 'night' ? 'NIGHT' : st.phase === 'tent' ? 'HOUR OF THE HORSE' : hourName(st).toUpperCase();
    var wounds = '';
    for (var i = 0; i < h.maxWounds; i++) wounds += '<i class="wd' + (i < h.wounds ? ' on' : '') + '">' + icon('i-heart') + '</i>';
    var insp = '';
    for (var k = 0; k < R().INSP_MAX; k++) insp += '<i class="ins' + (k < h.insp ? ' on' : '') + '">' + icon('h-insp') + '</i>';
    var ti = trackerInfo(st);
    return '<button class="ib cmp-menu" data-act="menu" aria-label="Campaign menu">' + icon('i-menu') + '</button>' +
      '<span class="cmp-region"><b>Five Days to Sekigahara</b><small>' + esc(DATES[st.day] || '') + ' · ' + esc(weatherLine(st)) + '</small></span>' +
      '<button class="cmp-clock" data-act="clock" title="' + esc(DATES[st.day] || '') + '" aria-label="Day ' + st.day + ', ' + esc(phaseLbl) + (ti ? '. Mission ' + esc(ti.title) : '') + '">' + hourRing(st) + '<span class="clk-tx"><b>DAY ' + st.day + '</b><small>' + phaseLbl + '</small></span></button>' +
      '<span class="silver" aria-label="' + st.silver + ' silver">' + icon('h-mon') + '<b>' + st.silver + '</b></span>' +
      heatPips(st, slam) +
      '<span class="wounds" aria-label="Wounds ' + h.wounds + ' of ' + h.maxWounds + '">' + wounds + '<b class="cnt-n">' + icon('i-heart') + h.wounds + '</b></span>' +
      '<span class="insp" aria-label="Inspiration ' + h.insp + ' of 3">' + insp + '<b class="cnt-n">' + icon('h-insp') + h.insp + '</b></span>';
  }
  function weatherLine(st) {
    if (st.phase === 'march') return 'night march in the rain';
    if (st.phase === 'night') return 'night';
    if (C().fogNow(st)) return 'fog in the valley';
    if (st.day === 4) return 'rain';
    if (st.day === 5) return 'the fog lifts';
    return 'clear, cold';
  }
  function trackerHTML(st) {
    var ti = trackerInfo(st); if (!ti) return '';
    return '<span class="trk-id" data-status="' + ti.status + '">' + icon('i-scroll') + '<b>' + ti.id + ' · ' + esc(ti.title) + '</b></span>' +
      '<span class="trk-tx">' + esc(ti.text) + '</span>' +
      (ti.tile ? '<button class="ib trk-go" data-act="center" data-tile="' + ti.tile + '" aria-label="Show the objective on the map">' + icon('h-target') + '</button>' : '');
  }

  // =================================================================== option rows (encounters + locations)
  function optText(v) {
    if (v.kind === 'fight') return 'Skirmish' + (v.lineup ? ' · ' + (LINEUP_TITLE[v.lineup] || v.lineup) : '');
    if (v.kind === 'sure') return (v.price ? v.price + ' silver · ' : '') + 'sure' + (v.free ? '' : ' · uses your action');
    if (v.kind === 'leave') return v.special === 'leaveBoard' ? '2 turns off the board · Heat → 0' : 'close';
    if (v.kind === 'open') return 'mission';
    if (v.kind === 'bet') return 'even doubles it, odd loses it · 50%';
    return v.text;
  }
  /** the printed failure consequence of a roll option (GDD §6.13 risk tag), read from the option's data record */
  function rawOption(key) {
    var st = S.st, m = /^([os])(\d+)$/.exec(key || ''); if (!m || !st) return null;
    var i = +m[2], enc = st.encounter;
    if (m[1] === 's') { var L = R().LOCATIONS[st.hero.pos]; return L && L.services ? L.services[i] : null; }
    if (!enc) return null;
    if (enc.kind === 'enc') return (R().ENCOUNTERS[enc.id] || { options: [] }).options[i] || null;
    if (enc.kind === 'event') return (R().EVENTS[enc.id] || { options: [] }).options[i] || null;
    if (enc.kind === 'step') { var Q = R().MISSIONS[enc.id] || R().JOBS[enc.id], stp = Q && (Q.steps || []).find(function (x) { return x.id === enc.stepId; }); return stp ? stp.options[i] : null; }
    return null;
  }
  function failText(key) {
    var o = rawOption(key); if (!o || !o.fail || !o.fail.length) return '';
    var out = [];
    o.fail.forEach(function (e) {
      if (e === 'fightNow') { out.push('a fight'); return; }
      for (var k = 0; k < EFFECT_LABEL.length; k++) { var m = EFFECT_LABEL[k][0].exec(e); if (m) { out.push(EFFECT_LABEL[k][1](m)[0]); return; } }
    });
    return out.join(', ');
  }
  /** fight rows print their stakes like check rows (GDD §4.17 / §6.13): what a win moves, what a loss costs */
  var STAKE_LABEL = { enterB8: 'into the fort', hunterRemoved: 'the hunter is gone', itemRollBandit: 'loot roll', itemRoll: 'loot roll', pass: 'passed' };
  function stakeLabels(list) {
    var out = [];
    (list || []).forEach(function (e) {
      if (STAKE_LABEL[e]) { out.push(STAKE_LABEL[e]); return; }
      if (e.charAt(0) === '@' || /^(flag|mission|job|intel-|roadblock-|move):/.test(e)) return;
      for (var k = 0; k < EFFECT_LABEL.length; k++) { var m = EFFECT_LABEL[k][0].exec(e); if (m) { out.push(EFFECT_LABEL[k][1](m)[0]); return; } }
    });
    return out.filter(function (x, i) { return out.indexOf(x) === i; });
  }
  function fightStakes(v) {
    var raw = rawOption(v.key), f = (raw && raw.fight) || {}, id = f.lineup || v.lineup, L = id && R().LINEUPS[id];
    if (!L) return null;
    var win = stakeLabels((f.win || []).concat(L.spoils || [])), lose = L.finale ? ['you rise and fight again'] : ['−1 Wound', 'crew left on the field are taken'].concat(stakeLabels(f.lose));
    return { win: win.length ? win.join(' · ') : 'the way is clear', lose: lose.join(' · ') };
  }
  function optRow(v, opts) {
    opts = opts || {};
    var dis = v.disabled, ic = VERB_ICON[v.kind === 'open' ? 'open' : v.verb] || 'i-info', stk = null;
    var right = '';
    if (v.kind === 'roll' || v.kind === 'contest' || v.kind === 'opposed') right = '<span class="opt-p" data-band="' + oddsBand(v.p) + '"><b>' + pct(v.p) + '</b><small>%</small></span>';
    else if (v.kind === 'fight') right = '<span class="opt-tag fight">' + icon('i-swords') + '</span>';
    else if (v.kind === 'bet') right = '<span class="opt-p" data-band="bad"><b>50</b><small>%</small></span>';
    else if (v.kind === 'sure' && v.price) right = '<span class="opt-tag price">' + icon('h-mon') + v.price + '</span>';
    else if (v.kind === 'sure') right = '<span class="opt-tag sure">sure</span>';
    else if (v.kind === 'open') right = '<span class="opt-tag open">' + icon('i-play') + '</span>';
    var label = v.label.replace(/^✦\s*/, '');
    var html = '<div class="opt" data-k="' + esc(v.key) + '" data-kind="' + v.kind + '"' + (dis ? ' data-dis="1"' : '') + (v.insp ? ' data-insp="1"' : '') + '>' +
      '<button class="opt-main" data-act="opt" data-key="' + esc(v.key) + '"' + (dis ? ' aria-disabled="true" data-why="' + esc(v.reason || 'Not now') + '"' : '') + '>' +
      '<span class="opt-ic">' + icon(ic) + (opts.num && opts.num <= 10 ? '<kbd>' + (opts.num % 10) + '</kbd>' : '') + '</span>' +
      '<span class="opt-tx"><b>' + (v.insp ? '<i class="spark">✦</i> ' : '') + esc(label) + '</b><small>' + esc(dis ? v.reason : optText(v)) + '</small>' +
      (!dis && (v.kind === 'roll' || v.kind === 'contest' || v.kind === 'opposed') && failText(v.key) ? '<small class="risk">⚠ on a fail: ' + esc(failText(v.key)) + '</small>' : '') +
      (!dis && v.kind === 'fight' && (stk = fightStakes(v)) ? '<small class="win">win: ' + esc(stk.win) + '</small><small class="risk">⚠ lose: ' + esc(stk.lose) + '</small>' : '') + '</span>' + right + '</button>';
    if ((v.kind === 'roll' || v.kind === 'contest' || v.kind === 'opposed') && !dis) html += '<span class="opt-bar" data-band="' + oddsBand(v.p) + '"><i style="--p:' + v.p + '"></i></span>';
    var extras = '';
    if (!dis && v.sakeAvailable) extras += '<button class="chipb' + (S.sake ? ' on' : '') + '" data-act="sake" aria-pressed="' + S.sake + '">Sake +2</button>';
    if (!dis && v.skillAdvantage) extras += '<button class="chipb' + (S.adv ? ' on' : '') + '" data-act="adv" aria-pressed="' + S.adv + '">✦ The Whole Room Watches · 2d20</button>';
    if (!dis && v.kind === 'bet') for (var b = 1; b <= v.betMax; b++) extras += '<button class="chipb' + (S.bet === b ? ' on' : '') + '" data-act="stake" data-v="' + b + '">Bet ' + b + '</button>';
    if (extras) html += '<span class="opt-x">' + extras + '</span>';
    html += '<span class="opt-roll" hidden></span></div>';
    return html;
  }

  // =================================================================== location sheet
  function shopGroup(opts) { return opts.filter(function (v) { return (v.verb === 'buy' || v.verb === 'recruit') && v.kind === 'sure'; }); }
  function peekOptions(sh) {
    var opts = sh.options || [];
    var shop = shopGroup(opts), rest = opts.filter(function (v) { return shop.indexOf(v) < 0 && v.kind !== 'leave'; });
    rest.sort(function (a, b) { return (a.disabled ? 1 : 0) - (b.disabled ? 1 : 0) || (a.kind === 'open' ? -1 : 0) - (b.kind === 'open' ? -1 : 0); });
    var cards = rest.slice(0, 3).map(function (v) {
      var sub = v.kind === 'roll' ? 'need ' + v.need + '+ · ' + pct(v.p) + '%' : v.kind === 'fight' ? 'skirmish' : v.kind === 'open' ? 'mission' : v.kind === 'sure' ? (v.price ? v.price + ' silver' : 'sure') : v.kind === 'contest' || v.kind === 'opposed' ? pct(v.p) + '%' : '';
      return '<button class="pk" data-act="opt" data-key="' + esc(v.key) + '"' + (v.disabled ? ' aria-disabled="true" data-why="' + esc(v.reason || '') + '"' : '') + ' data-band="' + (v.p != null ? oddsBand(v.p) : 'none') + '">' +
        '<span class="pk-v">' + icon(VERB_ICON[v.kind === 'open' ? 'open' : v.verb] || 'i-info') + '<b>' + esc(v.kind === 'open' ? 'Talk' : VERB_NAME[v.verb] || cap(v.verb)) + '</b></span>' +
        '<small class="pk-l">' + esc(v.label.replace(/^✦\s*/, '')) + '</small><small class="pk-s">' + esc(v.disabled ? v.reason : sub) + '</small></button>';
    });
    if (shop.length) cards.splice(Math.min(cards.length, 2), 0, '<button class="pk shop" data-act="sheet" data-v="half"><span class="pk-v">' + icon('v-bag') + '<b>Shop</b></span><small class="pk-l">' + shop.length + ' for sale</small><small class="pk-s">from ' + Math.min.apply(null, shop.map(function (v) { return v.price || 0; })) + ' silver</small></button>');
    return cards.slice(0, S.compact ? 2 : 3);
  }
  function locHead(sh, st) {
    var t = sh.tile, L = R().LOCATIONS[t];
    var name = L ? L.name : TERRAIN_NAME[C().terrainAt(t)];
    var sub = [];
    if (t === st.hero.pos) {
      if (st.phase === 'march') sub.push('Night march · move 2 · Sneak +1');
      else if (canMove()) sub.push('Tap a glowing tile to move');
      else if (st.turn.acted) sub.push('You have acted · end the turn');
      else sub.push(C().isSanctuary(t) ? 'Sanctuary · no fighting, no hunters' : 'One action, then end the turn');
    }
    return '<div class="sh-head"><span class="sh-tile">' + t + '</span><span class="sh-name"><b>' + esc(name) + '</b>' + (L ? ownerChip(sh.owner) : '') + '</span>' +
      '<small class="sh-sub">' + esc(sub.join(' · ')) + '</small></div>';
  }
  function npcChips(sh) {
    if (!sh.npcs || !sh.npcs.length) return '';
    return '<div class="npcs">' + sh.npcs.map(function (n) {
      var art = charArt(n.char), rim = n.faction || 'none';
      return '<button class="npc" data-act="npc" data-id="' + n.id + '">' + face(art, rim, { mono: n.name.replace(/^(Headman|Priest|O-)\s*/, '').charAt(0), alt: n.name }) +
        '<span class="npc-tx"><b>' + esc(n.name) + '</b><small>' + esc(n.role || (n.tic ? 'tic: ' + n.tic : '')) + '</small></span></button>';
    }).join('') + '</div>';
  }
  function locationHTML(st, mode) {
    var sh = C().sheet(st);
    var L = R().LOCATIONS[sh.tile];
    if (mode === 'peek') {
      var cards = peekOptions(sh);
      return locHead(sh, st) + (cards.length ? '<div class="pks">' + cards.join('') + '</div>' : '<p class="pk-empty">' + esc(sh.closed ? 'HQ closed to you.' : emptyLine(sh.tile)) + '</p>') + actionRow(st);
    }
    var opts = sh.options || [], shopAll = shopGroup(opts), here = opts.filter(function (v) { return shopAll.indexOf(v) < 0; });
    var hire = shopAll.filter(function (v) { return v.verb === 'recruit'; }), shop = shopAll.filter(function (v) { return v.verb !== 'recruit'; });
    var n = 0;
    var html = locHead(sh, st) +
      (sh.sentence ? '<p class="sh-sentence">' + esc(sh.sentence) + '</p>' : (L && !st.revealed[sh.tile] ? '<p class="sh-sentence">Unexplored.</p>' : '')) +
      (sh.closed ? '<p class="sh-closed">' + icon('i-lock') + ' HQ closed to you · ' + esc(FACTION_SHORT[sh.closed]) + ' Standing −2 or lower</p>' : '') +
      npcChips(sh) +
      (hire.length ? '<h4 class="sh-h hire-h">' + icon('v-banner') + 'Hire <small>crew ' + st.crew.length + '/7 · hiring does not use your action</small></h4><div class="hire-row">' +
        hire.map(function (v) { return hireCard(v, S.desk ? ++n : 0); }).join('') + '</div>' : '') +
      (here.length ? '<div class="opts">' + here.map(function (v) { return optRow(v, { num: S.desk ? ++n : 0 }); }).join('') + '</div>' : '') +
      (shop.length ? (S.desk
        ? '<details class="shop-d"' + (S.shopOpen ? ' open' : '') + '><summary class="sh-h">' + icon('v-bag') + 'Shop · ' + shop.length + ' for sale <small>buying does not use your action</small></summary><div class="opts shop">' + shop.map(function (v) { return optRow(v, { num: ++n }); }).join('') + '</div></details>'
        : '<h4 class="sh-h">' + icon('v-bag') + 'Shop <small>buying is free · it does not use your action</small></h4><div class="opts shop">' + shop.map(function (v) { return optRow(v, { num: 0 }); }).join('') + '</div>') : '') +
      (!here.length && !shop.length && !hire.length ? '<p class="sh-empty">' + esc(emptyLine(sh.tile)) + '</p>' : '') +
      actionRow(st);
    return html;
  }
  /** a recruit offer drawn as a crew card: art, class, level, price (the Clash-Royale layer: you are adding to a deck) */
  function hireCard(v, num) {
    var raw = rawOption(v.key), m = null;
    (raw && raw.ok || []).some(function (e) { m = /^crew:(\w+)@(\d)$/.exec(e); return !!m; });
    var C_ = m && R().CREW[m[1]], lvl = m ? +m[2] : 1;
    var art = C_ ? (C_.skin || (C_.char && DD().CHARACTERS[C_.char] && DD().CHARACTERS[C_.char].token) || BC.board.CLASS_ART.tokugawa[C_.cls]) : 'units/jp-ashigaru.webp';
    var dis = v.disabled;
    return '<button class="hire-card" data-act="opt" data-key="' + esc(v.key) + '"' + (dis ? ' aria-disabled="true" data-why="' + esc(v.reason || 'Not now') + '"' : '') + ' data-rarity="' + (C_ ? C_.rarity : 'common') + '">' +
      '<span class="hc-art">' + portrait(art, { alt: '' }) + '<i class="hc-cls"><svg class="ic"><use href="#g-' + (C_ ? C_.cls : 'P') + '"/></svg></i>' + (num && num <= 10 ? '<kbd>' + (num % 10) + '</kbd>' : '') + '</span>' +
      '<b class="hc-name">' + esc(C_ ? (C_.fieldName || C_.name) : v.label) + '</b>' +
      '<small class="hc-sub">L' + lvl + ' ' + esc(C_ ? DD().CLASSES[C_.cls].name : '') + '</small>' +
      '<span class="hc-price">' + (dis ? esc(v.reason || '') : icon('h-mon') + (v.price || 0) + ' silver') + '</span></button>';
  }
  /** nearest tile that hires crew (for the empty crew slot) */
  function nearestHire(st) {
    var best = null, bd = 99, here = tc(st.hero.pos);
    Object.keys(R().LOCATIONS).forEach(function (t) {
      var L = R().LOCATIONS[t];
      if (!(L.services || []).some(function (x) { return x.verb === 'recruit'; })) return;
      var c = tc(t), d = Math.abs(c.c - here.c) + Math.abs(c.r - here.r);
      if (d < bd) { bd = d; best = t; }
    });
    return best;
  }
  function emptyLine(t) {
    var k = C().terrainAt(t);
    return { R: 'The road. Carts, refugees and somebody\'s spy.', P: 'October stubble and drying racks. Nobody here but crows.', F: 'Cedar and bamboo. A good place not to be seen.',
      M: 'Bare ridge and wind. You can see three armies from here.', L: 'Nothing to do here right now.' }[k] || '';
  }
  function actionRow(st) {
    var crewN = st.crew.length, decs = C().decisions(st);
    var endLabel = st.phase === 'march' ? 'End night turn' : canMove() ? 'Stay & end' : 'End turn';
    return '<div class="sh-actions">' +
      '<button class="btn ghost sm" data-act="tab" data-v="standing">' + icon('h-scale') + '<span>Standing</span></button>' +
      '<button class="btn ghost sm" data-act="tab" data-v="crew">' + icon('h-crew') + '<span>Crew ' + crewN + '/7</span>' + (decs.length ? '<i class="dotn">' + decs.length + '</i>' : '') + '</button>' +
      (st.phase === 'day' && st.hour < 7 && !st.encounter ? '<button class="btn sm wait" data-act="wait-night" title="End quiet turns until Night (stops at any encounter)">' + icon('h-moon') + '<span>Until Night</span></button>' : '') +
      '<button class="btn sm end" data-act="end">' + icon('h-end') + '<span>' + endLabel + '</span></button></div>';
  }

  /** a roll waiting for Reroll / Accept that is not on screen as an animation (after a reload, or after leaving and coming back):
      draw it statically, so the save can always move on */
  function pendingHTML(st) {
    var P = st.pending; if (!P || S.pendingResolve) return '';
    var res = P.res || {}, face = res.face, need = res.need;
    var label = 'Your check';
    if (P.where === 'tent') label = 'The Tent Check · ' + (P.side === 'east' ? 'for the East' : 'for the West');
    else { var v = (C().options(st) || []).find(function (x) { return x.key === P.key; }); if (v && v.label) label = v.label.replace(/^✦\s*/, ''); }
    return '<div class="pend" role="group" aria-label="A roll is waiting">' +
      '<b class="pend-h">' + icon('v-die') + esc(label) + '</b>' +
      '<span class="opt-roll pend-roll"><span class="dice">' + dieHTML(face, res.nat === 1 ? 'nat1' : '') + '</span>' +
      '<span class="cr-chips"><i class="ch face">' + esc(face) + '</i>' + (need ? '<i class="ch tot">need ' + need + '+</i>' : '') + '</span>' +
      '<span class="cr-stamp in"><b class="no">✕ ' + (res.nat === 1 ? 'FUMBLE' : 'FAILED') + '</b></span>' +
      '<span class="cr-btns">' + (P.canReroll ? '<button class="btn sm reroll" data-act="reroll">✦ Reroll · ' + st.hero.insp + ' left</button>' : '') +
        (P.canSkill ? '<button class="btn sm reroll" data-act="skill">I Do Not Bargain · Heat +1</button>' : '') +
        '<button class="btn ghost sm" data-act="accept">Accept</button></span></span></div>';
  }

  // =================================================================== encounter sheet
  function encPortrait(sh) {
    var art = charArt(sh.char), rim = sh.faction || 'none';
    if (!art && sh.speaker && sh.faction) art = 'units/jp-ashigaru.webp';
    if (sh.kind === 'event') return '<span class="enc-ev">' + icon('v-die') + '</span>';
    if (!art && !sh.speaker) return '<span class="enc-ev">' + icon(S.st.phase === 'march' ? 'h-moon' : 'i-scroll') + '</span>';
    return face(art, rim, { cls: 'big', mono: (sh.speaker || '?').charAt(0), alt: sh.speaker || '' });
  }
  function encounterHTML(st) {
    var sh = C().sheet(st);
    var title = sh.title || (sh.kind === 'enc' ? encTitle(sh) : '');
    var standing = sh.faction && st.standing[sh.faction] != null && st.standingSeen[sh.faction] ? '<i class="std">' + esc(FACTION_SHORT[sh.faction]) + ' ' + sign(st.standing[sh.faction]) + '</i>' : '';
    var key = st.encounter.kind + ':' + st.encounter.id + ':' + (st.encounter.stepId || '') + ':' + st.encounter.tile;
    var typed = S.typed[key];
    var line = sh.line || '';
    var n = 0;
    return '<div class="enc" data-kind="' + sh.kind + '">' +
      '<div class="enc-head">' + encPortrait(sh) + '<span class="enc-id">' + (title ? '<small class="enc-title">' + esc(title) + '</small>' : '') +
      '<b>' + esc(sh.speaker || (sh.kind === 'event' ? 'On the road' : '')) + '</b>' +
      '<span class="enc-meta">' + (sh.faction ? ownerChip(sh.faction) : '') + standing + (st.heat ? '<i class="std heat-t">Heat ' + st.heat + '</i>' : '') + '<i class="std">' + st.encounter.tile + '</i></span></span></div>' +
      (line ? '<p class="enc-line" data-act="typed" data-key="' + esc(key) + '"' + (typed ? '' : ' data-typing="1"') + '>' + (typed ? esc(line) : '') + '</p>' : '') +
      '<div class="opts">' + sh.options.map(function (v) { return optRow(v, { num: S.desk ? ++n : 0 }); }).join('') + '</div>' +
      '</div>';
  }
  function encTitle(sh) {
    return { patrolEast: 'Aoi patrol', patrolWest: 'Daiichi patrol', hunter: 'Hunter', eliteSquad: 'Elite squad', sentry: 'Matsuo sentry', checkpoint: 'Checkpoint', denBoss: 'Genba\'s Den' }[sh.id] || '';
  }

  // =================================================================== tent scene (Hour of the Horse)
  function tentHTML(st) {
    var opts = [['east', 'talk'], ['east', 'intimidate'], ['west', 'talk'], ['west', 'intimidate']].map(function (o) {
      var T = C().tentTerms(st, o[0], o[1]);
      var v = { key: 'tent:' + o[0] + ':' + o[1], verb: o[1], kind: 'roll', p: T.p, need: T.need, text: T.text,
        label: (o[0] === 'east' ? 'For the East · "At Ōtani."' : 'For the West · "At the red armour."') + (o[1] === 'talk' ? ' (argue)' : ' (threaten)') };
      return optRow(v);
    }).join('');
    return '<div class="enc tent"><div class="enc-head">' + face(charArt('kobayakawa'), 'matsuo', { cls: 'big', alt: 'Kobayakawa Hideaki' }) +
      '<span class="enc-id"><small class="enc-title">The Tent Scene · Matsuo Scale ' + sign(st.scale) + '</small><b>Kobayakawa Hideaki</b><span class="enc-meta">' + ownerChip('matsuo') + '<i class="std">DC 14</i></span></span></div>' +
      '<p class="enc-line">' + esc(R().TENT.intro) + ' "' + esc(R().LINES['hideaki.tent']) + '"</p>' +
      '<p class="sh-note">Argue for a side. Success: you choose the finale. Failure: Hideaki freezes and history decides.</p>' +
      '<div class="opts">' + opts + '</div></div>';
  }

  // =================================================================== decisions (over-full crew/slots/stratagems, stat points, chest XP)
  /** crew cards that can train right now (enough XP and silver, standing at an owned district or the Fuwa-ya) */
  function trainHTML(st) {
    if (st.phase === 'skirmish' || st.encounter) return '';
    var ready = st.crew.filter(function (c) { return c.lvl < 5 && !C().levelUpBlocked(st, c.uid); });
    if (!ready.length) return '';
    return '<div class="dec train"><b>' + icon('h-crew') + 'Your crew can train here</b><span class="dec-row">' + ready.map(function (c) {
      var nx = R().LEVELS[c.lvl + 1], C_ = crewCard(c), sk = C_.skill && nx.skill ? ' · unlocks ' + skillName(C_.skill) : nx.hp ? ' · +1♥' : '';
      return '<button class="chipb" data-act="levelup" data-v="' + c.uid + '">' + esc(crewName(c)) + ' → L' + (c.lvl + 1) + ' · ' + nx.silver + ' silver' + esc(sk) + '</button>';
    }).join('') + '</span></div>';
  }
  function decisionsHTML(st) {
    var d = C().decisions(st), tr = trainHTML(st); if (!d.length) return tr ? '<div class="decs">' + tr + '</div>' : '';
    return '<div class="decs">' + tr + d.map(function (x) {
      if (x.kind === 'stat') return '<div class="dec"><b>' + icon('h-insp') + 'A stat point to spend (' + x.points + ')</b><span class="dec-row">' +
        ['steel', 'shadow', 'tongue', 'eye'].map(function (k) { return '<button class="chipb" data-act="stat" data-v="' + k + '">' + k.toUpperCase() + ' ' + sign(st.hero.stats[k]) + '</button>'; }).join('') + '</span></div>';
      if (x.kind === 'xp') return '<div class="dec"><b>' + icon('h-crew') + '+' + x.amount + ' XP from the Mission Chest · give it to</b><span class="dec-row">' +
        st.crew.map(function (c) { return '<button class="chipb" data-act="xp" data-v="' + c.uid + '">' + esc(crewName(c)) + ' L' + c.lvl + '</button>'; }).join('') + '</span></div>';
      if (x.kind === 'releaseCrew') return '<div class="dec warn"><b>' + icon('h-crew') + 'Seven is the most you can feed · release ' + x.over + '</b><span class="dec-row">' +
        st.crew.map(function (c) { return '<button class="chipb' + (S.armRelease === c.uid ? ' on' : '') + '" data-act="release" data-v="' + c.uid + '">' + (S.armRelease === c.uid ? 'Tap again: ' : '') + esc(crewName(c)) + ' L' + c.lvl + '</button>'; }).join('') + '</span></div>';
      if (x.kind === 'dropItem') return '<div class="dec warn"><b>' + icon('h-bag') + 'Six slots · drop ' + x.over + '</b><span class="dec-row">' +
        st.hero.items.filter(function (i) { return R().ITEMS[i].slot; }).map(function (i) { return '<button class="chipb" data-act="drop" data-v="' + i + '">' + esc(R().ITEMS[i].name) + '</button>'; }).join('') + '</span></div>';
      if (x.kind === 'discardStrat') return '<div class="dec warn"><b>' + icon('i-cloud') + 'Two stratagems at most · discard ' + x.over + '</b><span class="dec-row">' +
        st.stratagems.map(function (s) { return '<button class="chipb" data-act="discard" data-v="' + s + '">' + esc(R().STRATAGEMS[s].name) + '</button>'; }).join('') + '</span></div>';
      return '';
    }).join('') + '</div>';
  }

  // =================================================================== tabs: crew · inventory · journal · standing
  function crewHTML(st) {
    var levels = R().LEVELS;
    var h = st.hero, H = hero();
    var heroRow = '<div class="crew-card hero-card">' + face(charArt(H.char), 'hero', { badge: 'K', alt: H.name }) +
      '<span class="cc-body"><b>' + esc(H.name) + '</b><small>Hero · King on the skirmish board · L' + R().HERO_LEVEL(h.stats.steel) + ' · ' + h.wounds + '/' + h.maxWounds + ' Wounds</small>' +
      '<span class="cc-stats">' + ['steel', 'shadow', 'tongue', 'eye'].map(function (k) { return '<i><small>' + k.toUpperCase() + '</small><b>' + sign(h.stats[k]) + '</b></i>'; }).join('') + '</span>' +
      '<small class="cc-skill"><b>' + esc(skillName(H.skirmishSkill)) + '</b> · ' + esc(R().SKILLS[H.skirmishSkill].text) + '</small></span></div>';
    var rows = st.crew.map(function (c) {
      var C_ = crewCard(c), next = levels[c.lvl + 1], why = C().levelUpBlocked(st, c.uid);
      var pips = '';
      if (next) { for (var i = 0; i < next.xp; i++) pips += '<i class="xp' + (i < c.xp ? ' on' : '') + '"></i>'; }
      var sk = C_.skill ? R().SKILLS[C_.skill] : null;
      return '<div class="crew-card" data-rarity="' + C_.rarity + '"' + (c.lvl >= 5 ? ' data-gold="1"' : '') + '>' + face(crewArt(c), 'hero', { badge: C_.cls, alt: crewName(c) }) +
        '<span class="cc-body"><b>' + esc(crewName(c)) + ' <i class="lv">L' + c.lvl + '</i></b><small>' + esc(cap(C_.rarity)) + ' ' + esc(DD().CLASSES[C_.cls].name) + (c.lvl >= 4 ? ' · +1♥' : '') + '</small>' +
        (next ? '<span class="xps" aria-label="' + c.xp + ' of ' + next.xp + ' XP">' + pips + '<small>' + c.xp + '/' + next.xp + ' XP</small></span>' : '<small class="cc-max">Max level · gold rim</small>') +
        (sk ? '<small class="cc-skill' + (c.lvl >= 3 ? '' : ' locked') + '"><b>' + esc(sk.name) + '</b>' + (c.lvl >= 3 ? ' · ' + esc(sk.text) : ' · unlocks at L3') + '</small>' : '') +
        '</span><span class="cc-acts">' + (next ? '<button class="btn sm" data-act="levelup" data-v="' + c.uid + '"' + (why ? ' aria-disabled="true" data-why="' + esc(why) + '"' : '') + '>L' + (c.lvl + 1) + ' · ' + next.silver + icon('h-mon') + '</button>' : '') +
        '</span><button class="link cc-release' + (S.armRelease === c.uid ? ' armed' : '') + '" data-act="release" data-v="' + c.uid + '">' + (S.armRelease === c.uid ? 'Tap again to release ' + esc(crewName(c)) : 'Release…') + '</button></div>';
    }).join('');
    var upkeep = Math.max(0, Math.floor(st.crew.length / 2) - (st.districts.C6 === 'player' ? 1 : 0));
    var ht = st.crew.length < R().CREW_MAX ? nearestHire(st) : null;
    var slot = ht ? '<button class="crew-card crew-slot" data-act="center" data-tile="' + ht + '"><span class="cs-plus">+</span><span class="cc-body"><b>Empty slot · ' + st.crew.length + '/' + R().CREW_MAX + '</b><small>Hire at ' + esc(R().LOCATIONS[ht].districtName || R().LOCATIONS[ht].name) + ' ' + ht + ' · ashigaru from 2 silver</small></span></button>' : '';
    return (S.desk ? '' : decisionsHTML(st)) + heroRow + (rows || '<p class="sh-empty">No crew yet. O-Tsuru gives two ashigaru for M1; the Fuwa-ya and Tarui hire more.</p>') + slot +
      '<p class="sh-note">Upkeep ' + upkeep + ' silver each Night · crew train at an owned district or the Fuwa-ya · +1 XP per capture, +1 each for a won skirmish.</p>';
  }
  function skillName(id) { return (R().SKILLS[id] || { name: id }).name; }
  function inventoryHTML(st) {
    var h = st.hero, I = R().ITEMS, slots = h.items.filter(function (i) { return I[i].slot; });
    var items = h.items.map(function (id, i) {
      var it = I[id], usable = it.use && st.phase !== 'skirmish';
      return '<div class="inv"><b>' + esc(it.name) + (id === 'arquebus' ? ' <small>' + h.shots + ' shot' + (h.shots === 1 ? '' : 's') + '</small>' : '') + '</b><small>' + esc(itemText(id)) + '</small>' +
        '<span class="inv-acts">' + (usable ? '<button class="btn sm" data-act="use" data-v="' + id + '">Use</button>' : '') + '<button class="link" data-act="drop" data-v="' + id + '">Drop</button></span></div>';
    }).join('');
    var intel = st.intel.map(function (id) { var x = R().INTEL[id]; return '<div class="inv intel"><b>' + icon('i-scroll') + esc(x.name) + '</b><small>' + esc(x.text) + '</small></div>'; }).join('');
    if (st.flags.timuraji) intel += '<div class="inv intel relic"><b>' + icon('h-insp') + 'The Timuraji</b><small>An ivory elephant, warm as a hand. Whoever holds it at sunset writes the chronicle.</small></div>';
    var strats = st.stratagems.map(function (id) { var x = R().STRATAGEMS[id]; return '<div class="inv strat"><b>' + icon('i-cloud') + esc(x.name) + '</b><small>' + esc(x.text) + '</small><span class="inv-acts"><button class="link" data-act="discard" data-v="' + id + '">Discard</button></span></div>'; }).join('');
    var invOpts = C().inventoryOptions(st).map(function (o) { return optRow({ key: 'inv:' + o.key, verb: o.verb, kind: 'roll', p: o.p, need: o.need, label: o.label, text: o.text, disabled: o.disabled, reason: o.reason }); }).join('');
    return (S.desk ? '' : decisionsHTML(st)) +
      '<h4 class="sh-h">' + icon('h-bag') + 'Items <small>' + slots.length + ' / ' + R().INVENTORY_SLOTS + ' slots</small></h4>' + (items || '<p class="sh-empty">Nothing but a sword and a debt.</p>') +
      (invOpts ? '<div class="opts">' + invOpts + '</div>' : '') +
      '<h4 class="sh-h">' + icon('i-cloud') + 'Stratagems <small>' + st.stratagems.length + ' / 2 · played in a skirmish card slot</small></h4>' + (strats || '<p class="sh-empty">None. Charms at Mogusa, blessings at Nangū.</p>') +
      '<h4 class="sh-h">' + icon('i-scroll') + 'Intel & letters</h4>' + (intel || '<p class="sh-empty">No letters, no secrets. Yet.</p>');
  }
  function itemText(id) {
    return { moxa: 'Heal 1 Wound, any time outside a skirmish.', sake: '+2 to one Talk with ashigaru, villagers or ferrymen.', hat: '−1 Heat.', smoke: 'Auto-succeed one Flee.',
      pass: 'Auto-pass one checkpoint or patrol at Heat ≤ 2.', horse: '+1 step a turn. Lost if you Fall.', arquebus: 'Intimidate +2. In a skirmish, one shot ≤ 3 squares at +2 MOD; the hero does not move.' }[id] || '';
  }
  function journalHTML(st) {
    var M_ = R().MISSIONS, J = R().JOBS;
    var ms = Object.keys(M_).map(function (id) {
      var s = st.missions[id], cur = currentMission(st) === id;
      return '<li data-status="' + s + '"' + (cur ? ' class="cur"' : '') + '><b>' + id + '</b><span>' + esc(M_[id].title) + '</span><i>' + esc({ none: cur ? 'today' : '—', active: 'active', done: 'done', failed: st.flags['lost_' + id] ? 'lost' : 'missed' }[s]) + '</i></li>';
    }).join('');
    var js = Object.keys(J).filter(function (id) { return st.jobs[id] !== 'none' || st.knownJobs[id]; }).map(function (id) {
      var at = J[id].at || (J[id].giverByHero && J[id].giverByHero[st.hero.id]);
      return '<li data-status="' + st.jobs[id] + '"><b>' + id + '</b><span>' + esc(J[id].title) + (at ? ' · ' + esc(SHORT[at] || at) + ' ' + at : '') + '</span><i>' + esc({ none: 'heard of', active: 'active', done: 'done', failed: 'failed' }[st.jobs[id]]) + '</i></li>';
    }).join('');
    var log = st.log.slice(-40).reverse().map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('');
    return '<h4 class="sh-h">' + icon('i-scroll') + 'Missions</h4><ul class="jr">' + ms + '</ul>' +
      '<h4 class="sh-h">' + icon('i-flag') + 'Side jobs <small>rumours at the Fuwa-ya reveal more</small></h4>' + (js ? '<ul class="jr">' + js + '</ul>' : '<p class="sh-empty">No rumours yet.</p>') +
      '<h4 class="sh-h">' + icon('h-book') + 'Chronicle</h4><ul class="jlog">' + log + '</ul>';
  }
  function standingHTML(st) {
    var bars = ['east', 'west', 'matsuo'].filter(function (f) { return st.standingSeen[f]; }).map(function (f) {
      var v = st.standing[f], cells = '';
      for (var i = -3; i <= 3; i++) cells += '<i class="sc' + (i === 0 ? ' z' : '') + (v !== 0 && ((v > 0 && i > 0 && i <= v) || (v < 0 && i < 0 && i >= v)) ? ' on' : '') + '"></i>';
      var tag = v >= 2 ? 'trusted · free checkpoints, −1 at their shops' : v <= -3 ? 'bounty · Heat never below 2' : v <= -2 ? 'enemy · patrols attack, HQ closed' : '';
      return '<div class="stb" data-f="' + f + '">' + crest(f) + '<b>' + esc(FACTION_SHORT[f]) + '</b><span class="stb-cells">' + cells + '</span><i class="stb-v">' + sign(v) + '</i>' + (tag ? '<small class="' + (v > 0 ? 'pos' : 'neg') + '">' + tag + '</small>' : '') + '</div>';
    }).join('') || '<p class="sh-empty">No faction has noticed you yet. Standing bars appear when one moves.</p>';
    var beam = st.day >= 2 ? beamHTML(st.scale) : '<p class="sh-note">The Matsuo Scale appears on Day 2.</p>';
    var owned = R().DISTRICTS.filter(function (d) { return st.districts[d.tile] === 'player'; });
    var inc = owned.reduce(function (a, d) { return a + d.income; }, 0);
    var heatNames = ['Unknown · patrols ignore you', 'Noticed · patrols stop you', 'Questioned · checkpoints refuse cheap bribes, army shops +1', 'Hunted · a hunter is on your trail', 'Placarded · a mounted hunter too; army services closed', 'Kill-on-sight · no talking to hunters'];
    return '<h4 class="sh-h">' + icon('h-scale') + 'Standing</h4>' + bars +
      '<h4 class="sh-h">' + icon('cr-matsuo') + 'The Matsuo Scale <small>≥ +4 East · ≤ −4 West · between: the Tent Check</small></h4>' + beam +
      '<h4 class="sh-h">' + icon('h-placard') + 'Heat ' + st.heat + '</h4><p class="sh-note">' + esc(heatNames[st.heat]) + '.</p>' +
      '<h4 class="sh-h">' + icon('v-banner') + 'Districts <small>' + inc + ' silver a Night</small></h4>' +
      (owned.length ? '<ul class="jr">' + owned.map(function (d) { return '<li><b>' + d.tile + '</b><span>' + esc(d.name) + '</span><i>+' + d.income + '</i></li>'; }).join('') + '</ul>' : '<p class="sh-empty">None yet. M1 wins the Fuwa-ya.</p>');
  }
  function beamHTML(v) {
    return '<div class="beam" style="--tilt:' + (v * 3) + 'deg" aria-label="Matsuo Scale ' + v + '"><span class="bm-post"></span><span class="bm-bar"><i class="bm-w">West</i><i class="bm-mark" style="--x:' + ((v + 5) / 10) + '"></i><i class="bm-e">East</i></span>' +
      '<span class="bm-ticks">' + [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(function (k) { return '<i' + (k === v ? ' class="on"' : '') + '>' + (k > 0 ? '+' + k : k) + '</i>'; }).join('') + '</span></div>';
  }
  function tabsHTML(st) {
    var tabs = [['crew', 'Crew', 'h-crew'], ['inventory', 'Inventory', 'h-bag'], ['journal', 'Journal', 'h-book'], ['standing', 'Standing', 'h-scale']];
    var body = S.tab === 'inventory' ? inventoryHTML(st) : S.tab === 'journal' ? journalHTML(st) : S.tab === 'standing' ? standingHTML(st) : crewHTML(st);
    return '<div class="ctabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" class="ctab' + (S.tab === t[0] ? ' on' : '') + '" aria-selected="' + (S.tab === t[0]) + '" data-act="tab" data-v="' + t[0] + '">' + icon(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('') +
      '<button class="ib ctab-x" data-act="sheet" data-v="peek" aria-label="Close">' + icon('i-close') + '</button></div><div class="ctab-body">' + body + '</div>';
  }
  function inspectHTML(st, t) {
    var L = R().LOCATIONS[t], rev = st.revealed[t];
    var plan = S.travelAsk && S.travelAsk.tile === t ? S.travelAsk.plan : null;
    var owner = L && rev ? C().ownerOf(st, t) : null;
    var npcs = L && rev ? C().npcsAt(st, t) : [];
    var reachNote = !plan ? (st.phase !== 'day' ? 'Auto-travel works by day.' : st.turn.moved ? 'You have already moved this turn.' : 'No road leads there.') : '';
    return '<div class="sh-head"><span class="sh-tile">' + t + '</span><span class="sh-name"><b>' + esc(L ? (rev ? L.name : 'Unexplored location') : TERRAIN_NAME[C().terrainAt(t)]) + '</b>' + (owner ? ownerChip(owner) : '') + '</span>' +
      '<button class="ib sh-x" data-act="uninspect" aria-label="Back to your tile">' + icon('i-close') + '</button></div>' +
      (L && rev ? '<p class="sh-sentence">' + esc(L.sentence) + '</p>' : '<p class="sh-sentence">' + esc(L ? 'You will learn what is here when you stand next to it.' : emptyLine(t)) + '</p>') +
      (npcs.length ? '<p class="sh-note">' + npcs.map(function (n) { return esc(n.name); }).join(' · ') + '</p>' : '') +
      (plan ? '<button class="btn travel" data-act="travel" data-tile="' + t + '">' + icon('h-end') + '<span>Travel · ' + plan.turns + ' turn' + (plan.turns === 1 ? '' : 's') + '</span></button><small class="sh-note">You stop at the first encounter, road event, location or hunter that sees you.</small>' : '<p class="sh-note">' + esc(reachNote) + '</p>');
  }

  // =================================================================== the campaign screen shell
  function renderShell(root) {
    root.innerHTML = '<div class="cmp" data-sheet="' + S.sheet + '">' +
      '<header class="cmp-top" data-area="top"></header>' +
      '<div class="cmp-trk" data-area="trk"></div>' +
      '<aside class="cmp-left" data-area="left"></aside>' +
      '<main class="cmp-mapwrap" data-area="map"><b class="map-cap" aria-hidden="true"></b><div class="cmp-map"></div><div class="cmp-dim"></div></main>' +
      '<section class="cmp-sheet" data-area="sheet" aria-label="Map sheet"><button class="grip" data-act="grip" aria-label="Resize sheet"><i></i></button><div class="sh-body"></div></section>' +
      '<div class="cmp-menu-sheet" hidden></div>' +
      '<div class="cmp-overlay" hidden></div>' +
      '<div class="cmp-flash" aria-hidden="true"></div>' +
      '</div>';
    buildMap(root.querySelector('.cmp-map'));
  }
  function render() {
    if (!S.mounted || !S.root) return;
    var st = S.st;
    if (!st) { renderTitle(S.root); return; }
    if (st.phase === 'ended') { renderEnding(); return; }
    if (st.phase === 'skirmish') { renderDeploy(); return; }
    var shell = S.root.querySelector('.cmp');
    if (!shell) { renderShell(S.root); shell = S.root.querySelector('.cmp'); }
    S.compact = window.innerHeight <= 740 && !S.desk;
    // encounters and the tent scene own the sheet at half height (phone)
    if ((st.encounter || st.phase === 'tent') && S.sheet === 'peek') S.sheet = 'half';
    if (!st.encounter && st.phase !== 'tent' && S.lastEnc && S.sheet === 'half' && !S.userHalf) S.sheet = 'peek';
    S.lastEnc = !!(st.encounter || st.phase === 'tent');
    shell.setAttribute('data-sheet', S.sheet);
    shell.setAttribute('data-phase', st.phase);
    shell.toggleAttribute('data-enc', !!(st.encounter || st.phase === 'tent'));
    shell.toggleAttribute('data-rain', C().rainNow(st));
    shell.toggleAttribute('data-fog', C().fogNow(st));
    var slam = null;
    if (S.prevHeat != null && st.heat > S.prevHeat) { slam = [S.prevHeat, st.heat]; heatFlash(); }
    S.prevHeat = st.heat;
    var hud = S.holdHud || st;
    setHTML(shell.querySelector('.cmp-top'), topHTML(hud, slam));
    setHTML(shell.querySelector('.cmp-trk'), trackerHTML(hud));
    if (!S.freeze) setHTML(shell.querySelector('.sh-body'), sheetHTML(st));
    if (S.desk) setHTML(shell.querySelector('.cmp-left'), leftRailHTML(st));
    paintMap();
    startTyping();
    if (S.prevSilver != null && st.silver > S.prevSilver) coinArc(st.silver - S.prevSilver);
    S.prevSilver = st.silver;
    unlockPlaces(st);
  }
  function setHTML(node, html) { if (node && node._h !== html) { node._h = html; node.innerHTML = html; } }
  function sheetHTML(st) {
    if (S.desk) {
      var main = st.phase === 'tent' ? tentHTML(st) : st.encounter ? encounterHTML(st) : S.inspect ? inspectHTML(st, S.inspect) : locationHTML(st, 'half');
      var tabs = [['journal', 'Journal', 'h-book'], ['standing', 'Standing', 'h-scale']];
      var dt = S.tab === 'standing' ? 'standing' : 'journal';
      return '<div class="trk-card">' + trackerHTML(S.holdHud || st) + '</div>' + decisionsHTML(st) + pendingHTML(st) + '<div class="rail-main">' + main + '</div>' +
        '<div class="ctabs mini" role="tablist">' + tabs.map(function (t) { return '<button role="tab" class="ctab' + (dt === t[0] ? ' on' : '') + '" data-act="tab" data-v="' + t[0] + '">' + icon(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('') + '</div>' +
        '<div class="ctab-body">' + (dt === 'standing' ? standingHTML(st) : journalHTML(S.holdHud || st)) + '</div>';
    }
    if (st.pending && !S.pendingResolve) return pendingHTML(st) + (st.phase === 'tent' ? tentHTML(st) : st.encounter ? encounterHTML(st) : locationHTML(st, 'half'));
    if (S.sheet === 'full') return tabsHTML(st);
    if (st.phase === 'tent') return tentHTML(st);
    if (st.encounter) return encounterHTML(st);
    if (S.inspect) return inspectHTML(st, S.inspect);
    var d = C().decisions(st);
    return (S.sheet === 'half' ? locationHTML(st, 'half') : locationHTML(st, 'peek')) + (d.length && S.sheet === 'half' ? decisionsHTML(st) : '');
  }
  function leftRailHTML(st) {
    return '<h3 class="rail-h">' + icon('h-crew') + 'Crew <small>' + st.crew.length + ' / 7</small></h3>' + crewHTML(st) + inventoryHTML(st);
  }
  function unlockPlaces(st) {
    var changed = false;
    Object.keys(R().LOCATIONS).forEach(function (t) { if (st.revealed[t] && A().unlockCodex('place:' + t)) changed = true; });
    // people: a Codex page opens when you meet them (an encounter speaker) or they join your crew (GDD §5)
    var met = [];
    if (st.encounter) { try { var sh = C().sheet(st); if (sh && sh.char) met.push(sh.char); } catch (e) { /* no sheet */ } }
    if (st.phase === 'tent') met.push('kobayakawa');
    st.crew.forEach(function (c) { var cc = R().CREW[c.card]; if (cc && cc.char) met.push(cc.char); });
    met.push(hero().char);
    var fresh = met.filter(function (id) { var ch = DD().CHARACTERS[id]; return ch && ch.hook && A().unlockCodex('char:' + id); });
    if (fresh.length) {
      changed = true;
      if (st.day > 1 || st.hour > 0 || st.encounter) A().toast('Codex +' + fresh.length + ' · ' + fresh.map(function (id) { return DD().CHARACTERS[id].name; }).join(', '));
    }
    if (changed) A().saveProgress();
  }

  // ---- dialogue typing (28 characters per 100 ms; tap completes)
  var typeTimer = null;
  function startTyping() {
    var p = S.root && S.root.querySelector('.enc-line[data-typing]'); if (!p) return;
    var key = p.getAttribute('data-key'), sh = C().sheet(S.st), line = sh.line || '';
    if (typeTimer) clearInterval(typeTimer);
    if (speedK() === 0 || A().reducedMotion()) { finishTyping(p, key, line); return; }
    var n = 0;
    typeTimer = setInterval(function () {
      n += 28;
      if (!p.isConnected) { clearInterval(typeTimer); typeTimer = null; S.typed[key] = true; return; }
      if (n >= line.length) { finishTyping(p, key, line); return; }
      p.textContent = line.slice(0, n);
    }, 100);
  }
  function finishTyping(p, key, line) { if (typeTimer) clearInterval(typeTimer); typeTimer = null; S.typed[key] = true; p.removeAttribute('data-typing'); p.textContent = line; }

  // ---- juice: heat flash, coins, banners
  function heatFlash() {
    var f = S.root && S.root.querySelector('.cmp-flash'); if (!f) return;
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    A().sound('heat'); A().haptic('heat');
    if (S.st.heat >= 3 && A().seeHint('campaignHeat3')) A().toast('A hunter is coming. Red arrows show its next step.', { ms: 3600 });
  }
  function coinArc(n) {
    if (speedK() === 0 || A().reducedMotion() || !S.root) return;
    var to = S.root.querySelector('.cmp-top .silver'), from = S.root.querySelector('.mt.hero');
    if (!to || !from) return;
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), host = S.root.querySelector('.cmp');
    var hr = host.getBoundingClientRect();
    A().sound('coin');
    for (var i = 0; i < Math.min(6, n + 1); i++) (function (i) {
      var c = el('i', 'coin-fly', icon('h-mon'));
      host.appendChild(c);
      var x0 = a.left + a.width / 2 - hr.left, y0 = a.top + a.height / 2 - hr.top, x1 = b.left + 10 - hr.left, y1 = b.top + b.height / 2 - hr.top;
      var mx = (x0 + x1) / 2 + (i - 2) * 14, my = Math.min(y0, y1) - 60 - i * 6;
      var anim = c.animate([{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(.6)', opacity: 0 }, { transform: 'translate(' + mx + 'px,' + my + 'px) scale(1)', opacity: 1, offset: 0.45 },
        { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.7)', opacity: 0.9 }], { duration: 620, delay: i * 70, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
      anim.onfinish = function () { c.remove(); };
    })(i);
  }
  function banner(title, sub, kind, ms) {
    var host = S.root && S.root.querySelector('.cmp'); if (!host) return wait(0);
    var b = el('div', 'cmp-banner' + (kind ? ' ' + kind : ''), '<b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : ''));
    host.appendChild(b);
    var t = ms == null ? 1400 : ms;
    return wait(dur(t)).then(function () { b.classList.add('out'); return wait(dur(300)); }).then(function () { b.remove(); });
  }

  // =================================================================== actions → events → presentation
  function run(fn, args, opts) {
    opts = opts || {};
    if (S.busy) return Promise.resolve(false);
    var prev = S.st, res;
    try { res = C()[fn].apply(null, [prev].concat(args || [])); }
    catch (e) { console.error(e); A().toast(String(e && e.message || e).replace(/^campaign:\s*/, '')); return Promise.resolve(false); }
    S.st = res.state;
    save();
    S.busy = true;
    var refused = res.events.find(function (e) { return e.t === 'refused'; });
    if (refused) { A().toast(refused.reason || 'Not now'); A().haptic('illegal'); }
    return present(prev, res.events, opts).catch(function (e) { console.error(e); }).then(function () {
      S.busy = false; S.freeze = false;
      var n = S.next; S.next = null;
      if (n) { setTimeout(n, 0); return true; }
      if (S.st.phase === 'skirmish' && prev.phase !== 'skirmish') return skirmishIntro();
      render();
      return true;
    });
  }
  function present(prev, events, opts) {
    var p = Promise.resolve();
    var rowKey = opts.rowKey;
    var hasRoll = events.some(function (e) { return e.t === 'roll' && (e.key === rowKey || (rowKey && rowKey.indexOf('tent:') === 0 && e.kind === 'tent') || (rowKey && rowKey.indexOf('inv:') === 0)); });
    if (rowKey && hasRoll) p = p.then(function () { return rowRoll(rowKey, events, opts); });
    else if (rowKey) p = p.then(function () { return sureFlash(events); });
    p = p.then(function () {
      S.freeze = false;
      // animate movement on the new state's map
      if (S.st.phase !== 'skirmish' && S.st.phase !== 'ended') render();
      return animateMoves(prev, events);
    });
    if (events.some(function (e) { return e.t === 'night'; })) S.holdHud = prev;      // do not spoil the dawn behind the ledger
    var quiet = S.st.phase === 'day' && prev.phase === 'day' && S.st.hour !== prev.hour && !S.st.encounter && !events.some(function (e) { return e.t === 'encounter' || e.t === 'roll' || e.t === 'skirmish'; });
    if (quiet && !S.waiting) p = p.then(function () { var line = ambientLine(S.st); if (line) A().toast(line, { ms: 2600 }); });
    events.forEach(function (e) {
      if (e.t === 'night') p = p.then(function () { return nightLedger(e.ledger); }).then(function () { S.holdHud = null; render(); });
      if (e.t === 'fallen') p = p.then(function () { A().sound('defeat'); return banner('FALLEN', 'You wake at ' + C().tileName(e.tile) + ' · half your silver gone · Heat 0', 'fallen', 2200); });
      if (e.t === 'log' && e.kind === 'hunterSpawn') p = p.then(function () { A().toast('Heat ' + S.st.heat + ': ' + e.text, { kind: 'warn', ms: 3000 }); });
      if (e.t === 'log' && (e.kind === 'march' || e.kind === 'dawn5')) p = p.then(function () { return banner(e.kind === 'march' ? 'THE NIGHT MARCH' : 'DAWN · 21 OCTOBER', e.kind === 'march' ? 'Three night turns · move 2 · Sneak +1' : 'Fog fills the valley · Sneak +3', 'night', 1800); });
      if (e.t === 'log' && e.kind === 'tent') p = p.then(function () { return storyCard('The Tent Scene', e.text, 'kobayakawa'); });
      if (e.t === 'skirmishEnd') p = p.then(function () { return skirmishResultBanner(e); });
      if (e.t === 'turn' && e.phase === 'day' && e.hour === 0 && prev.day !== e.day) p = p.then(function () { return banner('DAY ' + e.day + ' · ' + (DATES[e.day] || ''), dawnLine(e.day), 'dawn', 1800); });
    });
    return p;
  }
  /** the valley keeps moving on a quiet hour: a real patrol or hunter position nearby, else a line of the day's history */
  var AMBIENT = {
    1: ['Carts of Western rice creak north past the Post Town.', 'A Kunitomo gunsmith haggles with two armies at once.', 'Smoke from the charcoal huts leans east: rain tomorrow, says O-Tsuru.'],
    2: ['A courier in Kuroda\'s colours rides hard for Matsuo.', 'Somebody has nailed a hand-copied placard to the Fuwa barrier.', 'Shima Sakon\'s men are cutting more chestnut stakes.'],
    3: ['Banners change on Mt. Matsuo: Kobayakawa has the fort.', 'Itō\'s garrison marches down the slope, cursing.', 'Squatters light a fourth kiln at the charcoal huts.'],
    4: ['Rain drums on the paddies; the Kuise rises a hand\'s width.', 'Ieyasu\'s litter is seen on the road to Akasaka.', 'Wet arquebus matches hiss all along the line.'],
    5: ['The fog thins on the Battle Line, then closes again.', 'Drums from Ōtani\'s trenches, answered from Peach Hill.', 'Every eye in the valley is on Mt. Matsuo.']
  };
  function ambientLine(st) {
    var me = tc(st.hero.pos), near = null, best = 9;
    try {
      (C().hunterPlans(st) || []).forEach(function (h) { var q = tc(h.pos), d = Math.max(Math.abs(q.c - me.c), Math.abs(q.r - me.r)); if (d <= 3 && d < best) { best = d; near = 'A ' + (h.mounted ? 'mounted ' : '') + 'hunter is ' + d + ' tile' + (d === 1 ? '' : 's') + ' away, at ' + h.pos + '.'; } });
      if (!near) (C().patrolPositions(st) || []).forEach(function (pp) { var q = tc(pp.tile), d = Math.max(Math.abs(q.c - me.c), Math.abs(q.r - me.r)); if (d <= 2 && d < best) { best = d; near = (pp.faction === 'east' ? 'An Aoi' : 'A Daiichi') + ' patrol passes ' + pp.tile + ', heading for ' + pp.next + (st.heat ? ' · they are looking for you' : '') + '.'; } });
    } catch (e) { near = null; }
    if (near) return hourName(st) + ': ' + near;
    var list = AMBIENT[st.day] || []; if (!list.length) return '';
    return hourName(st) + ': ' + list[(st.hour + st.day * 3) % list.length];
  }
  /** "Wait until Night": end quiet turns one after another; stops at the first encounter, roll or fight */
  function waitNight() {
    if (S.busy || !S.st || S.st.phase !== 'day') return;
    if (S.st.pending) { A().toast('Choose: reroll or accept'); return; }
    var day = S.st.day; S.waiting = true;
    (function step() {
      var st = S.st;
      if (!S.mounted || !st || st.phase !== 'day' || st.day !== day || st.encounter || st.pending) { S.waiting = false; render(); return; }
      run('endTurn', []).then(function (ok) { if (ok !== false && S.st && S.st.phase === 'day' && S.st.day === day && !S.st.encounter && !S.st.pending) setTimeout(step, dur(200)); else { S.waiting = false; render(); } });
    })();
  }
  function dawnLine(day) {
    return { 2: 'Aoi-2 walks its loop · the Matsuo Scale appears', 3: 'Kobayakawa takes Matsuo · squatters at the Charcoal Huts', 4: 'Rain · open-tile checks −1, Sneak +1 · Ieyasu arrives at the Horse', 5: 'Fog until the Dragon · the Battle Line is live' }[day] || '';
  }
  function animateMoves(prev, events) {
    if (speedK() === 0) return Promise.resolve();
    var tile = tilePx(), p = Promise.resolve();
    events.forEach(function (e) {
      if (e.t === 'move' && e.path && e.path.length > 1) p = p.then(function () { return slide('hero', e.path, tile); });
      if (e.t === 'hunterMove' && e.path) p = p.then(function () {
        var h0 = (prev.hunters || []).find(function (h) { return h.id === e.id; });
        return slide('hu-' + e.id, (h0 ? [h0.pos] : []).concat(e.path), tile);
      });
    });
    return p;
  }
  function slide(key, path, tile) {
    var e = S.root && S.root.querySelector('.mt[data-k="' + key + '"] .mt-in'); if (!e || path.length < 2 || !e.animate) return Promise.resolve();
    var end = tc(path[path.length - 1]);
    var frames = path.map(function (t) { var q = tc(t); return { transform: 'translate(' + ((q.c - end.c) * tile) + 'px,' + ((q.r - end.r) * tile) + 'px)' }; });
    var a = e.animate(frames, { duration: dur(Math.min(140 + 120 * (path.length - 1), 520)), easing: 'cubic-bezier(.65,0,.35,1)' });
    A().sound('place');
    return new Promise(function (r) { a.onfinish = r; a.oncancel = r; });
  }

  // ---- the d20 check inside the option row (GDD §6.13: tumble 600 ms, chips one by one, ✓/✕ stamp, consequence chips)
  var EFFECT_LABEL = [
    [/^silver\+(\d+)$/, function (m) { return ['+' + m[1] + ' silver', 'good']; }], [/^silver-(\d+)$/, function (m) { return ['−' + m[1] + ' silver', 'bad']; }],
    [/^heat\+(\d+)$/, function (m) { return ['Heat +' + m[1], 'bad']; }], [/^heat-(\d+)$/, function (m) { return ['Heat −' + m[1], 'good']; }], [/^heat=(\d+)$/, function (m) { return ['Heat → ' + m[1], 'neutral']; }],
    [/^(east|west|matsuo)([+-])(\d+)$/, function (m) { return [FACTION_SHORT[m[1]] + ' ' + (m[2] === '+' ? '+' : '−') + m[3], m[2] === '+' ? 'good' : 'bad', m[1]]; }],
    [/^scale([+-])(\d+)$/, function (m) { return ['Scale ' + (m[1] === '+' ? '+' : '−') + m[2] + (m[1] === '+' ? ' · East' : ' · West'), 'scale']; }],
    [/^insp\+(\d+)$/, function (m) { return ['+' + m[1] + ' Inspiration', 'good']; }], [/^insp-(\d+)$/, function (m) { return ['−' + m[1] + ' Inspiration', 'bad']; }],
    [/^wound-(\d+)$/, function (m) { return ['−' + m[1] + ' Wound', 'bad']; }], [/^wound\+(\d+)$/, function (m) { return ['+' + m[1] + ' Wound healed', 'good']; }], [/^wound=max$/, function () { return ['Wounds healed', 'good']; }],
    [/^item:(\w+)$/, function (m) { return ['+ ' + R().ITEMS[m[1]].name, 'good']; }], [/^item-:(\w+)$/, function (m) { return ['− ' + R().ITEMS[m[1]].name, 'neutral']; }],
    [/^intel:(\w+)$/, function (m) { return ['Intel: ' + R().INTEL[m[1]].name, 'good']; }], [/^crew:(\w+)@(\d)$/, function (m) { return [R().CREW[m[1]].name + ' joins · L' + m[2], 'good']; }],
    [/^strat:(\w+)$/, function (m) { return ['Stratagem: ' + R().STRATAGEMS[m[1]].name, 'good']; }], [/^district:(\w+)$/, function (m) { var d = districtOf(m[1]); return ['District: ' + (d ? d.name : m[1]), 'good']; }],
    [/^stepAway$/, function () { return ['You slip away', 'neutral']; }], [/^pass$/, function () { return ['Passed', 'good']; }], [/^fightNow$/, function () { return ['Fight!', 'bad']; }],
    [/^endTurn$/, function () { return ['Turn ends', 'neutral']; }], [/^chest$/, function () { return ['Mission Chest', 'good']; }], [/^relic$/, function () { return ['The Timuraji', 'good']; }],
    [/^nextMove1$/, function () { return ['Next turn: 1 step', 'bad']; }], [/^fogbank$/, function () { return ['Hidden in fog', 'good']; }], [/^stat\+1$/, function () { return ['+1 stat point', 'good']; }],
    [/^xp\+2$/, function () { return ['+2 XP to a crew card', 'good']; }], [/^hunterLeaves$/, function () { return ['The hunter rides off', 'good']; }]
  ];
  function effectChips(events, from) {
    var out = [], started = false;
    events.forEach(function (e, i) {
      if (i < from) return;
      if (e.t === 'effect') {
        for (var k = 0; k < EFFECT_LABEL.length; k++) { var m = EFFECT_LABEL[k][0].exec(e.eff); if (m) { var r = EFFECT_LABEL[k][1](m); out.push('<i class="cq ' + r[1] + '"' + (r[2] ? ' data-f="' + r[2] + '"' : '') + '>' + esc(r[0]) + '</i>'); break; } }
        started = true;
      }
      if (e.t === 'log' && (e.kind === 'rumour' || e.kind === 'chest' || e.kind === 'eventSkip')) out.push('<i class="cq quote">' + esc(e.text) + '</i>');
    });
    return out;
  }
  function rollTermsFor(key) {
    if (key.indexOf('tent:') === 0) { var k = key.split(':'); var T = C().tentTerms(S.st, k[1], k[2]); return { dc: T.dc, bonuses: T.bonuses }; }
    var v = (S.lastView || {})[key];
    return v ? { dc: v.dc, bonuses: v.bonuses || [], dcs: v.dcs } : { dc: null, bonuses: [] };
  }
  function dieHTML(face, kind) {
    return '<span class="cdie' + (kind ? ' ' + kind : '') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.2l9.4 5.4v10.8L12 22.8l-9.4-5.4V6.6z"/><path class="facet" d="M12 4.6l6.1 10.3H5.9z"/></svg><b>' + (face == null ? '' : face) + '</b></span>';
  }
  function rowRoll(key, events, opts) {
    var row = S.root.querySelector('.opt[data-k="' + cssEsc(key) + '"]');
    var rolls = events.filter(function (e) { return e.t === 'roll' && (e.key === key || e.kind === 'tent' || key.indexOf('inv:') === 0); });
    if (!row || !rolls.length) return sureFlash(events);
    S.freeze = true;
    var box = row.querySelector('.opt-roll');
    row.classList.add('rolling');
    box.hidden = false;
    var ev = rolls[rolls.length - 1], terms = rollTermsFor(key);
    var idxRes = events.indexOf(ev);
    var pending = events.some(function (e, i) { return i > idxRes && e.t === 'pending'; });
    var resEv = events.find(function (e, i) { return i > idxRes && e.t === 'result'; });
    var ok = ev.verb === 'contest' ? ev.ok : ev.ok;
    var faces = ev.verb === 'contest' ? ev.results.map(function (r) { return r.face; }) : ev.verb === 'opposed' ? [ev.face, ev.npcFace] : (ev.faces || [ev.face]);
    var dice = faces.map(function (f, i) { return dieHTML('', ev.verb === 'opposed' && i === 1 ? 'npc' : ''); }).join('');
    box.innerHTML = '<span class="dice">' + dice + '</span><span class="cr-chips"></span><span class="cr-stamp"></span><span class="cr-cq"></span><span class="cr-btns"></span>';
    A().sound('dice');
    var t0 = dur(600);
    var flick = null;
    if (t0) {
      flick = setInterval(function () { box.querySelectorAll('.cdie b').forEach(function (b) { b.textContent = 1 + Math.floor(Math.random() * 20); }); }, 70);
      box.querySelectorAll('.cdie').forEach(function (d) { d.classList.add('tumble'); });
    }
    return wait(t0).then(function () {
      if (flick) clearInterval(flick);
      box.querySelectorAll('.cdie').forEach(function (d, i) {
        d.classList.remove('tumble');
        d.querySelector('b').textContent = faces[i];
        var kept = ev.face === faces[i] && (ev.verb !== 'contest');
        if (faces.length > 1 && ev.verb !== 'contest' && ev.verb !== 'opposed' && !kept) d.classList.add('dropped');
        if (ev.verb === 'contest') d.classList.add(ev.results[i].ok ? 'ok' : 'no');
        if (faces[i] === 20 && ev.verb !== 'opposed') d.classList.add('nat20');
        if (faces[i] === 1 && ev.verb !== 'opposed') d.classList.add('nat1');
      });
      A().sound('dice-land');
      var chips = box.querySelector('.cr-chips'), parts = [];
      if (ev.verb === 'bet') parts = ['<i class="ch">' + ev.face + (ev.face % 2 ? ' · odd' : ' · even') + '</i>'];
      else if (ev.verb === 'opposed') parts = ['<i class="ch">' + ev.face + ' ' + sign(ev.bonus) + ' = ' + (ev.face + ev.bonus) + '</i>', '<i class="ch vs">vs</i>', '<i class="ch">' + ev.npcFace + ' ' + sign(ev.npcBonus) + ' = ' + (ev.npcFace + ev.npcBonus) + '</i>'];
      else if (ev.verb === 'contest') parts = ev.results.map(function (r, i) { return '<i class="ch ' + (r.ok ? 'ok' : 'no') + '">' + r.face + ' → ' + r.total + ' vs ' + terms.dcs[i] + '</i>'; });
      else {
        var b = terms.bonuses || [], total = ev.face;
        parts.push('<i class="ch face">' + ev.face + '</i>');
        b.forEach(function (x) { if (x.v) { parts.push('<i class="ch">' + esc(x.label) + ' ' + sign(x.v) + '</i>'); total += x.v; } });
        var dc = ev.dc != null ? ev.dc : terms.dc;
        if (dc == null && ev.need) parts.push('<i class="ch tot">need ' + ev.need + '+</i>');
        else parts.push('<i class="ch tot">= ' + total + (dc != null ? ' vs ' + dc : '') + '</i>');
      }
      return seqChips(chips, parts);
    }).then(function () {
      var stamp = box.querySelector('.cr-stamp');
      var nat = ev.nat === 20 ? 'CRITICAL' : ev.nat === 1 ? 'FUMBLE' : '';
      stamp.innerHTML = '<b class="' + (ok ? 'ok' : 'no') + '">' + (ok ? '✓ ' : '✕ ') + (ok ? (nat || 'SUCCESS') : (nat || 'FAILED')) + '</b>';
      stamp.classList.add('in');
      A().sound(ok ? 'check-ok' : 'check-fail'); A().haptic(ok ? 'hit' : 'riposte');
      box.querySelector('.cr-cq').innerHTML = effectChips(events, idxRes).join('');
      var btns = box.querySelector('.cr-btns');
      if (pending) {
        var P = S.st.pending || {};
        btns.innerHTML = (P.canReroll ? '<button class="btn sm reroll" data-act="reroll">✦ Reroll · ' + S.st.hero.insp + ' left</button>' : '') +
          (P.canSkill ? '<button class="btn sm reroll" data-act="skill">I Do Not Bargain · Heat +1</button>' : '') +
          '<button class="btn ghost sm" data-act="accept">Accept</button>';
        S.freezeRow = key;
        return new Promise(function (resolve) { S.pendingResolve = resolve; });
      }
      btns.innerHTML = '<button class="btn sm cont" data-act="continue-roll">Continue ▸</button>';
      return new Promise(function (resolve) {
        var done = false, fin = function () { if (done) return; done = true; S.contResolve = null; resolve(); };
        S.contResolve = fin;
        setTimeout(fin, speedK() === 0 ? 30 : 2500);
      });
    });
  }
  function seqChips(host, parts) {
    var k = 0, step = dur(110);
    return new Promise(function (r) {
      (function next() {
        if (k >= parts.length) { r(); return; }
        host.insertAdjacentHTML('beforeend', parts[k++]);
        if (!step) next(); else setTimeout(next, step);
      })();
    });
  }
  function sureFlash(events) {
    var chips = effectChips(events, 0);
    var texts = chips.map(function (c) { return c.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); });
    if (texts.length) A().toast(texts.slice(0, 4).join(' · '), { ms: texts.join('').length > 60 ? 3400 : 2200 });
    return wait(0);
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  // ---- Night ledger (GDD §6.13): the map darkens, a paper ledger slides up line by line, Dawn wipes it away
  function nightLedger(led) {
    var ov = S.root && S.root.querySelector('.cmp-overlay'); if (!ov) return wait(0);
    var NL = R().NIGHT_LINES, lines = [];
    var dname = led.raid && led.raid.tile ? (districtOf(led.raid.tile) || {}).name : '';
    if (led.raid) {
      var r = led.raid.result;
      lines.push(['raid', 'd8 · ' + (led.raid.face || '—'), r === 'none' ? NL.noRaid : r === 'wait' ? NL.raidWait : r === 'raided' ? NL.raided.replace('{name}', dname) : NL.raidMiss.replace('{name}', dname), r === 'raided' ? 'bad' : '']);
    }
    lines.push(['inc', 'Income', led.income ? '+' + led.income + ' silver from your districts' : 'No districts pay you yet.', led.income ? 'good' : '']);
    lines.push(['up', 'Upkeep', led.upkeep ? '−' + led.upkeep + ' silver for the crew' : 'Nobody to feed but yourself.', led.upkeep ? 'bad' : '']);
    led.deserted.forEach(function () { lines.push(['des', 'Desertion', NL.desert.replace('{name}', 'One of your crew'), 'bad']); });
    if (led.healed) lines.push(['heal', 'Rest', '+1 Wound · you slept on friendly ground', 'good']);
    if (led.freeMoxa) lines.push(['moxa', 'Mogusa', 'The ascetics leave a moxa bundle at your door', 'good']);
    lines.push(['heat', 'Heat', 'Heat now ' + led.heat + (led.heat ? '' : ' · nobody remembers your face'), '']);
    if (led.drift) lines.push(['drift', 'Matsuo', NL.drift + ' Scale ' + (led.drift > 0 ? '+1' : '−1') + '.', 'scale']);
    led.failed.forEach(function (id) { lines.push(['fail', id, R().MISSIONS[id].title + ' · history happens without you.', 'bad']); });
    if (led.markers.length) lines.push(['mk', 'Road', 'New ❓ on ' + led.markers.join(' and '), '']);
    var next = led.day === 4 ? 'THE NIGHT MARCH ▸' : 'DAWN · DAY ' + (led.day + 1) + ' ▸';
    ov.hidden = false;
    ov.className = 'cmp-overlay night';
    ov.innerHTML = '<div class="ledger" role="dialog" aria-label="Night ledger"><small class="lg-k">' + icon('h-moon') + 'Night · Day ' + led.day + ' · ' + esc(DATES[led.day] || '') + '</small>' +
      '<h3>The Ledger</h3><ol class="lg-lines"></ol><div class="lg-foot"><span class="lg-silver">' + icon('h-mon') + '<b>' + led.silver + '</b> silver</span>' +
      '<button class="btn" data-act="dawn">' + esc(next) + '</button></div></div>';
    A().sound('turn');
    var list = ov.querySelector('.lg-lines'), k = 0, step = dur(320);
    return new Promise(function (resolve) {
      var timer = null;
      function add() {
        if (k >= lines.length) return;
        var l = lines[k++];
        list.insertAdjacentHTML('beforeend', '<li class="' + l[3] + '"><b>' + esc(l[1]) + '</b><span>' + esc(l[2]) + '</span></li>');
        if (k < lines.length) timer = setTimeout(add, step);
      }
      if (!step) while (k < lines.length) add(); else add();
      S.dawnResolve = function () {
        clearTimeout(timer); while (k < lines.length) add();
        S.dawnResolve = null;
        ov.classList.add('dawn');
        setTimeout(function () { ov.hidden = true; ov.className = 'cmp-overlay'; ov.innerHTML = ''; resolve(); }, dur(420));
      };
      if (speedK() === 0 && A().testMode() && A().params().ledger !== 'hold') setTimeout(function () { if (S.dawnResolve) S.dawnResolve(); }, 60);
    });
  }
  function storyCard(title, text, who) {
    var ov = S.root && S.root.querySelector('.cmp-overlay'); if (!ov) return wait(0);
    ov.hidden = false; ov.className = 'cmp-overlay story';
    ov.innerHTML = '<div class="story-card" role="dialog" aria-label="' + esc(title) + '">' + (who ? '<span class="story-face">' + face(charArt(who), 'matsuo', { cls: 'big', alt: '' }) + '</span>' : '') +
      '<small>' + esc(title) + '</small><p>' + esc(text) + '</p><button class="btn" data-act="story">Continue ▸</button></div>';
    return new Promise(function (resolve) {
      S.storyResolve = function () { S.storyResolve = null; ov.hidden = true; ov.innerHTML = ''; ov.className = 'cmp-overlay'; resolve(); };
      if (speedK() === 0) setTimeout(function () { if (S.storyResolve) S.storyResolve(); }, 60);
    });
  }
  function skirmishResultBanner(e) {
    var r = S.lastResult;
    S.lastResult = null;
    A().sound(e.won ? 'victory' : 'defeat');
    var sub = e.won ? (LINEUP_TITLE[e.lineup] || '') + ' · +1 XP to every crew card' : (r && r.retreat ? 'You retreat · no Wound' : '−1 Wound') + (r && r.capturedCrewUids && r.capturedCrewUids.length ? ' · ' + r.capturedCrewUids.length + ' crew taken' : '');
    return banner(e.won ? 'VICTORY' : (r && r.retreat ? 'RETREAT' : 'DEFEAT'), sub, e.won ? 'win' : 'loss', 2000);
  }

  // =================================================================== skirmish: intro → deploy tray → match screen → result
  function skirmishIntro() {
    // the tile zooms 1 → 2.2 and cross-fades into the deploy tray (GDD §6.13)
    var tileEl = S.root && S.root.querySelector('#ct-' + S.st.hero.pos), shell = S.root && S.root.querySelector('.cmp');
    if (tileEl && shell && speedK() > 0 && !A().reducedMotion()) {
      var mapEl = S.root.querySelector('.cmp-map'), r = tileEl.getBoundingClientRect(), mr = mapEl.getBoundingClientRect();
      mapEl.style.transformOrigin = (r.left - mr.left + r.width / 2) + 'px ' + (r.top - mr.top + r.height / 2) + 'px';
      A().sound('whoosh');
      var a = mapEl.animate([{ transform: 'translateY(var(--pan,0px)) scale(1)', opacity: 1 }, { transform: 'translateY(var(--pan,0px)) scale(2.2)', opacity: 0 }], { duration: 400, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
      return new Promise(function (res) { a.onfinish = res; a.oncancel = res; }).then(function () { S.deploy = null; render(); return true; });
    }
    S.deploy = null; render();
    return Promise.resolve(true);
  }
  function sk() { return S.st.skirmish; }
  function deployedUids() { var s = sk(); return s.crewUids ? s.crewUids.slice() : S.st.crew.slice(0, R().CREW_MAX).map(function (c) { return c.uid; }); }
  function redeploy(uids, layout) {
    var res = C().deploy(S.st, uids, layout || null);
    S.st = res.state; save(); renderDeploy();
  }
  var depBoard = null;
  function renderDeploy() {
    var st = S.st, s = sk(); if (!s) return;
    var m = s.match;
    var started = !!s.uiStarted;
    var L = R().LINEUPS[s.lineup];
    var title = LINEUP_TITLE[s.lineup] || s.lineup;
    var src = s.context && s.context.source || {};
    var foes = m ? m.board.filter(function (p) { return p && p.side === 'p2'; }) : [];
    var terr = Object.keys(L.terrain || {}).filter(function (k) { return (L.terrain[k] || []).length; }).map(function (k) { return '<i class="tchip t-' + k + '">' + esc(cap(k)) + ' ×' + L.terrain[k].length + '</i>'; }).join('');
    var uids = deployedUids();
    var crewCards = st.crew.map(function (c) {
      var C_ = crewCard(c), on = uids.indexOf(c.uid) >= 0;
      return '<button class="dc' + (on ? ' on' : '') + '" data-act="dep-toggle" data-v="' + c.uid + '" aria-pressed="' + on + '">' + face(crewArt(c), 'hero', { badge: C_.cls, alt: crewName(c) }) +
        '<span class="dc-tx"><b>' + esc(crewName(c)) + '</b><small>L' + c.lvl + ' ' + esc(DD().CLASSES[C_.cls].name) + (C_.skill && c.lvl >= 3 ? ' · ' + esc(skillName(C_.skill)) : '') + '</small></span><i class="dc-chk">' + icon(on ? 'i-check' : 'i-close') + '</i></button>';
    }).join('');
    var leader = foes.find(function (p) { return p.leader; });
    var head = '<header class="dep-head"><span class="dep-k">' + icon('i-swords') + (L.finale ? 'Finale · round cap 14' : 'Skirmish · round cap ' + (L.cap || 12)) + (L.ambush ? ' · ambush' : '') + '</span>' +
      '<h2>' + esc(title) + '</h2><p>' + ownerChip(s.faction) + (leader ? '<span>Capture ♛ ' + esc(BC.board.displayName(leader)) + ' or rout ' + Math.ceil(foes.length / 2) + ' of ' + foes.length + '</span>' : '') + '</p>' + (terr ? '<p class="dep-terr">' + terr + '</p>' : '') + '</header>';
    var roster = foes.map(function (p) {
      return '<span class="foe' + (p.leader ? ' lead' : '') + '">' + BC.board.tokenNode(p, { mini: true }).outerHTML + '<small>' + (p.leader ? '♛ ' : '') + 'L' + (p.lvl || 1) + '</small></span>';
    }).join('');
    if (L.finale) head = head.replace('<header class="dep-head">', '<header class="dep-head"><div class="dep-title-card"><small>21 October 1600 · the Hour of the Horse</small><b>' + (s.lineup === 'finaleA' ? 'Down Matsuo, into Ōtani' : 'Down Matsuo, into the Red Devils') + '</b>' +
      '<em>' + esc(s.lineup === 'finaleA' ? 'Fifteen thousand men watch from the ridge. The fog is lifting off the cedars.' : 'Below, Ii Naomasa\'s scarlet line turns to meet you. The fog is lifting off the cedars.') + '</em></div>');
    var html = '<div class="screen dep' + (L.finale ? ' finale' : '') + '" data-lineup="' + esc(s.lineup) + '" data-started="' + started + '">' + head +
      '<div class="dep-board-wrap"><div class="dep-board"></div></div><div class="dep-side">' +
      '<div class="dep-foes"><small>Facing</small>' + roster + '</div>' +
      (started ? '<p class="dep-hint">The fight is under way.</p>' :
        '<p class="dep-hint">' + (S.depSel ? 'Now tap a square on your first two rows.' : 'Tap one of your pieces, then a square on rows 1–2 to move it. Tap a card to bench or field it.') + '</p>' +
        '<div class="dep-crew">' + (crewCards || '<p class="sh-empty">No crew · the hero fights alone.</p>') + '</div>') +
      '<div class="dep-actions">' + (started ? '' : '<button class="btn ghost" data-act="dep-auto">' + icon('i-undo') + '<span>Auto-deploy</span></button>') +
      '<button class="btn fight" data-act="dep-fight">' + icon('i-swords') + '<span>' + (started ? 'RESUME THE FIGHT' : 'FIGHT') + '</span></button></div></div></div>';
    S.root.innerHTML = html;
    if (m) {
      registerArmies();
      var host = S.root.querySelector('.dep-board');
      depBoard = BC.board.create(host);
      var cands = [];
      if (S.depSel && !started) for (var c = 0; c < 6; c++) { cands.push('abcdef'.charAt(c) + '1'); cands.push('abcdef'.charAt(c) + '2'); }
      depBoard.render(m, { sel: S.depSel, moves: [], cands: cands, picks: [] }, { flip: false, me: 'p1' });
      skinTokens(depBoard, m);
    }
  }
  function onDeployTap(sq) {
    var s = sk(); if (!s || s.uiStarted || !s.match) return;
    var m = s.match, at = BC.board.pieceAt(m, sq);
    if (at && at.side === 'p1') { S.depSel = S.depSel === sq ? null : sq; A().sound('pick'); renderDeploy(); return; }
    if (!S.depSel) return;
    var r = +sq.slice(1);
    if (r > 2) { A().toast('Deploy on your first two rows'); A().haptic('illegal'); return; }
    var layout = {};
    m.board.forEach(function (p, i) { if (p && p.side === 'p1') layout[p.id.replace(/^p1-/, '')] = BC.util.idxToSq(i, m.size); });
    var mover = BC.board.pieceAt(m, S.depSel), moverId = mover.id.replace(/^p1-/, '');
    if (at) { var otherId = at.id.replace(/^p1-/, ''); layout[otherId] = S.depSel; }
    layout[moverId] = sq;
    S.depSel = null;
    A().sound('place');
    redeploy(deployedUids(), layout);
  }
  /** campaign token rims: crew white/gold (L5 gold), loaned pawns blue, Kobayakawa's men violet */
  function skinTokens(view, m) {
    m.board.forEach(function (p) {
      if (!p) return;
      var t = view.tokenEl(p.id); if (!t) return;
      t.classList.toggle('rim-gold', p.rim === 'gold');
      if (p.rim && p.rim !== 'gold') t.setAttribute('data-rim', p.rim === '#8E44AD' ? 'matsuo' : p.rim === '#2F6FD6' ? 'west' : 'custom');
      t.classList.toggle('leader', !!p.leader);
    });
  }
  function startMatch() {
    var s = sk(); if (!s || !s.match) return;
    registerArmies();
    s.uiStarted = true; save();
    var m = s.match;
    if (m.over) { finishFromMatch(m); return; }
    M().script = skirmishScript();
    M().begin(m, { opponent: 'veteran', army: 'crew', humanSide: 'p1', skirmish: true, lineup: s.lineup });
    A().go('match', {}, { replace: true });
  }

  // ---- the match-screen script: saves every action into the campaign, coach faces, skirmish bar, result hand-back
  var bar = null;
  function skirmishScript() {
    var coachOn = !!(sk().match.cfg.skirmish && sk().match.cfg.skirmish.coach);
    var me = {
      skirmish: true, ownsFinish: true,
      allow: function () { return true; },
      decorate: function (action) {
        var st = S.st, s = st.skirmish;
        if (bar && bar.sutemi && action.type === 'attack' && action.from === bar.sutemi) { action = Object.assign({}, action, { skill: 'sutemi' }); bar.sutemi = null; }
        if (coachOn && action.type === 'attack' && (s.coachStep || 0) < 2) {
          var o = null; try { o = E().odds(M().state, action.from, action.to, { strike: action.strike, fate: action.fate, skill: action.skill }); } catch (e) { o = null; }
          var faceN = (s.coachStep || 0) === 0 ? R().COACH_M1.forceFaces[0] : C().coachFace(o ? o.mod : 0);
          action = Object.assign({}, action, { face: faceN });
          s.coachStep = (s.coachStep || 0) + 1;
        }
        return action;
      },
      onResolved: function () {
        if (!S.st || !S.st.skirmish) return;
        S.st.skirmish.match = M().state; save();
      },
      onTurn: function () {},
      render: function (view) { renderBar(view, coachOn); },
      onFinish: function (p) { finishFromMatch(p && p.state || M().state); },
      onLeave: function () {
        if (S.st && S.st.skirmish && M().state) { S.st.skirmish.match = M().state; save(); }
        M().script = null; M().state = null;
        A().go('campaign', {}, { replace: true });
      },
      unmount: function () {
        if (bar && bar.node) bar.node.remove();
        if (bar && bar.ov) bar.ov.remove();
        bar = null;
        var self = me;
        setTimeout(function () {
          var cur = A().current();
          if (cur === 'match' || cur === 'settings' || cur === 'rules' || cur === 'codex') return;
          if (M().script === self) { if (S.st && S.st.skirmish && M().state && !M().state.over) { S.st.skirmish.match = M().state; save(); } M().script = null; M().state = null; }
        }, 0);
      }
    };
    return me;
  }
  function finishFromMatch(m) {
    if (!S.st || !S.st.skirmish) { A().go('campaign', {}, { replace: true }); return; }
    S.st.skirmish.match = m;
    var r = C().skirmishResult(S.st, m, {});
    S.lastResult = r;
    M().script = null; M().state = null;
    var res;
    try { res = C().finishSkirmish(S.st, {}); }
    catch (e) { console.error(e); A().go('campaign', {}, { replace: true }); return; }
    S.st = res.state; save();
    S.pendingEvents = { prev: null, events: res.events };
    A().go('campaign', {}, { replace: true });
  }

  /** the skirmish bar lives in the match screen's thumb zone (Tier 1 has no hand): stratagems, hero skills, Sutemi, retreat */
  function renderBar(view, coachOn) {
    var s = M().state; if (!s || !view || !view.hud) return;
    var wrap = view.root;
    wrap.classList.add('skirmish');
    skinTokens(view.board, s);
    var thumb = view.hud.el.thumb;
    if (!bar) bar = { node: null, mode: null, sutemi: null };
    if (!bar.node || !bar.node.isConnected) { bar.node = el('div', 'skb'); thumb.appendChild(bar.node); }
    var mine = M().isHuman(s.turn) && !s.over && !M().busy;
    var P = s.players.p1, L = R().LINEUPS[s.cfg.skirmish.lineup] || {};
    var acts = [];
    try { acts = mine ? E().legalActions(s, { cards: true, strikes: false, fate: false, skills: true }) : []; } catch (e) { acts = []; }
    var strat = {};
    acts.forEach(function (a) { if (a.type === 'stratagem') (strat[a.id] = strat[a.id] || []).push(a); });
    var skills = {};
    acts.forEach(function (a) { if (a.type === 'skill') (skills[a.id] = skills[a.id] || []).push(a); });
    var canRetreat = false;
    if (mine) { try { E().apply(s, { type: 'retreat' }, { sim: true }); canRetreat = true; } catch (e) { canRetreat = false; } }
    var sel = M().ui && M().ui.sel, selP = sel ? BC.board.pieceAt(s, sel) : null;
    var sutemiReady = selP && selP.side === 'p1' && acts.some(function (a) { return a.type === 'attack' && a.from === sel && a.skill === 'sutemi'; });
    var foes = s.board.filter(function (p) { return p && p.side === 'p2'; }).length;
    var coachHTML = '';
    if (coachOn) {
      var cstep = Math.min(2, (S.st && S.st.skirmish && S.st.skirmish.coachStep) || 0);
      coachHTML = '<div class="skb-coach">' + face('flat/jp-queen.webp', 'none', { alt: 'O-Tsuru' }) + '<span class="skb-ctx"><small>O-Tsuru\'s paper slip</small><b>' + esc(R().COACH_M1.lines[cstep]) + '</b></span></div>';
    }
    var html = coachHTML + '<div class="skb-head"><b>' + esc(LINEUP_TITLE[s.cfg.skirmish.lineup] || 'Skirmish') + '</b><small>Round ' + s.round + ' / ' + (s.cfg.skirmish.cap || 12) +
      ' · rout ' + P.captured.length + ' / ' + Math.ceil((s.start && s.start.p2 || foes) / 2) + (L.finale ? ' · finale' : '') + '</small></div><div class="skb-row">';
    P.stratagems.forEach(function (id) {
      var ok = mine && strat[id] && !P.cardPlayed;
      html += '<button class="skb-b strat' + (bar.mode && bar.mode.id === id ? ' on' : '') + '" data-skb="strat" data-id="' + id + '"' + (ok ? '' : ' aria-disabled="true" data-why="' + esc(!mine ? 'Not your turn' : P.cardPlayed ? 'One card per turn' : 'No target for it now') + '"') + '>' +
        icon('i-cloud') + '<span><b>' + esc(R().STRATAGEMS[id].name) + '</b><small>stratagem · free</small></span></button>';
    });
    ['kabukiSwap', 'arquebus'].forEach(function (id) {
      var hasSkill = s.board.some(function (p) { return p && p.side === 'p1' && (p.skills || []).indexOf(id) >= 0; });
      if (!hasSkill) return;
      var ok = mine && skills[id];
      var nm = id === 'arquebus' ? 'Arquebus shot' : 'Kabuki Swap', sub = id === 'arquebus' ? '≤ 3 in line · +2 MOD' : 'swap within 2';
      html += '<button class="skb-b skill' + (bar.mode && bar.mode.id === id ? ' on' : '') + '" data-skb="skill" data-id="' + id + '"' + (ok ? '' : ' aria-disabled="true" data-why="' + esc(!mine ? 'Not your turn' : 'Used, or no target now') + '"') + '>' +
        icon(id === 'arquebus' ? 'i-flame' : 'i-swap') + '<span><b>' + nm + '</b><small>' + sub + '</small></span></button>';
    });
    if (sutemiReady || bar.sutemi) html += '<button class="skb-b skill' + (bar.sutemi ? ' on' : '') + '" data-skb="sutemi" data-sq="' + (sel || bar.sutemi) + '">' + icon('i-skull') + '<span><b>Sutemi</b><small>' + (bar.sutemi ? 'armed · +3 on the next attack' : '+3 MOD · lose the pawn if it fails') + '</small></span></button>';
    html += '<button class="skb-b retreat" data-skb="retreat"' + (canRetreat ? '' : ' aria-disabled="true" data-why="Retreat: at the start of your turn with the hero on row 1"') + '>' + icon('i-back') + '<span><b>Retreat</b><small>lose · no Wound</small></span></button>';
    html += '</div>';
    if (bar.node._h !== html) { bar.node._h = html; bar.node.innerHTML = html; }
    if (!bar.bound) {
      bar.bound = true;
      thumb.addEventListener('click', function (e) {
        var b = e.target.closest('[data-skb]'); if (!b || !bar) return;
        if (b.getAttribute('aria-disabled') === 'true') { var why = b.getAttribute('data-why'); if (why) A().toast(why); A().haptic('illegal'); return; }
        barAction(b.getAttribute('data-skb'), b);
      });
    }
    // opponent strip: name the leader and the faction (the HUD names Kings)
    var lead = s.board.find(function (p) { return p && p.side === 'p2' && p.leader; });
    var oid = view.hud.el.opp.querySelector('.o-name');
    if (oid && lead) {
      var want = esc(BC.board.displayName(lead)) + ' <small>· ' + esc(DISPLAY_ARMIES[s.players.p2.army] ? DISPLAY_ARMIES[s.players.p2.army].short : s.players.p2.army) + ' · Veteran</small>';
      if (oid.innerHTML !== want) oid.innerHTML = want;
      var av = view.hud.el.opp.querySelector('.avatar');
      if (av && !av.querySelector('.token')) av.innerHTML = BC.board.tokenNode(lead, { mini: true }).outerHTML;
      var kh = view.hud.el.opp.querySelector('.o-king');
      if (kh) { var hh = ''; for (var k = 0; k < lead.maxHp; k++) hh += '<i class="kh' + (k < lead.hp ? ' on' : '') + '">' + icon('i-heart') + '</i>'; if (kh.innerHTML !== hh) kh.innerHTML = hh; }
    }
    var tt = view.hud.el.title, tw = '<b class="tb-field">Skirmish</b><span class="tb-sub">' + esc(LINEUP_TITLE[s.cfg.skirmish.lineup] || '') + '</span><span class="tb-round">R' + s.round + '<small>/' + (s.cfg.skirmish.cap || 12) + '</small></span>';
    if (tt && tt.innerHTML !== tw) tt.innerHTML = tw;
    var bk = view.hud.el.top.querySelector('.tb-back');
    if (bk) { var bs = bk.querySelector('span'); if (bs && bs.textContent !== 'Map') bs.textContent = 'Map'; bk.setAttribute('aria-label', 'Back to the campaign map'); }
    var sun = view.hud.el.sun, pp = Math.min(1, (s.round - 1) / Math.max(1, (s.cfg.skirmish.cap || 12) - 1));
    var sw = '<span class="sun-track"><i class="sun-fill" style="--p:' + pp.toFixed(3) + '"></i><b class="sun-dot" style="--p:' + pp.toFixed(3) + '">' + icon('i-sun') + '</b></span>';
    if (sun && sun.innerHTML !== sw) sun.innerHTML = sw;
    // desktop left rail: the Sun track counts to the round cap, and the empty Chronicle explains the skirmish
    var rl = view.hud.el.railL;
    if (rl) {
      var capN = s.cfg.skirmish.cap || 12, need = Math.ceil((s.start && s.start.p2 || foes) / 2);
      var sl = rl.querySelector('.sun-line'), sw2 = '<b>R' + s.round + '</b> of ' + capN + ' · rout <b>' + P.captured.length + ' / ' + need + '</b>';
      if (sl && sl.innerHTML !== sw2) sl.innerHTML = sw2;
      var le = rl.querySelector('.log-empty');
      if (le && !le._c) {
        le._c = 1;
        le.innerHTML = '<b>' + esc(LINEUP_TITLE[s.cfg.skirmish.lineup] || 'Skirmish') + '</b><small>' + esc(DISPLAY_ARMIES[s.players.p2.army] ? DISPLAY_ARMIES[s.players.p2.army].name : '') + '</small>' +
          '<em>Capture the ♛ leader or rout half their pieces. After round ' + capN + ' the higher War Points win; a tie goes to the side that did not start the fight.</em><small>Lose, and the hero takes a Wound; crew taken in a lost fight are gone.</small>';
      }
    }
    // targeting overlay for stratagems and skills
    renderTargets(view);
    var mtier = view.hud.el.me.querySelector('.m-tier small');
    if (mtier && mtier.textContent !== 'Skirmish · level edge') mtier.textContent = 'Skirmish · level edge';
    var orr = view.hud.el.opp.querySelector('.o-round'), ow = 'R' + s.round + '<small>/' + (s.cfg.skirmish.cap || 12) + '</small>';
    if (orr && orr.innerHTML !== ow) orr.innerHTML = ow;
  }
  function barAction(kind, b) {
    var s = M().state; if (!s) return;
    if (kind === 'retreat') {
      if (!bar.armRetreat) { bar.armRetreat = true; A().toast('Tap Retreat again: the skirmish is lost, but no Wound'); setTimeout(function () { if (bar) bar.armRetreat = false; }, 3000); return; }
      bar.armRetreat = false; M().act({ type: 'retreat' }); return;
    }
    if (kind === 'sutemi') { var q = b.getAttribute('data-sq'); bar.sutemi = bar.sutemi ? null : q; A().sound('tap'); M().refresh(); return; }
    var id = b.getAttribute('data-id');
    if (bar.mode && bar.mode.id === id) { bar.mode = null; M().refresh(); return; }
    var acts = E().legalActions(s, { cards: true, strikes: false, fate: false, skills: true }).filter(function (a) { return a.type === (kind === 'strat' ? 'stratagem' : 'skill') && a.id === id; });
    if (!acts.length) return;
    if (kind === 'strat' && acts.length === 1 && (!acts[0].targets || !acts[0].targets.length)) {
      if (!bar.armStrat || bar.armStrat !== id) { bar.armStrat = id; A().toast(R().STRATAGEMS[id].name + ': ' + R().STRATAGEMS[id].text + ' · tap again to play'); setTimeout(function () { if (bar) bar.armStrat = null; }, 3500); return; }
      bar.armStrat = null; M().act(acts[0]); return;
    }
    bar.mode = { kind: kind, id: id, acts: acts };
    A().sound('pick');
    M().refresh();
  }
  function targetSqOf(a) { return a.type === 'skill' ? a.to : (a.targets && a.targets[0]) || null; }
  function renderTargets(view) {
    var s = M().state;
    if (bar.ov && (!bar.mode || !bar.ov.isConnected)) { bar.ov.remove(); bar.ov = null; }
    if (!bar.mode) return;
    var board = view.board.board;
    if (!bar.ov) { bar.ov = el('div', 'skb-ov'); board.appendChild(bar.ov);
      ['pointerdown', 'pointerup', 'touchstart'].forEach(function (n) { bar.ov.addEventListener(n, function (e) { if (e.target.closest('[data-sq],[data-skbx]')) e.stopPropagation(); }); });
      bar.ov.addEventListener('click', function (e) {
      var c = e.target.closest('[data-sq]'); if (!c || !bar || !bar.mode) return;
      var sq = c.getAttribute('data-sq'), a = bar.mode.map[sq];
      if (!a) return;
      bar.mode = null;
      M().act(a);
    }); }
    var sqs = {};
    bar.mode.acts.forEach(function (a) {
      var q = targetSqOf(a); if (!q) return;
      if (a.type === 'stratagem' && a.id === 'kunitomoVolley') { for (var f = 0; f < s.size; f++) sqs['abcdef'.charAt(f) + q.slice(1)] = a; }   // a row: every square of it
      else sqs[q] = a;
    });
    bar.mode.map = sqs;
    var html = '';
    Object.keys(sqs).forEach(function (q) {
      var c = view.board.center(q), a = sqs[q], pill = '';
      if (a.type === 'skill' && a.id === 'arquebus') { try { var o = E().odds(s, a.from, a.to, { shot: true }); if (o) pill = '<b class="skb-pill">' + (o.kill ? '☠' + pct(o.kill) : '♥' + pct(o.hit)) + '</b>'; } catch (e) { /* no odds */ } }
      html += '<button class="skb-t" data-sq="' + q + '" style="left:' + (c.x - c.size / 2) + 'px;top:' + (c.y - c.size / 2) + 'px;width:' + c.size + 'px;height:' + c.size + 'px" aria-label="Target ' + q + '">' + pill + '</button>';
    });
    var name = bar.mode.kind === 'strat' ? R().STRATAGEMS[bar.mode.id].name : bar.mode.id === 'arquebus' ? 'Arquebus shot' : 'Kabuki Swap';
    html = '<div class="skb-msg"><b>' + esc(name) + '</b> · choose a glowing square <button class="link" data-skbx="1">Cancel</button></div>' + html;
    if (bar.ov._h !== html) { bar.ov._h = html; bar.ov.innerHTML = html; var x = bar.ov.querySelector('[data-skbx]'); if (x) x.addEventListener('click', function (e) { e.stopPropagation(); bar.mode = null; M().refresh(); }); }
  }
  // =================================================================== endings
  function renderEnding() {
    var st = S.st, E_ = st.ending; if (!E_) { renderTitle(S.root); return; }
    recordEnding(st);
    var art = E_.id === 'B' ? 'units/jp-king.webp' : E_.id === 'A' ? 'units/jp-shogun-ieyasu.webp' : DD().CHARACTERS[hero().char].token;
    var pages = [
      '<span class="en-art">' + portrait(art, { full: true, alt: '' }) + '</span><small class="en-k">' + esc(E_.id === 'bystander' ? 'Soft fail' : E_.id === 'A' ? 'Ending A · historical' : 'Ending B · counterfactual') + '</small><h2>' + esc(E_.title) + '</h2><p class="en-text">' + esc(E_.text) + '</p>' + (E_.coda ? '<p class="en-coda">' + esc(E_.coda) + '</p>' : ''),
      '<span class="en-art">' + portrait(DD().CHARACTERS[hero().char].token, { full: true, alt: '' }) + '</span><small class="en-k">Epilogue</small>' + E_.epilogues.map(function (t) { return '<p class="en-ep">' + esc(t) + '</p>'; }).join(''),
      '<small class="en-k">The Chronicle remembers</small><h2>Renown +' + E_.renown.total + '</h2><ul class="en-ren"><li><span>' + esc(E_.title) + '</span><b>+' + E_.renown.ending + '</b></li>' +
        (E_.renown.timuraji ? '<li><span>The Timuraji found</span><b>+' + E_.renown.timuraji + '</b></li>' : '') + '<li><span>Leftover silver (' + E_.silver + ')</span><b>+' + E_.renown.silver + '</b></li></ul>' +
        (E_.levelUp ? '<p class="en-unlock">' + icon('i-lock') + 'Tokugawa Renown Lv ' + E_.levelUp.lv + (E_.levelUp.cards.length ? ' · unlocked: ' + E_.levelUp.cards.map(function (id) { var c = DD().card(id); return esc(c ? c.name : id); }).join(', ') + ' (Deck, Tier 3)' : '') + '</p>' : '') +
        (E_.banner ? '<p class="en-banner">Hub banner: <b>' + esc(E_.banner) + '</b></p>' : '') + '<p class="en-codex">' + icon('i-scroll') + 'Codex: ' + esc(E_.title) + (E_.timuraji ? ' · The Elephant at Fuwa' : '') + '</p>'
    ];
    var k = Math.min(S.ending, pages.length - 1);
    S.root.innerHTML = '<div class="screen ending" data-id="' + E_.id + '"><div class="en-card">' + pages[k] + '</div>' +
      '<div class="en-dots">' + pages.map(function (_, i) { return '<i' + (i === k ? ' class="on"' : '') + '></i>'; }).join('') + '</div>' +
      '<div class="en-actions">' + (k < pages.length - 1 ? '<button class="btn" data-act="en-next">Continue ▸</button>' : '<button class="btn ghost" data-act="en-new">New campaign</button><button class="btn" data-act="back">Hub</button>') + '</div></div>';
  }
  function recordEnding(st) {
    var E_ = st.ending; if (!E_ || E_.recorded) return;
    var P = A().progress;
    P.campaign = P.campaign || { endings: [], timuraji: false, banners: [] };
    if (P.campaign.endings.indexOf(E_.id) < 0) P.campaign.endings.push(E_.id);
    if (E_.banner && P.campaign.banners.indexOf(E_.banner) < 0) P.campaign.banners.push(E_.banner);
    if (E_.timuraji) { P.campaign.timuraji = true; A().unlockCodex('place:B5'); }
    A().unlockCodex('ending:' + E_.id);
    var rr = A().addRenown('tokugawa', E_.renown.total);
    E_.levelUp = rr.levelAfter > rr.levelBefore ? { lv: rr.levelAfter, cards: rr.unlocks.slice() } : null;
    A().saveProgress();
    E_.recorded = true;
    save();
  }

  // =================================================================== input
  function onClick(e) {
    var b = e.target.closest('[data-act]');
    if (!b || !S.root || !S.root.contains(b)) {
      var tile = e.target.closest('.ct'); if (tile) { tapTile(tile.getAttribute('data-tile')); return; }
      var sqEl = e.target.closest('.dep-board .sq'); if (sqEl) { onDeployTap(sqEl.getAttribute('data-sq')); return; }
      return;
    }
    if (b.getAttribute('aria-disabled') === 'true') { var why = b.getAttribute('data-why'); if (why) A().toast(why); A().haptic('illegal'); shake(b); return; }
    act(b.getAttribute('data-act'), b, e);
  }
  function shake(n) { n.classList.remove('cshake'); void n.offsetWidth; n.classList.add('cshake'); }
  function act(name, b) {
    var v = b.getAttribute('data-v');
    switch (name) {
      case 'back': A().back('hub'); return;
      case 'hero': return startCampaign(b.getAttribute('data-id'));
      case 'continue': S.st = load(); S.prevHeat = null; S.prevSilver = null; render(); return;
      case 'menu': return toggleMenu(true);
      case 'menu-close': return toggleMenu(false);
      case 'menu-hub': toggleMenu(false); A().go('hub', {}, { replace: false }); return;
      case 'menu-settings': toggleMenu(false); A().go('settings', { from: 'campaign' }); return;
      case 'menu-abandon': {
        if (!S.armAbandon) { S.armAbandon = true; b.classList.add('armed'); b.querySelector('span').textContent = 'Tap again: abandon this campaign'; return; }
        S.armAbandon = false; A().drop(SAVE_KEY); S.st = null; toggleMenu(false); render(); return;
      }
      case 'clock': {
        var trk = S.root.querySelector('.cmp-trk');
        if (S.compact && trk) { trk.classList.toggle('open'); return; }
        S.tab = 'journal'; if (!S.desk) S.sheet = 'full'; render(); return;
      }
      case 'center': { var t = b.getAttribute('data-tile'); if (t) { S.inspect = t === S.st.hero.pos ? null : t; askTravel(t); render(); flashTile(t); } return; }
      case 'grip': S.sheet = S.sheet === 'peek' ? 'half' : S.sheet === 'half' ? 'full' : 'peek'; S.userHalf = S.sheet === 'half'; render(); return;
      case 'sheet': S.sheet = v; S.userHalf = v === 'half'; render(); return;
      case 'tab': S.tab = v; if (!S.desk) S.sheet = 'full'; render(); return;
      case 'end': return endTurn();
      case 'wait-night': return waitNight();
      case 'opt': return optTap(b.getAttribute('data-key'));
      case 'sake': S.sake = !S.sake; render(); return;
      case 'adv': S.adv = !S.adv; render(); return;
      case 'stake': S.bet = +v; render(); return;
      case 'reroll': case 'accept': case 'skill': return resolvePending(name);
      case 'continue-roll': if (S.contResolve) S.contResolve(); return;
      case 'typed': { var p = b; finishTyping(p, p.getAttribute('data-key'), C().sheet(S.st).line || ''); return; }
      case 'npc': return npcLine(b.getAttribute('data-id'));
      case 'dawn': if (S.dawnResolve) S.dawnResolve(); return;
      case 'story': if (S.storyResolve) S.storyResolve(); return;
      case 'uninspect': S.inspect = null; S.travelAsk = null; render(); return;
      case 'travel': return travel(b.getAttribute('data-tile'));
      case 'stat': return run('spendStat', [v]);
      case 'xp': return run('assignXp', [v]);
      case 'release': {            // two taps: a crew card (named recruits too) is gone for good
        if (S.armRelease !== v) {
          S.armRelease = v; clearTimeout(S.armReleaseT);
          S.armReleaseT = setTimeout(function () { S.armRelease = null; render(); }, 4000);
          var c0 = S.st.crew.find(function (c) { return c.uid === v; });
          A().toast('Release ' + (c0 ? crewName(c0) : 'this card') + ' for good? Tap again');
          render(); return;
        }
        S.armRelease = null; clearTimeout(S.armReleaseT);
        return run('releaseCrew', [v]);
      }
      case 'drop': return run('dropItem', [v]);
      case 'discard': return run('discardStratagem', [v]);
      case 'use': return run('useItem', [v]);
      case 'levelup': {
        var c1 = S.st.crew.find(function (c) { return c.uid === v; }), nx1 = c1 && R().LEVELS[c1.lvl + 1], cc1 = c1 && crewCard(c1);
        A().sound('star');
        return run('levelUp', [v]).then(function (ok) {
          if (!ok || !c1) return;
          var c2 = S.st.crew.find(function (c) { return c.uid === v; }); if (!c2 || c2.lvl === c1.lvl) return;
          A().sound('legend');
          banner('LEVEL ' + c2.lvl, crewName(c2) + (nx1 && nx1.skill && cc1.skill ? ' · skill unlocked: ' + skillName(cc1.skill) : nx1 && nx1.hp ? ' · +1 max heart' : nx1 && nx1.goldRim ? ' · gold rim, skill upgraded' : ' · level edge +1'), 'dawn', 1500);
        });
      }
      case 'dep-toggle': {
        var uids = deployedUids(), i = uids.indexOf(v);
        if (i >= 0) uids.splice(i, 1); else if (uids.length < R().CREW_MAX) uids.push(v); else { A().toast('Seven crew at most'); return; }
        S.depSel = null; A().sound('tap'); redeploy(uids, null); return;
      }
      case 'dep-auto': S.depSel = null; redeploy(deployedUids(), null); return;
      case 'dep-fight': A().sound('tap'); startMatch(); return;
      case 'en-next': S.ending++; renderEnding(); return;
      case 'en-new': A().drop(SAVE_KEY); S.st = null; S.ending = 0; render(); return;
    }
  }
  function flashTile(t) { var e = document.getElementById('ct-' + t); if (e) { e.classList.remove('ping'); void e.offsetWidth; e.classList.add('ping'); } }
  function toggleMenu(on) {
    var m = S.root.querySelector('.cmp-menu-sheet'); if (!m) return;
    S.armAbandon = false;
    m.hidden = !on;
    if (on) m.innerHTML = '<div class="mn-card" role="menu"><div class="mn-head"><b>Campaign</b><button class="ib" data-act="menu-close" aria-label="Close">' + icon('i-close') + '</button></div>' +
      '<p class="mn-note">Autosaved after every action. ' + esc(hero().name) + ' · Day ' + S.st.day + '.</p>' +
      '<button class="mn-item" data-act="menu-hub">' + icon('i-back') + '<span>Leave to the hub</span></button>' +
      '<button class="mn-item" data-act="tab" data-v="journal">' + icon('h-book') + '<span>Journal</span></button>' +
      '<button class="mn-item" data-act="menu-settings">' + icon('i-gear') + '<span>Settings</span></button>' +
      '<button class="mn-item danger" data-act="menu-abandon">' + icon('i-close') + '<span>Abandon campaign</span></button></div>';
  }
  function npcLine(id) {
    var n = C().npcsAt(S.st, S.st.hero.pos).find(function (x) { return x.id === id; });
    if (!n) return;
    var lines = n.lines.length ? n.lines : [n.tic ? '(' + n.tic + ')' : '…'];
    S.npcIdx = ((S.npcIdx || 0) + 1) % lines.length;
    A().toast(n.name + ': "' + lines[S.npcIdx] + '"', { ms: 5200 });
  }
  function startCampaign(heroId) {
    S.st = C().newCampaign(heroId, seedNow(), { progressMatches: A().progress.matches || 0 });
    S.sheet = 'half'; S.inspect = null; S.travelAsk = null; S.typed = {}; S.prevHeat = null; S.prevSilver = null; S.ending = 0;
    save();
    A().sound('turn');
    if (S.root) S.root.innerHTML = '';
    render();
  }
  function tapTile(t) {
    var st = S.st; if (!st || S.busy) return;
    if (st.phase !== 'day' && st.phase !== 'march') return;
    if (st.encounter || st.pending || st.phase === 'tent') { A().toast('Answer the encounter first'); A().haptic('illegal'); shake(S.root.querySelector('.cmp-sheet')); return; }
    var R_ = canMove() ? C().reachable(st) : {};
    if (R_[t]) { S.inspect = null; S.travelAsk = null; S.sheet = 'peek'; S.userHalf = false; A().sound('tap'); run('move', [t]); return; }
    if (t === st.hero.pos) { S.inspect = null; S.travelAsk = null; if (S.sheet === 'peek') S.sheet = 'half'; render(); return; }
    if (S.travelAsk && S.travelAsk.tile === t && S.travelAsk.plan) { travel(t); return; }
    S.inspect = t; askTravel(t);
    if (S.sheet === 'full') S.sheet = 'peek';
    A().sound('tap');
    render();
  }
  function askTravel(t) {
    var st = S.st;
    if (st.phase === 'march' && t !== st.hero.pos && !(C().reachable(st) || {})[t]) A().toast('No auto-travel at night · move up to 2 steps a turn');
    var plan = st.phase === 'day' && !st.turn.moved && t !== st.hero.pos ? C().planPath(st, t) : null;
    S.travelAsk = plan && plan.turns ? { tile: t, plan: plan } : (plan ? null : { tile: t, plan: null });
  }
  function travel(t) {
    if (S.busy) return;
    S.inspect = null; S.travelAsk = null; S.sheet = 'peek';
    var res = C().travel(S.st, t); S.st = res.state; save();
    (function step() {
      if (!S.st.travel || !S.mounted) { render(); return; }
      run('travelStep', []).then(function (ok) { if (ok !== false && S.st.travel && S.mounted) setTimeout(step, dur(180)); else render(); });
    })();
  }
  function endTurn() {
    var st = S.st; if (!st || S.busy) return;
    if (st.phase !== 'day' && st.phase !== 'march') return;
    if (st.pending) { A().toast('Choose: reroll or accept'); return; }
    if (C().decisions(st).some(function (d) { return d.kind === 'releaseCrew' || d.kind === 'dropItem' || d.kind === 'discardStrat'; })) { A().toast('Make room first: release, drop or discard'); S.sheet = 'full'; S.tab = 'crew'; render(); return; }
    S.inspect = null; S.travelAsk = null;
    A().sound('tap');
    run('endTurn', []);
  }
  function optTap(key) {
    var st = S.st; if (S.busy) return;
    if (st.pending) { A().toast('Choose first: reroll or accept'); var pb = S.root.querySelector('.pend, .cr-btns'); if (pb && pb.animate) pb.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 260 }); return; }
    if (key.indexOf('tent:') === 0) {
      var k = key.split(':');
      return run('tentCheck', [k[1], k[2], diceOpts()], { rowKey: key });
    }
    if (key.indexOf('inv:') === 0) return run('inventoryAct', [key.slice(4), diceOpts()], { rowKey: key });
    var views = C().options(st), v = views.find(function (x) { return x.key === key; });
    if (!v) return;
    S.lastView = {}; views.forEach(function (x) { S.lastView[x.key] = x; });
    var opts = diceOpts();
    if (v.sakeAvailable && S.sake) opts.sake = true;
    if (v.skillAdvantage && S.adv) opts.skill = true;
    if (v.kind === 'bet') opts.stake = S.bet;
    S.sake = false; S.adv = false;
    if (v.kind === 'fight') A().sound('whoosh'); else if (v.kind === 'sure') A().sound(v.price ? 'coin' : 'tap'); else A().sound('tap');
    run('act', [key, opts], { rowKey: (v.kind === 'roll' || v.kind === 'contest' || v.kind === 'opposed' || v.kind === 'bet') ? key : null });
  }
  function diceOpts() { return {}; }
  function resolvePending(choice) {
    if (!S.st || !S.st.pending) return;
    var key = S.freezeRow || S.st.pending.key;
    var fin = S.pendingResolve; S.pendingResolve = null;
    S.next = function () {
      var o = S.st.pending && S.st.pending.where === 'tent' ? 'tent:' + S.st.pending.side + ':' + S.st.pending.verb : key;
      run('resolvePending', [choice === 'skill' ? 'skill' : choice === 'reroll' ? 'reroll' : 'accept'], { rowKey: choice === 'reroll' ? o : null });
    };
    if (fin) fin(); else { var n = S.next; S.next = null; n(); }
  }

  // ---- phone sheet: drag the grip (flick > 0.5 px/ms snaps to the next height)
  function bindGrip(root) {
    var drag = null;
    root.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('.grip'); if (!g || S.desk) return;
      var sheet = root.querySelector('.cmp-sheet');
      drag = { y0: e.clientY, t0: performance.now(), h0: sheet.getBoundingClientRect().height, moved: false };
      g.setPointerCapture && g.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dy = e.clientY - drag.y0; if (Math.abs(dy) > 6) drag.moved = true;
      if (drag.moved) { var sheet = root.querySelector('.cmp-sheet'); sheet.style.height = Math.max(100, drag.h0 - dy) + 'px'; sheet.classList.add('dragging'); }
    });
    root.addEventListener('pointerup', function (e) {
      if (!drag) return;
      var d = drag; drag = null;
      var sheet = root.querySelector('.cmp-sheet'); sheet.style.height = ''; sheet.classList.remove('dragging');
      if (!d.moved) return;
      var dy = e.clientY - d.y0, v = dy / Math.max(1, performance.now() - d.t0);
      var order = ['peek', 'half', 'full'], i = order.indexOf(S.sheet);
      if (v < -0.5 || dy < -80) i = Math.min(2, i + 1); else if (v > 0.5 || dy > 80) i = Math.max(0, i - 1);
      S.sheet = order[i]; S.userHalf = S.sheet === 'half';
      S.suppressClick = true; setTimeout(function () { S.suppressClick = false; }, 50);
      render();
    });
  }

  // ---- keyboard (desktop): 1–7 options, J journal, C crew, I inventory, Space end turn, Esc
  function onKey(e) {
    if (!S.st || !S.mounted) return false;
    var k = e.key;
    if (S.dawnResolve && (k === 'Enter' || k === ' ' || k === 'Escape')) { S.dawnResolve(); return true; }
    if (S.storyResolve && (k === 'Enter' || k === ' ')) { S.storyResolve(); return true; }
    if (S.contResolve && (k === 'Enter' || k === ' ')) { S.contResolve(); return true; }
    if (S.st.phase === 'ended' || S.st.phase === 'skirmish') return false;
    if (/^[0-9]$/.test(k)) {                    // 1–9 and 0 (= the tenth row)
      var rows = S.root.querySelectorAll('.cmp-sheet .opt .opt-main');
      var b = rows[k === '0' ? 9 : +k - 1]; if (b) { var det = b.closest('details'); if (det) det.open = true; b.click(); return true; }
      return false;
    }
    if (k === ' ' || k === 'Spacebar') { endTurn(); return true; }
    if (k === 'j' || k === 'J') { S.tab = 'journal'; if (!S.desk) S.sheet = 'full'; render(); return true; }
    if (k === 'c' || k === 'C') { S.tab = 'crew'; if (!S.desk) S.sheet = 'full'; render(); return true; }
    if (k === 'i' || k === 'I') { S.tab = 'inventory'; if (!S.desk) S.sheet = 'full'; render(); return true; }
    if (k === 'Escape') { if (S.inspect) { S.inspect = null; S.travelAsk = null; } else if (S.sheet !== 'peek' && !S.st.encounter) S.sheet = 'peek'; toggleMenu(false); render(); return true; }
    return false;
  }

  // =================================================================== mount / unmount
  function mount(root, params) {
    ensureSprite();
    registerArmies();
    S.root = root; S.mounted = true;
    S.mq = window.matchMedia('(min-width: 1024px) and (orientation: landscape)');
    S.desk = S.mq.matches;
    S.mqFn = function () { S.desk = S.mq.matches; if (S.root) { S.root.innerHTML = ''; render(); } };
    if (S.mq.addEventListener) S.mq.addEventListener('change', S.mqFn);
    if (!S.pendingEvents) S.st = load();     // storage is the source of truth (a reset elsewhere clears the campaign)
    S.prevHeat = null; S.prevSilver = null;
    S.clickFn = function (e) { if (S.suppressClick) return; A().firstGesture(); onClick(e); };
    root.addEventListener('click', S.clickFn);
    S.toggleFn = function (e) { if (e.target && e.target.classList && e.target.classList.contains('shop-d')) S.shopOpen = e.target.open; };
    root.addEventListener('toggle', S.toggleFn, true);
    S.holdHud = null;
    bindGrip(root);
    S.resizeFn = function () { if (S.st && S.st.phase !== 'skirmish' && S.st.phase !== 'ended') centerMap(); };
    window.addEventListener('resize', S.resizeFn);
    S.busy = false; S.freeze = false;
    render();
    if (S.pendingEvents && S.st) {
      var pe = S.pendingEvents; S.pendingEvents = null;
      S.busy = true;
      present(pe.prev || S.st, pe.events, {}).catch(function (e) { console.error(e); }).then(function () {
        S.busy = false;
        if (S.st.phase === 'skirmish') { S.deploy = null; render(); return; }
        render();
      });
    }
  }
  function unmount() {
    S.mounted = false;
    if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
    if (S.root && S.clickFn) S.root.removeEventListener('click', S.clickFn);
    if (S.root && S.toggleFn) S.root.removeEventListener('toggle', S.toggleFn, true);
    S.holdHud = null;
    if (S.mq && S.mq.removeEventListener) S.mq.removeEventListener('change', S.mqFn);
    window.removeEventListener('resize', S.resizeFn);
    if (S.dawnResolve) S.dawnResolve(); if (S.storyResolve) S.storyResolve(); if (S.contResolve) S.contResolve();
    if (S.pendingResolve) { var f = S.pendingResolve; S.pendingResolve = null; f(); }
    S.root = null;
  }

  var api = { mount: mount, unmount: unmount, onKey: onKey, hasSave: hasSave, registerArmies: registerArmies,
    _S: S, state: function () { return S.st; }, render: render };
  if (hasDOM) { if (window.BCT) window.BCT.campaign = api; else window.addEventListener('DOMContentLoaded', function () { if (window.BCT) window.BCT.campaign = api; }); }
  return { uiCampaign: api };
});
