/* ui-app.js — v2 shell: i18n glue, DOM helpers (BC.ui), settings / progress / career, the router and the
   match controller (BC.match). The UI never computes rules: legality, odds and outcomes come from BC.engine.
   REDESIGN.md §3–§6, §10.10, §13.8–9. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './i18n.js', './rng.js', './data.js', './data-campaign.js', './engine.js', './cards.js', './ai.js', './campaign.js']
      .forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* later files */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  var hasDOM = typeof document !== 'undefined';
  function win() { return typeof window !== 'undefined' ? window : {}; }

  // ================================================================== i18n glue (§9)
  /* English values of the core keys this UI reads: used only when js/i18n.js is missing or lacks a key. */
  var EN = {
    'btn.play': 'PLAY', 'btn.continue': 'CONTINUE', 'btn.fight': 'FIGHT!', 'btn.resume': 'RESUME', 'btn.playAgain': 'PLAY AGAIN',
    'btn.home': 'HOME', 'btn.skip': 'Skip', 'btn.close': 'Close', 'btn.back': 'Back', 'lang.en': 'EN', 'lang.ru': 'RU',
    'hub.campaign': 'Campaign', 'hub.army': 'Army', 'hub.mode': '{board} · {opp}', 'hub.saved': 'Round {n} · vs {opp}',
    'a11y.sound': 'Sound', 'a11y.settings': 'Settings', 'a11y.pause': 'Pause', 'a11y.prevArmy': 'Previous army', 'a11y.nextArmy': 'Next army',
    'opp.easy': 'Easy', 'opp.normal': 'Normal', 'opp.hard': 'Hard', 'opp.friend': 'vs Friend', 'board.8': '8×8', 'board.6': '6×6 Blitz',
    'play.opponent': 'Opponent', 'play.board': 'Board', 'play.army': 'Army',
    'army.tokugawa': 'Tokugawa', 'army.maurya': 'Maurya', 'army.random': 'Random',
    'army.tokugawa.full': 'Tokugawa Shogunate', 'army.maurya.full': 'Maurya Empire', 'army.title': 'ARMY',
    'howto.title': 'HOW TO WIN', 'howto.r1': 'Troops move like chess pieces', 'howto.r2': 'Tap an enemy to attack. Roll 7+ to hit',
    'howto.r3': 'Defeat the King, or get 10 👑', 'howto.r3b': 'Defeat the King, or get 7 👑', 'howto.more': 'How to play',
    'howto.c1.t': 'Moves', 'howto.c1.b': 'Troops move like chess pieces. A pawn on the far row becomes a Queen.',
    'howto.c2.t': 'The Scale', 'howto.c2.b': 'MISS: nothing. CLASH: both lose 1 ❤. HIT: they lose ⚔ hearts. CRIT: instant K.O.',
    'howto.c3.t': 'Bonuses', 'howto.c3.b': 'Each ★ adds 5%. The % on an enemy already counts everything.',
    'howto.c4.t': 'Crowns', 'howto.c4.b': 'Defeat troops to earn 👑. First to the target wins.',
    'howto.c5.t': 'Stars', 'howto.c5.b': 'A K.O. earns a ★. At ★★★ a troop becomes a Legend: +1 ❤.',
    'howto.c6.t': 'King\'s Armour', 'howto.c6.b': 'An unhurt King can\'t be K.O.\'d in one blow.',
    'howto.c7.t': 'Cards', 'howto.c7.b': '+1 Spirit each turn. One card per turn, before you act.',
    'match.yourTurn': 'YOUR TURN', 'match.you': 'You', 'match.thinking': 'Thinking…', 'match.turnsLeft': '{n} turns left · most 👑 wins',
    'match.needSpirit': 'Need {n} Spirit', 'match.spirit': 'Spirit', 'match.captain': 'Captain', 'hint.details': 'Tap again for details',
    'fx.miss': 'MISS', 'fx.clash': 'CLASH!', 'fx.hit': 'HIT!', 'fx.crit': 'CRIT!', 'fx.ko': 'K.O.!', 'fx.armour': 'ARMOUR!',
    'fx.hitChance': 'HIT {p}%', 'fx.need': 'Roll {n}+ to hit', 'fx.duel': 'KINGS\' DUEL', 'fx.victory': 'VICTORY', 'fx.defeat': 'DEFEAT',
    'fx.success': 'SUCCESS!', 'fx.failed': 'FAILED', 'zone.miss': 'MISS', 'zone.clash': 'CLASH', 'zone.hit': 'HIT',
    'chip.star': '★ +{p}%', 'chip.aim': 'Aim +{p}%', 'chip.guard': 'Guard −{p}%', 'chip.level': 'Lv {s}{p}%', 'chip.card': '{name} {s}{p}%',
    'char.health': 'Health', 'char.damage': 'Damage', 'char.aim': 'Aim', 'char.guard': 'Guard', 'char.armour': 'Armour',
    'char.armourText': 'Can\'t be K.O.\'d in one blow while unhurt', 'char.armourBroken': 'Armour broken', 'char.movesAs': 'Moves as',
    'char.legend': 'Legend', 'char.thisMatch': 'This match: {n} K.O.', 'char.career': 'Career: {b} battles · {k} K.O.',
    'cls.P': 'Pawn', 'cls.N': 'Knight', 'cls.B': 'Bishop', 'cls.R': 'Rook', 'cls.Q': 'Queen', 'cls.K': 'King',
    'rank.recruit': 'Recruit', 'rank.veteran': 'Veteran', 'rank.hero': 'Hero', 'rank.legend': 'Legend',
    'res.victory': 'VICTORY!', 'res.defeat': 'DEFEAT', 'res.mvp': 'MVP', 'res.king': 'The King has fallen', 'res.crowns': '{n} crowns reached',
    'res.limit': 'Most crowns at the limit', 'res.duel': 'Won the Kings\' Duel', 'res.duelLost': 'Lost the Kings\' Duel',
    'res.surrender': 'Surrendered', 'res.rankUp': '{name} → {rank}!', 'res.tryEasy': 'Try Easy?', 'res.cardsNew': 'NEW! Battle Cards',
    'res.cardsLine': 'Spend Spirit to boost attacks', 'pause.title': 'PAUSED', 'pause.howto': 'HOW TO PLAY', 'pause.sound': 'SOUND',
    'pause.surrender': 'SURRENDER', 'pause.sure': 'Sure?', 'set.title': 'SETTINGS', 'set.volume': 'Sound volume', 'set.vibration': 'Vibration',
    'set.speed': 'Battle speed', 'set.speedNormal': 'Normal', 'set.speedFast': 'Fast', 'set.language': 'Language',
    'set.reducedMotion': 'Reduced motion', 'set.reset': 'Hold to reset progress', 'set.resetDone': 'Progress reset', 'set.on': 'On', 'set.off': 'Off',
    'guide.tapTroop': 'Tap your troop', 'guide.move': 'Move', 'guide.attack': 'Tap to attack!', 'guide.goal': 'Get {n} 👑 or beat the King',
    'cardKind.boost': 'Boost', 'cardKind.instant': 'Instant', 'cardKind.pick': 'Pick a troop', 'toast.oldSave': 'Old saved game cleared',
    'camp.leaveFight': 'Leave fight'
  };
  /* Keys this UI needs beyond §9.5 (registered with BC.i18n.extend; the translator moves them into js/i18n.js). */
  var UIX = {
    en: { 'match.koToWin': '{have}/{need} K.O. to win', 'toast.soundOn': 'Sound on', 'toast.soundOff': 'Sound off',
      'obj.leader': 'Defeat {name} or half their army', 'obj.courier': 'Catch {name} in {n} rounds', 'obj.escort': 'Keep {name} alive',
      'res.reasonLeader': 'The leader has fallen', 'res.reasonRout': 'The army broke', 'match.tapToSkip': 'Tap to skip', 'match.cardPicked': 'Pick a troop', 'match.cardBoost': 'Now attack!', 'match.turnFlash': '{army}!', 'char.level': 'Lv {n}', 'a11y.board': 'Board', 'a11y.language': 'Language' },
    ru: { 'match.koToWin': 'K.O. {have}/{need} для победы', 'toast.soundOn': 'Звук включён', 'toast.soundOff': 'Звук выключен',
      'obj.leader': 'Победи: {name} или половину войска', 'obj.courier': 'Поймай: {name} за {n} раундов', 'obj.escort': 'Сбереги: {name}',
      'res.reasonLeader': 'Вожак пал', 'res.reasonRout': 'Войско бежало', 'match.tapToSkip': 'Нажми, чтобы пропустить', 'match.cardPicked': 'Выбери бойца', 'match.cardBoost': 'Теперь атакуй!', 'match.turnFlash': '{army}!', 'char.level': 'Ур. {n}', 'a11y.board': 'Доска', 'a11y.language': 'Язык' }
  };
  function fill(s, vars) {
    if (!vars) return s;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
  }
  /* shim only when js/i18n.js is absent (keeps the UI testable on its own) */
  if (!BC.i18n) {
    var shim = { lang: 'en', dict: { en: Object.assign({}, EN), ru: {} } };
    try { var sl = win().localStorage && win().localStorage.getItem('bc1.lang'); if (sl === 'ru' || sl === 'en') shim.lang = sl; } catch (e) { /* storage blocked */ }
    BC.i18n = {
      lang: function () { return shim.lang; },
      setLang: function (l) {
        shim.lang = l === 'ru' ? 'ru' : 'en';
        try { win().localStorage.setItem('bc1.lang', shim.lang); } catch (e) { /* storage blocked */ }
        if (hasDOM) { document.documentElement.lang = shim.lang; document.dispatchEvent(new CustomEvent('bc:lang', { detail: { lang: shim.lang } })); }
      },
      extend: function (d) { ['en', 'ru'].forEach(function (l) { if (d && d[l]) Object.assign(shim.dict[l], d[l]); }); },
      has: function (k) { return k in shim.dict.en; }, keys: function () { return Object.keys(shim.dict.en); }, DICT: shim.dict
    };
    BC.t = function (k, vars) { var d = shim.dict; return fill(d[shim.lang][k] != null ? d[shim.lang][k] : (d.en[k] != null ? d.en[k] : k), vars); };
    BC.tx = function (o, vars) { if (o == null) return ''; if (typeof o === 'string') return fill(o, vars); return fill(o[shim.lang] || o.en || '', vars); };
    if (hasDOM) { try { Object.defineProperty(win().BC || (win().BC = BC), 'lang', { get: function () { return shim.lang; }, configurable: true }); } catch (e) { /* defined */ } }
  }
  /* only fill keys js/i18n.js lacks: the dictionary's polished Russian always wins over these drafts */
  try {
    var uixMissing = { en: {}, ru: {} };
    Object.keys(UIX.en).forEach(function (k) { if (!BC.i18n.has(k)) { uixMissing.en[k] = UIX.en[k]; uixMissing.ru[k] = UIX.ru[k]; } });
    BC.i18n.extend(uixMissing);
  } catch (e) { /* older i18n */ }

  function T(key, vars) {
    var s = null;
    try { s = BC.t ? BC.t(key, vars) : null; } catch (e) { s = null; }
    if (s == null || s === key) s = fill(EN[key] != null ? EN[key] : (UIX.en[key] != null ? UIX.en[key] : key), vars);
    return s;
  }
  function TX(o, vars) {
    if (o == null) return '';
    if (typeof o === 'string') return fill(o, vars);
    try { if (BC.tx) return BC.tx(o, vars); } catch (e) { /* fall through */ }
    return fill(o.en || '', vars);
  }
  function lang() { try { return BC.i18n.lang(); } catch (e) { return 'en'; } }
  function setLang(l) { try { BC.i18n.setLang(l); } catch (e) { /* no i18n */ } }

  // ================================================================== DOM helpers (BC.ui)
  /** h('div.cls#id', {attrs}, children…) — tiny hyperscript; attrs: on* → listeners, style object, dataset, html */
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
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (/^on[A-Z]/.test(k)) el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    append(el, kids);
    return el;
  }
  function append(el, kids) {
    kids.forEach(function (c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) append(el, c);
      else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    });
    return el;
  }
  function icon(name, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'ic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#i-' + name); s.appendChild(u);
    return s;
  }
  function cut(art) { return 'assets/cut/' + String(art || 'jp-ashigaru').replace(/^(assets\/)?(cut|units)\//, '').replace(/\.webp$/, '') + '.webp'; }
  /** an orange (primary) / purple (secondary) / dark chunky button with a bottom lip and stroked label */
  function btn(kind, label, onClick, extra) {
    var b = h('button.btn.btn-' + kind, Object.assign({ type: 'button' }, extra || {}), h('span.btn-label.stroke', label));
    if (onClick) b.addEventListener('click', function (e) { sound('tap'); onClick(e); });
    return b;
  }
  function iconBtn(name, label, onClick, extra) {
    var b = h('button.ibtn', Object.assign({ type: 'button', 'aria-label': label, title: label }, extra || {}), icon(name));
    if (onClick) b.addEventListener('click', function (e) { sound('tap'); onClick(e); });
    return b;
  }
  /** EN | RU segmented pill (§9.2) */
  function langToggle() {
    var el = h('div.seg.lang-toggle', { 'data-testid': 'lang-toggle', role: 'group', 'aria-label': T('a11y.language') });
    ['en', 'ru'].forEach(function (l) {
      var b = h('button.seg-b', { type: 'button', 'data-lang': l, 'aria-pressed': String(lang() === l) }, T('lang.' + l));
      b.addEventListener('click', function () { if (lang() !== l) { sound('tap'); setLang(l); } });
      el.appendChild(b);
    });
    function sync() {
      if (!el.isConnected && el._mounted) { document.removeEventListener('bc:lang', sync); return; }
      el.setAttribute('aria-label', T('a11y.language'));
      Array.prototype.forEach.call(el.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === lang())); });
    }
    if (hasDOM) { document.addEventListener('bc:lang', sync); requestAnimationFrame(function () { el._mounted = true; }); }
    return el;
  }
  /** segmented pill: opts [{v, label}], value, onChange */
  function seg(opts, value, onChange, cls) {
    var el = h('div.seg' + (cls ? '.' + String(cls).trim().split(/\s+/).join('.') : ''), { role: 'group' });
    opts.forEach(function (o) {
      var b = h('button.seg-b', { type: 'button', 'data-v': o.v, 'aria-pressed': String(o.v === value) }, o.node || o.label);
      b.addEventListener('click', function () {
        sound('tap');
        Array.prototype.forEach.call(el.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        onChange(o.v);
      });
      el.appendChild(b);
    });
    return el;
  }
  function hearts(n, max, cls) {
    var w = h('span.hearts' + (cls ? '.' + cls : ''));
    for (var i = 0; i < max; i++) w.appendChild(icon('heart', i < n ? 'on' : 'off'));
    return w;
  }
  function stars(n, cap, cls) {
    var w = h('span.stars' + (cls ? '.' + cls : ''));
    for (var i = 0; i < (cap || n); i++) w.appendChild(icon('star', i < n ? 'on' : 'off'));
    return w;
  }
  /** modal layer: sheet (phone bottom sheet / desktop centred panel). Returns {el, body, close} */
  function sheet(opts) {
    opts = opts || {};
    var layer = h('div.layer' + (opts.cls ? '.' + opts.cls : ''), { role: 'dialog', 'aria-modal': 'true', 'data-testid': opts.testid || null });
    var scrim = h('div.layer-scrim');
    var body = h('div.sheet' + (opts.panel ? '.sheet-panel' : ''));
    layer.appendChild(scrim); layer.appendChild(body);
    var closed = false;
    /* opts.onLang(): re-render this sheet's text when the language changes while it is open */
    function relang() {
      var x = body.querySelector(':scope > .sheet-x');
      if (x) { x.setAttribute('aria-label', T('btn.close')); x.setAttribute('title', T('btn.close')); }
      if (opts.onLang) { try { opts.onLang(); } catch (e) { console.warn(e); } }
    }
    if (hasDOM) document.addEventListener('bc:lang', relang);
    /* a sheet opened over another one hides the lower sheet completely (no dimmed orange turning brown beneath) */
    var under = hasDOM ? Array.prototype.filter.call(document.querySelectorAll('.layer:not(.out):not(.under)'), function (x) { return x !== layer; }) : [];
    under.forEach(function (x) { x.classList.add('under'); });
    var prevFocus = hasDOM ? document.activeElement : null;
    /* keyboard focus stays inside the open sheet (Tab wraps) */
    function trap(e) {
      if (e.key !== 'Tab' || layer.classList.contains('under') || closed) return;
      var f = Array.prototype.filter.call(body.querySelectorAll('button, [href], input, select, [tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) { e.preventDefault(); return; }
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
    if (hasDOM) document.addEventListener('keydown', trap, true);
    function close() {
      if (closed) return; closed = true;
      if (hasDOM) { document.removeEventListener('bc:lang', relang); document.removeEventListener('keydown', trap, true); }
      under.forEach(function (x) { x.classList.remove('under'); });
      try { if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true }); } catch (e) { /* focus is a nicety */ }
      layer.classList.add('out');
      setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 220);
      if (opts.onClose) opts.onClose();
    }
    /* a tap that opened this sheet must not close it: on touch the same tap's click lands on the new scrim.
       Close on the scrim only when the press also started on it, and never in the first 350 ms. */
    var openedAt = Date.now(), scrimDown = false;
    scrim.addEventListener('pointerdown', function () { scrimDown = Date.now() - openedAt > 120; });
    if (opts.dismiss !== false) scrim.addEventListener('click', function () {
      var ok = scrimDown && Date.now() - openedAt > 350; scrimDown = false;
      if (ok) close();
    });
    layer._close = opts.dismiss !== false ? close : null;
    if (opts.dismiss !== false && opts.closeBtn !== false) body.appendChild(iconBtn('close', T('btn.close'), close, { class: 'sheet-x' }));
    // swipe down to close (phone)
    var y0 = null;
    body.addEventListener('pointerdown', function (e) { if (e.clientY - body.getBoundingClientRect().top < 70) y0 = e.clientY; });
    body.addEventListener('pointerup', function (e) { if (y0 != null && e.clientY - y0 > 60 && opts.dismiss !== false) close(); y0 = null; });
    (opts.parent || document.getElementById('app') || document.body).appendChild(layer);
    body.setAttribute('tabindex', '-1');
    requestAnimationFrame(function () { layer.classList.add('in'); try { body.focus({ preventScroll: true }); } catch (e) { /* no focus */ } });
    return { el: layer, body: body, close: close };
  }

  // ================================================================== characters (§7, §10.10)
  var CAREER_RANKS = [{ id: 'recruit', at: 0 }, { id: 'veteran', at: 3 }, { id: 'hero', at: 10 }, { id: 'legend', at: 25 }];
  function rankOf(kos) { var r = CAREER_RANKS[0]; CAREER_RANKS.forEach(function (x) { if ((kos || 0) >= x.at) r = x; }); return r.id; }
  var FALLBACK_ART = {
    tokugawa: { K: 'jp-shogun-ieyasu', Q: 'jp-queen', N: 'jp-rider', B: 'jp-archer', R: 'jp-fortress-general', P: 'jp-ashigaru' },
    maurya: { K: 'in-king', Q: 'in-queen', N: 'in-elephant', B: 'in-archer', R: 'in-mace-warrior', P: 'in-warrior' }
  };
  function rosterEntry(state, p) {
    var D = BC.data;
    if (!p || !D || !D.ROSTER) return null;
    try {
      if (typeof D.rosterFor === 'function') return D.rosterFor(state, p) || null;
    } catch (e) { /* data not ready */ }
    return null;
  }
  function rosterSlot(state, p) {
    try { if (BC.data && typeof BC.data.rosterSlot === 'function') return BC.data.rosterSlot(state, p); } catch (e) { /* no roster */ }
    return null;
  }
  /** everything the UI shows about a piece: {name, title, trait, bio, dates, art, mirror, cls, army, slot, extra} */
  function charOf(p, state) {
    state = state || M.state;
    if (!p) return null;
    var sc = M.script && sameMatch(state) ? M.script : null;
    var r = p.skin ? null : rosterEntry(state, p);
    var army = p.army in FALLBACK_ART ? p.army : (String(p.skin || '').indexOf('in-') >= 0 ? 'maurya' : 'tokugawa');
    var cls = p.cls, startCls = p.promoted ? 'P' : cls;
    var art = p.skin ? cut(p.skin) : (r ? cut(r.art) : cut(FALLBACK_ART[army][startCls] || FALLBACK_ART[army].P));
    var d = null;
    if (sc && typeof sc.describe === 'function') { try { d = sc.describe(p); } catch (e) { d = null; } }
    var name = (sc && sc.names && sc.names[p.id]) ? TX(sc.names[p.id]) : (r ? TX(r.name) : (p.name ? TX(p.name) : T('cls.' + cls)));
    var title = d && d.title ? TX(d.title) : (r ? TX(r.title) : T('cls.' + cls));
    if (p.promoted) title = T('match.captain');
    return {
      name: name, title: title, cls: cls, army: army, art: art, mirror: !!(r && r.mirror) || !!p.mirror,
      trait: d ? (d.trait ? TX(d.trait) : null) : (r && r.trait ? TX(r.trait) : null),
      bio: d && d.bio ? TX(d.bio) : (r && r.bio ? TX(r.bio) : ''),
      dates: r && r.real && r.dates ? TX(r.dates) : null,
      slot: rosterSlot(state, p), extra: d && d.extra ? d.extra : null, shade: p.rim === 'shade',
      rival: !!(sc && sc.twins && sc.twins[p.id])
    };
  }
  /** a state of the running match (the live one, or a snapshot the cinematic replays from) */
  function sameMatch(state) {
    if (!state || !M.state) return false;
    if (state === M.state) return true;
    return !!(state.cfg && M.state.cfg && state.cfg.board === M.state.cfg.board && state.cfg.seed === M.state.cfg.seed && state.cfg.mode === M.state.cfg.mode);
  }
  /** team colour key for a side: 'tk' (violet) or 'mr' (saffron) */
  function team(side, state) {
    state = state || M.state;
    if (!state) return 'tk';
    if (M.script && M.script.teamBySide && sameMatch(state)) return side === 'p1' ? 'mr' : 'tk';
    return state.players[side].army === 'maurya' ? 'mr' : 'tk';
  }
  function armyLabel(army) {
    if (army === 'tokugawa' || army === 'maurya') return T('army.' + army);
    try { var f = BC.campData && BC.campData.FACTIONS && BC.campData.FACTIONS[army]; if (f) return TX(f.name); } catch (e) { /* none */ }
    return String(army || '');
  }
  function audioArmy(p) {
    try { if (BC.audio && typeof BC.audio.armyOf === 'function') return BC.audio.armyOf(p); } catch (e) { /* fall back */ }
    if (p && p.skin) return String(p.skin).indexOf('in-') >= 0 ? 'maurya' : 'tokugawa';
    return p && p.army === 'maurya' ? 'maurya' : 'tokugawa';
  }

  // ================================================================== storage (§13.9)
  var KEYS = { settings: 'bc1.settings', progress: 'bc1.progress', match: 'bc2.match', campaign: 'bc2.campaign', lang: 'bc1.lang' };
  var oldSaveCleared = false;
  function load(key, ver) {
    try {
      var raw = win().localStorage.getItem(key);
      if (!raw) return null;
      var v = JSON.parse(raw);
      if (!v || (ver != null && v.v !== ver)) return null;
      return v;
    } catch (e) { return null; }
  }
  function store(key, v) { try { win().localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function drop(key) { try { win().localStorage.removeItem(key); } catch (e) { /* private mode */ } }

  var SETTINGS0 = { v: 1, volume: 0.7, muted: false, vibration: true, speed: 'normal', reducedMotion: false };
  function progress0() {
    return { v: 1, matches: 0, wins: 0, lossStreak: 0, career: {}, cardsUnlocked: false, tutorialDone: false, lastSetup: null, hints: {} };
  }
  var settings = Object.assign({}, SETTINGS0);
  var progress = progress0();
  function saveSettings() { store(KEYS.settings, settings); applySettings(); }
  function saveProgress() { store(KEYS.progress, progress); }
  function applySettings() {
    if (!hasDOM) return;
    var html = document.documentElement;
    var sys = false;
    try { sys = !!(win().matchMedia && win().matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { sys = false; }
    if (settings.reducedMotion || sys) html.setAttribute('data-motion', 'reduced'); else html.removeAttribute('data-motion');
    audioCall('setVolume', settings.volume);
    audioCall('setHaptics', !!settings.vibration);
    audioCall('setMuted', !!settings.muted);
  }
  function reducedMotion() { return hasDOM && document.documentElement.getAttribute('data-motion') === 'reduced'; }

  // ================================================================== params (?test=1&speed=instant&seed=7)
  var params = {};
  function readParams() {
    params = {};
    try {
      (win().location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) {
        if (!kv) return; var p = kv.split('='); params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '1');
      });
    } catch (e) { /* no location */ }
  }
  /** 'normal' | 'fast' | 'instant' */
  function speed() {
    if (params.speed === 'instant') return 'instant';
    if (params.speed === 'fast' || params.speed === 'normal') return params.speed;
    return settings.speed === 'fast' ? 'fast' : 'normal';
  }
  function speedK() { var s = speed(); return s === 'instant' ? 0 : (s === 'fast' ? 0.6 : 1); }

  // ================================================================== audio (degrades to silence)
  function audioCall(fn) {
    try {
      var a = BC.audio; if (!a || typeof a[fn] !== 'function') return undefined;
      return a[fn].apply(a, Array.prototype.slice.call(arguments, 1));
    } catch (e) { return undefined; }
  }
  function sound(cue, opts) { audioCall('play', cue, opts || {}); }
  function haptic(pattern) {
    if (!settings.vibration) return;
    try { var n = win().navigator; if (n && typeof n.vibrate === 'function') n.vibrate(pattern); } catch (e) { /* unsupported */ }
  }
  var gestured = false;
  function firstGesture() {
    if (gestured) return; gestured = true;
    if (audioCall('init') === undefined) audioCall('unlock');
    applySettings();
  }
  function toggleMute() {
    settings.muted = !settings.muted; saveSettings();
    toast(T(settings.muted ? 'toast.soundOff' : 'toast.soundOn'));
    if (hasDOM) document.dispatchEvent(new CustomEvent('bc:mute', { detail: { muted: settings.muted } }));
  }

  // ================================================================== toasts
  function toast(text, opts) {
    if (!hasDOM) return;
    opts = opts || {};
    var box = document.getElementById('toasts'); if (!box) return;
    while (box.children.length >= 2) box.removeChild(box.firstChild);
    var t = h('div.toast' + (opts.kind ? '.toast-' + opts.kind : ''), text);
    box.appendChild(t);
    var ms = opts.ms || 1800;
    setTimeout(function () { t.classList.add('out'); }, ms);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, ms + 300);
  }
  function clearToasts() { if (hasDOM) { var b = document.getElementById('toasts'); if (b) b.innerHTML = ''; } }
  function announce(text) {
    if (!hasDOM) return;
    var el = document.getElementById('live'); if (!el) return;
    el.textContent = ''; setTimeout(function () { el.textContent = text; }, 30);
  }

  // ================================================================== router
  var ROUTES = ['hub', 'match', 'results', 'army', 'campaign', 'settings', 'howto'];
  var current = null, currentName = null, routeParams = {};
  function parseHash() {
    var h0 = (win().location && win().location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return ROUTES.indexOf(h0) >= 0 ? h0 : 'hub';
  }
  function go(name, p, opts) {
    opts = opts || {};
    if (ROUTES.indexOf(name) < 0) name = 'hub';
    routeParams[name] = p || {};
    var hash = '#/' + name;
    try {
      if (opts.replace) win().history.replaceState({ r: name }, '', hash);
      else win().history.pushState({ r: name }, '', hash);
    } catch (e) { /* file:// quirk */ }
    mount(name);
  }
  function back(fallback) { go(fallback || 'hub', {}, { replace: true }); }
  function mount(name) {
    if (!hasDOM) return;
    var appEl = document.getElementById('app');
    if (current && current.unmount) { try { current.unmount(); } catch (e) { console.warn(e); } }
    appEl.innerHTML = '';
    appEl.className = 'app route-' + name;
    currentName = name;
    if (name === 'match' && !M.state) { if (!M.resume()) { name = 'hub'; currentName = 'hub'; appEl.className = 'app route-hub'; } }
    var mod = name === 'campaign' ? (BC.uiCampaign && BC.uiCampaign.mount ? BC.uiCampaign : null) : (BC.screens && BC.screens[name]);
    if (!mod) { mod = BC.screens.hub; currentName = 'hub'; appEl.className = 'app route-hub'; }
    current = mod;
    try { mod.mount(appEl, routeParams[name] || {}); }
    catch (e) {
      console.error(e);
      appEl.innerHTML = ''; current = BC.screens.hub; currentName = 'hub'; appEl.className = 'app route-hub';
      BC.screens.hub.mount(appEl, {});
    }
    try { win().scrollTo(0, 0); } catch (e) { /* jsdom */ }
  }
  function onPop() {
    var name = parseHash();
    if (currentName === 'match' && M.state && !M.state.over) M.save();
    if (name === 'match' && !M.state && !M.hasSave()) name = 'hub';
    mount(name);
  }
  function onKey(e) {
    firstGesture();
    if (e.key === 'Escape' && hasDOM) {
      var layers = document.querySelectorAll('.layer:not(.out)'), top = layers[layers.length - 1];
      if (top) { if (top._close) top._close(); e.preventDefault(); return; }
    }
    if (current && typeof current.onKey === 'function' && current.onKey(e) === true) { e.preventDefault(); return; }
    if (e.key === 'Escape' && (currentName === 'settings' || currentName === 'army')) { e.preventDefault(); go('hub'); return; }
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !/input|textarea|select/i.test(e.target.tagName)) toggleMute();
  }

  // ================================================================== match controller (BC.match)
  function E() { return BC.engine; }
  var M = { state: null, script: null, meta: null, stats: null, busy: false, view: null, finished: false, ui: null, _aiToken: 0, guide: null,
    paused: false, _pauseP: null, _unpause: null };
  /* pause (§4.6): the AI and event playback wait while the pause sheet is open */
  M.pause = function () {
    if (M.paused) return;
    M.paused = true;
    M._pauseP = new Promise(function (r) { M._unpause = r; });
  };
  M.unpause = function () {
    if (!M.paused) return;
    M.paused = false;
    var r = M._unpause; M._unpause = null; M._pauseP = null;
    if (r) r();
  };
  /** resolves at once while running; while paused, a beat after RESUME */
  M.whenRunning = function () {
    if (!M.paused || !M._pauseP) return Promise.resolve();
    return M._pauseP.then(function () { return delay(speed() === 'instant' ? 0 : 350); });
  };
  function freshUI() { return { sel: null, card: null, cardMode: null, inspect: null }; }
  var OPP_KEY = { rookie: 'opp.easy', veteran: 'opp.normal', warlord: 'opp.hard', hotseat: 'opp.friend' };
  var THINK = { rookie: 700, veteran: 900, warlord: 1100 };

  M.isHuman = function (side) { return !!(M.state && M.state.cfg.human.indexOf(side) >= 0); };
  M.humanSide = function () { if (!M.state) return 'p1'; var hs = M.state.cfg.human; return hs.length === 1 ? hs[0] : M.state.turn; };
  /** the side drawn at the bottom: the human (vs AI) or always p1 (vs Friend: no board flip, §4.9) */
  M.bottomSide = function () { if (!M.state) return 'p1'; return M.state.cfg.human.length === 1 ? M.state.cfg.human[0] : 'p1'; };
  M.flipped = function () { return M.bottomSide() === 'p2'; };
  M.myTurn = function () { return !!(M.state && !M.state.over && M.isHuman(M.state.turn) && !M.busy); };
  M.hotseat = function () { return !!(M.state && M.state.cfg.human.length > 1); };
  M.speed = speed;
  M.tierHas = function (flag) {
    var T0 = M.state && BC.data.TIERS[M.state.cfg.tier];
    return !!(T0 && T0[flag]);
  };
  M.cardsOn = function () { return M.tierHas('cards') && !(M.state.cfg.mode === 'tutorial'); };
  M.oppLabel = function () { return T(OPP_KEY[(M.meta && M.meta.opponent) || 'veteran'] || 'opp.normal'); };

  function randomSeed() {
    try { var a = new Uint32Array(1); win().crypto.getRandomValues(a); return a[0] >>> 0; } catch (e) { return (Date.now() * 2654435761) >>> 0; }
  }
  function otherArmy(a) { return a === 'tokugawa' ? 'maurya' : 'tokugawa'; }
  function tierFor(kind) {
    var TI = BC.data.TIERS;
    if (kind === 'quick') return TI.quick ? 'quick' : 1;
    return TI.basic ? 'basic' : 1;
  }
  function deckFor(army) { var A = BC.data.ARMIES[army]; return (A.deck || A.starter).slice(); }

  /** opts: {board:'sekigahara8'|'dhauli6', opponent:'rookie'|'veteran'|'warlord'|'hotseat', army, seed?, tutorial?} */
  M.start = function (opts) {
    opts = opts || {};
    M.script = null;
    var seed = opts.seed != null ? opts.seed >>> 0 : (params.seed != null ? (+params.seed >>> 0) : randomSeed());
    var hot = opts.opponent === 'hotseat';
    var army = opts.army === 'random' || !opts.army ? ((seed >>> 3) & 1 ? 'tokugawa' : 'maurya') : opts.army;
    var cfg, meta;
    if (opts.tutorial) {
      var TU = BC.data.TUTORIAL || {};
      cfg = { board: 'dhauli6', tier: tierFor('basic'), mode: 'tutorial', armies: { p1: army, p2: otherArmy(army) },
        ai: { p1: null, p2: 'rookie' }, human: ['p1'], seed: TU.seed != null ? TU.seed : 1600, speed: speed() };
      meta = { opponent: 'rookie', army: army, humanSide: 'p1', tutorial: true };
    } else {
      var first = E().coinFlip(seed);
      var humanSide = hot || first === 0 ? 'p1' : 'p2', aiSide = humanSide === 'p1' ? 'p2' : 'p1';
      var armies = {}; armies[humanSide] = army; armies[aiSide] = otherArmy(army);
      var ai = { p1: null, p2: null }; if (!hot) ai[aiSide] = opts.opponent || 'veteran';
      var tier = (hot || !progress.cardsUnlocked) ? tierFor('basic') : tierFor('quick');
      var decks = {}; decks.p1 = deckFor(armies.p1); decks.p2 = deckFor(armies.p2);
      cfg = { board: opts.board || 'sekigahara8', tier: tier, mode: hot ? 'hotseat' : 'ai', armies: armies, ai: ai,
        human: hot ? ['p1', 'p2'] : [humanSide], decks: decks, seed: seed, speed: speed() };
      meta = { opponent: opts.opponent || 'veteran', army: army, humanSide: humanSide };
    }
    M.begin(E().newMatch(cfg), meta);
  };
  M.begin = function (state, meta) {
    M._aiToken++; M.unpause();
    M.state = state; M.finished = false; M.busy = false;
    M.stats = { kos: {}, attacks: 0 };
    M.meta = Object.assign({ lastMove: null, opponent: 'veteran', startedAt: Date.now(), humanAttacks: 0, yourTurnShown: false }, meta || {});
    M.meta.startSlots = [];
    var hs = state.cfg.human;
    state.board.forEach(function (p) {
      if (!p || hs.indexOf(p.side) < 0) return;
      var sl = rosterSlot(state, p);
      if (sl && !p.skin) M.meta.startSlots.push({ id: p.id, key: p.army + '.' + sl });
    });
    M.ui = freshUI();
    M.guide = state.cfg.mode === 'tutorial' ? guideFor(state) : null;
    audioCall('setArmy', state.players[hs[0]].army);
    M.save();
  };
  M.save = function () {
    if (!M.state || M.script || M.state.cfg.mode === 'tutorial') return;
    if (M.state.over) { drop(KEYS.match); return; }
    store(KEYS.match, { v: 2, kind: 'match', tier: M.state.cfg.tier, state: M.state, meta: M.meta, stats: M.stats, savedAt: Date.now() });
  };
  M.resume = function () {
    var s = load(KEYS.match, 2);
    if (!s || !s.state || s.state.over || !BC.data.BOARDS[s.state.cfg.board]) return false;
    M._aiToken++; M.script = null;
    M.state = s.state; M.meta = s.meta || {}; M.stats = s.stats || { kos: {}, attacks: 0 };
    M.ui = freshUI(); M.busy = false; M.finished = false; M.guide = null;
    return true;
  };
  M.hasSave = function () { var s = load(KEYS.match, 2); return !!(s && s.state && !s.state.over); };
  M.savedSummary = function () {
    var s = load(KEYS.match, 2); if (!s || !s.state) return null;
    return { round: s.state.round, opponent: (s.meta && s.meta.opponent) || 'veteran', board: s.state.cfg.board };
  };
  M.discard = function () { drop(KEYS.match); };

  // ------------------------------------------------------------------ the action path
  /** forced faces: the campaign coach (§10.10) and the guided first match (§4.10) */
  function decorate(action) {
    if (action.type !== 'attack') return action;
    var i = M.meta.humanAttacks++;
    var f = null;
    if (M.script && M.script.coach && M.script.coach.forceFaces && M.script.coach.forceFaces[i] != null) f = M.script.coach.forceFaces[i];
    if (M.guide && M.guide.forceFace && i === 0) f = M.guide.forceFace;
    if (f == null) return action;
    if (f === 'clash6') {
      var o = null; try { o = E().odds(M.state, action.from, action.to, { strike: action.strike }); } catch (e) { o = null; }
      var mod = o ? o.mod : 0;
      f = Math.max(2, Math.min(19, 6 - mod));
    }
    return Object.assign({}, action, { face: f, scripted: true });
  }
  M.act = function (action, opts) {
    opts = opts || {};
    if (!M.state || M.state.over) return false;
    if (M.busy && !opts.ai) return false;
    if (!opts.ai && !M.isHuman(M.state.turn)) return false;
    if (!opts.ai) action = decorate(action);
    var prev = M.state, res;
    try { res = E().apply(prev, action); }
    catch (e) { haptic([20, 40, 20]); if (M.view && M.view.nudge) M.view.nudge(); return false; }
    M.state = res.state;
    noteEvents(prev, res.events, action);
    M.save();
    M.ui = freshUI();
    if (M.view && M.view.clearSelection) M.view.clearSelection();
    if (M.guide) guideAdvance(action, prev);
    M.play(prev, res.events, action, !!opts.ai).then(function () {
      if (M.script && M.script.onResolved) { try { M.script.onResolved(action, res.events); } catch (e) { console.warn(e); } }
      M.after();
    });
    return true;
  };
  function noteEvents(prev, events, action) {
    var actorHuman = M.isHuman(prev.turn);
    events.forEach(function (ev) {
      if (ev.t === 'combat') {
        if (actorHuman) M.stats.attacks++;
        if (ev.killedDef && !ev.killedAtt) M.stats.kos[ev.attId] = (M.stats.kos[ev.attId] || 0) + 1;
        if (ev.killedAtt && !ev.killedDef) M.stats.kos[ev.defId] = (M.stats.kos[ev.defId] || 0) + 1;
        M.meta.lastMove = { from: ev.from, to: ev.to };
      }
      if (ev.t === 'move' && ev.side === prev.turn && !ev.capture) M.meta.lastMove = { from: ev.from, to: ev.to };
      if (ev.t === 'castle') M.meta.lastMove = { from: ev.king.from, to: ev.king.to };
    });
    M.meta.lastMoveAt = Date.now();
  }
  M.play = function (prev, events, action, byAI) {
    M.busy = true;
    if (M.view) M.view.lock(true);
    var p = (M.view && BC.fx && BC.fx.play) ? BC.fx.play(events, { prev: prev, state: M.state, view: M.view, action: action, byAI: byAI }) : Promise.resolve();
    return p.catch(function (e) { console.error(e); }).then(function () {
      M.busy = false;
      if (M.view) M.view.lock(false);
      M.refresh();
    });
  };
  M.after = function () {
    var s = M.state; if (!s) return;
    if (s.over) { M.finish(); return; }
    if (!M.isHuman(s.turn)) { M.aiTurn(); return; }
    M.beginHumanTurn();
  };
  M.beginHumanTurn = function () {
    var s = M.state;
    var fresh = M.meta.seenPly !== s.ply;
    M.meta.seenPly = s.ply;
    M.refresh();
    if (fresh && M.view && M.view.turnStart) M.view.turnStart(s.turn);
    if (M.script && M.script.onTurn) { try { M.script.onTurn(); } catch (e) { console.warn(e); } }
  };
  M.refresh = function () { if (M.view) M.view.refresh(); };

  // ------------------------------------------------------------------ AI turn (§2.1 E7, §3.6)
  function mulberry32(a) {
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  M.thinkMs = function (s, second) {
    if (speed() === 'instant') return 40;
    var lvl = s.cfg.ai[s.turn] || 'rookie';
    var base = THINK[lvl] || 900;
    if (second) base = 520;            // the AI's action after its own card play
    return base + Math.floor(mulberry32((s.cfg.seed ^ s.ply) >>> 0)() * 150);
  };
  M.aiTurn = function () {
    var token = ++M._aiToken, s = M.state;
    M.busy = true;
    var second = !!s.players[s.turn].cardPlayed;
    if (M.view) { M.view.lock(true); M.view.thinking(true); }
    var floor = M.thinkMs(s, second), t0 = Date.now();
    var gate = (M.script && M.script.gate) ? M.script.gate() : Promise.resolve();
    gate.then(M.whenRunning).then(function () { t0 = Date.now(); return raf2(); }).then(function () {
      if (token !== M._aiToken || M.state !== s) return null;
      var action = null;
      if (M.guide && M.guide.aiAction) action = M.guide.aiAction(s);
      if (!action && M.script && M.script.aiAction) { try { action = M.script.aiAction(s); } catch (e) { action = null; } }
      if (!action && s.cfg.mode === 'tutorial') action = M.tutorialAI(s);
      if (!action) action = M.chooseAI(s);
      return delay(Math.max(0, floor - (Date.now() - t0))).then(M.whenRunning).then(function () { return action; });
    }).then(function (action) {
      if (!action || token !== M._aiToken || M.state !== s) return null;
      if (M.view) M.view.thinking(false);
      var pre = M.view && M.view.aiPreview ? M.view.aiPreview(action) : Promise.resolve();
      return pre.then(function () {
        if (token !== M._aiToken || M.state !== s) return;
        M.busy = false;
        if (!M.act(action, { ai: true })) { var fb = fallbackAI(s); if (fb) M.act(fb, { ai: true }); }
      });
    }).catch(function (e) { console.error(e); M.busy = false; if (M.view) { M.view.thinking(false); M.view.lock(false); } });
  };
  function aiClock() { return (win().performance && win().performance.now) ? win().performance.now() : Date.now(); }
  M.chooseAI = function (s) {
    var side = s.turn, level = s.cfg.ai[side] || 'rookie', A = BC.ai, act = null;
    var opts = { level: level, side: side, now: aiClock, clock: aiClock, budget: 250, seed: s.cfg.seed, humanSide: s.cfg.human[0] };
    /* Quick Battle on Normal plays casual (QA r2: Normal routed new players in under a minute): no King shots before
       ply 8 and a looser pick. The campaign keeps its tuned fights. */
    if (level === 'veteran' && !M.script && s.cfg.mode === 'ai') { opts.casual = true; opts.slack = 0.55; opts.kingSafePly = 8; }
    if (A) {
      var tries = [
        function () { return typeof A.choose === 'function' ? A.choose(s, opts) : null; },
        function () { return typeof A.choose === 'function' ? A.choose(s, level, opts) : null; },
        function () { return typeof A.decide === 'function' ? A.decide(s, opts) : null; }
      ];
      for (var k = 0; k < tries.length && !act; k++) {
        try { var r = tries[k](); if (r && r.action) r = r.action; if (r && r.type && legalFor(s, r)) act = r; } catch (e) { /* next shape */ }
      }
    }
    if (act && act.promo) act = Object.assign({}, act, { promo: 'Q' });
    return act || fallbackAI(s);
  };
  function legalFor(s, a) { try { E().apply(s, a, { sim: true }); return true; } catch (e) { return false; } }
  /* the guided first match is a lesson, not a test (QA r1: novices lost it in ~8 moves). After the scripted moves the
     rookie AI only walks for its first 5 turns, never attacks the King, and 60% of the time makes a quiet move instead
     of its best one. Deterministic per seed and ply, so the guide replays the same. */
  M.tutorialAI = function (s, choose) {
    var side = s.turn, R = mulberry32(((s.cfg.seed || 1600) * 31 + s.ply * 977) >>> 0);
    var acts = E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false })
      .filter(function (a) { return (a.type === 'move' || a.type === 'attack') && (!a.promo || a.promo === 'Q'); });
    if (!acts.length) return null;
    var kingSq = null; try { kingSq = E().kingSq(s, side === 'p1' ? 'p2' : 'p1'); } catch (e) { kingSq = null; }
    var quiet = acts.filter(function (a) { return a.type === 'move'; });
    var aiTurns = Math.floor(s.ply / 2);
    var pick = function (list) { return list.length ? list[Math.floor(R() * list.length)] : null; };
    if ((aiTurns < 6 || R() < 0.6) && quiet.length) return pick(quiet);
    var best = (choose || M.chooseAI)(s);
    if (best && best.type === 'attack' && best.to === kingSq) best = pick(quiet) || pick(acts.filter(function (a) { return a.to !== kingSq; }));
    return best;
  };
  function fallbackAI(s) {
    var acts = E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false })
      .filter(function (a) { return a.type !== 'rest' && (!a.promo || a.promo === 'Q'); });
    if (!acts.length) return { type: 'pass' };
    var best = null, bv = -1e9, V = { P: 1, N: 3, B: 3, R: 5, Q: 8, K: 6 };
    acts.forEach(function (a, i) {
      var v = ((s.ply * 7 + i * 13) % 17) / 100;
      if (a.type === 'attack') {
        var o = E().odds(s, a.from, a.to), d = s.board[E()._.I(s, a.to)];
        if (o && d) v += o.kill * (V[d.cls] || 1) * 2 + o.hit * 0.5;
      }
      if (v > bv) { bv = v; best = a; }
    });
    return best;
  }
  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function raf2() { return new Promise(function (r) { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { requestAnimationFrame(r); }); else setTimeout(r, 16); }); }

  // ------------------------------------------------------------------ guided first match (§4.10)
  var GUIDE_STEPS = [
    { id: 'select', pointer: 'c2', line: 'guide.tapTroop', wait: { select: 'c2' } },
    { id: 'move', pointer: 'c3', line: 'guide.move', wait: { move: ['c2', 'c3'] } },
    { id: 'aiMove', ai: { move: ['d5', 'd4'] } },
    { id: 'attack', pointer: 'd4', line: 'guide.attack', wait: { attack: ['c3', 'd4'] }, forceFace: 14 },
    { id: 'goal', pointer: 'crowns', line: 'guide.goal', auto: 2500 }
  ];
  function guideFor() {
    var TU = BC.data.TUTORIAL || {};
    var steps = GUIDE_STEPS;
    if (TU.tier === 'basic' && Array.isArray(TU.steps) && TU.steps.length >= 4) {
      steps = TU.steps.map(function (st, i) {
        var g = Object.assign({}, GUIDE_STEPS[i] || {}, st);
        if (st.wait && st.wait.select) g.pointer = st.wait.select;
        else if (st.wait && st.wait.move) g.pointer = st.wait.move[1];
        else if (st.wait && st.wait.attack) g.pointer = st.wait.attack[1];
        return g;
      });
    }
    var G = { steps: steps, i: 0, forceFace: null, captionNeed: true };
    G.step = function () { return G.steps[G.i] || null; };
    G.forceFace = (steps.filter(function (s) { return s.forceFace; })[0] || {}).forceFace || 14;
    G.aiAction = function (s) {
      var st = G.step();
      if (st && st.ai && st.ai.move) {
        var a = { type: 'move', from: st.ai.move[0], to: st.ai.move[1] };
        if (legalFor(s, a)) { G.i++; return a; }
      }
      return null;
    };
    return G;
  }
  /** a human select (no engine action) moves the guide on */
  M.guideSelect = function (sq) {
    var G = M.guide; if (!G) return;
    var st = G.step();
    if (st && st.wait && st.wait.select === sq) { G.i++; if (M.view && M.view.guideUpdate) M.view.guideUpdate(); }
  };
  /** may the human do this during the guide? (pointer steps only allow the taught action) */
  M.guideAllows = function (action) {
    var G = M.guide; if (!G) return true;
    var st = G.step(); if (!st || !st.wait) return true;
    if (st.wait.move) return action.type === 'move' && action.from === st.wait.move[0] && action.to === st.wait.move[1];
    if (st.wait.attack) return action.type === 'attack' && action.from === st.wait.attack[0] && action.to === st.wait.attack[1];
    if (st.wait.select) return false;
    return true;
  };
  function guideAdvance(action) {
    var G = M.guide, st = G.step(); if (!st) return;
    if (st.wait && ((st.wait.move && action.type === 'move') || (st.wait.attack && action.type === 'attack'))) G.i++;
  }
  M.guideAutoDone = function () {
    var G = M.guide; if (!G) return;
    var st = G.step();
    if (st && st.auto) {
      G.i++;
      progress.tutorialDone = true; saveProgress();
    }
    if (M.view && M.view.guideUpdate) M.view.guideUpdate();
  };
  M.skipGuide = function () {
    progress.tutorialDone = true; progress.cardsUnlocked = true; saveProgress();
    M.guide = null;
    if (M.view && M.view.guideUpdate) M.view.guideUpdate();
  };

  // ------------------------------------------------------------------ finish (§4.7, §4.8)
  M.finish = function () {
    if (M.finished) return; M.finished = true;
    var s = M.state, over = s.over;
    if (M.script && M.script.ownsFinish) {
      var sc = M.script, w0 = speed() === 'instant' ? 0 : 500;
      setTimeout(function () { if (M.script === sc) { try { sc.onFinish({ state: s, stats: M.stats }); } catch (e) { console.error(e); } } }, w0);
      return;
    }
    var hot = M.hotseat(), mode = s.cfg.mode;
    var human = hot ? null : s.cfg.human[0];
    var won = human ? over.winner === human : null;
    // career (§4.8): battles for every slot that started, K.O.s from this match
    var rankUps = [];
    if (!hot) {
      M.meta.startSlots.forEach(function (x) {
        var c = progress.career[x.key] || (progress.career[x.key] = { battles: 0, kos: 0 });
        var before = rankOf(c.kos);
        c.battles++; c.kos += M.stats.kos[x.id] || 0;
        var after = rankOf(c.kos);
        if (after !== before) rankUps.push({ id: x.id, key: x.key, rank: after });
      });
    }
    var tutorial = mode === 'tutorial';
    var unlockedCards = false;
    if (tutorial) { progress.tutorialDone = true; if (!progress.cardsUnlocked) { progress.cardsUnlocked = true; unlockedCards = true; } }
    if (!tutorial) {
      progress.matches++;
      if (won) progress.wins++;
      progress.lossStreak = won === false ? (progress.lossStreak || 0) + 1 : 0;
    }
    saveProgress();
    drop(KEYS.match);
    var res = { state: s, human: human, win: won, stats: M.stats, meta: M.meta, rankUps: rankUps, tutorial: tutorial, unlockedCards: unlockedCards,
      lossStreak: progress.lossStreak };
    if (M.script && M.script.onFinish) { try { M.script.onFinish(res); } catch (e) { console.warn(e); } }
    setTimeout(function () { M.script = null; go('results', res, { replace: true }); }, speed() === 'instant' ? 0 : 450);
  };
  M.surrender = function () {
    if (!M.state || M.state.over) return;
    M._aiToken++; M.busy = false;
    var side = M.isHuman(M.state.turn) ? M.state.turn : M.state.cfg.human[0];
    var s = M.state;
    if (s.turn !== side) s = Object.assign({}, E().clone(s), { turn: side });
    try { var r = E().apply(s, { type: 'surrender' }); M.state = r.state; M.after(); }
    catch (e) { console.error(e); }
  };
  M.leave = function () {
    M._aiToken++; M.busy = false;
    if (M.script && M.script.onLeave) { M.script.onLeave(); return; }
    M.save(); M.state = null; go('hub', {}, { replace: true });
  };

  // ------------------------------------------------------------------ reset
  function resetProgress() {
    progress = progress0(); api.progress = progress; saveProgress();
    drop(KEYS.match); drop(KEYS.campaign); drop('bc1.campaign'); drop('bc1.match');
  }

  // ================================================================== boot
  var boot = {
    loadAll: function () {
      settings = Object.assign({}, SETTINGS0, load(KEYS.settings) || {});
      if (typeof settings.reducedMotion !== 'boolean') settings.reducedMotion = settings.reducedMotion === 'on';
      if (settings.speed !== 'fast') settings.speed = 'normal';
      if (settings.vibration == null) settings.vibration = settings.haptics !== false;
      api.settings = settings;
      progress = Object.assign(progress0(), load(KEYS.progress) || {});
      progress.career = progress.career || {}; progress.hints = progress.hints || {};
      api.progress = progress;
      if (params.reset) { resetProgress(); settings = Object.assign({}, SETTINGS0); api.settings = settings; drop(KEYS.settings); }
      try { if (win().localStorage.getItem('bc1.match')) { drop('bc1.match'); oldSaveCleared = true; } } catch (e) { /* storage blocked */ }
      applySettings();
    },
    start: function () {
      readParams();
      boot.loadAll();
      try { document.documentElement.lang = lang(); } catch (e) { /* no DOM */ }
      win().addEventListener('popstate', onPop);
      win().addEventListener('keydown', onKey);
      win().addEventListener('pointerdown', firstGesture, { capture: true, passive: true });
      win().addEventListener('beforeunload', function () { if (M.state && !M.state.over && !M.script) M.save(); });
      document.addEventListener('bc:lang', function () { document.documentElement.lang = lang(); if (current && current.onLang) { try { current.onLang(); } catch (e) { console.warn(e); } } });
      var name = parseHash();
      if (name === 'results' || name === 'howto') name = 'hub';
      if (name === 'match' && !M.hasSave()) name = 'hub';
      try { win().history.replaceState({ r: name }, '', '#/' + name); } catch (e) { /* file:// quirk */ }
      mount(name);
      if (oldSaveCleared) setTimeout(function () { toast(T('toast.oldSave')); }, 400);
    }
  };
  if (hasDOM) document.addEventListener('DOMContentLoaded', boot.start);

  var ui = { h: h, icon: icon, cut: cut, btn: btn, iconBtn: iconBtn, langToggle: langToggle, seg: seg, hearts: hearts, stars: stars, sheet: sheet,
    T: T, TX: TX, lang: lang, setLang: setLang, charOf: charOf, team: team, armyLabel: armyLabel, audioArmy: audioArmy, rankOf: rankOf,
    CAREER_RANKS: CAREER_RANKS, FALLBACK_ART: FALLBACK_ART, fill: fill };
  var api = {
    settings: settings, progress: progress, params: function () { return params; },
    load: load, store: store, drop: drop, KEYS: KEYS,
    saveSettings: saveSettings, saveProgress: saveProgress, applySettings: applySettings, reducedMotion: reducedMotion,
    speed: speed, speedK: speedK, sound: sound, haptic: haptic, toggleMute: toggleMute, toast: toast, clearToasts: clearToasts, announce: announce,
    go: go, back: back, current: function () { return currentName; }, routeParams: function (n) { return routeParams[n] || {}; },
    resetProgress: resetProgress, otherArmy: otherArmy, delay: delay, raf2: raf2, firstGesture: firstGesture, ui: ui
  };
  if (hasDOM) win().BCT = { app: api, match: M, state: function () { return M.state; }, lang: lang };
  return { app: api, match: M, ui: ui };
});
