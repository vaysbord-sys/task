/* ui-app.js — router, screen mount/unmount, settings, persistence, progress (Renown / Codex / hints)
   and the match controller (BC.match): the glue between the pure engine and the presentation modules.
   The UI never computes rules: every legality, odds and outcome comes from BC.engine. */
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

  // ------------------------------------------------------------------ storage
  var KEYS = { settings: 'bc1.settings', progress: 'bc1.progress', match: 'bc1.match', campaign: 'bc1.campaign' };
  var clearedOld = false;
  function load(key) {
    try {
      var raw = root().localStorage.getItem(key);
      if (!raw) return null;
      var v = JSON.parse(raw);
      if (!v || v.v !== 1) { root().localStorage.removeItem(key); clearedOld = true; return null; }
      return v;
    } catch (e) { return null; }
  }
  function store(key, v) { try { root().localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function drop(key) { try { root().localStorage.removeItem(key); } catch (e) { /* private mode */ } }
  function root() { return typeof window !== 'undefined' ? window : {}; }

  var SETTINGS0 = { v: 1, volume: 0.6, muted: false, haptics: true, speed: 'standard', aiSpeed: 'normal', dice: 'app', textScale: 1,
    reducedMotion: 'system', trainingWheels: false, threatDefault: false };
  function progress0() {
    return { v: 1, renown: { tokugawa: 0, maurya: 0 }, tier: 1, tutorialDone: false, matches: 0, wins: 0, codex: {}, hints: {},
      hall: { tokugawa: [], maurya: [] }, decks: {}, lastSetup: null, campaign: { endings: [], timuraji: false, banners: [] },
      firstMatchCards: 2, lossStreak: 0 };
  }
  var settings = Object.assign({}, SETTINGS0);
  var progress = progress0();

  function saveSettings() { store(KEYS.settings, settings); applySettings(); }
  function saveProgress() { store(KEYS.progress, progress); }
  function applySettings() {
    if (!hasDOM) return;
    var html = document.documentElement;
    html.style.setProperty('--text-scale', String(settings.textScale || 1));
    html.setAttribute('data-ts', (settings.textScale || 1) > 1.2 ? 'xl' : (settings.textScale || 1) > 1.05 ? 'lg' : 'n');
    var reduced = settings.reducedMotion === 'on' ||
      (settings.reducedMotion === 'system' && root().matchMedia && root().matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduced) html.setAttribute('data-motion', 'reduced'); else html.removeAttribute('data-motion');
    audioCall('setVolume', settings.volume);
    audioCall('setHaptics', !!settings.haptics);
    audioCall('setMuted', !!settings.muted);
    audioCall('mute', !!settings.muted);
  }
  function reducedMotion() { return hasDOM && document.documentElement.getAttribute('data-motion') === 'reduced'; }

  // ------------------------------------------------------------------ params (test hooks: ?seed=7&speed=instant)
  var params = {};
  function readParams() {
    params = {};
    try {
      var q = (root().location && root().location.search || '').replace(/^\?/, '');
      q.split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '1'); });
    } catch (e) { /* no location */ }
  }
  function speed() { return params.speed || settings.speed || 'standard'; }
  function testMode() { return !!params.speed || !!params.seed; }

  // ------------------------------------------------------------------ audio / haptics (degrade to silence)
  var HAPTIC = { select: 8, move: 12, illegal: [20, 40, 20], die: 25, hit: 35, kill: [30, 30, 60], cut: [20, 20, 20, 20, 90],
    clash: [40, 30, 40], riposte: [60, 40, 60], peril: [80, 60, 80], victory: [30, 40, 30, 40, 120], heat: [25, 25, 25] };
  function audioCall(fn) {
    try {
      var a = BC.audio; if (!a || typeof a[fn] !== 'function') return undefined;
      return a[fn].apply(a, Array.prototype.slice.call(arguments, 1));
    } catch (e) { return undefined; }
  }
  /** audio.js mutes itself and fires each cue's haptic pattern, so cues go through even when muted */
  function sound(cue, opts) { audioCall('play', cue, opts); }
  function haptic(name) {
    if (!settings.haptics) return;
    try {
      if (BC.audio && typeof BC.audio.play === 'function') return;      // cue-coupled haptics live in audio.js
      var nav = root().navigator;
      if (nav && typeof nav.vibrate === 'function' && HAPTIC[name] != null) nav.vibrate(HAPTIC[name]);
    } catch (e) { /* unsupported */ }
  }
  var gestured = false;
  function firstGesture() {
    if (gestured) return; gestured = true;
    if (audioCall('init') === undefined) audioCall('unlock');
    applySettings();
  }
  function toggleMute() {
    settings.muted = !settings.muted; saveSettings();
    toast(settings.muted ? 'Sound off' : 'Sound on');
    if (M.view && M.view.hud && M.view.hud.refreshMute) M.view.hud.refreshMute();
    if (BC.uiCampaign && typeof BC.uiCampaign.refreshMute === 'function') BC.uiCampaign.refreshMute();
  }

  // ------------------------------------------------------------------ toasts & announcements
  function toast(text, opts) {
    if (!hasDOM) return;
    opts = opts || {};
    var box = document.getElementById('toasts'); if (!box) return;
    while (box.children.length >= 2) box.removeChild(box.firstChild);
    // match screen: toasts sit just above the context line (never over the board) and are short-lived
    if (currentName === 'match' && !opts.ms) opts = Object.assign({}, opts, { ms: 1600 });
    var t = document.createElement('div');
    t.className = 'toast' + (opts.kind ? ' toast-' + opts.kind : '');
    t.textContent = text;
    box.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, opts.ms || 2200);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, (opts.ms || 2200) + 400);
  }
  function clearToasts() {
    if (!hasDOM) return;
    var box = document.getElementById('toasts'); if (!box) return;
    Array.prototype.forEach.call(box.children, function (t) { t.classList.add('out'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300); });
  }
  function announce(text, assertive) {
    if (!hasDOM) return;
    var el = document.getElementById(assertive ? 'live-assert' : 'live'); if (!el) return;
    el.textContent = ''; setTimeout(function () { el.textContent = text; }, 30);
  }

  // ------------------------------------------------------------------ progress helpers
  function renownLevel(army) { return BC.data.renownLevel(progress.renown[army] || 0); }
  function addRenown(army, n) {
    var before = progress.renown[army] || 0, lb = BC.data.renownLevel(before);
    progress.renown[army] = before + n;
    var la = BC.data.renownLevel(progress.renown[army]);
    var unlocks = [];
    for (var l = lb + 1; l <= la; l++) unlocks = unlocks.concat(BC.data.ARMIES[army].unlock[l] || []);
    return { army: army, before: before, after: progress.renown[army], levelBefore: lb, levelAfter: la, unlocks: unlocks };
  }
  function unlockCodex(id) { if (!progress.codex[id]) { progress.codex[id] = true; return true; } return false; }
  function codexEntries() {
    var D = BC.data, out = [];
    Object.keys(D.CHARACTERS).forEach(function (k) {
      var c = D.CHARACTERS[k];
      if (c.hook) out.push({ id: 'char:' + k, cat: 'people', key: k, name: c.name, data: c });
    });
    D.CARDS.forEach(function (c) { out.push({ id: 'card:' + c.id, cat: 'cards', key: c.id, name: c.name, data: c }); });
    Object.keys(D.COMMANDERS).forEach(function (k) { out.push({ id: 'card:' + k, cat: 'cards', key: k, name: D.COMMANDERS[k].name, data: D.COMMANDERS[k], commander: true }); });
    D.CODEX.battles.forEach(function (b) { out.push({ id: b.id, cat: 'battles', key: b.id, name: b.name, data: b }); });
    var R = BC.region1;
    if (R && R.LOCATIONS) {
      var locs = Array.isArray(R.LOCATIONS) ? R.LOCATIONS : Object.keys(R.LOCATIONS).map(function (k) { var v = R.LOCATIONS[k]; return Object.assign({ id: v.id || k }, v); });
      locs.forEach(function (l) { out.push({ id: 'place:' + l.id, cat: 'places', key: l.id, name: l.name || l.id, data: l }); });
    }
    if (R && R.ENDINGS) {
      var ends = Array.isArray(R.ENDINGS) ? R.ENDINGS : Object.keys(R.ENDINGS).map(function (k) { var v = R.ENDINGS[k]; return Object.assign({ id: v.id || k }, v); });
      ends.forEach(function (e) { out.push({ id: 'ending:' + e.id, cat: 'endings', key: e.id, name: e.name || e.title || e.id, data: e }); });
    }
    return out;
  }
  function seeHint(id) { if (progress.hints[id]) return false; progress.hints[id] = true; saveProgress(); return true; }
  function hintText(id) { var h = BC.data.HINTS.find(function (x) { return x.id === id; }); return h ? h.text : ''; }

  // ------------------------------------------------------------------ router
  var ROUTES = ['hub', 'setup', 'match', 'results', 'campaign', 'codex', 'settings', 'rules', 'deck'];
  var current = null, currentName = null, routeParams = {}, navStack = [];
  function parseHash() {
    var h = (root().location && root().location.hash || '').replace(/^#\/?/, '');
    var name = h.split('?')[0];
    return ROUTES.indexOf(name) >= 0 ? name : 'hub';
  }
  function go(name, p, opts) {
    opts = opts || {};
    routeParams[name] = p || {};
    var hash = '#/' + name;
    try {
      if (opts.replace) root().history.replaceState({ r: name }, '', hash);
      else root().history.pushState({ r: name }, '', hash);
    } catch (e) { try { root().location.hash = hash; } catch (e2) { /* no history */ } }
    mount(name);
  }
  function back(fallback) {
    if (navStack.length > 1) { try { root().history.back(); return; } catch (e) { /* fall through */ } }
    go(fallback || 'hub', {}, { replace: true });
  }
  function mount(name) {
    if (!hasDOM) return;
    var appEl = document.getElementById('app');
    if (current && current.unmount) { try { current.unmount(); } catch (e) { console.warn(e); } }
    appEl.innerHTML = '';
    appEl.className = 'app route-' + name;
    currentName = name;
    if (navStack[navStack.length - 1] !== name) navStack.push(name);
    if (navStack.length > 30) navStack.shift();
    var mod = null;
    if (name === 'campaign') mod = (BC.uiCampaign && BC.uiCampaign.mount) ? BC.uiCampaign : (BC.screens && BC.screens.campaignPlaceholder);
    else mod = BC.screens && BC.screens[name];
    if (name === 'match' && !BC.match.state) { var ok = BC.match.resume(); if (!ok) { go('hub', {}, { replace: true }); return; } }
    if (!mod) mod = BC.screens.hub;
    current = mod;
    try { mod.mount(appEl, routeParams[name] || {}); }
    catch (e) { console.error(e); appEl.innerHTML = ''; current = BC.screens.hub; currentName = 'hub'; BC.screens.hub.mount(appEl, {}); }
    try { appEl.scrollTop = 0; root().scrollTo(0, 0); } catch (e) { /* jsdom */ }
  }
  function onPop() {
    var name = parseHash();
    navStack.pop();
    if (currentName === 'match' && BC.match.state && !BC.match.state.over) BC.match.save();
    mount(name);
  }

  // ------------------------------------------------------------------ keyboard
  function onKey(e) {
    firstGesture();
    if (e.target && /input|textarea|select/i.test(e.target.tagName) && e.key !== 'Escape') return;
    if (current && typeof current.onKey === 'function' && current.onKey(e) === true) { e.preventDefault(); return; }
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey) { toggleMute(); e.preventDefault(); }
  }

  // ------------------------------------------------------------------ match controller
  var E = function () { return BC.engine; };
  var M = {
    state: null, undo: [], stats: null, meta: null, busy: false, view: null, script: null, finished: false,
    ui: null, lastEvents: [], _aiToken: 0
  };
  function freshUI() {
    return { sel: null, moves: [], target: null, targetAt: 0, strike: null, fate: false, armedStrike: null,
      card: null, picks: [], mode: 'idle', promo: null, threat: !!settings.threatDefault, threatAuto: false, cursor: null,
      inspect: null, hover: null, keypad: null, hint: null, log: false, menu: false, shortcuts: false, aiRing: null, aiPill: null };
  }
  M.isHuman = function (side) { return !!(M.state && M.state.cfg.human.indexOf(side) >= 0); };
  M.humanSide = function () {
    if (!M.state) return 'p1';
    var h = M.state.cfg.human;
    if (h.length === 1) return h[0];
    return M.state.turn;      // hot-seat: whoever is to move
  };
  M.bottomSide = function () {
    if (!M.state) return 'p1';
    if (M.state.cfg.mode === 'hotseat') return M.meta && M.meta.viewSide || M.state.turn;
    return M.humanSide();
  };
  M.flipped = function () { return M.bottomSide() === 'p2'; };
  M.myTurn = function () { return !!(M.state && !M.state.over && M.isHuman(M.state.turn) && !M.busy); };
  M.speed = function () { return speed(); };

  function randomSeed() {
    try { var a = new Uint32Array(1); root().crypto.getRandomValues(a); return a[0] >>> 0; } catch (e) { return (Date.now() * 2654435761) >>> 0; }
  }
  function otherArmy(a) { return a === 'tokugawa' ? 'maurya' : 'tokugawa'; }
  function deckFor(army, tier) {
    var D = BC.data, A = D.ARMIES[army];
    if (tier < 3) return A.starter.slice();
    var d = progress.decks && progress.decks[army];
    var ok = Array.isArray(d) && d.length === D.DECK_SIZE && d.every(function (id) { return BC.data.unlocked(army, renownLevel(army)).indexOf(id) >= 0; });
    return ok ? d.slice() : A.starter.slice();
  }

  /** opts: {board, tier, opponent:'rookie'|'veteran'|'warlord'|'hotseat', army, dice, seed?, mode?} */
  M.start = function (opts) {
    if (M.script && M.script.skirmish) M.script = null;      // a campaign skirmish script never leaks into a new match
    var seed = opts.seed != null ? opts.seed >>> 0 : (params.seed != null ? (+params.seed >>> 0) : randomSeed());
    var hot = opts.opponent === 'hotseat';
    var army = opts.army === 'random' ? (seed & 1 ? 'tokugawa' : 'maurya') : opts.army;
    var first = E().coinFlip(seed);           // 0 → the human (or Player A in hot-seat) moves first
    var humanSide = first === 0 ? 'p1' : 'p2', aiSide = humanSide === 'p1' ? 'p2' : 'p1';
    var armies = {}; armies[humanSide] = army; armies[aiSide] = otherArmy(army);
    var ai = { p1: null, p2: null }; if (!hot) ai[aiSide] = opts.opponent;
    var decks = {}; decks[humanSide] = deckFor(army, opts.tier); decks[aiSide] = hot ? deckFor(otherArmy(army), opts.tier) : BC.data.ARMIES[otherArmy(army)].starter.slice();
    var cfg = { board: opts.board, tier: opts.tier, mode: hot ? 'hotseat' : 'ai', armies: armies, ai: ai,
      human: hot ? ['p1', 'p2'] : [humanSide], decks: decks, dice: opts.dice || 'app', seed: seed, speed: speed() };
    M.begin(E().newMatch(cfg), { opponent: opts.opponent, army: army, humanSide: humanSide });
  };
  M.begin = function (state, meta) {
    M._aiToken++;
    M.state = state; M.undo = []; M.finished = false; M.busy = false; M.script = M.script || null;
    M.stats = { attacks: 0, hits: 0, best: 0, kills: 0, legends: 0, cards: 0, mvp: {} };
    M.meta = Object.assign({ lastMove: null, blots: [], viewSide: state.turn, opponent: 'veteran', startedAt: Date.now(), seenTurn: -1 }, meta || {});
    M.ui = freshUI();
    audioCall('setArmy', state.players[state.cfg.human[0]].army);
    M.save();
  };
  M.save = function () {
    if (!M.state || M.script) return;
    if (M.state.over) { drop(KEYS.match); return; }
    store(KEYS.match, { v: 1, kind: 'match', state: M.state, undo: M.undo.slice(-2), savedAt: Date.now(), meta: M.meta, stats: M.stats });
  };
  M.resume = function () {
    var s = load(KEYS.match);
    if (!s || !s.state || s.state.over) return false;
    M._aiToken++;
    M.script = null;
    M.state = s.state; M.undo = s.undo || []; M.meta = s.meta || {}; M.stats = s.stats || { attacks: 0, hits: 0, best: 0, kills: 0, legends: 0, cards: 0, mvp: {} };
    M.ui = freshUI(); M.busy = false; M.finished = false;
    return true;
  };
  M.hasSave = function () { var s = load(KEYS.match); return !!(s && s.state && !s.state.over); };
  M.savedSummary = function () {
    var s = load(KEYS.match); if (!s || !s.state) return null;
    var st = s.state, B = BC.data.BOARDS[st.cfg.board];
    return { board: B.name, round: st.round, dusk: B.dusk, opponent: (s.meta && s.meta.opponent) || 'hotseat' };
  };
  M.discard = function () { drop(KEYS.match); };

  // --- undo (§7, GDD §3.16): snapshots at the start of each human turn; undo only while no die has rolled since
  M.pushSnapshot = function () {
    var top = M.undo[M.undo.length - 1];
    if (top && top.state === M.state) return;
    if (top && top.state.ply === M.state.ply && top.state.turn === M.state.turn && !M.state.players[M.state.turn].cardPlayed) { top.state = M.state; return; }
    M.undo.push({ state: M.state, events: [] });
    if (M.undo.length > 3) M.undo.shift();
  };
  M.undoTarget = function () {
    if (!M.state || M.state.over || M.script) return null;
    var st = M.undo, top = st[st.length - 1];
    if (!top) return null;
    var t = (top.state === M.state || (top.state.ply === M.state.ply && !M.state.players[M.state.turn].cardPlayed)) ? (st.length > 1 ? { snap: st[st.length - 2], idx: st.length - 2 } : null)
      : { snap: top, idx: st.length - 1 };
    if (t && M.state.cfg.mode === 'hotseat' && t.snap.state.turn !== M.state.turn) return null;   // hot-seat: only your own turn rewinds
    return t;
  };
  /** 'none' | 'ok' | 'rolled' */
  M.undoStatus = function () {
    var t = M.undoTarget(); if (!t) return 'none';
    return E().canUndo([t.snap], M.state) ? 'ok' : 'rolled';
  };
  M.doUndo = function () {
    if (M.busy) return;
    var st = M.undoStatus();
    if (st === 'none') { toast('Nothing to undo'); return; }
    if (st === 'rolled') { toast('Rolls are final'); haptic('illegal'); return; }
    var t = M.undoTarget();
    var prev = M.state;
    M.state = t.snap.state;
    M.undo = M.undo.slice(0, t.idx + 1);
    M.ui = Object.assign(freshUI(), { threat: M.ui.threat });
    M.meta.lastMove = null;
    sound('undo'); sound('tap');
    M.save();
    if (M.view) M.view.undoFx(prev, M.state);
    M.refresh();
  };

  // --- core action path
  M.act = function (action, opts) {
    opts = opts || {};
    if (!M.state || M.state.over) return false;
    if (M.busy && !opts.ai) return false;
    if (!opts.ai && !M.isHuman(M.state.turn)) return false;
    if (M.script && !opts.ai) {
      var verdict = M.script.allow(action);
      if (verdict !== true) { if (verdict) toast(verdict); haptic('illegal'); return false; }
      action = M.script.decorate ? M.script.decorate(action) : action;
    }
    if (!opts.ai) M.pushSnapshot();
    clearToasts();
    var prev = M.state, res;
    try { res = E().apply(prev, action); }
    catch (e) {
      var msg = String(e && e.message || e).replace(/^Illegal action:\s*/, '');
      toast(msg.charAt(0).toUpperCase() + msg.slice(1)); haptic('illegal');
      return false;
    }
    M.state = res.state;
    M.noteEvents(prev, res.events, action, !!opts.ai);
    M.save();
    var keep = { threat: M.ui.threat, threatAuto: M.ui.threatAuto, cursor: M.ui.cursor, log: M.ui.log };
    if (opts.ai) { keep.aiPill = M.ui.aiPill; keep.aiStrikeShown = M.ui.aiStrikeShown; }     // the AI's odds stay up until its die lands
    M.ui = Object.assign(freshUI(), keep);
    if (M.view && M.view.beginAction) M.view.beginAction(prev);
    M.play(prev, res.events).then(function () {
      if (M.script && M.script.onResolved) M.script.onResolved(action, res.events);
      M.after();
    });
    return true;
  };
  M.noteEvents = function (prev, events, action, byAI) {
    var actor = prev.turn, humanActor = M.isHuman(actor);
    M.lastEvents = events;
    events.forEach(function (ev) {
      if (ev.t === 'combat' && humanActor) {
        M.stats.attacks++; if (ev.band === 'hit' || ev.band === 'cut') M.stats.hits++;
        M.stats.best = Math.max(M.stats.best, ev.face);
      }
      if (ev.t === 'death' && M.isHuman(ev.by)) M.stats.kills++;
      if (ev.t === 'star') {
        var st = M.state, piece = st.board.find(function (p) { return p && p.id === ev.id; });
        if (piece && piece.char && BC.data.CHARACTERS[piece.char] && BC.data.CHARACTERS[piece.char].hook) unlockCodex('char:' + piece.char);
        if (piece && M.isHuman(piece.side)) M.stats.mvp[piece.id] = (M.stats.mvp[piece.id] || 0) + ev.delta;
      }
      if (ev.t === 'legend') {
        var lp = M.state.board.find(function (p) { return p && p.id === ev.id; });
        if (lp && M.isHuman(lp.side)) M.stats.legends++;
      }
      if (ev.t === 'card') { unlockCodex('card:' + ev.id); if (humanActor) M.stats.cards++; }
      if (ev.t === 'move' && !ev.capture && ev.side === actor) M.meta.lastMove = { from: ev.from, to: ev.to };
      if (ev.t === 'castle') M.meta.lastMove = { from: ev.king.from, to: ev.king.to };
      if (ev.t === 'combat') M.meta.lastMove = { from: ev.from, to: ev.to, combat: true };
      if (ev.t === 'death') { M.meta.blots.push({ sq: ev.sq, ply: prev.ply }); if (M.meta.blots.length > 12) M.meta.blots.shift(); }
    });
    if (humanActor) M.checkEventHints(events, actor);
    saveProgress();
  };
  M.play = function (prev, events) {
    M.busy = true;
    if (M.view) M.view.lock(true);
    var p = (M.view && BC.fx) ? BC.fx.play(events, { speed: speed(), prev: prev, state: M.state, view: M.view }) : Promise.resolve();
    return p.catch(function (e) { console.error(e); }).then(function () {
      M.ui.aiPill = null; M.ui.aiStrikeShown = null;
      M.busy = false;
      if (M.view) M.view.lock(false);
      M.refresh();
    });
  };
  M.after = function () {
    var s = M.state; if (!s) return;
    if (s.over) { M.finish(); return; }
    if (!M.isHuman(s.turn)) { M.aiTurn(); return; }
    if (s.cfg.mode === 'hotseat' && M.meta.viewSide !== s.turn && !s.pending) {
      M.undo = [];                         // the next player may never take back the opponent's move
      if (M.view && M.view.curtain) { M.view.curtain(s.turn).then(function () { M.meta.viewSide = s.turn; M.save(); M.beginHumanTurn(); }); return; }
      M.meta.viewSide = s.turn;
    }
    M.beginHumanTurn();
  };
  M.beginHumanTurn = function () {
    var s = M.state;
    M.pushSnapshot();
    var newTurn = M.meta.seenTurn !== s.ply;
    M.meta.seenTurn = s.ply;
    if (newTurn) {
      var me = s.turn, peril = E().perilFor(s, me);
      if (peril.length && !M.meta.perilSeen) {
        M.meta.perilSeen = true; M.ui.threat = true; M.ui.threatAuto = true;
      } else if (M.ui.threatAuto) { M.ui.threat = !!settings.threatDefault; M.ui.threatAuto = false; }
      if (peril.length) { haptic('peril'); sound('peril'); announce(BC.data.ARMIES[s.players[me].army].perilText + ' · ' + peril[0].name + ' ' + Math.round(peril[0].kill * 100 || peril[0].hit * 100) + '%', true); }
      M.turnHint();
    }
    M.refresh();
    if (M.script && M.script.onTurn) M.script.onTurn();
  };
  M.refresh = function () { if (M.view) M.view.refresh(); };

  // --- hints (one per turn max, each once)
  M.turnHint = function () {
    if (M.script) return;
    var s = M.state, me = s.turn, P = s.players[me], T = BC.data.TIERS[s.cfg.tier] || {};
    var id = null;
    if (E().perilFor(s, me).length && !progress.hints.kingThreat) id = 'kingThreat';
    else if (T.commander && !P.cpUsed && P.spirit >= BC.data.COMMANDER_COST && !progress.hints.commander) id = 'commander';
    else if (T.cards && P.hand.some(function (c) { return BC.data.card(c).cost <= P.spirit; }) && !progress.hints.firstCard) id = 'firstCard';
    else {
      var tgt = BC.data.BOARDS[s.cfg.board].wpTarget;
      if (tgt && P.wp >= tgt - 2 && !progress.hints.nearWp) id = 'nearWp';
    }
    if (id && seeHint(id)) M.ui.hint = hintText(id);
  };
  M.checkEventHints = function (events, actor) {
    if (M.script) return;
    var s = M.state, id = null;
    events.forEach(function (ev) {
      if (id) return;
      if (ev.t === 'combat' && ev.side === actor && ev.band === 'repelled' && !ev.ranged && !progress.hints.firstRepel && (BC.data.TIERS[s.cfg.tier] || {}).fate) id = 'firstRepel';
      else if (ev.t === 'damage' && ev.side === actor && ev.hp > 0 && !progress.hints.firstWound) id = 'firstWound';
      else if (ev.t === 'armourCrack' && !progress.hints.armourCrack) id = 'armourCrack';
      else if (ev.t === 'move' && ev.side === actor && BC.data.BOARDS[s.cfg.board].forts.indexOf(ev.to) >= 0 && (BC.data.TIERS[s.cfg.tier] || {}).forts && !progress.hints.firstFort) id = 'firstFort';
    });
    if (id && seeHint(id)) M.pendingHint = hintText(id);
  };

  // --- AI turn
  M.aiTurn = function () {
    var token = ++M._aiToken;
    var s = M.state;
    M.busy = true;
    if (M.view) { M.view.lock(true); M.view.thinking(true); }
    var think = testMode() && speed() === 'instant' ? 40 : (settings.aiSpeed === 'fast' ? 350 : 650);
    var t0 = Date.now();
    var gate = (M.script && M.script.gate) ? M.script.gate() : Promise.resolve();
    gate.then(function () { t0 = Date.now(); return raf2(); }).then(function () {
      if (token !== M._aiToken || M.state !== s) return null;
      var action = (M.script && M.script.aiAction && M.script.aiAction(s)) || M.chooseAI(s);
      var wait = Math.max(0, think - (Date.now() - t0));
      return delay(wait).then(function () { return action; });
    }).then(function (action) {
      if (!action || token !== M._aiToken || M.state !== s) return;
      if (M.view) M.view.thinking(false);
      var pre = (action.type === 'attack' || (action.type === 'skill' && action.id === 'arquebus')) && M.view && M.view.aiPreview
        ? M.view.aiPreview(action) : Promise.resolve();
      return pre.then(function () {
        if (token !== M._aiToken || M.state !== s) return;
        M.busy = false;
        if (!M.act(action, { ai: true })) {      // illegal from the AI module: fall back to a legal choice
          var fb = fallbackAI(s);
          if (fb) M.act(fb, { ai: true });
        }
      });
    }).catch(function (e) { console.error(e); M.busy = false; if (M.view) { M.view.thinking(false); M.view.lock(false); } });
  };
  function aiClock() { return (root().performance && root().performance.now) ? root().performance.now() : Date.now(); }
  M.chooseAI = function (s) {
    var side = s.turn, level = s.cfg.ai[side] || 'rookie';
    var A = BC.ai, act = null;
    var opts = { level: level, side: side, now: aiClock, clock: aiClock, budget: 250, seed: s.cfg.seed,
      trainingWheels: !!settings.trainingWheels, humanSide: s.cfg.human[0] };
    if (A) {
      var attempts = [
        function () { return typeof A.choose === 'function' ? A.choose(s, opts) : null; },
        function () { return typeof A.choose === 'function' ? A.choose(s, level, opts) : null; },
        function () { return typeof A.decide === 'function' ? A.decide(s, opts) : null; },
        function () { return typeof A[level] === 'function' ? A[level](s, opts) : null; },
        function () { return A[level] && typeof A[level].choose === 'function' ? A[level].choose(s, opts) : null; }
      ];
      for (var k = 0; k < attempts.length && !act; k++) {
        try { var r = attempts[k](); if (r && r.action) r = r.action; if (r && r.type && legalFor(s, r)) act = r; } catch (e) { /* try the next shape */ }
      }
    }
    return act || fallbackAI(s);
  };
  function legalFor(s, a) { try { E().apply(s, a, { sim: true }); return true; } catch (e) { return false; } }
  /** Used only when BC.ai is missing or misbehaves: greedy on the engine's own odds, else a random legal action. */
  function fallbackAI(s) {
    var acts = E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false });
    if (!acts.length) return { type: 'pass' };
    var best = null, bv = -1e9, Dv = { P: 1, N: 3, B: 3, R: 5, Q: 8, K: 6 };
    acts.forEach(function (a, i) {
      var v = ((s.ply * 7 + i * 13) % 17) / 100;
      if (a.type === 'attack') {
        var o = E().odds(s, a.from, a.to), d = s.board[E()._.I(s, a.to)], at = s.board[E()._.I(s, a.from)];
        if (o && d && at) v += o.kill * (Dv[d.cls] || 1) * 2 + o.hit * 0.5 - o.attDeath * (Dv[at.cls] || 1);
      }
      if (a.promo === 'Q') v += 6;
      if (v > bv) { bv = v; best = a; }
    });
    return best;
  }
  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function raf2() { return new Promise(function (r) { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { requestAnimationFrame(r); }); else setTimeout(r, 16); }); }

  // --- end of match → results
  M.finish = function () {
    if (M.finished) return; M.finished = true;
    var s = M.state, over = s.over, mode = s.cfg.mode;
    if (M.script && M.script.ownsFinish) {         // campaign skirmish: the result goes back to the campaign, not to #/results
      var sc = M.script, w0 = { standard: 600, fast: 300, instant: 0 }[speed()] || 0;
      setTimeout(function () { if (M.script === sc) sc.onFinish({ state: s }); }, w0 + 400);
      return;
    }
    var human = mode === 'hotseat' ? null : s.cfg.human[0];
    var win = human ? over.winner === human : null;
    var army = human ? s.players[human].army : s.players[over.winner].army;
    var renown = [];
    if (mode === 'tutorial') {
      /* tutorial Renown is granted by the coach at the 'free' step */
    } else if (mode === 'hotseat') {
      var wArmy = s.players[over.winner].army, lArmy = otherArmy(wArmy);
      renown.push(addRenown(wArmy, BC.data.RENOWN.hotseatWin));
      renown.push(addRenown(lArmy, BC.data.RENOWN.hotseatLoss));
    } else {
      var lvl = M.meta.opponent || 'rookie';
      var n = (win ? BC.data.RENOWN.win[lvl] || 30 : BC.data.RENOWN.loss) + BC.data.RENOWN.legend * (M.stats.legends || 0);
      renown.push(addRenown(army, n));
    }
    var tierBefore = progress.tier;
    if (mode !== 'tutorial') {
      progress.matches++;
      if (win || mode === 'hotseat') { progress.wins += win ? 1 : 0; }
      if (win === true || mode === 'hotseat') { if (progress.tier < 3) progress.tier = 3; }
      progress.lossStreak = win === false ? (progress.lossStreak || 0) + 1 : 0;
      if (progress.firstMatchCards > 0) progress.firstMatchCards--;
    }
    unlockCodex(s.cfg.board === 'dhauli6' ? 'battle-kalinga' : 'battle-sekigahara');
    (s.chronicle || []).forEach(function (b) {
      if ((b.key === 'legend' || b.key === 'fieldName') && b.army && progress.hall[b.army]) {
        var list = progress.hall[b.army];
        list.push({ name: b.name, key: b.key, round: b.round, text: b.text });
        while (list.length > 20) list.shift();
      }
    });
    saveProgress();
    drop(KEYS.match);
    var wait = { standard: 600, fast: 300, instant: 0 }[speed()] || 0;
    var resultParams = { state: s, human: human, win: win, renown: renown, stats: M.stats, meta: M.meta, tutorial: mode === 'tutorial',
      tierUp: progress.tier > tierBefore ? progress.tier : 0 };
    if (M.script && M.script.onFinish) M.script.onFinish(resultParams);
    setTimeout(function () { M.script = null; go('results', resultParams, { replace: true }); }, wait);
  };
  M.surrender = function () {
    if (!M.state || M.state.over) return;
    M._aiToken++;
    M.busy = false;
    var side = M.isHuman(M.state.turn) ? M.state.turn : M.state.cfg.human[0];
    var s = M.state;
    if (s.turn !== side) {      // surrender is a turn action in the engine; resign from the other seat by ending at once
      s = Object.assign({}, E().clone(s), { turn: side });
    }
    try { var r = E().apply(s, { type: 'surrender' }); M.state = r.state; M.play(M.state, r.events).then(M.after); }
    catch (e) { console.error(e); }
  };
  M.leave = function () {
    M._aiToken++; M.busy = false;
    if (M.script && M.script.onLeave) { M.script.onLeave(); return; }   // campaign skirmish: back to the campaign (it saves the match)
    M.save(); M.state = null; go('hub', {}, { replace: true });
  };

  // ------------------------------------------------------------------ export / import / reset
  function exportSave() {
    var all = {}; Object.keys(KEYS).forEach(function (k) { var v = load(KEYS[k]); if (v) all[KEYS[k]] = v; });
    return JSON.stringify({ app: 'timuraji-battle-chess', v: 1, exportedAt: new Date().toISOString(), data: all }, null, 1);
  }
  function importSave(text) {
    var obj = JSON.parse(text);
    if (!obj || !obj.data) throw new Error('Not a Battle Chess save file');
    Object.keys(obj.data).forEach(function (k) { if (/^bc1\./.test(k) && obj.data[k] && obj.data[k].v === 1) store(k, obj.data[k]); });
    boot.loadAll();
  }
  function resetProgress() { progress = progress0(); api.progress = progress; saveProgress(); drop(KEYS.match); drop(KEYS.campaign); }

  // ------------------------------------------------------------------ boot
  var boot = {
    loadAll: function () {
      settings = Object.assign({}, SETTINGS0, load(KEYS.settings) || {}); api.settings = settings;
      var p = load(KEYS.progress);
      progress = Object.assign(progress0(), p || {}); api.progress = progress;
      progress.renown = Object.assign({ tokugawa: 0, maurya: 0 }, progress.renown || {});
      progress.hall = Object.assign({ tokugawa: [], maurya: [] }, progress.hall || {});
      progress.codex = progress.codex || {}; progress.hints = progress.hints || {}; progress.decks = progress.decks || {};
      if (params.reset) { resetProgress(); settings = Object.assign({}, SETTINGS0); api.settings = settings; drop(KEYS.settings); }
      applySettings();
    },
    start: function () {
      readParams();
      boot.loadAll();
      root().addEventListener('popstate', onPop);
      root().addEventListener('keydown', onKey);
      root().addEventListener('pointerdown', firstGesture, { capture: true, passive: true });
      root().addEventListener('beforeunload', function () { if (M.state && !M.state.over && !M.script) M.save(); });
      var name = parseHash();
      if (name === 'results') name = 'hub';
      if (name === 'match' && !M.hasSave()) { var cs = load(KEYS.campaign); name = cs && cs.state && cs.state.phase === 'skirmish' ? 'campaign' : 'hub'; }
      try { root().history.replaceState({ r: name }, '', '#/' + name); } catch (e) { /* file:// quirk */ }
      mount(name);
      if (clearedOld) setTimeout(function () { toast('Saved game from an older version was cleared'); }, 400);
    }
  };
  if (hasDOM) document.addEventListener('DOMContentLoaded', boot.start);

  var api = {
    settings: settings, progress: progress, params: function () { return params; },
    load: load, store: store, drop: drop, KEYS: KEYS,
    saveSettings: saveSettings, saveProgress: saveProgress, applySettings: applySettings, reducedMotion: reducedMotion,
    speed: speed, testMode: testMode, sound: sound, haptic: haptic, toggleMute: toggleMute, toast: toast, clearToasts: clearToasts, announce: announce,
    renownLevel: renownLevel, addRenown: addRenown, unlockCodex: unlockCodex, codexEntries: codexEntries, seeHint: seeHint, hintText: hintText,
    go: go, back: back, current: function () { return currentName; }, routeParams: function (n) { return routeParams[n] || {}; },
    exportSave: exportSave, importSave: importSave, resetProgress: resetProgress, otherArmy: otherArmy, deckFor: deckFor,
    delay: delay, raf2: raf2, firstGesture: firstGesture
  };
  if (hasDOM) root().BCT = { app: api, match: M, state: function () { return M.state; } };   // Playwright test hooks
  return { app: api, match: M };
});
