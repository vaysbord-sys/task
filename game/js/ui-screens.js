/* ui-screens.js — hub, setup, deck, match screen shell, results, codex, settings, rules page, tutorial coach,
   and the campaign placeholder (the campaign UI is ui-campaign.js, mounted by the router when present). */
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
  function D() { return BC.data; }
  function E() { return BC.engine; }
  function M() { return BC.match; }
  function A() { return BC.app; }
  function H() { return BC.hud; }
  function icon(id, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function portrait(path, opts) { return BC.board.portraitHTML(path, opts || {}); }
  function kingArt(army) { return army === 'maurya' ? 'units/in-king.webp' : 'units/jp-shogun-ieyasu.webp'; }
  function header(title, opts) {
    opts = opts || {};
    return '<header class="scr-head"><button class="ib back" data-act="back" aria-label="Back">' + icon('i-back') + '<span>' + esc(opts.backLabel || 'Back') + '</span></button>' +
      '<h1 class="scr-title">' + esc(title) + '</h1>' + (opts.right || '<span class="scr-spacer"></span>') + '</header>';
  }
  function delegate(root, handlers) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
      if (b.getAttribute('aria-disabled') === 'true') { var w = b.getAttribute('data-why'); if (w) A().toast(w); H().shakeEl(b); return; }
      var f = handlers[b.getAttribute('data-act')];
      if (f) { A().sound('tap'); f(b, e); }
    });
  }
  function seg(name, opts, value, extra) {
    return '<div class="seg" role="radiogroup" aria-label="' + esc(name) + '">' + opts.map(function (o) {
      var on = o.v === value;
      return '<button class="seg-b' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-act="' + (extra || 'seg') + '" data-k="' + name + '" data-v="' + o.v + '"' +
        (o.lock ? ' aria-disabled="true" data-why="' + esc(o.lock) + '"' : '') + '>' + (o.icon ? icon(o.icon) : '') + '<span>' + esc(o.label) + '</span>' + (o.lock ? icon('i-lock', 'lk') : '') + '</button>';
    }).join('') + '</div>';
  }
  var screens = {};

  // =================================================================== HUB
  screens.hub = {
    mount: function (root) {
      var P = A().progress, saved = M().hasSave(), sum = saved ? M().savedSummary() : null;
      var entries = A().codexEntries(), got = entries.filter(function (e) { return P.codex[e.id]; }).length;
      var primary = saved
        ? '<button class="btn hero" data-act="continue">' + icon('i-play') + '<span><b>CONTINUE</b><small>' + esc(sum.board) + ' · Round ' + sum.round + ' · vs ' + esc(cap(sum.opponent)) + '</small></span></button>'
        : !P.tutorialDone
          ? '<button class="btn hero" data-act="tutorial">' + icon('i-play') + '<span><b>PLAY</b><small>Tutorial · 90 s</small></span></button>'
          : '<button class="btn hero" data-act="quick">' + icon('i-swords') + '<span><b>PLAY</b><small>Quick Battle · ' + esc(quickLabel()) + '</small></span></button>';
      var banners = ['tokugawa', 'maurya'].map(function (a) {
        var r = P.renown[a] || 0, lv = D().renownLevel(r), L = D().RENOWN.levels, next = L[lv + 1];
        var frac = next ? (r - L[lv]) / (next - L[lv]) : 1;
        return '<div class="renown" data-army="' + a + '"><span class="rn-crest">' + portrait(kingArt(a), { alt: '' }) + '</span>' +
          '<span class="rn-body"><b>' + esc(D().ARMIES[a].short) + '</b><small>Renown ' + r + (next ? ' / ' + next : ' · max') + ' · Lv ' + lv + '</small>' +
          '<i class="rn-bar"><i style="--w:' + frac.toFixed(3) + '"></i></i></span></div>';
      }).join('');
      root.innerHTML =
        '<div class="hub">' +
          '<div class="hub-top"><button class="ib" data-act="settings" aria-label="Settings">' + icon('i-gear') + '</button></div>' +
          '<div class="medallion"><img src="assets/ui/logo.webp" alt="Battle Chess" decoding="async" draggable="false"></div>' +
          '<h1 class="hub-title">TIMURAJI <span>· Battle Chess</span></h1>' +
          '<p class="tagline">Chess · Fight · History · Magic</p>' +
          '<div class="hub-main">' + primary + '</div>' +
          '<nav class="plaques" aria-label="Modes">' +
            plaque('quick', 'i-swords', 'Quick Battle', quickLabel()) +
            plaque('campaign', 'i-flag', 'Campaign', (P.campaign && P.campaign.endings && P.campaign.endings.length) ? 'Endings ' + P.campaign.endings.length + ' / 3 · play again' : 'Five Days to Sekigahara') +
            plaque('custom', 'i-gear', 'Custom Battle', 'Field · army · rules') +
            plaque('hotseat', 'i-hand', 'Hot-seat', 'Two players, one screen') +
            plaque('codex', 'i-scroll', 'Codex', got + ' / ' + entries.length) +
            plaque('rules', 'i-deck', 'Rules & Print', 'The box rulebook') +
          '</nav>' +
          '<div class="renowns">' + banners + '</div>' + honoursHTML(P) +
          (P.tutorialDone ? '<button class="link hub-tut" data-act="tutorial">Replay the 90-second tutorial</button>' : '') +
        '</div>';
      delegate(root, {
        continue: function () { if (M().resume()) A().go('match'); },
        tutorial: function () { screens.tutorial.start(root); },
        quick: function () { quickBattle(); },
        custom: function () { A().go('setup', {}); },
        hotseat: function () { A().go('setup', { opponent: 'hotseat' }); },
        campaign: function () { A().go('campaign', {}); },
        codex: function () { A().go('codex', {}); },
        rules: function () { A().go('rules', {}); },
        settings: function () { A().go('settings', {}); }
      });
    },
    unmount: function () {}
  };
  /** campaign honours on the hub: the banners an ending awarded hang as nobori, with the endings seen */
  function honoursHTML(P) {
    var C_ = P.campaign || {}, bs = C_.banners || [], es = C_.endings || [];
    if (!bs.length && !es.length) return '';
    var E = (BC.region1 && BC.region1.ENDINGS) || {};
    return '<section class="honours" aria-label="Campaign honours"><h2>' + icon('i-flag') + 'Honours of the Five Days</h2><div class="nobori-row">' +
      bs.map(function (b) { return '<span class="nobori" title="Campaign banner"><b>' + esc(b) + '</b></span>'; }).join('') +
      '<span class="hon-ends">' + es.map(function (e) { return '<i class="hon-end">' + esc((E[e] || {}).title || e) + '</i>'; }).join('') + (C_.timuraji ? '<i class="hon-end relic">The Timuraji</i>' : '') + '</span></div></section>';
  }
  function plaque(act, ic, title, sub) {
    return '<button class="plaque" data-act="' + act + '">' + icon(ic) + '<span><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span></button>';
  }
  function defaultSetup() {
    var P = A().progress, last = P.lastSetup;
    var s = Object.assign({ board: 'dhauli6', opponent: 'rookie', army: 'tokugawa', tier: Math.min(P.tier || 1, 2), dice: A().settings.dice || 'app' }, last || {});
    if (s.tier > (P.tier || 1)) s.tier = P.tier || 1;
    if (!last && (P.tier || 1) >= 3) s.tier = 3;
    return s;
  }
  function quickLabel() { var s = defaultSetup(); return (s.board === 'dhauli6' ? 'Dhauli 6×6' : 'Sekigahara 8×8') + ' · ' + cap(s.opponent === 'hotseat' ? 'rookie' : s.opponent); }
  function quickBattle() {
    var s = defaultSetup(); if (s.opponent === 'hotseat') s.opponent = 'rookie';
    startBattle(s);
  }
  function startBattle(s) {
    var P = A().progress;
    P.lastSetup = { board: s.board, opponent: s.opponent, army: s.army, tier: s.tier, dice: s.dice };
    A().saveProgress();
    M().script = null;
    M().start({ board: s.board, tier: s.tier, opponent: s.opponent, army: s.army, dice: s.dice });
    A().go('match', {});
  }

  // =================================================================== SETUP
  screens.setup = {
    mount: function (root, params) {
      var P = A().progress;
      var s = Object.assign(defaultSetup(), params.opponent ? { opponent: params.opponent } : {});
      var fullFieldChip = P.matches === 2 && !P.fullFieldOffered;
      if (fullFieldChip && !params.opponent) { s.board = 'sekigahara8'; }
      function render() {
        var tierMax = P.tier || 1;
        var html = header('Battle setup', { backLabel: 'Hub' }) +
          '<div class="setup">' +
          row('Opponent', seg('opponent', [{ v: 'rookie', label: 'Rookie' }, { v: 'veteran', label: 'Veteran' }, { v: 'warlord', label: 'Warlord' }, { v: 'hotseat', label: 'Hot-seat', icon: 'i-hand' }], s.opponent),
            levelBlurb(s.opponent, s.army)) +
          row('Field', '<div class="fields">' + ['sekigahara8', 'dhauli6'].map(function (b) { return fieldCard(b, s.board === b); }).join('') + '</div>',
            fullFieldChip ? '<span class="chip-note">Ready for the full field · 8×8</span>' : '') +
          row(s.opponent === 'hotseat' ? 'Army (player at the bottom)' : 'Army', '<div class="armies">' + ['tokugawa', 'maurya'].map(function (a) { return armyCard(a, s.army === a, s.tier); }).join('') +
            '<button class="army-rand' + (s.army === 'random' ? ' on' : '') + '" data-act="army" data-v="random" aria-pressed="' + (s.army === 'random') + '">' + icon('i-dice') + '<span>Random</span></button></div>') +
          row('Rules', seg('tier', [{ v: 1, label: 'Clash' }, { v: 2, label: 'Command', lock: tierMax < 2 ? 'Command unlocks after the tutorial' : null },
            { v: 3, label: 'Legends', lock: tierMax < 3 ? 'Legends unlock after your first win' : null }], s.tier), tierBlurb(s.tier)) +
          (s.tier === 3 && s.army !== 'random' ? row('Deck', '<button class="btn ghost deck-btn" data-act="deck">' + icon('i-deck') + '<span>Edit the ' + esc(D().ARMIES[s.army].short) + ' deck</span><small>' + deckLabel(s.army) + '</small></button>') : '') +
          row('Dice', seg('dice', [{ v: 'app', label: 'App dice' }, { v: 'table', label: 'Table dice' }], s.dice), s.dice === 'table' ? 'Roll a real d20; tap the face on the keypad.' : 'Seeded d20s, shown before every roll.') +
          '<button class="btn hero go" data-act="go">' + icon('i-swords') + '<span><b>TO BATTLE</b><small>' + (s.board === 'dhauli6' ? '≈ 4 min' : '≈ 8 min') + '</small></span></button>' +
          '</div>';
        root.innerHTML = '<div class="screen setup-screen">' + html + '</div>';
      }
      function row(label, body, note) { return '<section class="srow"><h2>' + esc(label) + '</h2>' + body + (note ? '<p class="snote">' + note + '</p>' : '') + '</section>'; }
      render();
      delegate(root, {
        back: function () { A().back('hub'); },
        seg: function (b) { var k = b.getAttribute('data-k'), v = b.getAttribute('data-v'); s[k] = (k === 'tier') ? +v : v; render(); },
        field: function (b) { s.board = b.getAttribute('data-v'); render(); },
        army: function (b) { s.army = b.getAttribute('data-v'); render(); },
        deck: function () { A().go('deck', { army: s.army }); },
        go: function () { if (fullFieldChip) { P.fullFieldOffered = true; } var c = Object.assign({}, s); if (c.army === 'random') c.army = Math.random() < 0.5 ? 'tokugawa' : 'maurya'; startBattle(c); }
      });
    },
    unmount: function () {}
  };
  function levelBlurb(op, army) {
    var a = army === 'random' ? 'tokugawa' : army, foe = A().otherArmy(a);
    return { rookie: 'Rookie · ' + H().levelName('rookie', foe) + ': plays on instinct, takes a random card sometimes.',
      veteran: 'Veteran · ' + H().levelName('veteran', foe) + ': weighs your best reply before it strikes.',
      warlord: 'Warlord · ' + H().levelName('warlord', foe) + ': looks two moves deep, every card in reach.',
      hotseat: 'Pass the device between turns; a curtain hides each hand.' }[op] || '';
  }
  function tierBlurb(t) {
    return { 1: 'Clash · chess moves, a d20 on every capture, hearts, stars, Royal Armour.', 2: 'Command · adds Support, forts, Spirit and the starter deck, Fate, Bishop Volley.',
      3: 'Legends · adds faction traits, Commander Powers, deck building and statuses.' }[t];
  }
  function deckLabel(army) {
    var d = A().deckFor(army, 3), avg = D().deckAverage(d);
    var custom = A().progress.decks[army] && A().progress.decks[army].length === 8;
    return (custom ? 'Custom' : 'Starter') + ' · avg ' + avg.toFixed(2);
  }
  function fieldCard(b, on) {
    var B = D().BOARDS[b], N = B.size, cells = '';
    for (var r = N - 1; r >= 0; r--) for (var c = 0; c < N; c++) {
      var sq = BC.util.crToSq(c, r), fort = B.forts.indexOf(sq) >= 0;
      var occ = r === 0 || r === 1 ? 'a' : (r === N - 1 || r === N - 2) ? 'b' : '';
      cells += '<i class="' + ((c + r) % 2 ? 'l' : 'd') + (fort ? ' f' : '') + (occ ? ' o' + occ : '') + '"></i>';
    }
    return '<button class="field' + (on ? ' on' : '') + '" data-act="field" data-v="' + b + '" aria-pressed="' + on + '">' +
      '<span class="mini-board" style="--n:' + N + '">' + cells + '</span>' +
      '<span class="fd-body"><b>' + esc(B.name) + '</b><small>' + N + '×' + N + ' · ' + esc(B.date) + '</small><small>' + esc(B.minutes) + ' · WP ' + B.wpTarget + ' · Dusk R' + B.dusk + '</small></span></button>';
  }
  function armyCard(a, on, tier) {
    var A_ = D().ARMIES[a], tr = D().TRAITS[A_.trait], cm = D().COMMANDERS[A_.commander];
    return '<button class="army' + (on ? ' on' : '') + '" data-act="army" data-v="' + a + '" data-army="' + a + '" aria-pressed="' + on + '">' +
      '<span class="plinth">' + portrait(a === 'tokugawa' ? 'units/jp-ieyasu-alt.webp' : 'units/in-king.webp', { full: true, alt: A_.pieces6.K }) + '</span>' +
      '<span class="ar-body"><b>' + esc(A_.name) + '</b><small>' + esc(A_.dateLine) + '</small>' +
      '<span class="ar-chips"><i class="tag">' + esc(A_.tag) + '</i>' + (tier >= 3 ? '<i title="' + esc(tr.text) + '">' + esc(tr.name) + '</i><i title="' + esc(cm.text) + '">' + esc(cm.name) + '</i>' : '') + '</span></span></button>';
  }

  // =================================================================== DECK (Tier 3)
  screens.deck = {
    mount: function (root, params) {
      var army = params.army && params.army !== 'random' ? params.army : 'tokugawa';
      var lvl = A().renownLevel(army), pool = D().pool(army), open = D().unlocked(army, lvl);
      var deck = A().deckFor(army, 3).slice(), filter = 'all';
      function lockLevel(id) { for (var l = 1; l <= 4; l++) if ((D().ARMIES[army].unlock[l] || []).indexOf(id) >= 0) return l; return 0; }
      function render() {
        var avg = deck.length ? D().deckAverage(deck) : 0;
        var warn = deck.length !== 8 ? 'Deck needs 8 cards (' + deck.length + '/8)' : avg > 2.75 ? 'Average cost ' + avg.toFixed(2) + ' is above 2.75 · too heavy' : (avg < 2 || avg > 2.4) ? 'Average ' + avg.toFixed(2) + ' · the editor suggests 2.0–2.4' : '';
        var slots = '';
        for (var i = 0; i < 8; i++) slots += deck[i] ? H().cardHTML(deck[i], { button: true, act: 'remove', cls: 'slot-card' }) : '<span class="card slot" aria-hidden="true"></span>';
        var grid = pool.filter(function (id) { return filter === 'all' || D().card(id).type === filter; }).map(function (id) {
          var locked = open.indexOf(id) < 0, inDeck = deck.indexOf(id) >= 0;
          return H().cardHTML(id, { button: !locked, act: 'add', cls: (inDeck ? 'in-deck' : '') + (locked ? ' locked' : ''), lock: locked ? 'Renown Lv ' + lockLevel(id) : null, full: true });
        }).join('');
        root.innerHTML = '<div class="screen deck-screen" data-army="' + army + '">' + header(D().ARMIES[army].short + ' deck', { backLabel: 'Setup' }) +
          '<div class="deck-top"><div class="deck-slots">' + slots + '</div>' +
          '<div class="deck-meta"><b>Average ' + avg.toFixed(2) + '</b>' + (warn ? '<span class="warn">' + esc(warn) + '</span>' : '<span class="ok">' + icon('i-check') + 'Ready</span>') +
          '<div class="deck-btns"><button class="btn ghost" data-act="starter">Starter</button><button class="btn primary" data-act="save"' + (deck.length !== 8 || avg > 2.75 ? ' aria-disabled="true" data-why="' + esc(warn) + '"' : '') + '>Save</button></div></div></div>' +
          seg('filter', [{ v: 'all', label: 'All' }, { v: 'strike', label: 'Strike' }, { v: 'tactic', label: 'Tactic' }, { v: 'spell', label: 'Spell' }, { v: 'rally', label: 'Rally' }], filter) +
          '<div class="pool">' + grid + '</div></div>';
      }
      render();
      delegate(root, {
        back: function () { A().back('setup'); },
        seg: function (b) { filter = b.getAttribute('data-v'); render(); },
        add: function (b) { var id = b.getAttribute('data-id'); var at = deck.indexOf(id); if (at >= 0) deck.splice(at, 1); else if (deck.length < 8) deck.push(id); else A().toast('The deck is full · tap a slot to remove'); render(); },
        remove: function (b) { var id = b.getAttribute('data-id'); deck.splice(deck.indexOf(id), 1); render(); },
        starter: function () { deck = D().ARMIES[army].starter.slice(); render(); },
        save: function () { A().progress.decks[army] = deck.slice(); A().saveProgress(); A().toast('Deck saved'); A().back('setup'); }
      });
    },
    unmount: function () {}
  };

  // =================================================================== MATCH (shell; HUD + board + input + fx)
  var live = null;
  screens.match = {
    mount: function (root) {
      var wrap = el('div', 'match');
      root.appendChild(wrap);
      var mqDesk = window.matchMedia('(min-width: 1024px) and (orientation: landscape)');
      var view = { isDesktop: function () { return mqDesk.matches; } };
      view.hud = H().create(wrap, view);
      view.board = BC.board.create(view.hud.el.boardWrap);
      view.root = wrap;
      view.refresh = function () {
        var s = M().state, u = M().ui; if (!s || !u) return;
        if (M().pendingHint && !u.hint && M().isHuman(s.turn)) { u.hint = M().pendingHint; M().pendingHint = null; }
        view.board.render(s, u, boardCtx(s, u));
        view.hud.render(s, u);
        fitPanels(view);
        if (M().script && M().script.render) M().script.render(view);
      };
      /** the action is resolved: drop selection hints and panels on the pre-action board; fx animates from there */
      view.beginAction = function (prev) {
        var u = M().ui;
        view.board.renderHints(prev, u, Object.assign(boardCtx(prev, u), { lastMove: null }));
        wrap.setAttribute('data-panel', 'none');
        ['strike', 'inspect', 'target', 'keypad'].forEach(function (k) { view.hud.el[k].hidden = true; view.hud.memo[k] = ''; });
      };
      view.lock = function (b) { wrap.classList.toggle('locked', !!b); };
      view.thinking = function (b) { view.hud.thinking(b); };
      view.skipCatcher = function (b) { view.hud.skipCatcher(b); };
      view.curtain = function (side) { return view.hud.curtain(side); };
      view.aiPreview = function (action) {
        var s = M().state, u = M().ui, o = null;
        try { o = action.type === 'attack' ? E().odds(s, action.from, action.to, { strike: action.strike, fate: action.fate }) : E().odds(s, action.from, action.to, { shot: true }); } catch (e) { o = null; }
        var k = { standard: 1, fast: 0.5, instant: 0 }[A().speed()];
        if (!k) return Promise.resolve();
        // beats (GDD §6.7 / §3.15): the Strike card flips first (why), then the odds pill at its final value (what), held
        // ≥ 300 ms and kept on the board until the die lands (ui-fx clears it), so the roll always has its odds beside it
        u.aiRing = action.from; view.refresh();
        var card = action.strike && view.hud.cardPlayed ? view.hud.cardPlayed({ side: s.turn, id: action.strike, kind: 'strike' }, k, {}) : null;
        if (card) u.aiStrikeShown = action.strike;
        return Promise.all([card || null, A().delay(250 * k)]).then(function () {
          u.aiRing = null; if (o) u.aiPill = { sq: action.to, odds: o }; view.refresh();
          return A().delay(340 * k);
        });
      };
      view.undoFx = function (prev, next) {
        if (A().reducedMotion()) return;
        wrap.classList.remove('rewind'); void wrap.offsetWidth; wrap.classList.add('rewind');
        setTimeout(function () { wrap.classList.remove('rewind'); }, 400);
      };
      M().view = view;
      BC.input.attach(view);
      live = { view: view, wrap: wrap, tick: setInterval(function () { BC.input.tick(); }, 200) };
      var ro = typeof ResizeObserver === 'function' ? new ResizeObserver(function () { view.refresh(); }) : null;
      if (ro) ro.observe(view.hud.el.boardWrap);
      live.ro = ro;
      live.mq = function () { view.refresh(); };
      if (mqDesk.addEventListener) mqDesk.addEventListener('change', live.mq);
      live.mqDesk = mqDesk;
      view.refresh();
      // continue the flow (resume, or a fresh match)
      var s = M().state;
      if (s && !s.over) {
        if (!M().isHuman(s.turn)) M().aiTurn();
        else if (s.cfg.mode === 'hotseat' && M().meta.viewSide !== s.turn) M().after();
        else M().beginHumanTurn();
      }
    },
    unmount: function () {
      if (!live) return;
      clearInterval(live.tick);
      if (live.ro) live.ro.disconnect();
      if (live.mqDesk && live.mqDesk.removeEventListener) live.mqDesk.removeEventListener('change', live.mq);
      if (BC.fx) BC.fx.skip();
      M()._aiToken++;
      M().busy = false;
      M().view = null;
      if (M().script && M().script.unmount) M().script.unmount();
      live = null;
    },
    onKey: function (e) {
      if (!M().state) return false;
      if (BC.fx && BC.fx.busy()) { BC.fx.skip(); return true; }
      var hud = live && live.view.hud;
      if (hud && !hud.el.curtain.hidden) return false;
      return BC.input.key(e);
    }
  };
  /** phone: the bottom panels may use the space between the board's lower edge and the screen bottom, never more */
  function fitPanels(view) {
    if (view.isDesktop()) return;
    var w = view.root, b = view.board.root.getBoundingClientRect(), r = w.getBoundingClientRect();
    if (!b.height) return;
    var px = Math.max(150, Math.floor(r.bottom - b.bottom - 2));
    if (w._panelMax !== px) { w._panelMax = px; w.style.setProperty('--panel-max', px + 'px'); }
    var cx = view.hud.el.ctx.getBoundingClientRect();
    var tb = Math.round(window.innerHeight - (cx.height ? cx.top : b.bottom) + 6);
    if (w._toastB !== tb) { w._toastB = tb; document.documentElement.style.setProperty('--toast-bottom', tb + 'px'); }
  }
  function boardCtx(s, u) {
    var hs = s.cfg.human, me = M().isHuman(s.turn) ? s.turn : hs[0];
    var peril = {};
    hs.forEach(function (side) {
      var th = E().perilFor(s, side);
      if (th.length) { var k = E().kingSq(s, side); var p = k && BC.board.pieceAt(s, k); if (p) peril[p.id] = true; }
    });
    var warded = {};
    (s.effects || []).forEach(function (e) {
      if (e.kind === 'modVsPiece' && e.data && e.data.pieceId) warded[e.data.pieceId] = true;
      if (e.kind === 'modVsOwner') s.board.forEach(function (p) { if (p && p.side === e.owner) warded[p.id] = true; });
    });
    return { flip: M().flipped(), me: me, lastMove: M().meta && M().meta.lastMove, blots: M().meta && M().meta.blots, odds: liveOdds(s, u), peril: peril, warded: warded };
  }
  /** the board pills use the same call as the strike sheet: an armed / previewed Strike and the Fate toggle change them */
  function liveOdds(s, u) {
    var base = u.odds || {};
    var att = u.sel && BC.board.pieceAt(s, u.sel);
    if (!att) return base;
    var c = u.armedStrike && D().card(u.armedStrike);
    var armed = c && (!c.target.attackerCls || c.target.attackerCls.indexOf(att.cls) >= 0) ? u.armedStrike : null;
    if (!armed && !u.strike && !u.fate) return base;
    var out = {};
    Object.keys(base).forEach(function (q) {
      var strike = q === u.target ? u.strike : armed, fate = q === u.target && !!u.fate;
      if (!strike && !fate) { out[q] = base[q]; return; }
      try { out[q] = E().odds(s, u.sel, q, { strike: strike || undefined, fate: fate }) || base[q]; } catch (e) { out[q] = base[q]; }
    });
    return out;
  }

  // =================================================================== RESULTS
  screens.results = {
    mount: function (root, p) {
      if (!p || !p.state) { A().go('hub', {}, { replace: true }); return; }
      var s = p.state, over = s.over, B = D().BOARDS[s.cfg.board];
      var hot = s.cfg.mode === 'hotseat', tut = p.tutorial;
      var winArmy = s.players[over.winner].army;
      var title = tut && p.tutorialDone ? 'TUTORIAL COMPLETE' : hot ? D().ARMIES[winArmy].short.toUpperCase() + ' VICTORY' : p.win ? 'VICTORY' : 'DEFEAT';
      var good = hot || p.win || (tut && p.tutorialDone);
      var reason = { regicide: 'the King fell', wp: 'War Points', dusk: 'Dusk · on points', duel: "the King's Duel", surrender: 'surrender', rout: 'rout', leader: 'the leader fell', cap: 'round cap' }[over.reason] || over.reason;
      var sub = B.name.replace('Field of ', '') + ' · Round ' + s.round + ' · ' + s.players[over.winner].wp + ' War Points' + (over.reason === 'wp' ? '' : ' · ' + reason);
      var beats = padBeats(pickBeats(s.chronicle || []), s);
      var chron = beats.map(function (b, i) { return '<li style="--i:' + i + '">' + esc(b.text) + '</li>'; }).join('') ||
        '<li style="--i:0">' + esc(fallbackLine(s, over)) + '</li>';
      var mvp = mvpPiece(s, p);
      var st = p.stats || {};
      var hitPct = st.attacks ? Math.round(100 * st.hits / st.attacks) + '%' : '—';
      // Dusk / Duel: say what the score was made of (you first; P1 first in hot-seat)
      var duskLine = '';
      if ((over.reason === 'dusk' || over.reason === 'duel') && over.parts) {
        var a1 = p.human || 'p1', b1 = a1 === 'p1' ? 'p2' : 'p1', pa = over.parts[a1], pb = over.parts[b1];
        var nm = function (sd) { return hot ? D().ARMIES[s.players[sd].army].short : sd === a1 ? 'You' : 'Them'; };
        var bits = ['<b>Dusk ' + pa.total + '–' + pb.total + '</b> <small>' + esc(nm(a1) + '–' + nm(b1)) + '</small>', 'War Points ' + pa.wp + '–' + pb.wp];
        if (pa.forts.length || pb.forts.length) bits.push('forts ' + pa.forts.length + '–' + pb.forts.length + ' (' + esc(pa.forts.concat(pb.forts).join(', ')) + ')');
        if (pa.kingWounds || pb.kingWounds) bits.push('King wounds ' + pa.kingWounds + '–' + pb.kingWounds);
        if (over.reason === 'duel') bits.push('even · the King\'s Duel decided it');
        duskLine = '<p class="dusk-score">' + icon('i-sun') + '<span>' + bits.join(' · ') + '</span></p>';
      }
      var ren = (p.renown || []).map(function (r) {
        var L = D().RENOWN.levels, lv = r.levelAfter, next = L[lv + 1];
        var frac = next ? (r.after - L[lv]) / (next - L[lv]) : 1, fracB = next && r.levelBefore === lv ? (r.before - L[lv]) / (next - L[lv]) : 0;
        return '<div class="ren-row" data-army="' + r.army + '"><b>' + esc(D().ARMIES[r.army].short) + ' Renown +' + (r.after - r.before) + '</b><small>' + r.after + (next ? ' / ' + next : '') + ' · Lv ' + lv + '</small>' +
          '<i class="rn-bar"><i style="--w0:' + fracB.toFixed(3) + ';--w:' + frac.toFixed(3) + '"></i></i>' +
          (r.unlocks.length ? '<span class="unlocks">' + icon('i-lock') + 'Unlocked: ' + r.unlocks.map(function (id) { return esc(D().card(id).name); }).join(', ') + '</span>' : '') + '</div>';
      }).join('');
      var unlockChip = p.tierUp ? '<button class="unlock-chip" data-act="setup">' + icon('i-lock') + '<span><b>New rules unlocked</b><small>' + (p.tierUp >= 3 ? 'Command & Legends · cards, Fate, Commander Powers, deck editor' : 'Command · cards and Fate') + '</small></span>' + icon('i-play') + '</button>' : '';
      var tip = '';
      if (!good && !hot && !tut) tip = A().progress.lossStreak >= 2 ? 'Try the Rookie for a round or two.' : (s.cfg.board === 'sekigahara8' ? 'Try Dhauli 6×6 · 4 min' : 'Odds first: attack where the ring is solid.');
      var army = p.human ? s.players[p.human].army : winArmy;
      root.innerHTML = '<div class="screen results' + (good ? ' good' : ' bad') + '" data-army="' + army + '">' +
        '<div class="res-banner"><span class="seal">' + icon(good ? 'i-crown' : 'i-flag') + '</span><h1>' + esc(title) + '</h1><p>' + esc(tut ? (army === 'maurya' ? 'Rādhagupta' : 'Honda Masanobu') + ' nods. The field is yours to command.' : sub) + '</p></div>' +
        (mvp ? '<div class="mvp"><span class="mvp-tok">' + mvp.html + '</span><span><small>' + (mvp.dead ? 'Fell with honour' : 'Most valuable') + '</small><b>' + esc(mvp.name) + '</b><em>' + esc(mvp.line) + '</em></span></div>' : '') +
        duskLine +
        (tut ? '' : '<div class="stats"><i><b>' + (st.attacks || 0) + '</b><small>attacks</small></i><i><b>' + hitPct + '</b><small>hit</small></i><i><b>' + (st.best || '—') + '</b><small>best roll</small></i><i><b>' + (st.kills || 0) + '</b><small>slain</small></i></div>') +
        '<section class="chron"><h2>' + icon('i-scroll') + 'Chronicle</h2><ol>' + chron + '</ol></section>' +
        ren + unlockChip +
        (tip ? '<p class="tip">' + icon('i-info') + esc(tip) + '</p>' : '') +
        '<div class="res-btns">' +
          (tut ? '<button class="btn hero" data-act="full">' + icon('i-swords') + '<span><b>PLAY A FULL BATTLE</b><small>Dhauli 6×6 vs Rookie</small></span></button>' :
            '<button class="btn hero" data-act="rematch">' + icon('i-swords') + '<span><b>REMATCH</b><small>same field, new dice</small></span></button>') +
          '<div class="res-row">' + (tut ? '' : '<button class="btn ghost" data-act="setup">Setup</button><button class="btn ghost" data-act="copy">Copy Chronicle</button>') +
          '<button class="btn ghost" data-act="hub">Hub</button></div></div></div>';
      delegate(root, {
        rematch: function () {
          var last = A().progress.lastSetup;
          if (hot) startBattle({ board: s.cfg.board, opponent: 'hotseat', army: s.players[s.cfg.human[0]].army, tier: s.cfg.tier, dice: s.cfg.dice });
          else startBattle(Object.assign({}, last || {}, { board: s.cfg.board, tier: s.cfg.tier, army: army, dice: s.cfg.dice, opponent: p.meta && p.meta.opponent || 'rookie' }));
        },
        full: function () { startBattle({ board: 'dhauli6', opponent: 'rookie', army: army, tier: Math.min(A().progress.tier, 2), dice: 'app' }); },
        setup: function () { A().go('setup', {}); },
        hub: function () { A().go('hub', {}, { replace: true }); },
        copy: function () {
          var text = beats.map(function (b) { return b.text; }).join('\n') || fallbackLine(s, over);
          text = 'TIMURAJI · Battle Chess — ' + title + '\n' + sub + '\n' + text;
          try { navigator.clipboard.writeText(text).then(function () { A().toast('Chronicle copied'); }, function () { A().toast('Copy failed'); }); }
          catch (e) { A().toast('Copy is not available here'); }
        }
      });
      if (good) A().sound('victory');
    },
    unmount: function () {}
  };
  function pickBeats(list) {
    var pr = { regicide: 0, wpWin: 0, dusk: 9, duel: 9, armour: 1, legend: 2, cut: 3, fieldName: 4 };
    var ends = list.filter(function (b) { return b.key === 'regicide' || b.key === 'wpWin' || b.key === 'dusk' || b.key === 'duel' || b.key === 'comeback'; });
    var rest = list.filter(function (b) { return ends.indexOf(b) < 0; });
    rest.sort(function (a, b) { return (pr[a.key] == null ? 5 : pr[a.key]) - (pr[b.key] == null ? 5 : pr[b.key]) || a.ply - b.ply; });
    var pick = rest.slice(0, Math.max(0, 5 - ends.length));
    pick.sort(function (a, b) { return a.ply - b.ply; });
    var late = function (b) { return b.key === 'dusk' || b.key === 'duel' ? 1 : 0; };
    return pick.concat(ends.sort(function (a, b) { return late(a) - late(b) || a.ply - b.ply; })).slice(0, 5);
  }
  /** fewer than 3 Chronicle beats: add the match's real moments from the log (first blood, first card, a promotion) */
  function padBeats(beats, s) {
    if (beats.length >= 3) return beats;
    var ends = beats.filter(function (b) { return ['regicide', 'wpWin', 'dusk', 'duel', 'comeback'].indexOf(b.key) >= 0; });
    var rest = beats.filter(function (b) { return ends.indexOf(b) < 0; });
    var seen = {}, extra = [];
    (s.log || []).forEach(function (l) {
      var key = l.kind === 'death' ? 'firstBlood' : l.kind === 'card' ? 'card' : l.kind === 'promote' ? 'promote' : l.kind === 'rest' ? 'rest' : null;
      if (!key || seen[key]) return;
      if (rest.some(function (b) { return b.ply === l.ply; })) return;
      seen[key] = true;
      var txt = String(l.text).replace(/\.$/, '');
      extra.push({ key: key, ply: l.ply, text: 'Round ' + l.round + ': ' + (key === 'firstBlood' ? 'first blood — ' + txt : txt) + '.' });
    });
    if (s.over && s.over.duel && s.over.duel.length) {
      var r = s.over.duel, last = r[r.length - 1];
      extra.unshift({ key: 'duelRoll', ply: s.ply, text: 'At dusk the Kings rolled: ' + D().ARMIES[s.players.p1.army].short + ' ' + last.p1 + ', ' + D().ARMIES[s.players.p2.army].short + ' ' + last.p2 + (r.length > 1 ? ' after ' + (r.length - 1) + ' tied roll' + (r.length > 2 ? 's' : '') : '') + '.' });
    }
    var pr = { duelRoll: -1, firstBlood: 0, card: 1, promote: 2, rest: 3 };
    extra.sort(function (a, b) { return pr[a.key] - pr[b.key]; });
    var mid = rest.concat(extra.slice(0, Math.max(0, 3 - beats.length))).sort(function (a, b) { return a.ply - b.ply; });
    return mid.concat(ends);
  }
  function fallbackLine(s, over) {
    var A_ = D().ARMIES[s.players[over.winner].army];
    return over.reason === 'surrender' ? 'Round ' + s.round + ': the banners were lowered, and the ' + A_.name + ' held the field.' : 'Round ' + s.round + ': the ' + A_.name + ' held the field.';
  }
  function mvpPiece(s, p) {
    var mv = (p.stats && p.stats.mvp) || {}, best = null, bv = 0;
    Object.keys(mv).forEach(function (id) { if (mv[id] > bv) { bv = mv[id]; best = id; } });
    var piece = best && s.board.find(function (q) { return q && q.id === best; });
    if (!piece && p.human) {        // the star-earner fell or none was tracked: the living piece with the most stars, if any earned one
      piece = s.board.filter(function (q) { return q && q.side === p.human && q.stars > 0; }).sort(function (a, b) { return b.stars - a.stars; })[0];
    }
    if (!piece) return null;        // nobody scored: no MVP rather than a random Ashigaru
    return { html: H().miniToken(piece), name: BC.board.displayName(piece), dead: false,
      line: D().CLASSES[piece.cls].name + ' · ' + piece.hp + '/' + piece.maxHp + '♥' + (piece.stars ? ' · ★' + piece.stars : '') };
  }

  // =================================================================== CODEX
  screens.codex = {
    mount: function (root, params) {
      var entries = A().codexEntries(), P = A().progress;
      var cats = D().CODEX.categories.filter(function (c) { return entries.some(function (e) { return e.cat === c.id; }); });
      var cat = 'people', open = params.open || null;
      if (open) { var oe = entries.find(function (e) { return e.id === open; }); if (oe) cat = oe.cat; }
      function render() {
        var list = entries.filter(function (e) { return e.cat === cat; });
        var got = entries.filter(function (e) { return P.codex[e.id]; }).length;
        var tabs = cats.map(function (c) {
          var n = entries.filter(function (e) { return e.cat === c.id; }), g = n.filter(function (e) { return P.codex[e.id]; }).length;
          return '<button class="tab' + (c.id === cat ? ' on' : '') + '" data-act="cat" data-v="' + c.id + '" aria-pressed="' + (c.id === cat) + '">' + esc(c.name) + '<small>' + g + '/' + n.length + '</small></button>';
        }).join('');
        var grid = list.map(function (e) {
          var on = !!P.codex[e.id];
          return '<button class="cx' + (on ? '' : ' locked') + (open === e.id ? ' open' : '') + '" data-act="open" data-id="' + e.id + '" aria-label="' + esc(on ? e.name : 'Locked entry') + '">' +
            '<span class="cx-art">' + (on ? entryArt(e) : icon('i-lock')) + '</span><b>' + esc(on ? e.name : '? ? ?') + '</b>' + (on ? '<small>' + esc(entrySub(e)) + '</small>' : '') + '</button>';
        }).join('');
        var det = '';
        var oe = open && entries.find(function (e) { return e.id === open; });
        if (oe && P.codex[oe.id]) det = '<article class="cx-detail">' + entryDetail(oe) + '</article>';
        var hintCat = list.some(function (e) { return !P.codex[e.id]; }) ? '<p class="cx-hint">' + icon('i-lock') + esc(unlockHint(list[0], true)) + '.</p>' : '';
        root.innerHTML = '<div class="screen codex">' + header('Codex', { right: '<span class="scr-count">' + got + ' / ' + entries.length + '</span>' }) +
          '<nav class="tabs">' + tabs + '</nav>' + hintCat + '<div class="cx-wrap"><div class="cx-grid">' + grid + '</div>' + det + '</div></div>';
      }
      render();
      delegate(root, {
        back: function () { A().back('hub'); },
        cat: function (b) { cat = b.getAttribute('data-v'); open = null; render(); },
        open: function (b) { var id = b.getAttribute('data-id'); if (!P.codex[id]) { A().toast(unlockHint(entries.find(function (e) { return e.id === id; }))); return; } open = open === id ? null : id; render(); },
        close: function () { open = null; render(); }
      });
    },
    unmount: function () {}
  };
  function entryArt(e) {
    if (e.cat === 'people') return portrait(e.data.portrait || e.data.token, { alt: '' });
    if (e.cat === 'cards') return e.commander ? portrait(e.data.army === 'maurya' ? 'units/in-king.webp' : 'units/jp-young-samurai.webp', { alt: '' }) : portrait(e.data.art, { alt: '' });
    if (e.cat === 'battles') return portrait(e.data.art, { alt: '' });
    if (e.cat === 'places') {           // each place shows its own map glyph (or its painted icon), on a ground tinted by kind
      var d = e.data || {};
      if (d.art) return '<span class="cx-place" data-kind="' + esc(d.kind || '') + '"><img src="assets/' + esc(d.art) + '" alt="" draggable="false"></span>';
      return '<span class="cx-place" data-kind="' + esc(d.kind || '') + '">' + BC.board.placeGlyph(d.icon) + '</span>';
    }
    if (e.cat === 'endings') return '<span class="cx-place" data-kind="ending"><b>' + (e.key === 'A' ? '葵' : e.key === 'B' ? '大' : '杉') + '</b></span>';
    return icon('i-scroll');
  }
  function entrySub(e) {
    if (e.cat === 'people') return e.data.dates || (e.data.army ? D().ARMIES[e.data.army].short : '');
    if (e.cat === 'cards') return (e.commander ? 'Commander' : cap(e.data.type)) + ' · ' + (D().ARMIES[e.data.army] || {}).short;
    if (e.cat === 'battles') return e.data.text.split(' · ')[0];
    return '';
  }
  function unlockHint(e, header) {
    if (!e) return '';
    if (e.cat === 'people') {
      if (header) return 'Battle Chess pieces unlock with their first star; campaign people when you meet them';
      return e.data && e.data.army ? 'Unlocks when this piece earns its first star' : 'Meet them in the campaign';
    }
    return { people: 'Unlocks when this piece earns its first star', cards: 'Unlocks when the card is first played', battles: 'Unlocks when you finish a match on this field',
      places: 'Unlocks when revealed on the campaign map', endings: 'Unlocks by finishing the campaign' }[e.cat] || 'Locked';
  }
  function entryDetail(e) {
    var d = e.data, h = '<button class="ib cx-x" data-act="close" aria-label="Close">' + icon('i-close') + '</button>';
    if (e.cat === 'people') {
      h += '<div class="cx-plinth" data-army="' + (d.army || 'tokugawa') + '">' + portrait(d.portrait || d.token, { full: true, alt: d.name }) + '</div>' +
        '<h2>' + esc(d.name) + '</h2>' + (d.epithet ? '<em>' + esc(d.epithet) + '</em>' : '') + (d.dates ? '<small>' + esc(d.dates) + '</small>' : '') +
        '<p class="hook">' + esc(d.hook) + '</p>' + (d.facts ? '<ul>' + d.facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
        (d.source ? '<p class="src">Source: ' + esc(d.source) + (d.fictional ? ' · fictional' : '') + '</p>' : '');
    } else if (e.cat === 'cards') {
      h += '<div class="cx-card">' + H().cardHTML(e.key, { full: true, cls: 'big' }) + '</div><h2>' + esc(d.name) + '</h2><p class="hook">' + esc(d.text) + '</p>' + (d.history ? '<p class="src">' + esc(d.history) + '</p>' : '');
    } else if (e.cat === 'battles') {
      h += '<div class="cx-plinth">' + portrait(d.art, { full: true, alt: d.name }) + '</div><h2>' + esc(d.name) + '</h2><p class="hook">' + esc(d.text) + '</p>';
    } else {
      h += '<h2>' + esc(e.name) + '</h2><p class="hook">' + esc(d.sentence || d.text || d.desc || '') + '</p>';
    }
    return h;
  }

  // =================================================================== SETTINGS
  screens.settings = {
    mount: function (root, params) {
      var S = A().settings;
      function toggle(k, label, sub) {
        return '<div class="set-row"><span><b>' + esc(label) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' +
          '<button class="switch' + (S[k] ? ' on' : '') + '" role="switch" aria-checked="' + !!S[k] + '" aria-label="' + esc(label) + '" data-act="toggle" data-k="' + k + '"><i></i></button></div>';
      }
      function segRow(k, label, opts) { return '<div class="set-row col"><b>' + esc(label) + '</b>' + seg(k, opts, S[k]) + '</div>'; }
      function render() {
        root.innerHTML = '<div class="screen settings">' + header('Settings', { backLabel: params.from === 'match' ? 'Battle' : 'Back' }) + '<div class="set-list">' +
          '<section><h2>Sound</h2>' +
            '<div class="set-row"><span><b>Volume</b><small>' + Math.round(S.volume * 100) + '%</small></span><input type="range" min="0" max="1" step="0.05" value="' + S.volume + '" data-k="volume" aria-label="Volume"></div>' +
            toggle('muted', 'Mute', 'M toggles it anywhere') + toggle('haptics', 'Haptics', 'Vibration on Android') + '</section>' +
          '<section><h2>Play</h2>' +
            segRow('speed', 'Combat speed', [{ v: 'standard', label: 'Standard' }, { v: 'fast', label: 'Fast' }, { v: 'instant', label: 'Instant' }]) +
            segRow('aiSpeed', 'AI speed', [{ v: 'normal', label: 'Normal' }, { v: 'fast', label: 'Fast' }]) +
            segRow('dice', 'Dice', [{ v: 'app', label: 'App dice' }, { v: 'table', label: 'Table dice' }]) +
            toggle('trainingWheels', 'Training wheels', 'The Rookie stops playing cards while you trail by 4+ WP') +
            toggle('threatDefault', 'Threat view on by default', 'T toggles it in battle') + '</section>' +
          '<section><h2>Comfort</h2>' +
            segRow('textScale', 'Text size', [{ v: 1, label: '100%' }, { v: 1.15, label: '115%' }, { v: 1.3, label: '130%' }]) +
            segRow('reducedMotion', 'Reduced motion', [{ v: 'system', label: 'System' }, { v: 'on', label: 'On' }, { v: 'off', label: 'Off' }]) + '</section>' +
          '<section><h2>Progress</h2>' +
            '<div class="set-row"><span><b>Hints</b><small>Show the one-time tips again</small></span><button class="btn ghost" data-act="hints">Reset hints</button></div>' +
            '<div class="set-row"><span><b>Save file</b><small>Export or import all progress as JSON</small></span><span class="set-btns"><button class="btn ghost" data-act="export">Export</button>' +
              '<label class="btn ghost file">Import<input type="file" accept="application/json,.json" data-k="import" aria-label="Import save file"></label></span></div>' +
            '<div class="set-row col danger"><b>Reset progress</b><small>Type RESET to erase Renown, Codex, decks and saves.</small>' +
              '<span class="reset-line"><input type="text" placeholder="RESET" aria-label="Type RESET to confirm" data-k="reset" autocomplete="off"><button class="btn danger" data-act="reset">Reset</button></span></div>' +
          '</section>' +
          '<p class="about">TIMURAJI · Battle Chess v1 · all art from the project; history notes in the Codex.</p>' +
          '</div></div>';
      }
      render();
      delegate(root, {
        back: function () { if (params.from === 'match' && M().hasSave()) { M().resume(); A().go('match', {}, { replace: true }); } else A().back('hub'); },
        toggle: function (b) { var k = b.getAttribute('data-k'); S[k] = !S[k]; A().saveSettings(); render(); },
        seg: function (b) { var k = b.getAttribute('data-k'), v = b.getAttribute('data-v'); S[k] = k === 'textScale' ? +v : v; A().saveSettings(); render(); },
        hints: function () { A().progress.hints = {}; A().saveProgress(); A().toast('Hints will show again'); },
        export: function () {
          var blob = new Blob([A().exportSave()], { type: 'application/json' });
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'battle-chess-save.json';
          document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
        },
        reset: function () {
          var inp = root.querySelector('[data-k="reset"]');
          if (!inp || inp.value.trim() !== 'RESET') { A().toast('Type RESET to confirm'); return; }
          A().resetProgress(); A().toast('Progress reset'); render();
        }
      });
      root.addEventListener('input', function (e) {
        if (e.target.getAttribute('data-k') === 'volume') { S.volume = +e.target.value; A().saveSettings(); var sm = e.target.parentNode.querySelector('small'); if (sm) sm.textContent = Math.round(S.volume * 100) + '%'; }
      });
      root.addEventListener('change', function (e) {
        if (e.target.getAttribute('data-k') !== 'import' || !e.target.files || !e.target.files[0]) return;
        var r = new FileReader();
        r.onload = function () { try { A().importSave(String(r.result)); A().toast('Save imported'); render(); } catch (x) { A().toast('That file is not a Battle Chess save'); } };
        r.readAsText(e.target.files[0]);
      });
    },
    unmount: function () {}
  };

  // =================================================================== RULES (printable)
  screens.rules = {
    mount: function (root, params) {
      var Dd = D();
      var strip = '<table class="band-table"><thead><tr><th>MOD</th>' + [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(function (m) { return '<th>' + (m > 0 ? '+' : '') + m + '</th>'; }).join('') + '</tr></thead><tbody>' +
        [['riposte', 'Riposte (1)', function () { return 5; }], ['repelled', 'Repelled ≤4', function (m) { return Math.max(0, 15 - 5 * m); }],
          ['clash', 'Clash 5–6', function (m) { return m >= 5 ? 0 : m === 4 ? 5 : 10; }], ['hit', 'Hit 7+', function (m) { return Math.min(90, 65 + 5 * m); }], ['cut', "Heaven's Cut (20)", function () { return 5; }]]
          .map(function (r) { return '<tr class="b-' + r[0] + '"><th>' + r[1] + '</th>' + [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(function (m) { return '<td>' + r[2](m) + '</td>'; }).join('') + '</tr>'; }).join('') +
        '<tr class="tot"><th>Hit chance</th>' + [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(function (m) { return '<td>' + (70 + 5 * m) + '</td>'; }).join('') + '</tr></tbody></table>';
      var cls = '<table class="class-table"><thead><tr><th>Class</th><th>♥</th><th>STR</th><th>ATK</th><th>GRD</th><th>WP</th></tr></thead><tbody>' +
        ['P', 'N', 'B', 'R', 'Q', 'K'].map(function (k) { var c = Dd.CLASSES[k]; return '<tr><th>' + icon('g-' + k) + c.name + '</th><td>' + c.hp + '</td><td>' + c.str + '</td><td>+' + c.atk + '</td><td>+' + c.grd + '</td><td>' + (k === 'K' ? '—' : c.wp) + '</td></tr>'; }).join('') + '</tbody></table>';
      var cards = Dd.CARDS.map(function (c) { return H().cardHTML(c.id, { full: true, cls: 'print' }); }).join('') +
        Object.keys(Dd.COMMANDERS).map(function (k) { return H().cardHTML(k, { full: true, cls: 'print' }); }).join('');
      root.innerHTML = '<div class="screen rules">' + header('Rules', { right: '<button class="btn ghost print-btn" data-act="print">' + icon('i-scroll') + 'Print</button>' }) +
        '<article class="rulebook">' +
          '<h1 class="rb-title">BATTLE CHESS <small>Sekigahara × Kalinga</small></h1>' +
          '<p class="rb-lede">Chess moves you already know. Moving onto an enemy is an <b>attack</b>: roll one d20, add MOD, compare with 4 / 6 / 7. Slay the enemy King, or be first to the War Point target.</p>' +
          '<section class="rb-boards"><h2>The fields</h2><div class="rb-board-row">' + diagram('sekigahara8') + diagram('dhauli6') + '</div></section>' +
          '<section><h2>The Clash Roll</h2><pre class="rb-roll">natural 1 ........ RIPOSTE    attacker loses 1 heart\ntotal 4 or less .. REPELLED   nothing; attacker earns 1 Fate (Tier 2; not from range)\ntotal 5–6 ........ CLASH      both lose 1 heart\ntotal 7 or more .. HIT        defender loses attacker\'s STR\nnatural 20 ....... HEAVEN\'S CUT  non-King slain; a King loses 2×STR</pre>' +
            '<p><b>MOD</b> = your ATK + your ★ − their GRD (+ Support ±2, − Fort 1, cards, Fate +3), clamped to −5…+5. Hit chance = 70% + 5% × MOD.</p>' +
            '<div class="rb-strip">' + H().stripHTML({ riposte: [1], repelled: [2, 3, 4], clash: [5, 6], hit: [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19], cut: [20] }, 7) + '<small>The d20 strip at MOD 0: need 7+.</small></div>' + strip + '</section>' +
          '<section><h2>Classes</h2>' + cls + '<p>Royal Armour: a King who has never lost a heart cannot drop below 1♥ from one attack; the first wound cracks it for good. A kill earns a ★ (+1 MOD each, max 3); at 3★ the piece is a Legend (+1 max heart, heal 1).</p></section>' +
          '<section class="rb-tiers"><h2>Rule tiers</h2><div class="tiers">' +
            '<div><h3>1 · Clash</h3><ol><li>Chess moves; castle by moving the King 2 squares (8×8). Pawns promote on the far rank.</li><li>Moving onto an enemy is an Attack: d20 + MOD.</li><li>MOD = ATK + ★ − GRD.</li><li>Natural 1: Riposte, you lose 1♥.</li><li>Total ≤4: Repelled.</li><li>Total 5–6: Clash, both lose 1♥.</li><li>Total 7+: Hit for your STR. Natural 20: Heaven\'s Cut.</li><li>0♥ = removed; a winning attacker moves in.</li><li>A kill gives +1★ (max 3); 3★ = Legend.</li><li>Rest heals 1♥. Royal Armour. Win: slay the King or take 10 WP (6×6: 7). Dusk after round 24 (6×6: 16).</li></ol></div>' +
            '<div><h3>2 · Command</h3><ul><li>Support ±2 from pieces touching the target</li><li>Forts: +1 GRD, +1 at Dusk</li><li>Spirit (cap 6) and the 8-card starter deck; one card per turn, before your action</li><li>Fate: a melee miss earns 1 (max 2); spend for +3</li><li>Bishop Volley from 2+ squares</li><li>Dusk scores WP + forts + King wounds</li></ul></div>' +
            '<div><h3>3 · Legends</h3><ul><li>Ichigeki (Tokugawa): a natural 19 counts as 20</li><li>Gajasena (Maurya): elephants have 3♥</li><li>Commander Power: 5 Spirit, once per match</li><li>Deck building from the 15-card pool</li><li>Stun, Pacified, Guard, Turncoat</li></ul></div>' +
          '</div></section>' +
          '<section class="rb-cards"><h2>All cards</h2><div class="card-grid">' + cards + '</div></section>' +
        '</article></div>';
      delegate(root, {
        back: function () { if (params.from === 'match' && M().hasSave()) { M().resume(); A().go('match', {}, { replace: true }); } else A().back('hub'); },
        print: function () { try { window.print(); } catch (e) { A().toast('Printing is not available here'); } }
      });
    },
    unmount: function () {}
  };
  function diagram(b) {
    var B = D().BOARDS[b], N = B.size, cells = '';
    var back1 = N === 8 ? B.back : B.backP1, back2 = N === 8 ? B.back : B.backP2;
    for (var r = N - 1; r >= 0; r--) for (var c = 0; c < N; c++) {
      var sq = BC.util.crToSq(c, r), fort = B.forts.indexOf(sq) >= 0, g = '', side = '';
      if (r === 0) { g = back1[c]; side = 'a'; } else if (r === 1) { g = 'P'; side = 'a'; } else if (r === N - 1) { g = back2[c]; side = 'b'; } else if (r === N - 2) { g = 'P'; side = 'b'; }
      cells += '<i class="' + ((c + r) % 2 ? 'l' : 'd') + (fort ? ' f' : '') + (side ? ' s' + side : '') + '">' + (g ? icon('g-' + g) : fort ? '<b>F</b>' : '') + '</i>';
    }
    return '<figure class="diagram"><span class="dg" style="--n:' + N + '">' + cells + '</span><figcaption><b>' + esc(B.name) + '</b> · ' + N + '×' + N + ' · forts ' + B.forts.join(', ') + ' · WP ' + B.wpTarget + ' · Dusk R' + B.dusk + '</figcaption></figure>';
  }

  // =================================================================== CAMPAIGN placeholder (ui-campaign.js replaces it when loaded)
  screens.campaignPlaceholder = {
    mount: function (root) {
      root.innerHTML = '<div class="screen camp-ph">' + header('Campaign') +
        '<div class="ph-card"><span class="ph-art">' + portrait('places/jp-castle-icon.webp', { full: true, alt: '' }) + '</span>' +
        '<h2>Five Days to Sekigahara</h2><p>17–21 October 1600 · the campaign map is loading. If it does not appear, the campaign files are missing from this build.</p>' +
        '<span class="ph-dots"><i></i><i></i><i></i></span><button class="btn ghost" data-act="back">Back to the hub</button></div></div>';
      delegate(root, { back: function () { A().back('hub'); } });
      this._t = setTimeout(function () { if (BC.uiCampaign && BC.uiCampaign.mount && A().current() === 'campaign') A().go('campaign', {}, { replace: true }); }, 1500);
    },
    unmount: function () { clearTimeout(this._t); }
  };

  // =================================================================== TUTORIAL (coach + script; GDD §6.11, BUILD_SPEC §2.5)
  screens.tutorial = {
    start: function (hubRoot) {
      var host = el('div', 'tut-pick');
      host.innerHTML = '<div class="tp-inner">' + coachHTML('tokugawa', 'Two empires. Choose your banner.', true) +
        '<div class="tp-armies">' + ['tokugawa', 'maurya'].map(function (a) {
          var A_ = D().ARMIES[a];
          return '<button class="tp-army" data-act="pick" data-v="' + a + '" data-army="' + a + '"><span class="plinth">' + portrait(a === 'tokugawa' ? 'units/jp-ieyasu-alt.webp' : 'units/in-king.webp', { full: true, alt: '' }) + '</span>' +
            '<b>' + esc(A_.short) + '</b><small>' + esc(A_.dateLine) + '</small></button>';
        }).join('') + '</div><button class="link" data-act="skip">Skip tutorial</button></div>';
      hubRoot.appendChild(host);
      delegate(host, {
        pick: function (b) { host.remove(); runTutorial(b.getAttribute('data-v')); },
        skip: function () { host.remove(); skipTutorial(); }
      });
    }
  };
  function coachHTML(army, line, big, extra) {
    var who = army === 'maurya' ? D().CHARACTERS.radhagupta : D().CHARACTERS.hondaMasanobu;
    return '<div class="coach-slip' + (big ? ' big' : '') + '" data-army="' + army + '"><span class="coach-tok" data-army="' + army + '">' + portrait(who.token, { alt: who.name }) +
      '<svg class="tk-rim" viewBox="0 0 100 100" aria-hidden="true"><use href="#rim-' + (army === 'maurya' ? 'mr' : 'tk') + '"/></svg></span>' +
      '<span class="coach-paper"><span class="coach-text"><small>' + esc(who.name) + '</small><b class="coach-line">' + esc(line) + '</b></span>' + (extra || '') + '</span></div>';
  }
  function skipTutorial() {
    var P = A().progress;
    P.tutorialDone = true; if (P.tier < 2) P.tier = 2; A().saveProgress();
    A().go('setup', {});
  }
  function runTutorial(army) {
    var T = D().tutorialFor(army), foe = A().otherArmy(army);
    var steps = T.steps, i = 1;                // step 0 (banner) done by the picker
    var coach = null, finger = null, autoT = null, gateWait = null, showCards = false;
    var cfg = { board: T.board, tier: T.tier, mode: 'tutorial', armies: { p1: army, p2: foe }, ai: { p1: null, p2: 'rookie' }, human: ['p1'],
      seed: T.seed, setup: T.setup, speed: A().speed() };
    var s0 = E().newMatch(cfg);
    s0 = E().setHand(s0, 'p1', [], 0);
    function step() { return steps[i] || null; }
    function lineFor() {
      var st = step(); if (!st) return '';
      var txt = st.line || '';
      if (st.id === 'attack' && M().ui && M().ui.target === 'd4' && st.line2) txt = st.line2;
      return txt;
    }
    function advance() {
      i++;
      clearTimeout(autoT);
      var st = step();
      if (!st) return;
      if (st.auto) autoT = setTimeout(advance, st.auto);
      if (st.id === 'clash') showCards = false;
      if (st.id === 'card') {
        var s = M().state;
        M().state = E().setHand(s, 'p1', T.handAtCardStep.slice(), T.spiritAtCardStep);
        showCards = true;
      }
      if (st.end) {
        var P = A().progress;
        if (!P.tutorialDone) {
          script.renown = A().addRenown(army, D().RENOWN.tutorial);
          P.tutorialDone = true; if (P.tier < 2) P.tier = 2;
          A().unlockCodex('char:' + (army === 'maurya' ? 'ashoka' : 'ieyasu'));
          A().saveProgress();
        }
      }
      if (gateWait && (!st.auto || st.ai)) { var g = gateWait; gateWait = null; g(); }
      M().refresh();
    }
    var script = {
      tutorial: true, renown: null,
      showCards: function () { return showCards; },
      allow: function (a) {
        var st = step(); if (!st || st.end) return true;
        var w = st.wait;
        if (!w) return 'Watch the board · ' + (st.line || '');
        if (w.move) return a.type === 'move' && a.from === w.move[0] && a.to === w.move[1] ? true : 'Move the soldier on ' + w.move[0] + ' to ' + w.move[1] + '.';
        if (w.attack) {
          if (a.type !== 'attack' || a.from !== w.attack[0] || a.to !== w.attack[1]) return 'Attack ' + w.attack[1] + ' with the piece on ' + w.attack[0] + '.';
          if (w.strike && a.strike !== w.strike) return 'Play ' + D().card(w.strike).name + ' with this attack: tap the card first.';
          return true;
        }
        return true;
      },
      decorate: function (a) { var st = step(); if (st && st.forceFace && a.type === 'attack') return Object.assign({}, a, { face: st.forceFace, scripted: true }); return a; },
      onResolved: function (a) {
        var st = step(); if (!st) return;
        if (st.wait && a.type !== 'card') advance();
        else if (st.ai && st.ai.move && a.type === 'move' && a.from === st.ai.move[0]) advance();
      },
      gate: function () {
        var st = step();
        if (st && st.ai) return Promise.resolve();
        if (st && st.end) return Promise.resolve();
        return new Promise(function (r) { gateWait = r; });
      },
      aiAction: function () {
        var st = step();
        if (st && st.ai && st.ai.move) return { type: 'move', from: st.ai.move[0], to: st.ai.move[1] };
        return null;
      },
      onTurn: function () { M().refresh(); },
      render: function (view) { renderCoach(view); },
      onFinish: function (p) { p.tutorial = true; p.tutorialDone = true; p.renown = script.renown ? [script.renown] : []; },
      unmount: function () { clearTimeout(autoT); if (coach) coach.remove(); coach = null; finger = null; }
    };
    function renderCoach(view) {
      var st = step();
      var wrap = view.root;
      if (!coach || !coach.isConnected) {
        coach = el('div', 'coach');
        wrap.appendChild(coach);
        coach.addEventListener('click', function (e) {
          var b = e.target.closest('[data-act]'); if (!b) return;
          var act = b.getAttribute('data-act');
          if (act === 'skip-tut') { M().script = null; M().state = null; coach.remove(); skipTutorial(); }
        });
      }
      var html = coachHTML(army, lineFor(), false, st && st.end ? '' : '<button class="coach-skip" data-act="skip-tut" aria-label="Skip tutorial">Skip</button>');
      if (coach._h !== html) { coach.innerHTML = html; coach._h = html; }
      // dock the slip in the band between the opponent strip and the board (phone / tablet)
      if (!view.isDesktop()) {
        var r0 = wrap.getBoundingClientRect(), bw = view.hud.el.boardWrap.getBoundingClientRect(), fr = view.board.root.getBoundingClientRect();
        var band = Math.max(40, Math.floor(fr.top - bw.top - 4));
        wrap.style.setProperty('--coach-top', Math.round(bw.top - r0.top + 2) + 'px');
        wrap.style.setProperty('--coach-h', band + 'px');
      }
      // the last step: Play on / Finish as real buttons in the thumb zone
      var th = view.hud.el.thumb;
      if (st && st.end && !th.querySelector('.tut-end')) {
        th.innerHTML = '<div class="tut-end"><button class="btn ghost" data-act="tut-playon">Play on</button><button class="btn primary" data-act="tut-finish">Finish ' + icon('i-play') + '</button></div>';
        view.hud.memo.thumb = null;
        th.querySelector('.tut-end').addEventListener('click', function (e) {
          var b = e.target.closest('[data-act]'); if (!b) return;
          e.stopPropagation();
          if (b.getAttribute('data-act') === 'tut-finish') finishTutorial();
          else { M().script = null; coach.remove(); view.hud.memo.thumb = null; wrap.removeAttribute('data-tut'); M().refresh(); if (!M().isHuman(M().state.turn)) M().aiTurn(); }
        });
      }
      // ghost finger on the move step; highlight helpers
      var fx = view.board.layerFx;
      if (st && st.id === 'move') {
        if (!finger || !finger.isConnected) {
          finger = el('i', 'ghost-finger', icon('i-hand'));
          fx.appendChild(finger);
          var a = view.board.center('c2'), b = view.board.center('c3');
          finger.style.left = (a.x - 14) + 'px'; finger.style.top = (a.y - 4) + 'px';
          if (finger.animate) finger.animate([{ transform: 'translate(0,0)', opacity: 0 }, { transform: 'translate(0,0)', opacity: 1, offset: 0.15 },
            { transform: 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px)', opacity: 1, offset: 0.7 }, { transform: 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px)', opacity: 0 }],
            { duration: 1600, iterations: Infinity, easing: 'ease-in-out' });
        }
      } else if (finger) { finger.remove(); finger = null; }
      wrap.setAttribute('data-tut', st ? st.id : 'done');
    }
    function finishTutorial() {
      var s = M().state;
      clearTimeout(autoT);
      if (coach) coach.remove();
      M().script = null;
      M()._aiToken++;
      A().go('results', { state: Object.assign({}, s, { over: s.over || { winner: 'p1', reason: 'wp' } }), human: 'p1', win: true, tutorial: true, tutorialDone: true,
        renown: script.renown ? [script.renown] : [], stats: M().stats, meta: M().meta }, { replace: true });
      M().state = null;
      M().discard();
    }
    M().script = script;
    M().begin(s0, { opponent: 'rookie', army: army, humanSide: 'p1' });
    A().go('match', {});
  }

  return { screens: screens };
});
